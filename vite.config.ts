import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { defineConfig, loadEnv } from 'vite';
import { startCleaner } from './server/local-cleaner.js';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, '.', '');
  return {
    plugins: [
      react(),
      tailwindcss(),
      {
        name: 'local-neon-api',
        configureServer(server) {
          process.env.DATABASE_URL = env.DATABASE_URL ?? '';
          process.env.FIREBASE_PROJECT_ID = env.FIREBASE_PROJECT_ID ?? '';
          if (env.DATABASE_URL && server.httpServer) {
            const http = server.httpServer;
            http.once('listening', () => startCleaner(http));
          }
          server.middlewares.use('/api/data', async (req, res) => {
            const { POST } = await import('./api/data.js');
            const chunks = [];
            for await (const chunk of req) chunks.push(chunk);
            const response = await POST(
              new Request('http://localhost/api/data', {
                method: 'POST',
                headers: { authorization: req.headers.authorization ?? '' },
                body: Buffer.concat(chunks),
              }),
            );
            res.writeHead(response.status, Object.fromEntries(response.headers));
            res.end(await response.text());
          });
        },
      },
    ],
    define: {
      global: 'globalThis',
    },
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
        'simple-peer': path.resolve(__dirname, 'node_modules/simple-peer/simplepeer.min.js'),
      },
    },
    build: {
      target: 'esnext',
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (id.includes('node_modules/firebase')) {
              return 'firebase';
            }
            if (id.includes('node_modules/html5-qrcode')) {
              return 'qr-scanner';
            }
            if (id.includes('node_modules/simple-peer') || id.includes('node_modules/readable-stream')) {
              return 'webrtc';
            }
            if (id.includes('node_modules/lucide-react')) {
              return 'lucide';
            }
            if (id.includes('node_modules/motion')) {
              return 'motion';
            }
          },
        },
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modifyâfile watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
    },
  };
});
