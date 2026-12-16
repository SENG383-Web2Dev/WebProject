// M8 Role-based AI summary (see SDD sections 2 to 4): collects the week's records the user may see,
// builds the prompt for the user's role, calls the AI module and stores the summary.
import { HttpError } from '../utils/httpError.js';
import { getWeekRange, listEventsForWeek } from './eventService.js';
import { generateSummary } from './aiService.js';
import { verifyChildAccess } from './linkService.js';
import { PARENT_INSTRUCTIONS } from '../prompts/parentPrompt.js';
import { SPECIALIST_INSTRUCTIONS } from '../prompts/specialistPrompt.js';

// Every summary carries this label (FR-M8-04)
export const AI_LABEL = 'AI-generated';

export const WEEK_ERROR = 'week must be a date in the format YYYY-MM-DD.';
export const NO_RECORDS_ERROR = 'There are no tasks, events or observations in this week to summarize.';

// A separate prompt for each role (FR-M8-02)
const INSTRUCTIONS = { parent: PARENT_INSTRUCTIONS, specialist: SPECIALIST_INSTRUCTIONS };

// The UI can offer a week with records instead of submitting a request known to fail.
// Only dates are needed for the preview. Never send a prompt on GET.
export function getRecordAvailability(db, childId, range) {
  const row = db.prepare(`
    SELECT count(*) FILTER (WHERE day >= ? AND day < ?) AS count, max(day) AS latestDate
    FROM (
      SELECT due_date AS day FROM tasks WHERE child_id = ?
      UNION ALL SELECT substr(start_time, 1, 10) FROM events WHERE child_id = ?
      UNION ALL SELECT observed_on FROM observations WHERE child_id = ?
    )`).get(range.from.slice(0, 10), range.to.slice(0, 10), childId, childId, childId);
  return { recordCount: row.count, latestDate: row.latestDate };
}

// "2026-11-16" -> "2026-11-22", the Sunday of the week
function lastDayOfWeek(range) {
  const nextMonday = new Date(`${range.to.slice(0, 10)}T00:00:00Z`);
  nextMonday.setUTCDate(nextMonday.getUTCDate() - 1);
  return nextMonday.toISOString().slice(0, 10);
}

/**
 * The records of one child for one week that go into the summary (FR-M8-03): the tasks due in the week
 * (the same tasks as the weekly statistics), the events that start in it and the observations dated in it.
 * Who may ask was checked before: requireChildAccess lets only the child's parent, an actively linked
 * specialist or the child's own account through, and the summary routes refuse the child.
 * In the required scope the parent and linked specialists both see all of a child's tasks, events and
 * observations (SDD access table), so both roles get the same records.
 * Returns null if `week` is not a date in the format YYYY-MM-DD.
 */
export function collectWeekRecords(db, childId, week) {
  const range = getWeekRange(week);
  if (!range) {
    return null;
  }
  const tasks = db
    .prepare(
      `SELECT id, title, development_area, due_date, status FROM tasks
       WHERE child_id = ? AND due_date >= ? AND due_date < ?
       ORDER BY due_date ASC, id ASC`
    )
    .all(childId, range.from.slice(0, 10), range.to.slice(0, 10))
    .map((row) => ({
      id: row.id,
      title: row.title,
      developmentArea: row.development_area,
      dueDate: row.due_date,
      status: row.status,
    }));
  const events = listEventsForWeek(db, childId, range);
  // The author's specialist type (from the link) tells the AI who made the observation, without a name
  const observations = db
    .prepare(
      `SELECT o.id, o.body, o.observed_on, l.specialist_type FROM observations o
       LEFT JOIN specialist_links l ON l.child_id = o.child_id AND l.specialist_id = o.author_id
       WHERE o.child_id = ? AND o.observed_on >= ? AND o.observed_on < ?
       ORDER BY o.observed_on ASC, o.id ASC`
    )
    .all(childId, range.from.slice(0, 10), range.to.slice(0, 10))
    .map((row) => ({
      id: row.id,
      body: row.body,
      observedOn: row.observed_on,
      specialistType: row.specialist_type ?? null,
    }));
  return { week, weekEnd: lastDayOfWeek(range), tasks, events, observations };
}

function describeEventTime(event) {
  const [startDate, startTime] = event.startTime.split('T');
  const [endDate, endTime] = event.endTime.split('T');
  return endDate === startDate
    ? `${startDate} ${startTime} to ${endTime}`
    : `${startDate} ${startTime} to ${endDate} ${endTime}`;
}

/**
 * The prompt for the user's role: the role's instructions with the shared rules (FR-M8-02, FR-M8-06),
 * and the week's records as plain text.
 */
export function buildPrompt(role, childName, records) {
  const instructions = INSTRUCTIONS[role];
  if (!instructions) {
    throw new Error(`No AI summary prompt for the role "${role}"`);
  }

  const lines = [`Child: ${childName}`, `Week: ${records.week} to ${records.weekEnd}`, ''];

  lines.push(`Tasks due this week (${records.tasks.length}):`);
  if (records.tasks.length === 0) {
    lines.push('- none');
  }
  for (const task of records.tasks) {
    const status = task.status === 'done' ? 'done' : 'not done yet';
    lines.push(`- "${task.title}" (${task.developmentArea}), due ${task.dueDate}, ${status}`);
  }

  lines.push('', `Events this week (${records.events.length}):`);
  if (records.events.length === 0) {
    lines.push('- none');
  }
  for (const event of records.events) {
    lines.push(`- "${event.title}", ${describeEventTime(event)}`);
  }

  lines.push('', `Observations by specialists this week (${records.observations.length}):`);
  if (records.observations.length === 0) {
    lines.push('- none');
  }
  for (const observation of records.observations) {
    const author = observation.specialistType ?? 'Specialist';
    lines.push(`- ${observation.observedOn}, ${author}: "${observation.body}"`);
  }

  return { instructions, text: lines.join('\n') };
}

// The type and id of every record sent to the AI, stored with the summary (FR-M8-05)
export function toSourceRefs(records) {
  return [
    ...records.tasks.map((task) => ({ type: 'task', id: task.id })),
    ...records.events.map((event) => ({ type: 'event', id: event.id })),
    ...records.observations.map((observation) => ({ type: 'observation', id: observation.id })),
  ];
}

// An observation has no title, so the start of its text is shown in the source list
const OBSERVATION_TITLE_LENGTH = 60;

// The text on one line, cut after a whole word when it is longer than the limit
function shortTitle(text) {
  const oneLine = text.replace(/\s+/g, ' ').trim();
  if (oneLine.length <= OBSERVATION_TITLE_LENGTH) {
    return oneLine;
  }
  const cut = oneLine.slice(0, OBSERVATION_TITLE_LENGTH - 1);
  const lastSpace = cut.lastIndexOf(' ');
  return `${lastSpace > 0 ? cut.slice(0, lastSpace) : cut}…`;
}

// Title and date of each source record, for the links in the client. A record that was deleted
// after the summary was made (events can be deleted) comes back with title null.
function describeSources(db, refs) {
  const finders = {
    task: db.prepare('SELECT title, due_date AS date FROM tasks WHERE id = ?'),
    event: db.prepare('SELECT title, start_time AS date FROM events WHERE id = ?'),
    observation: db.prepare('SELECT body AS title, observed_on AS date FROM observations WHERE id = ?'),
  };
  return refs.map((ref) => {
    const row = finders[ref.type]?.get(ref.id);
    const title = row ? (ref.type === 'observation' ? shortTitle(row.title) : row.title) : null;
    return { type: ref.type, id: ref.id, title, date: row?.date ?? null };
  });
}

/**
 * The stored summary of a child's week for a role, or null if none has been generated yet.
 * There is at most one per child, role and week (SDD section 3).
 */
export function getSummary(db, childId, role, week) {
  const row = db
    .prepare(
      `SELECT s.id, s.child_id, s.requested_by, u.name AS requested_by_name, s.role, s.week_start,
              s.summary_text, s.source_refs, s.created_at
       FROM ai_summaries s
       LEFT JOIN users u ON u.id = s.requested_by
       WHERE s.child_id = ? AND s.role = ? AND s.week_start = ?`
    )
    .get(childId, role, week);
  if (!row) {
    return null;
  }
  return {
    id: row.id,
    childId: row.child_id,
    week: row.week_start,
    role: row.role,
    label: AI_LABEL,
    summary: row.summary_text,
    sources: describeSources(db, JSON.parse(row.source_refs)),
    requestedBy: row.requested_by === null ? null : { id: row.requested_by, name: row.requested_by_name },
    createdAt: row.created_at,
  };
}

/**
 * Generates the summary of a week with the prompt for the user's role and stores it (FR-M8-01 to FR-M8-07).
 * A new request for the same child, role and week replaces the stored summary.
 * Throws 400 for an invalid week or a week without records, and 503 if the AI service is unavailable.
 */
export async function createSummary(db, { child, user, week }) {
  const records = collectWeekRecords(db, child.id, week);
  if (!records) {
    throw new HttpError(400, WEEK_ERROR);
  }
  if (records.tasks.length === 0 && records.events.length === 0 && records.observations.length === 0) {
    throw new HttpError(400, NO_RECORDS_ERROR);
  }

  const summaryText = await generateSummary(buildPrompt(user.role, child.name, records));

  // The parent may have unlinked a specialist while Gemini was answering.
  verifyChildAccess(db, user, child.id);

  db.prepare(
    `INSERT INTO ai_summaries (child_id, requested_by, role, week_start, summary_text, source_refs)
     VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT (child_id, role, week_start) DO UPDATE SET
       requested_by = excluded.requested_by,
       summary_text = excluded.summary_text,
       source_refs = excluded.source_refs,
       created_at = datetime('now')`
  ).run(child.id, user.id, user.role, week, summaryText, JSON.stringify(toSourceRefs(records)));

  return getSummary(db, child.id, user.role, week);
}
