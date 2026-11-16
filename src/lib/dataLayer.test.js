import { describe, it, expect, beforeEach, vi } from 'vitest';
import { driveImageUrl } from './image';
import { getCache, setCache, clearCache, invalidateCache, withCache } from './cache';
import { isSupabaseConfigured, isDemoMode } from './supabase';
import {
  getSubdistricts,
  getVillageDirectory,
  getVillageCatalog,
  getAdminProducts,
  adjustProductStock,
  getProductStockMovements,
  validateAndSanitizeVillageSettings,
  updateAdminVillageSettings,
} from './api';
import { resetDemoAdminData, SUPER_ADMIN_USER_ID } from './demoData';

const GOLOKAN_VILLAGE_ID = '00000000-0000-4000-8000-352509200800';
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
