// M5 Specialist entries: HTTP endpoints for observations (see SDD section 4)
import { Router } from 'express';
import { getDatabase } from '../db.js';
import { requireRole } from '../middleware/auth.js';
import { verifyChildAccess } from '../services/linkService.js';
import {
  validateObservation,
  canEditObservation,
  listObservations,
  getObservationById,
  createObservation,
  updateObservation,
} from '../services/observationService.js';

const router = Router();

function parseId(value) {
  const id = Number(value);
  return Number.isInteger(id) && id > 0 ? id : null;
}

// Requests under /api/children/:childId already passed requireChildAccess in app.js (FR-M2-06).
// That guard also lets the child's own account through, so each route below names the roles it allows:
// the parent and linked specialists list observations, only linked specialists add and edit them,
// and the child gets 403 (FR-M5-05, SDD access rules).

// GET /api/children/:childId/observations  (FR-M5-02, FR-M5-05)
router.get('/children/:childId/observations', requireRole('parent', 'specialist'), (req, res) => {
  const childId = parseId(req.params.childId);
  if (!childId) {
    return res.status(400).json({ error: 'Invalid child id' });
  }
  try {
    res.status(200).json(listObservations(getDatabase(), childId));
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch observations' });
  }
});

// POST /api/children/:childId/observations  body: { body, observedOn }  (FR-M5-01)
router.post('/children/:childId/observations', requireRole('specialist'), (req, res) => {
  const childId = parseId(req.params.childId);
  if (!childId) {
    return res.status(400).json({ error: 'Invalid child id' });
  }
  const message = validateObservation(req.body);
  if (message) {
    return res.status(400).json({ error: message });
  }
  try {
    const { body, observedOn } = req.body;
    const observation = createObservation(getDatabase(), { childId, authorId: req.user.id, body, observedOn });
    res.status(201).json(observation);
  } catch (error) {
    res.status(500).json({ error: 'Failed to create observation' });
  }
});

// PUT /api/observations/:id  body: { body, observedOn }  (FR-M5-03, FR-M5-04)
// The specialist must still be linked to the child (FR-M2-06) and must be the author (FR-M5-03).
router.put('/observations/:id', requireRole('specialist'), (req, res) => {
  const id = parseId(req.params.id);
  if (!id) {
    return res.status(400).json({ error: 'Invalid observation id' });
  }
  try {
    const db = getDatabase();
    const observation = getObservationById(db, id);
    if (!observation) {
      return res.status(404).json({ error: 'Observation not found' });
    }
    try {
      verifyChildAccess(db, req.user, observation.childId, ['specialist']);
    } catch (error) {
      return res.status(error.status || 403).json({ error: error.message });
    }
    if (!canEditObservation(observation, req.user.id)) {
      return res.status(403).json({ error: 'Only the author can edit this observation' });
    }
    const message = validateObservation(req.body);
    if (message) {
      return res.status(400).json({ error: message });
    }
    const { body, observedOn } = req.body;
    res.status(200).json(updateObservation(db, id, { body, observedOn }));
  } catch (error) {
    res.status(500).json({ error: 'Failed to update observation' });
  }
});

export default router;
