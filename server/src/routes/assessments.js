import crypto from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import {
  createAssessmentWithIdempotency,
  getAssessmentById,
  listAssessments,
  setAssessmentActionStatus,
} from '../db/assessmentsRepo.js';
import { assess } from '../engine/assess.js';
import { ACTION_IDS } from '../engine/plan.js';
import { INPUT_LIMITS, LOAN_TYPES } from '../engine/config.js';
import { deviceAuth } from '../middleware/deviceAuth.js';
import { AppError } from '../middleware/errorHandler.js';

const idempotencyKeySchema = z.string().min(8).max(100);
const uuidParamSchema = z.string().uuid();
const actionIdSchema = z.enum(ACTION_IDS);
const reportDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((value) => {
    const date = new Date(`${value}T00:00:00.000Z`);
    return (
      !Number.isNaN(date.getTime()) &&
      date.toISOString().slice(0, 10) === value &&
      value <= new Date().toISOString().slice(0, 10)
    );
  }, 'Report date must be a valid date no later than today');

export const assessmentInputSchema = z
  .object({
    score: z.number().int().min(INPUT_LIMITS.score.min).max(INPUT_LIMITS.score.max),
    reportDate: reportDateSchema,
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
    hasLoans: z.boolean(),
    loanTypes: z.array(z.enum(Object.keys(LOAN_TYPES))).max(
      Object.keys(LOAN_TYPES).length
    ),
  })
  .strict()
  .superRefine((input, ctx) => {
    if (new Set(input.loanTypes).size !== input.loanTypes.length) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['loanTypes'],
        message: 'Loan types must not contain duplicates',
      });
    }
    if (input.hasLoans && input.loanTypes.length === 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['loanTypes'],
        message: 'Select at least one loan type',
      });
    }
    if (!input.hasLoans && input.loanTypes.length > 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['loanTypes'],
        message: 'Loan types must be empty when hasLoans is false',
      });
    }
  });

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
    reportDate: input.reportDate,
    lateCount: input.lateCount,
    limitPaise: input.limitPaise,
    utilisationPct: input.utilisationPct,
    oldestAccountYears: input.oldestAccountYears,
    enquiries6m: input.enquiries6m,
    hasLoans: input.hasLoans,
    loanTypes: [...input.loanTypes].sort(),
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

  router.patch(
    '/v1/assessments/:id/actions/:actionId',
    postLimiter,
    requireDevice,
    async (req, res, next) => {
      try {
        const id = uuidParamSchema.parse(req.params.id);
        const actionId = actionIdSchema.parse(req.params.actionId);
        const body = z.object({ completed: z.boolean() }).strict().parse(req.body);
        const action = await setAssessmentActionStatus(db, {
          profileId: req.profileId,
          assessmentId: id,
          actionId,
          completed: body.completed,
        });

        if (!action) {
          throw new AppError(404, 'ACTION_NOT_FOUND', 'Action not found');
        }

        return res.status(200).json(action);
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
