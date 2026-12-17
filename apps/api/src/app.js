import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import rateLimit from 'express-rate-limit';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { env } from './config/env.js';
import { prisma } from './config/db.js';
import { errorHandler } from './middleware/errorHandler.js';
import authRoutes from './routes/auth.js';
import storefrontRoutes from './routes/storefront.js';
import checkoutRoutes from './routes/checkout.js';
import buyerRoutes from './routes/buyer.js';
import sellerRoutes from './routes/seller.js';
import adminRoutes from './routes/admin.js';
import uploadRoutes from './routes/uploads.js';
import docsRoutes from './routes/docs.js';
import { MEDIA_ROOT } from '../scripts/generate-media.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();

app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' }
  })
);

const allowedOrigins = [env.buyerUrl, env.sellerUrl, env.adminUrl, 'http://127.0.0.1:5173', 'http://127.0.0.1:5174', 'http://127.0.0.1:5175'];
app.use(
  cors({
    origin(origin, cb) {
      if (!origin || allowedOrigins.includes(origin)) return cb(null, true);
      return cb(new Error(`Origin ${origin} not allowed by CORS`));
    },
    credentials: true
  })
);

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: env.isTest || env.nodeEnv === 'development' ? 500 : 60,
  standardHeaders: true,
  legacyHeaders: false
});

const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: env.isTest || env.nodeEnv === 'development' ? 5000 : 600,
  standardHeaders: true,
  legacyHeaders: false
});

app.use(
  express.json({
    limit: '2mb',
    verify(req, _res, buf) {
      req.rawBody = buf.toString('utf8');
    }
  })
);
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());

// Static serving of studio product media & uploaded files
fs.mkdirSync(MEDIA_ROOT, { recursive: true });
fs.mkdirSync(env.uploadDir, { recursive: true });
app.use('/media', express.static(MEDIA_ROOT, { maxAge: '1d' }));
app.use('/uploads', express.static(env.uploadDir, { maxAge: '1d' }));

app.get('/api/v1/health', async (_req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    res.json({
      success: true,
      service: 'cartnest-api',
      version: 'v1',
      database: 'connected',
      timestamp: new Date().toISOString()
    });
  } catch (err) {
    res.status(503).json({
      success: false,
      service: 'cartnest-api',
      database: 'disconnected',
      message: err.message
    });
  }
});

app.use('/api/v1/auth', authLimiter);
app.use('/api/v1', apiLimiter);

app.use('/api/v1', authRoutes);
app.use('/api/v1', storefrontRoutes);
app.use('/api/v1', checkoutRoutes);
app.use('/api/v1', buyerRoutes);
app.use('/api/v1', sellerRoutes);
app.use('/api/v1', adminRoutes);
app.use('/api/v1', uploadRoutes);
app.use('/api/v1', docsRoutes);

app.use('/api/*', (_req, res) => {
  res.status(404).json({ success: false, message: 'API endpoint not found' });
});

app.use(errorHandler);

export default app;
