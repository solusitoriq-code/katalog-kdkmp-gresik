import { useEffect, useState } from 'react';

export function useLiveClock({ enabled = true, intervalMs = 30_000 } = {}) {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    if (!enabled || typeof window === 'undefined') {
      return undefined;
    }

    const updateNow = () => {
      setNow(new Date());
    };

    const handleVisibilityChange = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
        updateNow();
      }
    };

    const timerId = window.setInterval(updateNow, intervalMs);
    window.addEventListener('focus', updateNow);
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', handleVisibilityChange);
    }

    return () => {
      window.clearInterval(timerId);
      window.removeEventListener('focus', updateNow);
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', handleVisibilityChange);
      }
    };
  }, [enabled, intervalMs]);

  return now;
}

export default useLiveClock;
