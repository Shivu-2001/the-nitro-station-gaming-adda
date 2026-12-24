import crypto from 'crypto';
import fs from 'fs';
import http from 'http';
import zlib from 'zlib';
import express, { Request, Response, NextFunction } from 'express';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import { apiRouter } from './server/routes/api';
import { realtimeHub } from './server/realtime';
import { botDecoyMiddleware } from './server/security/botShield';
import { db } from './server/db/database';
import { injectSeoMetaIntoHtml } from './server/utils/seoMeta';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.resolve(__dirname, '.env.local') });
dotenv.config({ path: path.resolve(__dirname, '.env') });

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  const httpServer = http.createServer(app);
  const PORT = parseInt(process.env.PORT || '3000', 10);
  const distPath = path.resolve(__dirname, 'dist');
  const hasDistBuild = fs.existsSync(path.join(distPath, 'index.html'));
  const isProd = process.env.NODE_ENV === 'production' && hasDistBuild;

  const allowedOrigins = new Set<string>(
    [
      process.env.APP_URL,
      ...(process.env.ALLOWED_ORIGINS ? process.env.ALLOWED_ORIGINS.split(',') : []),
      `http://localhost:${PORT}`,
      `http://127.0.0.1:${PORT}`
    ]
      .map((origin) => String(origin || '').trim().replace(/\/$/, ''))
      .filter(Boolean)
  );

  // Request correlation ID for tracing security events & server errors without leaking internals
  app.use((req: Request, res: Response, next: NextFunction) => {
    const incoming = req.headers['x-request-id'];
    const validIncoming =
      typeof incoming === 'string' && /^[a-zA-Z0-9._-]{8,64}$/.test(incoming.trim())
        ? incoming.trim()
        : '';
    const requestId = validIncoming || `req_${crypto.randomUUID()}`;
    (req as any).requestId = requestId;
    res.setHeader('X-Request-Id', requestId);
    next();
  });

  // Force HTTPS in production behind a reverse proxy (never redirect local dev or health checks)
  app.use((req: Request, res: Response, next: NextFunction) => {
    if (!isProd || req.path === '/api/health') return next();
    const xfProto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim().toLowerCase();
    const isPlainHttp = xfProto ? xfProto === 'http' : !req.secure;
    if (!isPlainHttp) return next();

    const rawHost = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim();
    const hostnameOnly = rawHost.split(':')[0].toLowerCase();
    if (!hostnameOnly || hostnameOnly === 'localhost' || hostnameOnly === '127.0.0.1' || hostnameOnly === '::1') {
      return next();
    }

    let safeHost = /^[a-zA-Z0-9.-]+(?::\d{1,5})?$/.test(rawHost) ? rawHost : '';
    if (!safeHost && process.env.APP_URL) {
      try {
        safeHost = new URL(process.env.APP_URL).host;
      } catch {
        safeHost = '';
      }
    }
    if (!safeHost) return next();
    return res.redirect(301, `https://${safeHost}${req.originalUrl}`);
  });

  // Request timeouts (60s for uploads, 30s for standard requests)
  app.use((req: Request, res: Response, next: NextFunction) => {
    const isUploadPath =
      req.path.startsWith('/api/admin/site-images') ||
      req.path.startsWith('/api/admin/secure-uploads') ||
      req.path.startsWith('/api/admin/hero-sequence') ||
      req.path.startsWith('/api/admin/expenses/upload') ||
      req.path.startsWith('/api/admin/ads');
    const timeoutMs = isUploadPath ? 60_000 : 30_000;
    req.setTimeout(timeoutMs);
    res.setTimeout(timeoutMs, () => {
      if (!res.headersSent) {
        res.status(408).json({
          success: false,
          code: 'REQUEST_TIMEOUT',
          message: 'Request timed out. Please try again.'
        });
      }
    });
    next();
  });

  // Global security headers (tuned for Vite/React SPA + AI Studio iframe preview + QR camera scanner)
  app.use((req: Request, res: Response, next: NextFunction) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('X-DNS-Prefetch-Control', 'off');
    res.setHeader('X-Permitted-Cross-Domain-Policies', 'none');
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
    res.setHeader(
      'Permissions-Policy',
      'camera=(self), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()'
    );

    // Apply X-Frame-Options only in standalone non-iframe deployments so AI Studio preview stays functional
    if (isProd && process.env.STANDALONE_PROD === 'true') {
      res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    }

    const xfProto = String(req.headers['x-forwarded-proto'] || '').toLowerCase();
    const isHttps = req.secure || xfProto.includes('https');
    if (isHttps) {
      res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    }

    const scriptSrc = isProd
      ? "script-src 'self' 'unsafe-inline' https://maps.googleapis.com https://pagead2.googlesyndication.com https://tpc.googlesyndication.com https://googleads.g.doubleclick.net https://adservice.google.com https://ep1.adtrafficquality.google https://ep2.adtrafficquality.google"
      : "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://maps.googleapis.com https://pagead2.googlesyndication.com https://tpc.googlesyndication.com https://googleads.g.doubleclick.net https://adservice.google.com https://ep1.adtrafficquality.google https://ep2.adtrafficquality.google";

    // Content Security Policy preserving Google Fonts, Google Maps, Google AdSense, QR data URLs, WebSockets, and iframe preview
    const cspParts = [
      "default-src 'self'",
      "base-uri 'self'",
      "object-src 'none'",
      "form-action 'self'",
      "frame-ancestors 'self' https://aistudio.google.com https://*.google.com https://*.googleusercontent.com",
      scriptSrc,
      "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
      "font-src 'self' data: https://fonts.gstatic.com",
      "img-src 'self' data: blob: https:",
      "connect-src 'self' ws: wss: https://*.supabase.co wss://*.supabase.co https://maps.googleapis.com https://pagead2.googlesyndication.com https://googleads.g.doubleclick.net https://adservice.google.com https://ep1.adtrafficquality.google https://ep2.adtrafficquality.google",
      "frame-src 'self' https://www.google.com https://maps.google.com https://googleads.g.doubleclick.net https://tpc.googlesyndication.com https://ep2.adtrafficquality.google",
      "media-src 'self' blob: data:",
      "worker-src 'self' blob:"
    ];
    if (isProd && isHttps) {
      cspParts.push('upgrade-insecure-requests');
    }
    res.setHeader('Content-Security-Policy', cspParts.join('; '));
    next();
  });

  // Explicit CORS allowlist for API routes — never emit wildcard Access-Control-Allow-Origin for authenticated APIs
  app.use('/api', (req: Request, res: Response, next: NextFunction) => {
    const originHeader = req.headers.origin;
    if (typeof originHeader === 'string' && originHeader.trim()) {
      const normalizedOrigin = originHeader.trim().replace(/\/$/, '');
      const hostHeader = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim();
      let isSameHost = false;
      try {
        isSameHost = Boolean(hostHeader && new URL(normalizedOrigin).host === hostHeader);
      } catch {
        isSameHost = false;
      }
      const isAllowed = isSameHost || allowedOrigins.has(normalizedOrigin);

      if (isAllowed) {
        res.setHeader('Access-Control-Allow-Origin', normalizedOrigin);
        res.setHeader('Vary', 'Origin');
        res.setHeader('Access-Control-Allow-Credentials', 'true');
        res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
        res.setHeader(
          'Access-Control-Allow-Headers',
          'Content-Type, Authorization, X-Requested-With, X-Request-Id, X-Idempotency-Key'
        );
        res.setHeader('Access-Control-Max-Age', '600');
      } else if (req.method === 'OPTIONS') {
        return res.status(403).json({
          success: false,
          code: 'CORS_ORIGIN_DENIED',
          message: 'Origin is not permitted to access this API.'
        });
      }
    }

    if (req.method === 'OPTIONS') {
      return res.status(204).end();
    }

    // Prevent browser/proxy caching of authenticated or sensitive API responses
    if (
      req.path.startsWith('/admin') ||
      req.path.startsWith('/auth') ||
      req.path.startsWith('/customer/me') ||
      req.path.startsWith('/customer/auth') ||
      req.path.startsWith('/supabase')
    ) {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
      res.setHeader('Pragma', 'no-cache');
      res.setHeader('Expires', '0');
    }
    next();
  });

  // Higher body limit ONLY for authenticated admin site-image base64 uploads
  app.use('/api/admin/site-images', express.json({ limit: '12mb' }));

  // Capture raw body for webhook HMAC verification while keeping tight 2MB global JSON limit
  app.use(
    express.json({
      limit: '2mb',
      verify: (req: any, _res, buf) => {
        if (req.originalUrl && req.originalUrl.startsWith('/api/whatsapp/webhook')) {
          req.rawBody = buf;
        }
      }
    })
  );
  app.use(express.urlencoded({ limit: '2mb', extended: true }));

  // Mount API router
  app.use('/api', apiRouter);

  // Explicit JSON 404 for unknown /api/* paths so they never fall through to the SPA HTML fallback
  app.use('/api', (_req: Request, res: Response) => {
    res.status(404).json({
      success: false,
      code: 'API_NOT_FOUND',
      message: 'API endpoint not found.'
    });
  });

  // Serve extracted hero video frames statically with MIME sniffing protection
  const heroFramesPath = path.resolve(__dirname, 'data/hero-frames');
  app.use(
    '/hero-frames',
    express.static(heroFramesPath, {
      setHeaders: (res) => {
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('Cache-Control', 'public, max-age=86400');
      }
    })
  );

  // Serve validated sponsor creative assets with strict MIME sniffing protection
  const adCreativesPath = path.resolve(__dirname, 'data/ad-creatives');
  if (!fs.existsSync(adCreativesPath)) {
    fs.mkdirSync(adCreativesPath, { recursive: true });
  }
  app.use(
    '/ad-creatives',
    express.static(adCreativesPath, {
      setHeaders: (res) => {
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('Cache-Control', 'public, max-age=604800');
      }
    })
  );

  // Serve validated 100% lossless storefront site images with strict MIME sniffing protection
  const siteImagesPath = path.resolve(__dirname, 'data/site-images');
  if (!fs.existsSync(siteImagesPath)) {
    fs.mkdirSync(siteImagesPath, { recursive: true });
  }
  app.use(
    '/site-images',
    express.static(siteImagesPath, {
      setHeaders: (res) => {
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      }
    })
  );

  // Block any direct request for source map files (*.map) so original code can never be reconstructed
  app.use((req: Request, res: Response, next: NextFunction) => {
    if (req.path.toLowerCase().endsWith('.map')) {
      return res.status(404).type('text/plain').send('Not Found');
    }
    next();
  });

  // Always serve robots.txt explicitly in both dev and production modes
  app.get('/robots.txt', (_req: Request, res: Response) => {
    const robotsPath = path.resolve(__dirname, 'public/robots.txt');
    if (fs.existsSync(robotsPath)) {
      res.setHeader('Content-Type', 'text/plain; charset=utf-8');
      res.setHeader('Cache-Control', 'public, max-age=3600');
      return res.sendFile(robotsPath);
    }
    res.status(404).send('Not Found');
  });

  // Dynamically serve ads.txt only when a valid Google AdSense Publisher ID is configured in Admin
  app.get('/ads.txt', (_req: Request, res: Response) => {
    const adsTxtLine = db.getAdsTxtLine();
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    if (!adsTxtLine) {
      res.setHeader('Cache-Control', 'no-store');
      return res.status(404).send('Not Found');
    }
    res.setHeader('Cache-Control', 'public, max-age=3600');
    return res.status(200).send(adsTxtLine);
  });

  // Always serve the 1200x630 social preview banner cleanly in both dev and production modes
  app.get('/og-preview.jpg', (_req: Request, res: Response) => {
    const publicOg = path.resolve(__dirname, 'public/og-preview.jpg');
    const distOg = path.resolve(__dirname, 'dist/og-preview.jpg');
    const target = fs.existsSync(distOg) && isProd ? distOg : publicOg;
    if (fs.existsSync(target)) {
      res.setHeader('Content-Type', 'image/jpeg');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'public, max-age=86400');
      return res.sendFile(target);
    }
    res.status(404).send('Not Found');
  });

  // Serve generic static maintenance decoy HTML to recognized AI crawlers and automated scraping clients
  app.use(botDecoyMiddleware);

  // Initialize Realtime WebSocket Hub on the same HTTP server
  realtimeHub.init(httpServer);

  const isHtmlPageRequest = (req: Request): boolean => {
    if (req.method !== 'GET' && req.method !== 'HEAD') return false;
    const p = req.path || '/';
    if (
      p.startsWith('/api') ||
      p.startsWith('/src/') ||
      p.startsWith('/@') ||
      p.startsWith('/node_modules/') ||
      p.startsWith('/__vite') ||
      p.startsWith('/assets/') ||
      p.startsWith('/hero-frames/') ||
      p.startsWith('/site-images/') ||
      p.startsWith('/ad-creatives/') ||
      p.startsWith('/ws')
    ) {
      return false;
    }
    if (/\.(js|mjs|cjs|ts|tsx|jsx|css|scss|less|png|jpg|jpeg|webp|avif|gif|svg|ico|woff2?|ttf|eot|json|txt|xml|mp4|webm|map|wasm)$/i.test(p)) {
      return false;
    }
    const accept = String(req.headers.accept || '');
    return accept === '' || accept.includes('text/html') || accept.includes('*/*');
  };

  if (!isProd) {
    // Development mode with Vite middleware (HMR disabled in AI Studio iframe environment)
    const { createServer } = await import('vite');
    const vite = await createServer({
      plugins: [
        {
          name: 'nitro-disable-vite-hmr-ws-client',
          enforce: 'post',
          transform(code, id) {
            if (!id.includes('vite/dist/client/client.mjs') && !id.includes('/@vite/client')) {
              return null;
            }
            const next = code
              .replace(
                'transport.connect(createHMRHandler(handleMessage));',
                '/* HMR WebSocket disabled in middleware mode */'
              )
              .replace(
                'else throw new SendBeforeConnectError("send was called before connect");',
                'else return;'
              )
              .replace(
                'else throw new SendBeforeConnectError("invoke was called before connect");',
                'else return;'
              );
            return next === code ? null : { code: next, map: null };
          }
        }
      ],
      server: {
        middlewareMode: true,
        allowedHosts: true,
        hmr: false,
        ws: false,
        watch: null
      },
      appType: 'custom'
    });
    // Gzip compressible Vite dev modules/deps/CSS so remote preview loads ~80% faster (zero extra packages)
    app.use((req: Request, res: Response, next: NextFunction) => {
      if (req.method !== 'GET') return next();
      const acceptEncoding = String(req.headers['accept-encoding'] || '');
      if (!acceptEncoding.includes('gzip') || req.headers.range) return next();
      const p = req.path || '';
      if (
        p.startsWith('/api/realtime') ||
        p.startsWith('/ws') ||
        /\.(png|jpg|jpeg|webp|avif|gif|ico|woff2?|mp4|webm|pdf|zip)$/i.test(p)
      ) {
        return next();
      }
      const chunks: Buffer[] = [];
      let totalLen = 0;
      const origWrite = res.write.bind(res);
      const origEnd = res.end.bind(res);
      const origWriteHead = res.writeHead.bind(res);
      let bypassed = false;

      const shouldCompress = () => {
        if (res.statusCode === 204 || res.statusCode === 304) return false;
        if (res.getHeader('Content-Encoding')) return false;
        const ct = String(res.getHeader('Content-Type') || '').toLowerCase();
        if (ct.includes('text/event-stream')) return false;
        return (
          ct.includes('javascript') ||
          ct.includes('text/css') ||
          ct.includes('text/html') ||
          ct.includes('application/json') ||
          ct.includes('image/svg+xml')
        );
      };

      const restoreResponse = () => {
        (res as any).writeHead = origWriteHead;
        (res as any).write = origWrite;
        (res as any).end = origEnd;
      };

      const applyWriteHeadArgs = (statusCode: number, reasonOrHeaders?: any, maybeHeaders?: any) => {
        res.statusCode = statusCode;
        const hdrs = typeof reasonOrHeaders === 'object' && reasonOrHeaders !== null
          ? reasonOrHeaders
          : (typeof maybeHeaders === 'object' && maybeHeaders !== null ? maybeHeaders : null);
        if (hdrs) {
          for (const [k, v] of Object.entries(hdrs)) {
            if (v !== undefined) res.setHeader(k, v as any);
          }
        }
      };

      (res as any).writeHead = (statusCode: number, reasonOrHeaders?: any, maybeHeaders?: any) => {
        if (bypassed || res.headersSent) {
          return origWriteHead(statusCode, reasonOrHeaders, maybeHeaders);
        }
        applyWriteHeadArgs(statusCode, reasonOrHeaders, maybeHeaders);
        if (statusCode === 204 || statusCode === 304 || !shouldCompress()) {
          bypassed = true;
          restoreResponse();
          return origWriteHead(statusCode);
        }
        return res;
      };

      const flushRaw = () => {
        bypassed = true;
        restoreResponse();
        for (const chunk of chunks) origWrite(chunk);
        chunks.length = 0;
      };

      (res as any).write = (chunk: any, encoding?: any, cb?: any) => {
        if (bypassed || res.headersSent) return origWrite(chunk, encoding, cb);
        const enc: BufferEncoding = typeof encoding === 'string' ? (encoding as BufferEncoding) : 'utf8';
        const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk ?? ''), enc);
        totalLen += buf.length;
        if (totalLen > 12 * 1024 * 1024) {
          flushRaw();
          return origWrite(buf, cb);
        }
        chunks.push(buf);
        if (typeof encoding === 'function') encoding();
        else if (typeof cb === 'function') cb();
        return true;
      };

      (res as any).end = (chunk?: any, encoding?: any, cb?: any) => {
        if (bypassed || res.headersSent) return origEnd(chunk, encoding, cb);
        if (chunk !== undefined && chunk !== null) {
          const enc: BufferEncoding = typeof encoding === 'string' ? (encoding as BufferEncoding) : 'utf8';
          const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk), enc);
          chunks.push(buf);
          totalLen += buf.length;
        }
        const callback = typeof encoding === 'function' ? encoding : cb;
        const raw = Buffer.concat(chunks);
        chunks.length = 0;
        if (!shouldCompress() || raw.length < 1024) {
          restoreResponse();
          return origEnd(raw, callback);
        }
        zlib.gzip(raw, { level: 4 }, (err, compressed) => {
          restoreResponse();
          if (err || compressed.length >= raw.length) {
            return origEnd(raw, callback);
          }
          if (!res.headersSent) {
            res.setHeader('Content-Encoding', 'gzip');
            res.setHeader('Content-Length', String(compressed.length));
            res.append('Vary', 'Accept-Encoding');
          }
          return origEnd(compressed, callback);
        });
        return res;
      };

      next();
    });

    // Let Vite serve /src/*, /@vite/*, /@react-refresh, /node_modules/*, CSS, and static assets first
    app.use(vite.middlewares);
    app.use(async (req: Request, res: Response, next: NextFunction) => {
      if (!isHtmlPageRequest(req)) return next();
      try {
        const indexPath = path.resolve(__dirname, 'index.html');
        const template = fs.readFileSync(indexPath, 'utf-8');
        const transformed = await vite.transformIndexHtml(req.originalUrl, template);
        const injected = injectSeoMetaIntoHtml(transformed, req, db.getSettings());
        res.status(200)
          .setHeader('Content-Type', 'text/html; charset=utf-8')
          .setHeader('Cache-Control', 'public, max-age=300');
        if (req.method === 'HEAD') {
          return res.end();
        }
        return res.send(injected);
      } catch (err) {
        next(err);
      }
    });
  } else {
    // Production mode: serve static assets without auto-index so HTML routes receive dynamic SEO injection
    app.use(express.static(distPath, { index: false }));
    app.use((req: Request, res: Response, next: NextFunction) => {
      if (!isHtmlPageRequest(req)) {
        return next();
      }
      try {
        const template = fs.readFileSync(path.join(distPath, 'index.html'), 'utf-8');
        const injected = injectSeoMetaIntoHtml(template, req, db.getSettings());
        res.status(200)
          .setHeader('Content-Type', 'text/html; charset=utf-8')
          .setHeader('Cache-Control', 'public, max-age=300');
        if (req.method === 'HEAD') {
          return res.end();
        }
        return res.send(injected);
      } catch (err) {
        next(err);
      }
    });
  }

  // Centralized error handler — never expose internal stack traces to clients
  app.use((err: any, req: Request, res: Response, _next: NextFunction) => {
    const requestId = String((req as any).requestId || '');
    const status = err?.status || err?.statusCode || (err?.type === 'entity.too.large' ? 413 : 500);
    const safeMessage =
      status === 413
        ? 'Request payload exceeds the allowed size limit.'
        : status === 400 && err?.type === 'entity.parse.failed'
        ? 'Malformed JSON payload.'
        : status < 500 && err?.message
        ? String(err.message)
        : 'An unexpected server error occurred. Please try again.';
    if (status >= 500) {
      console.error(`[Server Error][${requestId}]`, err?.message || err);
    }
    res.status(status).json({ success: false, message: safeMessage, requestId: requestId || undefined });
  });

  httpServer.on('error', (err: NodeJS.ErrnoException) => {
    console.error('[HTTP Server Error]', err?.code || err?.message || err);
    if (err?.code === 'EADDRINUSE') {
      console.error(`Port ${PORT} is already in use.`);
      process.exit(1);
    }
  });

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`The Nitro Station server listening on http://0.0.0.0:${PORT}`);
    setImmediate(() => {
      Promise.all([import('./server/db/database'), import('./server/db/supabaseSync')])
        .then(async ([dbMod, syncMod]) => {
          const counts = await syncMod.getSupabaseTableCounts();
          const entries = Object.entries(counts).filter(
            ([name]) => name !== 'todos'
          );
          if (entries.length === 0) {
            return;
          }

          const populatedTables = entries.filter(
            ([, c]) => typeof c === 'number' && c > 0
          );
          const emptyExistingTables = entries
            .filter(([, c]) => c === 0)
            .map(([name]) => name);

          if (populatedTables.length > 0) {
            const restored = await dbMod.db.restoreFromSupabaseNow();
            console.log(
              '[SupabaseRestore] Restored from cloud:',
              restored.ok ? 'success' : 'partial',
              Object.keys(restored.restoredCounts).length,
              'tables'
            );
          }

          if (emptyExistingTables.length > 0) {
            const backfill = await dbMod.db.syncToSupabaseNow({
              onlyTables: new Set(emptyExistingTables),
              reconcileDeletions: false,
            });
            const backfilled = backfill.tables.filter((t) => t.ok && t.attempted > 0);
            const failed = backfill.tables.filter((t) => !t.ok);
            if (backfilled.length > 0) {
              console.log(
                '[SupabaseSync] Backfilled empty tables:',
                backfilled.map((t) => `${t.table}:${t.attempted}`).join(', ')
              );
            }
            if (failed.length > 0) {
              console.warn(
                '[SupabaseSync] Backfill partial issues:',
                failed.map((t) => `${t.table}(${t.error})`).join(', ')
              );
            }
          }

          syncMod.markStartupCloudSyncReady();
        })
        .catch((err) => console.warn('[SupabaseSync] Startup sync/restore skipped:', err?.message || err));
    });
  });

  const shutdown = (signal: string) => {
    console.log(`Received ${signal}, shutting down gracefully...`);
    httpServer.close(() => {
      process.exit(0);
    });
    setTimeout(() => process.exit(0), 5000).unref();
  };

  process.once('SIGTERM', () => shutdown('SIGTERM'));
  process.once('SIGINT', () => shutdown('SIGINT'));
}

process.on('unhandledRejection', (reason) => {
  console.error('[Unhandled Rejection]', reason instanceof Error ? reason.message : reason);
});

startServer().catch((err) => {
  console.error('Fatal error starting server:', err);
  process.exit(1);
});
