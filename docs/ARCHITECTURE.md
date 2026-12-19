# BriefReady Architecture & Verification Pipeline

## Overview

BriefReady uses a single Next.js + TypeScript codebase separating UI components, server route handlers, Gemini structured extraction, deterministic verification modules, and formatters.

```text
[Client Message Input (Browser)]
        │  POST /api/audit  (JSON: { message, projectType })
        ▼
[1. Input Validator & Prompt-Injection Scanner]  (src/lib/validation/input-validator.ts)
        │  Rejects empty / <10 chars / >4,000 chars; strips control chars
        ▼
[2. Google Gemini Structured Extraction]         (src/lib/ai/gemini-client.ts)
        │  Isolated <UNTRUSTED_CLIENT_MESSAGE> tags + strict JSON schema + Zod check
        ▼
[3. Deterministic TypeScript Verification]
   ├── Verbatim Quote Verifier                   (src/lib/verification/quote-verifier.ts)
   ├── Semantic Evidence & Contradiction Check   (src/lib/verification/semantic-verifier.ts)
   ├── Extensible Vague-Word Scanner             (src/lib/verification/vague-words.ts)
   └── Baseline & Project-Type Missing Checker   (src/lib/verification/missing-checker.ts)
        │
        ▼
[4. Brief, Checklist, Questions & Highlights]    (src/lib/verification/brief-builder.ts)
        │
        ▼
[Split-Screen Review & Editable Workspace]       (src/components/*)
```

## Why Deterministic Verification Is Required

Checking whether a `source_quote` exists in the client message is necessary but not sufficient. An LLM could still output `"5-page website"` while quoting `"Build a modern website"`. BriefReady blocks this in `src/lib/verification/semantic-verifier.ts`:

1. **Verbatim Match**: `verifyVerbatimQuote` checks exact substring indices (and normalized whitespace/smart-quote indices mapped back to original character offsets). Unmatched quotes are downgraded to `Unclear` and excluded from `SourceHighlightSpan[]`.
2. **Unsupported Specifics Check**: Extracts numeric counts, currencies, months/dates, and specific technologies/vendors (`React`, `WordPress`, `Stripe`, `AWS`, etc.) from `statement`. If any appear in `statement` without appearing in `sourceQuote`, the item is downgraded to `Unclear` with a transparent `downgradeReason`.
3. **Subjective/Vague Downgrade**: Combines `VAGUE_TERM_DICTIONARY` scans with dimension checks (`Visual Direction`, `Timeline`, `Budget & Payment`, `Scope & Pages`). For example, `"attractive"` or `"urgently"` cannot remain `Confirmed` even if the AI proposed `Confirmed`.
4. **Contradiction Detection**: Evaluates conflicting technical/scope pairs (e.g., `"static only"` + `"user login"`, `"one-page"` + `"5 pages"`, `"by tomorrow"` + `"custom SaaS platform"`).

## Security Controls

- `GEMINI_API_KEY` is read exclusively in `src/lib/ai/gemini-client.ts` on the server (never `NEXT_PUBLIC_`).
- `next.config.ts` sets `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, and `Permissions-Policy`.
- Untrusted client text is rendered solely via React JSX text nodes—never `dangerouslySetInnerHTML`.
- `/api/audit` and `/api/audit/clarify` enforce `Cache-Control: no-store, max-age=0`, body size limits (`16,384` bytes on `/api/audit`, `131,072` bytes on `/api/audit/clarify`), per-IP + daily free-tier rate limits (`src/lib/security/rate-limiter.ts`) with `Retry-After` headers on `429`, and structured JSON error codes (`INVALID_INPUT`, `MISSING_API_KEY`, `MODEL_NOT_FREE_TIER_ALLOWED`, `RATE_LIMITED`, `FREE_QUOTA_EXHAUSTED`, `AI_UNAVAILABLE`, `AI_TIMEOUT`, `AI_INVALID_JSON`, `AI_UPSTREAM_ERROR`, `INTERNAL_ERROR`) without exposing API keys, env var names, stack traces, or internal provider details.
- Client requests enforce a `32_000 ms` `AbortController` timeout, non-JSON proxy error handling, and response sanitization via `src/lib/formatters/api-error.ts`.
- Persistent workspace history uses browser-local IndexedDB (`src/lib/storage/workspace-db.ts`) with Zod schema validation and secret-pattern guards on backup import (`src/lib/storage/workspace-schemas.ts`).
