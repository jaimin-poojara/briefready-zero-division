import { Type, type Schema } from '@google/genai';
import { z } from 'zod';
import type { RawGeminiExtraction, RequirementDimension } from '@/types/audit';

export const REQUIREMENT_DIMENSIONS: readonly RequirementDimension[] = [
  'Core Deliverable',
  'Client Context',
  'Features',
  'Visual Direction',
  'Scope & Pages',
  'Timeline',
  'Content & Assets',
  'Domain & Hosting',
  'Budget & Payment',
  'Technical Stack',
  'Acceptance Criteria',
  'Contradiction / Risk',
  'Other',
] as const;

export const PROJECT_TYPE_VALUES = [
  'website',
  'ecommerce',
  'webapp',
  'mobile_app',
  'api_backend',
  'redesign',
] as const;

export const RawExtractedRequirementSchema = z.object({
  dimension: z.enum(REQUIREMENT_DIMENSIONS as [RequirementDimension, ...RequirementDimension[]]),
  statement: z.string().trim().min(2).max(400),
  source_quote: z.string().min(1).max(600),
  evidence_explanation: z.string().trim().min(2).max(500),
  proposed_status: z.enum(['Confirmed', 'Unclear']),
  requires_human_review: z.boolean(),
  clarification_question: z.string().trim().max(400).nullable().optional(),
});

export const RawGeminiExtractionSchema = z.object({
  detected_project_type: z.enum(PROJECT_TYPE_VALUES),
  client_context_summary: z.string().trim().max(300).nullable().optional(),
  project_objective_summary: z.string().trim().max(300).nullable().optional(),
  contradictions_detected: z
    .array(
      z.object({
        description: z.string().trim().min(4).max(400),
        quotes: z.array(z.string().min(1).max(300)).min(1).max(6),
      })
    )
    .optional()
    .default([]),
  items: z.array(RawExtractedRequirementSchema).min(1).max(40),
});

export const GEMINI_EXTRACTION_RESPONSE_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    detected_project_type: {
      type: Type.STRING,
      enum: [...PROJECT_TYPE_VALUES],
      description: 'Primary project category explicitly indicated by the client message.',
    },
    client_context_summary: {
      type: Type.STRING,
      nullable: true,
      description:
        'Short factual client/business context ONLY if explicitly stated in the message; otherwise null.',
    },
    project_objective_summary: {
      type: Type.STRING,
      nullable: true,
      description:
        'Short factual project objective ONLY if explicitly stated in the message; otherwise null.',
    },
    contradictions_detected: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          description: { type: Type.STRING },
          quotes: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
        },
        required: ['description', 'quotes'],
      },
      description: 'Any mutually conflicting statements inside the client message.',
    },
    items: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          dimension: {
            type: Type.STRING,
            enum: [...REQUIREMENT_DIMENSIONS],
          },
          statement: {
            type: Type.STRING,
            description: 'Concise factual requirement statement without inventing extra specifics.',
          },
          source_quote: {
            type: Type.STRING,
            description: 'Exact verbatim substring copied character-for-character from the message.',
          },
          evidence_explanation: {
            type: Type.STRING,
            description: 'Short explanation of how the source_quote supports or fails to clarify the item.',
          },
          proposed_status: {
            type: Type.STRING,
            enum: ['Confirmed', 'Unclear'],
          },
          requires_human_review: {
            type: Type.BOOLEAN,
          },
          clarification_question: {
            type: Type.STRING,
            nullable: true,
          },
        },
        required: [
          'dimension',
          'statement',
          'source_quote',
          'evidence_explanation',
          'proposed_status',
          'requires_human_review',
        ],
      },
    },
  },
  required: ['detected_project_type', 'items'],
};

export class ExtractionValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ExtractionValidationError';
  }
}

function stripMarkdownFences(rawText: string): string {
  const trimmed = rawText.trim();
  const fenceMatch = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return fenceMatch ? fenceMatch[1].trim() : trimmed;
}

export function parseAndValidateExtraction(rawJsonText: string): RawGeminiExtraction {
  if (!rawJsonText || typeof rawJsonText !== 'string' || rawJsonText.trim().length === 0) {
    throw new ExtractionValidationError('AI returned an empty response instead of structured JSON.');
  }

  const cleaned = stripMarkdownFences(rawJsonText);

  let parsed: unknown;
  try {
    parsed = JSON.parse(cleaned);
  } catch {
    throw new ExtractionValidationError('AI returned malformed JSON that could not be parsed.');
  }

  const validated = RawGeminiExtractionSchema.safeParse(parsed);
  if (!validated.success) {
    const firstIssue = validated.error.issues[0];
    const path = firstIssue?.path.join('.') || 'root';
    throw new ExtractionValidationError(
      `AI output failed schema validation at "${path}": ${firstIssue?.message ?? 'Invalid structure'}.`
    );
  }

  return validated.data;
}
