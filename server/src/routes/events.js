import express, { Router } from 'express';
import { z } from 'zod';
import { getFunnelCounts, insertEvents } from '../db/eventsRepo.js';
import { upsertProfileByDeviceId } from '../db/profilesRepo.js';
import { AppError } from '../middleware/errorHandler.js';

export const EVENT_NAMES = Object.freeze([
  'assessment_started',
  'assessment_completed',
  'action_expanded',
  'progress_viewed',
]);

const uuidSchema = z.string().uuid();

// Strict allowlist ensures no personal or raw financial data can enter events.properties.
const eventPropertiesSchema = z
  .object({
    actionId: z.string().min(1).max(64).optional(),
    expanded: z.boolean().optional(),
    hasSavings: z.boolean().optional(),
    count: z.number().int().min(0).max(1000).optional(),
  })
  .strict()
  .default({});

const eventItemSchema = z
  .object({
    name: z.enum(EVENT_NAMES),
    properties: eventPropertiesSchema.optional().default({}),
  })
  .strict();

const eventsBodySchema = z
  .object({
    deviceId: uuidSchema.optional(),
    events: z.array(eventItemSchema).min(1).max(50),
  })
  .strict();

export function createEventsRouter({ db, getLimiter, eventsLimiter }) {
  const router = Router();
  // Support both standard JSON fetch and text/plain Blob payloads from navigator.sendBeacon.
  const parseBeaconOrJson = express.json({
    limit: '16kb',
    type: ['application/json', 'text/plain'],
  });

  router.post(
    '/v1/events',
    eventsLimiter,
    parseBeaconOrJson,
    async (req, res, next) => {
      try {
        const parsed = eventsBodySchema.parse(req.body);
        const rawDeviceId = req.get('X-Device-Id') ?? parsed.deviceId;
        const deviceCheck = uuidSchema.safeParse(rawDeviceId);

        if (!deviceCheck.success) {
          throw new AppError(
            400,
            'INVALID_DEVICE_ID',
            'A valid UUID device id is required via X-Device-Id header or deviceId'
          );
        }

        if (!db) {
          throw new AppError(
            503,
            'DATABASE_NOT_CONFIGURED',
            'Database is not configured. Set DATABASE_URL and run migrations.'
          );
        }

        const profileId = await upsertProfileByDeviceId(db, deviceCheck.data);
        const accepted = await insertEvents(db, {
          profileId,
          events: parsed.events,
        });

        return res.status(202).json({ accepted });
      } catch (err) {
        return next(err);
      }
    }
  );

  router.get('/v1/funnel', getLimiter, async (_req, res, next) => {
    try {
      if (!db) {
        throw new AppError(
          503,
          'DATABASE_NOT_CONFIGURED',
          'Database is not configured. Set DATABASE_URL and run migrations.'
        );
      }
      const funnel = await getFunnelCounts(db, EVENT_NAMES);
      return res.status(200).json(funnel);
    } catch (err) {
      return next(err);
    }
  });

  return router;
}
