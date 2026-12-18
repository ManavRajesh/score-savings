import { Router } from 'express';
import { assess } from '../engine/assess.js';
import { validateDeviceIdHeader } from '../middleware/deviceAuth.js';
import { assessmentInputSchema } from './assessments.js';

/**
 * Live preview endpoint: validates headers/body and runs the pure engine
 * without requiring Idempotency-Key or performing any database writes.
 */
export function createPreviewRouter({ previewLimiter }) {
  const router = Router();

  router.post(
    '/v1/preview',
    previewLimiter,
    validateDeviceIdHeader,
    (req, res, next) => {
      try {
        const input = assessmentInputSchema.parse(req.body);
        const result = assess(input);

        return res.status(200).json({
          input,
          ...result,
        });
      } catch (err) {
        return next(err);
      }
    }
  );

  return router;
}
