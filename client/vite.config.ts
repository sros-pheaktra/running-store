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
        target: 'https://api.glit.store',
        changeOrigin: true,
      },
    },
  },
});