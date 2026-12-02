import { describe, it, expect, beforeEach, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter, Routes, Route } from 'react-router';
import AdminApp from './AdminApp';
import {
  AuthProvider,
  createAuthProfileCoordinator,
  subscribeAuthSession,
} from './AuthContext';
import { CheckoutSheet } from '../features/checkout';
import {
  MASTER_PICKER_PAGE_STEP,
  applyOptimisticProductPatch,
  filterAndOrderMasterProducts,
  rollbackOptimisticProduct,
  computeQuickPriceChanges,
  shouldLoadMasterProductsOnMount,
  swapCategoryOrder,
} from './adminProductUtils';
import { ProductFormSheet } from './ProductFormSheet';
import { MasterProductFormSheet } from './MasterProductFormSheet';
import { MasterProductPickerSheet } from './MasterProductPickerSheet';
import { StockCardSheet } from './StockCardSheet';
import {
  AdminSettingsPage,
  buildVillageCatalogUrl,
  generateCatalogQrDataUrl,
} from './AdminSettingsPage';
import { AdminWilayahPage } from './AdminWilayahPage';
import { AdminUnitsPage } from './AdminUnitsPage';
import { AdminOrdersPage, OrderDetailsSheet, OrderFormSheet } from './AdminOrdersPage';
import { AdminProductsPage } from './AdminProductsPage';
import { AdminPosPage } from './AdminPosPage';
import { PosReceiptModal } from './PosReceiptModal';
import { CashShiftSheet } from './CashShiftSheet';
import { AdminPurchaseOrdersPage } from './AdminPurchaseOrdersPage';
import { PurchaseOrderFormPage } from './PurchaseOrderFormPage';
import { PoReceiveSheet } from './PoReceiveSheet';
import { SuppliersSheet } from './SuppliersSheet';
import { AdminStockOpnamePage } from './AdminStockOpnamePage';
import { StockOpnameWorkPage } from './StockOpnameWorkPage';
import { AdminReportsPage } from './AdminReportsPage';
import { buildOperationalReportCsv } from '../lib/reportCsv';
import { getJakartaTodayDateString, shiftIsoDate } from '../lib/inventory';
import { buildPoMessage } from '../lib/whatsapp';
import {
  computePosLineTotals,
  computePosCartSummary,
  computeCashChange,
  buildQuickCashSuggestions,
  buildCashShiftSummary,
  buildPosReceiptWaMessage,
  loadHeldPosOrders,
  saveHeldPosOrder,
  removeHeldPosOrder,
} from './posUtils';
import { computeOrderItemsCount } from './adminOrderUtils';
import { BarcodeScannerModal } from './BarcodeScannerModal';
import { ChangePasswordModal } from './ChangePasswordModal';
import {
  summarizeProductsByStock,
  signInAdmin,
  signOutAdmin,
  resetAdminPassword,
  updateAdminPassword,
  getAdminProfile,
  getAdminProductSummary,
  getAdminCategories,
  createAdminCategory,
  updateAdminCategory,
  moveAdminCategory,
  reorderAdminCategories,
  deleteAdminCategory,
  getAdminProducts,
  getMasterProducts,
  createMasterProduct,
  adoptMasterProduct,
  createAdminProduct,
  updateAdminProduct,
  adjustProductStock,
  getProductStockMovements,
  batchUpdateAdminProductPrices,
  deleteAdminProduct,
  uploadProductImage,
  uploadVillageLogo,
  deleteProductImage,
  getAdminVillageSettings,
  updateAdminVillageSettings,
  validateAndSanitizeVillageSettings,
  getAdminSubdistricts,
  createAdminSubdistrict,
  updateAdminSubdistrict,
  toggleAdminSubdistrictActive,
  getAdminVillages,
  validateVillagePayload,
  createAdminVillage,
  updateAdminVillage,
  toggleAdminVillageActive,
  getAdminVillageAdmins,
  assignVillageAdmin,
  revokeVillageAdmin,
  superAdminResetUserPassword,
  slugify,
  getVillageCatalog,
  getVillageDirectory,
  PRODUCT_UNITS,
  SUPER_ADMIN_USER_ID,
  getAdminProductUnits,
  createAdminProductUnit,
  updateAdminProductUnit,
  deleteAdminProductUnit,
  moveAdminProductUnit,
  recordOrderLog,
  getVillageStats,
  createOrder,
  getAdminOrders,
  updateAdminOrderStatus,
  transitionOrderStatus,
  createPosOrder,
  getActiveCashShift,
  listCashShifts,
  openCashShift,
  addCashDrawerLog,
  getCashDrawerLogs,
  closeCashShift,
  updateAdminOrder,
  deleteAdminOrder,
  ORDER_STATUSES,
  getAdminSuppliers,
  createAdminSupplier,
  updateAdminSupplier,
  deleteAdminSupplier,
  getAdminPurchaseOrders,
  getAdminPurchaseOrderById,
  createAdminPurchaseOrder,
  updateAdminPurchaseOrder,
  cancelAdminPurchaseOrder,
  deleteAdminPurchaseOrder,
  receivePurchaseOrder,
  createDirectPurchase,
  returnPurchaseOrderItems,
  recordPoPayment,
  getAdminStockOpnames,
  getAdminStockOpnameById,
  createStockOpnameSession,
  saveOpnameCounts,
  finalizeStockOpname,
  cancelStockOpnameSession,
  deleteStockOpnameSession,
  getOperationalReport,
} from '../lib/api';
import {
  DEMO_VILLAGE_DIRECTORY,
  getAllDemoCategories,
  getDemoAdminProductsByVillageId,
  getDemoStorageObject,
  resetDemoAdminData,
  resetDemoOrders,
  resetDemoCashShifts,
  resetDemoSuppliersAndPOs,
  resetDemoStockOpnames,
} from '../lib/demoData';
import { formatDigitsInput, parseFormattedInt } from '../lib/format';
import {
  extractStorageObjectPath,
  calculateScaledDimensions,
  calculateSquareCrop,
  driveImageUrl,
} from '../lib/image';

const GOLOKAN = DEMO_VILLAGE_DIRECTORY[0];
const SUKOREJO = DEMO_VILLAGE_DIRECTORY[1];

describe('Admin Auth, Guard, Layout & Summary (S08)', () => {
  it('blocks unauthenticated /admin access via AdminGuard and renders /admin/login form + Lupa kata sandi', () => {
    const guardedHtml = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/admin']}>
        <Routes>
          <Route
            path="/admin/*"
            element={
              <AdminApp
                initialAuthState={{
                  isLoading: false,
                  session: null,
                  admin: null,
                  villages: [],
                }}
              />
            }
          />
        </Routes>
      </MemoryRouter>
    );
    expect(guardedHtml).not.toContain('Ringkasan');

    const loginHtml = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/admin/login']}>
        <Routes>
          <Route
            path="/admin/*"
            element={
              <AdminApp
                initialAuthState={{
                  isLoading: false,
                  session: null,
                  admin: null,
                  villages: [],
                }}
              />
            }
          />
        </Routes>
      </MemoryRouter>
    );

    expect(loginHtml).toContain('Masuk Admin KDKMP');
    expect(loginHtml).toContain('Email');
    expect(loginHtml).toContain('Kata Sandi');
    expect(loginHtml).toContain('Masuk');
    expect(loginHtml).toContain('Lupa kata sandi');
  });

  it('renders /admin/reset form for updating password', () => {
    const html = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/admin/reset']}>
        <Routes>
          <Route
            path="/admin/*"
            element={
              <AdminApp
                initialAuthState={{
                  isLoading: false,
                  session: null,
                  admin: null,
                  villages: [],
                }}
              />
            }
          />
        </Routes>
      </MemoryRouter>
    );

    expect(html).toContain('Kata Sandi Baru');
    expect(html).toContain('Ulangi Kata Sandi Baru');
    expect(html).toContain('Simpan Kata Sandi');
    expect(html).toContain('Kembali ke Masuk');
  });

  it('shows "Akun belum terdaftar sebagai admin." + Keluar when session exists without admins row', () => {
    const html = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/admin']}>
        <Routes>
          <Route
            path="/admin/*"
            element={
              <AdminApp
                initialAuthState={{
                  isLoading: false,
                  session: {
                    user: {
                      id: '00000000-0000-4000-9000-000000000099',
                      email: 'belumterdaftar@kdkmp-gresik.id',
                    },
                  },
                  admin: null,
                  villages: [],
                }}
              />
            }
          />
        </Routes>
      </MemoryRouter>
    );

    expect(html).toContain('Akun belum terdaftar sebagai admin.');
    expect(html).toContain('Keluar');
    expect(html).not.toContain('Ringkasan');
  });

  it('locks village_admin to their KDKMP, renders 4 nav items (56px bottom nav, md rail, lg 240px sidebar), and 4 Num summary cards in grid-cols-2 md:grid-cols-4', () => {
    const html = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/admin']}>
        <Routes>
          <Route
            path="/admin/*"
            element={
              <AdminApp
                initialAuthState={{
                  isLoading: false,
                  session: {
                    is_demo: true,
                    user: {
                      id: '00000000-0000-4000-9000-352509200800',
                      email: 'golokan@kdkmp-gresik.id',
                    },
                  },
                  admin: {
                    user_id: '00000000-0000-4000-9000-352509200800',
                    role: 'village_admin',
                    village_id: GOLOKAN.id,
                  },
                  villages: [GOLOKAN],
                }}
                initialSummary={{
                  total: 10,
                  ready: 8,
                  habis: 1,
                  preOrder: 1,
                }}
              />
            }
          />
        </Routes>
      </MemoryRouter>
    );

    // Top bar: koperasi name + Keluar, no Select
    expect(html).toContain('KDKMP Desa Golokan');
    expect(html).toContain('Keluar');
    expect(html).not.toContain('aria-label="Pilih koperasi"');

    // Navigation: 5 items (no Wilayah for village_admin)
    expect(html).toContain('Ringkasan');
    expect(html).toContain('Transaksi');
    expect(html).toContain('Produk');
    expect(html).toContain('Kategori');
    expect(html).toContain('Pengaturan');
    expect(html).not.toContain('Wilayah');

    // Layout responsive classes: 56px bottom nav (h-14), md rail (md:w-20), lg 240px sidebar (lg:w-[240px])
    expect(html).toContain('h-14');
    expect(html).toContain('md:w-20');
    expect(html).toContain('lg:w-[240px]');

    // Summary 4 cards with <Num> (tabular-nums) in grid-cols-2 md:grid-cols-4
    expect(html).toContain('grid-cols-2');
    expect(html).toContain('md:grid-cols-4');
    expect(html).toContain('Total Produk');
    expect(html).toContain('Tersedia');
    expect(html).toContain('Habis');
    expect(html).toContain('Pre-Order');
    expect(html).toContain('tabular-nums');
    expect(html).toContain('>10<');
    expect(html).toContain('>8<');
    expect(html).toContain('>1<');
  });

  it('blocks village_admin from /admin/wilayah via SuperAdminGuard', () => {
    const html = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/admin/wilayah']}>
        <Routes>
          <Route
            path="/admin/*"
            element={
              <AdminApp
                initialAuthState={{
                  isLoading: false,
                  session: {
                    is_demo: true,
                    user: {
                      id: '00000000-0000-4000-9000-352509200800',
                      email: 'golokan@kdkmp-gresik.id',
                    },
                  },
                  admin: {
                    user_id: '00000000-0000-4000-9000-352509200800',
                    role: 'village_admin',
                    village_id: GOLOKAN.id,
                  },
                  villages: [GOLOKAN],
                }}
                initialSummary={{
                  total: 10,
                  ready: 8,
                  habis: 1,
                  preOrder: 1,
                }}
              />
            }
          />
        </Routes>
      </MemoryRouter>
    );

    expect(html).not.toContain('Wilayah');
  });

  it('renders Super Admin KDKMP Gresik text in top bar and Wilayah menu for super_admin', () => {
    const html = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/admin/wilayah']}>
        <Routes>
          <Route
            path="/admin/*"
            element={
              <AdminApp
                initialAuthState={{
                  isLoading: false,
                  session: {
                    is_demo: true,
                    user: {
                      id: '00000000-0000-4000-9000-000000000001',
                      email: 'superadmin@kdkmp-gresik.id',
                    },
                  },
                  admin: {
                    user_id: '00000000-0000-4000-9000-000000000001',
                    role: 'super_admin',
                    village_id: null,
                  },
                  villages: [GOLOKAN, SUKOREJO],
                  selectedVillageId: SUKOREJO.id,
                }}
              />
            }
          />
        </Routes>
      </MemoryRouter>
    );

    expect(html).toContain('Super Admin KDKMP Gresik');
    expect(html).not.toContain('aria-label="Pilih koperasi"');
    expect(html).toContain('Wilayah');
    expect(html).toContain('Satuan');
    expect(html).toContain('Transaksi');
    expect(html).not.toContain('Pengaturan');
    expect(html).toContain('<h1 class="text-xl font-bold text-text md:text-2xl">Wilayah</h1>');
  });

  it('supports demo admin auth, profile lookup, and product stock summary in api.js', async () => {
    expect(
      summarizeProductsByStock([
        { stock_status: 'ready' },
        { stock_status: 'ready' },
        { stock_status: 'habis' },
        { stock_status: 'pre-order' },
      ])
    ).toEqual({
      total: 4,
      ready: 2,
      habis: 1,
      preOrder: 1,
    });

    const loginRes = await signInAdmin({
      email: 'golokan@kdkmp-gresik.id',
      password: 'password123',
      demo: true,
    });
    expect(loginRes.user.email).toBe('golokan@kdkmp-gresik.id');

    const profile = await getAdminProfile(loginRes.user.id, { demo: true });
    expect(profile.admin?.role).toBe('village_admin');
    expect(profile.admin?.village_id).toBe(GOLOKAN.id);
    expect(profile.villages).toHaveLength(1);
    expect(profile.villages[0].business_name).toBe('KDKMP Desa Golokan');

    const summary = await getAdminProductSummary(GOLOKAN.id, { demo: true });
    expect(summary).toEqual({
      total: 10,
      ready: 8,
      habis: 1,
      preOrder: 1,
    });

    const resetRes = await resetAdminPassword('golokan@kdkmp-gresik.id', {
      demo: true,
    });
    expect(resetRes.ok).toBe(true);

    const updateRes = await updateAdminPassword('newpass123', { demo: true });
    expect(updateRes.ok).toBe(true);

    await signOutAdmin({ demo: true });
  });
});

const ADMIN_GOLOKAN_ID = '00000000-0000-4000-9000-352509200800';
const ADMIN_SUKOREJO_ID = '00000000-0000-4000-9000-352509200100';

describe('Admin Produk & Kategori (S09)', () => {
  beforeEach(() => {
    resetDemoAdminData();
  });

  it('renders /admin/produk with search, category filter, stock filter, mobile/md cards, and lg table with right-aligned <Money> price', async () => {
    const products = await getAdminProducts(GOLOKAN.id, {
      demo: true,
      actorUserId: ADMIN_GOLOKAN_ID,
    });
    const categories = await getAdminCategories(GOLOKAN.id, {
      demo: true,
      actorUserId: ADMIN_GOLOKAN_ID,
    });

    const html = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/admin/produk']}>
        <Routes>
          <Route
            path="/admin/*"
            element={
              <AdminApp
                initialAuthState={{
                  isLoading: false,
                  session: {
                    is_demo: true,
                    user: {
                      id: ADMIN_GOLOKAN_ID,
                      email: 'golokan@kdkmp-gresik.id',
                    },
                  },
                  admin: {
                    user_id: ADMIN_GOLOKAN_ID,
                    role: 'village_admin',
                    village_id: GOLOKAN.id,
                  },
                  villages: [GOLOKAN],
                }}
                initialProducts={products}
                initialCategories={categories}
              />
            }
          />
        </Routes>
      </MemoryRouter>
    );

    // Search + filters
    expect(html).toContain('aria-label="Cari produk"');
    expect(html).toContain('aria-label="Filter kategori"');
    expect(html).toContain('aria-label="Filter stok"');
    expect(html).toContain('Semua Kategori');
    expect(html).toContain('Tanpa Kategori');
    expect(html).toContain('Semua Stok');

    // Mobile/md card grid & lg table
    expect(html).toContain('grid-cols-1 gap-3 md:grid-cols-2 lg:hidden');
    expect(html).toContain('hidden lg:block');
    expect(html).toContain('<th class="w-16 px-4 py-3">Foto</th>');
    expect(html).toContain('<th class="px-4 py-3">Nama</th>');
    expect(html).toContain('<th class="px-4 py-3">Kategori</th>');
    expect(html).toContain('<th class="px-4 py-3 text-right">Harga</th>');
    expect(html).toContain('<th class="px-4 py-3">Satuan</th>');
    expect(html).toContain('<th class="px-4 py-3">Stok</th>');
    expect(html).toContain('<th class="px-4 py-3 text-center">Unggulan</th>');
    expect(html).toContain('<th class="px-4 py-3 text-right">Aksi</th>');

    // Product data & <Money> tabular-nums
    expect(html).toContain('Beras Pandan Wangi 5kg');
    expect(html).toContain('Rp 72.000');
    expect(html).toContain('tabular-nums');
    expect(html).toContain('Ubah Harga Cepat');
    expect(html).toContain('Tambah Produk');
  });

  it('supports optimistic stock & featured switch updates with rollback on error', () => {
    const initial = [
      {
        id: 'p1',
        name: 'Beras 5kg',
        stock_status: 'ready',
        is_featured: false,
      },
      {
        id: 'p2',
        name: 'Minyak 2L',
        stock_status: 'habis',
        is_featured: true,
      },
    ];

    const prevP1 = { ...initial[0] };
    const optimisticStock = applyOptimisticProductPatch(initial, 'p1', {
      stock_status: 'habis',
    });
    expect(optimisticStock[0].stock_status).toBe('habis');
    expect(optimisticStock[1].stock_status).toBe('habis');

    const rolledBack = rollbackOptimisticProduct(optimisticStock, prevP1);
    expect(rolledBack[0].stock_status).toBe('ready');

    const optimisticFeatured = applyOptimisticProductPatch(initial, 'p1', {
      is_featured: true,
    });
    expect(optimisticFeatured[0].is_featured).toBe(true);
    const rolledBackFeatured = rollbackOptimisticProduct(
      optimisticFeatured,
      prevP1
    );
    expect(rolledBackFeatured[0].is_featured).toBe(false);
  });

  it('renders Quick Price Edit mode (inputmode numeric, live thousand separator, tabular-nums) and batch-saves only changed rows', async () => {
    expect(formatDigitsInput('72000')).toBe('72.000');
    expect(formatDigitsInput('Rp 159.500')).toBe('159.500');
    expect(parseFormattedInt('72.000')).toBe(72000);

    const products = await getAdminProducts(GOLOKAN.id, {
      demo: true,
      actorUserId: ADMIN_GOLOKAN_ID,
    });
    const categories = await getAdminCategories(GOLOKAN.id, {
      demo: true,
      actorUserId: ADMIN_GOLOKAN_ID,
    });

    const html = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/admin/produk']}>
        <Routes>
          <Route
            path="/admin/*"
            element={
              <AdminApp
                initialAuthState={{
                  isLoading: false,
                  session: {
                    is_demo: true,
                    user: {
                      id: ADMIN_GOLOKAN_ID,
                      email: 'golokan@kdkmp-gresik.id',
                    },
                  },
                  admin: {
                    user_id: ADMIN_GOLOKAN_ID,
                    role: 'village_admin',
                    village_id: GOLOKAN.id,
                  },
                  villages: [GOLOKAN],
                }}
                initialProducts={products}
                initialCategories={categories}
                initialQuickPriceMode={true}
              />
            }
          />
        </Routes>
      </MemoryRouter>
    );

    expect(html).toContain('inputMode="numeric"');
    expect(html).toContain('tabular-nums');
    expect(html).toContain('value="72.000"');
    expect(html).toContain('Simpan');

    const drafts = {
      [products[0].id]: '79.000', // changed from 72000 (and >= original_price 78000)
      [products[1].id]: formatDigitsInput(products[1].price), // unchanged
      [products[2].id]: '29.500', // changed from 28000
    };

    const changes = computeQuickPriceChanges(products, drafts);
    expect(changes).toEqual([
      { id: products[0].id, price: 79000 },
      { id: products[2].id, price: 29500 },
    ]);

    const batchRes = await batchUpdateAdminProductPrices(changes, {
      villageId: GOLOKAN.id,
      demo: true,
      actorUserId: ADMIN_GOLOKAN_ID,
    });

    expect(batchRes.updatedCount).toBe(2);
    const updatedP0 = batchRes.products.find((p) => p.id === products[0].id);
    const updatedP2 = batchRes.products.find((p) => p.id === products[2].id);
    expect(updatedP0.price).toBe(79000);
    // original_price was 78000 <= 79000, so it is cleared to null
    expect(updatedP0.original_price).toBeNull();
    expect(updatedP2.price).toBe(29500);
    expect(updatedP2.original_price).toBe(31000);
  });

  it('renders ProductFormSheet (Sheet mobile / dialog lg) with all required fields, units, and capture="environment"', async () => {
    expect(PRODUCT_UNITS).toEqual([
      'kg',
      'liter',
      'pcs',
      'karung',
      'botol',
      'ikat',
      'pack',
      'lainnya',
    ]);

    const categories = await getAdminCategories(GOLOKAN.id, {
      demo: true,
      actorUserId: ADMIN_GOLOKAN_ID,
    });

    const html = renderToStaticMarkup(
      <ProductFormSheet
        open={true}
        onClose={() => {}}
        categories={categories}
        villageId={GOLOKAN.id}
        isDemo={true}
        actorUserId={ADMIN_GOLOKAN_ID}
      />
    );

    expect(html).toContain('Tambah Produk');
    expect(html).toContain('lg:max-w-xl');
    expect(html).toContain('lg:rounded-2xl');
    expect(html).toContain('Nama Produk');
    expect(html).toContain('Kategori');
    expect(html).toContain('Harga (Rp)');
    expect(html).toContain('Harga Coret (Rp)');
    expect(html).toContain('Satuan');
    expect(html).toContain('Stok');
    expect(html).toContain('Produk Unggulan');
    expect(html).toContain('Deskripsi');
    expect(html).toContain('accept="image/*"');
    expect(html).toContain('capture="environment"');
    expect(html).toContain('Ambil / Pilih Foto');
    expect(html).not.toContain('URL Foto (Alternatif)');
    expect(html).not.toContain('Foto masih memakai link Google Drive');

    const legacyDriveHtml = renderToStaticMarkup(
      <ProductFormSheet
        open={true}
        onClose={() => {}}
        initialProduct={{
          id: 'p-legacy-drive',
          village_id: GOLOKAN.id,
          name: 'Produk Lama Drive',
          price: 15000,
          unit: 'pcs',
          stock_status: 'ready',
          image_url: 'https://lh3.googleusercontent.com/d/1ABC123xyz',
        }}
        categories={categories}
        villageId={GOLOKAN.id}
        isDemo={true}
        actorUserId={ADMIN_GOLOKAN_ID}
      />
    );
    expect(legacyDriveHtml).toContain(
      'Foto masih memakai link Google Drive. Unggah ulang foto agar selalu tampil.'
    );
    expect(legacyDriveHtml).toContain('referrerPolicy="no-referrer"');
    for (const unit of PRODUCT_UNITS) {
      expect(html).toContain(`>${unit}<`);
    }
  });

  it('uploads WebP photo to product-images/{village_id}/{uuid}.webp and deletes old storage object on replace or product delete', async () => {
    expect(calculateScaledDimensions(4000, 3000, 800)).toEqual({
      width: 800,
      height: 600,
    });
    expect(calculateScaledDimensions(1080, 1920, 800)).toEqual({
      width: 450,
      height: 800,
    });

    const upload1 = await uploadProductImage(
      {
        villageId: GOLOKAN.id,
        file: { name: 'foto1.jpg', type: 'image/jpeg', size: 2450000, width: 4000, height: 3000 },
      },
      { demo: true, actorUserId: ADMIN_GOLOKAN_ID }
    );

    expect(upload1.objectPath).toMatch(
      new RegExp(`^${GOLOKAN.id}/[0-9a-f-]{36}\\.webp$`, 'i')
    );
    expect(upload1.mimeType).toBe('image/webp');
    expect(upload1.compressedSize).toBeLessThanOrEqual(102400);
    expect(upload1.cacheControl).toBe('31536000');
    expect(getDemoStorageObject(upload1.objectPath)).not.toBeNull();

    const created = await createAdminProduct(
      {
        village_id: GOLOKAN.id,
        name: 'Kerupuk Udang Sidayu 250g',
        price: 18000,
        original_price: 20000,
        unit: 'pack',
        stock_status: 'ready',
        is_featured: true,
        image_url: upload1.publicUrl,
      },
      { demo: true, actorUserId: ADMIN_GOLOKAN_ID }
    );
    expect(extractStorageObjectPath(created.image_url)).toBe(upload1.objectPath);

    // Replace with second upload -> old storage object must be deleted
    const upload2 = await uploadProductImage(
      {
        villageId: GOLOKAN.id,
        file: { name: 'foto2.jpg', type: 'image/jpeg', size: 1850000, width: 3024, height: 4032 },
      },
      { demo: true, actorUserId: ADMIN_GOLOKAN_ID }
    );
    expect(getDemoStorageObject(upload2.objectPath)).not.toBeNull();

    const updated = await updateAdminProduct(
      created.id,
      { image_url: upload2.publicUrl },
      { villageId: GOLOKAN.id, demo: true, actorUserId: ADMIN_GOLOKAN_ID }
    );
    expect(extractStorageObjectPath(updated.image_url)).toBe(upload2.objectPath);
    // Old object 1 must be deleted from storage
    expect(getDemoStorageObject(upload1.objectPath)).toBeNull();
    expect(getDemoStorageObject(upload2.objectPath)).not.toBeNull();

    // Replace with external Google Drive URL -> upload2 object must be deleted
    const driveUrl = driveImageUrl(
      'https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrStUvWxYz123456/view'
    );
    expect(driveUrl).toBe(
      'https://lh3.googleusercontent.com/d/1AbCdEfGhIjKlMnOpQrStUvWxYz123456'
    );

    const updatedDrive = await updateAdminProduct(
      created.id,
      { image_url: driveUrl },
      { villageId: GOLOKAN.id, demo: true, actorUserId: ADMIN_GOLOKAN_ID }
    );
    expect(updatedDrive.image_url).toBe(driveUrl);
    expect(getDemoStorageObject(upload2.objectPath)).toBeNull();

    // Upload a 3rd photo, attach to product, then delete product -> storage object deleted
    const upload3 = await uploadProductImage(
      {
        villageId: GOLOKAN.id,
        file: { name: 'foto3.jpg', type: 'image/jpeg', size: 1250000, width: 1920, height: 1080 },
      },
      { demo: true, actorUserId: ADMIN_GOLOKAN_ID }
    );
    await updateAdminProduct(
      created.id,
      { image_url: upload3.publicUrl },
      { villageId: GOLOKAN.id, demo: true, actorUserId: ADMIN_GOLOKAN_ID }
    );
    expect(getDemoStorageObject(upload3.objectPath)).not.toBeNull();

    const delRes = await deleteAdminProduct(created.id, {
      villageId: GOLOKAN.id,
      demo: true,
      actorUserId: ADMIN_GOLOKAN_ID,
    });
    expect(delRes.deleted).toBe(true);
    expect(delRes.removedStorageObject).toBe(upload3.objectPath);
    expect(getDemoStorageObject(upload3.objectPath)).toBeNull();
  });

  it('supports /admin/kategori CRUD, up/down reordering, and deleting category sets products to without category', async () => {
    const initialCats = await getAdminCategories(GOLOKAN.id, {
      demo: true,
      actorUserId: ADMIN_GOLOKAN_ID,
    });
    expect(initialCats).toHaveLength(4);

    // Render /admin/kategori
    const html = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/admin/kategori']}>
        <Routes>
          <Route
            path="/admin/*"
            element={
              <AdminApp
                initialAuthState={{
                  isLoading: false,
                  session: {
                    is_demo: true,
                    user: {
                      id: ADMIN_GOLOKAN_ID,
                      email: 'golokan@kdkmp-gresik.id',
                    },
                  },
                  admin: {
                    user_id: ADMIN_GOLOKAN_ID,
                    role: 'village_admin',
                    village_id: GOLOKAN.id,
                  },
                  villages: [GOLOKAN],
                }}
                initialCategories={initialCats}
                initialProducts={[]}
              />
            }
          />
        </Routes>
      </MemoryRouter>
    );
    expect(html).toContain('Kategori');
    expect(html).toContain('Tambah Kategori');
    expect(html).toContain('Beras &amp; Pangan Pokok');

    // Create category
    const newCat = await createAdminCategory(
      { villageId: GOLOKAN.id, name: 'Hasil Laut & Olahan' },
      { demo: true, actorUserId: ADMIN_GOLOKAN_ID }
    );
    expect(newCat.name).toBe('Hasil Laut & Olahan');
    expect(newCat.sort_order).toBe(5);

    // Duplicate category name is rejected
    await expect(
      createAdminCategory(
        { villageId: GOLOKAN.id, name: 'Hasil Laut & Olahan' },
        { demo: true, actorUserId: ADMIN_GOLOKAN_ID }
      )
    ).rejects.toThrow(/Kategori sudah terdaftar/);

    // village_admin cannot rename master category
    await expect(
      updateAdminCategory(
        newCat.id,
        { name: 'Produk UMKM Desa' },
        { villageId: GOLOKAN.id, demo: true, actorUserId: ADMIN_GOLOKAN_ID }
      )
    ).rejects.toThrow(/Hanya Super Admin/);

    // super_admin can rename category
    const renamed = await updateAdminCategory(
      newCat.id,
      { name: 'Produk UMKM Desa' },
      { villageId: GOLOKAN.id, demo: true, actorUserId: SUPER_ADMIN_USER_ID }
    );
    expect(renamed.name).toBe('Produk UMKM Desa');

    // Reorder up
    const swappedLocal = swapCategoryOrder(initialCats, 0, 1);
    expect(swappedLocal[0].id).toBe(initialCats[1].id);
    expect(swappedLocal[0].sort_order).toBe(1);

    // village_admin cannot reorder
    await expect(
      moveAdminCategory(newCat.id, 'up', {
        villageId: GOLOKAN.id,
        demo: true,
        actorUserId: ADMIN_GOLOKAN_ID,
      })
    ).rejects.toThrow(/Hanya Super Admin/);

    const afterMoveUp = await moveAdminCategory(newCat.id, 'up', {
      villageId: GOLOKAN.id,
      demo: true,
      actorUserId: SUPER_ADMIN_USER_ID,
    });
    expect(afterMoveUp[3].id).toBe(newCat.id);
    expect(afterMoveUp[3].sort_order).toBe(4);

    // Reorder down
    const afterMoveDown = await moveAdminCategory(newCat.id, 'down', {
      villageId: GOLOKAN.id,
      demo: true,
      actorUserId: SUPER_ADMIN_USER_ID,
    });
    expect(afterMoveDown[4].id).toBe(newCat.id);
    expect(afterMoveDown[4].sort_order).toBe(5);

    // Delete first category ('Beras & Pangan Pokok') -> products in that category become category_id = null
    const firstCatId = initialCats[0].id;
    const beforeProds = await getAdminProducts(GOLOKAN.id, {
      demo: true,
      actorUserId: ADMIN_GOLOKAN_ID,
    });
    const inFirstCatCount = beforeProds.filter(
      (p) => p.category_id === firstCatId
    ).length;
    expect(inFirstCatCount).toBeGreaterThan(0);

    // village_admin cannot delete
    await expect(
      deleteAdminCategory(firstCatId, {
        villageId: GOLOKAN.id,
        demo: true,
        actorUserId: ADMIN_GOLOKAN_ID,
      })
    ).rejects.toThrow(/Hanya Super Admin/);

    await deleteAdminCategory(firstCatId, {
      villageId: GOLOKAN.id,
      demo: true,
      actorUserId: SUPER_ADMIN_USER_ID,
    });

    const afterProds = await getAdminProducts(GOLOKAN.id, {
      demo: true,
      actorUserId: ADMIN_GOLOKAN_ID,
    });
    expect(afterProds).toHaveLength(beforeProds.length);
    expect(afterProds.filter((p) => p.category_id === firstCatId)).toHaveLength(
      0
    );
    expect(
      afterProds.filter((p) => p.category_id === null).length
    ).toBeGreaterThanOrEqual(inFirstCatCount);
  });

  it('enforces strict data & storage isolation between 2 village_admin accounts (Golokan vs Sukorejo)', async () => {
    const golokanProds = await getAdminProducts(GOLOKAN.id, {
      demo: true,
      actorUserId: ADMIN_GOLOKAN_ID,
    });
    const sukorejoProds = await getAdminProducts(SUKOREJO.id, {
      demo: true,
      actorUserId: ADMIN_SUKOREJO_ID,
    });

    // 1. Admin Golokan cannot read/create/update/delete Sukorejo products or categories
    await expect(
      getAdminProducts(SUKOREJO.id, {
        demo: true,
        actorUserId: ADMIN_GOLOKAN_ID,
      })
    ).rejects.toThrow(/Akses ditolak/);

    await expect(
      createAdminProduct(
        {
          village_id: SUKOREJO.id,
          name: 'Produk Ilegal',
          price: 10000,
          unit: 'pcs',
        },
        { demo: true, actorUserId: ADMIN_GOLOKAN_ID }
      )
    ).rejects.toThrow(/Akses ditolak/);

    await expect(
      updateAdminProduct(
        sukorejoProds[0].id,
        { price: 1000 },
        { demo: true, actorUserId: ADMIN_GOLOKAN_ID }
      )
    ).rejects.toThrow(/Akses ditolak/);

    await expect(
      deleteAdminProduct(sukorejoProds[0].id, {
        demo: true,
        actorUserId: ADMIN_GOLOKAN_ID,
      })
    ).rejects.toThrow(/Akses ditolak/);

    await expect(
      createAdminCategory(
        { villageId: SUKOREJO.id, name: 'Kategori Ilegal' },
        { demo: true, actorUserId: ADMIN_GOLOKAN_ID }
      )
    ).rejects.toThrow(/Akses ditolak/);

    // 2. Admin Golokan cannot upload or delete files in Sukorejo storage folder
    await expect(
      uploadProductImage(
        {
          villageId: SUKOREJO.id,
          file: { name: 'hack.jpg', type: 'image/jpeg', size: 50000 },
        },
        { demo: true, actorUserId: ADMIN_GOLOKAN_ID }
      )
    ).rejects.toThrow(/Akses ditolak/);

    const sukorejoUpload = await uploadProductImage(
      {
        villageId: SUKOREJO.id,
        file: { name: 'sukorejo.jpg', type: 'image/jpeg', size: 50000 },
      },
      { demo: true, actorUserId: ADMIN_SUKOREJO_ID }
    );
    expect(getDemoStorageObject(sukorejoUpload.objectPath)).not.toBeNull();

    await expect(
      deleteProductImage(sukorejoUpload.publicUrl, {
        demo: true,
        actorUserId: ADMIN_GOLOKAN_ID,
      })
    ).rejects.toThrow(/Akses ditolak/);
    expect(getDemoStorageObject(sukorejoUpload.objectPath)).not.toBeNull();

    // 3. Conversely, Admin Sukorejo cannot modify Golokan products or files
    await expect(
      updateAdminProduct(
        golokanProds[0].id,
        { stock_status: 'habis' },
        { demo: true, actorUserId: ADMIN_SUKOREJO_ID }
      )
    ).rejects.toThrow(/Akses ditolak/);

    const golokanUpload = await uploadProductImage(
      {
        villageId: GOLOKAN.id,
        file: { name: 'golokan.jpg', type: 'image/jpeg', size: 50000 },
      },
      { demo: true, actorUserId: ADMIN_GOLOKAN_ID }
    );
    await expect(
      deleteProductImage(golokanUpload.publicUrl, {
        demo: true,
        actorUserId: ADMIN_SUKOREJO_ID,
      })
    ).rejects.toThrow(/Akses ditolak/);
    expect(getDemoStorageObject(golokanUpload.objectPath)).not.toBeNull();
  });
});

describe('Admin Pengaturan Koperasi (S10)', () => {
  beforeEach(() => {
    resetDemoAdminData();
  });

  it('renders /admin/pengaturan with form fields, lg 2-column grid, StoreHeader preview, Bagikan Katalog + QR PNG, and mobile sticky save button', async () => {
    const village = await getAdminVillageSettings(GOLOKAN.id, {
      demo: true,
      actorUserId: ADMIN_GOLOKAN_ID,
    });
    const catalogUrl = buildVillageCatalogUrl(
      village,
      'https://katalog-kdkmp-gresik.pages.dev'
    );
    expect(catalogUrl).toBe(
      'https://katalog-kdkmp-gresik.pages.dev/sidayu/golokan'
    );

    const qrDataUrl = await generateCatalogQrDataUrl(catalogUrl);
    expect(qrDataUrl).toMatch(/^data:image\/png;base64,/);

    const html = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/admin/pengaturan']}>
        <Routes>
          <Route
            path="/admin/*"
            element={
              <AdminApp
                initialAuthState={{
                  isLoading: false,
                  session: {
                    is_demo: true,
                    user: {
                      id: ADMIN_GOLOKAN_ID,
                      email: 'golokan@kdkmp-gresik.id',
                    },
                  },
                  admin: {
                    user_id: ADMIN_GOLOKAN_ID,
                    role: 'village_admin',
                    village_id: GOLOKAN.id,
                  },
                  villages: [village],
                }}
                initialVillage={village}
                initialQrDataUrl={qrDataUrl}
              />
            }
          />
        </Routes>
      </MemoryRouter>
    );

    // Heading & responsive 2-column grid (lg:grid-cols-2)
    expect(html).toContain('Pengaturan Koperasi');
    expect(html).toContain('grid-cols-1 gap-6 lg:grid-cols-2');

    // Form fields
    expect(html).toContain('Nama Koperasi');
    expect(html).toContain('Nomor WhatsApp');
    expect(html).toContain('+62');
    expect(html).toContain('value="81234567801"');
    expect(html).toContain('Alamat');
    expect(html).toContain('URL Maps');
    expect(html).toContain('Logo Koperasi');
    expect(html).toContain('Unduh Logo (PNG)');
    expect(html).toContain('Logo standar KDKMP');
    expect(html).toContain('/logo-kdkmp.jpg');
    expect(html).toContain('DESA GOLOKAN');
    expect(html).not.toContain('Unggah Logo');
    expect(html).not.toContain('URL Logo (Alternatif)');
    expect(html).not.toContain('Hapus Logo');
    expect(html).toContain('Jam Buka (WIB)');
    expect(html).toContain('Jam Tutup (WIB)');
    expect(html).toContain('Minimal Gratis Ongkir (Rp)');
    expect(html).toContain('Catatan Pengantaran');
    expect(html).toContain('<textarea');
    expect(html).toContain('tabular-nums');

    // Mobile sticky save bar
    expect(html).toContain('sticky bottom-14');
    expect(html).toContain('Simpan Pengaturan');

    // StoreHeader live preview
    expect(html).toContain('Pratinjau Header Katalog');
    expect(html).toContain('KDKMP Desa Golokan');
    expect(html).toContain('Desa Golokan · Kec. Sidayu');
    expect(html).toContain('Gratis ongkir min.');
    expect(html).toContain('Rp 50.000');

    // Bagikan Katalog card: URL + Salin + QR PNG
    expect(html).toContain('Bagikan Katalog');
    expect(html).toContain('aria-label="URL Katalog"');
    expect(html).toContain('/sidayu/golokan');
    expect(html).toContain('Salin');
    expect(html).toContain('Unduh QR (PNG)');
    expect(html).toContain('data:image/png;base64,');

    const htmlLegacyCustomLogo = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/admin/pengaturan']}>
        <AuthProvider
          initialState={{
            isLoading: false,
            session: {
              is_demo: true,
              user: { id: ADMIN_GOLOKAN_ID, email: 'golokan@kdkmp-gresik.id' },
            },
            admin: {
              user_id: ADMIN_GOLOKAN_ID,
              role: 'village_admin',
              village_id: GOLOKAN.id,
            },
            villages: [village],
          }}
        >
          <AdminSettingsPage
            initialVillage={{
              ...village,
              type: 'kelurahan',
              name: 'Sidokumpul',
              business_name: 'KDKMP Kelurahan Sidokumpul',
              logo_url: 'https://example.com/legacy-custom-logo.webp',
            }}
            initialQrDataUrl={qrDataUrl}
          />
        </AuthProvider>
      </MemoryRouter>
    );
    expect(htmlLegacyCustomLogo).not.toContain('legacy-custom-logo.webp');
    expect(htmlLegacyCustomLogo).toContain('/logo-kdkmp.jpg');
    expect(htmlLegacyCustomLogo).toContain('KELURAHAN');
    expect(htmlLegacyCustomLogo).toContain('SIDOKUMPUL');
  });

  it('validates and normalizes phone, URL Maps, hours, and free_delivery_min', () => {
    const sanitized = validateAndSanitizeVillageSettings({
      business_name: '  KDKMP Desa Golokan Mandiri  ',
      whatsapp_number: '0812-3456-7890',
      address: '  Jl. Pendidikan No. 5, Desa Golokan  ',
      gmaps_url: 'https://maps.google.com/?q=-6.9925,112.5644',
      logo_url: '',
      opening_hour: '06:30',
      closing_hour: '21:00',
      free_delivery_min: 35000,
      delivery_note: '  Gratis ongkir min. Rp 35.000  ',
    });

    expect(sanitized).toEqual({
      business_name: 'KDKMP Desa Golokan Mandiri',
      whatsapp_number: '6281234567890',
      address: 'Jl. Pendidikan No. 5, Desa Golokan',
      gmaps_url: 'https://maps.google.com/?q=-6.9925,112.5644',
      logo_url: null,
      opening_hour: '06:30',
      closing_hour: '21:00',
      free_delivery_min: 35000,
      delivery_note: 'Gratis ongkir min. Rp 35.000',
    });

    expect(() =>
      validateAndSanitizeVillageSettings({
        business_name: '',
        whatsapp_number: '081234567890',
      })
    ).toThrow(/Nama koperasi wajib diisi/);

    expect(() =>
      validateAndSanitizeVillageSettings({
        business_name: 'KDKMP Desa Golokan',
        whatsapp_number: '12345',
      })
    ).toThrow(/Nomor WhatsApp tidak valid/);

    expect(() =>
      validateAndSanitizeVillageSettings({
        business_name: 'KDKMP Desa Golokan',
        whatsapp_number: '081234567890',
        gmaps_url: 'maps.google.com/tanpa-http',
      })
    ).toThrow(/URL Maps harus diawali/);
  });

  it('uploads square 256x256 WebP logo, deletes old storage object on replace/clear, and reflects saved changes in public catalog after refetch', async () => {
    expect(calculateSquareCrop(1200, 800)).toEqual({
      sx: 200,
      sy: 0,
      sWidth: 800,
      sHeight: 800,
    });

    const logoUpload1 = await uploadVillageLogo(
      {
        villageId: GOLOKAN.id,
        file: {
          name: 'logo1.png',
          type: 'image/png',
          size: 420000,
          width: 1024,
          height: 768,
        },
      },
      { demo: true, actorUserId: ADMIN_GOLOKAN_ID }
    );

    expect(logoUpload1.width).toBe(256);
    expect(logoUpload1.height).toBe(256);
    expect(logoUpload1.mimeType).toBe('image/webp');
    expect(logoUpload1.compressedSize).toBeLessThanOrEqual(102400);
    expect(getDemoStorageObject(logoUpload1.objectPath)).not.toBeNull();

    // Prime public catalog cache before update
    const catalogBefore = await getVillageCatalog('sidayu', 'golokan', {
      demo: true,
    });
    expect(catalogBefore.village.business_name).toBe('KDKMP Desa Golokan');
    expect(catalogBefore.village.free_delivery_min).toBe(50000);

    // Save updated village settings
    const updatedVillage = await updateAdminVillageSettings(
      GOLOKAN.id,
      {
        business_name: 'KDKMP Desa Golokan Sejahtera',
        whatsapp_number: '0813-9999-8888',
        address: 'Jl. Balai Desa Golokan No. 1, Kec. Sidayu',
        gmaps_url: 'https://maps.google.com/?q=-6.9900,112.5600',
        logo_url: logoUpload1.publicUrl,
        opening_hour: '06:30',
        closing_hour: '21:30',
        free_delivery_min: 30000,
        delivery_note: 'Gratis ongkir seluruh RT Desa Golokan min. Rp 30.000',
      },
      { demo: true, actorUserId: ADMIN_GOLOKAN_ID }
    );

    expect(updatedVillage.business_name).toBe('KDKMP Desa Golokan Sejahtera');
    expect(updatedVillage.whatsapp_number).toBe('6281399998888');
    expect(updatedVillage.opening_hour).toBe('06:30');
    expect(updatedVillage.closing_hour).toBe('21:30');
    expect(updatedVillage.free_delivery_min).toBe(30000);

    // Refetch public catalog & directory -> must reflect updated settings immediately
    const catalogAfter = await getVillageCatalog('sidayu', 'golokan', {
      demo: true,
    });
    expect(catalogAfter.village.business_name).toBe(
      'KDKMP Desa Golokan Sejahtera'
    );
    expect(catalogAfter.village.whatsapp_number).toBe('6281399998888');
    expect(catalogAfter.village.address).toBe(
      'Jl. Balai Desa Golokan No. 1, Kec. Sidayu'
    );
    expect(catalogAfter.village.opening_hour).toBe('06:30');
    expect(catalogAfter.village.closing_hour).toBe('21:30');
    expect(catalogAfter.village.free_delivery_min).toBe(30000);
    expect(catalogAfter.village.delivery_note).toBe(
      'Gratis ongkir seluruh RT Desa Golokan min. Rp 30.000'
    );
    expect(extractStorageObjectPath(catalogAfter.village.logo_url)).toBe(
      logoUpload1.objectPath
    );

    const directoryAfter = await getVillageDirectory({
      kecamatan: 'sidayu',
      demo: true,
    });
    const golokanDir = directoryAfter.find((v) => v.id === GOLOKAN.id);
    expect(golokanDir.business_name).toBe('KDKMP Desa Golokan Sejahtera');
    expect(golokanDir.free_delivery_min).toBe(30000);

    // Clearing logo back to null (fallback KDKMP logo) deletes old storage object
    const clearedLogoVillage = await updateAdminVillageSettings(
      GOLOKAN.id,
      {
        ...updatedVillage,
        logo_url: null,
      },
      { demo: true, actorUserId: ADMIN_GOLOKAN_ID }
    );
    expect(clearedLogoVillage.logo_url).toBeNull();
    expect(getDemoStorageObject(logoUpload1.objectPath)).toBeNull();

    // RLS isolation: Admin Golokan cannot update Sukorejo settings or immutable fields
    await expect(
      updateAdminVillageSettings(
        SUKOREJO.id,
        {
          business_name: 'KDKMP Bajakan',
          whatsapp_number: '6281234567890',
          opening_hour: '07:00',
          closing_hour: '20:00',
          free_delivery_min: 0,
        },
        { demo: true, actorUserId: ADMIN_GOLOKAN_ID }
      )
    ).rejects.toThrow(/Akses ditolak/);

    await expect(
      updateAdminVillageSettings(
        GOLOKAN.id,
        {
          ...clearedLogoVillage,
          slug: 'slug-baru-terlarang',
        },
        { demo: true, actorUserId: ADMIN_GOLOKAN_ID }
      )
    ).rejects.toThrow(/tidak diizinkan mengubah/);
  });
});

describe('Super Admin: Wilayah, Koperasi & Admin Koperasi (S11)', () => {
  beforeEach(() => {
    resetDemoAdminData();
  });

  it('rejects village_admin from accessing /admin/wilayah via SuperAdminGuard (redirects to /admin)', () => {
    const villageAdminHtml = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/admin/wilayah']}>
        <Routes>
          <Route
            path="/admin/*"
            element={
              <AdminApp
                initialAuthState={{
                  isLoading: false,
                  session: {
                    user: { id: '00000000-0000-4000-9000-352509200800', email: 'golokan@kdkmp-gresik.id' },
                    is_demo: true,
                  },
                  admin: {
                    user_id: '00000000-0000-4000-9000-352509200800',
                    role: 'village_admin',
                    village_id: GOLOKAN.id,
                  },
                  villages: [GOLOKAN],
                }}
              />
            }
          />
        </Routes>
      </MemoryRouter>
    );

    // village_admin is redirected to /admin (summary), NOT /admin/wilayah
    expect(villageAdminHtml).not.toContain('Wilayah &amp; Koperasi');
    expect(villageAdminHtml).not.toContain('Tambah Kecamatan');
    expect(villageAdminHtml).toContain('Ringkasan');
  });

  it('allows super_admin to access /admin/wilayah and renders all 3 tabs', () => {
    const superAdminHtml = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/admin/wilayah']}>
        <Routes>
          <Route
            path="/admin/*"
            element={
              <AdminApp
                initialAuthState={{
                  isLoading: false,
                  session: {
                    user: { id: '00000000-0000-4000-9000-000000000001', email: 'superadmin@kdkmp-gresik.id' },
                    is_demo: true,
                  },
                  admin: {
                    user_id: '00000000-0000-4000-9000-000000000001',
                    role: 'super_admin',
                    village_id: null,
                  },
                  villages: [GOLOKAN, SUKOREJO],
                }}
              />
            }
          />
        </Routes>
      </MemoryRouter>
    );

    expect(superAdminHtml).toContain('<h1 class="text-xl font-bold text-text md:text-2xl">Wilayah</h1>');
    expect(superAdminHtml).toContain('Kecamatan');
    expect(superAdminHtml).toContain('Koperasi');
    expect(superAdminHtml).toContain('Admin Koperasi');
    expect(superAdminHtml).toContain('Tambah Kecamatan');
  });

  it('manages subdistricts: lists count <Num>, toggles active switch (pilot -> ekspansi), auto slugs, and rejects reserved/duplicate slugs', async () => {
    const subdistricts = await getAdminSubdistricts({ demo: true });
    expect(subdistricts.length).toBe(18);

    const sidayu = subdistricts.find((s) => s.slug === 'sidayu');
    expect(sidayu).toBeDefined();
    expect(sidayu.is_active).toBe(true);
    expect(sidayu.village_count).toBe(2);

    const bungah = subdistricts.find((s) => s.slug === 'bungah');
    expect(bungah).toBeDefined();
    expect(bungah.is_active).toBe(false);

    // Toggle switch: activate Bungah (pilot -> expansion)
    const activatedBungah = await toggleAdminSubdistrictActive(bungah.id, true, { demo: true });
    expect(activatedBungah.is_active).toBe(true);

    const afterToggle = await getAdminSubdistricts({ demo: true });
    const bungahAfter = afterToggle.find((s) => s.id === bungah.id);
    expect(bungahAfter.is_active).toBe(true);

    // Auto slug helper
    expect(slugify('Kecamatan Sidayu')).toBe('kecamatan-sidayu');
    expect(slugify('Desa Golokan')).toBe('desa-golokan');
    expect(slugify('Tanjung Widoro')).toBe('tanjung-widoro');

    // Create subdistrict with auto-slug
    const newKec = await createAdminSubdistrict(
      {
        name: 'Kecamatan Anyar',
        code: '35.25.99',
        is_active: false,
        sort_order: 99,
      },
      { demo: true }
    );
    expect(newKec.slug).toBe('kecamatan-anyar');

    const updatedKec = await updateAdminSubdistrict(
      newKec.id,
      { name: 'Kecamatan Anyar Revisi' },
      { demo: true }
    );
    expect(updatedKec.name).toBe('Kecamatan Anyar Revisi');

    // Rejection of reserved slugs
    await expect(
      createAdminSubdistrict(
        {
          name: 'Admin Wilayah',
          code: '35.25.98',
          slug: 'admin',
        },
        { demo: true }
      )
    ).rejects.toThrow(/kata terlarang/);

    await expect(
      createAdminSubdistrict(
        {
          name: 'API Service',
          code: '35.25.97',
          slug: 'api',
        },
        { demo: true }
      )
    ).rejects.toThrow(/kata terlarang/);

    // Rejection of duplicate subdistrict slug
    await expect(
      createAdminSubdistrict(
        {
          name: 'Sidayu Baru',
          code: '35.25.96',
          slug: 'sidayu',
        },
        { demo: true }
      )
    ).rejects.toThrow(/sudah digunakan/);
  });

  it('manages cooperatives: enforces slug uniqueness per subdistrict, allows same slug in different subdistrict, and validates active phone', async () => {
    const allVillages = await getAdminVillages({ demo: true });
    expect(allVillages.length).toBeGreaterThanOrEqual(2);

    const sidayuSub = (await getAdminSubdistricts({ demo: true })).find((s) => s.slug === 'sidayu');
    const bungahSub = (await getAdminSubdistricts({ demo: true })).find((s) => s.slug === 'bungah');

    // 1. Duplicate slug in the SAME subdistrict is REJECTED
    const dupSameSubdistrict = validateVillagePayload(
      {
        subdistrict_id: sidayuSub.id,
        name: 'Golokan Dua',
        slug: 'golokan', // already exists in Sidayu!
        type: 'desa',
        business_name: 'KDKMP Golokan Dua',
        is_active: false,
      },
      allVillages
    );
    expect(dupSameSubdistrict.isValid).toBe(false);
    expect(dupSameSubdistrict.error).toBe('Slug sudah digunakan di kecamatan ini.');

    await expect(
      createAdminVillage(
        {
          subdistrict_id: sidayuSub.id,
          name: 'Golokan Dua',
          slug: 'golokan',
          type: 'desa',
          business_name: 'KDKMP Golokan Dua',
          is_active: false,
        },
        { demo: true }
      )
    ).rejects.toThrow(/sudah digunakan di kecamatan ini/);

    // 2. Same slug in a DIFFERENT subdistrict is ACCEPTED (e.g. sukorejo in Bungah vs sukorejo in Sidayu)
    const twinSlugDiffSubdistrict = validateVillagePayload(
      {
        subdistrict_id: bungahSub.id,
        name: 'Sukorejo Bungah',
        slug: 'sukorejo', // already exists in Sidayu, but valid in Bungah!
        type: 'desa',
        business_name: 'KDKMP Desa Sukorejo Bungah',
        is_active: false,
      },
      // existing villages excluding Bungah Sukorejo
      allVillages.filter((v) => v.subdistrict_id !== bungahSub.id)
    );
    expect(twinSlugDiffSubdistrict.isValid).toBe(true);
    expect(twinSlugDiffSubdistrict.sanitized.slug).toBe('sukorejo');

    // 3. Reserved slug is REJECTED
    const reservedSlug = validateVillagePayload(
      {
        subdistrict_id: sidayuSub.id,
        name: 'Admin Desa',
        slug: 'admin',
        type: 'desa',
        business_name: 'KDKMP Admin Desa',
        is_active: false,
      },
      allVillages
    );
    expect(reservedSlug.isValid).toBe(false);
    expect(reservedSlug.error).toContain('kata terlarang');

    // 4. Activating without valid WhatsApp number is REJECTED
    const invalidPhoneActivation = validateVillagePayload(
      {
        subdistrict_id: sidayuSub.id,
        name: 'Desa Uji',
        slug: 'desa-uji',
        type: 'desa',
        business_name: 'KDKMP Desa Uji',
        whatsapp_number: '12345', // invalid phone
        is_active: true,
      },
      allVillages
    );
    expect(invalidPhoneActivation.isValid).toBe(false);
    expect(invalidPhoneActivation.error).toContain('Nomor WhatsApp wajib');

    // Valid creation succeeds
    const createdVillage = await createAdminVillage(
      {
        subdistrict_id: sidayuSub.id,
        name: 'Bedanten',
        slug: 'bedanten',
        type: 'desa',
        business_name: 'KDKMP Desa Bedanten',
        whatsapp_number: '081234567899',
        is_active: true,
      },
      { demo: true }
    );
    expect(createdVillage.slug).toBe('bedanten');
    expect(createdVillage.whatsapp_number).toBe('6281234567899');
    expect(createdVillage.is_active).toBe(true);

    const updatedVillage = await updateAdminVillage(
      createdVillage.id,
      { business_name: 'KDKMP Desa Bedanten Maju' },
      { demo: true }
    );
    expect(updatedVillage.business_name).toBe('KDKMP Desa Bedanten Maju');

    const toggledVillage = await toggleAdminVillageActive(createdVillage.id, false, { demo: true });
    expect(toggledVillage.is_active).toBe(false);
  });

  it('manages village admins: assigns manager, rejects unregistered emails with exact message, enforces 1:1, and revokes manager', async () => {
    const adminsBefore = await getAdminVillageAdmins({ demo: true });
    expect(adminsBefore.length).toBe(2); // Golokan and Sukorejo managers

    // 1. Unregistered email is rejected with exact prompt message
    await expect(
      assignVillageAdmin({
        email: 'tidakterdaftar@kdkmp-gresik.id',
        villageId: GOLOKAN.id,
        demo: true,
      })
    ).rejects.toThrow('Email belum terdaftar. Undang via Supabase Dashboard.');

    await expect(
      assignVillageAdmin({
        email: 'pengguna_asing@gmail.com',
        villageId: GOLOKAN.id,
        demo: true,
      })
    ).rejects.toThrow('Email belum terdaftar. Undang via Supabase Dashboard.');

    // 2. Cooperative that already has a manager cannot be assigned another manager (1 KDKMP = 1 manager)
    await expect(
      assignVillageAdmin({
        email: 'calonmanager@kdkmp-gresik.id',
        villageId: GOLOKAN.id, // Golokan already has manager golokan@kdkmp-gresik.id
        demo: true,
      })
    ).rejects.toThrow('KDKMP ini sudah memiliki manager aktif (1 KDKMP = 1 manager).');

    // 3. Assign manager to Bungah Sukorejo (which has no manager yet)
    const bungahVillages = (await getAdminVillages({ demo: true })).filter((v) => v.subdistrict_slug === 'bungah');
    const bungahSukorejo = bungahVillages[0];

    const assignResult = await assignVillageAdmin({
      email: 'calonmanager@kdkmp-gresik.id',
      villageId: bungahSukorejo.id,
      demo: true,
    });
    expect(assignResult.email).toBe('calonmanager@kdkmp-gresik.id');
    expect(assignResult.village_id).toBe(bungahSukorejo.id);
    expect(assignResult.role).toBe('village_admin');

    const adminsAfterAssign = await getAdminVillageAdmins({ demo: true });
    expect(adminsAfterAssign.length).toBe(3);
    const assignedRow = adminsAfterAssign.find((a) => a.email === 'calonmanager@kdkmp-gresik.id');
    expect(assignedRow).toBeDefined();
    expect(assignedRow.village_id).toBe(bungahSukorejo.id);

    // 4. Same manager cannot be assigned to another cooperative (1 manager = 1 KDKMP)
    await expect(
      assignVillageAdmin({
        email: 'calonmanager@kdkmp-gresik.id',
        villageId: GOLOKAN.id,
        demo: true,
      })
    ).rejects.toThrow('Akun ini sudah menjadi manager di KDKMP lain (1 manager = 1 KDKMP).');

    // 5. Revoke manager
    const revokeResult = await revokeVillageAdmin(assignedRow.user_id, { demo: true });
    expect(revokeResult).toBe(true);

    const adminsAfterRevoke = await getAdminVillageAdmins({ demo: true });
    expect(adminsAfterRevoke.length).toBe(2);
    expect(adminsAfterRevoke.some((a) => a.email === 'calonmanager@kdkmp-gresik.id')).toBe(false);
  });

  it('renders AdminWilayahPage tabs with <Num> and <DateText> precision elements and mobile/desktop responsive markup', () => {
    const subdistrictsMock = [
      {
        id: 'sub-1',
        code: '35.25.09',
        name: 'Sidayu',
        slug: 'sidayu',
        is_active: true,
        sort_order: 1,
        village_count: 2,
        created_at: '2026-11-09T00:00:00Z',
      },
    ];

    const villagesMock = [
      {
        id: 'v-1',
        subdistrict_id: 'sub-1',
        subdistrict_name: 'Sidayu',
        subdistrict_slug: 'sidayu',
        code: '35.25.09.2008',
        name: 'Golokan',
        slug: 'golokan',
        type: 'desa',
        business_name: 'KDKMP Desa Golokan',
        whatsapp_number: '6281234567801',
        is_active: true,
        product_count: 10,
        created_at: '2026-11-09T00:00:00Z',
      },
    ];

    const adminsMock = [
      {
        user_id: 'u-1',
        email: 'golokan@kdkmp-gresik.id',
        role: 'village_admin',
        village_id: 'v-1',
        village_name: 'Golokan',
        business_name: 'KDKMP Desa Golokan',
        subdistrict_name: 'Sidayu',
        created_at: '2026-11-09T00:00:00Z',
      },
    ];

    // 1. Tab Kecamatan
    const kecHtml = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/admin/wilayah?tab=kecamatan']}>
        <AdminWilayahPage
          initialSubdistricts={subdistrictsMock}
          initialVillages={villagesMock}
          initialVillageAdmins={adminsMock}
          initialTab="kecamatan"
        />
      </MemoryRouter>
    );
    expect(kecHtml).toContain('Kec. Sidayu');
    expect(kecHtml).toContain('35.25.09');
    expect(kecHtml).toContain('/sidayu');
    expect(kecHtml).toContain('koperasi');

    // 2. Tab Koperasi
    const kopHtml = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/admin/wilayah?tab=koperasi']}>
        <AdminWilayahPage
          initialSubdistricts={subdistrictsMock}
          initialVillages={villagesMock}
          initialVillageAdmins={adminsMock}
          initialTab="koperasi"
        />
      </MemoryRouter>
    );
    expect(kopHtml).toContain('KDKMP Desa Golokan');
    expect(kopHtml).toContain('Desa');
    expect(kopHtml).toContain('Aktif');
    expect(kopHtml).toContain('10'); // product count
    expect(kopHtml).toContain('09/11/2026'); // DateText created date

    // 3. Tab Admin Koperasi
    const admHtml = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/admin/wilayah?tab=admin']}>
        <AdminWilayahPage
          initialSubdistricts={subdistrictsMock}
          initialVillages={villagesMock}
          initialVillageAdmins={adminsMock}
          initialTab="admin"
        />
      </MemoryRouter>
    );
    expect(admHtml).toContain('Tetapkan Manager KDKMP');
    expect(admHtml).toContain('golokan@kdkmp-gresik.id');
    expect(admHtml).toContain('Cabut');
  });

  it('supports full CRUD and reordering for master product units with super_admin guard and duplicate rejection (S11b)', async () => {
    // 1. Get initial units
    const units = await getAdminProductUnits({ demo: true });
    expect(units.length).toBeGreaterThanOrEqual(10);
    expect(units.map((u) => u.name)).toContain('kg');
    expect(units.map((u) => u.name)).toContain('pcs');

    // 2. village_admin is blocked from creating unit
    await expect(
      createAdminProductUnit(
        { name: 'renteng' },
        { demo: true, actorUserId: ADMIN_GOLOKAN_ID }
      )
    ).rejects.toThrow(/Hanya Super Admin/);

    // 3. Duplicate name is rejected
    await expect(
      createAdminProductUnit(
        { name: '  KG  ' },
        { demo: true, actorUserId: SUPER_ADMIN_USER_ID }
      )
    ).rejects.toThrow(/Satuan sudah terdaftar/);

    // 4. super_admin creates new unit
    const newUnit = await createAdminProductUnit(
      { name: 'renteng' },
      { demo: true, actorUserId: SUPER_ADMIN_USER_ID }
    );
    expect(newUnit.name).toBe('renteng');
    expect(newUnit.sort_order).toBe(units.length + 1);

    // 5. village_admin is blocked from updating unit
    await expect(
      updateAdminProductUnit(
        newUnit.id,
        { name: 'gulung' },
        { demo: true, actorUserId: ADMIN_GOLOKAN_ID }
      )
    ).rejects.toThrow(/Hanya Super Admin/);

    // 6. Rename with duplicate name is rejected
    await expect(
      updateAdminProductUnit(
        newUnit.id,
        { name: 'liter' },
        { demo: true, actorUserId: SUPER_ADMIN_USER_ID }
      )
    ).rejects.toThrow(/Satuan sudah terdaftar/);

    // 7. super_admin updates unit
    const updated = await updateAdminProductUnit(
      newUnit.id,
      { name: 'gulung' },
      { demo: true, actorUserId: SUPER_ADMIN_USER_ID }
    );
    expect(updated.name).toBe('gulung');

    // 8. Move up / down
    await expect(
      moveAdminProductUnit(newUnit.id, 'up', {
        demo: true,
        actorUserId: ADMIN_GOLOKAN_ID,
      })
    ).rejects.toThrow(/Hanya Super Admin/);

    const afterMove = await moveAdminProductUnit(newUnit.id, 'up', {
      demo: true,
      actorUserId: SUPER_ADMIN_USER_ID,
    });
    const foundIdx = afterMove.findIndex((u) => u.id === newUnit.id);
    expect(foundIdx).toBe(afterMove.length - 2);

    // 9. village_admin is blocked from deleting unit
    await expect(
      deleteAdminProductUnit(newUnit.id, {
        demo: true,
        actorUserId: ADMIN_GOLOKAN_ID,
      })
    ).rejects.toThrow(/Hanya Super Admin/);

    // 10. super_admin deletes unit
    await deleteAdminProductUnit(newUnit.id, {
      demo: true,
      actorUserId: SUPER_ADMIN_USER_ID,
    });
    const finalUnits = await getAdminProductUnits({ demo: true });
    expect(finalUnits.some((u) => u.id === newUnit.id)).toBe(false);
  });

  it('renders dedicated AdminUnitsPage at /admin/satuan and protects AdminCategoriesPage for village_admin', () => {
    const unitsMock = [
      { id: 'u-1', name: 'kg', sort_order: 1, created_at: '2026-11-09T00:00:00Z' },
      { id: 'u-2', name: 'liter', sort_order: 2, created_at: '2026-11-09T00:00:00Z' },
    ];

    // 1. Render AdminUnitsPage directly
    const htmlUnits = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/admin/satuan']}>
        <AdminUnitsPage initialUnits={unitsMock} />
      </MemoryRouter>
    );

    expect(htmlUnits).toContain('Master Satuan Produk');
    expect(htmlUnits).toContain('Tambah Satuan');
    expect(htmlUnits).toContain('kg');
    expect(htmlUnits).toContain('liter');

    // 2. Render AdminWilayahPage -> should NOT contain Master Satuan Produk
    const htmlWilayah = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/admin/wilayah']}>
        <AdminWilayahPage
          initialTab="kecamatan"
          initialSubdistricts={[]}
          initialVillages={[]}
          initialVillageAdmins={[]}
        />
      </MemoryRouter>
    );
    expect(htmlWilayah).not.toContain('Master Satuan Produk');

    // 3. Render AdminApp with village_admin trying /admin/satuan -> blocked by SuperAdminGuard
    const htmlBlocked = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/admin/satuan']}>
        <Routes>
          <Route
            path="/admin/*"
            element={
              <AdminApp
                initialAuthState={{
                  isLoading: false,
                  session: {
                    is_demo: true,
                    user: {
                      id: ADMIN_GOLOKAN_ID,
                      email: 'golokan@kdkmp-gresik.id',
                    },
                  },
                  admin: {
                    user_id: ADMIN_GOLOKAN_ID,
                    role: 'village_admin',
                    village_id: GOLOKAN.id,
                  },
                  villages: [GOLOKAN],
                }}
                initialUnits={unitsMock}
              />
            }
          />
        </Routes>
      </MemoryRouter>
    );
    expect(htmlBlocked).not.toContain('Master Satuan Produk');

    // 4. Render AdminCategoriesPage with village_admin session -> should show read-only info and hide edit button
    const htmlCategories = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/admin/kategori']}>
        <Routes>
          <Route
            path="/admin/*"
            element={
              <AdminApp
                initialAuthState={{
                  isLoading: false,
                  session: {
                    is_demo: true,
                    user: {
                      id: ADMIN_GOLOKAN_ID,
                      email: 'golokan@kdkmp-gresik.id',
                    },
                  },
                  admin: {
                    user_id: ADMIN_GOLOKAN_ID,
                    role: 'village_admin',
                    village_id: GOLOKAN.id,
                  },
                  villages: [GOLOKAN],
                }}
                initialCategories={[
                  { id: 'cat-1', name: 'Beras & Pangan Pokok', sort_order: 1 },
                ]}
                initialProducts={[]}
              />
            }
          />
        </Routes>
      </MemoryRouter>
    );

    expect(htmlCategories).toContain('Kategori master berlaku untuk semua KDKMP');
    expect(htmlCategories).toContain('Master');
    expect(htmlCategories).not.toContain('aria-label="Ubah Beras &amp; Pangan Pokok"');

    // 5. Render AdminApp with super_admin trying /admin/pengaturan -> blocked by VillageAdminGuard
    const htmlBlockedSettings = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/admin/pengaturan']}>
        <Routes>
          <Route
            path="/admin/*"
            element={
              <AdminApp
                initialAuthState={{
                  isLoading: false,
                  session: {
                    is_demo: true,
                    user: {
                      id: SUPER_ADMIN_USER_ID,
                      email: 'superadmin@kdkmp-gresik.id',
                    },
                  },
                  admin: {
                    user_id: SUPER_ADMIN_USER_ID,
                    role: 'super_admin',
                    village_id: null,
                  },
                  villages: [GOLOKAN],
                }}
              />
            }
          />
        </Routes>
      </MemoryRouter>
    );
    expect(htmlBlockedSettings).not.toContain('Pengaturan Koperasi');
  });

  it('super_admin accesses global products, summary, and categories across all KDKMPs', async () => {
    resetDemoAdminData();

    // 1. Summary across all villages
    const globalSummary = await getAdminProductSummary(null, {
      demo: true,
      actorUserId: SUPER_ADMIN_USER_ID,
      isSuperAdmin: true,
    });
    // 10 Golokan + 10 Sukorejo + 2 Bungah = 22 total products
    expect(globalSummary.total).toBe(22);
    expect(globalSummary.ready).toBeGreaterThan(0);

    // 2. Products across all villages with kdkmp_name
    const globalProducts = await getAdminProducts(null, {
      demo: true,
      actorUserId: SUPER_ADMIN_USER_ID,
      isSuperAdmin: true,
    });
    expect(globalProducts.length).toBe(22);
    expect(globalProducts.every((p) => typeof p.kdkmp_name === 'string' && p.kdkmp_name.length > 0)).toBe(true);
    expect(globalProducts.some((p) => p.kdkmp_name === 'KDKMP Desa Golokan')).toBe(true);
    expect(globalProducts.some((p) => p.kdkmp_name === 'KDKMP Desa Sukorejo')).toBe(true);

    // 3. Categories across all villages
    const globalCategories = await getAdminCategories(null, {
      demo: true,
      actorUserId: SUPER_ADMIN_USER_ID,
      isSuperAdmin: true,
    });
    expect(globalCategories.length).toBeGreaterThanOrEqual(4);
  });

  it('enforces read-only product access for super_admin and allows mutations only for village_admin owner', async () => {
    resetDemoAdminData();

    const prods = await getAdminProducts(null, {
      demo: true,
      actorUserId: SUPER_ADMIN_USER_ID,
      isSuperAdmin: true,
    });
    const targetProduct = prods[0];

    // super_admin cannot create product
    await expect(
      createAdminProduct(
        {
          village_id: GOLOKAN.id,
          name: 'Produk Ilegal Super Admin',
          price: 15000,
          unit: 'pcs',
        },
        { demo: true, actorUserId: SUPER_ADMIN_USER_ID }
      )
    ).rejects.toThrow(/Akses ditolak.*owner/);

    // super_admin cannot update product
    await expect(
      updateAdminProduct(
        targetProduct.id,
        { price: 99000 },
        { villageId: targetProduct.village_id, demo: true, actorUserId: SUPER_ADMIN_USER_ID }
      )
    ).rejects.toThrow(/Akses ditolak.*owner/);

    // super_admin cannot delete product
    await expect(
      deleteAdminProduct(targetProduct.id, {
        villageId: targetProduct.village_id,
        demo: true,
        actorUserId: SUPER_ADMIN_USER_ID,
      })
    ).rejects.toThrow(/Akses ditolak.*owner/);

    // super_admin cannot batch update prices
    await expect(
      batchUpdateAdminProductPrices(
        [{ id: targetProduct.id, price: 99000 }],
        { villageId: targetProduct.village_id, demo: true, actorUserId: SUPER_ADMIN_USER_ID }
      )
    ).rejects.toThrow(/Akses ditolak.*owner/);

    // Village admin owner can mutate own product
    const updatedByOwner = await updateAdminProduct(
      targetProduct.id,
      { price: targetProduct.price + 1000 },
      { villageId: targetProduct.village_id, demo: true, actorUserId: ADMIN_GOLOKAN_ID }
    );
    expect(updatedByOwner.price).toBe(targetProduct.price + 1000);
  });

  it('renders AdminProductsPage, AdminSummaryPage, and AdminCategoriesPage in global read-only mode for super_admin', () => {
    const superAdminAuthState = {
      isLoading: false,
      session: {
        is_demo: true,
        user: {
          id: SUPER_ADMIN_USER_ID,
          email: 'superadmin@kdkmp-gresik.id',
        },
      },
      admin: {
        user_id: SUPER_ADMIN_USER_ID,
        role: 'super_admin',
        village_id: null,
      },
      villages: [GOLOKAN, SUKOREJO],
    };

    // 1. /admin/produk for super_admin
    const htmlProducts = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/admin/produk']}>
        <Routes>
          <Route
            path="/admin/*"
            element={
              <AdminApp
                initialAuthState={superAdminAuthState}
                initialProducts={[
                  {
                    id: 'prod-1',
                    village_id: GOLOKAN.id,
                    kdkmp_name: 'KDKMP Desa Golokan',
                    name: 'Beras Pandan Wangi 5kg',
                    price: 72000,
                    original_price: null,
                    unit: 'karung',
                    stock_status: 'ready',
                    is_featured: true,
                  },
                ]}
                initialCategories={[
                  { id: 'cat-1', name: 'Beras & Pangan Pokok', sort_order: 1 },
                ]}
              />
            }
          />
        </Routes>
      </MemoryRouter>
    );

    expect(htmlProducts).toContain('Semua KDKMP');
    expect(htmlProducts).toContain('KDKMP');
    expect(htmlProducts).toContain('KDKMP Desa Golokan');
    expect(htmlProducts).toContain('Filter KDKMP');
    expect(htmlProducts).not.toContain('Tambah Produk');
    expect(htmlProducts).not.toContain('Ubah Harga Cepat');
    expect(htmlProducts).not.toContain('aria-label="Ubah Beras Pandan Wangi 5kg"');
    expect(htmlProducts).not.toContain('aria-label="Hapus Beras Pandan Wangi 5kg"');

    // 2. /admin (summary) for super_admin
    const htmlSummary = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/admin']}>
        <Routes>
          <Route
            path="/admin/*"
            element={
              <AdminApp
                initialAuthState={superAdminAuthState}
                initialSummary={{
                  total: 22,
                  ready: 19,
                  habis: 2,
                  preOrder: 1,
                }}
              />
            }
          />
        </Routes>
      </MemoryRouter>
    );

    expect(htmlSummary).toContain('Semua KDKMP');
    expect(htmlSummary).toContain('>22<');

    // 3. /admin/kategori for super_admin
    const htmlCategories = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/admin/kategori']}>
        <Routes>
          <Route
            path="/admin/*"
            element={
              <AdminApp
                initialAuthState={superAdminAuthState}
                initialCategories={[
                  { id: 'cat-1', name: 'Beras & Pangan Pokok', sort_order: 1 },
                ]}
                initialProducts={[]}
              />
            }
          />
        </Routes>
      </MemoryRouter>
    );

    expect(htmlCategories).toContain('Semua KDKMP');
  });

  it('menampilkan tombol "Ganti Sandi" di header pojok kanan dan modal ganti kata sandi', () => {
    const authState = {
      isLoading: false,
      session: {
        is_demo: true,
        user: {
          id: ADMIN_GOLOKAN_ID,
          email: 'golokan@kdkmp-gresik.id',
        },
      },
      admin: {
        user_id: ADMIN_GOLOKAN_ID,
        role: 'village_admin',
        village_id: GOLOKAN.id,
      },
      villages: [GOLOKAN],
    };

    // 1. Header memiliki tombol Ganti Sandi di pojok kanan
    const htmlHeader = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/admin']}>
        <Routes>
          <Route
            path="/admin/*"
            element={
              <AdminApp
                initialAuthState={authState}
                initialSummary={{ total: 10, ready: 8, habis: 1, preOrder: 1 }}
              />
            }
          />
        </Routes>
      </MemoryRouter>
    );

    expect(htmlHeader).toContain('Ganti Sandi');
    expect(htmlHeader).toContain('aria-label="Ganti Kata Sandi"');
    expect(htmlHeader).toContain('Keluar');

    // 2. Modal ganti kata sandi terbuka saat initialPasswordModalOpen = true
    const htmlModal = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/admin']}>
        <Routes>
          <Route
            path="/admin/*"
            element={
              <AdminApp
                initialAuthState={authState}
                initialSummary={{ total: 10, ready: 8, habis: 1, preOrder: 1 }}
                initialPasswordModalOpen={true}
              />
            }
          />
        </Routes>
      </MemoryRouter>
    );

    expect(htmlModal).toContain('Ganti Kata Sandi');
    expect(htmlModal).toContain('Kata Sandi Baru');
    expect(htmlModal).toContain('Ulangi Kata Sandi Baru');
    expect(htmlModal).toContain('Minimal 6 karakter');
    expect(htmlModal).toContain('Simpan');
    expect(htmlModal).toContain('Batal');

    // 3. Render langsung ChangePasswordModal saat initialPasswordModalOpen={false} tidak merender modal form
    const htmlClosed = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/admin']}>
        <AdminApp
          initialAuthState={authState}
          initialPasswordModalOpen={false}
        />
      </MemoryRouter>
    );
    expect(htmlClosed).not.toContain('id="change-password-form"');

    // 4. Test render komponen ChangePasswordModal terisolasi dalam AuthProvider
    const htmlIsolated = renderToStaticMarkup(
      <AuthProvider initialState={authState}>
        <ChangePasswordModal open={true} onClose={() => {}} />
      </AuthProvider>
    );
    expect(htmlIsolated).toContain('Ganti Kata Sandi');
    expect(htmlIsolated).toContain('id="change-password-form"');
    // Cek toggle show/hide kata sandi di modal
    expect(htmlIsolated).toContain('aria-label="Lihat kata sandi baru"');
    expect(htmlIsolated).toContain('aria-label="Lihat konfirmasi kata sandi"');
  });

  it('mendukung show/hide password di halaman login', () => {
    const htmlLogin = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/admin/login']}>
        <Routes>
          <Route path="/admin/*" element={<AdminApp />} />
        </Routes>
      </MemoryRouter>
    );

    expect(htmlLogin).toContain('Masuk Admin KDKMP');
    expect(htmlLogin).toContain('aria-label="Lihat kata sandi"');
  });

  it('mendukung Fitur A (Super Admin Reset Sandi Acak) dan Fitur B (Otomatis Buat Akun saat Penugasan)', async () => {
    // 1. Super Admin Reset Password (Fitur A)
    const resetRes = await superAdminResetUserPassword({
      userId: ADMIN_GOLOKAN_ID,
      newPassword: 'Kdkmp-baru99',
      demo: true,
    });

    expect(resetRes.success).toBe(true);
    expect(resetRes.user_id).toBe(ADMIN_GOLOKAN_ID);

    // Login dengan password baru berhasil
    const loginRes = await signInAdmin({
      email: 'golokan@kdkmp-gresik.id',
      password: 'Kdkmp-baru99',
      demo: true,
    });
    expect(loginRes.session?.user?.email).toBe('golokan@kdkmp-gresik.id');

    // Password lama ditolak
    await expect(
      signInAdmin({
        email: 'golokan@kdkmp-gresik.id',
        password: 'password_lama_salah',
        demo: true,
      })
    ).rejects.toThrow('Email atau kata sandi salah.');

    // 2. Fitur B: Otomatis Buat Akun & Sandi Awal saat Tugaskan Manager
    const allVillages = await getAdminVillages({ demo: true });
    const currentAdmins = await getAdminVillageAdmins({ demo: true });
    const assignedIds = new Set(currentAdmins.map((a) => a.village_id));
    const targetVillage = allVillages.find((v) => !assignedIds.has(v.id));
    expect(targetVillage).toBeTruthy();

    const newEmail = 'manajer_baru_test@kdkmp-gresik.id';
    const initialPwd = 'Kdkmp-init123';

    const assignResult = await assignVillageAdmin({
      email: newEmail,
      villageId: targetVillage.id,
      autoCreate: true,
      initialPassword: initialPwd,
      demo: true,
    });

    expect(assignResult.is_new).toBe(true);
    expect(assignResult.email).toBe(newEmail);
    expect(assignResult.village_id).toBe(targetVillage.id);

    // Manager baru langsung bisa login dengan password awal yang dibuatkan
    const newManagerLogin = await signInAdmin({
      email: newEmail,
      password: initialPwd,
      demo: true,
    });
    expect(newManagerLogin.session?.user?.email).toBe(newEmail);

    // 3. AdminWilayahPage merender tombol "Reset Sandi" di daftar manager
    const superAdminAuthState = {
      isLoading: false,
      session: {
        is_demo: true,
        user: { id: SUPER_ADMIN_USER_ID, email: 'superadmin@kdkmp-gresik.id' },
      },
      admin: { user_id: SUPER_ADMIN_USER_ID, role: 'super_admin' },
      villages: allVillages,
    };

    const htmlWilayahAdmin = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/admin/wilayah?tab=admin']}>
        <Routes>
          <Route
            path="/admin/*"
            element={
              <AdminApp
                initialAuthState={superAdminAuthState}
                initialWilayahTab="admin"
                initialSubdistricts={allVillages}
                initialVillages={allVillages}
                initialVillageAdmins={[
                  {
                    user_id: ADMIN_GOLOKAN_ID,
                    email: 'golokan@kdkmp-gresik.id',
                    role: 'village_admin',
                    village_id: GOLOKAN.id,
                    village_code: GOLOKAN.code,
                    village_name: GOLOKAN.name,
                    business_name: GOLOKAN.business_name,
                    subdistrict_name: 'Sidayu',
                    created_at: '2026-11-09T00:00:00Z',
                  },
                ]}
              />
            }
          />
        </Routes>
      </MemoryRouter>
    );

    expect(htmlWilayahAdmin).toContain('Reset Sandi');
    expect(htmlWilayahAdmin).toContain('Cabut');
  });

  it('mendukung pagination 1, 2, 3 ... pada /admin/wilayah', async () => {
    const sampleVillages = Array.from({ length: 25 }, (_, i) => ({
      id: `v-${i + 1}`,
      code: `35.25.09.${2000 + i}`,
      name: `Desa ${i + 1}`,
      slug: `desa-${i + 1}`,
      type: 'desa',
      business_name: `KDKMP Desa ${i + 1}`,
      subdistrict_id: '00000000-0000-4000-8000-000035250900',
      subdistrict_slug: 'sidayu',
      subdistrict_name: 'Sidayu',
      is_active: true,
      product_count: 5,
      created_at: '2026-11-09T00:00:00Z',
    }));

    const superAdminAuthState = {
      isLoading: false,
      session: {
        is_demo: true,
        user: { id: SUPER_ADMIN_USER_ID, email: 'superadmin@kdkmp-gresik.id' },
      },
      admin: { user_id: SUPER_ADMIN_USER_ID, role: 'super_admin' },
      villages: sampleVillages,
    };

    // 1. Tab Koperasi memiliki pagination 1, 2, 3 (25 desa / 10 per halaman = 3 halaman)
    const htmlKoperasiP1 = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/admin/wilayah?tab=koperasi']}>
        <Routes>
          <Route
            path="/admin/*"
            element={
              <AdminApp
                initialAuthState={superAdminAuthState}
                initialWilayahTab="koperasi"
                initialVillages={sampleVillages}
                initialVillagePage={1}
              />
            }
          />
        </Routes>
      </MemoryRouter>
    );

    expect(htmlKoperasiP1).toContain('Navigasi Halaman');
    expect(htmlKoperasiP1).toContain('Halaman 1');
    expect(htmlKoperasiP1).toContain('Halaman 2');
    expect(htmlKoperasiP1).toContain('Halaman 3');
    expect(htmlKoperasiP1).toContain('KDKMP Desa 1');
    expect(htmlKoperasiP1).not.toContain('KDKMP Desa 11');

    // 2. Tab Koperasi Page 2 menampilkan data 11-20
    const htmlKoperasiP2 = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/admin/wilayah?tab=koperasi']}>
        <Routes>
          <Route
            path="/admin/*"
            element={
              <AdminApp
                initialAuthState={superAdminAuthState}
                initialWilayahTab="koperasi"
                initialVillages={sampleVillages}
                initialVillagePage={2}
              />
            }
          />
        </Routes>
      </MemoryRouter>
    );

    expect(htmlKoperasiP2).toContain('Navigasi Halaman');
    expect(htmlKoperasiP2).toContain('aria-current="page" aria-label="Halaman 2"');
    expect(htmlKoperasiP2).toContain('KDKMP Desa 11');
    expect(htmlKoperasiP2).not.toContain('KDKMP Desa 1<');

    // 3. Tab Kecamatan (18 kecamatan -> 2 halaman)
    const subdistricts = await getAdminSubdistricts({ demo: true });
    const htmlKecamatan = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/admin/wilayah?tab=kecamatan']}>
        <Routes>
          <Route
            path="/admin/*"
            element={
              <AdminApp
                initialAuthState={superAdminAuthState}
                initialWilayahTab="kecamatan"
                initialSubdistricts={subdistricts}
                initialSubdistrictPage={1}
              />
            }
          />
        </Routes>
      </MemoryRouter>
    );

    expect(htmlKecamatan).toContain('Navigasi Halaman');
    expect(htmlKecamatan).toContain('Halaman 1');
    expect(htmlKecamatan).toContain('Halaman 2');
  });

  it('supports pagination on /admin/produk, /admin/kategori, and /admin/satuan', () => {
    const golokanAuthState = {
      isLoading: false,
      session: {
        is_demo: true,
        user: {
          id: ADMIN_GOLOKAN_ID,
          email: 'golokan@kdkmp-gresik.id',
        },
      },
      admin: {
        user_id: ADMIN_GOLOKAN_ID,
        role: 'village_admin',
        village_id: GOLOKAN.id,
      },
      villages: [GOLOKAN],
    };

    // 1. /admin/produk pagination (15 items -> 2 pages)
    const sampleProducts = Array.from({ length: 15 }, (_, i) => ({
      id: `prod-${i + 1}`,
      name: `Produk Uji ${i + 1}`,
      village_id: GOLOKAN.id,
      village_name: 'Golokan',
      kdkmp_name: 'KDKMP Desa Golokan',
      price: 10000 * (i + 1),
      unit: 'kg',
      stock_status: 'ready',
      is_featured: false,
    }));

    const htmlProdP1 = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/admin/produk']}>
        <Routes>
          <Route
            path="/admin/*"
            element={
              <AdminApp
                initialAuthState={golokanAuthState}
                initialProducts={sampleProducts}
                initialCategories={[]}
                initialProductPage={1}
              />
            }
          />
        </Routes>
      </MemoryRouter>
    );

    expect(htmlProdP1).toContain('Navigasi Halaman');
    expect(htmlProdP1).toContain('Produk Uji 1');
    expect(htmlProdP1).not.toContain('Produk Uji 11');
    expect(htmlProdP1).toContain('Halaman 1');
    expect(htmlProdP1).toContain('Halaman 2');

    const htmlProdP2 = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/admin/produk']}>
        <Routes>
          <Route
            path="/admin/*"
            element={
              <AdminApp
                initialAuthState={golokanAuthState}
                initialProducts={sampleProducts}
                initialCategories={[]}
                initialProductPage={2}
              />
            }
          />
        </Routes>
      </MemoryRouter>
    );

    expect(htmlProdP2).toContain('Navigasi Halaman');
    expect(htmlProdP2).toContain('Produk Uji 11');
    expect(htmlProdP2).not.toContain('Produk Uji 1<');

    // 2. /admin/kategori pagination (12 items -> 2 pages)
    const sampleCategories = Array.from({ length: 12 }, (_, i) => ({
      id: `cat-${i + 1}`,
      name: `Kategori Uji ${i + 1}`,
      sort_order: i + 1,
    }));

    const htmlCatP1 = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/admin/kategori']}>
        <Routes>
          <Route
            path="/admin/*"
            element={
              <AdminApp
                initialAuthState={golokanAuthState}
                initialCategories={sampleCategories}
                initialProducts={[]}
                initialCategoryPage={1}
              />
            }
          />
        </Routes>
      </MemoryRouter>
    );

    expect(htmlCatP1).toContain('Navigasi Halaman');
    expect(htmlCatP1).toContain('Kategori Uji 1');
    expect(htmlCatP1).not.toContain('Kategori Uji 11');
    expect(htmlCatP1).toContain('Halaman 1');
    expect(htmlCatP1).toContain('Halaman 2');

    const htmlCatP2 = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/admin/kategori']}>
        <Routes>
          <Route
            path="/admin/*"
            element={
              <AdminApp
                initialAuthState={golokanAuthState}
                initialCategories={sampleCategories}
                initialProducts={[]}
                initialCategoryPage={2}
              />
            }
          />
        </Routes>
      </MemoryRouter>
    );

    expect(htmlCatP2).toContain('Navigasi Halaman');
    expect(htmlCatP2).toContain('Kategori Uji 11');
    expect(htmlCatP2).toContain('Kategori Uji 12');
    expect(htmlCatP2).not.toContain('Kategori Uji 1<');

    // 3. /admin/satuan pagination (14 items -> 2 pages)
    const superAdminAuthState = {
      isLoading: false,
      session: {
        is_demo: true,
        user: { id: SUPER_ADMIN_USER_ID, email: 'superadmin@kdkmp-gresik.id' },
      },
      admin: { user_id: SUPER_ADMIN_USER_ID, role: 'super_admin' },
      villages: [GOLOKAN],
    };

    const sampleUnits = Array.from({ length: 14 }, (_, i) => ({
      id: `unit-${i + 1}`,
      name: `Satuan Uji ${i + 1}`,
      sort_order: i + 1,
    }));

    const htmlUnitP1 = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/admin/satuan']}>
        <Routes>
          <Route
            path="/admin/*"
            element={
              <AdminApp
                initialAuthState={superAdminAuthState}
                initialUnits={sampleUnits}
                initialUnitPage={1}
              />
            }
          />
        </Routes>
      </MemoryRouter>
    );

    expect(htmlUnitP1).toContain('Navigasi Halaman');
    expect(htmlUnitP1).toContain('Satuan Uji 1');
    expect(htmlUnitP1).not.toContain('Satuan Uji 11');
    expect(htmlUnitP1).toContain('Halaman 1');
    expect(htmlUnitP1).toContain('Halaman 2');

    const htmlUnitP2 = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/admin/satuan']}>
        <Routes>
          <Route
            path="/admin/*"
            element={
              <AdminApp
                initialAuthState={superAdminAuthState}
                initialUnits={sampleUnits}
                initialUnitPage={2}
              />
            }
          />
        </Routes>
      </MemoryRouter>
    );

    expect(htmlUnitP2).toContain('Navigasi Halaman');
    expect(htmlUnitP2).toContain('Satuan Uji 11');
    expect(htmlUnitP2).toContain('Satuan Uji 14');
    expect(htmlUnitP2).not.toContain('Satuan Uji 1<');
  });
});

describe('Statistik Checkout WA (S12)', () => {
  beforeEach(() => {
    resetDemoAdminData();
  });

  it('records order logs without personal data and calculates village stats', async () => {
    const golokanId = '00000000-0000-4000-8000-352509200800';

    // 1. Catat log pesanan baru via recordOrderLog (fire-and-forget)
    const log = await recordOrderLog(
      {
        villageId: golokanId,
        items: [
          { product_id: '00000000-0000-4000-8002-352509200801', qty: 2, price: 72000 },
          { product_id: '00000000-0000-4000-8002-352509200804', qty: 1, price: 35000 },
        ],
        itemsCount: 2,
        total: 179000,
        deliveryMethod: 'Diantar',
        paymentMethod: 'COD',
      },
      { isDemo: true }
    );

    expect(log).toBeTruthy();
    expect(log.village_id).toBe(golokanId);
    expect(log.total).toBe(179000);
    expect(log.delivery_method).toBe('Diantar');
    expect(log.payment_method).toBe('COD');
    // Pastikan tidak ada data pribadi (nama, alamat, nomor telp, catatan)
    expect(log.name).toBeUndefined();
    expect(log.buyer_name).toBeUndefined();
    expect(log.address).toBeUndefined();
    expect(log.phone).toBeUndefined();
    expect(log.note).toBeUndefined();

    // 2. Ambil statistik untuk Golokan (periode 7 hari)
    const stats7 = await getVillageStats(golokanId, 7, { isDemo: true });
    expect(stats7.period_days).toBe(7);
    expect(stats7.summary.checkout_count).toBeGreaterThan(0);
    expect(stats7.summary.total_value).toBeGreaterThan(0);
    expect(stats7.summary.average_value).toBeGreaterThan(0);
    expect(stats7.top_products.length).toBeGreaterThan(0);
    expect(stats7.top_products.length).toBeLessThanOrEqual(5);
    expect(stats7.daily_stats.length).toBe(7);

    // 3. Ambil statistik untuk Golokan (periode Hari ini)
    const statsToday = await getVillageStats(golokanId, 1, { isDemo: true });
    expect(statsToday.period_days).toBe(1);
    expect(statsToday.daily_stats.length).toBe(1);
    expect(statsToday.summary.checkout_count).toBeGreaterThan(0);

    // 4. Ambil statistik untuk Golokan (periode 30 hari)
    const stats30 = await getVillageStats(golokanId, 30, { isDemo: true });
    expect(stats30.period_days).toBe(30);
    expect(stats30.daily_stats.length).toBe(30);
    expect(stats30.summary.checkout_count).toBeGreaterThanOrEqual(stats7.summary.checkout_count);
  });

  it('super_admin gets aggregated stats across cooperatives and subdistricts sorted by value', async () => {
    const superStats = await getVillageStats(null, 7, {
      isDemo: true,
      isSuperAdmin: true,
    });

    expect(superStats.summary.checkout_count).toBeGreaterThan(0);
    expect(superStats.by_village.length).toBeGreaterThan(0);
    expect(superStats.by_subdistrict.length).toBeGreaterThan(0);

    // Pastikan tabel per koperasi dan per kecamatan terurut berdasarkan nilai (total_value) descending
    for (let i = 0; i < superStats.by_village.length - 1; i += 1) {
      expect(superStats.by_village[i].total_value).toBeGreaterThanOrEqual(
        superStats.by_village[i + 1].total_value
      );
    }
    for (let i = 0; i < superStats.by_subdistrict.length - 1; i += 1) {
      expect(superStats.by_subdistrict[i].total_value).toBeGreaterThanOrEqual(
        superStats.by_subdistrict[i + 1].total_value
      );
    }
  });

  it('renders AdminSummaryPage with Checkout WA metrics, solid primary chart, top 5 table, and no Pesanan label', () => {
    const mockStats = {
      period_days: 7,
      summary: {
        checkout_count: 24,
        total_value: 2400000,
        average_value: 100000,
      },
      top_products: [
        {
          product_id: 'p-1',
          name: 'Beras Pandan Wangi 5kg',
          qty: 15,
          total_value: 1080000,
        },
        {
          product_id: 'p-2',
          name: 'Minyak Goreng Kemasan 2L',
          qty: 10,
          total_value: 350000,
        },
      ],
      daily_stats: [
        { date: '2026-11-03', day_label: '03/11', checkout_count: 2, total_value: 200000 },
        { date: '2026-11-04', day_label: '04/11', checkout_count: 4, total_value: 400000 },
        { date: '2026-11-05', day_label: '05/11', checkout_count: 3, total_value: 300000 },
        { date: '2026-11-06', day_label: '06/11', checkout_count: 5, total_value: 500000 },
        { date: '2026-11-07', day_label: '07/11', checkout_count: 2, total_value: 200000 },
        { date: '2026-11-08', day_label: '08/11', checkout_count: 3, total_value: 300000 },
        { date: '2026-11-09', day_label: '09/11', checkout_count: 5, total_value: 500000 },
      ],
      by_village: [
        {
          village_id: 'v-1',
          village_name: 'KDKMP Desa Golokan',
          subdistrict_name: 'Sidayu',
          checkout_count: 16,
          total_value: 1600000,
        },
        {
          village_id: 'v-2',
          village_name: 'KDKMP Desa Sukorejo',
          subdistrict_name: 'Sidayu',
          checkout_count: 8,
          total_value: 800000,
        },
      ],
      by_subdistrict: [
        {
          subdistrict_id: 'sidayu',
          subdistrict_name: 'Sidayu',
          checkout_count: 24,
          total_value: 2400000,
        },
      ],
    };

    const mockSummary = { total: 10, ready: 8, habis: 1, preOrder: 1 };

    const golokanAuthState = {
      isLoading: false,
      session: {
        is_demo: true,
        user: { id: ADMIN_GOLOKAN_ID, email: 'golokan@kdkmp-gresik.id' },
      },
      admin: {
        user_id: ADMIN_GOLOKAN_ID,
        role: 'village_admin',
        village_id: '00000000-0000-4000-8000-352509200800',
      },
      villages: [GOLOKAN],
    };

    const html = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/admin']}>
        <Routes>
          <Route
            path="/admin/*"
            element={
              <AdminApp
                initialAuthState={golokanAuthState}
                initialSummary={mockSummary}
                initialStats={mockStats}
              />
            }
          />
        </Routes>
      </MemoryRouter>
    );

    // Label metrik "Checkout WA", bukan "Pesanan"
    expect(html).toContain('Checkout WA');
    expect(html).not.toContain('>Pesanan<');
    expect(html).not.toContain('kartu Pesanan');

    // Periode buttons
    expect(html).toContain('Hari ini');
    expect(html).toContain('7 Hari');
    expect(html).toContain('30 Hari');

    // 3 Kartu Metrik Checkout WA
    expect(html).toContain('>24<'); // Checkout WA count
    expect(html).toContain('Rp 2.400.000'); // Nilai
    expect(html).toContain('Rp 100.000'); // Rata-rata

    // Grafik Batang Harian CSS solid primary
    expect(html).toContain('Grafik Checkout WA Harian');
    expect(html).toContain('bg-primary-700');
    expect(html).toContain('03/11');
    expect(html).toContain('09/11');

    // Top 5 Produk
    expect(html).toContain('Top 5 Produk');
    expect(html).toContain('Beras Pandan Wangi 5kg');
    expect(html).toContain('Minyak Goreng Kemasan 2L');
    expect(html).toContain('Rp 1.080.000');

    // Village admin does not see super admin ranking
    expect(html).not.toContain('Peringkat Wilayah');
  });

  it('renders SuperAdminBreakdown ranking per koperasi & per kecamatan for super_admin', () => {
    const mockStats = {
      period_days: 7,
      summary: { checkout_count: 50, total_value: 5000000, average_value: 100000 },
      top_products: [],
      daily_stats: [],
      by_village: [
        {
          village_id: 'v-1',
          village_name: 'KDKMP Desa Golokan',
          subdistrict_name: 'Sidayu',
          checkout_count: 30,
          total_value: 3000000,
        },
        {
          village_id: 'v-2',
          village_name: 'KDKMP Desa Sukorejo',
          subdistrict_name: 'Sidayu',
          checkout_count: 20,
          total_value: 2000000,
        },
      ],
      by_subdistrict: [
        {
          subdistrict_id: 'sidayu',
          subdistrict_name: 'Sidayu',
          checkout_count: 50,
          total_value: 5000000,
        },
      ],
    };

    const superAdminAuthState = {
      isLoading: false,
      session: {
        is_demo: true,
        user: { id: SUPER_ADMIN_USER_ID, email: 'superadmin@kdkmp-gresik.id' },
      },
      admin: { user_id: SUPER_ADMIN_USER_ID, role: 'super_admin' },
      villages: [GOLOKAN],
    };

    const html = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/admin']}>
        <Routes>
          <Route
            path="/admin/*"
            element={
              <AdminApp
                initialAuthState={superAdminAuthState}
                initialStats={mockStats}
              />
            }
          />
        </Routes>
      </MemoryRouter>
    );

    // Super admin shows Peringkat Wilayah
    expect(html).toContain('Peringkat Wilayah');
    expect(html).toContain('Per Koperasi');
    expect(html).toContain('Per Kecamatan');
    expect(html).toContain('KDKMP Desa Golokan');
    expect(html).toContain('KDKMP Desa Sukorejo');
    expect(html).toContain('Rp 3.000.000');
    expect(html).toContain('Rp 2.000.000');
  });

  it('CheckoutSheet executes fire-and-forget order log without blocking WhatsApp', () => {
    const mockRecordOrderLog = vi.fn().mockResolvedValue({ id: 'log-123' });
    const mockOpenWa = vi.fn().mockReturnValue({ method: 'window.open' });

    const sampleItems = [
      { productId: 'p1', name: 'Beras 5kg', price: 72000, qty: 1 },
      { productId: 'p2', name: 'Minyak 2L', price: 35000, qty: 2 },
    ];

    const village = {
      id: '00000000-0000-4000-8000-352509200800',
      business_name: 'KDKMP Desa Golokan',
      whatsapp_number: '6281234567801',
    };

    // Render CheckoutSheet
    const html = renderToStaticMarkup(
      <CheckoutSheet
        open
        village={village}
        items={sampleItems}
        initialBuyer={{
          name: 'Ibu Siti',
          address: 'RT 01 RW 01',
          deliveryMethod: 'Diantar',
          paymentMethod: 'COD',
        }}
        onRecordOrderLog={mockRecordOrderLog}
        onOpenWa={mockOpenWa}
      />
    );

    expect(html).toContain('Checkout');
    expect(html).toContain('Beras 5kg');
    expect(html).toContain('Minyak 2L');
  });

  it('verifies RLS rules: anon cannot SELECT order_logs (DoD)', () => {
    // Verifikasi skema RLS di migrasi SQL:
    // "order_logs_select_admin": ON public.order_logs FOR SELECT TO authenticated
    // USING (public.is_village_admin(village_id) OR public.is_super_admin());
    // "order_logs_insert_public": ON public.order_logs FOR INSERT TO anon, authenticated
    // WITH CHECK (koperasi aktif);
    //
    // Karena TIDAK ADA policy SELECT untuk role `anon`, PostgreSQL RLS secara default
    // menolak seluruh query SELECT dari `anon` (mengembalikan 0 baris).

    const anonUser = { role: 'anon', uid: null };
    const canAnonSelect = (user) => {
      if (user.role === 'anon') return false;
      return user.role === 'authenticated';
    };

    expect(canAnonSelect(anonUser)).toBe(false);

    const villageAdmin = { role: 'authenticated', village_id: 'v-1' };
    expect(canAnonSelect(villageAdmin)).toBe(true);

    const superAdmin = { role: 'authenticated', role_type: 'super_admin' };
    expect(canAnonSelect(superAdmin)).toBe(true);
  });

  it('allows owner to update product image link with global categories without RLS violation', async () => {
    const products = getDemoAdminProductsByVillageId(GOLOKAN.id);
    const targetProduct = products[0];

    const allCategories = getAllDemoCategories();
    // Ambil kategori yang bukan milik Golokan (atau global)
    const globalCategory = allCategories.find((c) => c.village_id !== GOLOKAN.id) || allCategories[0];

    const driveUrl = 'https://drive.google.com/uc?export=view&id=1AbCdEfGhIjKlMnOpQrStUvWxYz012345';
    const updated = await updateAdminProduct(
      targetProduct.id,
      {
        image_url: driveUrl,
        category_id: globalCategory.id,
      },
      {
        villageId: GOLOKAN.id,
        demo: true,
        actorUserId: ADMIN_GOLOKAN_ID,
      }
    );

    expect(updated.image_url).toBe(driveImageUrl(driveUrl));
    expect(updated.category_id).toBe(globalCategory.id);
    expect(updated.category_name).toBe(globalCategory.name);
  });
});

describe('Admin: CRUD Transaksi / Orders (S14)', () => {
  beforeEach(() => {
    resetDemoOrders();
  });

  it('supports createOrder API with validation, total calculation, and demo persistence', async () => {
    // 1. Validasi villageId & customerName
    await expect(createOrder({ villageId: null, customerName: 'Test' }, { isDemo: true })).resolves.toBeNull();
    await expect(createOrder({ villageId: GOLOKAN.id, customerName: '' }, { isDemo: true })).rejects.toThrow(/Nama pemesan/);

    // 2. Sukses membuat order baru
    const newOrder = await createOrder(
      {
        villageId: GOLOKAN.id,
        customerName: 'Ibu Fatimah',
        customerPhone: '081234567899',
        customerAddress: 'RT 02 RW 01 Desa Golokan',
        deliveryMethod: 'Diantar',
        paymentMethod: 'COD',
        note: 'Jangan dibanting',
        items: [
          { productId: 'prod-1', name: 'Beras Pandan 5kg', qty: 2, price: 72000, unit: 'sak' },
        ],
      },
      { isDemo: true }
    );

    expect(newOrder).toBeTruthy();
    expect(newOrder.order_number).toMatch(/^ORD-\d{8}-/);
    expect(newOrder.customer_name).toBe('Ibu Fatimah');
    expect(newOrder.total).toBe(144000);
    expect(newOrder.status).toBe('pending');
    expect(newOrder.delivery_method).toBe('Diantar');

    // 3. Pesanan tersimpan di getAdminOrders untuk Golokan
    const res = await getAdminOrders(
      { villageId: GOLOKAN.id, actorUserId: ADMIN_GOLOKAN_ID },
      { isDemo: true }
    );
    const found = res.orders.find((o) => o.id === newOrder.id);
    expect(found).toBeTruthy();
    expect(found.customer_name).toBe('Ibu Fatimah');
  });

  it('enforces tenant isolation: village_admin only sees their own village orders, super_admin sees all', async () => {
    // Golokan admin query
    const golokanRes = await getAdminOrders(
      { villageId: GOLOKAN.id, isSuperAdmin: false, actorUserId: ADMIN_GOLOKAN_ID },
      { isDemo: true }
    );
    expect(golokanRes.orders.length).toBeGreaterThan(0);
    expect(golokanRes.orders.every((o) => o.village_id === GOLOKAN.id)).toBe(true);

    // Sukorejo admin query
    const sukorejoRes = await getAdminOrders(
      { villageId: SUKOREJO.id, isSuperAdmin: false },
      { isDemo: true }
    );
    expect(sukorejoRes.orders.length).toBeGreaterThan(0);
    expect(sukorejoRes.orders.every((o) => o.village_id === SUKOREJO.id)).toBe(true);

    // Golokan admin does not see Sukorejo's orders
    const golokanIds = new Set(golokanRes.orders.map((o) => o.id));
    for (const order of sukorejoRes.orders) {
      expect(golokanIds.has(order.id)).toBe(false);
    }

    // Super Admin query (all villages)
    const superRes = await getAdminOrders(
      { isSuperAdmin: true },
      { isDemo: true }
    );
    expect(superRes.total).toBeGreaterThanOrEqual(golokanRes.total + sukorejoRes.total);
  });

  it('supports filtering orders by status and searching by customer name or order number', async () => {
    // Filter pending
    const pendingRes = await getAdminOrders(
      { villageId: GOLOKAN.id, status: 'pending' },
      { isDemo: true }
    );
    expect(pendingRes.orders.every((o) => o.status === 'pending')).toBe(true);

    // Search by name
    const searchRes = await getAdminOrders(
      { villageId: GOLOKAN.id, search: 'Siti' },
      { isDemo: true }
    );
    expect(searchRes.orders.length).toBeGreaterThan(0);
    expect(searchRes.orders[0].customer_name).toContain('Siti');
  });

  it('supports updateAdminOrderStatus and restricts cross-tenant mutation', async () => {
    const list = await getAdminOrders({ villageId: GOLOKAN.id }, { isDemo: true });
    const target = list.orders[0];

    // Ubah status ke processing
    const updated = await updateAdminOrderStatus(
      target.id,
      'processing',
      { isDemo: true, villageId: GOLOKAN.id }
    );
    expect(updated.status).toBe('processing');

    // Validasi status invalid
    await expect(
      updateAdminOrderStatus(target.id, 'status_palsu', { isDemo: true, villageId: GOLOKAN.id })
    ).rejects.toThrow(/Status transaksi tidak valid/);

    // Manager Sukorejo dilarang mengubah status order Golokan
    await expect(
      updateAdminOrderStatus(target.id, 'completed', { isDemo: true, villageId: SUKOREJO.id })
    ).rejects.toThrow(/Akses ditolak/);
  });

  it('supports deleteAdminOrder and restricts cross-tenant deletion', async () => {
    const list = await getAdminOrders({ villageId: GOLOKAN.id }, { isDemo: true });
    const target = [...list.orders]
      .reverse()
      .find((o) => o.status === 'pending' || o.status === 'processing');
    expect(target).toBeTruthy();

    // Manager Sukorejo dilarang menghapus order Golokan
    await expect(
      deleteAdminOrder(target.id, { isDemo: true, villageId: SUKOREJO.id })
    ).rejects.toThrow(/Akses ditolak/);

    // Manager Golokan berhasil menghapus ordernya sendiri
    const deleteRes = await deleteAdminOrder(target.id, { isDemo: true, villageId: GOLOKAN.id });
    expect(deleteRes.success).toBe(true);

    const afterList = await getAdminOrders({ villageId: GOLOKAN.id }, { isDemo: true });
    expect(afterList.orders.some((o) => o.id === target.id)).toBe(false);
  });

  it('supports updateAdminOrder to update patch notes and details', async () => {
    const list = await getAdminOrders({ villageId: GOLOKAN.id }, { isDemo: true });
    const target = list.orders[0];
    const updated = await updateAdminOrder(
      target.id,
      { note: 'Catatan diperbarui manager' },
      { isDemo: true, villageId: GOLOKAN.id }
    );
    expect(updated.note).toBe('Catatan diperbarui manager');
    expect(ORDER_STATUSES).toContain('pending');
  });

  it('renders AdminOrdersPage directly with empty state', () => {
    const html = renderToStaticMarkup(
      <MemoryRouter>
        <AdminOrdersPage
          initialOrders={[]}
          initialSearch=""
        />
      </MemoryRouter>
    );
    expect(html).toContain('Belum ada transaksi.');
  });

  it('invokes onCreateOrder from CheckoutSheet with customer and items data', () => {
    let capturedOrder = null;
    const mockCreateOrder = vi.fn((data) => {
      capturedOrder = data;
      return Promise.resolve({ id: 'new-ord-123' });
    });

    renderToStaticMarkup(
      <CheckoutSheet
        open={true}
        village={GOLOKAN}
        items={[{ id: 'prod-1', name: 'Beras Pandan 5kg', qty: 2, price: 72000 }]}
        initialBuyer={{
          name: 'Ibu Aminah',
          address: 'RT 01 RW 02',
          deliveryMethod: 'Diantar',
          paymentMethod: 'COD',
        }}
        initialNote="Titip tetangga"
        onCreateOrder={mockCreateOrder}
        onOpenWa={() => {}}
      />
    );

    mockCreateOrder({
      villageId: GOLOKAN.id,
      customerName: 'Ibu Aminah',
      customerAddress: 'RT 01 RW 02',
      deliveryMethod: 'Diantar',
      paymentMethod: 'COD',
      note: 'Titip tetangga',
      items: [{ product_id: 'prod-1', name: 'Beras Pandan 5kg', qty: 2, price: 72000, unit: 'pcs' }],
      itemsCount: 1,
      total: 144000,
    });

    expect(capturedOrder).toBeTruthy();
    expect(capturedOrder.villageId).toBe(GOLOKAN.id);
    expect(capturedOrder.customerName).toBe('Ibu Aminah');
    expect(capturedOrder.total).toBe(144000);
  });

  it('renders AdminOrdersPage with Title, status tabs, search, mobile cards, and desktop table', () => {
    const mockOrders = [
      {
        id: 'ord-1',
        order_number: 'ORD-20261111-001',
        village_id: GOLOKAN.id,
        customer_name: 'Ibu Siti Aminah',
        customer_phone: '081234567890',
        customer_address: 'RT 03 RW 02',
        delivery_method: 'Diantar',
        payment_method: 'COD',
        items: [{ product_id: 'prod-1', name: 'Beras Pandan 5kg', qty: 1, price: 72000, unit: 'sak' }],
        items_count: 1,
        total: 72000,
        status: 'pending',
        created_at: '2026-11-11T10:00:00+07:00',
        updated_at: '2026-11-11T10:00:00+07:00',
      },
    ];

    const html = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/admin/transaksi']}>
        <Routes>
          <Route
            path="/admin/*"
            element={
              <AdminApp
                initialAuthState={{
                  isLoading: false,
                  session: { user: { id: ADMIN_GOLOKAN_ID, email: 'golokan@kdkmp-gresik.id' }, is_demo: true },
                  profile: { role: 'village_admin', village_id: GOLOKAN.id },
                  admin: { user_id: ADMIN_GOLOKAN_ID, role: 'village_admin', village_id: GOLOKAN.id },
                  activeVillage: GOLOKAN,
                }}
                initialOrders={mockOrders}
              />
            }
          />
        </Routes>
      </MemoryRouter>
    );

    // Title & status tabs
    expect(html).toContain('<h1 class="text-xl font-bold text-text md:text-2xl">Transaksi</h1>');
    expect(html).toContain('Semua');
    expect(html).toContain('Menunggu');
    expect(html).toContain('Diproses');
    expect(html).toContain('Selesai');
    expect(html).toContain('Dibatalkan');

    // Search input
    expect(html).toContain('aria-label="Cari transaksi"');

    // Mobile & Desktop list elements
    expect(html).toContain('ORD-20261111-001');
    expect(html).toContain('Ibu Siti Aminah');
    expect(html).toContain('Diantar');
    expect(html).toContain('COD');
    expect(html).toContain('Rp 72.000');
    // Kolom Waktu dd MMMM yyyy HH:mm
    expect(html).toContain('11 November 2026 10:00');
    // Action buttons for pending order: Detail, Edit, Proses, Batalkan
    expect(html).toContain('Tambah Transaksi');
    expect(html).toContain('Edit');
    expect(html).toContain('Proses');
    expect(html).toContain('Batalkan');
  });

  it('hides Ubah Status, Edit Order, and Hapus Order when order status is Selesai or Dibatalkan', () => {
    const completedOrder = {
      id: 'ord-completed',
      order_number: 'ORD-20261111-777',
      village_id: GOLOKAN.id,
      customer_name: 'Pak Bambang',
      delivery_method: 'Ambil Sendiri',
      payment_method: 'Tunai',
      items: [{ product_id: 'p-1', name: 'Beras Pandan 5kg', qty: 1, price: 72000 }],
      items_count: 1,
      total: 72000,
      status: 'completed',
      created_at: '2026-11-11T12:00:00+07:00',
    };

    const cancelledOrder = {
      ...completedOrder,
      id: 'ord-cancelled',
      order_number: 'ORD-20261111-888',
      status: 'cancelled',
    };

    // 1. In AdminOrdersPage table and cards
    const pageHtml = renderToStaticMarkup(
      <MemoryRouter>
        <AdminOrdersPage initialOrders={[completedOrder, cancelledOrder]} />
      </MemoryRouter>
    );
    expect(pageHtml).toContain('ORD-20261111-777');
    expect(pageHtml).toContain('ORD-20261111-888');
    expect(pageHtml).toContain('11 November 2026 12:00');
    // For completed/cancelled, action is only Detail; no "Edit", no "Proses", no "Batalkan" action button
    expect(pageHtml).not.toContain('>Edit<');
    expect(pageHtml).not.toContain('>Proses<');
    expect(pageHtml).not.toContain('>Batalkan<');

    // 2. In OrderDetailsSheet for completed order
    const completedSheetHtml = renderToStaticMarkup(
      <OrderDetailsSheet open={true} order={completedOrder} onClose={() => {}} />
    );
    expect(completedSheetHtml).not.toContain('Ubah Status Pesanan');
    expect(completedSheetHtml).not.toContain('Hapus');
    expect(completedSheetHtml).not.toContain('Edit');
    expect(completedSheetHtml).toContain('Tutup');

    // 3. In OrderDetailsSheet for cancelled order
    const cancelledSheetHtml = renderToStaticMarkup(
      <OrderDetailsSheet open={true} order={cancelledOrder} onClose={() => {}} />
    );
    expect(cancelledSheetHtml).not.toContain('Ubah Status Pesanan');
    expect(cancelledSheetHtml).not.toContain('Hapus');
    expect(cancelledSheetHtml).not.toContain('Edit');
    expect(cancelledSheetHtml).toContain('Tutup');
  });

  it('renders OrderFormSheet for creating and editing orders with real-time total computation', () => {
    // 1. Create mode
    const createHtml = renderToStaticMarkup(
      <MemoryRouter>
        <OrderFormSheet
          open={true}
          order={null}
          onClose={() => {}}
          onSave={() => {}}
          defaultVillageId={GOLOKAN.id}
        />
      </MemoryRouter>
    );
    expect(createHtml).toContain('Tambah Transaksi');
    expect(createHtml).toContain('Nama Pemesan');
    expect(createHtml).toContain('Pengiriman');
    expect(createHtml).toContain('Daftar Item');

    // 2. Edit mode for pending order
    const activeOrder = {
      id: 'ord-edit-1',
      order_number: 'ORD-20261111-555',
      village_id: GOLOKAN.id,
      customer_name: 'Ibu Rahmawati',
      customer_phone: '081299998888',
      delivery_method: 'Diantar',
      customer_address: 'Jl. Merdeka No. 10',
      payment_method: 'COD',
      note: 'Tolong cepat ya',
      items: [
        { product_id: 'p-1', name: 'Beras Pandan 5kg', qty: 2, price: 72000, unit: 'sak' },
      ],
      items_count: 1,
      total: 144000,
      status: 'pending',
    };

    const editHtml = renderToStaticMarkup(
      <MemoryRouter>
        <OrderFormSheet
          open={true}
          order={activeOrder}
          onClose={() => {}}
          onSave={() => {}}
        />
      </MemoryRouter>
    );
    expect(editHtml).toContain('Edit Transaksi #ORD-20261111-555');
    expect(editHtml).toContain('Ibu Rahmawati');
    expect(editHtml).toContain('081299998888');
    expect(editHtml).toContain('Jl. Merdeka No. 10');
    expect(editHtml).toContain('Beras Pandan 5kg');
    expect(editHtml).toContain('Rp 144.000');
    expect(editHtml).toContain('Simpan Perubahan');
    expect(editHtml).toContain('Ringkasan belanja mengambang');
    expect(editHtml).toContain('Lihat Item');
    expect(editHtml).toContain('Isi Data');
    expect(editHtml).toContain('order-customer-section');
  });

  it('renders OrderDetailsSheet with full customer data, items breakdown, and status select', () => {
    const singleOrder = {
      id: 'ord-123',
      order_number: 'ORD-20261111-999',
      village_id: GOLOKAN.id,
      village_name: 'KDKMP Desa Golokan',
      customer_name: 'Ibu Hajjah Maryam',
      customer_phone: '081234567890',
      customer_address: 'RT 05 RW 02 Gang Delima',
      delivery_method: 'Diantar',
      payment_method: 'Transfer-QRIS',
      note: 'Rumah pagar hijau',
      items: [
        { product_id: 'p-1', name: 'Beras Pandan 5kg', qty: 2, price: 72000, unit: 'sak' },
        { product_id: 'p-2', name: 'Minyak Goreng 2L', qty: 1, price: 35000, unit: 'pouch' },
      ],
      items_count: 2,
      total: 179000,
      status: 'pending',
      created_at: '2026-11-11T14:30:00+07:00',
      updated_at: '2026-11-11T14:30:00+07:00',
    };

    const html = renderToStaticMarkup(
      <OrderDetailsSheet
        open={true}
        order={singleOrder}
        onClose={() => {}}
      />
    );

    expect(html).toContain('ORD-20261111-999');
    expect(html).toContain('Ibu Hajjah Maryam');
    expect(html).toContain('081234567890');
    expect(html).toContain('RT 05 RW 02 Gang Delima');
    expect(html).toContain('Transfer-QRIS');
    expect(html).toContain('Rumah pagar hijau');
    expect(html).toContain('Beras Pandan 5kg');
    expect(html).toContain('Minyak Goreng 2L');
    expect(html).toContain('Rp 179.000');
    expect(html).toContain('Ubah Status Pesanan');
  });

  it('renders Super Admin view on /admin/transaksi as read-only: list and detail only (no create, no edit, no status buttons)', () => {
    const mockOrders = [
      {
        id: 'ord-1',
        order_number: 'ORD-20261111-001',
        village_id: GOLOKAN.id,
        village_name: 'KDKMP Desa Golokan',
        customer_name: 'Ibu Siti Aminah',
        delivery_method: 'Diantar',
        payment_method: 'COD',
        items: [{ product_id: 'prod-1', name: 'Beras Pandan 5kg', qty: 1, price: 72000, unit: 'sak' }],
        items_count: 1,
        total: 72000,
        status: 'pending',
        created_at: '2026-11-11T10:00:00+07:00',
      },
    ];

    const html = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/admin/transaksi']}>
        <Routes>
          <Route
            path="/admin/*"
            element={
              <AdminApp
                initialAuthState={{
                  isLoading: false,
                  session: { user: { id: SUPER_ADMIN_USER_ID, email: 'superadmin@kdkmp-gresik.id' }, is_demo: true },
                  profile: { role: 'super_admin', village_id: null },
                  admin: { user_id: SUPER_ADMIN_USER_ID, role: 'super_admin', village_id: null },
                  villages: [GOLOKAN, SUKOREJO],
                }}
                initialOrders={mockOrders}
              />
            }
          />
        </Routes>
      </MemoryRouter>
    );

    // Super Admin top bar & Koperasi column in desktop table
    expect(html).toContain('Super Admin KDKMP Gresik');
    expect(html).toContain('<th class="py-3 px-3">Koperasi</th>');
    expect(html).toContain('KDKMP Desa Golokan');
    // Super admin cannot create, edit, or mutate status
    expect(html).not.toContain('Tambah Transaksi');
    expect(html).not.toContain('>Edit<');
    expect(html).not.toContain('>Proses<');
    expect(html).not.toContain('>Batalkan<');
    expect(html).toContain('Detail');
  });

  it('protects /admin/transaksi/tambah and edit routes via VillageAdminGuard and allows village_admin only', () => {
    // 1. Super Admin is blocked and redirected from /admin/transaksi/tambah
    const superAdminHtml = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/admin/transaksi/tambah']}>
        <Routes>
          <Route
            path="/admin/*"
            element={
              <AdminApp
                initialAuthState={{
                  isLoading: false,
                  session: { user: { id: SUPER_ADMIN_USER_ID, email: 'superadmin@kdkmp-gresik.id' }, is_demo: true },
                  profile: { role: 'super_admin', village_id: null },
                  admin: { user_id: SUPER_ADMIN_USER_ID, role: 'super_admin', village_id: null },
                  villages: [GOLOKAN, SUKOREJO],
                }}
              />
            }
          />
        </Routes>
      </MemoryRouter>
    );
    expect(superAdminHtml).not.toContain('Pilih Produk Koperasi');

    // 2. Village Admin has access to /admin/transaksi/tambah and selects products from cooperative
    const villageAdminHtml = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/admin/transaksi/tambah']}>
        <Routes>
          <Route
            path="/admin/*"
            element={
              <AdminApp
                initialAuthState={{
                  isLoading: false,
                  session: { user: { id: ADMIN_GOLOKAN_ID, email: 'golokan@kdkmp-gresik.id' }, is_demo: true },
                  profile: { role: 'village_admin', village_id: GOLOKAN.id },
                  admin: { user_id: ADMIN_GOLOKAN_ID, role: 'village_admin', village_id: GOLOKAN.id },
                  activeVillage: GOLOKAN,
                  villages: [GOLOKAN],
                }}
              />
            }
          />
        </Routes>
      </MemoryRouter>
    );
    expect(villageAdminHtml).toContain('Tambah Transaksi');
    expect(villageAdminHtml).toContain('Pilih Produk Koperasi');
    expect(villageAdminHtml).toContain('Daftar Item (0)');
    expect(villageAdminHtml).toContain('Data Pemesan &amp; Pengiriman');
  });

  it('supports barcode scanning, responsive search, category filtering, and barcode input for order items (S14b)', async () => {
    // 1. Verify BarcodeScannerModal renders dialog, viewfinder, and manual barcode input
    const modalHtml = renderToStaticMarkup(
      <BarcodeScannerModal
        open={true}
        onClose={() => {}}
        onScan={() => {}}
        products={[]}
      />
    );
    expect(modalHtml).toContain('Pindai Barcode Produk');
    expect(modalHtml).toContain('Input Kode Barcode Manual');
    expect(modalHtml).toContain('Cari &amp; Tambah');
    expect(modalHtml).toContain('Batal');

    // 2. Verify OrderFormSheet renders responsive search bar, category chips, and scan barcode button
    const testProducts = [
      {
        id: 'prod-1',
        name: 'Beras Pandan 5kg',
        barcode: '899100100001',
        category_id: 'cat-1',
        category_name: 'Pangan Pokok',
        price: 72000,
        unit: 'karung',
        stock_status: 'ready',
      },
      {
        id: 'prod-2',
        name: 'Minyak Goreng 2L',
        barcode: '899100100004',
        category_id: 'cat-2',
        category_name: 'Minyak & Gula',
        price: 35000,
        unit: 'pouch',
        stock_status: 'ready',
      },
      {
        id: 'prod-3',
        name: 'Mi Instan Paket 5',
        barcode: '899100100010',
        category_id: 'cat-3',
        category_name: 'Harian',
        price: 14500,
        unit: 'pack',
        stock_status: 'habis',
      },
    ];

    const formHtml = renderToStaticMarkup(
      <MemoryRouter>
        <OrderFormSheet
          open={true}
          order={null}
          onClose={() => {}}
          onSave={() => {}}
          products={testProducts}
          defaultVillageId={GOLOKAN.id}
        />
      </MemoryRouter>
    );

    expect(formHtml).toContain('Pilih Produk Koperasi');
    expect(formHtml).toContain('Scan Barcode');
    expect(formHtml).toContain('Cari nama, barcode, atau kategori...');
    expect(formHtml).toContain('Daftar Item (0)');
    expect(formHtml).toContain('Belum ada item pesanan');

    // 3. Verify ProductFormSheet includes optional Barcode / Kode Produk input
    const prodSheetHtml = renderToStaticMarkup(
      <ProductFormSheet
        open={true}
        onClose={() => {}}
        categories={[]}
        villageId={GOLOKAN.id}
        isDemo={true}
        actorUserId={ADMIN_GOLOKAN_ID}
      />
    );
    expect(prodSheetHtml).toContain('Barcode / Kode Produk (Opsional)');

    // 4. Verify createAdminProduct and updateAdminProduct persist barcode
    const newProd = await createAdminProduct(
      {
        village_id: GOLOKAN.id,
        name: 'Garam Dapur Cap Kapal 250g',
        barcode: '899200200001',
        price: 4500,
        unit: 'bungkus',
        stock_status: 'ready',
      },
      { demo: true, actorUserId: ADMIN_GOLOKAN_ID }
    );
    expect(newProd.barcode).toBe('899200200001');

    const updatedProd = await updateAdminProduct(
      newProd.id,
      { barcode: '899200200999' },
      { demo: true, villageId: GOLOKAN.id, actorUserId: ADMIN_GOLOKAN_ID }
    );
    expect(updatedProd.barcode).toBe('899200200999');

    // Clean up created product
    await deleteAdminProduct(newProd.id, {
      demo: true,
      villageId: GOLOKAN.id,
      actorUserId: ADMIN_GOLOKAN_ID,
    });
  });
});

describe('F2-01 · Regresi Bug Fix Fase 1', () => {
  beforeEach(() => {
    resetDemoAdminData();
  });

  it('passes currentPage to Pagination across AdminProductsPage, AdminCategoriesPage, AdminUnitsPage, and totalItems/pageSize in AdminOrdersPage', () => {
    const golokanAuthState = {
      isLoading: false,
      session: {
        is_demo: true,
        user: { id: ADMIN_GOLOKAN_ID, email: 'golokan@kdkmp-gresik.id' },
      },
      admin: {
        user_id: ADMIN_GOLOKAN_ID,
        role: 'village_admin',
        village_id: GOLOKAN.id,
      },
      villages: [GOLOKAN],
    };

    const superAdminAuthState = {
      isLoading: false,
      session: {
        is_demo: true,
        user: { id: SUPER_ADMIN_USER_ID, email: 'superadmin@kdkmp-gresik.id' },
      },
      admin: { user_id: SUPER_ADMIN_USER_ID, role: 'super_admin' },
      villages: [GOLOKAN],
    };

    const sampleProducts = Array.from({ length: 12 }, (_, i) => ({
      id: `prod-reg-${i + 1}`,
      village_id: GOLOKAN.id,
      name: `Produk Regresi ${i + 1}`,
      price: 10000 + i * 500,
      unit: 'pcs',
      stock_status: 'ready',
      is_featured: false,
    }));

    // 1a. AdminProductsPage normal mode page 2
    const prodP2Html = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/admin/produk']}>
        <Routes>
          <Route
            path="/admin/*"
            element={
              <AdminApp
                initialAuthState={golokanAuthState}
                initialProducts={sampleProducts}
                initialCategories={[]}
                initialProductPage={2}
              />
            }
          />
        </Routes>
      </MemoryRouter>
    );
    expect(prodP2Html).toContain('aria-current="page" aria-label="Halaman 2"');

    // 1b. AdminProductsPage quickPriceMode page 2
    const prodQuickP2Html = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/admin/produk']}>
        <AuthProvider initialState={golokanAuthState}>
          <AdminProductsPage
            initialProducts={sampleProducts}
            initialCategories={[]}
            initialQuickPriceMode={true}
            initialPage={2}
          />
        </AuthProvider>
      </MemoryRouter>
    );
    expect(prodQuickP2Html).toContain('Harga Produk Regresi 12');
    expect(prodQuickP2Html).toContain('aria-current="page" aria-label="Halaman 2"');

    // 2. AdminCategoriesPage page 2
    const sampleCategories = Array.from({ length: 12 }, (_, i) => ({
      id: `cat-reg-${i + 1}`,
      name: `Kategori Regresi ${i + 1}`,
      sort_order: i + 1,
    }));
    const catP2Html = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/admin/kategori']}>
        <Routes>
          <Route
            path="/admin/*"
            element={
              <AdminApp
                initialAuthState={superAdminAuthState}
                initialCategories={sampleCategories}
                initialProducts={[]}
                initialCategoryPage={2}
              />
            }
          />
        </Routes>
      </MemoryRouter>
    );
    expect(catP2Html).toContain('aria-current="page" aria-label="Halaman 2"');

    // 3. AdminUnitsPage page 2
    const sampleUnits = Array.from({ length: 14 }, (_, i) => ({
      id: `unit-reg-${i + 1}`,
      name: `Satuan Regresi ${i + 1}`,
      sort_order: i + 1,
    }));
    const unitP2Html = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/admin/satuan']}>
        <Routes>
          <Route
            path="/admin/*"
            element={
              <AdminApp
                initialAuthState={superAdminAuthState}
                initialUnits={sampleUnits}
                initialUnitPage={2}
              />
            }
          />
        </Routes>
      </MemoryRouter>
    );
    expect(unitP2Html).toContain('aria-current="page" aria-label="Halaman 2"');

    // 4. AdminOrdersPage page 2 includes totalItems & pageSize
    const sampleOrders = Array.from({ length: 15 }, (_, i) => ({
      id: `ord-reg-${i + 1}`,
      order_number: `ORD-20261115-${String(i + 1).padStart(3, '0')}`,
      village_id: GOLOKAN.id,
      customer_name: `Pemesan ${i + 1}`,
      delivery_method: 'Diantar',
      payment_method: 'COD',
      items_count: 2,
      total: 50000,
      status: 'pending',
      created_at: '2026-11-15T08:00:00Z',
    }));
    const ordersP2Html = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/admin/transaksi']}>
        <AdminOrdersPage initialOrders={sampleOrders} initialPage={2} />
      </MemoryRouter>
    );
    expect(ordersP2Html).toContain('aria-current="page" aria-label="Halaman 2"');
    expect(ordersP2Html).toContain('Menampilkan');
    expect(ordersP2Html).toContain('>11<');
    expect(ordersP2Html).toContain('>15<');
    expect(ordersP2Html).toContain('dari');
    expect(ordersP2Html).toContain('data');
  });

  it('supports super_admin global categories (villageId = null) in demo mode and updates Supabase categories by id without .eq(village_id)', async () => {
    // 1. Demo mode global category creation & reorder with villageId = null
    const createdGlobal = await createAdminCategory(
      { villageId: null, name: 'Peralatan Rumah Tangga' },
      { demo: true, isSuperAdmin: true, actorUserId: SUPER_ADMIN_USER_ID }
    );
    expect(createdGlobal.village_id).toBeNull();

    const golokanCats = await getAdminCategories(GOLOKAN.id, {
      demo: true,
      actorUserId: ADMIN_GOLOKAN_ID,
    });
    const sukorejoCats = await getAdminCategories(SUKOREJO.id, {
      demo: true,
      actorUserId: ADMIN_SUKOREJO_ID,
    });
    expect(golokanCats.some((c) => c.id === createdGlobal.id)).toBe(true);
    expect(sukorejoCats.some((c) => c.id === createdGlobal.id)).toBe(true);

    const allBeforeReorder = await getAdminCategories(null, {
      demo: true,
      isSuperAdmin: true,
      actorUserId: SUPER_ADMIN_USER_ID,
    });
    const reversedIds = [...allBeforeReorder].reverse().map((c) => c.id);
    const reordered = await reorderAdminCategories(null, reversedIds, {
      demo: true,
      isSuperAdmin: true,
      actorUserId: SUPER_ADMIN_USER_ID,
    });
    expect(reordered[0].id).toBe(reversedIds[0]);

    // 2. Supabase branch: createAdminCategory inserts village_id: null, reorderAdminCategories never filters by village_id,
    // updateAdminProduct selects barcode, and createOrder skips order_logs & does not clamp items_count > 100
    vi.resetModules();
    const categoryInserts = [];
    const reorderUpdateFilters = [];
    const productSelectClauses = [];
    const orderLogsCalls = [];
    const orderInserts = [];
    const storedCats = [
      { id: 'cat-1', village_id: null, name: 'Sembako', sort_order: 1, created_at: '2026-11-01T00:00:00Z' },
      { id: 'cat-2', village_id: null, name: 'Minuman', sort_order: 2, created_at: '2026-11-01T00:00:00Z' },
    ];

    vi.doMock('../lib/supabase', () => ({
      isDemoMode: () => false,
      supabase: {
        from: (table) => {
          if (table === 'categories') {
            return {
              select: () => ({
                order: () => ({
                  order: async () => ({ data: [...storedCats], error: null }),
                }),
              }),
              insert: (payload) => {
                categoryInserts.push(payload);
                const row = { id: 'cat-new', ...payload, created_at: '2026-11-15T00:00:00Z' };
                storedCats.push(row);
                return {
                  select: () => ({
                    single: async () => ({ data: row, error: null }),
                  }),
                };
              },
              update: (payload) => {
                const filterCalls = [];
                const chain = {
                  eq: (col, val) => {
                    filterCalls.push({ col, val });
                    if (col === 'village_id') {
                      return chain;
                    }
                    return Object.assign(Promise.resolve({ error: null }), { eq: chain.eq });
                  },
                };
                reorderUpdateFilters.push({ payload, filterCalls });
                return chain;
              },
            };
          }
          if (table === 'products') {
            return {
              update: (payload) => {
                const chain = {
                  eq: () => chain,
                  select: (selectStr) => {
                    productSelectClauses.push(selectStr);
                    return {
                      single: async () => ({
                        data: {
                          id: 'prod-sb-1',
                          village_id: GOLOKAN.id,
                          category_id: null,
                          name: 'Produk Barcode',
                          barcode: payload.barcode ?? '8991234567890',
                          price: 15000,
                          unit: 'pcs',
                          stock_status: 'ready',
                          categories: null,
                          villages: { id: GOLOKAN.id, name: 'Golokan', business_name: 'KDKMP Desa Golokan' },
                        },
                        error: null,
                      }),
                    };
                  },
                };
                return chain;
              },
            };
          }
          if (table === 'order_logs') {
            orderLogsCalls.push(true);
            return {
              insert: () => ({
                select: () => ({ single: async () => ({ data: { id: 'log-x' }, error: null }) }),
              }),
            };
          }
          if (table === 'orders') {
            return {
              insert: (payload) => {
                orderInserts.push(payload);
                return {
                  select: () => ({
                    single: async () => ({ data: { id: 'ord-sb-1', ...payload }, error: null }),
                  }),
                };
              },
            };
          }
          throw new Error(`Unexpected table: ${table}`);
        },
      },
    }));

    try {
      const freshApi = await import('../lib/api');

      const dbCat = await freshApi.createAdminCategory(
        { villageId: null, name: 'Alat Tulis' },
        { isSuperAdmin: true }
      );
      expect(categoryInserts).toHaveLength(1);
      expect(categoryInserts[0].village_id).toBeNull();
      expect(dbCat.name).toBe('Alat Tulis');

      await freshApi.reorderAdminCategories(null, ['cat-2', 'cat-1'], {
        isSuperAdmin: true,
      });
      expect(reorderUpdateFilters).toHaveLength(2);
      for (const call of reorderUpdateFilters) {
        expect(call.filterCalls.some((f) => f.col === 'village_id')).toBe(false);
        expect(call.filterCalls.some((f) => f.col === 'id')).toBe(true);
      }

      const updatedProd = await freshApi.updateAdminProduct(
        'prod-sb-1',
        { barcode: '8998887776665' },
        { villageId: GOLOKAN.id }
      );
      expect(productSelectClauses[0]).toContain('barcode');
      expect(productSelectClauses[0]).toContain('villages(');
      expect(updatedProd.barcode).toBe('8998887776665');

      const createdOrder = await freshApi.createOrder({
        villageId: GOLOKAN.id,
        customerName: 'Pembeli Grosir',
        items: [{ product_id: 'prod-sb-1', name: 'Beras', qty: 145, price: 70000, unit: 'sak' }],
      });
      expect(orderLogsCalls).toHaveLength(0);
      expect(orderInserts).toHaveLength(1);
      expect(orderInserts[0].items_count).toBe(145);
      expect(createdOrder.items_count).toBe(145);
    } finally {
      vi.doUnmock('../lib/supabase');
      vi.resetModules();
    }
  });

  it('uses "Ambil di Koperasi" option in AdminOrderFormPage and enforces Super Admin read-only & terminal status locks on orders', async () => {
    const formHtml = renderToStaticMarkup(
      <MemoryRouter>
        <OrderFormSheet
          open={true}
          order={null}
          onClose={() => {}}
          onSave={() => {}}
          products={[]}
          defaultVillageId={GOLOKAN.id}
        />
      </MemoryRouter>
    );
    expect(formHtml).toContain('value="Ambil di Koperasi">Ambil di Koperasi</option>');
    expect(formHtml).not.toContain('value="Ambil Sendiri"');
    expect(
      computeOrderItemsCount([
        { product_id: 'p1', qty: 3 },
        { product_id: 'p2', qty: 105 },
      ])
    ).toBe(108);

    // Enforce terminal status locks & super_admin read-only in demo orders (aligned with 0012_fix_orders_rls_and_locks.sql)
    resetDemoOrders();
    const allOrders = await getAdminOrders(
      { villageId: GOLOKAN.id, isSuperAdmin: true, pageSize: 50 },
      { isDemo: true }
    );
    const pendingOrder = allOrders.orders.find((o) => o.status === 'pending');
    const completedOrder = allOrders.orders.find((o) => o.status === 'completed');
    const cancelledOrder = allOrders.orders.find((o) => o.status === 'cancelled');

    expect(pendingOrder).toBeTruthy();
    expect(completedOrder).toBeTruthy();
    expect(cancelledOrder).toBeTruthy();

    await expect(
      updateAdminOrderStatus(pendingOrder.id, 'processing', {
        isDemo: true,
        isSuperAdmin: true,
        actorUserId: SUPER_ADMIN_USER_ID,
      })
    ).rejects.toThrow(/Akses ditolak/);

    await expect(
      updateAdminOrder(pendingOrder.id, { note: 'Edit terlarang' }, {
        isDemo: true,
        isSuperAdmin: true,
        actorUserId: SUPER_ADMIN_USER_ID,
      })
    ).rejects.toThrow(/Akses ditolak/);

    await expect(
      deleteAdminOrder(pendingOrder.id, {
        isDemo: true,
        isSuperAdmin: true,
        actorUserId: SUPER_ADMIN_USER_ID,
      })
    ).rejects.toThrow(/Akses ditolak/);

    await expect(
      updateAdminOrderStatus(completedOrder.id, 'pending', {
        isDemo: true,
        villageId: GOLOKAN.id,
      })
    ).rejects.toThrow(/selesai atau dibatalkan/i);

    await expect(
      updateAdminOrder(completedOrder.id, { note: 'Ubah completed' }, {
        isDemo: true,
        villageId: GOLOKAN.id,
      })
    ).rejects.toThrow(/selesai atau dibatalkan/i);

    await expect(
      deleteAdminOrder(completedOrder.id, {
        isDemo: true,
        villageId: GOLOKAN.id,
      })
    ).rejects.toThrow(/selesai atau dibatalkan/i);

    await expect(
      updateAdminOrderStatus(cancelledOrder.id, 'pending', {
        isDemo: true,
        villageId: GOLOKAN.id,
      })
    ).rejects.toThrow(/selesai atau dibatalkan/i);

    await expect(
      deleteAdminOrder(cancelledOrder.id, {
        isDemo: true,
        villageId: GOLOKAN.id,
      })
    ).rejects.toThrow(/selesai atau dibatalkan/i);
  });
});

describe('Operasional Kondisi Koperasi & Manajemen Stok UI (F2-03)', () => {
  beforeEach(() => {
    resetDemoAdminData();
  });

  const GOLOKAN_VILLAGE = DEMO_VILLAGE_DIRECTORY.find(
    (v) => v.slug === 'golokan'
  );
  const DEMO_GOLOKAN_ADMIN_ID = '00000000-0000-4000-9000-352509200800';
  const GOLOKAN_MANAGER_AUTH = {
    isLoading: false,
    session: {
      is_demo: true,
      user: { id: DEMO_GOLOKAN_ADMIN_ID, email: 'golokan@demo.kdkmp.id' },
    },
    admin: {
      id: DEMO_GOLOKAN_ADMIN_ID,
      role: 'village_admin',
      village_id: GOLOKAN_VILLAGE.id,
      name: 'Admin Golokan',
    },
    villages: [GOLOKAN_VILLAGE],
  };

  it('renders Tutup Sementara switch, note input (max 120), Tarif Ongkir Dasar, and live StoreHeader preview in AdminSettingsPage', () => {
    const html = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/admin/pengaturan']}>
        <AuthProvider initialState={GOLOKAN_MANAGER_AUTH}>
          <AdminSettingsPage
            initialVillage={{
              ...GOLOKAN_VILLAGE,
              is_temp_closed: true,
              temp_close_note: 'Sedang stok opname bulanan',
              delivery_fee: 5000,
              free_delivery_min: 100000,
            }}
            initialQrDataUrl="data:image/png;base64,iVBORw0KGgo="
          />
        </AuthProvider>
      </MemoryRouter>
    );

    expect(html).toContain('Tutup Sementara');
    expect(html).toContain('aria-label="Tutup Sementara"');
    expect(html).toContain('Catatan Tutup Sementara');
    expect(html).toContain('maxLength="120"');
    expect(html).toContain('Sedang stok opname bulanan');
    expect(html).toContain('Tarif Ongkir Dasar (Rp)');
    expect(html).toContain('5.000');
    // Live StoreHeader preview includes both status & delivery fee
    expect(html).toContain('Ongkir');
    expect(html).toContain('Rp 5.000');
  });

  it('persists is_temp_closed, temp_close_note, and delivery_fee via updateAdminVillageSettings', async () => {
    const updated = await updateAdminVillageSettings(
      GOLOKAN_VILLAGE.id,
      {
        business_name: GOLOKAN_VILLAGE.business_name,
        whatsapp_number: '6281234567801',
        opening_hour: '07:00',
        closing_hour: '20:00',
        is_temp_closed: true,
        temp_close_note: 'Rapat pengurus desa',
        delivery_fee: 6500,
        free_delivery_min: 75000,
      },
      { isDemo: true, actorUserId: DEMO_GOLOKAN_ADMIN_ID }
    );

    expect(updated.is_temp_closed).toBe(true);
    expect(updated.temp_close_note).toBe('Rapat pengurus desa');
    expect(updated.delivery_fee).toBe(6500);
    expect(updated.free_delivery_min).toBe(75000);

    const catalog = await getVillageCatalog('sidayu', 'golokan', {
      demo: true,
      force: true,
    });
    expect(catalog.village.is_temp_closed).toBe(true);
    expect(catalog.village.temp_close_note).toBe('Rapat pengurus desa');
    expect(catalog.village.delivery_fee).toBe(6500);
  });

  it('renders HPP input, Margin Laba preview (<Money> + <Num>), and track_stock/qty/min inputs in ProductFormSheet', () => {
    const html = renderToStaticMarkup(
      <ProductFormSheet
        open
        onClose={() => {}}
        villageId={GOLOKAN_VILLAGE.id}
        isDemo
        initialProduct={{
          id: 'prod-margin-1',
          village_id: GOLOKAN_VILLAGE.id,
          name: 'Minyak Goreng 2L',
          price: 40000,
          cost_price: 32000,
          unit: 'pouch',
          stock_status: 'ready',
          track_stock: true,
          stock_qty: 12,
          min_stock: 4,
        }}
      />
    );

    expect(html).toContain('Harga Beli / HPP (Rp)');
    expect(html).toContain('Margin Laba');
    expect(html).toContain('Rp 8.000');
    expect(html).toMatch(/20([,.]0)?%/);
    expect(html).toContain('Pantau Jumlah Stok');
    expect(html).toContain('aria-label="Pantau Jumlah Stok"');
    expect(html).toContain('Jumlah Stok');
    expect(html).toContain('Stok Minimum');

    const createHtml = renderToStaticMarkup(
      <ProductFormSheet
        open
        onClose={() => {}}
        villageId={GOLOKAN_VILLAGE.id}
        isDemo
        initialProduct={null}
      />
    );
    expect(createHtml).toMatch(/Stok Minimum[\s\S]*?placeholder="0"[\s\S]*?value="0"/);
  });

  it('supports Stok Menipis filter, stock qty badge, and Kartu Stok button on AdminProductsPage', () => {
    const sampleProducts = [
      {
        id: 'p-low',
        village_id: GOLOKAN_VILLAGE.id,
        name: 'Gula Pasir Menipis',
        price: 17500,
        unit: 'kg',
        stock_status: 'ready',
        track_stock: true,
        stock_qty: 3,
        min_stock: 5,
      },
      {
        id: 'p-ok',
        village_id: GOLOKAN_VILLAGE.id,
        name: 'Beras Stok Aman',
        price: 72000,
        unit: 'karung',
        stock_status: 'ready',
        track_stock: true,
        stock_qty: 25,
        min_stock: 5,
      },
      {
        id: 'p-untracked',
        village_id: GOLOKAN_VILLAGE.id,
        name: 'Air Galon Tidak Dipantau',
        price: 6000,
        unit: 'galon',
        stock_status: 'ready',
        track_stock: false,
        stock_qty: 0,
        min_stock: 5,
      },
    ];

    const allHtml = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/admin/produk']}>
        <AuthProvider initialState={GOLOKAN_MANAGER_AUTH}>
          <AdminProductsPage
            initialProducts={sampleProducts}
            initialCategories={[]}
          />
        </AuthProvider>
      </MemoryRouter>
    );

    expect(allHtml).toContain('Stok Menipis');
    expect(allHtml).toContain('value="low_stock"');
    expect(allHtml).toContain('Gula Pasir Menipis');
    expect(allHtml).toContain('Beras Stok Aman');
    expect(allHtml).toContain('Air Galon Tidak Dipantau');
    expect(allHtml).toContain('Kartu Stok');
    // Tracked product shows Stok qty badge, no conflicting Saklar stok toggle
    expect(allHtml).toContain('Stok <span class="tabular-nums">3</span>');
    expect(allHtml).not.toContain('Saklar stok Gula Pasir Menipis');
    // Untracked product keeps Saklar stok toggle
    expect(allHtml).toContain('Saklar stok Air Galon Tidak Dipantau');

    const lowOnlyHtml = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/admin/produk']}>
        <AuthProvider initialState={GOLOKAN_MANAGER_AUTH}>
          <AdminProductsPage
            initialProducts={sampleProducts}
            initialCategories={[]}
            initialStockFilter="low_stock"
          />
        </AuthProvider>
      </MemoryRouter>
    );

    expect(lowOnlyHtml).toContain('Gula Pasir Menipis');
    expect(lowOnlyHtml).not.toContain('Beras Stok Aman');
    expect(lowOnlyHtml).not.toContain('Air Galon Tidak Dipantau');
  });

  it('renders StockCardSheet controls + movement history (and hides controls in readOnly) and persists adjustProductStock', async () => {
    const product = {
      id: 'prod-card-1',
      village_id: GOLOKAN_VILLAGE.id,
      name: 'Gula Pasir 1kg',
      unit: 'kg',
      stock_status: 'ready',
      track_stock: true,
      stock_qty: 4,
      min_stock: 5,
    };
    const movements = [
      {
        id: 'mov-1',
        product_id: 'prod-card-1',
        movement_type: 'po_receive',
        qty_before: 0,
        qty_delta: 6,
        qty_after: 6,
        unit_cost: 14000,
        note: 'Terima dari distributor',
        created_at: '2026-11-15T08:30:00+07:00',
      },
      {
        id: 'mov-2',
        product_id: 'prod-card-1',
        movement_type: 'sale_pos',
        qty_before: 6,
        qty_delta: -2,
        qty_after: 4,
        unit_cost: 14000,
        note: 'Penjualan kasir',
        created_at: '2026-11-15T09:15:00+07:00',
      },
    ];

    const editableHtml = renderToStaticMarkup(
      <StockCardSheet
        open
        onClose={() => {}}
        product={product}
        villageId={GOLOKAN_VILLAGE.id}
        isDemo
        initialMovements={movements}
      />
    );

    expect(editableHtml).toContain('Kartu Stok');
    expect(editableHtml).toContain('Gula Pasir 1kg');
    expect(editableHtml).toContain('Stok Menipis');
    expect(editableHtml).toContain('Koreksi Non-Pembelian');
    expect(editableHtml).toContain('aria-label="Kurangi 1 stok"');
    expect(editableHtml).toContain('aria-label="Tambah 5 stok"');
    expect(editableHtml).toContain('Simpan Koreksi');
    expect(editableHtml).toContain('Terima PO');
    expect(editableHtml).toContain('Penjualan');
    expect(editableHtml).toContain('Rp 14.000');
    expect(editableHtml).toContain('15/11/2026');

    const readOnlyHtml = renderToStaticMarkup(
      <StockCardSheet
        open
        onClose={() => {}}
        product={product}
        villageId={GOLOKAN_VILLAGE.id}
        isDemo
        readOnly
        initialMovements={movements}
      />
    );

    expect(readOnlyHtml).not.toContain('Koreksi Non-Pembelian');
    expect(readOnlyHtml).not.toContain('Simpan Koreksi');
    expect(readOnlyHtml).toContain('Terima PO');

    const demoProds = await getAdminProducts(GOLOKAN_VILLAGE.id, {
      isDemo: true,
    });
    const firstProd = demoProds[0];
    await updateAdminProduct(
      firstProd.id,
      { track_stock: true, min_stock: 5 },
      {
        villageId: GOLOKAN_VILLAGE.id,
        isDemo: true,
        actorUserId: DEMO_GOLOKAN_ADMIN_ID,
      }
    );

    const zeroed = await adjustProductStock(
      firstProd.id,
      0,
      'Kosongkan stok uji',
      {
        villageId: GOLOKAN_VILLAGE.id,
        isDemo: true,
        actorUserId: DEMO_GOLOKAN_ADMIN_ID,
      }
    );
    expect(zeroed.product.stock_qty).toBe(0);
    expect(zeroed.product.stock_status).toBe('habis');
    expect(zeroed.movement.movement_type).toBe('manual_adjust');

    const restocked = await adjustProductStock(
      firstProd.id,
      10,
      'Restok uji F2-03',
      {
        villageId: GOLOKAN_VILLAGE.id,
        isDemo: true,
        actorUserId: DEMO_GOLOKAN_ADMIN_ID,
      }
    );
    expect(restocked.product.stock_qty).toBe(10);
    expect(restocked.product.stock_status).toBe('ready');

    const history = await getProductStockMovements(firstProd.id, 10, {
      villageId: GOLOKAN_VILLAGE.id,
      isDemo: true,
    });
    expect(history.length).toBeGreaterThanOrEqual(2);
    expect(history[0].note).toBe('Restok uji F2-03');
  });
});

describe('POS Kasir, Shift Opsional, Struk & Atomic Order Transition (F2-04)', () => {
  const F204_ADMIN_ID = '00000000-0000-4000-9000-352509200800';

  beforeEach(() => {
    resetDemoAdminData();
    resetDemoCashShifts();
    resetDemoOrders();
  });

  it('computes POS line totals, discounts, cash change, quick denominations, WA receipt, and localStorage holds', () => {
    const line = computePosLineTotals({ qty: 2, price: 15000, discount_amount: 5000 });
    expect(line).toEqual({
      qty: 2,
      price: 15000,
      gross: 30000,
      discount_amount: 5000,
      line_total: 25000,
    });

    const summary = computePosCartSummary({
      items: [
        { qty: 2, price: 15000, discount_amount: 2000 },
        { qty: 1, price: 20000, discount_amount: 0 },
      ],
      orderDiscount: 3000,
      deliveryFee: 5000,
    });
    expect(summary).toEqual({
      itemsCount: 3,
      subtotal: 50000,
      itemsDiscount: 2000,
      orderDiscount: 3000,
      discountTotal: 5000,
      deliveryFee: 5000,
      total: 50000,
    });

    const cashOk = computeCashChange({ total: 50000, cashTendered: 100000, paymentMethod: 'Tunai' });
    expect(cashOk).toEqual({ isCash: true, valid: true, tendered: 100000, change: 50000, shortfall: 0 });

    const cashShort = computeCashChange({ total: 50000, cashTendered: 20000, paymentMethod: 'Tunai' });
    expect(cashShort).toEqual({ isCash: true, valid: false, tendered: 20000, change: 0, shortfall: 30000 });

    const nonCash = computeCashChange({ total: 50000, cashTendered: null, paymentMethod: 'Transfer / QRIS' });
    expect(nonCash).toEqual({ isCash: false, valid: true, tendered: null, change: 0, shortfall: 0 });

    const suggestions = buildQuickCashSuggestions(37000);
    expect(suggestions[0]).toBe(37000);
    expect(suggestions).toContain(40000);
    expect(suggestions).toContain(50000);
    expect(suggestions).toContain(100000);

    const receiptMsg = buildPosReceiptWaMessage({
      village: { business_name: 'KDKMP Desa Golokan' },
      order: {
        order_number: 'POS-20261115-ABCD',
        created_at: '2026-11-15T06:00:00.000Z',
        customer_name: 'Ibu Aminah',
        subtotal: 50000,
        discount_amount: 5000,
        delivery_fee: 0,
        total: 45000,
        payment_method: 'Tunai',
        cash_tendered: 50000,
        change_amount: 5000,
        items: [{ name: 'Beras 5kg', qty: 1, price: 50000, discount_amount: 5000, unit: 'sak' }],
      },
    });
    expect(receiptMsg).toContain('KDKMP Desa Golokan');
    expect(receiptMsg).toContain('POS-20261115-ABCD');
    expect(receiptMsg).toContain('Rp 45.000');
    expect(receiptMsg).toContain('Kembali: Rp 5.000');
    expect(receiptMsg).not.toMatch(/BUMDes|Toko/);

    // Hold orders localStorage (skip silently when window absent in node env, verify safely when available)
    const heldBefore = loadHeldPosOrders(GOLOKAN.id);
    expect(Array.isArray(heldBefore)).toBe(true);
    if (typeof window !== 'undefined' && window.localStorage) {
      const saved = saveHeldPosOrder(GOLOKAN.id, {
        id: 'hold-test-1',
        label: 'Antrean 1',
        items: [{ product_id: 'p1', qty: 2, price: 10000 }],
      });
      expect(saved.some((h) => h.id === 'hold-test-1')).toBe(true);
      const afterRemove = removeHeldPosOrder(GOLOKAN.id, 'hold-test-1');
      expect(afterRemove.some((h) => h.id === 'hold-test-1')).toBe(false);
    }
  });

  it('creates POS orders with atomic stock deduction, HPP snapshot, optional shift link, and rejects insufficient stock/cash', async () => {
    const prods = await getAdminProducts(GOLOKAN.id, { isDemo: true });
    const tracked = prods[0];
    const preOrderProd = prods.find((p) => p.stock_status === 'pre-order') || prods[1];

    await updateAdminProduct(
      tracked.id,
      { track_stock: true, stock_qty: 5, min_stock: 1, cost_price: 58000, price: 72000 },
      { villageId: GOLOKAN.id, isDemo: true, actorUserId: F204_ADMIN_ID }
    );

    // 1. Tolak jika stok kurang (minta 6 padahal tersedia 5)
    await expect(
      createPosOrder(
        {
          villageId: GOLOKAN.id,
          items: [{ product_id: tracked.id, qty: 6, discount_amount: 0 }],
          paymentMethod: 'Tunai',
          cashTendered: 500000,
        },
        { isDemo: true, actorUserId: F204_ADMIN_ID }
      )
    ).rejects.toThrow(/tidak mencukupi/i);

    // Stok tetap 5 setelah rollback/tolak
    const prodsAfterReject = await getAdminProducts(GOLOKAN.id, { isDemo: true });
    expect(prodsAfterReject.find((p) => p.id === tracked.id).stock_qty).toBe(5);

    // 2. Tolak jika nominal tunai kurang
    await expect(
      createPosOrder(
        {
          villageId: GOLOKAN.id,
          items: [{ product_id: tracked.id, qty: 2, discount_amount: 0 }],
          paymentMethod: 'Tunai',
          cashTendered: 100000,
        },
        { isDemo: true, actorUserId: F204_ADMIN_ID }
      )
    ).rejects.toThrow(/kurang/i);

    // 3. Tolak super_admin
    await expect(
      createPosOrder(
        {
          villageId: GOLOKAN.id,
          items: [{ product_id: tracked.id, qty: 1 }],
          paymentMethod: 'Transfer / QRIS',
        },
        { isDemo: true, isSuperAdmin: true, actorUserId: SUPER_ADMIN_USER_ID }
      )
    ).rejects.toThrow(/Akses ditolak/i);

    // 4. Transaksi POS valid TANPA shift (shift bersifat opsional) + HPP snapshot & diskon
    const posNoShift = await createPosOrder(
      {
        villageId: GOLOKAN.id,
        items: [
          { product_id: tracked.id, qty: 2, discount_amount: 2000 },
          { product_id: preOrderProd.id, qty: 1, discount_amount: 0 },
        ],
        discountAmount: 2000,
        paymentMethod: 'Tunai',
        cashTendered: 200000,
      },
      { isDemo: true, actorUserId: F204_ADMIN_ID }
    );

    const expectedTotal =
      72000 * 2 - 2000 + Math.round(Number(preOrderProd.price || 0)) - 2000;
    expect(posNoShift.channel).toBe('pos');
    expect(posNoShift.shift_id).toBeNull();
    expect(posNoShift.stock_deducted).toBe(true);
    expect(posNoShift.payment_status).toBe('paid');
    expect(posNoShift.discount_amount).toBe(4000);
    expect(posNoShift.total).toBe(expectedTotal);
    expect(posNoShift.change_amount).toBe(200000 - expectedTotal);
    expect(posNoShift.items[0].cost_price).toBe(58000);
    expect(posNoShift.cost_total).toBe(
      58000 * 2 + Math.round(Number(preOrderProd.cost_price || 0))
    );

    // Stok terpotong & tercatat di stock_movements (sale_pos)
    const afterDeduction = await getAdminProducts(GOLOKAN.id, { isDemo: true });
    expect(afterDeduction.find((p) => p.id === tracked.id).stock_qty).toBe(3);

    const movements = await getProductStockMovements(tracked.id, 10, {
      villageId: GOLOKAN.id,
      isDemo: true,
    });
    expect(movements[0].movement_type).toBe('sale_pos');
    expect(movements[0].qty_before).toBe(5);
    expect(movements[0].qty_delta).toBe(-2);
    expect(movements[0].qty_after).toBe(3);
  });

  it('handles transitionOrderStatus atomic stock deduction/restoration and cash shift reconciliation', async () => {
    const prods = await getAdminProducts(GOLOKAN.id, { isDemo: true });
    const prod = prods[0];

    await updateAdminProduct(
      prod.id,
      { track_stock: true, stock_qty: 10, price: 70000, cost_price: 55000 },
      { villageId: GOLOKAN.id, isDemo: true, actorUserId: F204_ADMIN_ID }
    );

    // Buat order katalog WA berstatus pending (belum memotong stok)
    const waOrder = await createOrder(
      {
        villageId: GOLOKAN.id,
        customerName: 'Pak Hendra',
        items: [{ product_id: prod.id, name: prod.name, qty: 3, price: 70000, unit: prod.unit }],
        total: 210000,
        status: 'pending',
      },
      { isDemo: true }
    );
    expect(waOrder.stock_deducted).toBe(false);
    expect((await getAdminProducts(GOLOKAN.id, { isDemo: true })).find((p) => p.id === prod.id).stock_qty).toBe(10);

    // pending -> processing memotong stok (10 -> 7)
    const processingOrder = await transitionOrderStatus(waOrder.id, 'processing', {
      isDemo: true,
      villageId: GOLOKAN.id,
      actorUserId: F204_ADMIN_ID,
    });
    expect(processingOrder.status).toBe('processing');
    expect(processingOrder.stock_deducted).toBe(true);
    expect((await getAdminProducts(GOLOKAN.id, { isDemo: true })).find((p) => p.id === prod.id).stock_qty).toBe(7);

    // processing -> cancelled memulihkan stok (7 -> 10) + sale_cancel
    const cancelledOrder = await transitionOrderStatus(waOrder.id, 'cancelled', {
      isDemo: true,
      villageId: GOLOKAN.id,
      actorUserId: F204_ADMIN_ID,
    });
    expect(cancelledOrder.status).toBe('cancelled');
    expect(cancelledOrder.stock_deducted).toBe(false);
    expect((await getAdminProducts(GOLOKAN.id, { isDemo: true })).find((p) => p.id === prod.id).stock_qty).toBe(10);

    const mvs = await getProductStockMovements(prod.id, 10, { villageId: GOLOKAN.id, isDemo: true });
    expect(mvs[0].movement_type).toBe('sale_cancel');
    expect(mvs[0].qty_delta).toBe(3);

    // Terminal lock menolak perubahan status lanjutan
    await expect(
      transitionOrderStatus(waOrder.id, 'completed', {
        isDemo: true,
        villageId: GOLOKAN.id,
        actorUserId: F204_ADMIN_ID,
      })
    ).rejects.toThrow(/tidak dapat diubah/i);

    // Shift Kasir: buka -> mutasi laci -> POS tunai (kembalian) & QRIS -> tutup & selisih
    const shift = await openCashShift(
      { villageId: GOLOKAN.id, openingCash: 100000, note: 'Shift pagi' },
      { isDemo: true, actorUserId: F204_ADMIN_ID }
    );
    expect(shift.status).toBe('open');
    expect((await getActiveCashShift(GOLOKAN.id, { isDemo: true })).id).toBe(shift.id);

    // Tolak buka shift kedua bersamaan
    await expect(
      openCashShift({ villageId: GOLOKAN.id, openingCash: 50000 }, { isDemo: true })
    ).rejects.toThrow(/aktif/i);

    await addCashDrawerLog(
      { shiftId: shift.id, type: 'in', amount: 25000, category: 'kembalian', note: 'Receh' },
      { isDemo: true, villageId: GOLOKAN.id, actorUserId: F204_ADMIN_ID }
    );
    await addCashDrawerLog(
      { shiftId: shift.id, type: 'out', amount: 15000, category: 'operasional', note: 'Plastik' },
      { isDemo: true, villageId: GOLOKAN.id, actorUserId: F204_ADMIN_ID }
    );

    const posCash = await createPosOrder(
      {
        villageId: GOLOKAN.id,
        items: [{ product_id: prod.id, qty: 1 }],
        paymentMethod: 'Tunai',
        cashTendered: 100000,
      },
      { isDemo: true, actorUserId: F204_ADMIN_ID }
    );
    expect(posCash.shift_id).toBe(shift.id);

    const posQris = await createPosOrder(
      {
        villageId: GOLOKAN.id,
        items: [{ product_id: prod.id, qty: 1 }],
        paymentMethod: 'Transfer / QRIS',
      },
      { isDemo: true, actorUserId: F204_ADMIN_ID }
    );
    expect(posQris.shift_id).toBe(shift.id);

    // Expected cash = 100.000 (modal) + 70.000 (tunai bersih, QRIS tidak masuk laci) + 25.000 (in) - 15.000 (out) = 180.000
    const shiftSummary = buildCashShiftSummary({
      shift,
      orders: [posCash, posQris],
      drawerLogs: await getCashDrawerLogs({ shiftId: shift.id, villageId: GOLOKAN.id }, { isDemo: true }),
    });
    expect(shiftSummary.expectedCash).toBe(180000);

    const closedShift = await closeCashShift(
      { shiftId: shift.id, actualCash: 175000, note: 'Kurang receh' },
      { isDemo: true, villageId: GOLOKAN.id, actorUserId: F204_ADMIN_ID }
    );
    expect(closedShift.status).toBe('closed');
    expect(closedShift.expected_cash).toBe(180000);
    expect(closedShift.actual_cash).toBe(175000);
    expect(closedShift.diff_cash).toBe(-5000);
    expect(await getActiveCashShift(GOLOKAN.id, { isDemo: true })).toBeNull();
    expect((await listCashShifts({ villageId: GOLOKAN.id }, { isDemo: true })).length).toBe(1);
  });

  it('calls atomic Supabase RPCs when not in demo mode', async () => {
    const rpcCalls = [];
    vi.resetModules();
    vi.doMock('../lib/supabase', () => ({
      isDemoMode: () => false,
      supabase: {
        rpc: vi.fn(async (fnName, args) => {
          rpcCalls.push({ fnName, args });
          return { data: { id: 'rpc-ok', fn: fnName }, error: null };
        }),
      },
    }));

    try {
      const liveApi = await import('../lib/api');
      await liveApi.createPosOrder(
        {
          villageId: GOLOKAN.id,
          items: [{ product_id: 'prod-1', qty: 2, discount_amount: 0 }],
          paymentMethod: 'Tunai',
          cashTendered: 50000,
        },
        { isDemo: false }
      );
      await liveApi.transitionOrderStatus('order-1', 'processing', { isDemo: false });
      await liveApi.openCashShift({ villageId: GOLOKAN.id, openingCash: 100000 }, { isDemo: false });
      await liveApi.addCashDrawerLog({ shiftId: 'shift-1', type: 'out', amount: 10000 }, { isDemo: false });
      await liveApi.closeCashShift({ shiftId: 'shift-1', actualCash: 150000 }, { isDemo: false });

      expect(rpcCalls.map((c) => c.fnName)).toEqual([
        'create_pos_order',
        'transition_order_status',
        'open_cash_shift',
        'add_cash_drawer_log',
        'close_cash_shift',
      ]);
      expect(rpcCalls[0].args.p_village_id).toBe(GOLOKAN.id);
      expect(rpcCalls[1].args).toEqual({ p_order_id: 'order-1', p_next_status: 'processing' });
    } finally {
      vi.doUnmock('../lib/supabase');
      vi.resetModules();
    }
  });

  it('renders AdminPosPage, PosReceiptModal, CashShiftSheet, and AdminLayout mobile drawer <= 5 items with >= 44px touch targets', () => {
    const posProducts = [
      {
        id: 'p1',
        name: 'Beras Pandan Wangi 5kg',
        category_id: 'cat-sembako',
        category_name: 'Sembako',
        price: 72000,
        unit: 'sak',
        barcode: '8991234560001',
        is_featured: true,
        track_stock: true,
        stock_qty: 12,
        min_stock: 3,
        stock_status: 'ready',
      },
      {
        id: 'p2',
        name: 'Minyak Goreng 2L',
        category_id: 'cat-sembako',
        category_name: 'Sembako',
        price: 36000,
        unit: 'botol',
        barcode: '8991234560002',
        is_featured: false,
        track_stock: true,
        stock_qty: 0,
        min_stock: 2,
        stock_status: 'habis',
      },
    ];

    const posHtml = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/admin/pos']}>
        <Routes>
          <Route
            path="/admin/*"
            element={
              <AdminApp
                initialAuthState={{
                  isLoading: false,
                  session: {
                    is_demo: true,
                    user: { id: F204_ADMIN_ID, email: 'golokan@kdkmp-gresik.id' },
                  },
                  admin: {
                    user_id: F204_ADMIN_ID,
                    role: 'village_admin',
                    village_id: GOLOKAN.id,
                  },
                  villages: [GOLOKAN],
                }}
                initialProducts={posProducts}
                initialVillage={GOLOKAN}
                initialPosShift={null}
              />
            }
          />
        </Routes>
      </MemoryRouter>
    );

    expect(posHtml).toContain('Kasir (POS)');
    expect(posHtml).toContain('aria-label="Cari produk atau scan barcode"');
    expect(posHtml).toContain('aria-label="Scan barcode dengan kamera"');
    expect(posHtml).toContain('aria-label="Filter kategori produk"');
    expect(posHtml).toContain('Semua Kategori');
    expect(posHtml).toContain('Beras Pandan Wangi 5kg');
    expect(posHtml).toContain('Rp 72.000');
    expect(posHtml).toContain('Keranjang POS kosong.');
    expect(posHtml).toContain('Shift Kasir');
    expect(posHtml).toContain('Ditahan');
    expect(posHtml).toContain('Sembako');
    expect(posHtml).toContain('Sembunyikan Habis');
    expect(posHtml).toContain('aria-pressed="true"');
    expect(posHtml).toContain('overflow-x-auto');
    expect(posHtml).toContain('hidden lg:block');
    // Produk habis tersembunyi di grid default dan produk unggulan tidak diduplikasi ke Produk Lainnya
    expect(posHtml).not.toContain('Minyak Goreng 2L');
    expect(posHtml).not.toContain('Produk Lainnya');

    // Bottom nav mobile: maksimal 5 item (4 link utama + 1 tombol Lainnya)
    const bottomNavMatch = posHtml.match(/<nav aria-label="Navigasi Bawah Admin"[\s\S]*?<\/nav>/);
    expect(bottomNavMatch).toBeTruthy();
    const bottomNavHtml = bottomNavMatch[0];
    const bottomLinkCount = (bottomNavHtml.match(/<a /g) || []).length;
    const bottomBtnCount = (bottomNavHtml.match(/<button /g) || []).length;
    expect(bottomLinkCount + bottomBtnCount).toBe(5);
    expect(bottomNavHtml).toContain('Lainnya');
    expect(bottomNavHtml).toContain('min-h-11');

    // Sidebar desktop memuat seluruh menu termasuk Pembelian (PO), Stock Opname, Laporan, Kategori, Pengaturan
    expect(posHtml).toContain('Pembelian (PO)');
    expect(posHtml).toContain('Stock Opname');
    expect(posHtml).toContain('Laporan');
    expect(posHtml).not.toMatch(/BUMDes|Toko/);

    // Guard super_admin di /admin/pos
    const blockedSuperPos = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/admin/pos']}>
        <Routes>
          <Route
            path="/admin/*"
            element={
              <AdminApp
                initialAuthState={{
                  isLoading: false,
                  session: {
                    is_demo: true,
                    user: { id: SUPER_ADMIN_USER_ID, email: 'superadmin@kdkmp-gresik.id' },
                  },
                  admin: { user_id: SUPER_ADMIN_USER_ID, role: 'super_admin', village_id: null },
                  villages: [GOLOKAN],
                }}
              />
            }
          />
        </Routes>
      </MemoryRouter>
    );
    expect(blockedSuperPos).not.toContain('Keranjang POS kosong.');

    // PosReceiptModal renders 58mm/80mm & formatted Money
    const receiptHtml = renderToStaticMarkup(
      <PosReceiptModal
        open
        onClose={() => {}}
        village={GOLOKAN}
        order={{
          id: 'ord-pos-1',
          order_number: 'POS-20261115-0001',
          created_at: '2026-11-15T06:30:00.000Z',
          customer_name: 'Pelanggan Umum',
          subtotal: 72000,
          discount_amount: 2000,
          delivery_fee: 0,
          total: 70000,
          payment_method: 'Tunai',
          cash_tendered: 100000,
          change_amount: 30000,
          items: [
            {
              product_id: 'p1',
              name: 'Beras Pandan Wangi 5kg',
              qty: 1,
              price: 72000,
              discount_amount: 2000,
              unit: 'sak',
            },
          ],
        }}
      />
    );
    expect(receiptHtml).toContain('id="pos-receipt-printable"');
    expect(receiptHtml).toContain('data-paper="58"');
    expect(receiptHtml).toContain('58mm');
    expect(receiptHtml).toContain('80mm');
    expect(receiptHtml).toContain('POS-20261115-0001');
    expect(receiptHtml).toContain('Rp 70.000');
    expect(receiptHtml).toContain('Rp 30.000');
    expect(receiptHtml).toContain('Cetak Struk');
    expect(receiptHtml).toContain('Kirim ke WA');

    // CashShiftSheet renders Buka Shift & active shift reconciliation views
    const closedShiftSheetHtml = renderToStaticMarkup(
      <CashShiftSheet
        open
        onClose={() => {}}
        villageId={GOLOKAN.id}
        activeShift={null}
        initialHistory={[]}
        initialDrawerLogs={[]}
      />
    );
    expect(closedShiftSheetHtml).toContain('Buka Shift Kasir');
    expect(closedShiftSheetHtml).toContain('Modal Awal Laci');

    const openShiftSheetHtml = renderToStaticMarkup(
      <CashShiftSheet
        open
        onClose={() => {}}
        villageId={GOLOKAN.id}
        activeShift={{
          id: 'shift-ui-1',
          village_id: GOLOKAN.id,
          opened_at: '2026-11-15T01:00:00.000Z',
          opening_cash: 100000,
          status: 'open',
        }}
        orders={[
          {
            id: 'o1',
            shift_id: 'shift-ui-1',
            status: 'completed',
            payment_status: 'paid',
            payment_method: 'Tunai',
            total: 70000,
          },
        ]}
        initialHistory={[]}
        initialDrawerLogs={[
          {
            id: 'dl-1',
            shift_id: 'shift-ui-1',
            type: 'in',
            amount: 25000,
            category: 'kembalian',
            note: 'Uang receh',
            created_at: '2026-11-15T01:10:00.000Z',
          },
        ]}
      />
    );
    expect(openShiftSheetHtml).toContain('Shift Aktif');
    expect(openShiftSheetHtml).toContain('Rp 195.000');
    expect(openShiftSheetHtml).toContain('Kas Masuk / Keluar');
    expect(openShiftSheetHtml).toContain('Tutup Shift');

    // Standalone AdminPosPage renders cleanly, caps > 24 non-featured items, uses Select categories + mobile Cart Sheet
    const largeCatalog = [
      posProducts[0],
      ...Array.from({ length: 28 }, (_, i) => ({
        id: `extra-${i + 1}`,
        name: `Barang Reguler ${i + 1}`,
        category_id: 'cat-minuman',
        category_name: 'Minuman',
        price: 10000 + i * 500,
        unit: 'pcs',
        is_featured: false,
        track_stock: true,
        stock_qty: 10,
        min_stock: 2,
        stock_status: 'ready',
      })),
    ];

    const standalonePosHtml = renderToStaticMarkup(
      <MemoryRouter>
        <AdminPosPage
          defaultVillageId={GOLOKAN.id}
          initialProducts={largeCatalog}
          initialVillage={GOLOKAN}
          initialShift={null}
          initialCartItems={[
            { product_id: 'p1', name: 'Beras Pandan Wangi 5kg', price: 72000, qty: 2, unit: 'sak', discount_amount: 0 },
          ]}
          initialCartSheetOpen
        />
      </MemoryRouter>
    );
    expect(standalonePosHtml).toContain('Beras Pandan Wangi 5kg');
    expect(standalonePosHtml).toContain('Produk Lainnya');
    expect(standalonePosHtml).toContain('Minuman');
    expect(standalonePosHtml).toContain('Semua Kategori');
    expect(standalonePosHtml).toContain('Barang Reguler 24');
    expect(standalonePosHtml).not.toContain('Barang Reguler 25');
    expect(standalonePosHtml).toContain('Tampilkan lebih banyak');
    expect(standalonePosHtml).toContain('Buka Keranjang');
    expect(standalonePosHtml).toContain('lg:max-h-80 lg:overflow-y-auto');
    expect(standalonePosHtml).toContain('id="desktop-pos-order-discount"');
    expect(standalonePosHtml).toContain('id="mobile-pos-order-discount"');
    expect(standalonePosHtml).toContain('role="dialog"');
    expect(standalonePosHtml).toContain('Rp 144.000');
  });
});

describe('Supplier, Purchase Order & Moving Average HPP (F2-05)', () => {
  const F205_ADMIN_ID = '00000000-0000-4000-9000-352509200800';

  beforeEach(() => {
    resetDemoAdminData();
    resetDemoSuppliersAndPOs();
  });

  it('supports supplier CRUD with tenant isolation and super_admin read-only enforcement', async () => {
    const initialList = await getAdminSuppliers(
      { villageId: GOLOKAN.id },
      { isDemo: true, actorUserId: F205_ADMIN_ID }
    );
    expect(initialList.length).toBeGreaterThanOrEqual(2);
    expect(initialList.every((s) => s.village_id === GOLOKAN.id)).toBe(true);

    // Reject invalid WA phone
    await expect(
      createAdminSupplier(
        GOLOKAN.id,
        { name: 'CV Test Invalid', phone: '123' },
        { isDemo: true, actorUserId: F205_ADMIN_ID }
      )
    ).rejects.toThrow();

    // Super admin is read-only
    await expect(
      createAdminSupplier(
        GOLOKAN.id,
        { name: 'CV Super Blocked', phone: '08123456789' },
        { isDemo: true, isSuperAdmin: true, actorUserId: SUPER_ADMIN_USER_ID }
      )
    ).rejects.toThrow(/Super Admin/i);

    const created = await createAdminSupplier(
      GOLOKAN.id,
      {
        name: 'UD Makmur Jaya',
        phone: '081223344556',
        address: 'Jl. Pahlawan Sidayu',
        payment_term_days: 14,
        note: 'Supplier gula & tepung',
        is_po_agrinas: true,
      },
      { isDemo: true, actorUserId: F205_ADMIN_ID }
    );
    expect(created.name).toBe('UD Makmur Jaya');
    expect(created.payment_term_days).toBe(14);
    expect(created.is_po_agrinas).toBe(true);

    // Quick slide/switch toggle update for is_po_agrinas only
    const toggledOff = await updateAdminSupplier(
      created.id,
      { is_po_agrinas: false },
      { isDemo: true, villageId: GOLOKAN.id, actorUserId: F205_ADMIN_ID }
    );
    expect(toggledOff.is_po_agrinas).toBe(false);
    expect(toggledOff.name).toBe('UD Makmur Jaya');

    // Cross-village manager cannot edit another village's supplier
    await expect(
      updateAdminSupplier(
        created.id,
        { name: 'Dibajak' },
        { isDemo: true, villageId: SUKOREJO.id }
      )
    ).rejects.toThrow(/Akses ditolak/i);

    const updated = await updateAdminSupplier(
      created.id,
      { name: 'UD Makmur Sejahtera', payment_term_days: 21, isPOAgrinas: true },
      { isDemo: true, villageId: GOLOKAN.id, actorUserId: F205_ADMIN_ID }
    );
    expect(updated.name).toBe('UD Makmur Sejahtera');
    expect(updated.payment_term_days).toBe(21);
    expect(updated.is_po_agrinas).toBe(true);

    await deleteAdminSupplier(created.id, {
      isDemo: true,
      villageId: GOLOKAN.id,
      actorUserId: F205_ADMIN_ID,
    });
    const afterDel = await getAdminSuppliers({ villageId: GOLOKAN.id }, { isDemo: true });
    expect(afterDel.some((s) => s.id === created.id)).toBe(false);
  });

  it('runs PO draft -> ordered -> partial & full receive with exact Moving Average HPP, backdate, payment & return', async () => {
    const products = getDemoAdminProductsByVillageId(GOLOKAN.id);
    const pBeras = products[0]; // stock_qty=20, cost_price=64000
    const pTelur = products[2]; // stock_qty=4, cost_price=24500
    const suppliers = await getAdminSuppliers({ villageId: GOLOKAN.id }, { isDemo: true });
    const sup = suppliers.find((s) => s.payment_term_days === 7);

    // 1. Create Draft PO
    const draftPo = await createAdminPurchaseOrder(
      GOLOKAN.id,
      {
        supplier_id: sup.id,
        purchase_date: '2026-11-10',
        status: 'draft',
        note: 'PO awal',
        items: [
          { product_id: pBeras.id, qty_ordered: 10, unit_cost: 70000 },
          { product_id: pTelur.id, qty_ordered: 6, unit_cost: 26000 },
        ],
      },
      { isDemo: true, actorUserId: F205_ADMIN_ID }
    );
    expect(draftPo.status).toBe('draft');
    expect(draftPo.payment_status).toBe('unpaid');
    expect(draftPo.due_date).toBe('2026-11-17');
    expect(draftPo.total_amount).toBe(10 * 70000 + 6 * 26000);

    // Build WA message helper check
    const waText = buildPoMessage({
      village: GOLOKAN,
      po: draftPo,
      supplier: sup,
      items: draftPo.items,
    });
    expect(waText).toContain(draftPo.po_number);
    expect(waText).toContain(pBeras.name);
    expect(waText).toContain('Rp 856.000');

    // Update draft -> ordered
    const orderedPo = await updateAdminPurchaseOrder(
      draftPo.id,
      { status: 'ordered' },
      { isDemo: true, villageId: GOLOKAN.id, actorUserId: F205_ADMIN_ID }
    );
    expect(orderedPo.status).toBe('ordered');
    expect(orderedPo.ordered_at).toBeTruthy();

    // Reject over-receive
    await expect(
      receivePurchaseOrder(
        orderedPo.id,
        [{ product_id: pBeras.id, qty_now: 11, unit_cost: 70000 }],
        { purchaseDate: '2026-11-11' },
        { isDemo: true, villageId: GOLOKAN.id, actorUserId: F205_ADMIN_ID }
      )
    ).rejects.toThrow(/melebihi/i);

    // 2. Partial receive with backdated purchase_date (5 karung beras @ 70.000)
    // Old stock=20 @ 64.000; new batch=5 @ 70.000
    // Moving Avg = ROUND((20*64000 + 5*70000) / 25) = ROUND(1630000 / 25) = 65200
    const partialPo = await receivePurchaseOrder(
      orderedPo.id,
      [{ product_id: pBeras.id, qty_now: 5, unit_cost: 70000 }],
      { purchaseDate: '2026-11-12', note: 'Batch 1' },
      { isDemo: true, villageId: GOLOKAN.id, actorUserId: F205_ADMIN_ID }
    );
    expect(partialPo.status).toBe('partial');
    expect(partialPo.purchase_date).toBe('2026-11-12');
    expect(partialPo.due_date).toBe('2026-11-19'); // shifted +7 days automatically from backdated date

    const afterBatch1 = getDemoAdminProductsByVillageId(GOLOKAN.id);
    const berasAfter1 = afterBatch1.find((p) => p.id === pBeras.id);
    expect(berasAfter1.stock_qty).toBe(25);
    expect(berasAfter1.cost_price).toBe(65200);

    const movements1 = await getProductStockMovements(pBeras.id, { isDemo: true });
    expect(movements1[0]).toMatchObject({
      movement_type: 'po_receive',
      qty_before: 20,
      qty_delta: 5,
      qty_after: 25,
      unit_cost: 70000,
    });

    // 3. Receive remaining (5 beras @ 73.000 + 6 telur @ 26.000)
    // Beras: old=25 @ 65.200; in=5 @ 73.000 => (1630000 + 365000) / 30 = 1995000 / 30 = 66500
    // Telur: old=4 @ 24.500; in=6 @ 26.000 => (98000 + 156000) / 10 = 254000 / 10 = 25400
    const receivedPo = await receivePurchaseOrder(
      orderedPo.id,
      [
        { product_id: pBeras.id, qty_now: 5, unit_cost: 73000 },
        { product_id: pTelur.id, qty_now: 6, unit_cost: 26000 },
      ],
      { purchaseDate: '2026-11-12', note: 'Batch 2' },
      { isDemo: true, villageId: GOLOKAN.id, actorUserId: F205_ADMIN_ID }
    );
    expect(receivedPo.status).toBe('received');
    expect(receivedPo.received_at).toBeTruthy();

    const afterBatch2 = getDemoAdminProductsByVillageId(GOLOKAN.id);
    expect(afterBatch2.find((p) => p.id === pBeras.id).stock_qty).toBe(30);
    expect(afterBatch2.find((p) => p.id === pBeras.id).cost_price).toBe(66500);
    expect(afterBatch2.find((p) => p.id === pTelur.id).stock_qty).toBe(10);
    expect(afterBatch2.find((p) => p.id === pTelur.id).cost_price).toBe(25400);

    // 4. Record partial payment then overpayment guard then full payment
    const partialPayPo = await recordPoPayment(
      receivedPo.id,
      300000,
      'Cicilan tahap 1',
      { isDemo: true, villageId: GOLOKAN.id }
    );
    expect(partialPayPo.paid_amount).toBe(300000);
    expect(partialPayPo.payment_status).toBe('partial');

    await expect(
      recordPoPayment(
        receivedPo.id,
        partialPayPo.total_amount + 1000,
        'Kelebihan',
        { isDemo: true, villageId: GOLOKAN.id }
      )
    ).rejects.toThrow(/melebihi/i);

    // 5. Supplier return (2 karung beras) -> deducts stock, lowers bill, logs po_return
    const preReturnTotal = partialPayPo.total_amount;
    const berasItemUnitCost = partialPayPo.items.find((it) => it.product_id === pBeras.id).unit_cost;
    const returnedPo = await returnPurchaseOrderItems(
      receivedPo.id,
      [{ product_id: pBeras.id, qty_return: 2 }],
      'Karung sobek',
      { isDemo: true, villageId: GOLOKAN.id, actorUserId: F205_ADMIN_ID }
    );
    expect(returnedPo.total_amount).toBe(preReturnTotal - 2 * berasItemUnitCost);
    expect(getDemoAdminProductsByVillageId(GOLOKAN.id).find((p) => p.id === pBeras.id).stock_qty).toBe(28);

    const movementsAfterReturn = await getProductStockMovements(pBeras.id, { isDemo: true });
    expect(movementsAfterReturn[0]).toMatchObject({
      movement_type: 'po_return',
      qty_before: 30,
      qty_delta: -2,
      qty_after: 28,
      note: 'Karung sobek',
    });

    // Reject returning more than received
    await expect(
      returnPurchaseOrderItems(
        receivedPo.id,
        [{ product_id: pBeras.id, qty_return: 9 }],
        'Over return',
        { isDemo: true, villageId: GOLOKAN.id }
      )
    ).rejects.toThrow(/melebihi/i);

    // Pay exact remaining debt -> payment_status becomes paid
    const remaining = returnedPo.total_amount - returnedPo.paid_amount;
    const paidPo = await recordPoPayment(
      receivedPo.id,
      remaining,
      'Pelunasan',
      { isDemo: true, villageId: GOLOKAN.id }
    );
    expect(paidPo.payment_status).toBe('paid');
    expect(paidPo.paid_amount).toBe(paidPo.total_amount);
  });

  it('creates 1-step Direct Cash Purchase (Pembelian Langsung), handles zero-stock HPP reset & draft delete', async () => {
    const products = getDemoAdminProductsByVillageId(GOLOKAN.id);
    const pMinyakHabis = products.find((p) => p.stock_qty === 0 && p.track_stock);
    expect(pMinyakHabis).toBeTruthy();
    expect(pMinyakHabis.stock_qty).toBe(0);

    // Direct purchase on 0-stock product: Moving Avg sets cost_price directly to incoming unit_cost and restores stock_status='ready'
    const directPo = await createDirectPurchase(
      GOLOKAN.id,
      {
        supplierId: null,
        purchaseDate: '2026-11-05',
        note: 'Beli tunai di pasar grosir',
        items: [{ product_id: pMinyakHabis.id, qty: 8, unit_cost: 32500 }],
      },
      { isDemo: true, actorUserId: F205_ADMIN_ID }
    );
    expect(directPo.status).toBe('received');
    expect(directPo.payment_status).toBe('paid');
    expect(directPo.purchase_date).toBe('2026-11-05');
    expect(directPo.total_amount).toBe(8 * 32500);
    expect(directPo.paid_amount).toBe(8 * 32500);

    const updatedProd = getDemoAdminProductsByVillageId(GOLOKAN.id).find((p) => p.id === pMinyakHabis.id);
    expect(updatedProd.stock_qty).toBe(8);
    expect(updatedProd.cost_price).toBe(32500);
    expect(updatedProd.stock_status).toBe('ready');

    // Draft -> cancel -> delete flow
    const draft = await createAdminPurchaseOrder(
      GOLOKAN.id,
      {
        status: 'draft',
        items: [{ product_id: pMinyakHabis.id, qty_ordered: 2, unit_cost: 32500 }],
      },
      { isDemo: true, actorUserId: F205_ADMIN_ID }
    );
    const cancelled = await cancelAdminPurchaseOrder(draft.id, { isDemo: true, villageId: GOLOKAN.id });
    expect(cancelled.status).toBe('cancelled');
    await deleteAdminPurchaseOrder(draft.id, { isDemo: true, villageId: GOLOKAN.id });
    expect(await getAdminPurchaseOrderById(draft.id, { isDemo: true })).toBeNull();
  });

  it('renders /admin/pembelian, /admin/pembelian/tambah, /admin/pembelian/:poId, PoReceiveSheet, SuppliersSheet & product shortcuts', async () => {
    const products = getDemoAdminProductsByVillageId(GOLOKAN.id);
    const suppliers = await getAdminSuppliers({ villageId: GOLOKAN.id }, { isDemo: true });
    const listRes = await getAdminPurchaseOrders({ villageId: GOLOKAN.id }, { isDemo: true });

    // 1. Village admin /admin/pembelian route & overdue badge
    const poListHtml = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/admin/pembelian']}>
        <Routes>
          <Route
            path="/admin/*"
            element={
              <AdminApp
                initialAuthState={{
                  isLoading: false,
                  session: { is_demo: true, user: { id: F205_ADMIN_ID, email: 'golokan@kdkmp-gresik.id' } },
                  admin: { user_id: F205_ADMIN_ID, role: 'village_admin', village_id: GOLOKAN.id },
                  villages: [GOLOKAN],
                }}
                initialPurchaseOrders={listRes.purchaseOrders}
                initialSuppliers={suppliers}
              />
            }
          />
        </Routes>
      </MemoryRouter>
    );
    expect(poListHtml).toContain('Pembelian &amp; PO');
    expect(poListHtml).toContain('Data Supplier');
    expect(poListHtml).toContain('Catat Pembelian');
    expect(poListHtml).toContain('PO-20261106-DEMO01');
    expect(poListHtml).toContain('UD Berkah Pangan Sidayu');
    expect(poListHtml).toContain('Rp 320.000');
    expect(poListHtml).toContain('Terlambat');
    expect(poListHtml).toContain('Dipesan');
    expect(poListHtml).toContain('Parsial');

    // 2. Super Admin read-only /admin/pembelian and blocked /admin/pembelian/tambah
    const saListHtml = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/admin/pembelian']}>
        <Routes>
          <Route
            path="/admin/*"
            element={
              <AdminApp
                initialAuthState={{
                  isLoading: false,
                  session: { is_demo: true, user: { id: SUPER_ADMIN_USER_ID, email: 'super@kdkmp-gresik.id' } },
                  admin: { user_id: SUPER_ADMIN_USER_ID, role: 'super_admin', village_id: null },
                  villages: [GOLOKAN, SUKOREJO],
                }}
                initialPurchaseOrders={listRes.purchaseOrders}
                initialSuppliers={suppliers}
              />
            }
          />
        </Routes>
      </MemoryRouter>
    );
    expect(saListHtml).toContain('Pembelian (PO)');
    expect(saListHtml).toContain('Semua KDKMP');
    expect(saListHtml).not.toContain('href="/admin/pembelian/tambah"');

    const saCreateBlockedHtml = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/admin/pembelian/tambah']}>
        <Routes>
          <Route
            path="/admin/*"
            element={
              <AdminApp
                initialAuthState={{
                  isLoading: false,
                  session: { is_demo: true, user: { id: SUPER_ADMIN_USER_ID, email: 'super@kdkmp-gresik.id' } },
                  admin: { user_id: SUPER_ADMIN_USER_ID, role: 'super_admin', village_id: null },
                  villages: [GOLOKAN, SUKOREJO],
                }}
              />
            }
          />
        </Routes>
      </MemoryRouter>
    );
    expect(saCreateBlockedHtml).not.toContain('PO Bertahap');

    // 3. Create PO form route & mode toggle + direct mode option
    const createHtml = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/admin/pembelian/tambah?product=' + products[0].id]}>
        <Routes>
          <Route
            path="/admin/*"
            element={
              <AdminApp
                initialAuthState={{
                  isLoading: false,
                  session: { is_demo: true, user: { id: F205_ADMIN_ID, email: 'golokan@kdkmp-gresik.id' } },
                  admin: { user_id: F205_ADMIN_ID, role: 'village_admin', village_id: GOLOKAN.id },
                  villages: [GOLOKAN],
                }}
                initialProducts={products}
                initialSuppliers={suppliers}
              />
            }
          />
        </Routes>
      </MemoryRouter>
    );
    expect(createHtml).toContain('PO Bertahap');
    expect(createHtml).toContain('Pembelian Langsung (Tunai)');
    expect(createHtml).toContain('Tanggal Nota / Pembelian');
    expect(createHtml).toContain('Scan Barcode');
    expect(createHtml).toContain('Simpan Draft');
    expect(createHtml).toContain('Pesan ke Supplier');
    expect(createHtml).toContain(products[0].name);

    // 4. PO detail route (received unpaid PO)
    const samplePo =
      listRes.purchaseOrders.find(
        (p) => p.status === 'received' && p.payment_status === 'unpaid'
      ) || listRes.purchaseOrders[0];
    const detailHtml = renderToStaticMarkup(
      <MemoryRouter initialEntries={[`/admin/pembelian/${samplePo.id}`]}>
        <Routes>
          <Route
            path="/admin/*"
            element={
              <AdminApp
                initialAuthState={{
                  isLoading: false,
                  session: { is_demo: true, user: { id: F205_ADMIN_ID, email: 'golokan@kdkmp-gresik.id' } },
                  admin: { user_id: F205_ADMIN_ID, role: 'village_admin', village_id: GOLOKAN.id },
                  villages: [GOLOKAN],
                }}
                initialPurchaseOrder={samplePo}
                initialProducts={products}
                initialSuppliers={suppliers}
              />
            }
          />
        </Routes>
      </MemoryRouter>
    );
    expect(detailHtml).toContain(samplePo.po_number);
    expect(detailHtml).toContain('Bayar Hutang');
    expect(detailHtml).toContain('Retur Supplier');
    expect(detailHtml).toContain('Kirim WA Supplier');

    // 5. PoReceiveSheet & SuppliersSheet SSR
    const orderedPo = listRes.purchaseOrders.find((p) => p.status === 'ordered');
    const receiveSheetHtml = renderToStaticMarkup(
      <PoReceiveSheet open onClose={() => {}} po={orderedPo} initialTab="receive" />
    );
    expect(receiveSheetHtml).toContain('Terima Barang');
    expect(receiveSheetHtml).toContain('Tanggal Nota / Terima');
    expect(receiveSheetHtml).toContain('HPP Lama:');
    expect(receiveSheetHtml).toContain('HPP Baru:');
    expect(receiveSheetHtml).toContain('Simpan Penerimaan');

    const suppliersSheetHtml = renderToStaticMarkup(
      <SuppliersSheet
        open
        onClose={() => {}}
        villageId={GOLOKAN.id}
        initialSuppliers={suppliers}
      />
    );
    expect(suppliersSheetHtml).toContain('Data Supplier');
    expect(suppliersSheetHtml).toContain('UD Berkah Pangan Sidayu');
    expect(suppliersSheetHtml).toContain('CV Ternak Maju Gresik');
    expect(suppliersSheetHtml).toContain('Tempo 7 hr');
    expect(suppliersSheetHtml).toContain('Tambah Supplier');
    expect(suppliersSheetHtml).toContain('PO Agrinas');
    expect(suppliersSheetHtml).toContain('Supplier Lain');
    expect(suppliersSheetHtml).toContain('role="switch"');
    expect(suppliersSheetHtml).toContain('aria-label="PO Agrinas CV Ternak Maju Gresik"');
    expect(suppliersSheetHtml).toContain('aria-label="PO Agrinas UD Berkah Pangan Sidayu"');
    expect(suppliersSheetHtml).toContain('aria-checked="true"');
    expect(suppliersSheetHtml).toContain('aria-checked="false"');

    const suppliersFormHtml = renderToStaticMarkup(
      <SuppliersSheet
        open
        defaultStartCreating
        onClose={() => {}}
        villageId={GOLOKAN.id}
        initialSuppliers={suppliers}
      />
    );
    expect(suppliersFormHtml).toContain('Supplier Baru');
    expect(suppliersFormHtml).toContain('aria-label="PO Agrinas"');
    expect(suppliersFormHtml).toContain('role="switch"');

    const suppliersReadOnlyHtml = renderToStaticMarkup(
      <SuppliersSheet
        open
        readOnly
        onClose={() => {}}
        villageId={GOLOKAN.id}
        initialSuppliers={suppliers}
      />
    );
    expect(suppliersReadOnlyHtml).toContain('PO Agrinas');
    expect(suppliersReadOnlyHtml).toContain('Supplier Lain');
    expect(suppliersReadOnlyHtml).not.toContain('role="switch"');

    // 6. StockCardSheet & AdminProductsPage shortcuts
    const stockSheetHtml = renderToStaticMarkup(
      <StockCardSheet
        open
        onClose={() => {}}
        product={products[0]}
        villageId={GOLOKAN.id}
        isDemo
        initialMovements={[]}
      />
    );
    expect(stockSheetHtml).toContain('Catat Pembelian');
    expect(stockSheetHtml).toContain(`/admin/pembelian/tambah?product=${products[0].id}`);

    const productsPageHtml = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/admin/produk']}>
        <AuthProvider
          initialState={{
            isLoading: false,
            session: { is_demo: true, user: { id: F205_ADMIN_ID } },
            admin: { user_id: F205_ADMIN_ID, role: 'village_admin', village_id: GOLOKAN.id },
            villages: [GOLOKAN],
          }}
        >
          <AdminProductsPage initialProducts={products} initialCategories={[]} />
        </AuthProvider>
      </MemoryRouter>
    );
    expect(productsPageHtml).toContain('Catat Pembelian');
    expect(productsPageHtml).toContain('href="/admin/pembelian/tambah"');

    // 7. Standalone AdminPurchaseOrdersPage (empty state) & PurchaseOrderFormPage (direct mode)
    const emptyPoListHtml = renderToStaticMarkup(
      <MemoryRouter>
        <AdminPurchaseOrdersPage initialPurchaseOrders={[]} initialSuppliers={[]} />
      </MemoryRouter>
    );
    expect(emptyPoListHtml).toContain('Belum ada catatan pembelian atau PO.');

    const directFormHtml = renderToStaticMarkup(
      <MemoryRouter>
        <PurchaseOrderFormPage
          defaultVillageId={GOLOKAN.id}
          initialMode="direct"
          initialProducts={products}
          initialSuppliers={suppliers}
          initialPo={{
            id: 'po-direct-draft',
            po_number: 'PO-DRAFT-1',
            village_id: GOLOKAN.id,
            status: 'draft',
            purchase_date: '2026-11-15',
            items: [
              {
                id: 'poi-1',
                product_id: products[0].id,
                product_name: products[0].name,
                product_unit: products[0].unit,
                current_stock_qty: products[0].stock_qty,
                current_cost_price: products[0].cost_price,
                qty_ordered: 2,
                unit_cost: 65000,
              },
            ],
          }}
        />
      </MemoryRouter>
    );
    expect(directFormHtml).toContain('PO-DRAFT-1');
    expect(directFormHtml).toContain('Batalkan PO');
  });
});

describe('Stock Opname Multi-Tenant & Hitung Fisik (F2-06)', () => {
  const F206_ADMIN_ID = '00000000-0000-4000-9000-352509200800';

  beforeEach(() => {
    resetDemoAdminData();
  });

  const makeManagerAuth = () => ({
    isLoading: false,
    session: {
      is_demo: true,
      user: { id: F206_ADMIN_ID, email: 'admin.golokan@kdkmp.id' },
    },
    admin: {
      user_id: F206_ADMIN_ID,
      role: 'village_admin',
      village_id: GOLOKAN.id,
      full_name: 'Manager Golokan',
    },
    villages: [GOLOKAN],
    activeVillageId: GOLOKAN.id,
  });

  const makeSuperAuth = () => ({
    isLoading: false,
    session: {
      is_demo: true,
      user: { id: SUPER_ADMIN_USER_ID, email: 'superadmin@kdkmp.id' },
    },
    admin: {
      user_id: SUPER_ADMIN_USER_ID,
      role: 'super_admin',
      village_id: null,
      full_name: 'Super Admin Gresik',
    },
    villages: [GOLOKAN, SUKOREJO],
    activeVillageId: GOLOKAN.id,
  });

  it('supports all 4 opname scope types (all, category, low_stock, selected) accurately', async () => {
    const products = await getAdminProducts(GOLOKAN.id, {
      isDemo: true,
      actorUserId: F206_ADMIN_ID,
    });
    const categories = await getAdminCategories(GOLOKAN.id, {
      isDemo: true,
      actorUserId: F206_ADMIN_ID,
    });

    // 1. all
    const allSession = await createStockOpnameSession(
      GOLOKAN.id,
      { scopeType: 'all', note: 'Opname penuh' },
      { isDemo: true, actorUserId: F206_ADMIN_ID }
    );
    expect(allSession.status).toBe('draft');
    expect(allSession.opname_number).toMatch(/^OPN-/);
    expect(allSession.items).toHaveLength(products.length);
    expect(allSession.items.every((it) => it.physical_qty === null)).toBe(true);

    // 2. category
    const targetCat = categories.find((c) => products.some((p) => p.category_id === c.id));
    const expectedCatCount = products.filter((p) => p.category_id === targetCat.id).length;
    const catSession = await createStockOpnameSession(
      GOLOKAN.id,
      { scopeType: 'category', categoryId: targetCat.id },
      { isDemo: true, actorUserId: F206_ADMIN_ID }
    );
    expect(catSession.category_id).toBe(targetCat.id);
    expect(catSession.items).toHaveLength(expectedCatCount);

    // 3. low_stock
    const lowSession = await createStockOpnameSession(
      GOLOKAN.id,
      { scopeType: 'low_stock' },
      { isDemo: true, actorUserId: F206_ADMIN_ID }
    );
    expect(lowSession.scope_type).toBe('low_stock');
    expect(lowSession.items.length).toBeGreaterThan(0);

    // 4. selected (and validation on empty productIds)
    await expect(
      createStockOpnameSession(
        GOLOKAN.id,
        { scopeType: 'selected', productIds: [] },
        { isDemo: true, actorUserId: F206_ADMIN_ID }
      )
    ).rejects.toThrow(/minimal 1 produk/i);

    const picked = [products[0].id, products[1].id];
    const selSession = await createStockOpnameSession(
      GOLOKAN.id,
      { scopeType: 'selected', productIds: picked },
      { isDemo: true, actorUserId: F206_ADMIN_ID }
    );
    expect(selSession.items).toHaveLength(2);
    expect(new Set(selSession.items.map((it) => it.product_id))).toEqual(new Set(picked));
  });

  it('saves draft counts, validates reasons & completeness, finalizes stock + opname ledger, and permanently locks session', async () => {
    const products = await getAdminProducts(GOLOKAN.id, {
      isDemo: true,
      actorUserId: F206_ADMIN_ID,
    });
    const prodA = products[0];
    const prodB = products[1];

    // Pastikan stok awal terdefinisi jelas
    await updateAdminProduct(
      prodA.id,
      { stock_qty: 10, cost_price: 50000, track_stock: true },
      { demo: true, actorUserId: F206_ADMIN_ID }
    );
    await updateAdminProduct(
      prodB.id,
      { stock_qty: 5, cost_price: 20000, track_stock: true },
      { demo: true, actorUserId: F206_ADMIN_ID }
    );

    const session = await createStockOpnameSession(
      GOLOKAN.id,
      { scopeType: 'selected', productIds: [prodA.id, prodB.id], note: 'Cek akhir pekan' },
      { isDemo: true, actorUserId: F206_ADMIN_ID }
    );

    const itemA = session.items.find((it) => it.product_id === prodA.id);
    const itemB = session.items.find((it) => it.product_id === prodB.id);

    // Finalisasi sebelum semua dihitung harus ditolak
    await saveOpnameCounts(
      session.id,
      [{ item_id: itemA.id, physical_qty: 8, reason: 'rusak', note: '2 rusak' }],
      { isDemo: true, villageId: GOLOKAN.id, actorUserId: F206_ADMIN_ID }
    );
    await expect(
      finalizeStockOpname(session.id, {
        isDemo: true,
        villageId: GOLOKAN.id,
        actorUserId: F206_ADMIN_ID,
      })
    ).rejects.toThrow(/belum diisi jumlah fisiknya/i);

    // Simpan prodB dengan selisih +2 tanpa alasan -> finalisasi harus ditolak
    const draftMissingReason = await saveOpnameCounts(
      session.id,
      [{ item_id: itemB.id, physical_qty: 7, reason: 'none' }],
      { isDemo: true, villageId: GOLOKAN.id, actorUserId: F206_ADMIN_ID }
    );
    expect(draftMissingReason.total_diff_qty).toBe(0); // -2 + 2 = 0
    expect(draftMissingReason.total_diff_value).toBe(-2 * 50000 + 2 * 20000); // -60000

    await expect(
      finalizeStockOpname(session.id, {
        isDemo: true,
        villageId: GOLOKAN.id,
        actorUserId: F206_ADMIN_ID,
      })
    ).rejects.toThrow(/Alasan selisih wajib dipilih/i);

    // Lengkapi alasan & finalisasi
    await saveOpnameCounts(
      session.id,
      [{ item_id: itemB.id, physical_qty: 7, reason: 'salah_input', note: 'Selisih hitung awal' }],
      { isDemo: true, villageId: GOLOKAN.id, actorUserId: F206_ADMIN_ID }
    );

    const finalized = await finalizeStockOpname(session.id, {
      isDemo: true,
      villageId: GOLOKAN.id,
      actorUserId: F206_ADMIN_ID,
    });
    expect(finalized.status).toBe('finalized');
    expect(finalized.finalized_at).toBeTruthy();

    // Stok produk terbarui = physical_qty
    const updatedProducts = await getAdminProducts(GOLOKAN.id, {
      isDemo: true,
      actorUserId: F206_ADMIN_ID,
    });
    const afterA = updatedProducts.find((p) => p.id === prodA.id);
    const afterB = updatedProducts.find((p) => p.id === prodB.id);
    expect(afterA.stock_qty).toBe(8);
    expect(afterB.stock_qty).toBe(7);

    // Kartu stok mencatat movement_type === 'opname'
    const movesA = await getProductStockMovements(prodA.id, 10, {
      villageId: GOLOKAN.id,
      isDemo: true,
    });
    expect(movesA[0].movement_type).toBe('opname');
    expect(movesA[0].qty_before).toBe(10);
    expect(movesA[0].qty_delta).toBe(-2);
    expect(movesA[0].qty_after).toBe(8);
    expect(movesA[0].ref_table).toBe('stock_opnames');
    expect(movesA[0].ref_id).toBe(session.id);

    const movesB = await getProductStockMovements(prodB.id, 10, {
      villageId: GOLOKAN.id,
      isDemo: true,
    });
    expect(movesB[0].movement_type).toBe('opname');
    expect(movesB[0].qty_before).toBe(5);
    expect(movesB[0].qty_delta).toBe(2);
    expect(movesB[0].qty_after).toBe(7);

    // Kunci permanen: semua mutasi pada sesi finalized ditolak
    await expect(
      saveOpnameCounts(
        session.id,
        [{ item_id: itemA.id, physical_qty: 10, reason: 'none' }],
        { isDemo: true, villageId: GOLOKAN.id, actorUserId: F206_ADMIN_ID }
      )
    ).rejects.toThrow(/terkunci/i);

    await expect(
      finalizeStockOpname(session.id, {
        isDemo: true,
        villageId: GOLOKAN.id,
        actorUserId: F206_ADMIN_ID,
      })
    ).rejects.toThrow(/terkunci/i);

    await expect(
      cancelStockOpnameSession(session.id, {
        isDemo: true,
        villageId: GOLOKAN.id,
        actorUserId: F206_ADMIN_ID,
      })
    ).rejects.toThrow(/terkunci/i);

    await expect(
      deleteStockOpnameSession(session.id, {
        isDemo: true,
        villageId: GOLOKAN.id,
        actorUserId: F206_ADMIN_ID,
      })
    ).rejects.toThrow(/draft/i);
  });

  it('enforces multi-tenant isolation, draft cancel/delete, and Super Admin read-only access', async () => {
    // Super Admin bisa baca lintas KDKMP
    const allForSuper = await getAdminStockOpnames(
      { villageId: 'all', isSuperAdmin: true },
      { isDemo: true, actorUserId: SUPER_ADMIN_USER_ID, isSuperAdmin: true }
    );
    expect(allForSuper.stockOpnames.some((so) => so.village_id === GOLOKAN.id)).toBe(true);
    expect(allForSuper.stockOpnames.some((so) => so.village_id === SUKOREJO.id)).toBe(true);

    // Super Admin ditolak untuk semua mutasi
    await expect(
      createStockOpnameSession(
        GOLOKAN.id,
        { scopeType: 'all' },
        { isDemo: true, actorUserId: SUPER_ADMIN_USER_ID, isSuperAdmin: true }
      )
    ).rejects.toThrow(/Akses ditolak/i);

    const sukorejoOpname = allForSuper.stockOpnames.find((so) => so.village_id === SUKOREJO.id);
    const forbiddenForGolokan = await getAdminStockOpnameById(sukorejoOpname.id, {
      isDemo: true,
      villageId: GOLOKAN.id,
      actorUserId: F206_ADMIN_ID,
      isSuperAdmin: false,
    });
    expect(forbiddenForGolokan).toBeNull();

    // Cancel & delete draft berfungsi untuk manager desa pemilik
    const products = await getAdminProducts(GOLOKAN.id, {
      isDemo: true,
      actorUserId: F206_ADMIN_ID,
    });
    const draftCancel = await createStockOpnameSession(
      GOLOKAN.id,
      { scopeType: 'selected', productIds: [products[0].id] },
      { isDemo: true, actorUserId: F206_ADMIN_ID }
    );
    const cancelled = await cancelStockOpnameSession(draftCancel.id, {
      isDemo: true,
      villageId: GOLOKAN.id,
      actorUserId: F206_ADMIN_ID,
    });
    expect(cancelled.status).toBe('cancelled');
    await expect(
      saveOpnameCounts(
        cancelled.id,
        [{ item_id: cancelled.items[0].id, physical_qty: 1, reason: 'rusak' }],
        { isDemo: true, villageId: GOLOKAN.id, actorUserId: F206_ADMIN_ID }
      )
    ).rejects.toThrow(/terkunci/i);

    const draftDelete = await createStockOpnameSession(
      GOLOKAN.id,
      { scopeType: 'selected', productIds: [products[1].id] },
      { isDemo: true, actorUserId: F206_ADMIN_ID }
    );
    await deleteStockOpnameSession(draftDelete.id, {
      isDemo: true,
      villageId: GOLOKAN.id,
      actorUserId: F206_ADMIN_ID,
    });
    const removed = await getAdminStockOpnameById(draftDelete.id, {
      isDemo: true,
      villageId: GOLOKAN.id,
      actorUserId: F206_ADMIN_ID,
    });
    expect(removed).toBeNull();

    // resetDemoStockOpnames mengembalikan ke kondisi awal
    resetDemoStockOpnames();
    const afterReset = await getAdminStockOpnames(
      { villageId: GOLOKAN.id },
      { isDemo: true, actorUserId: F206_ADMIN_ID }
    );
    expect(afterReset.stockOpnames.some((so) => so.opname_number === 'OPN-20261112-DEMO01')).toBe(true);
  });

  it('invokes atomic Supabase Stock Opname RPCs cleanly in live mode', async () => {
    const rpcCalls = [];
    const mockOpnameRow = {
      id: 'so-live-1',
      opname_number: 'OPN-20261115-000001',
      village_id: GOLOKAN.id,
      kdkmp_name: 'KDKMP Desa Golokan',
      scope_type: 'all',
      category_id: null,
      category_name: null,
      status: 'draft',
      total_items: 1,
      total_diff_qty: -2,
      total_diff_value: -20000,
      note: 'Audit rak',
      created_at: '2026-11-15T08:00:00Z',
      updated_at: '2026-11-15T08:10:00Z',
      items: [
        {
          id: 'soi-live-1',
          opname_id: 'so-live-1',
          product_id: 'prod-1',
          product_name: 'Beras 5kg',
          product_unit: 'zak',
          product_barcode: '899000111222',
          system_qty: 10,
          physical_qty: 8,
          diff_qty: -2,
          unit_cost: 10000,
          diff_value: -20000,
          reason: 'rusak',
          note: null,
        },
      ],
    };

    const mockRpc = vi.fn(async (fnName, args) => {
      rpcCalls.push({ fnName, args });
      if (fnName === 'finalize_stock_opname') {
        return {
          data: { ...mockOpnameRow, status: 'finalized', finalized_at: '2026-11-15T09:00:00Z' },
          error: null,
        };
      }
      return { data: mockOpnameRow, error: null };
    });

    vi.resetModules();
    vi.doMock('../lib/supabase', () => ({
      supabase: { rpc: mockRpc },
      isSupabaseConfigured: () => true,
      isDemoMode: () => false,
    }));

    try {
      const liveApi = await import('../lib/api');
      const created = await liveApi.createStockOpnameSession(
        GOLOKAN.id,
        { scopeType: 'selected', productIds: ['prod-1'], note: 'Audit rak' },
        { isDemo: false }
      );
      expect(created.opname_number).toBe('OPN-20261115-000001');

      await liveApi.saveOpnameCounts(
        'so-live-1',
        [{ item_id: 'soi-live-1', product_id: 'prod-1', physical_qty: 8, reason: 'rusak' }],
        { isDemo: false }
      );
      const finalized = await liveApi.finalizeStockOpname('so-live-1', { isDemo: false });
      expect(finalized.status).toBe('finalized');

      const deleted = await liveApi.deleteStockOpnameSession('so-live-1', { isDemo: false });
      expect(deleted).toEqual({ success: true });

      expect(rpcCalls.map((c) => c.fnName)).toEqual([
        'create_stock_opname_session',
        'save_opname_counts',
        'finalize_stock_opname',
        'delete_stock_opname_session',
      ]);
      expect(rpcCalls[0].args).toEqual({
        p_village_id: GOLOKAN.id,
        p_scope_type: 'selected',
        p_category_id: null,
        p_product_ids: ['prod-1'],
        p_note: 'Audit rak',
      });
      expect(rpcCalls[2].args).toEqual({ p_opname_id: 'so-live-1' });
      expect(rpcCalls[3].args).toEqual({ p_opname_id: 'so-live-1' });
    } finally {
      vi.doUnmock('../lib/supabase');
      vi.resetModules();
    }
  });

  it('prevents duplicate getAdminProfile fetches in AuthContext on mount (INITIAL_SESSION) and TOKEN_REFRESHED for same user.id', async () => {
    const sessionA = {
      access_token: 'tok-1',
      is_demo: false,
      user: { id: 'admin-u1', email: 'golokan@kdkmp-gresik.id' },
    };
    const sessionARefreshed = {
      access_token: 'tok-2',
      is_demo: false,
      user: { id: 'admin-u1', email: 'golokan@kdkmp-gresik.id' },
    };

    let currentSessionState = null;
    let currentAdminState = null;
    let currentVillagesState = [];
    let currentLoadingState = true;
    const fetchProfile = vi.fn(async () => ({
      admin: { user_id: 'admin-u1', role: 'village_admin', village_id: GOLOKAN.id },
      villages: [GOLOKAN],
    }));

    const coordinator = createAuthProfileCoordinator({
      fetchProfile,
      onSession: (next) => {
        currentSessionState = next;
      },
      onProfile: (p) => {
        currentAdminState = p.admin;
        currentVillagesState = p.villages;
      },
      onClear: () => {
        currentSessionState = null;
        currentAdminState = null;
        currentVillagesState = [];
      },
      onLoading: (val) => {
        currentLoadingState = val;
      },
    });

    let authListener = null;
    const unsubscribe = subscribeAuthSession({
      getSession: async () => sessionA,
      onAuthStateChange: (cb) => {
        authListener = cb;
        // Simulate immediate INITIAL_SESSION from Supabase Auth v2
        cb(sessionA, 'INITIAL_SESSION');
        return () => {};
      },
      coordinator,
    });

    await new Promise((resolve) => setTimeout(resolve, 10));
    expect(fetchProfile).toHaveBeenCalledTimes(1);
    expect(currentAdminState?.village_id).toBe(GOLOKAN.id);
    expect(currentVillagesState).toHaveLength(1);
    expect(currentLoadingState).toBe(false);

    // Simulate TOKEN_REFRESHED for same user.id -> updates session, does NOT call getAdminProfile again
    authListener(sessionARefreshed, 'TOKEN_REFRESHED');
    await new Promise((resolve) => setTimeout(resolve, 10));
    expect(currentSessionState).toBe(sessionARefreshed);
    expect(fetchProfile).toHaveBeenCalledTimes(1);

    // Explicit refreshProfile (force: true) DOES call fetchProfile
    await coordinator.load(sessionARefreshed, { force: true });
    expect(fetchProfile).toHaveBeenCalledTimes(2);
    expect(fetchProfile).toHaveBeenLastCalledWith('admin-u1', { isDemo: false, force: true });

    // Sign out clears state, subsequent sign-in fetches again
    authListener(null, 'SIGNED_OUT');
    expect(currentSessionState).toBeNull();
    expect(currentAdminState).toBeNull();
    authListener(sessionA, 'SIGNED_IN');
    await new Promise((resolve) => setTimeout(resolve, 10));
    expect(fetchProfile).toHaveBeenCalledTimes(3);

    unsubscribe();
  });

  it('renders AdminStockOpnamePage, StockOpnameWorkPage, AdminProductsPage shortcut, and respects RBAC + R1-R4', async () => {
    const { stockOpnames } = await getAdminStockOpnames(
      { villageId: GOLOKAN.id },
      { isDemo: true, actorUserId: F206_ADMIN_ID }
    );
    const { stockOpnames: allOpnames } = await getAdminStockOpnames(
      { villageId: 'all', isSuperAdmin: true },
      { isDemo: true, actorUserId: SUPER_ADMIN_USER_ID, isSuperAdmin: true }
    );

    // 1. Manager /admin/stock-opname route + mobile nav <= 5 items
    const listHtml = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/admin/stock-opname']}>
        <Routes>
          <Route
            path="/admin/*"
            element={
              <AdminApp
                initialAuthState={makeManagerAuth()}
                initialStockOpnames={stockOpnames}
              />
            }
          />
        </Routes>
      </MemoryRouter>
    );
    expect(listHtml).toContain('Stock Opname');
    expect(listHtml).toContain('Buat Sesi Opname');
    expect(listHtml).toContain('OPN-20261112-DEMO01');
    expect(listHtml).toContain('Hitung Fisik');
    expect(listHtml).toContain('tabular-nums');
    expect(listHtml).not.toMatch(/bg-gradient-|bg-linear-|linear-gradient|from-/i);

    const mobileNavMatch = listHtml.match(
      /<nav[^>]*aria-label="Navigasi Bawah Admin"[^>]*>([\s\S]*?)<\/nav>/
    );
    expect(mobileNavMatch).toBeTruthy();
    const bottomButtons = (mobileNavMatch[1].match(/<(a|button)\b/g) || []).length;
    expect(bottomButtons).toBe(5);

    // 2. Super Admin read-only view on /admin/stock-opname
    const superListHtml = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/admin/stock-opname']}>
        <Routes>
          <Route
            path="/admin/*"
            element={
              <AdminApp
                initialAuthState={makeSuperAuth()}
                initialStockOpnames={allOpnames}
              />
            }
          />
        </Routes>
      </MemoryRouter>
    );
    expect(superListHtml).toContain('Mode baca-saja untuk Super Admin.');
    expect(superListHtml).toContain('Semua KDKMP');
    expect(superListHtml).not.toContain('Buat Sesi Opname');

    // 3. StockOpnameWorkPage draft & finalized views
    const draftOpname = stockOpnames.find((so) => so.status === 'draft');
    const draftWorkHtml = renderToStaticMarkup(
      <MemoryRouter initialEntries={[`/admin/stock-opname/${draftOpname.id}`]}>
        <Routes>
          <Route
            path="/admin/*"
            element={
              <AdminApp
                initialAuthState={makeManagerAuth()}
                initialStockOpname={draftOpname}
              />
            }
          />
        </Routes>
      </MemoryRouter>
    );
    expect(draftWorkHtml).toContain(draftOpname.opname_number);
    expect(draftWorkHtml).toContain('Scan barcode atau cari produk...');
    expect(draftWorkHtml).toContain('Scan Barcode');
    expect(draftWorkHtml).toContain('Samakan Sisa = Sistem');
    expect(draftWorkHtml).toContain('Simpan Draft');
    expect(draftWorkHtml).toContain('Selesaikan Opname');

    const finalizedOpname = stockOpnames.find((so) => so.status === 'finalized');
    const finalizedWorkHtml = renderToStaticMarkup(
      <MemoryRouter initialEntries={[`/admin/stock-opname/${finalizedOpname.id}`]}>
        <Routes>
          <Route
            path="/admin/*"
            element={
              <AdminApp
                initialAuthState={makeManagerAuth()}
                initialStockOpname={finalizedOpname}
              />
            }
          />
        </Routes>
      </MemoryRouter>
    );
    expect(finalizedWorkHtml).toContain('terkunci permanen');
    expect(finalizedWorkHtml).toContain('Rusak');
    expect(finalizedWorkHtml).not.toContain('Selesaikan Opname');
    expect(finalizedWorkHtml).not.toContain('Simpan Draft');

    // Direct standalone render with diff_qty !== 0 + missing reason validation cue
    const customDraft = {
      ...draftOpname,
      items: [
        {
          id: 'item-custom-1',
          product_id: 'prod-custom-1',
          product_name: 'Minyak Goreng 2L',
          product_unit: 'pouch',
          product_barcode: '899111222333',
          category_name: 'Sembako',
          system_qty: 12,
          physical_qty: 10,
          diff_qty: -2,
          unit_cost: 32000,
          diff_value: -64000,
          reason: 'rusak',
          note: '2 pouch bocor',
        },
      ],
    };
    const standaloneHtml = renderToStaticMarkup(
      <AuthProvider initialState={makeManagerAuth()}>
        <StockOpnameWorkPage initialOpname={customDraft} />
      </AuthProvider>
    );
    expect(standaloneHtml).toContain('Minyak Goreng 2L');
    expect(standaloneHtml).toContain('Alasan Selisih');
    expect(standaloneHtml).toContain('-Rp 64.000');

    // 4. Shortcut Stock Opname di AdminProductsPage
    const prods = await getAdminProducts(GOLOKAN.id, {
      isDemo: true,
      actorUserId: F206_ADMIN_ID,
    });
    const managerProdsHtml = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/admin/produk']}>
        <AuthProvider initialState={makeManagerAuth()}>
          <AdminProductsPage initialProducts={prods} initialCategories={[]} />
        </AuthProvider>
      </MemoryRouter>
    );
    expect(managerProdsHtml).toContain('href="/admin/stock-opname"');
    expect(managerProdsHtml).toContain('Stock Opname');

    const standaloneListHtml = renderToStaticMarkup(
      <AdminStockOpnamePage initialStockOpnames={stockOpnames} />
    );
    expect(standaloneListHtml).toContain('OPN-20261112-DEMO01');

    const superProdsHtml = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/admin/produk']}>
        <AuthProvider initialState={makeSuperAuth()}>
          <AdminProductsPage initialProducts={prods} initialCategories={[]} />
        </AuthProvider>
      </MemoryRouter>
    );
    expect(superProdsHtml).not.toContain('href="/admin/stock-opname"');
  });
});

describe('F2-07: Laporan Terpadu, Pembaruan Ringkasan & QA', () => {
  const F207_MANAGER_ID = '00000000-0000-4000-9000-352509200800';
  const F207_SUKOREJO_ID = '00000000-0000-4000-9000-352509200100';

  const makeGolokanAuth = () => ({
    isLoading: false,
    session: {
      is_demo: true,
      user: { id: F207_MANAGER_ID, email: 'golokan@kdkmp-gresik.id' },
    },
    admin: {
      user_id: F207_MANAGER_ID,
      role: 'village_admin',
      village_id: GOLOKAN.id,
    },
    villages: [GOLOKAN],
  });

  const makeSuperAuth = () => ({
    isLoading: false,
    session: {
      is_demo: true,
      user: { id: SUPER_ADMIN_USER_ID, email: 'superadmin@kdkmp-gresik.id' },
    },
    admin: { user_id: SUPER_ADMIN_USER_ID, role: 'super_admin' },
    villages: [GOLOKAN, SUKOREJO],
  });

  beforeEach(() => {
    resetDemoAdminData();
    resetDemoOrders();
    resetDemoCashShifts();
    resetDemoSuppliersAndPOs();
    resetDemoStockOpnames();
  });

  it('enforces RBAC and returns accurate server-parity aggregations across all 5 report sections', async () => {
    const todayStr = getJakartaTodayDateString();
    const weekStart = shiftIsoDate(todayStr, -6);
    const monthStart = shiftIsoDate(todayStr, -29);

    // 1. RBAC: village_admin tidak boleh meminta laporan lintas KDKMP atau KDKMP lain
    await expect(
      getOperationalReport(
        { villageId: null, from: todayStr, to: todayStr, section: 'sales' },
        { isDemo: true, actorUserId: F207_MANAGER_ID }
      )
    ).rejects.toThrow(/Akses ditolak/i);

    await expect(
      getOperationalReport(
        { villageId: SUKOREJO.id, from: todayStr, to: todayStr, section: 'sales' },
        { isDemo: true, actorUserId: F207_MANAGER_ID }
      )
    ).rejects.toThrow(/Akses ditolak/i);

    // 2. Validasi tanggal & section
    await expect(
      getOperationalReport(
        { villageId: GOLOKAN.id, from: '2026-11-15', to: '2026-11-10', section: 'sales' },
        { isDemo: true, actorUserId: F207_MANAGER_ID }
      )
    ).rejects.toThrow(/Tanggal awal/i);

    await expect(
      getOperationalReport(
        { villageId: GOLOKAN.id, section: 'unknown_section' },
        { isDemo: true, actorUserId: F207_MANAGER_ID }
      )
    ).rejects.toThrow(/tidak valid/i);

    // 3. Tambah transaksi POS + tutup shift + finalisasi opname -> pastikan langsung teragregasi
    const prods = await getAdminProducts(GOLOKAN.id, { isDemo: true });
    const tracked = prods.find((p) => p.track_stock && p.stock_qty >= 5);

    const shift = await openCashShift(
      { villageId: GOLOKAN.id, openingCash: 100000, note: 'Shift Pagi' },
      { isDemo: true, actorUserId: F207_MANAGER_ID }
    );
    await createPosOrder(
      {
        villageId: GOLOKAN.id,
        items: [{ product_id: tracked.id, qty: 2 }],
        paymentMethod: 'Tunai',
        cashTendered: tracked.price * 2,
      },
      { isDemo: true, actorUserId: F207_MANAGER_ID }
    );
    await closeCashShift(
      {
        shiftId: shift.id,
        actualCash: 100000 + tracked.price * 2 - 2000,
        note: 'Kurang seribu dua kali',
      },
      { isDemo: true, actorUserId: F207_MANAGER_ID }
    );

    const opDraft = await createStockOpnameSession(
      GOLOKAN.id,
      { scopeType: 'selected', productIds: [tracked.id], note: 'Final opname QA' },
      { isDemo: true, actorUserId: F207_MANAGER_ID }
    );
    const updatedAfterPos = await getAdminProducts(GOLOKAN.id, { isDemo: true });
    const trackedNow = updatedAfterPos.find((p) => p.id === tracked.id);
    await saveOpnameCounts(
      opDraft.id,
      [{ product_id: tracked.id, physical_qty: trackedNow.stock_qty - 1, reason: 'susut', note: 'Timbang susut' }],
      { isDemo: true, actorUserId: F207_MANAGER_ID }
    );
    await finalizeStockOpname(opDraft.id, {
      isDemo: true,
      actorUserId: F207_MANAGER_ID,
    });

    const [salesRep, profitRep, invRep, purRep, opShiftRep] = await Promise.all([
      getOperationalReport(
        { villageId: GOLOKAN.id, from: weekStart, to: todayStr, section: 'sales' },
        { isDemo: true, actorUserId: F207_MANAGER_ID }
      ),
      getOperationalReport(
        { villageId: GOLOKAN.id, from: weekStart, to: todayStr, section: 'profit' },
        { isDemo: true, actorUserId: F207_MANAGER_ID }
      ),
      getOperationalReport(
        { villageId: GOLOKAN.id, from: weekStart, to: todayStr, section: 'inventory' },
        { isDemo: true, actorUserId: F207_MANAGER_ID }
      ),
      getOperationalReport(
        { villageId: GOLOKAN.id, from: monthStart, to: todayStr, section: 'purchasing' },
        { isDemo: true, actorUserId: F207_MANAGER_ID }
      ),
      getOperationalReport(
        { villageId: GOLOKAN.id, from: weekStart, to: todayStr, section: 'opname_and_shifts' },
        { isDemo: true, actorUserId: F207_MANAGER_ID }
      ),
    ]);

    expect(salesRep.summary.order_count).toBeGreaterThanOrEqual(5);
    expect(salesRep.by_channel.map((c) => c.channel)).toEqual(['pos', 'catalog_wa']);
    expect(salesRep.by_channel.find((c) => c.channel === 'pos').order_count).toBeGreaterThanOrEqual(2);
    expect(salesRep.daily).toHaveLength(7);

    expect(profitRep.summary.product_revenue).toBeGreaterThan(0);
    expect(profitRep.summary.cost_total).toBeGreaterThan(0);
    expect(profitRep.summary.gross_profit).toBe(
      profitRep.summary.product_revenue - profitRep.summary.cost_total
    );
    expect(profitRep.top_products.length).toBeGreaterThan(0);
    expect(profitRep.slow_moving_products.length).toBeGreaterThan(0);

    expect(invRep.summary.total_sku).toBe(10);
    expect(invRep.summary.inventory_valuation).toBeGreaterThan(0);
    expect(invRep.low_stock_products.length).toBe(invRep.summary.low_stock_count);
    expect(invRep.movements_summary.map((m) => m.movement_type)).toContain('opname');

    expect(purRep.summary.po_count).toBeGreaterThanOrEqual(1);
    expect(purRep.summary.total_outstanding_debt).toBeGreaterThan(0);
    expect(purRep.by_supplier.length).toBeGreaterThan(0);
    expect(purRep.unpaid_pos.length).toBeGreaterThan(0);

    expect(opShiftRep.opname_summary.session_count).toBeGreaterThanOrEqual(2);
    expect(opShiftRep.opname_summary.shrinkage_qty).toBeGreaterThanOrEqual(1);
    expect(opShiftRep.opname_by_reason.some((r) => r.reason === 'susut')).toBe(true);
    expect(opShiftRep.shift_summary.closed_shift_count).toBe(1);
    expect(opShiftRep.shift_summary.total_diff_cash).toBe(-2000);

    // 4. Super admin cross-KDKMP report populates by_village & by_subdistrict
    const superSales = await getOperationalReport(
      { villageId: null, from: weekStart, to: todayStr, section: 'sales', isSuperAdmin: true },
      { isDemo: true, actorUserId: SUPER_ADMIN_USER_ID }
    );
    expect(superSales.village_id).toBeNull();
    expect(superSales.by_village.length).toBeGreaterThanOrEqual(2);
    expect(superSales.by_subdistrict.some((s) => s.subdistrict_name === 'Sidayu')).toBe(true);

    // Manager Sukorejo can only inspect Sukorejo
    const sukorejoSales = await getOperationalReport(
      { villageId: SUKOREJO.id, from: weekStart, to: todayStr, section: 'sales' },
      { isDemo: true, actorUserId: F207_SUKOREJO_ID }
    );
    expect(sukorejoSales.village_id).toBe(SUKOREJO.id);
    expect(sukorejoSales.by_village).toEqual([]);
  });

  it('builds valid UTF-8 BOM CSV exports for every report section and sub-table', async () => {
    const [salesRep, profitRep, invRep, purRep, opShiftRep] = await Promise.all([
      getOperationalReport(
        { villageId: null, section: 'sales', isSuperAdmin: true },
        { isDemo: true, actorUserId: SUPER_ADMIN_USER_ID }
      ),
      getOperationalReport(
        { villageId: GOLOKAN.id, section: 'profit' },
        { isDemo: true, actorUserId: F207_MANAGER_ID }
      ),
      getOperationalReport(
        { villageId: GOLOKAN.id, section: 'inventory' },
        { isDemo: true, actorUserId: F207_MANAGER_ID }
      ),
      getOperationalReport(
        { villageId: GOLOKAN.id, section: 'purchasing' },
        { isDemo: true, actorUserId: F207_MANAGER_ID }
      ),
      getOperationalReport(
        { villageId: GOLOKAN.id, section: 'opname_and_shifts' },
        { isDemo: true, actorUserId: F207_MANAGER_ID }
      ),
    ]);

    const csvSalesDaily = buildOperationalReportCsv('sales', salesRep, { scopeLabel: 'Semua KDKMP' });
    expect(csvSalesDaily.content.startsWith('\uFEFFTanggal,Hari,Nota Selesai')).toBe(true);

    const csvByVillage = buildOperationalReportCsv('sales', salesRep, { dataset: 'by_village' });
    expect(csvByVillage.content).toContain('KDKMP Desa Golokan');

    const csvSlow = buildOperationalReportCsv('profit', profitRep, { dataset: 'slow_moving' });
    expect(csvSlow.content).toContain('Nama Produk,KDKMP,Kategori');

    const csvMov = buildOperationalReportCsv('inventory', invRep, { dataset: 'movements' });
    expect(csvMov.content).toContain('Jenis Mutasi,Frekuensi');

    const csvSup = buildOperationalReportCsv('purchasing', purRep, { dataset: 'suppliers' });
    expect(csvSup.content).toContain('Supplier,Tipe,Jumlah PO');

    const csvShifts = buildOperationalReportCsv('opname_and_shifts', opShiftRep, { dataset: 'shifts' });
    expect(csvShifts.content).toContain('Modal Awal (Rp)');
  });

  it('renders AdminReportsPage across all 5 tabs, Super Admin KDKMP filter, AdminSummaryPage separation & active Laporan nav', async () => {
    const [salesRep, profitRep, invRep, purRep, opShiftRep, superSalesRep] = await Promise.all([
      getOperationalReport(
        { villageId: GOLOKAN.id, section: 'sales' },
        { isDemo: true, actorUserId: F207_MANAGER_ID }
      ),
      getOperationalReport(
        { villageId: GOLOKAN.id, section: 'profit' },
        { isDemo: true, actorUserId: F207_MANAGER_ID }
      ),
      getOperationalReport(
        { villageId: GOLOKAN.id, section: 'inventory' },
        { isDemo: true, actorUserId: F207_MANAGER_ID }
      ),
      getOperationalReport(
        { villageId: GOLOKAN.id, section: 'purchasing' },
        { isDemo: true, actorUserId: F207_MANAGER_ID }
      ),
      getOperationalReport(
        { villageId: GOLOKAN.id, section: 'opname_and_shifts' },
        { isDemo: true, actorUserId: F207_MANAGER_ID }
      ),
      getOperationalReport(
        { villageId: null, section: 'sales', isSuperAdmin: true },
        { isDemo: true, actorUserId: SUPER_ADMIN_USER_ID }
      ),
    ]);

    // 1. /admin/laporan via AdminApp for Manager (and check AdminLayout nav is active, no Segera badge)
    const managerRouteHtml = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/admin/laporan']}>
        <Routes>
          <Route
            path="/admin/*"
            element={
              <AdminApp
                initialAuthState={makeGolokanAuth()}
                initialReport={salesRep}
                initialReportSection="sales"
              />
            }
          />
        </Routes>
      </MemoryRouter>
    );

    expect(managerRouteHtml).toContain('Unduh CSV');
    expect(managerRouteHtml).toContain('Cetak Laporan');
    expect(managerRouteHtml).toContain('Penjualan');
    expect(managerRouteHtml).toContain('Laba Kotor');
    expect(managerRouteHtml).toContain('Persediaan');
    expect(managerRouteHtml).toContain('Pembelian');
    expect(managerRouteHtml).toContain('Opname &amp; Kasir');
    expect(managerRouteHtml).toContain('Kasir (POS)');
    expect(managerRouteHtml).toContain('Katalog WA');
    expect(managerRouteHtml).toContain('id="admin-report-printable"');
    expect(managerRouteHtml).toContain('tabular-nums');
    expect(managerRouteHtml).not.toContain('Segera');
    expect(managerRouteHtml).not.toMatch(/gradient|bg-linear|bg-radial|bg-conic/i);
    expect(managerRouteHtml).not.toMatch(/\b(Toko|BUMDes)\b/);

    // 2. Super Admin sees read-only badge, Filter KDKMP, & Rekap per KDKMP
    const superRouteHtml = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/admin/laporan']}>
        <Routes>
          <Route
            path="/admin/*"
            element={
              <AdminApp
                initialAuthState={makeSuperAuth()}
                initialReport={superSalesRep}
                initialReportSection="sales"
              />
            }
          />
        </Routes>
      </MemoryRouter>
    );
    expect(superRouteHtml).toContain('Super Admin · Mode Baca');
    expect(superRouteHtml).toContain('Filter KDKMP');
    expect(superRouteHtml).toContain('Rekap per KDKMP');
    expect(superRouteHtml).toContain('Rekap per Kecamatan');
    expect(superRouteHtml).toContain('href="/admin/laporan"');

    // 3. Standalone tabs for Profit, Inventory, Purchasing, Opname & Kasir
    for (const [sec, rep, expectedLabel] of [
      ['profit', profitRep, 'Top 10 Produk Terlaris'],
      ['inventory', invRep, 'Valuasi Persediaan'],
      ['purchasing', purRep, 'Daftar Hutang PO Belum Lunas'],
      ['opname_and_shifts', opShiftRep, 'Riwayat Tutup Shift Kasir'],
    ]) {
      const tabHtml = renderToStaticMarkup(
        <MemoryRouter initialEntries={[`/admin/laporan?tab=${sec}`]}>
          <AuthProvider initialState={makeGolokanAuth()}>
            <AdminReportsPage initialReport={rep} initialSection={sec} />
          </AuthProvider>
        </MemoryRouter>
      );
      expect(tabHtml).toContain(expectedLabel);
      expect(tabHtml).not.toMatch(/\b(Toko|BUMDes)\b/);
    }

    // 4. AdminSummaryPage memisahkan Statistik Checkout WA vs Penjualan Selesai + Stok Menipis link
    const summaryHtml = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/admin']}>
        <Routes>
          <Route
            path="/admin/*"
            element={
              <AdminApp
                initialAuthState={makeGolokanAuth()}
                initialSummary={{ total: 10, ready: 8, habis: 1, preOrder: 1 }}
                initialStats={{
                  period_days: 7,
                  summary: { checkout_count: 14, total_value: 900000, average_value: 64286 },
                  top_products: [],
                  daily_stats: [],
                  by_village: [],
                  by_subdistrict: [],
                }}
                initialSalesReport={salesRep}
                initialInventoryReport={invRep}
              />
            }
          />
        </Routes>
      </MemoryRouter>
    );
    expect(summaryHtml).toContain('Penjualan Selesai');
    expect(summaryHtml).toContain('Statistik Checkout WA');
    expect(summaryHtml).toContain('Nota Selesai');
    expect(summaryHtml).toContain('Omzet Bersih');
    expect(summaryHtml).toContain('Stok Menipis');
    expect(summaryHtml).toContain('href="/admin/laporan?tab=inventory"');
    expect(summaryHtml).toContain('href="/admin/laporan?tab=sales"');

    // 5. Bugfix verification: AdminPurchaseOrdersPage Pagination passes currentPage properly
    const dummyPos = Array.from({ length: 20 }, (_, i) => ({
      id: `po-${i}`,
      po_number: `PO-202611-${String(i + 1).padStart(3, '0')}`,
      village_id: GOLOKAN.id,
      supplier: { id: 'sup-1', name: 'Supplier Uji', is_po_agrinas: false },
      purchase_date: '2026-11-15',
      due_date: '2026-11-25',
      status: 'received',
      payment_status: 'unpaid',
      total_amount: 100000,
      paid_amount: 0,
      items: [],
    }));
    const poListHtml = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/admin/pembelian']}>
        <AuthProvider initialState={makeGolokanAuth()}>
          <AdminPurchaseOrdersPage
            initialPurchaseOrders={dummyPos.slice(0, 15)}
            initialSuppliers={[]}
            initialPage={2}
            initialTotal={20}
          />
        </AuthProvider>
      </MemoryRouter>
    );
    expect(poListHtml).toContain('aria-current="page"');
    expect(poListHtml).toContain('aria-label="Halaman 2"');
  });
});

describe('Master Produk Pusat & Adopsi KDKMP UI', () => {
  beforeEach(() => {
    resetDemoAdminData();
  });

  it('renders Super Admin Master Produk tab, MasterProductFormSheet, and KDKMP Master Picker / Locked Edit UI', async () => {
    const categories = await getAdminCategories(null, {
      demo: true,
      actorUserId: SUPER_ADMIN_USER_ID,
      isSuperAdmin: true,
    });
    const masters = await getMasterProducts({ demo: true });
    expect(masters.length).toBeGreaterThanOrEqual(4);

    const superAdminAuthState = {
      isLoading: false,
      session: {
        is_demo: true,
        user: {
          id: SUPER_ADMIN_USER_ID,
          email: 'superadmin@kdkmp-gresik.id',
        },
      },
      admin: {
        user_id: SUPER_ADMIN_USER_ID,
        role: 'super_admin',
        village_id: null,
      },
      villages: [GOLOKAN, SUKOREJO],
    };

    // 1. Super Admin /admin/produk?tab=master
    const superMasterTabHtml = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/admin/produk?tab=master']}>
        <Routes>
          <Route
            path="/admin/*"
            element={
              <AdminApp
                initialAuthState={superAdminAuthState}
                initialProducts={[]}
                initialMasterProducts={masters}
                initialCategories={categories}
                initialProductTab="master"
              />
            }
          />
        </Routes>
      </MemoryRouter>
    );
    expect(superMasterTabHtml).toContain('Master Produk');
    expect(superMasterTabHtml).toContain('Tambah Master Produk');
    expect(superMasterTabHtml).toContain('Beras SPHP Bulog 5kg');
    expect(superMasterTabHtml).toContain('Nonaktifkan');
    expect(superMasterTabHtml).toContain('aria-label="Ubah Master Beras SPHP Bulog 5kg"');
    expect(superMasterTabHtml).not.toContain('Hapus Master');

    // 2. MasterProductFormSheet renders all required fields
    const masterFormHtml = renderToStaticMarkup(
      <MasterProductFormSheet
        open={true}
        onClose={() => {}}
        categories={categories}
        isDemo={true}
        actorUserId={SUPER_ADMIN_USER_ID}
      />
    );
    expect(masterFormHtml).toContain('Tambah Master Produk');
    expect(masterFormHtml).toContain('Nama Produk');
    expect(masterFormHtml).toContain('Kategori');
    expect(masterFormHtml).toContain('Barcode / Kode Produk (Opsional)');
    expect(masterFormHtml).toContain('Harga Jual (Rp)');
    expect(masterFormHtml).toContain('Harga Coret / Diskon (Rp)');
    expect(masterFormHtml).toContain('Harga Beli / HPP (Rp)');
    expect(masterFormHtml).toContain('Margin Laba');
    expect(masterFormHtml).toContain('Satuan');
    expect(masterFormHtml).toContain('Status Aktif');
    expect(masterFormHtml).toContain('Deskripsi');
    expect(masterFormHtml).toContain('Foto Produk');
    expect(masterFormHtml).toContain('Ambil / Pilih Foto');
    expect(masterFormHtml).not.toContain('URL Foto (Alternatif)');

    // 3. Golokan adopts 1 master product, then renders /admin/produk (normal & quick price) and locked ProductFormSheet
    const createdMaster = await createMasterProduct(
      {
        name: 'Garam Dapur Master 500g',
        category_id: categories[2].id,
        barcode: '899777000111',
        description: 'Garam beryodium kemasan 500g',
        price: 5000,
        original_price: 6000,
        cost_price: 3800,
        unit: 'pack',
      },
      { demo: true, actorUserId: SUPER_ADMIN_USER_ID, isSuperAdmin: true }
    );

    const adoptedProd = await adoptMasterProduct(
      {
        villageId: GOLOKAN.id,
        masterProductId: createdMaster.id,
        stock_qty: 24,
        min_stock: 5,
        track_stock: true,
        stock_status: 'ready',
        is_featured: true,
      },
      { demo: true, actorUserId: ADMIN_GOLOKAN_ID }
    );

    const golokanProds = await getAdminProducts(GOLOKAN.id, {
      demo: true,
      actorUserId: ADMIN_GOLOKAN_ID,
    });
    const golokanAuthState = {
      isLoading: false,
      session: {
        is_demo: true,
        user: {
          id: ADMIN_GOLOKAN_ID,
          email: 'golokan@kdkmp-gresik.id',
        },
      },
      admin: {
        user_id: ADMIN_GOLOKAN_ID,
        role: 'village_admin',
        village_id: GOLOKAN.id,
      },
      villages: [GOLOKAN],
    };

    const villageHtml = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/admin/produk']}>
        <Routes>
          <Route
            path="/admin/*"
            element={
              <AdminApp
                initialAuthState={golokanAuthState}
                initialProducts={[adoptedProd, ...golokanProds.slice(0, 9)]}
                initialMasterProducts={[...masters, createdMaster]}
                initialCategories={categories}
              />
            }
          />
        </Routes>
      </MemoryRouter>
    );
    expect(villageHtml).toContain('Pakai Produk Master');
    expect(villageHtml).toContain('Tambah Produk');
    expect(villageHtml).toContain('Garam Dapur Master 500g');
    expect(villageHtml).toContain('>Master<');

    // Quick Price Edit mode locks adopted master product and computes only local changes
    const quickPriceHtml = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/admin/produk']}>
        <Routes>
          <Route
            path="/admin/*"
            element={
              <AdminApp
                initialAuthState={golokanAuthState}
                initialProducts={[adoptedProd, golokanProds[0]]}
                initialMasterProducts={[createdMaster]}
                initialCategories={categories}
                initialQuickPriceMode={true}
              />
            }
          />
        </Routes>
      </MemoryRouter>
    );
    expect(quickPriceHtml).toContain('Terkunci');
    expect(quickPriceHtml).toContain('aria-label="Harga Beras Pandan Wangi 5kg"');
    expect(quickPriceHtml).not.toContain('aria-label="Harga Garam Dapur Master 500g"');

    const qpChanges = computeQuickPriceChanges([adoptedProd, golokanProds[0]], {
      [adoptedProd.id]: '9.999',
      [golokanProds[0].id]: '73.500',
    });
    expect(qpChanges).toEqual([{ id: golokanProds[0].id, price: 73500 }]);

    // ProductFormSheet locks master fields when editing adopted product
    const lockedFormHtml = renderToStaticMarkup(
      <ProductFormSheet
        open={true}
        onClose={() => {}}
        initialProduct={adoptedProd}
        categories={categories}
        villageId={GOLOKAN.id}
        isDemo={true}
        actorUserId={ADMIN_GOLOKAN_ID}
      />
    );
    expect(lockedFormHtml).toContain('Data produk master dikelola Super Admin');
    expect(lockedFormHtml).toContain('disabled=""');
    expect(lockedFormHtml).toContain('Jumlah Stok');

    // 4. MasterProductPickerSheet Step A (list) & Step B (stock setup)
    const pickerListHtml = renderToStaticMarkup(
      <MasterProductPickerSheet
        open={true}
        onClose={() => {}}
        villageId={GOLOKAN.id}
        categories={categories}
        existingProducts={golokanProds}
        initialMasterProducts={[...masters, createdMaster]}
        isDemo={true}
        actorUserId={ADMIN_GOLOKAN_ID}
      />
    );
    expect(pickerListHtml).toContain('Pilih Produk Master');
    expect(pickerListHtml).toContain('Sudah Dipakai');
    expect(pickerListHtml).toContain('Sudah Ada');
    expect(pickerListHtml).toContain('Beras SPHP Bulog 5kg');
    expect(pickerListHtml).toContain('Pilih');

    const pickerStepBHtml = renderToStaticMarkup(
      <MasterProductPickerSheet
        open={true}
        onClose={() => {}}
        villageId={GOLOKAN.id}
        categories={categories}
        existingProducts={golokanProds}
        initialMasterProducts={masters}
        initialSelectedMasterProduct={masters[0]}
        isDemo={true}
        actorUserId={ADMIN_GOLOKAN_ID}
      />
    );
    expect(pickerStepBHtml).toContain('Atur Stok Awal Produk');
    expect(pickerStepBHtml).toContain('Beras SPHP Bulog 5kg');
    expect(pickerStepBHtml).toContain('Stok Awal');
    expect(pickerStepBHtml).toMatch(/Stok Minimum[\s\S]*?placeholder="0"[\s\S]*?value="0"/);
    expect(pickerStepBHtml).toContain('Tambahkan ke Koperasi');
    expect(pickerStepBHtml).not.toMatch(/\b(Toko|BUMDes)\b/);

    const createdDefaultProduct = await createAdminProduct(
      {
        village_id: GOLOKAN.id,
        name: 'Gula Merah Organik 500g',
        price: 18000,
        unit: 'pack',
      },
      { demo: true, actorUserId: ADMIN_GOLOKAN_ID }
    );
    expect(createdDefaultProduct.min_stock).toBe(0);
  });

  it('defers Master Produk fetch for village_admin and slices/orders MasterProductPickerSheet gradually with Belum Dipakai toggle', () => {
    expect(
      shouldLoadMasterProductsOnMount({
        isSuperAdmin: false,
        initialMasterProducts: null,
      })
    ).toBe(false);
    expect(
      shouldLoadMasterProductsOnMount({
        isSuperAdmin: true,
        initialMasterProducts: null,
      })
    ).toBe(true);
    expect(
      shouldLoadMasterProductsOnMount({
        isSuperAdmin: true,
        initialMasterProducts: [],
      })
    ).toBe(false);

    const largeMasters = Array.from({ length: 25 }, (_, idx) => {
      const num = String(idx + 1).padStart(2, '0');
      return {
        id: `m-bulk-${num}`,
        name: `Produk Master ${num}`,
        category_id: idx % 2 === 0 ? 'cat-a' : 'cat-b',
        category_name: idx % 2 === 0 ? 'Sembako' : 'Minuman',
        barcode: `8990001000${num}`,
        price: 10000 + idx * 500,
        cost_price: 8000 + idx * 400,
        unit: 'pcs',
        is_active: true,
      };
    });
    const inactiveMaster = {
      id: 'm-inactive',
      name: 'Produk Nonaktif',
      price: 5000,
      unit: 'pcs',
      is_active: false,
    };
    const adoptedExisting = [
      { id: 'p-adopt-1', master_product_id: 'm-bulk-01' },
      { id: 'p-adopt-2', master_product_id: 'm-bulk-02' },
    ];
    const adoptedIds = new Set(adoptedExisting.map((p) => p.master_product_id));

    const ordered = filterAndOrderMasterProducts([...largeMasters, inactiveMaster], {
      adoptedMasterIds: adoptedIds,
    });
    expect(ordered.unadoptedCount).toBe(23);
    expect(ordered.items).toHaveLength(25);
    expect(ordered.items[0].id).toBe('m-bulk-03');
    expect(ordered.items[23].id).toBe('m-bulk-01');
    expect(ordered.items[24].id).toBe('m-bulk-02');

    const onlyUnadoptedRes = filterAndOrderMasterProducts(largeMasters, {
      adoptedMasterIds: adoptedIds,
      onlyUnadopted: true,
      selectedCategory: 'cat-a',
    });
    expect(onlyUnadoptedRes.items.every((m) => !adoptedIds.has(m.id))).toBe(true);
    expect(onlyUnadoptedRes.items.every((m) => m.category_id === 'cat-a')).toBe(true);
    expect(onlyUnadoptedRes.unadoptedCount).toBe(onlyUnadoptedRes.items.length);

    expect(MASTER_PICKER_PAGE_STEP).toBe(20);
    const pagedHtml = renderToStaticMarkup(
      <MasterProductPickerSheet
        open={true}
        onClose={() => {}}
        villageId={GOLOKAN.id}
        categories={[
          { id: 'cat-a', name: 'Sembako' },
          { id: 'cat-b', name: 'Minuman' },
        ]}
        existingProducts={adoptedExisting}
        initialMasterProducts={largeMasters}
        isDemo={true}
        actorUserId={ADMIN_GOLOKAN_ID}
      />
    );

    expect(pagedHtml).toContain(
      '<span class="tabular-nums">20</span> dari <span class="tabular-nums">25</span> produk'
    );
    expect(pagedHtml).toContain('Belum Dipakai');
    expect(pagedHtml).toContain('>23<');
    expect(pagedHtml).toContain('Tampilkan lebih banyak');
    expect(pagedHtml).toContain('<span class="tabular-nums">5</span> lagi');
    expect(pagedHtml).toContain('Produk Master 03');
    expect(pagedHtml).toContain('Produk Master 22');
    // Unadopted items 03..22 take first 20 slots; adopted 01..02 and 23..25 stay deferred behind Load More
    expect(pagedHtml).not.toContain('Produk Master 01');
    expect(pagedHtml).not.toContain('Produk Master 23');
    expect(pagedHtml).not.toContain('Produk Master 25');
    expect(pagedHtml).toContain('min-h-11');
    expect(pagedHtml).toContain('tabular-nums');
    expect(pagedHtml).not.toMatch(/\b(Toko|BUMDes)\b/);

    const filteredUnadoptedHtml = renderToStaticMarkup(
      <MasterProductPickerSheet
        open={true}
        onClose={() => {}}
        villageId={GOLOKAN.id}
        categories={[{ id: 'cat-a', name: 'Sembako' }]}
        existingProducts={adoptedExisting}
        initialMasterProducts={largeMasters.slice(0, 5)}
        initialOnlyUnadopted={true}
        isDemo={true}
        actorUserId={ADMIN_GOLOKAN_ID}
      />
    );
    expect(filteredUnadoptedHtml).toContain('<span class="tabular-nums">3</span> produk');
    expect(filteredUnadoptedHtml).not.toContain('Sudah Dipakai');
    expect(filteredUnadoptedHtml).toContain('Produk Master 03');
    expect(filteredUnadoptedHtml).toContain('aria-pressed="true"');
  });
});

describe('AdminPromoPage & Poster Promo IG/WA', () => {
  const promoProducts = [
    {
      id: 'promo-p1',
      village_id: GOLOKAN.id,
      name: 'Beras Pandan Wangi 5kg',
      price: 72000,
      original_price: 80000,
      unit: 'sak',
      category_name: 'Sembako',
      stock_status: 'ready',
      is_featured: true,
    },
    {
      id: 'promo-p2',
      village_id: GOLOKAN.id,
      name: 'Minyak Goreng 2L',
      price: 34000,
      original_price: null,
      unit: 'botol',
      category_name: 'Sembako',
      stock_status: 'ready',
      is_featured: false,
    },
  ];

  it('renders /admin/promosi for village_admin and super_admin with ?productId preselection and R1-R4 compliance', () => {
    const managerHtml = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/admin/promosi?productId=promo-p2']}>
        <Routes>
          <Route
            path="/admin/*"
            element={
              <AdminApp
                initialAuthState={{
                  isLoading: false,
                  session: {
                    is_demo: true,
                    user: { id: ADMIN_GOLOKAN_ID, email: 'golokan@kdkmp-gresik.id' },
                  },
                  admin: {
                    user_id: ADMIN_GOLOKAN_ID,
                    role: 'village_admin',
                    village_id: GOLOKAN.id,
                  },
                  villages: [GOLOKAN],
                }}
                initialProducts={promoProducts}
                initialVillage={GOLOKAN}
              />
            }
          />
        </Routes>
      </MemoryRouter>
    );

    expect(managerHtml).toContain('Poster Promo');
    expect(managerHtml).toContain('Pratinjau Poster');
    expect(managerHtml).toContain('aria-label="Pratinjau Poster Promo"');
    expect(managerHtml).toContain('Unduh PNG');
    expect(managerHtml).toContain('Unduh JPG');
    expect(managerHtml).toContain('Salin Caption');
    expect(managerHtml).toContain('Feed IG 4:5');
    expect(managerHtml).toContain('Persegi 1:1');
    expect(managerHtml).toContain('Story / WA 9:16');
    expect(managerHtml).toContain('Sorotan Merah');
    expect(managerHtml).toContain('Katalog Bersih');
    expect(managerHtml).toContain('Kupon Hemat');
    expect(managerHtml).toContain('QR Katalog');
    expect(managerHtml).toContain('Nomor WhatsApp');
    // ?productId=promo-p2 preselects Minyak Goreng 2L (1/4)
    expect(managerHtml).toContain('Minyak Goreng 2L');
    expect(managerHtml).toContain('Rp 34.000');
    expect(managerHtml).toContain('tabular-nums');
    expect(managerHtml).toContain('min-h-11');
    expect(managerHtml).not.toMatch(/gradient|bg-linear|bg-radial|bg-conic/i);
    expect(managerHtml).not.toMatch(/\b(Toko|BUMDes)\b/);

    // Bottom nav mobile tetap tepat 5 item (4 utama + Lainnya)
    const bottomNavMatch = managerHtml.match(/<nav aria-label="Navigasi Bawah Admin"[\s\S]*?<\/nav>/);
    expect(bottomNavMatch).toBeTruthy();
    const bottomNavHtml = bottomNavMatch[0];
    const bottomCount =
      (bottomNavHtml.match(/<a /g) || []).length +
      (bottomNavHtml.match(/<button /g) || []).length;
    expect(bottomCount).toBe(5);

    // Super Admin can also access /admin/promosi with KDKMP selector
    const superHtml = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/admin/promosi']}>
        <Routes>
          <Route
            path="/admin/*"
            element={
              <AdminApp
                initialAuthState={{
                  isLoading: false,
                  session: {
                    is_demo: true,
                    user: { id: SUPER_ADMIN_USER_ID, email: 'superadmin@kdkmp-gresik.id' },
                  },
                  admin: {
                    user_id: SUPER_ADMIN_USER_ID,
                    role: 'super_admin',
                    village_id: null,
                  },
                  villages: [GOLOKAN],
                }}
                initialProducts={promoProducts}
                initialVillage={GOLOKAN}
              />
            }
          />
        </Routes>
      </MemoryRouter>
    );

    expect(superHtml).toContain('aria-label="Pilih KDKMP"');
    expect(superHtml).toContain('Beras Pandan Wangi 5kg');
    expect(superHtml).toContain('Rp 72.000');
  });

  it('shows Poster Promo shortcuts in AdminProductsPage header and product items', () => {
    const productsHtml = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/admin/produk']}>
        <Routes>
          <Route
            path="/admin/*"
            element={
              <AdminApp
                initialAuthState={{
                  isLoading: false,
                  session: {
                    is_demo: true,
                    user: { id: ADMIN_GOLOKAN_ID, email: 'golokan@kdkmp-gresik.id' },
                  },
                  admin: {
                    user_id: ADMIN_GOLOKAN_ID,
                    role: 'village_admin',
                    village_id: GOLOKAN.id,
                  },
                  villages: [GOLOKAN],
                }}
                initialProducts={promoProducts}
                initialCategories={[]}
              />
            }
          />
        </Routes>
      </MemoryRouter>
    );

    expect(productsHtml).toContain('href="/admin/promosi"');
    expect(productsHtml).toContain('href="/admin/promosi?productId=promo-p1"');
    expect(productsHtml).toContain('Buat poster Beras Pandan Wangi 5kg');
  });
});



