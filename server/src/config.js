import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import dotenv from 'dotenv';

// Use the same settings and data files for npm scripts and node server/src/server.js.
const serverDir = fileURLToPath(new URL('../', import.meta.url));
dotenv.config({ path: resolve(serverDir, '.env') });

if (process.env.DB_PATH !== ':memory:') {
  process.env.DB_PATH = resolve(serverDir, process.env.DB_PATH || 'data/app.db');
}
process.env.UPLOAD_DIR = resolve(serverDir, process.env.UPLOAD_DIR || 'uploads');

// A fresh local checkout can run the demo. Never override explicit live mode.
const local = !process.env.NODE_ENV || process.env.NODE_ENV === 'development';
if (local && !process.env.GEMINI_API_KEY?.trim()) {
  process.env.AI_MOCK ??= 'true';
}
