import type { AuditRequirementItem, DependencySuggestion } from '@/types/audit';

interface DependencyRule {
  id: string;
  triggerRegex: RegExp;
  suppressionRegex?: RegExp;
  alreadyAddressedTokens?: RegExp;
  impliedCapability: string;
  category: string;
  rationale: string;
  clarificationQuestion: string;
}

const DEPENDENCY_RULES: DependencyRule[] = [
  {
    id: 'dep-authentication',
    triggerRegex:
      /\b(?:user accounts?|user profiles?|member portal|customer portal|user dashboard|saved favorites|saved order history|login|sign[- ]in|role-based access)\b/i,
    suppressionRegex: /\b(?:no login|no user login|guest[- ]only|without login|no authentication)\b/i,
    impliedCapability: 'Authentication flow, password recovery & session roles',
    category: 'Authentication & Security',
    rationale:
      'User accounts or personal dashboards typically require an authentication method (email/password, OAuth, or SSO), password recovery, and role permissions. Not yet confirmed in client wording.',
    clarificationQuestion:
      'Which sign-in method should user accounts support (email/password, Google/OAuth, magic links), and what user roles or password recovery flows are required?',
  },
  {
    id: 'dep-payment-ops',
    triggerRegex:
      /\b(?:payment integration|online payments?|checkout|stripe|paypal|razorpay|subscription billing|paid subscriptions?)\b/i,
    suppressionRegex: /\b(?:no payments?|without payments?|no online payments?|no checkout)\b/i,
    impliedCapability: 'Payment gateway credentials, webhook handling & refund/tax rules',
    category: 'Payments & Compliance',
    rationale:
      'Payment flows generally depend on merchant account keys, webhook verification for order status updates, currency/tax rules, and failed/refunded payment handling.',
    clarificationQuestion:
      'Which payment provider, supported currencies, tax rules, and refund/cancellation behaviors should apply at checkout?',
  },
  {
    id: 'dep-realtime-backend',
    triggerRegex:
      /\b(?:real-time collaboration|live chat|real-time multiplayer|multiplayer|real-time sync|live notifications?)\b/i,
    impliedCapability: 'Persistent backend, WebSocket/realtime transport & state sync',
    category: 'Realtime Infrastructure',
    rationale:
      'Real-time shared state or chat typically depends on a live backend channel (e.g., WebSockets or realtime database), presence state, and conflict handling.',
    clarificationQuestion:
      'How many concurrent users need real-time sync, and does live state or chat history need to be persisted on a backend server?',
  },
  {
    id: 'dep-cms-workflow',
    triggerRegex:
      /\b(?:admin dashboard|cms dashboard|blog management|self-service blog|manage products|inventory dashboard)\b/i,
    impliedCapability: 'Admin access control, publishing workflow & media validation',
    category: 'Admin & Content Operations',
    rationale:
      'Admin or content management capabilities imply admin authentication, role separation, draft/publish states, and upload/editing validation rules.',
    clarificationQuestion:
      'Who will access the admin or content tools, and what publish/approval steps or permissions are needed?',
  },
  {
    id: 'dep-media-storage',
    triggerRegex:
      /\b(?:file uploads?|image uploads?|video uploads?|user avatars?|upload documents?|media library)\b/i,
    impliedCapability: 'Cloud object storage, file-size limits & security validation',
    category: 'Storage & Media',
    rationale:
      'User-uploaded files require persistent storage buckets, allowed MIME types, file size caps, and access controls.',
    clarificationQuestion:
      'Where should uploaded files be stored, and what file formats and maximum file size limits should be enforced?',
  },
  {
    id: 'dep-notifications',
    triggerRegex:
      /\b(?:email notifications?|sms alerts?|booking reminders?|order confirmation emails?|otp verification)\b/i,
    suppressionRegex: /\b(?:no emails?|no sms|no notifications?)\b/i,
    impliedCapability: 'Transactional messaging provider & verified sender domain',
    category: 'Messaging & Deliverability',
    rationale:
      'Automated emails or SMS alerts depend on an external messaging service and DNS/sender verification before go-live.',
    clarificationQuestion:
      'Who provides the email/SMS delivery account and verified sender domain for automated notifications?',
  },
];

/**
 * Generates strictly advisory dependency suggestions grounded in verified client quotes.
 * Dependencies are NEVER marked as Confirmed — they require human review and client confirmation.
 */
export function detectAdvisoryDependencies(
  originalMessage: string,
  confirmedItems: AuditRequirementItem[],
  unclearItems: AuditRequirementItem[]
): DependencySuggestion[] {
  const verifiedItems = [...confirmedItems, ...unclearItems].filter(
    (item) => item.quoteMatch.verified && item.dimension !== 'Contradiction / Risk'
  );

  const suggestions: DependencySuggestion[] = [];

  for (const rule of DEPENDENCY_RULES) {
    if (rule.suppressionRegex && rule.suppressionRegex.test(originalMessage)) {
      continue;
    }

    const matchingItem = verifiedItems.find(
      (item) =>
        rule.triggerRegex.test(item.sourceQuote) || rule.triggerRegex.test(item.statement)
    );

    if (!matchingItem) {
      const textMatch = originalMessage.match(rule.triggerRegex);
      if (!textMatch || !textMatch[0]) continue;

      suggestions.push({
        id: rule.id,
        triggerRequirement: textMatch[0],
        triggerQuote: textMatch[0],
        impliedCapability: rule.impliedCapability,
        category: rule.category,
        rationale: rule.rationale,
        status: 'Advisory',
        clarificationQuestion: rule.clarificationQuestion,
        requiresHumanReview: true,
      });
      continue;
    }

    suggestions.push({
      id: rule.id,
      triggerRequirement: matchingItem.statement,
      triggerQuote: matchingItem.sourceQuote,
      triggerItemId: matchingItem.id,
      impliedCapability: rule.impliedCapability,
      category: rule.category,
      rationale: rule.rationale,
      status: matchingItem.status === 'Unclear' ? 'Unclear' : 'Advisory',
      clarificationQuestion: rule.clarificationQuestion,
      requiresHumanReview: true,
    });
  }

  return suggestions;
}
