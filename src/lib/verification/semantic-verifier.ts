import type {
  AuditAlert,
  AuditRequirementItem,
  RawExtractedRequirement,
  RawGeminiExtraction,
  VagueTermMatch,
} from '@/types/audit';
import { verifyVerbatimQuote } from './quote-verifier';
import { findVagueTermsInText, scanVagueTerms } from './vague-words';

const NUMBER_WORD_MAP: Record<string, string> = {
  zero: '0',
  one: '1',
  two: '2',
  three: '3',
  four: '4',
  five: '5',
  six: '6',
  seven: '7',
  eight: '8',
  nine: '9',
  ten: '10',
  eleven: '11',
  twelve: '12',
  fifteen: '15',
  twenty: '20',
  thirty: '30',
  forty: '40',
  fifty: '50',
  hundred: '100',
  thousand: '1000',
};

const MONTH_ALIASES: Record<string, string> = {
  january: 'jan',
  jan: 'jan',
  february: 'feb',
  feb: 'feb',
  march: 'mar',
  mar: 'mar',
  april: 'apr',
  apr: 'apr',
  may: 'may',
  june: 'jun',
  jun: 'jun',
  july: 'jul',
  jul: 'jul',
  august: 'aug',
  aug: 'aug',
  september: 'sep',
  sept: 'sep',
  sep: 'sep',
  october: 'oct',
  oct: 'oct',
  november: 'nov',
  nov: 'nov',
  december: 'dec',
  dec: 'dec',
};

const SPECIFIC_TECH_TOKENS = [
  'react native',
  'react',
  'next.js',
  'nextjs',
  'vue',
  'angular',
  'svelte',
  'wordpress',
  'shopify',
  'woocommerce',
  'webflow',
  'wix',
  'squarespace',
  'stripe',
  'paypal',
  'razorpay',
  'flutter',
  'swift',
  'kotlin',
  'node.js',
  'nodejs',
  'python',
  'django',
  'laravel',
  'php',
  'aws',
  'vercel',
  'netlify',
  'firebase',
  'supabase',
  'mongodb',
  'postgresql',
  'postgres',
  'mysql',
  'graphql',
  'figma',
  'ios',
  'android',
] as const;

function extractNormalizedNumericAndDateTokens(text: string): Set<string> {
  const tokens = new Set<string>();
  const lower = text.toLowerCase();

  // Digit tokens (including numbers inside 5-page, $500, 20th)
  const digitMatches = lower.match(/\d+(?:[.,]\d+)?/g) ?? [];
  for (const d of digitMatches) {
    tokens.add(d.replace(/,/g, ''));
  }

  // Number words
  const words = lower.match(/[a-z]+/g) ?? [];
  for (const w of words) {
    if (NUMBER_WORD_MAP[w]) {
      tokens.add(NUMBER_WORD_MAP[w]);
    }
    if (MONTH_ALIASES[w]) {
      tokens.add(MONTH_ALIASES[w]);
    }
  }

  return tokens;
}

function hasUnsupportedSpecifics(statement: string, sourceQuote: string): string | null {
  const statementTokens = extractNormalizedNumericAndDateTokens(statement);
  const quoteTokens = extractNormalizedNumericAndDateTokens(sourceQuote);

  for (const token of statementTokens) {
    if (!quoteTokens.has(token)) {
      return `Statement introduces a specific number or date ("${token}") that does not appear in the quoted source text.`;
    }
  }

  const lowerStatement = statement.toLowerCase();
  const lowerQuote = sourceQuote.toLowerCase();

  for (const tech of SPECIFIC_TECH_TOKENS) {
    const escaped = tech.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(`\\b${escaped}\\b`, 'i');
    if (regex.test(lowerStatement) && !regex.test(lowerQuote)) {
      return `Statement mentions specific technology/provider "${tech}" which is not present in the quoted source text.`;
    }
  }

  return null;
}

function hasConcreteTimelineDate(text: string): boolean {
  return (
    /\b\d{1,2}\s+(?:jan|january|feb|february|mar|march|apr|april|may|jun|june|jul|july|aug|august|sep|sept|september|oct|october|nov|november|dec|december)\b/i.test(
      text
    ) ||
    /\b(?:jan|january|feb|february|mar|march|apr|april|may|jun|june|jul|july|aug|august|sep|sept|september|oct|october|nov|november|dec|december)\s+\d{1,2}\b/i.test(
      text
    ) ||
    /\b\d{4}-\d{1,2}-\d{1,2}\b/.test(text) ||
    /\b\d{1,2}\/\d{1,2}(?:\/\d{2,4})?\b/.test(text) ||
    /\b\d+\s+(?:days?|weeks?|months?)\b/i.test(text)
  );
}

function hasConcreteDesignReference(text: string): boolean {
  return /#[0-9a-f]{3,8}\b|https?:\/\/|\bbrand\s+guidelines?\b|\bfigma\b/i.test(text);
}

function checkVagueSemanticDowngrade(
  raw: RawExtractedRequirement,
  matchedQuote: string,
  vagueInQuote: VagueTermMatch[],
  vagueInStatement: VagueTermMatch[]
): string | null {
  const combinedVague = [...vagueInQuote, ...vagueInStatement];

  if (raw.dimension === 'Visual Direction') {
    const hasVisualVague = combinedVague.some((v) => v.category === 'Visual / Design');
    if ((hasVisualVague || combinedVague.length > 0) && !hasConcreteDesignReference(matchedQuote)) {
      return `Visual direction relies on subjective wording (${combinedVague.map((v) => `"${v.matchedText}"`).join(', ')}) without concrete design specifications or references.`;
    }
  }

  if (raw.dimension === 'Timeline') {
    if (!hasConcreteTimelineDate(matchedQuote)) {
      return 'Timeline phrase does not state a concrete launch date or numeric duration.';
    }
  }

  if (raw.dimension === 'Budget & Payment') {
    const hasBudgetVague = combinedVague.some((v) => v.category === 'Budget / Effort');
    if (hasBudgetVague && !/\d/.test(matchedQuote)) {
      return 'Budget wording is subjective and does not include an actual numeric amount or range.';
    }
  }

  if (raw.dimension === 'Scope & Pages') {
    const hasScopeVague = combinedVague.some((v) => v.category === 'Scope / Complexity');
    if (hasScopeVague && !/\d/.test(matchedQuote)) {
      return 'Scope phrasing is open-ended or subjective without concrete page or module counts.';
    }
  }

  // If the requirement statement itself is purely a subjective quality claim (e.g., "User-friendly experience")
  if (
    raw.dimension !== 'Core Deliverable' &&
    raw.dimension !== 'Client Context' &&
    raw.dimension !== 'Technical Stack' &&
    raw.dimension !== 'Content & Assets' &&
    vagueInStatement.length > 0 &&
    raw.statement.split(/\s+/).length <= 5
  ) {
    return `Requirement relies directly on subjective term "${vagueInStatement[0].matchedText}" without measurable criteria.`;
  }

  return null;
}

export interface ContradictionRecord {
  description: string;
  quotes: string[];
  clarificationQuestion: string;
  source: 'ai' | 'deterministic';
}

interface MatchedSpan {
  text: string;
  startIndex: number;
  endIndex: number;
}

function findAllRegexMatches(text: string, pattern: RegExp): MatchedSpan[] {
  const flags = pattern.flags.includes('g') ? pattern.flags : `${pattern.flags}g`;
  const regex = new RegExp(pattern.source, flags);
  const matches: MatchedSpan[] = [];
  const seenSpans = new Set<string>();

  for (const match of text.matchAll(regex)) {
    const matched = match[0];
    const startIndex = match.index ?? -1;
    if (!matched || startIndex < 0) continue;
    const endIndex = startIndex + matched.length;
    const key = `${startIndex}:${endIndex}`;
    if (seenSpans.has(key)) continue;
    seenSpans.add(key);
    matches.push({ text: matched, startIndex, endIndex });
  }

  return matches;
}

function spansOverlap(
  a: { startIndex: number; endIndex: number },
  b: { startIndex: number; endIndex: number }
): boolean {
  return a.startIndex < b.endIndex && a.endIndex > b.startIndex;
}

function formatQuoteList(quotes: string[]): string {
  const unique = Array.from(new Set(quotes.map((q) => q.trim()).filter(Boolean)));
  return unique.map((q) => `"${q}"`).join(', ');
}

function excludeOverlappingMatches(
  candidates: MatchedSpan[],
  excluded: MatchedSpan[]
): MatchedSpan[] {
  return candidates.filter(
    (candidate) => !excluded.some((blocked) => spansOverlap(candidate, blocked))
  );
}

export function detectDeterministicContradictions(
  originalMessage: string
): ContradictionRecord[] {
  const results: ContradictionRecord[] = [];

  // 1. Static / no-backend constraints vs dynamic backend-dependent features
  const noBackendMatches = findAllRegexMatches(
    originalMessage,
    /\b(?:no backend|without (?:a |any )?backend|static only|static html(?:\/css)? only|just static pages?|purely static|frontend[- ]only|static(?:\s+one-page|\s+single-page|\s+html)?\s+(?:site|website)s?)\b/gi
  );
  const rawDynamicMatches = findAllRegexMatches(
    originalMessage,
    /\b(?:user login|login system|authentication|user accounts?|admin dashboard|dashboard|database|payment integration|checkout|full custom saas(?: platform)?|saas platform)\b/gi
  );
  const dynamicMatches = excludeOverlappingMatches(rawDynamicMatches, noBackendMatches);
  if (noBackendMatches.length > 0 && dynamicMatches.length > 0) {
    const sideA = Array.from(new Set(noBackendMatches.map((m) => m.text)));
    const sideB = Array.from(new Set(dynamicMatches.map((m) => m.text)));
    results.push({
      description: `Technical contradiction: ${formatQuoteList(sideA)} conflicts with ${formatQuoteList(sideB)}, which typically requires server-side or backend logic.`,
      quotes: [...sideA, ...sideB],
      clarificationQuestion: `You requested both ${formatQuoteList(sideA)} and ${formatQuoteList(sideB)}—should we build a static site without server-side features, or a dynamic application with a backend?`,
      source: 'deterministic',
    });
  }

  // 2. Single-page vs multi-page scope constraints
  const singlePageMatches = findAllRegexMatches(
    originalMessage,
    /\b(?:one[- ]page(?:r)?|single[- ]page|1[- ]page|only one page|just one page)\b/gi
  );
  const rawMultiPageMatches = findAllRegexMatches(
    originalMessage,
    /\b(?:(?:[2-9]\d*|two|three|four|five|six|seven|eight|nine|ten|multiple|several)\s+(?:(?:separate|different|distinct|additional|extra|individual|dedicated)\s+)?pages?|multi[- ]page)\b/gi
  );
  const multiPageMatches = excludeOverlappingMatches(rawMultiPageMatches, singlePageMatches);
  if (singlePageMatches.length > 0 && multiPageMatches.length > 0) {
    const sideA = Array.from(new Set(singlePageMatches.map((m) => m.text)));
    const sideB = Array.from(new Set(multiPageMatches.map((m) => m.text)));
    results.push({
      description: `Page count contradiction: message specifies both ${formatQuoteList(sideA)} and ${formatQuoteList(sideB)}.`,
      quotes: [...sideA, ...sideB],
      clarificationQuestion: `You mentioned both ${formatQuoteList(sideA)} and ${formatQuoteList(sideB)}—is the scope a single-page site or a multi-page build, and which exact pages are included?`,
      source: 'deterministic',
    });
  }

  // 3. Immediate turnaround vs large complex build
  const urgencyMatches = findAllRegexMatches(
    originalMessage,
    /\b(?:(?:live\s+)?by tomorrow|within 24 hours|overnight|this evening|same[- ]day|live today)\b/gi
  );
  const largeBuildMatches = excludeOverlappingMatches(
    findAllRegexMatches(
      originalMessage,
      /\b(?:full e-?commerce|marketplace|mobile app|custom crm|erp|multi-vendor|full custom saas(?: platform)?|saas platform)\b/gi
    ),
    urgencyMatches
  );
  if (urgencyMatches.length > 0 && largeBuildMatches.length > 0) {
    const sideA = Array.from(new Set(urgencyMatches.map((m) => m.text)));
    const sideB = Array.from(new Set(largeBuildMatches.map((m) => m.text)));
    results.push({
      description: `Scope-vs-timeline contradiction: ${formatQuoteList(sideA)} conflicts with delivering a ${formatQuoteList(sideB)}.`,
      quotes: [...sideA, ...sideB],
      clarificationQuestion: `You requested ${formatQuoteList(sideA)} alongside ${formatQuoteList(sideB)}—should we extend the target launch date or narrow Phase 1 to a smaller MVP scope?`,
      source: 'deterministic',
    });
  }

  // 4. Anti-CMS / custom-only vs specific hosted CMS platform
  const antiCmsMatches = findAllRegexMatches(
    originalMessage,
    /\b(?:no cms|without (?:a )?cms|no wordpress|pure html(?:\/css)? only|custom code only)\b/gi
  );
  const cmsMatches = excludeOverlappingMatches(
    findAllRegexMatches(originalMessage, /\b(?:wordpress|shopify|webflow|wix|squarespace)\b/gi),
    antiCmsMatches
  );
  if (antiCmsMatches.length > 0 && cmsMatches.length > 0) {
    const sideA = Array.from(new Set(antiCmsMatches.map((m) => m.text)));
    const sideB = Array.from(new Set(cmsMatches.map((m) => m.text)));
    results.push({
      description: `Platform contradiction: message states both ${formatQuoteList(sideA)} and ${formatQuoteList(sideB)}.`,
      quotes: [...sideA, ...sideB],
      clarificationQuestion: `You mentioned both ${formatQuoteList(sideA)} and ${formatQuoteList(sideB)}—which technical stack or platform should be used?`,
      source: 'deterministic',
    });
  }

  return results;
}

export interface VerificationPipelineOutput {
  confirmedItems: AuditRequirementItem[];
  unclearItems: AuditRequirementItem[];
  allVagueTerms: VagueTermMatch[];
  alerts: AuditAlert[];
  clientContextSummary: string | null;
  projectObjectiveSummary: string | null;
}

export function verifyExtractedRequirements(
  originalMessage: string,
  extraction: RawGeminiExtraction,
  initialAlerts: AuditAlert[] = []
): VerificationPipelineOutput {
  const allVagueTerms = scanVagueTerms(originalMessage);
  const alerts: AuditAlert[] = [...initialAlerts];
  const confirmedItems: AuditRequirementItem[] = [];
  const unclearItems: AuditRequirementItem[] = [];

  let quoteDowngradeCount = 0;
  let semanticDowngradeCount = 0;

  const seenFingerprints = new Set<string>();

  extraction.items.forEach((raw, index) => {
    const statement = raw.statement.trim();
    const fingerprint = `${raw.dimension}::${statement.toLowerCase()}`;
    if (!statement || seenFingerprints.has(fingerprint)) {
      return;
    }
    seenFingerprints.add(fingerprint);

    const quoteMatch = verifyVerbatimQuote(originalMessage, raw.source_quote);
    const vagueInQuote = quoteMatch.verified
      ? allVagueTerms.filter(
          (v) => v.startIndex >= quoteMatch.startIndex && v.endIndex <= quoteMatch.endIndex
        )
      : [];
    const vagueInStatement = findVagueTermsInText(statement);

    const combinedVagueMap = new Map<string, VagueTermMatch>();
    for (const v of [...vagueInQuote, ...vagueInStatement]) {
      combinedVagueMap.set(`${v.term}-${v.startIndex}`, v);
    }
    const vagueTermsMatched = Array.from(combinedVagueMap.values());

    let finalStatus: 'Confirmed' | 'Unclear' = raw.proposed_status;
    let downgradeReason: string | undefined;
    let requiresHumanReview = raw.requires_human_review;

    if (!quoteMatch.verified) {
      if (raw.proposed_status === 'Confirmed') {
        quoteDowngradeCount++;
      }
      finalStatus = 'Unclear';
      requiresHumanReview = true;
      downgradeReason =
        'Source quote could not be verified verbatim in the original message. Unverified claims cannot remain Confirmed.';
    } else if (!raw.evidence_explanation || raw.evidence_explanation.trim().length < 8) {
      if (raw.proposed_status === 'Confirmed') {
        semanticDowngradeCount++;
      }
      finalStatus = 'Unclear';
      requiresHumanReview = true;
      downgradeReason = 'Missing sufficient evidence explanation linking the quote to the requirement.';
    } else {
      const unsupportedReason = hasUnsupportedSpecifics(statement, quoteMatch.matchedText);
      if (unsupportedReason) {
        if (raw.proposed_status === 'Confirmed') {
          semanticDowngradeCount++;
        }
        finalStatus = 'Unclear';
        requiresHumanReview = true;
        downgradeReason = unsupportedReason;
      } else {
        const vagueReason = checkVagueSemanticDowngrade(
          raw,
          quoteMatch.matchedText,
          vagueInQuote,
          vagueInStatement
        );
        if (vagueReason) {
          if (raw.proposed_status === 'Confirmed') {
            semanticDowngradeCount++;
          }
          finalStatus = 'Unclear';
          requiresHumanReview = true;
          downgradeReason = vagueReason;
        }
      }
    }

    if (raw.dimension === 'Contradiction / Risk') {
      finalStatus = 'Unclear';
      requiresHumanReview = true;
    }

    const clarificationQuestion =
      raw.clarification_question?.trim() ||
      (finalStatus === 'Unclear' && vagueTermsMatched.length > 0
        ? vagueTermsMatched[0].clarificationQuestion
        : undefined);

    const item: AuditRequirementItem = {
      id: `req-${index + 1}`,
      dimension: raw.dimension,
      statement,
      sourceQuote: quoteMatch.verified ? quoteMatch.matchedText : raw.source_quote.trim(),
      quoteMatch,
      evidenceExplanation: raw.evidence_explanation.trim(),
      aiProposedStatus: raw.proposed_status,
      status: finalStatus,
      downgradeReason,
      requiresHumanReview: finalStatus === 'Unclear' ? true : requiresHumanReview,
      vagueTermsMatched,
      clarificationQuestion,
    };

    if (finalStatus === 'Confirmed') {
      confirmedItems.push(item);
    } else {
      unclearItems.push(item);
    }
  });

  // Ensure every deterministic vague term in the message is represented under unclearItems
  // if the AI missed flagging it explicitly.
  for (const vague of allVagueTerms) {
    const alreadyCovered = unclearItems.some(
      (item) =>
        item.quoteMatch.verified &&
        vague.startIndex >= item.quoteMatch.startIndex &&
        vague.endIndex <= item.quoteMatch.endIndex &&
        item.vagueTermsMatched.some((m) => m.term === vague.term)
    );

    if (!alreadyCovered) {
      unclearItems.push({
        id: `req-vague-${vague.id}`,
        dimension:
          vague.category === 'Visual / Design'
            ? 'Visual Direction'
            : vague.category === 'Timeline / Urgency'
              ? 'Timeline'
              : vague.category === 'Budget / Effort'
                ? 'Budget & Payment'
                : 'Scope & Pages',
        statement: `Subjective/vague phrasing: "${vague.matchedText}"`,
        sourceQuote: vague.matchedText,
        quoteMatch: {
          verified: true,
          startIndex: vague.startIndex,
          endIndex: vague.endIndex,
          matchType: 'exact',
          matchedText: vague.matchedText,
        },
        evidenceExplanation: vague.explanation,
        aiProposedStatus: 'Unclear',
        status: 'Unclear',
        requiresHumanReview: true,
        vagueTermsMatched: [vague],
        clarificationQuestion: vague.clarificationQuestion,
      });
    }
  }

  // Combine deterministic contradictions + verified AI contradictions
  const deterministicContradictions = detectDeterministicContradictions(originalMessage);
  const resolvedContradictions: Array<
    ContradictionRecord & {
      verifiedMatches: Array<{ matchedText: string; startIndex: number; endIndex: number }>;
    }
  > = deterministicContradictions.map((c) => {
    const verifiedMatches = c.quotes
      .map((q) => verifyVerbatimQuote(originalMessage, q))
      .filter((m) => m.verified)
      .map((m) => ({
        matchedText: m.matchedText,
        startIndex: m.startIndex,
        endIndex: m.endIndex,
      }));
    return {
      ...c,
      quotes: Array.from(new Set(verifiedMatches.map((m) => m.matchedText))),
      verifiedMatches,
    };
  });

  const aiContradictions = extraction.contradictions_detected ?? [];
  for (const aiConflict of aiContradictions) {
    const verifiedMatches = aiConflict.quotes
      .map((q) => verifyVerbatimQuote(originalMessage, q))
      .filter((m) => m.verified)
      .map((m) => ({
        matchedText: m.matchedText,
        startIndex: m.startIndex,
        endIndex: m.endIndex,
      }));

    if (verifiedMatches.length === 0) {
      continue;
    }

    // Avoid duplicating a conflict whose quotes are already covered by deterministic rules
    const existingMatching = resolvedContradictions.find(
      (existing) =>
        verifiedMatches.filter((vm) =>
          existing.verifiedMatches.some((em) => spansOverlap(vm, em))
        ).length >= Math.min(2, verifiedMatches.length)
    );

    if (existingMatching) {
      for (const vm of verifiedMatches) {
        if (!existingMatching.verifiedMatches.some((em) => spansOverlap(vm, em))) {
          existingMatching.verifiedMatches.push(vm);
          existingMatching.quotes.push(vm.matchedText);
        }
      }
      continue;
    }

    const verifiedQuotes = Array.from(new Set(verifiedMatches.map((m) => m.matchedText)));
    resolvedContradictions.push({
      description: aiConflict.description.trim(),
      quotes: verifiedQuotes,
      clarificationQuestion:
        verifiedQuotes.length >= 2
          ? `Your request contains conflicting constraints (${formatQuoteList(verifiedQuotes)})—which requirement should take priority?`
          : 'There appear to be conflicting constraints in your request—which constraint should take priority?',
      source: 'ai',
      verifiedMatches,
    });
  }

  let contradictionDowngradeCount = 0;

  if (resolvedContradictions.length > 0) {
    // Flag & downgrade BOTH sides of any verified contradiction without modifying original statement or sourceQuote
    const remainingConfirmed: AuditRequirementItem[] = [];

    for (const item of confirmedItems) {
      const matchingConflicts = item.quoteMatch.verified
        ? resolvedContradictions.filter((c) =>
            c.verifiedMatches.some((qm) => spansOverlap(item.quoteMatch, qm))
          )
        : [];

      if (matchingConflicts.length === 0) {
        remainingConfirmed.push(item);
        continue;
      }

      contradictionDowngradeCount++;
      const conflictSummary = matchingConflicts.map((c) => c.description).join(' ');
      unclearItems.push({
        ...item,
        status: 'Unclear',
        requiresHumanReview: true,
        downgradeReason: `Unresolved contradiction (${conflictSummary}) Preserved original requirement and quote under Unclear until client confirms priority.`,
        clarificationQuestion:
          item.clarificationQuestion || matchingConflicts[0].clarificationQuestion,
      });
    }

    confirmedItems.length = 0;
    confirmedItems.push(...remainingConfirmed);

    // Ensure items already in unclearItems that participate in a contradiction also carry the contradiction flag
    for (const item of unclearItems) {
      if (item.dimension === 'Contradiction / Risk' || !item.quoteMatch.verified) {
        continue;
      }
      const matchingConflicts = resolvedContradictions.filter((c) =>
        c.verifiedMatches.some((qm) => spansOverlap(item.quoteMatch, qm))
      );
      if (matchingConflicts.length === 0) {
        continue;
      }
      const conflictSummary = matchingConflicts.map((c) => c.description).join(' ');
      if (!item.downgradeReason || !/contradiction/i.test(item.downgradeReason)) {
        item.downgradeReason = item.downgradeReason
          ? `${item.downgradeReason} Also flagged in unresolved contradiction: ${conflictSummary}`
          : `Unresolved contradiction (${conflictSummary})`;
      }
      if (!item.clarificationQuestion) {
        item.clarificationQuestion = matchingConflicts[0].clarificationQuestion;
      }
    }

    const allVerifiedConflictQuotes = Array.from(
      new Set(resolvedContradictions.flatMap((c) => c.quotes))
    );

    const downgradeNote =
      contradictionDowngradeCount > 0
        ? ` (${contradictionDowngradeCount} conflicting item(s) downgraded from Confirmed to Unclear with original quotes preserved.)`
        : '';

    alerts.push({
      id: 'alert-contradictions',
      severity: 'warning',
      code: 'CONTRADICTION_DETECTED',
      title: 'Conflicting or contradictory requirements detected',
      message: `${resolvedContradictions.map((c) => c.description).join(' ')}${downgradeNote}`,
      relatedQuotes: allVerifiedConflictQuotes,
    });

    // Ensure each distinct contradiction has a clear Contradiction / Risk item and clarification question
    const existingContradictionItems = unclearItems.filter(
      (item) => item.dimension === 'Contradiction / Risk'
    );

    resolvedContradictions.forEach((conflict, cIdx) => {
      const alreadyRepresented = existingContradictionItems.some(
        (existing) =>
          existing.quoteMatch.verified &&
          conflict.verifiedMatches.some((qm) => spansOverlap(existing.quoteMatch, qm))
      );

      if (!alreadyRepresented) {
        const primaryQuote = conflict.quotes[0] ?? '';
        const qMatch = verifyVerbatimQuote(originalMessage, primaryQuote);
        unclearItems.push({
          id: `req-contradiction-${cIdx + 1}`,
          dimension: 'Contradiction / Risk',
          statement: conflict.description,
          sourceQuote: qMatch.verified ? qMatch.matchedText : primaryQuote,
          quoteMatch: qMatch,
          evidenceExplanation: `Detected conflicting constraints involving ${formatQuoteList(conflict.quotes)}. Neither side can be treated as confirmed until clarified.`,
          aiProposedStatus: 'Unclear',
          status: 'Unclear',
          downgradeReason:
            'Both conflicting constraints are preserved as unresolved until the client chooses a direction.',
          requiresHumanReview: true,
          vagueTermsMatched: [],
          clarificationQuestion: conflict.clarificationQuestion,
        });
      }

      // If AI missed extracting one of the conflicting phrases completely, preserve a flagged Unclear record for it too
      conflict.verifiedMatches.forEach((qm, qIdx) => {
        const spanCoveredInUnclear = unclearItems.some(
          (item) =>
            (item.dimension !== 'Contradiction / Risk' ||
              item.id.startsWith('req-contradiction-side-')) &&
            item.quoteMatch.verified &&
            spansOverlap(item.quoteMatch, qm)
        );
        if (!spanCoveredInUnclear) {
          unclearItems.push({
            id: `req-contradiction-side-${cIdx + 1}-${qIdx + 1}`,
            dimension: 'Contradiction / Risk',
            statement: `Conflicting client constraint: "${qm.matchedText}"`,
            sourceQuote: qm.matchedText,
            quoteMatch: {
              verified: true,
              startIndex: qm.startIndex,
              endIndex: qm.endIndex,
              matchType: 'exact',
              matchedText: qm.matchedText,
            },
            evidenceExplanation: conflict.description,
            aiProposedStatus: 'Unclear',
            status: 'Unclear',
            downgradeReason: `Part of unresolved contradiction (${conflict.description}).`,
            requiresHumanReview: true,
            vagueTermsMatched: [],
            clarificationQuestion: conflict.clarificationQuestion,
          });
        }
      });
    });
  }

  if (quoteDowngradeCount > 0) {
    alerts.push({
      id: 'alert-quote-downgrade',
      severity: 'info',
      code: 'QUOTE_VERIFICATION_DOWNGRADE',
      title: `${quoteDowngradeCount} item(s) blocked from Confirmed due to quote verification`,
      message:
        'Verbatim quote verification downgraded extracted item(s) whose source quotes did not match the original message.',
    });
  }

  if (semanticDowngradeCount > 0) {
    alerts.push({
      id: 'alert-semantic-downgrade',
      severity: 'info',
      code: 'SEMANTIC_DOWNGRADE',
      title: `${semanticDowngradeCount} item(s) downgraded by semantic evidence checks`,
      message:
        'Semantic verification downgraded item(s) that relied on vague wording or unstated counts, dates, or technologies.',
    });
  }

  // Validate summaries don't hallucinate counts/dates
  let clientContextSummary = extraction.client_context_summary?.trim() || null;
  if (clientContextSummary) {
    const contextCheck = hasUnsupportedSpecifics(clientContextSummary, originalMessage);
    if (contextCheck) {
      clientContextSummary = null;
    }
  }

  let projectObjectiveSummary = extraction.project_objective_summary?.trim() || null;
  if (projectObjectiveSummary) {
    const objectiveCheck = hasUnsupportedSpecifics(projectObjectiveSummary, originalMessage);
    if (objectiveCheck) {
      projectObjectiveSummary = null;
    }
  }

  return {
    confirmedItems,
    unclearItems,
    allVagueTerms,
    alerts,
    clientContextSummary,
    projectObjectiveSummary,
  };
}
