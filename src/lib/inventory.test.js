import { describe, it, expect } from 'vitest';
import {
  computeDeliveryFee,
  computeMarginPercent,
  computeMovingAverageCost,
  isLowStock,
  getAvailableStockLimit,
  getJakartaTodayDateString,
  computePoDueDate,
  computePoPaymentStatus,
  getPoDueStatus,
  shiftIsoDate,
  getProductPackOption,
  resolveProductSaleUnit,
  getAvailableStockForUnit,
  computeOrderItemBaseQty,
} from './inventory';

describe('inventory.js pure helpers', () => {
  describe('computeDeliveryFee', () => {
    it('returns 0 when picking up at cooperative regardless of fee or subtotal', () => {
      expect(
        computeDeliveryFee({
          itemsTotal: 10000,
          deliveryMethod: 'Ambil di Koperasi',
          deliveryFee: 5000,
          freeDeliveryMin: 50000,
        })
      ).toBe(0);

      expect(
        computeDeliveryFee({
          itemsTotal: 10000,
          deliveryMethod: 'pickup',
          deliveryFee: 7500,
          freeDeliveryMin: 100000,
        })
      ).toBe(0);

      expect(
        computeDeliveryFee({
          itemsTotal: 0,
          deliveryMethod: 'Ambil Sendiri',
          deliveryFee: 5000,
          freeDeliveryMin: 0,
        })
      ).toBe(0);
    });

    it('charges delivery fee when Diantar and subtotal is below freeDeliveryMin', () => {
      expect(
        computeDeliveryFee({
          itemsTotal: 49999,
          deliveryMethod: 'Diantar',
          deliveryFee: 5000,
          freeDeliveryMin: 50000,
        })
      ).toBe(5000);
    });

    it('waives delivery fee when freeDeliveryMin > 0 and subtotal >= freeDeliveryMin', () => {
      expect(
        computeDeliveryFee({
          itemsTotal: 50000,
          deliveryMethod: 'Diantar',
          deliveryFee: 5000,
          freeDeliveryMin: 50000,
        })
      ).toBe(0);

      expect(
        computeDeliveryFee({
          itemsTotal: 75000,
          deliveryMethod: 'Diantar',
          deliveryFee: 5000,
          freeDeliveryMin: 50000,
        })
      ).toBe(0);
    });

    it('charges delivery fee on all Diantar orders when freeDeliveryMin === 0', () => {
      expect(
        computeDeliveryFee({
          itemsTotal: 250000,
          deliveryMethod: 'Diantar',
          deliveryFee: 4000,
          freeDeliveryMin: 0,
        })
      ).toBe(4000);
    });

    it('falls back to village.delivery_fee and village.free_delivery_min cleanly', () => {
      const village = { delivery_fee: 3500, free_delivery_min: 40000 };

      expect(
        computeDeliveryFee({
          itemsTotal: 35000,
          deliveryMethod: 'Diantar',
          village,
        })
      ).toBe(3500);

      expect(
        computeDeliveryFee({
          itemsTotal: 40000,
          deliveryMethod: 'Diantar',
          village,
        })
      ).toBe(0);

      expect(
        computeDeliveryFee({
          itemsTotal: 10000,
          deliveryMethod: 'Diantar',
          village: { delivery_fee: -500, free_delivery_min: 0 },
        })
      ).toBe(0);

      expect(
        computeDeliveryFee({
          itemsTotal: 10000,
          deliveryMethod: 'Diantar',
          village: { delivery_enabled: false, delivery_fee: 5000, free_delivery_min: 50000 },
        })
      ).toBe(0);
    });
  });

  describe('computeMarginPercent', () => {
    it('computes positive margin and supports custom decimals', () => {
      expect(computeMarginPercent(100000, 80000)).toBe(20);
      expect(computeMarginPercent(72000, 64000)).toBe(11.1);
      expect(computeMarginPercent(72000, 64000, { decimals: 2 })).toBe(11.11);
      expect(computeMarginPercent(72000, 64000, { decimals: 0 })).toBe(11);
    });

    it('returns 100 when cost price is 0 or negative and positive sell price', () => {
      expect(computeMarginPercent(50000, 0)).toBe(100);
      expect(computeMarginPercent(50000, -1000)).toBe(100);
    });

    it('returns negative margin cleanly without -0 when cost exceeds price', () => {
      expect(computeMarginPercent(10000, 12000)).toBe(-20);
      expect(computeMarginPercent(10000, 10000)).toBe(0);
      expect(Object.is(computeMarginPercent(10000, 10000), 0)).toBe(true);
    });

    it('returns 0 when price is <= 0 or non-finite', () => {
      expect(computeMarginPercent(0, 5000)).toBe(0);
      expect(computeMarginPercent(-1000, 5000)).toBe(0);
      expect(computeMarginPercent(NaN, 5000)).toBe(0);
    });
  });

  describe('computeMovingAverageCost', () => {
    it('computes rounded weighted moving average cost on positive stock', () => {
      expect(
        computeMovingAverageCost({
          currentStock: 10,
          currentCost: 60000,
          incomingQty: 10,
          incomingCost: 70000,
        })
      ).toBe(65000);

      // (10*1000 + 3*1005) / 13 = 13015 / 13 = 1001.15 -> 1001
      expect(
        computeMovingAverageCost({
          currentStock: 10,
          currentCost: 1000,
          incomingQty: 3,
          incomingCost: 1005,
        })
      ).toBe(1001);
    });

    it('adopts incomingCost directly when currentStock <= 0', () => {
      expect(
        computeMovingAverageCost({
          currentStock: 0,
          currentCost: 60000,
          incomingQty: 15,
          incomingCost: 66000,
        })
      ).toBe(66000);

      expect(
        computeMovingAverageCost({
          currentStock: -2,
          currentCost: 60000,
          incomingQty: 10,
          incomingCost: 62000,
        })
      ).toBe(62000);
    });

    it('preserves currentCost when incomingQty <= 0', () => {
      expect(
        computeMovingAverageCost({
          currentStock: 8,
          currentCost: 55000,
          incomingQty: 0,
          incomingCost: 70000,
        })
      ).toBe(55000);
    });
  });

  describe('isLowStock', () => {
    it('returns false when product is missing or track_stock is false', () => {
      expect(isLowStock(null)).toBe(false);
      expect(isLowStock({ track_stock: false, stock_qty: 0, min_stock: 5 })).toBe(false);
    });

    it('returns true when track_stock is true and stock_qty <= min_stock', () => {
      expect(isLowStock({ track_stock: true, stock_qty: 5, min_stock: 5 })).toBe(true);
      expect(isLowStock({ track_stock: true, stock_qty: 4, min_stock: 5 })).toBe(true);
      expect(isLowStock({ track_stock: true, stock_qty: 0, min_stock: 5 })).toBe(true);
    });

    it('uses default min_stock of 5 when omitted and returns false above threshold', () => {
      expect(isLowStock({ track_stock: true, stock_qty: 5 })).toBe(true);
      expect(isLowStock({ track_stock: true, stock_qty: 6 })).toBe(false);
      expect(isLowStock({ track_stock: true, stock_qty: 12, min_stock: 5 })).toBe(false);
    });
  });

  describe('getAvailableStockLimit', () => {
    it('returns 0 when product is null or stock_status is habis', () => {
      expect(getAvailableStockLimit(null)).toBe(0);
      expect(
        getAvailableStockLimit({ stock_status: 'habis', track_stock: true, stock_qty: 10 })
      ).toBe(0);
      expect(
        getAvailableStockLimit({ stock_status: 'habis', track_stock: false, stock_qty: 10 })
      ).toBe(0);
    });

    it('returns Infinity for pre-order or untracked products', () => {
      expect(
        getAvailableStockLimit({ stock_status: 'pre-order', track_stock: true, stock_qty: 0 })
      ).toBe(Infinity);
      expect(
        getAvailableStockLimit({ stock_status: 'ready', track_stock: false, stock_qty: 0 })
      ).toBe(Infinity);
    });

    it('returns non-negative floored integer stock_qty for tracked ready products', () => {
      expect(
        getAvailableStockLimit({ stock_status: 'ready', track_stock: true, stock_qty: 8.9 })
      ).toBe(8);
      expect(
        getAvailableStockLimit({ stock_status: 'ready', track_stock: true, stock_qty: 0 })
      ).toBe(0);
      expect(
        getAvailableStockLimit({ stock_status: 'ready', track_stock: true, stock_qty: -3 })
      ).toBe(0);
    });
  });

  describe('PO date, payment & due status helpers', () => {
    it('getJakartaTodayDateString returns YYYY-MM-DD in Asia/Jakarta', () => {
      // 2026-11-15T18:00:00Z is 2026-11-16 01:00 WIB
      expect(getJakartaTodayDateString(new Date('2026-11-15T18:00:00Z'))).toBe('2026-11-16');
      expect(getJakartaTodayDateString(new Date('2026-11-15T10:00:00Z'))).toBe('2026-11-15');
    });

    it('computePoDueDate adds payment term days across month boundaries safely', () => {
      expect(computePoDueDate('2026-11-25', 14)).toBe('2026-12-09');
      expect(computePoDueDate('2026-11-15', 0)).toBe('2026-11-15');
      expect(computePoDueDate('2026-02-30', 7)).toBeNull();
    });

    it('computePoPaymentStatus classifies unpaid, partial, and paid accurately', () => {
      expect(computePoPaymentStatus(100000, 0)).toBe('unpaid');
      expect(computePoPaymentStatus(100000, 40000)).toBe('partial');
      expect(computePoPaymentStatus(100000, 100000)).toBe('paid');
      expect(computePoPaymentStatus(0, 0)).toBe('unpaid');
      expect(computePoPaymentStatus(0, 0, { allowZeroPaid: true })).toBe('paid');
    });

    it('getPoDueStatus identifies overdue, due today, due soon, upcoming, paid, and cancelled', () => {
      expect(
        getPoDueStatus(
          { status: 'received', payment_status: 'unpaid', due_date: '2026-11-10', total_amount: 50000, paid_amount: 0 },
          '2026-11-15'
        )
      ).toMatchObject({ state: 'overdue', daysDiff: -5, label: 'Terlambat 5 hari', badgeVariant: 'primary' });

      expect(
        getPoDueStatus(
          { status: 'received', payment_status: 'partial', due_date: '2026-11-15', total_amount: 50000, paid_amount: 20000 },
          '2026-11-15'
        )
      ).toMatchObject({ state: 'due_today', daysDiff: 0, label: 'Jatuh Tempo Hari Ini', badgeVariant: 'warn' });

      expect(
        getPoDueStatus(
          { status: 'ordered', payment_status: 'unpaid', due_date: '2026-11-18', total_amount: 50000, paid_amount: 0 },
          '2026-11-15'
        )
      ).toMatchObject({ state: 'due_soon', daysDiff: 3, label: 'Jatuh Tempo 3 hari', badgeVariant: 'warn' });

      expect(
        getPoDueStatus(
          { status: 'ordered', payment_status: 'unpaid', due_date: '2026-11-25', total_amount: 50000, paid_amount: 0 },
          '2026-11-15'
        )
      ).toMatchObject({ state: 'upcoming', daysDiff: 10, label: 'Tempo 10 hari', badgeVariant: 'mute' });

      expect(
        getPoDueStatus(
          { status: 'received', payment_status: 'paid', due_date: '2026-11-01', total_amount: 50000, paid_amount: 50000 },
          '2026-11-15'
        )
      ).toMatchObject({ state: 'paid', label: 'Lunas', badgeVariant: 'ok' });

      expect(
        getPoDueStatus(
          { status: 'cancelled', payment_status: 'unpaid', due_date: '2026-11-01', total_amount: 50000, paid_amount: 0 },
          '2026-11-15'
        )
      ).toMatchObject({ state: 'none', label: '' });
    });

    it('shiftIsoDate shifts YYYY-MM-DD cleanly across month and year boundaries', () => {
      expect(shiftIsoDate('2026-11-15', -6)).toBe('2026-11-09');
      expect(shiftIsoDate('2026-11-02', -5)).toBe('2026-10-28');
      expect(shiftIsoDate('2026-12-30', 5)).toBe('2027-01-04');
      expect(shiftIsoDate('2026-01-01', -1)).toBe('2025-12-31');
      expect(shiftIsoDate('invalid-date', -1)).toBeNull();
    });
  });

  describe('multi-unit pack & shared stock helpers', () => {
    const cleo220 = {
      id: 'cleo-220',
      name: 'Cleo 220ml',
      price: 2500,
      original_price: 3000,
      unit: 'botol',
      pack_unit: 'ctn',
      pack_qty: 24,
      stock_status: 'ready',
      track_stock: true,
      stock_qty: 30,
      purchase_limit_enabled: false,
    };

    it('derives direct-multiple pack pricing and blocks pack option on subsidized products', () => {
      expect(getProductPackOption(cleo220)).toEqual({
        unit: 'ctn',
        baseUnit: 'botol',
        conversionFactor: 24,
        price: 60000,
        originalPrice: 72000,
      });

      expect(
        getProductPackOption({ ...cleo220, purchase_limit_enabled: true })
      ).toBeNull();

      expect(
        getProductPackOption({ ...cleo220, retail_only: true })
      ).toBeNull();

      expect(
        getProductPackOption(
          { ...cleo220, retail_only: true },
          { allowWhenRetailOnly: true }
        )
      ).toMatchObject({ unit: 'ctn', conversionFactor: 24, price: 60000 });
    });

    it('resolves retail and carton sale units cleanly and enforces shared stock pool', () => {
      expect(resolveProductSaleUnit(cleo220, 'CTN')).toEqual({
        unit: 'ctn',
        baseUnit: 'botol',
        conversionFactor: 24,
        price: 60000,
        originalPrice: 72000,
        isPack: true,
      });

      // Subsidized falls back strictly to retail base unit
      expect(
        resolveProductSaleUnit({ ...cleo220, purchase_limit_enabled: true }, 'ctn')
      ).toEqual({
        unit: 'botol',
        baseUnit: 'botol',
        conversionFactor: 1,
        price: 2500,
        originalPrice: 3000,
        isPack: false,
      });

      // retail_only: true falls back strictly to retail base unit unless allowWhenRetailOnly is set
      expect(
        resolveProductSaleUnit({ ...cleo220, retail_only: true }, 'ctn')
      ).toEqual({
        unit: 'botol',
        baseUnit: 'botol',
        conversionFactor: 1,
        price: 2500,
        originalPrice: 3000,
        isPack: false,
      });
      expect(
        resolveProductSaleUnit(
          { ...cleo220, retail_only: true },
          'ctn',
          { allowWhenRetailOnly: true }
        ).isPack
      ).toBe(true);

      expect(getAvailableStockForUnit(cleo220, { unit: 'ctn', usedBaseQty: 0 })).toBe(1);
      expect(getAvailableStockForUnit(cleo220, { unit: 'ctn', usedBaseQty: 10 })).toBe(0);
      expect(getAvailableStockForUnit(cleo220, { unit: 'botol', usedBaseQty: 24 })).toBe(6);

      expect(computeOrderItemBaseQty({ qty: 2, conversion_factor: 24 })).toBe(48);
      expect(computeOrderItemBaseQty({ qty: 3 })).toBe(3);
    });
  });
});
