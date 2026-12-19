import crypto from 'node:crypto';
import { MAX_MESSAGE_LENGTH, detectPromptInjection, stripControlCharacters } from '@/lib/validation/input-validator';
import {
  buildDeliverablesChecklist,
  buildPrioritizedQuestions,
  buildProjectBrief,
  buildReadinessSummary,
  buildSourceHighlights,
} from '@/lib/verification/brief-builder';
import {
  buildContradictionGroups,
  detectDeterministicContradictionCandidates,
  formatQuoteList,
  type DetectedContradictionCandidate,
} from '@/lib/verification/contradiction-reasoner';
import { resolveAuditContradictions } from '@/lib/verification/contradiction-resolver';
import { detectAdvisoryDependencies } from '@/lib/verification/dependency-reasoner';
import { checkMissingRequirements } from '@/lib/verification/missing-checker';
import { verifyVerbatimQuote } from '@/lib/verification/quote-verifier';
import {
  checkVagueSemanticDowngrade,
  hasUnsupportedSpecifics,
} from '@/lib/verification/semantic-verifier';
import { findVagueTermsInText, scanVagueTerms } from '@/lib/verification/vague-words';
import type {
  AuditAlert,
  AuditRequirementItem,
  AuditResult,
  ClarificationQuestionStatus,
  ClarificationReconciliationResult,
  ClarificationReplySubmission,
  ClientQuestion,
  ContradictionGroup,
  ContradictionResolutionRecord,
  RawClarificationExtraction,
  RequirementChangeDiff,
} from '@/types/audit';
import {
  ClarifyAuditRequestSchema,
  MIN_CLARIFY_REPLY_LENGTH,
  type ClarifyAuditRequestPayload,
} from './clarification-schema';
import { extractClarificationsWithGemini } from './gemini-clarifier';

export type ClarificationExtractionProvider = (params: {
  baseAudit: AuditResult;
  targetQuestions: ClientQuestion[];
  sanitizedReplies: ClarificationReplySubmission[];
}) => Promise<{ extraction: RawClarificationExtraction; modelUsed: string }>;

export class InvalidClarificationInputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'InvalidClarificationInputError';
  }
}

const UNCERTAIN_REPLY_PATTERN =
  /\b(?:maybe|perhaps|probably|not sure|unsure|haven'?t decided|have not decided|will decide later|decide later|let'?s discuss later|tbd|to be decided|up to you|whatever works|anything is fine|approximately|approx\.?|roughly|tentative(?:ly)?|not finalized|pending decision)\b/i;

function checkNonCommittalUncertainty(replyText: string): string | null {
  const match = replyText.match(UNCERTAIN_REPLY_PATTERN);
  if (!match?.[0]) return null;
  return `Reply uses tentative or uncommitted phrasing ("${match[0]}") instead of confirming a final decision.`;
}

function validateAndSanitizeClarificationInput(rawBody: unknown): {
  payload: ClarifyAuditRequestPayload;
  sanitizedReplies: ClarificationReplySubmission[];
  targetQuestions: ClientQuestion[];
  securityAlerts: AuditAlert[];
} {
  const parsed = ClarifyAuditRequestSchema.safeParse(rawBody);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0];
    const loc = firstIssue?.path.join('.') || 'request';
    throw new InvalidClarificationInputError(
      `Invalid clarification request at "${loc}": ${firstIssue?.message ?? 'schema validation failed'}.`
    );
  }

  const payload = parsed.data;
  const questionById = new Map(payload.baseAudit.questions.map((q) => [q.id, q]));

  for (const qId of payload.selectedQuestionIds) {
    if (!questionById.has(qId)) {
      throw new InvalidClarificationInputError(
        `Invalid questionId "${qId}": question does not exist in the current audit.`
      );
    }
  }

  const sanitizedReplies: ClarificationReplySubmission[] = [];
  const seenReplyQuestionIds = new Set<string>();
  const securityAlerts: AuditAlert[] = [];

  for (const rawReply of payload.replies) {
    if (!questionById.has(rawReply.questionId)) {
      throw new InvalidClarificationInputError(
        `Invalid questionId "${rawReply.questionId}" in replies: question does not exist in the current audit.`
      );
    }
    if (seenReplyQuestionIds.has(rawReply.questionId)) {
      throw new InvalidClarificationInputError(
        `Duplicate reply entry for questionId "${rawReply.questionId}" in a single request.`
      );
    }
    seenReplyQuestionIds.add(rawReply.questionId);

    const normalized = rawReply.replyText.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
    const cleaned = stripControlCharacters(normalized).trim();

    if (cleaned.length === 0) {
      throw new InvalidClarificationInputError(
        `Client reply for question "${rawReply.questionId}" cannot be empty.`
      );
    }
    if (cleaned.length < MIN_CLARIFY_REPLY_LENGTH || !/[a-zA-Z0-9]/.test(cleaned)) {
      throw new InvalidClarificationInputError(
        `Client reply for question "${rawReply.questionId}" is too short. Provide at least ${MIN_CLARIFY_REPLY_LENGTH} meaningful characters.`
      );
    }
    if (cleaned.length > MAX_MESSAGE_LENGTH) {
      throw new InvalidClarificationInputError(
        `Client reply for question "${rawReply.questionId}" exceeds the ${MAX_MESSAGE_LENGTH.toLocaleString()}-character safety limit.`
      );
    }

    const alerts = detectPromptInjection(cleaned);
    for (const alert of alerts) {
      securityAlerts.push({
        ...alert,
        id: `alert-reply-injection-${rawReply.questionId}`,
        title: `Prompt-injection pattern detected in reply to "${questionById.get(rawReply.questionId)?.topic ?? rawReply.questionId}"`,
      });
    }

    sanitizedReplies.push({
      questionId: rawReply.questionId,
      replyText: cleaned,
    });
  }

  for (const selectedId of payload.selectedQuestionIds) {
    if (!seenReplyQuestionIds.has(selectedId)) {
      throw new InvalidClarificationInputError(
        `Selected question "${selectedId}" is missing a corresponding client reply.`
      );
    }
  }

  const targetQuestions = sanitizedReplies
    .map((r) => questionById.get(r.questionId))
    .filter((q): q is ClientQuestion => Boolean(q));

  return {
    payload,
    sanitizedReplies,
    targetQuestions,
    securityAlerts,
  };
}

function normalizeText(value: string): string {
  return value.trim().toLowerCase();
}

function quoteAppearsInList(quote: string, candidates: string[]): boolean {
  const nq = normalizeText(quote);
  if (!nq) return false;
  return candidates.some((c) => {
    const nc = normalizeText(c);
    return Boolean(nc) && (nc.includes(nq) || nq.includes(nc));
  });
}

function detectCrossSourceContradictions(
  combinedCorpus: string,
  originalMessage: string,
  replyTexts: string[],
  aiContradictions: Array<{ description: string; quotes: string[] }> = []
): DetectedContradictionCandidate[] {
  const candidates = detectDeterministicContradictionCandidates(combinedCorpus);
  const sourcesToCheck = [originalMessage, ...replyTexts];

  for (const aiConflict of aiContradictions) {
    const verifiedQuotes: string[] = [];
    for (const rawQuote of aiConflict.quotes) {
      for (const sourceText of sourcesToCheck) {
        const match = verifyVerbatimQuote(sourceText, rawQuote);
        if (match.verified && !verifiedQuotes.includes(match.matchedText)) {
          verifiedQuotes.push(match.matchedText);
          break;
        }
      }
    }

    if (verifiedQuotes.length === 0) continue;

    const alreadyCovered = candidates.some(
      (c) =>
        verifiedQuotes.filter((q) => quoteAppearsInList(q, c.quotes)).length >=
        Math.min(2, verifiedQuotes.length)
    );
    if (alreadyCovered) continue;

    const sideAQuotes = [verifiedQuotes[0]];
    const sideBQuotes = verifiedQuotes.length >= 2 ? verifiedQuotes.slice(1) : [];

    candidates.push({
      id: `conflict-reply-ai-${crypto
        .createHash('sha1')
        .update(verifiedQuotes.join('|').toLowerCase())
        .digest('hex')
        .slice(0, 8)}`,
      category: 'technical_architecture',
      severity: sideBQuotes.length > 0 ? 'blocking' : 'advisory',
      source: 'ai',
      isFeasibilityWarning: false,
      requiresHumanReview: true,
      title: 'Contradiction Introduced During Clarification',
      description: aiConflict.description.trim(),
      clarificationQuestion:
        verifiedQuotes.length >= 2
          ? `The client reply introduced conflicting constraints (${formatQuoteList(verifiedQuotes)})—which requirement should take priority?`
          : 'The client reply appears to conflict with an earlier constraint—could you confirm which direction applies?',
      sideALabel: 'Conflicting Constraint A',
      sideAQuotes,
      sideAMatches: sideAQuotes.map((q) => {
        const origMatch = verifyVerbatimQuote(originalMessage, q);
        return origMatch.verified
          ? {
              matchedText: origMatch.matchedText,
              startIndex: origMatch.startIndex,
              endIndex: origMatch.endIndex,
            }
          : { matchedText: q, startIndex: 0, endIndex: q.length };
      }),
      sideBLabel: sideBQuotes.length > 0 ? 'Conflicting Constraint B' : 'Review Required',
      sideBQuotes,
      sideBMatches: sideBQuotes.map((q) => {
        const origMatch = verifyVerbatimQuote(originalMessage, q);
        return origMatch.verified
          ? {
              matchedText: origMatch.matchedText,
              startIndex: origMatch.startIndex,
              endIndex: origMatch.endIndex,
            }
          : { matchedText: q, startIndex: 0, endIndex: q.length };
      }),
      quotes: verifiedQuotes,
      verifiedMatches: verifiedQuotes.map((q) => ({
        matchedText: q,
        startIndex: 0,
        endIndex: q.length,
      })),
    });
  }

  return candidates;
}

function findMatchingPriorUnclear(
  unclearItems: AuditRequirementItem[],
  question: ClientQuestion,
  dimension: AuditRequirementItem['dimension']
): AuditRequirementItem | undefined {
  if (question.relatedQuote) {
    const byQuote = unclearItems.find(
      (i) =>
        i.dimension !== 'Contradiction / Risk' &&
        i.quoteMatch.verified &&
        normalizeText(i.sourceQuote) === normalizeText(question.relatedQuote!)
    );
    if (byQuote) return byQuote;
  }

  return unclearItems.find(
    (i) =>
      i.dimension !== 'Contradiction / Risk' &&
      (i.dimension === dimension || i.dimension === question.topic) &&
      !(i.downgradeReason && /Superseded by user resolution/i.test(i.downgradeReason))
  );
}

/**
 * Reconciles explicit, vague, or contradictory client replies against an existing audit
 * using independent verbatim quote verification, semantic rules, and contradiction detection.
 */
export async function reconcileClientClarifications(
  rawBody: unknown,
  extractor: ClarificationExtractionProvider = extractClarificationsWithGemini
): Promise<ClarificationReconciliationResult> {
  const { payload, sanitizedReplies, targetQuestions, securityAlerts } =
    validateAndSanitizeClarificationInput(rawBody);

  const resolutions: Record<string, ContradictionResolutionRecord> =
    payload.contradictionResolutions ?? {};
  const workingAudit = resolveAuditContradictions(payload.baseAudit, resolutions);

  const { extraction, modelUsed } = await extractor({
    baseAudit: workingAudit,
    targetQuestions,
    sanitizedReplies,
  });

  const now = new Date().toISOString();
  const replyById = new Map(sanitizedReplies.map((r) => [r.questionId, r]));
  const questionById = new Map(targetQuestions.map((q) => [q.id, q]));

  // Build combined context spanning original request + previously confirmed reply items + new replies
  const priorReplyTexts = workingAudit.confirmedItems
    .filter((i) => i.evidenceSource === 'client_reply')
    .map((i) => i.sourceQuote);
  const newReplyTexts = sanitizedReplies.map((r) => r.replyText);
  const combinedCorpus = [
    workingAudit.originalMessage,
    ...priorReplyTexts,
    ...newReplyTexts,
  ].join('\n');

  const detectedCandidates = detectCrossSourceContradictions(
    combinedCorpus,
    workingAudit.originalMessage,
    [...priorReplyTexts, ...newReplyTexts],
    extraction.contradictions_detected ?? []
  );

  // Merge contradiction groups: preserve existing group resolutions unless a newly added reply quote conflicts
  const existingGroupsById = new Map(
    (workingAudit.contradictionGroups ?? []).map((g) => [g.id, g])
  );
  const existingConflictQuoteSets = (workingAudit.contradictionGroups ?? []).map((g) => g.allVerifiedQuotes);

  const updatedConfirmed: AuditRequirementItem[] = workingAudit.confirmedItems.map((i) => ({ ...i }));
  let updatedUnclear: AuditRequirementItem[] = workingAudit.unclearItems.map((i) => ({ ...i }));
  const newChanges: RequirementChangeDiff[] = [];
  const questionOutcomes = new Map<
    string,
    { hasResolvedItem: boolean; hasBlocker: boolean; affectedItemIds: string[] }
  >();
  for (const r of sanitizedReplies) {
    questionOutcomes.set(r.questionId, {
      hasResolvedItem: false,
      hasBlocker: false,
      affectedItemIds: [],
    });
  }

  const allNewConflictQuotes = Array.from(
    new Set(
      detectedCandidates
        .filter((c) => {
          const existingGroup = existingGroupsById.get(c.id);
          const involvesNewReply = c.quotes.some((q) =>
            quoteAppearsInList(q, newReplyTexts)
          );
          // Skip groups that user already resolved cleanly UNLESS a brand-new reply re-introduced the conflict
          if (existingGroup && existingGroup.resolutionStatus !== 'unresolved' && !involvesNewReply) {
            return false;
          }
          // Skip if it's purely the exact same old resolved group under another key
          if (
            !involvesNewReply &&
            existingConflictQuoteSets.some((prevSet) =>
              c.quotes.every((q) => quoteAppearsInList(q, prevSet))
            ) &&
            (workingAudit.contradictionGroups ?? []).some(
              (g) =>
                g.resolutionStatus !== 'unresolved' &&
                c.quotes.every((q) => quoteAppearsInList(q, g.allVerifiedQuotes))
            )
          ) {
            return false;
          }
          return true;
        })
        .flatMap((c) => c.quotes)
    )
  );

  let updateSeq = 0;
  const processedQuestionIds = new Set<string>();

  for (const rawUpdate of extraction.extracted_updates) {
    const reply = replyById.get(rawUpdate.question_id);
    const question = questionById.get(rawUpdate.question_id);
    if (!reply || !question) {
      continue;
    }

    processedQuestionIds.add(reply.questionId);
    updateSeq += 1;
    const outcome = questionOutcomes.get(reply.questionId)!;

    const sourceCorpus =
      rawUpdate.evidence_source === 'client_reply'
        ? reply.replyText
        : workingAudit.originalMessage;
    const quoteMatch = verifyVerbatimQuote(sourceCorpus, rawUpdate.source_quote);

    const priorUnclear = findMatchingPriorUnclear(
      updatedUnclear,
      question,
      rawUpdate.dimension
    );
    const matchingMissing = workingAudit.missingItems.find(
      (m) => m.dimension === question.topic || m.dimension === rawUpdate.dimension
    );
    const prevReq = priorUnclear?.statement ?? matchingMissing?.dimension ?? null;
    const prevStatus: RequirementChangeDiff['previousStatus'] = priorUnclear
      ? 'Unclear'
      : matchingMissing
        ? 'Missing'
        : 'New';

    // 1. Reject fabricated or unmatched quotes
    if (!quoteMatch.verified) {
      outcome.hasBlocker = true;
      newChanges.push({
        id: `chg-${Date.now()}-${updateSeq}`,
        questionId: reply.questionId,
        questionTopic: question.topic,
        previousRequirement: prevReq,
        previousStatus: prevStatus,
        clientReply: reply.replyText,
        updatedRequirement: rawUpdate.statement.trim(),
        newStatus: prevStatus === 'Missing' ? 'Missing' : 'Unclear',
        evidenceSource: 'unverified',
        verifiedQuote: '',
        explanation:
          'Extracted quote did not match verbatim in the client reply or original request; blocked from modifying requirements.',
        requiresHumanReview: true,
        changeType: 'rejected_unverified',
        recordedAt: now,
      });
      continue;
    }

    const statement = rawUpdate.statement.trim();
    const matchedQuote = quoteMatch.matchedText;
    const vagueInQuote = findVagueTermsInText(matchedQuote);
    const vagueInStatement = findVagueTermsInText(statement);
    const allReplyVague = scanVagueTerms(reply.replyText);

    const unsupportedReason = hasUnsupportedSpecifics(statement, matchedQuote);
    const uncertaintyReason = checkNonCommittalUncertainty(reply.replyText);
    const semanticVagueReason = checkVagueSemanticDowngrade(
      { dimension: rawUpdate.dimension, statement },
      matchedQuote,
      vagueInQuote,
      vagueInStatement
    );

    const matchingCandidates = detectedCandidates.filter((c) => {
      const existing = existingGroupsById.get(c.id);
      if (existing && existing.resolutionStatus !== 'unresolved') {
        const involvesNewReplyQuote = c.quotes.some((q) =>
          quoteAppearsInList(q, [reply.replyText])
        );
        if (!involvesNewReplyQuote) return false;
      }
      return (
        quoteAppearsInList(matchedQuote, c.quotes) ||
        quoteAppearsInList(reply.replyText, c.quotes)
      );
    });

    const isContradiction =
      rawUpdate.answers_question_clearly === 'contradictory' ||
      matchingCandidates.length > 0;

    let downgradeReason: string | undefined;
    if (isContradiction) {
      downgradeReason =
        matchingCandidates[0]?.description ??
        `Reply conflicts with an existing requirement or constraint ("${matchedQuote}").`;
    } else if (unsupportedReason) {
      downgradeReason = unsupportedReason;
    } else if (uncertaintyReason) {
      downgradeReason = uncertaintyReason;
    } else if (semanticVagueReason) {
      downgradeReason = semanticVagueReason;
    } else if (
      rawUpdate.answers_question_clearly === 'vague_or_incomplete' ||
      rawUpdate.answers_question_clearly === 'off_topic'
    ) {
      downgradeReason =
        rawUpdate.evidence_explanation.trim() ||
        'Client reply was incomplete or non-specific and still needs clarification.';
    } else if (rawUpdate.proposed_status !== 'Confirmed') {
      downgradeReason = rawUpdate.evidence_explanation.trim();
    } else if (allReplyVague.length > 0 && vagueInQuote.length > 0) {
      downgradeReason = `Reply relies on vague term "${vagueInQuote[0].matchedText}" without concrete acceptance detail.`;
    }

    const finalStatus: 'Confirmed' | 'Unclear' = downgradeReason ? 'Unclear' : 'Confirmed';
    const itemId = `req-reply-${reply.questionId}-${updateSeq}`;

    const updatedItem: AuditRequirementItem = {
      id: itemId,
      dimension: isContradiction ? 'Contradiction / Risk' : rawUpdate.dimension,
      statement,
      sourceQuote: matchedQuote,
      quoteMatch,
      evidenceExplanation:
        finalStatus === 'Confirmed'
          ? `[Verified from client reply to "${question.topic}"] ${rawUpdate.evidence_explanation.trim()}`
          : rawUpdate.evidence_explanation.trim(),
      aiProposedStatus: rawUpdate.proposed_status,
      status: finalStatus,
      downgradeReason,
      requiresHumanReview: finalStatus === 'Unclear' ? true : rawUpdate.requires_human_review,
      vagueTermsMatched: vagueInQuote.length > 0 ? vagueInQuote : allReplyVague,
      clarificationQuestion:
        rawUpdate.clarification_question?.trim() ||
        (finalStatus === 'Unclear' ? question.question : undefined),
      evidenceSource: rawUpdate.evidence_source,
      replyQuestionId: reply.questionId,
    };

    outcome.affectedItemIds.push(itemId);

    if (finalStatus === 'Confirmed') {
      outcome.hasResolvedItem = true;
      // Remove superseded reply item if user edited/re-submitted a reply for the same question
      for (let i = updatedConfirmed.length - 1; i >= 0; i--) {
        if (
          updatedConfirmed[i]?.replyQuestionId === reply.questionId &&
          updatedConfirmed[i]?.dimension === updatedItem.dimension
        ) {
          updatedConfirmed.splice(i, 1);
        }
      }
      updatedConfirmed.push(updatedItem);

      if (priorUnclear) {
        updatedUnclear = updatedUnclear.filter((u) => u.id !== priorUnclear.id);
      }

      newChanges.push({
        id: `chg-${Date.now()}-${updateSeq}`,
        questionId: reply.questionId,
        questionTopic: question.topic,
        previousRequirement: prevReq,
        previousStatus: prevStatus,
        clientReply: reply.replyText,
        updatedRequirement: statement,
        newStatus: 'Confirmed',
        evidenceSource: rawUpdate.evidence_source,
        verifiedQuote: matchedQuote,
        explanation: updatedItem.evidenceExplanation,
        requiresHumanReview: false,
        changeType: priorUnclear ? 'clarified_to_confirmed' : 'confirmed_from_missing',
        recordedAt: now,
      });
    } else {
      outcome.hasBlocker = true;
      updatedUnclear = updatedUnclear.filter(
        (u) => !(u.replyQuestionId === reply.questionId && u.dimension === updatedItem.dimension)
      );
      updatedUnclear.push(updatedItem);

      newChanges.push({
        id: `chg-${Date.now()}-${updateSeq}`,
        questionId: reply.questionId,
        questionTopic: question.topic,
        previousRequirement: prevReq,
        previousStatus: prevStatus,
        clientReply: reply.replyText,
        updatedRequirement: statement,
        newStatus: 'Unclear',
        evidenceSource: rawUpdate.evidence_source,
        verifiedQuote: matchedQuote,
        explanation: downgradeReason ?? updatedItem.evidenceExplanation,
        requiresHumanReview: true,
        changeType: isContradiction ? 'new_contradiction' : 'remained_unclear',
        recordedAt: now,
      });
    }
  }

  // Ensure every submitted reply produces a traceable comparison entry even if AI returned 0 updates for it
  for (const reply of sanitizedReplies) {
    if (processedQuestionIds.has(reply.questionId)) continue;
    const question = questionById.get(reply.questionId)!;
    const outcome = questionOutcomes.get(reply.questionId)!;
    outcome.hasBlocker = true;

    const matchingMissing = workingAudit.missingItems.find(
      (m) => m.dimension === question.topic
    );
    const priorUnclear = findMatchingPriorUnclear(
      updatedUnclear,
      question,
      'Other'
    );
    const prevStatus: RequirementChangeDiff['previousStatus'] = priorUnclear
      ? 'Unclear'
      : matchingMissing
        ? 'Missing'
        : 'New';

    newChanges.push({
      id: `chg-${Date.now()}-${++updateSeq}`,
      questionId: reply.questionId,
      questionTopic: question.topic,
      previousRequirement: priorUnclear?.statement ?? matchingMissing?.dimension ?? null,
      previousStatus: prevStatus,
      clientReply: reply.replyText,
      updatedRequirement: 'No explicit requirement could be verified from this reply.',
      newStatus: prevStatus === 'Missing' ? 'Missing' : 'Unclear',
      evidenceSource: 'client_reply',
      verifiedQuote: reply.replyText,
      explanation:
        'Client reply did not provide a clear, verifiable answer to confirm this requirement.',
      requiresHumanReview: true,
      changeType: 'remained_unclear',
      recordedAt: now,
    });
  }

  // Downgrade any existing Confirmed items that now conflict with new cross-source contradictions
  if (allNewConflictQuotes.length > 0) {
    for (let i = updatedConfirmed.length - 1; i >= 0; i--) {
      const item = updatedConfirmed[i];
      if (quoteAppearsInList(item.sourceQuote, allNewConflictQuotes)) {
        updatedConfirmed.splice(i, 1);
        updatedUnclear.push({
          ...item,
          status: 'Unclear',
          requiresHumanReview: true,
          downgradeReason: `New contradiction detected after client reply involving ${formatQuoteList(allNewConflictQuotes)}. Preserved original requirement as Unclear until resolved.`,
        });
      }
    }
  }

  // Recompute ContradictionGroups combining preserved existing groups & new reply conflicts
  const newlyBuiltGroups = buildContradictionGroups(detectedCandidates, [
    ...updatedConfirmed,
    ...updatedUnclear,
  ]);

  const mergedGroupsMap = new Map<string, ContradictionGroup>();
  for (const prevGroup of workingAudit.contradictionGroups ?? []) {
    mergedGroupsMap.set(prevGroup.id, prevGroup);
  }
  for (const group of newlyBuiltGroups) {
    const existing = mergedGroupsMap.get(group.id);
    const triggeredByNewReply = group.allVerifiedQuotes.some((q) =>
      quoteAppearsInList(q, newReplyTexts)
    );
    if (!existing) {
      mergedGroupsMap.set(group.id, group);
    } else if (existing.resolutionStatus === 'unresolved' || triggeredByNewReply) {
      mergedGroupsMap.set(group.id, group);
    }
  }
  const mergedContradictionGroups = Array.from(mergedGroupsMap.values());

  // Alerts
  const alerts: AuditAlert[] = [
    ...workingAudit.alerts.filter((a) => !a.id.startsWith('alert-reply-')),
    ...securityAlerts,
  ];
  if (
    allNewConflictQuotes.length > 0 &&
    !alerts.some((a) => a.code === 'CONTRADICTION_DETECTED')
  ) {
    alerts.push({
      id: 'alert-contradictions',
      severity: 'warning',
      code: 'CONTRADICTION_DETECTED',
      title: 'Conflicting or contradictory requirements detected',
      message: `Client clarification introduced conflicting requirements (${formatQuoteList(allNewConflictQuotes)}).`,
      relatedQuotes: allNewConflictQuotes,
    });
  }

  const missingItems = checkMissingRequirements(
    updatedConfirmed,
    workingAudit.detectedProjectType,
    workingAudit.selectedProjectType,
    combinedCorpus
  );

  const dependencySuggestions = detectAdvisoryDependencies(
    combinedCorpus,
    updatedConfirmed,
    updatedUnclear
  );

  const allVagueTerms = [
    ...workingAudit.vagueTerms,
    ...sanitizedReplies.flatMap((r) => scanVagueTerms(r.replyText)),
  ];

  const readiness = buildReadinessSummary(
    updatedConfirmed,
    updatedUnclear,
    missingItems,
    allVagueTerms,
    mergedContradictionGroups,
    dependencySuggestions
  );

  const clientContextItem = updatedConfirmed.find((i) => i.dimension === 'Client Context');
  const brief = buildProjectBrief(
    updatedConfirmed,
    updatedUnclear,
    clientContextItem?.statement ?? null,
    null
  );
  const checklist = buildDeliverablesChecklist(updatedConfirmed, updatedUnclear, missingItems);
  const rebuiltQuestions = buildPrioritizedQuestions(updatedUnclear, missingItems);

  const usedExistingQuestionIds = new Set<string>();
  const reservedAllIds = new Set(workingAudit.questions.map((q) => q.id));
  let followupSeq = 1;
  const questions: ClientQuestion[] = rebuiltQuestions.map((q, idx) => {
    const exactMatch = workingAudit.questions.find(
      (prev) =>
        !usedExistingQuestionIds.has(prev.id) &&
        (prev.question === q.question ||
          (prev.topic === q.topic && prev.impactArea === q.impactArea))
    );
    if (exactMatch) {
      usedExistingQuestionIds.add(exactMatch.id);
      return {
        ...q,
        id: exactMatch.id,
        priority: idx + 1,
      };
    }

    let nextId = `q-followup-${followupSeq++}`;
    while (reservedAllIds.has(nextId)) {
      nextId = `q-followup-${followupSeq++}`;
    }
    reservedAllIds.add(nextId);
    return {
      ...q,
      id: nextId,
      priority: idx + 1,
    };
  });

  const highlights = buildSourceHighlights(
    workingAudit.originalMessage,
    updatedConfirmed,
    updatedUnclear
  );

  const combinedChanges = [
    ...(workingAudit.clarificationChanges ?? []),
    ...newChanges,
  ];

  const updatedAudit: AuditResult = {
    auditId: crypto.randomUUID(),
    auditedAt: now,
    originalMessage: workingAudit.originalMessage,
    detectedProjectType: workingAudit.detectedProjectType,
    selectedProjectType: workingAudit.selectedProjectType,
    modelUsed,
    confirmedItems: updatedConfirmed,
    unclearItems: updatedUnclear,
    missingItems,
    vagueTerms: allVagueTerms,
    alerts,
    readiness,
    brief,
    checklist,
    questions,
    highlights,
    contradictionGroups: mergedContradictionGroups,
    dependencySuggestions,
    clarificationChanges: combinedChanges,
  };

  const updatedQuestionStatuses: Array<{
    questionId: string;
    status: ClarificationQuestionStatus;
    affectedItemIds: string[];
  }> = sanitizedReplies.map((r) => {
    const outcome = questionOutcomes.get(r.questionId)!;
    const status: ClarificationQuestionStatus =
      outcome.hasResolvedItem && !outcome.hasBlocker ? 'resolved' : 'answered';
    return {
      questionId: r.questionId,
      status,
      affectedItemIds: outcome.affectedItemIds,
    };
  });

  return {
    reconciliationId: crypto.randomUUID(),
    reconciledAt: now,
    baseAuditId: payload.baseAudit.auditId,
    modelUsed,
    submittedQuestionIds: sanitizedReplies.map((r) => r.questionId),
    updatedAudit,
    changes: newChanges,
    updatedQuestionStatuses,
    alerts: securityAlerts,
  };
}
