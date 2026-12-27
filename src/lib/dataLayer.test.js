import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  driveImageUrl,
  extractStorageObjectPath,
  isGoogleDriveImageUrl,
  resolveProductImageSources,
} from './image';
import {
  applyTtlJitter,
  getCache,
  getCacheEntry,
  setCache,
  clearCache,
  invalidateCache,
  isCacheRevalidating,
  withCache,
  CACHE_BUST_PREFIX,
} from './cache';
import { isSupabaseConfigured, isDemoMode } from './supabase';
import {
  getSubdistricts,
  getVillageDirectory,
  getVillageCatalog,
  getVillageLiveStatus,
  patchCachedVillage,
  hasVillageLiveChanges,
  mergeVillageLivePatch,
  recordOrderLog,
  createOrder,
  checkPublicPurchaseLimit,
  submitPublicOrder,
  isDemoActive,
  invalidateVillageCatalogCache,
  invalidateSubdistrictCache,
  invalidatePublicCache,
} from './publicApi';
import {
  getSubdistricts as apiGetSubdistricts,
  getVillageDirectory as apiGetVillageDirectory,
  getVillageCatalog as apiGetVillageCatalog,
  recordOrderLog as apiRecordOrderLog,
  createOrder as apiCreateOrder,
  getAdminCategories,
  getAdminProducts,
  createAdminProduct,
  updateAdminProduct,
  batchUpdateAdminProductPrices,
  deleteAdminProduct,
  uploadProductImage,
  getMasterProducts,
  createMasterProduct,
  updateMasterProduct,
  adoptMasterProduct,
  adjustProductStock,
  getProductStockMovements,
  getAdminOrders,
  transitionOrderStatus,
  checkAdminPurchaseLimit,
  saveAdminOrderWithLimits,
  getAdminCustomers,
  createAdminCustomer,
  updateAdminCustomer,
  deleteAdminCustomer,
  createPoNote,
  approvePoNote,
  validateAndSanitizeVillageSettings,
  updateAdminVillageSettings,
  SUPER_ADMIN_USER_ID as API_SUPER_ADMIN_USER_ID,
  ORDER_STATUSES as API_ORDER_STATUSES,
} from './api';
import {
  SUPER_ADMIN_USER_ID as CONST_SUPER_ADMIN_USER_ID,
  ORDER_STATUSES as CONST_ORDER_STATUSES,
} from './demoConstants';
import {
  getDemoCustomersByVillage,
  getDemoStorageObject,
  resetDemoAdminData,
  resetDemoCustomers,
  resetDemoOrders,
  SUPER_ADMIN_USER_ID,
} from './demoData';

const GOLOKAN_VILLAGE_ID = '00000000-0000-4000-8000-352509200800';
const SUKOREJO_VILLAGE_ID = '00000000-0000-4000-8000-352509200100';
const ADMIN_GOLOKAN_ID = '00000000-0000-4000-9000-352509200800';
const ADMIN_SUKOREJO_ID = '00000000-0000-4000-9000-352509200100';

describe('image.js, cache.js, supabase.js & api.js (demo mode)', () => {
  beforeEach(() => {
    clearCache();
  });

  it('converts Google Drive URLs to direct lh3 image URLs', () => {
    expect(
      driveImageUrl('https://drive.google.com/file/d/1ABC123xyz/view?usp=sharing')
    ).toBe('https://lh3.googleusercontent.com/d/1ABC123xyz');

    expect(
      driveImageUrl('https://drive.google.com/uc?export=view&id=1ABC123xyz')
    ).toBe('https://lh3.googleusercontent.com/d/1ABC123xyz');

    expect(driveImageUrl('https://example.com/produk.webp')).toBe(
      'https://example.com/produk.webp'
    );
    expect(driveImageUrl('')).toBe('');

    expect(
      isGoogleDriveImageUrl('https://lh3.googleusercontent.com/d/1ABC123xyz')
    ).toBe(true);
    expect(
      isGoogleDriveImageUrl('https://abc.supabase.co/storage/v1/object/public/product-images/a.webp')
    ).toBe(false);

    expect(
      resolveProductImageSources('https://drive.google.com/file/d/1ABC123xyz/view')
    ).toEqual({
      primaryUrl: 'https://lh3.googleusercontent.com/d/1ABC123xyz=w600',
      fallbackUrl: 'https://drive.google.com/thumbnail?id=1ABC123xyz&sz=w600',
      isGoogleDrive: true,
    });

    expect(
      resolveProductImageSources(
        'https://abc.supabase.co/storage/v1/object/public/product-images/a.webp#storage=product-images/a.webp'
      )
    ).toEqual({
      primaryUrl: 'https://abc.supabase.co/storage/v1/object/public/product-images/a.webp',
      fallbackUrl: '',
      isGoogleDrive: false,
    });
  });

  it('stores, retrieves, expires, and invalidates cache with 5-minute default TTL', async () => {
    const t0 = 1_000_000;
    setCache('test:key', { hello: 'world' }, 300_000, t0);

    expect(getCache('test:key', t0 + 100_000)).toEqual({ hello: 'world' });
    expect(getCache('test:key', t0 + 300_001)).toBeUndefined();

    let calls = 0;
    const fn = async () => {
      calls += 1;
      return { count: calls };
    };

    const first = await withCache('counter:1', fn);
    const second = await withCache('counter:1', fn);
    expect(first).toEqual({ count: 1 });
    expect(second).toEqual({ count: 1 });

    invalidateCache('counter:');
    const third = await withCache('counter:1', fn);
    expect(third).toEqual({ count: 2 });
  });

  it('detects demo mode when env variables are empty or placeholder', () => {
    expect(isSupabaseConfigured('', '')).toBe(false);
    expect(
      isSupabaseConfigured(
        'https://xxxxxxxxxxxxxx.supabase.co',
        'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...'
      )
    ).toBe(false);
    expect(
      isSupabaseConfigured('https://abcxyz.supabase.co', 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.valid')
    ).toBe(true);
    expect(isDemoMode('', '')).toBe(true);
  });

  it('fetches subdistricts, village directory, and village catalog in demo mode', async () => {
    const subdistricts = await getSubdistricts({ force: true, demo: true });
    expect(subdistricts.length).toBeGreaterThanOrEqual(1);
    expect(subdistricts[0].slug).toBe('sidayu');

    const directory = await getVillageDirectory({
      kecamatan: 'sidayu',
      force: true,
      demo: true,
    });
    expect(directory).toHaveLength(2);
    expect(directory[0].slug).toBe('golokan');
    expect(directory[1].slug).toBe('sukorejo');

    const filteredDir = await getVillageDirectory({
      kecamatan: 'sidayu',
      q: 'golokan',
      demo: true,
    });
    expect(filteredDir).toHaveLength(1);
    expect(filteredDir[0].business_name).toBe('KDKMP Desa Golokan');

    const catalog = await getVillageCatalog('sidayu', 'golokan', {
      force: true,
      demo: true,
    });
    expect(catalog).not.toBeNull();
    expect(catalog.village.business_name).toBe('KDKMP Desa Golokan');
    expect(catalog.village.is_temp_closed).toBe(false);
    expect(catalog.village.temp_close_note).toBeNull();
    expect(catalog.village.delivery_fee).toBe(0);
    expect(catalog.categories).toHaveLength(4);
    expect(catalog.products).toHaveLength(10);
    for (const prod of catalog.products) {
      expect(typeof prod.stock_qty).toBe('number');
      expect(typeof prod.track_stock).toBe('boolean');
      expect('cost_price' in prod).toBe(false);
      expect('min_stock' in prod).toBe(false);
    }

    const notFoundCatalog = await getVillageCatalog('bungah', 'sukorejo', {
      force: true,
      demo: true,
    });
    expect(notFoundCatalog).toBeNull();
  });
});

describe('F2-02 operational inventory, stock ledger, and village flags', () => {
  beforeEach(() => {
    clearCache();
    resetDemoAdminData();
  });

  it('adjusts product stock atomically in demo mode, syncs stock_status, enforces tenant/role boundaries, and logs movements DESC', async () => {
    const productId = '00000000-0000-4000-8002-352509200801';
    const preOrderProductId = '00000000-0000-4000-8002-352509200808';

    const adminProds = await getAdminProducts(GOLOKAN_VILLAGE_ID, {
      demo: true,
      actorUserId: ADMIN_GOLOKAN_ID,
    });
    const beras = adminProds.find((p) => p.id === productId);
    expect(beras.cost_price).toBe(64000);
    expect(beras.stock_qty).toBe(20);
    expect(beras.min_stock).toBe(5);
    expect(beras.track_stock).toBe(true);

    // 1. Validation & RLS checks
    await expect(
      adjustProductStock(productId, -1, 'Tidak valid', {
        demo: true,
        actorUserId: ADMIN_GOLOKAN_ID,
      })
    ).rejects.toThrow('negatif');

    await expect(
      adjustProductStock(productId, 10, 'Cross-tenant', {
        demo: true,
        actorUserId: ADMIN_SUKOREJO_ID,
      })
    ).rejects.toThrow(/Akses ditolak/i);

    await expect(
      adjustProductStock(productId, 10, 'Super admin forbidden', {
        demo: true,
        actorUserId: SUPER_ADMIN_USER_ID,
      })
    ).rejects.toThrow(/Akses ditolak|Hanya manager KDKMP/i);

    // 2. Reduce tracked ready stock to 0 -> stock_status becomes 'habis'
    const zeroAdj = await adjustProductStock(productId, 0, 'Terjual habis offline', {
      demo: true,
      actorUserId: ADMIN_GOLOKAN_ID,
    });
    expect(zeroAdj.product.stock_qty).toBe(0);
    expect(zeroAdj.product.stock_status).toBe('habis');
    expect(zeroAdj.movement).toMatchObject({
      movement_type: 'manual_adjust',
      qty_before: 20,
      qty_delta: -20,
      qty_after: 0,
      unit_cost: 64000,
      note: 'Terjual habis offline',
      ref_table: 'products',
      ref_id: productId,
    });

    // 3. Restock from 0 to 12 -> stock_status returns to 'ready'
    const restockAdj = await adjustProductStock(productId, 12, 'Stok opname masuk', {
      demo: true,
      actorUserId: ADMIN_GOLOKAN_ID,
    });
    expect(restockAdj.product.stock_qty).toBe(12);
    expect(restockAdj.product.stock_status).toBe('ready');
    expect(restockAdj.movement).toMatchObject({
      movement_type: 'manual_adjust',
      qty_before: 0,
      qty_delta: 12,
      qty_after: 12,
    });

    // 4. Pre-order status stays 'pre-order' even when stock_qty === 0
    const poAdj = await adjustProductStock(preOrderProductId, 0, 'Reset PO', {
      demo: true,
      actorUserId: ADMIN_GOLOKAN_ID,
    });
    expect(poAdj.product.stock_status).toBe('pre-order');

    // 5. Ledger queries: DESC order, limit, super_admin allowed, cross-tenant blocked
    const allMovements = await getProductStockMovements(productId, {
      demo: true,
      actorUserId: ADMIN_GOLOKAN_ID,
    });
    expect(allMovements).toHaveLength(3);
    expect(allMovements[0].qty_after).toBe(12);
    expect(allMovements[1].qty_after).toBe(0);
    expect(allMovements[2].note).toBe('Stok awal demo KDKMP Golokan');

    const limitedMovements = await getProductStockMovements(productId, 2, {
      demo: true,
      actorUserId: SUPER_ADMIN_USER_ID,
      isSuperAdmin: true,
    });
    expect(limitedMovements).toHaveLength(2);
    expect(limitedMovements[0].qty_after).toBe(12);

    await expect(
      getProductStockMovements(productId, 10, {
        demo: true,
        actorUserId: ADMIN_SUKOREJO_ID,
      })
    ).rejects.toThrow(/Akses ditolak/i);
  });

  it('validates and persists is_temp_closed, temp_close_note, and delivery_fee into catalog & directory', async () => {
    expect(() =>
      validateAndSanitizeVillageSettings({
        business_name: 'KDKMP Desa Golokan',
        whatsapp_number: '6281234567801',
        opening_hour: '07:00',
        closing_hour: '20:00',
        free_delivery_min: 50000,
        temp_close_note: 'x'.repeat(121),
      })
    ).toThrow('120');

    expect(() =>
      validateAndSanitizeVillageSettings({
        business_name: 'KDKMP Desa Golokan',
        whatsapp_number: '6281234567801',
        opening_hour: '07:00',
        closing_hour: '20:00',
        free_delivery_min: 50000,
        delivery_fee: -1000,
      })
    ).toThrow('Ongkos kirim');

    const updated = await updateAdminVillageSettings(
      GOLOKAN_VILLAGE_ID,
      {
        business_name: 'KDKMP Desa Golokan',
        whatsapp_number: '6281234567801',
        opening_hour: '07:00',
        closing_hour: '20:00',
        free_delivery_min: 50000,
        delivery_note: 'Gratis ongkir min. Rp 50.000',
        is_temp_closed: true,
        temp_close_note: 'Sedang stok opname',
        delivery_fee: 4000,
      },
      { demo: true, actorUserId: ADMIN_GOLOKAN_ID }
    );

    expect(updated.is_temp_closed).toBe(true);
    expect(updated.temp_close_note).toBe('Sedang stok opname');
    expect(updated.delivery_fee).toBe(4000);

    const catalog = await getVillageCatalog('sidayu', 'golokan', {
      force: true,
      demo: true,
    });
    expect(catalog.village.is_temp_closed).toBe(true);
    expect(catalog.village.temp_close_note).toBe('Sedang stok opname');
    expect(catalog.village.delivery_fee).toBe(4000);

    const dir = await getVillageDirectory({ kecamatan: 'sidayu', force: true, demo: true });
    const golokanDir = dir.find((v) => v.id === GOLOKAN_VILLAGE_ID);
    expect(golokanDir.is_temp_closed).toBe(true);
    expect(golokanDir.temp_close_note).toBe('Sedang stok opname');
    expect(golokanDir.delivery_fee).toBe(4000);
  });

  it('invokes Supabase RPCs adjust_product_stock and get_product_stock_movements when not in demo mode', async () => {
    const productId = '00000000-0000-4000-8002-352509200801';
    const mockRpc = vi.fn(async (fnName) => {
      if (fnName === 'adjust_product_stock') {
        return {
          data: {
            product: {
              id: productId,
              village_id: GOLOKAN_VILLAGE_ID,
              name: 'Beras Pandan Wangi 5kg',
              price: 72000,
              cost_price: 64000,
              stock_status: 'ready',
              stock_qty: 25,
              min_stock: 5,
              track_stock: true,
            },
            movement: {
              id: 'mov-1',
              movement_type: 'manual_adjust',
              qty_before: 20,
              qty_delta: 5,
              qty_after: 25,
            },
          },
          error: null,
        };
      }
      if (fnName === 'get_product_stock_movements') {
        return {
          data: [
            { id: 'mov-1', movement_type: 'manual_adjust', qty_delta: 5, qty_after: 25 },
          ],
          error: null,
        };
      }
      return { data: null, error: null };
    });

    vi.resetModules();
    vi.doMock('./supabase', () => ({
      supabase: { rpc: mockRpc },
      isSupabaseConfigured: () => true,
      isDemoMode: () => false,
    }));

    try {
      const mockedApi = await import('./api');
      const res = await mockedApi.adjustProductStock(productId, 25, 'Restock gudang');
      expect(mockRpc).toHaveBeenCalledWith('adjust_product_stock', {
        p_product_id: productId,
        p_new_qty: 25,
        p_note: 'Restock gudang',
      });
      expect(res.product.stock_qty).toBe(25);
      expect(res.movement.id).toBe('mov-1');

      const movements = await mockedApi.getProductStockMovements(productId, 15);
      expect(mockRpc).toHaveBeenCalledWith('get_product_stock_movements', {
        p_product_id: productId,
        p_limit: 15,
      });
      expect(movements).toHaveLength(1);
    } finally {
      vi.doUnmock('./supabase');
      vi.resetModules();
    }
  });

  it('invokes atomic Catatan PO RPCs (create_po_note & approve_po_note) in live Supabase mode', async () => {
    const draftPoJson = {
      id: 'po-rpc-1',
      po_number: 'PO-20261115-0001',
      village_id: '00000000-0000-4000-8000-352509200800',
      supplier_id: 'sup-rpc-1',
      supplier: { id: 'sup-rpc-1', name: 'UD Berkah', is_po_agrinas: false },
      purchase_date: '2026-11-12',
      status: 'draft',
      payment_status: 'unpaid',
      total_amount: 0,
      paid_amount: 0,
      items: [
        {
          id: 'poi-1',
          po_id: 'po-rpc-1',
          product_id: 'prod-1',
          product_name: 'Beras 5kg',
          product_unit: 'karung',
          qty_ordered: 5,
          qty_received: 0,
          qty_returned: 0,
          unit_cost: 0,
          subtotal: 0,
        },
      ],
    };
    const approvedPoJson = {
      ...draftPoJson,
      status: 'received',
      received_at: '2026-11-12T10:00:00Z',
      items: [{ ...draftPoJson.items[0], qty_received: 5 }],
    };

    const mockRpc = vi.fn(async (fnName, args) => {
      if (fnName === 'create_po_note') {
        return { data: args?.p_approve ? approvedPoJson : draftPoJson, error: null };
      }
      if (fnName === 'approve_po_note') {
        return { data: approvedPoJson, error: null };
      }
      return { data: null, error: null };
    });

    vi.resetModules();
    vi.doMock('./supabase', () => ({
      supabase: { rpc: mockRpc },
      isSupabaseConfigured: () => true,
      isDemoMode: () => false,
    }));

    try {
      const mockedApi = await import('./api');

      const draft = await mockedApi.createPoNote(
        '00000000-0000-4000-8000-352509200800',
        {
          supplierId: 'sup-rpc-1',
          purchaseDate: '2026-11-12',
          items: [{ product_id: 'prod-1', qty: 5 }],
          note: 'Kirim pagi',
          approve: false,
        }
      );
      expect(mockRpc).toHaveBeenCalledWith('create_po_note', {
        p_village_id: '00000000-0000-4000-8000-352509200800',
        p_supplier_id: 'sup-rpc-1',
        p_purchase_date: '2026-11-12',
        p_items: [{ product_id: 'prod-1', qty: 5 }],
        p_note: 'Kirim pagi',
        p_approve: false,
      });
      expect(draft.po_number).toBe('PO-20261115-0001');
      expect(draft.status).toBe('draft');

      const approved = await mockedApi.approvePoNote('po-rpc-1', {
        note: 'Sudah masuk POS asli',
      });
      expect(mockRpc).toHaveBeenCalledWith('approve_po_note', {
        p_po_id: 'po-rpc-1',
        p_note: 'Sudah masuk POS asli',
      });
      expect(approved.status).toBe('received');

      await expect(
        mockedApi.createPoNote('00000000-0000-4000-8000-352509200800', {
          items: [{ product_id: '', qty: 2 }],
        })
      ).rejects.toThrow(/wajib memilih produk/i);
    } finally {
      vi.doUnmock('./supabase');
      vi.resetModules();
    }
  });

  it('persists and normalizes supplier is_po_agrinas in live Supabase mode', async () => {
    const insertedPayloads = [];
    const updatedPayloads = [];
    const mockSelectRows = [
      {
        id: 'sup-live-1',
        village_id: 'v-1',
        name: 'Supplier Agrinas Pusat',
        phone: '081234567890',
        address: 'Gresik',
        payment_term_days: 14,
        note: null,
        is_po_agrinas: true,
        is_active: true,
      },
    ];

    const mockFrom = vi.fn(() => ({
      select: vi.fn(() => ({
        order: vi.fn(() => ({
          eq: vi.fn(async () => ({ data: mockSelectRows, error: null })),
        })),
      })),
      insert: vi.fn((payload) => {
        insertedPayloads.push(payload);
        return {
          select: vi.fn(() => ({
            single: vi.fn(async () => ({
              data: { id: 'sup-live-1', ...payload },
              error: null,
            })),
          })),
        };
      }),
      update: vi.fn((payload) => {
        updatedPayloads.push(payload);
        return {
          eq: vi.fn(() => ({
            select: vi.fn(() => ({
              single: vi.fn(async () => ({
                data: { ...mockSelectRows[0], ...payload },
                error: null,
              })),
            })),
          })),
        };
      }),
    }));

    vi.resetModules();
    vi.doMock('./supabase', () => ({
      supabase: { from: mockFrom },
      isSupabaseConfigured: () => true,
      isDemoMode: () => false,
    }));

    try {
      const mockedApi = await import('./api');
      const created = await mockedApi.createAdminSupplier('v-1', {
        name: 'Supplier Agrinas Pusat',
        phone: '081234567890',
        is_po_agrinas: true,
      });
      expect(insertedPayloads[0]).toMatchObject({
        village_id: 'v-1',
        name: 'Supplier Agrinas Pusat',
        is_po_agrinas: true,
      });
      expect(created.is_po_agrinas).toBe(true);

      const toggled = await mockedApi.updateAdminSupplier('sup-live-1', {
        isPOAgrinas: false,
      });
      expect(updatedPayloads[0]).toEqual({ is_po_agrinas: false });
      expect(toggled.is_po_agrinas).toBe(false);

      const list = await mockedApi.getAdminSuppliers({ villageId: 'v-1' });
      expect(list[0].is_po_agrinas).toBe(true);
    } finally {
      vi.doUnmock('./supabase');
      vi.resetModules();
    }
  });

  it('invokes Supabase RPC get_operational_report and handles error in live mode', async () => {
    vi.resetModules();
    const rpcCalls = [];
    const mockRpc = vi.fn(async (fnName, params) => {
      rpcCalls.push({ fnName, params });
      if (params.p_section === 'invalid_trigger') {
        return { data: null, error: { message: 'RPC error simulated' } };
      }
      return {
        data: {
          section: params.p_section,
          from_date: params.p_from,
          to_date: params.p_to,
          village_id: params.p_village,
          summary: { order_count: 5, net_sales: 325000 },
          by_channel: [],
          by_payment_method: [],
          by_delivery_method: [],
          daily: [],
          by_village: [],
          by_subdistrict: [],
        },
        error: null,
      };
    });

    vi.doMock('./supabase', () => ({
      supabase: { rpc: mockRpc },
      isSupabaseConfigured: () => true,
      isDemoMode: () => false,
    }));

    try {
      const mockedApi = await import('./api');
      const salesRes = await mockedApi.getOperationalReport({
        villageId: GOLOKAN_VILLAGE_ID,
        from: '2026-11-01',
        to: '2026-11-15',
        section: 'sales',
      });
      expect(rpcCalls[0]).toEqual({
        fnName: 'get_operational_report',
        params: {
          p_village: GOLOKAN_VILLAGE_ID,
          p_from: '2026-11-01',
          p_to: '2026-11-15',
          p_section: 'sales',
        },
      });
      expect(salesRes.summary.net_sales).toBe(325000);

      const allKdkmpRes = await mockedApi.getOperationalReport({
        villageId: 'all',
        from: '2026-11-01',
        to: '2026-11-15',
        section: 'inventory',
        isSuperAdmin: true,
      });
      expect(rpcCalls[1].params.p_village).toBeNull();
      expect(allKdkmpRes.section).toBe('inventory');

      await expect(
        mockedApi.getOperationalReport({
          villageId: GOLOKAN_VILLAGE_ID,
          section: 'profit',
        })
      ).rejects.toThrow(/tidak valid/i);

      await expect(
        mockedApi.getOperationalReport({
          villageId: GOLOKAN_VILLAGE_ID,
          from: '2026-11-16',
          to: '2026-11-15',
          section: 'sales',
        })
      ).rejects.toThrow(/Tanggal awal tidak boleh melebihi tanggal akhir/i);

      const salesExportRes = await mockedApi.getSalesExportData({
        villageId: GOLOKAN_VILLAGE_ID,
        from: '2026-11-01',
        to: '2026-11-15',
      });
      expect(rpcCalls[2]).toEqual({
        fnName: 'get_sales_export_data',
        params: {
          p_village: GOLOKAN_VILLAGE_ID,
          p_from: '2026-11-01',
          p_to: '2026-11-15',
          p_channel: 'all',
        },
      });
      expect(salesExportRes.from_date).toBe('2026-11-01');

      const invExportRes = await mockedApi.getInventoryExportData({
        villageId: 'all',
        from: '2026-11-01',
        to: '2026-11-15',
        dataset: 'all_products',
        isSuperAdmin: true,
      });
      expect(rpcCalls[3]).toEqual({
        fnName: 'get_inventory_export_data',
        params: {
          p_village: null,
          p_from: '2026-11-01',
          p_to: '2026-11-15',
          p_dataset: 'all_products',
        },
      });
      expect(invExportRes.to_date).toBe('2026-11-15');

      await expect(
        mockedApi.getInventoryExportData({
          villageId: GOLOKAN_VILLAGE_ID,
          dataset: 'invalid_ds',
        })
      ).rejects.toThrow(/tidak valid/i);
    } finally {
      vi.doUnmock('./supabase');
      vi.resetModules();
    }
  });

  it('enforces demo RBAC and excludes cost fields on sales & inventory CSV exports', async () => {
    const {
      getSalesExportData,
      getInventoryExportData,
      SUPER_ADMIN_USER_ID,
    } = await import('./api');

    await expect(
      getSalesExportData(
        { villageId: null },
        { isDemo: true, actorUserId: '00000000-0000-4000-8000-000000000099' }
      )
    ).rejects.toThrow(/Akses ditolak/i);

    await expect(
      getInventoryExportData(
        { villageId: SUKOREJO_VILLAGE_ID, dataset: 'all_products' },
        { isDemo: true, actorUserId: ADMIN_GOLOKAN_ID }
      )
    ).rejects.toThrow(/Akses ditolak/i);

    const superSalesExport = await getSalesExportData(
      { villageId: null, isSuperAdmin: true },
      { isDemo: true, actorUserId: SUPER_ADMIN_USER_ID }
    );
    expect(superSalesExport.village_id).toBeNull();
    expect(superSalesExport.transactions.length).toBeGreaterThan(0);

    const superInvExport = await getInventoryExportData(
      { villageId: null, dataset: 'all_products', isSuperAdmin: true },
      { isDemo: true, actorUserId: SUPER_ADMIN_USER_ID }
    );
    expect(superInvExport.rows.length).toBeGreaterThanOrEqual(20);
    expect(superInvExport.rows.every((r) => r.cost_price === undefined)).toBe(true);
  });
});

describe('Master Produk Pusat, Adopsi KDKMP, Sinkronisasi & Proteksi Edit', () => {
  beforeEach(() => {
    clearCache();
    resetDemoAdminData();
  });

  it('enforces super_admin-only master_products CRUD, adopts into KDKMP with initial stock & ledger, cascades updates, and locks village_admin edits', async () => {
    const categories = await getAdminCategories(null, {
      demo: true,
      actorUserId: SUPER_ADMIN_USER_ID,
      isSuperAdmin: true,
    });
    const initialMasters = await getMasterProducts({ demo: true });
    expect(initialMasters.length).toBeGreaterThanOrEqual(4);

    // 1. village_admin cannot upload master image or create/update master_products
    await expect(
      uploadProductImage(
        {
          scope: 'master',
          file: { name: 'ilegal.jpg', type: 'image/jpeg', size: 40000 },
        },
        { demo: true, actorUserId: ADMIN_GOLOKAN_ID }
      )
    ).rejects.toThrow(/Akses ditolak/i);

    await expect(
      createMasterProduct(
        {
          name: 'Produk Master Ilegal',
          price: 15000,
          unit: 'pcs',
        },
        { demo: true, actorUserId: ADMIN_GOLOKAN_ID }
      )
    ).rejects.toThrow(/Akses ditolak/i);

    await expect(
      updateMasterProduct(
        initialMasters[0].id,
        { price: 99000 },
        { demo: true, actorUserId: ADMIN_GOLOKAN_ID }
      )
    ).rejects.toThrow(/Akses ditolak/i);

    // 2. super_admin uploads master image and creates master product with all 9 fields
    const masterPhoto1 = await uploadProductImage(
      {
        scope: 'master',
        file: { name: 'master1.jpg', type: 'image/jpeg', size: 120000, width: 1200, height: 900 },
      },
      { demo: true, actorUserId: SUPER_ADMIN_USER_ID, isSuperAdmin: true }
    );
    expect(masterPhoto1.objectPath).toMatch(/^master\/[0-9a-f-]{36}\.webp$/i);
    expect(getDemoStorageObject(masterPhoto1.objectPath)).not.toBeNull();

    const createdMaster = await createMasterProduct(
      {
        name: 'Susu UHT Merah Putih 1L',
        category_id: categories[3].id,
        barcode: '899555000999',
        description: 'Susu segar kemasan kotak 1 liter.',
        price: 19500,
        original_price: 22000,
        cost_price: 16500,
        unit: 'liter',
        image_url: masterPhoto1.publicUrl,
        is_active: true,
      },
      { demo: true, actorUserId: SUPER_ADMIN_USER_ID, isSuperAdmin: true }
    );
    expect(createdMaster.name).toBe('Susu UHT Merah Putih 1L');
    expect(createdMaster.price).toBe(19500);
    expect(createdMaster.original_price).toBe(22000);
    expect(createdMaster.cost_price).toBe(16500);

    // Duplicate barcode in master_products is rejected
    await expect(
      createMasterProduct(
        {
          name: 'Produk Barcode Kembar',
          barcode: '899555000999',
          price: 10000,
          unit: 'pcs',
        },
        { demo: true, actorUserId: SUPER_ADMIN_USER_ID, isSuperAdmin: true }
      )
    ).rejects.toThrow(/Barcode sudah terdaftar/i);

    // 3. Golokan & Sukorejo adopt the master product with independent initial stocks
    const golokanAdopted = await adoptMasterProduct(
      {
        villageId: GOLOKAN_VILLAGE_ID,
        masterProductId: createdMaster.id,
        stock_qty: 15,
        min_stock: 4,
        track_stock: true,
        stock_status: 'ready',
        is_featured: true,
      },
      { demo: true, actorUserId: ADMIN_GOLOKAN_ID }
    );
    expect(golokanAdopted.master_product_id).toBe(createdMaster.id);
    expect(golokanAdopted.name).toBe('Susu UHT Merah Putih 1L');
    expect(golokanAdopted.price).toBe(19500);
    expect(golokanAdopted.original_price).toBe(22000);
    expect(golokanAdopted.cost_price).toBe(16500);
    expect(golokanAdopted.stock_qty).toBe(15);
    expect(golokanAdopted.is_featured).toBe(true);

    const initMovements = await getProductStockMovements(golokanAdopted.id, 10, {
      demo: true,
      actorUserId: ADMIN_GOLOKAN_ID,
    });
    expect(initMovements).toHaveLength(1);
    expect(initMovements[0]).toMatchObject({
      movement_type: 'manual_adjust',
      qty_before: 0,
      qty_delta: 15,
      qty_after: 15,
      unit_cost: 16500,
      note: 'Stok awal produk master',
    });

    // Adopting same master product twice in same village is rejected
    await expect(
      adoptMasterProduct(
        {
          villageId: GOLOKAN_VILLAGE_ID,
          masterProductId: createdMaster.id,
          stock_qty: 5,
        },
        { demo: true, actorUserId: ADMIN_GOLOKAN_ID }
      )
    ).rejects.toThrow(/sudah digunakan/i);

    // Sukorejo adopts the same master product with stock_qty = 8
    const sukorejoAdopted = await adoptMasterProduct(
      {
        villageId: SUKOREJO_VILLAGE_ID,
        masterProductId: createdMaster.id,
        stock_qty: 8,
        min_stock: 2,
        track_stock: true,
        stock_status: 'ready',
        is_featured: false,
      },
      { demo: true, actorUserId: ADMIN_SUKOREJO_ID }
    );
    expect(sukorejoAdopted.stock_qty).toBe(8);
    expect(sukorejoAdopted.master_product_id).toBe(createdMaster.id);

    // 4. village_admin CANNOT edit master fields on adopted product, nor quick-edit price
    for (const forbiddenPatch of [
      { name: 'Nama Diubah Desa' },
      { price: 25000 },
      { original_price: 30000 },
      { cost_price: 12000 },
      { unit: 'pcs' },
      { barcode: '111222333' },
      { description: 'Deskripsi diubah desa' },
      { category_id: categories[0].id },
      { image_url: 'https://example.com/override.webp' },
    ]) {
      await expect(
        updateAdminProduct(golokanAdopted.id, forbiddenPatch, {
          villageId: GOLOKAN_VILLAGE_ID,
          demo: true,
          actorUserId: ADMIN_GOLOKAN_ID,
        })
      ).rejects.toThrow(/Produk dari Master Produk tidak dapat diubah/i);
    }

    await expect(
      batchUpdateAdminProductPrices(
        [{ id: golokanAdopted.id, price: 23000 }],
        { villageId: GOLOKAN_VILLAGE_ID, demo: true, actorUserId: ADMIN_GOLOKAN_ID }
      )
    ).rejects.toThrow(/Produk dari Master Produk tidak dapat diubah harganya/i);

    // village_admin CAN still adjust stock and toggle featured/min_stock
    const adjusted = await adjustProductStock(golokanAdopted.id, 12, 'Koreksi rak', {
      villageId: GOLOKAN_VILLAGE_ID,
      demo: true,
      actorUserId: ADMIN_GOLOKAN_ID,
    });
    expect(adjusted.product.stock_qty).toBe(12);

    const toggledLocal = await updateAdminProduct(
      golokanAdopted.id,
      { is_featured: false, min_stock: 6 },
      { villageId: GOLOKAN_VILLAGE_ID, demo: true, actorUserId: ADMIN_GOLOKAN_ID }
    );
    expect(toggledLocal.is_featured).toBe(false);
    expect(toggledLocal.min_stock).toBe(6);

    // 5. Super Admin updates name, price, photo, etc. -> synced to Golokan & Sukorejo, old master photo deleted, local stocks preserved
    const masterPhoto2 = await uploadProductImage(
      {
        scope: 'master',
        file: { name: 'master2.jpg', type: 'image/jpeg', size: 95000, width: 1000, height: 1000 },
      },
      { demo: true, actorUserId: SUPER_ADMIN_USER_ID, isSuperAdmin: true }
    );

    const updatedMaster = await updateMasterProduct(
      createdMaster.id,
      {
        name: 'Susu UHT Merah Putih 1L (Baru)',
        price: 20500,
        original_price: 23000,
        cost_price: 17000,
        image_url: masterPhoto2.publicUrl,
      },
      { demo: true, actorUserId: SUPER_ADMIN_USER_ID, isSuperAdmin: true }
    );
    expect(updatedMaster.name).toBe('Susu UHT Merah Putih 1L (Baru)');
    expect(getDemoStorageObject(masterPhoto1.objectPath)).toBeNull();
    expect(getDemoStorageObject(masterPhoto2.objectPath)).not.toBeNull();

    const golokanProdsAfter = await getAdminProducts(GOLOKAN_VILLAGE_ID, {
      demo: true,
      actorUserId: ADMIN_GOLOKAN_ID,
    });
    const golokanSynced = golokanProdsAfter.find((p) => p.id === golokanAdopted.id);
    expect(golokanSynced).toMatchObject({
      name: 'Susu UHT Merah Putih 1L (Baru)',
      price: 20500,
      original_price: 23000,
      cost_price: 17000,
      stock_qty: 12,
      min_stock: 6,
      is_featured: false,
    });
    expect(extractStorageObjectPath(golokanSynced.image_url)).toBe(masterPhoto2.objectPath);

    const sukorejoProdsAfter = await getAdminProducts(SUKOREJO_VILLAGE_ID, {
      demo: true,
      actorUserId: ADMIN_SUKOREJO_ID,
    });
    const sukorejoSynced = sukorejoProdsAfter.find((p) => p.id === sukorejoAdopted.id);
    expect(sukorejoSynced).toMatchObject({
      name: 'Susu UHT Merah Putih 1L (Baru)',
      price: 20500,
      stock_qty: 8,
    });

    // Public catalog reflects synced update without exposing cost_price
    const publicCatalog = await getVillageCatalog('sidayu', 'golokan', {
      force: true,
      demo: true,
    });
    const publicProd = publicCatalog.products.find((p) => p.id === golokanAdopted.id);
    expect(publicProd.name).toBe('Susu UHT Merah Putih 1L (Baru)');
    expect(publicProd.price).toBe(20500);
    expect('cost_price' in publicProd).toBe(false);

    // 6. Deleting adopted product from Golokan does NOT delete shared master photo or Sukorejo product
    const delRes = await deleteAdminProduct(golokanAdopted.id, {
      villageId: GOLOKAN_VILLAGE_ID,
      demo: true,
      actorUserId: ADMIN_GOLOKAN_ID,
    });
    expect(delRes.deleted).toBe(true);
    expect(delRes.removedStorageObject).toBeNull();
    expect(getDemoStorageObject(masterPhoto2.objectPath)).not.toBeNull();

    const sukorejoStillThere = await getAdminProducts(SUKOREJO_VILLAGE_ID, {
      demo: true,
      actorUserId: ADMIN_SUKOREJO_ID,
    });
    expect(sukorejoStillThere.some((p) => p.id === sukorejoAdopted.id)).toBe(true);
  });

  it('calls Supabase master_products table & adopt_master_product RPC in live mode', async () => {
    vi.resetModules();
    const rpcCalls = [];
    const insertedRows = [];
    const updatedRows = [];
    const sampleMaster = {
      id: 'm-live-1',
      category_id: 'cat-1',
      categories: { id: 'cat-1', name: 'Sembako' },
      name: 'Beras Master Live',
      barcode: '899123456789',
      description: 'Produk master live',
      price: 65000,
      original_price: 70000,
      cost_price: 58000,
      unit: 'karung',
      image_url: null,
      is_active: true,
      sort_order: 1,
    };

    const mockFrom = vi.fn(() => ({
      select: vi.fn(() => ({
        order: vi.fn(() => ({
          order: vi.fn(() => ({
            eq: vi.fn(async () => ({ data: [sampleMaster], error: null })),
            then: (res) => Promise.resolve({ data: [sampleMaster], error: null }).then(res),
          })),
        })),
        eq: vi.fn(() => ({
          maybeSingle: vi.fn(async () => ({ data: sampleMaster, error: null })),
        })),
      })),
      insert: vi.fn((payload) => {
        insertedRows.push(payload);
        return {
          select: vi.fn(() => ({
            single: vi.fn(async () => ({ data: { ...sampleMaster, ...payload }, error: null })),
          })),
        };
      }),
      update: vi.fn((payload) => {
        updatedRows.push(payload);
        return {
          eq: vi.fn(() => ({
            select: vi.fn(() => ({
              single: vi.fn(async () => ({ data: { ...sampleMaster, ...payload }, error: null })),
            })),
          })),
        };
      }),
    }));

    const mockRpc = vi.fn(async (fnName, params) => {
      rpcCalls.push({ fnName, params });
      return {
        data: {
          id: 'prod-adopted-live-1',
          village_id: GOLOKAN_VILLAGE_ID,
          master_product_id: 'm-live-1',
          name: 'Beras Master Live',
          price: 65000,
          original_price: 70000,
          cost_price: 58000,
          stock_qty: 10,
          min_stock: 5,
          track_stock: true,
          stock_status: 'ready',
          unit: 'karung',
        },
        error: null,
      };
    });

    vi.doMock('./supabase', () => ({
      supabase: { from: mockFrom, rpc: mockRpc },
      isSupabaseConfigured: () => true,
      isDemoMode: () => false,
    }));

    try {
      const mockedApi = await import('./api');
      const list = await mockedApi.getMasterProducts({ activeOnly: true, force: true });
      expect(list).toHaveLength(1);
      expect(list[0].category_name).toBe('Sembako');

      const created = await mockedApi.createMasterProduct(
        {
          name: 'Gula Master Live',
          price: 18000,
          original_price: 20000,
          cost_price: 15500,
          unit: 'kg',
        },
        { isSuperAdmin: true }
      );
      expect(insertedRows[0].name).toBe('Gula Master Live');
      expect(created.name).toBe('Gula Master Live');

      await mockedApi.updateMasterProduct(
        'm-live-1',
        { name: 'Beras Master Revisi', price: 66000 },
        { isSuperAdmin: true }
      );
      expect(updatedRows[0]).toMatchObject({ name: 'Beras Master Revisi', price: 66000 });

      const adopted = await mockedApi.adoptMasterProduct({
        villageId: GOLOKAN_VILLAGE_ID,
        masterProductId: 'm-live-1',
        stock_qty: 10,
        min_stock: 5,
        track_stock: true,
        stock_status: 'ready',
        is_featured: false,
      });
      expect(rpcCalls[0]).toEqual({
        fnName: 'adopt_master_product',
        params: {
          p_village_id: GOLOKAN_VILLAGE_ID,
          p_master_product_id: 'm-live-1',
          p_stock_qty: 10,
          p_min_stock: 5,
          p_track_stock: true,
          p_stock_status: 'ready',
          p_is_featured: false,
        },
      });
      expect(adopted.master_product_id).toBe('m-live-1');

      await mockedApi.adoptMasterProduct({
        villageId: GOLOKAN_VILLAGE_ID,
        masterProductId: 'm-live-2',
        stock_qty: 24,
        min_stock: 5,
        track_stock: true,
        stock_status: 'ready',
        is_featured: false,
        retail_only: false,
      });
      expect(rpcCalls[1]).toEqual({
        fnName: 'adopt_master_product',
        params: {
          p_village_id: GOLOKAN_VILLAGE_ID,
          p_master_product_id: 'm-live-2',
          p_stock_qty: 24,
          p_min_stock: 5,
          p_track_stock: true,
          p_stock_status: 'ready',
          p_is_featured: false,
          p_retail_only: false,
        },
      });
    } finally {
      vi.doUnmock('./supabase');
      vi.resetModules();
    }
  });
});

describe('OPT-01 getAdminProfile cache & deduplication', () => {
  beforeEach(() => {
    clearCache();
    resetDemoAdminData();
  });

  it('caches getAdminProfile with TTL, deduplicates concurrent in-flight requests, and invalidates on signOut/profile/wilayah mutations', async () => {
    vi.resetModules();
    let adminQueryCount = 0;
    let villageQueryCount = 0;
    let businessName = 'KDKMP Desa Golokan';

    const makeVillageRow = () => ({
      id: GOLOKAN_VILLAGE_ID,
      code: '35.25.09.2008',
      subdistrict_id: '00000000-0000-4000-8000-000035250900',
      name: 'Golokan',
      slug: 'golokan',
      type: 'desa',
      business_name: businessName,
      whatsapp_number: '6281234567801',
      address: 'Jl. Raya Golokan',
      gmaps_url: null,
      logo_url: null,
      opening_hour: '07:00:00',
      closing_hour: '20:00:00',
      free_delivery_min: 50000,
      delivery_note: null,
      is_temp_closed: false,
      temp_close_note: null,
      delivery_fee: 0,
      is_active: true,
      subdistricts: {
        id: '00000000-0000-4000-8000-000035250900',
        code: '35.25.09',
        name: 'Sidayu',
        slug: 'sidayu',
        is_active: true,
        sort_order: 9,
      },
    });

    const mockFrom = vi.fn((table) => {
      if (table === 'admins') {
        return {
          select: vi.fn(() => ({
            eq: vi.fn(() => ({
              maybeSingle: vi.fn(async () => {
                adminQueryCount += 1;
                await new Promise((resolve) => setTimeout(resolve, 15));
                return {
                  data: {
                    user_id: ADMIN_GOLOKAN_ID,
                    role: 'village_admin',
                    village_id: GOLOKAN_VILLAGE_ID,
                    created_at: '2026-11-09T00:00:00Z',
                  },
                  error: null,
                };
              }),
            })),
          })),
        };
      }
      if (table === 'villages') {
        return {
          select: vi.fn(() => ({
            eq: vi.fn(() => ({
              maybeSingle: vi.fn(async () => {
                villageQueryCount += 1;
                return { data: makeVillageRow(), error: null };
              }),
            })),
          })),
          update: vi.fn((patch) => {
            if (patch?.business_name) {
              businessName = patch.business_name;
            }
            return {
              eq: vi.fn(() => ({
                select: vi.fn(() => ({
                  single: vi.fn(async () => ({ data: makeVillageRow(), error: null })),
                })),
              })),
            };
          }),
        };
      }
      return {};
    });

    const mockRpc = vi.fn(async () => ({ data: { success: true }, error: null }));
    const mockAuth = { signOut: vi.fn(async () => ({ error: null })) };

    vi.doMock('./supabase', () => ({
      supabase: { from: mockFrom, rpc: mockRpc, auth: mockAuth },
      isSupabaseConfigured: () => true,
      isDemoMode: () => false,
    }));

    try {
      const mockedApi = await import('./api');
      mockedApi.invalidateAdminProfileCache();

      // 1. Concurrent calls deduplicate in-flight query
      const [p1, p2] = await Promise.all([
        mockedApi.getAdminProfile(ADMIN_GOLOKAN_ID),
        mockedApi.getAdminProfile(ADMIN_GOLOKAN_ID),
      ]);
      expect(adminQueryCount).toBe(1);
      expect(villageQueryCount).toBe(1);
      expect(p1).toEqual(p2);
      expect(p1.villages[0].business_name).toBe('KDKMP Desa Golokan');

      // 2. Subsequent sequential call hits TTL cache
      const p3 = await mockedApi.getAdminProfile(ADMIN_GOLOKAN_ID);
      expect(adminQueryCount).toBe(1);
      expect(villageQueryCount).toBe(1);
      expect(p3.villages[0].business_name).toBe('KDKMP Desa Golokan');

      // 3. updateAdminVillageSettings invalidates profile cache
      await mockedApi.updateAdminVillageSettings(GOLOKAN_VILLAGE_ID, {
        business_name: 'KDKMP Golokan Baru',
        whatsapp_number: '6281234567801',
        opening_hour: '07:00',
        closing_hour: '20:00',
        free_delivery_min: 50000,
      });
      const p4 = await mockedApi.getAdminProfile(ADMIN_GOLOKAN_ID);
      expect(adminQueryCount).toBe(2);
      expect(p4.villages[0].business_name).toBe('KDKMP Golokan Baru');

      // 4. updateAdminVillage & signOutAdmin & revokeVillageAdmin invalidate profile cache
      await mockedApi.updateAdminVillage(GOLOKAN_VILLAGE_ID, { business_name: 'KDKMP Golokan V3' });
      const p5 = await mockedApi.getAdminProfile(ADMIN_GOLOKAN_ID);
      expect(adminQueryCount).toBe(3);
      expect(p5.villages[0].business_name).toBe('KDKMP Golokan V3');

      await mockedApi.signOutAdmin();
      await mockedApi.getAdminProfile(ADMIN_GOLOKAN_ID);
      expect(adminQueryCount).toBe(4);

      await mockedApi.revokeVillageAdmin(ADMIN_GOLOKAN_ID);
      await mockedApi.getAdminProfile(ADMIN_GOLOKAN_ID);
      expect(adminQueryCount).toBe(5);
    } finally {
      vi.doUnmock('./supabase');
      vi.resetModules();
    }
  });
});

describe('OPT-02 publicApi separation, light constants, & dynamic demoData import', () => {
  beforeEach(() => {
    clearCache();
    resetDemoAdminData();
  });

  it('keeps backward-compatible re-exports between publicApi, demoConstants, and api.js', () => {
    expect(apiGetSubdistricts).toBe(getSubdistricts);
    expect(apiGetVillageDirectory).toBe(getVillageDirectory);
    expect(apiGetVillageCatalog).toBe(getVillageCatalog);
    expect(apiRecordOrderLog).toBe(recordOrderLog);
    expect(apiCreateOrder).toBe(createOrder);
    expect(API_SUPER_ADMIN_USER_ID).toBe(CONST_SUPER_ADMIN_USER_ID);
    expect(API_ORDER_STATUSES).toEqual(CONST_ORDER_STATUSES);
    expect(typeof isDemoActive).toBe('function');
    expect(typeof invalidateVillageCatalogCache).toBe('function');
    expect(typeof invalidateSubdistrictCache).toBe('function');
    expect(typeof invalidatePublicCache).toBe('function');
  });

  it('does not load demoData.js in live mode for publicApi or api.js', async () => {
    vi.resetModules();
    let demoDataImported = false;

    vi.doMock('./demoData', () => {
      demoDataImported = true;
      throw new Error('demoData.js tidak boleh dimuat di mode live');
    });

    vi.doMock('./supabase', () => ({
      isSupabaseConfigured: () => true,
      isDemoMode: () => false,
      supabase: {
        from: vi.fn((table) => {
          if (table === 'subdistricts') {
            const chain = {
              select: () => chain,
              eq: () => chain,
              order: () => chain,
              then: (res) =>
                Promise.resolve({
                  data: [
                    {
                      id: 'sub-live-1',
                      code: '35.25.09',
                      name: 'Sidayu',
                      slug: 'sidayu',
                      is_active: true,
                      sort_order: 9,
                      created_at: '2026-11-09T00:00:00Z',
                    },
                  ],
                  error: null,
                }).then(res),
            };
            return chain;
          }
          if (table === 'v_village_directory') {
            const chain = {
              select: () => chain,
              order: () => chain,
              eq: () => chain,
              then: (res) =>
                Promise.resolve({
                  data: [
                    {
                      id: GOLOKAN_VILLAGE_ID,
                      subdistrict_slug: 'sidayu',
                      subdistrict_name: 'Sidayu',
                      name: 'Golokan',
                      slug: 'golokan',
                      type: 'desa',
                      business_name: 'KDKMP Live',
                      is_active: true,
                    },
                  ],
                  error: null,
                }).then(res),
            };
            return chain;
          }
          if (table === 'order_logs' || table === 'orders') {
            return {
              insert: (payload) => ({
                select: () => ({
                  single: async () => ({ data: { id: 'live-1', ...payload }, error: null }),
                }),
              }),
            };
          }
          if (table === 'categories') {
            const chain = {
              select: () => chain,
              order: () => chain,
              then: (res) => Promise.resolve({ data: [], error: null }).then(res),
            };
            return chain;
          }
          if (table === 'product_units') {
            const chain = {
              select: () => chain,
              order: () => chain,
              then: (res) => Promise.resolve({ data: [{ id: 'u-1', name: 'pcs', sort_order: 1 }], error: null }).then(res),
            };
            return chain;
          }
          return {
            select: () => ({
              eq: () => ({
                order: () => ({
                  order: async () => ({ data: [], error: null }),
                }),
              }),
            }),
          };
        }),
        rpc: vi.fn(async (fnName) => {
          if (fnName === 'get_village_catalog') {
            return {
              data: {
                subdistrict: { id: 'sub-live-1', slug: 'sidayu', name: 'Sidayu' },
                village: { id: GOLOKAN_VILLAGE_ID, slug: 'golokan', business_name: 'KDKMP Live', is_active: true },
                categories: [],
                products: [],
              },
              error: null,
            };
          }
          return { data: { section: 'sales' }, error: null };
        }),
      },
    }));

    try {
      const freshPublicApi = await import('./publicApi');
      const freshApi = await import('./api');

      const subs = await freshPublicApi.getSubdistricts({ force: true });
      const dir = await freshPublicApi.getVillageDirectory({ kecamatan: 'sidayu', force: true });
      const cat = await freshPublicApi.getVillageCatalog('sidayu', 'golokan', { force: true });
      const log = await freshPublicApi.recordOrderLog({
        villageId: GOLOKAN_VILLAGE_ID,
        items: [{ product_id: 'p1', qty: 1, price: 10000 }],
        itemsCount: 1,
        total: 10000,
      });
      const ord = await freshPublicApi.createOrder({
        villageId: GOLOKAN_VILLAGE_ID,
        customerName: 'Pembeli Live',
        items: [{ product_id: 'p1', name: 'Beras', qty: 1, price: 10000, unit: 'kg' }],
      });
      const ordKopdes = await freshPublicApi.createOrder({
        villageId: GOLOKAN_VILLAGE_ID,
        channel: 'kopdes',
        customerName: 'Pembeli Kopdes Live',
        items: [{ product_id: 'p1', name: 'Beras', qty: 1, price: 10000, unit: 'kg' }],
      });

      const adminCats = await freshApi.getAdminCategories(GOLOKAN_VILLAGE_ID);
      const adminUnits = await freshApi.getAdminProductUnits();
      const report = await freshApi.getOperationalReport({ villageId: GOLOKAN_VILLAGE_ID, section: 'sales' });

      expect(subs).toHaveLength(1);
      expect(dir).toHaveLength(1);
      expect(cat.village.business_name).toBe('KDKMP Live');
      expect(log.id).toBe('live-1');
      expect(ord.id).toBe('live-1');
      expect(ord.channel).toBe('catalog_wa');
      expect(ordKopdes.channel).toBe('kopdes');
      expect(adminCats).toEqual([]);
      expect(adminUnits).toHaveLength(1);
      expect(report.section).toBe('sales');
      expect(demoDataImported).toBe(false);
    } finally {
      vi.doUnmock('./demoData');
      vi.doUnmock('./supabase');
      vi.resetModules();
    }
  });
});

describe('Per-KDKMP Product Purchase Limits (Demo & Live RPC)', () => {
  beforeEach(() => {
    clearCache();
    resetDemoAdminData();
    resetDemoOrders();
    resetDemoCustomers();
  });

  it('enforces per-KK rolling 7-day & per-KTP daily limits cleanly with PII protection and KK lookup', async () => {
    const lpg = await createAdminProduct(
      {
        village_id: GOLOKAN_VILLAGE_ID,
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
      },
      { isDemo: true, actorUserId: ADMIN_GOLOKAN_ID }
    );
    const sphp = await createAdminProduct(
      {
        village_id: GOLOKAN_VILLAGE_ID,
        name: 'Beras SPHP 5kg',
        price: 62500,
        unit: 'sak',
        stock_status: 'ready',
        track_stock: true,
        stock_qty: 30,
        purchase_limit_enabled: true,
        purchase_limit_identity: 'ktp',
        purchase_limit_max_qty: 2,
        purchase_limit_period: 'daily',
      },
      { isDemo: true, actorUserId: ADMIN_GOLOKAN_ID }
    );

    const nikA = '3525090101900001';
    const nikWifeSameKk = '3525090202920002';
    const nikSphpFirst = '3525090303950003';
    const kkFamily1 = '3525091001010001';

    // 1. New buyer checking LPG without KK -> requires_kk = true, allowed = false, no PII leaked
    const preCheck = await checkPublicPurchaseLimit(
      {
        villageId: GOLOKAN_VILLAGE_ID,
        nik: nikA,
        items: [{ product_id: lpg.id, qty: 1 }],
        now: '2026-12-01T09:00:00+07:00',
      },
      { isDemo: true }
    );
    expect(preCheck.nik_registered).toBe(false);
    expect(preCheck.has_kk).toBe(false);
    expect(preCheck.requires_kk).toBe(true);
    expect(preCheck.allowed).toBe(false);
    expect(preCheck.customer).toBeUndefined();

    // 2. First LPG order with NIK + KK succeeds
    const createdLpg = await submitPublicOrder(
      {
        villageId: GOLOKAN_VILLAGE_ID,
        customerName: 'Budi Santoso',
        customerNik: nikA,
        customerKk: kkFamily1,
        deliveryMethod: 'Ambil di Koperasi',
        paymentMethod: 'COD',
        items: [{ product_id: lpg.id, name: lpg.name, qty: 1, price: lpg.price, unit: lpg.unit }],
        now: '2026-12-01T09:05:00+07:00',
      },
      { isDemo: true }
    );
    expect(createdLpg.customer_nik).toBe(nikA);
    expect(createdLpg.customer_kk).toBe(kkFamily1);

    // Registered in village_customers
    const customers = getDemoCustomersByVillage(GOLOKAN_VILLAGE_ID);
    expect(customers.some((c) => c.nik === nikA && c.kk_number === kkFamily1)).toBe(true);

    // 3. Subsequent check on day 6 (2026-12-06) using ONLY NIK auto-detects stored KK & blocks
    const day6Check = await checkPublicPurchaseLimit(
      {
        villageId: GOLOKAN_VILLAGE_ID,
        nik: nikA,
        items: [{ product_id: lpg.id, qty: 1 }],
        now: '2026-12-06T20:00:00+07:00',
      },
      { isDemo: true }
    );
    expect(day6Check.nik_registered).toBe(true);
    expect(day6Check.has_kk).toBe(true);
    expect(day6Check.allowed).toBe(false);
    expect(day6Check.reason).toContain('08/12/2026');
    expect(day6Check.customer).toBeUndefined();

    // 4. Another NIK in the SAME KK is also blocked within rolling 7 days
    const spouseBlocked = await checkPublicPurchaseLimit(
      {
        villageId: GOLOKAN_VILLAGE_ID,
        nik: nikWifeSameKk,
        kkNumber: kkFamily1,
        items: [{ product_id: lpg.id, qty: 1 }],
        now: '2026-12-06T21:00:00+07:00',
      },
      { isDemo: true }
    );
    expect(spouseBlocked.allowed).toBe(false);

    // 5. Rolling day 7 (2026-12-08) allows purchase again using ONLY NIK
    const day7Check = await checkPublicPurchaseLimit(
      {
        villageId: GOLOKAN_VILLAGE_ID,
        nik: nikA,
        items: [{ product_id: lpg.id, qty: 1 }],
        now: '2026-12-08T07:00:00+07:00',
      },
      { isDemo: true }
    );
    expect(day7Check.nik_registered).toBe(true);
    expect(day7Check.has_kk).toBe(true);
    expect(day7Check.allowed).toBe(true);

    // 6. Beras SPHP first-time without KK -> allowed up to 2/day, blocked at 3rd, allowed next day
    const sphpCheck1 = await checkPublicPurchaseLimit(
      {
        villageId: GOLOKAN_VILLAGE_ID,
        nik: nikSphpFirst,
        items: [{ product_id: sphp.id, qty: 1 }],
        now: '2026-12-01T10:00:00+07:00',
      },
      { isDemo: true }
    );
    expect(sphpCheck1.requires_kk).toBe(false);
    expect(sphpCheck1.allowed).toBe(true);

    await submitPublicOrder(
      {
        villageId: GOLOKAN_VILLAGE_ID,
        customerName: 'Siti Aminah',
        customerNik: nikSphpFirst,
        deliveryMethod: 'Ambil di Koperasi',
        paymentMethod: 'COD',
        items: [{ product_id: sphp.id, name: sphp.name, qty: 1, price: sphp.price, unit: sphp.unit }],
        now: '2026-12-01T10:01:00+07:00',
      },
      { isDemo: true }
    );
    await submitPublicOrder(
      {
        villageId: GOLOKAN_VILLAGE_ID,
        customerName: 'Siti Aminah',
        customerNik: nikSphpFirst,
        deliveryMethod: 'Ambil di Koperasi',
        paymentMethod: 'COD',
        items: [{ product_id: sphp.id, name: sphp.name, qty: 1, price: sphp.price, unit: sphp.unit }],
        now: '2026-12-01T15:00:00+07:00',
      },
      { isDemo: true }
    );

    await expect(
      submitPublicOrder(
        {
          villageId: GOLOKAN_VILLAGE_ID,
          customerName: 'Siti Aminah',
          customerNik: nikSphpFirst,
          deliveryMethod: 'Ambil di Koperasi',
          paymentMethod: 'COD',
          items: [{ product_id: sphp.id, name: sphp.name, qty: 1, price: sphp.price, unit: sphp.unit }],
          now: '2026-12-01T16:00:00+07:00',
        },
        { isDemo: true }
      )
    ).rejects.toThrow(/Beras SPHP/i);

    // Same SPHP buyer later buys LPG -> recognized NIK without stored KK -> prompts KK once
    const sphpThenLpg = await checkPublicPurchaseLimit(
      {
        villageId: GOLOKAN_VILLAGE_ID,
        nik: nikSphpFirst,
        items: [{ product_id: lpg.id, qty: 1 }],
        now: '2026-12-02T09:00:00+07:00',
      },
      { isDemo: true }
    );
    expect(sphpThenLpg.nik_registered).toBe(true);
    expect(sphpThenLpg.has_kk).toBe(false);
    expect(sphpThenLpg.requires_kk).toBe(true);

    // Next day allows SPHP again
    const nextDaySphp = await checkPublicPurchaseLimit(
      {
        villageId: GOLOKAN_VILLAGE_ID,
        nik: nikSphpFirst,
        items: [{ product_id: sphp.id, qty: 2 }],
        now: '2026-12-02T08:00:00+07:00',
      },
      { isDemo: true }
    );
    expect(nextDaySphp.allowed).toBe(true);
  });

  it('keeps purchase limits per-KDKMP independent even for adopted Master Products, and supports admin CRUD + cancel restore', async () => {
    const master = await createMasterProduct(
      {
        name: 'Minyak Kita 1L Master',
        price: 16000,
        unit: 'botol',
        barcode: '8990001112223',
      },
      { isDemo: true, isSuperAdmin: true, actorUserId: SUPER_ADMIN_USER_ID }
    );

    const golokanAdopted = await adoptMasterProduct(
      {
        villageId: GOLOKAN_VILLAGE_ID,
        masterProductId: master.id,
        stock_qty: 10,
        stock_status: 'ready',
        purchase_limit_enabled: true,
        purchase_limit_identity: 'ktp',
        purchase_limit_max_qty: 1,
        purchase_limit_period: 'daily',
      },
      { isDemo: true, actorUserId: ADMIN_GOLOKAN_ID }
    );

    const sukorejoAdopted = await adoptMasterProduct(
      {
        villageId: SUKOREJO_VILLAGE_ID,
        masterProductId: master.id,
        stock_qty: 10,
        stock_status: 'ready',
        purchase_limit_enabled: true,
        purchase_limit_identity: 'ktp',
        purchase_limit_max_qty: 3,
        purchase_limit_period: 'daily',
      },
      { isDemo: true, actorUserId: ADMIN_SUKOREJO_ID }
    );

    expect(golokanAdopted.purchase_limit_max_qty).toBe(1);
    expect(sukorejoAdopted.purchase_limit_max_qty).toBe(3);

    // KDKMP admin can update purchase_limit_* on a Master-adopted product without lock error
    const updatedGolokan = await updateAdminProduct(
      golokanAdopted.id,
      {
        purchase_limit_enabled: true,
        purchase_limit_identity: 'kk',
        purchase_limit_max_qty: 2,
        purchase_limit_period: 'weekly',
      },
      { isDemo: true, villageId: GOLOKAN_VILLAGE_ID, actorUserId: ADMIN_GOLOKAN_ID }
    );
    expect(updatedGolokan.purchase_limit_identity).toBe('kk');
    expect(updatedGolokan.purchase_limit_max_qty).toBe(2);
    expect(updatedGolokan.purchase_limit_period).toBe('weekly');

    // Reset back to KTP max 2/weekly via admin order save + cancel restore + NIK search
    const nikAdmin = '3525090404880004';
    const kkAdmin = '3525092002020002';
    const savedOrder = await saveAdminOrderWithLimits(
      {
        villageId: GOLOKAN_VILLAGE_ID,
        customerName: 'Pak Ahmad',
        customerPhone: '081234567890',
        customerNik: nikAdmin,
        customerKk: kkAdmin,
        items: [{ product_id: updatedGolokan.id, name: updatedGolokan.name, qty: 2, price: updatedGolokan.price, unit: updatedGolokan.unit }],
        now: '2026-12-01T11:00:00+07:00',
      },
      { isDemo: true }
    );

    // Admin check returns PII customer object
    const adminCheck = await checkAdminPurchaseLimit(
      {
        villageId: GOLOKAN_VILLAGE_ID,
        nik: nikAdmin,
        items: [{ product_id: updatedGolokan.id, qty: 1 }],
        now: '2026-12-01T12:00:00+07:00',
      },
      { isDemo: true }
    );
    expect(adminCheck.customer.full_name).toBe('Pak Ahmad');
    expect(adminCheck.customer.kk_number).toBe(kkAdmin);
    expect(adminCheck.allowed).toBe(false);

    // Search order by NIK
    const searchRes = await getAdminOrders(
      { villageId: GOLOKAN_VILLAGE_ID, search: nikAdmin },
      { isDemo: true }
    );
    expect(searchRes.orders.some((o) => o.id === savedOrder.id)).toBe(true);

    // Cancel order restores quota
    await transitionOrderStatus(savedOrder.id, 'cancelled', {
      isDemo: true,
      villageId: GOLOKAN_VILLAGE_ID,
      actorUserId: ADMIN_GOLOKAN_ID,
    });
    const afterCancelCheck = await checkAdminPurchaseLimit(
      {
        villageId: GOLOKAN_VILLAGE_ID,
        nik: nikAdmin,
        items: [{ product_id: updatedGolokan.id, qty: 2 }],
        now: '2026-12-01T13:00:00+07:00',
      },
      { isDemo: true }
    );
    expect(afterCancelCheck.allowed).toBe(true);
  });

  it('routes purchase limit checks and order saves to Supabase RPC in live mode', async () => {
    vi.resetModules();
    const rpcSpy = vi.fn(async (fnName) => {
      if (fnName === 'check_public_purchase_limit' || fnName === 'check_admin_purchase_limit') {
        return { data: { allowed: true, items: [], has_kk: true }, error: null };
      }
      return { data: { id: 'ord-live-limit-1', order_number: 'ORD-20261201-999' }, error: null };
    });

    vi.doMock('./supabase', () => ({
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
                data: { id: ADMIN_GOLOKAN_ID, role: 'village_admin', village_id: GOLOKAN_VILLAGE_ID },
                error: null,
              }),
            }),
          }),
        }),
        rpc: rpcSpy,
      },
    }));

    try {
      const freshPublicApi = await import('./publicApi');
      const freshApi = await import('./api');

      const pubCheck = await freshPublicApi.checkPublicPurchaseLimit({
        villageId: GOLOKAN_VILLAGE_ID,
        nik: '3525090101900001',
        items: [{ product_id: 'prod-1', qty: 1 }],
      });
      const pubOrder = await freshPublicApi.submitPublicOrder({
        villageId: GOLOKAN_VILLAGE_ID,
        customerName: 'Budi Live',
        customerNik: '3525090101900001',
        items: [{ product_id: 'prod-1', name: 'LPG', qty: 1, price: 18000, unit: 'tabung' }],
      });
      const admCheck = await freshApi.checkAdminPurchaseLimit({
        villageId: GOLOKAN_VILLAGE_ID,
        nik: '3525090101900001',
        items: [{ product_id: 'prod-1', qty: 1 }],
      });
      const admOrder = await freshApi.saveAdminOrderWithLimits({
        villageId: GOLOKAN_VILLAGE_ID,
        customerName: 'Budi Live',
        customerNik: '3525090101900001',
        items: [{ product_id: 'prod-1', name: 'LPG', qty: 1, price: 18000, unit: 'tabung' }],
      });

      expect(pubCheck.allowed).toBe(true);
      expect(pubOrder.id).toBe('ord-live-limit-1');
      expect(admCheck.has_kk).toBe(true);
      expect(admOrder.id).toBe('ord-live-limit-1');
      expect(rpcSpy.mock.calls.map((c) => c[0])).toEqual([
        'check_public_purchase_limit',
        'submit_public_order',
        'check_admin_purchase_limit',
        'save_admin_order_with_limits',
      ]);
    } finally {
      vi.doUnmock('./supabase');
      vi.resetModules();
    }
  });

  it('supports searching orders by customer_kk and managing per-KDKMP customers with cross-tenant isolation & Super Admin read-only', async () => {
    const sharedNik = '3525090505910005';
    const sharedKk = '3525093003030003';
    const noKkNik = '3525090606920006';

    const prodsGolokan = await getAdminProducts(GOLOKAN_VILLAGE_ID, {
      isDemo: true,
      actorUserId: ADMIN_GOLOKAN_ID,
    });
    const saved = await saveAdminOrderWithLimits(
      {
        villageId: GOLOKAN_VILLAGE_ID,
        customerName: 'Bu Rina',
        customerNik: sharedNik,
        customerKk: sharedKk,
        items: [
          {
            product_id: prodsGolokan[0].id,
            name: prodsGolokan[0].name,
            qty: 1,
            price: prodsGolokan[0].price,
            unit: prodsGolokan[0].unit,
          },
        ],
      },
      { isDemo: true, actorUserId: ADMIN_GOLOKAN_ID }
    );

    // Search order by No. KK
    const byKk = await getAdminOrders(
      { villageId: GOLOKAN_VILLAGE_ID, search: sharedKk },
      { isDemo: true }
    );
    expect(byKk.orders.some((o) => o.id === saved.id)).toBe(true);

    // Same NIK + KK created in Sukorejo is stored as a separate KDKMP record
    const sukorejoCust = await createAdminCustomer(
      {
        villageId: SUKOREJO_VILLAGE_ID,
        nik: sharedNik,
        kk_number: sharedKk,
        full_name: 'Bu Rina Sukorejo',
        phone: '081211112222',
      },
      { isDemo: true, actorUserId: ADMIN_SUKOREJO_ID }
    );
    expect(sukorejoCust.village_id).toBe(SUKOREJO_VILLAGE_ID);

    // Citizen without KK in Golokan
    const noKkCust = await createAdminCustomer(
      {
        villageId: GOLOKAN_VILLAGE_ID,
        nik: noKkNik,
        full_name: 'Pak Dani Tanpa KK',
      },
      { isDemo: true, actorUserId: ADMIN_GOLOKAN_ID }
    );
    expect(noKkCust.kk_number).toBeNull();

    // Duplicate NIK within the SAME KDKMP is rejected
    await expect(
      createAdminCustomer(
        {
          villageId: GOLOKAN_VILLAGE_ID,
          nik: sharedNik,
          full_name: 'Duplikat Golokan',
        },
        { isDemo: true, actorUserId: ADMIN_GOLOKAN_ID }
      )
    ).rejects.toThrow(/sudah terdaftar/i);

    // Tenant isolation & KK filters
    const golokanAll = await getAdminCustomers(
      { villageId: GOLOKAN_VILLAGE_ID },
      { isDemo: true, actorUserId: ADMIN_GOLOKAN_ID }
    );
    expect(golokanAll.customers.every((c) => c.village_id === GOLOKAN_VILLAGE_ID)).toBe(true);
    expect(golokanAll.customers).toHaveLength(2);

    const golokanWithoutKk = await getAdminCustomers(
      { villageId: GOLOKAN_VILLAGE_ID, kkStatus: 'without_kk' },
      { isDemo: true, actorUserId: ADMIN_GOLOKAN_ID }
    );
    expect(golokanWithoutKk.customers.map((c) => c.nik)).toEqual([noKkNik]);

    const golokanSearchKk = await getAdminCustomers(
      { villageId: GOLOKAN_VILLAGE_ID, search: sharedKk },
      { isDemo: true, actorUserId: ADMIN_GOLOKAN_ID }
    );
    expect(golokanSearchKk.customers.map((c) => c.nik)).toEqual([sharedNik]);

    // Update Golokan record does not touch Sukorejo record
    const updatedNoKk = await updateAdminCustomer(
      noKkCust.id,
      { kk_number: '3525094004040004', full_name: 'Pak Dani Sudah KK' },
      { isDemo: true, villageId: GOLOKAN_VILLAGE_ID, actorUserId: ADMIN_GOLOKAN_ID }
    );
    expect(updatedNoKk.kk_number).toBe('3525094004040004');
    expect(sukorejoCust.full_name).toBe('Bu Rina Sukorejo');

    // Cross-tenant mutation blocked
    await expect(
      updateAdminCustomer(
        sukorejoCust.id,
        { full_name: 'Dibajak' },
        { isDemo: true, villageId: GOLOKAN_VILLAGE_ID, actorUserId: ADMIN_GOLOKAN_ID }
      )
    ).rejects.toThrow(/Akses ditolak/i);

    await expect(
      deleteAdminCustomer(sukorejoCust.id, {
        isDemo: true,
        villageId: GOLOKAN_VILLAGE_ID,
        actorUserId: ADMIN_GOLOKAN_ID,
      })
    ).rejects.toThrow(/Akses ditolak/i);

    // Super Admin can read all villages & filter by village, but cannot mutate
    const superAll = await getAdminCustomers(
      { isSuperAdmin: true },
      { isDemo: true, isSuperAdmin: true, actorUserId: SUPER_ADMIN_USER_ID }
    );
    expect(superAll.customers).toHaveLength(3);

    const superSukorejo = await getAdminCustomers(
      { villageId: SUKOREJO_VILLAGE_ID, isSuperAdmin: true },
      { isDemo: true, isSuperAdmin: true, actorUserId: SUPER_ADMIN_USER_ID }
    );
    expect(superSukorejo.customers).toHaveLength(1);

    await expect(
      createAdminCustomer(
        { villageId: GOLOKAN_VILLAGE_ID, nik: '3525090707930007', full_name: 'Super Blocked' },
        { isDemo: true, isSuperAdmin: true, actorUserId: SUPER_ADMIN_USER_ID }
      )
    ).rejects.toThrow(/Super Admin/i);

    // Village admin can delete their own customer
    await deleteAdminCustomer(noKkCust.id, {
      isDemo: true,
      villageId: GOLOKAN_VILLAGE_ID,
      actorUserId: ADMIN_GOLOKAN_ID,
    });
    const afterDelete = await getAdminCustomers(
      { villageId: GOLOKAN_VILLAGE_ID },
      { isDemo: true, actorUserId: ADMIN_GOLOKAN_ID }
    );
    expect(afterDelete.customers).toHaveLength(1);
  });

  it('supports per-KTP purchase limit with purchase_limit_require_kk (demo, Master adoption, and live RPC params)', async () => {
    resetDemoAdminData();
    resetDemoOrders();

    const masterMinyak = await createMasterProduct(
      {
        name: 'Minyak Subsidi Master',
        price: 15500,
        unit: 'liter',
        is_active: true,
      },
      { isDemo: true, actorUserId: SUPER_ADMIN_USER_ID, isSuperAdmin: true }
    );

    const adopted = await adoptMasterProduct(
      {
        villageId: GOLOKAN_VILLAGE_ID,
        masterProductId: masterMinyak.id,
        stock_qty: 20,
        stock_status: 'ready',
        purchase_limit_enabled: true,
        purchase_limit_identity: 'ktp',
        purchase_limit_max_qty: 1,
        purchase_limit_period: 'daily',
        purchase_limit_require_kk: true,
      },
      { isDemo: true, actorUserId: ADMIN_GOLOKAN_ID }
    );
    expect(adopted.purchase_limit_identity).toBe('ktp');
    expect(adopted.purchase_limit_require_kk).toBe(true);

    const nikHusband = '3525090808850008';
    const nikWife = '3525090909880009';
    const kkFamily = '3525094004040004';

    // 1. Pre-create husband KTP WITHOUT KK (simulate previous non-KK purchase)
    await createAdminCustomer(
      {
        villageId: GOLOKAN_VILLAGE_ID,
        nik: nikHusband,
        full_name: 'Pak Hadi',
      },
      { isDemo: true, actorUserId: ADMIN_GOLOKAN_ID }
    );

    // 2. Check limit -> KTP exists without KK -> requires_kk = true, allowed = false
    const checkNeedKk = await checkPublicPurchaseLimit(
      {
        villageId: GOLOKAN_VILLAGE_ID,
        nik: nikHusband,
        items: [{ product_id: adopted.id, qty: 1 }],
        now: '2026-12-23T09:00:00+07:00',
      },
      { isDemo: true }
    );
    expect(checkNeedKk.nik_registered).toBe(true);
    expect(checkNeedKk.has_kk).toBe(false);
    expect(checkNeedKk.requires_kk).toBe(true);
    expect(checkNeedKk.allowed).toBe(false);

    // 3. Submit order with NIK + KK -> saves KK to village_customers and orders
    const ordHusband = await submitPublicOrder(
      {
        villageId: GOLOKAN_VILLAGE_ID,
        customerName: 'Pak Hadi',
        customerNik: nikHusband,
        customerKk: kkFamily,
        deliveryMethod: 'Ambil di Koperasi',
        paymentMethod: 'Cash',
        items: [{ product_id: adopted.id, name: adopted.name, qty: 1, price: adopted.price, unit: adopted.unit }],
        now: '2026-12-23T09:05:00+07:00',
      },
      { isDemo: true }
    );
    expect(ordHusband.customer_kk).toBe(kkFamily);
    expect(
      getDemoCustomersByVillage(GOLOKAN_VILLAGE_ID).some(
        (c) => c.nik === nikHusband && c.kk_number === kkFamily
      )
    ).toBe(true);

    // 4. Subsequent check for husband without KK input -> has_kk = true (remembers KK!), blocked by KTP quota
    const checkHusbandRepeat = await checkPublicPurchaseLimit(
      {
        villageId: GOLOKAN_VILLAGE_ID,
        nik: nikHusband,
        items: [{ product_id: adopted.id, qty: 1 }],
        now: '2026-12-23T10:00:00+07:00',
      },
      { isDemo: true }
    );
    expect(checkHusbandRepeat.has_kk).toBe(true);
    expect(checkHusbandRepeat.requires_kk).toBe(false);
    expect(checkHusbandRepeat.allowed).toBe(false);

    // 5. Wife (different KTP, same KK) is STILL ALLOWED to buy 1 per KTP after supplying KK
    const checkWife = await checkPublicPurchaseLimit(
      {
        villageId: GOLOKAN_VILLAGE_ID,
        nik: nikWife,
        kkNumber: kkFamily,
        items: [{ product_id: adopted.id, qty: 1 }],
        now: '2026-12-23T10:05:00+07:00',
      },
      { isDemo: true }
    );
    expect(checkWife.requires_kk).toBe(true);
    expect(checkWife.allowed).toBe(true);

    // 6. Live RPC adopt_master_product forwards p_purchase_limit_require_kk when limit payload is set
    vi.resetModules();
    const rpcCalls = [];
    vi.doMock('./supabase', () => ({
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
                data: { id: ADMIN_GOLOKAN_ID, role: 'village_admin', village_id: GOLOKAN_VILLAGE_ID },
                error: null,
              }),
            }),
          }),
        }),
        rpc: async (fnName, params) => {
          rpcCalls.push({ fnName, params });
          return {
            data: {
              id: 'prod-live-ktp-kk',
              village_id: GOLOKAN_VILLAGE_ID,
              master_product_id: 'm-live-1',
              name: 'Minyak Subsidi',
              price: 15500,
              unit: 'liter',
              purchase_limit_enabled: true,
              purchase_limit_identity: 'ktp',
              purchase_limit_max_qty: 1,
              purchase_limit_period: 'daily',
              purchase_limit_require_kk: true,
            },
            error: null,
          };
        },
      },
    }));

    try {
      const freshApi = await import('./api');
      const liveAdopted = await freshApi.adoptMasterProduct({
        villageId: GOLOKAN_VILLAGE_ID,
        masterProductId: 'm-live-1',
        stock_qty: 10,
        purchase_limit_enabled: true,
        purchase_limit_identity: 'ktp',
        purchase_limit_max_qty: 1,
        purchase_limit_period: 'daily',
        purchase_limit_require_kk: true,
      });
      expect(liveAdopted.purchase_limit_require_kk).toBe(true);
      expect(rpcCalls[0]).toEqual({
        fnName: 'adopt_master_product',
        params: expect.objectContaining({
          p_purchase_limit_enabled: true,
          p_purchase_limit_identity: 'ktp',
          p_purchase_limit_max_qty: 1,
          p_purchase_limit_period: 'daily',
          p_purchase_limit_require_kk: true,
        }),
      });
    } finally {
      vi.doUnmock('./supabase');
      vi.resetModules();
    }
  });

  it('supports Cleo multi-unit master->KDKMP sync, per-KDKMP retail_only toggle (default true -> false), mixed retail+carton stock deduction/cancel restore, Catatan PO carton conversion, and subsidized retail-only enforcement', async () => {
    resetDemoAdminData();
    resetDemoOrders();

    // 1. Super Admin creates Master Cleo 220ml (botol + ctn x24) and adopts into Golokan (default retail_only = true)
    const masterCleo = await createMasterProduct(
      {
        name: 'Cleo 220ml Master',
        price: 2500,
        cost_price: 2000,
        unit: 'botol',
        pack_unit: 'ctn',
        pack_qty: 24,
        is_active: true,
      },
      { isDemo: true, actorUserId: SUPER_ADMIN_USER_ID, isSuperAdmin: true }
    );
    expect(masterCleo.pack_unit).toBe('ctn');
    expect(masterCleo.pack_qty).toBe(24);

    const adoptedCleo = await adoptMasterProduct(
      {
        master_product_id: masterCleo.id,
        village_id: GOLOKAN_VILLAGE_ID,
        stock_qty: 50,
        track_stock: true,
      },
      { isDemo: true, villageId: GOLOKAN_VILLAGE_ID, actorUserId: ADMIN_GOLOKAN_ID }
    );
    expect(adoptedCleo.pack_unit).toBe('ctn');
    expect(adoptedCleo.pack_qty).toBe(24);
    expect(adoptedCleo.retail_only).toBe(true);

    // 2. Super Admin updates pack_qty -> cascades to adopted KDKMP child while preserving retail_only = true
    await updateMasterProduct(
      masterCleo.id,
      { pack_qty: 12 },
      { isDemo: true, actorUserId: SUPER_ADMIN_USER_ID, isSuperAdmin: true }
    );
    let catalogAfterUpdate = await apiGetVillageCatalog('sidayu', 'golokan', { demo: true, force: true });
    let cleoInCatalog = catalogAfterUpdate.products.find((p) => p.id === adoptedCleo.id);
    expect(cleoInCatalog.retail_only).toBe(true);
    expect(cleoInCatalog.pack_unit).toBeNull();
    expect(cleoInCatalog.pack_qty).toBeNull();

    // While retail_only = true, public order in ctn is rejected
    await expect(
      submitPublicOrder(
        {
          villageId: GOLOKAN_VILLAGE_ID,
          customerName: 'Pak Budi',
          deliveryMethod: 'Ambil di Koperasi',
          paymentMethod: 'COD',
          items: [{ product_id: adoptedCleo.id, name: adoptedCleo.name, qty: 1, price: 30000, unit: 'ctn' }],
          now: '2026-12-01T10:00:00+07:00',
        },
        { demo: true }
      )
    ).rejects.toThrow(/hanya dijual eceran/i);

    // Another KDKMP (Sukorejo) can adopt same master with retail_only = false independently
    const sukorejoAdoptedCleo = await adoptMasterProduct(
      {
        master_product_id: masterCleo.id,
        village_id: SUKOREJO_VILLAGE_ID,
        stock_qty: 36,
        track_stock: true,
        retail_only: false,
      },
      { isDemo: true, villageId: SUKOREJO_VILLAGE_ID, actorUserId: ADMIN_SUKOREJO_ID }
    );
    expect(sukorejoAdoptedCleo.retail_only).toBe(false);
    const sukorejoCatalog = await apiGetVillageCatalog('sidayu', 'sukorejo', { demo: true, force: true });
    expect(sukorejoCatalog.products.find((p) => p.id === sukorejoAdoptedCleo.id)).toMatchObject({
      retail_only: false,
      pack_unit: 'ctn',
      pack_qty: 12,
    });

    // 3. Catatan PO restock in carton works even while Golokan is retail_only = true: draft -> approve adds +12, direct adds +12
    const poDraft = await createPoNote(
      GOLOKAN_VILLAGE_ID,
      {
        purchaseDate: '2026-12-01',
        approve: false,
        items: [{ product_id: adoptedCleo.id, qty: 1, unit: 'ctn' }],
      },
      { isDemo: true, actorUserId: ADMIN_GOLOKAN_ID }
    );
    expect(poDraft.items[0]).toMatchObject({ unit: 'ctn', conversion_factor: 12, base_qty: 12 });

    let golokanProducts = await getAdminProducts(GOLOKAN_VILLAGE_ID, { isDemo: true });
    expect(golokanProducts.find((p) => p.id === adoptedCleo.id).stock_qty).toBe(50);

    await approvePoNote(poDraft.id, { note: 'Masuk gudang' }, { isDemo: true, villageId: GOLOKAN_VILLAGE_ID, actorUserId: ADMIN_GOLOKAN_ID });

    const poDirect = await createPoNote(
      GOLOKAN_VILLAGE_ID,
      {
        purchaseDate: '2026-12-01',
        approve: true,
        items: [{ product_id: adoptedCleo.id, qty: 1, unit: 'ctn' }],
      },
      { isDemo: true, actorUserId: ADMIN_GOLOKAN_ID }
    );
    expect(poDirect.items[0]).toMatchObject({ unit: 'ctn', conversion_factor: 12, base_qty: 12 });

    golokanProducts = await getAdminProducts(GOLOKAN_VILLAGE_ID, { isDemo: true });
    let refreshedCleo = golokanProducts.find((p) => p.id === adoptedCleo.id);
    expect(refreshedCleo.stock_qty).toBe(74); // 50 + 12 + 12

    // 3b. Golokan KDKMP admin toggles retail_only = false -> public catalog now offers both botol & ctn with shared stock
    const toggledNonRetail = await updateAdminProduct(
      adoptedCleo.id,
      { retail_only: false },
      { villageId: GOLOKAN_VILLAGE_ID, isDemo: true, actorUserId: ADMIN_GOLOKAN_ID }
    );
    expect(toggledNonRetail.retail_only).toBe(false);

    catalogAfterUpdate = await apiGetVillageCatalog('sidayu', 'golokan', { demo: true, force: true });
    cleoInCatalog = catalogAfterUpdate.products.find((p) => p.id === adoptedCleo.id);
    expect(cleoInCatalog.retail_only).toBe(false);
    expect(cleoInCatalog.pack_unit).toBe('ctn');
    expect(cleoInCatalog.pack_qty).toBe(12);

    // 4. Public order buying both 4 botol + 2 ctn (24 botol) = 28 base units from shared stock
    const pubOrder = await submitPublicOrder(
      {
        villageId: GOLOKAN_VILLAGE_ID,
        customerName: 'Ibu Nina',
        deliveryMethod: 'Ambil di Koperasi',
        paymentMethod: 'COD',
        items: [
          { product_id: adoptedCleo.id, name: refreshedCleo.name, qty: 4, price: 2500, unit: 'botol' },
          { product_id: adoptedCleo.id, name: refreshedCleo.name, qty: 2, price: 999999, unit: 'ctn' },
        ],
        now: '2026-12-01T10:00:00+07:00',
      },
      { demo: true }
    );
    // Server/demo normalizes pack price to direct multiple (2500 * 12 = 30000)
    expect(pubOrder.items[1]).toMatchObject({
      unit: 'ctn',
      price: 30000,
      conversion_factor: 12,
      base_qty: 24,
      base_unit: 'botol',
    });

    await transitionOrderStatus(
      pubOrder.id,
      'processing',
      { isDemo: true, villageId: GOLOKAN_VILLAGE_ID, actorUserId: ADMIN_GOLOKAN_ID }
    );
    golokanProducts = await getAdminProducts(GOLOKAN_VILLAGE_ID, { isDemo: true });
    refreshedCleo = golokanProducts.find((p) => p.id === adoptedCleo.id);
    expect(refreshedCleo.stock_qty).toBe(46); // 74 - 28

    // Cancelling from processing restores +28 base units cleanly
    await transitionOrderStatus(
      pubOrder.id,
      'cancelled',
      { isDemo: true, villageId: GOLOKAN_VILLAGE_ID, actorUserId: ADMIN_GOLOKAN_ID }
    );
    golokanProducts = await getAdminProducts(GOLOKAN_VILLAGE_ID, { isDemo: true });
    refreshedCleo = golokanProducts.find((p) => p.id === adoptedCleo.id);
    expect(refreshedCleo.stock_qty).toBe(74);

    // Toggling back to retail_only = true hides ctn from public catalog again
    await updateAdminProduct(
      adoptedCleo.id,
      { retail_only: true },
      { villageId: GOLOKAN_VILLAGE_ID, isDemo: true, actorUserId: ADMIN_GOLOKAN_ID }
    );
    catalogAfterUpdate = await apiGetVillageCatalog('sidayu', 'golokan', { demo: true, force: true });
    cleoInCatalog = catalogAfterUpdate.products.find((p) => p.id === adoptedCleo.id);
    expect(cleoInCatalog.retail_only).toBe(true);
    expect(cleoInCatalog.pack_unit).toBeNull();

    // 5. Subsidized (KTP/KK limited) product rejects pack_unit on CRUD & blocks pack orders
    await expect(
      createAdminProduct(
        {
          village_id: GOLOKAN_VILLAGE_ID,
          name: 'Minyak Subsidi Kita',
          price: 15500,
          unit: 'liter',
          pack_unit: 'ctn',
          pack_qty: 12,
          stock_status: 'ready',
          track_stock: true,
          stock_qty: 24,
          purchase_limit_enabled: true,
          purchase_limit_identity: 'ktp',
          purchase_limit_max_qty: 2,
          purchase_limit_period: 'daily',
        },
        { villageId: GOLOKAN_VILLAGE_ID, isDemo: true }
      )
    ).rejects.toThrow(/hanya dapat dijual eceran/i);

    const limitedRetail = await createAdminProduct(
      {
        village_id: GOLOKAN_VILLAGE_ID,
        name: 'Minyak Subsidi Kita',
        price: 15500,
        unit: 'liter',
        stock_status: 'ready',
        track_stock: true,
        stock_qty: 24,
        purchase_limit_enabled: true,
        purchase_limit_identity: 'ktp',
        purchase_limit_max_qty: 2,
        purchase_limit_period: 'daily',
      },
      { villageId: GOLOKAN_VILLAGE_ID, isDemo: true }
    );
    await expect(
      submitPublicOrder(
        {
          villageId: GOLOKAN_VILLAGE_ID,
          customerName: 'Pak Tono',
          customerNik: '3525090101900001',
          deliveryMethod: 'Ambil di Koperasi',
          paymentMethod: 'COD',
          items: [
            {
              product_id: limitedRetail.id,
              name: limitedRetail.name,
              qty: 1,
              price: 186000,
              unit: 'ctn',
              conversion_factor: 12,
            },
          ],
          now: '2026-12-01T10:00:00+07:00',
        },
        { demo: true }
      )
    ).rejects.toThrow(/hanya dapat dibeli eceran/i);

    // 6. Per-day operating_hours + Tutup switch persistence & checkout block
    const updatedHours = {
      mon: { is_open: true, open: '08:00', close: '17:00' },
      tue: { is_open: true, open: '08:00', close: '17:00' },
      wed: { is_open: true, open: '08:00', close: '17:00' },
      thu: { is_open: true, open: '08:00', close: '17:00' },
      fri: { is_open: true, open: '08:00', close: '15:00' },
      sat: { is_open: true, open: '09:00', close: '14:00' },
      sun: { is_open: false, open: '08:00', close: '17:00' },
    };

    const savedSchedule = await updateAdminVillageSettings(
      GOLOKAN_VILLAGE_ID,
      {
        business_name: 'KDKMP Desa Golokan',
        whatsapp_number: '6281234567801',
        operating_hours: updatedHours,
        is_temp_closed: false,
      },
      { isDemo: true, actorUserId: ADMIN_GOLOKAN_ID }
    );
    expect(savedSchedule.operating_hours.fri).toEqual({
      is_open: true,
      open: '08:00',
      close: '15:00',
    });
    expect(savedSchedule.operating_hours.sun.is_open).toBe(false);

    const catalogAfterHours = await apiGetVillageCatalog('sidayu', 'golokan', {
      demo: true,
      force: true,
    });
    expect(catalogAfterHours.village.operating_hours.sun.is_open).toBe(false);

    // Closed day (Sunday) blocks submitPublicOrder
    await expect(
      submitPublicOrder(
        {
          villageId: GOLOKAN_VILLAGE_ID,
          customerName: 'Ibu Minggu',
          deliveryMethod: 'Ambil di Koperasi',
          paymentMethod: 'COD',
          items: [{ product_id: adoptedCleo.id, name: adoptedCleo.name, qty: 1, price: 2500, unit: 'botol' }],
          now: '2026-12-20T10:00:00+07:00',
        },
        { demo: true }
      )
    ).rejects.toThrow(/Koperasi sedang tutup/i);

    // Manual Tutup = true overrides open day & open hour
    await updateAdminVillageSettings(
      GOLOKAN_VILLAGE_ID,
      {
        business_name: 'KDKMP Desa Golokan',
        whatsapp_number: '6281234567801',
        operating_hours: updatedHours,
        is_temp_closed: true,
        temp_close_note: 'Tutup mendadak',
      },
      { isDemo: true, actorUserId: ADMIN_GOLOKAN_ID }
    );
    await expect(
      submitPublicOrder(
        {
          villageId: GOLOKAN_VILLAGE_ID,
          customerName: 'Ibu Senin',
          deliveryMethod: 'Ambil di Koperasi',
          paymentMethod: 'COD',
          items: [{ product_id: adoptedCleo.id, name: adoptedCleo.name, qty: 1, price: 2500, unit: 'botol' }],
          now: '2026-12-21T10:00:00+07:00',
        },
        { demo: true }
      )
    ).rejects.toThrow(/Koperasi sedang tutup/i);

    // 7. delivery_enabled & payment_methods persistence + public checkout validation
    const savedDeliveryAndPay = await updateAdminVillageSettings(
      GOLOKAN_VILLAGE_ID,
      {
        business_name: 'KDKMP Desa Golokan',
        whatsapp_number: '6281234567801',
        operating_hours: updatedHours,
        is_temp_closed: false,
        delivery_enabled: false,
        payment_methods: ['Cash', 'QRIS', 'Transfer Bank'],
      },
      { isDemo: true, actorUserId: ADMIN_GOLOKAN_ID }
    );
    expect(savedDeliveryAndPay.delivery_enabled).toBe(false);
    expect(savedDeliveryAndPay.payment_methods).toEqual(['Cash', 'QRIS', 'Transfer Bank']);

    const catalogDeliveryPay = await apiGetVillageCatalog('sidayu', 'golokan', {
      demo: true,
      force: true,
    });
    expect(catalogDeliveryPay.village.delivery_enabled).toBe(false);
    expect(catalogDeliveryPay.village.payment_methods).toEqual(['Cash', 'QRIS', 'Transfer Bank']);

    await expect(
      submitPublicOrder(
        {
          villageId: GOLOKAN_VILLAGE_ID,
          customerName: 'Ibu Delivery Blocked',
          deliveryMethod: 'Diantar',
          paymentMethod: 'Cash',
          items: [{ product_id: adoptedCleo.id, name: adoptedCleo.name, qty: 1, price: 2500, unit: 'botol' }],
          now: '2026-12-21T10:00:00+07:00',
        },
        { demo: true }
      )
    ).rejects.toThrow(/tidak melayani pengiriman/i);

    await expect(
      submitPublicOrder(
        {
          villageId: GOLOKAN_VILLAGE_ID,
          customerName: 'Ibu Payment Invalid',
          deliveryMethod: 'Ambil di Koperasi',
          paymentMethod: 'Kartu Kredit',
          items: [{ product_id: adoptedCleo.id, name: adoptedCleo.name, qty: 1, price: 2500, unit: 'botol' }],
          now: '2026-12-21T10:00:00+07:00',
        },
        { demo: true }
      )
    ).rejects.toThrow(/Pilihan pembayaran tidak tersedia/i);

    const validCustomOrder = await submitPublicOrder(
      {
        villageId: GOLOKAN_VILLAGE_ID,
        customerName: 'Ibu QRIS',
        deliveryMethod: 'Ambil di Koperasi',
        paymentMethod: 'QRIS',
        items: [{ product_id: adoptedCleo.id, name: adoptedCleo.name, qty: 1, price: 2500, unit: 'botol' }],
        now: '2026-12-21T10:00:00+07:00',
      },
      { demo: true }
    );
    expect(validCustomOrder.delivery_method).toBe('Ambil di Koperasi');
    expect(validCustomOrder.payment_method).toBe('QRIS');
  });

  it('invalidates cross-tab cache via localStorage bust tokens, syncs demo_villages across tabs, and patches live village status', async () => {
    const createMemoryStorage = () => {
      const store = new Map();
      return {
        get length() {
          return store.size;
        },
        key(index) {
          return Array.from(store.keys())[index] ?? null;
        },
        getItem(k) {
          return store.has(k) ? store.get(k) : null;
        },
        setItem(k, v) {
          store.set(String(k), String(v));
        },
        removeItem(k) {
          store.delete(String(k));
        },
        clear() {
          store.clear();
        },
      };
    };

    const prevWindow = globalThis.window;
    const mockSessionStorage = createMemoryStorage();
    const mockLocalStorage = createMemoryStorage();
    globalThis.window = {
      sessionStorage: mockSessionStorage,
      localStorage: mockLocalStorage,
    };

    try {
      clearCache();
      resetDemoAdminData();

      // 1. Hydrate from sessionStorage marks fromSession = true, while fresh setCache marks false
      const sessionOnlyEntry = {
        data: { village: { id: GOLOKAN_VILLAGE_ID, is_temp_closed: false }, products: [] },
        cachedAt: Date.now() - 20_000,
        expiresAt: Date.now() + 280_000,
        bustToken: null,
      };
      mockSessionStorage.setItem(
        'kdkmp_cache:catalog:sidayu:golokan',
        JSON.stringify(sessionOnlyEntry)
      );
      const hydrated = getCacheEntry('catalog:sidayu:golokan');
      expect(hydrated?.source).toBe('session');
      expect(hydrated?.fromSession).toBe(true);
      expect(hydrated?.data?.village?.is_temp_closed).toBe(false);

      // 2. Cross-tab bust invalidation rejects older sessionStorage/memoryCache entries
      invalidateVillageCatalogCache();
      expect(mockLocalStorage.getItem(`${CACHE_BUST_PREFIX}catalog:`)).toBeTruthy();
      expect(getCache('catalog:sidayu:golokan')).toBeUndefined();

      // 3. Populate catalog & directory cache as a buyer tab
      const initialCatalog = await getVillageCatalog('sidayu', 'golokan', {
        demo: true,
        force: true,
      });
      const initialDirectory = await getVillageDirectory({ demo: true, force: true });
      expect(initialCatalog?.village?.is_temp_closed).toBe(false);
      expect(initialDirectory.some((v) => v.slug === 'golokan' && !v.is_temp_closed)).toBe(true);

      // Simulate another browser tab (admin) modifying kdkmp:demo_villages in localStorage
      // without calling clearCache in this process's sessionStorage first
      const updatedVillages = initialDirectory.map((v) =>
        v.id === GOLOKAN_VILLAGE_ID
          ? {
              ...v,
              is_temp_closed: true,
              temp_close_note: 'Tutup mendadak',
              operating_hours: {
                ...v.operating_hours,
                sun: { is_open: false, open: '07:00', close: '20:00' },
              },
              updated_at: '2026-12-20T09:00:00Z',
            }
          : v
      );
      mockLocalStorage.setItem(
        'kdkmp:demo_villages',
        JSON.stringify(updatedVillages)
      );

      // Live status check re-syncs demoVillages from localStorage and detects change
      const liveVillage = await getVillageLiveStatus('sidayu', 'golokan', { demo: true });
      expect(liveVillage?.is_temp_closed).toBe(true);
      expect(liveVillage?.temp_close_note).toBe('Tutup mendadak');
      expect(liveVillage?.operating_hours?.sun?.is_open).toBe(false);
      expect(hasVillageLiveChanges(initialCatalog.village, liveVillage)).toBe(true);

      // Patching cache updates both catalog and directory entries while preserving products
      patchCachedVillage('sidayu', 'golokan', liveVillage);
      const patchedCatalog = getCache('catalog:sidayu:golokan');
      expect(patchedCatalog?.village?.is_temp_closed).toBe(true);
      expect(patchedCatalog?.village?.operating_hours?.sun?.is_open).toBe(false);
      expect(patchedCatalog?.products?.length).toBe(initialCatalog.products.length);
      expect(hasVillageLiveChanges(patchedCatalog.village, liveVillage)).toBe(false);

      const patchedDir = getCache('directory:all');
      const patchedGolokanDir = patchedDir?.find((v) => v.id === GOLOKAN_VILLAGE_ID);
      expect(patchedGolokanDir?.is_temp_closed).toBe(true);
      expect(mergeVillageLivePatch(initialCatalog.village, liveVillage).temp_close_note).toBe(
        'Tutup mendadak'
      );
    } finally {
      clearCache();
      resetDemoAdminData();
      if (prevWindow === undefined) {
        delete globalThis.window;
      } else {
        globalThis.window = prevWindow;
      }
    }
  });

  it('fetches single-row live status from v_village_directory in live Supabase mode', async () => {
    vi.resetModules();
    const eqCalls = [];
    const liveRow = {
      id: GOLOKAN_VILLAGE_ID,
      subdistrict_slug: 'sidayu',
      slug: 'golokan',
      business_name: 'KDKMP Desa Golokan',
      is_temp_closed: true,
      temp_close_note: 'Tutup dari perangkat admin',
      operating_hours: { sun: { is_open: false, open: '07:00', close: '20:00' } },
      delivery_enabled: false,
      payment_methods: ['Cash', 'QRIS'],
      is_active: true,
      updated_at: '2026-12-20T09:15:00Z',
    };

    vi.doMock('./supabase', () => ({
      isDemoMode: () => false,
      isSupabaseConfigured: () => true,
      supabase: {
        from: (table) => {
          expect(table).toBe('v_village_directory');
          const chain = {
            select: () => chain,
            eq: (col, val) => {
              eqCalls.push([col, val]);
              return chain;
            },
            maybeSingle: async () => ({ data: liveRow, error: null }),
          };
          return chain;
        },
      },
    }));

    try {
      const freshPublicApi = await import('./publicApi');
      const live = await freshPublicApi.getVillageLiveStatus(' Sidayu ', ' Golokan ');
      expect(eqCalls).toEqual([
        ['subdistrict_slug', 'sidayu'],
        ['slug', 'golokan'],
      ]);
      expect(live).toEqual(liveRow);
    } finally {
      vi.doUnmock('./supabase');
      vi.resetModules();
    }
  });

  it('prevents cache stampede via singleflight coalescing, SWR background refresh, TTL jitter, and invalidation epoch guard', async () => {
    clearCache();

    // 1. applyTtlJitter produces bounded jitter around base TTL
    expect(applyTtlJitter(100_000, 0.15, () => 0)).toBe(85_000);
    expect(applyTtlJitter(100_000, 0.15, () => 0.5)).toBe(100_000);
    expect(applyTtlJitter(100_000, 0.15, () => 1)).toBe(115_000);

    // 2. Concurrent cold cache misses share 1 in-flight fetcher (singleflight)
    let resolveFlight;
    let fetchCalls = 0;
    const sharedFetcher = () => {
      fetchCalls += 1;
      return new Promise((resolve) => {
        resolveFlight = resolve;
      });
    };

    const p1 = withCache('catalog:sidayu:golokan', sharedFetcher, {
      staleWhileRevalidate: true,
    });
    const p2 = withCache('catalog:sidayu:golokan', sharedFetcher, {
      staleWhileRevalidate: true,
    });
    expect(fetchCalls).toBe(1);
    expect(isCacheRevalidating('catalog:sidayu:golokan')).toBe(true);

    resolveFlight({ village: { slug: 'golokan' }, products: [{ id: 'p1' }] });
    const [r1, r2] = await Promise.all([p1, p2]);
    expect(r1).toEqual(r2);
    expect(isCacheRevalidating('catalog:sidayu:golokan')).toBe(false);

    // 3. In-flight invalidation discards stale pre-invalidation response from cache
    let resolvePreInv;
    const preInvPromise = withCache(
      'catalog:sidayu:sukorejo',
      () =>
        new Promise((resolve) => {
          resolvePreInv = resolve;
        }),
      { force: true }
    );
    invalidateCache('catalog:');
    expect(isCacheRevalidating('catalog:sidayu:sukorejo')).toBe(false);
    resolvePreInv({ stale: true });
    await preInvPromise;
    expect(getCache('catalog:sidayu:sukorejo')).toBeUndefined();

    // 4. Stale-While-Revalidate serves stale entry immediately while coalescing 1 background refresh
    const now = Date.now();
    setCache('swr:village', { version: 1 }, 100, now - 500, {
      staleTtlMs: 60_000,
    });
    expect(getCache('swr:village', now)).toBeUndefined();
    expect(getCache('swr:village', now, { allowStale: true })).toEqual({
      version: 1,
    });

    let resolveBg;
    let bgCalls = 0;
    const bgFetcher = () => {
      bgCalls += 1;
      return new Promise((resolve) => {
        resolveBg = resolve;
      });
    };
    const revalidatedA = [];
    const revalidatedB = [];

    const s1 = await withCache('swr:village', bgFetcher, {
      staleWhileRevalidate: true,
      staleTtlMs: 60_000,
      onRevalidate: (val) => revalidatedA.push(val),
    });
    const s2 = await withCache('swr:village', bgFetcher, {
      staleWhileRevalidate: true,
      staleTtlMs: 60_000,
      onRevalidate: (val) => revalidatedB.push(val),
    });

    expect(s1).toEqual({ version: 1 });
    expect(s2).toEqual({ version: 1 });
    expect(bgCalls).toBe(1);
    expect(isCacheRevalidating('swr:village')).toBe(true);

    resolveBg({ version: 2 });
    await new Promise((resolve) => setTimeout(resolve, 10));

    expect(isCacheRevalidating('swr:village')).toBe(false);
    expect(revalidatedA).toEqual([{ version: 2 }]);
    expect(revalidatedB).toEqual([{ version: 2 }]);
    expect(getCache('swr:village')).toEqual({ version: 2 });
  });

  it('uses GET RPC for catalog/live-status, coalesces concurrent live-status calls, and falls back when 0027 RPC is absent', async () => {
    vi.resetModules();
    clearCache();

    let resolveLiveStatus;
    let liveStatusCalls = 0;
    let viewFallbackCalls = 0;
    const rpcCalls = [];

    const mockRpc = vi.fn((fnName, args, opts) => {
      rpcCalls.push({ fnName, args, opts });
      if (fnName === 'get_village_catalog') {
        return Promise.resolve({
          data: {
            subdistrict: { id: 'sub-1', slug: 'sidayu', name: 'Sidayu' },
            village: { id: GOLOKAN_VILLAGE_ID, slug: 'golokan', is_active: true },
            categories: [],
            products: [],
          },
          error: null,
        });
      }
      if (fnName === 'get_village_live_status') {
        liveStatusCalls += 1;
        if (args?.p_desa === 'fallback') {
          return Promise.resolve({
            data: null,
            error: {
              code: 'PGRST202',
              message: 'Could not find the function public.get_village_live_status',
            },
          });
        }
        return new Promise((resolve) => {
          resolveLiveStatus = resolve;
        });
      }
      return Promise.resolve({ data: null, error: null });
    });

    vi.doMock('./supabase', () => ({
      isDemoMode: () => false,
      isSupabaseConfigured: () => true,
      supabase: {
        rpc: mockRpc,
        from: (table) => {
          expect(table).toBe('v_village_directory');
          viewFallbackCalls += 1;
          const chain = {
            select: () => chain,
            eq: () => chain,
            maybeSingle: async () => ({
              data: { id: 'v-fallback', slug: 'fallback', is_active: true },
              error: null,
            }),
          };
          return chain;
        },
      },
    }));

    try {
      const freshPublicApi = await import('./publicApi');

      // 1. get_village_catalog calls RPC with { get: true }
      const catalog = await freshPublicApi.getVillageCatalog('sidayu', 'golokan', {
        force: true,
      });
      expect(catalog.village.slug).toBe('golokan');
      expect(rpcCalls[0]).toEqual({
        fnName: 'get_village_catalog',
        args: { p_kecamatan: 'sidayu', p_desa: 'golokan' },
        opts: { get: true },
      });

      // 2. Concurrent getVillageLiveStatus calls coalesce into 1 GET RPC call
      const l1 = freshPublicApi.getVillageLiveStatus('sidayu', 'golokan');
      const l2 = freshPublicApi.getVillageLiveStatus('sidayu', 'golokan');
      expect(liveStatusCalls).toBe(1);
      resolveLiveStatus({
        data: { id: GOLOKAN_VILLAGE_ID, slug: 'golokan', is_temp_closed: false },
        error: null,
      });
      const [res1, res2] = await Promise.all([l1, l2]);
      expect(res1).toEqual(res2);

      // 3. Missing 0027 RPC falls back cleanly to v_village_directory and remembers capability
      const fb1 = await freshPublicApi.getVillageLiveStatus('sidayu', 'fallback');
      const fb2 = await freshPublicApi.getVillageLiveStatus('sidayu', 'fallback');
      expect(fb1.slug).toBe('fallback');
      expect(fb2.slug).toBe('fallback');
      expect(viewFallbackCalls).toBe(2);
      expect(
        rpcCalls.filter((c) => c.fnName === 'get_village_live_status')
      ).toHaveLength(2);
    } finally {
      clearCache();
      vi.doUnmock('./supabase');
      vi.resetModules();
    }
  });
});
