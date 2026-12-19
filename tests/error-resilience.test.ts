import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, it } from 'node:test';
import { POST as auditPost } from '../src/app/api/audit/route';
import { POST as clarifyPost } from '../src/app/api/audit/clarify/route';
import { classifyGeminiUpstreamError } from '../src/lib/ai/gemini-client';
import {
  mapFetchFailureMessage,
  parseApiErrorResponse,
  parseRetryAfterSeconds,
  sanitizeUserErrorMessage,
} from '../src/lib/formatters/api-error';
import {
  checkAuditRateLimit,
  resetRateLimiterForTests,
  UPSTREAM_QUOTA_COOLDOWN_SECONDS,
} from '../src/lib/security/rate-limiter';

describe('Phase 2 — Error Handling & Resilience Audit', () => {
  const prevKey = process.env.GEMINI_API_KEY;
  const prevModel = process.env.GEMINI_MODEL;

  beforeEach(() => {
    resetRateLimiterForTests();
  });

  afterEach(() => {
    resetRateLimiterForTests();
    if (prevKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = prevKey;
    if (prevModel === undefined) delete process.env.GEMINI_MODEL;
    else process.env.GEMINI_MODEL = prevModel;
  });

  it('classifies structured 503 UNAVAILABLE errors accurately without leaking provider details', () => {
    const err = Object.assign(new Error('The model is overloaded. Internal shard us-central1-b.'), {
      status: 503,
    });
    const classified = classifyGeminiUpstreamError(err, 'audit');
    assert.equal(classified.httpStatus, 503);
    assert.equal(classified.code, 'AI_UNAVAILABLE');
    assert.match(classified.message, /temporarily unavailable/i);
    assert.equal(classified.message.includes('us-central1-b'), false);

    const clarifyClassified = classifyGeminiUpstreamError(
      new Error('UNAVAILABLE: service temporarily unavailable'),
      'clarify'
    );
    assert.equal(clarifyClassified.httpStatus, 503);
    assert.equal(clarifyClassified.code, 'AI_UNAVAILABLE');
    assert.match(clarifyClassified.message, /reply drafts/i);
  });

  it('classifies 429 RESOURCE_EXHAUSTED, sets Retry-After cooldown, and pauses subsequent calls', () => {
    const err = Object.assign(new Error('RESOURCE_EXHAUSTED: quota exceeded for free tier'), {
      status: 429,
    });
    const classified = classifyGeminiUpstreamError(err, 'audit');
    assert.equal(classified.httpStatus, 429);
    assert.equal(classified.code, 'FREE_QUOTA_EXHAUSTED');
    assert.equal(classified.retryAfterSeconds, UPSTREAM_QUOTA_COOLDOWN_SECONDS);

    // Rate limiter must immediately block follow-up calls without hitting Gemini
    const decision = checkAuditRateLimit('198.51.100.42');
    assert.equal(decision.allowed, false);
    assert.equal(decision.code, 'FREE_QUOTA_EXHAUSTED');
    assert.ok((decision.retryAfterSeconds ?? 0) > 0);
  });

  it('classifies timeouts and abort errors as 504 AI_TIMEOUT', () => {
    const abortErr = new Error('The operation was aborted.');
    abortErr.name = 'AbortError';
    const classified = classifyGeminiUpstreamError(abortErr, 'audit');
    assert.equal(classified.httpStatus, 504);
    assert.equal(classified.code, 'AI_TIMEOUT');

    const deadlineErr = Object.assign(new Error('DEADLINE_EXCEEDED'), { status: 504 });
    const classifiedDeadline = classifyGeminiUpstreamError(deadlineErr, 'clarify');
    assert.equal(classifiedDeadline.httpStatus, 504);
    assert.equal(classifiedDeadline.code, 'AI_TIMEOUT');
  });

  it('never leaks API keys, env var names, or stack traces from upstream errors', () => {
    const secret = 'AIzaSyTESTFAKEKEYVALUE1234567890123456';
    const authErr = Object.assign(
      new Error(`Invalid GEMINI_API_KEY=${secret}\n    at Object.run (/srv/app/secret.js:12:4)`),
      { status: 401 }
    );
    const classified = classifyGeminiUpstreamError(authErr, 'audit');
    assert.equal(classified.httpStatus, 502);
    assert.equal(classified.message.includes(secret), false);
    assert.equal(classified.message.includes('GEMINI_API_KEY'), false);
    assert.equal(classified.message.includes('secret.js'), false);

    const sanitized = sanitizeUserErrorMessage(
      `Upstream failed with ${secret} and GEMINI_MODEL`,
      'Safe fallback.'
    );
    assert.equal(sanitized.includes(secret), false);
    assert.equal(sanitized.includes('GEMINI_MODEL'), false);

    const htmlSanitized = sanitizeUserErrorMessage(
      '<html><body>504 Gateway Timeout</body></html>',
      'Safe fallback.'
    );
    assert.equal(htmlSanitized, 'Safe fallback.');

    const stackSanitized = sanitizeUserErrorMessage(
      'Boom\n    at handler (C:/secret/file.ts:10:2)',
      'Safe fallback.'
    );
    assert.equal(stackSanitized, 'Safe fallback.');
  });

  it('parses non-JSON 503/504 proxy responses and 429 Retry-After headers accurately on the client', async () => {
    const html503 = new Response('<html><body>Service Unavailable</body></html>', {
      status: 503,
      headers: { 'Content-Type': 'text/html' },
    });
    const parsed503 = await parseApiErrorResponse(html503, 'audit');
    assert.equal(parsed503.code, 'AI_UNAVAILABLE');
    assert.match(parsed503.message, /temporarily unavailable/i);
    assert.equal(parsed503.message.includes('<html'), false);

    const html504 = new Response('<html><body>Gateway Time-out</body></html>', {
      status: 504,
      headers: { 'Content-Type': 'text/html' },
    });
    const parsed504 = await parseApiErrorResponse(html504, 'clarify');
    assert.equal(parsed504.code, 'AI_TIMEOUT');
    assert.match(parsed504.message, /timed out/i);

    const json429 = new Response(
      JSON.stringify({
        error: 'Quota paused.',
        code: 'FREE_QUOTA_EXHAUSTED',
      }),
      {
        status: 429,
        headers: {
          'Content-Type': 'application/json',
          'Retry-After': '45',
        },
      }
    );
    const parsed429 = await parseApiErrorResponse(json429, 'audit');
    assert.equal(parsed429.code, 'FREE_QUOTA_EXHAUSTED');
    assert.equal(parsed429.retryAfterSeconds, 45);

    assert.equal(parseRetryAfterSeconds('120', undefined), 120);
    assert.equal(parseRetryAfterSeconds('9999', undefined), 300);
    assert.equal(parseRetryAfterSeconds(null, 30), 30);
  });

  it('distinguishes client request timeouts from network disconnections', () => {
    const abortErr = new Error('aborted');
    abortErr.name = 'AbortError';
    assert.match(mapFetchFailureMessage(abortErr, 'audit', true), /timed out/i);
    assert.match(mapFetchFailureMessage(new TypeError('Failed to fetch'), 'audit', false), /internet connection/i);
    assert.match(mapFetchFailureMessage(new TypeError('Failed to fetch'), 'clarify', false), /reply drafts/i);
  });

  it('API routes return Cache-Control: no-store and sanitized messages on 503/429 without leaking env names', async () => {
    delete process.env.GEMINI_API_KEY;
    const req503 = new Request('http://localhost/api/audit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-forwarded-for': '203.0.113.20' },
      body: JSON.stringify({ message: 'Build a modern website quickly.' }),
    });
    const res503 = await auditPost(req503);
    assert.equal(res503.status, 503);
    assert.equal(res503.headers.get('Cache-Control'), 'no-store, max-age=0');
    const body503 = (await res503.json()) as { error: string; code: string };
    assert.equal(body503.code, 'MISSING_API_KEY');
    assert.equal(body503.error.includes('GEMINI_API_KEY'), false);
    assert.equal(body503.error.includes('.env.local'), false);

    const reqClarify503 = new Request('http://localhost/api/audit/clarify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-forwarded-for': '203.0.113.21' },
      body: '{invalid',
    });
    const resClarify400 = await clarifyPost(reqClarify503);
    assert.equal(resClarify400.status, 400);
    assert.equal(resClarify400.headers.get('Cache-Control'), 'no-store, max-age=0');
  });
});
