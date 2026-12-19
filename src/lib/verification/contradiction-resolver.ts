import type {
  AuditRequirementItem,
  AuditResult,
  ContradictionGroup,
  ContradictionResolutionRecord,
} from '@/types/audit';
import {
  buildDeliverablesChecklist,
  buildPrioritizedQuestions,
  buildProjectBrief,
  buildReadinessSummary,
  buildSourceHighlights,
} from './brief-builder';
import { spansOverlap } from './contradiction-reasoner';
import { checkMissingRequirements } from './missing-checker';

function itemMatchesSide(
  item: AuditRequirementItem,
  side: ContradictionGroup['sideA']
): boolean {
  if (side.relatedItemIds.includes(item.id)) return true;
  if (!item.quoteMatch.verified) return false;
  if (item.evidenceSource === 'client_reply') {
    const itemQuote = item.sourceQuote.trim().toLowerCase();
    return side.quotes.some((q) => {
      const nq = q.trim().toLowerCase();
      return Boolean(nq) && (itemQuote.includes(nq) || nq.includes(itemQuote));
    });
  }
  return side.verifiedMatches.some((m) => spansOverlap(item.quoteMatch, m));
}

function wasOnlyContradictionDowngraded(item: AuditRequirementItem): boolean {
  if (!item.quoteMatch.verified) return false;
  if (item.vagueTermsMatched.length > 0) return false;
  if (item.dimension === 'Contradiction / Risk') return false;
  if (item.aiProposedStatus !== 'Confirmed') return false;

  // If semantic checks explicitly flagged missing specifics / non-contradiction semantic failure, keep Unclear.
  if (
    item.downgradeReason &&
    /Also flagged in unresolved contradiction/i.test(item.downgradeReason)
  ) {
    return false;
  }
  return Boolean(
    !item.downgradeReason || /^Unresolved contradiction/i.test(item.downgradeReason)
  );
}

/**
 * Applies human-controlled contradiction resolutions purely without mutating baseAudit
 * or discarding original client wording and verified source evidence.
 */
export function resolveAuditContradictions(
  baseAudit: AuditResult,
  resolutions: Record<string, ContradictionResolutionRecord> = {}
): AuditResult {
  const baseGroups = baseAudit.contradictionGroups ?? [];
  if (baseGroups.length === 0) {
    return baseAudit;
  }

  const updatedGroups: ContradictionGroup[] = baseGroups.map((group) => {
    const record = resolutions[group.id];
    if (!record || record.status === 'unresolved') {
      return {
        ...group,
        resolutionStatus: 'unresolved',
        resolutionNote: undefined,
        resolvedAt: undefined,
      };
    }
    return {
      ...group,
      resolutionStatus: record.status,
      resolutionNote: record.customNote?.trim() || undefined,
      resolvedAt: record.updatedAt,
    };
  });

  const hasAnyResolution = updatedGroups.some((g) => g.resolutionStatus !== 'unresolved');
  if (!hasAnyResolution) {
    return {
      ...baseAudit,
      contradictionGroups: updatedGroups,
    };
  }

  const unresolvedGroups = updatedGroups.filter((g) => g.resolutionStatus === 'unresolved');
  const acceptedSides = updatedGroups.flatMap((g) =>
    g.resolutionStatus === 'accepted_side_a'
      ? [g.sideA]
      : g.resolutionStatus === 'accepted_side_b'
        ? [g.sideB]
        : []
  );
  const rejectedSideEntries = updatedGroups.flatMap((g) => {
    if (g.resolutionStatus === 'accepted_side_a') {
      return [{ side: g.sideB, keptLabel: `Side A (${g.sideA.label})` }];
    }
    if (g.resolutionStatus === 'accepted_side_b') {
      return [{ side: g.sideA, keptLabel: `Side B (${g.sideB.label})` }];
    }
    return [];
  });
  const customClarifiedEntries = updatedGroups.flatMap((g) => {
    if (g.resolutionStatus !== 'custom_clarified') return [];
    const note = g.resolutionNote || 'Custom clarification recorded by reviewer';
    return [g.sideA, g.sideB].map((side) => ({
      side,
      note,
    }));
  });

  const stillUnresolvedMatch = (item: AuditRequirementItem) =>
    item.quoteMatch.verified &&
    unresolvedGroups.some((g) =>
      g.severity === 'blocking'
        ? itemMatchesSide(item, g.sideA) || itemMatchesSide(item, g.sideB)
        : itemMatchesSide(item, g.sideA)
    );

  const nextConfirmed: AuditRequirementItem[] = [];
  const nextUnclear: AuditRequirementItem[] = [];

  for (const item of baseAudit.confirmedItems) {
    if (!item.quoteMatch.verified) {
      nextConfirmed.push(item);
      continue;
    }

    const customMatch = customClarifiedEntries.find((entry) =>
      itemMatchesSide(item, entry.side)
    );
    const rejectedMatch = rejectedSideEntries.find((entry) =>
      itemMatchesSide(item, entry.side)
    );

    if (rejectedMatch && !stillUnresolvedMatch(item)) {
      nextUnclear.push({
        ...item,
        status: 'Unclear',
        requiresHumanReview: false,
        downgradeReason: `Superseded by user resolution (kept ${rejectedMatch.keptLabel}). Original constraint and quote preserved in audit history.`,
      });
    } else if (customMatch) {
      nextUnclear.push({
        ...item,
        status: 'Unclear',
        requiresHumanReview: true,
        downgradeReason: `Resolved via custom clarification: "${customMatch.note}". Kept unconfirmed until backed by updated client text.`,
      });
    } else {
      nextConfirmed.push(item);
    }
  }

  for (const item of baseAudit.unclearItems) {
    const isSyntheticConflictCard =
      item.id.startsWith('req-contradiction-') ||
      (item.dimension === 'Contradiction / Risk' && !item.quoteMatch.verified);

    if (isSyntheticConflictCard) {
      if (stillUnresolvedMatch(item)) {
        nextUnclear.push(item);
      }
      continue;
    }

    if (stillUnresolvedMatch(item)) {
      nextUnclear.push(item);
      continue;
    }

    const customMatch = item.quoteMatch.verified
      ? customClarifiedEntries.find((entry) => itemMatchesSide(item, entry.side))
      : undefined;

    if (customMatch) {
      nextUnclear.push({
        ...item,
        status: 'Unclear',
        requiresHumanReview: true,
        downgradeReason: `Resolved via custom clarification: "${customMatch.note}". Original wording preserved.`,
      });
      continue;
    }

    const rejectedMatch = item.quoteMatch.verified
      ? rejectedSideEntries.find((entry) => itemMatchesSide(item, entry.side))
      : undefined;

    const acceptedMatch =
      item.quoteMatch.verified &&
      acceptedSides.some((side) => itemMatchesSide(item, side));

    if (acceptedMatch && !rejectedMatch && wasOnlyContradictionDowngraded(item)) {
      nextConfirmed.push({
        ...item,
        status: 'Confirmed',
        requiresHumanReview: false,
        downgradeReason: undefined,
      });
      continue;
    }

    if (rejectedMatch) {
      nextUnclear.push({
        ...item,
        status: 'Unclear',
        requiresHumanReview: false,
        downgradeReason: `Superseded by user resolution (kept ${rejectedMatch.keptLabel}). Original constraint and quote preserved in audit history.`,
      });
      continue;
    }

    nextUnclear.push(item);
  }

  const nextMissing = checkMissingRequirements(
    nextConfirmed,
    baseAudit.detectedProjectType,
    baseAudit.selectedProjectType,
    baseAudit.originalMessage
  );

  const dependencySuggestions = baseAudit.dependencySuggestions ?? [];
  const nextReadiness = buildReadinessSummary(
    nextConfirmed,
    nextUnclear,
    nextMissing,
    baseAudit.vagueTerms,
    updatedGroups,
    dependencySuggestions
  );

  const clientContextConfirmed = nextConfirmed.find((i) => i.dimension === 'Client Context');
  const nextBrief = buildProjectBrief(
    nextConfirmed,
    nextUnclear,
    clientContextConfirmed?.statement ?? null,
    null
  );
  const nextChecklist = buildDeliverablesChecklist(nextConfirmed, nextUnclear, nextMissing);
  const nextQuestions = buildPrioritizedQuestions(nextUnclear, nextMissing);
  const nextHighlights = buildSourceHighlights(
    baseAudit.originalMessage,
    nextConfirmed,
    nextUnclear
  );

  return {
    ...baseAudit,
    confirmedItems: nextConfirmed,
    unclearItems: nextUnclear,
    missingItems: nextMissing,
    readiness: nextReadiness,
    brief: nextBrief,
    checklist: nextChecklist,
    questions: nextQuestions,
    highlights: nextHighlights,
    contradictionGroups: updatedGroups,
    dependencySuggestions,
  };
}
