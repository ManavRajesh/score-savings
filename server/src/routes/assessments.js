import crypto from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import {
  createAssessmentWithIdempotency,
  getAssessmentById,
  listAssessments,
} from '../db/assessmentsRepo.js';
import { assess } from '../engine/assess.js';
import { INPUT_LIMITS, TENURE_RANGE } from '../engine/config.js';
import { deviceAuth } from '../middleware/deviceAuth.js';
import { AppError } from '../middleware/errorHandler.js';

const idempotencyKeySchema = z.string().min(8).max(100);
const uuidParamSchema = z.string().uuid();

export const assessmentInputSchema = z
  .object({
    score: z.number().int().min(INPUT_LIMITS.score.min).max(INPUT_LIMITS.score.max),
    lateCount: z
      .number()
      .int()
      .min(INPUT_LIMITS.lateCount.min)
      .max(INPUT_LIMITS.lateCount.max),
    limitPaise: z
      .number()
      .int()
      .min(INPUT_LIMITS.limitPaise.min)
      .max(INPUT_LIMITS.limitPaise.max),
    utilisationPct: z
      .number()
      .int()
      .min(INPUT_LIMITS.utilisationPct.min)
      .max(INPUT_LIMITS.utilisationPct.max),
    oldestAccountYears: z
      .number()
      .int()
      .min(INPUT_LIMITS.oldestAccountYears.min)
      .max(INPUT_LIMITS.oldestAccountYears.max),
    enquiries6m: z
      .number()
      .int()
      .min(INPUT_LIMITS.enquiries6m.min)
      .max(INPUT_LIMITS.enquiries6m.max),
    loanPaise: z
      .number()
      .int()
      .min(INPUT_LIMITS.loanPaise.min)
      .max(INPUT_LIMITS.loanPaise.max),
    tenureYears: z
      .number()
      .int()
      .min(TENURE_RANGE.min)
      .max(TENURE_RANGE.max)
      .default(TENURE_RANGE.default),
  })
  .strict();

const listQuerySchema = z
  .object({
    limit: z.coerce.number().int().min(1).max(50).default(20),
    cursor: z.string().min(1).optional(),
  })
  .strict();

/**
 * Canonical SHA-256 hash of normalized assessment inputs so key ordering
 * differences do not trigger false idempotency conflicts.
 */
function hashAssessmentInput(input) {
  const canonical = JSON.stringify({
    score: input.score,
    lateCount: input.lateCount,
    limitPaise: input.limitPaise,
    utilisationPct: input.utilisationPct,
    oldestAccountYears: input.oldestAccountYears,
    enquiries6m: input.enquiries6m,
    loanPaise: input.loanPaise,
    tenureYears: input.tenureYears,
  });
  return crypto.createHash('sha256').update(canonical).digest('hex');
}

export function createAssessmentsRouter({ db, getLimiter, postLimiter }) {
  const router = Router();
  const requireDevice = deviceAuth(db);

  router.post(
    '/v1/assessments',
    postLimiter,
    requireDevice,
    async (req, res, next) => {
      try {
        const keyResult = idempotencyKeySchema.safeParse(
          req.get('Idempotency-Key')
        );
        if (!keyResult.success) {
          throw new AppError(
            400,
            'INVALID_IDEMPOTENCY_KEY',
            'Header Idempotency-Key is required and must be 8 to 100 characters'
          );
        }

        const input = assessmentInputSchema.parse(req.body);
        const result = assess(input);
        const requestHash = hashAssessmentInput(input);

        const outcome = await createAssessmentWithIdempotency(db, {
          profileId: req.profileId,
          idempotencyKey: keyResult.data,
          requestHash,
          input,
          result,
        });

        return res.status(outcome.status).json(outcome.body);
      } catch (err) {
        return next(err);
      }
    }
  );

  router.get(
    '/v1/assessments',
    getLimiter,
    requireDevice,
    async (req, res, next) => {
      try {
        const query = listQuerySchema.parse(req.query);
        const page = await listAssessments(db, {
          profileId: req.profileId,
          limit: query.limit,
          cursor: query.cursor,
        });
        return res.status(200).json(page);
      } catch (err) {
        return next(err);
      }
    }
  );

  router.get(
    '/v1/assessments/:id',
    getLimiter,
    requireDevice,
    async (req, res, next) => {
      try {
        const id = uuidParamSchema.parse(req.params.id);
        const assessment = await getAssessmentById(db, {
          profileId: req.profileId,
          id,
        });

        if (!assessment) {
          // Always 404 (not 403) so another device's assessment IDs cannot be probed.
          throw new AppError(404, 'ASSESSMENT_NOT_FOUND', 'Assessment not found');
        }

        return res.status(200).json(assessment);
      } catch (err) {
        return next(err);
      }
    }
  );

  return router;
}
