# BriefReady Architecture & Verification Pipeline

**Team ZeroDivision** | TryHackingMe Hackathon — Round 3  
**College:** Parul University (B.Tech CSE - Cyber Security, 1st Year)  
**Team Members:**
- **Jaimin Poojara** — Team Leader (Frontend, UI/UX & Workflow)
- **Dhruv Viramgama** — Team Member (Backend, AI Extraction & Verification)

---

## Overview

BriefReady uses a single Next.js 15 + TypeScript codebase separating UI components, server route handlers, free-tier Google Gemini structured extraction, deterministic verification and reconciliation modules, error sanitization, browser-local IndexedDB persistence, and the context-aware Guided Spotlight Tour.

```text
[Browser Workspace (React 19 + Next.js App Router)]
  ├── MessageInputPanel / HeroSamplePreview
  ├── ReadinessBar / Completion Overview         (src/lib/formatters/completion-overview.ts)
  ├── SourceMessagePanel (Read-only Evidence)
  ├── ContradictionResolutionPanel
  ├── AuditReviewPanel (Confirmed / Unclear / Missing)
  ├── EditableBriefPanel & DeliverablesChecklistPanel
  ├── ClientQuestionsPanel & ClarificationComparisonPanel
  ├── ProjectHistoryDrawer (Search, Revisions, Backup Export/Import)
  └── ProductTourOverlay                         (src/lib/tour/tour-steps.ts)
        │
        ├──► [Local Persistence Layer]
        │      IndexedDB schema v3 + memory fallback (src/lib/storage/workspace-db.ts)
        │      Zod backup validation & secret guards (src/lib/storage/workspace-schemas.ts)
        │
        ├──► [Client Fetch Resilience]           (src/lib/formatters/api-error.ts)
        │      32s AbortController timeout, non-JSON error parsing,
        │      429 Retry-After shared cooldown, secret/stack-trace sanitization
        │
        ├──► POST /api/audit                     (src/app/api/audit/route.ts)
        │      1. Rate limiter (per-IP & daily)  (src/lib/security/rate-limiter.ts)
        │      2. Input & prompt-injection check (src/lib/validation/input-validator.ts)
        │      3. Gemini structured extraction   (src/lib/ai/gemini-client.ts, extraction-schema.ts)
        │      4. Deterministic verification     (src/lib/audit-service.ts)
        │           ├── Verbatim Quote Verifier  (src/lib/verification/quote-verifier.ts)
        │           ├── Semantic Evidence Check  (src/lib/verification/semantic-verifier.ts)
        │           ├── Contradiction Reasoner   (src/lib/verification/contradiction-reasoner.ts)
        │           ├── Advisory Dependencies    (src/lib/verification/dependency-reasoner.ts)
        │           ├── Vague-Word Scanner       (src/lib/verification/vague-words.ts)
        │           └── Missing-Items Checker    (src/lib/verification/missing-checker.ts)
        │      5. Brief / Checklist / Questions  (src/lib/verification/brief-builder.ts)
        │
        ├──► POST /api/audit/clarify             (src/app/api/audit/clarify/route.ts)
        │      1. Rate limiter & body-size limit (131,072 bytes)
        │      2. Zod request validation         (src/lib/clarification/clarification-schema.ts)
        │      3. Gemini reply extraction        (src/lib/clarification/gemini-clarifier.ts)
        │      4. Reconciliation & diffs         (src/lib/clarification/reconciliation-service.ts)
        │         (preserves original client message; flags vague/conflicting replies)
        │
        └──► GET /api/health                     (src/app/api/health/route.ts)
               Free-tier readiness status (never leaks API key)

[Pure Client-Side Contradiction Resolution]      (src/lib/verification/contradiction-resolver.ts)
  Applies Keep Side A / Side B / Custom Clarification / Reset
  without mutating baseAudit or discarding verified source quotes.
```

---

## Why Deterministic Verification Is Required

Checking whether a `source_quote` exists in the client message is necessary but not sufficient. An LLM could still output `"5-page website"` while quoting `"Build a modern website"`, or propose `Confirmed` while writing in its explanation that a requirement contradicts another constraint. BriefReady enforces deterministic checks in `src/lib/verification/`:

1. **Verbatim Match (`quote-verifier.ts`)**: Checks exact substring indices (and normalized whitespace/smart-quote indices mapped back to original character offsets). Unmatched quotes are downgraded to `Unclear` and excluded from `SourceHighlightSpan[]`.
2. **Unsupported Specifics Check (`semantic-verifier.ts`)**: Extracts numeric counts, currencies, months/dates, and named technologies/vendors (`React`, `WordPress`, `Stripe`, `AWS`, etc.) from `statement`. If any appear in `statement` without appearing in `sourceQuote`, the item is downgraded to `Unclear` with a transparent `downgradeReason`.
3. **Self-Reported Contradiction Check (`semantic-verifier.ts`)**: Downgrades a `Confirmed` item to `Unclear` with human review if its own `evidence_explanation` notes a contradiction (while ignoring negated phrasing such as `"does not contradict"`).
4. **Subjective / Vague Downgrade (`vague-words.ts`, `semantic-verifier.ts`)**: Flags subjective wording (`"modern"`, `"attractive"`, `"quickly"`, `"urgently"`, etc.) with exact character spans and prevents those claims from remaining `Confirmed`.
5. **Structured Contradiction & Feasibility Reasoning (`contradiction-reasoner.ts`, `contradiction-resolver.ts`, `dependency-reasoner.ts`)**: Detects conflicts across six categories (technical architecture, scope/pages, timeline feasibility, budget vs. scope, feature/access policy, CMS/platform). Blocking conflicts hold conflicting sides as `Unclear` and apply readiness penalties until resolved by the user; advisory dependency hints never inflate `Confirmed` counts.
6. **Stable Question IDs (`brief-builder.ts`)**: Prioritized client questions use deterministic topic-derived IDs rather than list positions so saved drafts and statuses stay attached to the right question across contradiction resolution, reply reconciliation, and revision switches.

---

## Security & Resilience Controls

- **Server-only API key:** `GEMINI_API_KEY` is read exclusively on the server in `src/lib/ai/gemini-client.ts` and `src/lib/clarification/gemini-clarifier.ts` (never exposed via `NEXT_PUBLIC_`, never saved in IndexedDB or backups).
- **Free-tier-only enforcement:** Both extraction modules validate `GEMINI_MODEL` against the allowlisted Flash/Flash-Lite free-tier set (`gemini-3.5-flash-lite` default), make a single deterministic call with zero automatic retries, and pause subsequent calls via `markUpstreamFreeQuotaExhausted()` when HTTP `429` / `RESOURCE_EXHAUSTED` occurs.
- **Security headers:** `next.config.ts` sets `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, and `Permissions-Policy`.
- **XSS safety:** Untrusted client requests and replies are rendered solely via React JSX text nodes—never `dangerouslySetInnerHTML`.
- **API route hardening:** `/api/audit` and `/api/audit/clarify` enforce `Cache-Control: no-store, max-age=0`, body size limits (`16,384` bytes on `/api/audit`, `131,072` bytes on `/api/audit/clarify`), per-IP + daily free-tier rate limits (`src/lib/security/rate-limiter.ts`) with `Retry-After` headers on `429`, and structured JSON error codes (`INVALID_INPUT`, `MISSING_API_KEY`, `MODEL_NOT_FREE_TIER_ALLOWED`, `RATE_LIMITED`, `FREE_QUOTA_EXHAUSTED`, `AI_UNAVAILABLE`, `AI_TIMEOUT`, `AI_INVALID_JSON`, `AI_UPSTREAM_ERROR`, `INTERNAL_ERROR`) without exposing API keys, env var names, stack traces, or internal provider details.
- **Client resilience:** `src/lib/formatters/api-error.ts` and `BriefReadyWorkspace.tsx` enforce a `32_000 ms` `AbortController` timeout, non-JSON proxy error handling (`503`/`504` HTML), shared non-retrying `429` cooldowns, duplicate-click guards, and response sanitization while preserving user input and unsaved workspace edits after failures.
- **Local workspace safety:** IndexedDB storage (`src/lib/storage/workspace-db.ts`) serializes writes to prevent races, falls back to memory when blocked, flushes pending debounced edits on `beforeunload`/`pagehide`, and enforces Zod schema + secret-pattern guards on JSON backup imports (`src/lib/storage/workspace-schemas.ts`).
