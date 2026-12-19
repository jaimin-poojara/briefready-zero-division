import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { runAuditPipeline } from '@/lib/audit-service';
import { buildAuditCompletionOverview } from '@/lib/formatters/completion-overview';

describe('Audit Completion Overview Formatter', () => {
  it('computes accurate summary counts and prioritizes unresolved contradictions without inventing requirements', async () => {
    const message =
      'Build a static one-page website with no backend, but include user login, an admin dashboard, and five pages.';

    const auditResult = await runAuditPipeline(message, 'website', async () => ({
      modelUsed: 'gemini-3.5-flash-lite',
      extraction: {
        detected_project_type: 'website',
        client_context_summary: null,
        project_objective_summary: 'Website build requested.',
        contradictions_detected: [],
        items: [
          {
            dimension: 'Technical Stack',
            statement: 'Static one-page website with no backend.',
            source_quote: 'static one-page website with no backend',
            evidence_explanation: 'Explicit static no-backend request.',
            proposed_status: 'Confirmed',
            requires_human_review: false,
            clarification_question: null,
          },
          {
            dimension: 'Features',
            statement: 'Include user login and an admin dashboard.',
            source_quote: 'include user login, an admin dashboard',
            evidence_explanation: 'Requests authentication and admin dashboard.',
            proposed_status: 'Confirmed',
            requires_human_review: true,
            clarification_question: null,
          },
          {
            dimension: 'Scope & Pages',
            statement: 'Build five pages.',
            source_quote: 'five pages',
            evidence_explanation: 'Requests five pages.',
            proposed_status: 'Confirmed',
            requires_human_review: false,
            clarification_question: null,
          },
        ],
      },
    }));

    const overview = buildAuditCompletionOverview({
      auditResult,
      editedBrief: auditResult.brief,
      editedChecklist: auditResult.checklist,
      editedQuestions: auditResult.questions,
      clarificationStates: {},
      clarificationChanges: [],
      hasFreshCompletion: true,
      hasActiveError: false,
    });

    assert.equal(overview.statusTone, 'fresh_success');
    assert.equal(overview.badgeText, 'Audit Completed');
    assert.equal(overview.requirements.confirmedCount, auditResult.confirmedItems.length);
    assert.equal(overview.requirements.unclearCount, auditResult.unclearItems.length);
    assert.equal(overview.requirements.missingCount, auditResult.missingItems.length);
    assert.ok(overview.conflicts.unresolvedCount >= 1);
    assert.equal(overview.guidance.prioritySectionId, 'section-conflicts');
    assert.equal(overview.shortcuts[0]?.id, 'shortcut-conflicts');
    assert.equal(overview.shortcuts[0]?.emphasis, 'warning');
    assert.equal(overview.briefCoverage.tbcFieldsCount > 0, true);
    assert.equal(
      overview.briefCoverage.confirmedFieldsCount + overview.briefCoverage.tbcFieldsCount,
      overview.briefCoverage.totalFieldsCount
    );
  });

  it('never shows an audit success state when an API error occurred', async () => {
    const auditResult = await runAuditPipeline(
      'Build a portfolio website using Next.js and Tailwind CSS with Contact page.',
      'website',
      async () => ({
        modelUsed: 'gemini-3.5-flash-lite',
        extraction: {
          detected_project_type: 'website',
          client_context_summary: null,
          project_objective_summary: 'Portfolio website with Contact page.',
          contradictions_detected: [],
          items: [
            {
              dimension: 'Technical Stack',
              statement: 'Build using Next.js and Tailwind CSS.',
              source_quote: 'Next.js and Tailwind CSS',
              evidence_explanation: 'Explicitly specifies Next.js and Tailwind CSS.',
              proposed_status: 'Confirmed',
              requires_human_review: false,
              clarification_question: null,
            },
          ],
        },
      })
    );

    const overview = buildAuditCompletionOverview({
      auditResult,
      editedBrief: auditResult.brief,
      editedChecklist: auditResult.checklist,
      editedQuestions: auditResult.questions,
      clarificationStates: {},
      clarificationChanges: [],
      hasFreshCompletion: true,
      hasActiveError: true,
    });

    assert.equal(overview.statusTone, 'error_preserved');
    assert.notEqual(overview.badgeText, 'Audit Completed');
    assert.match(overview.headline, /latest request failed/i);
  });

  it('guides next actions to questions when no conflicts remain but clarifications are open or answered', async () => {
    const auditResult = await runAuditPipeline(
      'Build a clean website using React.',
      'website',
      async () => ({
        modelUsed: 'gemini-3.5-flash-lite',
        extraction: {
          detected_project_type: 'website',
          client_context_summary: null,
          project_objective_summary: 'Website using React.',
          contradictions_detected: [],
          items: [
            {
              dimension: 'Technical Stack',
              statement: 'Use React.',
              source_quote: 'using React',
              evidence_explanation: 'Explicit React mention.',
              proposed_status: 'Confirmed',
              requires_human_review: false,
              clarification_question: null,
            },
          ],
        },
      })
    );

    const q1 = auditResult.questions[0];
    assert.ok(q1);

    const withOpen = buildAuditCompletionOverview({
      auditResult,
      editedBrief: auditResult.brief,
      editedChecklist: auditResult.checklist,
      editedQuestions: auditResult.questions,
      clarificationStates: {},
      clarificationChanges: [],
      hasFreshCompletion: false,
      hasActiveError: false,
    });

    assert.equal(withOpen.statusTone, 'verified');
    assert.equal(withOpen.conflicts.unresolvedCount, 0);
    assert.equal(withOpen.guidance.prioritySectionId, 'section-questions');

    const withAnswered = buildAuditCompletionOverview({
      auditResult,
      editedBrief: auditResult.brief,
      editedChecklist: auditResult.checklist,
      editedQuestions: auditResult.questions,
      clarificationStates: {
        [q1.id]: {
          questionId: q1.id,
          status: 'answered',
          replyDraft: 'Target launch is March 15.',
          replyHistory: [],
          affectedItemIds: [],
        },
      },
      clarificationChanges: [],
      hasFreshCompletion: false,
      hasActiveError: false,
    });

    assert.equal(withAnswered.clarification.answeredCount, 1);
    assert.equal(withAnswered.guidance.prioritySectionId, 'section-questions');
    assert.match(withAnswered.guidance.priorityActionLabel, /Reconcile Replies/);
  });
});
