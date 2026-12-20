import { Router } from 'express';
import {
  INPUT_LIMITS,
  LOAN_TYPES,
  RECOMMENDED_UTILISATION_PCT,
} from '../engine/config.js';

export const configRouter = Router();

configRouter.get('/v1/config', (_req, res) => {
  res.status(200).json({
    inputLimits: INPUT_LIMITS,
    loanTypes: Object.entries(LOAN_TYPES).map(([value, label]) => ({
      value,
      label,
    })),
    recommendedUtilisationPct: RECOMMENDED_UTILISATION_PCT,
  });
});
