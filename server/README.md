# Server – Backend API

Node.js + Express backend with SQLite.

## Endpoints

- `GET /api/health` – Health check endpoint returning `{ status: "ok", uptime, timestamp }`.
- `POST /api/auth/login` – Authenticate with `{ email, password }`; returns `{ token, user: { id, name, email, role } }` or `401`/`400` `{ error }`. For a child account `user` also has `childProfileId`.
- `GET /api/auth/me` – Protected (`Bearer <token>`); returns the logged-in user's profile `{ id, name, email, role }` (plus `childProfileId` for a child account), the same object as the login `user`.
- `POST /api/auth/logout` – Protected (`Bearer <token>`); returns `{ message: "Logged out." }`.
- `GET /api/children` – Protected (`parent`); returns child profiles owned by the logged-in parent.
- `GET /api/children/:childId` – Protected (`requireChildAccess`: owning parent, actively linked specialist, or the child's own account); returns the child profile (`403` otherwise, `FR-M2-06`).
- `GET /api/children/:childId/specialists` – Protected (`parent`); returns specialists actively linked to the child.
- `POST /api/children/:childId/specialists` – Protected (`parent`); links a registered specialist by `{ email, specialistType }` (`404` if not a registered specialist).
- `DELETE /api/children/:childId/specialists/:specialistId` – Protected (`parent`); marks the active specialist link inactive (`204 No Content`).
- `GET /api/specialist/children` – Protected (`specialist`); returns children actively linked to the logged-in specialist.
- `GET /api/children/:childId/tasks` – Protected (`requireChildAccess`: owning parent, actively linked specialist, or the child's own account); returns the child's tasks with `status` (`pending` or `done`) and `assignedBy` `{ id, name }`, earliest due date first (`FR-M4-02`, `FR-M4-04`).
- `POST /api/children/:childId/tasks` – Protected (`parent` or linked `specialist`); assigns a task with `{ title, description, developmentArea, dueDate }`. `title` and `dueDate` (`YYYY-MM-DD`) are required and `developmentArea` must be one of `Language`, `Motor`, `Social-emotional`, `Cognitive`, `Self-care` (`400` otherwise, `FR-M4-01`, `FR-M4-05`, `FR-M4-06`). Returns `201` with the new `pending` task.
- `PATCH /api/tasks/:id/done` – Protected (`child`); the child marks one of their own tasks as done (`403` for another child's task, `404` if the task does not exist, `FR-M4-03`).
- `GET /api/children/:childId/stats?week=YYYY-MM-DD` – Protected (`parent` or linked `specialist`; the child gets `403`, `FR-M7-03`); returns the completion rate of the tasks due in the 7 days starting on `week`: `{ week, total: { due, done, rate }, byArea: [{ developmentArea, due, done, rate }] }`. `rate` is `done / due`, or `null` when no tasks are due (`FR-M7-01`, `FR-M7-02`, `FR-M7-04`); `byArea` lists only the areas that have tasks due, in the order of the fixed area list. `400` if `week` is missing or not a date.
- `POST /api/children/:childId/ai-summaries` – Protected (`parent` or linked `specialist`; the child gets `403`); body `{ week }`. Sends the week's tasks (due in the week), events (starting in it) and observations (dated in it, with the author's specialist type) with the prompt for the user's role to the AI module, stores the result and returns `201` with `{ id, childId, week, role, label: "AI-generated", summary, sources: [{ type, id, title, date }], requestedBy: { id, name }, createdAt }` (`FR-M8-01` to `FR-M8-07`). A new request for the same child, role and week replaces the stored summary. `400` for an invalid week or a week without tasks, events or observations, `503` if the AI service is unavailable (`FR-M8-08`).
- `GET /api/children/:childId/ai-summaries?week=YYYY-MM-DD` returns the stored summary for the user's role without calling the AI, or `404` if none has been generated yet. Add `&overview=1` for the dashboard response with `summary` (nullable), `demo`, the week's `recordCount` and the child's `latestDate` across all weeks. The same role and child access rules apply.

All other `/api/*` endpoints require a valid `Authorization: Bearer <token>` header (`requireAuth` -> `401` on missing/invalid token) and can restrict roles via `requireRole(...roles)` (`403` when role is not allowed).

## Running Locally

1. Install dependencies:
   ```bash
   cd server
   npm install
   ```

2. Start the development server (auto-reloads on file changes):
   ```bash
   npm run dev
   ```

3. Run automated tests (Jest + Supertest):
   ```bash
   npm test
   ```

4. Run test coverage (fails if branch coverage is below 40%, as in CI):
   ```bash
   npm run test:coverage
   ```

## AI summary (Gemini)

- `src/services/aiService.js` is the only file that calls the Gemini API (`generateContent`, model `gemini-3.8-flash` unless `GEMINI_MODEL` is set). The key is read from `GEMINI_API_KEY` in `.env` and sent in the `x-goog-api-key` header; it never reaches the client (`NFR-03`).
- Both the server and seed entry points load `server/.env` and resolve relative `DB_PATH` and `UPLOAD_DIR` values from `server/`. Existing process variables take precedence. Restart the server after changes.
- With `AI_MOCK=true`, the service returns fixed demo text without contacting Gemini (`FR-M8-07`). This is also the default when both `AI_MOCK` and the key are absent and `NODE_ENV` is unset or `development`.
- For live summaries use `AI_MOCK=false` with a server-side `GEMINI_API_KEY`. In live mode, a missing key, failed request, timeout (30 seconds) or empty answer returns `503` and leaves any previous summary intact. After switching from demo to live mode, choose **Get a new summary** to replace saved demo text.

## Database (SQLite)

- Uses Node's built-in `node:sqlite` module, so there is no extra package to install (requires Node 22.13+ or 23.4+; the project uses Node 22 in CI).
- The database file is set by `DB_PATH` in `.env` (default `./data/app.db`). The file is git-ignored.
- `src/db.js` exports `openDatabase()`, which creates the tables if they do not exist:
  - `users`: `id`, `name`, `email` (unique, case-insensitive), `password_hash` (bcrypt), `role` (`parent`, `specialist`, or `child`).
  - `children`: `id`, `parent_id` (FK -> `users`), `child_account_id` (unique FK -> `users`, optional), `name`, `birth_date`.
  - `specialist_links`: `id`, `child_id` (FK -> `children`), `specialist_id` (FK -> `users`), `specialist_type`, `active` (`0` or `1`), `created_at`, `UNIQUE (child_id, specialist_id)`.
  - `events`: `id`, `child_id` (FK -> `children`), `created_by` (FK -> `users`), `title`, `start_time`, `end_time`, `created_at`.
  - `tasks`: `id`, `child_id` (FK -> `children`), `assigned_by` (FK -> `users`), `title`, `description`, `development_area`, `due_date`, `status` (`pending` or `done`), `done_at`, `created_at`. A database created before WEB-47 still has the old walking-skeleton `tasks` table (`id`, `title`, `done`, `created_at`); `openDatabase()` drops it and creates the new one, because it only held sample rows.
  - `ai_summaries`: `id`, `child_id` (FK -> `children`), `requested_by` (FK -> `users`), `role` (`parent` or `specialist`), `week_start`, `summary_text`, `source_refs` (JSON list of `{ type, id }`), `created_at`, `UNIQUE (child_id, role, week_start)`.
- Seed the database with synthetic users, child profiles, initial specialist links, and sample tasks and observations for Deniz Demir (idempotent):
  ```bash
  npm run seed
  ```

### Synthetic Seed Users (Password: `password123`)

| Name | Email | Role |
|---|---|---|
| Ayşe Demir | `ayse.demir@example.com` | `parent` |
| Mehmet Kaya | `mehmet.kaya@example.com` | `specialist` |
| Zeynep Arslan | `zeynep.arslan@example.com` | `specialist` |
| Selin Öz | `selin.oz@example.com` | `specialist` |
| Deniz Demir | `deniz.demir@example.com` | `child` |
