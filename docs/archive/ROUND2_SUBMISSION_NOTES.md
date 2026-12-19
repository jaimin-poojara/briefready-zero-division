# BriefReady — Round 2 Submission Notes

**Team:** ZeroDivision  
**Members:** Jaimin Poojara (Team Leader) & Dhruv Viramgama (Team Member)  
**College:** Parul University (B.Tech CSE - Cyber Security, 1st Year)  
**Event:** TryHackingMe Hackathon — Round 2 ("The Build")

---

## 1. List of Completed Features

1. **Client Message Input Workspace**: Supports pasting requests, loading 6 realistic sample messages (covering Tests A–F), selecting a project type baseline, clearing/editing, Ctrl/Cmd+Enter submission, and validating empty, too-short (<10 chars), and oversized (>4,000 chars) inputs.
2. **Server-Side AI Structured Extraction (Google Gemini)**: Uses `@google/genai` inside Next.js Route Handler `POST /api/audit` with strict `responseSchema`, Zod runtime validation, 25s request timeout, rate-limit/429 handling, and malformed JSON rejection.
3. **Deterministic Verification Engine**:
   - Verbatim quote verification (`src/lib/verification/quote-verifier.ts`) matching exact and whitespace/smart-quote normalized spans while blocking fabricated quotes.
   - Semantic evidence verification (`src/lib/verification/semantic-verifier.ts`) downgrading items that introduce unstated counts, dates, or technologies/providers not present in their quoted text.
   - Contradiction detection (both AI-detected and deterministic constraint conflicts).
   - Extensible vague-word scanner (`src/lib/verification/vague-words.ts`) detecting subjective terms (`modern`, `simple`, `clean`, `professional`, `quickly`, `ASAP`, `user-friendly`, `attractive`, `urgently`, etc.).
   - Baseline & project-type missing-items checker (`src/lib/verification/missing-checker.ts`) checking all 7 core areas plus project-type-specific gaps.
4. **Side-by-Side Interactive Review**: Read-only original client message on the left with clickable color-coded verified highlights; Confirmed, Unclear, and Missing cards on the right with click-to-trace linking.
5. **Transparent Readiness Summary**: Displays Confirmed, Unclear, and Missing counts, clarity score (`Confirmed ÷ Total Evaluated`), exact formula explanation, and non-guarantee disclaimer.
6. **Editable Project Brief (10 Fields)**: Strictly populated from confirmed evidence only; unresolved fields display `"To be confirmed"` and preserve original client wording.
7. **Editable Deliverables & Open Decisions Checklist**: Separates confirmed deliverables from `[To be confirmed]` unresolved decisions, with check/uncheck, inline edit, add, remove, and copy.
8. **Prioritized Client Questions**: Ranked by impact on Scope, Cost Estimation, Timeline, Responsibilities, and Completion Criteria, editable inline with one-click copy.
9. **One-Click Copy & Export**: Working copy buttons for Project Brief, Deliverables Checklist, Client Questions, and Complete Audit, plus `.txt` export.
10. **Privacy & Security Safeguards**: Stateless architecture (no accounts, no DB), server-only `GEMINI_API_KEY`, untrusted-message XML delimiters + prompt-injection alerts, React JSX escaping (no raw HTML injection), and security headers.

---

## 2. Explanation of Changes from Original Round 1 Plan

1. **Split-Screen Focus**: In our Round 1 wireframe sketch (PDF page 4), the Editable Brief appeared under the Original Client Message on the left while Audit + Questions were on the right. In Round 2, we keep the **Read-Only Original Client Message** (with clickable verified/unclear highlights and absent-evidence indicators) sticky on the left and place the **Requirement Verification Breakdown**, **Editable Project Brief**, **Deliverables Checklist**, and **Prioritized Client Questions** in the right column so the source client message stays visible beside every editing step on desktop and stacks cleanly on mobile.
2. **Project-Type-Specific Baseline Checks Added**: Originally planned for Round 3 ("Future Scope"), we implemented baseline project-type checklists (`website`, `ecommerce`, `webapp`, `mobile_app`, `api_backend`, `redesign`) in Round 2 so e-commerce requests automatically catch missing Product Count, Payment Provider, and Shipping/Tax rules.
3. **Contradiction & Prompt-Injection Guardrails**: Added deterministic contradiction checks (e.g., static-only vs. login/database, single-page vs. 5-page) and explicit prompt-injection detection alerts alongside untrusted data delimiters.
4. **Zod + Semantic Specifics Verification**: Added strict Zod validation (`RawGeminiExtractionSchema`) and deterministic checks that block hallucinated numbers, currencies, dates, or named technologies (`WordPress`, `Stripe`, `AWS`, etc.) even when paired with a real quote.

---

## 3. Three Meaningful Round 3 Improvements

1. **Client Reply Updater (Incremental Re-Verification Loop)**: Allow developers to paste the client's follow-up reply into an active brief session, automatically verify new answers against verbatim quotes in the reply, and promote resolved `To be confirmed` fields to `Confirmed` with updated quote provenance.
2. **Expanded Domain-Specific Risk & Compliance Checklists**: Deepen project-type checks with industry-specific non-functional requirements (e.g., refund/tax compliance for e-commerce, App Store/Play Store developer account & review timing for mobile apps, data-privacy/GDPR consent for SaaS web apps).
3. **Client Sign-Off Brief & Out-of-Scope Export**: Generate a clean, printable/shareable client confirmation sheet highlighting **Confirmed Phase 1 Scope**, **Explicit Exclusions (Out of Scope)**, and **Client Responsibilities** for written approval before coding begins.
