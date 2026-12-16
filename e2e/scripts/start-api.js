// Starts the Express API for the E2E tests on a fresh database filled with the seed data,
// so every test run begins from the same users, child, links and tasks.
import { execFileSync } from 'node:child_process'
import { mkdirSync, rmSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const serverDir = fileURLToPath(new URL('../../server/', import.meta.url))
const dbPath = path.join(serverDir, 'data', process.argv.includes('--performance') ? 'performance.db' : 'e2e.db')
const uploadDir = path.join(serverDir, 'uploads', 'e2e')

// Remove the database of the previous run (SQLite may also leave -wal and -shm files)
for (const file of [dbPath, `${dbPath}-wal`, `${dbPath}-shm`]) {
  rmSync(file, { force: true })
}
mkdirSync(path.dirname(dbPath), { recursive: true })
// Documents uploaded by the M6 test go to their own folder, which is emptied before each run
rmSync(uploadDir, { recursive: true, force: true })

process.env.DB_PATH = dbPath
process.env.UPLOAD_DIR = uploadDir
process.env.PORT = '5000'
// The AI summary (Flow 3) runs in mock mode, so E2E tests never call Gemini (FR-M8-07).
// Set here, it wins over an AI_MOCK value in server/.env, which dotenv does not overwrite.
process.env.AI_MOCK = 'true'
// Every test runs from this computer, so together they pass the API's normal limit of 300 requests in 15 minutes
process.env.API_RATE_LIMIT = '5000'

execFileSync(process.execPath, ['src/seed.js'], { cwd: serverDir, env: process.env, stdio: 'inherit' })

// Launch from outside server/ to also exercise .env and data path resolution.
await import(new URL('../../server/src/server.js', import.meta.url).href)
