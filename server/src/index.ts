import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import dotenv from 'dotenv';

import productRoutes from './routes/productRoutes';
import checkoutRoutes from './routes/checkoutRoutes';
import webhookRoutes from './routes/webhookRoutes';
import orderRoutes from './routes/orderRoutes';
import adminRoutes from './routes/adminRoutes';
import authRoutes from './routes/authRoutes';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 5000;

app.use(helmet());
app.use(
  cors({
    origin: process.env.CLIENT_URL || 'http://localhost:5173',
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
app.use('/api/checkout', checkoutRoutes);
app.use('/api/webhooks', webhookRoutes);
app.use('/api/orders', orderRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/admin', adminRoutes);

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
});