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
  evidenceSource?: 'original_message' | 'client_reply';
  replyQuestionId?: string;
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

export type ContradictionCategory =
  | 'technical_architecture'
  | 'scope_pages'
  | 'timeline_feasibility'
  | 'budget_scope'
  | 'feature_policy'
  | 'cms_platform';

export type ContradictionSeverity = 'blocking' | 'advisory';

export type ContradictionResolutionStatus =
  | 'unresolved'
  | 'accepted_side_a'
  | 'accepted_side_b'
  | 'custom_clarified';

export interface ContradictionQuoteSpan {
  matchedText: string;
  startIndex: number;
  endIndex: number;
}

export interface ContradictionSide {
  label: string;
  quotes: string[];
  verifiedMatches: ContradictionQuoteSpan[];
  relatedItemIds: string[];
}

export interface ContradictionGroup {
  id: string;
  category: ContradictionCategory;
  severity: ContradictionSeverity;
  source: 'deterministic' | 'ai';
  isFeasibilityWarning: boolean;
  requiresHumanReview: boolean;
  title: string;
  explanation: string;
  clarificationQuestion: string;
  sideA: ContradictionSide;
  sideB: ContradictionSide;
  allVerifiedQuotes: string[];
  resolutionStatus: ContradictionResolutionStatus;
  resolutionNote?: string;
  resolvedAt?: string;
}

export interface ContradictionResolutionRecord {
  status: ContradictionResolutionStatus;
  customNote?: string;
  updatedAt: string;
}

export interface DependencySuggestion {
  id: string;
  triggerRequirement: string;
  triggerQuote: string;
  triggerItemId?: string;
  impliedCapability: string;
  category: string;
  rationale: string;
  status: 'Advisory' | 'Unclear';
  clarificationQuestion: string;
  requiresHumanReview: true;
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
  unresolvedContradictionCount?: number;
  resolvedContradictionCount?: number;
  advisoryDependencyCount?: number;
  blockingReasons?: string[];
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
  contradictionGroups?: ContradictionGroup[];
  dependencySuggestions?: DependencySuggestion[];
  clarificationChanges?: RequirementChangeDiff[];
}

export type ClarificationQuestionStatus =
  | 'open'
  | 'sent'
  | 'answered'
  | 'resolved'
  | 'skipped';

export interface ClarificationReplySubmission {
  questionId: string;
  replyText: string;
}

export interface ClarificationReplyRecord {
  id: string;
  questionId: string;
  questionText: string;
  questionTopic: string;
  replyText: string;
  recordedAt: string;
  editedAt?: string;
}

export interface ClarificationQuestionState {
  questionId: string;
  status: ClarificationQuestionStatus;
  sentAt?: string;
  skippedReason?: string;
  skippedAt?: string;
  replyDraft?: string;
  latestReply?: ClarificationReplyRecord;
  replyHistory: ClarificationReplyRecord[];
  reconciledAt?: string;
  affectedItemIds: string[];
}

export interface RequirementChangeDiff {
  id: string;
  questionId: string;
  questionTopic: string;
  previousRequirement: string | null;
  previousStatus: 'Confirmed' | 'Unclear' | 'Missing' | 'New';
  clientReply: string;
  updatedRequirement: string;
  newStatus: 'Confirmed' | 'Unclear' | 'Missing';
  evidenceSource: 'client_reply' | 'original_message' | 'unverified';
  verifiedQuote: string;
  explanation: string;
  requiresHumanReview: boolean;
  changeType:
    | 'confirmed_from_missing'
    | 'clarified_to_confirmed'
    | 'remained_unclear'
    | 'new_contradiction'
    | 'rejected_unverified';
  recordedAt: string;
}

export interface RawClarificationUpdateItem {
  question_id: string;
  dimension: RequirementDimension;
  statement: string;
  source_quote: string;
  evidence_source: 'client_reply' | 'original_message';
  evidence_explanation: string;
  answers_question_clearly: 'explicit' | 'vague_or_incomplete' | 'contradictory' | 'off_topic';
  proposed_status: 'Confirmed' | 'Unclear';
  requires_human_review: boolean;
  clarification_question?: string | null;
}

export interface RawClarificationExtraction {
  extracted_updates: RawClarificationUpdateItem[];
  contradictions_detected?: Array<{
    description: string;
    quotes: string[];
  }>;
}

export interface ClarificationReconciliationResult {
  reconciliationId: string;
  reconciledAt: string;
  baseAuditId: string;
  modelUsed: string;
  submittedQuestionIds: string[];
  updatedAudit: AuditResult;
  changes: RequirementChangeDiff[];
  updatedQuestionStatuses: Array<{
    questionId: string;
    status: ClarificationQuestionStatus;
    affectedItemIds: string[];
  }>;
  alerts: AuditAlert[];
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
    | 'AI_UNAVAILABLE'
    | 'AI_TIMEOUT'
    | 'AI_INVALID_JSON'
    | 'AI_UPSTREAM_ERROR'
    | 'INTERNAL_ERROR';
  retryAfterSeconds?: number;
  details?: string;
}

export type WorkspaceSaveState =
  | 'idle'
  | 'saving'
  | 'saved'
  | 'error'
  | 'memory_fallback';

export type StorageBackendMode = 'indexeddb' | 'memory';

export interface AuditRevision {
  id: string;
  workspaceId: string;
  versionNumber: number;
  createdAt: string;
  label: string;
  inputMessage: string;
  selectedProjectType: ProjectType;
  auditResult: AuditResult;
  contradictionResolutions?: Record<string, ContradictionResolutionRecord>;
  clarificationStates?: Record<string, ClarificationQuestionState>;
  clarificationChanges?: RequirementChangeDiff[];
}

export interface ProjectWorkspace {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  activeRevisionId: string | null;
  draftMessage: string;
  draftProjectType: ProjectType;
  auditResult: AuditResult | null;
  editedBrief: ProjectBriefData | null;
  editedChecklist: ChecklistItem[];
  editedQuestions: ClientQuestion[];
  contradictionResolutions?: Record<string, ContradictionResolutionRecord>;
  clarificationStates?: Record<string, ClarificationQuestionState>;
  clarificationChanges?: RequirementChangeDiff[];
}

export interface WorkspaceBackupPayload {
  schemaVersion: 1 | 2 | 3;
  app: 'BriefReady';
  exportedAt: string;
  activeWorkspaceId: string | null;
  workspaces: ProjectWorkspace[];
  revisions: AuditRevision[];
}
