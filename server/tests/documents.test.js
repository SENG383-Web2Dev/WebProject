// WEB-57: Tests for the M6 documents service and API
import { mkdtempSync, rmSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import request from 'supertest';
import app from '../src/app.js';
import { openDatabase, setDatabase } from '../src/db.js';
import { signToken } from '../src/services/authService.js';
import {
  MAX_FILE_SIZE,
  FILE_TYPE_ERROR,
  FILE_SIZE_ERROR,
  detectFileType,
  cleanFileName,
} from '../src/services/documentService.js';

// Small files that start with the real signature of each type
const PDF = Buffer.concat([Buffer.from('%PDF-1.7\n'), Buffer.from('synthetic test report\n%%EOF')]);
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
const JPG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46, 0x49, 0x46]);

// ---------- Service rules (no HTTP) ----------

describe('documentService rules', () => {
  const file = (originalname, mimetype, buffer) => ({ originalname, mimetype, buffer });

  it('accepts PDF, JPG and PNG files (FR-M6-01)', () => {
    expect(detectFileType(file('report.pdf', 'application/pdf', PDF))).toBe('PDF');
    expect(detectFileType(file('drawing.JPG', 'image/jpeg', JPG))).toBe('JPG');
    expect(detectFileType(file('photo.jpeg', 'image/jpeg', JPG))).toBe('JPG');
    expect(detectFileType(file('scan.png', 'image/png', PNG))).toBe('PNG');
  });

  it('rejects other types and renamed files (FR-M6-02)', () => {
    expect(detectFileType(file('notes.docx', 'application/msword', Buffer.from('PK')))).toBeNull();
    expect(detectFileType(file('notes.txt', 'text/plain', Buffer.from('hello')))).toBeNull();
    // A text file renamed to .pdf: the name and type say PDF, the content does not
    expect(detectFileType(file('fake.pdf', 'application/pdf', Buffer.from('hello')))).toBeNull();
    // A PDF without a file extension
    expect(detectFileType(file('report', 'application/pdf', PDF))).toBeNull();
    // A PNG uploaded with a .pdf name
    expect(detectFileType(file('image.pdf', 'application/pdf', PNG))).toBeNull();
  });

  it('keeps only the file name, without folders or control characters', () => {
    expect(cleanFileName('C:\\Users\\a\\okul-raporu.pdf')).toBe('okul-raporu.pdf');
    expect(cleanFileName('../../etc/passwd.png')).toBe('passwd.png');
    expect(cleanFileName('rapor\u0000.pdf')).toBe('rapor.pdf');
    expect(cleanFileName('')).toBe('document');
  });
});

// ---------- API ----------

describe('Documents API (M6)', () => {
  let db;
  let users;
  let child;
  let otherChild;
  let uploadDir;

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

  const upload = (user, { buffer = PDF, filename = 'school-report.pdf', contentType = 'application/pdf', childId = child } = {}) =>
    request(app)
      .post(`/api/children/${childId}/documents`)
      .set('Authorization', user.token)
      .attach('file', buffer, { filename, contentType });

  const list = (user, childId = child) =>
    request(app).get(`/api/children/${childId}/documents`).set('Authorization', user.token);

  const download = (user, id, query = '') =>
    request(app).get(`/api/documents/${id}${query}`).set('Authorization', user.token).buffer(true);

  beforeAll(() => {
    uploadDir = mkdtempSync(join(tmpdir(), 'web2dev-uploads-'));
    process.env.UPLOAD_DIR = uploadDir;
  });

  afterAll(() => {
    delete process.env.UPLOAD_DIR;
    rmSync(uploadDir, { recursive: true, force: true });
  });

  beforeEach(() => {
    db = openDatabase(':memory:');
    setDatabase(db);

    users = {
      parent: addUser('Parent', 'parent'),
      otherParent: addUser('OtherParent', 'parent'),
      teacher: addUser('Teacher', 'specialist'),
      unlinked: addUser('Unlinked', 'specialist'),
      kid: addUser('Kid', 'child'),
    };
    child = addChild(users.parent.id, 'Kid', users.kid.id);
    otherChild = addChild(users.otherParent.id, 'Other kid');
    link(child, users.teacher.id);
  });

  afterEach(() => {
    db.close();
    setDatabase(null);
  });

  describe('access', () => {
    it('returns 401 without a token', async () => {
      expect((await request(app).get(`/api/children/${child}/documents`)).status).toBe(401);
    });

    it('does not let the child list, upload or download documents (FR-M6-05)', async () => {
      const { body: document } = await upload(users.parent);
      expect((await list(users.kid)).status).toBe(403);
      expect((await upload(users.kid)).status).toBe(403);
      expect((await download(users.kid, document.id)).status).toBe(403);
    });

    it('returns 403 for an unlinked specialist and for another parent (FR-M2-06)', async () => {
      const { body: document } = await upload(users.parent);
      expect((await list(users.unlinked)).status).toBe(403);
      expect((await upload(users.unlinked)).status).toBe(403);
      expect((await download(users.unlinked, document.id)).status).toBe(403);
      expect((await download(users.otherParent, document.id)).status).toBe(403);
    });

    it('returns 403 for a specialist after the parent unlinks them', async () => {
      const { body: document } = await upload(users.teacher);
      unlink(child, users.teacher.id);
      expect((await download(users.teacher, document.id)).status).toBe(403);
    });
  });

  describe('POST /api/children/:childId/documents', () => {
    it('lets the parent and a linked specialist upload PDF, JPG and PNG files (FR-M6-01)', async () => {
      const pdf = await upload(users.parent);
      expect(pdf.status).toBe(201);
      expect(pdf.body).toMatchObject({
        childId: child,
        fileName: 'school-report.pdf',
        fileType: 'PDF',
        size: PDF.length,
        uploadedBy: { id: users.parent.id, name: 'Parent' },
      });
      expect(pdf.body).not.toHaveProperty('storedName');

      const jpg = await upload(users.teacher, { buffer: JPG, filename: 'drawing.jpg', contentType: 'image/jpeg' });
      expect(jpg.status).toBe(201);
      expect(jpg.body.fileType).toBe('JPG');

      const png = await upload(users.teacher, { buffer: PNG, filename: 'scan.png', contentType: 'image/png' });
      expect(png.body.fileType).toBe('PNG');
    });

    it('keeps Turkish characters in the file name', async () => {
      const res = await upload(users.parent, { filename: 'gelişim-raporu-öğretmen.pdf' });
      expect(res.body.fileName).toBe('gelişim-raporu-öğretmen.pdf');
    });

    it('saves the file under a random name, not the user\'s name', async () => {
      const before = readdirSync(uploadDir).length;
      await upload(users.parent, { filename: '../../evil.pdf' });
      const files = readdirSync(uploadDir);
      expect(files).toHaveLength(before + 1);
      expect(files.some((name) => name.includes('evil'))).toBe(false);
    });

    it('rejects other file types and renamed files (FR-M6-02)', async () => {
      const docx = await upload(users.parent, {
        buffer: Buffer.from('PK fake word file'),
        filename: 'notes.docx',
        contentType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      });
      expect(docx.status).toBe(400);
      expect(docx.body.error).toBe(FILE_TYPE_ERROR);

      const fake = await upload(users.parent, { buffer: Buffer.from('not a pdf'), filename: 'fake.pdf' });
      expect(fake.status).toBe(400);
    });

    it('rejects files larger than 10 MB (FR-M6-02)', async () => {
      const big = Buffer.concat([PDF, Buffer.alloc(MAX_FILE_SIZE)]);
      const res = await upload(users.parent, { buffer: big });
      expect(res.status).toBe(400);
      expect(res.body.error).toBe(FILE_SIZE_ERROR);
    });

    it('accepts a file of exactly 10 MB', async () => {
      const exact = Buffer.concat([PDF, Buffer.alloc(MAX_FILE_SIZE - PDF.length)]);
      expect((await upload(users.parent, { buffer: exact })).status).toBe(201);
    });

    it('returns 400 when no file is sent', async () => {
      const res = await request(app)
        .post(`/api/children/${child}/documents`)
        .set('Authorization', users.parent.token)
        .field('note', 'no file');
      expect(res.status).toBe(400);
      expect(res.body.error).toBe('Choose a file to upload.');
    });

    it('returns 400 for a file in another field', async () => {
      const res = await request(app)
        .post(`/api/children/${child}/documents`)
        .set('Authorization', users.parent.token)
        .attach('other', PDF, { filename: 'report.pdf', contentType: 'application/pdf' });
      expect(res.status).toBe(400);
    });
  });

  describe('GET /api/children/:childId/documents', () => {
    it('lists the documents with name, type, uploader and date, newest first (FR-M6-03)', async () => {
      await upload(users.parent, { filename: 'first.pdf' });
      await upload(users.teacher, { buffer: PNG, filename: 'second.png', contentType: 'image/png' });

      for (const user of [users.parent, users.teacher]) {
        const res = await list(user);
        expect(res.status).toBe(200);
        expect(res.body.map((d) => d.fileName)).toEqual(['second.png', 'first.pdf']);
        expect(res.body[0]).toMatchObject({ fileType: 'PNG', uploadedBy: { name: 'Teacher' } });
        expect(res.body[0].uploadedAt).toEqual(expect.any(String));
        expect(res.body[0]).not.toHaveProperty('storedName');
      }
    });

    it("lists only this child's documents", async () => {
      link(otherChild, users.teacher.id);
      await upload(users.teacher, { childId: otherChild, filename: 'other.pdf' });
      await upload(users.parent);
      const res = await list(users.parent);
      expect(res.body.map((d) => d.fileName)).toEqual(['school-report.pdf']);
    });

    it('keeps a document without an uploader when the account of the uploader is deleted', async () => {
      await upload(users.teacher);
      db.prepare('DELETE FROM users WHERE id = ?').run(users.teacher.id);

      const res = await list(users.parent);
      expect(res.status).toBe(200);
      expect(res.body).toHaveLength(1);
      expect(res.body[0]).toMatchObject({ fileName: 'school-report.pdf', uploadedBy: null });
    });
  });

  describe('GET /api/documents/:id', () => {
    it('shows the document in the browser (FR-M6-04)', async () => {
      const { body: document } = await upload(users.teacher);
      const res = await download(users.parent, document.id);
      expect(res.status).toBe(200);
      expect(res.headers['content-type']).toMatch(/^application\/pdf/);
      expect(res.headers['content-disposition']).toMatch(/^inline;/);
      expect(res.headers['x-content-type-options']).toBe('nosniff');
      expect(Buffer.compare(res.body, PDF)).toBe(0);
    });

    it('downloads the document with ?download=1 under its original name (FR-M6-04)', async () => {
      const { body: document } = await upload(users.parent, { buffer: PNG, filename: 'çizim.png', contentType: 'image/png' });
      const res = await download(users.teacher, document.id, '?download=1');
      expect(res.status).toBe(200);
      expect(res.headers['content-type']).toMatch(/^image\/png/);
      expect(res.headers['content-disposition']).toBe(`attachment; filename*=UTF-8''${encodeURIComponent('çizim.png')}`);
    });

    it('returns 400 for an invalid id and 404 for a missing document', async () => {
      expect((await download(users.parent, 'abc')).status).toBe(400);
      expect((await download(users.parent, 9999)).status).toBe(404);
    });

    it('returns 404 when the stored file is missing', async () => {
      const { body: document } = await upload(users.parent);
      const { stored_name: storedName } = db.prepare('SELECT stored_name FROM documents WHERE id = ?').get(document.id);
      rmSync(join(uploadDir, storedName));
      expect((await download(users.parent, document.id)).status).toBe(404);
    });
  });
});
