import { z } from 'zod';
import { upsertProfileByDeviceId } from '../db/profilesRepo.js';
import { AppError } from './errorHandler.js';

const deviceIdSchema = z.string().uuid();

/**
 * Validates X-Device-Id as a UUID without touching the database.
 * Never logs or exposes device_id in responses.
 */
export function validateDeviceIdHeader(req, _res, next) {
  const rawDeviceId = req.get('X-Device-Id');
  const parsed = deviceIdSchema.safeParse(rawDeviceId);

  if (!parsed.success) {
    return next(
      new AppError(
        400,
        'INVALID_DEVICE_ID',
        'Header X-Device-Id is required and must be a valid UUID'
      )
    );
  }

  req.validatedDeviceId = parsed.data;
  return next();
}

/**
 * Validates X-Device-Id and resolves/creates the anonymous profile in Postgres.
 */
export function deviceAuth(db) {
  return async (req, res, next) => {
    validateDeviceIdHeader(req, res, async (err) => {
      if (err) {
        return next(err);
      }

      if (!db) {
        return next(
          new AppError(
            503,
            'DATABASE_NOT_CONFIGURED',
            'Database is not configured. Set DATABASE_URL and run migrations.'
          )
        );
      }

      try {
        req.profileId = await upsertProfileByDeviceId(db, req.validatedDeviceId);
        return next();
      } catch (dbErr) {
        return next(dbErr);
      }
    });
  };
}
