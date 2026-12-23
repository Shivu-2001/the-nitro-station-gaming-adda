import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import {defineConfig, loadEnv} from 'vite';
import {VitePWA} from 'vite-plugin-pwa';

function isValidHttpUrl(val?: string): val is string {
  if (!val) return false;
  try {
    const u = new URL(val.trim());
    return u.protocol === 'http:' || u.protocol === 'https:';
  } catch {
    return false;
  }
}

function isValidPublishableKey(val?: string): val is string {
  if (!val) return false;
  const trimmed = val.trim();
  return trimmed.startsWith('sb_publishable_') || trimmed.startsWith('eyJ');
}

export default defineConfig(({mode}) => {
  const fileEnv = loadEnv(mode, process.cwd(), '');
  const rawViteUrl = (process.env.VITE_SUPABASE_URL || fileEnv.VITE_SUPABASE_URL || '').trim();
  const rawServerUrl = (process.env.SUPABASE_URL || fileEnv.SUPABASE_URL || '').trim();
  const publicSupabaseUrl = isValidHttpUrl(rawViteUrl)
    ? rawViteUrl
    : isValidHttpUrl(rawServerUrl)
      ? rawServerUrl
      : '';
  const keyCandidates = [
    process.env.VITE_SUPABASE_PUBLISHABLE_KEY,
    fileEnv.VITE_SUPABASE_PUBLISHABLE_KEY,
    process.env.SUPABASE_PUBLISHABLE_KEY,
    fileEnv.SUPABASE_PUBLISHABLE_KEY,
  ];
  const publicSupabaseKey = (keyCandidates.find(isValidPublishableKey) || '').trim();

  const define: Record<string, string> = {};
  if (publicSupabaseUrl) {
    define['import.meta.env.VITE_SUPABASE_URL'] = JSON.stringify(publicSupabaseUrl);
  }
  if (publicSupabaseKey) {
    define['import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY'] = JSON.stringify(publicSupabaseKey);
  }

  return {
    plugins: [
      react(),
      tailwindcss(),
      VitePWA({
        registerType: 'autoUpdate',
        includeAssets: ['icon.svg', 'apple-touch-icon.png', 'pwa-192x192.png', 'pwa-512x512.png'],
        manifest: {
          id: '/',
          name: 'The Nitro Station – Gaming Adda',
          short_name: 'NitroStation',
          description: 'PS5 lounges, racing simulator, and VR arena bookings in Hubballi with offline booking pass access.',
          theme_color: '#050811',
          background_color: '#050811',
          display: 'standalone',
          start_url: '/',
          scope: '/',
          icons: [
            {
              src: '/pwa-192x192.png',
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-maskable-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
        },
        workbox: {
          globPatterns: [
            'index.html',
            'assets/index-*.css',
            'assets/index-*.js',
            'assets/vendor-react-*.js',
            'assets/rolldown-runtime-*.js',
            'assets/safeBrowser-*.js',
          ],
          globIgnores: [
            '**/assets/aistudio/**',
            '**/assets/AdminDashboard-*.js',
            '**/assets/AdminLogin-*.js',
            '**/assets/vendor-charts-*.js',
            '**/assets/vendor-pdf-*.js',
            '**/assets/vendor-qr-*.js',
            '**/assets/vendor-three-*.js',
            '**/assets/vendor-maps-*.js',
            '**/favicon.ico',
            '**/og-preview.jpg',
          ],
          maximumFileSizeToCacheInBytes: 2 * 1024 * 1024,
          navigateFallbackDenylist: [/^\/api\//],
          runtimeCaching: [
            {
              urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'google-fonts-cache',
                expiration: { maxEntries: 10, maxAgeSeconds: 60 * 60 * 24 * 365 },
                cacheableResponse: { statuses: [0, 200] },
              },
            },
            {
              urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'gstatic-fonts-cache',
                expiration: { maxEntries: 10, maxAgeSeconds: 60 * 60 * 24 * 365 },
                cacheableResponse: { statuses: [0, 200] },
              },
            },
            {
              urlPattern: ({ url }) =>
                url.origin === self.location.origin &&
                /^\/assets\/.+\.(?:js|css)$/i.test(url.pathname),
              handler: 'StaleWhileRevalidate',
              options: {
                cacheName: 'nitro-chunks-cache',
                expiration: { maxEntries: 30, maxAgeSeconds: 60 * 60 * 24 * 7 },
                cacheableResponse: { statuses: [0, 200] },
              },
            },
            {
              urlPattern: ({ url }) =>
                url.origin === self.location.origin &&
                (/\.(?:jpg|jpeg|png|webp|avif)$/i.test(url.pathname)),
              handler: 'CacheFirst',
              options: {
                cacheName: 'nitro-images-cache',
                expiration: { maxEntries: 24, maxAgeSeconds: 60 * 60 * 24 * 14 },
                cacheableResponse: { statuses: [0, 200] },
              },
            },
          ],
        },
        devOptions: {
          enabled: false,
          type: 'module',
        },
      }),
    ],
    define,
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    build: {
      sourcemap: false,
      minify: 'esbuild',
      rollupOptions: {
        output: {
          manualChunks(id: string) {
            if (!id.includes('node_modules')) return undefined;
            if (id.includes('react-dom') || id.includes('/react/') || id.includes('scheduler')) return 'vendor-react';
            if (id.includes('three')) return 'vendor-three';
            if (id.includes('recharts') || id.includes('d3-')) return 'vendor-charts';
            if (id.includes('jspdf') || id.includes('html2canvas')) return 'vendor-pdf';
            if (id.includes('@supabase')) return 'vendor-supabase';
            if (id.includes('motion') || id.includes('gsap') || id.includes('lenis')) return 'vendor-motion';
            if (id.includes('lucide-react')) return 'vendor-icons';
            if (id.includes('@vis.gl') || id.includes('google-maps')) return 'vendor-maps';
            if (id.includes('qrcode') || id.includes('jsqr')) return 'vendor-qr';
            return 'vendor-misc';
          },
        },
      },
    },
    server: {
      allowedHosts: true as const,
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
