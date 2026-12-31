import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import dotenv from 'dotenv';

import productRoutes from './routes/productRoutes';
import checkoutRoutes from './routes/checkoutRoutes';
import webhookRoutes from './routes/webhookRoutes';
import orderRoutes from './routes/orderRoutes';
import reviewRoutes from './routes/reviewRoutes';
import homeRoutes from './routes/homeRoutes';
import adminRoutes from './routes/adminRoutes';
import authRoutes from './routes/authRoutes';
import { productSharePreview } from './controllers/shareController';
import { startPaymentReconciliation } from './services/paymentReconciliation';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 5000;

app.use(helmet());

// CLIENT_URL may contain a comma-separated list of allowed frontend origins.
const configuredOrigins = (process.env.CLIENT_URL || 'http://glit.store')
  .split(',')
  .map((origin) => origin.trim().replace(/\/+$/, ''))
  .filter(Boolean);

const isLocalDevOrigin = (origin: string) =>
  /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i.test(origin);

app.use(
  cors({
    origin(origin, callback) {
      // Allow same-origin and server-to-server requests that send no Origin header.
      if (!origin) return callback(null, true);

      const normalized = origin.replace(/\/+$/, '');
      if (configuredOrigins.includes(normalized)) return callback(null, true);

      // In development, accept the Vite dev server on either localhost or 127.0.0.1,
      // regardless of which port Vite picks. Without this, visiting the app via
      // http://127.0.0.1:5173 or a fallback port like 5174 makes every API call fail.
      if (process.env.NODE_ENV !== 'production' && isLocalDevOrigin(normalized)) {
        return callback(null, true);
      }

      return callback(null, false);
    },
    credentials: true,
  })
);
// Product image uploads are sent as base64 JSON, so allow large payloads.
// Register the parser only once; a second parser without a higher limit cannot fix
// a body that the first one already rejected with 413.
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));
// Health check
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', service: 'running-store-api', timestamp: new Date().toISOString() });
});

// Mount API routes
app.use('/api/products', productRoutes);
app.use('/api/home', homeRoutes);
app.use('/api/checkout', checkoutRoutes);
app.use('/api/webhooks', webhookRoutes);
app.use('/api/orders', orderRoutes);
app.use('/api/reviews', reviewRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/admin', adminRoutes);

// Server-rendered Open Graph tags for shared product/variant links.
// Telegram's preview crawler does not execute the SPA, so this route serves
// metadata (and either the built SPA shell or a redirect to the storefront).
app.get('/product/:id', productSharePreview);

// Return JSON errors for body-parser failures (e.g. oversized uploads or malformed JSON)
// instead of Express's default HTML error page, so the admin UI can display a useful message.
app.use(
  (
    err: any,
    _req: express.Request,
    res: express.Response,
    next: express.NextFunction
  ) => {
    if (res.headersSent) return next(err);

    if (err?.type === 'entity.too.large') {
      return res.status(413).json({
        success: false,
        message: 'Uploaded file is too large. Please choose a smaller image.',
      });
    }

    if (err?.type === 'entity.parse.failed' || err instanceof SyntaxError) {
      return res.status(400).json({
        success: false,
        message: 'Invalid JSON request body.',
      });
    }

    console.error('Unhandled API error:', err);
    return res.status(500).json({
      success: false,
      message: err?.message || 'Internal server error',
    });
  }
);

app.listen(PORT, () => {
  console.log(`🚀 Running Store Express API running on http://localhost:${PORT}`);
  startPaymentReconciliation();
});