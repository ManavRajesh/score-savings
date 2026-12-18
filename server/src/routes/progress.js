import { Router } from 'express';
import { listProgressAssessments } from '../db/assessmentsRepo.js';
import { projectSavings } from '../engine/savings.js';
import { deviceAuth } from '../middleware/deviceAuth.js';

/**
 * Returns chronological score history, cumulative loan savings vs. first assessment,
 * and the highest-impact open action from the latest assessment.
 */
export function createProgressRouter({ db, getLimiter }) {
  const router = Router();
  const requireDevice = deviceAuth(db);

  router.get('/v1/progress', getLimiter, requireDevice, async (req, res, next) => {
    try {
      const items = await listProgressAssessments(db, {
        profileId: req.profileId,
      });

      if (items.length === 0) {
        return res.status(200).json({
          count: 0,
          points: [],
          firstScore: null,
          latestScore: null,
          scoreDelta: 0,
          cumulativeSavingMonthlyPaise: 0,
          cumulativeSavingTotalPaise: 0,
          firstRateBps: null,
          latestRateBps: null,
          nextAction: null,
        });
      }

      const first = items[0];
      const latest = items[items.length - 1];

      const vsFirst = projectSavings({
        score: first.input.score,
        projectedScore: latest.input.score,
        loanPaise: latest.input.loanPaise,
        tenureYears: latest.input.tenureYears,
      });

      return res.status(200).json({
        count: items.length,
        points: items.map((item) => ({
          id: item.id,
          createdAt: item.createdAt,
          score: item.input.score,
          projectedScore: item.projectedScore,
          currentRateBps: item.savings.currentRateBps,
        })),
        firstScore: first.input.score,
        latestScore: latest.input.score,
        scoreDelta: latest.input.score - first.input.score,
        cumulativeSavingMonthlyPaise: vsFirst.savingMonthlyPaise,
        cumulativeSavingTotalPaise: vsFirst.savingTotalPaise,
        firstRateBps: vsFirst.currentRateBps,
        latestRateBps: vsFirst.projectedRateBps,
        nextAction: latest.plan[0] ?? null,
      });
    } catch (err) {
      return next(err);
    }
  });

  return router;
}
