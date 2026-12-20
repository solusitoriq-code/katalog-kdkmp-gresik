export const DEFAULT_TTL_MS = 5 * 60 * 1000;
export const DEFAULT_STALE_TTL_MS = 10 * 60 * 1000;
export const DEFAULT_JITTER_RATIO = 0.15;
export const CACHE_BUST_PREFIX = 'kdkmp_cache_bust:';
const STORAGE_PREFIX = 'kdkmp_cache:';
const SHARED_BUST_PREFIXES = ['catalog:', 'directory:', 'subdistricts:'];

const memoryCache = new Map();
const inFlightRequests = new Map();
let bustSequence = 0;

function getSessionStorage() {
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      return window.sessionStorage;
    }
  } catch {
    // Ignore storage access errors (private mode / SSR)
  }
  return null;
}

function getLocalStorage() {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    // Ignore storage access errors (private mode / SSR)
  }
  return null;
}

function resolveSharedBustPrefix(keyOrPrefix) {
  const raw = String(keyOrPrefix ?? '');
  if (!raw) return null;
  for (const prefix of SHARED_BUST_PREFIXES) {
    if (raw === prefix || raw.startsWith(prefix)) {
      return prefix;
    }
  }
  return null;
}

function readBustToken(prefix) {
  if (!prefix) return null;
  const ls = getLocalStorage();
  if (!ls) return null;
  try {
    return ls.getItem(CACHE_BUST_PREFIX + prefix) || null;
  } catch {
    return null;
  }
}

function bumpBustToken(prefix) {
  if (!prefix) return null;
  const ls = getLocalStorage();
  if (!ls) return null;
  bustSequence += 1;
  const token = `${Date.now()}:${bustSequence}:${Math.random().toString(36).slice(2, 6)}`;
  try {
    ls.setItem(CACHE_BUST_PREFIX + prefix, token);
  } catch {
    // Ignore storage errors
  }
  return token;
}

export function applyTtlJitter(
  ttlMs,
  jitterRatio = DEFAULT_JITTER_RATIO,
  randomFn = Math.random
) {
  const base = Number(ttlMs);
  if (!Number.isFinite(base) || base <= 0) return 0;
  const ratio = Math.min(0.5, Math.max(0, Number(jitterRatio) || 0));
  if (ratio <= 0) return Math.round(base);
  const rand = typeof randomFn === 'function' ? Number(randomFn()) : 0.5;
  const clampedRand = Number.isFinite(rand) ? Math.min(1, Math.max(0, rand)) : 0.5;
  const factor = 1 + (clampedRand * 2 - 1) * ratio;
  return Math.max(1, Math.round(base * factor));
}

function hasValidBustToken(key, entry) {
  const bustPrefix = resolveSharedBustPrefix(key);
  if (!bustPrefix) return true;
  const activeToken = readBustToken(bustPrefix);
  return (entry?.bustToken ?? null) === activeToken;
}

function evaluateEntryState(key, entry, now) {
  if (!entry || typeof entry.expiresAt !== 'number') {
    return 'invalid';
  }
  if (!hasValidBustToken(key, entry)) {
    return 'invalid';
  }
  if (entry.expiresAt > now) {
    return 'fresh';
  }
  const staleUntil =
    typeof entry.staleUntil === 'number' ? entry.staleUntil : entry.expiresAt;
  if (staleUntil > now) {
    return 'stale';
  }
  return 'expired';
}

function formatCacheEntry(entry, now, { source, fromSession, isStale }) {
  return {
    data: entry.data,
    cachedAt: entry.cachedAt ?? now,
    expiresAt: entry.expiresAt,
    staleUntil:
      typeof entry.staleUntil === 'number' ? entry.staleUntil : entry.expiresAt,
    source,
    fromSession,
    isStale,
  };
}

function removeFromSessionStorage(key) {
  const storage = getSessionStorage();
  if (!storage) return;
  try {
    storage.removeItem(STORAGE_PREFIX + key);
  } catch {
    // Ignore storage errors
  }
}

function clearInFlightEntries(keyOrPrefix) {
  if (!keyOrPrefix) {
    inFlightRequests.clear();
    return;
  }
  for (const k of Array.from(inFlightRequests.keys())) {
    if (k === keyOrPrefix || k.startsWith(keyOrPrefix)) {
      inFlightRequests.delete(k);
    }
  }
}

function clearLocalCacheEntries() {
  memoryCache.clear();
  clearInFlightEntries();

  const storage = getSessionStorage();
  if (storage) {
    try {
      const keysToDelete = [];
      for (let i = 0; i < storage.length; i += 1) {
        const storageKey = storage.key(i);
        if (storageKey && storageKey.startsWith(STORAGE_PREFIX)) {
          keysToDelete.push(storageKey);
        }
      }
      keysToDelete.forEach((k) => storage.removeItem(k));
    } catch {
      // Ignore storage errors
    }
  }
}

export function isCacheRevalidating(key) {
  return Boolean(key && inFlightRequests.has(key));
}

export function getCacheEntry(
  key,
  now = Date.now(),
  { allowStale = false } = {}
) {
  if (!key) return undefined;

  const memEntry = memoryCache.get(key);
  if (memEntry) {
    const state = evaluateEntryState(key, memEntry, now);
    if (state === 'fresh') {
      return formatCacheEntry(memEntry, now, {
        source: 'memory',
        fromSession: Boolean(memEntry.fromSession),
        isStale: false,
      });
    }
    if (state === 'stale') {
      return allowStale
        ? formatCacheEntry(memEntry, now, {
            source: 'memory',
            fromSession: Boolean(memEntry.fromSession),
            isStale: true,
          })
        : undefined;
    }
    memoryCache.delete(key);
    removeFromSessionStorage(key);
    return undefined;
  }

  const storage = getSessionStorage();
  if (!storage) return undefined;

  try {
    const raw = storage.getItem(STORAGE_PREFIX + key);
    if (!raw) return undefined;

    const parsed = JSON.parse(raw);
    const state = evaluateEntryState(key, parsed, now);
    if (state === 'fresh' || state === 'stale') {
      memoryCache.set(key, { ...parsed, fromSession: true });
      if (state === 'stale' && !allowStale) {
        return undefined;
      }
      return formatCacheEntry(parsed, now, {
        source: 'session',
        fromSession: true,
        isStale: state === 'stale',
      });
    }

    storage.removeItem(STORAGE_PREFIX + key);
  } catch {
    // Ignore invalid JSON or storage errors
  }

  return undefined;
}

export function getCache(key, now = Date.now(), options = undefined) {
  return getCacheEntry(key, now, options)?.data;
}

export function setCache(
  key,
  data,
  ttlMs = DEFAULT_TTL_MS,
  now = Date.now(),
  { staleTtlMs = 0 } = {}
) {
  if (!key) return data;

  const bustPrefix = resolveSharedBustPrefix(key);
  const safeTtlMs = Math.max(0, Number(ttlMs) || 0);
  const safeStaleMs = Math.max(0, Number(staleTtlMs) || 0);
  const expiresAt = now + safeTtlMs;
  const entry = {
    data,
    cachedAt: now,
    expiresAt,
    staleUntil: expiresAt + safeStaleMs,
    bustToken: readBustToken(bustPrefix),
  };

  memoryCache.set(key, { ...entry, fromSession: false });

  const storage = getSessionStorage();
  if (storage) {
    try {
      storage.setItem(STORAGE_PREFIX + key, JSON.stringify(entry));
    } catch {
      // Ignore quota exceeded or storage restrictions
    }
  }

  return data;
}

export function invalidateCache(keyOrPrefix) {
  if (!keyOrPrefix) {
    SHARED_BUST_PREFIXES.forEach((prefix) => bumpBustToken(prefix));
    clearLocalCacheEntries();
    return;
  }

  const bustPrefix = resolveSharedBustPrefix(keyOrPrefix);
  if (bustPrefix) {
    bumpBustToken(bustPrefix);
  }

  clearInFlightEntries(keyOrPrefix);

  for (const k of Array.from(memoryCache.keys())) {
    if (k === keyOrPrefix || k.startsWith(keyOrPrefix)) {
      memoryCache.delete(k);
    }
  }

  const storage = getSessionStorage();
  if (storage) {
    try {
      const keysToDelete = [];
      for (let i = 0; i < storage.length; i += 1) {
        const storageKey = storage.key(i);
        if (storageKey && storageKey.startsWith(STORAGE_PREFIX)) {
          const rawKey = storageKey.slice(STORAGE_PREFIX.length);
          if (rawKey === keyOrPrefix || rawKey.startsWith(keyOrPrefix)) {
            keysToDelete.push(storageKey);
          }
        }
      }
      keysToDelete.forEach((k) => storage.removeItem(k));
    } catch {
      // Ignore storage errors
    }
  }
}

export function clearCache() {
  clearLocalCacheEntries();

  const ls = getLocalStorage();
  if (ls) {
    try {
      SHARED_BUST_PREFIXES.forEach((prefix) =>
        ls.removeItem(CACHE_BUST_PREFIX + prefix)
      );
    } catch {
      // Ignore storage errors
    }
  }
}

function startCacheFlight(
  key,
  fetcher,
  { ttlMs, staleTtlMs, jitterRatio, isBackground, onRevalidate }
) {
  const bustPrefix = resolveSharedBustPrefix(key);
  const startBustToken = readBustToken(bustPrefix);
  const flightToken = Symbol(key || 'cache');
  const listeners = new Set();
  if (typeof onRevalidate === 'function') {
    listeners.add(onRevalidate);
  }

  const promise = (async () => {
    try {
      const result = await fetcher();
      const activeFlight = key ? inFlightRequests.get(key) : null;
      const isCurrentFlight = !key || activeFlight?.token === flightToken;
      const bustMatches =
        !bustPrefix || readBustToken(bustPrefix) === startBustToken;

      if (
        key &&
        isCurrentFlight &&
        bustMatches &&
        result !== undefined &&
        result !== null
      ) {
        const effectiveTtlMs = applyTtlJitter(ttlMs, jitterRatio);
        setCache(key, result, effectiveTtlMs, Date.now(), { staleTtlMs });
        if (isBackground && listeners.size > 0) {
          for (const listener of listeners) {
            try {
              listener(result);
            } catch {
              // Ignore background listener errors
            }
          }
        }
      }

      return result;
    } finally {
      if (key && inFlightRequests.get(key)?.token === flightToken) {
        inFlightRequests.delete(key);
      }
    }
  })();

  if (key) {
    inFlightRequests.set(key, {
      promise,
      token: flightToken,
      listeners,
    });
  }

  return promise;
}

export async function withCache(
  key,
  fetcher,
  {
    ttlMs = DEFAULT_TTL_MS,
    staleTtlMs,
    staleWhileRevalidate = false,
    jitterRatio = DEFAULT_JITTER_RATIO,
    force = false,
    onRevalidate,
  } = {}
) {
  const resolvedStaleTtlMs =
    typeof staleTtlMs === 'number'
      ? Math.max(0, staleTtlMs)
      : staleWhileRevalidate
      ? DEFAULT_STALE_TTL_MS
      : 0;

  if (!key) {
    return fetcher();
  }

  if (!force) {
    const allowStale = resolvedStaleTtlMs > 0;
    const entry = getCacheEntry(key, Date.now(), { allowStale });
    if (entry && !entry.isStale) {
      return entry.data;
    }

    if (entry && entry.isStale) {
      const existingFlight = inFlightRequests.get(key);
      if (existingFlight) {
        if (typeof onRevalidate === 'function') {
          existingFlight.listeners.add(onRevalidate);
        }
      } else {
        void startCacheFlight(key, fetcher, {
          ttlMs,
          staleTtlMs: resolvedStaleTtlMs,
          jitterRatio,
          isBackground: true,
          onRevalidate,
        }).catch(() => {});
      }
      return entry.data;
    }

    const existingFlight = inFlightRequests.get(key);
    if (existingFlight) {
      return existingFlight.promise;
    }
  }

  return startCacheFlight(key, fetcher, {
    ttlMs,
    staleTtlMs: resolvedStaleTtlMs,
    jitterRatio,
    isBackground: false,
    onRevalidate,
  });
}

