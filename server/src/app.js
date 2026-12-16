import express from 'express';
import cors from 'cors';
import rateLimit from 'express-rate-limit';
import authRouter from './routes/auth.js';
import childrenRouter from './routes/children.js';
import specialistsRouter from './routes/specialists.js';
import eventsRouter from './routes/events.js';
import observationsRouter from './routes/observations.js';
import tasksRouter from './routes/tasks.js';
import statsRouter from './routes/stats.js';
import aiSummariesRouter from './routes/aiSummaries.js';
import documentsRouter from './routes/documents.js';
import { requireAuth } from './middleware/auth.js';
import { requireChildAccess } from './middleware/childAccess.js';

const app = express();

// 300 requests in 15 minutes; API_RATE_LIMIT changes it (the E2E tests send more, all from one address)
const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: Number(process.env.API_RATE_LIMIT) || 300,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'Too many API requests. Please try again later.' },
});

app.use(cors());
app.use(express.json());

// Public endpoints (no JWT required)
app.get('/api/health', (req, res) => {
  res.status(200).json({
    status: 'ok',
    uptime: process.uptime(),
    timestamp: new Date().toISOString()
  });
});

// M1: Authentication routes (login is public; /me and /logout require JWT)
app.use('/api/auth', authRouter);

// Rate-limit and require a valid JWT on every other /api endpoint (FR-M1-04, NFR-02)
app.use('/api', apiLimiter);
app.use('/api', requireAuth);

// M2: Child access guard (FR-M2-06) + children and specialist-linking routes
app.use('/api/children/:childId', requireChildAccess('parent', 'specialist', 'child'));
app.use('/api/children', childrenRouter);
app.use('/api/specialist', specialistsRouter);

// M5 Specialist entries (WEB-52)
app.use('/api', observationsRouter);

// M3 Weekly schedule (WEB-44)
app.use('/api', eventsRouter);

// M4 Tasks (WEB-47); replaces the walking-skeleton GET /api/tasks
app.use('/api', tasksRouter);

// M7 Weekly statistics (WEB-58)
app.use('/api', statsRouter);

// M8 Role-based AI summary (WEB-62)
app.use('/api', aiSummariesRouter);

// M6 Documents (WEB-55)
app.use('/api', documentsRouter);

// Protected API fallback for unmatched routes
app.use('/api', (req, res) => {
  res.status(404).json({ error: 'Not found.' });
});

// Centralized API error handler
app.use((err, req, res, _next) => {
  if (err?.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'Invalid JSON body.' });
  }
  const status = err.status || 500;
  const message = status === 500 ? 'Internal server error' : err.message;
  return res.status(status).json({ error: message });
});

export default app;
