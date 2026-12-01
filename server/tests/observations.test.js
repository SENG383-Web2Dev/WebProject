// WEB-54: Tests for the M5 specialist entries (observations) service and API
import request from 'supertest';
import app from '../src/app.js';
import { openDatabase, setDatabase } from '../src/db.js';
import { signToken } from '../src/services/authService.js';
import { validateObservation, canEditObservation, MAX_BODY_LENGTH } from '../src/services/observationService.js';

// ---------- Service rules (no HTTP) ----------

describe('observationService rules', () => {
  const valid = { body: 'Read a short story aloud without help.', observedOn: '2026-11-30' };

  it('accepts a valid observation', () => {
    expect(validateObservation(valid)).toBeNull();
  });

  it('requires the observation text', () => {
    const message = 'Observation text is required';
    expect(validateObservation({ ...valid, body: '' })).toBe(message);
    expect(validateObservation({ ...valid, body: '   ' })).toBe(message);
    expect(validateObservation({ ...valid, body: 42 })).toBe(message);
    expect(validateObservation()).toBe(message);
  });

  it('limits the length of the text', () => {
    expect(validateObservation({ ...valid, body: 'a'.repeat(MAX_BODY_LENGTH) })).toBeNull();
    expect(validateObservation({ ...valid, body: 'a'.repeat(MAX_BODY_LENGTH + 1) })).toBe(
      `Observation text must be at most ${MAX_BODY_LENGTH} characters`
    );
  });

  it('requires a real date in the format YYYY-MM-DD (FR-M5-01)', () => {
    const message = 'Date must be in the format YYYY-MM-DD';
    expect(validateObservation({ ...valid, observedOn: undefined })).toBe(message);
    expect(validateObservation({ ...valid, observedOn: '30.11.2026' })).toBe(message);
    expect(validateObservation({ ...valid, observedOn: '2026-02-30' })).toBe(message);
  });

  it('lets only the author edit an observation (FR-M5-03)', () => {
    expect(canEditObservation({ authorId: 7 }, 7)).toBe(true);
    expect(canEditObservation({ authorId: 7 }, 8)).toBe(false);
    expect(canEditObservation({ authorId: null }, 7)).toBe(false);
  });
});

// ---------- API ----------

describe('Observations API (M5)', () => {
  let db;
  let users;
  let child;
  let otherChild;

  function addUser(name, role) {
    const email = `${name.toLowerCase()}@example.com`;
    const id = Number(
      db
        .prepare('INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, ?)')
        .run(name, email, 'not-used-in-these-tests', role).lastInsertRowid
    );
    return { id, name, email, role, token: `Bearer ${signToken({ id, name, email, role })}` };
  }

  function addChild(parentId, name, childAccountId = null) {
    return Number(
      db
        .prepare('INSERT INTO children (parent_id, child_account_id, name) VALUES (?, ?, ?)')
        .run(parentId, childAccountId, name).lastInsertRowid
    );
  }

  function link(childId, specialistId) {
    db.prepare(
      'INSERT INTO specialist_links (child_id, specialist_id, specialist_type) VALUES (?, ?, ?)'
    ).run(childId, specialistId, 'Teacher');
  }

  function unlink(childId, specialistId) {
    db.prepare('UPDATE specialist_links SET active = 0 WHERE child_id = ? AND specialist_id = ?').run(
      childId,
      specialistId
    );
  }

  const note = { body: 'Read a short story aloud without help.', observedOn: '2026-11-30' };

  const addObservation = (user, childId = child, body = note) =>
    request(app).post(`/api/children/${childId}/observations`).set('Authorization', user.token).send(body);

  const list = (user, childId = child) =>
    request(app).get(`/api/children/${childId}/observations`).set('Authorization', user.token);

  const edit = (user, id, body) =>
    request(app).put(`/api/observations/${id}`).set('Authorization', user.token).send(body);

  beforeEach(() => {
    db = openDatabase(':memory:');
    setDatabase(db);

    users = {
      parent: addUser('Parent', 'parent'),
      otherParent: addUser('OtherParent', 'parent'),
      teacher: addUser('Teacher', 'specialist'),
      coach: addUser('Coach', 'specialist'),
      unlinked: addUser('Unlinked', 'specialist'),
      kid: addUser('Kid', 'child'),
    };
    child = addChild(users.parent.id, 'Kid', users.kid.id);
    otherChild = addChild(users.otherParent.id, 'Other kid');
    link(child, users.teacher.id);
    link(child, users.coach.id);
  });

  afterEach(() => {
    db.close();
    setDatabase(null);
  });

  describe('authentication and access', () => {
    it('returns 401 without a token', async () => {
      const res = await request(app).get(`/api/children/${child}/observations`);
      expect(res.status).toBe(401);
    });

    it('does not return observations to the child (FR-M5-05)', async () => {
      await addObservation(users.teacher);
      const res = await list(users.kid);
      expect(res.status).toBe(403);
      expect(res.body).not.toHaveProperty('length');
    });

    it('returns 403 for a specialist who is not linked to the child (FR-M2-06)', async () => {
      expect((await list(users.unlinked)).status).toBe(403);
      expect((await addObservation(users.unlinked)).status).toBe(403);
    });

    it("returns 403 for another child's parent", async () => {
      expect((await list(users.otherParent)).status).toBe(403);
    });

    it('returns 404 for a child that does not exist', async () => {
      expect((await list(users.parent, 9999)).status).toBe(404);
    });
  });

  describe('POST /api/children/:childId/observations', () => {
    it('lets a linked specialist add a dated observation (FR-M5-01)', async () => {
      const res = await addObservation(users.teacher);
      expect(res.status).toBe(201);
      expect(res.body).toMatchObject({
        childId: child,
        authorId: users.teacher.id,
        authorName: 'Teacher',
        body: note.body,
        observedOn: '2026-11-30',
        edited: false,
      });
    });

    it('trims the text', async () => {
      const res = await addObservation(users.teacher, child, { ...note, body: '  Counted to twenty.  ' });
      expect(res.body.body).toBe('Counted to twenty.');
    });

    it('does not let the parent or the child add an observation', async () => {
      expect((await addObservation(users.parent)).status).toBe(403);
      expect((await addObservation(users.kid)).status).toBe(403);
    });

    it('returns 400 for an invalid observation', async () => {
      const res = await addObservation(users.teacher, child, { body: '', observedOn: '2026-11-30' });
      expect(res.status).toBe(400);
      expect(res.body.error).toBe('Observation text is required');
      expect((await addObservation(users.teacher, child, { body: 'Ok', observedOn: 'yesterday' })).status).toBe(400);
    });
  });

  describe('GET /api/children/:childId/observations', () => {
    it('shows the parent and linked specialists the observations, newest first (FR-M5-02)', async () => {
      await addObservation(users.teacher, child, { body: 'Older note', observedOn: '2026-11-20' });
      await addObservation(users.coach, child, { body: 'Newest note', observedOn: '2026-11-30' });
      await addObservation(users.teacher, child, { body: 'Middle note', observedOn: '2026-11-25' });

      for (const user of [users.parent, users.teacher, users.coach]) {
        const res = await list(user);
        expect(res.status).toBe(200);
        expect(res.body.map((o) => o.body)).toEqual(['Newest note', 'Middle note', 'Older note']);
      }
    });

    it("lists only this child's observations", async () => {
      link(otherChild, users.teacher.id);
      await addObservation(users.teacher, otherChild, { body: 'Other child', observedOn: '2026-11-30' });
      await addObservation(users.teacher);
      const res = await list(users.parent);
      expect(res.body).toHaveLength(1);
      expect(res.body[0].body).toBe(note.body);
    });

    it('keeps an observation when its author is deleted, without the author', async () => {
      await addObservation(users.coach);
      db.prepare('DELETE FROM users WHERE id = ?').run(users.coach.id);
      const res = await list(users.parent);
      expect(res.body[0]).toMatchObject({ authorId: null, authorName: null });
    });
  });

  describe('PUT /api/observations/:id', () => {
    const changed = { body: 'Read two stories aloud.', observedOn: '2026-12-01' };

    it('lets the author edit and marks the observation as edited (FR-M5-03, FR-M5-04)', async () => {
      const { body: created } = await addObservation(users.teacher);
      const res = await edit(users.teacher, created.id, changed);
      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({ id: created.id, body: changed.body, observedOn: '2026-12-01', edited: true });

      const listed = await list(users.parent);
      expect(listed.body[0].edited).toBe(true);
    });

    it('does not let another specialist edit the observation (FR-M5-03)', async () => {
      const { body: created } = await addObservation(users.teacher);
      const res = await edit(users.coach, created.id, changed);
      expect(res.status).toBe(403);
      expect(res.body.error).toBe('Only the author can edit this observation');
    });

    it('does not let the parent or the child edit', async () => {
      const { body: created } = await addObservation(users.teacher);
      expect((await edit(users.parent, created.id, changed)).status).toBe(403);
      expect((await edit(users.kid, created.id, changed)).status).toBe(403);
    });

    it('returns 403 for the author after the parent unlinks them (FR-M2-06)', async () => {
      const { body: created } = await addObservation(users.teacher);
      unlink(child, users.teacher.id);
      expect((await edit(users.teacher, created.id, changed)).status).toBe(403);
    });

    it('returns 400 for an invalid id or body and 404 for a missing observation', async () => {
      const { body: created } = await addObservation(users.teacher);
      expect((await edit(users.teacher, 'abc', changed)).status).toBe(400);
      expect((await edit(users.teacher, created.id, { body: '', observedOn: '2026-12-01' })).status).toBe(400);
      expect((await edit(users.teacher, 9999, changed)).status).toBe(404);
    });

    it('does not mark an observation as edited when the edit is rejected', async () => {
      const { body: created } = await addObservation(users.teacher);
      await edit(users.coach, created.id, changed);
      const listed = await list(users.parent);
      expect(listed.body[0]).toMatchObject({ body: note.body, edited: false });
    });
  });
});
