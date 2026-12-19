import crypto from 'node:crypto';
import type { AuditResult, ProjectType, RawGeminiExtraction } from '@/types/audit';
import { extractRequirementsWithGemini } from './ai/gemini-client';
import { validateAuditInput } from './validation/input-validator';
import { assembleAuditResult } from './verification/brief-builder';
import { checkMissingRequirements } from './verification/missing-checker';
import { verifyExtractedRequirements } from './verification/semantic-verifier';

export type ExtractionProvider = (
  sanitizedMessage: string,
  projectTypeHint: ProjectType
) => Promise<{ extraction: RawGeminiExtraction; modelUsed: string }>;

export class InvalidInputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'InvalidInputError';
  }
}

export async function runAuditPipeline(
  rawMessage: unknown,
  rawProjectType?: unknown,
  extractor: ExtractionProvider = extractRequirementsWithGemini
): Promise<AuditResult> {
  const validation = validateAuditInput(rawMessage, rawProjectType);
  if (!validation.valid) {
    throw new InvalidInputError(validation.error ?? 'Invalid client message input.');
  }

  const { extraction, modelUsed } = await extractor(
    validation.sanitizedMessage,
    validation.projectType
  );

  const verified = verifyExtractedRequirements(
    validation.sanitizedMessage,
    extraction,
    validation.securityAlerts
  );

  const missingItems = checkMissingRequirements(
    verified.confirmedItems,
    extraction.detected_project_type,
    validation.projectType,
    validation.sanitizedMessage
  );

  return assembleAuditResult({
    auditId: crypto.randomUUID(),
    originalMessage: validation.sanitizedMessage,
    detectedProjectType: extraction.detected_project_type,
    selectedProjectType: validation.projectType,
    modelUsed,
    confirmedItems: verified.confirmedItems,
    unclearItems: verified.unclearItems,
    missingItems,
    vagueTerms: verified.allVagueTerms,
    alerts: verified.alerts,
    contradictionGroups: verified.contradictionGroups,
    dependencySuggestions: verified.dependencySuggestions,
    clientContextSummary: verified.clientContextSummary,
    projectObjectiveSummary: verified.projectObjectiveSummary,
  });
}
