// M6 Documents: file rules, storage and database access (see SDD sections 2 to 4)
import { randomUUID } from 'node:crypto';
import { mkdirSync, writeFileSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';

// FR-M6-02: at most 10 MB
export const MAX_FILE_SIZE = 10 * 1024 * 1024;

// FR-M6-01, FR-M6-02: only PDF, JPG and PNG. Each type is checked three ways: the file name,
// the type the browser sent, and the first bytes of the file, so a renamed file is also rejected.
const FILE_TYPES = {
  PDF: { extensions: ['.pdf'], mimeTypes: ['application/pdf'], magic: [0x25, 0x50, 0x44, 0x46], contentType: 'application/pdf' },
  JPG: { extensions: ['.jpg', '.jpeg'], mimeTypes: ['image/jpeg'], magic: [0xff, 0xd8, 0xff], contentType: 'image/jpeg' },
  PNG: { extensions: ['.png'], mimeTypes: ['image/png'], magic: [0x89, 0x50, 0x4e, 0x47], contentType: 'image/png' },
};

export const FILE_TYPE_ERROR = 'Only PDF, JPG and PNG files are allowed.';
export const FILE_SIZE_ERROR = 'The file must be at most 10 MB.';

export function contentTypeFor(fileType) {
  return FILE_TYPES[fileType]?.contentType ?? 'application/octet-stream';
}

function extensionOf(fileName) {
  const dot = fileName.lastIndexOf('.');
  return dot === -1 ? '' : fileName.slice(dot).toLowerCase();
}

function startsWith(buffer, bytes) {
  return buffer.length >= bytes.length && bytes.every((byte, index) => buffer[index] === byte);
}

/**
 * Returns 'PDF', 'JPG' or 'PNG' when the name, the browser's type and the content agree, otherwise null.
 * @param {{ originalname: string, mimetype: string, buffer: Buffer }} file
 */
export function detectFileType(file) {
  const extension = extensionOf(file.originalname);
  for (const [type, rule] of Object.entries(FILE_TYPES)) {
    if (rule.extensions.includes(extension) && rule.mimeTypes.includes(file.mimetype) && startsWith(file.buffer, rule.magic)) {
      return type;
    }
  }
  return null;
}

// Keeps the name the user sees, without folder parts or control characters, at most 200 characters
export function cleanFileName(name) {
  const base = String(name).split(/[\\/]/).pop().replace(/[\u0000-\u001f\u007f]/g, '').trim();
  return (base || 'document').slice(-200);
}

// Folder for the uploaded files: server/uploads by default (not committed), or UPLOAD_DIR (tests use a temporary folder)
export function getUploadDir() {
  return resolve(process.env.UPLOAD_DIR || './uploads');
}

// The file is saved under a random name, so the user's file name never becomes part of a path on the server
function saveFile(buffer, fileType) {
  const dir = getUploadDir();
  mkdirSync(dir, { recursive: true });
  const storedName = `${randomUUID()}${FILE_TYPES[fileType].extensions[0]}`;
  writeFileSync(join(dir, storedName), buffer);
  return storedName;
}

export function storedFilePath(document) {
  return join(getUploadDir(), document.storedName);
}

export function storedFileExists(document) {
  return existsSync(storedFilePath(document));
}

const SELECT_DOCUMENT = `
  SELECT d.id, d.child_id, d.uploaded_by, u.name AS uploaded_by_name, d.file_name, d.file_type,
         d.stored_name, d.size, d.uploaded_at
  FROM documents d
  LEFT JOIN users u ON u.id = d.uploaded_by`;

function toDocument(row) {
  return {
    id: row.id,
    childId: row.child_id,
    fileName: row.file_name,
    fileType: row.file_type,
    size: row.size,
    uploadedBy: row.uploaded_by === null ? null : { id: row.uploaded_by, name: row.uploaded_by_name },
    uploadedAt: row.uploaded_at,
    storedName: row.stored_name,
  };
}

// What the API returns: everything except where the file is stored on the server
export function toPublicDocument(document) {
  const { storedName: _storedName, ...rest } = document;
  return rest;
}

// The child's documents, newest first (FR-M6-03)
export function listDocuments(db, childId) {
  return db
    .prepare(`${SELECT_DOCUMENT} WHERE d.child_id = ? ORDER BY d.uploaded_at DESC, d.id DESC`)
    .all(childId)
    .map(toDocument);
}

export function getDocumentById(db, id) {
  const row = db.prepare(`${SELECT_DOCUMENT} WHERE d.id = ?`).get(id);
  return row ? toDocument(row) : null;
}

/**
 * Checks the uploaded file, saves it and stores its details (FR-M6-01, FR-M6-02).
 * Returns { error } for a file that is not allowed, otherwise { document }.
 */
export function createDocument(db, { childId, uploadedBy, file }) {
  if (!file) {
    return { error: 'Choose a file to upload.' };
  }
  const fileType = detectFileType(file);
  if (!fileType) {
    return { error: FILE_TYPE_ERROR };
  }
  const storedName = saveFile(file.buffer, fileType);
  const result = db
    .prepare(
      'INSERT INTO documents (child_id, uploaded_by, file_name, file_type, stored_name, size) VALUES (?, ?, ?, ?, ?, ?)'
    )
    .run(childId, uploadedBy, cleanFileName(file.originalname), fileType, storedName, file.size);
  return { document: getDocumentById(db, Number(result.lastInsertRowid)) };
}
