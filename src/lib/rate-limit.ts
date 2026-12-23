interface RateLimitEntry {
  count: number;
  resetAt: number;
}

export const WINDOW_MS = 60_000;
export const MAX_ATTEMPTS_PER_IP = 10;

declare global {
  // eslint-disable-next-line no-var
  var __medKlinikaRateLimits: Map<string, RateLimitEntry> | undefined;
}

function getStore(): Map<string, RateLimitEntry> {
  if (!globalThis.__medKlinikaRateLimits) {
    globalThis.__medKlinikaRateLimits = new Map();
  }
  return globalThis.__medKlinikaRateLimits;
}

export function checkIpRateLimit(ip: string): {
  allowed: boolean;
  count: number;
  limit: number;
  retryAfterSeconds: number;
} {
  const store = getStore();
  const now = Date.now();
  const current = store.get(ip);

  if (!current || now >= current.resetAt) {
    store.set(ip, { count: 1, resetAt: now + WINDOW_MS });
    return {
      allowed: true,
      count: 1,
      limit: MAX_ATTEMPTS_PER_IP,
      retryAfterSeconds: Math.ceil(WINDOW_MS / 1000),
    };
  }

  current.count += 1;
  store.set(ip, current);
  const retryAfterSeconds = Math.max(1, Math.ceil((current.resetAt - now) / 1000));

  return {
    allowed: current.count <= MAX_ATTEMPTS_PER_IP,
    count: current.count,
    limit: MAX_ATTEMPTS_PER_IP,
    retryAfterSeconds,
  };
}

export function resetIpRateLimits(): void {
  getStore().clear();
}

export function getClientIp(req: Request): string {
  const forwarded = req.headers.get('x-forwarded-for');
  if (forwarded) {
    const first = forwarded.split(',')[0]?.trim();
    if (first) return first;
  }
  return req.headers.get('x-real-ip')?.trim() || '127.0.0.1';
}
