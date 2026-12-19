import { NextResponse } from 'next/server';
import { GeminiServiceError } from '@/lib/ai/gemini-client';
import { MAX_CLARIFY_REQUEST_BODY_BYTES } from '@/lib/clarification/clarification-schema';
import {
  InvalidClarificationInputError,
  reconcileClientClarifications,
} from '@/lib/clarification/reconciliation-service';
import { checkAuditRateLimit, extractClientIp } from '@/lib/security/rate-limiter';
import type { AuditApiErrorResponse } from '@/types/audit';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  const clientIp = extractClientIp(request);
  const rateCheck = checkAuditRateLimit(clientIp);
  if (!rateCheck.allowed) {
    const errorPayload: AuditApiErrorResponse = {
      error: rateCheck.message ?? 'Rate limit exceeded for free-tier usage.',
      code: rateCheck.code ?? 'RATE_LIMITED',
      ...(rateCheck.retryAfterSeconds ? { retryAfterSeconds: rateCheck.retryAfterSeconds } : {}),
    };
    return NextResponse.json(errorPayload, {
      status: 429,
      headers: {
        'Cache-Control': 'no-store, max-age=0',
        ...(rateCheck.retryAfterSeconds
          ? { 'Retry-After': String(rateCheck.retryAfterSeconds) }
          : {}),
      },
    });
  }

  let rawBodyText: string;
  try {
    rawBodyText = await request.text();
  } catch {
    const errorPayload: AuditApiErrorResponse = {
      error: 'Unable to read clarification request body.',
      code: 'INVALID_INPUT',
    };
    return NextResponse.json(errorPayload, {
      status: 400,
      headers: { 'Cache-Control': 'no-store, max-age=0' },
    });
  }

  if (Buffer.byteLength(rawBodyText, 'utf8') > MAX_CLARIFY_REQUEST_BODY_BYTES) {
    const errorPayload: AuditApiErrorResponse = {
      error: `Clarification payload exceeds the ${MAX_CLARIFY_REQUEST_BODY_BYTES.toLocaleString()}-byte free-tier safety limit.`,
      code: 'INVALID_INPUT',
    };
    return NextResponse.json(errorPayload, {
      status: 413,
      headers: { 'Cache-Control': 'no-store, max-age=0' },
    });
  }

  let body: unknown;
  try {
    body = JSON.parse(rawBodyText);
  } catch {
    const errorPayload: AuditApiErrorResponse = {
      error: 'Clarification request body must be valid JSON.',
      code: 'INVALID_INPUT',
    };
    return NextResponse.json(errorPayload, {
      status: 400,
      headers: { 'Cache-Control': 'no-store, max-age=0' },
    });
  }

  if (!body || typeof body !== 'object') {
    const errorPayload: AuditApiErrorResponse = {
      error: 'Request payload must be a JSON object.',
      code: 'INVALID_INPUT',
    };
    return NextResponse.json(errorPayload, {
      status: 400,
      headers: { 'Cache-Control': 'no-store, max-age=0' },
    });
  }

  try {
    const result = await reconcileClientClarifications(body);
    return NextResponse.json(result, {
      status: 200,
      headers: {
        'Cache-Control': 'no-store, max-age=0',
      },
    });
  } catch (err) {
    if (err instanceof InvalidClarificationInputError) {
      const errorPayload: AuditApiErrorResponse = {
        error: err.message,
        code: 'INVALID_INPUT',
      };
      return NextResponse.json(errorPayload, {
        status: 400,
        headers: { 'Cache-Control': 'no-store, max-age=0' },
      });
    }

    if (err instanceof GeminiServiceError) {
      const errorPayload: AuditApiErrorResponse = {
        error: err.message,
        code: err.code,
        ...(err.retryAfterSeconds ? { retryAfterSeconds: err.retryAfterSeconds } : {}),
      };
      return NextResponse.json(errorPayload, {
        status: err.httpStatus,
        headers: {
          'Cache-Control': 'no-store, max-age=0',
          ...(err.retryAfterSeconds ? { 'Retry-After': String(err.retryAfterSeconds) } : {}),
        },
      });
    }

    const errorPayload: AuditApiErrorResponse = {
      error: 'An unexpected error occurred while reconciling client clarifications.',
      code: 'INTERNAL_ERROR',
    };
    return NextResponse.json(errorPayload, {
      status: 500,
      headers: { 'Cache-Control': 'no-store, max-age=0' },
    });
  }
}
