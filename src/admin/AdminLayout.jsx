import { useState, useMemo, useEffect } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router';
import {
  LayoutDashboard,
  ReceiptText,
  Package,
  Tags,
  Settings,
  MapPin,
  Scale,
  KeyRound,
  MoreHorizontal,
  Truck,
  BarChart3,
  ImagePlus,
  Users,
  Download,
  LogOut,
} from 'lucide-react';
import { Badge, Button, Sheet } from '../components/ui';
import {
  detectPwaPlatform,
  syncDocumentPwaMeta,
  triggerPwaInstall,
  usePwaInstall,
} from '../lib/pwaInstall';
import { useAuth } from './AuthContext';
import { ChangePasswordModal } from './ChangePasswordModal';
import { PwaInstallSheet } from './PwaInstallSheet';

const OVERVIEW_ITEM = { to: '/admin', label: 'Ringkasan', mobileLabel: 'Ringkasan', icon: LayoutDashboard, end: true };
const ORDERS_ITEM = { to: '/admin/transaksi', label: 'Transaksi', mobileLabel: 'Transaksi', icon: ReceiptText, end: false };
const CUSTOMERS_ITEM = { to: '/admin/pelanggan', label: 'Pelanggan', icon: Users, end: false };
const PRODUCTS_ITEM = { to: '/admin/produk', label: 'Produk', mobileLabel: 'Produk', icon: Package, end: false };
const PURCHASES_ITEM = { to: '/admin/pembelian', label: 'Catatan PO', mobileLabel: 'Catatan PO', icon: Truck, end: false };
const REPORTS_ITEM = { to: '/admin/laporan', label: 'Laporan', mobileLabel: 'Laporan', icon: BarChart3, end: false };
const PROMO_ITEM = { to: '/admin/promosi', label: 'Poster Promo', icon: ImagePlus, end: false };
const CATEGORIES_ITEM = { to: '/admin/kategori', label: 'Kategori', icon: Tags, end: false };
const SETTINGS_ITEM = { to: '/admin/pengaturan', label: 'Pengaturan', icon: Settings, end: false };

const SATUAN_NAV_ITEM = {
  to: '/admin/satuan',
  label: 'Satuan',
  icon: Scale,
  end: false,
};

const WILAYAH_NAV_ITEM = {
  to: '/admin/wilayah',
  label: 'Wilayah',
  icon: MapPin,
  end: false,
};

export function AdminLayout({
  children,
  initialPasswordModalOpen = false,
  initialInstallSheetOpen = false,
  initialMoreOpen = false,
  initialPwaState = null,
  initialPwaPlatform = null,
}) {
  const location = useLocation();
  const [isPasswordModalOpen, setIsPasswordModalOpen] = useState(
    initialPasswordModalOpen
  );
  const [isInstallSheetOpen, setIsInstallSheetOpen] = useState(
    initialInstallSheetOpen
  );
  const [installPlatform, setInstallPlatform] = useState(
    () =>
      initialPwaPlatform ??
      (typeof navigator !== 'undefined'
        ? detectPwaPlatform(navigator.userAgent, navigator.maxTouchPoints)
        : { os: 'desktop', browser: 'chrome', isInApp: false })
  );
  const [isMoreOpen, setIsMoreOpen] = useState(initialMoreOpen);
  const [confirmMobileSignOut, setConfirmMobileSignOut] = useState(false);
  const pwaInstall = usePwaInstall();
  const effectivePwa = initialPwaState ?? pwaInstall;
  const showInstallButton =
    !effectivePwa.isStandalone && !effectivePwa.isInstalled;

  useEffect(() => {
    syncDocumentPwaMeta(location.pathname);
  }, [location.pathname]);

  const handleInstallClick = async () => {
    if (effectivePwa.canPrompt) {
      const result = await triggerPwaInstall();
      if (result?.outcome === 'accepted' || result?.outcome === 'dismissed') {
        return;
      }
    }
    if (!initialPwaPlatform && typeof navigator !== 'undefined') {
      setInstallPlatform(
        detectPwaPlatform(navigator.userAgent, navigator.maxTouchPoints)
      );
    }
    setIsInstallSheetOpen(true);
  };

  const {
    role,
    activeVillage,
    signOut,
  } = useAuth();

  const { sidebarItems, mobilePrimaryItems, mobileMoreItems } = useMemo(() => {
    if (role === 'super_admin') {
      return {
        sidebarItems: [
          OVERVIEW_ITEM,
          ORDERS_ITEM,
          CUSTOMERS_ITEM,
          PRODUCTS_ITEM,
          PURCHASES_ITEM,
          REPORTS_ITEM,
          PROMO_ITEM,
          CATEGORIES_ITEM,
          SATUAN_NAV_ITEM,
          WILAYAH_NAV_ITEM,
        ],
        mobilePrimaryItems: [
          OVERVIEW_ITEM,
          ORDERS_ITEM,
          PRODUCTS_ITEM,
          CATEGORIES_ITEM,
        ],
        mobileMoreItems: [CUSTOMERS_ITEM, PURCHASES_ITEM, REPORTS_ITEM, PROMO_ITEM, SATUAN_NAV_ITEM, WILAYAH_NAV_ITEM],
      };
    }
    return {
      sidebarItems: [
        OVERVIEW_ITEM,
        ORDERS_ITEM,
        CUSTOMERS_ITEM,
        PRODUCTS_ITEM,
        PURCHASES_ITEM,
        REPORTS_ITEM,
        PROMO_ITEM,
        CATEGORIES_ITEM,
        SETTINGS_ITEM,
      ],
      mobilePrimaryItems: [
        OVERVIEW_ITEM,
        ORDERS_ITEM,
        PRODUCTS_ITEM,
        REPORTS_ITEM,
      ],
      mobileMoreItems: [
        CUSTOMERS_ITEM,
        PURCHASES_ITEM,
        PROMO_ITEM,
        CATEGORIES_ITEM,
        SETTINGS_ITEM,
      ],
    };
  }, [role]);

  const isMoreActive = useMemo(
    () =>
      mobileMoreItems.some(
        (item) => !item.comingSoon && location.pathname.startsWith(item.to)
      ),
    [location.pathname, mobileMoreItems]
  );

  const hideMobileBottomNav = useMemo(() => {
    const path = location.pathname || '';
    return (
      /^\/admin\/transaksi\/(tambah|[^/]+\/edit)\/?$/.test(path) ||
      /^\/admin\/pembelian\/[^/]+\/?$/.test(path)
    );
  }, [location.pathname]);

  return (
    <div className="min-h-dvh bg-surface text-text">
      <header className="sticky top-0 z-30 border-b border-border bg-surface">
        <div className="flex h-14 items-center justify-between gap-2 px-4 md:h-16 md:gap-3 md:px-6 lg:px-8">
          <div className="flex min-w-0 flex-1 items-center gap-2.5">
            <img
              src="/logo-kdkmp.jpg"
              alt="Logo KDKMP"
              width="32"
              height="32"
              className="h-8 w-8 shrink-0 rounded object-contain"
              decoding="async"
            />
            <span className="truncate text-sm font-bold text-text md:text-base">
              {role === 'super_admin'
                ? 'Super Admin KDKMP Gresik'
                : activeVillage?.business_name || 'KDKMP'}
            </span>
          </div>

          <div className="hidden md:flex shrink-0 items-center gap-2">
            {showInstallButton && (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={handleInstallClick}
                title="Instal Aplikasi"
                aria-label="Instal Aplikasi"
                className="px-3"
              >
                <Download
                  className="h-4 w-4 shrink-0 text-primary-700"
                  aria-hidden="true"
                />
                <span>Instal Aplikasi</span>
              </Button>
            )}
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => setIsPasswordModalOpen(true)}
              title="Ganti Kata Sandi"
              aria-label="Ganti Kata Sandi"
              className="px-3"
            >
              <KeyRound className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Ganti Sandi</span>
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={signOut}
              className="px-3"
            >
              Keluar
            </Button>
          </div>
        </div>
      </header>

      <div className="flex min-h-[calc(100dvh-3.5rem)] md:min-h-[calc(100dvh-4rem)]">
        <aside
          aria-label="Menu Admin"
          className="hidden md:flex md:w-20 lg:w-[240px] md:shrink-0 md:flex-col md:border-r md:border-border md:bg-surface"
        >
          <nav className="flex flex-col gap-1 p-2 lg:p-3">
            {sidebarItems.map((item) => {
              const Icon = item.icon;
              if (item.comingSoon) {
                return (
                  <button
                    key={item.to}
                    type="button"
                    disabled
                    aria-disabled="true"
                    title={`${item.label} (Segera)`}
                    className="flex min-h-11 items-center justify-between rounded-lg text-text-3 opacity-60 cursor-not-allowed md:flex-col md:justify-center md:gap-1 md:px-1.5 md:py-2 md:text-[11px] lg:flex-row lg:justify-between lg:gap-2 lg:px-3.5 lg:py-2.5 lg:text-sm"
                  >
                    <span className="flex min-w-0 items-center md:flex-col md:gap-1 lg:flex-row lg:gap-3">
                      <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />
                      <span className="max-w-full truncate">{item.label}</span>
                    </span>
                    <Badge variant="mute" className="hidden lg:inline-flex">
                      Segera
                    </Badge>
                  </button>
                );
              }
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  title={item.label}
                  className={({ isActive }) =>
                    `flex min-h-11 items-center rounded-lg transition-colors outline-none focus-visible:ring-2 focus-visible:ring-primary-600 md:flex-col md:justify-center md:gap-1 md:px-1.5 md:py-2 md:text-[11px] lg:flex-row lg:justify-start lg:gap-3 lg:px-3.5 lg:py-2.5 lg:text-sm ${
                      isActive
                        ? 'bg-primary-50 font-semibold text-primary-700'
                        : 'font-medium text-text-2 hover:bg-surface-3 hover:text-text'
                    }`
                  }
                >
                  <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />
                  <span className="max-w-full truncate">{item.label}</span>
                </NavLink>
              );
            })}
          </nav>
        </aside>

        <main
          className={`min-w-0 flex-1 px-4 pt-5 md:px-6 md:py-6 lg:px-8 ${
            hideMobileBottomNav ? 'pb-6' : 'pb-20'
          }`}
        >
          <div className="mx-auto max-w-6xl">{children || <Outlet />}</div>
        </main>
      </div>

      {!hideMobileBottomNav && (
        <nav
          aria-label="Navigasi Bawah Admin"
          className="fixed inset-x-0 bottom-0 z-30 flex min-h-14 items-stretch border-t border-border bg-surface pb-[env(safe-area-inset-bottom)] md:hidden"
        >
          {mobilePrimaryItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  `flex h-14 min-h-11 flex-1 flex-col items-center justify-center gap-0.5 px-0.5 text-[10px] sm:text-[11px] transition-colors outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary-600 ${
                    isActive
                      ? 'font-semibold text-primary-700'
                      : 'font-medium text-text-2 hover:text-text'
                  }`
                }
              >
                <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />
                <span className="max-w-full truncate">
                  {item.mobileLabel || item.label}
                </span>
              </NavLink>
            );
          })}

          <button
            type="button"
            onClick={() => setIsMoreOpen(true)}
            aria-expanded={isMoreOpen}
            className={`flex h-14 min-h-11 flex-1 flex-col items-center justify-center gap-0.5 px-0.5 text-[10px] sm:text-[11px] transition-colors outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary-600 cursor-pointer ${
              isMoreActive
                ? 'font-semibold text-primary-700'
                : 'font-medium text-text-2 hover:text-text'
            }`}
          >
            <MoreHorizontal className="h-5 w-5 shrink-0" aria-hidden="true" />
            <span className="max-w-full truncate">Lainnya</span>
          </button>
        </nav>
      )}

      <Sheet
        open={isMoreOpen}
        onClose={() => {
          setIsMoreOpen(false);
          setConfirmMobileSignOut(false);
        }}
        title="Menu Lainnya"
      >
        <div className="space-y-4">
          <div className="space-y-1.5">
            {mobileMoreItems.map((item) => {
              const Icon = item.icon;
              if (item.comingSoon) {
                return (
                  <button
                    key={item.to}
                    type="button"
                    disabled
                    aria-disabled="true"
                    className="flex min-h-11 w-full items-center justify-between rounded-lg border border-border bg-surface-3/40 px-3.5 py-2.5 text-sm text-text-3 opacity-70 cursor-not-allowed"
                  >
                    <span className="flex items-center gap-3">
                      <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />
                      <span className="font-medium">{item.label}</span>
                    </span>
                    <Badge variant="mute">Segera</Badge>
                  </button>
                );
              }
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  onClick={() => {
                    setIsMoreOpen(false);
                    setConfirmMobileSignOut(false);
                  }}
                  className={({ isActive }) =>
                    `flex min-h-11 w-full items-center gap-3 rounded-lg border px-3.5 py-2.5 text-sm transition-colors ${
                      isActive
                        ? 'border-primary-700 bg-primary-50 font-semibold text-primary-700'
                        : 'border-border bg-surface font-medium text-text hover:bg-surface-3'
                    }`
                  }
                >
                  <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />
                  <span>{item.label}</span>
                </NavLink>
              );
            })}
          </div>

          <div className="space-y-2 border-t border-border pt-3">
            <div className="px-1 text-xs font-semibold uppercase tracking-wide text-text-3">
              Akun &amp; Aplikasi
            </div>

            {showInstallButton && (
              <button
                type="button"
                onClick={() => {
                  setIsMoreOpen(false);
                  setConfirmMobileSignOut(false);
                  handleInstallClick();
                }}
                className="flex min-h-11 w-full items-center gap-3 rounded-lg border border-border bg-surface px-3.5 py-2.5 text-sm font-medium text-text transition-colors hover:bg-surface-3 cursor-pointer"
              >
                <Download
                  className="h-5 w-5 shrink-0 text-primary-700"
                  aria-hidden="true"
                />
                <span>Instal Aplikasi</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                setIsMoreOpen(false);
                setConfirmMobileSignOut(false);
                setIsPasswordModalOpen(true);
              }}
              className="flex min-h-11 w-full items-center gap-3 rounded-lg border border-border bg-surface px-3.5 py-2.5 text-sm font-medium text-text transition-colors hover:bg-surface-3 cursor-pointer"
            >
              <KeyRound className="h-5 w-5 shrink-0 text-text-2" aria-hidden="true" />
              <span>Ganti Kata Sandi</span>
            </button>

            {confirmMobileSignOut ? (
              <div className="space-y-2.5 rounded-xl border border-primary-700/30 bg-primary-50 p-3">
                <p className="text-xs font-semibold text-primary-800">
                  Keluar dari akun admin?
                </p>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => setConfirmMobileSignOut(false)}
                    className="min-h-11 flex-1"
                  >
                    Batal
                  </Button>
                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    onClick={() => {
                      setIsMoreOpen(false);
                      setConfirmMobileSignOut(false);
                      signOut?.();
                    }}
                    className="min-h-11 flex-1"
                  >
                    Ya, Keluar
                  </Button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmMobileSignOut(true)}
                className="flex min-h-11 w-full items-center gap-3 rounded-lg border border-primary-700/30 bg-surface px-3.5 py-2.5 text-sm font-semibold text-primary-700 transition-colors hover:bg-primary-50 cursor-pointer"
              >
                <LogOut className="h-5 w-5 shrink-0" aria-hidden="true" />
                <span>Keluar</span>
              </button>
            )}
          </div>
        </div>
      </Sheet>

      <ChangePasswordModal
        open={isPasswordModalOpen}
        onClose={() => setIsPasswordModalOpen(false)}
      />

      <PwaInstallSheet
        open={isInstallSheetOpen}
        onClose={() => setIsInstallSheetOpen(false)}
        platform={installPlatform}
      />
    </div>
  );
}

export default AdminLayout;

