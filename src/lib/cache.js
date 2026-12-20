export const DEFAULT_TTL_MS = 5 * 60 * 1000;
export const CACHE_BUST_PREFIX = 'kdkmp_cache_bust:';
const STORAGE_PREFIX = 'kdkmp_cache:';
const SHARED_BUST_PREFIXES = ['catalog:', 'directory:', 'subdistricts:'];

const memoryCache = new Map();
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

function isEntryFresh(key, entry, now) {
  if (!entry || typeof entry.expiresAt !== 'number' || entry.expiresAt <= now) {
    return false;
  }
  const bustPrefix = resolveSharedBustPrefix(key);
  if (bustPrefix) {
    const activeToken = readBustToken(bustPrefix);
    if ((entry.bustToken ?? null) !== activeToken) {
      return false;
    }
  }
  return true;
}

function clearLocalCacheEntries() {
  memoryCache.clear();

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

export function getCacheEntry(key, now = Date.now()) {
  if (!key) return undefined;

  const memEntry = memoryCache.get(key);
  if (memEntry) {
    if (isEntryFresh(key, memEntry, now)) {
      return {
        data: memEntry.data,
        cachedAt: memEntry.cachedAt ?? now,
        expiresAt: memEntry.expiresAt,
        source: 'memory',
        fromSession: Boolean(memEntry.fromSession),
      };
    }
    memoryCache.delete(key);
  }

  const storage = getSessionStorage();
  if (!storage) return undefined;

  try {
    const raw = storage.getItem(STORAGE_PREFIX + key);
    if (!raw) return undefined;

    const parsed = JSON.parse(raw);
    if (isEntryFresh(key, parsed, now)) {
      memoryCache.set(key, { ...parsed, fromSession: true });
      return {
        data: parsed.data,
        cachedAt: parsed.cachedAt ?? now,
        expiresAt: parsed.expiresAt,
        source: 'session',
        fromSession: true,
      };
    }

    storage.removeItem(STORAGE_PREFIX + key);
  } catch {
    // Ignore invalid JSON or storage errors
  }

  return undefined;
}

export function getCache(key, now = Date.now()) {
  return getCacheEntry(key, now)?.data;
}

export function setCache(key, data, ttlMs = DEFAULT_TTL_MS, now = Date.now()) {
  if (!key) return data;

  const bustPrefix = resolveSharedBustPrefix(key);
  const entry = {
    data,
    cachedAt: now,
    expiresAt: now + ttlMs,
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

export async function withCache(
  key,
  fetcher,
  { ttlMs = DEFAULT_TTL_MS, force = false } = {}
) {
  if (!force) {
    const cached = getCache(key);
    if (cached !== undefined) {
      return cached;
    }
  }

  const result = await fetcher();
  if (result !== undefined && result !== null) {
    setCache(key, result, ttlMs);
  }
  return result;
}

