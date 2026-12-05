import { fileURLToPath } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv } from 'vite';

// The dev proxy target comes from API_PROXY_TARGET: the process env (the Playwright run sets it), else
// this app's own .env (see .env.example beside it).
const appDir = fileURLToPath(new URL('.', import.meta.url));
const apiProxyTarget =
  loadEnv('development', appDir, '')['API_PROXY_TARGET'] ?? 'http://localhost:3000';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  server: {
    port: 5173,
    strictPort: true,
    // Browser and API share one origin in development, so the SameSite=Lax cookies of the
    // auth spec work without CORS credentials.
    proxy: { '/api': apiProxyTarget },
  },
});
