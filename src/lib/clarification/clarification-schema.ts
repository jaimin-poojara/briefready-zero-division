import { Type, type Schema } from '@google/genai';
import { z } from 'zod';
import { REQUIREMENT_DIMENSIONS } from '@/lib/ai/extraction-schema';
import {
  AuditResultSchema,
  ContradictionResolutionRecordSchema,
} from '@/lib/storage/workspace-schemas';
import { MAX_MESSAGE_LENGTH } from '@/lib/validation/input-validator';
import type { RawClarificationExtraction, RequirementDimension } from '@/types/audit';

export const MAX_CLARIFY_REQUEST_BODY_BYTES = 131_072;
export const MIN_CLARIFY_REPLY_LENGTH = 2;
export const MAX_CLARIFY_REPLIES_PER_REQUEST = 20;

export const ClarifyReplySubmissionSchema = z.object({
  questionId: z.string().trim().min(1).max(120),
  replyText: z.string().max(MAX_MESSAGE_LENGTH + 500),
});

export const ClarifyAuditRequestSchema = z.object({
  baseAudit: AuditResultSchema,
  selectedQuestionIds: z.array(z.string().trim().min(1).max(120)).min(1).max(MAX_CLARIFY_REPLIES_PER_REQUEST),
  replies: z.array(ClarifyReplySubmissionSchema).min(1).max(MAX_CLARIFY_REPLIES_PER_REQUEST),
  contradictionResolutions: z
    .record(z.string().max(160), ContradictionResolutionRecordSchema)
    .optional(),
});

export type ClarifyAuditRequestPayload = z.infer<typeof ClarifyAuditRequestSchema>;

export const RawClarificationUpdateItemSchema = z.object({
  question_id: z.string().trim().min(1).max(120),
  dimension: z.enum(REQUIREMENT_DIMENSIONS as [RequirementDimension, ...RequirementDimension[]]),
  statement: z.string().trim().min(2).max(400),
  source_quote: z.string().min(1).max(600),
  evidence_source: z.enum(['client_reply', 'original_message']),
  evidence_explanation: z.string().trim().min(2).max(500),
  answers_question_clearly: z.enum([
    'explicit',
    'vague_or_incomplete',
    'contradictory',
    'off_topic',
  ]),
  proposed_status: z.enum(['Confirmed', 'Unclear']),
  requires_human_review: z.boolean(),
  clarification_question: z.string().trim().max(400).nullable().optional(),
});

export const RawClarificationExtractionSchema = z.object({
  extracted_updates: z.array(RawClarificationUpdateItemSchema).max(40),
  contradictions_detected: z
    .array(
      z.object({
        description: z.string().trim().min(4).max(400),
        quotes: z.array(z.string().min(1).max(300)).min(1).max(6),
      })
    )
    .optional()
    .default([]),
});

export const GEMINI_CLARIFICATION_RESPONSE_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    extracted_updates: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          question_id: {
            type: Type.STRING,
            description: 'The exact question_id from the submitted clarification questions.',
          },
          dimension: {
            type: Type.STRING,
            enum: [...REQUIREMENT_DIMENSIONS],
          },
          statement: {
            type: Type.STRING,
            description:
              'Concise requirement update grounded strictly in the client reply without guessing unstated details.',
          },
          source_quote: {
            type: Type.STRING,
            description:
              'Exact verbatim substring copied character-for-character from the client reply (or original request).',
          },
          evidence_source: {
            type: Type.STRING,
            enum: ['client_reply', 'original_message'],
          },
          evidence_explanation: {
            type: Type.STRING,
          },
          answers_question_clearly: {
            type: Type.STRING,
            enum: ['explicit', 'vague_or_incomplete', 'contradictory', 'off_topic'],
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
          'question_id',
          'dimension',
          'statement',
          'source_quote',
          'evidence_source',
          'evidence_explanation',
          'answers_question_clearly',
          'proposed_status',
          'requires_human_review',
        ],
      },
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
    },
  },
  required: ['extracted_updates'],
};

export class ClarificationExtractionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ClarificationExtractionError';
  }
}

export function parseAndValidateClarificationExtraction(
  rawJsonText: string
): RawClarificationExtraction {
  if (!rawJsonText || typeof rawJsonText !== 'string' || rawJsonText.trim().length === 0) {
    throw new ClarificationExtractionError(
      'AI returned an empty clarification response instead of structured JSON.'
    );
  }

  const trimmed = rawJsonText.trim();
  const fenceMatch = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  const cleaned = fenceMatch ? fenceMatch[1].trim() : trimmed;

  let parsed: unknown;
  try {
    parsed = JSON.parse(cleaned);
  } catch {
    throw new ClarificationExtractionError(
      'AI returned malformed clarification JSON that could not be parsed.'
    );
  }

  const validated = RawClarificationExtractionSchema.safeParse(parsed);
  if (!validated.success) {
    const firstIssue = validated.error.issues[0];
    const path = firstIssue?.path.join('.') || 'root';
    throw new ClarificationExtractionError(
      `AI clarification output failed schema validation at "${path}": ${firstIssue?.message ?? 'Invalid structure'}.`
    );
  }

  return validated.data;
}
