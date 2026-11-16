import { describe, it, expect, vi } from 'vitest';
import {
  UTF8_BOM,
  escapeCsvCell,
  buildCsvContent,
  sanitizeCsvFilename,
  downloadCsv,
} from './exportCsv';

describe('exportCsv', () => {
  it('escapes delimiters, quotes, newlines, and nullish values per RFC 4180', () => {
    expect(escapeCsvCell(null)).toBe('');
    expect(escapeCsvCell(undefined)).toBe('');
    expect(escapeCsvCell(0)).toBe('0');
    expect(escapeCsvCell(-15000)).toBe('-15000');
    expect(escapeCsvCell('Beras 5kg')).toBe('Beras 5kg');
    expect(escapeCsvCell('Gula, Pasir')).toBe('"Gula, Pasir"');
    expect(escapeCsvCell('Minyak "Kita" 2L')).toBe('"Minyak ""Kita"" 2L"');
    expect(escapeCsvCell('Baris 1\nBaris 2')).toBe('"Baris 1\nBaris 2"');
    expect(escapeCsvCell(new Date('2026-11-15T05:00:00Z'))).toBe('2026-11-15T05:00:00.000Z');
  });

  it('builds UTF-8 BOM CSV with CRLF rows and custom getValue accessors', () => {
    const csv = buildCsvContent({
      columns: [
        { key: 'name', label: 'Nama Produk' },
        { key: 'qty', label: 'Qty' },
        { key: 'total', label: 'Total (Rp)', getValue: (r) => r.qty * r.price },
      ],
      rows: [
        { name: 'Beras "Pandan" Wangi', qty: 2, price: 72000 },
        { name: 'Telur Ayam, 1 kg', qty: 3, price: 28000 },
      ],
    });

    expect(csv.startsWith(UTF8_BOM)).toBe(true);
    const withoutBom = csv.slice(UTF8_BOM.length);
    expect(withoutBom).toBe(
      [
        'Nama Produk,Qty,Total (Rp)',
        '"Beras ""Pandan"" Wangi",2,144000',
        '"Telur Ayam, 1 kg",3,84000',
      ].join('\r\n')
    );
  });

  it('supports omitting BOM, string columns, and array rows', () => {
    const csv = buildCsvContent({
      columns: ['Tanggal', 'Omzet'],
      rows: [['2026-11-15', 250000]],
      includeBom: false,
      delimiter: ';',
    });

    expect(csv.startsWith(UTF8_BOM)).toBe(false);
    expect(csv).toBe('Tanggal;Omzet\r\n2026-11-15;250000');
  });

  it('sanitizes filenames and forces .csv extension', () => {
    expect(sanitizeCsvFilename('Laporan Penjualan/Golokan 2026')).toBe(
      'Laporan-Penjualan-Golokan-2026.csv'
    );
    expect(sanitizeCsvFilename('data:test*.CSV')).toBe('data-test-.CSV');
    expect(sanitizeCsvFilename('   ')).toBe('laporan.csv');
  });

  it('triggers browser anchor download and revokes object URL when DOM is provided', () => {
    const clicked = vi.fn();
    const attrs = {};
    const fakeLink = {
      style: {},
      setAttribute: vi.fn((k, v) => {
        attrs[k] = v;
      }),
      click: clicked,
    };
    const fakeDoc = {
      createElement: vi.fn(() => fakeLink),
      body: {
        appendChild: vi.fn(),
        removeChild: vi.fn(),
      },
    };
    const fakeUrl = {
      createObjectURL: vi.fn(() => 'blob:mock-report-url'),
      revokeObjectURL: vi.fn(),
    };

    const res = downloadCsv({
      filename: 'laporan-penjualan',
      columns: [{ key: 'label', label: 'Kanal' }, { key: 'total', label: 'Total' }],
      rows: [{ label: 'Kasir (POS)', total: 150000 }],
      doc: fakeDoc,
      urlApi: fakeUrl,
    });

    expect(res.downloaded).toBe(true);
    expect(res.filename).toBe('laporan-penjualan.csv');
    expect(res.content.startsWith(UTF8_BOM)).toBe(true);
    expect(fakeUrl.createObjectURL).toHaveBeenCalledTimes(1);
    expect(attrs.href).toBe('blob:mock-report-url');
    expect(attrs.download).toBe('laporan-penjualan.csv');
    expect(fakeDoc.body.appendChild).toHaveBeenCalledWith(fakeLink);
    expect(clicked).toHaveBeenCalledTimes(1);
    expect(fakeDoc.body.removeChild).toHaveBeenCalledWith(fakeLink);
    expect(fakeUrl.revokeObjectURL).toHaveBeenCalledWith('blob:mock-report-url');
  });
});
