export const SUPER_ADMIN_USER_ID = '00000000-0000-4000-9000-000000000001';

export const ORDER_STATUSES = ['pending', 'processing', 'completed', 'cancelled'];

export const DEMO_SESSION_KEY = 'kdkmp:demo_session';

export function readDemoSession() {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const raw = window.localStorage.getItem(DEMO_SESSION_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (parsed && parsed.user && parsed.user.id) {
        return parsed;
      }
    }
  } catch {
    // ignore storage errors
  }
  return null;
}
