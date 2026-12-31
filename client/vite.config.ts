import path from 'path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const SHARE_CRAWLER_PATTERN =
  /TelegramBot|Twitterbot|facebookexternalhit|Discordbot|Slackbot|WhatsApp|LinkedInBot|Googlebot|bingbot|SkypeUriPreview|Iframely/i;

/**
 * Telegram (and other social crawlers) do not execute the SPA, so proxy
 * `/product/:id` preview requests to the Express share route during local dev.
 * Regular browsers still get the normal Vite SPA response.
 */
const productSharePreviewProxy = () => {
  const target = (
    process.env.VITE_SHARE_PROXY_TARGET || 'http://127.0.0.1:5000'
  ).replace(/\/+$/, '');

  return {
    name: 'glit-product-share-preview-proxy',
    configureServer(server: { middlewares: { use: (fn: any) => void } }) {
      server.middlewares.use(async (req: any, res: any, next: () => void) => {
        if (!req.url || req.method !== 'GET') return next();
        if (!/^\/product\/[^/?#]+(?:[/?#]|$)/.test(req.url)) return next();
        const userAgent = String(req.headers?.['user-agent'] || '');
        if (!SHARE_CRAWLER_PATTERN.test(userAgent)) return next();

        try {
          const upstream = await fetch(`${target}${req.url}`, {
            headers: {
              'user-agent': userAgent,
              accept: 'text/html',
            },
          });
          const body = await upstream.text();
          res.statusCode = upstream.status;
          res.setHeader(
            'content-type',
            upstream.headers.get('content-type') || 'text/html; charset=utf-8'
          );
          res.setHeader('cache-control', 'no-store');
          res.end(body);
        } catch {
          next();
        }
      });
    },
  };
};

export default defineConfig({
  plugins: [react(), productSharePreviewProxy()],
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