import fs from 'node:fs';
import path from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ADMIN_APPLE_TITLE,
  ADMIN_DOCUMENT_TITLE,
  ADMIN_MANIFEST_HREF,
  PUBLIC_APPLE_TITLE,
  PUBLIC_MANIFEST_HREF,
  SERVICE_WORKER_PATH,
  _resetPwaInstallForTest,
  detectPwaPlatform,
  getInstallInstructions,
  initPwaInstallListener,
  isAdminRoutePath,
  isStandaloneMode,
  registerPwaServiceWorker,
  syncDocumentPwaMeta,
  triggerPwaInstall,
} from './pwaInstall';

function createFakeDocument({ initialHref = PUBLIC_MANIFEST_HREF, initialTitle = 'Katalog KDKMP Gresik' } = {}) {
  const manifestAttrs = { href: initialHref };
  const appleAttrs = { content: PUBLIC_APPLE_TITLE };
  const manifestEl = {
    getAttribute: (name) => manifestAttrs[name] ?? null,
    setAttribute: (name, value) => {
      manifestAttrs[name] = String(value);
    },
  };
  const appleEl = {
    getAttribute: (name) => appleAttrs[name] ?? null,
    setAttribute: (name, value) => {
      appleAttrs[name] = String(value);
    },
  };
  return {
    title: initialTitle,
    getElementById: (id) => (id === 'app-manifest' ? manifestEl : null),
    querySelector: (selector) => {
      if (selector === 'link[rel="manifest"]') return manifestEl;
      if (selector === 'meta[name="apple-mobile-web-app-title"]') return appleEl;
      return null;
    },
    manifestAttrs,
    appleAttrs,
  };
}

function createFakeWindow({ pathname = '/admin', standalone = false, displayModeStandalone = false } = {}) {
  const handlers = new Map();
  let mediaListener = null;
  let currentMode = displayModeStandalone;
  return {
    location: { pathname },
    navigator: { standalone },
    matchMedia: (query) => ({
      matches: query === '(display-mode: standalone)' ? currentMode : false,
      addEventListener: (_type, cb) => {
        mediaListener = cb;
      },
    }),
    addEventListener: (type, cb) => {
      handlers.set(type, cb);
    },
    emit: (type, event) => {
      const handler = handlers.get(type);
      if (handler) handler(event);
    },
    setDisplayModeStandalone: (next) => {
      currentMode = next;
      if (mediaListener) mediaListener();
    },
  };
}

describe('pwaInstall helpers & assets', () => {
  beforeEach(() => {
    _resetPwaInstallForTest();
  });

  it('matches admin routes accurately without matching public slugs', () => {
    expect(isAdminRoutePath('/admin')).toBe(true);
    expect(isAdminRoutePath('/admin/')).toBe(true);
    expect(isAdminRoutePath('/admin/produk')).toBe(true);
    expect(isAdminRoutePath('/admin/login')).toBe(true);
    expect(isAdminRoutePath('/')).toBe(false);
    expect(isAdminRoutePath('/sidayu/golokan')).toBe(false);
    expect(isAdminRoutePath('/administrator')).toBe(false);
  });

  it('detects standalone mode across iOS navigator.standalone and CSS display-mode', () => {
    expect(isStandaloneMode(null)).toBe(false);
    expect(isStandaloneMode(createFakeWindow({ standalone: false, displayModeStandalone: false }))).toBe(false);
    expect(isStandaloneMode(createFakeWindow({ standalone: true }))).toBe(true);
    expect(isStandaloneMode(createFakeWindow({ displayModeStandalone: true }))).toBe(true);
  });

  it('detects Android, iOS/iPadOS, macOS Safari, Windows Chrome/Edge, and Firefox accurately', () => {
    expect(
      detectPwaPlatform(
        'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1',
        5
      )
    ).toEqual({ os: 'ios', browser: 'safari', isInApp: false });

    expect(
      detectPwaPlatform(
        'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Safari/605.1.15',
        5
      )
    ).toEqual({ os: 'ios', browser: 'safari', isInApp: false });

    expect(
      detectPwaPlatform(
        'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/128.0.6613.98 Mobile/15E148 Safari/604.1',
        5
      )
    ).toEqual({ os: 'ios', browser: 'chrome', isInApp: false });

    expect(
      detectPwaPlatform(
        'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Mobile Safari/537.36',
        5
      )
    ).toEqual({ os: 'android', browser: 'chrome', isInApp: false });

    expect(
      detectPwaPlatform(
        'Mozilla/5.0 (Linux; Android 14; SM-A546E wv) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Mobile Safari/537.36 Instagram',
        5
      )
    ).toEqual({ os: 'android', browser: 'chrome', isInApp: true });

    expect(
      detectPwaPlatform(
        'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Safari/605.1.15',
        0
      )
    ).toEqual({ os: 'macos', browser: 'safari', isInApp: false });

    expect(
      detectPwaPlatform(
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36 Edg/128.0.0.0',
        0
      )
    ).toEqual({ os: 'windows', browser: 'edge', isInApp: false });

    expect(
      detectPwaPlatform(
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:130.0) Gecko/20100101 Firefox/130.0',
        0
      )
    ).toEqual({ os: 'windows', browser: 'firefox', isInApp: false });
  });

  it('builds clear Indonesian install instructions without forbidden UI terms', () => {
    const cases = [
      detectPwaPlatform('Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1', 5),
      detectPwaPlatform('Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) CriOS/128.0 Safari/604.1', 5),
      detectPwaPlatform('Mozilla/5.0 (Linux; Android 14) Chrome/128.0 Mobile Safari/537.36', 5),
      detectPwaPlatform('Mozilla/5.0 (Linux; Android 14; wv) Chrome/128.0 Mobile Safari/537.36 FBAV', 5),
      detectPwaPlatform('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Version/17.5 Safari/605.1.15', 0),
      detectPwaPlatform('Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/128.0 Safari/537.36', 0),
      detectPwaPlatform('Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:130.0) Firefox/130.0', 0),
    ];

    for (const platform of cases) {
      const info = getInstallInstructions(platform);
      expect(info.title.length).toBeGreaterThan(5);
      expect(info.steps.length).toBeGreaterThanOrEqual(3);
      const joined = `${info.title} ${info.steps.join(' ')} ${info.note}`;
      expect(joined).not.toMatch(/\b(toko|bumdes|wilayah|pengaturan)\b/i);
    }

    const iosChrome = getInstallInstructions({ os: 'ios', browser: 'chrome', isInApp: false });
    expect(iosChrome.note).toContain('Safari');
  });

  it('syncs manifest, apple-mobile-web-app-title, and title per route and drops stale public prompt on admin entry', async () => {
    const win = createFakeWindow({ pathname: '/' });
    const doc = createFakeDocument();
    initPwaInstallListener(win);

    const publicPromptEvent = {
      preventDefault: vi.fn(),
      prompt: vi.fn().mockResolvedValue(undefined),
      userChoice: Promise.resolve({ outcome: 'accepted' }),
    };
    win.emit('beforeinstallprompt', publicPromptEvent);
    expect(publicPromptEvent.preventDefault).toHaveBeenCalledTimes(1);

    syncDocumentPwaMeta('/admin', doc);
    expect(doc.manifestAttrs.href).toBe(ADMIN_MANIFEST_HREF);
    expect(doc.appleAttrs.content).toBe(ADMIN_APPLE_TITLE);
    expect(doc.title).toBe(ADMIN_DOCUMENT_TITLE);

    // Public prompt captured on `/` is discarded when entering `/admin` so `/` is never installed accidentally
    const staleResult = await triggerPwaInstall();
    expect(staleResult).toEqual({ outcome: 'unavailable' });
    expect(publicPromptEvent.prompt).not.toHaveBeenCalled();

    // Fresh prompt captured on `/admin` works cleanly
    win.location.pathname = '/admin';
    const adminPromptEvent = {
      preventDefault: vi.fn(),
      prompt: vi.fn().mockResolvedValue(undefined),
      userChoice: Promise.resolve({ outcome: 'accepted' }),
    };
    win.emit('beforeinstallprompt', adminPromptEvent);
    const adminResult = await triggerPwaInstall();
    expect(adminResult).toEqual({ outcome: 'accepted' });
    expect(adminPromptEvent.prompt).toHaveBeenCalledTimes(1);

    // Syncing back to public resets manifest and apple title
    syncDocumentPwaMeta('/sidayu/golokan', doc);
    expect(doc.manifestAttrs.href).toBe(PUBLIC_MANIFEST_HREF);
    expect(doc.appleAttrs.content).toBe(PUBLIC_APPLE_TITLE);
  });

  it('registers service worker safely and handles unsupported environments', async () => {
    expect(await registerPwaServiceWorker(null)).toBeNull();

    const register = vi.fn().mockResolvedValue({ scope: '/' });
    await registerPwaServiceWorker({ navigator: { serviceWorker: { register } } });
    expect(register).toHaveBeenCalledWith(SERVICE_WORKER_PATH);

    const failingRegister = vi.fn().mockRejectedValue(new Error('blocked'));
    await expect(
      registerPwaServiceWorker({ navigator: { serviceWorker: { register: failingRegister } } })
    ).resolves.toBeNull();
  });

  it('ships valid manifests, square PNG icons, service worker, and Cloudflare headers', () => {
    const rootDir = process.cwd();
    const publicManifest = JSON.parse(
      fs.readFileSync(path.join(rootDir, 'public', 'manifest.json'), 'utf8')
    );
    const adminManifest = JSON.parse(
      fs.readFileSync(path.join(rootDir, 'public', 'admin-manifest.json'), 'utf8')
    );

    expect(publicManifest.start_url).toBe('/');
    expect(publicManifest.display).toBe('standalone');
    expect(adminManifest.start_url).toBe('/admin');
    expect(adminManifest.id).toBe('/admin');
    expect(adminManifest.display).toBe('standalone');

    for (const manifest of [publicManifest, adminManifest]) {
      expect(manifest.icons.length).toBeGreaterThanOrEqual(3);
      for (const icon of manifest.icons) {
        expect(icon.type).toBe('image/png');
        const diskPath = path.join(rootDir, 'public', icon.src.replace(/^\//, ''));
        expect(fs.existsSync(diskPath)).toBe(true);
      }
    }

    expect(fs.existsSync(path.join(rootDir, 'public', 'apple-touch-icon.png'))).toBe(true);
    const swSource = fs.readFileSync(path.join(rootDir, 'public', 'sw.js'), 'utf8');
    expect(swSource).toContain("request.mode === 'navigate'");
    expect(swSource).toContain('kdkmp-app-shell-');

    const headersSource = fs.readFileSync(path.join(rootDir, 'public', '_headers'), 'utf8');
    expect(headersSource).toContain('/sw.js');
    expect(headersSource).toContain('/admin-manifest.json');
    expect(headersSource).toContain('/icons/*');
  });
});
