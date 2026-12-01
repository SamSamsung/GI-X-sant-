import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';
import { viteSingleFile } from 'vite-plugin-singlefile';

// `--mode demo` : build autonome en un seul fichier HTML (moteur embarqué, sans serveur) pour la démo.
export default defineConfig(({ mode }) => ({
  plugins: [
    react(),
    mode === 'demo'
      ? viteSingleFile()
      : VitePWA({
          registerType: 'autoUpdate',
          includeAssets: ['icon.svg'],
          manifest: {
            name: 'GIX Santé',
            short_name: 'GIX',
            description: 'Ton suivi santé au quotidien : sommeil, récupération, nutrition.',
            lang: 'fr',
            start_url: '/',
            display: 'standalone',
            orientation: 'portrait',
            background_color: '#F5F7F5',
            theme_color: '#F5F7F5',
            icons: [
              { src: 'icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' },
              { src: 'icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'maskable' },
            ],
          },
          workbox: { navigateFallbackDenylist: [/^\/api\//], globPatterns: ['**/*.{js,css,html,svg,woff2}'] },
        }),
  ],
  define: { __DEMO__: JSON.stringify(mode === 'demo') },
  build: { outDir: mode === 'demo' ? 'dist-demo' : 'dist', chunkSizeWarningLimit: 2000 },
  server: { port: 5173, host: true, proxy: { '/api': 'http://localhost:8787' } },
}));
