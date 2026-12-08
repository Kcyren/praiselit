import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { cpSync, readFileSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const here = fileURLToPath(new URL('.', import.meta.url));
const nodeModules = `${here}../../node_modules`;

/**
 * The photo text reader (Tesseract) is served from our own site at /ocr/, not a CDN, so after the
 * first photo import it's cached and works offline. Not precached: only people who import photos download it.
 */
const OCR_FILES: Record<string, string> = {
  'worker.min.js': `${nodeModules}/tesseract.js/dist/worker.min.js`,
  'tesseract-core-lstm.wasm.js': `${nodeModules}/tesseract.js-core/tesseract-core-lstm.wasm.js`,
  'tesseract-core-simd-lstm.wasm.js': `${nodeModules}/tesseract.js-core/tesseract-core-simd-lstm.wasm.js`,
};
function ocrAssets(): Plugin {
  return {
    name: 'psalter-ocr-assets',
    configureServer(server) {
      server.middlewares.use('/ocr', (req, res, next) => {
        const src = OCR_FILES[(req.url ?? '').replace(/^\//, '').split('?')[0]!];
        if (!src) return next();
        res.setHeader('Content-Type', 'text/javascript');
        res.end(readFileSync(src));
      });
    },
    generateBundle() {
      for (const [name, src] of Object.entries(OCR_FILES)) this.emitFile({ type: 'asset', fileName: `ocr/${name}`, source: readFileSync(src) });
    },
  };
}

/**
 * On Vercel, also copy the finished site to <repo>/dist, so the deploy works whether the
 * project's Root Directory is the repo root or apps/web (both then have a "dist" folder).
 */
function copyToRepoRoot(): Plugin {
  return {
    name: 'psalter-copy-dist',
    apply: 'build',
    enforce: 'post',
    closeBundle: {
      sequential: true,
      order: 'post',
      handler() {
        if (!process.env.VERCEL) return;
        const from = `${here}dist`;
        const to = `${here}../../dist`;
        rmSync(to, { recursive: true, force: true });
        cpSync(from, to, { recursive: true });
        console.log(`Copied build to ${to}`);
      },
    },
  };
}

const APP_VERSION: string = JSON.parse(readFileSync(`${here}../../package.json`, 'utf8')).version;

export default defineConfig({
  define: { __APP_VERSION__: JSON.stringify(APP_VERSION) },
  // Read .env.local from the repo root (one settings file for the whole project).
  envDir: '../..',
  plugins: [
    react(),
    ocrAssets(),
    VitePWA({
      registerType: 'prompt',
      includeAssets: ['icon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'Psalter: Songs of Worship',
        short_name: 'Psalter',
        description: 'Worship & praise lyrics, chords, set lists, slides and live sync. Works offline.',
        theme_color: '#1C1C1E',
        background_color: '#14233D',
        display: 'standalone',
        orientation: 'any',
        id: '/',
        start_url: '/',
        scope: '/',
        lang: 'en',
        dir: 'ltr',
        categories: ['music', 'lifestyle', 'education'],
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          // Full-bleed version so Android's round/squircle masks never cut the mark.
          { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
        // Long-press the app icon for these.
        shortcuts: [
          { name: 'Library', short_name: 'Library', url: '/library', icons: [{ src: 'icon-192.png', sizes: '192x192' }] },
          { name: 'Lineups', short_name: 'Lineups', url: '/lineups', icons: [{ src: 'icon-192.png', sizes: '192x192' }] },
          { name: 'Lead a service', short_name: 'Lead', url: '/live', icons: [{ src: 'icon-192.png', sizes: '192x192' }] },
          { name: 'Studio (tuner & metronome)', short_name: 'Studio', url: '/studio', icons: [{ src: 'icon-192.png', sizes: '192x192' }] },
        ],
        // Shown in the install dialog and app stores.
        screenshots: [
          { src: 'screenshots/phone-song.png', sizes: '390x844', type: 'image/png', form_factor: 'narrow', label: 'Lyrics and chords with transpose' },
          { src: 'screenshots/wide-song.png', sizes: '1280x720', type: 'image/png', form_factor: 'wide', label: 'Psalter on a laptop or tablet' },
        ],
      },
      workbox: {
        // .mjs = the PDF reader's worker (song-sheet import works offline).
        globPatterns: ['**/*.{js,mjs,css,html,svg,png,woff2}'],
        // Store screenshots are only for the install dialog; the photo reader is cached on first use (below).
        globIgnores: ['screenshots/**', 'ocr/**'],
        maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
        navigateFallback: '/index.html',
        // Real files opened as pages (the hub download) must not become the app.
        navigateFallbackDenylist: [/\.zip$/],
        runtimeCaching: [
          {
            urlPattern: /^https:\/\/fonts\.(googleapis|gstatic)\.com\/.*/i,
            handler: 'CacheFirst',
            options: { cacheName: 'google-fonts', expiration: { maxEntries: 30, maxAgeSeconds: 60 * 60 * 24 * 365 } },
          },
          {
            // Photo text reader + its English language data: kept after the first photo import.
            urlPattern: ({ url }) => url.pathname.startsWith('/ocr/') || /^\/npm\/@tesseract\.js-data\//.test(url.pathname),
            handler: 'CacheFirst',
            options: { cacheName: 'ocr', expiration: { maxEntries: 10 } },
          },
          {
            urlPattern: /^https:\/\/.*\.supabase\.co\/storage\/.*/i,
            handler: 'CacheFirst',
            options: { cacheName: 'backgrounds', expiration: { maxEntries: 100 } },
          },
        ],
      },
    }),
    // Must stay last: runs after the PWA plugin has written sw.js.
    copyToRepoRoot(),
  ],
  server: { host: true, port: 5173 },
  build: {
    rollupOptions: {
      output: {
        // Libraries change rarely: keep them in their own cached files so app updates download less.
        manualChunks: (id) => {
          if (!id.includes('node_modules')) return undefined;
          if (/[\\/](react|react-dom|scheduler|react-router|react-router-dom|@remix-run)[\\/]/.test(id)) return 'vendor-react';
          if (/[\\/](dexie|zustand|minisearch|lz-string)[\\/]/.test(id)) return 'vendor-data';
          if (/[\\/]lucide-react[\\/]/.test(id)) return 'vendor-icons';
          return undefined;
        },
      },
    },
  },
});
