import { z } from 'zod';
import {
  PROJECT_TYPE_VALUES,
  REQUIREMENT_DIMENSIONS,
} from '@/lib/ai/extraction-schema';
import type {
  ProjectType,
  RequirementDimension,
  WorkspaceBackupPayload,
} from '@/types/audit';

export const WORKSPACE_BACKUP_MAX_BYTES = 2 * 1024 * 1024;
export const WORKSPACE_TITLE_MAX_LENGTH = 80;

const AllProjectTypeSchema = z.enum([
  'auto',
  ...PROJECT_TYPE_VALUES,
] as [ProjectType, ...ProjectType[]]);

const DetectedProjectTypeSchema = z.enum(PROJECT_TYPE_VALUES);

const ImpactAreaSchema = z.enum([
  'Scope',
  'Cost Estimation',
  'Timeline',
  'Responsibilities',
  'Completion Criteria',
]);

const BriefFieldKeySchema = z.enum([
  'clientContext',
  'projectObjective',
  'confirmedDeliverables',
  'confirmedFeatures',
  'visualDirection',
  'projectScope',
  'timeline',
  'contentAndAssets',
  'domainAndHosting',
  'acceptanceCriteria',
]);

const QuoteMatchResultSchema = z.object({
  verified: z.boolean(),
  startIndex: z.number().int(),
  endIndex: z.number().int(),
  matchType: z.enum(['exact', 'normalized_whitespace', 'unmatched', 'not_applicable']),
  matchedText: z.string(),
});

const VagueTermMatchSchema = z.object({
  id: z.string().min(1),
  term: z.string().min(1),
  matchedText: z.string().min(1),
  category: z.enum([
    'Visual / Design',
    'Timeline / Urgency',
    'Scope / Complexity',
    'Quality / UX',
    'Budget / Effort',
  ]),
  startIndex: z.number().int(),
  endIndex: z.number().int(),
  sourceQuote: z.string(),
  impactArea: ImpactAreaSchema,
  clarificationQuestion: z.string(),
  explanation: z.string(),
});

const AuditRequirementItemSchema = z.object({
  id: z.string().min(1),
  dimension: z.enum(REQUIREMENT_DIMENSIONS as [RequirementDimension, ...RequirementDimension[]]),
  statement: z.string().max(4000),
  sourceQuote: z.string().max(4000),
  quoteMatch: QuoteMatchResultSchema,
  evidenceExplanation: z.string().max(4000),
  aiProposedStatus: z.enum(['Confirmed', 'Unclear']),
  status: z.enum(['Confirmed', 'Unclear']),
  downgradeReason: z.string().max(4000).optional(),
  requiresHumanReview: z.boolean(),
  vagueTermsMatched: z.array(VagueTermMatchSchema).max(100),
  clarificationQuestion: z.string().max(1500).optional(),
  evidenceSource: z.enum(['original_message', 'client_reply']).optional(),
  replyQuestionId: z.string().max(120).optional(),
});

const MissingRequirementItemSchema = z.object({
  id: z.string().min(1),
  dimension: z.string().min(1).max(200),
  reason: z.string().max(1000),
  status: z.literal('Missing'),
  briefFieldKey: BriefFieldKeySchema,
  impactArea: ImpactAreaSchema,
  priorityScore: z.number(),
  clarificationQuestion: z.string().max(1000),
  isProjectSpecific: z.boolean(),
});

const AuditAlertSchema = z.object({
  id: z.string().min(1),
  severity: z.enum(['warning', 'info']),
  code: z.enum([
    'PROMPT_INJECTION_DETECTED',
    'CONTRADICTION_DETECTED',
    'QUOTE_VERIFICATION_DOWNGRADE',
    'SEMANTIC_DOWNGRADE',
  ]),
  title: z.string().max(300),
  message: z.string().max(2000),
  relatedQuotes: z.array(z.string().max(500)).max(50).optional(),
});

const ReadinessSummarySchema = z.object({
  confirmedCount: z.number().int().min(0),
  unclearCount: z.number().int().min(0),
  missingCount: z.number().int().min(0),
  vagueTermCount: z.number().int().min(0),
  totalEvaluated: z.number().int().min(0),
  readinessScore: z.number().min(0).max(100),
  readinessLabel: z.enum(['Not Ready to Quote', 'Needs Clarification', 'Mostly Clear']),
  formulaExplanation: z.string().max(700),
  disclaimer: z.string().max(500),
  unresolvedContradictionCount: z.number().int().min(0).optional(),
  resolvedContradictionCount: z.number().int().min(0).optional(),
  advisoryDependencyCount: z.number().int().min(0).optional(),
  blockingReasons: z.array(z.string().max(400)).max(30).optional(),
});

const ContradictionQuoteSpanSchema = z.object({
  matchedText: z.string().max(1000),
  startIndex: z.number().int().min(0),
  endIndex: z.number().int().min(0),
});

const ContradictionSideSchema = z.object({
  label: z.string().max(200),
  quotes: z.array(z.string().max(1000)).max(30),
  verifiedMatches: z.array(ContradictionQuoteSpanSchema).max(30),
  relatedItemIds: z.array(z.string().max(120)).max(30),
});

const ContradictionGroupSchema = z.object({
  id: z.string().min(1).max(160),
  category: z.enum([
    'technical_architecture',
    'scope_pages',
    'timeline_feasibility',
    'budget_scope',
    'feature_policy',
    'cms_platform',
  ]),
  severity: z.enum(['blocking', 'advisory']),
  source: z.enum(['deterministic', 'ai']),
  isFeasibilityWarning: z.boolean(),
  requiresHumanReview: z.boolean(),
  title: z.string().max(300),
  explanation: z.string().max(2000),
  clarificationQuestion: z.string().max(1000),
  sideA: ContradictionSideSchema,
  sideB: ContradictionSideSchema,
  allVerifiedQuotes: z.array(z.string().max(1000)).max(60),
  resolutionStatus: z.enum([
    'unresolved',
    'accepted_side_a',
    'accepted_side_b',
    'custom_clarified',
  ]),
  resolutionNote: z.string().max(1000).optional(),
  resolvedAt: z.string().max(80).optional(),
});

export const ContradictionResolutionRecordSchema = z.object({
  status: z.enum([
    'unresolved',
    'accepted_side_a',
    'accepted_side_b',
    'custom_clarified',
  ]),
  customNote: z.string().max(1000).optional(),
  updatedAt: z.string().min(1).max(80),
});

export const ClarificationQuestionStatusSchema = z.enum([
  'open',
  'sent',
  'answered',
  'resolved',
  'skipped',
]);

export const ClarificationReplyRecordSchema = z.object({
  id: z.string().min(1).max(120),
  questionId: z.string().min(1).max(120),
  questionText: z.string().max(1200),
  questionTopic: z.string().max(250),
  replyText: z.string().max(5000),
  recordedAt: z.string().min(1).max(80),
  editedAt: z.string().max(80).optional(),
});

export const ClarificationQuestionStateSchema = z.object({
  questionId: z.string().min(1).max(120),
  status: ClarificationQuestionStatusSchema,
  sentAt: z.string().max(80).optional(),
  skippedReason: z.string().max(600).optional(),
  skippedAt: z.string().max(80).optional(),
  replyDraft: z.string().max(5000).optional(),
  latestReply: ClarificationReplyRecordSchema.optional(),
  replyHistory: z.array(ClarificationReplyRecordSchema).max(50),
  reconciledAt: z.string().max(80).optional(),
  affectedItemIds: z.array(z.string().max(120)).max(50),
});

export const RequirementChangeDiffSchema = z.object({
  id: z.string().min(1).max(120),
  questionId: z.string().min(1).max(120),
  questionTopic: z.string().max(250),
  previousRequirement: z.string().max(1000).nullable(),
  previousStatus: z.enum(['Confirmed', 'Unclear', 'Missing', 'New']),
  clientReply: z.string().max(5000),
  updatedRequirement: z.string().max(1000),
  newStatus: z.enum(['Confirmed', 'Unclear', 'Missing']),
  evidenceSource: z.enum(['client_reply', 'original_message', 'unverified']),
  verifiedQuote: z.string().max(1000),
  explanation: z.string().max(2000),
  requiresHumanReview: z.boolean(),
  changeType: z.enum([
    'confirmed_from_missing',
    'clarified_to_confirmed',
    'remained_unclear',
    'new_contradiction',
    'rejected_unverified',
  ]),
  recordedAt: z.string().min(1).max(80),
});

const DependencySuggestionSchema = z.object({
  id: z.string().min(1).max(120),
  triggerRequirement: z.string().max(1000),
  triggerQuote: z.string().max(1000),
  triggerItemId: z.string().max(120).optional(),
  impliedCapability: z.string().max(500),
  category: z.string().max(200),
  rationale: z.string().max(1500),
  status: z.enum(['Advisory', 'Unclear']),
  clarificationQuestion: z.string().max(1000),
  requiresHumanReview: z.literal(true),
});

export const ProjectBriefDataSchema = z.object({
  clientContext: z.string().max(2000),
  projectObjective: z.string().max(2000),
  confirmedDeliverables: z.string().max(2000),
  confirmedFeatures: z.string().max(2000),
  visualDirection: z.string().max(2000),
  projectScope: z.string().max(2000),
  timeline: z.string().max(2000),
  contentAndAssets: z.string().max(2000),
  domainAndHosting: z.string().max(2000),
  acceptanceCriteria: z.string().max(2000),
});

export const ChecklistItemSchema = z.object({
  id: z.string().min(1).max(120),
  text: z.string().max(1000),
  kind: z.enum(['confirmed_deliverable', 'unresolved_decision', 'custom']),
  completed: z.boolean(),
  sourceQuote: z.string().max(600).optional(),
});

export const ClientQuestionSchema = z.object({
  id: z.string().min(1).max(120),
  priority: z.number().int().min(1),
  impactArea: ImpactAreaSchema,
  topic: z.string().max(200),
  question: z.string().max(1000),
  reason: z.string().max(1000),
  relatedQuote: z.string().max(600).optional(),
});

const SourceHighlightSpanSchema = z.object({
  id: z.string().min(1),
  startIndex: z.number().int().min(0),
  endIndex: z.number().int().min(0),
  text: z.string(),
  status: z.enum(['Confirmed', 'Unclear']),
  linkedItemIds: z.array(z.string()).max(30),
  label: z.string().max(300),
});

export const AuditResultSchema = z.object({
  auditId: z.string().min(1).max(120),
  auditedAt: z.string().min(1).max(80),
  originalMessage: z.string().max(5000),
  detectedProjectType: DetectedProjectTypeSchema,
  selectedProjectType: AllProjectTypeSchema,
  modelUsed: z.string().min(1).max(100),
  confirmedItems: z.array(AuditRequirementItemSchema).max(60),
  unclearItems: z.array(AuditRequirementItemSchema).max(80),
  missingItems: z.array(MissingRequirementItemSchema).max(40),
  vagueTerms: z.array(VagueTermMatchSchema).max(100),
  alerts: z.array(AuditAlertSchema).max(20),
  readiness: ReadinessSummarySchema,
  brief: ProjectBriefDataSchema,
  checklist: z.array(ChecklistItemSchema).max(150),
  questions: z.array(ClientQuestionSchema).max(80),
  highlights: z.array(SourceHighlightSpanSchema).max(200),
  contradictionGroups: z.array(ContradictionGroupSchema).max(40).optional(),
  dependencySuggestions: z.array(DependencySuggestionSchema).max(30).optional(),
  clarificationChanges: z.array(RequirementChangeDiffSchema).max(200).optional(),
});

export const AuditRevisionSchema = z.object({
  id: z.string().min(1).max(120),
  workspaceId: z.string().min(1).max(120),
  versionNumber: z.number().int().min(1),
  createdAt: z.string().min(1).max(80),
  label: z.string().min(1).max(160),
  inputMessage: z.string().max(5000),
  selectedProjectType: AllProjectTypeSchema,
  auditResult: AuditResultSchema,
  contradictionResolutions: z
    .record(z.string().max(160), ContradictionResolutionRecordSchema)
    .optional(),
  clarificationStates: z
    .record(z.string().max(120), ClarificationQuestionStateSchema)
    .optional(),
  clarificationChanges: z.array(RequirementChangeDiffSchema).max(200).optional(),
});

export const ProjectWorkspaceSchema = z.object({
  id: z.string().min(1).max(120),
  title: z.string().trim().min(1).max(WORKSPACE_TITLE_MAX_LENGTH),
  createdAt: z.string().min(1).max(80),
  updatedAt: z.string().min(1).max(80),
  activeRevisionId: z.string().min(1).max(120).nullable(),
  draftMessage: z.string().max(5000),
  draftProjectType: AllProjectTypeSchema,
  auditResult: AuditResultSchema.nullable(),
  editedBrief: ProjectBriefDataSchema.nullable(),
  editedChecklist: z.array(ChecklistItemSchema).max(150),
  editedQuestions: z.array(ClientQuestionSchema).max(80),
  contradictionResolutions: z
    .record(z.string().max(160), ContradictionResolutionRecordSchema)
    .optional(),
  clarificationStates: z
    .record(z.string().max(120), ClarificationQuestionStateSchema)
    .optional(),
  clarificationChanges: z.array(RequirementChangeDiffSchema).max(200).optional(),
});

export const WorkspaceBackupPayloadSchema = z.object({
  schemaVersion: z.union([z.literal(1), z.literal(2), z.literal(3)]),
  app: z.literal('BriefReady'),
  exportedAt: z.string().min(1).max(80),
  activeWorkspaceId: z.string().min(1).max(120).nullable(),
  workspaces: z.array(ProjectWorkspaceSchema).min(1).max(100),
  revisions: z.array(AuditRevisionSchema).max(500),
});

const SECRET_PATTERN = /AIza[0-9A-Za-z_-]{20,}|GEMINI_API_KEY\s*=\s*\S+/;

export class BackupValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'BackupValidationError';
  }
}

export function sanitizeWorkspaceTitle(rawTitle: string): string {
  const cleaned = rawTitle.replace(/\s+/g, ' ').trim();
  if (!cleaned) return 'Untitled Brief Project';
  return cleaned.slice(0, WORKSPACE_TITLE_MAX_LENGTH);
}

export function parseAndValidateBackupJson(rawText: string): WorkspaceBackupPayload {
  if (typeof rawText !== 'string' || rawText.trim().length === 0) {
    throw new BackupValidationError('Backup file is empty.');
  }
  if (rawText.length > WORKSPACE_BACKUP_MAX_BYTES) {
    throw new BackupValidationError('Backup file exceeds the 2 MB local import safety limit.');
  }
  if (SECRET_PATTERN.test(rawText)) {
    throw new BackupValidationError(
      'Backup import blocked: payload appears to contain API key credentials.'
    );
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new BackupValidationError('Backup file is not valid JSON.');
  }

  const checked = WorkspaceBackupPayloadSchema.safeParse(parsed);
  if (!checked.success) {
    const firstIssue = checked.error.issues[0];
    const loc = firstIssue?.path?.join('.') || 'root';
    throw new BackupValidationError(
      `Invalid BriefReady backup format at "${loc}": ${firstIssue?.message ?? 'schema mismatch'}.`
    );
  }

  const workspaceIds = new Set(checked.data.workspaces.map((w) => w.id));
  const sanitizedRevisions = checked.data.revisions.filter((r) => workspaceIds.has(r.workspaceId));

  return {
    ...checked.data,
    revisions: sanitizedRevisions,
  };
}
