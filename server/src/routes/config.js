import { Router } from 'express';
import { BANDS, INPUT_LIMITS, TENURE_RANGE } from '../engine/config.js';

export const configRouter = Router();

configRouter.get('/v1/config', (_req, res) => {
  res.status(200).json({
    bands: BANDS,
    inputLimits: INPUT_LIMITS,
    tenureRange: TENURE_RANGE,
  });
});
