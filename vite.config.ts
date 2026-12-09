/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';
import { VitePWA } from 'vite-plugin-pwa';
import { fileURLToPath, URL } from 'node:url';

const src = (p: string) => fileURLToPath(new URL(`./src/${p}`, import.meta.url));

export default defineConfig({
  // GitHub Pages serves the site under /<repo>/; the deploy workflow sets BASE_PATH.
  base: process.env.BASE_PATH ?? '/',
  plugins: [
    preact(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icons/*.svg'],
      manifest: {
        name: 'Facet',
        short_name: 'Facet',
        description: 'An idle game about opening gem packs.',
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#0b0a12',
        theme_color: '#0b0a12',
        icons: [
          { src: 'icons/icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' },
          {
            src: 'icons/icon-maskable.svg',
            sizes: 'any',
            type: 'image/svg+xml',
            purpose: 'maskable',
          },
        ],
      },
      workbox: { globPatterns: ['**/*.{js,css,html,svg,woff2,ogg,mp3}'] },
    }),
  ],
  resolve: {
    alias: {
      '@facet/content': src('content/index.ts'),
      '@facet/engine': src('engine/index.ts'),
      '@facet/persistence': src('persistence/index.ts'),
      '@facet/ui': src('ui'),
    },
  },
  build: {
    target: 'es2022',
    sourcemap: true,
    rollupOptions: {
      input: {
        main: fileURLToPath(new URL('./index.html', import.meta.url)),
        // WP7 art gallery: a separate page, not shipped in the game's JS.
        gallery: fileURLToPath(new URL('./gallery.html', import.meta.url)),
      },
    },
  },
  test: {
    environment: 'jsdom',
    include: ['src/**/*.test.{ts,tsx}'],
    setupFiles: ['./vitest.setup.ts'],
    coverage: {
      provider: 'v8',
      include: ['src/**/*.{ts,tsx}'],
      exclude: ['src/**/*.test.{ts,tsx}', 'src/ui/main.tsx'],
      reporter: ['text', 'lcov'],
    },
  },
});
