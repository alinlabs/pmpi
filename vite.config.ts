import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';
import {VitePWA} from 'vite-plugin-pwa';

export default defineConfig(() => {
  return {
    plugins: [
      react(),
      tailwindcss(),
      VitePWA({
        registerType: 'autoUpdate',
        includeAssets: [
          'gambar/logo.ico',
          'gambar/logo-1x1.webp',
          'apple-touch-icon.png',
          'pwa-192x192.png',
          'pwa-512x512.png',
          'pwa-maskable-512x512.png',
        ],
        manifest: {
          id: '/',
          name: 'HR PMPI — Portal Dokumen Internal',
          short_name: 'HR PMPI',
          description:
            'Portal manajemen dokumen internal PT Putra Mandiri Perkasa Indonesia untuk Dokumen HRGA & Umum, Job Desk, Database Karyawan, dan Aturan Umum.',
          theme_color: '#ffffff',
          background_color: '#f7f9fc',
          display: 'standalone',
          orientation: 'portrait-primary',
          start_url: '/',
          scope: '/',
          lang: 'id',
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
        strategies: 'injectManifest',
        srcDir: 'src',
        filename: 'sw.ts',
        injectManifest: {
          globPatterns: ['**/*.{js,mjs,css,html,ico,png,webp,svg,woff,woff2,ttf,json,csv}'],
          globIgnores: ['referensi-dokumen-hrga/**', 'referensi-dokumen-umum/**'],
          maximumFileSizeToCacheInBytes: 8 * 1024 * 1024,
        },
        devOptions: {
          enabled: true,
          type: 'module',
          navigateFallback: 'index.html',
        },
      }),
      // In Vite 8 with DISABLE_HMR=true (or iframe environments without WS),
      // vite-plugin-pwa's virtual dev-ready script calls import.meta.hot.send(...)
      // which throws `Cannot read properties of undefined (reading 'send')` inside
      // @vite/client's async transport. This app already registers SW directly via
      // `virtual:pwa-register` in src/main.tsx, so the HMR dev-ready ping is a no-op.
      {
        name: 'pwa-dev-sw-safe-entry',
        apply: 'serve',
        enforce: 'pre',
        resolveId(id) {
          if (id === '/@vite-plugin-pwa/pwa-entry-point-loaded') {
            return '\0/@vite-plugin-pwa/pwa-entry-point-loaded';
          }
          return undefined;
        },
        load(id) {
          if (id === '\0/@vite-plugin-pwa/pwa-entry-point-loaded') {
            return 'export default function registerDevSW() {}\n';
          }
          return undefined;
        },
      },
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(import.meta.dirname, 'dist');
          const srcAssets = path.resolve(import.meta.dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
    ],
    resolve: {
      dedupe: ['react', 'react-dom', 'react-router'],
      alias: {
        '@': path.resolve(import.meta.dirname, '.'),
      },
    },
    optimizeDeps: {
      entries: [
        'index.html',
        'src/main.tsx',
        'src/app/route-config.tsx',
        'src/pages/**/*.tsx',
        'src/sw.ts',
      ],
      include: [
        'react',
        'react-dom',
        'react-dom/client',
        'react/jsx-runtime',
        'react/jsx-dev-runtime',
        'react-router',
        'lucide-react',
        'motion/react',
        'zod',
        'jspdf',
        'jspdf-autotable',
        'pdf-lib',
        'pdfjs-dist',
        'qrcode',
      ],
    },
    server: {
      port: 3000,
      host: '0.0.0.0',
      allowedHosts: true as const,
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
