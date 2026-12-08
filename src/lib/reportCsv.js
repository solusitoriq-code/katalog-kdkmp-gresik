import { buildCsvContent, downloadCsv } from './exportCsv';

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

    return {
      filename: `laporan-persediaan-per-kdkmp-${dateTag}.csv`,
      columns: [
        { key: 'village_name', label: 'KDKMP' },
        { key: 'subdistrict_name', label: 'Kecamatan' },
        { key: 'total_sku', label: 'Total SKU' },
        { key: 'total_units', label: 'Total Unit' },
        { key: 'low_stock_count', label: 'Stok Menipis' },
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
        { key: 'net_sales', label: 'Omzet Bersih (Rp)' },
      ],
      rows: safeReport.daily || [],
    };
  }

  // inventory
  if (dataset === 'movements') {
    return {
      filename: `laporan-mutasi-stok-${scopeSlug}-${dateTag}.csv`,
      columns: [
        { key: 'label', label: 'Jenis Mutasi' },
        { key: 'movement_count', label: 'Frekuensi' },
        { key: 'total_in', label: 'Stok Masuk' },
        { key: 'total_out', label: 'Stok Keluar' },
        { key: 'net_qty', label: 'Selisih Bersih' },
      ],
      rows: safeReport.movements_summary || [],
    };
  }

  if (dataset === 'manual_adjustments') {
    return {
      filename: `laporan-edit-manual-stok-${scopeSlug}-${dateTag}.csv`,
      columns: [
        { key: 'created_at', label: 'Waktu' },
        { key: 'kdkmp_name', label: 'KDKMP' },
        { key: 'product_name', label: 'Produk' },
        { key: 'unit', label: 'Satuan' },
        { key: 'qty_before', label: 'Stok Sebelum' },
        { key: 'qty_delta', label: 'Perubahan' },
        { key: 'qty_after', label: 'Stok Sesudah' },
        { key: 'note', label: 'Catatan' },
      ],
      rows: safeReport.manual_adjustments || [],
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
      { key: 'price', label: 'Harga Jual (Rp)' },
    ],
    rows: safeReport.low_stock_products || [],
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
