import { Request, Response, NextFunction } from 'express';

/**
 * Explicit allowlist evaluated FIRST so search-engine indexing and social share
 * preview cards always receive the normal page markup and OpenGraph tags.
 */
const ALLOWED_SEARCH_AND_PREVIEW_UA =
  /\b(Googlebot|Google-InspectionTool|Mediapartners-Google|AdsBot-Google|Google-Read-Aloud|Storebot-Google|Bingbot|bingpreview|DuckDuckBot|Slurp|Applebot(?!-Extended)|YandexBot|Baiduspider|WhatsApp|Instagram|Meta-ExternalFetcher|Facebot|facebookcatalog|facebookexternalhit|Slackbot|Slack-ImgProxy|Twitterbot|LinkedInBot|TelegramBot|Discordbot|Pinterestbot|Pinterest|Snapchat|Viber|Line|Kakaotalk|SkypeUriPreview|Signal|Embedly|Iframely|OpenGraph|vkShare|Qwantify)\b/i;

/**
 * Recognized AI training crawlers, LLM fetch agents, and automated HTTP scraping tools.
 */
const AI_AND_SCRAPER_UA =
  /\b(GPTBot|ChatGPT-User|OAI-SearchBot|ClaudeBot|Claude-Web|anthropic-ai|Google-Extended|PerplexityBot|Perplexity-User|CCBot|Bytespider|ByteDance|FacebookBot|Meta-ExternalAgent|Amazonbot|Applebot-Extended|cohere-ai|cohere-training-data-crawler|Diffbot|ImagesiftBot|Omgilibot|Omgili|YouBot|DuckAssistBot|AI2Bot|Scrapy|HTTrack|SiteSucker|Teleport|WebCopier|EmailCollector|python-requests|python-urllib|aiohttp|httpx|curl|wget|Go-http-client|libwww-perl|Java\/|axios\/|node-fetch|undici|Playwright|Puppeteer|HeadlessChrome|PhantomJS)\b/i;

/**
 * Self-contained generic maintenance / holding HTML served to AI scrapers and
 * automated scraping tools. Contains zero app bundle links, API endpoints,
 * route names, or source details.
 */
const DECOY_MAINTENANCE_HTML = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <meta name="robots" content="noindex, nofollow, noarchive, nosnippet, noai, noimageai" />
    <title>Scheduled Maintenance</title>
    <style>
      body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;padding:24px;background:#0a0c10;color:#e5e7eb;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif}
      main{max-width:440px;width:100%;padding:32px;border:1px solid #1f2937;border-radius:12px;background:#11141a;text-align:center}
      h1{margin:0 0 12px;font-size:20px;font-weight:600;letter-spacing:-0.01em}
      p{margin:0;font-size:14px;line-height:1.6;color:#9ca3af}
    </style>
  </head>
  <body>
    <main>
      <h1>Scheduled Maintenance</h1>
      <p>This service is temporarily unavailable while routine platform updates are completed. Please check back later.</p>
    </main>
  </body>
</html>`;

export function isAiOrScraperRequest(req: Request): boolean {
  const userAgent = String(req.headers['user-agent'] || '').trim();
  if (!userAgent) return false;
  if (ALLOWED_SEARCH_AND_PREVIEW_UA.test(userAgent)) {
    return false;
  }
  return AI_AND_SCRAPER_UA.test(userAgent);
}

/**
 * Serves a generic static decoy HTML page to AI crawlers and automated scraping
 * clients requesting HTML pages, while never poisoning shared caches or blocking
 * APIs, static assets, robots.txt, or search engine indexers.
 */
export function botDecoyMiddleware(req: Request, res: Response, next: NextFunction): void {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    return next();
  }

  const p = req.path || '/';
  // Always let API routes, robots.txt, favicon, and direct static assets pass through their own handlers
  if (
    p.startsWith('/api') ||
    p === '/robots.txt' ||
    p === '/og-preview.jpg' ||
    p === '/favicon.ico' ||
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
    return next();
  }

  // Only intercept document/HTML requests (or extensionless SPA routes)
  const accept = String(req.headers.accept || '');
  const looksLikeAsset = /\.(js|mjs|cjs|ts|tsx|jsx|css|scss|less|png|jpg|jpeg|webp|avif|gif|svg|ico|woff2?|ttf|eot|json|txt|xml|mp4|webm|map|wasm)$/i.test(p);
  if (looksLikeAsset) {
    return next();
  }
  const wantsHtml = accept === '' || accept.includes('text/html') || accept.includes('*/*');
  if (!wantsHtml) {
    return next();
  }

  res.setHeader('Vary', 'User-Agent');

  if (isAiOrScraperRequest(req)) {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    res.setHeader('X-Robots-Tag', 'noindex, nofollow, noarchive, noai, noimageai');
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.status(200).send(DECOY_MAINTENANCE_HTML);
    return;
  }

  // Allow search engine indexing while opting out of AI training datasets
  res.setHeader('X-Robots-Tag', 'index, follow, noai, noimageai');
  next();
}

const HARD_SCRAPER_SUBMIT_UA =
  /\b(Scrapy|HTTrack|SiteSucker|Teleport|WebCopier|EmailCollector|python-urllib)\b/i;

/**
 * Lightweight bot-abuse check for public form/mutation API routes.
 * Checks hidden honeypot fields and blocks known bulk scraping clients without
 * adding friction for real customers or breaking health checks.
 */
export function detectSubmissionBot(req: Request): string | null {
  const body = req.body && typeof req.body === 'object' ? req.body : {};
  const honeypotFields = ['website', 'company_url', '_hp', 'hp_field'];
  for (const field of honeypotFields) {
    const val = (body as Record<string, unknown>)[field];
    if (typeof val === 'string' && val.trim().length > 0) {
      return 'honeypot_triggered';
    }
  }
  const userAgent = String(req.headers['user-agent'] || '').trim();
  if (userAgent && HARD_SCRAPER_SUBMIT_UA.test(userAgent)) {
    return 'scraper_ua';
  }
  return null;
}
