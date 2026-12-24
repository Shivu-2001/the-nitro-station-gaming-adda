import { Request } from 'express';
import { BusinessSettings } from '../../shared/types';

export const DEFAULT_PREVIEW_TITLE = 'The Nitro Station – Gaming Adda | Hubballi';
export const DEFAULT_PREVIEW_DESCRIPTION =
  'PS5 lounges, direct-drive racing simulator, and room-scale VR arena at Channamma Arcade, Vidya Nagar, Hubballi. Sessions from ₹120 an hour. Open daily from 11:00 AM.';
export const DEFAULT_OG_IMAGE_PATH = '/og-preview.jpg?v=2';

const LEGACY_SEED_TITLES = new Set([
  'The Nitro Station – Gaming Adda | Hubli',
  'The Nitro Station - Gaming Adda | Hubli',
]);
const LEGACY_SEED_DESCRIPTIONS = new Set([
  'ENTER THE GAME. OWN THE VICTORY. Hubli’s top-tier gaming lounge with PS5s, Racing Simulator cockpit, VR Gaming, and Multiplayer stations.',
  "ENTER THE GAME. OWN THE VICTORY. Hubli's top-tier gaming lounge with PS5s, Racing Simulator cockpit, VR Gaming, and Multiplayer stations.",
]);

export function normalizeLegacyPreviewDefaults(settings?: Partial<BusinessSettings> | null): {
  websiteTitle: string;
  metaDescription: string;
  ogImageUrl: string;
} {
  const rawTitle = String(settings?.websiteTitle || '').trim();
  const rawDesc = String(settings?.metaDescription || '').trim();
  const websiteTitle =
    !rawTitle || LEGACY_SEED_TITLES.has(rawTitle) ? DEFAULT_PREVIEW_TITLE : rawTitle;
  const metaDescription =
    !rawDesc || LEGACY_SEED_DESCRIPTIONS.has(rawDesc) ? DEFAULT_PREVIEW_DESCRIPTION : rawDesc;
  const rawOg = sanitizePreviewImageUrl(settings?.ogImageUrl);
  const ogImageUrl = rawOg === '/og-preview.jpg' ? DEFAULT_OG_IMAGE_PATH : rawOg;
  return { websiteTitle, metaDescription, ogImageUrl };
}

function escapeHtmlAttr(raw: string): string {
  return String(raw || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function safeJsonForScript(data: unknown): string {
  return JSON.stringify(data)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026');
}

export function sanitizePreviewImageUrl(raw?: string): string {
  const val = String(raw || '').trim();
  if (!val) return DEFAULT_OG_IMAGE_PATH;
  // Allow clean single-slash relative paths (reject protocol-relative `//`)
  if (val.startsWith('/') && !val.startsWith('//') && !val.includes('\\')) {
    return val.slice(0, 500);
  }
  try {
    const parsed = new URL(val);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString().slice(0, 500);
    }
  } catch {
    // invalid URL falls back to default banner
  }
  return DEFAULT_OG_IMAGE_PATH;
}

export function resolveRequestOrigin(req: Request): string {
  const xfProto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim().toLowerCase();
  const rawHost = String(req.headers['x-forwarded-host'] || req.headers.host || '')
    .split(',')[0]
    .trim();
  const safeHost = /^[a-zA-Z0-9.-]+(:\d{1,5})?$/.test(rawHost) ? rawHost : '';
  const hostnameOnly = safeHost.split(':')[0].toLowerCase();
  const isLocalHost =
    !hostnameOnly ||
    hostnameOnly === 'localhost' ||
    hostnameOnly === '127.0.0.1' ||
    hostnameOnly === '::1';

  // Prefer the actual public request host so custom domains (e.g. *.ai.studio) emit
  // matching canonical, og:url, and og:image URLs instead of an internal Cloud Run host.
  if (safeHost && !isLocalHost) {
    const isHttpsHost =
      xfProto === 'https' ||
      req.secure ||
      hostnameOnly.endsWith('.ai.studio') ||
      hostnameOnly.endsWith('.run.app');
    return `${isHttpsHost ? 'https' : 'http'}://${safeHost}`;
  }

  const envUrl = String(process.env.APP_URL || '').trim().replace(/\/$/, '');
  if (envUrl) {
    try {
      const parsed = new URL(envUrl);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        return parsed.origin;
      }
    } catch {
      // fall through to request headers
    }
  }

  const proto = xfProto === 'https' || req.secure ? 'https' : 'http';
  return `${proto}://${safeHost || 'localhost:3000'}`;
}

function toAbsoluteUrl(origin: string, urlOrPath: string): string {
  if (/^https?:\/\//i.test(urlOrPath)) return urlOrPath;
  return `${origin}${urlOrPath.startsWith('/') ? '' : '/'}${urlOrPath}`;
}

function buildSeoHeadBlock(req: Request, settings?: Partial<BusinessSettings> | null): string {
  const origin = resolveRequestOrigin(req);
  const safePath = (req.path || '/').startsWith('/') ? req.path : '/';
  const canonicalUrl = `${origin}${safePath}`;

  const resolved = normalizeLegacyPreviewDefaults(settings);
  const title = resolved.websiteTitle.slice(0, 120) || DEFAULT_PREVIEW_TITLE;
  const description = resolved.metaDescription.slice(0, 320) || DEFAULT_PREVIEW_DESCRIPTION;
  const imagePathOrUrl = resolved.ogImageUrl;
  const absoluteImageUrl = toAbsoluteUrl(origin, imagePathOrUrl);
  const imageType = /\.png(\?|$)/i.test(absoluteImageUrl)
    ? 'image/png'
    : /\.webp(\?|$)/i.test(absoluteImageUrl)
    ? 'image/webp'
    : 'image/jpeg';

  const siteName = (settings?.businessName || 'The Nitro Station – Gaming Adda').trim();
  const imageAlt = `${siteName} — PS5 lounges, racing simulator, and VR arena in Hubballi`;

  const phone = String(settings?.phone || '+91 8088147099').trim();
  const normalizedPhone = phone.startsWith('+') ? phone : `+91${phone.replace(/\D/g, '').slice(-10)}`;
  const sameAs: string[] = [];
  if (settings?.instagramUrl && /^https?:\/\//i.test(settings.instagramUrl)) {
    sameAs.push(settings.instagramUrl.trim());
  }
  if (settings?.googleMapsUrl && /^https?:\/\//i.test(settings.googleMapsUrl)) {
    sameAs.push(settings.googleMapsUrl.trim());
  }

  const structuredData = {
    '@context': 'https://schema.org',
    '@type': 'EntertainmentBusiness',
    name: siteName,
    description,
    url: origin,
    image: absoluteImageUrl,
    telephone: normalizedPhone,
    priceRange: '₹120–₹500',
    address: {
      '@type': 'PostalAddress',
      streetAddress: 'Shop No. 6, Channamma Arcade, Prashant Layout, Vidya Nagar',
      addressLocality: 'Hubballi',
      addressRegion: 'Karnataka',
      postalCode: '580031',
      addressCountry: 'IN',
    },
    openingHoursSpecification: [
      {
        '@type': 'OpeningHoursSpecification',
        dayOfWeek: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'],
        opens: '11:00',
        closes: '23:00',
      },
    ],
    ...(sameAs.length > 0 ? { sameAs } : {}),
  };

  const t = escapeHtmlAttr(title);
  const d = escapeHtmlAttr(description);
  const img = escapeHtmlAttr(absoluteImageUrl);
  const alt = escapeHtmlAttr(imageAlt);
  const sn = escapeHtmlAttr(siteName);
  const url = escapeHtmlAttr(canonicalUrl);
  const isHttps = absoluteImageUrl.startsWith('https://');

  const lines = [
    `<title>${t}</title>`,
    `<meta name="description" content="${d}" />`,
    `<link rel="canonical" href="${url}" />`,
    `<meta property="og:type" content="website" />`,
    `<meta property="og:locale" content="en_IN" />`,
    `<meta property="og:site_name" content="${sn}" />`,
    `<meta property="og:url" content="${url}" />`,
    `<meta property="og:title" content="${t}" />`,
    `<meta property="og:description" content="${d}" />`,
    `<meta property="og:image" content="${img}" />`,
    ...(isHttps ? [`<meta property="og:image:secure_url" content="${img}" />`] : []),
    `<meta property="og:image:type" content="${escapeHtmlAttr(imageType)}" />`,
    `<meta property="og:image:width" content="1200" />`,
    `<meta property="og:image:height" content="630" />`,
    `<meta property="og:image:alt" content="${alt}" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
    `<meta name="twitter:title" content="${t}" />`,
    `<meta name="twitter:description" content="${d}" />`,
    `<meta name="twitter:image" content="${img}" />`,
    `<meta name="twitter:image:alt" content="${alt}" />`,
    `<script type="application/ld+json">${safeJsonForScript(structuredData)}</script>`,
  ];

  return `<!-- NITRO_SEO_START -->\n    ${lines.join('\n    ')}\n    <!-- NITRO_SEO_END -->`;
}

/**
 * Replaces the marked SEO block inside index.html with freshly escaped,
 * request-aware OpenGraph, Twitter Card, canonical, and JSON-LD tags.
 */
export function injectSeoMetaIntoHtml(
  html: string,
  req: Request,
  settings?: Partial<BusinessSettings> | null
): string {
  const block = buildSeoHeadBlock(req, settings);
  if (html.includes('<!-- NITRO_SEO_START -->') && html.includes('<!-- NITRO_SEO_END -->')) {
    return html.replace(/<!-- NITRO_SEO_START -->[\s\S]*?<!-- NITRO_SEO_END -->/, block);
  }
  return html.replace('</head>', `    ${block}\n  </head>`);
}
