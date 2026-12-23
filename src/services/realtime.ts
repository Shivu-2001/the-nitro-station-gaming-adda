import { useState, useEffect, useCallback, useRef } from 'react';
import { RealtimeMessage } from '../../shared/types';

export type RealtimeConnectionStatus = 'connected' | 'reconnecting' | 'offline';

type EventListener = (message: RealtimeMessage) => void;
type StatusListener = (status: RealtimeConnectionStatus) => void;

class RealtimeClient {
  private ws: WebSocket | null = null;
  private sse: EventSource | null = null;
  private broadcastChannel: BroadcastChannel | null = null;
  private listeners: Set<EventListener> = new Set();
  private statusListeners: Set<StatusListener> = new Set();
  private reconnectListeners: Set<() => void> = new Set();
  private currentStatus: RealtimeConnectionStatus = 'offline';
  private reconnectAttempts = 0;
  private maxReconnectDelay = 8000;
  private reconnectTimer: NodeJS.Timeout | null = null;
  private pingInterval: NodeJS.Timeout | null = null;
  private isIntentionallyClosed = false;

  constructor() {
    if (typeof window !== 'undefined') {
      if ('BroadcastChannel' in window) {
        try {
          this.broadcastChannel = new BroadcastChannel('tns_realtime_sync');
          this.broadcastChannel.onmessage = (event) => {
            if (event.data) {
              this.notifyListeners(event.data);
            }
          };
        } catch {
          // BroadcastChannel unavailable in some private browsing modes
        }
      }

      window.addEventListener('online', () => {
        this.reconnectAttempts = 0;
        this.connect();
      });

      window.addEventListener('offline', () => {
        this.setStatus('offline');
      });

      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') {
          this.handleTabBecameVisible();
        }
      });

      window.addEventListener('focus', () => {
        this.handleTabBecameVisible();
      });

      // Start initial connection
      this.connect();
    }
  }

  private lastVisibilitySyncAt = 0;

  private handleTabBecameVisible(): void {
    const now = Date.now();
    if (now - this.lastVisibilitySyncAt < 2000) return;
    this.lastVisibilitySyncAt = now;

    if (!navigator.onLine) {
      this.setStatus('offline');
      return;
    }

    const wsHealthy = this.ws && this.ws.readyState === WebSocket.OPEN;
    const sseHealthy = this.sse && this.sse.readyState === EventSource.OPEN;

    if (!wsHealthy && !sseHealthy) {
      this.reconnectAttempts = 0;
      this.connect();
    } else {
      // Connection is open, still trigger resync listeners in case events were missed while backgrounded
      this.notifyReconnectListeners();
    }
  }

  private notifyReconnectListeners(): void {
    this.reconnectListeners.forEach((fn) => {
      try {
        fn();
      } catch (e) {
        console.error('Error in reconnect callback:', e);
      }
    });
  }

  private closeExistingTransports(): void {
    if (this.pingInterval) {
      clearInterval(this.pingInterval);
      this.pingInterval = null;
    }
    if (this.ws) {
      this.ws.onopen = null;
      this.ws.onmessage = null;
      this.ws.onclose = null;
      this.ws.onerror = null;
      try {
        this.ws.close();
      } catch {
        // ignore
      }
      this.ws = null;
    }
    if (this.sse) {
      this.sse.onopen = null;
      this.sse.onmessage = null;
      this.sse.onerror = null;
      try {
        this.sse.close();
      } catch {
        // ignore
      }
      this.sse = null;
    }
  }

  public connect(): void {
    if (typeof window === 'undefined') return;
    this.isIntentionallyClosed = false;

    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }

    if (!navigator.onLine) {
      this.setStatus('offline');
      return;
    }

    // Don't tear down an already healthy transport
    if (
      (this.ws && this.ws.readyState === WebSocket.OPEN) ||
      (this.sse && this.sse.readyState === EventSource.OPEN)
    ) {
      this.setStatus('connected');
      return;
    }

    this.closeExistingTransports();
    this.setStatus('reconnecting');

    // Try WebSocket first
    try {
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = `${protocol}//${window.location.host}/ws`;

      const socket = new WebSocket(wsUrl);
      this.ws = socket;

      socket.onopen = () => {
        if (this.ws !== socket) return;
        this.reconnectAttempts = 0;
        this.setStatus('connected');
        this.notifyReconnectListeners();

        // Periodic ping
        if (this.pingInterval) clearInterval(this.pingInterval);
        this.pingInterval = setInterval(() => {
          if (this.ws && this.ws.readyState === WebSocket.OPEN) {
            this.ws.send(JSON.stringify({ type: 'PING' }));
          }
        }, 15000);
      };

      socket.onmessage = (event) => {
        if (this.ws !== socket) return;
        try {
          const message: RealtimeMessage = JSON.parse(event.data);
          this.notifyListeners(message);
        } catch {
          // ignore non-json
        }
      };

      socket.onclose = () => {
        if (this.ws !== socket) return;
        this.ws = null;
        if (!this.isIntentionallyClosed) {
          this.fallbackToSseOrScheduleReconnect();
        }
      };

      socket.onerror = () => {
        if (this.ws !== socket) return;
        try {
          socket.close();
        } catch {
          // ignore
        }
      };
    } catch {
      this.fallbackToSseOrScheduleReconnect();
    }
  }

  private fallbackToSseOrScheduleReconnect(): void {
    if (this.pingInterval) {
      clearInterval(this.pingInterval);
      this.pingInterval = null;
    }

    // If SSE is available and WebSocket failed, try SSE
    if ('EventSource' in window && !this.sse) {
      try {
        const es = new EventSource('/api/realtime/events');
        this.sse = es;

        es.onopen = () => {
          if (this.sse !== es) return;
          this.reconnectAttempts = 0;
          this.setStatus('connected');
          this.notifyReconnectListeners();
        };

        es.onmessage = (event) => {
          if (this.sse !== es) return;
          try {
            const message: RealtimeMessage = JSON.parse(event.data);
            this.notifyListeners(message);
          } catch {
            // ignore non-json
          }
        };

        es.onerror = () => {
          if (this.sse !== es) return;
          es.close();
          this.sse = null;
          this.scheduleReconnect();
        };
        return;
      } catch {
        // Continue to schedule reconnect
      }
    }

    this.scheduleReconnect();
  }

  private scheduleReconnect(): void {
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    this.setStatus('reconnecting');

    this.reconnectAttempts++;
    const delay = Math.min(1000 * Math.pow(1.5, this.reconnectAttempts), this.maxReconnectDelay);

    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      this.connect();
    }, delay);
  }

  private setStatus(status: RealtimeConnectionStatus): void {
    if (this.currentStatus !== status) {
      this.currentStatus = status;
      this.statusListeners.forEach((fn) => fn(status));
    }
  }

  private notifyListeners(message: RealtimeMessage): void {
    this.listeners.forEach((fn) => {
      try {
        fn(message);
      } catch (err) {
        console.error('Error in realtime event listener:', err);
      }
    });
  }

  public subscribe(listener: EventListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  public onStatusChange(listener: StatusListener): () => void {
    this.statusListeners.add(listener);
    listener(this.currentStatus);
    return () => {
      this.statusListeners.delete(listener);
    };
  }

  public onReconnect(callback: () => void): () => void {
    this.reconnectListeners.add(callback);
    return () => {
      this.reconnectListeners.delete(callback);
    };
  }

  public broadcastCrossTab(message: RealtimeMessage): void {
    if (this.broadcastChannel) {
      try {
        this.broadcastChannel.postMessage(message);
      } catch {
        // ignore
      }
    }
    // Also notify current tab listeners
    this.notifyListeners(message);
  }

  public getStatus(): RealtimeConnectionStatus {
    return this.currentStatus;
  }
}

export const realtimeClient = new RealtimeClient();

/**
 * React hook for consuming real-time availability updates
 */
export function useRealtimeAvailability(
  onEvent?: (event: RealtimeMessage) => void,
  onReconnect?: () => void
) {
  const [status, setStatus] = useState<RealtimeConnectionStatus>(realtimeClient.getStatus());
  const onEventRef = useRef(onEvent);
  const onReconnectRef = useRef(onReconnect);

  useEffect(() => {
    onEventRef.current = onEvent;
  }, [onEvent]);

  useEffect(() => {
    onReconnectRef.current = onReconnect;
  }, [onReconnect]);

  useEffect(() => {
    const unsubStatus = realtimeClient.onStatusChange((newStatus) => {
      setStatus(newStatus);
    });

    const unsubEvents = realtimeClient.subscribe((msg) => {
      if (onEventRef.current) {
        onEventRef.current(msg);
      }
    });

    const unsubReconnect = realtimeClient.onReconnect(() => {
      if (onReconnectRef.current) {
        onReconnectRef.current();
      }
    });

    return () => {
      unsubStatus();
      unsubEvents();
      unsubReconnect();
    };
  }, []);

  const broadcastLocalAction = useCallback((msg: RealtimeMessage) => {
    realtimeClient.broadcastCrossTab(msg);
  }, []);

  return {
    status,
    isConnected: status === 'connected',
    isReconnecting: status === 'reconnecting',
    isOffline: status === 'offline',
    broadcastLocalAction
  };
}
