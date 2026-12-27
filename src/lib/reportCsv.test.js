import { describe, it, expect } from 'vitest';
import { UTF8_BOM } from './exportCsv';
import {
  formatCsvTextCode,
  splitJakartaCsvDateTime,
  getReportCsvSpec,
  buildOperationalReportCsv,
} from './reportCsv';

describe('reportCsv', () => {
  it('prefixes NIK, No. KK, and Barcode with leading apostrophe while leaving empty values blank', () => {
    expect(formatCsvTextCode('3525091234567890')).toBe("'3525091234567890");
    expect(formatCsvTextCode("'3525091234567890")).toBe("'3525091234567890");
    expect(formatCsvTextCode('  899100100004  ')).toBe("'899100100004");
    expect(formatCsvTextCode('')).toBe('');
    expect(formatCsvTextCode(null)).toBe('');
    expect(formatCsvTextCode(undefined)).toBe('');
  });

  it('converts timestamps to Asia/Jakarta date and 24-hour time', () => {
    expect(splitJakartaCsvDateTime('2026-12-26T18:30:00Z')).toEqual({
      date: '2026-12-27',
      time: '01:30',
      dateTime: '2026-12-27 01:30',
    });
    expect(splitJakartaCsvDateTime('2026-12-27T07:05:00Z')).toEqual({
      date: '2026-12-27',
      time: '14:05',
      dateTime: '2026-12-27 14:05',
    });
  });

  it('builds per-transaction, per-item, and per-product sales CSVs with NIK/KK text prefix and no HPP', () => {
    const sampleExport = {
      from_date: '2026-12-20',
      to_date: '2026-12-27',
      village_id: 'v-golokan',
      product_categories: {
        'prod-1': 'Beras & Pangan Pokok',
        'prod-2': 'Minyak & Gula',
      },
      transactions: [
        {
          id: 'ord-1',
          order_number: 'ORD-20261227-001',
          village_id: 'v-golokan',
          kdkmp_name: 'KDKMP Desa Golokan',
          subdistrict_name: 'Sidayu',
          channel: 'catalog_wa',
          status: 'completed',
          customer_name: 'Ibu Siti',
          customer_phone: '081234567890',
          customer_address: 'RT 01 RW 01',
          customer_nik: '3525091234567890',
          customer_kk: '3525090987654321',
          delivery_method: 'Diantar',
          payment_method: 'COD',
          subtotal: 120000,
          discount_amount: 5000,
          delivery_fee: 4000,
          total: 119000,
          note: 'Antar pagi',
          created_at: '2026-12-27T01:15:00Z',
          items: [
            {
              product_id: 'prod-1',
              name: 'Beras 5kg',
              qty: 1,
              price: 72000,
              unit: 'karung',
            },
            {
              product_id: 'prod-2',
              name: 'Minyak 1L',
              qty: 2,
              price: 24000,
              unit: 'ctn',
              conversion_factor: 2,
              base_qty: 4,
              base_unit: 'pouch',
            },
          ],
        },
        {
          id: 'ord-2',
          order_number: 'ORD-20261227-002',
          village_id: 'v-golokan',
          kdkmp_name: 'KDKMP Desa Golokan',
          subdistrict_name: 'Sidayu',
          channel: 'kopdes',
          status: 'completed',
          customer_name: 'Pelanggan Umum',
          customer_phone: '',
          customer_address: '',
          customer_nik: null,
          customer_kk: null,
          delivery_method: 'Ambil di Koperasi',
          payment_method: 'Cash',
          subtotal: 72000,
          discount_amount: 0,
          delivery_fee: 0,
          total: 72000,
          note: '',
          created_at: '2026-12-27T03:00:00Z',
          items: [
            {
              product_id: 'prod-1',
              name: 'Beras 5kg',
              qty: 1,
              price: 72000,
              unit: 'karung',
            },
          ],
        },
      ],
    };

    const txCsv = buildOperationalReportCsv('sales', sampleExport, {
      dataset: 'transactions',
      scopeLabel: 'KDKMP Desa Golokan',
    });
    expect(txCsv.filename).toBe('laporan-transaksi-kdkmp-desa-golokan-2026-12-20_2026-12-27.csv');
    expect(txCsv.rowCount).toBe(2);
    expect(txCsv.content.startsWith(`${UTF8_BOM}No. Transaksi,Tanggal (WIB),Jam (WIB),Sumber`)).toBe(true);
    expect(txCsv.content).toContain("'3525091234567890");
    expect(txCsv.content).toContain("'3525090987654321");
    expect(txCsv.content).toContain('Order WA');
    expect(txCsv.content).toContain('Order Kopdes');
    expect(txCsv.content).toContain('Beras 5kg x1 karung; Minyak 1L x2 ctn (4 pouch)');
    expect(txCsv.content).not.toMatch(/\b(HPP|cost_price|Laba)\b/i);

    const itemCsv = buildOperationalReportCsv('sales', sampleExport, {
      dataset: 'transaction_items',
      scopeLabel: 'KDKMP Desa Golokan',
    });
    expect(itemCsv.filename).toBe('laporan-detail-item-kdkmp-desa-golokan-2026-12-20_2026-12-27.csv');
    expect(itemCsv.rowCount).toBe(3);
    expect(itemCsv.content).toContain('Beras & Pangan Pokok');
    expect(itemCsv.content).toContain('Minyak & Gula');
    expect(itemCsv.content).toContain('Isi Kemasan,Qty Satuan Dasar,Satuan Dasar');
    expect(itemCsv.content).toContain(',2,ctn,2,4,pouch,24000,0,48000,');

    const prodCsv = buildOperationalReportCsv('sales', sampleExport, {
      dataset: 'product_sales',
      scopeLabel: 'KDKMP Desa Golokan',
    });
    expect(prodCsv.filename).toBe('laporan-rekap-produk-kdkmp-desa-golokan-2026-12-20_2026-12-27.csv');
    expect(prodCsv.rowCount).toBe(2);
    const prodLines = prodCsv.content.slice(UTF8_BOM.length).split('\r\n');
    expect(prodLines[1]).toBe('Beras 5kg,Beras & Pangan Pokok,karung,2,2,0,144000');
    expect(prodLines[2]).toBe('Minyak 1L,Minyak & Gula,pouch,1,4,0,48000');

    const multiVillageSpec = getReportCsvSpec(
      'sales',
      { ...sampleExport, village_id: null },
      { dataset: 'transactions' }
    );
    expect(multiVillageSpec.columns.some((c) => c.label === 'KDKMP')).toBe(true);
    expect(multiVillageSpec.columns.some((c) => c.label === 'Kecamatan')).toBe(true);
  });

  it('builds inventory CSVs for all products and detailed stock movements without cost fields', () => {
    const invAll = {
      from_date: '2026-12-20',
      to_date: '2026-12-27',
      village_id: null,
      rows: [
        {
          name: 'Minyak 1L',
          category_name: 'Minyak & Gula',
          barcode: '899100100004',
          unit: 'pouch',
          pack_unit: 'ctn',
          pack_qty: 12,
          retail_only: false,
          track_stock: true,
          stock_qty: 24,
          min_stock: 5,
          stock_status: 'ready',
          price: 17000,
          purchase_limit_enabled: false,
          kdkmp_name: 'KDKMP Desa Golokan',
          subdistrict_name: 'Sidayu',
          updated_at: '2026-12-27T04:00:00Z',
        },
      ],
    };

    const allProductsCsv = buildOperationalReportCsv('inventory', invAll, {
      dataset: 'all_products',
      scopeLabel: 'Semua KDKMP',
    });
    expect(allProductsCsv.filename).toBe('laporan-stok-produk-semua-kdkmp-2026-12-20_2026-12-27.csv');
    expect(allProductsCsv.rowCount).toBe(1);
    expect(allProductsCsv.content).toContain("'899100100004");
    expect(allProductsCsv.content).toContain('ctn (x12)');
    expect(allProductsCsv.content).toContain('Eceran & Kemasan');
    expect(allProductsCsv.content).toContain('2026-12-27 11:00');
    expect(allProductsCsv.content).not.toMatch(/\b(HPP|cost_price|Harga Beli)\b/i);

    const invMoves = {
      from_date: '2026-12-20',
      to_date: '2026-12-27',
      village_id: 'v-golokan',
      rows: [
        {
          created_at: '2026-12-27T05:30:00Z',
          kdkmp_name: 'KDKMP Desa Golokan',
          subdistrict_name: 'Sidayu',
          product_name: 'Beras 5kg',
          barcode: '899100100001',
          unit: 'karung',
          movement_type: 'manual_adjust',
          qty_before: 10,
          qty_delta: -2,
          qty_after: 8,
          note: 'Penjualan di tempat / POS asli',
        },
      ],
    };

    const mvCsv = buildOperationalReportCsv('inventory', invMoves, {
      dataset: 'stock_movements',
      scopeLabel: 'KDKMP Desa Golokan',
    });
    expect(mvCsv.filename).toBe('laporan-detail-mutasi-stok-kdkmp-desa-golokan-2026-12-20_2026-12-27.csv');
    expect(mvCsv.content).toContain('2026-12-27,12:30,Beras 5kg');
    expect(mvCsv.content).toContain("'899100100001");
    expect(mvCsv.content).toContain('Edit Manual Stok (POS/Koreksi)');
    expect(mvCsv.content).toContain('10,-2,8,Penjualan di tempat / POS asli');
  });
});
