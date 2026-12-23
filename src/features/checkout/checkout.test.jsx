import { describe, it, expect, beforeEach, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { buildOrderMessage, buildWaUrl } from '../../lib/whatsapp';
import {
  getAdminOrders,
  getVillageStats,
} from '../../lib/api';
import {
  recordOrderLog,
  createOrder,
} from '../../lib/publicApi';
import { resetDemoAdminData } from '../../lib/demoData';
import {
  BUYER_STORAGE_KEY,
  readBuyerFromStorage,
  writeBuyerToStorage,
  validateCheckoutForm,
  computeOrderPricing,
  preOpenWhatsAppTab,
  openWhatsAppUrl,
  applyCheckoutSuccess,
  CheckoutSheet,
  WaBlockedSheet,
  CheckoutOrderSummary,
  CheckoutClosedNotice,
  submitCheckoutOrder,
  submitCheckoutOrderWithLimits,
} from './index';
import { revalidateCartItems } from '../cart/cartUtils';
import { QtyStepper } from '../cart/QtyStepper';
import { getAvailableStockLimit } from '../../lib/inventory';

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, val) => map.set(key, String(val)),
    removeItem: (key) => map.delete(key),
    clear: () => map.clear(),
  };
}

const SAMPLE_VILLAGE = {
  id: '00000000-0000-4000-8000-352509200800',
  name: 'Golokan',
  slug: 'golokan',
  type: 'desa',
  business_name: 'KDKMP Desa Golokan',
  whatsapp_number: '6281234567801',
  opening_hour: '07:00',
  closing_hour: '20:00',
};

const SAMPLE_ITEMS = [
  {
    productId: 'p1',
    name: 'Beras Pandan Wangi 5kg',
    unit: 'karung',
    price: 72000,
    qty: 1,
  },
  {
    productId: 'p2',
    name: 'Minyak Goreng Kemasan 2L',
    unit: 'pouch',
    price: 35000,
    qty: 2,
  },
  {
    productId: 'p3',
    name: 'Gula Pasir Kristal 1kg',
    unit: 'kg',
    price: 17500,
    qty: 1,
  },
];

describe('Checkout & WhatsApp (S07)', () => {
  beforeEach(() => {
    const storage = createMemoryStorage();
    Object.defineProperty(globalThis, 'localStorage', {
      value: storage,
      configurable: true,
      writable: true,
    });
  });

  it('validates Diantar vs Ambil di Koperasi (requires address only when Diantar)', () => {
    const missingBoth = validateCheckoutForm({
      name: '   ',
      address: '',
      deliveryMethod: 'Diantar',
      paymentMethod: 'COD',
    });
    expect(missingBoth.isValid).toBe(false);
    expect(missingBoth.errors.name).toBe('Nama penerima wajib diisi.');
    expect(missingBoth.errors.address).toBe(
      'Alamat / patokan RT-RW wajib diisi.'
    );

    const validDiantar = validateCheckoutForm({
      name: 'Ibu Siti',
      address: 'RT 03 RW 02 (Samping Posyandu)',
      deliveryMethod: 'Diantar',
      paymentMethod: 'COD',
    });
    expect(validDiantar.isValid).toBe(true);
    expect(validDiantar.errors).toEqual({});

    const validPickupWithoutAddress = validateCheckoutForm({
      name: 'Pak Budi',
      address: '',
      deliveryMethod: 'Ambil di Koperasi',
      paymentMethod: 'Transfer-QRIS',
    });
    expect(validPickupWithoutAddress.isValid).toBe(true);
    expect(validPickupWithoutAddress.errors).toEqual({});
  });

  it('builds aligned WhatsApp order message for Diantar vs Ambil di Koperasi', () => {
    const msgDiantar = buildOrderMessage({
      village: SAMPLE_VILLAGE,
      items: SAMPLE_ITEMS,
      buyer: {
        name: 'Ibu Siti',
        address: 'RT 03 RW 02 (Samping Posyandu)',
        deliveryMethod: 'Diantar',
        paymentMethod: 'COD',
        note: 'Titip di teras jika sedang keluar',
      },
      now: '2026-11-09T09:30:00+07:00',
    });

    const msgPickup = buildOrderMessage({
      village: SAMPLE_VILLAGE,
      items: SAMPLE_ITEMS,
      buyer: {
        name: 'Pak Budi',
        address: 'RT 01 RW 01 (tidak boleh tampil saat ambil di koperasi)',
        deliveryMethod: 'Ambil di Koperasi',
        paymentMethod: 'Transfer-QRIS',
      },
      now: '2026-11-09T09:30:00+07:00',
    });

    // Check column alignment inside monospace block ```
    const codeBlockLines = msgDiantar
      .split('```')[1]
      .trim()
      .split('\n');
    expect(codeBlockLines).toHaveLength(3);
    const colonPositions = codeBlockLines.map((line) => line.indexOf(' : Rp '));
    expect(new Set(colonPositions).size).toBe(1);
    expect(colonPositions[0]).toBeGreaterThan(0);

    // Diantar checks
    expect(msgDiantar).toContain('- Nama       : Ibu Siti');
    expect(msgDiantar).toContain(
      '- Alamat     : RT 03 RW 02 (Samping Posyandu)'
    );
    expect(msgDiantar).toContain('- Pengiriman : Diantar ke Rumah');
    expect(msgDiantar).toContain('- Pembayaran : Bayar di Tempat (COD)');
    expect(msgDiantar).toContain(
      '- Catatan    : Titip di teras jika sedang keluar'
    );
    expect(msgDiantar).toContain('- Waktu      : 09/11/2026 09.30 WIB');

    // Ambil di Koperasi checks
    expect(msgPickup).toContain('- Nama       : Pak Budi');
    expect(msgPickup).not.toContain('- Alamat');
    expect(msgPickup).toContain('- Pengiriman : Ambil di Koperasi');
    expect(msgPickup).toContain('- Pembayaran : Transfer / QRIS');
    expect(msgPickup).not.toContain('- Catatan');
    expect(msgPickup).toContain('- Waktu      : 09/11/2026 09.30 WIB');
  });

  it('persists buyer name, address, deliveryMethod, and paymentMethod in localStorage while excluding note', () => {
    writeBuyerToStorage({
      name: 'Ibu Siti',
      address: 'RT 03 RW 02',
      deliveryMethod: 'Ambil di Koperasi',
      paymentMethod: 'Transfer-QRIS',
      note: 'Catatan rahasia tidak boleh disimpan',
    });

    const rawStored = globalThis.localStorage.getItem(BUYER_STORAGE_KEY);
    expect(rawStored).not.toContain('Catatan rahasia');
    expect(JSON.parse(rawStored)).toEqual({
      name: 'Ibu Siti',
      address: 'RT 03 RW 02',
      deliveryMethod: 'Ambil di Koperasi',
      paymentMethod: 'Transfer-QRIS',
    });

    const loaded = readBuyerFromStorage();
    expect(loaded).toEqual({
      name: 'Ibu Siti',
      address: 'RT 03 RW 02',
      deliveryMethod: 'Ambil di Koperasi',
      paymentMethod: 'Transfer-QRIS',
    });
    expect(loaded.note).toBeUndefined();
  });

  it('renders 1-line closed store notice with opening time from village data when closed, and hides when open', () => {
    const openHtml = renderToStaticMarkup(
      <CheckoutClosedNotice village={SAMPLE_VILLAGE} now="10:00" />
    );
    expect(openHtml).toBe('');

    const closedHtml = renderToStaticMarkup(
      <CheckoutClosedNotice village={SAMPLE_VILLAGE} now="21:15" />
    );
    expect(closedHtml).toContain('Koperasi tutup. Buka kembali');
    expect(closedHtml).toContain('07.00');
    expect(closedHtml).toContain('WIB.');
    expect(closedHtml).toContain('truncate');
    expect(closedHtml).toContain('tabular-nums');

    const overnightVillage = {
      ...SAMPLE_VILLAGE,
      opening_hour: '16:00',
      closing_hour: '01:00',
    };
    const closedOvernightHtml = renderToStaticMarkup(
      <CheckoutClosedNotice village={overnightVillage} now="09:00" />
    );
    expect(closedOvernightHtml).toContain('Koperasi tutup. Buka kembali');
    expect(closedOvernightHtml).toContain('16.00');
    expect(closedOvernightHtml).toContain('WIB.');
  });

  it('renders CheckoutOrderSummary with item + qty + right-aligned subtotal and total <Money>', () => {
    const html = renderToStaticMarkup(
      <CheckoutOrderSummary items={SAMPLE_ITEMS} />
    );
    expect(html).toContain('Beras Pandan Wangi 5kg');
    expect(html).toContain('Minyak Goreng Kemasan 2L');
    expect(html).toContain('Rp 72.000');
    expect(html).toContain('Rp 70.000');
    expect(html).toContain('Rp 17.500');
    expect(html).toContain('Rp 159.500');
    expect(html).toContain('text-right');
    expect(html).toContain('tabular-nums');
  });

  it('renders CheckoutSheet with full mobile bottom sheet, md/lg 420px drawer, sticky Kirim via WhatsApp button, conditional address field, and blocked-tab fallback without Kosongkan keranjang text', () => {
    const diantarHtml = renderToStaticMarkup(
      <CheckoutSheet
        open
        village={SAMPLE_VILLAGE}
        items={SAMPLE_ITEMS}
        now="21:00"
        initialBuyer={{
          name: '',
          address: '',
          deliveryMethod: 'Diantar',
          paymentMethod: 'COD',
        }}
        initialErrors={{
          name: 'Nama penerima wajib diisi.',
          address: 'Alamat / patokan RT-RW wajib diisi.',
        }}
      />
    );

    expect(diantarHtml).toContain('h-dvh');
    expect(diantarHtml).toContain('md:w-[420px]');
    expect(diantarHtml).toContain('sticky bottom-0');
    expect(diantarHtml).toContain('Kirim via WhatsApp');
    expect(diantarHtml).toContain('Nama Penerima *');
    expect(diantarHtml).toContain('Alamat / Patokan RT-RW *');
    expect(diantarHtml).toContain('Nama penerima wajib diisi.');
    expect(diantarHtml).toContain('Alamat / patokan RT-RW wajib diisi.');
    expect(diantarHtml).toContain('Koperasi tutup. Buka kembali');
    expect(diantarHtml).toContain('disabled=""');
    expect(diantarHtml).not.toContain('Kosongkan keranjang');

    const pickupHtml = renderToStaticMarkup(
      <CheckoutSheet
        open
        village={SAMPLE_VILLAGE}
        items={SAMPLE_ITEMS}
        now="10:00"
        initialBuyer={{
          name: 'Pak Budi',
          address: 'RT 01 RW 01',
          deliveryMethod: 'Ambil di Koperasi',
          paymentMethod: 'Transfer-QRIS',
        }}
      />
    );
    expect(pickupHtml).not.toContain('Alamat / Patokan RT-RW *');
    expect(pickupHtml).not.toContain('Koperasi tutup.');

    const waUrl = buildWaUrl(SAMPLE_VILLAGE.whatsapp_number, 'Halo KDKMP');
    const blockedSheetHtml = renderToStaticMarkup(
      <WaBlockedSheet open url={waUrl} onClose={() => {}} />
    );
    expect(blockedSheetHtml).toContain('Buka WhatsApp');
    expect(blockedSheetHtml).toContain('Tab baru WhatsApp terblokir browser.');
    expect(blockedSheetHtml).toContain('target="_blank"');
    expect(blockedSheetHtml).toContain('rel="noopener noreferrer"');
    expect(blockedSheetHtml).toContain('Tutup');
    expect(blockedSheetHtml).not.toContain('Kosongkan keranjang');

    const standaloneBlockedHtml = renderToStaticMarkup(
      <CheckoutSheet
        open
        village={SAMPLE_VILLAGE}
        items={[]}
        now="10:00"
        initialBlockedWaUrl={waUrl}
      />
    );
    expect(standaloneBlockedHtml).toContain('Buka WhatsApp');
    expect(standaloneBlockedHtml).toContain('Tab baru WhatsApp terblokir browser.');
    expect(standaloneBlockedHtml).not.toContain('Kosongkan keranjang');
  });

  it('opens wa.me in a new tab only without redirecting the current tab when popup is blocked', () => {
    const waUrl = buildWaUrl(SAMPLE_VILLAGE.whatsapp_number, 'Halo KDKMP');

    const openedPopup = { closed: false, opener: { placeholder: true } };
    const mockPopupWin = {
      open: vi.fn(() => openedPopup),
      location: { href: '' },
    };
    const resOpen = openWhatsAppUrl(waUrl, mockPopupWin);
    expect(resOpen).toEqual({ method: 'window.open', url: waUrl });
    expect(mockPopupWin.open).toHaveBeenCalledWith(waUrl, '_blank');
    expect(openedPopup.opener).toBeNull();
    expect(mockPopupWin.location.href).toBe('');

    const mockBlockedWin = {
      open: vi.fn(() => null),
      location: { href: 'https://kdkmpgresik.my.id/sidayu/golokan' },
    };
    const resBlocked = openWhatsAppUrl(waUrl, mockBlockedWin);
    expect(resBlocked).toEqual({ method: 'blocked', url: waUrl });
    expect(mockBlockedWin.open).toHaveBeenCalledOnce();
    expect(mockBlockedWin.location.href).toBe('https://kdkmpgresik.my.id/sidayu/golokan');

    const preOpenedTab = { closed: false, opener: { ref: true }, location: { href: '' } };
    const mockPreOpenWin = {
      open: vi.fn(() => preOpenedTab),
    };
    const tab = preOpenWhatsAppTab(mockPreOpenWin);
    expect(tab).toBe(preOpenedTab);
    expect(mockPreOpenWin.open).toHaveBeenCalledWith('', '_blank');
    expect(preOpenedTab.opener).toBeNull();

    const resPreOpened = openWhatsAppUrl(waUrl, mockBlockedWin, { targetWindow: tab });
    expect(resPreOpened).toEqual({ method: 'window.open', url: waUrl });
    expect(tab.location.href).toBe(waUrl);
    expect(mockBlockedWin.location.href).toBe('https://kdkmpgresik.my.id/sidayu/golokan');
  });

  it('clears cart and closes sheet immediately on checkout completion, with blocked-tab fallback handling', async () => {
    const waUrl = buildWaUrl(SAMPLE_VILLAGE.whatsapp_number, 'Halo KDKMP');

    const clearCartNormal = vi.fn();
    const resetFormNormal = vi.fn();
    const onSubmitNormal = vi.fn();
    const onCloseNormal = vi.fn();
    const onWaBlockedNormal = vi.fn();
    const normalOutcome = applyCheckoutSuccess({
      result: { url: waUrl, openResult: { method: 'window.open', url: waUrl } },
      clearCart: clearCartNormal,
      resetForm: resetFormNormal,
      onSubmitOrder: onSubmitNormal,
      onWaBlocked: onWaBlockedNormal,
      onClose: onCloseNormal,
    });
    expect(normalOutcome).toBe('closed');
    expect(clearCartNormal).toHaveBeenCalledOnce();
    expect(resetFormNormal).toHaveBeenCalledOnce();
    expect(onSubmitNormal).toHaveBeenCalledOnce();
    expect(onCloseNormal).toHaveBeenCalledOnce();
    expect(onWaBlockedNormal).not.toHaveBeenCalled();

    const clearCartBlocked = vi.fn();
    const onCloseBlocked = vi.fn();
    const onWaBlocked = vi.fn();
    const blockedParentOutcome = applyCheckoutSuccess({
      result: { url: waUrl, openResult: { method: 'blocked', url: waUrl } },
      clearCart: clearCartBlocked,
      resetForm: vi.fn(),
      onClose: onCloseBlocked,
      onWaBlocked,
    });
    expect(blockedParentOutcome).toBe('blocked-parent');
    expect(clearCartBlocked).toHaveBeenCalledOnce();
    expect(onCloseBlocked).toHaveBeenCalledOnce();
    expect(onWaBlocked).toHaveBeenCalledWith({
      url: waUrl,
      openResult: { method: 'blocked', url: waUrl },
    });

    const clearCartStandalone = vi.fn();
    const onBlockedFallback = vi.fn();
    const blockedLocalOutcome = applyCheckoutSuccess({
      result: { url: waUrl, openResult: { method: 'blocked', url: waUrl } },
      clearCart: clearCartStandalone,
      onBlockedFallback,
    });
    expect(blockedLocalOutcome).toBe('blocked-local');
    expect(clearCartStandalone).toHaveBeenCalledOnce();
    expect(onBlockedFallback).toHaveBeenCalledWith(waUrl);

    const preTabSuccess = { closed: false, opener: {}, location: { href: '' }, close: vi.fn() };
    const limitSuccess = await submitCheckoutOrderWithLimits({
      village: SAMPLE_VILLAGE,
      items: [{ productId: 'p-lpg', name: 'Gas LPG 3 Kg', unit: 'tabung', price: 18000, qty: 1 }],
      buyer: {
        name: 'Ibu Sari',
        address: 'RT 01 RW 02',
        nik: '3525090101900001',
        kkNumber: '3525091001010001',
        deliveryMethod: 'Ambil di Koperasi',
        paymentMethod: 'COD',
      },
      now: '2026-12-01T10:00:00+07:00',
      onSubmitPublicOrder: async (payload) => ({ id: 'ord-pub-2', ...payload }),
      onRecordOrderLog: async () => ({}),
      targetWindow: preTabSuccess,
    });
    expect(limitSuccess.openResult.method).toBe('window.open');
    expect(preTabSuccess.opener).toBeNull();
    expect(preTabSuccess.location.href).toBe(limitSuccess.url);
    expect(preTabSuccess.close).not.toHaveBeenCalled();

    const preTabFail = { closed: false, opener: {}, location: { href: '' }, close: vi.fn() };
    await expect(
      submitCheckoutOrderWithLimits({
        village: SAMPLE_VILLAGE,
        items: [{ productId: 'p-lpg', name: 'Gas LPG 3 Kg', unit: 'tabung', price: 18000, qty: 1 }],
        buyer: {
          name: 'Ibu Sari',
          nik: '3525090101900001',
          kkNumber: '3525091001010001',
          deliveryMethod: 'Ambil di Koperasi',
          paymentMethod: 'COD',
        },
        now: '2026-12-01T10:00:00+07:00',
        onSubmitPublicOrder: async () => {
          throw new Error('Kuota habis.');
        },
        targetWindow: preTabFail,
      })
    ).rejects.toThrow('Kuota habis.');
    expect(preTabFail.close).toHaveBeenCalledOnce();
  });

  it('writes only 1 order_logs entry and 1 orders row with sum(qty) items_count on public checkout (F2-01 Bug 4 & 5)', async () => {
    resetDemoAdminData();
    const demoGolokanId = SAMPLE_VILLAGE.id;

    const beforeStats = await getVillageStats(demoGolokanId, 7, { isDemo: true });
    const beforeOrders = await getAdminOrders(
      { villageId: demoGolokanId, pageSize: 100 },
      { isDemo: true }
    );

    const mockOpenWa = vi.fn(() => ({ method: 'window.open' }));
    const res = submitCheckoutOrder({
      village: { ...SAMPLE_VILLAGE, id: demoGolokanId },
      items: [
        { productId: '00000000-0000-4000-8002-352509200801', name: 'Beras Pandan', qty: 2, price: 72000, unit: 'sak' },
        { productId: '00000000-0000-4000-8002-352509200804', name: 'Minyak 2L', qty: 3, price: 35000, unit: 'pouch' },
      ],
      buyer: {
        name: 'Ibu Regresi Checkout',
        address: 'RT 01 RW 01 Golokan',
        phone: '081234567800',
        deliveryMethod: 'Diantar',
        paymentMethod: 'COD',
      },
      note: 'Jangan dibanting',
      now: '2026-12-01T10:00:00+07:00',
      onRecordOrderLog: (payload) => recordOrderLog(payload, { isDemo: true }),
      onCreateOrder: (payload) => createOrder(payload, { isDemo: true }),
      onOpenWa: mockOpenWa,
    });

    await new Promise((resolve) => setTimeout(resolve, 25));

    expect(mockOpenWa).toHaveBeenCalledOnce();
    expect(res.totalItems).toBe(5);

    const afterStats = await getVillageStats(demoGolokanId, 7, { isDemo: true });
    expect(afterStats.summary.checkout_count).toBe(beforeStats.summary.checkout_count + 1);

    const afterOrders = await getAdminOrders(
      { villageId: demoGolokanId, pageSize: 100 },
      { isDemo: true }
    );
    expect(afterOrders.total).toBe(beforeOrders.total + 1);

    const createdOrder = afterOrders.orders.find(
      (o) => o.customer_name === 'Ibu Regresi Checkout'
    );
    expect(createdOrder).toBeTruthy();
    expect(createdOrder.items_count).toBe(5);
    expect(afterOrders.orders.filter((o) => o.customer_name === 'Pelanggan WA')).toHaveLength(
      beforeOrders.orders.filter((o) => o.customer_name === 'Pelanggan WA').length
    );
  });

  it('calls order_logs.insert once (max 100) and orders.insert once (unclamped > 100) in Supabase checkout flow', async () => {
    vi.resetModules();
    const orderLogsInserts = [];
    const ordersInserts = [];

    vi.doMock('../../lib/supabase', () => ({
      isDemoMode: () => false,
      supabase: {
        from: (table) => {
          if (table === 'order_logs') {
            return {
              insert: (payload) => {
                orderLogsInserts.push(payload);
                return {
                  select: () => ({
                    single: async () => ({ data: { id: 'log-1' }, error: null }),
                  }),
                };
              },
            };
          }
          if (table === 'orders') {
            return {
              insert: (payload) => {
                ordersInserts.push(payload);
                return {
                  select: () => ({
                    single: async () => ({ data: { id: 'ord-1', ...payload }, error: null }),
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
      const { submitCheckoutOrder: submitFresh } = await import('./checkoutSubmit');
      const result = submitFresh({
        village: SAMPLE_VILLAGE,
        items: [{ productId: 'p-bulk', name: 'Air Mineral', qty: 120, price: 3000, unit: 'botol' }],
        buyer: {
          name: 'Pak Haji',
          address: 'Balai Desa',
          deliveryMethod: 'Diantar',
          paymentMethod: 'COD',
        },
        now: '2026-12-01T10:00:00+07:00',
        onOpenWa: vi.fn(() => ({ method: 'window.open' })),
      });

      await new Promise((resolve) => setTimeout(resolve, 25));

      expect(result.totalItems).toBe(120);
      expect(orderLogsInserts).toHaveLength(1);
      expect(orderLogsInserts[0].items_count).toBe(100);
      expect(ordersInserts).toHaveLength(1);
      expect(ordersInserts[0].items_count).toBe(120);
    } finally {
      vi.doUnmock('../../lib/supabase');
      vi.resetModules();
    }
  });

  it('computes order pricing and renders Ongkir + Total Akhir in CheckoutOrderSummary (F2-03)', () => {
    const village = {
      ...SAMPLE_VILLAGE,
      delivery_fee: 5000,
      free_delivery_min: 50000,
    };
    const smallItems = [{ productId: 'p-minyak', name: 'Minyak Goreng', unit: 'pouch', price: 35000, qty: 1 }];

    const diantarBelowMin = computeOrderPricing({
      items: smallItems,
      deliveryMethod: 'Diantar',
      village,
    });
    expect(diantarBelowMin).toEqual({
      itemsTotal: 35000,
      deliveryFee: 5000,
      grandTotal: 40000,
      isFreeDelivery: false,
      isPickup: false,
    });

    const pickupBelowMin = computeOrderPricing({
      items: smallItems,
      deliveryMethod: 'Ambil di Koperasi',
      village,
    });
    expect(pickupBelowMin).toEqual({
      itemsTotal: 35000,
      deliveryFee: 0,
      grandTotal: 35000,
      isFreeDelivery: true,
      isPickup: true,
    });

    const diantarAboveMin = computeOrderPricing({
      items: SAMPLE_ITEMS,
      deliveryMethod: 'Diantar',
      village,
    });
    expect(diantarAboveMin).toEqual({
      itemsTotal: 159500,
      deliveryFee: 0,
      grandTotal: 159500,
      isFreeDelivery: true,
      isPickup: false,
    });

    const feeSummaryHtml = renderToStaticMarkup(
      <CheckoutOrderSummary
        items={smallItems}
        village={village}
        deliveryMethod="Diantar"
      />
    );
    expect(feeSummaryHtml).toContain('Subtotal');
    expect(feeSummaryHtml).toContain('Ongkir');
    expect(feeSummaryHtml).toContain('Rp 5.000');
    expect(feeSummaryHtml).toContain('Total Akhir');
    expect(feeSummaryHtml).toContain('Rp 40.000');

    const freeSummaryHtml = renderToStaticMarkup(
      <CheckoutOrderSummary
        items={smallItems}
        village={village}
        deliveryMethod="Ambil di Koperasi"
      />
    );
    expect(freeSummaryHtml).toContain('Ongkir');
    expect(freeSummaryHtml).toContain('(Gratis)');
    expect(freeSummaryHtml).toContain('Rp 0');
    expect(freeSummaryHtml).toContain('Rp 35.000');
  });

  it('shows Tutup notice with note and blocks checkout when is_temp_closed or closed day', async () => {
    const htmlWithNote = renderToStaticMarkup(
      <CheckoutClosedNotice
        village={{
          ...SAMPLE_VILLAGE,
          is_temp_closed: true,
          temp_close_note: 'Rapat pengurus koperasi',
        }}
        now="10:00"
      />
    );
    expect(htmlWithNote).toContain('Tutup: Rapat pengurus koperasi');

    const htmlNoNote = renderToStaticMarkup(
      <CheckoutClosedNotice
        village={{
          ...SAMPLE_VILLAGE,
          is_temp_closed: true,
          temp_close_note: null,
        }}
        now="10:00"
      />
    );
    expect(htmlNoNote).toContain('Koperasi sedang tutup.');

    const closedSheetHtml = renderToStaticMarkup(
      <CheckoutSheet
        open
        village={{
          ...SAMPLE_VILLAGE,
          is_temp_closed: true,
          temp_close_note: 'Tutup mendadak',
        }}
        items={SAMPLE_ITEMS}
        now="10:00"
      />
    );
    expect(closedSheetHtml).toContain('Tutup: Tutup mendadak');
    expect(closedSheetHtml).toContain('disabled=""');

    expect(() =>
      submitCheckoutOrder({
        village: {
          ...SAMPLE_VILLAGE,
          is_temp_closed: true,
        },
        items: SAMPLE_ITEMS,
        buyer: {
          name: 'Pak Budi',
          address: 'RT 01',
          deliveryMethod: 'Diantar',
          paymentMethod: 'COD',
        },
        now: '2026-12-01T10:00:00+07:00',
        onOpenWa: vi.fn(),
      })
    ).toThrow(/Koperasi sedang tutup/i);

    await expect(
      submitCheckoutOrderWithLimits({
        village: {
          ...SAMPLE_VILLAGE,
          operating_hours: {
            mon: { is_open: true, open: '08:00', close: '17:00' },
            tue: { is_open: true, open: '08:00', close: '17:00' },
            wed: { is_open: true, open: '08:00', close: '17:00' },
            thu: { is_open: true, open: '08:00', close: '17:00' },
            fri: { is_open: true, open: '08:00', close: '17:00' },
            sat: { is_open: true, open: '08:00', close: '17:00' },
            sun: { is_open: false, open: '08:00', close: '17:00' },
          },
        },
        items: SAMPLE_ITEMS,
        buyer: {
          name: 'Pak Budi',
          address: 'RT 01',
          deliveryMethod: 'Diantar',
          paymentMethod: 'COD',
        },
        now: '2026-12-20T10:00:00+07:00',
        onOpenWa: vi.fn(),
      })
    ).rejects.toThrow(/Koperasi sedang tutup/i);
  });

  it('includes delivery fee in submitCheckoutOrder WA message and total (F2-03)', async () => {
    resetDemoAdminData();
    const demoGolokanId = SAMPLE_VILLAGE.id;
    const beforeOrders = await getAdminOrders(
      { villageId: demoGolokanId, pageSize: 100 },
      { isDemo: true }
    );

    const mockOpenWa = vi.fn(() => ({ method: 'window.open' }));
    const result = submitCheckoutOrder({
      village: {
        ...SAMPLE_VILLAGE,
        delivery_fee: 5000,
        free_delivery_min: 100000,
      },
      items: [
        {
          productId: 'demo-p-1',
          name: 'Beras 2kg',
          unit: 'kantong',
          price: 30000,
          qty: 1,
        },
      ],
      buyer: {
        name: 'Ibu Ongkir Test',
        address: 'RT 02 RW 01',
        deliveryMethod: 'Diantar',
        paymentMethod: 'COD',
      },
      now: '2026-11-15T10:00:00+07:00',
      onRecordOrderLog: (payload) => recordOrderLog(payload, { isDemo: true }),
      onCreateOrder: (payload) => createOrder(payload, { isDemo: true }),
      onOpenWa: mockOpenWa,
    });

    expect(result.deliveryFee).toBe(5000);
    expect(result.grandTotal).toBe(35000);
    expect(result.message).toContain('Ongkir');
    expect(result.message).toContain('Rp 5.000');
    expect(result.message).toContain('Total Akhir');
    expect(result.message).toContain('Rp 35.000');

    await new Promise((resolve) => setTimeout(resolve, 25));

    const afterOrders = await getAdminOrders(
      { villageId: demoGolokanId, pageSize: 100 },
      { isDemo: true }
    );
    const created = afterOrders.orders.find(
      (o) => o.customer_name === 'Ibu Ongkir Test'
    );
    expect(created).toBeTruthy();
    expect(created.total).toBe(35000);
    expect(afterOrders.total).toBe(beforeOrders.total + 1);
  });

  it('enforces public stock_qty ceiling in revalidateCartItems, getAvailableStockLimit, and QtyStepper (F2-03)', () => {
    expect(
      getAvailableStockLimit({
        track_stock: true,
        stock_status: 'ready',
        stock_qty: 3,
      })
    ).toBe(3);

    expect(
      getAvailableStockLimit({
        track_stock: true,
        stock_status: 'pre-order',
        stock_qty: 0,
      })
    ).toBe(Infinity);

    expect(
      getAvailableStockLimit({
        track_stock: false,
        stock_status: 'ready',
        stock_qty: 0,
      })
    ).toBe(Infinity);

    const revalidated = revalidateCartItems(
      [
        { productId: 'p-tracked', name: 'Gula', unit: 'kg', price: 16000, qty: 5 },
        { productId: 'p-empty', name: 'Telur', unit: 'kg', price: 28000, qty: 2 },
        { productId: 'p-po', name: 'Parcel', unit: 'paket', price: 90000, qty: 4 },
      ],
      [
        { id: 'p-tracked', name: 'Gula', unit: 'kg', price: 16000, track_stock: true, stock_qty: 2, stock_status: 'ready' },
        { id: 'p-empty', name: 'Telur', unit: 'kg', price: 28000, track_stock: true, stock_qty: 0, stock_status: 'habis' },
        { id: 'p-po', name: 'Parcel', unit: 'paket', price: 90000, track_stock: true, stock_qty: 0, stock_status: 'pre-order' },
      ]
    );

    expect(revalidated.items).toHaveLength(2);
    expect(revalidated.items[0].qty).toBe(2);
    expect(revalidated.items[1].qty).toBe(4);
    expect(revalidated.qtyAdjustedCount).toBe(1);
    expect(revalidated.removedCount).toBe(1);
    expect(revalidated.notice).toContain('stok');

    const stepperAtLimitHtml = renderToStaticMarkup(
      <QtyStepper
        qty={3}
        incrementDisabled
        onIncrement={() => {}}
        onDecrement={() => {}}
      />
    );
    expect(stepperAtLimitHtml).toMatch(
      /(?=[^>]*aria-label="Tambah produk")(?=[^>]*disabled="")/
    );
  });

  it('validates NIK & KK conditionally, omits KK from WhatsApp, renders CheckoutSheet NIK/KK inputs, and blocks submit when limit exceeded', async () => {
    const baseBuyer = {
      name: 'Ibu Sari',
      address: 'RT 01 RW 02',
      deliveryMethod: 'Ambil di Koperasi',
      paymentMethod: 'COD',
    };

    expect(
      validateCheckoutForm(baseBuyer, { requireNik: true, requireKk: false }).errors.nik
    ).toBeTruthy();
    expect(
      validateCheckoutForm(
        { ...baseBuyer, nik: '3525090101900001' },
        { requireNik: true, requireKk: true }
      ).errors.kkNumber
    ).toBeTruthy();
    expect(
      validateCheckoutForm(
        { ...baseBuyer, nik: '3525090101900001', kkNumber: '3525091001010001' },
        { requireNik: true, requireKk: true }
      ).isValid
    ).toBe(true);

    const waMsgWithNik = buildOrderMessage({
      village: SAMPLE_VILLAGE,
      items: [{ name: 'Gas LPG 3 Kg', unit: 'tabung', price: 18000, qty: 1 }],
      buyer: { ...baseBuyer, nik: '3525090101900001', kkNumber: '3525091001010001' },
      now: '2026-12-01T10:00:00+07:00',
    });
    expect(waMsgWithNik).toContain('3525090101900001');
    expect(waMsgWithNik).not.toContain('3525091001010001');

    const limitedProducts = [
      {
        id: 'p-lpg',
        name: 'Gas LPG 3 Kg',
        unit: 'tabung',
        price: 18000,
        stock_status: 'ready',
        purchase_limit_enabled: true,
        purchase_limit_identity: 'kk',
        purchase_limit_max_qty: 1,
        purchase_limit_period: 'weekly',
      },
    ];
    const limitedCartItems = [
      { productId: 'p-lpg', name: 'Gas LPG 3 Kg', unit: 'tabung', price: 18000, qty: 1 },
    ];

    const restrictedSheetHtml = renderToStaticMarkup(
      <CheckoutSheet
        open
        onClose={() => {}}
        village={SAMPLE_VILLAGE}
        products={limitedProducts}
        items={limitedCartItems}
        initialNik="3525090101900001"
      />
    );
    expect(restrictedSheetHtml).toContain('Verifikasi Pembelian Terbatas');
    expect(restrictedSheetHtml).toContain('NIK (16 digit) *');
    expect(restrictedSheetHtml).toContain('Maks. 1 / KK / 7 hari');

    // Per-KTP product with Perlu KK checked prompts No. KK when KTP has no KK yet, and hides it once has_kk = true
    const ktpRequireKkProducts = [
      {
        id: 'p-minyak-ktp-kk',
        name: 'Minyak Subsidi',
        unit: 'liter',
        price: 15500,
        stock_status: 'ready',
        purchase_limit_enabled: true,
        purchase_limit_identity: 'ktp',
        purchase_limit_max_qty: 1,
        purchase_limit_period: 'daily',
        purchase_limit_require_kk: true,
      },
    ];
    const ktpRequireKkItems = [
      { productId: 'p-minyak-ktp-kk', name: 'Minyak Subsidi', unit: 'liter', price: 15500, qty: 1 },
    ];

    const promptKkHtml = renderToStaticMarkup(
      <CheckoutSheet
        open
        onClose={() => {}}
        village={SAMPLE_VILLAGE}
        products={ktpRequireKkProducts}
        items={ktpRequireKkItems}
        initialNik="3525090101900001"
        initialLimitCheck={{
          nik_valid: true,
          nik_registered: true,
          has_kk: false,
          requires_kk: true,
          allowed: false,
          items: [],
        }}
      />
    );
    expect(promptKkHtml).toContain('Maks. 1 / KTP / hari · Perlu KK');
    expect(promptKkHtml).toContain('NIK terdaftar tanpa data KK. Masukkan No. KK (16 digit).');
    expect(promptKkHtml).toContain('No. KK (16 digit) *');

    const alreadyHasKkHtml = renderToStaticMarkup(
      <CheckoutSheet
        open
        onClose={() => {}}
        village={SAMPLE_VILLAGE}
        products={ktpRequireKkProducts}
        items={ktpRequireKkItems}
        initialNik="3525090101900001"
        initialLimitCheck={{
          nik_valid: true,
          nik_registered: true,
          has_kk: true,
          requires_kk: false,
          allowed: true,
          items: [
            {
              product_id: 'p-minyak-ktp-kk',
              product_name: 'Minyak Subsidi',
              limit_max_qty: 1,
              limit_period: 'daily',
              remaining_qty: 1,
              allowed: true,
            },
          ],
        }}
      />
    );
    expect(alreadyHasKkHtml).toContain('NIK &amp; KK sudah terdaftar.');
    expect(alreadyHasKkHtml).not.toContain('No. KK (16 digit) *');

    const unrestrictedSheetHtml = renderToStaticMarkup(
      <CheckoutSheet
        open
        onClose={() => {}}
        village={SAMPLE_VILLAGE}
        products={[
          { id: 'p-normal', name: 'Kerupuk', unit: 'bks', price: 10000, stock_status: 'ready', purchase_limit_enabled: false },
        ]}
        items={[{ productId: 'p-normal', name: 'Kerupuk', unit: 'bks', price: 10000, qty: 1 }]}
      />
    );
    expect(unrestrictedSheetHtml).not.toContain('Verifikasi Pembelian Terbatas');
    expect(unrestrictedSheetHtml).not.toContain('NIK (16 digit) *');

    const blockedOpenWa = vi.fn();
    const blockedLogRecorder = vi.fn(async () => ({}));
    await expect(
      submitCheckoutOrderWithLimits({
        village: SAMPLE_VILLAGE,
        items: limitedCartItems,
        products: limitedProducts,
        buyer: { ...baseBuyer, nik: '3525090101900001', kkNumber: '3525091001010001' },
        now: '2026-12-01T10:00:00+07:00',
        onSubmitPublicOrder: async () => {
          throw new Error('Kuota Gas LPG 3 Kg per KK habis sampai 08/12/2026.');
        },
        onRecordOrderLog: blockedLogRecorder,
        onOpenWa: blockedOpenWa,
      })
    ).rejects.toThrow(/08\/12\/2026/);
    expect(blockedOpenWa).not.toHaveBeenCalled();
    expect(blockedLogRecorder).not.toHaveBeenCalled();

    const allowedOpenWa = vi.fn();
    const allowedLogRecorder = vi.fn(async () => ({}));
    const res = await submitCheckoutOrderWithLimits({
      village: SAMPLE_VILLAGE,
      items: limitedCartItems,
      products: limitedProducts,
      buyer: { ...baseBuyer, nik: '3525090101900001', kkNumber: '3525091001010001' },
      now: '2026-12-01T10:00:00+07:00',
      onSubmitPublicOrder: async (payload) => ({ id: 'ord-pub-1', order_number: 'ORD-20261201-001', ...payload }),
      onRecordOrderLog: allowedLogRecorder,
      onOpenWa: allowedOpenWa,
    });
    expect(res.order.order_number).toBe('ORD-20261201-001');
    expect(res.message).toContain('3525090101900001');
    expect(res.message).not.toContain('3525091001010001');
    expect(allowedLogRecorder).toHaveBeenCalledTimes(1);
    expect(allowedOpenWa).toHaveBeenCalledTimes(1);
  });

  it('renders pack unit summary lines and submits conversion_factor/base_qty cleanly to submitPublicOrder & WA', async () => {
    const items = [
      {
        productId: 'cleo-220',
        name: 'Cleo 220ml',
        unit: 'botol',
        price: 2500,
        qty: 4,
      },
      {
        productId: 'cleo-220',
        name: 'Cleo 220ml',
        unit: 'ctn',
        baseUnit: 'botol',
        conversionFactor: 24,
        price: 60000,
        qty: 1,
      },
    ];

    const summaryHtml = renderToStaticMarkup(
      <CheckoutOrderSummary
        items={items}
        village={{ id: 'v-golokan', delivery_fee: 0, free_delivery_min: 0 }}
        deliveryMethod="Ambil di Koperasi"
      />
    );
    expect(summaryHtml).toContain('>4<');
    expect(summaryHtml).toContain('ctn');
    expect(summaryHtml).toContain('>24<');
    expect(summaryHtml).toContain('Rp 70.000');

    let capturedSubmitPayload = null;
    const submitRes = await submitCheckoutOrderWithLimits({
      village: {
        id: '00000000-0000-4000-8000-352509200800',
        business_name: 'KDKMP Desa Golokan',
        whatsapp_number: '6281234567801',
        delivery_fee: 0,
        free_delivery_min: 0,
      },
      items,
      products: [
        {
          id: 'cleo-220',
          name: 'Cleo 220ml',
          unit: 'botol',
          pack_unit: 'ctn',
          pack_qty: 24,
          price: 2500,
          stock_qty: 40,
          track_stock: true,
          stock_status: 'ready',
          purchase_limit_enabled: false,
        },
      ],
      buyer: {
        name: 'Pak Rofi',
        address: '',
        deliveryMethod: 'Ambil di Koperasi',
        paymentMethod: 'COD',
        nik: '',
        kkNumber: '',
      },
      now: '2026-12-01T10:00:00+07:00',
      onSubmitPublicOrder: async (payload) => {
        capturedSubmitPayload = payload;
        return { id: 'ord-cleo-1', order_number: 'ORD-CLEO-1', ...payload };
      },
      onRecordOrderLog: async () => ({ id: 'log-1' }),
      onOpenWa: () => true,
    });

    expect(capturedSubmitPayload.items).toEqual([
      {
        product_id: 'cleo-220',
        name: 'Cleo 220ml',
        qty: 4,
        price: 2500,
        unit: 'botol',
      },
      {
        product_id: 'cleo-220',
        name: 'Cleo 220ml',
        qty: 1,
        price: 60000,
        unit: 'ctn',
        conversion_factor: 24,
        base_qty: 24,
        base_unit: 'botol',
      },
    ]);
    expect(submitRes.message).toContain('Cleo 220ml (4x)');
    expect(submitRes.message).toContain('Cleo 220ml (1 ctn @24 botol)');
  });

  it('hides delivery options & ongkir when delivery_enabled is false and renders dynamic payment_methods (default Cash)', () => {
    // 1. validateCheckoutForm with deliveryEnabled = false does not require address
    const validPickupOnly = validateCheckoutForm(
      {
        name: 'Ibu Dewi',
        address: '',
        deliveryMethod: 'Diantar',
        paymentMethod: 'Cash',
      },
      { deliveryEnabled: false }
    );
    expect(validPickupOnly.isValid).toBe(true);
    expect(validPickupOnly.errors).toEqual({});

    // 2. Default payment_methods is ['Cash'] and delivery_enabled = false hides Pengiriman, Alamat, & Ongkir
    const pickupOnlyHtml = renderToStaticMarkup(
      <CheckoutSheet
        open
        village={{
          ...SAMPLE_VILLAGE,
          delivery_enabled: false,
          delivery_fee: 5000,
          free_delivery_min: 100000,
        }}
        items={SAMPLE_ITEMS}
        now="10:00"
      />
    );
    expect(pickupOnlyHtml).not.toContain('Pengiriman *');
    expect(pickupOnlyHtml).not.toContain('Alamat / Patokan RT-RW *');
    expect(pickupOnlyHtml).not.toContain('>Ongkir');
    expect(pickupOnlyHtml).toContain('Pembayaran *');
    expect(pickupOnlyHtml).toContain('>Cash<');

    // 3. Custom payment_methods added by admin appear in CheckoutSheet
    const customPaymentHtml = renderToStaticMarkup(
      <CheckoutSheet
        open
        village={{
          ...SAMPLE_VILLAGE,
          delivery_enabled: true,
          payment_methods: ['Cash', 'QRIS', 'Transfer Bank'],
        }}
        items={SAMPLE_ITEMS}
        now="10:00"
        initialBuyer={{
          name: 'Pak Rudi',
          address: 'RT 01',
          deliveryMethod: 'Diantar',
          paymentMethod: 'QRIS',
        }}
      />
    );
    expect(customPaymentHtml).toContain('Pengiriman *');
    expect(customPaymentHtml).toContain('>Cash<');
    expect(customPaymentHtml).toContain('>QRIS<');
    expect(customPaymentHtml).toContain('>Transfer Bank<');

    // 4. submitCheckoutOrder forces Ambil di Koperasi & 0 deliveryFee when delivery_enabled is false
    const result = submitCheckoutOrder({
      village: {
        ...SAMPLE_VILLAGE,
        delivery_enabled: false,
        delivery_fee: 5000,
        payment_methods: ['Cash', 'QRIS'],
      },
      items: [{ productId: 'p1', name: 'Beras 5kg', unit: 'karung', price: 72000, qty: 1 }],
      buyer: {
        name: 'Ibu Dewi',
        address: 'Alamat Lama Di Storage',
        deliveryMethod: 'Diantar',
        paymentMethod: 'QRIS',
      },
      now: '2026-12-01T10:00:00+07:00',
      onRecordOrderLog: vi.fn(),
      onCreateOrder: vi.fn(),
      onOpenWa: vi.fn(() => ({ method: 'window.open' })),
    });
    expect(result.deliveryFee).toBe(0);
    expect(result.grandTotal).toBe(72000);
    expect(result.buyer.deliveryMethod).toBe('Ambil di Koperasi');
    expect(result.buyer.paymentMethod).toBe('QRIS');
    expect(result.message).toContain('- Pengiriman : Ambil di Koperasi');
    expect(result.message).toContain('- Pembayaran : QRIS');
    expect(result.message).not.toContain('- Alamat');
  });
});

