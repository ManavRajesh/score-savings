import { Router } from 'express';
import { pool as defaultPool } from '../db/pool.js';

export function createHealthRouter(db = defaultPool) {
  const router = Router();

  router.get('/health', async (_req, res) => {
    if (!db) {
      return res.status(503).json({ status: 'degraded', db: 'not_configured' });
    }
    try {
      await db.query('SELECT 1');
      return res.status(200).json({ status: 'ok', db: 'ok' });
    } catch {
      return res.status(503).json({ status: 'degraded', db: 'unreachable' });
    }
  });

  return router;
}

export const healthRouter = createHealthRouter();
