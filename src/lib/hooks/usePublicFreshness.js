import { useEffect, useRef } from 'react';
import {
  CACHE_BUST_PREFIX,
  applyTtlJitter,
  getCacheEntry,
  isCacheRevalidating,
} from '../cache';

const DEMO_STORAGE_SYNC_KEYS = new Set([
  'kdkmp:demo_villages',
  'kdkmp:demo_subdistricts',
]);

function isRelevantStorageEvent(key, bustPrefixes) {
  if (!key) return false;
  if (DEMO_STORAGE_SYNC_KEYS.has(key)) return true;
  if (!key.startsWith(CACHE_BUST_PREFIX)) return false;
  const suffix = key.slice(CACHE_BUST_PREFIX.length);
  return bustPrefixes.some((prefix) => suffix === prefix || suffix.startsWith(prefix));
}

export function usePublicFreshness({
  enabled = true,
  hasData = false,
  cacheKey = '',
  bustPrefixes = [],
  mountStaleMs = 15_000,
  focusThrottleMs = 15_000,
  jitterRatio = 0.2,
  onSync,
  onStorageUpdate,
} = {}) {
  const onSyncRef = useRef(onSync);
  const onStorageUpdateRef = useRef(onStorageUpdate);

  useEffect(() => {
    onSyncRef.current = onSync;
    onStorageUpdateRef.current = onStorageUpdate;
  }, [onSync, onStorageUpdate]);

  const mountedSyncedKeyRef = useRef('');
  const lastSyncAtRef = useRef(0);
  const nextFocusSyncAtRef = useRef(0);

  // Sync when initial data came from a sessionStorage snapshot or stale cache entry
  useEffect(() => {
    if (!enabled || !hasData || !cacheKey) return;
    if (mountedSyncedKeyRef.current === cacheKey) return;
    mountedSyncedKeyRef.current = cacheKey;

    const nowMs = Date.now();
    const effectiveFocusMs = applyTtlJitter(focusThrottleMs, jitterRatio);
    if (isCacheRevalidating(cacheKey)) {
      lastSyncAtRef.current = nowMs;
      nextFocusSyncAtRef.current = nowMs + effectiveFocusMs;
      return;
    }

    const entry = getCacheEntry(cacheKey, nowMs, { allowStale: true });
    const effectiveMountMs = applyTtlJitter(mountStaleMs, jitterRatio);
    const isStaleOnMount =
      !entry ||
      entry.fromSession ||
      entry.isStale ||
      nowMs - (entry.cachedAt ?? 0) >= effectiveMountMs;

    if (isStaleOnMount) {
      lastSyncAtRef.current = nowMs;
      nextFocusSyncAtRef.current = nowMs + effectiveFocusMs;
      void onSyncRef.current?.();
    } else {
      const baseAt = entry.cachedAt ?? nowMs;
      lastSyncAtRef.current = baseAt;
      nextFocusSyncAtRef.current = baseAt + effectiveFocusMs;
    }
  }, [enabled, hasData, cacheKey, mountStaleMs, focusThrottleMs, jitterRatio]);

  // Revalidate when returning to tab or when another tab invalidates/updates cache
  useEffect(() => {
    if (!enabled || typeof window === 'undefined') return undefined;

    const triggerFocusSync = () => {
      const nowMs = Date.now();
      const minAllowedAt =
        nextFocusSyncAtRef.current || lastSyncAtRef.current + focusThrottleMs;
      if (nowMs < minAllowedAt) return;
      if (cacheKey && isCacheRevalidating(cacheKey)) {
        lastSyncAtRef.current = nowMs;
        nextFocusSyncAtRef.current =
          nowMs + applyTtlJitter(focusThrottleMs, jitterRatio);
        return;
      }
      lastSyncAtRef.current = nowMs;
      nextFocusSyncAtRef.current =
        nowMs + applyTtlJitter(focusThrottleMs, jitterRatio);
      void onSyncRef.current?.();
    };

    const handleVisibilityChange = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
        triggerFocusSync();
      }
    };

    const handleStorage = (event) => {
      if (!isRelevantStorageEvent(event?.key, bustPrefixes)) return;
      const nowMs = Date.now();
      lastSyncAtRef.current = nowMs;
      nextFocusSyncAtRef.current =
        nowMs + applyTtlJitter(focusThrottleMs, jitterRatio);
      if (onStorageUpdateRef.current) {
        void onStorageUpdateRef.current(event);
      } else {
        void onSyncRef.current?.();
      }
    };

    window.addEventListener('focus', triggerFocusSync);
    window.addEventListener('storage', handleStorage);
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', handleVisibilityChange);
    }

    return () => {
      window.removeEventListener('focus', triggerFocusSync);
      window.removeEventListener('storage', handleStorage);
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', handleVisibilityChange);
      }
    };
  }, [enabled, cacheKey, focusThrottleMs, jitterRatio, bustPrefixes]);
}

export default usePublicFreshness;
