// M6 Documents: HTTP endpoints (see SDD section 4)
import { Router } from 'express';
import multer from 'multer';
import { getDatabase } from '../db.js';
import { requireRole } from '../middleware/auth.js';
import { verifyChildAccess } from '../services/linkService.js';
import {
  MAX_FILE_SIZE,
  FILE_SIZE_ERROR,
  contentTypeFor,
  createDocument,
  getDocumentById,
  listDocuments,
  storedFileExists,
  storedFilePath,
  toPublicDocument,
} from '../services/documentService.js';

const router = Router();

// The parent and linked specialists upload, list and download documents; the child gets 403 (FR-M6-05)
const canUseDocuments = requireRole('parent', 'specialist');

// The file is kept in memory first (at most 10 MB), so its content can be checked before it is saved.
// defParamCharset keeps Turkish characters in file names.
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_FILE_SIZE, files: 1 },
  defParamCharset: 'utf8',
}).single('file');

function parseId(value) {
  const id = Number(value);
  return Number.isInteger(id) && id > 0 ? id : null;
}

// Runs multer and turns its errors into 400 answers (FR-M6-02)
function receiveFile(req, res, next) {
  upload(req, res, (error) => {
    if (!error) {
      return next();
    }
    if (error instanceof multer.MulterError) {
      const message = error.code === 'LIMIT_FILE_SIZE' ? FILE_SIZE_ERROR : 'Upload one file in the "file" field.';
      return res.status(400).json({ error: message });
    }
    return next(error);
  });
}

// Requests under /api/children/:childId already passed requireChildAccess in app.js (FR-M2-06).

// POST /api/children/:childId/documents  multipart/form-data, field "file"  (FR-M6-01, FR-M6-02)
router.post('/children/:childId/documents', canUseDocuments, receiveFile, (req, res) => {
  const childId = parseId(req.params.childId);
  if (!childId) {
    return res.status(400).json({ error: 'Invalid child id' });
  }
  try {
    const { document, error } = createDocument(getDatabase(), { childId, uploadedBy: req.user.id, file: req.file });
    if (error) {
      return res.status(400).json({ error });
    }
    res.status(201).json(toPublicDocument(document));
  } catch (error) {
    res.status(500).json({ error: 'Failed to upload the document' });
  }
});

// GET /api/children/:childId/documents  (FR-M6-03, FR-M6-05)
router.get('/children/:childId/documents', canUseDocuments, (req, res) => {
  const childId = parseId(req.params.childId);
  if (!childId) {
    return res.status(400).json({ error: 'Invalid child id' });
  }
  try {
    res.status(200).json(listDocuments(getDatabase(), childId).map(toPublicDocument));
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch documents' });
  }
});

// GET /api/documents/:id[?download=1]  (FR-M6-04, FR-M6-05)
// Shows the file in the browser, or downloads it with ?download=1.
// The user must still have access to the document's child (FR-M2-06).
router.get('/documents/:id', canUseDocuments, (req, res) => {
  const id = parseId(req.params.id);
  if (!id) {
    return res.status(400).json({ error: 'Invalid document id' });
  }
  try {
    const db = getDatabase();
    const document = getDocumentById(db, id);
    if (!document) {
      return res.status(404).json({ error: 'Document not found' });
    }
    try {
      verifyChildAccess(db, req.user, document.childId, ['parent', 'specialist']);
    } catch (error) {
      return res.status(error.status || 403).json({ error: error.message });
    }
    if (!storedFileExists(document)) {
      return res.status(404).json({ error: 'The file of this document is missing' });
    }

    const disposition = req.query.download === '1' ? 'attachment' : 'inline';
    res.set({
      'Content-Type': contentTypeFor(document.fileType),
      'Content-Disposition': `${disposition}; filename*=UTF-8''${encodeURIComponent(document.fileName)}`,
      'X-Content-Type-Options': 'nosniff',
    });
    return res.sendFile(storedFilePath(document), (error) => {
      if (error && !res.headersSent) {
        res.status(500).json({ error: 'Failed to send the document' });
      }
    });
  } catch (error) {
    return res.status(500).json({ error: 'Failed to fetch the document' });
  }
});

export default router;
