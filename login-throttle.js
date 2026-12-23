export const MAX_FAILS = 6;
export const LOCK_MS = 15 * 60 * 1000;
export const GLOBAL_KEY = '__admin_account__';

export function sourceKey(req) {
  return req?.socket?.remoteAddress || 'unknown';
}

export function createAttemptLimiter({ now = () => Date.now() } = {}) {
  const attempts = new Map();

  function lockedFor(key) {
    const entry = attempts.get(key);
    const current = now();
    return entry && entry.until > current
      ? Math.ceil((entry.until - current) / 60000)
      : 0;
  }

  function recordFail(key) {
    const current = now();
    const entry = attempts.get(key) || { n: 0, until: 0 };
    entry.n = entry.until && entry.until < current ? 1 : entry.n + 1;
    if (entry.n >= MAX_FAILS) {
      entry.until = current + LOCK_MS;
      entry.n = 0;
    }
    entry.updatedAt = current;
    attempts.set(key, entry);
  }

  function prune() {
    const current = now();
    for (const [key, entry] of attempts) {
      if ((!entry.until || entry.until <= current) && current - (entry.updatedAt || 0) > LOCK_MS) {
        attempts.delete(key);
      }
    }
  }

  return {
    lockedFor,
    recordFail,
    prune,
    delete: key => attempts.delete(key),
    size: () => attempts.size,
  };
}

export function mayAttemptLogin(waitMinutes, credentialsValid) {
  return !waitMinutes || credentialsValid;
}
