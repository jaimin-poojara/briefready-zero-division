# BriefReady — Round 3 Demo Guide (3–5 Minute Judge Walkthrough)

**Team ZeroDivision** | TryHackingMe Hackathon — Round 3  
**College:** Parul University (B.Tech CSE - Cyber Security, 1st Year)  
**Team Members:**
- **Jaimin Poojara** — Team Leader (Frontend, UI/UX & Workflow)
- **Dhruv Viramgama** — Team Member (Backend, AI Extraction & Verification)

> **Core Rule:** *Never Guess Missing Details.* Every Confirmed requirement must trace to a verbatim quote; vague wording stays Unclear; absent decisions stay `"To be confirmed"`.

---

## Pre-Demo Prep (1 Minute)

- Open the live production app at [https://briefready-zero-division.vercel.app/](https://briefready-zero-division.vercel.app/) (or run locally with `npm run dev` → `http://localhost:3000`).
- Confirm the header displays **`AI Ready`** (green dot) and **`All changes saved`**.
- **Quota tip:** Free-tier Gemini requests are rate-limited (`5/min` per IP, zero automatic retries). Keep **1–2 live audit/clarify calls** for the walkthrough, or pre-run the contradictory sample once before judges arrive so you can demonstrate resolution, editing, history, and the tour instantaneously.

---

## 3–5 Minute Walkthrough Script

### 1. Problem & First Impression (0:00–0:35)
- Show the hero: *"Stop guessing. Start building with clarity."* and the static **Sample Preview** card on the right.
- Explain in one sentence why standard AI chatbots fail freelance developers: given *"Build a modern website quickly"*, they invent pages, deadlines, and budgets instead of exposing missing decisions.

### 2. Audit a Vague + Contradictory Request (0:35–1:30)
- Load the built-in **`Contradictory Constraints (Test D)`** sample from **Sample Requests** (or paste a short contradictory request):
  > *"We want a static only one-page website with no backend, plus user login, admin dashboard, and 5 pages. Need the full custom SaaS platform live by tomorrow."*
- Click **`Audit Request`** (note the loading indicator and duplicate-click lock).
- Point out the **Readiness Summary**:
  - Low readiness score with **transparent formula** and explicit conflict penalty.
  - Conflicting items held as **Unclear**, missing decisions listed as **Missing** (`To be confirmed`).
  - Click any **Confirmed** or **Unclear** card on the right to highlight its **verbatim quote** in the sticky read-only **Original Client Request** on the left.

### 3. Resolve Contradictions Safely (1:30–2:15)
- Scroll to **Structured Contradiction Resolution**.
- Expand **Inspect preserved source evidence** to show both conflicting quotes stay permanently preserved.
- Click **`Keep Side B`** (or **`Custom Clarification`**) on a conflict:
  - Readiness updates immediately with no AI call needed.
  - Manual edits you already made in the **Editable Project Brief** stay preserved.
  - The **Projects** drawer card reflects the exact same post-resolution readiness pill.

### 4. Client Clarification Loop & Before/After Diff (2:15–3:15)
- Scroll to **Prioritized Client Questions**.
- Mark a question **`Sent`**, demonstrate **`Skip`** + filter tabs (`Open / Sent`, `Skipped`, `All`), then click **`Record Client Reply`** on an open question (e.g., Launch Date):
  > *"Launch date is March 15, 2027. Beta review is March 1, 2027."*
- Click **`Reconcile Reply`**:
  - BriefReady verifies the reply via `POST /api/audit/clarify`, creates a new revision, and leaves **Original Client Request** unmutated.
  - Scroll to **Before & After Requirement Comparison** to show `Unclear → Confirmed` (or `Missing → Confirmed`) with exact reply provenance.

### 5. Edit Brief, Checklist, Export & Persistence (3:15–4:00)
- Edit one `"To be confirmed"` field in **Editable Project Brief** (watch `X/10 brief fields` update while the evidence-backed Readiness `%` stays honest).
- Check off a deliverable and add a custom item in **Deliverables & Open Decisions**.
- Click **`Export .txt`** or **`Copy Complete Audit`**.
- **Reload the browser page** to prove IndexedDB persists the active project, edits, checklist, question statuses, reply history, and diffs with zero login or cloud database.

### 6. Project History, Revision Restore & Guided Tour (4:00–4:45)
- Open **`Projects`** in the header:
  - Show search, rename, **Backup** (JSON export with secret-blocking validation on import), and **Audit Revisions** (`v1` vs `v2` non-destructive restore).
- Close the drawer, jump to **How It Works**, and click **`Take a Tour`**:
  - Step through the **Guided Spotlight Tour** (`Next`, `ArrowRight`/`ArrowLeft`, step dots, `Escape`), noting the live audited counts adapted to the workspace.

---

## Optional Judge Q&A Talking Points

- **How do you prevent AI hallucinations?** Every Confirmed item must pass exact/normalized verbatim quote matching plus semantic checks blocking unstated numbers, dates, technologies, vague adjectives, and self-reported contradictions.
- **How do you prevent runaway Gemini billing?** Free-tier-only Flash/Flash-Lite model allowlist, zero automatic retries, per-IP + daily limits, `Retry-After` shared client cooldowns, and `32s` client `AbortController` timeouts.
- **What happens if Gemini returns `503` or `429`?** BriefReady displays a sanitized user-friendly message (never leaking keys, env var names, or stack traces), preserves the previous audit, input text, and unsaved drafts locally, and requires explicit manual retry.
- **Where is user data stored?** Strictly in the browser's local IndexedDB (no accounts, no external cloud database); only audited text and submitted clarification replies are sent server-side to Google Gemini during an audit/reconciliation call.
