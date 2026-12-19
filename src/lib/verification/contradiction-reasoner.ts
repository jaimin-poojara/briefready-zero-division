import type {
  AuditRequirementItem,
  ContradictionCategory,
  ContradictionGroup,
  ContradictionQuoteSpan,
  ContradictionSeverity,
  RawGeminiExtraction,
} from '@/types/audit';
import { verifyVerbatimQuote } from './quote-verifier';

export interface MatchedSpan {
  text: string;
  startIndex: number;
  endIndex: number;
}

export interface DetectedContradictionCandidate {
  id: string;
  category: ContradictionCategory;
  severity: ContradictionSeverity;
  source: 'deterministic' | 'ai';
  isFeasibilityWarning: boolean;
  requiresHumanReview: boolean;
  title: string;
  description: string;
  clarificationQuestion: string;
  sideALabel: string;
  sideAQuotes: string[];
  sideAMatches: ContradictionQuoteSpan[];
  sideBLabel: string;
  sideBQuotes: string[];
  sideBMatches: ContradictionQuoteSpan[];
  quotes: string[];
  verifiedMatches: ContradictionQuoteSpan[];
}

export function findAllRegexMatches(text: string, pattern: RegExp): MatchedSpan[] {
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

export function spansOverlap(
  a: { startIndex: number; endIndex: number },
  b: { startIndex: number; endIndex: number }
): boolean {
  return a.startIndex < b.endIndex && a.endIndex > b.startIndex;
}

export function formatQuoteList(quotes: string[]): string {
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

function verifySpanSide(
  originalMessage: string,
  spans: MatchedSpan[]
): { quotes: string[]; verifiedMatches: ContradictionQuoteSpan[] } {
  const verifiedMatches: ContradictionQuoteSpan[] = [];
  const seenQuotes = new Set<string>();
  const quotes: string[] = [];

  for (const span of spans) {
    const qm = verifyVerbatimQuote(originalMessage, span.text);
    if (!qm.verified) continue;
    if (
      !verifiedMatches.some(
        (existing) =>
          existing.startIndex === qm.startIndex && existing.endIndex === qm.endIndex
      )
    ) {
      verifiedMatches.push({
        matchedText: qm.matchedText,
        startIndex: qm.startIndex,
        endIndex: qm.endIndex,
      });
    }
    if (!seenQuotes.has(qm.matchedText)) {
      seenQuotes.add(qm.matchedText);
      quotes.push(qm.matchedText);
    }
  }

  return { quotes, verifiedMatches };
}

function createStableSlug(input: string): string {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36);
}

function makeCandidate(
  originalMessage: string,
  params: {
    keySuffix: string;
    category: ContradictionCategory;
    severity: ContradictionSeverity;
    isFeasibilityWarning: boolean;
    requiresHumanReview: boolean;
    title: string;
    description: string;
    clarificationQuestion: string;
    sideALabel: string;
    sideASpans: MatchedSpan[];
    sideBLabel: string;
    sideBSpans: MatchedSpan[];
  }
): DetectedContradictionCandidate | null {
  const sideA = verifySpanSide(originalMessage, params.sideASpans);
  const sideB = verifySpanSide(originalMessage, params.sideBSpans);

  if (sideA.verifiedMatches.length === 0 || sideB.verifiedMatches.length === 0) {
    return null;
  }

  const allMatches = [...sideA.verifiedMatches, ...sideB.verifiedMatches];
  const allQuotes = Array.from(new Set([...sideA.quotes, ...sideB.quotes]));
  const slug = createStableSlug(
    `${params.category}:${params.keySuffix}:${allQuotes.join('|').toLowerCase()}`
  );

  return {
    id: `conflict-${params.category}-${slug}`,
    category: params.category,
    severity: params.severity,
    source: 'deterministic',
    isFeasibilityWarning: params.isFeasibilityWarning,
    requiresHumanReview: params.requiresHumanReview,
    title: params.title,
    description: params.description,
    clarificationQuestion: params.clarificationQuestion,
    sideALabel: params.sideALabel,
    sideAQuotes: sideA.quotes,
    sideAMatches: sideA.verifiedMatches,
    sideBLabel: params.sideBLabel,
    sideBQuotes: sideB.quotes,
    sideBMatches: sideB.verifiedMatches,
    quotes: allQuotes,
    verifiedMatches: allMatches,
  };
}

/**
 * Deterministic contradiction & feasibility reasoning across the six structured categories.
 * Every flagged conflict is anchored strictly in verbatim substrings of originalMessage.
 */
export function detectDeterministicContradictionCandidates(
  originalMessage: string
): DetectedContradictionCandidate[] {
  const results: DetectedContradictionCandidate[] = [];

  // 1. Technical architecture: Static / no-backend constraints vs dynamic backend features
  const noBackendMatches = findAllRegexMatches(
    originalMessage,
    /\b(?:no backend|without (?:a |any )?backend|static only|static html(?:\/css)? only|just static pages?|purely static|frontend[- ]only|static(?:\s+one-page|\s+single-page|\s+html)?\s+(?:site|website)s?)\b/gi
  );
  const dynamicMatches = excludeOverlappingMatches(
    findAllRegexMatches(
      originalMessage,
      /\b(?:user login|login system|authentication|user accounts?|admin dashboard|dashboard|database|payment integration|checkout|full custom saas(?: platform)?|saas platform|user registration|order history)\b/gi
    ),
    noBackendMatches
  );
  if (noBackendMatches.length > 0 && dynamicMatches.length > 0) {
    const sideA = Array.from(new Set(noBackendMatches.map((m) => m.text)));
    const sideB = Array.from(new Set(dynamicMatches.map((m) => m.text)));
    const candidate = makeCandidate(originalMessage, {
      keySuffix: 'static-vs-backend',
      category: 'technical_architecture',
      severity: 'blocking',
      isFeasibilityWarning: false,
      requiresHumanReview: true,
      title: 'Static / No-Backend Constraint vs Dynamic Features',
      description: `Technical contradiction: ${formatQuoteList(sideA)} conflicts with ${formatQuoteList(sideB)}, which typically requires server-side or backend logic.`,
      clarificationQuestion: `You requested both ${formatQuoteList(sideA)} and ${formatQuoteList(sideB)}—should we build a static site without server-side features, or a dynamic application with a backend?`,
      sideALabel: 'Static / No-Backend Constraint',
      sideASpans: noBackendMatches,
      sideBLabel: 'Backend-Dependent Features',
      sideBSpans: dynamicMatches,
    });
    if (candidate) results.push(candidate);
  }

  // 2. Technical architecture: Fully offline operation vs online APIs / real-time services
  const offlineMatches = findAllRegexMatches(
    originalMessage,
    /\b(?:100%\s*offline|fully offline|offline[- ]only|without internet(?: access)?|no internet(?: access)?|zero internet(?: access)?|air[- ]gapped)\b/gi
  );
  const onlineApiMatches = excludeOverlappingMatches(
    findAllRegexMatches(
      originalMessage,
      /\b(?:real-time multiplayer(?: team chat)?|live chat|real-time sync|real-time collaboration|cloud sync|payment integration|online payments?|stripe|paypal|razorpay|google maps|oauth|third-party apis?|external apis?|webhook(?:s)?|email notifications?)\b/gi
    ),
    offlineMatches
  );
  if (offlineMatches.length > 0 && onlineApiMatches.length > 0) {
    const sideA = Array.from(new Set(offlineMatches.map((m) => m.text)));
    const sideB = Array.from(new Set(onlineApiMatches.map((m) => m.text)));
    const candidate = makeCandidate(originalMessage, {
      keySuffix: 'offline-vs-online',
      category: 'technical_architecture',
      severity: 'blocking',
      isFeasibilityWarning: false,
      requiresHumanReview: true,
      title: 'Offline-Only Constraint vs Online / Real-Time Capabilities',
      description: `Architecture contradiction: ${formatQuoteList(sideA)} conflicts with ${formatQuoteList(sideB)}, which requires network connectivity or external online services.`,
      clarificationQuestion: `You specified ${formatQuoteList(sideA)} alongside ${formatQuoteList(sideB)}—should this operate strictly offline without network features, or allow online API/server connectivity?`,
      sideALabel: 'Offline-Only Requirement',
      sideASpans: offlineMatches,
      sideBLabel: 'Online / Network-Dependent Features',
      sideBSpans: onlineApiMatches,
    });
    if (candidate) results.push(candidate);
  }

  // 3. Technical architecture: No external/third-party APIs vs external API dependencies
  const noExternalApiMatches = findAllRegexMatches(
    originalMessage,
    /\b(?:no external apis?|no third-party apis?|without external apis?|without third-party (?:apis?|integrations?|services?)|zero third-party (?:apis?|services?)|no third-party dependencies)\b/gi
  );
  const thirdPartyApiMatches = excludeOverlappingMatches(
    findAllRegexMatches(
      originalMessage,
      /\b(?:stripe|paypal|razorpay|google maps|oauth|social login|twilio|sendgrid|mailgun|openai|gemini api|payment gateway|sms notifications?)\b/gi
    ),
    noExternalApiMatches
  );
  if (noExternalApiMatches.length > 0 && thirdPartyApiMatches.length > 0) {
    const sideA = Array.from(new Set(noExternalApiMatches.map((m) => m.text)));
    const sideB = Array.from(new Set(thirdPartyApiMatches.map((m) => m.text)));
    const candidate = makeCandidate(originalMessage, {
      keySuffix: 'no-api-vs-third-party',
      category: 'technical_architecture',
      severity: 'blocking',
      isFeasibilityWarning: false,
      requiresHumanReview: true,
      title: 'No External APIs vs Third-Party Integrations',
      description: `Architecture contradiction: ${formatQuoteList(sideA)} conflicts with requesting ${formatQuoteList(sideB)}, which relies on external third-party APIs.`,
      clarificationQuestion: `You stated ${formatQuoteList(sideA)} while requesting ${formatQuoteList(sideB)}—are approved third-party APIs permitted for those integrations, or should those integrations be removed?`,
      sideALabel: 'No External API Restriction',
      sideASpans: noExternalApiMatches,
      sideBLabel: 'Third-Party API Dependency',
      sideBSpans: thirdPartyApiMatches,
    });
    if (candidate) results.push(candidate);
  }

  // 4. Scope / pages: Single-page vs multi-page scope constraints
  const singlePageMatches = findAllRegexMatches(
    originalMessage,
    /\b(?:one[- ]page(?:r)?|single[- ]page|1[- ]page|only (?:one|1) page|just (?:one|1) page)\b/gi
  );
  const multiPageMatches = excludeOverlappingMatches(
    findAllRegexMatches(
      originalMessage,
      /\b(?:[2-9]\d*[- ]pages?|(?:[2-9]\d*|two|three|four|five|six|seven|eight|nine|ten|multiple|several)\s+(?:(?:separate|different|distinct|additional|extra|individual|dedicated)\s+)?pages?|multi[- ]page)\b/gi
    ),
    singlePageMatches
  );
  if (singlePageMatches.length > 0 && multiPageMatches.length > 0) {
    const sideA = Array.from(new Set(singlePageMatches.map((m) => m.text)));
    const sideB = Array.from(new Set(multiPageMatches.map((m) => m.text)));
    const candidate = makeCandidate(originalMessage, {
      keySuffix: 'single-vs-multi-page',
      category: 'scope_pages',
      severity: 'blocking',
      isFeasibilityWarning: false,
      requiresHumanReview: true,
      title: 'Single-Page Scope vs Multi-Page Scope',
      description: `Page count contradiction: message specifies both ${formatQuoteList(sideA)} and ${formatQuoteList(sideB)}.`,
      clarificationQuestion: `You mentioned both ${formatQuoteList(sideA)} and ${formatQuoteList(sideB)}—is the scope a single-page site or a multi-page build, and which exact pages are included?`,
      sideALabel: 'Single-Page Scope',
      sideASpans: singlePageMatches,
      sideBLabel: 'Multi-Page Scope',
      sideBSpans: multiPageMatches,
    });
    if (candidate) results.push(candidate);
  }

  // 5A. Timeline feasibility: Immediate turnaround (< 48h) vs large complex platform
  const immediateUrgencyMatches = findAllRegexMatches(
    originalMessage,
    /\b(?:(?:live\s+)?by tomorrow|within 24 hours|within 48 hours|overnight|this evening|same[- ]day|live today)\b/gi
  );
  const largeBuildMatches = excludeOverlappingMatches(
    findAllRegexMatches(
      originalMessage,
      /\b(?:full e-?commerce|e-?commerce (?:website|platform|store)|marketplace|mobile app|custom crm|erp|multi-vendor|full custom saas(?: platform)?|saas platform|booking platform)\b/gi
    ),
    immediateUrgencyMatches
  );
  if (immediateUrgencyMatches.length > 0 && largeBuildMatches.length > 0) {
    const sideA = Array.from(new Set(immediateUrgencyMatches.map((m) => m.text)));
    const sideB = Array.from(new Set(largeBuildMatches.map((m) => m.text)));
    const candidate = makeCandidate(originalMessage, {
      keySuffix: 'immediate-vs-large-build',
      category: 'timeline_feasibility',
      severity: 'blocking',
      isFeasibilityWarning: true,
      requiresHumanReview: true,
      title: 'Extreme Turnaround Timeline vs Complex Build Scope',
      description: `Scope-vs-timeline contradiction: ${formatQuoteList(sideA)} conflicts with delivering a ${formatQuoteList(sideB)}.`,
      clarificationQuestion: `You requested ${formatQuoteList(sideA)} alongside ${formatQuoteList(sideB)}—should we extend the target launch date or narrow Phase 1 to a smaller MVP scope?`,
      sideALabel: 'Immediate Launch Constraint',
      sideASpans: immediateUrgencyMatches,
      sideBLabel: 'Complex System Scope',
      sideBSpans: largeBuildMatches,
    });
    if (candidate) results.push(candidate);
  } else {
    // 5B. Advisory timeline feasibility: Compressed short numeric duration (2-5 days / this week) vs multi-module scope
    const compressedWindowMatches = findAllRegexMatches(
      originalMessage,
      /\b(?:in|within)\s+(?:[2-5]|two|three|four|five|a few)\s+days?\b|\b(?:this week|under a week)\b/gi
    );
    const complexFeatureScopeMatches = excludeOverlappingMatches(
      findAllRegexMatches(
        originalMessage,
        /\b(?:full e-?commerce|e-?commerce (?:website|platform|store)|marketplace|mobile app|ios and android|custom crm|erp|multi-vendor|saas platform|booking platform|admin dashboard|payment integration)\b/gi
      ),
      compressedWindowMatches
    );
    if (compressedWindowMatches.length > 0 && complexFeatureScopeMatches.length > 0) {
      const sideA = Array.from(new Set(compressedWindowMatches.map((m) => m.text)));
      const sideB = Array.from(new Set(complexFeatureScopeMatches.map((m) => m.text)));
      const candidate = makeCandidate(originalMessage, {
        keySuffix: 'compressed-timeline-vs-scope',
        category: 'timeline_feasibility',
        severity: 'advisory',
        isFeasibilityWarning: true,
        requiresHumanReview: true,
        title: 'Compressed Timeline Feasibility Warning',
        description: `Timeline feasibility warning: requested timeframe (${formatQuoteList(sideA)}) alongside ${formatQuoteList(sideB)} requires human review to confirm realistic phasing or MVP boundaries.`,
        clarificationQuestion: `With ${formatQuoteList(sideA)} requested for ${formatQuoteList(sideB)}, is this intended as a phased MVP launch or is the target timeline flexible?`,
        sideALabel: 'Compressed Timeframe',
        sideASpans: compressedWindowMatches,
        sideBLabel: 'Multi-Module Scope',
        sideBSpans: complexFeatureScopeMatches,
      });
      if (candidate) results.push(candidate);
    }
  }

  // 6. Budget vs scope: Explicitly constrained / fixed low budget vs broad multi-module scope
  const constrainedBudgetMatches = findAllRegexMatches(
    originalMessage,
    /\b(?:fixed\s+(?:minimal|low|tiny|small|shoestring|strict)?\s*budget(?:\s+of\s+(?:[$€£₹]\s*[\d,]+|rs\.?\s*[\d,]+))?|(?:under|below|max(?:imum)?)\s+(?:[$€£]\s*[1-4]?\d{2}\b|₹\s*(?:[1-9]\d{2,3}|1\d{4})\b|rs\.?\s*(?:[1-9]\d{2,3}|1\d{4})\b)|(?:budget\s+(?:is|of)\s+(?:[$€£]\s*[1-4]?\d{2}\b|₹\s*(?:[1-9]\d{2,3}|1\d{4})\b))|(?:minimal|shoestring|tiny|very\s+low)\s+budget)\b/gi
  );
  const broadScopeMatches = excludeOverlappingMatches(
    findAllRegexMatches(
      originalMessage,
      /\b(?:full e-?commerce|e-?commerce (?:website|platform|store)|marketplace|multi-vendor|mobile app|ios and android|saas platform|full custom saas|custom crm|erp|admin dashboard|payment integration|user accounts?|real-time (?:chat|sync|collaboration)|booking platform|multi-role)\b/gi
    ),
    constrainedBudgetMatches
  );
  if (constrainedBudgetMatches.length > 0 && broadScopeMatches.length > 0) {
    const sideA = Array.from(new Set(constrainedBudgetMatches.map((m) => m.text)));
    const sideB = Array.from(new Set(broadScopeMatches.map((m) => m.text)));
    const hasHeavyPlatform = broadScopeMatches.some((m) =>
      /marketplace|multi-vendor|saas|mobile app|ios and android|custom crm|erp/i.test(m.text)
    );
    const hasMultipleBroadModules = sideB.length >= 2;
    const isBlockingMismatch = hasHeavyPlatform || hasMultipleBroadModules;
    const candidate = makeCandidate(originalMessage, {
      keySuffix: 'budget-vs-scope',
      category: 'budget_scope',
      severity: isBlockingMismatch ? 'blocking' : 'advisory',
      isFeasibilityWarning: true,
      requiresHumanReview: true,
      title: 'Constrained Budget vs Broad Feature Scope',
      description: `${isBlockingMismatch ? 'Budget-vs-scope conflict' : 'Budget feasibility warning'}: client stated ${formatQuoteList(sideA)} alongside broad scope (${formatQuoteList(sideB)}); human review is required to confirm MVP prioritization or budget alignment.`,
      clarificationQuestion: `You noted ${formatQuoteList(sideA)} together with ${formatQuoteList(sideB)}—which core features must stay in Phase 1 to match the budget, or is the budget flexible for full scope?`,
      sideALabel: 'Stated Budget Constraint',
      sideASpans: constrainedBudgetMatches,
      sideBLabel: 'Requested Scope / Modules',
      sideBSpans: broadScopeMatches,
    });
    if (candidate) results.push(candidate);
  }

  // 7A. Feature policy: Guest-only / no-login vs authenticated account features
  const guestOnlyMatches = findAllRegexMatches(
    originalMessage,
    /\b(?:guest[- ]only|guests?\s+only|no login|no user login|without login|without (?:user )?accounts?|no (?:user )?accounts?|no authentication|without authentication|no signup|no sign-up|no registration|anonymous access only)\b/gi
  );
  const authFeatureMatches = excludeOverlappingMatches(
    findAllRegexMatches(
      originalMessage,
      /\b(?:user profiles?|saved favorites|saved wishlist|saved order history|order history|member dashboard|customer portal|personal accounts?|user accounts?|user dashboard|admin dashboard|role-based access|password reset|subscription portal|user login|sign[- ]in)\b/gi
    ),
    guestOnlyMatches
  );
  if (guestOnlyMatches.length > 0 && authFeatureMatches.length > 0) {
    const sideA = Array.from(new Set(guestOnlyMatches.map((m) => m.text)));
    const sideB = Array.from(new Set(authFeatureMatches.map((m) => m.text)));
    const candidate = makeCandidate(originalMessage, {
      keySuffix: 'guest-only-vs-auth',
      category: 'feature_policy',
      severity: 'blocking',
      isFeasibilityWarning: false,
      requiresHumanReview: true,
      title: 'Guest-Only Access Policy vs Authenticated Features',
      description: `Feature policy contradiction: ${formatQuoteList(sideA)} conflicts with ${formatQuoteList(sideB)}, which requires authenticated user identity.`,
      clarificationQuestion: `You asked for ${formatQuoteList(sideA)} while also requesting ${formatQuoteList(sideB)}—should accounts/authentication be enabled, or should account-dependent features be removed?`,
      sideALabel: 'Guest-Only / No-Auth Policy',
      sideASpans: guestOnlyMatches,
      sideBLabel: 'Account-Dependent Features',
      sideBSpans: authFeatureMatches,
    });
    if (candidate) results.push(candidate);
  }

  // 7B. Feature policy: Explicit prohibitions vs requested capabilities
  const explicitPolicyPairs: Array<{
    key: string;
    label: string;
    prohibitionRegex: RegExp;
    requestRegex: RegExp;
  }> = [
    {
      key: 'no-database-vs-persistence',
      label: 'No-Database Prohibition vs Persistent User Records',
      prohibitionRegex: /\b(?:no database|without (?:a )?database|no data storage|store no data)\b/gi,
      requestRegex: /\b(?:save customer records|store user data|order history|crm|user accounts?|inventory tracking|booking history)\b/gi,
    },
    {
      key: 'no-payments-vs-checkout',
      label: 'No-Payments Policy vs Checkout / Billing',
      prohibitionRegex: /\b(?:no payments?|without payments?|no online payments?|no billing|no checkout)\b/gi,
      requestRegex: /\b(?:stripe|paypal|razorpay|payment integration|online checkout|paid subscriptions?|shopping cart checkout)\b/gi,
    },
    {
      key: 'no-analytics-vs-tracking',
      label: 'No-Tracking Policy vs Analytics Integrations',
      prohibitionRegex: /\b(?:no analytics|no tracking|without tracking|no third-party cookies)\b/gi,
      requestRegex: /\b(?:google analytics|mixpanel|facebook pixel|meta pixel|conversion tracking|user behavior tracking)\b/gi,
    },
    {
      key: 'no-notifications-vs-alerts',
      label: 'No-Notifications Policy vs Email/SMS Alerts',
      prohibitionRegex: /\b(?:no emails?|no sms|no notifications?|without notifications?)\b/gi,
      requestRegex: /\b(?:email notifications?|sms alerts?|push notifications?|automated email reminders?|otp verification)\b/gi,
    },
  ];

  for (const policy of explicitPolicyPairs) {
    const sideASpans = findAllRegexMatches(originalMessage, policy.prohibitionRegex);
    const sideBSpans = excludeOverlappingMatches(
      findAllRegexMatches(originalMessage, policy.requestRegex),
      sideASpans
    );
    if (sideASpans.length > 0 && sideBSpans.length > 0) {
      const sideA = Array.from(new Set(sideASpans.map((m) => m.text)));
      const sideB = Array.from(new Set(sideBSpans.map((m) => m.text)));
      const candidate = makeCandidate(originalMessage, {
        keySuffix: policy.key,
        category: 'feature_policy',
        severity: 'blocking',
        isFeasibilityWarning: false,
        requiresHumanReview: true,
        title: policy.label,
        description: `Policy contradiction: ${formatQuoteList(sideA)} directly conflicts with ${formatQuoteList(sideB)}.`,
        clarificationQuestion: `Your message prohibits ${formatQuoteList(sideA)} yet requests ${formatQuoteList(sideB)}—which requirement reflects the intended policy?`,
        sideALabel: 'Prohibited Feature / Policy',
        sideASpans,
        sideBLabel: 'Conflicting Requested Feature',
        sideBSpans,
      });
      if (candidate) results.push(candidate);
    }
  }

  // 8. CMS / platform: Anti-CMS or custom-only vs specific hosted CMS or dynamic CMS editor
  const noWordPressMatches = findAllRegexMatches(
    originalMessage,
    /\b(?:no wordpress|without wordpress)\b/gi
  );
  const wordPressMatches = excludeOverlappingMatches(
    findAllRegexMatches(originalMessage, /\bwordpress\b/gi),
    noWordPressMatches
  );

  const antiCmsGeneralMatches = findAllRegexMatches(
    originalMessage,
    /\b(?:no cms|without (?:a )?cms|no content management system|pure html(?:\/css)? only|custom code only)\b/gi
  );
  const cmsPlatformMatches = excludeOverlappingMatches(
    findAllRegexMatches(
      originalMessage,
      /\b(?:wordpress|shopify|webflow|wix|squarespace|strapi|sanity|contentful|drupal)\b/gi
    ),
    [...antiCmsGeneralMatches, ...noWordPressMatches]
  );
  const dynamicCmsEditorMatches = excludeOverlappingMatches(
    findAllRegexMatches(
      originalMessage,
      /\b(?:cms dashboard|content management system|self-service blog editor|edit (?:all )?(?:site |page )?content themselves|non-technical (?:team|staff) (?:can )?(?:update|edit) (?:pages|content)|admin content editor|manage blog posts without developers)\b/gi
    ),
    [...antiCmsGeneralMatches, ...noWordPressMatches]
  );

  const combinedSideASpans = [...antiCmsGeneralMatches];
  const combinedSideBSpans: MatchedSpan[] = [];
  if (antiCmsGeneralMatches.length > 0) {
    combinedSideBSpans.push(...cmsPlatformMatches, ...dynamicCmsEditorMatches);
  }
  if (noWordPressMatches.length > 0 && wordPressMatches.length > 0) {
    combinedSideASpans.push(...noWordPressMatches);
    combinedSideBSpans.push(...wordPressMatches);
  }

  if (combinedSideASpans.length > 0 && combinedSideBSpans.length > 0) {
    const sideA = Array.from(new Set(combinedSideASpans.map((m) => m.text)));
    const sideB = Array.from(new Set(combinedSideBSpans.map((m) => m.text)));
    const candidate = makeCandidate(originalMessage, {
      keySuffix: 'cms-platform',
      category: 'cms_platform',
      severity: 'blocking',
      isFeasibilityWarning: false,
      requiresHumanReview: true,
      title: 'Anti-CMS / Platform Exclusion vs CMS Requirements',
      description: `Platform contradiction: message states both ${formatQuoteList(sideA)} and ${formatQuoteList(sideB)}.`,
      clarificationQuestion: `You mentioned both ${formatQuoteList(sideA)} and ${formatQuoteList(sideB)}—which technical stack or content management approach should be used?`,
      sideALabel: 'CMS / Platform Exclusion',
      sideASpans: combinedSideASpans,
      sideBLabel: 'CMS Platform or Editor Requirement',
      sideBSpans: combinedSideBSpans,
    });
    if (candidate) results.push(candidate);
  }

  return results;
}

function inferCategoryFromText(text: string): ContradictionCategory {
  const lower = text.toLowerCase();
  if (/\b(?:budget|price|cost|\$|₹|€|£|cheap|minimal budget|low budget)\b/.test(lower)) {
    return 'budget_scope';
  }
  if (/\b(?:one-page|single-page|multi-page|\d+\s+pages?|page count)\b/.test(lower)) {
    return 'scope_pages';
  }
  if (/\b(?:tomorrow|24 hours|days?|weeks?|deadline|launch date|timeline|overnight)\b/.test(lower)) {
    return 'timeline_feasibility';
  }
  if (/\b(?:cms|wordpress|shopify|webflow|wix|squarespace|content management)\b/.test(lower)) {
    return 'cms_platform';
  }
  if (/\b(?:guest|policy|prohibit|without login|no login|no tracking|no analytics|anonym)\b/.test(lower)) {
    return 'feature_policy';
  }
  return 'technical_architecture';
}

function formatCategoryTitle(category: ContradictionCategory): string {
  switch (category) {
    case 'technical_architecture':
      return 'Technical Architecture Conflict';
    case 'scope_pages':
      return 'Scope & Page Count Conflict';
    case 'timeline_feasibility':
      return 'Timeline & Feasibility Conflict';
    case 'budget_scope':
      return 'Budget vs Scope Conflict';
    case 'feature_policy':
      return 'Feature & Access Policy Conflict';
    case 'cms_platform':
      return 'CMS & Platform Conflict';
  }
}

export function mergeAndVerifyContradictions(
  originalMessage: string,
  extraction: RawGeminiExtraction
): DetectedContradictionCandidate[] {
  const candidates = detectDeterministicContradictionCandidates(originalMessage);
  const aiContradictions = extraction.contradictions_detected ?? [];

  for (const aiConflict of aiContradictions) {
    const verifiedMatches: ContradictionQuoteSpan[] = [];
    for (const rawQuote of aiConflict.quotes) {
      const m = verifyVerbatimQuote(originalMessage, rawQuote);
      if (
        m.verified &&
        !verifiedMatches.some(
          (vm) => vm.startIndex === m.startIndex && vm.endIndex === m.endIndex
        )
      ) {
        verifiedMatches.push({
          matchedText: m.matchedText,
          startIndex: m.startIndex,
          endIndex: m.endIndex,
        });
      }
    }

    if (verifiedMatches.length === 0) {
      continue;
    }

    const existingMatching = candidates.find(
      (existing) =>
        verifiedMatches.filter((vm) =>
          existing.verifiedMatches.some((em) => spansOverlap(vm, em))
        ).length >= Math.min(2, verifiedMatches.length)
    );

    if (existingMatching) {
      continue;
    }

    const category = inferCategoryFromText(
      `${aiConflict.description} ${verifiedMatches.map((m) => m.matchedText).join(' ')}`
    );
    const hasTwoDistinctSides = verifiedMatches.length >= 2;
    const sideAMatches = [verifiedMatches[0]];
    const sideBMatches = hasTwoDistinctSides ? verifiedMatches.slice(1) : [];
    const sideAQuotes = Array.from(new Set(sideAMatches.map((m) => m.matchedText)));
    const sideBQuotes = Array.from(new Set(sideBMatches.map((m) => m.matchedText)));
    const allQuotes = Array.from(new Set(verifiedMatches.map((m) => m.matchedText)));
    const slug = createStableSlug(
      `ai:${category}:${allQuotes.join('|').toLowerCase()}`
    );

    candidates.push({
      id: `conflict-${category}-ai-${slug}`,
      category,
      severity: hasTwoDistinctSides ? 'blocking' : 'advisory',
      source: 'ai',
      isFeasibilityWarning:
        category === 'timeline_feasibility' || category === 'budget_scope',
      requiresHumanReview: true,
      title: formatCategoryTitle(category),
      description: aiConflict.description.trim(),
      clarificationQuestion:
        allQuotes.length >= 2
          ? `Your request contains conflicting constraints (${formatQuoteList(allQuotes)})—which requirement should take priority?`
          : 'There appear to be conflicting constraints in your request—which constraint should take priority?',
      sideALabel: 'Conflicting Constraint A',
      sideAQuotes,
      sideAMatches,
      sideBLabel: hasTwoDistinctSides
        ? 'Conflicting Constraint B'
        : 'Counter-Constraint (Needs Human Review)',
      sideBQuotes,
      sideBMatches,
      quotes: allQuotes,
      verifiedMatches,
    });
  }

  return candidates;
}

export function buildContradictionGroups(
  candidates: DetectedContradictionCandidate[],
  allItems: AuditRequirementItem[]
): ContradictionGroup[] {
  return candidates.map((c) => {
    const findRelatedIds = (matches: ContradictionQuoteSpan[]) =>
      allItems
        .filter(
          (item) =>
            item.dimension !== 'Contradiction / Risk' &&
            item.quoteMatch.verified &&
            matches.some((m) => spansOverlap(item.quoteMatch, m))
        )
        .map((item) => item.id);

    return {
      id: c.id,
      category: c.category,
      severity: c.severity,
      source: c.source,
      isFeasibilityWarning: c.isFeasibilityWarning,
      requiresHumanReview: c.requiresHumanReview,
      title: c.title,
      explanation: c.description,
      clarificationQuestion: c.clarificationQuestion,
      sideA: {
        label: c.sideALabel,
        quotes: c.sideAQuotes,
        verifiedMatches: c.sideAMatches,
        relatedItemIds: findRelatedIds(c.sideAMatches),
      },
      sideB: {
        label: c.sideBLabel,
        quotes: c.sideBQuotes,
        verifiedMatches: c.sideBMatches,
        relatedItemIds: findRelatedIds(c.sideBMatches),
      },
      allVerifiedQuotes: c.quotes,
      resolutionStatus: 'unresolved',
    };
  });
}
