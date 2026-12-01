// M7 Weekly statistics: task completion rate of one child for one week (see SDD sections 2 and 4)
import { DEVELOPMENT_AREAS } from './taskService.js';
import { getWeekRange } from './eventService.js';

// Done tasks divided by the tasks due in the week (FR-M7-01).
// null when no tasks are due, so the client can show "No tasks this week" instead of 0% (FR-M7-04).
export function completionRate(done, due) {
  return due === 0 ? null : done / due;
}

// Areas are listed in the same fixed order as the assign form (FR-M4-06)
function areaOrder(area) {
  const index = DEVELOPMENT_AREAS.indexOf(area);
  return index === -1 ? DEVELOPMENT_AREAS.length : index;
}

// The tasks of a child that are due in the week starting on `week`, counted in total and by
// development area (FR-M7-01, FR-M7-02). A task counts as done if it is done now, whenever it was marked.
// Returns null if `week` is not a date in the format YYYY-MM-DD.
export function getWeeklyStats(db, childId, week) {
  const range = getWeekRange(week);
  if (!range) {
    return null;
  }
  // due_date holds only a date (YYYY-MM-DD), so the range is compared without its time part
  const from = range.from.slice(0, 10);
  const to = range.to.slice(0, 10);

  const rows = db
    .prepare(
      `SELECT development_area,
              COUNT(*) AS due,
              SUM(CASE WHEN status = 'done' THEN 1 ELSE 0 END) AS done
       FROM tasks
       WHERE child_id = ? AND due_date >= ? AND due_date < ?
       GROUP BY development_area`
    )
    .all(childId, from, to);

  const byArea = rows
    .map((row) => ({
      developmentArea: row.development_area,
      due: row.due,
      done: row.done,
      rate: completionRate(row.done, row.due),
    }))
    .sort((a, b) => areaOrder(a.developmentArea) - areaOrder(b.developmentArea));

  const due = byArea.reduce((sum, area) => sum + area.due, 0);
  const done = byArea.reduce((sum, area) => sum + area.done, 0);

  return {
    week,
    total: { due, done, rate: completionRate(done, due) },
    byArea,
  };
}
