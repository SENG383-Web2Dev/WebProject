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
   - To see the weekly statistics (M7): log in as the parent or a linked specialist and open the "Weekly Statistics" card. The seed tasks are due in the week of 16 November 2026, so press "Previous" until that week is shown (25%, 1 of 4 tasks done); a week with no tasks due shows "No tasks this week".
   - To try the AI summary (M8, Flow 3): start the server with `AI_MOCK=true` (copy `server/.env.example` to `server/.env`, which turns it on), log in as the parent, go to the week of 16 November 2026 in the "AI Summary" card and press "Get AI summary". The summary is labelled "AI-generated" and lists the tasks and the two seed observations it is based on as links. Mock mode returns a fixed text without calling Gemini; for real summaries set `AI_MOCK=false` and your own `GEMINI_API_KEY` in `server/.env`. Without either, the card shows "AI summary is not available right now".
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


## Workflow

- Every change goes through a pull request reviewed by a teammate; no direct pushes to `main`.
- Branch names and commit messages start with the Jira issue key:
  - Branch: `WEB-12-express-server`
  - Commit: `WEB-12 Add Express server`
- Only synthetic data is used, created by a seed script.
