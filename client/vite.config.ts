import path from 'path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  server: {
    host: '127.0.0.1',
    port: 5173,
    // Fail loudly instead of silently moving to port 5174, which breaks bookmarks and CORS setup.
    strictPort: true,
    // Allow Cloudflare quick tunnels to serve the Telegram Mini App over HTTPS.
    allowedHosts: ['localhost', '.localhost', '127.0.0.1', '.trycloudflare.com'],
    proxy: {
      '/api': {
        // Local dev runs the Express server from this workspace over plain HTTP on port 5000.
        // Change this to https://api.glit.store only if you explicitly want to
        // test the local frontend against the deployed production API.
        target: 'https://api.glit.store',
        changeOrigin: true,
      },
    },
  },
});