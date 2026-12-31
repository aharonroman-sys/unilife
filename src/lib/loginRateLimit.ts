const STORAGE_KEY = 'unilife_auth_rate_limit_v1';
const WINDOW_MS = 15 * 60 * 1000; // 15 minutes
const FIRST_LOCK_THRESHOLD = 5;
const SECOND_LOCK_THRESHOLD = 8;
const FIRST_LOCK_MS = 60 * 1000; // 60 seconds
const SECOND_LOCK_MS = 5 * 60 * 1000; // 5 minutes

interface AttemptBucket {
  timestamps: number[];
  lockedUntil: number;
}

type RateLimitStore = Record<string, AttemptBucket>;

function readStore(): RateLimitStore {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as RateLimitStore;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writeStore(store: RateLimitStore): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
  } catch {
    // Ignore storage quota errors
  }
}

function bucketKeys(email?: string): string[] {
  const keys = ['__global__'];
  const clean = (email || '').trim().toLowerCase();
  if (clean) keys.push(`email:${clean}`);
  return keys;
}

function pruneBucket(bucket: AttemptBucket | undefined, now: number): AttemptBucket {
  if (!bucket) return { timestamps: [], lockedUntil: 0 };
  const timestamps = Array.isArray(bucket.timestamps)
    ? bucket.timestamps.filter((t) => typeof t === 'number' && now - t <= WINDOW_MS)
    : [];
  const lockedUntil =
    typeof bucket.lockedUntil === 'number' && bucket.lockedUntil > now ? bucket.lockedUntil : 0;
  return { timestamps, lockedUntil };
}

export function getLoginLockStatus(email?: string): {
  locked: boolean;
  remainingSeconds: number;
  recentAttempts: number;
} {
  const now = Date.now();
  const store = readStore();
  let maxLockedUntil = 0;
  let maxAttempts = 0;

  for (const key of bucketKeys(email)) {
    const bucket = pruneBucket(store[key], now);
    if (bucket.lockedUntil > maxLockedUntil) maxLockedUntil = bucket.lockedUntil;
    if (bucket.timestamps.length > maxAttempts) maxAttempts = bucket.timestamps.length;
  }

  const remainingMs = Math.max(0, maxLockedUntil - now);
  return {
    locked: remainingMs > 0,
    remainingSeconds: Math.ceil(remainingMs / 1000),
    recentAttempts: maxAttempts,
  };
}

export function recordFailedLoginAttempt(email?: string): {
  locked: boolean;
  remainingSeconds: number;
  attemptsRemainingBeforeLock: number;
} {
  const now = Date.now();
  const store = readStore();
  let maxLockedUntil = 0;
  let maxCount = 0;

  for (const key of bucketKeys(email)) {
    const bucket = pruneBucket(store[key], now);
    bucket.timestamps.push(now);
    const count = bucket.timestamps.length;
    if (count >= SECOND_LOCK_THRESHOLD) {
      bucket.lockedUntil = Math.max(bucket.lockedUntil, now + SECOND_LOCK_MS);
    } else if (count >= FIRST_LOCK_THRESHOLD) {
      bucket.lockedUntil = Math.max(bucket.lockedUntil, now + FIRST_LOCK_MS);
    }
    store[key] = bucket;
    if (bucket.lockedUntil > maxLockedUntil) maxLockedUntil = bucket.lockedUntil;
    if (count > maxCount) maxCount = count;
  }

  writeStore(store);

  const remainingMs = Math.max(0, maxLockedUntil - now);
  return {
    locked: remainingMs > 0,
    remainingSeconds: Math.ceil(remainingMs / 1000),
    attemptsRemainingBeforeLock: Math.max(0, FIRST_LOCK_THRESHOLD - maxCount),
  };
}

export function clearLoginFailures(email?: string): void {
  const store = readStore();
  for (const key of bucketKeys(email)) {
    delete store[key];
  }
  writeStore(store);
}
