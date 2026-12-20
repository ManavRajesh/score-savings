import { Router } from 'express';
import {
  INPUT_LIMITS,
  RECOMMENDED_UTILISATION_PCT,
} from '../engine/config.js';

export const configRouter = Router();

configRouter.get('/v1/config', (_req, res) => {
  res.status(200).json({
    inputLimits: INPUT_LIMITS,
    recommendedUtilisationPct: RECOMMENDED_UTILISATION_PCT,
  });
});
