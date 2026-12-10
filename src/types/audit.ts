export type RequirementStatus = 'Confirmed' | 'Unclear' | 'Missing';

export type ProjectType =
  | 'auto'
  | 'website'
  | 'ecommerce'
  | 'webapp'
  | 'mobile_app'
  | 'api_backend'
  | 'redesign';

export type ImpactArea =
  | 'Scope'
  | 'Cost Estimation'
  | 'Timeline'
  | 'Responsibilities'
  | 'Completion Criteria';

export type RequirementDimension =
  | 'Core Deliverable'
  | 'Client Context'
  | 'Features'
  | 'Visual Direction'
  | 'Scope & Pages'
  | 'Timeline'
  | 'Content & Assets'
  | 'Domain & Hosting'
  | 'Budget & Payment'
  | 'Technical Stack'
  | 'Acceptance Criteria'
  | 'Contradiction / Risk'
  | 'Other';

export type BriefFieldKey =
  | 'clientContext'
  | 'projectObjective'
  | 'confirmedDeliverables'
  | 'confirmedFeatures'
  | 'visualDirection'
  | 'projectScope'
  | 'timeline'
  | 'contentAndAssets'
  | 'domainAndHosting'
  | 'acceptanceCriteria';

export type QuoteMatchType =
  | 'exact'
  | 'normalized_whitespace'
  | 'unmatched'
  | 'not_applicable';

export interface QuoteMatchResult {
  verified: boolean;
  startIndex: number;
  endIndex: number;
  matchType: QuoteMatchType;
  matchedText: string;
}

export interface VagueTermDefinition {
  term: string;
  aliases?: string[];
  category:
    | 'Visual / Design'
    | 'Timeline / Urgency'
    | 'Scope / Complexity'
    | 'Quality / UX'
    | 'Budget / Effort';
  impactArea: ImpactArea;
  clarificationQuestion: string;
  explanation: string;
}

export interface VagueTermMatch {
  id: string;
  term: string;
  matchedText: string;
  category: VagueTermDefinition['category'];
  startIndex: number;
  endIndex: number;
  sourceQuote: string;
  impactArea: ImpactArea;
  clarificationQuestion: string;
  explanation: string;
}

export interface RawExtractedRequirement {
  dimension: RequirementDimension;
  statement: string;
  source_quote: string;
  evidence_explanation: string;
  proposed_status: 'Confirmed' | 'Unclear';
  requires_human_review: boolean;
  clarification_question?: string | null;
}

export interface RawGeminiExtraction {
  detected_project_type: Exclude<ProjectType, 'auto'>;
  client_context_summary?: string | null;
  project_objective_summary?: string | null;
  contradictions_detected?: Array<{
    description: string;
    quotes: string[];
  }>;
  items: RawExtractedRequirement[];
}

export interface AuditRequirementItem {
  id: string;
  dimension: RequirementDimension;
  statement: string;
  sourceQuote: string;
  quoteMatch: QuoteMatchResult;
  evidenceExplanation: string;
  aiProposedStatus: 'Confirmed' | 'Unclear';
  status: 'Confirmed' | 'Unclear';
  downgradeReason?: string;
  requiresHumanReview: boolean;
  vagueTermsMatched: VagueTermMatch[];
  clarificationQuestion?: string;
}

export interface MissingRequirementItem {
  id: string;
  dimension: string;
  reason: string;
  status: 'Missing';
  briefFieldKey: BriefFieldKey;
  impactArea: ImpactArea;
  priorityScore: number;
  clarificationQuestion: string;
  isProjectSpecific: boolean;
}

export interface AuditAlert {
  id: string;
  severity: 'warning' | 'info';
  code:
    | 'PROMPT_INJECTION_DETECTED'
    | 'CONTRADICTION_DETECTED'
    | 'QUOTE_VERIFICATION_DOWNGRADE'
    | 'SEMANTIC_DOWNGRADE';
  title: string;
  message: string;
  relatedQuotes?: string[];
}

export interface ReadinessSummary {
  confirmedCount: number;
  unclearCount: number;
  missingCount: number;
  vagueTermCount: number;
  totalEvaluated: number;
  readinessScore: number;
  readinessLabel: 'Not Ready to Quote' | 'Needs Clarification' | 'Mostly Clear';
  formulaExplanation: string;
  disclaimer: string;
}

export interface ProjectBriefData {
  clientContext: string;
  projectObjective: string;
  confirmedDeliverables: string;
  confirmedFeatures: string;
  visualDirection: string;
  projectScope: string;
  timeline: string;
  contentAndAssets: string;
  domainAndHosting: string;
  acceptanceCriteria: string;
}

export interface ChecklistItem {
  id: string;
  text: string;
  kind: 'confirmed_deliverable' | 'unresolved_decision' | 'custom';
  completed: boolean;
  sourceQuote?: string;
}

export interface ClientQuestion {
  id: string;
  priority: number;
  impactArea: ImpactArea;
  topic: string;
  question: string;
  reason: string;
  relatedQuote?: string;
}

export interface SourceHighlightSpan {
  id: string;
  startIndex: number;
  endIndex: number;
  text: string;
  status: 'Confirmed' | 'Unclear';
  linkedItemIds: string[];
  label: string;
}

export interface AuditResult {
  auditId: string;
  auditedAt: string;
  originalMessage: string;
  detectedProjectType: Exclude<ProjectType, 'auto'>;
  selectedProjectType: ProjectType;
  modelUsed: string;
  confirmedItems: AuditRequirementItem[];
  unclearItems: AuditRequirementItem[];
  missingItems: MissingRequirementItem[];
  vagueTerms: VagueTermMatch[];
  alerts: AuditAlert[];
  readiness: ReadinessSummary;
  brief: ProjectBriefData;
  checklist: ChecklistItem[];
  questions: ClientQuestion[];
  highlights: SourceHighlightSpan[];
}

export interface AuditRequestPayload {
  message: string;
  projectType?: ProjectType;
}

export interface AuditApiErrorResponse {
  error: string;
  code:
    | 'INVALID_INPUT'
    | 'MISSING_API_KEY'
    | 'MODEL_NOT_FREE_TIER_ALLOWED'
    | 'RATE_LIMITED'
    | 'FREE_QUOTA_EXHAUSTED'
    | 'AI_TIMEOUT'
    | 'AI_INVALID_JSON'
    | 'AI_UPSTREAM_ERROR'
    | 'INTERNAL_ERROR';
  details?: string;
}
