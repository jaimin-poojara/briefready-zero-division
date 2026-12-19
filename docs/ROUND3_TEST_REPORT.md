# BriefReady — Round 3 Test & QA Report

**Team ZeroDivision** | TryHackingMe Hackathon — Round 3  
**College:** Parul University (B.Tech CSE - Cyber Security, 1st Year)  
**Team Members:**
- **Jaimin Poojara** — Team Leader (Frontend, UI/UX & Workflow)
- **Dhruv Viramgama** — Team Member (Backend, AI Extraction & Verification)

**Commit Verified:** `529005972c8ac231a06376569a633de7276b4a54` (`feat: complete BriefReady Round 3 implementation`, pushed to `origin/main`)  
**Environment:** Windows, Node.js v22, Next.js 15.5.29, Google Gemini free-tier model `gemini-3.5-flash-lite`  
**Historical Round 2 Results:** Preserved in [docs/archive/ROUND2_TEST_REPORT.md](archive/ROUND2_TEST_REPORT.md)

---

## 1. Automated Verification Suite (Latest Verified Run at `5290059`)

| Check | Command | Outcome | Observed Details |
| :--- | :--- | :---: | :--- |
| Unit & regression tests | `npm.cmd test` | **PASS** (`58/58`, `9` suites, `0` failed) | `api-route.test.ts` (6), `clarification-workflow.test.ts` (7), `completion-overview.test.ts` (3), `contradiction-reasoning.test.ts` (9), `error-resilience.test.ts` (7), `tour-steps.test.ts` (5), `verification.test.ts` (16 across quote + pipeline suites), `workspace-storage.test.ts` (5). |
| TypeScript check | `npm.cmd run typecheck` | **PASS** | `tsc --noEmit` — `0` errors. |
| ESLint check | `npm.cmd run lint` | **PASS** | `eslint .` — `0` errors. |
| Production build | `npm.cmd run build` | **PASS** (`19s`) | Routes: `/` (`86.6 kB` / `189 kB` First Load JS), `/_not-found`, `/api/audit`, `/api/audit/clarify`, `/api/health`. |
| Clean-install lockfile sync | `npm.cmd ci --dry-run` | **PASS** (exit `0`) | Confirmed `package.json` and `package-lock.json` are in full sync. |

---

## 2. Phase 1 — Real-Browser End-to-End QA (`http://localhost:3000/`)

Executed in a real browser using the existing free-tier Gemini configuration (`gemini-3.5-flash-lite`, zero key/billing changes) while preserving the existing local workspace (`Scroll Animation QA Portfolio`) untouched:

- **Fresh workspace & validation:** Clean `Project 2` loaded with zero audit panels, `AI Ready` badge, and `All changes saved`. Empty submit, `"too short"` (`9` chars), and `4,001`-char over-limit inputs triggered accurate errors/disabled state with **0** `/api/audit` calls.
- **Real `POST /api/audit` (`200 OK`, `gemini-3.5-flash-lite`):** Audited a vague + contradictory QA fixture (`static HTML only` / `no backend` / `no login` / `no database` vs `user accounts with login`, `dashboard`, `payment integration`, `5 pages in React`). Returned `3` Confirmed, `6` Unclear, `5` Missing, `3` Contradiction groups (+ `1` advisory dependency), `14` checklist items, `9` questions, Readiness **`0%`**. Duplicate-click guard verified (`Auditing Request…`, single call). Source quote click-to-trace highlighting passed.
- **Contradiction resolution:** `Keep Side B` across all 3 conflicts moved Readiness `0%` → **`31%`** (`4 Confirmed`, `5 Unclear`, `4 Missing`, `Conflicts Resolved`) while retaining all verified quotes. `Custom Clarification` (`21%`) and `Reset` (`9%`) behaved correctly.
- **Real `POST /api/audit/clarify` (`200 OK`, `gemini-3.5-flash-lite`):** `Mark Sent`, `Skip` + filter tabs + `Reopen`, batch checkbox toggling (`Reconcile Replies (2)` → `(1)`), and reconciling `"Launch date is March 15, 2027. Beta review is March 1, 2027."` raised Readiness `31%` → **`42%`** (`5 Confirmed`, `4 Unclear`, `3 Missing`). `Clarification Comparison` displayed the before/after diff (`Unclear → Confirmed`), `Original Client Request` stayed unmutated, and an unchecked `Domain & Hosting` draft remained intact.
- **Brief/checklist edits & readiness:** Editing `Domain & Hosting` updated `6/10 brief fields`; checklist edits/add/delete updated `2/10 checked`. Readiness remained `42%` because it tracks verified evidence rather than manual edits.
- **Export & copy:** `Export .txt` downloaded `briefready-audit-a6ddd74e.txt` (`6.1 kB`); `Copy Complete Audit` and `Copy Client Questions` both switched to `Copied`.
- **Reload & fast-reload persistence:** Full reload preserved active project, edits, checklist, question statuses, reply history, draft, and diff. Editing `Client Context` and reloading **`170 ms`** later (inside the `350 ms` debounce) still persisted the edit via `beforeunload`/`pagehide` flush.
- **History, revisions, backup export/import:** Search, rename (`QA Contradictory Website`), non-destructive revision restore (`v1` ↔ `v2`), backup export (`briefready-workspaces-2026-12-19.json`, `216.1 kB`), and rejection of invalid JSON / malformed backup files all passed without losing existing data.
- **Guided Spotlight Tour:** All 5 steps resolved real spotlights with live workspace counts, zero overflow, and working `Next`, `Previous`, `ArrowRight`/`ArrowLeft`, step dot navigation, `Finish`, and `Escape`.

---

## 3. Phase 2 — Real-Chrome CDP Error Resilience Audit (Production `next start`)

Executed in headless Google Chrome via Chrome DevTools Protocol (`Fetch.enable` interception, **zero real Gemini calls**, **`0` console errors**):

| Scenario | Intercepted Calls | Verified Outcome | Result |
| :--- | :---: | :--- | :---: |
| `503 AI_UNAVAILABLE` JSON + synchronous rapid double-click | `1` | `auditInFlightRef` blocked the 2nd click in the same tick; accurate 503 alert; `"Previous Audit Preserved"` badge; input, unsaved brief edit, and reply draft intact. | **PASS** |
| `503` non-JSON HTML proxy response | `1` | Clean `"temporarily unavailable"` fallback; zero HTML leakage; no misleading `"Network error"`. | **PASS** |
| `429 FREE_QUOTA_EXHAUSTED` (`Retry-After: 4`) | `1` | `Audit Request` (`Wait 4s`), `Retry Audit` (`Retry in 4s`), and `Reconcile Reply` (`Wait 4s`) all disabled; `Ctrl+Enter` blocked; **0** auto-retries after waiting `4.5s` past cooldown. | **PASS** |
| Network disconnect (`InternetDisconnected`) on `/api/audit` & `/api/audit/clarify` | `1` each | Accurate offline messages; no auto-retry; input, brief edit, and reply draft intact. | **PASS** |
| `504` HTML gateway timeout + `502` fake-secret/stack-trace payload | `1` each | Accurate timeout fallback; fake `AIza...`, `GEMINI_API_KEY`, and `internal.ts` stack trace completely stripped. | **PASS** |
| Clarify `429` cooldown + duplicate click | `1` | Blocked repeat submission; reply draft intact. | **PASS** |
| Manual recovery (`200 OK` deterministic fixture) | `1` | Alerts cleared (`0`), `"Previous Audit Preserved"` cleared, `"Audit Completed"` displayed. | **PASS** |
| Actual hanging request (`32s` client `AbortController`) | `1` | Aborted at **`32,385 ms`**, zero auto-retries after `1.5s`, exact timeout alert, input intact, submit button restored to `Audit Request`. | **PASS** |

---

## 4. Phase 3 — Responsive, UI & Accessibility Audit (Real Chrome CDP)

| Viewport | `scrollWidth` / `innerWidth` | Overflow | Clipped Header / Export Controls | Closed Drawer Visibility | Sticky Check |
| :--- | :---: | :---: | :---: | :---: | :--- |
| **1440×900** | `1425 / 1440` | `0` | `0 / 0` | `hidden` | `header: sticky (0px)`, left panel `sticky` |
| **1366×768** | `1351 / 1366` | `0` | `0 / 0` | `hidden` | `header: sticky (0px)`, left panel `sticky` |
| **768×1024** | `768 / 768` | `0` | `0 / 0` | `hidden` | Stacked tablet layout |
| **390×844** | `390 / 390` | `0` | `0 / 0` | `hidden` | Stacked mobile layout |
| **360×800** | `360 / 360` | `0` | `0 / 0` | `hidden` | Stacked mobile layout |

- Header height consistent at `65px` across all 5 viewports (`headerOverflow: 0`).
- Mobile drawer (`360×800`) opens at `360px` width with zero overflow.
- Guided Spotlight Tour fits within viewport at both `1440×900` and `360×800`.
- `prefers-reduced-motion: reduce` verified: `scrollBehavior: "auto"`, CSS `animationDuration: "1e-05s"`.
- Semantic landmarks verified: `header: 1`, `main: 1`, `footer: 1`, `nav: 1`, `h1: 1`, `dupIds: []`.
- Duplicate reassurance copy verified fixed (`"preserved"` appears **1** time in both `503` and `32s` timeout alerts).

---

## 5. Key Functional, Resilience & Accessibility Bugs Fixed During Round 3 QA

1. **Stable non-positional question IDs** (`src/lib/verification/brief-builder.ts`, `src/components/BriefReadyWorkspace.tsx`) — prevents saved drafts/statuses from shifting onto wrong questions when list order/count changes.
2. **Preserve manual brief edits & retained questions on contradiction resolution** (`src/components/BriefReadyWorkspace.tsx`) — verified in real browser (`PASS`).
3. **Effective post-resolution readiness in Projects drawer + `try/catch` guards** (`src/components/ProjectHistoryDrawer.tsx`) — verified in real browser (`31% · 4C/5U/4M` on `v1`, `42% · 5C/4U/3M` on `v2`).
4. **Downgrade Confirmed items whose own `evidence_explanation` notes a contradiction** (`src/lib/verification/semantic-verifier.ts`, ignoring negated clauses) — regression-tested.
5. **Phase 2 error resilience suite** (`src/types/audit.ts`, `src/lib/ai/gemini-client.ts`, `src/lib/clarification/gemini-clarifier.ts`, `src/lib/formatters/api-error.ts`, `src/lib/security/rate-limiter.ts`, `src/app/api/audit/route.ts`, `src/app/api/audit/clarify/route.ts`, `BriefReadyWorkspace.tsx`, `MessageInputPanel.tsx`, `ClientQuestionsPanel.tsx`) — `503 AI_UNAVAILABLE`, `429 Retry-After` shared cooldown, non-JSON proxy errors, `32s` client timeout, `Cache-Control: no-store, max-age=0`, and secret/env-var/stack-trace sanitization.
6. **Phase 3 UI/a11y fixes** (`MessageInputPanel.tsx`, `ClientQuestionsPanel.tsx`, `ProjectHistoryDrawer.tsx`, `DeliverablesChecklistPanel.tsx`) — removed duplicate reassurance line, added `invisible` to closed drawer to prevent hidden Tab focus, added disabled styles to sample buttons, improved dark-mode completed checklist contrast, and added item-specific + skip-reason ARIA labels.

---

## 6. Remaining Limitations & Unverified Items

- **Live Round 3 Vercel deployment not yet verified:** Commit `5290059` is pushed to `origin/main`, but the live Vercel deployment URL has **not** been probed or verified in this audit cycle.
- **In-memory server rate limiter:** Per-IP and upstream cooldown limits live in warm serverless instance memory rather than a shared distributed store (intentional for zero-database free-tier hosting).
- **Per-revision resolution sync:** `saveWorkspace` updates `activeRev.contradictionResolutions` in place (asserted by `tests/contradiction-reasoning.test.ts`), so restoring `v1` retains the latest resolutions recorded while `v1` was active.
- **Skip-reason ARIA label & live Fix #4:** The skip-reason `aria-label` was added right after the CDP run (verified by `typecheck`, `lint`, `test`, and `build`); Fix #4 (`explanationFlagsContradiction`) was verified by deterministic regression test to avoid consuming extra free-tier Gemini quota.
- **Automated WCAG contrast scan:** Dark-mode completed checklist text contrast was checked directly in source; a full pixel-level automated contrast scan across every badge state was not run.
- **Leftover local `node_modules/` packages:** `npm.cmd ci --dry-run` noted orphaned local `vitest`/`vite`/`esbuild` packages inside gitignored `node_modules/` (absent from `package.json` and `package-lock.json`).
