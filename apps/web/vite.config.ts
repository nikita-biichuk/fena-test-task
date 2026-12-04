import { fileURLToPath } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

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
    // The Playwright run points it at its own api (tools/e2e); everywhere else it is port 3000.
    proxy: { '/api': process.env['API_PROXY_TARGET'] ?? 'http://localhost:3000' },
  },
});
