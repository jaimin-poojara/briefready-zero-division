export type TourStepId =
  | 'enter-request'
  | 'verify-requirements'
  | 'resolve-contradictions'
  | 'client-clarification'
  | 'final-brief';

export interface TourContextSnapshot {
  hasAuditResult: boolean;
  sampleCount: number;
  confirmedCount: number;
  unclearCount: number;
  missingCount: number;
  contradictionCount: number;
  unresolvedContradictionCount: number;
  questionCount: number;
  checklistCount: number;
}

export interface TourStepDefinition {
  id: TourStepId;
  stepNumber: 1 | 2 | 3 | 4 | 5;
  title: string;
  targetSelector: string;
  fallbackSelector?: string;
}

export interface ResolvedTourStep {
  id: TourStepId;
  stepNumber: 1 | 2 | 3 | 4 | 5;
  totalSteps: 5;
  title: string;
  description: string;
  contextNote: string | null;
  completionCallout: string | null;
  targetSelector: string;
  targetAvailable: boolean;
}

export const TOUR_STEPS: readonly TourStepDefinition[] = [
  {
    id: 'enter-request',
    stepNumber: 1,
    title: 'Enter Client Request',
    targetSelector: '[data-tour="tour-input"]',
  },
  {
    id: 'verify-requirements',
    stepNumber: 2,
    title: 'Verify Requirements',
    targetSelector: '[data-tour="tour-audit"]',
  },
  {
    id: 'resolve-contradictions',
    stepNumber: 3,
    title: 'Resolve Contradictions',
    targetSelector: '[data-tour="tour-conflicts"]',
  },
  {
    id: 'client-clarification',
    stepNumber: 4,
    title: 'Client Clarification',
    targetSelector: '[data-tour="tour-questions"]',
  },
  {
    id: 'final-brief',
    stepNumber: 5,
    title: 'Final Verified Brief',
    targetSelector: '[data-tour="tour-brief"]',
  },
] as const;

/**
 * Produces honest, state-aware tour copy for each of the 5 walkthrough steps.
 * Never fabricates audit results, contradictions, or completion states.
 */
export function resolveTourStepContent(
  stepIndex: number,
  ctx: TourContextSnapshot,
  domTargetVisible: boolean
): ResolvedTourStep {
  const safeIndex = Math.max(0, Math.min(TOUR_STEPS.length - 1, stepIndex));
  const step = TOUR_STEPS[safeIndex];

  switch (step.id) {
    case 'enter-request':
      return {
        id: step.id,
        stepNumber: 1,
        totalSteps: 5,
        title: step.title,
        description:
          'Paste a vague client email, chat message, or brief here—or click one of the built-in sample requests to populate an example before auditing.',
        contextNote:
          ctx.sampleCount > 0
            ? `${ctx.sampleCount} sample requests are ready on the right side of the console.`
            : null,
        completionCallout: null,
        targetSelector: step.targetSelector,
        targetAvailable: domTargetVisible,
      };

    case 'verify-requirements':
      if (!ctx.hasAuditResult || !domTargetVisible) {
        return {
          id: step.id,
          stepNumber: 2,
          totalSteps: 5,
          title: step.title,
          description:
            'After auditing a request, BriefReady separates Confirmed requirements (backed by verbatim source quotes), Unclear wording, and Missing baseline decisions.',
          contextNote:
            'No live audit is open yet—run Audit Request on the console (or load a project in Projects) to inspect real evidence tracing here.',
          completionCallout: null,
          targetSelector: step.targetSelector,
          targetAvailable: false,
        };
      }
      return {
        id: step.id,
        stepNumber: 2,
        totalSteps: 5,
        title: step.title,
        description:
          'Every Confirmed item is checked verbatim against your original client message on the left; vague wording or unsupported specifics stay marked Unclear or Missing.',
        contextNote: `Current audit: ${ctx.confirmedCount} Confirmed · ${ctx.unclearCount} Unclear · ${ctx.missingCount} Missing. Click any card to trace its source phrase.`,
        completionCallout: null,
        targetSelector: step.targetSelector,
        targetAvailable: true,
      };

    case 'resolve-contradictions':
      if (!ctx.hasAuditResult) {
        return {
          id: step.id,
          stepNumber: 3,
          totalSteps: 5,
          title: step.title,
          description:
            'When a request contains conflicting constraints (such as "no backend" alongside "user login"), BriefReady groups both quotes and lets you resolve the conflict explicitly without discarding evidence.',
          contextNote:
            'No live audit is open yet—conflicting requirements appear here once a client message is audited.',
          completionCallout: null,
          targetSelector: step.targetSelector,
          targetAvailable: false,
        };
      }
      if (ctx.contradictionCount === 0 || !domTargetVisible) {
        return {
          id: step.id,
          stepNumber: 3,
          totalSteps: 5,
          title: step.title,
          description:
            'BriefReady checks scope, timeline, budget, and architecture dependencies for direct conflicts, ensuring assumptions are never promoted to Confirmed facts.',
          contextNote:
            'No contradictions were detected in the current project, so no conflict panel is needed right now.',
          completionCallout: null,
          targetSelector: step.targetSelector,
          targetAvailable: false,
        };
      }
      return {
        id: step.id,
        stepNumber: 3,
        totalSteps: 5,
        title: step.title,
        description:
          'Inspect both preserved source quotes and choose Keep Side A, Keep Side B, or Custom Clarification—assumptions are never silently treated as Confirmed facts.',
        contextNote:
          ctx.unresolvedContradictionCount > 0
            ? `${ctx.unresolvedContradictionCount} of ${ctx.contradictionCount} detected conflict(s) still need human review.`
            : `All ${ctx.contradictionCount} detected conflict(s) have a recorded resolution.`,
        completionCallout: null,
        targetSelector: step.targetSelector,
        targetAvailable: true,
      };

    case 'client-clarification':
      if (!ctx.hasAuditResult || !domTargetVisible) {
        return {
          id: step.id,
          stepNumber: 4,
          totalSteps: 5,
          title: step.title,
          description:
            'Prioritized questions let you mark outreach Sent, record a client’s reply, and reconcile verified answers back into your brief while keeping original quotes intact.',
          contextNote:
            'No live audit is open yet—generated client questions and reply reconciliation controls appear here after an audit.',
          completionCallout: null,
          targetSelector: step.targetSelector,
          targetAvailable: false,
        };
      }
      return {
        id: step.id,
        stepNumber: 4,
        totalSteps: 5,
        title: step.title,
        description:
          'Track each prioritized question (Open, Sent, Answered, Resolved, Skipped) and record client replies to update the brief safely while preserving original source evidence.',
        contextNote: `${ctx.questionCount} prioritized client question(s) are currently tracked in this workspace.`,
        completionCallout: null,
        targetSelector: step.targetSelector,
        targetAvailable: true,
      };

    case 'final-brief':
      if (!ctx.hasAuditResult || !domTargetVisible) {
        return {
          id: step.id,
          stepNumber: 5,
          totalSteps: 5,
          title: step.title,
          description:
            'Edit verified brief sections, manage deliverables and unresolved decisions in the checklist, export or copy the complete brief, and browse saved revisions inside Projects.',
          contextNote:
            'Run an audit above or open a saved workspace in Projects to view the live editable brief and export controls.',
          completionCallout: "You're ready to use BriefReady!",
          targetSelector: step.targetSelector,
          targetAvailable: false,
        };
      }
      return {
        id: step.id,
        stepNumber: 5,
        totalSteps: 5,
        title: step.title,
        description:
          'Refine brief fields ("To be confirmed" guards unresolved scope), track deliverables in the checklist below, use top Readiness export/copy controls, and restore snapshots anytime in Projects.',
        contextNote: `${ctx.checklistCount} checklist item(s) and local IndexedDB revision history are active for this brief.`,
        completionCallout: "You're ready to use BriefReady!",
        targetSelector: step.targetSelector,
        targetAvailable: true,
      };
  }
}

export interface ViewportRect {
  top: number;
  left: number;
  width: number;
  height: number;
}

export interface ComputedTooltipPlacement {
  mode: 'floating' | 'mobile_sheet' | 'centered';
  top?: number;
  left?: number;
  width: number;
}

const HEADER_SAFE_TOP = 76;
const VIEWPORT_MARGIN = 12;

/**
 * Computes a viewport-safe tooltip position near a spotlighted element on desktop/tablet,
 * falling back to centered/docked placement for large sections or mobile viewports (< 768px).
 */
export function computeTooltipPlacement(
  targetRect: ViewportRect | null,
  viewportWidth: number,
  viewportHeight: number,
  tooltipWidth = 360,
  tooltipHeight = 250
): ComputedTooltipPlacement {
  if (viewportWidth < 768) {
    return {
      mode: 'mobile_sheet',
      width: Math.max(260, viewportWidth - 24),
    };
  }

  const clampedWidth = Math.min(tooltipWidth, viewportWidth - VIEWPORT_MARGIN * 2);

  if (!targetRect) {
    return {
      mode: 'centered',
      top: Math.max(
        HEADER_SAFE_TOP,
        Math.round((viewportHeight - tooltipHeight) / 2)
      ),
      left: Math.round((viewportWidth - clampedWidth) / 2),
      width: clampedWidth,
    };
  }

  const spaceBelow = viewportHeight - (targetRect.top + targetRect.height) - VIEWPORT_MARGIN;
  const spaceAbove = targetRect.top - HEADER_SAFE_TOP - VIEWPORT_MARGIN;
  const spaceLeft = targetRect.left - VIEWPORT_MARGIN * 2;
  const spaceRight = viewportWidth - (targetRect.left + targetRect.width) - VIEWPORT_MARGIN * 2;

  const clampX = (rawX: number) =>
    Math.max(VIEWPORT_MARGIN, Math.min(rawX, viewportWidth - clampedWidth - VIEWPORT_MARGIN));
  const clampY = (rawY: number) =>
    Math.max(HEADER_SAFE_TOP, Math.min(rawY, viewportHeight - tooltipHeight - VIEWPORT_MARGIN));

  if (spaceBelow >= tooltipHeight + 14) {
    return {
      mode: 'floating',
      top: clampY(targetRect.top + targetRect.height + 14),
      left: clampX(targetRect.left),
      width: clampedWidth,
    };
  }

  if (spaceAbove >= tooltipHeight + 14) {
    return {
      mode: 'floating',
      top: clampY(targetRect.top - tooltipHeight - 14),
      left: clampX(targetRect.left),
      width: clampedWidth,
    };
  }

  if (spaceLeft >= clampedWidth + 16) {
    return {
      mode: 'floating',
      top: clampY(targetRect.top + 16),
      left: clampX(targetRect.left - clampedWidth - 16),
      width: clampedWidth,
    };
  }

  if (spaceRight >= clampedWidth + 16) {
    return {
      mode: 'floating',
      top: clampY(targetRect.top + 16),
      left: clampX(targetRect.left + targetRect.width + 16),
      width: clampedWidth,
    };
  }

  // Fallback for tall workspace sections: dock cleanly bottom-right without occluding the sticky header
  return {
    mode: 'floating',
    top: clampY(viewportHeight - tooltipHeight - 20),
    left: clampX(viewportWidth - clampedWidth - 20),
    width: clampedWidth,
  };
}
