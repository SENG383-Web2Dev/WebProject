# Software Design Document (SDD)

**Team name:** Web2Dev  
**Version:** ☐ First version (Week 6) ☒ Final (Week 10)  
**Last updated:** 2026-12-07

---

## 1. Architecture Overview

The system is a client–server web application. A React (Vite) single-page client calls a REST API built with Express; the API rate-limits requests, checks each request's JWT and the user's role, and stores data in SQLite. AI summaries are produced by one backend module that calls the Gemini API, or returns a fixed summary in mock mode.

```mermaid
flowchart LR
    User --> Frontend["React (Vite) client"]
    Frontend -->|REST + JWT| Backend["Express REST API"]
    Backend --> DB[(SQLite)]
    Backend --> AI["AI module (Gemini API or mock)"]
```

### Backend Layers

Every request passes through the same layers (`server/src/app.js`), so access rules are checked in one place for all modules (NFR-02).

| Layer | Folder / File | Responsibility |
|---|---|---|
| Routes | `server/src/routes/` | One router per module (`auth.js`, `children.js`, `specialists.js`, `events.js`, `tasks.js`, `observations.js`, `documents.js`, `stats.js`, `aiSummaries.js`). Reads the request, calls a service and sends the JSON response. |
| Middleware | `server/src/middleware/` | `requireAuth` checks the JWT and returns 401 if it is missing or invalid (FR-M1-04). `requireRole` returns 403 if the user's role may not use the endpoint (FR-M1-05). `requireChildAccess` (and `verifyChildAccess` for record-by-id endpoints) lets a request about a child through only for the child's parent, a specialist with an active link (FR-M2-06), or the child's own account where the endpoint allows it; otherwise it returns 403. |
| Services | `server/src/services/` | Validation and business rules, and the SQL queries (through `server/src/db.js`). |
| AI module | `server/src/services/aiService.js` | The only file that calls the Gemini API. The API key is read from the server environment variable `GEMINI_API_KEY` (NFR-03). When `AI_MOCK=true` it returns a fixed summary without calling the API (FR-M8-07); tests and CI use this mode. Throws `AiUnavailableError` (503) when the AI service cannot be reached or returns an invalid/empty response (FR-M8-08). |

### Technology Stack

| Layer | Technology |
|---|---|
| Frontend | React (Vite), React Router |
| Backend | Node.js, Express, JWT authentication, Multer, `express-rate-limit` |
| Database | SQLite (`node:sqlite`) |
| Testing | Vitest + React Testing Library, Jest + Supertest, Playwright |
| CI | GitHub Actions |
| AI | Gemini API, accessed through a single backend module (`aiService.js`); mock mode (`AI_MOCK=true`) for tests and CI |

---

## 2. Module Design

Paths are relative to `server/src/` and `client/src/`. Shared parts used across modules: `middleware/auth.js` and `middleware/childAccess.js` on the backend; `api/client.js` (a `fetch` wrapper that attaches the JWT and throws `ApiError` on non-2xx responses), `auth/AuthContext.jsx`, `auth/useAuth.js`, `components/RoleRoute.jsx` and `components/AppLayout.jsx` (shared top bar and logout) on the frontend.

| Module | Backend (Express) | Frontend (React) | Implements requirements |
|---|---|---|---|
| M1 Login and roles | `routes/auth.js`, `services/authService.js` (bcrypt password check, JWT signing), `middleware/auth.js` | `pages/LoginPage.jsx`, `auth/AuthContext.jsx`, `auth/useAuth.js`, `components/RoleRoute.jsx`, `components/AppLayout.jsx` | FR-M1-01 to FR-M1-06, NFR-01 |
| M2 Linking specialists | `routes/children.js`, `routes/specialists.js`, `services/linkService.js`, `middleware/childAccess.js` | `pages/ParentSpecialistsPage.jsx`, `pages/SpecialistChildrenPage.jsx` | FR-M2-01 to FR-M2-06 |
| M3 Weekly schedule | `routes/events.js`, `services/eventService.js` (end time after start time, week filter) | `components/WeeklySchedule.jsx`, `components/EventForm.jsx` | FR-M3-01 to FR-M3-05 |
| M4 Tasks | `routes/tasks.js`, `services/taskService.js` (required fields, fixed list of development areas: `Language`, `Motor`, `Social-emotional`, `Cognitive`, `Self-care`) | `components/TaskList.jsx`, `components/AssignTaskForm.jsx`, `pages/ChildHomePage.jsx` | FR-M4-01 to FR-M4-06 |
| M5 Specialist entries | `routes/observations.js`, `services/observationService.js` (2000-character body limit, author-only edit, `"edited"` flag) | `components/ObservationList.jsx`, `components/ObservationForm.jsx` | FR-M5-01 to FR-M5-05 |
| M6 Documents | `routes/documents.js`, `services/documentService.js`, `multer` memory storage (PDF, JPG and PNG validation via extension, MIME type and magic bytes, plus 10 MB limit); files are saved in `server/uploads/` (`UPLOAD_DIR`) under UUID file names and excluded from git | `pages/DocumentsPage.jsx`, `components/DocumentList.jsx` | FR-M6-01 to FR-M6-05 |
| M7 Weekly statistics | `routes/stats.js`, `services/statsService.js` (done tasks / tasks due in the week, in total and by development area) | `components/WeeklyStats.jsx` | FR-M7-01 to FR-M7-04 |
| M8 Role-based AI summary | `routes/aiSummaries.js`, `services/summaryService.js` (collects the week's tasks, events and observations the user may see, includes observation authors by `specialist_type` without names, builds the role prompt and persists the summary), `prompts/parentPrompt.js`, `prompts/specialistPrompt.js`, `prompts/rules.js` (the FR-M8-06 rules both prompts end with), `services/aiService.js` | `components/AiSummaryCard.jsx` | FR-M8-01 to FR-M8-08 |

The pages combine these components by role (`App.jsx`):
- **Parent:** `ParentDashboardPage.jsx` (`/parent`) displays M3, M4, M7, M5 and M8 for the selected child; `ParentSpecialistsPage.jsx` (`/parent/specialists`) manages M2 specialist links; `DocumentsPage.jsx` (`/parent/documents`) renders `DocumentList.jsx` (M6).
- **Specialist:** `SpecialistChildrenPage.jsx` (`/specialist`) lists actively linked children (M2) and displays M3, M4, M7, M5, M8 and `DocumentList.jsx` (M6) for the selected child.
- **Child:** `ChildHomePage.jsx` (`/child`) displays only the child's read-only weekly schedule (M3) and own tasks with completion controls (M4) (FR-M1-05).

---

## 3. Data Model

The entities below match the SQLite schema implemented in `server/src/db.js`. Each child's records (events, tasks, observations, documents, AI summaries) belong to one child (`ON DELETE CASCADE`), and access is decided by the user's role and by an active specialist link. Users and child profiles are created by the seed script, because the SRS has no sign-up screen and only synthetic data is used (NFR-03).

```mermaid
erDiagram
    USER ||--o{ CHILD : "parent of"
    USER ||--o| CHILD : "login account of"
    USER ||--o{ SPECIALIST_LINK : "linked as specialist"
    CHILD ||--o{ SPECIALIST_LINK : "has"
    CHILD ||--o{ EVENT : "has"
    CHILD ||--o{ TASK : "has"
    CHILD ||--o{ OBSERVATION : "has"
    CHILD ||--o{ DOCUMENT : "has"
    CHILD ||--o{ AI_SUMMARY : "has"
    USER ||--o{ EVENT : "creates"
    USER ||--o{ TASK : "assigns"
    USER ||--o{ OBSERVATION : "writes"
    USER ||--o{ DOCUMENT : "uploads"
    USER ||--o{ AI_SUMMARY : "requests"

    USER {
        int id PK
        string name
        string email UK
        string password_hash
        string role "parent, specialist or child"
    }
    CHILD {
        int id PK
        int parent_id FK
        int child_account_id FK "child's own login, optional, unique"
        string name
        date birth_date
    }
    SPECIALIST_LINK {
        int id PK
        int child_id FK
        int specialist_id FK
        string specialist_type
        boolean active
        datetime created_at
    }
    EVENT {
        int id PK
        int child_id FK
        int created_by FK
        string title
        datetime start_time
        datetime end_time
        datetime created_at
    }
    TASK {
        int id PK
        int child_id FK
        int assigned_by FK
        string title
        string description
        string development_area
        date due_date
        string status "pending or done"
        datetime done_at
        datetime created_at
    }
    OBSERVATION {
        int id PK
        int child_id FK
        int author_id FK
        string body
        date observed_on
        boolean edited
        datetime created_at
        datetime updated_at
    }
    DOCUMENT {
        int id PK
        int child_id FK
        int uploaded_by FK
        string file_name
        string file_type "PDF, JPG or PNG"
        string stored_name UK
        int size
        datetime uploaded_at
    }
    AI_SUMMARY {
        int id PK
        int child_id FK
        int requested_by FK
        string role "parent or specialist"
        date week_start
        string summary_text
        string source_refs "JSON list of source records"
        datetime created_at
    }
```

**SQLite types.** The types in the diagram are logical types. SQLite has no native date, time or boolean type, so they are stored as follows: `int` as `INTEGER`, `string` as `TEXT`, `date` and `datetime` as ISO-8601 `TEXT` (for example `2026-11-09` and `2026-11-09T14:00`), and `boolean` as `INTEGER` 0 or 1 with a `CHECK` constraint. An event's start and end are full datetimes (`CHECK (end_time > start_time)`), so the rule "end time after start time" (FR-M3-04) is enforced in both service validation and SQLite, and the weekly view selects events whose `start_time` falls in the week.

**AI summaries are stored.** `POST /api/children/:childId/ai-summaries` calls the AI once and saves the result. `GET` returns the saved summary without a new AI call, so opening the dashboard again costs no extra API request. There is at most one summary per child, role and week (`UNIQUE (child_id, role, week_start)`); requesting a new one replaces it via `ON CONFLICT DO UPDATE`. A summary is not updated automatically when records change; the user requests a new one. `source_refs` keeps the type and id of each record the summary used (for example `[{"type":"task","id":12},{"type":"observation","id":4}]`), which the client turns into links (FR-M8-05); if a referenced event is later deleted, `GET` returns its title as `null`.

Note: The temporary `tasks` table created in WEB-23 was replaced by the `TASK` entity in WEB-47 (`dropSampleTasksTable` in `server/src/db.js`).

---

## 4. API / Interfaces

All endpoints except login and the health check require a valid JWT (FR-M1-04); the health check returns no user data. Access checks run in the backend for every request (NFR-02). Bodies are JSON (except `multipart/form-data` for document upload and binary file streaming for document view/download), with camelCase field names in JSON and snake_case column names in the database. Errors return `{ "error": "message" }` with status 400 (invalid input), 401 (missing or invalid token), 403 (not allowed), 404 (not found) or 503 (AI service unavailable). A `week` value is the date of the Monday that starts the week, as `YYYY-MM-DD`.

| Method | Endpoint | Description | Module |
|---|---|---|---|
| POST | `/api/auth/login` | Log in with email and password; returns a JWT and the user's role, which comes from the account (FR-M1-01 to FR-M1-04). For a child account the user also has its child profile id, the same as `GET /api/auth/me` | M1 |
| GET | `/api/auth/me` | The logged-in user's id, name, email and role; for a child account also its child profile id. The client calls it after a page refresh to restore the user and role (FR-M1-05) | M1 |
| POST | `/api/auth/logout` | Log out; the client deletes its stored token (FR-M1-06, Should) | M1 |
| GET | `/api/health` | Health check | — |
| GET | `/api/children` | Child profiles of the logged-in parent, used to choose the child on the dashboard | M2 |
| GET | `/api/children/:childId` | Profile details (`id`, `parentId`, `childAccountId`, `name`, `birthDate`) of a child for the parent, an actively linked specialist, or the child's own account (FR-M2-05, FR-M2-06) | M2 |
| GET | `/api/specialist/children` | Children with an active link to the logged-in specialist (FR-M2-05) | M2 |
| POST | `/api/children/:childId/specialists` | Link a registered specialist; body: `email`, `specialistType`. Returns 404 if the email does not belong to a registered specialist (FR-M2-01, FR-M2-02) | M2 |
| GET | `/api/children/:childId/specialists` | List the specialists linked to a child (FR-M2-03) | M2 |
| DELETE | `/api/children/:childId/specialists/:specialistId` | Unlink a specialist by setting the link inactive; the client asks for confirmation first (FR-M2-04) | M2 |
| GET | `/api/children/:childId/events?week=YYYY-MM-DD` | Events of a child for one week (FR-M3-02, FR-M3-03) | M3 |
| POST | `/api/children/:childId/events` | Add an event; body: `title`, `startTime`, `endTime`. Returns 400 if the end time is not after the start time (FR-M3-01, FR-M3-04) | M3 |
| PUT | `/api/events/:id` | Edit an event; only its creator (FR-M3-05, Should) | M3 |
| DELETE | `/api/events/:id` | Delete an event; only its creator (FR-M3-05, Should) | M3 |
| GET | `/api/children/:childId/tasks` | Tasks of a child with their status and who assigned them. The parent and linked specialists see all of the child's tasks (FR-M4-04); the child account sees only its own tasks (FR-M4-02) | M4 |
| POST | `/api/children/:childId/tasks` | Assign a task; body: `title`, `description`, `developmentArea`, `dueDate`. Returns 400 without a title, due date or valid development area (FR-M4-01, FR-M4-05, FR-M4-06) | M4 |
| PATCH | `/api/tasks/:id/done` | The child marks one of their own tasks as done (FR-M4-03) | M4 |
| GET | `/api/children/:childId/observations` | List observations, newest first; not available to the child (FR-M5-02, FR-M5-05) | M5 |
| POST | `/api/children/:childId/observations` | Add an observation (linked specialist only); body: `body`, `observedOn` (FR-M5-01) | M5 |
| PUT | `/api/observations/:id` | Edit an observation; only its author while still linked, marked as edited (FR-M5-03, FR-M5-04) | M5 |
| POST | `/api/children/:childId/documents` | Upload a PDF, JPG or PNG file up to 10 MB as `multipart/form-data` (field `"file"`); other files return 400 (FR-M6-01, FR-M6-02) | M6 |
| GET | `/api/children/:childId/documents` | List documents with name, type, size, uploader and date; not available to the child (FR-M6-03, FR-M6-05) | M6 |
| GET | `/api/documents/:id?download=1` | View a document inline in the browser (`Content-Disposition: inline`), or download as attachment when `download=1` is passed; not available to the child (FR-M6-04, FR-M6-05) | M6 |
| GET | `/api/children/:childId/stats?week=YYYY-MM-DD` | Task completion rate for a week, in total and by development area; the rate is `null` when no tasks are due, and the client shows "No tasks this week" (FR-M7-01 to FR-M7-04) | M7 |
| POST | `/api/children/:childId/ai-summaries` | Generate a summary of a week with the prompt for the user's role; body: `week`. Saves it and returns the text, the "AI-generated" label and the source records. Returns 400 if the week has no tasks, events or observations, so the AI is not called for nothing, and 503 if the AI service is unavailable (FR-M8-01 to FR-M8-08) | M8 |
| GET | `/api/children/:childId/ai-summaries?week=YYYY-MM-DD` | The saved summary of a week for the user's role, without calling the AI; 404 if none has been generated yet (FR-M8-01, FR-M8-04, FR-M8-05) | M8 |

### Access Rules

`requireChildAccess`, `verifyChildAccess` and `requireRole` apply these rules. In the required scope, a linked specialist sees all of the child's records. Requests about a child from a specialist without an active link return 403 (FR-M2-06).

| Resource | Parent (own child) | Linked specialist | Child (own profile) |
|---|---|---|---|
| Child list & profile | List own children, view profile | List linked children, view profile | View own profile |
| Specialist links | Link, list, unlink | — | — |
| Events | Add, list; edit and delete own | Add, list; edit and delete own | List |
| Tasks | Assign, list all | Assign, list all | List own, mark as done |
| Observations | List | Add, list; edit own | 403 |
| Documents | Upload, list, view/download | Upload, list, view/download | 403 |
| Weekly statistics | View | View | 403 |
| AI summary | Request, view (parent prompt) | Request, view (specialist prompt) | 403 |

---

## 5. Critical Flows

The three flows are the critical flows in SRS Section 4. Each diagram shows the main path and the error case named in the SRS.

### Flow 1: A specialist assigns a task and the child completes it

```mermaid
sequenceDiagram
    actor S as Specialist
    actor C as Child
    participant FE as React client
    participant API as Express API
    participant DB as SQLite

    S->>FE: Fill in the Assign task form and click Assign
    FE->>API: POST /api/children/:childId/tasks with JWT
    Note over API: requireAuth, requireChildAccess (active link)
    alt title or due date missing
        API-->>FE: 400 + error message (FR-M4-05)
        FE-->>S: Show the error under the form
    else valid
        API->>DB: INSERT task with status pending
        DB-->>API: new task id
        API-->>FE: 201 Created + task
        FE-->>S: Task is listed as pending
    end

    C->>FE: Open My tasks
    FE->>API: GET /api/children/:childId/tasks with JWT
    Note over API: childId must be the child's own profile
    API->>DB: SELECT tasks of the child
    DB-->>API: tasks
    API-->>FE: 200 OK + tasks (FR-M4-02)
    C->>FE: Click Done on "Read for 20 minutes"
    FE->>API: PATCH /api/tasks/:id/done with JWT
    Note over API: role is child and the task belongs to the child
    API->>DB: UPDATE task SET status = done, done_at = now
    API-->>FE: 200 OK + task (FR-M4-03)
    FE-->>C: Task is shown as done

    S->>FE: Open the child's task list
    FE->>API: GET /api/children/:childId/tasks with JWT
    API->>DB: SELECT tasks of the child
    API-->>FE: 200 OK + tasks with status
    FE-->>S: The task's status is done (FR-M4-04)
```

### Flow 2: The parent links and unlinks a specialist

```mermaid
sequenceDiagram
    actor P as Parent
    actor S as Specialist
    participant FE as React client
    participant API as Express API
    participant DB as SQLite

    P->>FE: Enter the specialist's email and type, click Link
    FE->>API: POST /api/children/:childId/specialists with JWT
    Note over API: requireAuth, role is parent, the child is the parent's
    API->>DB: SELECT user by email with role specialist
    alt no registered specialist with this email
        API-->>FE: 404 + error message
        FE-->>P: Show "No registered specialist with this email" (FR-M2-02)
    else specialist found
        API->>DB: INSERT specialist_link with active = 1
        API-->>FE: 201 Created
        FE-->>P: Specialist is added to the list (FR-M2-01)
    end

    S->>FE: Open My children
    FE->>API: GET /api/specialist/children with JWT
    API->>DB: SELECT children with an active link to this specialist
    API-->>FE: 200 OK + children
    FE-->>S: The child is in the list (FR-M2-05)

    P->>FE: Click Unlink and confirm
    FE->>API: DELETE /api/children/:childId/specialists/:specialistId with JWT
    API->>DB: UPDATE specialist_link SET active = 0
    API-->>FE: 204 No Content (FR-M2-04)

    S->>FE: Open the child's page again (token still valid)
    FE->>API: GET /api/children/:childId/events with JWT
    Note over API: requireChildAccess finds no active link
    API-->>FE: 403 Forbidden (FR-M2-06)
    FE-->>S: Show "You no longer have access to this child"
```

### Flow 3: The parent gets the AI summary of the week

```mermaid
sequenceDiagram
    actor P as Parent
    participant FE as React client
    participant API as Express API
    participant DB as SQLite
    participant AI as AI module

    P->>FE: Choose a week, click Get AI summary
    FE->>API: POST /api/children/:childId/ai-summaries with JWT, body week
    Note over API: requireAuth, role is parent or specialist, requireChildAccess
    API->>DB: SELECT the week's tasks, events and observations of the child
    DB-->>API: only records the parent may see (FR-M8-03)
    Note over API,AI: In tests and CI AI_MOCK=true, so the AI module returns a fixed summary and Gemini is not called (FR-M8-07)
    API->>AI: parent prompt + records (FR-M8-02, FR-M8-06)
    alt summary returned
        AI-->>API: summary text
        API->>DB: Save AI_SUMMARY with text and source_refs
        API-->>FE: 201 Created + text, label, source records
        FE-->>P: Summary labelled AI-generated, with links to its source records (FR-M8-04, FR-M8-05)
    else AI service unavailable
        AI-->>API: error
        API-->>FE: 503 + error message
        FE-->>P: Show "AI summary is not available right now" (FR-M8-08)
    end
```

In the error case nothing is saved, and the rest of the dashboard keeps working (FR-M8-08).

---

## 6. User Interface

The wireframes below show the main screens and which requirements each part covers.

| Screen | Image | Module |
|---|---|---|
| Login | [`docs/img/ui-login.svg`](img/ui-login.svg) | M1 |
| Parent – weekly dashboard | [`docs/img/ui-parent-dashboard.svg`](img/ui-parent-dashboard.svg) | M3, M4, M5, M7, M8 |
| Child – my week | [`docs/img/ui-child-home.svg`](img/ui-child-home.svg) | M1, M3, M4 |
| Specialist – child page | [`docs/img/ui-specialist-child.svg`](img/ui-specialist-child.svg) | M2, M3, M4, M5, M6, M7, M8 |
| Parent – linked specialists | [`docs/img/ui-parent-specialists.svg`](img/ui-parent-specialists.svg) | M2 |
| Documents | [`docs/img/ui-documents.svg`](img/ui-documents.svg) | M6 |

### Login

![Login wireframe](img/ui-login.svg)

### Parent – weekly dashboard

![Parent weekly dashboard wireframe](img/ui-parent-dashboard.svg)

### Child – my week

![Child my week wireframe](img/ui-child-home.svg)

### Specialist – child page

![Specialist child page wireframe](img/ui-specialist-child.svg)

### Parent – linked specialists

![Parent linked specialists wireframe](img/ui-parent-specialists.svg)

### Documents

![Documents wireframe](img/ui-documents.svg)

---

## 7. Change Log

| Date | Change | By |
|---|---|---|
| 2026-10-30 | SDD template added (WEB-17) | İrem Ozan |
| 2026-10-30 | AI provider decided: Gemini API (WEB-24) | Sude Naz Metli |
| 2026-11-03 | Architecture overview, data model and API list (Stage A, WEB-28) | Sude Naz Metli |
| 2026-11-04 | `GET /api/tasks` access rule updated to match the revised FR-M4-04 (parent sees all of the child's tasks) | Sude Naz Metli |
| 2026-11-07 | Review fixes (PR #11): `CHILD.child_account_id` and its login relation, event times as datetimes, stored AI summaries (`AI_SUMMARY`), `GET /api/children`, `GET /api/auth/me`, tasks moved under `/api/children/:childId`, AI summary week sent in the request body; linked specialists see all of a child's tasks, as in the assignment's required scope (WEB-28) | Sude Naz Metli |
| 2026-11-07 | Stage B: backend layers, module design, access rules, sequence diagrams for the 3 critical flows, screen wireframes; template notes removed (WEB-28) | Sude Naz Metli |
| 2026-11-07 | Temporary walking-skeleton endpoint `GET /api/tasks` (WEB-30, WEB-31) described separately from the final task endpoint | Sude Naz Metli |
| 2026-11-12 | Sample `tasks` table replaced by the `TASK` entity and the temporary `GET /api/tasks` removed (WEB-47); notes on existing endpoints and files updated | Sude Naz Metli |
| 2026-11-14 | Login also returns the child profile id for a child account; specialist page name corrected to `SpecialistChildrenPage.jsx` (WEB-48) | Sude Naz Metli |
| 2026-12-01 | AI summary: shared prompt rules in `prompts/rules.js`, and `POST` returns 400 for a week without tasks or events (WEB-62) | Sude Naz Metli |
| 2026-12-01 | AI summary also uses the observations dated in the week, with the author's specialist type and no name (WEB-62, after M5) | Sude Naz Metli |
| 2026-12-07 | Final version (Week 10, WEB-68): aligned ER diagram with `db.js` (`DOCUMENT.stored_name`, `DOCUMENT.size`, `created_at` fields), added `GET /api/children/:childId` and `download=1` document query, updated module/UI coverage to match the implemented M1–M8 system, removed Week 6 draft notes and marked document as Final | Hasan Yağız Koşar |