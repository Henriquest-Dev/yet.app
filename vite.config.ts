import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import { fileURLToPath } from 'node:url'
import { readFileSync } from 'node:fs'

// O endereço pode ter uma pasta (GitHub Pages) ou ser a raiz de um domínio.
const base = process.env.VITE_BASE || '/'

// Os percursos correm com as mesmas regras de segurança do site; só muda o servidor, que ali é fictício.
const csp = /Content-Security-Policy: (.+)/
  .exec(readFileSync('public/_headers', 'utf8'))![1]!
  .replaceAll('wogtwvnnswndzrclphyt', 'teste')

export default defineConfig({
  preview: { headers: { 'Content-Security-Policy': csp } },
  base,
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  plugins: [
    react(),
    VitePWA({
      // Dentro da aplicação Android os ficheiros já estão no telemóvel.
      disable: process.env.VITE_APK === '1',
      registerType: 'prompt',
      includeAssets: ['marca/*.svg', 'icons/*.png'],
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,webp,woff2,webmanifest}'],
        navigateFallback: `${base}index.html`,
        navigateFallbackDenylist: [/\/baixar\//],
        cleanupOutdatedCaches: true,
        importScripts: ['avisos.js'],
      },
      manifest: {
        id: base,
        name: 'Yet.',
        short_name: 'Yet.',
        description: 'O teu ritmo. As tuas metas.',
        lang: 'pt-MZ',
        start_url: base,
        scope: base,
        display: 'standalone',
        background_color: '#FFD600',
        theme_color: '#FFD600',
        icons: [
          { src: `${base}icons/icon-192.png`, sizes: '192x192', type: 'image/png' },
          { src: `${base}icons/icon-512.png`, sizes: '512x512', type: 'image/png' },
          { src: `${base}icons/maskable-512.png`, sizes: '512x512', type: 'image/png', purpose: 'maskable' },
          { src: `${base}marca/Icone.svg`, sizes: 'any', type: 'image/svg+xml' },
        ],
        shortcuts: [
          { name: 'Hoje', url: `${base}hoje`, icons: [{ src: `${base}icons/icon-192.png`, sizes: '192x192' }] },
          {
            name: 'Novo registo',
            url: `${base}criar`,
            icons: [{ src: `${base}icons/icon-192.png`, sizes: '192x192' }],
          },
        ],
      },
    }),
  ],
  test: {
    environment: 'jsdom',
    setupFiles: ['src/test/setup.ts'],
    include: ['src/**/*.test.{ts,tsx}'],
    css: false,
  },
})
