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

export function createApp({ db = defaultPool, rateLimits } = {}) {
  const app = express();

  const clientOrigin = (
    process.env.CLIENT_ORIGIN || 'http://localhost:5173'
  )
    .trim()
    .replace(/\/+$/, '');
  const { getLimiter, postLimiter, previewLimiter, eventsLimiter } =
    createRateLimiters(rateLimits);

  app.use(helmet());
  app.use(
    cors({
      origin: clientOrigin,
      methods: ['GET', 'POST', 'OPTIONS'],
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
