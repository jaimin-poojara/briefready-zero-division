import { BRIEF_FIELD_META } from '@/lib/formatters/export-formatter';
import type {
  AuditResult,
  ChecklistItem,
  ClarificationQuestionState,
  ClientQuestion,
  ProjectBriefData,
  RequirementChangeDiff,
} from '@/types/audit';

export type CompletionStatusTone = 'fresh_success' | 'verified' | 'error_preserved';

export interface CompletionShortcut {
  id: string;
  sectionId: string;
  href: string;
  label: string;
  meta: string;
  emphasis: 'warning' | 'primary' | 'neutral';
}

export interface AuditCompletionOverview {
  statusTone: CompletionStatusTone;
  badgeText: string;
  headline: string;
  subtitle: string;
  auditedAt: string;
  modelUsed: string;
  requirements: {
    confirmedCount: number;
    unclearCount: number;
    missingCount: number;
  };
  conflicts: {
    totalGroups: number;
    unresolvedCount: number;
    resolvedCount: number;
    dependencyCount: number;
  };
  deliverables: {
    confirmedCount: number;
    unresolvedCount: number;
    customCount: number;
    completedCount: number;
    totalCount: number;
  };
  briefCoverage: {
    confirmedFieldsCount: number;
    tbcFieldsCount: number;
    totalFieldsCount: number;
  };
  clarification: {
    totalQuestions: number;
    openOrSentCount: number;
    answeredCount: number;
    resolvedCount: number;
    skippedCount: number;
    topQuestionTopic: string | null;
  };
  guidance: {
    prioritySectionId: string;
    priorityHref: string;
    priorityActionLabel: string;
    title: string;
    detail: string;
  };
  shortcuts: CompletionShortcut[];
}

interface BuildCompletionOverviewInput {
  auditResult: AuditResult;
  editedBrief: ProjectBriefData;
  editedChecklist: ChecklistItem[];
  editedQuestions: ClientQuestion[];
  clarificationStates: Record<string, ClarificationQuestionState>;
  clarificationChanges: RequirementChangeDiff[];
  hasFreshCompletion: boolean;
  hasActiveError: boolean;
}

/**
 * Derives a unified Audit Completion summary strictly from real audit and workspace state.
 * Never invents requirements, never suppresses unresolved warnings, and never displays a
 * success state if the current request has failed.
 */
export function buildAuditCompletionOverview({
  auditResult,
  editedBrief,
  editedChecklist,
  editedQuestions,
  clarificationStates,
  clarificationChanges,
  hasFreshCompletion,
  hasActiveError,
}: BuildCompletionOverviewInput): AuditCompletionOverview {
  const groups = auditResult.contradictionGroups ?? [];
  const unresolvedCount =
    auditResult.readiness.unresolvedContradictionCount ??
    groups.filter((g) => g.resolutionStatus === 'unresolved').length;
  const resolvedCount =
    auditResult.readiness.resolvedContradictionCount ??
    groups.filter((g) => g.resolutionStatus !== 'unresolved').length;
  const dependencyCount = (auditResult.dependencySuggestions ?? []).length;

  const confirmedDeliverables = editedChecklist.filter(
    (item) => item.kind === 'confirmed_deliverable'
  ).length;
  const unresolvedChecklist = editedChecklist.filter(
    (item) => item.kind === 'unresolved_decision'
  ).length;
  const customChecklist = editedChecklist.filter((item) => item.kind === 'custom').length;
  const completedChecklist = editedChecklist.filter((item) => item.completed).length;

  let confirmedFieldsCount = 0;
  for (const field of BRIEF_FIELD_META) {
    const val = (editedBrief[field.key] ?? '').trim();
    if (val.length > 0 && !val.toLowerCase().startsWith('to be confirmed')) {
      confirmedFieldsCount += 1;
    }
  }
  const totalFieldsCount = BRIEF_FIELD_META.length;
  const tbcFieldsCount = Math.max(0, totalFieldsCount - confirmedFieldsCount);

  let openOrSentCount = 0;
  let answeredCount = 0;
  let resolvedQuestionCount = 0;
  let skippedQuestionCount = 0;

  for (const q of editedQuestions) {
    const st = clarificationStates[q.id]?.status ?? 'open';
    if (st === 'open' || st === 'sent') {
      openOrSentCount += 1;
    } else if (st === 'answered') {
      answeredCount += 1;
    } else if (st === 'resolved') {
      resolvedQuestionCount += 1;
    } else if (st === 'skipped') {
      skippedQuestionCount += 1;
    }
  }

  const confirmedCount = auditResult.readiness.confirmedCount;
  const unclearCount = auditResult.readiness.unclearCount;
  const missingCount = auditResult.readiness.missingCount;

  const statusTone: CompletionStatusTone = hasActiveError
    ? 'error_preserved'
    : hasFreshCompletion
      ? 'fresh_success'
      : 'verified';

  const badgeText =
    statusTone === 'error_preserved'
      ? 'Previous Audit Preserved'
      : statusTone === 'fresh_success'
        ? 'Audit Completed'
        : 'Verified Audit Ready';

  const headline =
    statusTone === 'error_preserved'
      ? 'Showing your last verified brief (latest request failed)'
      : statusTone === 'fresh_success'
        ? 'Client request verified into a structured brief'
        : 'Verified brief and evidence workspace';

  const subtitle =
    statusTone === 'error_preserved'
      ? 'Your previous audit, manual edits, and client clarifications remain safely preserved locally.'
      : `Checked ${auditResult.readiness.totalEvaluated} requirement areas strictly against source evidence — absent items remain "To be confirmed".`;

  let guidance: AuditCompletionOverview['guidance'];
  if (unresolvedCount > 0) {
    guidance = {
      prioritySectionId: 'section-conflicts',
      priorityHref: '#section-conflicts',
      priorityActionLabel: `Resolve Conflicts (${unresolvedCount})`,
      title: `Resolve ${unresolvedCount} conflicting requirement${unresolvedCount === 1 ? '' : 's'} first`,
      detail:
        'Conflicting statements are held as Unclear and excluded from confirmed deliverables until you choose Side A, Side B, or record a client clarification.',
    };
  } else if (answeredCount > 0) {
    guidance = {
      prioritySectionId: 'section-questions',
      priorityHref: '#section-questions',
      priorityActionLabel: `Reconcile Replies (${answeredCount})`,
      title: `Review ${answeredCount} answered client question${answeredCount === 1 ? '' : 's'}`,
      detail:
        'Reconcile recorded client replies to verify quotes and promote explicit answers into the project brief.',
    };
  } else if (unclearCount > 0 || openOrSentCount > 0) {
    guidance = {
      prioritySectionId: 'section-questions',
      priorityHref: '#section-questions',
      priorityActionLabel:
        openOrSentCount > 0
          ? `Review Questions (${openOrSentCount})`
          : 'Inspect Unclear Items',
      title:
        openOrSentCount > 0
          ? `Confirm ${openOrSentCount} prioritized client question${openOrSentCount === 1 ? '' : 's'} before quoting`
          : `Inspect ${unclearCount} unclear or subjective wording item${unclearCount === 1 ? '' : 's'}`,
      detail:
        'Verify unclear phrases against highlighted source quotes on the left and send top priority questions to close scope gaps.',
    };
  } else if (missingCount > 0 || tbcFieldsCount > 0) {
    guidance = {
      prioritySectionId: 'section-brief',
      priorityHref: '#section-brief',
      priorityActionLabel: 'Review Project Brief',
      title: `Review ${missingCount > 0 ? `${missingCount} missing baseline check${missingCount === 1 ? '' : 's'}` : `${tbcFieldsCount} To-Be-Confirmed field${tbcFieldsCount === 1 ? '' : 's'}`}`,
      detail:
        'Fill in missing decisions once confirmed with your client, or export the partial brief with explicit "To be confirmed" boundaries.',
    };
  } else {
    guidance = {
      prioritySectionId: 'section-brief',
      priorityHref: '#section-brief',
      priorityActionLabel: 'Review Final Brief',
      title: 'All evaluated requirements are confirmed and aligned',
      detail:
        'Inspect the editable brief and deliverables checklist below, then copy or export the verified brief for sign-off.',
    };
  }

  const shortcuts: CompletionShortcut[] = [];
  if (groups.length > 0 || dependencyCount > 0) {
    shortcuts.push({
      id: 'shortcut-conflicts',
      sectionId: 'section-conflicts',
      href: '#section-conflicts',
      label: unresolvedCount > 0 ? 'Resolve Conflicts' : 'Conflicts & Deps',
      meta:
        unresolvedCount > 0
          ? `${unresolvedCount} open`
          : `${resolvedCount} resolved`,
      emphasis: unresolvedCount > 0 ? 'warning' : 'neutral',
    });
  }

  shortcuts.push(
    {
      id: 'shortcut-audit',
      sectionId: 'section-audit',
      href: '#section-audit',
      label: 'Verification Breakdown',
      meta: `${confirmedCount}/${auditResult.readiness.totalEvaluated} confirmed`,
      emphasis: 'neutral',
    },
    {
      id: 'shortcut-brief',
      sectionId: 'section-brief',
      href: '#section-brief',
      label: 'Editable Brief',
      meta: `${confirmedFieldsCount}/${totalFieldsCount} clear`,
      emphasis: 'neutral',
    },
    {
      id: 'shortcut-checklist',
      sectionId: 'section-checklist',
      href: '#section-checklist',
      label: 'Checklist',
      meta: `${completedChecklist}/${editedChecklist.length} done`,
      emphasis: 'neutral',
    },
    {
      id: 'shortcut-questions',
      sectionId: 'section-questions',
      href: '#section-questions',
      label: 'Client Questions',
      meta:
        openOrSentCount + answeredCount > 0
          ? `${openOrSentCount + answeredCount} active`
          : `${editedQuestions.length} total`,
      emphasis:
        unresolvedCount === 0 && (openOrSentCount > 0 || answeredCount > 0)
          ? 'primary'
          : 'neutral',
    }
  );

  if (clarificationChanges.length > 0) {
    shortcuts.push({
      id: 'shortcut-diffs',
      sectionId: 'section-clarification-diff',
      href: '#section-clarification-diff',
      label: 'Reply Diffs',
      meta: `${clarificationChanges.length} updated`,
      emphasis: 'neutral',
    });
  }

  return {
    statusTone,
    badgeText,
    headline,
    subtitle,
    auditedAt: auditResult.auditedAt,
    modelUsed: auditResult.modelUsed,
    requirements: {
      confirmedCount,
      unclearCount,
      missingCount,
    },
    conflicts: {
      totalGroups: groups.length,
      unresolvedCount,
      resolvedCount,
      dependencyCount,
    },
    deliverables: {
      confirmedCount: confirmedDeliverables,
      unresolvedCount: unresolvedChecklist,
      customCount: customChecklist,
      completedCount: completedChecklist,
      totalCount: editedChecklist.length,
    },
    briefCoverage: {
      confirmedFieldsCount,
      tbcFieldsCount,
      totalFieldsCount,
    },
    clarification: {
      totalQuestions: editedQuestions.length,
      openOrSentCount,
      answeredCount,
      resolvedCount: resolvedQuestionCount,
      skippedCount: skippedQuestionCount,
      topQuestionTopic: editedQuestions[0]?.topic ?? null,
    },
    guidance,
    shortcuts,
  };
}
