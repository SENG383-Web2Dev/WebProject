import request from 'supertest';
import app from '../src/app.js';
import { openDatabase, setDatabase } from '../src/db.js';
import { signToken } from '../src/services/authService.js';
import { completionRate, getWeeklyStats } from '../src/services/statsService.js';

function createUser(db, { name, email, role }) {
  const result = db
    .prepare('INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, ?)')
    .run(name, email, 'test-hash', role);
  const user = { id: Number(result.lastInsertRowid), name, email, role };
  return { ...user, token: signToken(user) };
}

function createChild(db, { parentId, childAccountId, name }) {
  const result = db
    .prepare('INSERT INTO children (parent_id, child_account_id, name, birth_date) VALUES (?, ?, ?, ?)')
    .run(parentId, childAccountId, name, '2018-05-14');
  return { id: Number(result.lastInsertRowid), name };
}

function linkSpecialist(db, childId, specialistId, active = 1) {
  db.prepare(
    'INSERT INTO specialist_links (child_id, specialist_id, specialist_type, active) VALUES (?, ?, ?, ?)'
  ).run(childId, specialistId, 'Teacher', active);
}

function addTask(db, { childId, area, dueDate, done = false }) {
  db.prepare(
    `INSERT INTO tasks (child_id, title, development_area, due_date, status, done_at)
     VALUES (?, ?, ?, ?, ?, ?)`
  ).run(childId, `${area} task due ${dueDate}`, area, dueDate, done ? 'done' : 'pending', done ? dueDate : null);
}

// The week of Monday 16 November 2026 runs from 16 to 22 November
const WEEK = '2026-11-16';

describe('completionRate (FR-M7-01, FR-M7-04)', () => {
  it('divides done tasks by tasks due', () => {
    expect(completionRate(1, 4)).toBe(0.25);
    expect(completionRate(3, 3)).toBe(1);
    expect(completionRate(0, 2)).toBe(0);
  });

  it('is null when no tasks are due, not 0', () => {
    expect(completionRate(0, 0)).toBeNull();
  });
});

describe('getWeeklyStats (FR-M7-01, FR-M7-02)', () => {
  let db;
  let child;
  let otherChild;

  beforeEach(() => {
    db = openDatabase(':memory:');
    const parent = createUser(db, { name: 'Ayşe Demir', email: 'ayse@example.com', role: 'parent' });
    child = createChild(db, { parentId: parent.id, childAccountId: null, name: 'Deniz Demir' });
    otherChild = createChild(db, { parentId: parent.id, childAccountId: null, name: 'Can Demir' });
  });

  afterEach(() => {
    db.close();
  });

  it('counts only the tasks due from Monday to Sunday of the week', () => {
    addTask(db, { childId: child.id, area: 'Language', dueDate: '2026-11-15', done: true }); // Sunday before
    addTask(db, { childId: child.id, area: 'Language', dueDate: '2026-11-16', done: true }); // Monday
    addTask(db, { childId: child.id, area: 'Language', dueDate: '2026-11-22' }); // Sunday
    addTask(db, { childId: child.id, area: 'Language', dueDate: '2026-11-23', done: true }); // next Monday

    const stats = getWeeklyStats(db, child.id, WEEK);

    expect(stats.total).toEqual({ due: 2, done: 1, rate: 0.5 });
  });

  it('counts only the tasks of the given child', () => {
    addTask(db, { childId: child.id, area: 'Motor', dueDate: '2026-11-18' });
    addTask(db, { childId: otherChild.id, area: 'Motor', dueDate: '2026-11-18', done: true });

    expect(getWeeklyStats(db, child.id, WEEK).total).toEqual({ due: 1, done: 0, rate: 0 });
    expect(getWeeklyStats(db, otherChild.id, WEEK).total).toEqual({ due: 1, done: 1, rate: 1 });
  });

  it('gives the rate for each development area, in the fixed area order', () => {
    addTask(db, { childId: child.id, area: 'Self-care', dueDate: '2026-11-17', done: true });
    addTask(db, { childId: child.id, area: 'Cognitive', dueDate: '2026-11-18', done: true });
    addTask(db, { childId: child.id, area: 'Cognitive', dueDate: '2026-11-19' });
    addTask(db, { childId: child.id, area: 'Language', dueDate: '2026-11-20' });

    const stats = getWeeklyStats(db, child.id, WEEK);

    expect(stats).toEqual({
      week: WEEK,
      total: { due: 4, done: 2, rate: 0.5 },
      byArea: [
        { developmentArea: 'Language', due: 1, done: 0, rate: 0 },
        { developmentArea: 'Cognitive', due: 2, done: 1, rate: 0.5 },
        { developmentArea: 'Self-care', due: 1, done: 1, rate: 1 },
      ],
    });
  });

  it('returns a null rate and no areas when no tasks are due (FR-M7-04)', () => {
    addTask(db, { childId: child.id, area: 'Motor', dueDate: '2026-11-25' });

    expect(getWeeklyStats(db, child.id, WEEK)).toEqual({
      week: WEEK,
      total: { due: 0, done: 0, rate: null },
      byArea: [],
    });
  });

  it.each([undefined, '', '16.11.2026', '2026-11-31', '2026-11-16T00:00'])(
    'returns null for the invalid week %p',
    (week) => {
      expect(getWeeklyStats(db, child.id, week)).toBeNull();
    }
  );
});

describe('Weekly statistics API (M7, WEB-58)', () => {
  let db;
  let parent;
  let otherParent;
  let linkedSpecialist;
  let unlinkedSpecialist;
  let formerSpecialist;
  let childAccount;
  let child;

  beforeEach(() => {
    db = openDatabase(':memory:');
    setDatabase(db);

    parent = createUser(db, { name: 'Ayşe Demir', email: 'ayse@example.com', role: 'parent' });
    otherParent = createUser(db, { name: 'Kemal Yılmaz', email: 'kemal@example.com', role: 'parent' });
    linkedSpecialist = createUser(db, { name: 'Mehmet Kaya', email: 'mehmet@example.com', role: 'specialist' });
    unlinkedSpecialist = createUser(db, { name: 'Selin Öz', email: 'selin@example.com', role: 'specialist' });
    formerSpecialist = createUser(db, { name: 'Zeynep Arslan', email: 'zeynep@example.com', role: 'specialist' });
    childAccount = createUser(db, { name: 'Deniz Demir', email: 'deniz@example.com', role: 'child' });

    child = createChild(db, { parentId: parent.id, childAccountId: childAccount.id, name: 'Deniz Demir' });
    linkSpecialist(db, child.id, linkedSpecialist.id);
    linkSpecialist(db, child.id, formerSpecialist.id, 0);

    addTask(db, { childId: child.id, area: 'Cognitive', dueDate: '2026-11-17', done: true });
    addTask(db, { childId: child.id, area: 'Language', dueDate: '2026-11-18' });
  });

  afterEach(() => {
    db.close();
    setDatabase(null);
  });

  // week = null sends the request without a week
  function getStats(user, childId, week = WEEK) {
    const query = week === null ? '' : `?week=${week}`;
    return request(app)
      .get(`/api/children/${childId}/stats${query}`)
      .set('Authorization', `Bearer ${user.token}`);
  }

  const EXPECTED = {
    week: WEEK,
    total: { due: 2, done: 1, rate: 0.5 },
    byArea: [
      { developmentArea: 'Language', due: 1, done: 0, rate: 0 },
      { developmentArea: 'Cognitive', due: 1, done: 1, rate: 1 },
    ],
  };

  it("shows the week's statistics to the parent (FR-M7-01 to FR-M7-03)", async () => {
    const res = await getStats(parent, child.id);

    expect(res.status).toBe(200);
    expect(res.body).toEqual(EXPECTED);
  });

  it('shows the same statistics to a linked specialist (FR-M7-03)', async () => {
    const res = await getStats(linkedSpecialist, child.id);

    expect(res.status).toBe(200);
    expect(res.body).toEqual(EXPECTED);
  });

  it('returns a null rate for a week with no tasks due (FR-M7-04)', async () => {
    const res = await getStats(parent, child.id, '2026-11-30');

    expect(res.status).toBe(200);
    expect(res.body.total).toEqual({ due: 0, done: 0, rate: null });
    expect(res.body.byArea).toEqual([]);
  });

  it('includes a task right after the child marks it done', async () => {
    const pending = db.prepare("SELECT id FROM tasks WHERE status = 'pending'").get();
    const done = await request(app)
      .patch(`/api/tasks/${pending.id}/done`)
      .set('Authorization', `Bearer ${childAccount.token}`);
    expect(done.status).toBe(200);

    const res = await getStats(parent, child.id);

    expect(res.body.total).toEqual({ due: 2, done: 2, rate: 1 });
  });

  it("refuses the child's own account (FR-M7-03, SDD access table)", async () => {
    const res = await getStats(childAccount, child.id);

    expect(res.status).toBe(403);
  });

  it.each([
    ['another parent', () => otherParent],
    ['an unlinked specialist', () => unlinkedSpecialist],
    ['a specialist whose link was removed', () => formerSpecialist],
  ])('refuses %s (FR-M2-06)', async (_label, getUser) => {
    const res = await getStats(getUser(), child.id);

    expect(res.status).toBe(403);
  });

  it('requires a token', async () => {
    const res = await request(app).get(`/api/children/${child.id}/stats?week=${WEEK}`);

    expect(res.status).toBe(401);
  });

  it.each([null, '16.11.2026', '2026-02-30'])('rejects the week %p with 400', async (week) => {
    const res = await getStats(parent, child.id, week);

    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: 'week must be a date in the format YYYY-MM-DD.' });
  });
});
