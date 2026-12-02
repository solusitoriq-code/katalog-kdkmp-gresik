import {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  useMemo,
} from 'react';
import {
  getAdminSession,
  onAdminAuthStateChange,
  getAdminProfile,
  signInAdmin,
  signOutAdmin,
  resetAdminPassword,
  updateAdminPassword,
} from '../lib/api';

const SELECTED_VILLAGE_STORAGE_KEY = 'kdkmp:admin:selected_village_id';

function readStoredVillageId() {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage.getItem(SELECTED_VILLAGE_STORAGE_KEY) || '';
    }
  } catch {
    // ignore
  }
  return '';
}

function writeStoredVillageId(villageId) {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      if (villageId) {
        window.localStorage.setItem(SELECTED_VILLAGE_STORAGE_KEY, villageId);
      } else {
        window.localStorage.removeItem(SELECTED_VILLAGE_STORAGE_KEY);
      }
    }
  } catch {
    // ignore
  }
}

const AuthContext = createContext(null);

// eslint-disable-next-line react-refresh/only-export-components
export function createAuthProfileCoordinator({
  fetchProfile,
  onSession,
  onProfile,
  onClear,
  onLoading,
  initialLoadedKey = null,
}) {
  let loadedKey = initialLoadedKey;
  let inFlight = null;
  let epoch = 0;

  const clear = () => {
    epoch += 1;
    loadedKey = null;
    inFlight = null;
    onClear();
    onLoading(false);
  };

  const load = async (targetSession, { force = false } = {}) => {
    if (!targetSession?.user?.id) {
      clear();
      return null;
    }

    const uid = String(targetSession.user.id);
    const isDemo = Boolean(targetSession.is_demo);
    const key = `${isDemo ? 'demo' : 'live'}:${uid}`;

    onSession(targetSession);

    if (!force) {
      if (loadedKey === key) {
        onLoading(false);
        return null;
      }
      if (inFlight?.key === key) {
        return inFlight.promise;
      }
    }

    const requestEpoch = ++epoch;
    if (force) {
      loadedKey = null;
      inFlight = null;
    }

    const promise = Promise.resolve()
      .then(() => fetchProfile(uid, { isDemo, force }))
      .then((profile) => {
        if (requestEpoch !== epoch) return null;
        loadedKey = key;
        onProfile(profile ?? { admin: null, villages: [] });
        return profile ?? { admin: null, villages: [] };
      })
      .catch(() => {
        if (requestEpoch !== epoch) return null;
        loadedKey = null;
        onProfile({ admin: null, villages: [] });
        return null;
      })
      .finally(() => {
        if (inFlight?.promise === promise) {
          inFlight = null;
        }
        if (requestEpoch === epoch) {
          onLoading(false);
        }
      });

    inFlight = { key, epoch: requestEpoch, promise };
    return promise;
  };

  return { load, clear };
}

// eslint-disable-next-line react-refresh/only-export-components
export function subscribeAuthSession({
  getSession,
  onAuthStateChange,
  coordinator,
  isMounted = () => true,
}) {
  let authEventReceived = false;

  Promise.resolve()
    .then(() => getSession())
    .then((currentSession) => {
      if (!isMounted()) return null;
      if (!currentSession && authEventReceived) return null;
      return coordinator.load(currentSession, { event: 'INITIAL_SESSION' });
    })
    .catch(() => {
      if (!isMounted()) return;
      if (authEventReceived) return;
      coordinator.clear();
    });

  return onAuthStateChange((nextSession, event) => {
    if (!isMounted()) return;
    authEventReceived = true;
    coordinator.load(nextSession, { event });
  });
}

export function AuthProvider({ children, initialState = null }) {
  const [session, setSession] = useState(() => initialState?.session ?? null);
  const [admin, setAdmin] = useState(() => initialState?.admin ?? null);
  const [villages, setVillages] = useState(() => initialState?.villages ?? []);
  const [selectedSuperVillageId, setSelectedSuperVillageId] = useState(() => {
    if (initialState?.selectedVillageId) return initialState.selectedVillageId;
    return readStoredVillageId();
  });
  const [isLoading, setIsLoading] = useState(() =>
    initialState ? Boolean(initialState.isLoading) : true
  );

  const [coordinator] = useState(() => {
    const initialLoadedKey =
      initialState?.session?.user?.id && initialState?.admin
        ? `${initialState.session.is_demo ? 'demo' : 'live'}:${initialState.session.user.id}`
        : null;

    return createAuthProfileCoordinator({
      fetchProfile: (userId, opts) => getAdminProfile(userId, opts),
      onSession: (nextSession) => setSession(nextSession),
      onProfile: (profile) => {
        setAdmin(profile?.admin ?? null);
        setVillages(profile?.villages ?? []);
      },
      onClear: () => {
        setSession(null);
        setAdmin(null);
        setVillages([]);
      },
      onLoading: (loading) => setIsLoading(loading),
      initialLoadedKey,
    });
  });

  useEffect(() => {
    if (initialState) return undefined;

    let mounted = true;
    const unsubscribe = subscribeAuthSession({
      getSession: getAdminSession,
      onAuthStateChange: onAdminAuthStateChange,
      coordinator,
      isMounted: () => mounted,
    });

    return () => {
      mounted = false;
      unsubscribe();
    };
  }, [initialState, coordinator]);

  const role = admin?.role ?? null;

  const activeVillageId = useMemo(() => {
    if (!admin) return null;
    if (admin.role === 'village_admin') {
      return admin.village_id || null;
    }
    if (admin.role === 'super_admin') {
      if (
        selectedSuperVillageId &&
        villages.some((v) => v.id === selectedSuperVillageId)
      ) {
        return selectedSuperVillageId;
      }
      return villages[0]?.id ?? null;
    }
    return null;
  }, [admin, selectedSuperVillageId, villages]);

  const activeVillage = useMemo(() => {
    if (!activeVillageId) return null;
    return villages.find((v) => v.id === activeVillageId) ?? null;
  }, [activeVillageId, villages]);

  const setActiveVillageId = useCallback(
    (nextVillageId) => {
      if (role !== 'super_admin') return;
      const vid = String(nextVillageId ?? '').trim();
      setSelectedSuperVillageId(vid);
      writeStoredVillageId(vid);
    },
    [role]
  );

  const signIn = useCallback(
    async ({ email, password }) => {
      setIsLoading(true);
      try {
        const result = await signInAdmin({ email, password });
        await coordinator.load(result.session);
        return result;
      } catch (err) {
        setIsLoading(false);
        throw err;
      }
    },
    [coordinator]
  );

  const signOut = useCallback(async () => {
    await signOutAdmin();
    coordinator.clear();
    setSelectedSuperVillageId('');
  }, [coordinator]);

  const resetPassword = useCallback(async (email, options) => {
    return resetAdminPassword(email, options);
  }, []);

  const updatePassword = useCallback(async (newPassword, options) => {
    return updateAdminPassword(newPassword, options);
  }, []);

  const refreshProfile = useCallback(async () => {
    if (!session?.user?.id) return;
    await coordinator.load(session, { force: true });
  }, [session, coordinator]);

  const value = useMemo(
    () => ({
      session,
      user: session?.user ?? null,
      admin,
      role,
      villages,
      activeVillageId,
      activeVillage,
      setActiveVillageId,
      isLoading,
      signIn,
      signOut,
      resetPassword,
      updatePassword,
      refreshProfile,
    }),
    [
      session,
      admin,
      role,
      villages,
      activeVillageId,
      activeVillage,
      setActiveVillageId,
      isLoading,
      signIn,
      signOut,
      resetPassword,
      updatePassword,
      refreshProfile,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth harus digunakan di dalam AuthProvider.');
  }
  return ctx;
}

