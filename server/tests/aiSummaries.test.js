import { jest } from '@jest/globals';
import request from 'supertest';
import app from '../src/app.js';
import { openDatabase, setDatabase } from '../src/db.js';
import { signToken } from '../src/services/authService.js';
import { AI_UNAVAILABLE_MESSAGE, MOCK_SUMMARY } from '../src/services/aiService.js';
import {
  AI_LABEL,
  NO_RECORDS_ERROR,
  WEEK_ERROR,
  buildPrompt,
  collectWeekRecords,
  toSourceRefs,
} from '../src/services/summaryService.js';
import { PARENT_INSTRUCTIONS } from '../src/prompts/parentPrompt.js';
import { SPECIALIST_INSTRUCTIONS } from '../src/prompts/specialistPrompt.js';
import { SUMMARY_RULES } from '../src/prompts/rules.js';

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

function addTask(db, { childId, title, area = 'Language', dueDate, done = false }) {
  const result = db
    .prepare(
      `INSERT INTO tasks (child_id, title, development_area, due_date, status, done_at)
       VALUES (?, ?, ?, ?, ?, ?)`
    )
    .run(childId, title, area, dueDate, done ? 'done' : 'pending', done ? dueDate : null);
  return Number(result.lastInsertRowid);
}

function addEvent(db, { childId, title, startTime, endTime }) {
  const result = db
    .prepare('INSERT INTO events (child_id, title, start_time, end_time) VALUES (?, ?, ?, ?)')
    .run(childId, title, startTime, endTime);
  return Number(result.lastInsertRowid);
}

function addObservation(db, { childId, authorId, body, observedOn }) {
  const result = db
    .prepare('INSERT INTO observations (child_id, author_id, body, observed_on) VALUES (?, ?, ?, ?)')
    .run(childId, authorId, body, observedOn);
  return Number(result.lastInsertRowid);
}

// The week of Monday 16 November 2026 runs from 16 to 22 November
const WEEK = '2026-11-16';

// The AI settings are read on every call, so each test can choose them
let savedEnv;
beforeEach(() => {
  savedEnv = { AI_MOCK: process.env.AI_MOCK, GEMINI_API_KEY: process.env.GEMINI_API_KEY };
  process.env.AI_MOCK = 'true';
  delete process.env.GEMINI_API_KEY;
});
afterEach(() => {
  for (const [key, value] of Object.entries(savedEnv)) {
    if (value === undefined) {
      delete process.env[key];
    } else {
      process.env[key] = value;
    }
  }
});

describe('collectWeekRecords (FR-M8-03)', () => {
  let db;
  let child;
  let otherChild;
  let teacher;
  let formerSpecialist;

  beforeEach(() => {
    db = openDatabase(':memory:');
    const parent = createUser(db, { name: 'Ayşe Demir', email: 'ayse@example.com', role: 'parent' });
    teacher = createUser(db, { name: 'Mehmet Kaya', email: 'mehmet@example.com', role: 'specialist' });
    formerSpecialist = createUser(db, { name: 'Zeynep Arslan', email: 'zeynep@example.com', role: 'specialist' });
    child = createChild(db, { parentId: parent.id, childAccountId: null, name: 'Deniz Demir' });
    otherChild = createChild(db, { parentId: parent.id, childAccountId: null, name: 'Can Demir' });
    linkSpecialist(db, child.id, teacher.id);
  });

  afterEach(() => {
    db.close();
  });

  it("takes only the child's tasks due in the week and events that start in it", () => {
    const inWeek = addTask(db, { childId: child.id, title: 'Puzzle', dueDate: '2026-11-16', done: true });
    const sunday = addTask(db, { childId: child.id, title: 'Shirt', dueDate: '2026-11-22' });
    addTask(db, { childId: child.id, title: 'Next week', dueDate: '2026-11-23' });
    addTask(db, { childId: otherChild.id, title: 'Other child', dueDate: '2026-11-18' });
    const event = addEvent(db, {
      childId: child.id,
      title: 'Swimming lesson',
      startTime: '2026-11-18T16:00',
      endTime: '2026-11-18T17:00',
    });
    addEvent(db, { childId: otherChild.id, title: 'Other event', startTime: '2026-11-18T10:00', endTime: '2026-11-18T11:00' });
    addEvent(db, { childId: child.id, title: 'Last week', startTime: '2026-11-15T10:00', endTime: '2026-11-15T11:00' });

    const records = collectWeekRecords(db, child.id, WEEK);

    expect(records.week).toBe(WEEK);
    expect(records.weekEnd).toBe('2026-11-22');
    expect(records.tasks.map((task) => task.id)).toEqual([inWeek, sunday]);
    expect(records.tasks[0]).toEqual({
      id: inWeek,
      title: 'Puzzle',
      developmentArea: 'Language',
      dueDate: '2026-11-16',
      status: 'done',
    });
    expect(records.events.map((item) => item.id)).toEqual([event]);
    expect(records.observations).toEqual([]);
    expect(toSourceRefs(records)).toEqual([
      { type: 'task', id: inWeek },
      { type: 'task', id: sunday },
      { type: 'event', id: event },
    ]);
  });

  it("takes only the child's observations dated in the week, with the author's specialist type", () => {
    const monday = addObservation(db, { childId: child.id, authorId: teacher.id, body: 'Named every animal.', observedOn: '2026-11-16' });
    // Written by a specialist who has no link to the child (any more): the type is unknown
    const noLink = addObservation(db, { childId: child.id, authorId: formerSpecialist.id, body: 'Waited for a turn.', observedOn: '2026-11-22' });
    addObservation(db, { childId: child.id, authorId: teacher.id, body: 'Next week', observedOn: '2026-11-23' });
    addObservation(db, { childId: otherChild.id, authorId: teacher.id, body: 'Other child', observedOn: '2026-11-18' });

    const records = collectWeekRecords(db, child.id, WEEK);

    expect(records.observations).toEqual([
      { id: monday, body: 'Named every animal.', observedOn: '2026-11-16', specialistType: 'Teacher' },
      { id: noLink, body: 'Waited for a turn.', observedOn: '2026-11-22', specialistType: null },
    ]);
    expect(toSourceRefs(records)).toEqual([
      { type: 'observation', id: monday },
      { type: 'observation', id: noLink },
    ]);
  });

  it('returns null for an invalid week', () => {
    expect(collectWeekRecords(db, child.id, '16.11.2026')).toBeNull();
    expect(collectWeekRecords(db, child.id, undefined)).toBeNull();
  });
});

describe('buildPrompt (FR-M8-02, FR-M8-06)', () => {
  const RECORDS = {
    week: WEEK,
    weekEnd: '2026-11-22',
    tasks: [
      { id: 1, title: 'Finish a puzzle', developmentArea: 'Cognitive', dueDate: '2026-11-17', status: 'done' },
      { id: 2, title: 'Read a book', developmentArea: 'Language', dueDate: '2026-11-18', status: 'pending' },
    ],
    events: [{ id: 3, title: 'Swimming lesson', startTime: '2026-11-18T16:00', endTime: '2026-11-18T17:00' }],
    observations: [
      { id: 5, body: 'Deniz named every animal.', observedOn: '2026-11-17', specialistType: 'Teacher' },
      { id: 6, body: 'Deniz waited for a turn twice.', observedOn: '2026-11-19', specialistType: null },
    ],
  };

  it('uses a different prompt for the parent and for the specialist', () => {
    const parent = buildPrompt('parent', 'Deniz Demir', RECORDS);
    const specialist = buildPrompt('specialist', 'Deniz Demir', RECORDS);

    expect(parent.instructions).toBe(PARENT_INSTRUCTIONS);
    expect(specialist.instructions).toBe(SPECIALIST_INSTRUCTIONS);
    expect(parent.instructions).not.toBe(specialist.instructions);
    expect(parent.text).toBe(specialist.text);
  });

  it('tells the AI in both prompts to use only the records and not to diagnose or suggest a treatment', () => {
    for (const instructions of [PARENT_INSTRUCTIONS, SPECIALIST_INSTRUCTIONS]) {
      expect(instructions).toContain(SUMMARY_RULES);
    }
    expect(SUMMARY_RULES).toMatch(/Use only the records given/);
    expect(SUMMARY_RULES).toMatch(/Do not make a diagnosis, do not suggest a treatment/);
  });

  it('lists the records of the week as plain text', () => {
    const { text } = buildPrompt('parent', 'Deniz Demir', RECORDS);

    expect(text).toBe(
      [
        'Child: Deniz Demir',
        'Week: 2026-11-16 to 2026-11-22',
        '',
        'Tasks due this week (2):',
        '- "Finish a puzzle" (Cognitive), due 2026-11-17, done',
        '- "Read a book" (Language), due 2026-11-18, not done yet',
        '',
        'Events this week (1):',
        '- "Swimming lesson", 2026-11-18 16:00 to 17:00',
        '',
        'Observations by specialists this week (2):',
        '- 2026-11-17, Teacher: "Deniz named every animal."',
        '- 2026-11-19, Specialist: "Deniz waited for a turn twice."',
      ].join('\n')
    );
  });

  it('says "none" for an empty list and shows both dates for an event that ends on another day', () => {
    const { text } = buildPrompt('specialist', 'Deniz Demir', {
      ...RECORDS,
      tasks: [],
      events: [{ id: 4, title: 'Camp', startTime: '2026-11-21T18:00', endTime: '2026-11-22T10:00' }],
      observations: [],
    });

    expect(text).toContain('Tasks due this week (0):\n- none');
    expect(text).toContain('- "Camp", 2026-11-21 18:00 to 2026-11-22 10:00');
    expect(text).toContain('Observations by specialists this week (0):\n- none');
  });

  it('has no prompt for the child', () => {
    expect(() => buildPrompt('child', 'Deniz Demir', RECORDS)).toThrow();
  });
});

describe('AI summary API in mock mode (M8, Flow 3)', () => {
  let db;
  let parent;
  let otherParent;
  let linkedSpecialist;
  let unlinkedSpecialist;
  let formerSpecialist;
  let childAccount;
  let child;
  let otherChild;
  let taskIds;
  let eventId;
  let observationId;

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
    otherChild = createChild(db, { parentId: otherParent.id, childAccountId: null, name: 'Ece Yılmaz' });
    linkSpecialist(db, child.id, linkedSpecialist.id);
    linkSpecialist(db, child.id, formerSpecialist.id, 0);

    taskIds = [
      addTask(db, { childId: child.id, title: 'Finish a puzzle', area: 'Cognitive', dueDate: '2026-11-17', done: true }),
      addTask(db, { childId: child.id, title: 'Read a book', dueDate: '2026-11-18' }),
    ];
    eventId = addEvent(db, {
      childId: child.id,
      title: 'Swimming lesson',
      startTime: '2026-11-18T16:00',
      endTime: '2026-11-18T17:00',
    });
    observationId = addObservation(db, {
      childId: child.id,
      authorId: linkedSpecialist.id,
      body: 'Deniz finished the animal puzzle without help and named every animal.',
      observedOn: '2026-11-19',
    });
    // Records that must not reach the summary: another week and another child
    addTask(db, { childId: child.id, title: 'Next week task', dueDate: '2026-11-24' });
    addTask(db, { childId: otherChild.id, title: 'Other child task', dueDate: '2026-11-18' });
    addObservation(db, { childId: child.id, authorId: linkedSpecialist.id, body: 'Last week', observedOn: '2026-11-13' });
    addObservation(db, { childId: otherChild.id, authorId: linkedSpecialist.id, body: 'Other child', observedOn: '2026-11-18' });
  });

  afterEach(() => {
    db.close();
    setDatabase(null);
  });

  function postSummary(user, childId = child.id, body = { week: WEEK }) {
    return request(app)
      .post(`/api/children/${childId}/ai-summaries`)
      .set('Authorization', `Bearer ${user.token}`)
      .send(body);
  }

  function getSummary(user, childId = child.id, week = WEEK) {
    const query = week === null ? '' : `?week=${week}`;
    return request(app)
      .get(`/api/children/${childId}/ai-summaries${query}`)
      .set('Authorization', `Bearer ${user.token}`);
  }

  it('shows available records only for the selected child before a summary exists', async () => {
    addTask(db, { childId: otherChild.id, title: 'Private', dueDate: '2027-01-01' });
    const path = `/api/children/${child.id}/ai-summaries?overview=1&week=`;
    const overview = (user, week) => request(app).get(path + week).set('Authorization', `Bearer ${user.token}`);
    const res = await overview(linkedSpecialist, WEEK);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ summary: null, demo: true, recordCount: 4, latestDate: '2026-11-24' });
    expect((await overview(parent, '2026-11-30')).body.recordCount).toBe(0);
    expect((await overview(formerSpecialist, WEEK)).status).toBe(403);
    expect((await overview(childAccount, WEEK)).status).toBe(403);
  });

  const EXPECTED_SOURCES = () => [
    { type: 'task', id: taskIds[0], title: 'Finish a puzzle', date: '2026-11-17' },
    { type: 'task', id: taskIds[1], title: 'Read a book', date: '2026-11-18' },
    { type: 'event', id: eventId, title: 'Swimming lesson', date: '2026-11-18T16:00' },
    // An observation has no title: the source shows the start of its text
    {
      type: 'observation',
      id: observationId,
      title: 'Deniz finished the animal puzzle without help and named…',
      date: '2026-11-19',
    },
  ];

  it("gives the parent the mock summary of the week, labelled and linked to only the child's week records (FR-M8-01, FR-M8-03 to FR-M8-05, FR-M8-07)", async () => {
    const res = await postSummary(parent);

    expect(res.status).toBe(201);
    expect(res.body).toEqual({
      id: expect.any(Number),
      childId: child.id,
      week: WEEK,
      role: 'parent',
      label: AI_LABEL,
      summary: MOCK_SUMMARY,
      sources: EXPECTED_SOURCES(),
      requestedBy: { id: parent.id, name: 'Ayşe Demir' },
      createdAt: expect.any(String),
    });
    expect(AI_LABEL).toBe('AI-generated');
  });

  it('returns the stored summary later without calling the AI again', async () => {
    const created = await postSummary(parent);
    // With mock mode off and no key, a new AI call would fail with 503
    process.env.AI_MOCK = 'false';

    const res = await getSummary(parent);

    expect(res.status).toBe(200);
    expect(res.body).toEqual(created.body);
  });

  it('keeps one summary per role: the specialist gets their own (FR-M8-02)', async () => {
    await postSummary(parent);

    expect((await getSummary(linkedSpecialist)).status).toBe(404);

    const res = await postSummary(linkedSpecialist);
    expect(res.status).toBe(201);
    expect(res.body.role).toBe('specialist');
    expect(res.body.requestedBy).toEqual({ id: linkedSpecialist.id, name: 'Mehmet Kaya' });
    expect(res.body.sources).toEqual(EXPECTED_SOURCES());

    expect((await getSummary(parent)).body.role).toBe('parent');
    expect(db.prepare('SELECT COUNT(*) AS n FROM ai_summaries').get().n).toBe(2);
  });

  it('replaces the stored summary when the same role asks again', async () => {
    const first = await postSummary(parent);
    addTask(db, { childId: child.id, title: 'Button a shirt', area: 'Self-care', dueDate: '2026-11-19' });

    const second = await postSummary(parent);

    expect(second.status).toBe(201);
    expect(second.body.id).toBe(first.body.id);
    expect(second.body.sources).toHaveLength(5);
    expect(db.prepare('SELECT COUNT(*) AS n FROM ai_summaries').get().n).toBe(1);
  });

  it('shows a source whose event was deleted with title null', async () => {
    await postSummary(parent);
    db.prepare('DELETE FROM events WHERE id = ?').run(eventId);

    const res = await getSummary(parent);

    expect(res.body.sources.find((source) => source.type === 'event')).toEqual({
      type: 'event',
      id: eventId,
      title: null,
      date: null,
    });
  });

  it('summarizes a week that has only observations', async () => {
    const onlyObservation = addObservation(db, {
      childId: child.id,
      authorId: linkedSpecialist.id,
      body: 'Short note.',
      observedOn: '2026-12-02',
    });

    const res = await postSummary(parent, child.id, { week: '2026-11-30' });

    expect(res.status).toBe(201);
    expect(res.body.sources).toEqual([
      { type: 'observation', id: onlyObservation, title: 'Short note.', date: '2026-12-02' },
    ]);
  });

  it("refuses the child's own account (SDD access table)", async () => {
    expect((await postSummary(childAccount)).status).toBe(403);
    expect((await getSummary(childAccount)).status).toBe(403);
  });

  it.each([
    ['another parent', () => otherParent],
    ['an unlinked specialist', () => unlinkedSpecialist],
    ['a specialist whose link was removed', () => formerSpecialist],
  ])('refuses %s (FR-M2-06)', async (_label, getUser) => {
    expect((await postSummary(getUser())).status).toBe(403);
    expect((await getSummary(getUser())).status).toBe(403);
  });

  it('requires a token', async () => {
    const res = await request(app).post(`/api/children/${child.id}/ai-summaries`).send({ week: WEEK });

    expect(res.status).toBe(401);
  });

  it('returns 404 when no summary has been generated for the week', async () => {
    const res = await getSummary(parent);

    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: 'No AI summary has been generated for this week yet.' });
  });

  it('does not call the AI for a week without tasks or events', async () => {
    const res = await postSummary(parent, child.id, { week: '2026-11-30' });

    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: NO_RECORDS_ERROR });
  });

  it.each([[{}], [{ week: '16.11.2026' }], [{ week: '2026-02-30' }]])('rejects the body %j with 400', async (body) => {
    const res = await postSummary(parent, child.id, body);

    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: WEEK_ERROR });
  });

  it('rejects a GET without a valid week with 400', async () => {
    expect((await getSummary(parent, child.id, null)).status).toBe(400);
    expect((await getSummary(parent, child.id, 'x')).status).toBe(400);
  });

  it('answers 503 and stores nothing when the AI service is unavailable, while the rest keeps working (FR-M8-08)', async () => {
    process.env.AI_MOCK = 'false';

    const res = await postSummary(parent);

    expect(res.status).toBe(503);
    expect(res.body).toEqual({ error: AI_UNAVAILABLE_MESSAGE });
    expect(db.prepare('SELECT COUNT(*) AS n FROM ai_summaries').get().n).toBe(0);

    const tasks = await request(app)
      .get(`/api/children/${child.id}/tasks`)
      .set('Authorization', `Bearer ${parent.token}`);
    expect(tasks.status).toBe(200);
  });
});

describe('AI summary API with a fake Gemini', () => {
  let db;
  let parent;
  let specialist;
  let child;

  beforeEach(() => {
    db = openDatabase(':memory:');
    setDatabase(db);
    parent = createUser(db, { name: 'Ayşe Demir', email: 'ayse@example.com', role: 'parent' });
    specialist = createUser(db, { name: 'Mehmet Kaya', email: 'mehmet@example.com', role: 'specialist' });
    child = createChild(db, { parentId: parent.id, childAccountId: null, name: 'Deniz Demir' });
    const otherParent = createUser(db, { name: 'Kemal Yılmaz', email: 'kemal@example.com', role: 'parent' });
    const otherChild = createChild(db, { parentId: otherParent.id, childAccountId: null, name: 'Ece Yılmaz' });
    linkSpecialist(db, child.id, specialist.id);
    addTask(db, { childId: child.id, title: 'Read a book', dueDate: '2026-11-18' });
    addTask(db, { childId: otherChild.id, title: 'Secret task of another child', dueDate: '2026-11-18' });
    addObservation(db, { childId: child.id, authorId: specialist.id, body: 'Named every animal.', observedOn: '2026-11-17' });
    addObservation(db, { childId: otherChild.id, authorId: specialist.id, body: 'Secret note about another child', observedOn: '2026-11-17' });

    process.env.AI_MOCK = 'false';
    process.env.GEMINI_API_KEY = 'test-key';
  });

  afterEach(() => {
    jest.restoreAllMocks();
    db.close();
    setDatabase(null);
  });

  function fakeGemini(text) {
    return jest.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ candidates: [{ content: { parts: [{ text }] } }] }),
    });
  }

  it('does not save or return a reply if the specialist was unlinked during generation', async () => {
    fakeGemini('Private summary').mockImplementationOnce(async () => {
      db.prepare('UPDATE specialist_links SET active = 0 WHERE specialist_id = ?').run(specialist.id);
      return { ok: true, json: async () => ({ candidates: [{ content: { parts: [{ text: 'Private summary' }] } }] }) };
    });
    const response = await request(app)
      .post(`/api/children/${child.id}/ai-summaries`)
      .set('Authorization', `Bearer ${specialist.token}`)
      .send({ week: WEEK });
    expect(response.status).toBe(403);
    expect(db.prepare('SELECT COUNT(*) AS n FROM ai_summaries').get().n).toBe(0);
  });

  it.each([
    ['parent', () => parent, PARENT_INSTRUCTIONS],
    ['specialist', () => specialist, SPECIALIST_INSTRUCTIONS],
  ])("sends the %s prompt with only the child's records and stores the answer", async (_role, getUser, instructions) => {
    const fetchSpy = fakeGemini('Deniz still has one book to read.');

    const res = await request(app)
      .post(`/api/children/${child.id}/ai-summaries`)
      .set('Authorization', `Bearer ${getUser().token}`)
      .send({ week: WEEK });

    expect(res.status).toBe(201);
    expect(res.body.summary).toBe('Deniz still has one book to read.');
    const body = JSON.parse(fetchSpy.mock.calls[0][1].body);
    expect(body.system_instruction.parts[0].text).toBe(instructions);
    const text = body.contents[0].parts[0].text;
    expect(text).toContain('"Read a book"');
    expect(text).toContain('2026-11-17, Teacher: "Named every animal."');
    expect(text).not.toContain('Secret task of another child');
    expect(text).not.toContain('Secret note about another child');
  });
});
