import type {
  AuditAlert,
  AuditRequirementItem,
  AuditResult,
  ChecklistItem,
  ClientQuestion,
  ContradictionGroup,
  DependencySuggestion,
  ImpactArea,
  MissingRequirementItem,
  ProjectBriefData,
  ProjectType,
  ReadinessSummary,
  SourceHighlightSpan,
  VagueTermMatch,
} from '@/types/audit';

const IMPACT_WEIGHT: Record<ImpactArea, number> = {
  Scope: 500,
  'Cost Estimation': 400,
  Timeline: 300,
  Responsibilities: 200,
  'Completion Criteria': 100,
};

function formatConfirmedField(
  items: AuditRequirementItem[],
  dimensions: AuditRequirementItem['dimension'][]
): string | null {
  const matched = items.filter((i) => dimensions.includes(i.dimension));
  if (matched.length === 0) return null;
  return matched.map((i) => i.statement).join('; ');
}

function isSupersededResolutionItem(item: AuditRequirementItem): boolean {
  return Boolean(item.downgradeReason && /^Superseded by user resolution/i.test(item.downgradeReason));
}

function isCustomClarifiedItem(item: AuditRequirementItem): boolean {
  return Boolean(item.downgradeReason && /^Resolved via custom clarification/i.test(item.downgradeReason));
}

function formatUnconfirmedField(
  unclearItems: AuditRequirementItem[],
  dimensions: AuditRequirementItem['dimension'][]
): string {
  const activeMatching = unclearItems.filter(
    (i) =>
      dimensions.includes(i.dimension) &&
      !isSupersededResolutionItem(i) &&
      i.quoteMatch.verified &&
      i.sourceQuote
  );
  const customClarified = activeMatching.find((i) => isCustomClarifiedItem(i));
  const relatedQuotes = activeMatching.map((i) => `"${i.sourceQuote}"`);
  const hasUnresolvedContradiction = activeMatching.some(
    (i) => i.downgradeReason && /Unresolved contradiction/i.test(i.downgradeReason)
  );

  const uniqueQuotes = Array.from(new Set(relatedQuotes));
  if (customClarified) {
    return `To be confirmed (${customClarified.downgradeReason})`;
  }
  if (uniqueQuotes.length > 0) {
    return hasUnresolvedContradiction
      ? `To be confirmed (unresolved conflict — client wrote: ${uniqueQuotes.join(', ')})`
      : `To be confirmed (client wrote: ${uniqueQuotes.join(', ')})`;
  }
  return 'To be confirmed';
}

export function buildProjectBrief(
  confirmedItems: AuditRequirementItem[],
  unclearItems: AuditRequirementItem[],
  clientContextSummary: string | null,
  projectObjectiveSummary: string | null
): ProjectBriefData {
  const confirmedContext = formatConfirmedField(confirmedItems, ['Client Context']);
  const confirmedDeliverables = formatConfirmedField(confirmedItems, [
    'Core Deliverable',
    'Technical Stack',
  ]);
  const confirmedFeatures = formatConfirmedField(confirmedItems, ['Features']);
  const confirmedVisual = formatConfirmedField(confirmedItems, ['Visual Direction']);
  const confirmedScope = formatConfirmedField(confirmedItems, ['Scope & Pages']);
  const confirmedTimeline = formatConfirmedField(confirmedItems, ['Timeline']);
  const confirmedContent = formatConfirmedField(confirmedItems, ['Content & Assets']);
  const confirmedHosting = formatConfirmedField(confirmedItems, ['Domain & Hosting']);
  const confirmedAcceptance = formatConfirmedField(confirmedItems, ['Acceptance Criteria']);

  const hasContradiction = unclearItems.some(
    (i) =>
      !isSupersededResolutionItem(i) &&
      !isCustomClarifiedItem(i) &&
      (i.dimension === 'Contradiction / Risk' ||
        Boolean(i.downgradeReason && /Unresolved contradiction/i.test(i.downgradeReason)))
  );

  // Only populate objective if at least one Core Deliverable is confirmed.
  // When unresolved contradictions exist, never reuse a freeform summary that could blend conflicting claims.
  const hasCoreDeliverable = confirmedItems.some((i) => i.dimension === 'Core Deliverable');
  const objective = hasCoreDeliverable
    ? (!hasContradiction ? projectObjectiveSummary : null) ||
      formatConfirmedField(confirmedItems, ['Core Deliverable']) ||
      'To be confirmed'
    : formatUnconfirmedField(unclearItems, ['Core Deliverable']);

  return {
    clientContext:
      confirmedContext ||
      (confirmedContext && clientContextSummary ? clientContextSummary : 'To be confirmed'),
    projectObjective: objective,
    confirmedDeliverables:
      confirmedDeliverables ??
      formatUnconfirmedField(unclearItems, ['Core Deliverable', 'Technical Stack']),
    confirmedFeatures: confirmedFeatures ?? formatUnconfirmedField(unclearItems, ['Features']),
    visualDirection: confirmedVisual ?? formatUnconfirmedField(unclearItems, ['Visual Direction']),
    projectScope: confirmedScope ?? formatUnconfirmedField(unclearItems, ['Scope & Pages']),
    timeline: confirmedTimeline ?? formatUnconfirmedField(unclearItems, ['Timeline']),
    contentAndAssets:
      confirmedContent ?? formatUnconfirmedField(unclearItems, ['Content & Assets']),
    domainAndHosting:
      confirmedHosting ?? formatUnconfirmedField(unclearItems, ['Domain & Hosting']),
    acceptanceCriteria:
      confirmedAcceptance ?? formatUnconfirmedField(unclearItems, ['Acceptance Criteria']),
  };
}

export function buildDeliverablesChecklist(
  confirmedItems: AuditRequirementItem[],
  unclearItems: AuditRequirementItem[],
  missingItems: MissingRequirementItem[]
): ChecklistItem[] {
  const checklist: ChecklistItem[] = [];

  const deliverableItems = confirmedItems.filter((item) =>
    ['Core Deliverable', 'Features', 'Technical Stack', 'Scope & Pages'].includes(item.dimension)
  );

  deliverableItems.forEach((item, idx) => {
    checklist.push({
      id: `chk-confirmed-${idx + 1}`,
      text: `${item.statement} (Confirmed via "${item.sourceQuote}")`,
      kind: 'confirmed_deliverable',
      completed: false,
      sourceQuote: item.sourceQuote,
    });
  });

  unclearItems.forEach((item, idx) => {
    if (isSupersededResolutionItem(item)) return;
    const quoteSuffix =
      item.quoteMatch.verified && item.sourceQuote ? ` — client wrote "${item.sourceQuote}"` : '';
    checklist.push({
      id: `chk-unclear-${idx + 1}`,
      text: `[To be confirmed] Clarify ${item.dimension}: ${item.statement}${quoteSuffix}`,
      kind: 'unresolved_decision',
      completed: false,
      sourceQuote: item.quoteMatch.verified ? item.sourceQuote : undefined,
    });
  });

  missingItems.forEach((item, idx) => {
    checklist.push({
      id: `chk-missing-${idx + 1}`,
      text: `[To be confirmed] Confirm missing decision: ${item.dimension}`,
      kind: 'unresolved_decision',
      completed: false,
    });
  });

  return checklist;
}

export function buildPrioritizedQuestions(
  unclearItems: AuditRequirementItem[],
  missingItems: MissingRequirementItem[]
): ClientQuestion[] {
  interface CandidateQuestion {
    topic: string;
    impactArea: ImpactArea;
    rankScore: number;
    question: string;
    reason: string;
    relatedQuote?: string;
    dedupeKey: string;
  }

  const candidates: CandidateQuestion[] = [];

  for (const item of unclearItems) {
    if (isSupersededResolutionItem(item) || isCustomClarifiedItem(item)) {
      continue;
    }
    const firstVague = item.vagueTermsMatched[0];
    const impactArea: ImpactArea =
      firstVague?.impactArea ??
      (item.dimension === 'Timeline'
        ? 'Timeline'
        : item.dimension === 'Budget & Payment'
          ? 'Cost Estimation'
          : item.dimension === 'Acceptance Criteria'
            ? 'Completion Criteria'
            : item.dimension === 'Content & Assets' || item.dimension === 'Domain & Hosting'
              ? 'Responsibilities'
              : 'Scope');

    const questionText =
      item.clarificationQuestion ||
      firstVague?.clarificationQuestion ||
      `Could you clarify what you mean by "${item.sourceQuote || item.statement}"?`;

    const isContradiction =
      item.dimension === 'Contradiction / Risk' ||
      Boolean(item.downgradeReason && /contradiction/i.test(item.downgradeReason));

    const dedupeKey =
      item.dimension === 'Timeline'
        ? 'topic:timeline'
        : item.dimension === 'Visual Direction'
          ? `topic:visual:${firstVague?.term ?? item.id}`
          : item.dimension === 'Contradiction / Risk'
            ? `topic:contradiction:${item.id}`
            : `unclear:${item.dimension}:${firstVague?.term ?? item.id}`;

    candidates.push({
      topic: isContradiction ? 'Contradiction / Risk' : item.dimension,
      impactArea,
      rankScore:
        IMPACT_WEIGHT[impactArea] +
        (item.dimension === 'Contradiction / Risk' ? 150 : isContradiction ? 140 : 60),
      question: questionText,
      reason: item.downgradeReason || item.evidenceExplanation,
      relatedQuote: item.quoteMatch.verified ? item.sourceQuote : undefined,
      dedupeKey,
    });
  }

  for (const missing of missingItems) {
    const dedupeKey =
      missing.id === 'missing-launch-date'
        ? 'topic:timeline'
        : `missing:${missing.id}`;

    const existingTimeline = candidates.find((c) => c.dedupeKey === dedupeKey);
    if (existingTimeline && dedupeKey === 'topic:timeline') {
      // Enrich the timeline question instead of duplicating it
      if (existingTimeline.relatedQuote) {
        existingTimeline.question = `You mentioned "${existingTimeline.relatedQuote}"—what specific launch date or target week are you aiming for?`;
      }
      existingTimeline.rankScore = Math.max(
        existingTimeline.rankScore,
        IMPACT_WEIGHT[missing.impactArea] + missing.priorityScore
      );
      continue;
    }

    candidates.push({
      topic: missing.dimension,
      impactArea: missing.impactArea,
      rankScore: IMPACT_WEIGHT[missing.impactArea] + missing.priorityScore,
      question: missing.clarificationQuestion,
      reason: missing.reason,
      dedupeKey,
    });
  }

  // Deduplicate identical question strings
  const seenQuestions = new Set<string>();
  const sorted = candidates
    .sort((a, b) => b.rankScore - a.rankScore)
    .filter((c) => {
      const normalized = c.question.toLowerCase().trim();
      if (seenQuestions.has(normalized)) return false;
      seenQuestions.add(normalized);
      return true;
    });

  const usedIds = new Set<string>();
  return sorted.map((c, idx) => {
    const normalizedKey = c.dedupeKey
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 64) || 'item';
    let stableId = `q-${normalizedKey}`;
    if (usedIds.has(stableId)) {
      let suffix = 2;
      while (usedIds.has(`${stableId}-${suffix}`)) {
        suffix += 1;
      }
      stableId = `${stableId}-${suffix}`;
    }
    usedIds.add(stableId);

    return {
      id: stableId,
      priority: idx + 1,
      impactArea: c.impactArea,
      topic: c.topic,
      question: c.question,
      reason: c.reason,
      relatedQuote: c.relatedQuote,
    };
  });
}

export function buildReadinessSummary(
  confirmedItems: AuditRequirementItem[],
  unclearItems: AuditRequirementItem[],
  missingItems: MissingRequirementItem[],
  vagueTerms: VagueTermMatch[],
  contradictionGroups: ContradictionGroup[] = [],
  dependencySuggestions: DependencySuggestion[] = []
): ReadinessSummary {
  const confirmedCount = confirmedItems.length;
  const unclearCount = unclearItems.length;
  const missingCount = missingItems.length;
  const totalEvaluated = confirmedCount + unclearCount + missingCount;

  const baseScore =
    totalEvaluated > 0 ? Math.round((confirmedCount / totalEvaluated) * 100) : 0;

  const unresolvedBlockingGroups = contradictionGroups.filter(
    (g) => g.resolutionStatus === 'unresolved' && g.severity === 'blocking'
  );
  const unresolvedAdvisoryGroups = contradictionGroups.filter(
    (g) => g.resolutionStatus === 'unresolved' && g.severity === 'advisory'
  );
  const resolvedContradictionCount = contradictionGroups.filter(
    (g) => g.resolutionStatus !== 'unresolved'
  ).length;
  const unresolvedContradictionCount =
    unresolvedBlockingGroups.length + unresolvedAdvisoryGroups.length;

  const conflictPenalty = Math.min(
    40,
    unresolvedBlockingGroups.length * 12 + unresolvedAdvisoryGroups.length * 4
  );
  const readinessScore = Math.max(0, baseScore - conflictPenalty);

  let readinessLabel: ReadinessSummary['readinessLabel'] = 'Not Ready to Quote';
  if (readinessScore >= 70 && unclearCount === 0 && unresolvedBlockingGroups.length === 0) {
    readinessLabel = 'Mostly Clear';
  } else if (readinessScore >= 40 && unresolvedBlockingGroups.length === 0) {
    readinessLabel = 'Needs Clarification';
  } else if (readinessScore >= 40) {
    readinessLabel = 'Needs Clarification';
  }

  const blockingReasons: string[] = [];
  for (const g of unresolvedBlockingGroups) {
    blockingReasons.push(`Unresolved blocking conflict (${g.category.replace('_', ' ')}): ${g.title}`);
  }
  for (const g of unresolvedAdvisoryGroups) {
    blockingReasons.push(`Human review needed (${g.category.replace('_', ' ')}): ${g.title}`);
  }
  if (missingCount > 0) {
    blockingReasons.push(`${missingCount} baseline decision(s) still missing`);
  }
  if (dependencySuggestions.length > 0) {
    blockingReasons.push(
      `${dependencySuggestions.length} advisory dependency suggestion(s) not counted as confirmed`
    );
  }

  const penaltyClause =
    conflictPenalty > 0
      ? `, minus ${conflictPenalty} pt penalty (${unresolvedBlockingGroups.length} blocking, ${unresolvedAdvisoryGroups.length} advisory unresolved conflict(s)) = ${readinessScore}%`
      : '';

  return {
    confirmedCount,
    unclearCount,
    missingCount,
    vagueTermCount: vagueTerms.length,
    totalEvaluated,
    readinessScore,
    readinessLabel,
    unresolvedContradictionCount,
    resolvedContradictionCount,
    advisoryDependencyCount: dependencySuggestions.length,
    blockingReasons,
    formulaExplanation: `Calculated transparently as Confirmed (${confirmedCount}) ÷ Total Evaluated (${totalEvaluated}) = ${baseScore}%${penaltyClause}, where Total = Confirmed + Unclear + Missing. Advisory dependencies (${dependencySuggestions.length}) never count as Confirmed.`,
    disclaimer:
      'This score measures requirement clarity in the pasted message only. It is not a guarantee of project success, budget fit, or technical feasibility.',
  };
}

/**
 * Builds non-overlapping, verified-only source highlight spans.
 * If an Unclear span (e.g., "modern") sits inside a Confirmed span (e.g., "Build a modern website"),
 * splits the Confirmed span around the Unclear span so both remain clickable and visibly highlighted.
 */
export function buildSourceHighlights(
  originalMessage: string,
  confirmedItems: AuditRequirementItem[],
  unclearItems: AuditRequirementItem[]
): SourceHighlightSpan[] {
  interface RawSpan {
    start: number;
    end: number;
    status: 'Confirmed' | 'Unclear';
    itemId: string;
    label: string;
  }

  const verifiedSpans: RawSpan[] = [];

  for (const item of [...confirmedItems, ...unclearItems]) {
    if (!item.quoteMatch.verified || item.evidenceSource === 'client_reply') continue;
    if (item.quoteMatch.startIndex < 0 || item.quoteMatch.endIndex <= item.quoteMatch.startIndex) {
      continue;
    }
    verifiedSpans.push({
      start: item.quoteMatch.startIndex,
      end: item.quoteMatch.endIndex,
      status: item.status,
      itemId: item.id,
      label: `${item.status}: ${item.dimension}`,
    });
  }

  if (verifiedSpans.length === 0) return [];

  // Collect all boundary points
  const points = new Set<number>();
  for (const s of verifiedSpans) {
    points.add(s.start);
    points.add(s.end);
  }
  const sortedPoints = Array.from(points).sort((a, b) => a - b);

  const atomicSpans: SourceHighlightSpan[] = [];

  for (let i = 0; i < sortedPoints.length - 1; i++) {
    const start = sortedPoints[i];
    const end = sortedPoints[i + 1];
    if (start >= end) continue;

    const covering = verifiedSpans.filter((s) => s.start <= start && s.end >= end);
    if (covering.length === 0) continue;

    // Prioritize Unclear over Confirmed on shared sub-phrases (e.g. "modern" inside "Build a modern website")
    const hasUnclear = covering.some((c) => c.status === 'Unclear');
    const status: 'Confirmed' | 'Unclear' = hasUnclear ? 'Unclear' : 'Confirmed';
    const linkedItemIds = Array.from(new Set(covering.map((c) => c.itemId)));
    const labels = Array.from(new Set(covering.map((c) => c.label)));

    atomicSpans.push({
      id: `span-${start}-${end}`,
      startIndex: start,
      endIndex: end,
      text: originalMessage.slice(start, end),
      status,
      linkedItemIds,
      label: labels.join(' | '),
    });
  }

  return atomicSpans;
}

export function assembleAuditResult(params: {
  auditId: string;
  originalMessage: string;
  detectedProjectType: Exclude<ProjectType, 'auto'>;
  selectedProjectType: ProjectType;
  modelUsed: string;
  confirmedItems: AuditRequirementItem[];
  unclearItems: AuditRequirementItem[];
  missingItems: MissingRequirementItem[];
  vagueTerms: VagueTermMatch[];
  alerts: AuditAlert[];
  contradictionGroups?: ContradictionGroup[];
  dependencySuggestions?: DependencySuggestion[];
  clientContextSummary: string | null;
  projectObjectiveSummary: string | null;
}): AuditResult {
  const {
    auditId,
    originalMessage,
    detectedProjectType,
    selectedProjectType,
    modelUsed,
    confirmedItems,
    unclearItems,
    missingItems,
    vagueTerms,
    alerts,
    contradictionGroups = [],
    dependencySuggestions = [],
    clientContextSummary,
    projectObjectiveSummary,
  } = params;

  const readiness = buildReadinessSummary(
    confirmedItems,
    unclearItems,
    missingItems,
    vagueTerms,
    contradictionGroups,
    dependencySuggestions
  );
  const brief = buildProjectBrief(
    confirmedItems,
    unclearItems,
    clientContextSummary,
    projectObjectiveSummary
  );
  const checklist = buildDeliverablesChecklist(confirmedItems, unclearItems, missingItems);
  const questions = buildPrioritizedQuestions(unclearItems, missingItems);
  const highlights = buildSourceHighlights(originalMessage, confirmedItems, unclearItems);

  return {
    auditId,
    auditedAt: new Date().toISOString(),
    originalMessage,
    detectedProjectType,
    selectedProjectType,
    modelUsed,
    confirmedItems,
    unclearItems,
    missingItems,
    vagueTerms,
    alerts,
    readiness,
    brief,
    checklist,
    questions,
    highlights,
    contradictionGroups,
    dependencySuggestions,
  };
}
