import { Server as HttpServer } from 'http';
import { WebSocketServer, WebSocket } from 'ws';
import { Request, Response } from 'express';
import { RealtimeMessage } from '../shared/types';

const MAX_CONNECTIONS_PER_IP = 25;
const MAX_GLOBAL_CONNECTIONS = 1000;
const SENSITIVE_META_PATTERN = /(phone|email|password|secret|token|cookie|address|notes|customerPhone|customerEmail)/i;

function sanitizeBroadcastMeta(meta?: Record<string, any>): Record<string, any> | undefined {
  if (!meta || typeof meta !== 'object') return undefined;
  const clean: Record<string, any> = {};
  for (const [key, value] of Object.entries(meta)) {
    if (SENSITIVE_META_PATTERN.test(key)) continue;
    clean[key] = value;
  }
  return clean;
}

class RealtimeHub {
  private wss: WebSocketServer | null = null;
  private wsClients: Set<WebSocket> = new Set();
  private sseClients: Set<Response> = new Set();
  private ipConnectionCounts: Map<string, number> = new Map();
  private heartbeatInterval: NodeJS.Timeout | null = null;

  private getIp(req: any): string {
    if (typeof req?.ip === 'string' && req.ip.trim()) {
      return req.ip.replace(/^::ffff:/, '');
    }
    const fwd = req?.headers?.['x-forwarded-for'];
    if (typeof fwd === 'string' && fwd.trim()) {
      // Only inspect the rightmost proxy-appended hop, never client-spoofable leftmost value
      const hops = fwd.split(',').map((h: string) => h.trim()).filter(Boolean);
      if (hops.length > 0) {
        return hops[hops.length - 1].replace(/^::ffff:/, '');
      }
    }
    return String(req?.socket?.remoteAddress || 'unknown').replace(/^::ffff:/, '');
  }

  private trackConnect(ip: string): boolean {
    if (this.wsClients.size + this.sseClients.size >= MAX_GLOBAL_CONNECTIONS) {
      return false;
    }
    const current = this.ipConnectionCounts.get(ip) || 0;
    if (current >= MAX_CONNECTIONS_PER_IP) return false;
    this.ipConnectionCounts.set(ip, current + 1);
    return true;
  }

  private trackDisconnect(ip: string): void {
    const current = this.ipConnectionCounts.get(ip) || 0;
    if (current <= 1) this.ipConnectionCounts.delete(ip);
    else this.ipConnectionCounts.set(ip, current - 1);
  }

  public init(server: HttpServer): void {
    if (this.wss) return;

    this.wss = new WebSocketServer({
      server,
      path: '/ws',
      maxPayload: 8 * 1024 // 8 KB max client WS frame
    });

    this.wss.on('connection', (ws: WebSocket, req: any) => {
      const ip = this.getIp(req);
      if (!this.trackConnect(ip)) {
        ws.close(1008, 'Too many concurrent connections');
        return;
      }

      this.wsClients.add(ws);

      const welcome: RealtimeMessage = {
        type: 'HEARTBEAT',
        timestamp: new Date().toISOString(),
        meta: {
          status: 'connected',
          transport: 'websocket'
        }
      };
      ws.send(JSON.stringify(welcome));

      ws.on('message', (data: any) => {
        try {
          const parsed = JSON.parse(data.toString());
          if (parsed && parsed.type === 'PING') {
            ws.send(JSON.stringify({ type: 'HEARTBEAT', timestamp: new Date().toISOString() }));
          }
        } catch {
          // ignore malformed messages
        }
      });

      let cleaned = false;
      const cleanup = () => {
        if (cleaned) return;
        cleaned = true;
        this.wsClients.delete(ws);
        this.trackDisconnect(ip);
      };

      ws.on('close', cleanup);
      ws.on('error', cleanup);
    });

    this.heartbeatInterval = setInterval(() => {
      this.sendHeartbeat();
    }, 20000);
  }

  public handleSseConnection(req: Request, res: Response): void {
    const ip = this.getIp(req);
    if (!this.trackConnect(ip)) {
      res.status(429).json({ success: false, message: 'Too many active realtime connections.' });
      return;
    }

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    this.sseClients.add(res);

    const initialPayload: RealtimeMessage = {
      type: 'HEARTBEAT',
      timestamp: new Date().toISOString(),
      meta: {
        status: 'connected',
        transport: 'sse'
      }
    };
    res.write(`data: ${JSON.stringify(initialPayload)}\n\n`);

    const keepAlive = setInterval(() => {
      res.write(`:keep-alive ${Date.now()}\n\n`);
    }, 15000);

    req.on('close', () => {
      clearInterval(keepAlive);
      this.sseClients.delete(res);
      this.trackDisconnect(ip);
      res.end();
    });
  }

  public broadcast(message: RealtimeMessage): void {
    const safeMessage: RealtimeMessage = {
      ...message,
      meta: sanitizeBroadcastMeta(message.meta)
    };
    const payload = JSON.stringify(safeMessage);

    for (const ws of this.wsClients) {
      if (ws.readyState === WebSocket.OPEN) {
        try {
          ws.send(payload);
        } catch {
          this.wsClients.delete(ws);
        }
      }
    }

    for (const res of this.sseClients) {
      try {
        res.write(`data: ${payload}\n\n`);
      } catch {
        this.sseClients.delete(res);
      }
    }
  }

  private sendHeartbeat(): void {
    const heartbeat: RealtimeMessage = {
      type: 'HEARTBEAT',
      timestamp: new Date().toISOString()
    };
    this.broadcast(heartbeat);
  }

  public getActiveClientsCount(): number {
    return this.wsClients.size + this.sseClients.size;
  }
}

export const realtimeHub = new RealtimeHub();
