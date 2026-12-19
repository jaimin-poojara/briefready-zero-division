import type { AuditApiErrorResponse } from '@/types/audit';

export const CLIENT_API_TIMEOUT_MS = 32_000;

const SECRET_LIKE_PATTERN =
  /AIza[0-9A-Za-z_-]{16,}|GEMINI_API_KEY\s*=\s*\S+|Bearer\s+[A-Za-z0-9._-]{16,}/gi;
const STACK_TRACE_PATTERN = /\n\s+at\s+\S+/;
const HTML_TAG_PATTERN = /<[^>]+>/;
const MAX_ERROR_MESSAGE_LENGTH = 360;

export interface ParsedApiFailure {
  message: string;
  code: AuditApiErrorResponse['code'];
  retryAfterSeconds?: number;
}

export function fallbackMessageForStatus(
  status: number,
  context: 'audit' | 'clarify'
): string {
  const preserveNote =
    context === 'clarify'
      ? 'Your reply drafts and workspace edits remain preserved locally.'
      : 'Your input and saved workspace remain preserved locally.';

  if (status === 503) {
    return `The AI service is temporarily unavailable or experiencing high demand. ${preserveNote} Please wait a moment and retry manually.`;
  }
  if (status === 504) {
    return `The AI request timed out before completing. ${preserveNote} Please retry manually.`;
  }
  if (status === 429) {
    return `Free-tier AI rate limit or quota has been reached. Requests are temporarily paused with no paid fallback. ${preserveNote}`;
  }
  if (status === 413) {
    return `The request is too large for the free-tier safety limit. Trim extra text and try again. ${preserveNote}`;
  }
  if (status === 400) {
    return `The request could not be processed due to invalid input. ${preserveNote}`;
  }
  return context === 'clarify'
    ? `Unable to reconcile client replies right now. ${preserveNote} Please retry manually.`
    : `Unable to complete the audit right now. ${preserveNote} Please retry manually.`;
}

export function sanitizeUserErrorMessage(raw: string | undefined, fallback: string): string {
  if (!raw || typeof raw !== 'string') return fallback;
  if (HTML_TAG_PATTERN.test(raw) || STACK_TRACE_PATTERN.test(raw)) {
    return fallback;
  }
  const trimmed = raw
    .replace(SECRET_LIKE_PATTERN, '[REDACTED]')
    .replace(/\bGEMINI_API_KEY\b|\bGEMINI_MODEL\b/g, 'server configuration')
    .replace(/\.env\.local/gi, 'server environment')
    .replace(/\s+/g, ' ')
    .trim();

  if (!trimmed) return fallback;
  if (trimmed.length > MAX_ERROR_MESSAGE_LENGTH) {
    return `${trimmed.slice(0, MAX_ERROR_MESSAGE_LENGTH - 1).trimEnd()}…`;
  }
  return trimmed;
}

export function parseRetryAfterSeconds(
  headerValue: string | null,
  bodyValue: unknown
): number | undefined {
  if (typeof bodyValue === 'number' && Number.isFinite(bodyValue) && bodyValue > 0) {
    return Math.min(300, Math.max(1, Math.ceil(bodyValue)));
  }
  if (headerValue) {
    const parsedInt = Number.parseInt(headerValue.trim(), 10);
    if (Number.isFinite(parsedInt) && parsedInt > 0) {
      return Math.min(300, Math.max(1, parsedInt));
    }
    const parsedDate = Date.parse(headerValue);
    if (!Number.isNaN(parsedDate)) {
      const diffSeconds = Math.ceil((parsedDate - Date.now()) / 1000);
      if (diffSeconds > 0) {
        return Math.min(300, diffSeconds);
      }
    }
  }
  return undefined;
}

export async function parseApiErrorResponse(
  response: Response,
  context: 'audit' | 'clarify'
): Promise<ParsedApiFailure> {
  const fallback = fallbackMessageForStatus(response.status, context);
  let rawText = '';
  try {
    rawText = await response.text();
  } catch {
    rawText = '';
  }

  let parsedBody: Partial<AuditApiErrorResponse> | null = null;
  if (rawText.trim().length > 0) {
    try {
      const candidate = JSON.parse(rawText);
      if (candidate && typeof candidate === 'object') {
        parsedBody = candidate as Partial<AuditApiErrorResponse>;
      }
    } catch {
      parsedBody = null;
    }
  }

  const defaultCode: AuditApiErrorResponse['code'] =
    response.status === 503
      ? 'AI_UNAVAILABLE'
      : response.status === 504
        ? 'AI_TIMEOUT'
        : response.status === 429
          ? 'FREE_QUOTA_EXHAUSTED'
          : response.status === 400 || response.status === 413
            ? 'INVALID_INPUT'
            : 'AI_UPSTREAM_ERROR';

  const code = parsedBody?.code ?? defaultCode;
  const retryAfterSeconds = parseRetryAfterSeconds(
    response.headers.get('Retry-After'),
    parsedBody?.retryAfterSeconds
  );

  return {
    message: sanitizeUserErrorMessage(parsedBody?.error, fallback),
    code,
    ...(response.status === 429
      ? { retryAfterSeconds: retryAfterSeconds ?? (code === 'FREE_QUOTA_EXHAUSTED' ? 60 : 15) }
      : {}),
  };
}

export function mapFetchFailureMessage(
  err: unknown,
  context: 'audit' | 'clarify',
  didTimeout: boolean
): string {
  const preserveNote =
    context === 'clarify'
      ? 'Your reply drafts and workspace edits remain preserved locally.'
      : 'Your input and saved workspace remain preserved locally.';

  const isAbort =
    didTimeout ||
    (err instanceof Error && err.name === 'AbortError') ||
    (typeof err === 'object' && err !== null && (err as { name?: string }).name === 'AbortError');

  if (isAbort) {
    return `Request timed out waiting for the BriefReady API. ${preserveNote} No automatic retry was sent—please retry manually when ready.`;
  }

  return context === 'clarify'
    ? `Unable to reach the clarification service. Check your internet connection and retry manually. ${preserveNote}`
    : `Unable to reach the BriefReady audit service. Check your internet connection and retry manually. ${preserveNote}`;
}
