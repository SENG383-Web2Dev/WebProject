# WebProject – AI-Assisted Child Development Platform

SENG 383 – Software Project III, Fall 2026 · Team **Web2Dev** (Group 2, Section-2)

A web-based decision support platform that brings parents, specialists and the child together around a shared schedule, task list and observation records, with role-based AI summaries. The AI supports decisions; it never makes them.

## Team

| Name | GitHub |
|---|---|
| Hasan Yağız Koşar | [@hasan-yagiz-kosar](https://github.com/hasan-yagiz-kosar) |
| Sude Naz Metli | [@sudenazmetli](https://github.com/sudenazmetli) |
| İrem Ozan | [@iremozan](https://github.com/iremozan) |

- Jira board: https://student-team-kriaqp7j.atlassian.net/jira/software/projects/WEB/boards/4
- CI: https://github.com/SENG383-Web2Dev/WebProject/actions/workflows/ci.yml

## Technology Stack

| Layer | Technology |
|---|---|
| Frontend | React (Vite) |
| Backend | Node.js + Express, JWT authentication |
| Database | SQLite |
| Testing | Jest + Supertest, Vitest, Playwright |
| CI | GitHub Actions |

## Repository Structure

```
WebProject/
├── client/              React (Vite) frontend
├── server/              Node.js + Express backend, SQLite
├── e2e/                 Playwright end-to-end tests (API + client together)
├── docs/
│   ├── PMP.md           Project Management Plan
│   ├── SRS.md           Software Requirements Specification
│   ├── SDD.md           Software Design Document
│   └── img/             Screenshots and diagrams
└── .github/workflows/   CI pipeline
```

## Running Locally

### Prerequisites

- **Node.js**: v22.13+ or v23.4+ (required for built-in `node:sqlite`; CI runs on Node 22)
- **npm**: v10+ (bundled with Node.js)
- **Git**

### 1. Backend Setup (`server`)

Open a terminal and start the backend server:

```bash
cd server
npm install
npm run seed
npm run dev
```

- The backend API runs on `http://localhost:5000`.
- `npm run seed` creates `./data/app.db` and adds the synthetic users, the sample child, specialist links, sample tasks and sample observations (skips automatically if data already exists). The seed accounts are listed in [`server/README.md`](server/README.md); all use the password `password123`.
- To run automated backend tests: `npm test`. `npm run test:coverage` also writes a coverage report and fails if branch coverage is below 60%; CI runs this one.

### 2. Frontend Setup (`client`)

Open a second terminal and start the frontend dev server:

```bash
cd client
npm install
npm run dev
```

- The frontend application runs on `http://localhost:5173`.
- Vite automatically proxies `/api/*` calls to the Express server on port 5000.
- To run automated frontend tests: `npm test`. `npm run test:coverage` adds the coverage report with the same 60% branch check (CI runs this one), and `npm run lint` runs Oxlint.

### 3. Verification

Once both servers are running:

1. Open `http://localhost:5173` in your browser and log in with a seed account, for example `ayse.demir@example.com` / `password123`. You are taken to the home page of your role.
   - To try the task flow (Flow 1): log in as the specialist `mehmet.kaya@example.com` and assign a task to Deniz Demir, then log in as the child `deniz.demir@example.com` and mark it as done under "My Tasks". The parent and the specialist now see its status as Done.
   - In development, the sample accounts on the login screen fill in the credentials for a synthetic user. Press **Log in** to authenticate. The server determines the role.
   - For weekly statistics and AI summaries, log in as the parent or a linked specialist. Choose the week of 16 November 2026 in the schedule or the AI card. On a fresh seed, the shortcut on an empty week takes you straight there. The calendar, summary and statistics share the same week. One of the four seed tasks is done (25%).
   - Press **Get AI summary** to review the four tasks and two observations as source links. Local demo mode uses fixed text and makes no external request. For live generation set `AI_MOCK=false` and supply `GEMINI_API_KEY` in `server/.env`, then restart the API. Keep this file out of Git. See [server configuration](server/README.md#ai-summary-gemini).
2. You can also verify the backend API directly:
   - `GET http://localhost:5000/api/health` — Health check endpoint (`{ "status": "ok", ... }`), no token needed
   - `POST http://localhost:5000/api/auth/login` with `{ "email": "...", "password": "password123" }` — Returns a JWT
   - `GET http://localhost:5000/api/children/1/tasks` with the header `Authorization: Bearer <token>` — Returns the sample child's tasks

The temporary walking-skeleton endpoint `GET /api/tasks` (v0.0) was removed in WEB-47 when the M4 task endpoints replaced it.

### 4. End-to-End Tests (`e2e`)

The Playwright tests open the real app in Chromium. Every module has at least one test, and the three critical flows of SRS Section 4 are covered:

| Module | Test file in `e2e/tests` |
|---|---|
| M1 – Login and roles | `login.spec.js` |
| M2 – Linking specialists | `flow-2-linking.spec.js` (Flow 2) |
| M3 – Weekly schedule | `schedule.spec.js` |
| M4 – Tasks | `tasks.spec.js`, `flow-1-task.spec.js` (Flow 1) |
| M5 – Specialist entries | `observations.spec.js` |
| M6 – Documents | `documents.spec.js` |
| M7 – Weekly statistics | `stats.spec.js` |
| M8 – Role-based AI summary | `flow-3-ai-summary.spec.js` (Flow 3) |

Install the `server` and `client` dependencies first (steps 1 and 2), stop your own dev servers on ports 5000 and 5173, then run:

```bash
cd e2e
npm install
npx playwright install chromium   # first time only, downloads the browser
npm test
```

- Playwright starts the API on port 5000 with a fresh seeded database (`server/data/e2e.db`, not committed) and the client on port 5173, and stops both at the end.
- The API runs with `AI_MOCK=true`, so the AI summary test never calls Gemini and needs no API key.
- The API accepts 300 requests in 15 minutes from one address. The tests together send more, so they start it with a higher `API_RATE_LIMIT`.
- The document test saves its file in `server/uploads/e2e` (not committed), which is emptied before each run.
- `npm run test:headed` shows the browser while the tests run.
- The same tests run in GitHub Actions on every pull request (job "E2E (Playwright)"); when they fail, the HTML report is attached to the run as the `playwright-report` artifact.


### 5. Local performance check (NFR-04)

After installing the Playwright dependencies, run `npm --prefix e2e run test:performance -- --repeat-each=3` from the project root with ports 5000 and 4173 free. The check builds the client and starts a local preview with a separate seeded SQLite database (`server/data/performance.db`). Each page must load in under 2 seconds. See the [WEB-73 verification notes](docs/WEB-73.md).

## Workflow

- Every change goes through a pull request reviewed by a teammate; no direct pushes to `main`.
- Branch names and commit messages start with the Jira issue key:
  - Branch: `WEB-12-express-server`
  - Commit: `WEB-12 Add Express server`
- Only synthetic data is used, created by a seed script.
