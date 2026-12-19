export interface RateLimitDecision {
  allowed: boolean;
  code?: 'RATE_LIMITED' | 'FREE_QUOTA_EXHAUSTED';
  retryAfterSeconds?: number;
  message?: string;
}

const PER_IP_WINDOW_MS = 60_000;
const PER_IP_MAX_PER_MINUTE = 5;

const PER_IP_HOUR_MS = 3_600_000;
const PER_IP_MAX_PER_HOUR = 25;

const GLOBAL_MINUTE_MS = 60_000;
const GLOBAL_MAX_PER_MINUTE = 12;

const GLOBAL_DAY_MS = 86_400_000;
const GLOBAL_MAX_PER_DAY = 200;

const UPSTREAM_QUOTA_COOLDOWN_MS = 60_000;
export const UPSTREAM_QUOTA_COOLDOWN_SECONDS = Math.ceil(UPSTREAM_QUOTA_COOLDOWN_MS / 1000);
const MAX_TRACKED_IPS = 1000;

const ipMinuteTimestamps = new Map<string, number[]>();
const ipHourTimestamps = new Map<string, number[]>();
let globalMinuteTimestamps: number[] = [];
let globalDayTimestamps: number[] = [];
let upstreamQuotaPausedUntil = 0;

function pruneTimestamps(list: number[], cutoff: number): number[] {
  return list.filter((ts) => ts > cutoff);
}

function pruneIpMapIfNeeded(map: Map<string, number[]>, cutoff: number): void {
  if (map.size <= MAX_TRACKED_IPS) return;
  for (const [key, list] of map.entries()) {
    const active = pruneTimestamps(list, cutoff);
    if (active.length === 0) {
      map.delete(key);
    } else {
      map.set(key, active);
    }
  }
  if (map.size > MAX_TRACKED_IPS) {
    const firstKey = map.keys().next().value;
    if (firstKey !== undefined) {
      map.delete(firstKey);
    }
  }
}

export function extractClientIp(request: Request): string {
  // Prefer proxy-authenticated headers (Vercel / reverse proxy) before generic x-forwarded-for
  const vercelForwarded = request.headers.get('x-vercel-forwarded-for');
  if (vercelForwarded) {
    const first = vercelForwarded.split(',')[0]?.trim();
    if (first) return first;
  }

  const realIp = request.headers.get('x-real-ip')?.trim();
  if (realIp) return realIp;

  const forwarded = request.headers.get('x-forwarded-for');
  if (forwarded) {
    const first = forwarded.split(',')[0]?.trim();
    if (first) return first;
  }

  return 'local-client';
}

export function markUpstreamFreeQuotaExhausted(now = Date.now()): void {
  upstreamQuotaPausedUntil = Math.max(upstreamQuotaPausedUntil, now + UPSTREAM_QUOTA_COOLDOWN_MS);
}

export function checkAuditRateLimit(clientKey: string, now = Date.now()): RateLimitDecision {
  if (now < upstreamQuotaPausedUntil) {
    const retryAfterSeconds = Math.max(1, Math.ceil((upstreamQuotaPausedUntil - now) / 1000));
    return {
      allowed: false,
      code: 'FREE_QUOTA_EXHAUSTED',
      retryAfterSeconds,
      message: `Free-tier Gemini API quota was recently exhausted. Requests are paused for ${retryAfterSeconds}s with zero paid fallback.`,
    };
  }

  globalDayTimestamps = pruneTimestamps(globalDayTimestamps, now - GLOBAL_DAY_MS);
  if (globalDayTimestamps.length >= GLOBAL_MAX_PER_DAY) {
    const oldest = globalDayTimestamps[0] ?? now;
    const retryAfterSeconds = Math.max(1, Math.ceil((oldest + GLOBAL_DAY_MS - now) / 1000));
    return {
      allowed: false,
      code: 'FREE_QUOTA_EXHAUSTED',
      retryAfterSeconds,
      message:
        'Daily free-tier safety limit reached (200 requests/day). Requests are stopped to prevent quota exhaustion or charges.',
    };
  }

  globalMinuteTimestamps = pruneTimestamps(globalMinuteTimestamps, now - GLOBAL_MINUTE_MS);
  if (globalMinuteTimestamps.length >= GLOBAL_MAX_PER_MINUTE) {
    const oldest = globalMinuteTimestamps[0] ?? now;
    const retryAfterSeconds = Math.max(1, Math.ceil((oldest + GLOBAL_MINUTE_MS - now) / 1000));
    return {
      allowed: false,
      code: 'RATE_LIMITED',
      retryAfterSeconds,
      message: `Server free-tier burst limit reached. Please wait ${retryAfterSeconds}s before retrying.`,
    };
  }

  pruneIpMapIfNeeded(ipMinuteTimestamps, now - PER_IP_WINDOW_MS);
  const ipMin = pruneTimestamps(ipMinuteTimestamps.get(clientKey) ?? [], now - PER_IP_WINDOW_MS);
  if (ipMin.length >= PER_IP_MAX_PER_MINUTE) {
    ipMinuteTimestamps.set(clientKey, ipMin);
    const oldest = ipMin[0] ?? now;
    const retryAfterSeconds = Math.max(1, Math.ceil((oldest + PER_IP_WINDOW_MS - now) / 1000));
    return {
      allowed: false,
      code: 'RATE_LIMITED',
      retryAfterSeconds,
      message: `Rate limit exceeded (max ${PER_IP_MAX_PER_MINUTE} audits/minute). Please wait ${retryAfterSeconds}s.`,
    };
  }

  pruneIpMapIfNeeded(ipHourTimestamps, now - PER_IP_HOUR_MS);
  const ipHr = pruneTimestamps(ipHourTimestamps.get(clientKey) ?? [], now - PER_IP_HOUR_MS);
  if (ipHr.length >= PER_IP_MAX_PER_HOUR) {
    ipHourTimestamps.set(clientKey, ipHr);
    const oldest = ipHr[0] ?? now;
    const retryAfterSeconds = Math.max(1, Math.ceil((oldest + PER_IP_HOUR_MS - now) / 1000));
    return {
      allowed: false,
      code: 'RATE_LIMITED',
      retryAfterSeconds,
      message: `Hourly audit limit reached (max ${PER_IP_MAX_PER_HOUR}/hour). Please try again later.`,
    };
  }

  // Record accepted request
  ipMin.push(now);
  ipHr.push(now);
  ipMinuteTimestamps.set(clientKey, ipMin);
  ipHourTimestamps.set(clientKey, ipHr);
  globalMinuteTimestamps.push(now);
  globalDayTimestamps.push(now);

  return { allowed: true };
}

export function resetRateLimiterForTests(): void {
  ipMinuteTimestamps.clear();
  ipHourTimestamps.clear();
  globalMinuteTimestamps = [];
  globalDayTimestamps = [];
  upstreamQuotaPausedUntil = 0;
}
