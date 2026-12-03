import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { cpSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const here = fileURLToPath(new URL('.', import.meta.url));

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

export default defineConfig({
  // Read .env.local from the repo root (one settings file for the whole project).
  envDir: '../..',
  plugins: [
    react(),
    VitePWA({
      registerType: 'prompt',
      includeAssets: ['icon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'Psalter: Songs of Worship',
        short_name: 'Psalter',
        description: 'Worship & praise lyrics, chords, set lists, slides and live sync. Works offline.',
        theme_color: '#14233D',
        background_color: '#14233D',
        display: 'standalone',
        orientation: 'any',
        start_url: '/',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
        navigateFallback: '/index.html',
        runtimeCaching: [
          {
            urlPattern: /^https:\/\/fonts\.(googleapis|gstatic)\.com\/.*/i,
            handler: 'CacheFirst',
            options: { cacheName: 'google-fonts', expiration: { maxEntries: 30, maxAgeSeconds: 60 * 60 * 24 * 365 } },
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
