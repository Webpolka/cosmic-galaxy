import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

const repository = process.env.GITHUB_REPOSITORY;
const inferredBase = repository ? `/${repository.split('/')[1]}/` : '/';
const base = process.env.BASE_PATH || inferredBase;

export default defineConfig({
  base,
  // The existing assets folder becomes the public directory, so the supplied
  // logo, icons and ship art ship as-is without duplication.
  publicDir: 'assets',
  build: {
    target: 'es2019',
    chunkSizeWarningLimit: 1200,
  },
  server: {
    port: 5173,
  },
  preview: {
    port: 4173,
  },
  plugins: [
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: 'auto',
      includeAssets: ['icons/favicon.ico', 'icons/apple-touch-icon.png'],
      manifest: {
        name: 'Cosmic Galaxy',
        short_name: 'Cosmic Galaxy',
        description:
          'A neon deep-space arcade shooter. Pilot the last starfighter, master the overdrive cannon and unleash the missile.',
        theme_color: '#040817',
        background_color: '#03050f',
        display: 'standalone',
        orientation: 'landscape',
        start_url: '.',
        scope: '.',
        categories: ['games', 'entertainment'],
        icons: [
          {
            src: 'icons/android-chrome-192x192.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: 'icons/android-chrome-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: 'icons/maskable-192x192.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'maskable',
          },
          {
            src: 'icons/maskable-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,ico,png,svg,json,webmanifest}'],
        cleanupOutdatedCaches: true,
        clientsClaim: true,
        skipWaiting: true,
        runtimeCaching: [
          {
            urlPattern:
              /^https:\/\/cdn\.jsdelivr\.net\/gh\/Webpolka\/cosmic-game-assets@v1\.0\.0\/music\/.*\.mp3$/,
            handler: 'CacheFirst',
            options: {
              cacheName: 'cosmic-galaxy-music',
              expiration: {
                maxEntries: 10,
                maxAgeSeconds: 60 * 60 * 24 * 30,
              },
              cacheableResponse: {
                statuses: [0, 200],
              },
              rangeRequests: true,
            },
          },
        ],
      },
      devOptions: {
        enabled: false,
      },
    }),
  ],
});
