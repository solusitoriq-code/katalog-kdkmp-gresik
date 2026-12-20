import { useSyncExternalStore } from 'react';

export const PUBLIC_MANIFEST_HREF = '/manifest.json';
export const ADMIN_MANIFEST_HREF = '/admin-manifest.json';
export const PUBLIC_APPLE_TITLE = 'Katalog KDKMP';
export const ADMIN_APPLE_TITLE = 'Admin KDKMP';
export const ADMIN_DOCUMENT_TITLE = 'Admin KDKMP Gresik';
export const SERVICE_WORKER_PATH = '/sw.js';

const SERVER_SNAPSHOT = Object.freeze({
  canPrompt: false,
  isStandalone: false,
  isInstalled: false,
});

const listeners = new Set();
let listenersAttached = false;
let deferredPrompt = null;
let promptCapturedForAdmin = false;
let isStandaloneState = false;
let isInstalledState = false;
let cachedSnapshot = SERVER_SNAPSHOT;

function refreshSnapshot() {
  const nextCanPrompt = Boolean(deferredPrompt);
  if (
    cachedSnapshot.canPrompt === nextCanPrompt &&
    cachedSnapshot.isStandalone === isStandaloneState &&
    cachedSnapshot.isInstalled === isInstalledState
  ) {
    return;
  }
  cachedSnapshot = Object.freeze({
    canPrompt: nextCanPrompt,
    isStandalone: isStandaloneState,
    isInstalled: isInstalledState,
  });
}

function notifyListeners() {
  refreshSnapshot();
  listeners.forEach((listener) => {
    try {
      listener();
    } catch {
      // Ignore subscriber error
    }
  });
}

export function isAdminRoutePath(pathname) {
  return /^\/admin(?:\/|$)/.test(String(pathname ?? '').trim());
}

export function isStandaloneMode(
  win = typeof window !== 'undefined' ? window : null
) {
  if (!win) return false;
  if (win.navigator?.standalone === true) return true;
  if (typeof win.matchMedia === 'function') {
    if (
      win.matchMedia('(display-mode: standalone)').matches ||
      win.matchMedia('(display-mode: window-controls-overlay)').matches
    ) {
      return true;
    }
  }
  return false;
}

export function detectPwaPlatform(userAgent, maxTouchPoints = 0) {
  const ua = String(userAgent ?? '');
  const touchPoints = Number(maxTouchPoints ?? 0);

  const isAppleHandheld = /iphone|ipad|ipod/i.test(ua);
  const isIpadDesktopUa = /macintosh/i.test(ua) && touchPoints > 1;
  const isIos = isAppleHandheld || isIpadDesktopUa;

  let os = 'desktop';
  if (isIos) {
    os = 'ios';
  } else if (/android/i.test(ua)) {
    os = 'android';
  } else if (/macintosh|mac os x/i.test(ua)) {
    os = 'macos';
  } else if (/windows/i.test(ua)) {
    os = 'windows';
  } else if (/linux|cros/i.test(ua)) {
    os = 'linux';
  }

  let browser = 'other';
  if (/edg(?:a|ios|e)?\//i.test(ua)) {
    browser = 'edge';
  } else if (/samsungbrowser\//i.test(ua)) {
    browser = 'samsung';
  } else if (/fxios|firefox\//i.test(ua)) {
    browser = 'firefox';
  } else if (/opr\/|opera/i.test(ua)) {
    browser = 'opera';
  } else if (/crios|chrome\//i.test(ua) && !/edg/i.test(ua)) {
    browser = 'chrome';
  } else if (/safari/i.test(ua) && !/chrome|crios|chromium|android/i.test(ua)) {
    browser = 'safari';
  }

  const isInApp = /\b(?:FBAN|FBAV|Instagram|Line|MicroMessenger|wv)\b/i.test(ua);

  return { os, browser, isInApp };
}

export function getInstallInstructions(platform = {}) {
  const { os = 'desktop', browser = 'other', isInApp = false } = platform;

  if (os === 'ios') {
    return {
      title: 'Instal di iPhone / iPad',
      steps: [
        'Ketuk ikon Bagikan (Share) di bilah browser.',
        'Pilih "Tambahkan ke Layar Utama" (Add to Home Screen).',
        'Ketuk "Tambah" di pojok kanan atas.',
      ],
      note:
        browser !== 'safari'
          ? 'Jika opsi belum muncul, buka halaman ini di Safari lalu ulangi langkah di atas. Setelah dibuka dari Layar Utama, masuk kembali 1 kali.'
          : 'Setelah dibuka dari Layar Utama, masuk kembali 1 kali agar sesi tersimpan di aplikasi.',
    };
  }

  if (os === 'android') {
    if (isInApp) {
      return {
        title: 'Buka di Chrome untuk Instal',
        steps: [
          'Ketuk menu ⋮ di pojok kanan atas browser ini.',
          'Pilih "Buka di Chrome" (atau browser utama).',
          'Setelah terbuka di Chrome, ketuk tombol "Instal" di dasbor.',
        ],
        note: '',
      };
    }
    return {
      title: 'Instal di Android',
      steps: [
        'Ketuk menu ⋮ di pojok kanan atas browser.',
        'Pilih "Instal aplikasi" atau "Tambahkan ke layar utama".',
        'Ketuk "Instal" untuk menambahkan ke layar utama.',
      ],
      note: '',
    };
  }

  if (os === 'macos' && browser === 'safari') {
    return {
      title: 'Instal di Laptop (Safari)',
      steps: [
        'Klik menu "File" di bilah atas Safari atau ikon Bagikan.',
        'Pilih "Tambahkan ke Dock" (Add to Dock).',
        'Klik "Tambahkan" untuk menyimpan ke Dock.',
      ],
      note: '',
    };
  }

  if (browser === 'firefox') {
    return {
      title: 'Gunakan Chrome atau Edge di Laptop',
      steps: [
        'Firefox desktop belum mendukung instalasi aplikasi web secara langsung.',
        'Buka halaman dasbor ini menggunakan Google Chrome atau Microsoft Edge.',
        'Klik tombol "Instal Aplikasi" di kanan atas dasbor.',
      ],
      note: '',
    };
  }

  return {
    title: 'Instal di Laptop',
    steps: [
      'Klik ikon Instal di ujung kanan bilah alamat browser, atau buka menu ⋮.',
      'Pilih "Instal Admin KDKMP" (atau "Simpan dan bagikan" → "Instal").',
      'Klik "Instal" untuk memasang aplikasi ke desktop.',
    ],
    note: '',
  };
}

export function syncDocumentPwaMeta(
  pathname,
  doc = typeof document !== 'undefined' ? document : null
) {
  const isAdmin = isAdminRoutePath(pathname);

  if (doc) {
    const manifestLink =
      doc.getElementById?.('app-manifest') ||
      doc.querySelector?.('link[rel="manifest"]');
    if (manifestLink) {
      const targetHref = isAdmin ? ADMIN_MANIFEST_HREF : PUBLIC_MANIFEST_HREF;
      if (manifestLink.getAttribute('href') !== targetHref) {
        manifestLink.setAttribute('href', targetHref);
      }
    }

    const appleTitle = doc.querySelector?.('meta[name="apple-mobile-web-app-title"]');
    if (appleTitle) {
      const targetTitle = isAdmin ? ADMIN_APPLE_TITLE : PUBLIC_APPLE_TITLE;
      if (appleTitle.getAttribute('content') !== targetTitle) {
        appleTitle.setAttribute('content', targetTitle);
      }
    }

    if (isAdmin && doc.title !== ADMIN_DOCUMENT_TITLE) {
      doc.title = ADMIN_DOCUMENT_TITLE;
    }
  }

  if (deferredPrompt && promptCapturedForAdmin !== isAdmin) {
    deferredPrompt = null;
    notifyListeners();
  }
}

export function initPwaInstallListener(
  win = typeof window !== 'undefined' ? window : null
) {
  if (!win) return;

  isStandaloneState = isStandaloneMode(win);
  refreshSnapshot();

  if (listenersAttached) return;
  listenersAttached = true;

  win.addEventListener?.('beforeinstallprompt', (event) => {
    event?.preventDefault?.();
    deferredPrompt = event || null;
    promptCapturedForAdmin = isAdminRoutePath(win.location?.pathname);
    notifyListeners();
  });

  win.addEventListener?.('appinstalled', () => {
    deferredPrompt = null;
    isInstalledState = true;
    notifyListeners();
  });

  if (typeof win.matchMedia === 'function') {
    const mql = win.matchMedia('(display-mode: standalone)');
    const handleDisplayModeChange = () => {
      isStandaloneState = isStandaloneMode(win);
      notifyListeners();
    };
    if (typeof mql?.addEventListener === 'function') {
      mql.addEventListener('change', handleDisplayModeChange);
    } else if (typeof mql?.addListener === 'function') {
      mql.addListener(handleDisplayModeChange);
    }
  }
}

export function registerPwaServiceWorker(
  win = typeof window !== 'undefined' ? window : null
) {
  const sw = win?.navigator?.serviceWorker;
  if (!sw || typeof sw.register !== 'function') {
    return Promise.resolve(null);
  }
  return sw.register(SERVICE_WORKER_PATH).catch(() => null);
}

export async function triggerPwaInstall() {
  if (!deferredPrompt || typeof deferredPrompt.prompt !== 'function') {
    return { outcome: 'unavailable' };
  }
  const activePrompt = deferredPrompt;
  deferredPrompt = null;
  notifyListeners();

  try {
    await activePrompt.prompt();
    const choice = await activePrompt.userChoice;
    const outcome = choice?.outcome === 'accepted' ? 'accepted' : 'dismissed';
    if (outcome === 'accepted') {
      isInstalledState = true;
      notifyListeners();
    }
    return { outcome };
  } catch {
    return { outcome: 'unavailable' };
  }
}

function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function getSnapshot() {
  return cachedSnapshot;
}

function getServerSnapshot() {
  return SERVER_SNAPSHOT;
}

export function usePwaInstall() {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}

export function _resetPwaInstallForTest() {
  listeners.clear();
  listenersAttached = false;
  deferredPrompt = null;
  promptCapturedForAdmin = false;
  isStandaloneState = false;
  isInstalledState = false;
  cachedSnapshot = SERVER_SNAPSHOT;
}
