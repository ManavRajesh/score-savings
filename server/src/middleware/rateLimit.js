import rateLimit from 'express-rate-limit';
import { AppError } from './errorHandler.js';

function createLimiter({ windowMs, limit }) {
  return rateLimit({
    windowMs,
    limit,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    handler: (_req, _res, next) => {
      next(
        new AppError(
          429,
          'RATE_LIMIT_EXCEEDED',
          'Too many requests, please try again later'
        )
      );
    },
  });
}

export function createRateLimiters(overrides = {}) {
  return {
    getLimiter: createLimiter({
      windowMs: 60_000,
      limit: overrides.getLimit ?? 120,
    }),
    postLimiter: createLimiter({
      windowMs: 60_000,
      limit: overrides.postLimit ?? 30,
    }),
    previewLimiter: createLimiter({
      windowMs: 60_000,
      limit: overrides.previewLimit ?? 120,
    }),
    eventsLimiter: createLimiter({
      windowMs: 60_000,
      limit: overrides.eventsLimit ?? 60,
    }),
  };
}
