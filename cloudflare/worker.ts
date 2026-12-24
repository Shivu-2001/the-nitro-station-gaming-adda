/**
 * Cloudflare Workers Edge Entry for The Nitro Station – Gaming Adda
 *
 * Architecture note:
 * This repository is a React 19 + Vite 8 SPA paired with a Node.js Express 5 backend
 * (`server.ts`) that relies on native addons (`sharp`, `@node-rs/argon2`), local filesystem
 * persistence (`data/`), `multer` uploads, and a stateful `ws` WebSocketServer.
 * OpenNext (`@opennextjs/cloudflare`) only supports Next.js and is not compatible here.
 *
 * This Worker serves the built Vite SPA (`dist/`) globally from Cloudflare Workers Static Assets
 * and transparently proxies API routes, WebSocket upgrades (`/ws`), SSE (`/api/realtime/events`),
 * and server-hosted media (`/hero-frames/*`, `/ad-creatives/*`, `/site-images/*`) to your
 * existing Node.js backend (`BACKEND_ORIGIN`).
 */

interface FetcherBinding {
  fetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response>;
}

interface CloudflareEnv {
  ASSETS: FetcherBinding;
  /** Required secret/var: HTTPS origin of the running Express 5 backend (e.g. https://api.example.com) */
  BACKEND_ORIGIN?: string;
  /** Non-secret runtime label */
  ENVIRONMENT?: string;
}

const PROXY_PREFIXES = [
  '/api/',
  '/hero-frames/',
  '/ad-creatives/',
  '/site-images/',
];

const HOP_BY_HOP_REQUEST_HEADERS = new Set([
  'connection',
  'keep-alive',
  'proxy-authenticate',
  'proxy-authorization',
  'te',
  'trailer',
  'transfer-encoding',
  'host',
]);

function shouldProxyPath(pathname: string): boolean {
  if (pathname === '/api' || pathname === '/ws' || pathname === '/ads.txt') return true;
  return PROXY_PREFIXES.some((prefix) => pathname.startsWith(prefix));
}

function normalizeBackendOrigin(raw?: string): URL | null {
  const value = (raw || '').trim().replace(/\/+$/, '');
  if (!value) return null;
  try {
    const parsed = new URL(value);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    return parsed;
  } catch {
    return null;
  }
}

function withSecurityHeaders(response: Response, isWebSocketUpgrade: boolean): Response {
  if (isWebSocketUpgrade || response.status === 101) {
    return response;
  }
  const headers = new Headers(response.headers);
  if (!headers.has('X-Content-Type-Options')) {
    headers.set('X-Content-Type-Options', 'nosniff');
  }
  if (!headers.has('Referrer-Policy')) {
    headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  }
  if (!headers.has('X-DNS-Prefetch-Control')) {
    headers.set('X-DNS-Prefetch-Control', 'off');
  }
  if (!headers.has('X-Permitted-Cross-Domain-Policies')) {
    headers.set('X-Permitted-Cross-Domain-Policies', 'none');
  }
  if (!headers.has('Permissions-Policy')) {
    headers.set(
      'Permissions-Policy',
      'camera=(self), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()'
    );
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

function jsonError(status: number, code: string, message: string): Response {
  return withSecurityHeaders(
    new Response(JSON.stringify({ success: false, code, message }), {
      status,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
      },
    }),
    false
  );
}

async function proxyToBackend(request: Request, env: CloudflareEnv): Promise<Response> {
  const backendOrigin = normalizeBackendOrigin(env.BACKEND_ORIGIN);
  if (!backendOrigin) {
    return jsonError(
      503,
      'BACKEND_ORIGIN_NOT_CONFIGURED',
      'BACKEND_ORIGIN is not configured on this Cloudflare Worker. Set it via `wrangler secret put BACKEND_ORIGIN` or Worker environment variables.'
    );
  }

  const incomingUrl = new URL(request.url);
  const targetUrl = new URL(incomingUrl.pathname + incomingUrl.search, backendOrigin);

  // Prevent accidentally proxying to the exact same origin in an infinite loop
  if (targetUrl.host === incomingUrl.host) {
    return jsonError(
      502,
      'BACKEND_ORIGIN_LOOP',
      'BACKEND_ORIGIN must point to the Node.js backend host, not this Worker URL.'
    );
  }

  const isWebSocketUpgrade =
    request.headers.get('upgrade')?.toLowerCase() === 'websocket' || incomingUrl.pathname === '/ws';

  const forwardHeaders = new Headers();
  request.headers.forEach((value, key) => {
    const lower = key.toLowerCase();
    if (!isWebSocketUpgrade && HOP_BY_HOP_REQUEST_HEADERS.has(lower)) {
      return;
    }
    if (lower === 'host') return;
    forwardHeaders.set(key, value);
  });

  // Preserve original visitor host/proto/IP for backend cookie, CORS, SEO, and rate-limit logic
  forwardHeaders.set('X-Forwarded-Host', incomingUrl.host);
  forwardHeaders.set('X-Forwarded-Proto', incomingUrl.protocol.replace(':', ''));
  const connectingIp = request.headers.get('cf-connecting-ip');
  if (connectingIp) {
    forwardHeaders.set('X-Forwarded-For', connectingIp);
    forwardHeaders.set('X-Real-IP', connectingIp);
  }

  const hasBody = request.method !== 'GET' && request.method !== 'HEAD';
  const proxyRequest = new Request(targetUrl.toString(), {
    method: request.method,
    headers: forwardHeaders,
    body: hasBody ? request.body : undefined,
    redirect: 'manual',
  });

  try {
    const upstreamResponse = await fetch(proxyRequest);
    return withSecurityHeaders(upstreamResponse, isWebSocketUpgrade);
  } catch {
    return jsonError(
      502,
      'BACKEND_UNREACHABLE',
      'Unable to reach the configured backend origin. Verify the Node.js server is running and BACKEND_ORIGIN is correct.'
    );
  }
}

export default {
  async fetch(request: Request, env: CloudflareEnv): Promise<Response> {
    const url = new URL(request.url);

    // Block source maps at the edge (mirrors Express server.ts rule)
    if (url.pathname.toLowerCase().endsWith('.map')) {
      return new Response('Not Found', {
        status: 404,
        headers: {
          'Content-Type': 'text/plain; charset=utf-8',
          'X-Content-Type-Options': 'nosniff',
        },
      });
    }

    if (shouldProxyPath(url.pathname)) {
      return proxyToBackend(request, env);
    }

    // Serve Vite SPA & PWA assets globally from Cloudflare Workers Static Assets
    const assetResponse = await env.ASSETS.fetch(request);
    return withSecurityHeaders(assetResponse, false);
  },
};
