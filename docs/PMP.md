# Project Management Plan (PMP)

> The purpose of this PMP is to practice planning and tracking work in Jira. Keep it short: most of the content is a summary of what you set up in Jira.
> Keep this file at `docs/PMP.md`. Each section is one Jira epic (PMP-1 … PMP-6); mark the epic Done when the section is complete.
> Save screenshots in `docs/img/`.

| Section | Content | Required by |
|---|---|---|
| PMP-1 | Project, Jira setup, team and roles | Week 6 |
| PMP-2 | Work packages (epics) and sprint plan | Week 6 |
| PMP-3 | Progress review: mid-term (v0.1) | Mid-term evaluation (Week 8 / 9) |
| PMP-4 | Progress review: v0.2 | Week 10 |
| PMP-5 | Progress review: final (v1.0) | Final evaluation |
| PMP-6 | Retrospective | Final evaluation |

---

## PMP-1. Project and Team

### Project and Jira Setup

**Project in one sentence:** A web-based decision support platform that brings parents, specialists and the child together around a shared schedule, task list and observation records, with role-based AI summaries.  
**Jira project key:** WEB  
**Jira board link:** https://student-team-kriaqp7j.atlassian.net/jira/software/projects/WEB/boards/4  
**GitHub repository:** https://github.com/SENG383-Web2Dev/WebProject  

### Team and Roles

| Name | Jira / GitHub username | Role |
|---|---|---|
| Hasan Yağız Koşar | Hasan Yağız Koşar / hasan-yagiz-kosar | Full-Stack Developer |
| Sude Naz Metli | Sudenaz Metli / sudenazmetli | Full-Stack Developer, Team Contact Person |
| İrem Ozan | İrem Ozan / iremozan | Full-Stack Developer |

---

## PMP-2. Plan

### Work Packages (Epics)

> One row per Jira epic. Number of tasks = how many tasks you created under that epic.

| Epic | Owner | Number of tasks | Planned sprint(s) |
|---|---|---|---|
| M1 – Login and roles | Hasan Yağız Koşar | 4 | Sprint 2 |
| M2 – Linking specialists | Hasan Yağız Koşar | 4 | Sprint 2 |
| M3 – Weekly schedule | İrem Ozan | 3 | Sprint 2 |
| M4 – Tasks | Sude Naz Metli | 3 | Sprint 2 |
| M5 – Specialist entries | İrem Ozan | 3 | Sprint 3 |
| M6 – Documents | İrem Ozan | 3 | Sprint 3 |
| M7 – Weekly statistics | Sude Naz Metli | 3 | Sprint 3 |
| M8 – Role-based AI summary | Sude Naz Metli | 5 | Sprint 1 (AI provider decision), Sprint 3 |

Other epics: SETUP (infrastructure, CI, E2E and coverage tasks, Sprints 1–4), SRS and DESIGN (first versions in Sprint 1, final versions in Sprint 3), PMP-1 … PMP-6 (one task per section, in the sprint where the section is due). Release tasks (v0.0, v0.1, v0.2, v1.0) close each sprint.

### Sprint Plan

> One row per Jira sprint. Align sprints with the weekly schedule.

| Sprint | Weeks | Sprint goal | Ends with |
|---|---|---|---|
| Sprint 1 | Weeks 5–6 (30 Oct – 8 Nov) | Jira and repo setup, walking skeleton, first versions of SRS and SDD, PMP-1 and PMP-2 | Walking skeleton (v0.0), Week 6 |
| Sprint 2 | Weeks 7–8 (9 – 22 Nov) | M1–M4 working with API tests; Playwright set up and first E2E test in CI; PMP-3 and PMP-4 | Release v0.1, mid-term |
| Sprint 3 | Weeks 9–10 (23 Nov – 6 Dec) | Mid-term demo (week 9); M5–M8 working; E2E tests for the 3 critical flows; branch coverage ≥40%; SRS/SDD final; PMP-5 | Release v0.2, Week 10 |
| Sprint 4 | Weeks 11–12 (7 – 20 Dec) | An E2E test for each of M1–M8; branch coverage ≥60%; PMP-6; final report, final peer review, presentation and live demo | Release v1.0, final |

---
## PMP-3. Progress Review: Mid-term (v0.1)

**Review date:** 21 November 2026 (end of Sprint 2, release v0.1)  
The first version of this review was written on 14 November, in the middle of the sprint. It was updated at the end of the sprint.

**Jira board screenshot:**  
![Jira board, end of Sprint 2, 21 November 2026](img/pmp3-board.png)

| Epic | Planned for this point | Status (Done / In progress / Not started) |
|---|---|---|
| M1 – Login and roles | Login with JWT, role guard, login page and role-based routing, API tests (WEB-36 – WEB-39) | Done |
| M2 – Linking specialists | Link / unlink / list API, 403 for unlinked specialists, linking screens, API tests (WEB-40 – WEB-43) | Done |
| M3 – Weekly schedule | Events API (WEB-44), weekly schedule screen (WEB-45), API tests (WEB-46) | Done |
| M4 – Tasks | Tasks API (WEB-47), task screens (WEB-48), API and component tests (WEB-49) | Done |
| SETUP – E2E | Playwright set up and first E2E tests in CI (WEB-50) | Done |
| Release v0.1 | M1–M4 released for the mid-term demo (WEB-51) | Done |
| M5 – M8 | Planned for Sprint 3 (only the M8 AI provider decision was planned for Sprint 1 and is done) | Not started |

**Changes to the plan (if any):**  
- The events API (WEB-44) was written early, but it could only be merged after M1 and M2, because it uses the same login and child access checks. This moved the M3 schedule screen to the second half of Week 7, still inside Sprint 2.
- The sample `tasks` table and `GET /api/tasks` endpoint from the walking skeleton were replaced by the M4 tasks API (WEB-47), as planned in the SDD.
- For a child account, `GET /api/auth/me` (WEB-45) and the login response (WEB-48) also return the child's profile id (`childProfileId`), so the child's screen can show its own schedule and tasks.
- PMP-4 (WEB-70) was moved from Sprint 2 to Sprint 3, because it is the progress review of v0.2, which is released at the end of Sprint 3 (Week 10).
- No other changes to sprints or epic owners. All other Sprint 2 work was finished by the end of the sprint.
---

## PMP-4. Progress Review: v0.2

**Review date:** 1 December 2026 (end of Week 9, start of Week 10; Sprint 3 in progress)  
In the instructor's course schedule PMP-4 is due in Week 8 and PMP-5 in Week 10 with release v0.2, so this review shows the state after release v0.1 and the mid-term demo, and what is left for v0.2. It is submitted late.

**Jira board screenshot:**  
![Jira board, Sprint 3, 1 December 2026](img/pmp4-board.png)

| Epic | Planned for this point | Status (Done / In progress / Not started) |
|---|---|---|
| M1 – M4 | Release v0.1 and the mid-term demo to the instructor in Week 9 | Done (v0.1 released on 21 November, demo on 23 November) |
| M5 – Specialist entries | Observations API, screens and API tests (WEB-52 – WEB-54), for v0.2 at the end of Week 10 | Not started |
| M6 – Documents | Document upload, list and download API, screen and API tests (WEB-55 – WEB-57), for v0.2 | Not started |
| M7 – Weekly statistics | Statistics calculation and API, screen, tests (WEB-58 – WEB-60), for v0.2 | Not started |
| M8 – Role-based AI summary | AI service with mock mode, role-based prompts, summary screen, tests (WEB-61 – WEB-64), for v0.2 | Not started |
| SETUP – Tests | E2E tests for the 3 critical flows (WEB-65), branch coverage ≥ 40% (WEB-66), for v0.2 | Not started (first E2E tests for login and tasks already run in CI since v0.1) |
| SRS and DESIGN | Final versions of the SRS and the design document (WEB-67, WEB-68), Week 10 | Not started |

**Changes to the plan (if any):**  
- Sprint 2 was closed and Sprint 3 (23 November – 6 December) was started on 23 November, after the mid-term demo.
- The course documents give different weeks for PMP-4. The Project Workflow Guide lists PMP-4 as the progress review of v0.2 in Week 10, so we followed the guide and moved PMP-4 (WEB-70) from Sprint 2 to Sprint 3. The instructor's course schedule sets PMP-4 in Week 8 and the v0.2 review in PMP-5 (Week 10). When we noticed the difference, we completed PMP-4 now; PMP-5 (WEB-75) will cover v0.2 at the end of Sprint 3.
- No work for M5 – M8 was committed in Week 9. All Sprint 3 development work is still open, and the remaining time until v0.2 (6 December) is short. This is the main risk for v0.2; progress is tracked daily on the Sprint 3 board.
- Some Sprint 3 tasks do not have an owner yet: the E2E and coverage tasks (WEB-65, WEB-66), the final SRS and design document (WEB-67, WEB-68), the v0.2 release (WEB-71) and PMP-5 (WEB-75).

---

## PMP-5. Progress Review: Final (v1.0)

**Review date:** 7 December 2026 (end of Sprint 3, release v0.2)  
In the instructor's course schedule PMP-5 is due in Week 10 with release v0.2, so this review shows the state of v0.2 at the end of Sprint 3. The final state (v1.0) will be reported in PMP-6.

**Jira board screenshot:**  
![Jira board, end of Sprint 3, 7 December 2026](img/pmp5-board.png)

| Epic | Planned for this point | Status (Done / In progress / Not started) |
|---|---|---|
| M1 – M4 | Released in v0.1 | Done |
| M5 – Specialist entries | Observations API, screens and API tests (WEB-52 – WEB-54) | Done |
| M6 – Documents | Document upload, list and download API, screen and tests (WEB-55 – WEB-57) | Done |
| M7 – Weekly statistics | Statistics calculation and API, screen, tests (WEB-58 – WEB-60) | Done |
| M8 – Role-based AI summary | AI service with mock mode, role-based prompts, summary screen, tests (WEB-61 – WEB-64); observations added to the summary | Done |
| SETUP – E2E tests | E2E tests for the 3 critical flows in CI (WEB-65) | Done |
| SETUP – Coverage | Branch coverage ≥ 40%, checked in CI (WEB-66) | Done |
| SRS and DESIGN | Final versions of the SRS and the design document (WEB-67, WEB-68) | Done |
| Release v0.2 | M1 – M8 released (WEB-71) | Done |

**Changes to the plan (if any):**  
- PMP-4 was completed late (1 December) because the Project Workflow Guide and the instructor's schedule give different weeks for it (see PMP-4). PMP-5 follows the instructor's schedule and covers v0.2.
- On 1 December the Sprint 3 tasks without an owner were assigned: the E2E, coverage, SRS and SDD tasks (WEB-65 – WEB-68) to Hasan, the v0.2 release (WEB-71) to Sudenaz and PMP-5 (WEB-75) to İrem.
- On 6 December the E2E tests (WEB-65) and the coverage check (WEB-66) were moved to Sudenaz so that v0.2 could be released on time. The final SRS and SDD (WEB-67, WEB-68) were completed on 7 December.

## PMP-6. Retrospective

- What worked well in using Jira:
  - **One epic per module and per document.** Each module M1–M8, each PMP section, the SRS, the design document and the setup work had its own epic, so the board showed at a glance which module was done and the PMP progress tables could be filled from the epics.
  - **Sprints that follow the course schedule.** The four two-week sprints ended with the course deliverables (v0.0, v0.1, v0.2, v1.0), so each sprint goal matched what was due, and the board screenshots in PMP-3 to PMP-5 show the state at each review.
  - **Jira keys in branch names and commits.** Branches and commits started with the work item key (for example `WEB-44-events-api`), so the commits and pull requests of a task appear on its Jira card through the GitHub integration.
  - **Pull requests with a review.** Every change went to `main` through a pull request with at least one approval and a green CI run (lint, unit tests, E2E tests, CodeQL). Reviews caught real problems, for example a statement in PMP-3 that did not match the commit history.
  - **Status kept close to the code.** Cards were moved to In Progress when a branch was pushed and to Done when the pull request was merged, so the board stayed close to what was in `main`.

- What we would do differently:
  - **Assign every card when the sprint starts.** In Sprint 3 some cards had no owner until 1 December, the middle of the sprint. Cards without an owner were started late, and the E2E tests and the coverage check had to be moved to another member on the last day.
  - **Spread the work over the sprint.** There were no commits between 21 November and 1 December, and most Sprint 3 work was merged on 1 and 6 December. Smaller pull requests every few days would have made reviews easier and the deadlines less tight.
  - **Check the course schedule against the guide early.** The Project Workflow Guide and the instructor's schedule gave different weeks for PMP-4. We followed the guide and noticed the difference late, so PMP-4 was submitted late.
  - **Avoid stacked pull requests.** In Sprint 2 three M1 pull requests were opened on top of each other and were merged into each other's branches instead of `main`; an extra pull request was needed to fix it. Opening each pull request against `main` after the previous one is merged avoids this.
  - **Keep the naming rules for every commit and delete merged branches.** A few commits did not start with the Jira key, so they do not show on their cards, and several merged branches were left in the repository.