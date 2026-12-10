import type {
  AuditRequirementItem,
  BriefFieldKey,
  ImpactArea,
  MissingRequirementItem,
  ProjectType,
} from '@/types/audit';

interface BaselineAreaRule {
  id: string;
  dimension: string;
  briefFieldKey: BriefFieldKey;
  impactArea: ImpactArea;
  priorityScore: number;
  clarificationQuestion: string;
  isProjectSpecific: boolean;
  applicableTo?: Exclude<ProjectType, 'auto'>[];
  isCovered: (confirmed: AuditRequirementItem[], originalMessage: string) => boolean;
}

function hasConfirmedDimension(
  confirmed: AuditRequirementItem[],
  dimensions: AuditRequirementItem['dimension'][]
): boolean {
  return confirmed.some((item) => dimensions.includes(item.dimension));
}

function confirmedMentionsAny(confirmed: AuditRequirementItem[], pattern: RegExp): boolean {
  return confirmed.some(
    (item) => pattern.test(item.statement) || pattern.test(item.sourceQuote)
  );
}

const BASELINE_RULES: readonly BaselineAreaRule[] = [
  {
    id: 'missing-deliverables',
    dimension: 'Deliverables',
    briefFieldKey: 'confirmedDeliverables',
    impactArea: 'Scope',
    priorityScore: 100,
    clarificationQuestion:
      'What exact final deliverables do you expect (e.g., live website, source code, design files)?',
    isProjectSpecific: false,
    isCovered: (confirmed) => hasConfirmedDimension(confirmed, ['Core Deliverable']),
  },
  {
    id: 'missing-scope-pages',
    dimension: 'Page Count / Project Scope',
    briefFieldKey: 'projectScope',
    impactArea: 'Scope',
    priorityScore: 95,
    clarificationQuestion:
      'How many pages or core screens/modules are included in Phase 1, and what is out of scope?',
    isProjectSpecific: false,
    isCovered: (confirmed) =>
      hasConfirmedDimension(confirmed, ['Scope & Pages']) ||
      confirmedMentionsAny(confirmed, /\b(\d+|one|two|three|four|five|six|seven|eight|nine|ten)\s+(?:page|pages|screen|screens|endpoint|endpoints)\b/i),
  },
  {
    id: 'missing-features',
    dimension: 'Features',
    briefFieldKey: 'confirmedFeatures',
    impactArea: 'Scope',
    priorityScore: 92,
    clarificationQuestion:
      'Which specific features and user interactions must be built (e.g., forms, search, auth, integrations)?',
    isProjectSpecific: false,
    isCovered: (confirmed) => hasConfirmedDimension(confirmed, ['Features']),
  },
  {
    id: 'missing-launch-date',
    dimension: 'Launch Date / Timeline',
    briefFieldKey: 'timeline',
    impactArea: 'Timeline',
    priorityScore: 85,
    clarificationQuestion:
      'What specific launch date or milestone schedule are you targeting?',
    isProjectSpecific: false,
    isCovered: (confirmed) => hasConfirmedDimension(confirmed, ['Timeline']),
  },
  {
    id: 'missing-content-assets',
    dimension: 'Content & Assets',
    briefFieldKey: 'contentAndAssets',
    impactArea: 'Responsibilities',
    priorityScore: 78,
    clarificationQuestion:
      'Who will provide the written copy, product/project images, logo, and brand assets?',
    isProjectSpecific: false,
    isCovered: (confirmed) => hasConfirmedDimension(confirmed, ['Content & Assets']),
  },
  {
    id: 'missing-domain-hosting',
    dimension: 'Domain & Hosting',
    briefFieldKey: 'domainAndHosting',
    impactArea: 'Responsibilities',
    priorityScore: 72,
    clarificationQuestion:
      'Do you already own a domain and hosting account, or should we set up and manage deployment?',
    isProjectSpecific: false,
    isCovered: (confirmed) => hasConfirmedDimension(confirmed, ['Domain & Hosting']),
  },
  {
    id: 'missing-acceptance-criteria',
    dimension: 'Definition of Done / Acceptance Criteria',
    briefFieldKey: 'acceptanceCriteria',
    impactArea: 'Completion Criteria',
    priorityScore: 68,
    clarificationQuestion:
      'What concrete criteria (browser support, performance, testing, revision rounds, handoff) define the project as complete?',
    isProjectSpecific: false,
    isCovered: (confirmed) => hasConfirmedDimension(confirmed, ['Acceptance Criteria']),
  },
  // Project-type-specific checks (Feature 3D: "Add additional categories when relevant to the project type")
  {
    id: 'missing-ecommerce-product-count',
    dimension: 'Product Count / Catalog Size',
    briefFieldKey: 'projectScope',
    impactArea: 'Cost Estimation',
    priorityScore: 90,
    applicableTo: ['ecommerce'],
    clarificationQuestion:
      'Approximately how many products, variants, and categories will the store launch with?',
    isProjectSpecific: true,
    isCovered: (confirmed) =>
      confirmedMentionsAny(confirmed, /\b\d+\s*(?:products?|items?|skus?|categories)\b/i),
  },
  {
    id: 'missing-ecommerce-payment-provider',
    dimension: 'Payment Provider',
    briefFieldKey: 'confirmedFeatures',
    impactArea: 'Cost Estimation',
    priorityScore: 88,
    applicableTo: ['ecommerce'],
    clarificationQuestion:
      'Which specific payment gateway(s) do you want integrated (e.g., Stripe, Razorpay, PayPal), and in which currencies?',
    isProjectSpecific: true,
    isCovered: (confirmed) =>
      confirmedMentionsAny(confirmed, /\b(stripe|paypal|razorpay|square|paytm|cashfree|adyen)\b/i),
  },
  {
    id: 'missing-ecommerce-shipping-tax',
    dimension: 'Shipping & Tax Rules',
    briefFieldKey: 'confirmedFeatures',
    impactArea: 'Scope',
    priorityScore: 70,
    applicableTo: ['ecommerce'],
    clarificationQuestion:
      'Do you need automated shipping rate calculation, tax rules, or order notification emails?',
    isProjectSpecific: true,
    isCovered: (confirmed) =>
      confirmedMentionsAny(confirmed, /\b(shipping|tax|vat|gst|delivery zone)\b/i),
  },
  {
    id: 'missing-webapp-user-roles',
    dimension: 'User Roles & Authentication',
    briefFieldKey: 'confirmedFeatures',
    impactArea: 'Scope',
    priorityScore: 89,
    applicableTo: ['webapp', 'mobile_app'],
    clarificationQuestion:
      'What user roles (e.g., admin, standard user) and login methods (email, OAuth, SSO) are required?',
    isProjectSpecific: true,
    isCovered: (confirmed) =>
      confirmedMentionsAny(confirmed, /\b(login|auth|authentication|oauth|sso|roles?|admin)\b/i),
  },
  {
    id: 'missing-mobile-platforms',
    dimension: 'Target Platforms (iOS / Android)',
    briefFieldKey: 'projectScope',
    impactArea: 'Cost Estimation',
    priorityScore: 91,
    applicableTo: ['mobile_app'],
    clarificationQuestion:
      'Should the app target iOS, Android, or both, and do you have Apple/Google developer accounts for store submission?',
    isProjectSpecific: true,
    isCovered: (confirmed) => confirmedMentionsAny(confirmed, /\b(ios|android|app store|play store)\b/i),
  },
  {
    id: 'missing-api-auth-docs',
    dimension: 'API Authentication & Rate Limits',
    briefFieldKey: 'confirmedFeatures',
    impactArea: 'Completion Criteria',
    priorityScore: 86,
    applicableTo: ['api_backend'],
    clarificationQuestion:
      'What API authentication mechanism (API keys, JWT, OAuth), data format, and documentation (OpenAPI) are expected?',
    isProjectSpecific: true,
    isCovered: (confirmed) =>
      confirmedMentionsAny(confirmed, /\b(jwt|oauth|api key|openapi|swagger|rest|graphql|rate limit)\b/i),
  },
  {
    id: 'missing-redesign-existing-url',
    dimension: 'Existing Site & Migration Scope',
    briefFieldKey: 'clientContext',
    impactArea: 'Scope',
    priorityScore: 87,
    applicableTo: ['redesign'],
    clarificationQuestion:
      'What is the existing website URL/tech stack, and does existing content or SEO URL redirects need to be migrated?',
    isProjectSpecific: true,
    isCovered: (confirmed, originalMessage) =>
      confirmedMentionsAny(confirmed, /https?:\/\/|\bmigrat/i) ||
      /https?:\/\//i.test(originalMessage),
  },
];

export function checkMissingRequirements(
  confirmedItems: AuditRequirementItem[],
  detectedProjectType: Exclude<ProjectType, 'auto'>,
  selectedProjectType: ProjectType,
  originalMessage: string
): MissingRequirementItem[] {
  const effectiveProjectType: Exclude<ProjectType, 'auto'> =
    selectedProjectType !== 'auto' ? selectedProjectType : detectedProjectType;

  const missing: MissingRequirementItem[] = [];

  for (const rule of BASELINE_RULES) {
    if (rule.applicableTo && !rule.applicableTo.includes(effectiveProjectType)) {
      continue;
    }

    if (!rule.isCovered(confirmedItems, originalMessage)) {
      missing.push({
        id: rule.id,
        dimension: rule.dimension,
        reason: rule.isProjectSpecific
          ? `Important ${effectiveProjectType.replace('_', ' ')} decision not confirmed in the message.`
          : 'Not explicitly confirmed in the client message.',
        status: 'Missing',
        briefFieldKey: rule.briefFieldKey,
        impactArea: rule.impactArea,
        priorityScore: rule.priorityScore,
        clarificationQuestion: rule.clarificationQuestion,
        isProjectSpecific: rule.isProjectSpecific,
      });
    }
  }

  return missing.sort((a, b) => b.priorityScore - a.priorityScore);
}
