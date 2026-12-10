# BriefReady — Project Brief & Ambiguity Checker

**Team ZeroDivision** | TryHackingMe Hackathon — Round 2  
**College:** Parul University (B.Tech CSE - Cyber Security, 1st Year)  
**Team Members:** Jaimin Poojara (Team Leader — Frontend, UI/UX & Workflow) & Dhruv Viramgama (Team Member — Backend, AI Extraction & Verification)

---

## Core Product Principle: Never Guess Missing Details

Clients often send vague requests such as:

> *"Build a modern website quickly."*

Normal AI chatbots try to be helpful by inventing plausible pages, features, deadlines, and budgets. **BriefReady does the opposite:**

1. Every **Confirmed** requirement must link back to an **exact verbatim quote** in the client's original message and pass deterministic semantic checks.
2. Subjective or ambiguous wording (`"modern"`, `"quickly"`, `"attractive"`, `"urgently"`, `"simple"`, `"clean"`, `"professional"`, `"user-friendly"`) is classified as **Unclear** and paired with a clarification question.
3. Absent baseline project decisions (deliverables, features, page count/scope, content/assets, domain/hosting, launch date, definition of done) are classified as **Missing** and displayed as **`To be confirmed`** in the editable brief.

---

## Completed Features (Round 2 MVP)

- **Client Message Input**: Paste messages, load 6 built-in test requests (including Test A–F), choose a project type baseline, clear/edit, and validate empty, short, or oversized inputs (`10`–`4,000` characters).
- **Server-Side AI Extraction (Free-Tier-Only Google Gemini)**: Uses `@google/genai` with `gemini-3.5-flash-lite` (strictly allowlisted free-tier Flash/Flash-Lite models; never auto-switches to paid models), `responseMimeType: "application/json"`, strict `responseSchema`, Zod runtime validation, `maxOutputTokens: 2048`, zero automatic retries, per-IP + daily rate limiting, and explicit `FREE_QUOTA_EXHAUSTED` stop behavior.
- **Deterministic 3-Stage Verification Engine**:
  - *Verbatim Quote Verification*: Confirms each `source_quote` exists in the original message; unmatched quotes are blocked from `Confirmed` and never highlighted.
  - *Semantic Evidence Verification*: Downgrades items that introduce unstated numbers, dates, or technologies not present in their quoted text, or rely on subjective terms.
  - *Contradiction & Prompt-Injection Detection*: Flags mutually conflicting constraints and treats embedded prompt instructions strictly as untrusted data.
  - *Vague-Word Scanner*: Extensible dictionary flagging subjective terms with exact character spans and clarification questions.
  - *Missing-Items Checker*: Evaluates 7 core baseline areas plus project-type-specific checks (`ecommerce`, `webapp`, `mobile_app`, `api_backend`, `redesign`).
- **Side-by-Side Interactive Review**: Sticky two-column desktop workspace (stacking cleanly on mobile) with the read-only source message, clickable phrase highlights (`Verified` in emerald, `Unclear` in amber), and clickable absent-evidence pills (`Missing` in rose) on the left, paired with the verification breakdown, editable project brief, deliverables checklist, and prioritized client questions on the right.
- **Transparent Readiness Summary**: Displays Confirmed, Unclear, and Missing counts, clarity percentage (`Confirmed ÷ Total Evaluated`), exact formula explanation, and an explicit non-guarantee disclaimer.
- **Editable Project Brief (10 Fields)**: Populated strictly from confirmed evidence; unresolved fields default to `"To be confirmed"` while preserving original client phrasing.
- **Editable Deliverables & Decisions Checklist**: Separates `Confirmed Deliverables` from `[To be confirmed]` unresolved decisions; supports check/uncheck, inline editing, adding, and removing items.
- **Prioritized Client Questions**: Ranked by impact on Scope, Cost Estimation, Timeline, Responsibilities, and Completion Criteria, with inline editing and one-click copy.
- **One-Click Copy & Export**: Dedicated copy buttons (Brief, Checklist, Client Questions, Complete Audit) with success/error feedback, plus `.txt` export.
- **Privacy & Security**: No user accounts, no application database, API key strictly server-side, React default text escaping (zero `dangerouslySetInnerHTML`), security headers, and honest disclosure of third-party Gemini/Vercel processing.

---

## Technology Stack

- **Frontend:** Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS v4, Lucide Icons
- **Backend:** Next.js Route Handlers (`POST /api/audit`, `GET /api/health`), Zod validation, custom TypeScript verification modules
- **AI Extraction:** Google Gemini API (`@google/genai`, default `gemini-3.5-flash-lite`) with structured JSON output
- **Testing:** Node.js built-in test runner (`node --test` via `npm test`: `tsc -p tsconfig.test.json && node -r ./tests/register-paths.cjs --test .test-dist/tests/verification.test.js .test-dist/tests/api-route.test.js`)
- **Hosting:** Vercel

---

## Local Setup Instructions

### 1. Prerequisites
- Node.js 20+ (tested on Node v22 LTS)
- A Google Gemini API key from [Google AI Studio](https://aistudio.google.com/)

### 2. Install & Configure
```bash
git clone <your-repo-url>
cd BriefReady-ZeroDivision
npm install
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

- **No Database / Persistence**: Reloading the page clears the current audit session. BriefReady intentionally stores nothing server-side.
- **Third-Party Processing**: Although BriefReady has no database of its own, submitted text is sent to the Google Gemini API from our Next.js server hosted on Vercel. Users are warned not to paste passwords, personal IDs, or private legal data.
- **Readiness Score Scope**: The readiness percentage reflects clarity of stated requirements in the message, not technical feasibility or project success.

---

## Planned Round 3 Improvements

1. **Client Reply Updater (Incremental Re-Verification)**: Paste a client's follow-up WhatsApp/email reply alongside the existing brief to automatically verify new answers against new verbatim quotes and promote resolved `To be confirmed` fields to `Confirmed`.
2. **Project-Type Deep Checklists & Risk Presets**: Expand domain-specific verification rules (e.g., HIPAA/GDPR compliance hints for healthcare/fintech web apps, app store review requirements for mobile, payment settlement & refund policies for e-commerce).
3. **Client Sign-Off Brief Export (Shareable Summary)**: Generate a clean, formatted Markdown / printable PDF-ready client confirmation sheet separating agreed Phase 1 deliverables from explicit exclusions (`Out of Scope`) before kickoff.
