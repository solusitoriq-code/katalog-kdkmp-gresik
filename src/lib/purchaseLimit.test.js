import { describe, it, expect } from 'vitest';
import {
  sanitizeDigitId,
  isValidNik,
  isValidKk,
  maskIdNumber,
  normalizePurchaseLimitConfig,
  formatPurchaseLimitLabel,
  cartRequiresKk,
  getPurchaseLimitPerOrderMax,
  getMaxOrderableQty,
  getLimitedItemsInCart,
  getRollingWindowRange,
  evaluatePurchaseLimits,
} from './purchaseLimit';

const VILLAGE_ID = '00000000-0000-4000-8000-352509200800';

const PRODUCT_LPG = {
  id: 'prod-lpg',
  village_id: VILLAGE_ID,
  name: 'LPG 3kg',
  unit: 'tabung',
  stock_status: 'ready',
  track_stock: true,
  stock_qty: 20,
  purchase_limit_enabled: true,
  purchase_limit_identity: 'kk',
  purchase_limit_max_qty: 1,
  purchase_limit_period: 'weekly',
};

const PRODUCT_SPHP = {
  id: 'prod-sphp',
  village_id: VILLAGE_ID,
  name: 'Beras SPHP Bulog 5kg',
  unit: 'karung',
  stock_status: 'ready',
  track_stock: true,
  stock_qty: 30,
  purchase_limit_enabled: true,
  purchase_limit_identity: 'ktp',
  purchase_limit_max_qty: 2,
  purchase_limit_period: 'daily',
};

const PRODUCT_NORMAL = {
  id: 'prod-gula',
  village_id: VILLAGE_ID,
  name: 'Gula Pasir 1kg',
  unit: 'kg',
  stock_status: 'ready',
  track_stock: true,
  stock_qty: 5,
  purchase_limit_enabled: false,
};

describe('purchaseLimit pure helpers', () => {
  it('sanitizes, validates, and masks 16-digit NIK and KK numbers', () => {
    expect(sanitizeDigitId('3525-0901 0190-0001999')).toBe('3525090101900001');
    expect(isValidNik('3525090101900001')).toBe(true);
    expect(isValidNik('35250901')).toBe(false);
    expect(isValidKk('3525091122330001')).toBe(true);
    expect(isValidKk('')).toBe(false);
    expect(maskIdNumber('3525090101900001')).toBe('352509••••••0001');
  });

  it('formats labels and computes max orderable qty combining stock and purchase limit', () => {
    expect(normalizePurchaseLimitConfig(PRODUCT_LPG)).toEqual({
      enabled: true,
      identity: 'kk',
      maxQty: 1,
      period: 'weekly',
      requireKk: true,
    });
    expect(
      normalizePurchaseLimitConfig({
        ...PRODUCT_SPHP,
        purchase_limit_max_qty: 1,
        purchase_limit_require_kk: true,
      })
    ).toEqual({
      enabled: true,
      identity: 'ktp',
      maxQty: 1,
      period: 'daily',
      requireKk: true,
    });
    expect(formatPurchaseLimitLabel(PRODUCT_LPG)).toBe('Maks. 1 / KK / 7 hari');
    expect(formatPurchaseLimitLabel(PRODUCT_SPHP)).toBe('Maks. 2 / KTP / hari');
    expect(
      formatPurchaseLimitLabel({
        ...PRODUCT_SPHP,
        purchase_limit_max_qty: 1,
        purchase_limit_require_kk: true,
      })
    ).toBe('Maks. 1 / KTP / hari · Perlu KK');
    expect(formatPurchaseLimitLabel(PRODUCT_NORMAL)).toBe('');

    expect(
      cartRequiresKk([
        { product_id: 'a', purchase_limit_identity: 'ktp', purchase_limit_require_kk: false },
      ])
    ).toBe(false);
    expect(
      cartRequiresKk([
        { product_id: 'a', purchase_limit_identity: 'ktp', purchase_limit_require_kk: true },
      ])
    ).toBe(true);
    expect(cartRequiresKk([{ product_id: 'b', purchase_limit_identity: 'kk' }])).toBe(true);

    expect(getPurchaseLimitPerOrderMax(PRODUCT_LPG)).toBe(1);
    expect(getPurchaseLimitPerOrderMax(PRODUCT_NORMAL)).toBe(Infinity);

    expect(getMaxOrderableQty(PRODUCT_LPG)).toBe(1);
    expect(getMaxOrderableQty({ ...PRODUCT_SPHP, stock_qty: 1 })).toBe(1);
    expect(getMaxOrderableQty(PRODUCT_NORMAL)).toBe(5);
  });

  it('extracts limited items from cart and computes Asia/Jakarta daily & rolling 7-day windows', () => {
    const limited = getLimitedItemsInCart(
      [
        { productId: 'prod-normal', name: 'Gula', qty: 3 },
        { productId: 'prod-sphp', qty: 1 },
        { productId: 'prod-sphp', qty: 1 },
      ],
      [PRODUCT_LPG, PRODUCT_SPHP, PRODUCT_NORMAL]
    );
    expect(limited).toHaveLength(1);
    expect(limited[0]).toMatchObject({
      product_id: 'prod-sphp',
      qty: 2,
      purchase_limit_identity: 'ktp',
      purchase_limit_max_qty: 2,
      purchase_limit_period: 'daily',
    });

    const refNow = new Date('2026-12-14T10:00:00+07:00');
    expect(getRollingWindowRange('daily', refNow)).toEqual({
      startDateStr: '2026-12-14',
      endDateStr: '2026-12-14',
    });
    expect(getRollingWindowRange('weekly', refNow)).toEqual({
      startDateStr: '2026-12-08',
      endDateStr: '2026-12-14',
    });
  });

  it('enforces daily KTP limit for SPHP (first registration vs repeat check, cancelled restores quota)', () => {
    const refNow = new Date('2026-12-14T10:00:00+07:00');
    const nik = '3525090101900001';

    // First purchase: unregistered NIK allowed up to 2/day
    const first = evaluatePurchaseLimits({
      villageId: VILLAGE_ID,
      nik,
      items: [{ product_id: PRODUCT_SPHP.id, qty: 2 }],
      products: [PRODUCT_SPHP],
      orders: [],
      customers: [],
      referenceDate: refNow,
    });
    expect(first.nik_registered).toBe(false);
    expect(first.requires_kk).toBe(false);
    expect(first.allowed).toBe(true);
    expect(first.items[0].remaining_qty).toBe(2);

    // Repeat purchase same day: 1 already used + 1 cancelled (ignored)
    const repeatOk = evaluatePurchaseLimits({
      villageId: VILLAGE_ID,
      nik,
      items: [{ product_id: PRODUCT_SPHP.id, qty: 1 }],
      products: [PRODUCT_SPHP],
      customers: [{ id: 'c1', village_id: VILLAGE_ID, nik, kk_number: null, full_name: 'Pak Budi' }],
      orders: [
        {
          id: 'o1',
          village_id: VILLAGE_ID,
          customer_nik: nik,
          status: 'pending',
          created_at: '2026-12-14T08:00:00+07:00',
          items: [{ product_id: PRODUCT_SPHP.id, qty: 1 }],
        },
        {
          id: 'o2',
          village_id: VILLAGE_ID,
          customer_nik: nik,
          status: 'cancelled',
          created_at: '2026-12-14T09:00:00+07:00',
          items: [{ product_id: PRODUCT_SPHP.id, qty: 2 }],
        },
      ],
      referenceDate: refNow,
    });
    expect(repeatOk.nik_registered).toBe(true);
    expect(repeatOk.allowed).toBe(true);
    expect(repeatOk.items[0].used_qty).toBe(1);
    expect(repeatOk.items[0].remaining_qty).toBe(1);

    // Requesting 2 when only 1 left is blocked
    const repeatExceeded = evaluatePurchaseLimits({
      villageId: VILLAGE_ID,
      nik,
      items: [{ product_id: PRODUCT_SPHP.id, qty: 2 }],
      products: [PRODUCT_SPHP],
      customers: [{ id: 'c1', village_id: VILLAGE_ID, nik, kk_number: null, full_name: 'Pak Budi' }],
      orders: [
        {
          id: 'o1',
          village_id: VILLAGE_ID,
          customer_nik: nik,
          status: 'completed',
          created_at: '2026-12-14T08:00:00+07:00',
          items: [{ product_id: PRODUCT_SPHP.id, qty: 1 }],
        },
      ],
      referenceDate: refNow,
    });
    expect(repeatExceeded.allowed).toBe(false);
    expect(repeatExceeded.reason).toContain('sisa 1');
  });

  it('enforces rolling 7-day KK limit for LPG: requires KK on first purchase, auto-uses stored KK later, and shares quota across household NIKs', () => {
    const husbandNik = '3525090101850001';
    const wifeNik = '3525090101880002';
    const householdKk = '3525091122330001';

    // 1. Unregistered NIK buying LPG requires KK input
    const needKk = evaluatePurchaseLimits({
      villageId: VILLAGE_ID,
      nik: husbandNik,
      kkNumber: '',
      items: [{ product_id: PRODUCT_LPG.id, qty: 1 }],
      products: [PRODUCT_LPG],
      orders: [],
      customers: [],
      referenceDate: new Date('2026-12-10T10:00:00+07:00'),
    });
    expect(needKk.nik_registered).toBe(false);
    expect(needKk.has_kk).toBe(false);
    expect(needKk.requires_kk).toBe(true);
    expect(needKk.allowed).toBe(false);

    // 2. Registered NIK without KK (e.g. bought SPHP earlier) also requires KK once for LPG
    const sPhpUserNeedKk = evaluatePurchaseLimits({
      villageId: VILLAGE_ID,
      nik: husbandNik,
      kkNumber: '',
      items: [{ product_id: PRODUCT_LPG.id, qty: 1 }],
      products: [PRODUCT_LPG],
      customers: [{ id: 'c1', village_id: VILLAGE_ID, nik: husbandNik, kk_number: null, full_name: 'Pak Ali' }],
      orders: [],
      referenceDate: new Date('2026-12-10T10:00:00+07:00'),
    });
    expect(sPhpUserNeedKk.nik_registered).toBe(true);
    expect(sPhpUserNeedKk.has_kk).toBe(false);
    expect(sPhpUserNeedKk.requires_kk).toBe(true);
    expect(sPhpUserNeedKk.allowed).toBe(false);

    // 3. Husband bought LPG on 2026-12-10 -> on 2026-12-14 checking ONLY husbandNik (no KK input) auto-detects quota used!
    const orders = [
      {
        id: 'ord-lpg-1',
        village_id: VILLAGE_ID,
        customer_nik: husbandNik,
        customer_kk: householdKk,
        status: 'completed',
        created_at: '2026-12-10T15:00:00+07:00',
        items: [{ product_id: PRODUCT_LPG.id, qty: 1 }],
      },
    ];
    const customers = [
      { id: 'c1', village_id: VILLAGE_ID, nik: husbandNik, kk_number: householdKk, full_name: 'Pak Ali' },
    ];

    const blockedDay4 = evaluatePurchaseLimits({
      villageId: VILLAGE_ID,
      nik: husbandNik,
      kkNumber: '',
      items: [{ product_id: PRODUCT_LPG.id, qty: 1 }],
      products: [PRODUCT_LPG],
      orders,
      customers,
      referenceDate: new Date('2026-12-14T10:00:00+07:00'),
    });
    expect(blockedDay4.nik_registered).toBe(true);
    expect(blockedDay4.has_kk).toBe(true);
    expect(blockedDay4.requires_kk).toBe(false);
    expect(blockedDay4.allowed).toBe(false);
    expect(blockedDay4.items[0].next_available_date).toBe('2026-12-17');
    expect(blockedDay4.reason).toContain('17/12/2026');

    // 4. Wife registers for the first time with same household KK on 2026-12-14 -> also blocked because KK quota is shared!
    const wifeBlockedSameKk = evaluatePurchaseLimits({
      villageId: VILLAGE_ID,
      nik: wifeNik,
      kkNumber: householdKk,
      items: [{ product_id: PRODUCT_LPG.id, qty: 1 }],
      products: [PRODUCT_LPG],
      orders,
      customers,
      referenceDate: new Date('2026-12-14T10:00:00+07:00'),
    });
    expect(wifeBlockedSameKk.nik_registered).toBe(false);
    expect(wifeBlockedSameKk.requires_kk).toBe(true);
    expect(wifeBlockedSameKk.allowed).toBe(false);
    expect(wifeBlockedSameKk.items[0].used_qty).toBe(1);

    // 5. Still blocked on day 6 (2026-12-16)
    const blockedDay6 = evaluatePurchaseLimits({
      villageId: VILLAGE_ID,
      nik: husbandNik,
      items: [{ product_id: PRODUCT_LPG.id, qty: 1 }],
      products: [PRODUCT_LPG],
      orders,
      customers,
      referenceDate: new Date('2026-12-16T20:00:00+07:00'),
    });
    expect(blockedDay6.allowed).toBe(false);

    // 6. Allowed on day 7 (2026-12-17) even in the morning (rolling 7 calendar days WIB)
    const allowedDay7 = evaluatePurchaseLimits({
      villageId: VILLAGE_ID,
      nik: husbandNik,
      items: [{ product_id: PRODUCT_LPG.id, qty: 1 }],
      products: [PRODUCT_LPG],
      orders,
      customers,
      referenceDate: new Date('2026-12-17T07:00:00+07:00'),
    });
    expect(allowedDay7.allowed).toBe(true);
    expect(allowedDay7.items[0].used_qty).toBe(0);
    expect(allowedDay7.items[0].remaining_qty).toBe(1);
  });

  it('never leaks customer PII unless includeCustomer is true', () => {
    const nik = '3525090101900001';
    const customers = [
      { id: 'c1', village_id: VILLAGE_ID, nik, kk_number: '3525091122330001', full_name: 'Ibu Rahma', phone: '081234', address: 'RT 01' },
    ];
    const pubRes = evaluatePurchaseLimits({
      villageId: VILLAGE_ID,
      nik,
      items: [{ product_id: PRODUCT_LPG.id, qty: 1 }],
      products: [PRODUCT_LPG],
      customers,
    });
    expect(pubRes.customer).toBeUndefined();

    const adminRes = evaluatePurchaseLimits({
      villageId: VILLAGE_ID,
      nik,
      items: [{ product_id: PRODUCT_LPG.id, qty: 1 }],
      products: [PRODUCT_LPG],
      customers,
      includeCustomer: true,
    });
    expect(adminRes.customer).toMatchObject({
      nik,
      kk_number: '3525091122330001',
      full_name: 'Ibu Rahma',
    });
  });

  it('rejects pack/carton requests on subsidized limited products (retail-only)', () => {
    const nik = '3525090101900001';
    const limitedWithStalePack = {
      ...PRODUCT_SPHP,
      pack_unit: 'ctn',
      pack_qty: 12,
    };
    const rejected = evaluatePurchaseLimits({
      villageId: VILLAGE_ID,
      nik,
      items: [{ product_id: PRODUCT_SPHP.id, qty: 1, unit: 'ctn', conversion_factor: 12 }],
      products: [limitedWithStalePack],
      orders: [],
      customers: [],
    });
    expect(rejected.allowed).toBe(false);
    expect(rejected.reason).toMatch(/hanya dapat dibeli eceran/i);
    expect(rejected.items[0].allowed).toBe(false);
  });

  it('enforces per-KTP quota with requireKk: prompts KK when missing, remembers stored KK, and keeps separate quota per KTP in same KK', () => {
    const productKtpWithKk = {
      ...PRODUCT_SPHP,
      id: 'prod-subsidi-ktp-kk',
      name: 'Minyak Goreng Subsidi',
      unit: 'liter',
      purchase_limit_identity: 'ktp',
      purchase_limit_max_qty: 1,
      purchase_limit_period: 'daily',
      purchase_limit_require_kk: true,
    };
    const husbandNik = '3525090101850011';
    const wifeNik = '3525090202880022';
    const sharedKk = '3525091122330099';
    const refNow = new Date('2026-12-23T09:00:00+07:00');

    // 1. Unregistered KTP without KK -> requires_kk = true, blocked until KK provided
    const needKk = evaluatePurchaseLimits({
      villageId: VILLAGE_ID,
      nik: husbandNik,
      kkNumber: '',
      items: [{ product_id: productKtpWithKk.id, qty: 1 }],
      products: [productKtpWithKk],
      orders: [],
      customers: [],
      referenceDate: refNow,
    });
    expect(needKk.has_kk).toBe(false);
    expect(needKk.requires_kk).toBe(true);
    expect(needKk.allowed).toBe(false);
    expect(needKk.reason).toContain('No. KK');

    // 2. Registered KTP without KK also prompts KK
    const regNoKk = evaluatePurchaseLimits({
      villageId: VILLAGE_ID,
      nik: husbandNik,
      kkNumber: '',
      items: [{ product_id: productKtpWithKk.id, qty: 1 }],
      products: [productKtpWithKk],
      orders: [],
      customers: [{ id: 'c1', village_id: VILLAGE_ID, nik: husbandNik, kk_number: null, full_name: 'Pak Budi' }],
      referenceDate: refNow,
    });
    expect(regNoKk.nik_registered).toBe(true);
    expect(regNoKk.has_kk).toBe(false);
    expect(regNoKk.requires_kk).toBe(true);
    expect(regNoKk.allowed).toBe(false);

    // 3. KTP already has KK stored -> allowed without passing KK input
    const regHasKk = evaluatePurchaseLimits({
      villageId: VILLAGE_ID,
      nik: husbandNik,
      kkNumber: '',
      items: [{ product_id: productKtpWithKk.id, qty: 1 }],
      products: [productKtpWithKk],
      orders: [],
      customers: [{ id: 'c1', village_id: VILLAGE_ID, nik: husbandNik, kk_number: sharedKk, full_name: 'Pak Budi' }],
      referenceDate: refNow,
    });
    expect(regHasKk.has_kk).toBe(true);
    expect(regHasKk.requires_kk).toBe(false);
    expect(regHasKk.allowed).toBe(true);
    expect(regHasKk.items[0].limit_require_kk).toBe(true);

    // 4. Husband bought 1 today -> husband blocked on 2nd try, BUT wife (different KTP, same KK) is STILL ALLOWED
    const orders = [
      {
        id: 'o-h1',
        village_id: VILLAGE_ID,
        customer_nik: husbandNik,
        customer_kk: sharedKk,
        status: 'completed',
        created_at: '2026-12-23T08:00:00+07:00',
        items: [{ product_id: productKtpWithKk.id, qty: 1 }],
      },
    ];
    const customers = [
      { id: 'c1', village_id: VILLAGE_ID, nik: husbandNik, kk_number: sharedKk, full_name: 'Pak Budi' },
      { id: 'c2', village_id: VILLAGE_ID, nik: wifeNik, kk_number: sharedKk, full_name: 'Bu Siti' },
    ];

    const husbandAgain = evaluatePurchaseLimits({
      villageId: VILLAGE_ID,
      nik: husbandNik,
      items: [{ product_id: productKtpWithKk.id, qty: 1 }],
      products: [productKtpWithKk],
      orders,
      customers,
      referenceDate: refNow,
    });
    expect(husbandAgain.allowed).toBe(false);
    expect(husbandAgain.items[0].used_qty).toBe(1);

    const wifeAllowed = evaluatePurchaseLimits({
      villageId: VILLAGE_ID,
      nik: wifeNik,
      items: [{ product_id: productKtpWithKk.id, qty: 1 }],
      products: [productKtpWithKk],
      orders,
      customers,
      referenceDate: refNow,
    });
    expect(wifeAllowed.has_kk).toBe(true);
    expect(wifeAllowed.requires_kk).toBe(false);
    expect(wifeAllowed.allowed).toBe(true);
    expect(wifeAllowed.items[0].used_qty).toBe(0);
    expect(wifeAllowed.items[0].remaining_qty).toBe(1);
  });
});
