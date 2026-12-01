// M7 Weekly statistics: HTTP endpoint (see SDD section 4)
import { Router } from 'express';
import { getDatabase } from '../db.js';
import { requireRole } from '../middleware/auth.js';
import { parsePositiveId } from '../services/linkService.js';
import { getWeeklyStats } from '../services/statsService.js';

const router = Router();

// Requests under /api/children/:childId already passed requireChildAccess in app.js (FR-M2-06).
// That guard also lets the child's own account through, so this route allows only the
// parent and linked specialists (FR-M7-03; the child gets 403, SDD access table).

// GET /api/children/:childId/stats?week=YYYY-MM-DD  (FR-M7-01 to FR-M7-04)
router.get('/children/:childId/stats', requireRole('parent', 'specialist'), (req, res, next) => {
  try {
    const childId = parsePositiveId(req.params.childId, 'child id');
    const stats = getWeeklyStats(getDatabase(), childId, req.query.week);
    if (!stats) {
      return res.status(400).json({ error: 'week must be a date in the format YYYY-MM-DD.' });
    }
    return res.status(200).json(stats);
  } catch (error) {
    return next(error);
  }
});

export default router;
