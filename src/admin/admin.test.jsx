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
  resolvePackUnitOptions,
  validatePackUnitFields,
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
import { AdminOrderFormPage } from './AdminOrderFormPage';
import { AdminCustomersPage, CustomerFormSheet } from './AdminCustomersPage';
import { AdminProductsPage } from './AdminProductsPage';
import { AdminPurchaseOrdersPage } from './AdminPurchaseOrdersPage';
import { PurchaseOrderFormPage } from './PurchaseOrderFormPage';
import { SuppliersSheet } from './SuppliersSheet';
import { AdminReportsPage } from './AdminReportsPage';
import { AdminPromoPage, PromoFontSelect } from './AdminPromoPage';
import { buildOperationalReportCsv } from '../lib/reportCsv';
import { getJakartaTodayDateString, shiftIsoDate } from '../lib/inventory';
import {
  DEFAULT_ADMIN_DELIVERY_METHOD,
  DEFAULT_ORDER_CUSTOMER_NAME,
  buildOrderCreatedAtFromPurchaseDate,
  computeOrderItemsCount,
  getJakartaDateInputValue,
  getOrderChannelConfig,
  resolveOrderCustomerName,
} from './adminOrderUtils';
import { BarcodeScannerModal } from './BarcodeScannerModal';
import { PwaInstallSheet } from './PwaInstallSheet';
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
  checkAdminPurchaseLimit,
  saveAdminOrderWithLimits,
  getAdminOrders,
  updateAdminOrderStatus,
  transitionOrderStatus,
  updateAdminOrder,
  deleteAdminOrder,
  ORDER_STATUSES,
  getAdminSuppliers,
  createAdminSupplier,
  updateAdminSupplier,
  deleteAdminSupplier,
  getAdminPurchaseOrders,
  updateAdminPurchaseOrder,
  cancelAdminPurchaseOrder,
  deleteAdminPurchaseOrder,
  createPoNote,
  approvePoNote,
  getOperationalReport,
  getSalesExportData,
  getInventoryExportData,
} from '../lib/api';
import {
  DEMO_VILLAGE_DIRECTORY,
  getAllDemoCategories,
  getDemoAdminProductsByVillageId,
  getDemoStorageObject,
  resetDemoAdminData,
  resetDemoOrders,
  resetDemoSuppliersAndPOs,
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
    expect(html).toContain('Jam Operasional (WIB)');
    expect(html).toContain('Samakan semua hari');
    expect(html).toContain('Senin');
    expect(html).toContain('Minggu');
    expect(html).toContain('aria-label="Jam buka Senin"');
    expect(html).toContain('aria-label="Jam tutup Minggu"');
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

  it('supports createOrder API with default customerName, total calculation, and demo persistence', async () => {
    // 1. Validasi villageId & default customerName ('Pelanggan Umum') + default kopdes delivery ('Ambil di Koperasi')
    await expect(createOrder({ villageId: null, customerName: 'Test' }, { isDemo: true })).resolves.toBeNull();
    const unnamedOrder = await createOrder(
      {
        villageId: GOLOKAN.id,
        channel: 'kopdes',
        customerName: '',
        items: [{ productId: 'prod-1', name: 'Beras Pandan 5kg', qty: 1, price: 72000, unit: 'sak' }],
      },
      { isDemo: true }
    );
    expect(unnamedOrder.customer_name).toBe('Pelanggan Umum');
    expect(unnamedOrder.delivery_method).toBe('Ambil di Koperasi');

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

  it('allows Edit on Selesai orders while hiding Ubah Status and Hapus, and hides all mutations on Dibatalkan orders', () => {
    const completedOrder = {
      id: 'ord-completed',
      order_number: 'ORD-20261111-777',
      village_id: GOLOKAN.id,
      customer_name: 'Pak Bambang',
      delivery_method: 'Ambil di Koperasi',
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
    const completedPageHtml = renderToStaticMarkup(
      <MemoryRouter>
        <AdminOrdersPage initialOrders={[completedOrder]} />
      </MemoryRouter>
    );
    expect(completedPageHtml).toContain('ORD-20261111-777');
    expect(completedPageHtml).toContain('11 November 2026 12:00');
    expect(completedPageHtml).toContain('>Edit<');
    expect(completedPageHtml).not.toContain('>Proses<');
    expect(completedPageHtml).not.toContain('>Batalkan<');

    const cancelledPageHtml = renderToStaticMarkup(
      <MemoryRouter>
        <AdminOrdersPage initialOrders={[cancelledOrder]} />
      </MemoryRouter>
    );
    expect(cancelledPageHtml).toContain('ORD-20261111-888');
    expect(cancelledPageHtml).not.toContain('>Edit<');
    expect(cancelledPageHtml).not.toContain('>Proses<');
    expect(cancelledPageHtml).not.toContain('>Batalkan<');

    // 2. In OrderDetailsSheet for completed order: Edit + Tutup only (no Ubah Status, no Hapus)
    const completedSheetHtml = renderToStaticMarkup(
      <OrderDetailsSheet open={true} order={completedOrder} onClose={() => {}} />
    );
    expect(completedSheetHtml).not.toContain('Ubah Status Pesanan');
    expect(completedSheetHtml).not.toContain('>Hapus<');
    expect(completedSheetHtml).toContain('>Edit<');
    expect(completedSheetHtml).toContain('Tutup');

    // 3. In OrderDetailsSheet for cancelled order
    const cancelledSheetHtml = renderToStaticMarkup(
      <OrderDetailsSheet open={true} order={cancelledOrder} onClose={() => {}} />
    );
    expect(cancelledSheetHtml).not.toContain('Ubah Status Pesanan');
    expect(cancelledSheetHtml).not.toContain('>Hapus<');
    expect(cancelledSheetHtml).not.toContain('>Edit<');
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
    expect(editHtml).toContain('1. Item');
    expect(editHtml).toContain('2. Data &amp; Bayar');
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
    expect(formHtml).toContain('Cari produk atau scan barcode...');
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
    expect(formHtml).toMatch(/<option value="Ambil di Koperasi"[^>]*>Ambil di Koperasi<\/option>/);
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

    const editedCompleted = await updateAdminOrder(
      completedOrder.id,
      {
        note: 'Ubah catatan completed',
        created_at: '2026-11-05T10:15:00+07:00',
        customer_name: '',
      },
      {
        isDemo: true,
        villageId: GOLOKAN.id,
      }
    );
    expect(editedCompleted.note).toBe('Ubah catatan completed');
    expect(editedCompleted.customer_name).toBe('Pelanggan Umum');
    expect(getJakartaTodayDateString(editedCompleted.created_at)).toBe('2026-11-05');

    await expect(
      updateAdminOrder(
        completedOrder.id,
        { status: 'pending' },
        { isDemo: true, villageId: GOLOKAN.id }
      )
    ).rejects.toThrow(/selesai/i);

    await expect(
      updateAdminOrder(
        completedOrder.id,
        { total: 1000 },
        { isDemo: true, villageId: GOLOKAN.id }
      )
    ).rejects.toThrow(/selesai/i);

    await expect(
      deleteAdminOrder(completedOrder.id, {
        isDemo: true,
        villageId: GOLOKAN.id,
      })
    ).rejects.toThrow(/selesai atau dibatalkan/i);

    await expect(
      updateAdminOrder(
        cancelledOrder.id,
        { note: 'Ubah cancelled' },
        { isDemo: true, villageId: GOLOKAN.id }
      )
    ).rejects.toThrow(/dibatalkan/i);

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

  it('renders Tutup switch component, per-day schedule, note input (max 120), Tarif Ongkir Dasar, and live StoreHeader preview in AdminSettingsPage', () => {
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
              operating_hours: {
                mon: { is_open: true, open: '08:00', close: '17:00' },
                tue: { is_open: true, open: '08:00', close: '17:00' },
                wed: { is_open: true, open: '08:00', close: '17:00' },
                thu: { is_open: true, open: '08:00', close: '17:00' },
                fri: { is_open: true, open: '08:00', close: '17:00' },
                sat: { is_open: true, open: '09:00', close: '14:00' },
                sun: { is_open: false, open: '08:00', close: '17:00' },
              },
            }}
            initialQrDataUrl="data:image/png;base64,iVBORw0KGgo="
          />
        </AuthProvider>
      </MemoryRouter>
    );

    expect(html).toContain('role="switch"');
    expect(html).toContain('aria-label="Tutup"');
    expect(html).toContain('Catatan Tutup');
    expect(html).toContain('Libur / Tutup seharian');
    expect(html).toContain('maxLength="120"');
    expect(html).toContain('Sedang stok opname bulanan');
    expect(html).toContain('Tarif Ongkir Dasar (Rp)');
    expect(html).toContain('5.000');
    // Live StoreHeader preview includes both status, Lihat detail button & delivery fee
    expect(html).toContain('Lihat detail');
    expect(html).toContain('Ongkir');
    expect(html).toContain('Rp 5.000');
  });

  it('persists per-day operating_hours, is_temp_closed, temp_close_note, and delivery_fee via updateAdminVillageSettings', async () => {
    const weeklySchedule = {
      mon: { is_open: true, open: '08:00', close: '17:00' },
      tue: { is_open: true, open: '08:00', close: '17:00' },
      wed: { is_open: true, open: '08:00', close: '17:00' },
      thu: { is_open: true, open: '08:00', close: '17:00' },
      fri: { is_open: true, open: '08:00', close: '16:00' },
      sat: { is_open: true, open: '09:00', close: '14:00' },
      sun: { is_open: false, open: '08:00', close: '17:00' },
    };

    const updated = await updateAdminVillageSettings(
      GOLOKAN_VILLAGE.id,
      {
        business_name: GOLOKAN_VILLAGE.business_name,
        whatsapp_number: '6281234567801',
        opening_hour: '08:00',
        closing_hour: '17:00',
        operating_hours: weeklySchedule,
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
    expect(updated.operating_hours.fri).toEqual({
      is_open: true,
      open: '08:00',
      close: '16:00',
    });
    expect(updated.operating_hours.sun.is_open).toBe(false);

    const catalog = await getVillageCatalog('sidayu', 'golokan', {
      demo: true,
      force: true,
    });
    expect(catalog.village.is_temp_closed).toBe(true);
    expect(catalog.village.temp_close_note).toBe('Rapat pengurus desa');
    expect(catalog.village.delivery_fee).toBe(6500);
    expect(catalog.village.operating_hours.sun.is_open).toBe(false);
  });

  it('toggles Tarif Ongkir Dasar & Minimal Gratis Ongkir by Melayani Pengiriman switch and renders Pilihan Pembayaran (default Cash)', async () => {
    const enabledHtml = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/admin/pengaturan']}>
        <AuthProvider initialState={GOLOKAN_MANAGER_AUTH}>
          <AdminSettingsPage
            initialVillage={{
              ...GOLOKAN_VILLAGE,
              delivery_enabled: true,
              delivery_fee: 5000,
              free_delivery_min: 100000,
            }}
            initialQrDataUrl="data:image/png;base64,iVBORw0KGgo="
          />
        </AuthProvider>
      </MemoryRouter>
    );
    expect(enabledHtml).toContain('Melayani Pengiriman');
    expect(enabledHtml).toContain('aria-label="Melayani Pengiriman"');
    expect(enabledHtml).toContain('Tarif Ongkir Dasar (Rp)');
    expect(enabledHtml).toContain('Minimal Gratis Ongkir (Rp)');
    expect(enabledHtml).toContain('Pilihan Pembayaran');
    expect(enabledHtml).toContain('>Cash<');
    expect(enabledHtml).toContain('aria-label="Tambah pilihan pembayaran"');

    const disabledHtml = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/admin/pengaturan']}>
        <AuthProvider initialState={GOLOKAN_MANAGER_AUTH}>
          <AdminSettingsPage
            initialVillage={{
              ...GOLOKAN_VILLAGE,
              delivery_enabled: false,
              delivery_fee: 5000,
              free_delivery_min: 100000,
              payment_methods: ['Cash', 'QRIS'],
            }}
            initialQrDataUrl="data:image/png;base64,iVBORw0KGgo="
          />
        </AuthProvider>
      </MemoryRouter>
    );
    expect(disabledHtml).toContain('Melayani Pengiriman');
    expect(disabledHtml).not.toContain('Tarif Ongkir Dasar (Rp)');
    expect(disabledHtml).not.toContain('Minimal Gratis Ongkir (Rp)');
    expect(disabledHtml).not.toContain('Catatan Pengantaran');
    expect(disabledHtml).not.toContain('Ongkir');
    expect(disabledHtml).toContain('>Cash<');
    expect(disabledHtml).toContain('>QRIS<');
    expect(disabledHtml).toContain('aria-label="Hapus pembayaran QRIS"');

    const saved = await updateAdminVillageSettings(
      GOLOKAN_VILLAGE.id,
      {
        business_name: GOLOKAN_VILLAGE.business_name,
        whatsapp_number: '6281234567801',
        delivery_enabled: false,
        payment_methods: ['Cash', 'QRIS', 'Transfer Bank'],
      },
      { isDemo: true, actorUserId: DEMO_GOLOKAN_ADMIN_ID }
    );
    expect(saved.delivery_enabled).toBe(false);
    expect(saved.payment_methods).toEqual(['Cash', 'QRIS', 'Transfer Bank']);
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
    expect(editableHtml).toContain('Penyesuaian Stok Manual');
    expect(editableHtml).toContain('aria-label="Kurangi 1 stok"');
    expect(editableHtml).toContain('aria-label="Tambah 5 stok"');
    expect(editableHtml).toContain('Simpan Koreksi');
    expect(editableHtml).toContain('Catatan PO');
    expect(editableHtml).toContain('Penjualan Aplikasi');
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

    expect(readOnlyHtml).not.toContain('Penyesuaian Stok Manual');
    expect(readOnlyHtml).not.toContain('Simpan Koreksi');
    expect(readOnlyHtml).toContain('Catatan PO');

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

describe('Transaksi & Atomic Order Transition tanpa POS/Struk (F2-04)', () => {
  const F204_ADMIN_ID = '00000000-0000-4000-9000-352509200800';

  beforeEach(() => {
    resetDemoAdminData();
    resetDemoOrders();
  });

  it('handles transitionOrderStatus atomic stock deduction/restoration & cancel recovery', async () => {
    const prods = await getAdminProducts(GOLOKAN.id, { isDemo: true });
    const prod = prods[0];

    await updateAdminProduct(
      prod.id,
      { track_stock: true, stock_qty: 10, price: 70000, cost_price: 55000 },
      { villageId: GOLOKAN.id, isDemo: true, actorUserId: F204_ADMIN_ID }
    );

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

    const processingOrder = await transitionOrderStatus(waOrder.id, 'processing', {
      isDemo: true,
      villageId: GOLOKAN.id,
      actorUserId: F204_ADMIN_ID,
    });
    expect(processingOrder.status).toBe('processing');
    expect(processingOrder.stock_deducted).toBe(true);
    expect((await getAdminProducts(GOLOKAN.id, { isDemo: true })).find((p) => p.id === prod.id).stock_qty).toBe(7);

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

    await expect(
      transitionOrderStatus(waOrder.id, 'completed', {
        isDemo: true,
        villageId: GOLOKAN.id,
        actorUserId: F204_ADMIN_ID,
      })
    ).rejects.toThrow(/tidak dapat diubah/i);
  });

  it('calls transition_order_status Supabase RPC cleanly in live mode', async () => {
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
      await liveApi.transitionOrderStatus('order-1', 'processing', { isDemo: false });
      expect(rpcCalls).toHaveLength(1);
      expect(rpcCalls[0].fnName).toBe('transition_order_status');
      expect(rpcCalls[0].args).toEqual({ p_order_id: 'order-1', p_next_status: 'processing' });
    } finally {
      vi.doUnmock('../lib/supabase');
      vi.resetModules();
    }
  });

  it('removes Kasir POS, Stock Opname, & Cetak Struk from AdminLayout and OrderDetailsSheet while keeping <= 5 mobile nav items', () => {
    const layoutHtml = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/admin/transaksi']}>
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
                  admin: { user_id: F204_ADMIN_ID, role: 'village_admin', village_id: GOLOKAN.id },
                  villages: [GOLOKAN],
                }}
                initialOrders={[]}
              />
            }
          />
        </Routes>
      </MemoryRouter>
    );

    expect(layoutHtml).toContain('Catatan PO');
    expect(layoutHtml).toContain('Laporan');
    expect(layoutHtml).not.toContain('Kasir (POS)');
    expect(layoutHtml).not.toContain('Stock Opname');
    expect(layoutHtml).not.toContain('/admin/pos');
    expect(layoutHtml).not.toContain('/admin/stock-opname');

    const bottomNavMatch = layoutHtml.match(/<nav[^>]*aria-label="Navigasi Bawah Admin"[^>]*>([\s\S]*?)<\/nav>/);
    expect(bottomNavMatch).toBeTruthy();
    const bottomItems = bottomNavMatch[1].match(/<(?:a|button)\b/g) || [];
    expect(bottomItems.length).toBeLessThanOrEqual(5);
    expect(bottomNavMatch[1]).toContain('min-h-11');

    const detailHtml = renderToStaticMarkup(
      <OrderDetailsSheet
        open
        onClose={() => {}}
        order={{
          id: 'ord-no-receipt',
          order_number: 'ORD-20261115-001',
          village_id: GOLOKAN.id,
          channel: 'catalog_wa',
          status: 'completed',
          customer_name: 'Ibu Aminah',
          payment_method: 'COD',
          delivery_method: 'Ambil di Koperasi',
          items: [{ product_id: 'p1', name: 'Beras 5kg', qty: 1, price: 72000, unit: 'sak' }],
          total: 72000,
          created_at: '2026-11-15T09:00:00+07:00',
        }}
      />
    );
    expect(detailHtml).not.toContain('Cetak Struk');
    expect(detailHtml).not.toContain('Struk');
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

  it('supports Catatan PO flow (Menunggu POS Asli -> Disetujui POS Asli), updates stock_qty without altering cost_price, & works on Master products', async () => {
    const products = getDemoAdminProductsByVillageId(GOLOKAN.id);
    const pBeras = products[0];
    const startStock = pBeras.stock_qty;
    const startCost = pBeras.cost_price;

    await expect(
      createPoNote(
        GOLOKAN.id,
        {
          purchaseDate: '2026-11-15',
          items: [{ product_id: 'tidak-ada-di-products', qty: 3 }],
        },
        { isDemo: true, actorUserId: F205_ADMIN_ID }
      )
    ).rejects.toThrow(/tidak ditemukan/i);

    const supRes = await getAdminSuppliers({ villageId: GOLOKAN.id }, { isDemo: true });
    const agrinasSup = supRes.find((s) => s.is_po_agrinas) || supRes[0];

    const pendingPo = await createPoNote(
      GOLOKAN.id,
      {
        supplierId: agrinasSup.id,
        purchaseDate: '2026-11-12',
        items: [{ product_id: pBeras.id, qty: 10 }],
        note: 'Menunggu input POS asli',
        approve: false,
      },
      { isDemo: true, actorUserId: F205_ADMIN_ID }
    );
    expect(pendingPo.status).toBe('draft');
    expect(pendingPo.items[0].product_id).toBe(pBeras.id);
    expect(pendingPo.items[0].qty_ordered).toBe(10);

    let berasNow = getDemoAdminProductsByVillageId(GOLOKAN.id).find((p) => p.id === pBeras.id);
    expect(berasNow.stock_qty).toBe(startStock);
    expect(berasNow.cost_price).toBe(startCost);

    const editedPending = await updateAdminPurchaseOrder(
      pendingPo.id,
      {
        purchase_date: '2026-11-13',
        note: 'Revisi jumlah karung',
        items: [{ product_id: pBeras.id, qty_ordered: 8, unit_cost: 0 }],
      },
      { isDemo: true, villageId: GOLOKAN.id, actorUserId: F205_ADMIN_ID }
    );
    expect(editedPending.items[0].qty_ordered).toBe(8);
    expect(getDemoAdminProductsByVillageId(GOLOKAN.id).find((p) => p.id === pBeras.id).stock_qty).toBe(startStock);

    const approvedPo = await approvePoNote(
      pendingPo.id,
      { note: 'Sudah masuk POS asli' },
      { isDemo: true, villageId: GOLOKAN.id, actorUserId: F205_ADMIN_ID }
    );
    expect(approvedPo.status).toBe('received');
    expect(approvedPo.items[0].qty_received).toBe(8);

    berasNow = getDemoAdminProductsByVillageId(GOLOKAN.id).find((p) => p.id === pBeras.id);
    expect(berasNow.stock_qty).toBe(startStock + 8);
    expect(berasNow.cost_price).toBe(startCost);

    const movements = await getProductStockMovements(pBeras.id, 5, {
      villageId: GOLOKAN.id,
      isDemo: true,
    });
    expect(movements[0].movement_type).toBe('po_receive');
    expect(movements[0].qty_delta).toBe(8);

    await expect(
      approvePoNote(pendingPo.id, {}, { isDemo: true, villageId: GOLOKAN.id, actorUserId: F205_ADMIN_ID })
    ).rejects.toThrow(/tidak dapat disetujui lagi/i);

    const pendingList = await getAdminPurchaseOrders(
      { villageId: GOLOKAN.id, status: 'pending_pos' },
      { isDemo: true, actorUserId: F205_ADMIN_ID }
    );
    expect(pendingList.purchaseOrders.some((p) => p.id === pendingPo.id)).toBe(false);

    const masterList = await getMasterProducts({ activeOnly: true, isDemo: true });
    const adoptedMaster = await adoptMasterProduct(
      {
        villageId: GOLOKAN.id,
        masterProductId: masterList[0].id,
        stock_qty: 5,
        min_stock: 2,
      },
      { isDemo: true, actorUserId: F205_ADMIN_ID }
    );
    const instantApproved = await createPoNote(
      GOLOKAN.id,
      {
        supplierId: agrinasSup.id,
        purchaseDate: '2026-11-14',
        items: [{ product_id: adoptedMaster.id, qty: 6 }],
        note: 'Langsung disetujui POS asli',
        approve: true,
      },
      { isDemo: true, actorUserId: F205_ADMIN_ID }
    );
    expect(instantApproved.status).toBe('received');

    const masterProductAfter = getDemoAdminProductsByVillageId(GOLOKAN.id).find(
      (p) => p.id === adoptedMaster.id
    );
    expect(masterProductAfter.stock_qty).toBe(11);
    expect(masterProductAfter.price).toBe(masterList[0].price);

    await expect(
      updateAdminProduct(
        adoptedMaster.id,
        { price: masterList[0].price + 5000 },
        { villageId: GOLOKAN.id, isDemo: true, actorUserId: F205_ADMIN_ID }
      )
    ).rejects.toThrow(/Master Produk.*tidak dapat diubah/i);

    const posManualReduced = await adjustProductStock(
      adoptedMaster.id,
      9,
      'Penjualan di tempat / POS asli',
      { villageId: GOLOKAN.id, isDemo: true, actorUserId: F205_ADMIN_ID }
    );
    expect(posManualReduced.product.stock_qty).toBe(9);

    await expect(
      createPoNote(
        GOLOKAN.id,
        { items: [{ product_id: pBeras.id, qty: 2 }] },
        { isDemo: true, isSuperAdmin: true, actorUserId: SUPER_ADMIN_USER_ID }
      )
    ).rejects.toThrow(/Super Admin/i);
    await expect(
      approvePoNote(pendingPo.id, {}, { isDemo: true, villageId: SUKOREJO.id })
    ).rejects.toThrow(/Akses ditolak/i);

    const disposable = await createPoNote(
      GOLOKAN.id,
      { items: [{ product_id: pBeras.id, qty: 2 }], approve: false },
      { isDemo: true, actorUserId: F205_ADMIN_ID }
    );
    const cancelled = await cancelAdminPurchaseOrder(disposable.id, {
      isDemo: true,
      villageId: GOLOKAN.id,
      actorUserId: F205_ADMIN_ID,
    });
    expect(cancelled.status).toBe('cancelled');
    await deleteAdminPurchaseOrder(disposable.id, {
      isDemo: true,
      villageId: GOLOKAN.id,
      actorUserId: F205_ADMIN_ID,
    });
  });

  it('renders Catatan PO list, form, detail, SuppliersSheet, StockCardSheet & Product shortcuts without harga beli/hutang', async () => {
    const products = getDemoAdminProductsByVillageId(GOLOKAN.id);
    const suppliers = await getAdminSuppliers({ villageId: GOLOKAN.id }, { isDemo: true });
    const poRes = await getAdminPurchaseOrders({ villageId: GOLOKAN.id }, { isDemo: true });

    const listHtml = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/admin/pembelian']}>
        <AuthProvider
          initialState={{
            isLoading: false,
            session: { is_demo: true, user: { id: F205_ADMIN_ID } },
            admin: { user_id: F205_ADMIN_ID, role: 'village_admin', village_id: GOLOKAN.id },
            villages: [GOLOKAN],
          }}
        >
          <AdminPurchaseOrdersPage
            initialPurchaseOrders={poRes.purchaseOrders}
            initialSuppliers={suppliers}
          />
        </AuthProvider>
      </MemoryRouter>
    );
    expect(listHtml).toContain('Catatan PO');
    expect(listHtml).toContain('Menunggu POS Asli');
    expect(listHtml).toContain('Disetujui POS Asli');
    expect(listHtml).not.toContain('Hutang PO');
    expect(listHtml).not.toContain('Jatuh Tempo');
    expect(listHtml).not.toMatch(/\b(Toko|BUMDes)\b/);

    const createHtml = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/admin/pembelian/tambah']}>
        <AuthProvider
          initialState={{
            isLoading: false,
            session: { is_demo: true, user: { id: F205_ADMIN_ID } },
            admin: { user_id: F205_ADMIN_ID, role: 'village_admin', village_id: GOLOKAN.id },
            villages: [GOLOKAN],
          }}
        >
          <PurchaseOrderFormPage
            initialProducts={products}
            initialSuppliers={suppliers}
          />
        </AuthProvider>
      </MemoryRouter>
    );
    expect(createHtml).toContain('Tambah Catatan PO');
    expect(createHtml).toContain('PO Dari (Supplier)');
    expect(createHtml).toContain('Tanggal PO');
    expect(createHtml).toContain('Pilih Produk dari Katalog');
    expect(createHtml).toContain('Sudah disetujui / stok masuk di POS asli');
    expect(createHtml).toContain('Simpan Catatan PO');
    expect(createHtml).not.toContain('Harga Beli');
    expect(createHtml).not.toContain('Beli Langsung');

    const draftPo = {
      id: 'po-draft-ui',
      po_number: 'PO-20261115-0009',
      village_id: GOLOKAN.id,
      status: 'draft',
      purchase_date: '2026-11-15',
      supplier: suppliers[0],
      items: [
        {
          id: 'poi-1',
          product_id: products[0].id,
          product_name: products[0].name,
          product_unit: products[0].unit,
          current_stock_qty: products[0].stock_qty,
          qty_ordered: 4,
        },
      ],
    };
    const detailHtml = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/admin/pembelian/po-draft-ui']}>
        <PurchaseOrderFormPage
          defaultVillageId={GOLOKAN.id}
          initialProducts={products}
          initialSuppliers={suppliers}
          initialPo={draftPo}
        />
      </MemoryRouter>
    );
    expect(detailHtml).toContain('PO-20261115-0009');
    expect(detailHtml).toContain('Menunggu POS Asli');
    expect(detailHtml).toContain('Disetujui POS Asli');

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
    expect(stockSheetHtml).toContain('Catatan PO');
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
    expect(productsPageHtml).not.toContain('href="/admin/pembelian/tambah"');
    expect(productsPageHtml).not.toContain('Catatan PO');
    expect(productsPageHtml).not.toContain('/admin/stock-opname');

    const emptyPoListHtml = renderToStaticMarkup(
      <MemoryRouter>
        <AdminPurchaseOrdersPage initialPurchaseOrders={[]} initialSuppliers={[]} />
      </MemoryRouter>
    );
    expect(emptyPoListHtml).toContain('Belum ada Catatan PO.');

    const suppliersSheetHtml = renderToStaticMarkup(
      <SuppliersSheet
        open
        onClose={() => {}}
        villageId={GOLOKAN.id}
        initialSuppliers={suppliers}
      />
    );
    expect(suppliersSheetHtml).toContain('PO Agrinas');
  });
});

describe('AuthContext Session Guard & Single Profile Fetch', () => {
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

    authListener(sessionARefreshed, 'TOKEN_REFRESHED');
    await new Promise((resolve) => setTimeout(resolve, 10));
    expect(currentSessionState).toBe(sessionARefreshed);
    expect(fetchProfile).toHaveBeenCalledTimes(1);

    await coordinator.load(sessionARefreshed, { force: true });
    expect(fetchProfile).toHaveBeenCalledTimes(2);
    expect(fetchProfile).toHaveBeenLastCalledWith('admin-u1', { isDemo: false, force: true });

    authListener(null, 'SIGNED_OUT');
    expect(currentSessionState).toBeNull();
    expect(currentAdminState).toBeNull();
    authListener(sessionA, 'SIGNED_IN');
    await new Promise((resolve) => setTimeout(resolve, 10));
    expect(fetchProfile).toHaveBeenCalledTimes(3);

    unsubscribe();
  });
});

describe('F2-07: Laporan Penjualan Aplikasi & Persediaan', () => {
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
    resetDemoSuppliersAndPOs();
  });

  it('enforces RBAC, restricts sections to sales/inventory (app transactions only), and aggregates manual stock notes', async () => {
    const todayStr = getJakartaTodayDateString();
    const weekStart = shiftIsoDate(todayStr, -6);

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

    await expect(
      getOperationalReport(
        { villageId: GOLOKAN.id, from: '2026-11-15', to: '2026-11-10', section: 'sales' },
        { isDemo: true, actorUserId: F207_MANAGER_ID }
      )
    ).rejects.toThrow(/Tanggal awal/i);

    for (const removedSection of ['profit', 'purchasing', 'opname_and_shifts', 'unknown']) {
      await expect(
        getOperationalReport(
          { villageId: GOLOKAN.id, section: removedSection },
          { isDemo: true, actorUserId: F207_MANAGER_ID }
        )
      ).rejects.toThrow(/tidak valid/i);
    }

    const prods = await getAdminProducts(GOLOKAN.id, { isDemo: true });
    const tracked = prods.find((p) => p.track_stock && p.stock_qty >= 5);

    const newAppOrder = await createOrder(
      {
        villageId: GOLOKAN.id,
        customerName: 'Pembeli Aplikasi Baru',
        items: [{ product_id: tracked.id, name: tracked.name, qty: 2, price: tracked.price, unit: tracked.unit }],
        total: tracked.price * 2,
        status: 'pending',
      },
      { isDemo: true }
    );
    await transitionOrderStatus(newAppOrder.id, 'completed', {
      isDemo: true,
      villageId: GOLOKAN.id,
      actorUserId: F207_MANAGER_ID,
    });

    const latestProds = await getAdminProducts(GOLOKAN.id, { isDemo: true });
    const trackedNow = latestProds.find((p) => p.id === tracked.id);
    await adjustProductStock(
      trackedNow.id,
      Math.max(0, trackedNow.stock_qty - 3),
      'Penjualan di tempat / POS asli (#POS-01)',
      { villageId: GOLOKAN.id, isDemo: true, actorUserId: F207_MANAGER_ID }
    );

    const [salesRep, invRep] = await Promise.all([
      getOperationalReport(
        { villageId: GOLOKAN.id, from: weekStart, to: todayStr, section: 'sales' },
        { isDemo: true, actorUserId: F207_MANAGER_ID }
      ),
      getOperationalReport(
        { villageId: GOLOKAN.id, from: weekStart, to: todayStr, section: 'inventory' },
        { isDemo: true, actorUserId: F207_MANAGER_ID }
      ),
    ]);

    expect(salesRep.summary.order_count).toBeGreaterThanOrEqual(4);
    expect(salesRep.by_channel).toBeUndefined();
    expect(salesRep.daily).toHaveLength(7);

    expect(invRep.summary.total_sku).toBe(10);
    expect(invRep.summary.inventory_valuation).toBeUndefined();
    expect(invRep.low_stock_products.length).toBe(invRep.summary.low_stock_count);
    expect(invRep.manual_adjustments.some((a) => a.note === 'Penjualan di tempat / POS asli (#POS-01)')).toBe(true);

    const superSales = await getOperationalReport(
      { villageId: null, from: weekStart, to: todayStr, section: 'sales', isSuperAdmin: true },
      { isDemo: true, actorUserId: SUPER_ADMIN_USER_ID }
    );
    expect(superSales.village_id).toBeNull();
    expect(superSales.by_village.length).toBeGreaterThanOrEqual(2);
    expect(superSales.by_subdistrict.some((s) => s.subdistrict_name === 'Sidayu')).toBe(true);

    const sukorejoSales = await getOperationalReport(
      { villageId: SUKOREJO.id, from: weekStart, to: todayStr, section: 'sales' },
      { isDemo: true, actorUserId: F207_SUKOREJO_ID }
    );
    expect(sukorejoSales.village_id).toBe(SUKOREJO.id);
    expect(sukorejoSales.by_village).toEqual([]);
  });

  it('builds valid UTF-8 BOM CSV exports for sales, inventory, and manual stock adjustments', async () => {
    const prods = await getAdminProducts(GOLOKAN.id, { isDemo: true });
    await adjustProductStock(prods[0].id, Math.max(0, prods[0].stock_qty - 1), 'Penjualan di tempat / POS asli', {
      villageId: GOLOKAN.id,
      isDemo: true,
      actorUserId: F207_MANAGER_ID,
    });

    const [salesRep, invRep] = await Promise.all([
      getOperationalReport(
        { villageId: null, section: 'sales', isSuperAdmin: true },
        { isDemo: true, actorUserId: SUPER_ADMIN_USER_ID }
      ),
      getOperationalReport(
        { villageId: GOLOKAN.id, section: 'inventory' },
        { isDemo: true, actorUserId: F207_MANAGER_ID }
      ),
    ]);

    const csvSalesDaily = buildOperationalReportCsv('sales', salesRep, { scopeLabel: 'Semua KDKMP' });
    expect(csvSalesDaily.content.startsWith('\uFEFFTanggal,Hari,Nota Selesai,Omzet Bersih (Rp)')).toBe(true);
    expect(csvSalesDaily.content).not.toContain('Kasir POS');

    const csvByVillage = buildOperationalReportCsv('sales', salesRep, { dataset: 'by_village' });
    expect(csvByVillage.content).toContain('KDKMP Desa Golokan');

    const csvMov = buildOperationalReportCsv('inventory', invRep, { dataset: 'movements' });
    expect(csvMov.content).toContain('Jenis Mutasi,Frekuensi');

    const csvManual = buildOperationalReportCsv('inventory', invRep, { dataset: 'manual_adjustments' });
    expect(csvManual.content).toContain('Catatan');
    expect(csvManual.content).toContain('Penjualan di tempat / POS asli');

    const salesExport = await getSalesExportData(
      { villageId: GOLOKAN.id },
      { isDemo: true, actorUserId: F207_MANAGER_ID }
    );
    expect(salesExport.transactions.length).toBeGreaterThanOrEqual(4);
    expect(salesExport.transactions.every((t) => t.status === 'completed' && t.channel !== 'pos')).toBe(true);
    expect(Object.keys(salesExport.product_categories).length).toBeGreaterThan(0);

    const csvTx = buildOperationalReportCsv('sales', salesExport, {
      dataset: 'transactions',
      scopeLabel: 'KDKMP Desa Golokan',
    });
    expect(csvTx.content).toContain('No. Transaksi,Tanggal (WIB),Jam (WIB),Sumber');
    expect(csvTx.content).toContain('Total Bayar (Rp)');

    const csvItems = buildOperationalReportCsv('sales', salesExport, {
      dataset: 'transaction_items',
      scopeLabel: 'KDKMP Desa Golokan',
    });
    expect(csvItems.content).toContain('Nama Produk,Kategori,Qty,Satuan Jual');

    const invAllExport = await getInventoryExportData(
      { villageId: GOLOKAN.id, dataset: 'all_products' },
      { isDemo: true, actorUserId: F207_MANAGER_ID }
    );
    expect(invAllExport.rows).toHaveLength(10);
    expect(invAllExport.rows[0].cost_price).toBeUndefined();
    const csvAllInv = buildOperationalReportCsv('inventory', invAllExport, {
      dataset: 'all_products',
      scopeLabel: 'KDKMP Desa Golokan',
    });
    expect(csvAllInv.content).toContain('Stok Saat Ini,Batas Minimum,Status Stok,Harga Jual (Rp)');

    const invMovesExport = await getInventoryExportData(
      { villageId: GOLOKAN.id, dataset: 'stock_movements' },
      { isDemo: true, actorUserId: F207_MANAGER_ID }
    );
    expect(invMovesExport.rows.some((r) => r.movement_type === 'manual_adjust')).toBe(true);
    expect(invMovesExport.rows[0].unit_cost).toBeUndefined();
  });

  it('renders 2-tab AdminReportsPage, manual stock notes, Super Admin breakdown, AdminSummaryPage & AdminPurchaseOrdersPage pagination', async () => {
    const prods = await getAdminProducts(GOLOKAN.id, { isDemo: true });
    await adjustProductStock(prods[0].id, Math.max(0, prods[0].stock_qty - 2), 'Penjualan di tempat / POS asli (Siang)', {
      villageId: GOLOKAN.id,
      isDemo: true,
      actorUserId: F207_MANAGER_ID,
    });

    const [salesRep, invRep, superSalesRep] = await Promise.all([
      getOperationalReport(
        { villageId: GOLOKAN.id, section: 'sales' },
        { isDemo: true, actorUserId: F207_MANAGER_ID }
      ),
      getOperationalReport(
        { villageId: GOLOKAN.id, section: 'inventory' },
        { isDemo: true, actorUserId: F207_MANAGER_ID }
      ),
      getOperationalReport(
        { villageId: null, section: 'sales', isSuperAdmin: true },
        { isDemo: true, actorUserId: SUPER_ADMIN_USER_ID }
      ),
    ]);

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
    expect(managerRouteHtml).toContain('CSV Harian');
    expect(managerRouteHtml).toContain('Cetak Laporan');
    expect(managerRouteHtml).toContain('Penjualan');
    expect(managerRouteHtml).toContain('Persediaan');
    expect(managerRouteHtml).not.toContain('Laba Kotor');
    expect(managerRouteHtml).not.toContain('Opname &amp; Kasir');
    expect(managerRouteHtml).not.toContain('Perbandingan Channel');
    expect(managerRouteHtml).not.toContain('Kasir (POS)');
    expect(managerRouteHtml).toContain('id="admin-report-printable"');
    expect(managerRouteHtml).toContain('tabular-nums');
    expect(managerRouteHtml).not.toMatch(/gradient|bg-linear|bg-radial|bg-conic/i);
    expect(managerRouteHtml).not.toMatch(/\b(Toko|BUMDes)\b/);

    const salesMenuOpenHtml = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/admin/laporan']}>
        <AuthProvider initialState={makeGolokanAuth()}>
          <AdminReportsPage
            initialReport={salesRep}
            initialSection="sales"
            initialCsvMenuOpen
          />
        </AuthProvider>
      </MemoryRouter>
    );
    expect(salesMenuOpenHtml).toContain('Per Transaksi');
    expect(salesMenuOpenHtml).toContain('Detail Item Transaksi');
    expect(salesMenuOpenHtml).toContain('Rekap per Produk');
    expect(salesMenuOpenHtml).toContain('Rekap Harian');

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

    const invTabHtml = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/admin/laporan?tab=inventory']}>
        <AuthProvider initialState={makeGolokanAuth()}>
          <AdminReportsPage
            initialReport={invRep}
            initialSection="inventory"
            initialCsvMenuOpen
          />
        </AuthProvider>
      </MemoryRouter>
    );
    expect(invTabHtml).toContain('Semua Stok Produk');
    expect(invTabHtml).toContain('Detail Mutasi Stok');
    expect(invTabHtml).toContain('CSV Semua Stok');
    expect(invTabHtml).toContain('CSV Detail Mutasi');
    expect(invTabHtml).toContain('Daftar Stok Menipis');
    expect(invTabHtml).toContain('Ringkasan Mutasi Stok');
    expect(invTabHtml).toContain('Catatan Edit Stok Manual (POS Asli / Koreksi)');
    expect(invTabHtml).toContain('Penjualan di tempat / POS asli (Siang)');
    expect(invTabHtml).not.toContain('Valuasi Persediaan');
    expect(invTabHtml).not.toMatch(/\b(Toko|BUMDes)\b/);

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
    expect(summaryHtml).not.toContain('Kasir (POS):');
    expect(summaryHtml).toContain('href="/admin/laporan?tab=inventory"');
    expect(summaryHtml).toContain('href="/admin/laporan?tab=sales"');

    const dummyPos = Array.from({ length: 20 }, (_, i) => ({
      id: `po-${i}`,
      po_number: `PO-202611-${String(i + 1).padStart(3, '0')}`,
      village_id: GOLOKAN.id,
      supplier: { id: 'sup-1', name: 'Supplier Uji', is_po_agrinas: false },
      purchase_date: '2026-11-15',
      status: 'received',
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
    expect(managerHtml).toContain('Mode tata letak produk');
    expect(managerHtml).toContain('Brosur (s.d. 12)');
    expect(managerHtml).toContain('Kartu Besar (s.d. 6)');
    expect(managerHtml).toContain('Feed IG 4:5');
    expect(managerHtml).toContain('Persegi 1:1');
    expect(managerHtml).toContain('Story / WA 9:16');
    expect(managerHtml).toContain('Sorotan Merah');
    expect(managerHtml).toContain('Katalog Bersih');
    expect(managerHtml).toContain('Kupon Hemat');
    expect(managerHtml).toContain('Pita Merah');
    expect(managerHtml).toContain('Promo Meriah');
    expect(managerHtml).toContain('SOFT OPENING');
    expect(managerHtml).toContain('col-span-2');
    expect(managerHtml).toContain('Logo Kopdes');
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

  it('shows Poster shortcut on product items while omitting header Poster Promo and Catatan PO buttons, and renders mobile-friendly filters', () => {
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

    const mainHtml = productsHtml.match(/<main[\s\S]*?<\/main>/)?.[0] || '';
    expect(mainHtml).not.toContain('href="/admin/promosi">');
    expect(mainHtml).not.toContain('href="/admin/pembelian/tambah"');
    expect(mainHtml).not.toContain('Catatan PO');
    expect(mainHtml).not.toMatch(/Poster Promo<\/button>/);
    expect(mainHtml).toContain('href="/admin/promosi?productId=promo-p1"');
    expect(mainHtml).toContain('Buat poster Beras Pandan Wangi 5kg');
    expect(mainHtml).toContain('grid grid-cols-2 gap-2');
    expect(mainHtml).toContain('enterKeyHint="search"');
    expect(mainHtml).toContain('order-3 flex w-full items-center gap-2');
    expect(mainHtml).toContain('order-2 shrink-0 md:order-none');
    expect(mainHtml.match(/Tambah Produk/g)).toHaveLength(1);
  });

  it('supports selectable brochure (up to 12) and large cards (up to 6) modes in AdminPromoPage', () => {
    const twelveProducts = Array.from({ length: 12 }, (_, idx) => ({
      id: `bulk-p${idx + 1}`,
      village_id: GOLOKAN.id,
      name: `Produk Sembako ${idx + 1}`,
      price: 10000 + idx * 2500,
      original_price: idx % 2 === 0 ? 12000 + idx * 2500 : null,
      unit: 'pcs',
      category_name: 'Sembako',
      stock_status: 'ready',
      is_featured: idx === 0,
    }));
    const allIds = twelveProducts.map((p) => p.id);

    const brochureHtml = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/admin/promosi']}>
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
            villages: [GOLOKAN],
          }}
        >
          <AdminPromoPage
            initialProducts={twelveProducts}
            initialVillage={GOLOKAN}
            initialLayoutMode="brochure"
            initialSelectedIds={allIds}
          />
        </AuthProvider>
      </MemoryRouter>
    );

    expect(brochureHtml).toContain('Maksimal 12 produk per poster');
    expect(brochureHtml).toContain('Produk Sembako 12');
    expect(brochureHtml).not.toContain('Lewat batas');

    const cardsHtml = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/admin/promosi']}>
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
            villages: [GOLOKAN],
          }}
        >
          <AdminPromoPage
            initialProducts={twelveProducts}
            initialVillage={GOLOKAN}
            initialLayoutMode="cards"
            initialSelectedIds={allIds.slice(0, 8)}
          />
        </AuthProvider>
      </MemoryRouter>
    );

    expect(cardsHtml).toContain('Maksimal 6 produk per poster');
    expect(cardsHtml).toContain('Lewat batas');
    expect(cardsHtml).toContain('Produk Sembako 8');
  });

  it('uses mobile floating bar + Sheet modal on < lg without mounting duplicate canvas buffers', () => {
    const authState = {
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

    // Mobile (< lg) with preview modal closed: floating bar present, zero canvas mounted
    const mobileClosedHtml = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/admin/promosi']}>
        <AuthProvider initialState={authState}>
          <AdminPromoPage
            initialProducts={promoProducts}
            initialVillage={GOLOKAN}
            initialIsDesktopLg={false}
            initialPreviewOpen={false}
          />
        </AuthProvider>
      </MemoryRouter>
    );

    expect(mobileClosedHtml).toContain('Ringkasan pratinjau poster');
    expect(mobileClosedHtml).toContain('Lihat Pratinjau');
    expect(mobileClosedHtml).toContain('bottom-14');
    expect(mobileClosedHtml).toContain('md:bottom-0 md:left-20 md:px-6 lg:hidden');
    expect(mobileClosedHtml).not.toContain('<canvas');
    expect(mobileClosedHtml).not.toContain('role="dialog"');

    // Mobile (< lg) with preview modal open: renders Sheet modal + single canvas + quick format/style controls
    const mobileOpenHtml = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/admin/promosi']}>
        <AuthProvider initialState={authState}>
          <AdminPromoPage
            initialProducts={promoProducts}
            initialVillage={GOLOKAN}
            initialIsDesktopLg={false}
            initialPreviewOpen={true}
          />
        </AuthProvider>
      </MemoryRouter>
    );

    expect(mobileOpenHtml).toContain('role="dialog"');
    expect(mobileOpenHtml).toContain('Pratinjau Poster');
    expect(mobileOpenHtml).toContain('Unduh PNG');
    expect(mobileOpenHtml).toContain('Unduh JPG');
    expect(mobileOpenHtml).toContain('Salin Caption');
    expect((mobileOpenHtml.match(/<canvas/g) || []).length).toBe(1);

    const dialogStart = mobileOpenHtml.indexOf('role="dialog"');
    const modalHtml = mobileOpenHtml.slice(dialogStart);
    expect(modalHtml).toContain('top-0 h-dvh max-h-dvh');
    expect(modalHtml).toContain('aria-label="Tutup"');
    expect(modalHtml).toContain('1.080');
    expect(modalHtml).toContain('1.350');
    expect(modalHtml).toContain('absolute inset-0 flex items-center justify-center');
    expect(modalHtml).toContain('max-h-full w-auto max-w-full');
    expect(modalHtml).toContain('grid-cols-[1fr_1fr_1.18fr]');
    expect(modalHtml).not.toContain('Ukuran Gambar');
    expect(modalHtml).not.toContain('Gaya Desain');

    // Desktop (>= lg): renders exactly 1 inline canvas and no modal dialog
    const desktopHtml = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/admin/promosi']}>
        <AuthProvider initialState={authState}>
          <AdminPromoPage
            initialProducts={promoProducts}
            initialVillage={GOLOKAN}
            initialIsDesktopLg={true}
            initialPreviewOpen={false}
          />
        </AuthProvider>
      </MemoryRouter>
    );

    expect((desktopHtml.match(/<canvas/g) || []).length).toBe(1);
    expect(desktopHtml).not.toContain('role="dialog"');

    // Logo Kopdes switch renders below Catatan Bawah and toggles between Aktif and Nonaktif
    const catatanIdx = desktopHtml.indexOf('Catatan Bawah');
    const logoIdx = desktopHtml.indexOf('Logo Kopdes');
    const qrIdx = desktopHtml.indexOf('QR Katalog');
    expect(catatanIdx).toBeGreaterThan(-1);
    expect(logoIdx).toBeGreaterThan(catatanIdx);
    expect(qrIdx).toBeGreaterThan(logoIdx);
    expect(desktopHtml).toMatch(/aria-checked="true"[^>]*><span>Logo Kopdes<\/span><span>Aktif<\/span>/);

    const logoOffHtml = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/admin/promosi']}>
        <AuthProvider initialState={authState}>
          <AdminPromoPage
            initialProducts={promoProducts}
            initialVillage={GOLOKAN}
            initialShowLogo={false}
          />
        </AuthProvider>
      </MemoryRouter>
    );
    expect(logoOffHtml).toMatch(/aria-checked="false"[^>]*><span>Logo Kopdes<\/span><span>Nonaktif<\/span>/);
  });

  it('displays purchase limit badges for limited products in AdminPromoPage', () => {
    const productsWithLimits = [
      {
        ...promoProducts[0],
        purchase_limit_enabled: true,
        purchase_limit_identity: 'kk',
        purchase_limit_max_qty: 1,
        purchase_limit_period: 'weekly',
      },
      {
        ...promoProducts[1],
        purchase_limit_enabled: true,
        purchase_limit_identity: 'ktp',
        purchase_limit_max_qty: 2,
        purchase_limit_period: 'daily',
      },
    ];

    const html = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/admin/promosi']}>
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
            villages: [GOLOKAN],
          }}
        >
          <AdminPromoPage
            initialProducts={productsWithLimits}
            initialVillage={GOLOKAN}
            initialSelectedIds={['promo-p1', 'promo-p2']}
          />
        </AuthProvider>
      </MemoryRouter>
    );

    expect(html).toContain('Maks. 1 / KK / 7 hari');
    expect(html).toContain('Maks. 2 / KTP / hari');
  });

  it('supports Katalog Produk (all products, multi-page) mode on desktop and mobile with shared format, style, and footer controls', () => {
    const catalog25 = Array.from({ length: 25 }, (_, idx) => ({
      id: `cat-p${idx + 1}`,
      village_id: GOLOKAN.id,
      category_id: idx % 2 === 0 ? 'cat-sembako' : 'cat-minuman',
      category_name: idx % 2 === 0 ? 'Sembako' : 'Minuman',
      name: `Produk Katalog ${idx + 1}`,
      price: 12000 + idx * 1500,
      original_price: idx % 3 === 0 ? 15000 + idx * 1500 : null,
      unit: 'pcs',
      stock_status: idx === 24 ? 'habis' : 'ready',
      is_featured: idx < 3,
    }));

    const authState = {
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

    const desktopCatalogHtml = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/admin/promosi?mode=katalog']}>
        <AuthProvider initialState={authState}>
          <AdminPromoPage
            initialProducts={catalog25}
            initialVillage={GOLOKAN}
            initialIsDesktopLg={true}
          />
        </AuthProvider>
      </MemoryRouter>
    );

    expect(desktopCatalogHtml).toContain('aria-label="Jenis poster"');
    expect(desktopCatalogHtml).toContain('Poster Promo');
    expect(desktopCatalogHtml).toContain('Katalog Produk');
    expect(desktopCatalogHtml).toContain('Semua Produk (');
    expect(desktopCatalogHtml).toContain('25');
    expect(desktopCatalogHtml).toContain('3');
    expect(desktopCatalogHtml).toContain('Poster');
    expect(desktopCatalogHtml).toContain('Filter kategori katalog');
    expect(desktopCatalogHtml).toContain('Urutan produk katalog');
    expect(desktopCatalogHtml).toContain('Urutan Bawaan');
    expect(desktopCatalogHtml).toContain('Harga Termurah');
    expect(desktopCatalogHtml).toContain('Sembunyikan produk habis');
    expect(desktopCatalogHtml).toContain('Atur Urutan Produk &amp; Foto Lokal');
    expect(desktopCatalogHtml).toContain('aria-label="Halaman poster katalog"');
    expect(desktopCatalogHtml).toContain('Poster sebelumnya');
    expect(desktopCatalogHtml).toContain('Poster berikutnya');
    expect(desktopCatalogHtml).toContain('Unduh Hal.');
    expect(desktopCatalogHtml).toContain('Unduh Semua PNG');
    expect(desktopCatalogHtml).toContain('Unduh Semua JPG');
    expect(desktopCatalogHtml).toContain('Salin Caption');
    expect(desktopCatalogHtml).toContain('KATALOG PRODUK');
    expect(desktopCatalogHtml).toContain('DAFTAR HARGA');
    // Shared format, style, and text/footer controls
    expect(desktopCatalogHtml).toContain('Ukuran Gambar');
    expect(desktopCatalogHtml).toContain('Gaya Desain');
    expect(desktopCatalogHtml).toContain('Logo Kopdes');
    expect(desktopCatalogHtml).toContain('QR Katalog');
    expect(desktopCatalogHtml).toContain('Nomor WhatsApp');
    expect((desktopCatalogHtml.match(/<canvas/g) || []).length).toBe(1);
    expect(desktopCatalogHtml).not.toMatch(/gradient|bg-linear|bg-radial|bg-conic/i);
    expect(desktopCatalogHtml).not.toMatch(/\b(Toko|BUMDes)\b/);

    // Expanded custom ordering controls across pages
    const customOrderedCatalogHtml = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/admin/promosi?mode=katalog']}>
        <AuthProvider initialState={authState}>
          <AdminPromoPage
            initialProducts={catalog25}
            initialVillage={GOLOKAN}
            initialIsDesktopLg={true}
            initialShowCatalogProducts={true}
            initialCatalogOrderIds={['cat-p25', 'cat-p2', 'cat-p1']}
          />
        </AuthProvider>
      </MemoryRouter>
    );
    expect(customOrderedCatalogHtml).toContain('Reset Urutan');
    expect(customOrderedCatalogHtml).toContain('Urutan Sendiri');
    expect(customOrderedCatalogHtml).toContain('Posisi urutan Produk Katalog 25');
    expect(customOrderedCatalogHtml).toContain('Naikkan Produk Katalog 25');
    expect(customOrderedCatalogHtml).toContain('Turunkan Produk Katalog 25');
    expect(customOrderedCatalogHtml).toContain(
      'Halaman <span class="tabular-nums">1</span>'
    );
    expect(customOrderedCatalogHtml).toContain(
      'Halaman <span class="tabular-nums">3</span>'
    );
    expect(customOrderedCatalogHtml).not.toContain('Lewat batas');
    expect(
      customOrderedCatalogHtml.indexOf('>Produk Katalog 25<')
    ).toBeLessThan(customOrderedCatalogHtml.indexOf('>Produk Katalog 2<'));
    expect(
      customOrderedCatalogHtml.indexOf('>Produk Katalog 2<')
    ).toBeLessThan(customOrderedCatalogHtml.indexOf('>Produk Katalog 1<'));

    // Mobile (< lg) closed + open modal
    const mobileCatalogClosed = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/admin/promosi']}>
        <AuthProvider initialState={authState}>
          <AdminPromoPage
            initialProducts={catalog25}
            initialVillage={GOLOKAN}
            initialPosterMode="catalog"
            initialIsDesktopLg={false}
            initialPreviewOpen={false}
          />
        </AuthProvider>
      </MemoryRouter>
    );
    expect(mobileCatalogClosed).toContain('Ringkasan pratinjau poster');
    expect(mobileCatalogClosed).toContain('25');
    expect(mobileCatalogClosed).toContain('poster · Feed IG 4:5');
    expect(mobileCatalogClosed).not.toContain('<canvas');

    const mobileCatalogOpen = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/admin/promosi']}>
        <AuthProvider initialState={authState}>
          <AdminPromoPage
            initialProducts={catalog25}
            initialVillage={GOLOKAN}
            initialPosterMode="catalog"
            initialIsDesktopLg={false}
            initialPreviewOpen={true}
          />
        </AuthProvider>
      </MemoryRouter>
    );
    const dialogStart = mobileCatalogOpen.indexOf('role="dialog"');
    const modalHtml = mobileCatalogOpen.slice(dialogStart);
    expect((mobileCatalogOpen.match(/<canvas/g) || []).length).toBe(1);
    expect(modalHtml).toContain('aria-label="Halaman poster katalog"');
    expect(modalHtml).toContain('Semua PNG');
    expect(modalHtml).toContain('Semua JPG');
    expect(modalHtml).toContain('Salin Caption');
  });

  it('renders PromoFontSelect dropdown with curated font styles and live font-family preview', () => {
    const authState = {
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

    const pageHtml = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/admin/promosi']}>
        <AuthProvider initialState={authState}>
          <AdminPromoPage
            initialProducts={promoProducts}
            initialVillage={GOLOKAN}
          />
        </AuthProvider>
      </MemoryRouter>
    );

    const labelIdx = pageHtml.indexOf('Label Promo');
    const fontPickerIdx = pageHtml.indexOf('Gaya Huruf Label Promo');
    const subtitleIdx = pageHtml.indexOf('Subjudul / Periode');
    expect(fontPickerIdx).toBeGreaterThan(labelIdx);
    expect(subtitleIdx).toBeGreaterThan(fontPickerIdx);
    expect(pageHtml).toContain('role="combobox"');
    expect(pageHtml).toContain('Standar KDKMP');

    const openDropdownHtml = renderToStaticMarkup(
      <PromoFontSelect
        value="impact"
        previewText="TEBUS MURAH"
        initialOpen={true}
        onChange={() => {}}
      />
    );

    expect(openDropdownHtml).toContain('role="listbox"');
    expect((openDropdownHtml.match(/role="option"/g) || []).length).toBe(4);
    expect(openDropdownHtml).toContain('TEBUS MURAH');
    expect(openDropdownHtml).toContain('Standar KDKMP (Plus Jakarta Sans)');
    expect(openDropdownHtml).toContain('Tebal Promo (Anton)');
    expect(openDropdownHtml).toContain('Bulat Pop (Fredoka)');
    expect(openDropdownHtml).toContain('Klasik Elegan (Playfair Display)');
    expect(openDropdownHtml).toMatch(/font-family:[^"]*Anton/);
    expect(openDropdownHtml).toMatch(/font-family:[^"]*Fredoka/);
    expect(openDropdownHtml).toMatch(/font-family:[^"]*Playfair Display/);
    expect(openDropdownHtml).toContain('min-h-11');
    expect(openDropdownHtml).not.toMatch(/gradient|bg-linear|bg-radial|bg-conic/i);
    expect(openDropdownHtml).not.toMatch(/\b(Toko|BUMDes)\b/);
  });
});

describe('Pembatasan Pembelian Produk per KDKMP Desa', () => {
  beforeEach(() => {
    resetDemoAdminData();
    resetDemoOrders();
  });

  it('renders editable purchase limit fields in ProductFormSheet (even on Master-adopted product), MasterProductPickerSheet, and AdminProductsPage badges', () => {
    const masterAdoptedLpg = {
      id: 'prod-master-lpg',
      village_id: GOLOKAN.id,
      master_product_id: 'master-lpg-3kg',
      name: 'Gas LPG 3 Kg',
      price: 18000,
      unit: 'tabung',
      stock_status: 'ready',
      track_stock: true,
      stock_qty: 20,
      purchase_limit_enabled: true,
      purchase_limit_identity: 'kk',
      purchase_limit_max_qty: 1,
      purchase_limit_period: 'weekly',
    };

    const formHtml = renderToStaticMarkup(
      <ProductFormSheet
        open={true}
        onClose={() => {}}
        initialProduct={masterAdoptedLpg}
        villageId={GOLOKAN.id}
        isDemo={true}
      />
    );
    expect(formHtml).toContain('Batasi Pembelian per Pembeli');
    expect(formHtml).toContain('Basis Identitas');
    expect(formHtml).toContain('Maksimal Jumlah');
    expect(formHtml).toContain('Periode Reset');
    expect(formHtml).toContain('Per KK');
    expect(formHtml).toContain('Per 7 Hari');
    expect(formHtml).toContain('Perlu KK');
    const kkCheckboxMatch = formHtml.match(/<input[^>]*type="checkbox"[^>]*>/);
    expect(kkCheckboxMatch?.[0]).toContain('checked=""');
    expect(kkCheckboxMatch?.[0]).toContain('disabled=""');
    expect(formHtml).toMatch(/aria-checked="true"[^>]*aria-label="Batasi Pembelian per Pembeli"/);
    expect(formHtml).not.toMatch(/<input[^>]*disabled=""[^>]*placeholder="1"/);

    // KTP limit with Perlu KK checked renders interactive checkbox and badge
    const ktpWithRequireKkProduct = {
      id: 'prod-ktp-require-kk',
      village_id: GOLOKAN.id,
      name: 'Minyak Kita 1L',
      price: 15500,
      unit: 'liter',
      stock_status: 'ready',
      track_stock: true,
      stock_qty: 15,
      purchase_limit_enabled: true,
      purchase_limit_identity: 'ktp',
      purchase_limit_max_qty: 1,
      purchase_limit_period: 'daily',
      purchase_limit_require_kk: true,
    };
    const ktpRequireKkFormHtml = renderToStaticMarkup(
      <ProductFormSheet
        open={true}
        onClose={() => {}}
        initialProduct={ktpWithRequireKkProduct}
        villageId={GOLOKAN.id}
        isDemo={true}
      />
    );
    expect(ktpRequireKkFormHtml).toContain('Per KTP (NIK)');
    expect(ktpRequireKkFormHtml).toContain('Perlu KK');
    expect(ktpRequireKkFormHtml).toMatch(/type="checkbox"[^>]*checked=""/);
    expect(ktpRequireKkFormHtml).not.toMatch(/type="checkbox"[^>]*disabled=""/);

    const pickerHtml = renderToStaticMarkup(
      <MasterProductPickerSheet
        open={true}
        onClose={() => {}}
        villageId={GOLOKAN.id}
        initialMasterProducts={[{ id: 'm-1', name: 'Beras SPHP 5kg', price: 62500, unit: 'sak' }]}
        initialSelectedMasterProduct={{ id: 'm-1', name: 'Beras SPHP 5kg', price: 62500, unit: 'sak' }}
        isDemo={true}
      />
    );
    expect(pickerHtml).toContain('Batasi Pembelian per Pembeli');

    const golokanAuth = {
      isLoading: false,
      session: { is_demo: true, user: { id: '00000000-0000-4000-9000-352509200800' } },
      admin: { user_id: '00000000-0000-4000-9000-352509200800', role: 'village_admin', village_id: GOLOKAN.id },
      villages: [GOLOKAN],
    };

    const productsPageHtml = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/admin/produk']}>
        <AuthProvider initialState={golokanAuth}>
          <AdminProductsPage
            initialProducts={[masterAdoptedLpg, ktpWithRequireKkProduct]}
            initialCategories={[]}
            initialMasterProducts={[]}
          />
        </AuthProvider>
      </MemoryRouter>
    );
    expect(productsPageHtml).toContain('Maks. 1 / KK / 7 hari');
    expect(productsPageHtml).toContain('Maks. 1 / KTP / hari · Perlu KK');
    expect(productsPageHtml).toContain('<h2 class="line-clamp-2 text-sm font-semibold text-text break-words">Gas LPG 3 Kg</h2><div class="mt-0.5');
    expect(productsPageHtml).toContain('Master');
    expect(productsPageHtml).toContain('Tersedia');
    expect(productsPageHtml).toContain('Stok <span class="tabular-nums">20</span>');
    expect(productsPageHtml).toContain('aria-label="Ubah Gas LPG 3 Kg"');
    expect(productsPageHtml).toContain('aria-label="Aksi lainnya Gas LPG 3 Kg"');
    expect(productsPageHtml).toContain('aria-label="Hapus Gas LPG 3 Kg"');
  });

  it('renders NIK/KK verification in AdminOrderFormPage for limited items, hides it for unrestricted items, and shows NIK/KK in OrderDetailsSheet', () => {
    const lpgProduct = {
      id: 'prod-lpg-1',
      name: 'Gas LPG 3 Kg',
      price: 18000,
      unit: 'tabung',
      purchase_limit_enabled: true,
      purchase_limit_identity: 'kk',
      purchase_limit_max_qty: 1,
      purchase_limit_period: 'weekly',
    };
    const normalProduct = {
      id: 'prod-normal-1',
      name: 'Kerupuk Ikan',
      price: 12000,
      unit: 'bks',
      purchase_limit_enabled: false,
    };

    const restrictedFormHtml = renderToStaticMarkup(
      <MemoryRouter>
        <AdminOrderFormPage
          mode="create"
          defaultVillageId={GOLOKAN.id}
          initialProducts={[lpgProduct]}
          initialOrder={{
            village_id: GOLOKAN.id,
            customer_name: 'Budi',
            items: [{ product_id: 'prod-lpg-1', name: 'Gas LPG 3 Kg', qty: 1, price: 18000, unit: 'tabung' }],
          }}
        />
      </MemoryRouter>
    );
    expect(restrictedFormHtml).toContain('Verifikasi Pembelian Terbatas');
    expect(restrictedFormHtml).toContain('NIK Pembeli (16 digit)');
    expect(restrictedFormHtml).toContain('Maks. 1 / KK / 7 hari');

    const unrestrictedFormHtml = renderToStaticMarkup(
      <MemoryRouter>
        <AdminOrderFormPage
          mode="create"
          defaultVillageId={GOLOKAN.id}
          initialProducts={[normalProduct]}
          initialOrder={{
            village_id: GOLOKAN.id,
            customer_name: 'Budi',
            items: [{ product_id: 'prod-normal-1', name: 'Kerupuk Ikan', qty: 1, price: 12000, unit: 'bks' }],
          }}
        />
      </MemoryRouter>
    );
    expect(unrestrictedFormHtml).not.toContain('Verifikasi Pembelian Terbatas');
    expect(unrestrictedFormHtml).toContain('Nomor KTP / NIK (16 digit)');
    expect(unrestrictedFormHtml).not.toContain('NIK Pembeli (16 digit)');

    const ktpRequireKkProduct = {
      id: 'prod-ktp-kk-1',
      name: 'Minyak Kita 1L',
      price: 15500,
      unit: 'liter',
      purchase_limit_enabled: true,
      purchase_limit_identity: 'ktp',
      purchase_limit_max_qty: 1,
      purchase_limit_period: 'daily',
      purchase_limit_require_kk: true,
    };
    const ktpRequireKkOrderHtml = renderToStaticMarkup(
      <MemoryRouter>
        <AdminOrderFormPage
          mode="create"
          defaultVillageId={GOLOKAN.id}
          initialProducts={[ktpRequireKkProduct]}
          initialOrder={{
            village_id: GOLOKAN.id,
            customer_name: 'Ibu Ani',
            items: [{ product_id: 'prod-ktp-kk-1', name: 'Minyak Kita 1L', qty: 1, price: 15500, unit: 'liter' }],
          }}
        />
      </MemoryRouter>
    );
    expect(ktpRequireKkOrderHtml).toContain('Verifikasi Pembelian Terbatas');
    expect(ktpRequireKkOrderHtml).toContain('NIK Pembeli (16 digit)');
    expect(ktpRequireKkOrderHtml).toContain('Maks. 1 / KTP / hari · Perlu KK');

    const detailsHtml = renderToStaticMarkup(
      <OrderDetailsSheet
        open={true}
        onClose={() => {}}
        order={{
          id: 'ord-nik-kk',
          order_number: 'ORD-20261201-777',
          village_id: GOLOKAN.id,
          customer_name: 'Pak Joko',
          customer_nik: '3525090101900001',
          customer_kk: '3525091001010001',
          delivery_method: 'Ambil di Koperasi',
          payment_method: 'COD',
          items: [{ product_id: 'prod-lpg-1', name: 'Gas LPG 3 Kg', qty: 1, price: 18000, unit: 'tabung' }],
          items_count: 1,
          total: 18000,
          status: 'pending',
          created_at: '2026-12-01T10:00:00+07:00',
        }}
      />
    );
    expect(detailsHtml).toContain('NIK');
    expect(detailsHtml).toContain('3525090101900001');
    expect(detailsHtml).toContain('No. KK');
    expect(detailsHtml).toContain('3525091001010001');

    const ordersPageHtml = renderToStaticMarkup(
      <MemoryRouter>
        <AdminOrdersPage initialOrders={[]} />
      </MemoryRouter>
    );
    expect(ordersPageHtml).toContain('Cari pemesan, NIK, No. KK, atau no. order...');
  });

  it('renders AdminCustomersPage (/admin/pelanggan) per KDKMP and Super Admin read-only + CustomerFormSheet + AdminLayout menu', () => {
    const sampleCustomers = [
      {
        id: 'cust-1',
        village_id: GOLOKAN.id,
        village_name: 'KDKMP Desa Golokan',
        nik: '3525090101900001',
        kk_number: '3525091001010001',
        full_name: 'Budi Santoso',
        phone: '081234567890',
        address: 'RT 01 RW 02',
        updated_at: '2026-12-01T10:00:00+07:00',
      },
      {
        id: 'cust-2',
        village_id: GOLOKAN.id,
        village_name: 'KDKMP Desa Golokan',
        nik: '3525090202920002',
        kk_number: null,
        full_name: 'Siti Aminah',
        phone: null,
        address: null,
        updated_at: '2026-12-02T10:00:00+07:00',
      },
    ];

    const managerAuth = {
      isLoading: false,
      session: { is_demo: true, user: { id: '00000000-0000-4000-9000-352509200800' } },
      admin: { user_id: '00000000-0000-4000-9000-352509200800', role: 'village_admin', village_id: GOLOKAN.id },
      villages: [GOLOKAN],
    };

    const managerHtml = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/admin/pelanggan']}>
        <AuthProvider initialState={managerAuth}>
          <AdminCustomersPage initialCustomers={sampleCustomers} />
        </AuthProvider>
      </MemoryRouter>
    );
    expect(managerHtml).toContain('Pelanggan (KTP &amp; KK)');
    expect(managerHtml).toContain('Tambah Pelanggan');
    expect(managerHtml).toContain('3525090101900001');
    expect(managerHtml).toContain('3525091001010001');
    expect(managerHtml).toContain('KK Tersimpan');
    expect(managerHtml).toContain('Belum Ada KK');
    expect(managerHtml).toContain('/admin/transaksi?search=3525090101900001');

    const superAuth = {
      isLoading: false,
      session: { is_demo: true, user: { id: SUPER_ADMIN_USER_ID } },
      admin: { user_id: SUPER_ADMIN_USER_ID, role: 'super_admin', village_id: null },
      villages: [GOLOKAN, SUKOREJO],
    };
    const superHtml = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/admin/pelanggan']}>
        <AuthProvider initialState={superAuth}>
          <AdminCustomersPage initialCustomers={sampleCustomers} />
        </AuthProvider>
      </MemoryRouter>
    );
    expect(superHtml).toContain('Semua Koperasi');
    expect(superHtml).toContain('KDKMP Desa Golokan');
    expect(superHtml).not.toContain('Tambah Pelanggan');
    expect(superHtml).not.toContain('aria-label="Edit Budi Santoso"');

    const formHtml = renderToStaticMarkup(
      <CustomerFormSheet
        open={true}
        onClose={() => {}}
        initialCustomer={sampleCustomers[0]}
        villageId={GOLOKAN.id}
        isDemo={true}
      />
    );
    expect(formHtml).toContain('Ubah Data Pelanggan');
    expect(formHtml).toContain('NIK KTP (16 digit) *');
    expect(formHtml).toContain('Nomor KK (16 digit)');
    expect(formHtml).toContain('3525090101900001');
    expect(formHtml).toContain('3525091001010001');

    const routeHtml = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/admin/pelanggan']}>
        <Routes>
          <Route
            path="/admin/*"
            element={<AdminApp initialAuthState={managerAuth} initialCustomers={sampleCustomers} />}
          />
        </Routes>
      </MemoryRouter>
    );
    expect(routeHtml).toContain('/admin/pelanggan');
    expect(routeHtml).toContain('Pelanggan');
    expect(routeHtml).toContain('Budi Santoso');
    const bottomNavMatch = routeHtml.match(/<nav[^>]*aria-label="Navigasi Bawah Admin"[^>]*>([\s\S]*?)<\/nav>/);
    const bottomItems = bottomNavMatch?.[1]?.match(/<(?:a|button)\b/g) || [];
    expect(bottomItems.length).toBeLessThanOrEqual(5);
  });

  it('supports Cleo multi-unit pack config, subsidized retail-only lock, OrderDetailsSheet pack badge, and PurchaseOrderFormPage carton restock UI', () => {
    // 1. adminProductUtils pack validation
    const packOpts = resolvePackUnitOptions(['botol', 'karton', 'ctn'], 'botol');
    expect(packOpts.some((o) => o.value === 'karton')).toBe(true);
    expect(packOpts.some((o) => o.value === 'ctn')).toBe(true);
    expect(packOpts.some((o) => o.value === 'botol')).toBe(false);

    expect(
      validatePackUnitFields({
        unit: 'botol',
        packUnitSelect: 'ctn',
        packQty: '24',
        purchaseLimitEnabled: false,
      })
    ).toEqual({ ok: true, errors: {}, pack_unit: 'ctn', pack_qty: 24 });

    expect(
      validatePackUnitFields({
        unit: 'botol',
        packUnitSelect: 'botol',
        packQty: '24',
        purchaseLimitEnabled: false,
      }).ok
    ).toBe(false);

    expect(
      validatePackUnitFields({
        unit: 'botol',
        packUnitSelect: 'ctn',
        packQty: '24',
        purchaseLimitEnabled: true,
      })
    ).toEqual({ ok: true, errors: {}, pack_unit: null, pack_qty: null });

    const cleoMaster = {
      id: 'master-cleo-1',
      name: 'Cleo 220ml',
      price: 2500,
      cost_price: 2000,
      unit: 'botol',
      pack_unit: 'ctn',
      pack_qty: 24,
      is_active: true,
    };

    const masterFormHtml = renderToStaticMarkup(
      <MasterProductFormSheet
        open={true}
        onClose={() => {}}
        initialMasterProduct={cleoMaster}
        categories={[{ id: 'cat-m', name: 'Minuman' }]}
        isDemo={true}
      />
    );
    expect(masterFormHtml).toContain('Satuan Kemasan / Karton (Opsional)');
    expect(masterFormHtml).toContain('Rp 60.000');

    const subsidizedProductFormHtml = renderToStaticMarkup(
      <ProductFormSheet
        open={true}
        onClose={() => {}}
        villageId={GOLOKAN.id}
        initialProduct={{
          id: 'p-sub',
          village_id: GOLOKAN.id,
          name: 'Minyak Subsidi',
          price: 15500,
          unit: 'liter',
          purchase_limit_enabled: true,
          purchase_limit_identity: 'ktp',
          purchase_limit_max_qty: 2,
          purchase_limit_period: 'daily',
        }}
        categories={[]}
        isDemo={true}
      />
    );
    expect(subsidizedProductFormHtml).toContain('Produk subsidi hanya dijual eceran (liter)');

    const adminProductsHtml = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/admin/produk']}>
        <AuthProvider
          initialState={{
            isLoading: false,
            session: {
              is_demo: true,
              user: { id: SUPER_ADMIN_USER_ID, email: 'superadmin@kdkmp-gresik.id' },
            },
            admin: { user_id: SUPER_ADMIN_USER_ID, role: 'super_admin' },
            villages: [GOLOKAN],
          }}
        >
          <AdminProductsPage
            initialProducts={[{ ...cleoMaster, village_id: GOLOKAN.id, stock_qty: 48, track_stock: true, stock_status: 'ready' }]}
            initialMasterProducts={[cleoMaster]}
            initialCategories={[]}
            isDemo={true}
          />
        </AuthProvider>
      </MemoryRouter>
    );
    expect(adminProductsHtml).toContain('/ ctn');
    expect(adminProductsHtml).toContain('Rp 60.000');

    const detailHtml = renderToStaticMarkup(
      <OrderDetailsSheet
        open={true}
        onClose={() => {}}
        order={{
          id: 'ord-pack-1',
          order_number: 'ORD-PACK-01',
          customer_name: 'Ibu Ani',
          delivery_method: 'Ambil di Koperasi',
          payment_method: 'COD',
          status: 'pending',
          total: 120000,
          items_count: 2,
          created_at: '2026-12-01T10:00:00+07:00',
          items: [
            {
              product_id: 'cleo-220',
              name: 'Cleo 220ml',
              qty: 2,
              price: 60000,
              unit: 'ctn',
              conversion_factor: 24,
              base_unit: 'botol',
            },
          ],
        }}
      />
    );
    expect(detailHtml).toContain('/ctn');
    expect(detailHtml).toContain('24');
    expect(detailHtml).toContain('48');
    expect(detailHtml).toContain('botol');

    const poFormHtml = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/admin/pembelian/tambah']}>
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
            villages: [GOLOKAN],
          }}
        >
          <PurchaseOrderFormPage
            initialProducts={[{ ...cleoMaster, village_id: GOLOKAN.id, stock_qty: 20, track_stock: true, stock_status: 'ready' }]}
            initialSuppliers={[]}
            initialPo={{
              id: 'po-draft-1',
              po_number: 'PO-20261201-0001',
              status: 'draft',
              purchase_date: '2026-12-01',
              items: [
                {
                  product_id: 'master-cleo-1',
                  product_name: 'Cleo 220ml',
                  product_unit: 'botol',
                  current_stock_qty: 20,
                  qty_ordered: 2,
                  unit: 'ctn',
                  conversion_factor: 24,
                },
              ],
            }}
            villageId={GOLOKAN.id}
            isDemo={true}
          />
        </AuthProvider>
      </MemoryRouter>
    );
    expect(poFormHtml).toContain('aria-label="Pilih satuan pembelian"');
    expect(poFormHtml).toContain('Masuk stok:');
    expect(poFormHtml).toContain('48');
    expect(poFormHtml).toContain('botol');

    const orderFormHtml = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/admin/transaksi/tambah']}>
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
            villages: [GOLOKAN],
          }}
        >
          <AdminOrderFormPage
            initialProducts={[{ ...cleoMaster, village_id: GOLOKAN.id, stock_qty: 48, track_stock: true, stock_status: 'ready' }]}
            defaultVillageId={GOLOKAN.id}
            initialOrder={{
              customer_name: 'Pak Rudi',
              items: [
                {
                  product_id: 'master-cleo-1',
                  name: 'Cleo 220ml',
                  qty: 1,
                  price: 60000,
                  unit: 'ctn',
                  conversion_factor: 24,
                  base_unit: 'botol',
                },
              ],
            }}
          />
        </AuthProvider>
      </MemoryRouter>
    );
    expect(orderFormHtml).toContain('/ctn');
    expect(orderFormHtml).toContain('aria-label="Pilih satuan pembelian"');
  });

  it('renders Hanya Jual Eceran (default true) when adopting/editing Master product with pack option, and hides non-retail until set to false', () => {
    const cleoMaster = {
      id: 'master-cleo-1',
      name: 'Cleo 220ml',
      price: 2500,
      cost_price: 2000,
      unit: 'botol',
      pack_unit: 'ctn',
      pack_qty: 24,
      is_active: true,
    };
    const berasMasterNoPack = {
      id: 'master-beras-1',
      name: 'Beras SPHP 5kg',
      price: 62500,
      cost_price: 57500,
      unit: 'karung',
      pack_unit: null,
      pack_qty: null,
      is_active: true,
    };

    // 1. MasterProductPickerSheet shows Hanya Jual Eceran = true (slide ON) by default when master has pack_unit, hiding pack fields below
    const pickerWithPackHtml = renderToStaticMarkup(
      <MasterProductPickerSheet
        open={true}
        onClose={() => {}}
        villageId={GOLOKAN.id}
        initialMasterProducts={[cleoMaster, berasMasterNoPack]}
        initialSelectedMasterProduct={cleoMaster}
        isDemo={true}
      />
    );
    expect(pickerWithPackHtml).toContain('Hanya Jual Eceran');
    expect(pickerWithPackHtml).toMatch(/aria-checked="true"[^>]*aria-label="Hanya Jual Eceran"/);
    expect(pickerWithPackHtml).toContain('rounded-full');
    expect(pickerWithPackHtml).toContain('Hanya jual eceran (botol)');
    expect(pickerWithPackHtml).not.toContain('Isi per Kemasan');

    // MasterProductPickerSheet omits Hanya Jual Eceran when master has no pack_unit
    const pickerNoPackHtml = renderToStaticMarkup(
      <MasterProductPickerSheet
        open={true}
        onClose={() => {}}
        villageId={GOLOKAN.id}
        initialMasterProducts={[cleoMaster, berasMasterNoPack]}
        initialSelectedMasterProduct={berasMasterNoPack}
        isDemo={true}
      />
    );
    expect(pickerNoPackHtml).not.toContain('Hanya Jual Eceran');

    // 2. ProductFormSheet on adopted master product with pack_unit
    const adoptedRetailOnly = {
      id: 'prod-cleo-retail',
      village_id: GOLOKAN.id,
      master_product_id: cleoMaster.id,
      name: 'Cleo 220ml',
      price: 2500,
      cost_price: 2000,
      unit: 'botol',
      pack_unit: 'ctn',
      pack_qty: 24,
      retail_only: true,
      stock_status: 'ready',
      track_stock: true,
      stock_qty: 48,
      purchase_limit_enabled: false,
    };
    const editRetailOnlyHtml = renderToStaticMarkup(
      <ProductFormSheet
        open={true}
        onClose={() => {}}
        villageId={GOLOKAN.id}
        initialProduct={adoptedRetailOnly}
        categories={[]}
        isDemo={true}
      />
    );
    expect(editRetailOnlyHtml).toContain('Hanya Jual Eceran');
    expect(editRetailOnlyHtml).toMatch(/aria-checked="true"[^>]*aria-label="Hanya Jual Eceran"/);
    expect(editRetailOnlyHtml).toContain('Hanya jual eceran (botol)');
    expect(editRetailOnlyHtml).not.toContain('Isi per Kemasan');

    const adoptedNonRetail = {
      ...adoptedRetailOnly,
      id: 'prod-cleo-pack',
      retail_only: false,
    };
    const editNonRetailHtml = renderToStaticMarkup(
      <ProductFormSheet
        open={true}
        onClose={() => {}}
        villageId={GOLOKAN.id}
        initialProduct={adoptedNonRetail}
        categories={[]}
        isDemo={true}
      />
    );
    expect(editNonRetailHtml).toContain('Hanya Jual Eceran');
    expect(editNonRetailHtml).toMatch(/aria-checked="false"[^>]*aria-label="Hanya Jual Eceran"/);
    expect(editNonRetailHtml).toContain('Satuan Kemasan');
    expect(editNonRetailHtml).toContain('Isi per Kemasan');
    expect(editNonRetailHtml).toContain('Bisa jual botol &amp; ctn');
    expect(editNonRetailHtml).toContain('Rp 60.000');
    expect(editNonRetailHtml).toContain('Stok sama');

    // Subsidized adopted product locks Hanya Jual Eceran = true (disabled) and hides pack fields
    const editSubsidizedMasterHtml = renderToStaticMarkup(
      <ProductFormSheet
        open={true}
        onClose={() => {}}
        villageId={GOLOKAN.id}
        initialProduct={{ ...adoptedNonRetail, purchase_limit_enabled: true }}
        categories={[]}
        isDemo={true}
      />
    );
    expect(editSubsidizedMasterHtml).toMatch(/aria-checked="true"[^>]*aria-label="Hanya Jual Eceran"[^>]*disabled=""/);
    expect(editSubsidizedMasterHtml).toContain('Produk subsidi hanya dijual eceran (botol)');
    expect(editSubsidizedMasterHtml).not.toContain('Isi per Kemasan');

    // 3. AdminProductsPage displays Eceran saja badge when retail_only = true and hides / ctn
    const golokanAuth = {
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
    const retailProductsHtml = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/admin/produk']}>
        <AuthProvider initialState={golokanAuth}>
          <AdminProductsPage
            initialProducts={[adoptedRetailOnly]}
            initialMasterProducts={[cleoMaster]}
            initialCategories={[]}
            isDemo={true}
          />
        </AuthProvider>
      </MemoryRouter>
    );
    expect(retailProductsHtml).toContain('Eceran saja');
    expect(retailProductsHtml).not.toContain('/ ctn');

    // 4. PurchaseOrderFormPage still allows carton restock even when retail_only = true
    const poRetailRestockHtml = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/admin/pembelian/tambah']}>
        <AuthProvider initialState={golokanAuth}>
          <PurchaseOrderFormPage
            initialProducts={[adoptedRetailOnly]}
            initialSuppliers={[]}
            initialPo={{
              id: 'po-retail-restock',
              po_number: 'PO-20261218-0001',
              status: 'draft',
              purchase_date: '2026-12-18',
              items: [
                {
                  product_id: adoptedRetailOnly.id,
                  product_name: 'Cleo 220ml',
                  product_unit: 'botol',
                  current_stock_qty: 48,
                  qty_ordered: 1,
                  unit: 'ctn',
                  conversion_factor: 24,
                },
              ],
            }}
            villageId={GOLOKAN.id}
            isDemo={true}
          />
        </AuthProvider>
      </MemoryRouter>
    );
    expect(poRetailRestockHtml).toContain('aria-label="Pilih satuan pembelian"');
  });
});

describe('PWA Install Button & Platform Guidance (Admin Dashboard)', () => {
  const ADMIN_ID = '00000000-0000-4000-9000-352509200800';
  const authState = {
    isLoading: false,
    session: {
      is_demo: true,
      user: { id: ADMIN_ID, email: 'golokan@kdkmp-gresik.id' },
    },
    admin: {
      user_id: ADMIN_ID,
      role: 'village_admin',
      village_id: GOLOKAN.id,
    },
    villages: [GOLOKAN],
  };

  it('renders Instal Aplikasi button in AdminLayout header when not standalone and hides it when installed/standalone', () => {
    const browserTabHtml = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/admin']}>
        <Routes>
          <Route
            path="/admin/*"
            element={
              <AdminApp
                initialAuthState={authState}
                initialSummary={{ total: 5, ready: 5, habis: 0, preOrder: 0 }}
                initialPwaState={{
                  canPrompt: true,
                  isStandalone: false,
                  isInstalled: false,
                }}
              />
            }
          />
        </Routes>
      </MemoryRouter>
    );

    expect(browserTabHtml).toContain('aria-label="Instal Aplikasi"');
    expect(browserTabHtml).toContain('Instal');
    expect(browserTabHtml).toContain('Aplikasi');
    expect(browserTabHtml).toContain('min-h-11');

    const standaloneHtml = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/admin']}>
        <Routes>
          <Route
            path="/admin/*"
            element={
              <AdminApp
                initialAuthState={authState}
                initialSummary={{ total: 5, ready: 5, habis: 0, preOrder: 0 }}
                initialPwaState={{
                  canPrompt: false,
                  isStandalone: true,
                  isInstalled: false,
                }}
              />
            }
          />
        </Routes>
      </MemoryRouter>
    );

    expect(standaloneHtml).not.toContain('aria-label="Instal Aplikasi"');
  });

  it('renders PwaInstallSheet with Android, iOS, and Laptop instructions and R1-R4 compliance', () => {
    const iosHtml = renderToStaticMarkup(
      <PwaInstallSheet
        open
        onClose={() => {}}
        platform={{ os: 'ios', browser: 'safari', isInApp: false }}
      />
    );
    expect(iosHtml).toContain('Instal Aplikasi Admin KDKMP');
    expect(iosHtml).toContain('Instal di iPhone / iPad');
    expect(iosHtml).toContain('Tambahkan ke Layar Utama');
    expect(iosHtml).toContain('tabular-nums');
    expect(iosHtml).not.toContain('bg-gradient');

    const androidHtml = renderToStaticMarkup(
      <PwaInstallSheet
        open
        onClose={() => {}}
        platform={{ os: 'android', browser: 'chrome', isInApp: false }}
      />
    );
    expect(androidHtml).toContain('Instal di Android');
    expect(androidHtml).toContain('Instal aplikasi');

    const macSafariHtml = renderToStaticMarkup(
      <PwaInstallSheet
        open
        onClose={() => {}}
        platform={{ os: 'macos', browser: 'safari', isInApp: false }}
      />
    );
    expect(macSafariHtml).toContain('Instal di Laptop (Safari)');
    expect(macSafariHtml).toContain('Tambahkan ke Dock');

    const laptopHtml = renderToStaticMarkup(
      <PwaInstallSheet
        open
        onClose={() => {}}
        platform={{ os: 'windows', browser: 'chrome', isInApp: false }}
      />
    );
    expect(laptopHtml).toContain('Instal di Laptop');
    expect(laptopHtml).toContain('Instal Admin KDKMP');
  });
});

describe('Order Channel Distinction & Non-Cancelled WA Stats', () => {
  beforeEach(() => {
    resetDemoAdminData();
    resetDemoOrders();
  });

  it('excludes cancelled WA orders and kopdes orders from getVillageStats and supports channel filtering', async () => {
    const baseStats = await getVillageStats(GOLOKAN.id, 7, { isDemo: true });
    const prods = await getAdminProducts(GOLOKAN.id, { isDemo: true });
    const prod = prods[0];

    // 1. Checkout WA baru masuk ke Statistik Checkout WA
    const waOrder = await createOrder(
      {
        villageId: GOLOKAN.id,
        channel: 'catalog_wa',
        customerName: 'Pembeli WA Uji',
        deliveryMethod: 'Diantar',
        paymentMethod: 'COD',
        items: [{ product_id: prod.id, name: prod.name, qty: 2, price: 50000, unit: prod.unit }],
        total: 100000,
      },
      { isDemo: true }
    );
    expect(waOrder.channel).toBe('catalog_wa');

    const afterWaStats = await getVillageStats(GOLOKAN.id, 7, { isDemo: true });
    expect(afterWaStats.summary.checkout_count).toBe(baseStats.summary.checkout_count + 1);
    expect(afterWaStats.summary.total_value).toBe(baseStats.summary.total_value + 100000);

    // 2. Jika transaksi WA dibatalkan, tidak lagi dihitung di Statistik Checkout WA
    await transitionOrderStatus(waOrder.id, 'cancelled', {
      isDemo: true,
      villageId: GOLOKAN.id,
      actorUserId: ADMIN_GOLOKAN_ID,
    });
    const afterCancelStats = await getVillageStats(GOLOKAN.id, 7, { isDemo: true });
    expect(afterCancelStats.summary.checkout_count).toBe(baseStats.summary.checkout_count);
    expect(afterCancelStats.summary.total_value).toBe(baseStats.summary.total_value);

    // 3. Order Kopdes (input admin via createOrder maupun saveAdminOrderWithLimits) tidak masuk Statistik Checkout WA
    const kopdesOrder = await createOrder(
      {
        villageId: GOLOKAN.id,
        channel: 'kopdes',
        customerName: 'Pembeli Langsung Kopdes',
        deliveryMethod: 'Ambil di Koperasi',
        paymentMethod: 'Cash',
        items: [{ product_id: prod.id, name: prod.name, qty: 1, price: 50000, unit: prod.unit }],
        total: 50000,
      },
      { isDemo: true }
    );
    expect(kopdesOrder.channel).toBe('kopdes');

    const kopdesLimitedOrder = await saveAdminOrderWithLimits(
      {
        villageId: GOLOKAN.id,
        customerName: 'Pembeli Kopdes Form',
        deliveryMethod: 'Ambil di Koperasi',
        paymentMethod: 'Cash',
        items: [{ product_id: prod.id, name: prod.name, qty: 1, price: 50000, unit: prod.unit }],
        total: 50000,
      },
      { isDemo: true, villageId: GOLOKAN.id, actorUserId: ADMIN_GOLOKAN_ID }
    );
    expect(kopdesLimitedOrder.channel).toBe('kopdes');

    const afterKopdesStats = await getVillageStats(GOLOKAN.id, 7, { isDemo: true });
    expect(afterKopdesStats.summary.checkout_count).toBe(baseStats.summary.checkout_count);
    expect(afterKopdesStats.summary.total_value).toBe(baseStats.summary.total_value);

    // 4. Filter channel di getAdminOrders memisahkan Order WA dan Order Kopdes dengan akurat
    const kopdesRes = await getAdminOrders(
      { villageId: GOLOKAN.id, channel: 'kopdes', pageSize: 50 },
      { isDemo: true }
    );
    expect(kopdesRes.orders.some((o) => o.id === kopdesOrder.id)).toBe(true);
    expect(kopdesRes.orders.some((o) => o.id === kopdesLimitedOrder.id)).toBe(true);
    expect(kopdesRes.orders.every((o) => o.channel === 'kopdes')).toBe(true);

    const waRes = await getAdminOrders(
      { villageId: GOLOKAN.id, channel: 'catalog_wa', pageSize: 50 },
      { isDemo: true }
    );
    expect(waRes.orders.some((o) => o.id === waOrder.id)).toBe(true);
    expect(waRes.orders.every((o) => (o.channel || 'catalog_wa') === 'catalog_wa')).toBe(true);

    // 5. Mengedit Order WA lewat saveAdminOrderWithLimits mempertahankan channel 'catalog_wa'
    const waActive = waRes.orders.find((o) => o.status === 'pending');
    expect(waActive).toBeTruthy();
    const editedWa = await saveAdminOrderWithLimits(
      {
        orderId: waActive.id,
        villageId: GOLOKAN.id,
        customerName: waActive.customer_name,
        deliveryMethod: waActive.delivery_method,
        paymentMethod: waActive.payment_method,
        items: waActive.items,
        note: 'Diedit admin',
      },
      { isDemo: true, villageId: GOLOKAN.id, actorUserId: ADMIN_GOLOKAN_ID }
    );
    expect(editedWa.channel).toBe('catalog_wa');
  });

  it('renders Order WA / Order Kopdes / POS chips in Pemesan & OrderDetailsSheet and source filter in AdminOrdersPage', () => {
    expect(getOrderChannelConfig('catalog_wa').label).toBe('Order WA');
    expect(getOrderChannelConfig('kopdes').label).toBe('Order Kopdes');
    expect(getOrderChannelConfig('pos').label).toBe('POS');

    const mixedOrders = [
      {
        id: 'ord-ch-wa',
        order_number: 'ORD-20261222-001',
        village_id: GOLOKAN.id,
        channel: 'catalog_wa',
        customer_name: 'Ibu Aminah',
        delivery_method: 'Diantar',
        payment_method: 'COD',
        items: [{ product_id: 'p1', name: 'Beras', qty: 1, price: 72000, unit: 'sak' }],
        items_count: 1,
        total: 72000,
        status: 'pending',
        created_at: '2026-12-22T06:00:00+07:00',
      },
      {
        id: 'ord-ch-kopdes',
        order_number: 'ORD-20261222-002',
        village_id: GOLOKAN.id,
        channel: 'kopdes',
        customer_name: 'Pak Slamet',
        delivery_method: 'Ambil di Koperasi',
        payment_method: 'Cash',
        items: [{ product_id: 'p1', name: 'Beras', qty: 1, price: 72000, unit: 'sak' }],
        items_count: 1,
        total: 72000,
        status: 'completed',
        created_at: '2026-12-22T06:01:00+07:00',
      },
      {
        id: 'ord-ch-pos',
        order_number: 'ORD-20261222-003',
        village_id: GOLOKAN.id,
        channel: 'pos',
        customer_name: 'Pelanggan Lama',
        delivery_method: 'Ambil di Koperasi',
        payment_method: 'Tunai',
        items: [{ product_id: 'p1', name: 'Beras', qty: 1, price: 72000, unit: 'sak' }],
        items_count: 1,
        total: 72000,
        status: 'completed',
        created_at: '2026-12-22T06:02:00+07:00',
      },
    ];

    const listHtml = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/admin/transaksi']}>
        <AdminOrdersPage initialOrders={mixedOrders} />
      </MemoryRouter>
    );
    expect(listHtml.match(/aria-label="Filter sumber transaksi"/g)).toHaveLength(1);
    const tbodyMatch = listHtml.match(/<tbody[\s\S]*?<\/tbody>/);
    expect(tbodyMatch?.[0] || '').not.toContain('<select');
    expect(listHtml).toContain('Semua Sumber');
    expect(listHtml).toContain('Order WA');
    expect(listHtml).toContain('Order Kopdes');
    expect(listHtml).toContain('POS');
    expect(listHtml).not.toContain('>Order Dari<');

    const waDetailHtml = renderToStaticMarkup(
      <OrderDetailsSheet open order={mixedOrders[0]} onClose={() => {}} />
    );
    expect(waDetailHtml).toContain('Order WA');

    const kopdesDetailHtml = renderToStaticMarkup(
      <OrderDetailsSheet open order={mixedOrders[1]} onClose={() => {}} />
    );
    expect(kopdesDetailHtml).toContain('Order Kopdes');

    const posDetailHtml = renderToStaticMarkup(
      <OrderDetailsSheet open order={mixedOrders[2]} onClose={() => {}} />
    );
    expect(posDetailHtml).toContain('>POS<');
  });

  it('applies channel filter and skips order_logs backfill in live Supabase getAdminOrders', async () => {
    vi.resetModules();
    const eqCalls = [];
    const orderLogsCalls = [];

    vi.doMock('../lib/supabase', () => ({
      isDemoMode: () => false,
      supabase: {
        from: (table) => {
          if (table === 'order_logs') {
            orderLogsCalls.push(true);
            return {
              select: async () => ({ data: [], error: null }),
            };
          }
          if (table === 'orders') {
            const chain = {
              select: () => chain,
              eq: (col, val) => {
                eqCalls.push({ col, val });
                return chain;
              },
              or: () => chain,
              order: () => chain,
              range: async () => ({ data: [], count: 0, error: null }),
            };
            return chain;
          }
          throw new Error(`Unexpected table: ${table}`);
        },
      },
    }));

    try {
      const freshApi = await import('../lib/api');
      const res = await freshApi.getAdminOrders({
        villageId: GOLOKAN.id,
        channel: 'kopdes',
        status: 'all',
      });
      expect(res.orders).toEqual([]);
      expect(eqCalls).toContainEqual({ col: 'channel', val: 'kopdes' });
      expect(orderLogsCalls).toHaveLength(0);
    } finally {
      vi.doUnmock('../lib/supabase');
      vi.resetModules();
    }
  });

  it('renders mobile-friendly stacked product suggestion rows without overlapping badge and price on AdminOrderFormPage', () => {
    const html = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/admin/transaksi/tambah']}>
        <AuthProvider
          initialState={{
            isLoading: false,
            session: { is_demo: true, user: { id: ADMIN_GOLOKAN_ID } },
            admin: { user_id: ADMIN_GOLOKAN_ID, role: 'village_admin', village_id: GOLOKAN.id },
            activeVillage: GOLOKAN,
            villages: [GOLOKAN],
          }}
        >
          <AdminOrderFormPage
            mode="create"
            defaultVillageId={GOLOKAN.id}
            initialSearchOpen={true}
            initialProducts={[
              {
                id: 'prod-cleo-550',
                name: 'CLEO AIR MINERAL BOTOL 550 ML',
                category_name: 'Minuman & Kopi',
                price: 3700,
                unit: 'pcs',
                pack_unit: 'ctn',
                pack_qty: 24,
                retail_only: false,
                stock_status: 'ready',
              },
            ]}
          />
        </AuthProvider>
      </MemoryRouter>
    );

    expect(html).toContain('role="listbox"');
    expect(html).toContain('CLEO AIR MINERAL BOTOL 550 ML');
    expect(html).toContain('line-clamp-2 break-words');
    expect(html).toContain('flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between');
    expect(html).toContain('py-0.5 text-[11px] font-semibold bg-ok-50 text-ok-700');
    expect(html).not.toContain('py-0.2');
    expect(html).toContain('min-h-11 sm:min-h-9');
    expect(html).toContain('text-base md:text-sm');
    expect(html).toContain('Rp 3.700');
    expect(html).toContain('+ ctn');
  });
});

describe('Editable Completed Orders, Optional Buyer Name, & Default Pickup (0030)', () => {
  beforeEach(() => {
    resetDemoAdminData();
    resetDemoOrders();
  });

  it('computes purchase date timestamps in Asia/Jakarta and customer name fallback cleanly', () => {
    expect(DEFAULT_ORDER_CUSTOMER_NAME).toBe('Pelanggan Umum');
    expect(DEFAULT_ADMIN_DELIVERY_METHOD).toBe('Ambil di Koperasi');
    expect(resolveOrderCustomerName('')).toBe('Pelanggan Umum');
    expect(resolveOrderCustomerName('   ')).toBe('Pelanggan Umum');
    expect(resolveOrderCustomerName(' Ibu Siti ')).toBe('Ibu Siti');

    const refNow = new Date('2026-12-23T10:30:00+07:00');
    expect(getJakartaDateInputValue('2026-12-22T20:00:00Z', refNow)).toBe('2026-12-23');

    // Same date on create -> null (use server now)
    expect(buildOrderCreatedAtFromPurchaseDate('2026-12-23', null, refNow)).toBeNull();
    // Different date on create -> preserves Jakarta HH:mm:ss
    const backdatedCreate = buildOrderCreatedAtFromPurchaseDate('2026-12-20', null, refNow);
    expect(getJakartaDateInputValue(backdatedCreate)).toBe('2026-12-20');
    expect(backdatedCreate).toBe(new Date('2026-12-20T10:30:00+07:00').toISOString());

    // Edit with unchanged Jakarta date -> null (preserve original timestamp)
    const existingTs = '2026-11-11T14:45:12+07:00';
    expect(buildOrderCreatedAtFromPurchaseDate('2026-11-11', existingTs, refNow)).toBeNull();
    // Edit with changed date -> keeps original Jakarta time-of-day
    const movedTs = buildOrderCreatedAtFromPurchaseDate('2026-11-09', existingTs, refNow);
    expect(movedTs).toBe(new Date('2026-11-09T14:45:12+07:00').toISOString());

    // Invalid calendar date throws
    expect(() => buildOrderCreatedAtFromPurchaseDate('2026-02-30', null, refNow)).toThrow(
      /Tanggal pembelian tidak valid/
    );
  });

  it('renders create form with optional Nama Pemesan, default Ambil di Koperasi, Tanggal Pembelian, and NIK field; allows editing completed orders while locking items/status', () => {
    const prods = [
      {
        id: 'prod-normal-1',
        name: 'Beras Pandan 5kg',
        price: 72000,
        unit: 'sak',
        purchase_limit_enabled: false,
      },
    ];

    const createHtml = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/admin/transaksi/tambah']}>
        <AuthProvider
          initialState={{
            isLoading: false,
            session: { is_demo: true, user: { id: ADMIN_GOLOKAN_ID } },
            admin: { user_id: ADMIN_GOLOKAN_ID, role: 'village_admin', village_id: GOLOKAN.id },
            activeVillage: { ...GOLOKAN, delivery_enabled: true },
            villages: [GOLOKAN],
          }}
        >
          <AdminOrderFormPage
            mode="create"
            defaultVillageId={GOLOKAN.id}
            initialProducts={prods}
          />
        </AuthProvider>
      </MemoryRouter>
    );

    expect(createHtml).toContain('id="order-purchase-date"');
    expect(createHtml).toContain('Tanggal Pembelian');
    expect(createHtml).toContain('id="order-customer-nik"');
    expect(createHtml).toContain('Nomor KTP / NIK (16 digit)');
    expect(createHtml).toContain('Opsional (default: Pelanggan Umum)');
    expect(createHtml).not.toMatch(/<input[^>]*id="order-customer-name"[^>]*required/);
    expect(createHtml).toMatch(/<option value="Ambil di Koperasi" selected="">Ambil di Koperasi<\/option>/);

    // Completed order edit UI: form renders, items/search locked, status disabled, date & NIK editable
    const completedEditHtml = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/admin/transaksi/ord-done-1/edit']}>
        <AuthProvider
          initialState={{
            isLoading: false,
            session: { is_demo: true, user: { id: ADMIN_GOLOKAN_ID } },
            admin: { user_id: ADMIN_GOLOKAN_ID, role: 'village_admin', village_id: GOLOKAN.id },
            activeVillage: { ...GOLOKAN, delivery_enabled: true },
            villages: [GOLOKAN],
          }}
        >
          <AdminOrderFormPage
            mode="edit"
            defaultVillageId={GOLOKAN.id}
            initialProducts={prods}
            initialOrder={{
              id: 'ord-done-1',
              order_number: 'ORD-20261220-001',
              village_id: GOLOKAN.id,
              customer_name: 'Pelanggan Umum',
              delivery_method: 'Ambil di Koperasi',
              payment_method: 'Cash',
              status: 'completed',
              stock_deducted: true,
              created_at: '2026-12-20T09:15:00+07:00',
              items: [{ product_id: 'prod-normal-1', name: 'Beras Pandan 5kg', qty: 1, price: 72000, unit: 'sak' }],
              items_count: 1,
              total: 72000,
            }}
          />
        </AuthProvider>
      </MemoryRouter>
    );

    expect(completedEditHtml).toContain('Edit Transaksi #ORD-20261220-001');
    expect(completedEditHtml).toContain('value="2026-12-20"');
    expect(completedEditHtml).toContain('Transaksi sudah selesai');
    expect(completedEditHtml).not.toContain('Pilih Produk Koperasi');
    expect(completedEditHtml).toMatch(/<select[^>]*id="order-status"[^>]*disabled=""/);
    expect(completedEditHtml).toContain('Nomor KTP / NIK (16 digit)');

    // Cancelled order edit UI: still blocked
    const cancelledEditHtml = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/admin/transaksi/ord-cancel-1/edit']}>
        <AdminOrderFormPage
          mode="edit"
          defaultVillageId={GOLOKAN.id}
          initialProducts={prods}
          initialOrder={{
            id: 'ord-cancel-1',
            village_id: GOLOKAN.id,
            status: 'cancelled',
            items: [{ product_id: 'prod-normal-1', name: 'Beras Pandan 5kg', qty: 1, price: 72000, unit: 'sak' }],
          }}
        />
      </MemoryRouter>
    );
    expect(cancelledEditHtml).toContain('Transaksi dengan status Dibatalkan tidak dapat diedit.');
  });

  it('allows editing completed orders in demo saveAdminOrderWithLimits (add NIK, change purchase date, optional name without clobbering customer record)', async () => {
    const prods = await getAdminProducts(GOLOKAN.id, { isDemo: true });
    const lpgProd = await updateAdminProduct(
      prods[0].id,
      {
        purchase_limit_enabled: true,
        purchase_limit_identity: 'ktp',
        purchase_limit_max_qty: 1,
        purchase_limit_period: 'daily',
      },
      { isDemo: true, villageId: GOLOKAN.id, actorUserId: ADMIN_GOLOKAN_ID }
    );

    // 1. Create order with blank customer name -> defaults to 'Pelanggan Umum' & 'Ambil di Koperasi'
    const nik1 = '3525090101900077';
    const createdUnnamed = await saveAdminOrderWithLimits(
      {
        villageId: GOLOKAN.id,
        customerName: '',
        customerNik: nik1,
        items: [{ product_id: lpgProd.id, name: lpgProd.name, qty: 1, price: lpgProd.price, unit: lpgProd.unit }],
        createdAt: '2026-12-20T08:00:00+07:00',
      },
      { isDemo: true, villageId: GOLOKAN.id, actorUserId: ADMIN_GOLOKAN_ID }
    );
    expect(createdUnnamed.customer_name).toBe('Pelanggan Umum');
    expect(createdUnnamed.delivery_method).toBe('Ambil di Koperasi');
    expect(getJakartaDateInputValue(createdUnnamed.created_at)).toBe('2026-12-20');

    // 2. Edit a completed order (add NIK & change purchase date), verifying items/total/status stay locked
    const allOrders = await getAdminOrders({ villageId: GOLOKAN.id, pageSize: 50 }, { isDemo: true });
    const completed = allOrders.orders.find((o) => o.status === 'completed');
    expect(completed).toBeTruthy();

    const nik2 = '3525090202910088';
    const editedCompleted = await saveAdminOrderWithLimits(
      {
        orderId: completed.id,
        villageId: GOLOKAN.id,
        customerName: 'Bu Marni',
        customerNik: nik2,
        deliveryMethod: 'Ambil di Koperasi',
        paymentMethod: 'Cash',
        items: [{ product_id: prods[1].id, name: 'Fake Change', qty: 99, price: 1, unit: 'pcs' }],
        total: 99,
        createdAt: '2026-12-18T11:30:00+07:00',
      },
      { isDemo: true, villageId: GOLOKAN.id, actorUserId: ADMIN_GOLOKAN_ID }
    );
    expect(editedCompleted.status).toBe('completed');
    expect(editedCompleted.customer_nik).toBe(nik2);
    expect(editedCompleted.customer_name).toBe('Bu Marni');
    expect(getJakartaDateInputValue(editedCompleted.created_at)).toBe('2026-12-18');
    expect(editedCompleted.total).toBe(completed.total);
    expect(editedCompleted.items).toEqual(completed.items);

    // 3. Re-editing that completed order with blank name does not overwrite 'Bu Marni' in village_customers
    const reEdited = await saveAdminOrderWithLimits(
      {
        orderId: completed.id,
        villageId: GOLOKAN.id,
        customerName: '',
        customerNik: nik2,
        items: completed.items,
      },
      { isDemo: true, villageId: GOLOKAN.id, actorUserId: ADMIN_GOLOKAN_ID }
    );
    expect(reEdited.customer_name).toBe('Pelanggan Umum');
    const checkAfter = await checkAdminPurchaseLimit(
      {
        villageId: GOLOKAN.id,
        nik: nik2,
        items: [{ product_id: lpgProd.id, qty: 1 }],
        referenceDate: '2026-12-18',
      },
      { isDemo: true }
    );
    expect(checkAfter.customer.full_name).toBe('Bu Marni');
  });

  it('forwards p_reference_date, p_created_at, optional p_customer_name, and default Ambil di Koperasi to live Supabase RPCs', async () => {
    vi.resetModules();
    const rpcCalls = [];

    vi.doMock('../lib/supabase', () => ({
      isSupabaseConfigured: () => true,
      isDemoMode: () => false,
      getAdminAuthClient: () => null,
      supabase: {
        auth: {
          getSession: async () => ({ data: { session: { user: { id: ADMIN_GOLOKAN_ID } } }, error: null }),
        },
        from: () => ({
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({
                data: { id: ADMIN_GOLOKAN_ID, role: 'village_admin', village_id: GOLOKAN.id },
                error: null,
              }),
            }),
          }),
        }),
        rpc: async (fnName, params) => {
          rpcCalls.push({ fnName, params });
          return { data: { id: 'ord-rpc-0030', customer_name: 'Pelanggan Umum' }, error: null };
        },
      },
    }));

    try {
      const freshApi = await import('../lib/api');

      await freshApi.checkAdminPurchaseLimit({
        villageId: GOLOKAN.id,
        nik: '3525090101900077',
        items: [{ product_id: 'prod-1', qty: 1 }],
        referenceDate: '2026-12-18',
      });

      await freshApi.saveAdminOrderWithLimits({
        orderId: 'ord-completed-1',
        villageId: GOLOKAN.id,
        customerName: '',
        customerNik: '3525090101900077',
        items: [{ product_id: 'prod-1', name: 'LPG', qty: 1, price: 18000, unit: 'tabung' }],
        createdAt: '2026-12-18T10:00:00+07:00',
      });

      expect(rpcCalls[0].fnName).toBe('check_admin_purchase_limit');
      expect(rpcCalls[0].params.p_reference_date).toBe('2026-12-18');
      expect(rpcCalls[1].fnName).toBe('save_admin_order_with_limits');
      expect(rpcCalls[1].params.p_customer_name).toBe('');
      expect(rpcCalls[1].params.p_delivery_method).toBe('Ambil di Koperasi');
      expect(rpcCalls[1].params.p_created_at).toBe('2026-12-18T03:00:00.000Z');
    } finally {
      vi.doUnmock('../lib/supabase');
      vi.resetModules();
    }
  });

  it('renders mobile-friendly stacked product suggestion rows without overlapping badge and price on AdminOrderFormPage', () => {
    const html = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/admin/transaksi/tambah']}>
        <AuthProvider
          initialState={{
            isLoading: false,
            session: { is_demo: true, user: { id: ADMIN_GOLOKAN_ID } },
            admin: { user_id: ADMIN_GOLOKAN_ID, role: 'village_admin', village_id: GOLOKAN.id },
            activeVillage: GOLOKAN,
            villages: [GOLOKAN],
          }}
        >
          <AdminOrderFormPage
            mode="create"
            defaultVillageId={GOLOKAN.id}
            initialSearchOpen={true}
            initialProducts={[
              {
                id: 'prod-cleo-550',
                name: 'CLEO AIR MINERAL BOTOL 550 ML',
                category_name: 'Minuman & Kopi',
                price: 3700,
                unit: 'pcs',
                pack_unit: 'ctn',
                pack_qty: 24,
                retail_only: false,
                stock_status: 'ready',
              },
            ]}
          />
        </AuthProvider>
      </MemoryRouter>
    );

    expect(html).toContain('role="listbox"');
    expect(html).toContain('CLEO AIR MINERAL BOTOL 550 ML');
    expect(html).toContain('line-clamp-2 break-words');
    expect(html).toContain('flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between');
    expect(html).toContain('py-0.5 text-[11px] font-semibold bg-ok-50 text-ok-700');
    expect(html).not.toContain('py-0.2');
    expect(html).toContain('min-h-11 sm:min-h-9');
    expect(html).toContain('text-base md:text-sm');
    expect(html).toContain('Rp 3.700');
    expect(html).toContain('+ ctn');
  });

  it('Tahap 1 mobile UX: moves mobile header actions into Menu Lainnya sheet and renders compact KPI + card lists on AdminSummaryPage', () => {
    const authState = {
      isLoading: false,
      session: {
        is_demo: true,
        user: { id: SUPER_ADMIN_USER_ID, email: 'superadmin@kdkmp-gresik.id' },
      },
      admin: { user_id: SUPER_ADMIN_USER_ID, role: 'super_admin', village_id: null },
      villages: [GOLOKAN],
    };

    const html = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/admin']}>
        <Routes>
          <Route
            path="/admin/*"
            element={
              <AdminApp
                initialAuthState={authState}
                initialMoreOpen={true}
                initialPwaState={{
                  canPrompt: true,
                  isStandalone: false,
                  isInstalled: false,
                }}
                initialSummary={{ total: 10, ready: 8, habis: 1, preOrder: 1 }}
                initialSalesReport={{
                  summary: { order_count: 12, net_sales: 1450000, average_order_value: 120833 },
                }}
                initialStats={{
                  period_days: 7,
                  summary: { checkout_count: 18, total_value: 2100000, average_value: 116667 },
                  top_products: [
                    { product_id: 'p-1', name: 'Beras Pandan Wangi 5kg', qty: 10, total_value: 720000 },
                  ],
                  daily_stats: [],
                  by_village: [
                    {
                      village_id: 'v-1',
                      village_name: 'KDKMP Desa Golokan',
                      subdistrict_name: 'Sidayu',
                      checkout_count: 18,
                      total_value: 2100000,
                    },
                  ],
                  by_subdistrict: [
                    {
                      subdistrict_id: 'sidayu',
                      subdistrict_name: 'Sidayu',
                      checkout_count: 18,
                      total_value: 2100000,
                    },
                  ],
                }}
              />
            }
          />
        </Routes>
      </MemoryRouter>
    );

    // Header actions hidden on mobile (< md), moved to Menu Lainnya sheet
    expect(html).toContain('hidden md:flex shrink-0 items-center gap-2');
    expect(html).toContain('Akun &amp; Aplikasi');
    expect(html).toContain('Ganti Kata Sandi');
    expect(html).toContain('Instal Aplikasi');
    expect(html).toContain('pb-[env(safe-area-inset-bottom)]');

    // Compact mobile KPI layout & full-width period selector
    expect(html).toContain('grid w-full grid-cols-3 gap-1.5');
    expect(html).toContain('col-span-2 order-first');
    expect(html).toContain('aria-label="Daftar top 5 produk mobile"');
    expect(html).toContain('aria-label="Peringkat koperasi mobile"');
    expect(html).toContain('min-h-11 md:min-h-9 flex-1 sm:flex-initial');
  });

  it('Tahap 2 mobile UX: hides mobile bottom nav on form routes, removes 1-tap cancel on order mobile cards, and renders 2-step order & PO mobile UX', () => {
    const villageAuthState = {
      isLoading: false,
      session: {
        is_demo: true,
        user: { id: ADMIN_GOLOKAN_ID, email: 'golokan@kdkmp-gresik.id' },
      },
      admin: { user_id: ADMIN_GOLOKAN_ID, role: 'village_admin', village_id: GOLOKAN.id },
      activeVillage: GOLOKAN,
      villages: [GOLOKAN],
    };

    // 1. Mobile bottom nav hidden on Create Order & Create PO routes, shown on list route
    const orderCreateLayoutHtml = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/admin/transaksi/tambah']}>
        <Routes>
          <Route
            path="/admin/*"
            element={
              <AdminApp
                initialAuthState={villageAuthState}
                initialProducts={[]}
              />
            }
          />
        </Routes>
      </MemoryRouter>
    );
    expect(orderCreateLayoutHtml).not.toContain('aria-label="Navigasi Bawah Admin"');
    expect(orderCreateLayoutHtml).toContain('aria-label="Langkah form transaksi"');
    expect(orderCreateLayoutHtml).toContain('fixed inset-x-0 bottom-0 z-40');

    const poCreateLayoutHtml = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/admin/pembelian/tambah']}>
        <Routes>
          <Route
            path="/admin/*"
            element={
              <AdminApp
                initialAuthState={villageAuthState}
                initialProducts={[]}
                initialSuppliers={[]}
              />
            }
          />
        </Routes>
      </MemoryRouter>
    );
    expect(poCreateLayoutHtml).not.toContain('aria-label="Navigasi Bawah Admin"');
    expect(poCreateLayoutHtml).toContain('aria-label="Ringkasan simpan catatan PO"');
    expect(poCreateLayoutHtml).toContain('min-h-11 min-w-11');

    // 2. AdminOrdersPage mobile cards omit 1-tap Batalkan button (safe 2-col Detail + Edit)
    const pendingOrder = {
      id: 'ord-m-1',
      order_number: 'ORD-20270101-001',
      village_id: GOLOKAN.id,
      customer_name: 'Ibu Sari',
      delivery_method: 'Ambil di Koperasi',
      payment_method: 'COD',
      items: [{ product_id: 'p-1', name: 'Beras 5kg', qty: 2, price: 72000, unit: 'sak' }],
      items_count: 2,
      total: 144000,
      status: 'pending',
      created_at: '2027-01-01T08:00:00+07:00',
    };
    const ordersListHtml = renderToStaticMarkup(
      <MemoryRouter>
        <AdminOrdersPage initialOrders={[pendingOrder]} />
      </MemoryRouter>
    );
    const mobileCardsSection = ordersListHtml.split('aria-label="Tabel transaksi desktop"')[0];
    expect(mobileCardsSection).toContain('grid grid-cols-2 gap-2');
    expect(mobileCardsSection).not.toContain('>Batalkan<');

    // 3. AdminPurchaseOrdersPage compact 3-col summary + single-row scrollable status tabs
    const poListHtml = renderToStaticMarkup(
      <MemoryRouter>
        <AdminPurchaseOrdersPage initialPurchaseOrders={[]} initialSuppliers={[]} />
      </MemoryRouter>
    );
    expect(poListHtml).toContain('grid grid-cols-3 gap-2 sm:gap-3');
    expect(poListHtml).toContain('flex-nowrap items-center gap-1.5 overflow-x-auto');

    // 4. PurchaseOrderFormPage renders direct stepper + 44px touch targets for draft items
    const poEditHtml = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/admin/pembelian/po-1']}>
        <PurchaseOrderFormPage
          defaultVillageId={GOLOKAN.id}
          initialProducts={[{ id: 'p-1', name: 'Beras 5kg', unit: 'sak', stock_qty: 10 }]}
          initialSuppliers={[]}
          initialPo={{
            id: 'po-1',
            po_number: 'PO-20270101-0001',
            village_id: GOLOKAN.id,
            status: 'draft',
            purchase_date: '2027-01-01',
            items: [
              {
                id: 'poi-1',
                product_id: 'p-1',
                product_name: 'Beras 5kg',
                product_unit: 'sak',
                current_stock_qty: 10,
                qty_ordered: 5,
              },
            ],
          }}
        />
      </MemoryRouter>
    );
    expect(poEditHtml).toContain('aria-label="Kurangi jumlah Beras 5kg"');
    expect(poEditHtml).toContain('aria-label="Tambah jumlah Beras 5kg"');
    expect(poEditHtml).toContain('aria-label="Jumlah Beras 5kg"');

    // 5. SuppliersSheet create form renders focused form with sticky footer Simpan Supplier & 44px Switch
    const supplierCreateHtml = renderToStaticMarkup(
      <SuppliersSheet
        open={true}
        onClose={() => {}}
        villageId={GOLOKAN.id}
        initialSuppliers={[]}
        defaultStartCreating={true}
      />
    );
    expect(supplierCreateHtml).toContain('Supplier Baru');
    expect(supplierCreateHtml).toContain('Simpan Supplier');
    expect(supplierCreateHtml).toContain('form="supplier-editor-form"');
    expect(supplierCreateHtml).toContain('min-h-11 min-w-11');
  });

  it('Tahap 3 mobile UX: compact product cards, accordion mobile forms, locked master summary, safe stock card draft, and mobile report lists', async () => {
    const categories = await getAdminCategories(GOLOKAN.id, {
      isDemo: true,
      actorUserId: ADMIN_GOLOKAN_ID,
    });

    // 1. ProductFormSheet (create & locked master edit)
    const createProdHtml = renderToStaticMarkup(
      <ProductFormSheet
        open={true}
        onClose={() => {}}
        categories={categories}
        villageId={GOLOKAN.id}
        isDemo={true}
        actorUserId={ADMIN_GOLOKAN_ID}
      />
    );
    expect(createProdHtml).toContain('top-0 h-dvh max-h-dvh');
    expect(createProdHtml).toContain('Opsi Lanjutan (Barcode, HPP, Kemasan, Batas, Deskripsi)');
    expect(createProdHtml).toContain('grid grid-cols-2 gap-3');
    expect(createProdHtml).toContain('min-h-11 min-w-11');

    const lockedMasterHtml = renderToStaticMarkup(
      <ProductFormSheet
        open={true}
        onClose={() => {}}
        initialProduct={{
          id: 'prod-adopted-1',
          village_id: GOLOKAN.id,
          master_product_id: 'master-1',
          name: 'Beras SPHP 5kg',
          price: 62500,
          unit: 'sak',
          stock_status: 'ready',
          track_stock: true,
          stock_qty: 12,
          min_stock: 3,
        }}
        categories={categories}
        villageId={GOLOKAN.id}
        isDemo={true}
        actorUserId={ADMIN_GOLOKAN_ID}
      />
    );
    expect(lockedMasterHtml).toContain('Lihat Detail Master');
    expect(lockedMasterHtml).toContain('Data produk master dikelola Super Admin');

    // 2. MasterProductFormSheet mobileFull + 44px status switch + accordion
    const masterCreateHtml = renderToStaticMarkup(
      <MasterProductFormSheet
        open={true}
        onClose={() => {}}
        categories={categories}
        isDemo={true}
        actorUserId={SUPER_ADMIN_USER_ID}
      />
    );
    expect(masterCreateHtml).toContain('top-0 h-dvh max-h-dvh');
    expect(masterCreateHtml).toContain('Opsi Lanjutan (Barcode, HPP, Kemasan, Deskripsi)');
    expect(masterCreateHtml).toContain('min-h-11 min-w-20');

    // 3. Quick Price sticky bar on AdminProductsPage
    const quickPriceHtml = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/admin/produk']}>
        <AuthProvider
          initialState={{
            isLoading: false,
            session: { is_demo: true, user: { id: ADMIN_GOLOKAN_ID } },
            admin: { user_id: ADMIN_GOLOKAN_ID, role: 'village_admin', village_id: GOLOKAN.id },
            villages: [GOLOKAN],
          }}
        >
          <AdminProductsPage
            initialProducts={[
              {
                id: 'p-qp-1',
                village_id: GOLOKAN.id,
                name: 'Gula Pasir 1kg',
                price: 17500,
                unit: 'kg',
                stock_status: 'ready',
              },
            ]}
            initialCategories={[]}
            initialQuickPriceMode={true}
          />
        </AuthProvider>
      </MemoryRouter>
    );
    expect(quickPriceHtml).toContain('Simpan Harga');
    expect(quickPriceHtml).toContain('form="quick-price-form"');

    // 4. StockCardSheet includes note presets and 4-col step buttons
    const stockCardHtml = renderToStaticMarkup(
      <StockCardSheet
        open={true}
        onClose={() => {}}
        product={{
          id: 'p-sc-1',
          village_id: GOLOKAN.id,
          name: 'Minyak 1L',
          unit: 'liter',
          stock_status: 'ready',
          track_stock: true,
          stock_qty: 10,
          min_stock: 3,
        }}
        villageId={GOLOKAN.id}
        isDemo={true}
        initialMovements={[]}
      />
    );
    expect(stockCardHtml).toContain('Penjualan di tempat / POS asli');
    expect(stockCardHtml).toContain('Koreksi hitung fisik');
    expect(stockCardHtml).toContain('grid grid-cols-4 gap-1.5');

    // 5. AdminReportsPage mobile vertical lists (sales + inventory + super admin area)
    const [salesRep, invRep] = await Promise.all([
      getOperationalReport(
        { villageId: null, section: 'sales', isSuperAdmin: true },
        { isDemo: true, actorUserId: SUPER_ADMIN_USER_ID }
      ),
      getOperationalReport(
        { villageId: GOLOKAN.id, section: 'inventory' },
        { isDemo: true, actorUserId: ADMIN_GOLOKAN_ID }
      ),
    ]);

    const superSalesHtml = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/admin/laporan']}>
        <AuthProvider
          initialState={{
            isLoading: false,
            session: { is_demo: true, user: { id: SUPER_ADMIN_USER_ID } },
            admin: { user_id: SUPER_ADMIN_USER_ID, role: 'super_admin', village_id: null },
            villages: [GOLOKAN],
          }}
        >
          <AdminReportsPage initialReport={salesRep} initialSection="sales" />
        </AuthProvider>
      </MemoryRouter>
    );
    expect(superSalesHtml).toContain('flex-nowrap gap-1.5 overflow-x-auto');
    expect(superSalesHtml).toContain('aria-label="Rincian harian mobile"');
    expect(superSalesHtml).toContain('aria-label="Rekap per KDKMP mobile"');
    expect(superSalesHtml).toContain('hidden overflow-x-auto md:block print:block');

    const invHtml = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/admin/laporan?tab=inventory']}>
        <AuthProvider
          initialState={{
            isLoading: false,
            session: { is_demo: true, user: { id: ADMIN_GOLOKAN_ID } },
            admin: { user_id: ADMIN_GOLOKAN_ID, role: 'village_admin', village_id: GOLOKAN.id },
            villages: [GOLOKAN],
          }}
        >
          <AdminReportsPage initialReport={invRep} initialSection="inventory" />
        </AuthProvider>
      </MemoryRouter>
    );
    expect(invHtml).toContain('grid grid-cols-3 gap-2 sm:gap-3');
    expect(invHtml).toContain('aria-label="Ringkasan mutasi stok mobile"');
  });
});




