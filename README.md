# BriefReady — Project Brief & Ambiguity Checker

**Team ZeroDivision** | TryHackingMe Hackathon — Round 3  
**College:** Parul University (B.Tech CSE - Cyber Security, 1st Year)  
**Team Members:**
- **Jaimin Poojara** — Team Leader (Frontend, UI/UX & Workflow)
- **Dhruv Viramgama** — Team Member (Backend, AI Extraction & Verification)

**Live Production App:** [https://briefready-zero-division.vercel.app/](https://briefready-zero-division.vercel.app/)  
**GitHub Repository:** [https://github.com/jaimin-poojara/briefready-zero-division](https://github.com/jaimin-poojara/briefready-zero-division)

---

## Core Product Principle: Never Guess Missing Details

Clients often send vague requests such as:

> *"Build a modern website quickly."*

Normal AI chatbots try to be helpful by inventing plausible pages, features, deadlines, and budgets. **BriefReady does the opposite:**

1. Every **Confirmed** requirement must link back to an **exact verbatim quote** in the client's original message (or reconciled client reply) and pass deterministic semantic checks.
2. Subjective or ambiguous wording (`"modern"`, `"quickly"`, `"attractive"`, `"urgently"`, `"simple"`, `"clean"`, `"professional"`, `"user-friendly"`) is classified as **Unclear** and paired with a clarification question.
3. Absent baseline project decisions (deliverables, features, page count/scope, content/assets, domain/hosting, launch date, definition of done) are classified as **Missing** and displayed as **`To be confirmed`** in the editable brief.

---

## Completed Features

- **Client Message Input & Samples**: Paste messages, load 6 built-in sample requests (Tests A–F and walkthrough examples), choose a project type baseline, clear/edit, and validate empty, short, or oversized inputs (`10`–`4,000` characters).
- **Server-Side AI Extraction (Free-Tier-Only Google Gemini)**: Uses `@google/genai` with `gemini-3.5-flash-lite` (strictly allowlisted free-tier Flash/Flash-Lite models; never auto-switches to paid models), `responseMimeType: "application/json"`, strict `responseSchema`, Zod runtime validation, `maxOutputTokens: 2048`, zero automatic retries, per-IP + daily rate limiting, and explicit `FREE_QUOTA_EXHAUSTED` stop behavior with `Retry-After` cooldowns.
- **Deterministic Verification Engine**:
  - *Verbatim Quote Verification*: Confirms each `source_quote` exists verbatim in the original message or client reply; unmatched quotes are blocked from `Confirmed` and never highlighted.
  - *Semantic Evidence Verification*: Downgrades items that introduce unstated numbers, dates, or technologies not present in their quoted text, rely on subjective terms, or flag contradictions inside their own evidence explanation (ignoring negated phrasing).
  - *Structured Contradiction & Feasibility Reasoning*: Detects conflicts across technical architecture, scope/pages, timeline feasibility, budget vs. scope, feature/access policy, and CMS/platform. Supports human-controlled resolution (`Keep Side A`, `Keep Side B`, `Custom Clarification`, `Reset`) plus advisory dependency suggestions while preserving original source evidence and manual brief edits.
  - *Prompt-Injection Detection*: Treats embedded instructions in client requests and replies strictly as untrusted data.
  - *Vague-Word Scanner & Missing-Items Checker*: Flags subjective terms with exact character spans and evaluates core baseline areas plus project-type-specific checks (`ecommerce`, `webapp`, `mobile_app`, `api_backend`, `redesign`).
- **Client Clarification Reply Loop (`POST /api/audit/clarify`)**: Track question statuses (`Open`, `Sent`, `Answered · Needs Review`, `Resolved`, `Skipped`), filter lists, record and batch-select client replies, preserve multi-reply history, and reconcile answers with before/after requirement diffs while keeping original client wording unmutated.
- **Side-by-Side Interactive Review**: Sticky two-column desktop workspace (stacking cleanly on mobile) with the read-only source message, clickable phrase highlights (`Confirmed` in emerald sage, `Unclear` in champagne amber), and neutral warm-grey absent-evidence pills (`Missing`) on the left, paired with Conflicts, Verification Breakdown, Editable Brief, Deliverables Checklist, Client Questions, and Clarification Comparison on the right.
- **Transparent Readiness Summary**: Displays Confirmed, Unclear, and Missing counts, clarity percentage (`Confirmed ÷ Total Evaluated`, minus unresolved conflict penalties), exact formula explanation, coverage counters (`X/10 brief fields`, `X/Y checked`), and an explicit non-guarantee disclaimer.
- **Editable Project Brief (10 Fields) & Deliverables Checklist**: Unresolved fields remain `"To be confirmed"`; checklist separates `Confirmed` deliverables from `[To be confirmed]` decisions with check/uncheck, inline editing, adding, and deleting.
- **Persistent Local Workspaces & Revision History (IndexedDB)**: Create, rename, search, switch, and delete local projects; automatic debounced autosave (with `beforeunload`/`pagehide` flush and in-memory fallback when IndexedDB is blocked); non-destructive audit revision history; JSON backup export and schema-validated import (with secret-pattern blocking). No external database or user accounts.
- **Guided 5-Step Spotlight Tour**: Context-aware walkthrough adapting live counts from the audited workspace, supporting keyboard navigation (`ArrowLeft`, `ArrowRight`, `Escape`), desktop/mobile placement, and reduced-motion preferences.
- **Production Error Resilience**: Structured `503 AI_UNAVAILABLE`, `429 FREE_QUOTA_EXHAUSTED` / `RATE_LIMITED` with shared non-retrying client cooldown, `504 AI_TIMEOUT`, `32s` client `AbortController` timeout, non-JSON proxy error handling, secret/env-var/stack-trace sanitization, duplicate-click guards, and full preservation of input and unsaved edits after failures.
- **One-Click Copy & Export**: Dedicated copy buttons (Brief, Checklist, Client Questions, Complete Audit) with feedback, plus `.txt` export.
- **Privacy & Security**: API key strictly server-side, React default text escaping (zero `dangerouslySetInnerHTML`), `Cache-Control: no-store, max-age=0` on all API responses, security headers (`nosniff`, `DENY`, `Referrer-Policy`, `Permissions-Policy`), and honest disclosure of third-party Gemini/Vercel processing.

---

## Technology Stack

- **Frontend:** Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS v4, Lucide Icons
- **Backend:** Next.js Route Handlers (`POST /api/audit`, `POST /api/audit/clarify`, `GET /api/health`), Zod validation, custom TypeScript verification & reconciliation modules
- **AI Extraction:** Google Gemini API (`@google/genai`, default `gemini-3.5-flash-lite`) with structured JSON output
- **Local Persistence:** Browser IndexedDB (schema v3) with in-memory fallback and JSON backup export/import
- **Testing:** Node.js built-in test runner (`node --test` via `npm test`, 8 suites / 58 tests covering verification, API routes, workspace storage, contradiction reasoning, clarification workflow, completion overview, tour steps, and error resilience)
- **Hosting:** Vercel

---

## Local Setup Instructions

### 1. Prerequisites
- Node.js 20+ (tested on Node v22 LTS)
- A Google Gemini API key from [Google AI Studio](https://aistudio.google.com/)

### 2. Install & Configure
```bash
git clone https://github.com/jaimin-poojara/briefready-zero-division
cd BriefReady-ZeroDivision
npm ci
cp .env.example .env.local
```

Edit `.env.local` and set your server-side key:
```env
GEMINI_API_KEY=your_actual_gemini_api_key
GEMINI_MODEL=gemini-3.5-flash-lite
```

### 3. Run Development Server
```bash
npm run dev
```
Open `http://localhost:3000`. No login is required.

### 4. Run Verification Checks
```bash
npm run typecheck
npm run lint
npm test
npm run build
```

---

## Vercel Deployment Instructions

1. Push this repository to GitHub (`.env.local` is gitignored; never commit secrets).
2. Import the repository into [Vercel](https://vercel.com/new).
3. Under **Environment Variables**, add:
   - `GEMINI_API_KEY` = your Google Gemini API key
   - `GEMINI_MODEL` = `gemini-3.5-flash-lite` (optional; free-tier Flash/Flash-Lite allowlist enforced)
4. Deploy. Verify in an incognito browser window that `/api/health` returns `"geminiConfigured": true` and `POST /api/audit` works end-to-end without requiring sign-in.

---

## Known Limitations & Privacy Notes

- **Browser-Local Persistence Only**: Workspaces, edits, drafts, and audit revision history are stored in each browser's IndexedDB (no cloud database or cross-device sync). Users can export/import JSON backups manually.
- **In-Memory Server Rate Limiter**: Per-IP and global quota cooldown counters live in warm serverless instance memory rather than a shared distributed store.
- **Third-Party Processing**: Submitted client text and clarification replies are sent server-side to the Google Gemini API from Vercel. Users are warned not to paste passwords, personal IDs, or private legal data.
- **Readiness Score Scope**: The readiness percentage reflects clarity of verified requirements strictly against source evidence (not manual brief edits, technical feasibility, or guaranteed project success).

---

## Documentation

- [Architecture & Verification Pipeline](docs/ARCHITECTURE.md) — Current Round 3 system diagram, deterministic verification rules, client/server resilience, and security controls.
- [Round 3 Test & QA Report](docs/ROUND3_TEST_REPORT.md) — Verified automated tests (`58/58`), real-browser end-to-end QA, CDP error resilience testing, 5-viewport responsive/accessibility audit, and remaining limitations.
- [Round 3 Demo Guide](docs/ROUND3_DEMO_GUIDE.md) — Practical 3–5 minute judge walkthrough covering every Round 3 capability.
- [Round 2 Archive](docs/archive/) — Preserved historical records ([ROUND2_SUBMISSION_NOTES.md](docs/archive/ROUND2_SUBMISSION_NOTES.md), [ROUND2_TEST_REPORT.md](docs/archive/ROUND2_TEST_REPORT.md)).
