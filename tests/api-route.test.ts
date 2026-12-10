import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, it } from 'node:test';
import { POST as auditPost } from '../src/app/api/audit/route';
import { GET as healthGet } from '../src/app/api/health/route';
import { isFreeTierModelAllowed } from '../src/lib/ai/gemini-client';
import {
  extractClientIp,
  markUpstreamFreeQuotaExhausted,
  resetRateLimiterForTests,
} from '../src/lib/security/rate-limiter';

describe('API Route Security, Free-Tier Policy & Rate Limiting', () => {
  const originalKey = process.env.GEMINI_API_KEY;
  const originalModel = process.env.GEMINI_MODEL;

  beforeEach(() => {
    resetRateLimiterForTests();
  });

  afterEach(() => {
    resetRateLimiterForTests();
    if (originalKey === undefined) {
      delete process.env.GEMINI_API_KEY;
    } else {
      process.env.GEMINI_API_KEY = originalKey;
    }
    if (originalModel === undefined) {
      delete process.env.GEMINI_MODEL;
    } else {
      process.env.GEMINI_MODEL = originalModel;
    }
  });

  it('GET /api/health reports free-tier status without leaking API key', async () => {
    process.env.GEMINI_API_KEY = 'secret-test-key-value-12345';
    process.env.GEMINI_MODEL = 'gemini-3.5-flash-lite';
    const res = await healthGet();
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.status, 'ok');
    assert.equal(body.geminiConfigured, true);
    assert.equal(body.freeTierOnly, true);
    assert.equal(body.modelAllowedOnFreeTier, true);
    assert.equal(body.maxInputChars, 4000);
    assert.ok(!JSON.stringify(body).includes('secret-test-key-value-12345'));
  });

  it('blocks paid or non-allowlisted models before making any API call', async () => {
    assert.equal(isFreeTierModelAllowed('gemini-3.5-flash-lite'), true);
    assert.equal(isFreeTierModelAllowed('gemini-2.5-flash'), true);
    assert.equal(isFreeTierModelAllowed('gemini-3.5-pro'), false);
    assert.equal(isFreeTierModelAllowed('gemini-2.5-pro'), false);

    process.env.GEMINI_API_KEY = 'secret-test-key-value-12345';
    process.env.GEMINI_MODEL = 'gemini-3.5-pro';

    const req = new Request('http://localhost/api/audit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-forwarded-for': '203.0.113.10' },
      body: JSON.stringify({ message: 'Build a modern website quickly.' }),
    });

    const res = await auditPost(req);
    assert.equal(res.status, 403);
    const body = await res.json();
    assert.equal(body.code, 'MODEL_NOT_FREE_TIER_ALLOWED');
  });

  it('enforces per-IP rate limiting (429 RATE_LIMITED) with Retry-After', async () => {
    delete process.env.GEMINI_API_KEY;

    for (let i = 0; i < 5; i++) {
      const req = new Request('http://localhost/api/audit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-forwarded-for': '198.51.100.7' },
        body: JSON.stringify({ message: 'Build a modern website quickly.' }),
      });
      const res = await auditPost(req);
      assert.equal(res.status, 503); // Reaches handler and fails cleanly on missing key
    }

    const throttledReq = new Request('http://localhost/api/audit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-forwarded-for': '198.51.100.7' },
      body: JSON.stringify({ message: 'Build a modern website quickly.' }),
    });
    const throttledRes = await auditPost(throttledReq);
    assert.equal(throttledRes.status, 429);
    assert.ok(throttledRes.headers.get('Retry-After'));
    const body = await throttledRes.json();
    assert.equal(body.code, 'RATE_LIMITED');
  });

  it('prefers proxy-authenticated headers over spoofable x-forwarded-for', () => {
    const req = new Request('http://localhost/api/audit', {
      headers: {
        'x-forwarded-for': '1.2.3.4',
        'x-real-ip': '203.0.113.55',
        'x-vercel-forwarded-for': '198.51.100.88',
      },
    });
    assert.equal(extractClientIp(req), '198.51.100.88');

    const reqRealIp = new Request('http://localhost/api/audit', {
      headers: {
        'x-forwarded-for': '1.2.3.4',
        'x-real-ip': '203.0.113.55',
      },
    });
    assert.equal(extractClientIp(reqRealIp), '203.0.113.55');
  });

  it('stops requests immediately with FREE_QUOTA_EXHAUSTED during upstream quota cooldown', async () => {
    markUpstreamFreeQuotaExhausted();

    const req = new Request('http://localhost/api/audit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-forwarded-for': '198.51.100.9' },
      body: JSON.stringify({ message: 'Build a modern website quickly.' }),
    });
    const res = await auditPost(req);
    assert.equal(res.status, 429);
    const body = await res.json();
    assert.equal(body.code, 'FREE_QUOTA_EXHAUSTED');
  });

  it('POST /api/audit returns 400 on malformed JSON, 413 on oversized body, and 503 on missing key', async () => {
    const badJsonReq = new Request('http://localhost/api/audit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-forwarded-for': '198.51.100.11' },
      body: '{not valid json',
    });
    const badRes = await auditPost(badJsonReq);
    assert.equal(badRes.status, 400);

    const oversizedReq = new Request('http://localhost/api/audit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-forwarded-for': '198.51.100.12' },
      body: JSON.stringify({ message: 'x'.repeat(17_000) }),
    });
    const oversizedRes = await auditPost(oversizedReq);
    assert.equal(oversizedRes.status, 413);

    delete process.env.GEMINI_API_KEY;
    const missingKeyReq = new Request('http://localhost/api/audit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-forwarded-for': '198.51.100.13' },
      body: JSON.stringify({ message: 'Build a modern website quickly.' }),
    });
    const missingKeyRes = await auditPost(missingKeyReq);
    assert.equal(missingKeyRes.status, 503);
    const body = await missingKeyRes.json();
    assert.equal(body.code, 'MISSING_API_KEY');
  });
});
