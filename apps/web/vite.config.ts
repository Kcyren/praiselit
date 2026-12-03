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
      registerType: 'autoUpdate',
      includeAssets: ['icon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'Psalter — Worship Songs & Chords',
        short_name: 'Psalter',
        description: 'Worship & praise lyrics, chords, set lists, slides and live sync. Works offline.',
        theme_color: '#0E1726',
        background_color: '#0E1726',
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
});
