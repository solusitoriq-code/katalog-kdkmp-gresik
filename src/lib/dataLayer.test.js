import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  driveImageUrl,
  extractStorageObjectPath,
  isGoogleDriveImageUrl,
  resolveProductImageSources,
} from './image';
import { getCache, setCache, clearCache, invalidateCache, withCache } from './cache';
import { isSupabaseConfigured, isDemoMode } from './supabase';
import {
  getSubdistricts,
  getVillageDirectory,
  getVillageCatalog,
  recordOrderLog,
  createOrder,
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
  getDemoStorageObject,
  resetDemoAdminData,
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

  it('invokes atomic F2-05 PO RPCs (receive, direct purchase, return, payment) in live Supabase mode', async () => {
    const samplePoJson = {
      id: 'po-rpc-1',
      po_number: 'PO-20261115-0001',
      village_id: '00000000-0000-4000-8000-352509200800',
      supplier_id: 'sup-rpc-1',
      supplier: { id: 'sup-rpc-1', name: 'UD Berkah' },
      purchase_date: '2026-11-12',
      status: 'received',
      payment_status: 'paid',
      total_amount: 320000,
      paid_amount: 320000,
      items: [
        {
          id: 'poi-1',
          po_id: 'po-rpc-1',
          product_id: 'prod-1',
          product_name: 'Beras 5kg',
          product_unit: 'karung',
          qty_ordered: 5,
          qty_received: 5,
          qty_returned: 0,
          unit_cost: 64000,
          subtotal: 320000,
        },
      ],
    };

    const mockRpc = vi.fn(async (fnName) => {
      if (
        [
          'receive_purchase_order',
          'create_direct_purchase',
          'return_purchase_order_items',
          'record_po_payment',
        ].includes(fnName)
      ) {
        return { data: samplePoJson, error: null };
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

      const rec = await mockedApi.receivePurchaseOrder(
        'po-rpc-1',
        [{ product_id: 'prod-1', qty_now: 5, unit_cost: 64000 }],
        { purchaseDate: '2026-11-12', note: 'Batch lengkap' }
      );
      expect(mockRpc).toHaveBeenCalledWith('receive_purchase_order', {
        p_po_id: 'po-rpc-1',
        p_items: [{ product_id: 'prod-1', qty_now: 5, unit_cost: 64000 }],
        p_purchase_date: '2026-11-12',
        p_note: 'Batch lengkap',
      });
      expect(rec.po_number).toBe('PO-20261115-0001');

      await mockedApi.createDirectPurchase(
        '00000000-0000-4000-8000-352509200800',
        {
          supplierId: null,
          purchaseDate: '2026-11-10',
          items: [{ product_id: 'prod-1', qty: 4, unit_cost: 62000 }],
          note: 'Tunai',
        }
      );
      expect(mockRpc).toHaveBeenCalledWith('create_direct_purchase', {
        p_village_id: '00000000-0000-4000-8000-352509200800',
        p_supplier_id: null,
        p_purchase_date: '2026-11-10',
        p_items: [{ product_id: 'prod-1', qty: 4, unit_cost: 62000 }],
        p_note: 'Tunai',
      });

      await mockedApi.returnPurchaseOrderItems(
        'po-rpc-1',
        [{ product_id: 'prod-1', qty_return: 1 }],
        'Rusak'
      );
      expect(mockRpc).toHaveBeenCalledWith('return_purchase_order_items', {
        p_po_id: 'po-rpc-1',
        p_items: [{ product_id: 'prod-1', qty_return: 1 }],
        p_reason: 'Rusak',
      });

      await mockedApi.recordPoPayment('po-rpc-1', 150000, 'Transfer BRI');
      expect(mockRpc).toHaveBeenCalledWith('record_po_payment', {
        p_po_id: 'po-rpc-1',
        p_amount: 150000,
        p_note: 'Transfer BRI',
      });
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
        section: 'profit',
        isSuperAdmin: true,
      });
      expect(rpcCalls[1].params.p_village).toBeNull();
      expect(allKdkmpRes.section).toBe('profit');

      await expect(
        mockedApi.getOperationalReport({
          villageId: GOLOKAN_VILLAGE_ID,
          from: '2026-11-16',
          to: '2026-11-15',
          section: 'sales',
        })
      ).rejects.toThrow(/Tanggal awal tidak boleh melebihi tanggal akhir/i);
    } finally {
      vi.doUnmock('./supabase');
      vi.resetModules();
    }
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
    } finally {
      vi.doUnmock('./supabase');
      vi.resetModules();
    }
  });
});

describe('OPT-01 getAdminProfile cache/deduplication, light stock opname list, & deleteStockOpnameSession RPC', () => {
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

  it('uses light select without nested items on getAdminStockOpnames and invokes delete_stock_opname_session RPC in live mode', async () => {
    vi.resetModules();
    const selectStrings = [];
    const rpcCalls = [];

    const mockListRow = {
      id: 'so-list-1',
      opname_number: 'OPN-20261202-000001',
      village_id: GOLOKAN_VILLAGE_ID,
      scope_type: 'all',
      category_id: null,
      status: 'draft',
      total_items: 12,
      total_diff_qty: -1,
      total_diff_value: -15000,
      note: 'Opname pagi',
      created_by: ADMIN_GOLOKAN_ID,
      finalized_by: null,
      finalized_at: null,
      created_at: '2026-12-02T03:00:00Z',
      updated_at: '2026-12-02T03:05:00Z',
      villages: { id: GOLOKAN_VILLAGE_ID, name: 'Golokan', business_name: 'KDKMP Desa Golokan' },
      category: null,
    };

    const makeQueryChain = () => {
      const chain = {
        eq: vi.fn(() => chain),
        or: vi.fn(() => chain),
        order: vi.fn(() => chain),
        range: vi.fn(async () => ({ data: [mockListRow], count: 1, error: null })),
      };
      return chain;
    };

    const mockFrom = vi.fn((table) => {
      if (table === 'stock_opnames') {
        return {
          select: vi.fn((sel) => {
            selectStrings.push(sel);
            return makeQueryChain();
          }),
          delete: vi.fn(() => ({
            eq: vi.fn(() => ({
              eq: vi.fn(async () => ({ error: null })),
              then: (res) => Promise.resolve({ error: null }).then(res),
            })),
          })),
        };
      }
      return {};
    });

    const mockRpc = vi.fn(async (fnName, params) => {
      rpcCalls.push({ fnName, params });
      if (params.p_opname_id === 'so-finalized') {
        return {
          data: null,
          error: { code: '42501', message: 'Sesi stock opname yang sudah difinalisasi terkunci permanen dan tidak dapat dihapus.' },
        };
      }
      if (params.p_opname_id === 'so-missing-rpc') {
        return {
          data: null,
          error: { code: 'PGRST202', message: 'Could not find the function public.delete_stock_opname_session' },
        };
      }
      return { data: { success: true, id: params.p_opname_id }, error: null };
    });

    vi.doMock('./supabase', () => ({
      supabase: { from: mockFrom, rpc: mockRpc },
      isSupabaseConfigured: () => true,
      isDemoMode: () => false,
    }));

    try {
      const mockedApi = await import('./api');
      const listRes = await mockedApi.getAdminStockOpnames({
        villageId: GOLOKAN_VILLAGE_ID,
      });
      expect(selectStrings).toHaveLength(1);
      expect(selectStrings[0]).not.toMatch(/stock_opname_items|items:/);
      expect(listRes.stockOpnames).toHaveLength(1);
      expect(listRes.stockOpnames[0]).toMatchObject({
        id: 'so-list-1',
        total_items: 12,
        total_diff_qty: -1,
        total_diff_value: -15000,
        items: [],
      });

      const delRes = await mockedApi.deleteStockOpnameSession('so-list-1');
      expect(delRes).toEqual({ success: true });
      expect(rpcCalls[0]).toEqual({
        fnName: 'delete_stock_opname_session',
        params: { p_opname_id: 'so-list-1' },
      });

      await expect(
        mockedApi.deleteStockOpnameSession('so-finalized')
      ).rejects.toThrow(/terkunci permanen/i);

      // Safe fallback only when RPC does not exist yet
      const fallbackRes = await mockedApi.deleteStockOpnameSession('so-missing-rpc', {
        villageId: GOLOKAN_VILLAGE_ID,
      });
      expect(fallbackRes).toEqual({ success: true });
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

      const adminCats = await freshApi.getAdminCategories(GOLOKAN_VILLAGE_ID);
      const adminUnits = await freshApi.getAdminProductUnits();
      const report = await freshApi.getOperationalReport({ villageId: GOLOKAN_VILLAGE_ID, section: 'sales' });

      expect(subs).toHaveLength(1);
      expect(dir).toHaveLength(1);
      expect(cat.village.business_name).toBe('KDKMP Live');
      expect(log.id).toBe('live-1');
      expect(ord.id).toBe('live-1');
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
