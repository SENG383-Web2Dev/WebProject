// M8 Role-based AI summary: HTTP endpoints (see SDD sections 4 and 5, Flow 3)
import { Router } from 'express';
import { getDatabase } from '../db.js';
import { requireRole } from '../middleware/auth.js';
import { AiUnavailableError, isMockMode } from '../services/aiService.js';
import { getWeekRange } from '../services/eventService.js';
import { WEEK_ERROR, createSummary, getRecordAvailability, getSummary } from '../services/summaryService.js';

const router = Router();

// Requests under /api/children/:childId already passed requireChildAccess in app.js (FR-M2-06),
// which sets req.child. That guard also lets the child's own account through, so these routes
// allow only the parent and linked specialists (SDD access table: the child gets 403).
const canUseSummaries = requireRole('parent', 'specialist');

// POST /api/children/:childId/ai-summaries  body: { week }  (FR-M8-01 to FR-M8-08)
// Generates the summary with the prompt for the user's role, stores it and returns it with its sources.
router.post('/children/:childId/ai-summaries', canUseSummaries, async (req, res, next) => {
  try {
    const summary = await createSummary(getDatabase(), {
      child: req.child,
      user: req.user,
      week: req.body?.week,
    });
    return res.status(201).json(summary);
  } catch (error) {
    if (error instanceof AiUnavailableError && process.env.NODE_ENV !== 'test') {
      console.warn(`AI summary failed: ${error.reason}`);
    }
    return next(error);
  }
});

// GET /api/children/:childId/ai-summaries?week=YYYY-MM-DD  (FR-M8-01, FR-M8-04, FR-M8-05)
// The stored summary of the week for the user's role, without calling the AI again.
router.get('/children/:childId/ai-summaries', canUseSummaries, (req, res, next) => {
  try {
    const { week } = req.query;
    const range = getWeekRange(week);
    if (!range) {
      return res.status(400).json({ error: WEEK_ERROR });
    }
    const summary = getSummary(getDatabase(), req.child.id, req.user.role, week);
    if (req.query.overview === '1') {
      return res.json({
        summary,
        demo: isMockMode(),
        ...getRecordAvailability(getDatabase(), req.child.id, range),
      });
    }
    if (!summary) {
      return res.status(404).json({ error: 'No AI summary has been generated for this week yet.' });
    }
    return res.status(200).json(summary);
  } catch (error) {
    return next(error);
  }
});

export default router;
