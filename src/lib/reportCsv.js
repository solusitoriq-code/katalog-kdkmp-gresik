import { buildCsvContent, downloadCsv } from './exportCsv';

const OPNAME_REASON_LABELS = {
  none: 'Sesuai',
  rusak: 'Barang Rusak',
  kedaluwarsa: 'Kedaluwarsa',
  susut: 'Susut Timbangan/Isi',
  hilang: 'Hilang / Selisih Kasir',
  salah_input: 'Salah Input Awal',
  lainnya: 'Lainnya',
};

export function getOpnameReasonLabel(reason) {
  const key = String(reason || 'none').trim().toLowerCase();
  return OPNAME_REASON_LABELS[key] || key;
}

/**
 * Susun definisi kolom, baris, dan nama file untuk ekspor CSV laporan operasional.
 */
export function getReportCsvSpec(section, report, { dataset = 'primary', scopeLabel = '' } = {}) {
  const safeReport = report || {};
  const fromDate = safeReport.from_date || 'awal';
  const toDate = safeReport.to_date || 'akhir';
  const scopeSlug = String(scopeLabel || (safeReport.village_id ? 'kdkmp' : 'semua-kdkmp'))
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '-');
  const dateTag = `${fromDate}_${toDate}`;

  if (dataset === 'by_village') {
    const rows = safeReport.by_village || [];
    if (section === 'sales') {
      return {
        filename: `laporan-penjualan-per-kdkmp-${dateTag}.csv`,
        columns: [
          { key: 'village_name', label: 'KDKMP' },
          { key: 'subdistrict_name', label: 'Kecamatan' },
          { key: 'order_count', label: 'Nota Selesai' },
          { key: 'product_sales', label: 'Penjualan Produk (Rp)' },
          { key: 'discount_total', label: 'Diskon (Rp)' },
          { key: 'delivery_fee_total', label: 'Ongkir (Rp)' },
          { key: 'net_sales', label: 'Omzet Bersih (Rp)' },
        ],
        rows,
      };
    }
    if (section === 'profit') {
      return {
        filename: `laporan-laba-per-kdkmp-${dateTag}.csv`,
        columns: [
          { key: 'village_name', label: 'KDKMP' },
          { key: 'subdistrict_name', label: 'Kecamatan' },
          { key: 'order_count', label: 'Nota Selesai' },
          { key: 'product_revenue', label: 'Omzet Produk (Rp)' },
          { key: 'cost_total', label: 'HPP (Rp)' },
          { key: 'gross_profit', label: 'Laba Kotor (Rp)' },
          { key: 'margin_percent', label: 'Margin (%)' },
        ],
        rows,
      };
    }
    if (section === 'inventory') {
      return {
        filename: `laporan-persediaan-per-kdkmp-${dateTag}.csv`,
        columns: [
          { key: 'village_name', label: 'KDKMP' },
          { key: 'subdistrict_name', label: 'Kecamatan' },
          { key: 'total_sku', label: 'Total SKU' },
          { key: 'total_units', label: 'Total Unit' },
          { key: 'inventory_valuation', label: 'Valuasi (Rp)' },
          { key: 'low_stock_count', label: 'Stok Menipis' },
        ],
        rows,
      };
    }
    if (section === 'purchasing') {
      return {
        filename: `laporan-pembelian-per-kdkmp-${dateTag}.csv`,
        columns: [
          { key: 'village_name', label: 'KDKMP' },
          { key: 'subdistrict_name', label: 'Kecamatan' },
          { key: 'po_count', label: 'Jumlah PO Diterima' },
          { key: 'total_spend', label: 'Total Belanja (Rp)' },
          { key: 'paid_amount', label: 'Sudah Dibayar (Rp)' },
          { key: 'outstanding_debt', label: 'Hutang Berjalan (Rp)' },
        ],
        rows,
      };
    }
    return {
      filename: `laporan-opname-shift-per-kdkmp-${dateTag}.csv`,
      columns: [
        { key: 'village_name', label: 'KDKMP' },
        { key: 'subdistrict_name', label: 'Kecamatan' },
        { key: 'opname_count', label: 'Sesi Opname' },
        { key: 'net_diff_value', label: 'Selisih Nilai Opname (Rp)' },
        { key: 'closed_shift_count', label: 'Shift Ditutup' },
        { key: 'total_diff_cash', label: 'Selisih Kas Shift (Rp)' },
      ],
      rows,
    };
  }

  if (section === 'sales') {
    return {
      filename: `laporan-penjualan-${scopeSlug}-${dateTag}.csv`,
      columns: [
        { key: 'date', label: 'Tanggal' },
        { key: 'day_label', label: 'Hari' },
        { key: 'order_count', label: 'Nota Selesai' },
        { key: 'pos_sales', label: 'Kasir POS (Rp)' },
        { key: 'catalog_wa_sales', label: 'Katalog WA (Rp)' },
        { key: 'net_sales', label: 'Omzet Bersih (Rp)' },
      ],
      rows: safeReport.daily || [],
    };
  }

  if (section === 'profit') {
    if (dataset === 'slow_moving') {
      return {
        filename: `laporan-slow-moving-${scopeSlug}-${dateTag}.csv`,
        columns: [
          { key: 'name', label: 'Nama Produk' },
          { key: 'kdkmp_name', label: 'KDKMP' },
          { key: 'category_name', label: 'Kategori' },
          { key: 'unit', label: 'Satuan' },
          { key: 'stock_qty', label: 'Stok Fisik' },
          { key: 'cost_price', label: 'Harga Beli (Rp)' },
          { key: 'price', label: 'Harga Jual (Rp)' },
          { key: 'stock_value', label: 'Nilai Stok (Rp)' },
        ],
        rows: safeReport.slow_moving_products || [],
      };
    }
    return {
      filename: `laporan-laba-produk-terlaris-${scopeSlug}-${dateTag}.csv`,
      columns: [
        { key: 'name', label: 'Nama Produk' },
        { key: 'kdkmp_name', label: 'KDKMP' },
        { key: 'unit', label: 'Satuan' },
        { key: 'qty_sold', label: 'Qty Terjual' },
        { key: 'revenue', label: 'Omzet Produk (Rp)' },
        { key: 'cost_total', label: 'HPP (Rp)' },
        { key: 'gross_profit', label: 'Laba Kotor (Rp)' },
        { key: 'margin_percent', label: 'Margin (%)' },
      ],
      rows: safeReport.top_products || [],
    };
  }

  if (section === 'inventory') {
    if (dataset === 'movements') {
      return {
        filename: `laporan-mutasi-stok-${scopeSlug}-${dateTag}.csv`,
        columns: [
          { key: 'label', label: 'Jenis Mutasi' },
          { key: 'movement_count', label: 'Frekuensi' },
          { key: 'total_in', label: 'Stok Masuk' },
          { key: 'total_out', label: 'Stok Keluar' },
          { key: 'net_qty', label: 'Selisih Bersih' },
          { key: 'total_value', label: 'Nilai Estimasi (Rp)' },
        ],
        rows: safeReport.movements_summary || [],
      };
    }
    return {
      filename: `laporan-stok-menipis-${scopeSlug}-${dateTag}.csv`,
      columns: [
        { key: 'name', label: 'Nama Produk' },
        { key: 'kdkmp_name', label: 'KDKMP' },
        { key: 'category_name', label: 'Kategori' },
        { key: 'unit', label: 'Satuan' },
        { key: 'stock_qty', label: 'Stok Saat Ini' },
        { key: 'min_stock', label: 'Batas Minimum' },
        { key: 'cost_price', label: 'Harga Beli (Rp)' },
        { key: 'valuation', label: 'Valuasi (Rp)' },
      ],
      rows: safeReport.low_stock_products || [],
    };
  }

  if (section === 'purchasing') {
    if (dataset === 'suppliers') {
      return {
        filename: `laporan-pembelian-supplier-${scopeSlug}-${dateTag}.csv`,
        columns: [
          { key: 'supplier_name', label: 'Supplier' },
          {
            key: 'is_po_agrinas',
            label: 'Tipe',
            getValue: (r) => (r?.is_po_agrinas ? 'PO Agrinas' : 'Umum'),
          },
          { key: 'po_count', label: 'Jumlah PO' },
          { key: 'total_spend', label: 'Total Belanja (Rp)' },
          { key: 'paid_amount', label: 'Sudah Dibayar (Rp)' },
          { key: 'remaining_debt', label: 'Sisa Hutang (Rp)' },
        ],
        rows: safeReport.by_supplier || [],
      };
    }
    return {
      filename: `laporan-hutang-po-${scopeSlug}-${dateTag}.csv`,
      columns: [
        { key: 'po_number', label: 'Nomor PO' },
        { key: 'kdkmp_name', label: 'KDKMP' },
        { key: 'supplier_name', label: 'Supplier' },
        { key: 'purchase_date', label: 'Tanggal PO' },
        { key: 'due_date', label: 'Jatuh Tempo' },
        { key: 'days_overdue', label: 'Lewat Tempo (Hari)' },
        { key: 'total_amount', label: 'Total Tagihan (Rp)' },
        { key: 'paid_amount', label: 'Sudah Dibayar (Rp)' },
        { key: 'remaining_debt', label: 'Sisa Hutang (Rp)' },
      ],
      rows: safeReport.unpaid_pos || [],
    };
  }

  // opname_and_shifts
  if (dataset === 'shifts') {
    return {
      filename: `laporan-shift-kasir-${scopeSlug}-${dateTag}.csv`,
      columns: [
        { key: 'kdkmp_name', label: 'KDKMP' },
        { key: 'opened_at', label: 'Waktu Buka' },
        { key: 'closed_at', label: 'Waktu Tutup' },
        { key: 'opening_cash', label: 'Modal Awal (Rp)' },
        { key: 'expected_cash', label: 'Kas Seharusnya (Rp)' },
        { key: 'actual_cash', label: 'Kas Aktual (Rp)' },
        { key: 'diff_cash', label: 'Selisih Kas (Rp)' },
        { key: 'note', label: 'Catatan' },
      ],
      rows: safeReport.shifts || [],
    };
  }

  return {
    filename: `laporan-stock-opname-${scopeSlug}-${dateTag}.csv`,
    columns: [
      { key: 'opname_number', label: 'Nomor Opname' },
      { key: 'kdkmp_name', label: 'KDKMP' },
      { key: 'scope_type', label: 'Cakupan' },
      { key: 'total_items', label: 'Jumlah SKU' },
      { key: 'total_diff_qty', label: 'Selisih Qty' },
      { key: 'total_diff_value', label: 'Selisih Nilai (Rp)' },
      { key: 'finalized_at', label: 'Waktu Finalisasi' },
      { key: 'note', label: 'Catatan' },
    ],
    rows: safeReport.opname_sessions || [],
  };
}

export function buildOperationalReportCsv(section, report, options = {}) {
  const spec = getReportCsvSpec(section, report, options);
  return {
    filename: spec.filename,
    content: buildCsvContent({ columns: spec.columns, rows: spec.rows, includeBom: true }),
    rowCount: spec.rows.length,
  };
}

export function downloadOperationalReportCsv(section, report, options = {}) {
  const spec = getReportCsvSpec(section, report, options);
  return downloadCsv({
    filename: spec.filename,
    columns: spec.columns,
    rows: spec.rows,
    includeBom: true,
  });
}
