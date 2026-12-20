import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { pool as defaultPool } from './db/pool.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { createRateLimiters } from './middleware/rateLimit.js';
import { createAssessmentsRouter } from './routes/assessments.js';
import { configRouter } from './routes/config.js';
import { createEventsRouter } from './routes/events.js';
import { createHealthRouter } from './routes/health.js';
import { createPreviewRouter } from './routes/preview.js';
import { createProgressRouter } from './routes/progress.js';

function normalizeOrigin(origin) {
  return origin ? origin.trim().replace(/\/+$/, '') : '';
}

function buildAllowedOrigins() {
  const origins = new Set();

  for (const origin of (
    process.env.CLIENT_ORIGIN || 'http://localhost:5173'
  ).split(',')) {
    const normalized = normalizeOrigin(origin);
    if (normalized) {
      origins.add(normalized);
    }
  }

  if (process.env.VERCEL_URL) {
    origins.add(`https://${process.env.VERCEL_URL}`);
  }
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL) {
    origins.add(`https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`);
  }

  return origins;
}

export function createApp({ db = defaultPool, rateLimits } = {}) {
  const app = express();
  // Trust the first proxy hop (Vercel / Render / Railway) so rate limiting uses client IP.
  app.set('trust proxy', 1);

  const allowedOrigins = buildAllowedOrigins();
  const { getLimiter, postLimiter, previewLimiter, eventsLimiter } =
    createRateLimiters(rateLimits);

  app.use(helmet());
  app.use(
    cors({
      origin(origin, callback) {
        if (!origin || allowedOrigins.has(normalizeOrigin(origin))) {
          return callback(null, true);
        }
        return callback(null, false);
      },
      methods: ['GET', 'POST', 'PATCH', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'X-Device-Id', 'Idempotency-Key'],
    })
  );
  app.use(express.json({ limit: '16kb' }));

  app.use(createHealthRouter(db));
  app.use(getLimiter, configRouter);
  app.use(createPreviewRouter({ previewLimiter }));
  app.use(createAssessmentsRouter({ db, getLimiter, postLimiter }));
  app.use(createProgressRouter({ db, getLimiter }));
  app.use(createEventsRouter({ db, getLimiter, eventsLimiter }));

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
