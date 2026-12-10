# BriefReady — Actual QA & Test Report

**Environment:** Windows (Node.js v22.24.0, npm 10.9.9, Next.js 15.5.29)  
**Date:** 2026-12-10  
**Scope:** Current verification results (automated unit/API tests, Next.js production build, and live free-tier Gemini API tests on `gemini-3.5-flash-lite`), alongside preserved historical baseline smoke checks.

---

## 1. Current Verification Results (Post-Contradiction & Free-Tier Updates)

### A. Automated Suite & Production Build

| Check | Command | Outcome | Observed Details |
| :--- | :--- | :--- | :--- |
| Automated unit & API tests | `npm test` (`tsc -p tsconfig.test.json && node -r ./tests/register-paths.cjs --test .test-dist/tests/verification.test.js .test-dist/tests/api-route.test.js`) | **PASS** (`20/20` passed, `3` suites, `0` failed, `0` skipped) | Covers verbatim quote matching, vague words, Tests A–H, contradiction isolation & downgrades, prompt-injection alerts, malformed AI JSON rejection, free-tier model allowlist, rate limiting, and `/api/audit` + `/api/health` route checks (`362.43 ms`). |
| Production build | `npm run build` (`next build`) | **PASS** (exit `0`) | Compiled in `1775 ms`; Next.js type validity & ESLint checks passed during build; `/` (`17 kB` / `120 kB` First Load JS), `/api/audit`, `/api/health` (dynamic). |
| Standalone TypeScript & ESLint checks | `npm run typecheck` (`tsc --noEmit`), `npm run lint` (`eslint .`) | **PASS** (exit `0`) *(pre-2-line regex adjustment)* | Passed cleanly (`0` errors) prior to the final 2-regex refinement in `src/lib/verification/semantic-verifier.ts`; Next.js built-in type & lint validation also passed after that final edit inside `npm run build`. |

### B. Live Gemini Regression Tests (Contradiction Handling, `gemini-3.5-flash-lite`) — 4 / 4 PASS

Executed against the live production server (`next start -p 3000 -H 127.0.0.1`) with `.env.local` configured for free-tier-only `gemini-3.5-flash-lite`:

| Live Regression Case | HTTP Status | Readiness & Counts | Verified Behaviour |
| :--- | :--- | :--- | :--- |
| **Case 1:** Static one-page website, no backend, user login, admin dashboard, and five pages | `200` | `0%` (`Not Ready to Quote`) — `0 Confirmed`, `6 Unclear`, `7 Missing` | Both sides of the technical & page-count conflicts downgraded to `Unclear` with `verified: true` quotes preserved; `CONTRADICTION_DETECTED` raised; `Contradiction / Risk` ranked Priority `1–3`; brief/checklist marked `"To be confirmed"`. |
| **Case 2:** Portfolio website using React with client-provided images and launch by 20 January | `200` | `50%` (`Needs Clarification`) — `4 Confirmed`, `0 Unclear`, `4 Missing` | All 4 non-conflicting requirements stayed `Confirmed` (`verified: true`); zero false contradictions (`Alerts: []`); unstated scope/features/hosting/acceptance criteria flagged `Missing`. |
| **Case 3:** Website with one page, plus five separate pages | `200` | `0%` (`Not Ready to Quote`) — `0 Confirmed`, `3 Unclear`, `7 Missing` | Both `"one page"` and `"five separate pages"` moved to `Unclear` with exact quotes intact; `CONTRADICTION_DETECTED` raised; `projectScope` displays `"To be confirmed (unresolved conflict ...)"`. |
| **Case 4:** Website using Next.js with no WordPress | `200` | `33%` (`Not Ready to Quote`) — `3 Confirmed`, `0 Unclear`, `6 Missing` | Negative stack constraint did not trigger a false contradiction (`Alerts: []`); `"Build a website"`, `"Use Next.js"`, and `"No WordPress"` remained `Confirmed`. |

---

## 2. Historical Baseline Results (Pre-Key / Pre-Free-Tier Hardening Archive)

The initial Round 2 bring-up checks were run earlier under the pre-hardening configuration (`gemini-2.5-flash` before switching the free-tier default to `gemini-3.5-flash-lite`, prior to adding `.env.local` and expanding the contradiction test cases from `14` to `20` unit tests):

| Historical Check / Probe | Outcome / Observed Historical Snapshot |
| :--- | :--- |
| Baseline automated test suite | **PASS** (`14/14` passed across `3` suites with mocked Gemini responses; expanded later to `20/20`) |
| Historical client-bundle scan | **PASS** (`Select-String` on `src/components` & `.next/static` found zero `GEMINI_API_KEY` secret leaks) |
| `GET /` (`next start -p 3100`) | `200`, `contains('BriefReady') === true` |
| `GET /api/health` (pre-`.env.local`) | `200 {"status":"ok","service":"BriefReady","team":"ZeroDivision","geminiConfigured":false,"model":"gemini-2.5-flash"}` |
| `POST /api/audit` (empty message) | `400 {"error":"Client message cannot be empty...","code":"INVALID_INPUT"}` |
| `POST /api/audit` (valid message, no key) | `503 {"error":"Gemini API key is not configured on the server...","code":"MISSING_API_KEY"}` |

---

## 3. Remaining Operational / Deployment Items

- **Public Vercel & GitHub Deployment**: Requires pushing the repository to GitHub (`.env.local` is gitignored) and configuring `GEMINI_API_KEY` + `GEMINI_MODEL=gemini-3.5-flash-lite` in Vercel Project Environment Variables.
- **Standalone In-Memory Rate Limiter**: Enforces `5/min` and `25/hr` per IP plus `12/min` and `200/day` global limits per serverless instance (`src/lib/security/rate-limiter.ts`), intentionally avoiding external databases.
