// M5 Specialist entries: rules and database access for observations (see SDD sections 2 to 4)

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

// Long enough for a detailed note, short enough to keep the list and the AI prompt readable
export const MAX_BODY_LENGTH = 2000;

function isRealDate(value) {
  if (typeof value !== 'string' || !DATE_PATTERN.test(value)) {
    return false;
  }
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().startsWith(value);
}

// Checks the body of a new or edited observation. Returns an error message, or null if it is valid.
export function validateObservation({ body, observedOn } = {}) {
  if (typeof body !== 'string' || body.trim() === '') {
    return 'Observation text is required';
  }
  if (body.trim().length > MAX_BODY_LENGTH) {
    return `Observation text must be at most ${MAX_BODY_LENGTH} characters`;
  }
  if (!isRealDate(observedOn)) {
    return 'Date must be in the format YYYY-MM-DD';
  }
  return null;
}

// Only the specialist who wrote an observation may edit it (FR-M5-03)
export function canEditObservation(observation, userId) {
  return observation.authorId !== null && observation.authorId === userId;
}

const SELECT_OBSERVATION = `
  SELECT o.id, o.child_id, o.author_id, u.name AS author_name, o.body, o.observed_on,
         o.edited, o.created_at, o.updated_at
  FROM observations o
  LEFT JOIN users u ON u.id = o.author_id`;

function toObservation(row) {
  return {
    id: row.id,
    childId: row.child_id,
    authorId: row.author_id,
    authorName: row.author_name ?? null,
    body: row.body,
    observedOn: row.observed_on,
    edited: row.edited === 1, // FR-M5-04
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

// The child's observations, newest first (FR-M5-02)
export function listObservations(db, childId) {
  return db
    .prepare(`${SELECT_OBSERVATION} WHERE o.child_id = ? ORDER BY o.observed_on DESC, o.id DESC`)
    .all(childId)
    .map(toObservation);
}

export function getObservationById(db, id) {
  const row = db.prepare(`${SELECT_OBSERVATION} WHERE o.id = ?`).get(id);
  return row ? toObservation(row) : null;
}

export function createObservation(db, { childId, authorId, body, observedOn }) {
  const result = db
    .prepare('INSERT INTO observations (child_id, author_id, body, observed_on) VALUES (?, ?, ?, ?)')
    .run(childId, authorId, body.trim(), observedOn);
  return getObservationById(db, Number(result.lastInsertRowid));
}

// An edit marks the observation as edited (FR-M5-04)
export function updateObservation(db, id, { body, observedOn }) {
  db.prepare(
    `UPDATE observations SET body = ?, observed_on = ?, edited = 1, updated_at = datetime('now') WHERE id = ?`
  ).run(body.trim(), observedOn, id);
  return getObservationById(db, id);
}
