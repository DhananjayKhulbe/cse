import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'));

/** In dev, recompile content/ whenever a Markdown/JSON source changes. */
function contentWatcher(): Plugin {
  return {
    name: 'stack-content-watcher',
    apply: 'serve',
    configureServer(server) {
      const root = fileURLToPath(new URL('./content', import.meta.url));
      server.watcher.add(root);
      server.watcher.on('change', (file) => {
        if (!file.startsWith(root)) return;
        try {
          execFileSync('npx', ['tsx', 'scripts/build-content.ts'], { stdio: 'inherit' });
          server.ws.send({ type: 'full-reload' });
        } catch {
          server.config.logger.error('content build failed — see errors above');
        }
      });
    },
  };
}

export default defineConfig({
  // Relative base: the same build works at a domain root or under /<repo>/ on GitHub Pages.
  base: './',
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
    __BUILD_TIME__: JSON.stringify(new Date().toISOString()),
  },
  build: { target: 'es2022', chunkSizeWarningLimit: 1200, sourcemap: false },
  plugins: [
    react(),
    tailwindcss(),
    contentWatcher(),
    VitePWA({
      strategies: 'injectManifest',
      srcDir: 'src',
      filename: 'sw.ts',
      registerType: 'prompt',
      injectRegister: false,
      injectManifest: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2,webmanifest,json,ico}'],
        maximumFileSizeToCacheInBytes: 12 * 1024 * 1024,
      },
      manifest: {
        id: 'stack-learning',
        name: 'Stack — CS & Engineering',
        short_name: 'Stack',
        description: 'Personal computer science learning platform. Works fully offline.',
        start_url: './',
        scope: './',
        display: 'standalone',
        orientation: 'any',
        background_color: '#09090B',
        theme_color: '#09090B',
        categories: ['education'],
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
          { src: 'icons/icon.svg', sizes: 'any', type: 'image/svg+xml' },
        ],
      },
      devOptions: { enabled: false },
    }),
  ],
  test: { environment: 'node', include: ['tests/**/*.test.ts', 'tests/**/*.test.tsx'], setupFiles: ['tests/setup.ts'] },
} as any);
