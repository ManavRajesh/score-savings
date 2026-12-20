import { Router } from 'express';
import {
  getProgressActions,
  listProgressAssessments,
} from '../db/assessmentsRepo.js';
import { deviceAuth } from '../middleware/deviceAuth.js';

/**
 * Returns user-entered score history and the latest saved action checklist.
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
          latestAssessmentId: null,
          latestPlan: [],
          nextAction: null,
        });
      }

      const first = items[0];
      const latest = items[items.length - 1];
      const latestPlan = await getProgressActions(db, {
        profileId: req.profileId,
        assessmentId: latest.id,
        plan: latest.plan,
      });

      return res.status(200).json({
        count: items.length,
        points: items.map((item) => ({
          id: item.id,
          reportDate: item.reportDate,
          score: item.input.score,
        })),
        firstScore: first.input.score,
        latestScore: latest.input.score,
        scoreDelta: latest.input.score - first.input.score,
        latestAssessmentId: latest.id,
        latestPlan,
        nextAction:
          latestPlan.find(
            (action) => !action.completed && action.priority !== 'ongoing'
          ) ??
          latestPlan.find((action) => !action.completed) ??
          null,
      });
    } catch (err) {
      return next(err);
    }
  });

  return router;
}
