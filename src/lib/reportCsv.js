import { buildCsvContent, downloadCsv } from './exportCsv';
import { computeOrderItemBaseQty } from './inventory';

const JAKARTA_DATE_FMT = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Jakarta',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

const JAKARTA_TIME_FMT = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Jakarta',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

const CHANNEL_LABELS = {
  catalog_wa: 'Order WA',
  kopdes: 'Order Kopdes',
  pos: 'POS',
};

const ORDER_STATUS_LABELS = {
  pending: 'Menunggu',
  processing: 'Diproses',
  completed: 'Selesai',
  cancelled: 'Dibatalkan',
};

const STOCK_STATUS_LABELS = {
  ready: 'Tersedia',
  'pre-order': 'Pre-Order',
  habis: 'Habis',
};

const MOVEMENT_TYPE_LABELS = {
  sale_pos: 'Penjualan Aplikasi',
  sale_cancel: 'Batal Transaksi',
  po_receive: 'Catatan PO (POS Asli)',
  manual_adjust: 'Edit Manual Stok (POS/Koreksi)',
  po_return: 'Retur Supplier',
  opname: 'Stock Opname',
};

/**
 * Format kode numerik panjang (NIK, No. KK, Barcode) dengan awalan tanda petik tunggal (')
 * agar Excel dan spreadsheet menyimpannya sebagai teks utuh tanpa notasi ilmiah.
 */
export function formatCsvTextCode(value) {
  const clean = String(value ?? '').trim();
  if (!clean) return '';
  return clean.startsWith("'") ? clean : `'${clean}`;
}

/**
 * Pisahkan timestamp menjadi tanggal (YYYY-MM-DD) dan jam (HH:mm) zona Asia/Jakarta.
 */
export function splitJakartaCsvDateTime(value) {
  if (!value) return { date: '', time: '', dateTime: '' };
  const dateObj = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(dateObj.getTime())) {
    const raw = String(value).trim();
    return { date: raw, time: '', dateTime: raw };
  }
  const date = JAKARTA_DATE_FMT.format(dateObj);
  const parts = JAKARTA_TIME_FMT.formatToParts(dateObj);
  const rawHour = parts.find((p) => p.type === 'hour')?.value || '00';
  const hour = rawHour === '24' ? '00' : rawHour.padStart(2, '0');
  const minute = (parts.find((p) => p.type === 'minute')?.value || '00').padStart(2, '0');
  const time = `${hour}:${minute}`;
  return { date, time, dateTime: `${date} ${time}` };
}

function getChannelLabel(channel) {
  const key = String(channel || 'catalog_wa').trim().toLowerCase() || 'catalog_wa';
  return CHANNEL_LABELS[key] || 'Order WA';
}

function getStatusLabel(status) {
  const key = String(status || '').trim().toLowerCase();
  return ORDER_STATUS_LABELS[key] || status || '';
}

function getStockStatusLabel(status) {
  const key = String(status || '').trim().toLowerCase();
  return STOCK_STATUS_LABELS[key] || status || '';
}

function getMovementTypeLabel(movementType) {
  const key = String(movementType || '').trim().toLowerCase();
  return MOVEMENT_TYPE_LABELS[key] || movementType || '';
}

function normalizeOrderItem(item) {
  const qty = Math.max(1, Math.round(Number(item?.qty ?? 1) || 1));
  const price = Math.max(0, Math.round(Number(item?.price ?? 0) || 0));
  const itemDiscount = Math.max(0, Math.round(Number(item?.discount_amount ?? 0) || 0));
  const rawFactor = Number(item?.conversion_factor ?? item?.conversionFactor ?? 1);
  const conversionFactor = Number.isFinite(rawFactor) && rawFactor >= 1 ? Math.floor(rawFactor) : 1;
  const unit = String(item?.unit || 'pcs').trim() || 'pcs';
  const baseUnit = String(item?.base_unit || item?.baseUnit || unit).trim() || unit;
  const baseQty = Math.max(qty, computeOrderItemBaseQty({ ...item, qty, conversion_factor: conversionFactor }));
  const subtotal = Math.max(0, qty * price - itemDiscount);
  const productId = String(item?.product_id || item?.id || '').trim();
  const productName = String(item?.name || 'Produk').trim() || 'Produk';

  return {
    productId,
    productName,
    qty,
    unit,
    conversionFactor,
    baseQty,
    baseUnit,
    price,
    itemDiscount,
    subtotal,
  };
}

function formatTransactionItemsSummary(items = []) {
  if (!Array.isArray(items) || items.length === 0) return '';
  return items
    .map((raw) => {
      const it = normalizeOrderItem(raw);
      const baseNote =
        it.conversionFactor > 1 ? ` (${it.baseQty} ${it.baseUnit})` : '';
      return `${it.productName} x${it.qty} ${it.unit}${baseNote}`;
    })
    .join('; ');
}

function buildTransactionRows(transactions = [], isAllVillages = false) {
  return transactions.map((tx) => {
    const dt = splitJakartaCsvDateTime(tx.created_at);
    const items = Array.isArray(tx.items) ? tx.items : [];
    const totalQty =
      items.length > 0
        ? items.reduce((sum, it) => sum + normalizeOrderItem(it).qty, 0)
        : Math.max(0, Number(tx.items_count || 0));
    const total = Math.max(0, Math.round(Number(tx.total || 0)));
    const deliveryFee = Math.max(0, Math.round(Number(tx.delivery_fee || 0)));
    const discountAmount = Math.max(0, Math.round(Number(tx.discount_amount || 0)));
    const rawSubtotal = Number(tx.subtotal || 0);
    const subtotal =
      rawSubtotal > 0
        ? Math.round(rawSubtotal)
        : Math.max(0, total - deliveryFee + discountAmount);

    return {
      order_number: tx.order_number || '',
      date_wib: dt.date,
      time_wib: dt.time,
      ...(isAllVillages
        ? {
            kdkmp_name: tx.kdkmp_name || '',
            subdistrict_name: tx.subdistrict_name || '',
          }
        : {}),
      channel_label: getChannelLabel(tx.channel),
      status_label: getStatusLabel(tx.status),
      customer_name: String(tx.customer_name || '').trim() || 'Pelanggan Umum',
      customer_phone: tx.customer_phone || '',
      customer_address: tx.customer_address || '',
      nik_text: formatCsvTextCode(tx.customer_nik),
      kk_text: formatCsvTextCode(tx.customer_kk),
      items_summary: formatTransactionItemsSummary(items),
      total_qty: totalQty,
      delivery_method: tx.delivery_method || '',
      payment_method: tx.payment_method || '',
      subtotal,
      discount_amount: discountAmount,
      delivery_fee: deliveryFee,
      total,
      note: tx.note || '',
    };
  });
}

function buildTransactionItemRows(
  transactions = [],
  productCategories = {},
  isAllVillages = false
) {
  const rows = [];
  for (const tx of transactions) {
    const dt = splitJakartaCsvDateTime(tx.created_at);
    const items = Array.isArray(tx.items) ? tx.items : [];
    const nikText = formatCsvTextCode(tx.customer_nik);
    const kkText = formatCsvTextCode(tx.customer_kk);
    const channelLabel = getChannelLabel(tx.channel);
    const statusLabel = getStatusLabel(tx.status);
    const customerName = String(tx.customer_name || '').trim() || 'Pelanggan Umum';

    for (const rawItem of items) {
      const it = normalizeOrderItem(rawItem);
      const categoryName =
        rawItem?.category_name ||
        (it.productId ? productCategories?.[it.productId] : '') ||
        '';

      rows.push({
        order_number: tx.order_number || '',
        date_wib: dt.date,
        time_wib: dt.time,
        ...(isAllVillages
          ? {
              kdkmp_name: tx.kdkmp_name || '',
              subdistrict_name: tx.subdistrict_name || '',
            }
          : {}),
        channel_label: channelLabel,
        status_label: statusLabel,
        customer_name: customerName,
        nik_text: nikText,
        kk_text: kkText,
        product_name: it.productName,
        category_name: categoryName,
        qty: it.qty,
        unit: it.unit,
        conversion_factor: it.conversionFactor,
        base_qty: it.baseQty,
        base_unit: it.baseUnit,
        unit_price: it.price,
        item_discount: it.itemDiscount,
        item_subtotal: it.subtotal,
        delivery_method: tx.delivery_method || '',
        payment_method: tx.payment_method || '',
      });
    }
  }
  return rows;
}

function buildProductSalesRows(
  transactions = [],
  productCategories = {},
  isAllVillages = false
) {
  const aggMap = new Map();

  for (const tx of transactions) {
    const items = Array.isArray(tx.items) ? tx.items : [];
    const txId = tx.id || tx.order_number || '';
    const vPrefix = isAllVillages ? `${tx.village_id || tx.kdkmp_name || ''}::` : '';

    for (const rawItem of items) {
      const it = normalizeOrderItem(rawItem);
      const prodKey = it.productId || `${it.productName.toLowerCase()}::${it.baseUnit.toLowerCase()}`;
      const key = `${vPrefix}${prodKey}`;
      const categoryName =
        rawItem?.category_name ||
        (it.productId ? productCategories?.[it.productId] : '') ||
        '';

      let entry = aggMap.get(key);
      if (!entry) {
        entry = {
          ...(isAllVillages
            ? {
                kdkmp_name: tx.kdkmp_name || '',
                subdistrict_name: tx.subdistrict_name || '',
              }
            : {}),
          product_name: it.productName,
          category_name: categoryName,
          base_unit: it.baseUnit,
          _orderIds: new Set(),
          tx_count: 0,
          base_qty: 0,
          discount_total: 0,
          net_sales: 0,
        };
        aggMap.set(key, entry);
      }

      if (txId) entry._orderIds.add(txId);
      entry.base_qty += it.baseQty;
      entry.discount_total += it.itemDiscount;
      entry.net_sales += it.subtotal;
    }
  }

  return Array.from(aggMap.values())
    .map(({ _orderIds, ...rest }) => ({
      ...rest,
      tx_count: _orderIds.size,
    }))
    .sort(
      (a, b) =>
        b.net_sales - a.net_sales ||
        b.base_qty - a.base_qty ||
        a.product_name.localeCompare(b.product_name, 'id')
    );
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
  const isAllVillages = !safeReport.village_id;
  const villageCols = isAllVillages
    ? [
        { key: 'kdkmp_name', label: 'KDKMP' },
        { key: 'subdistrict_name', label: 'Kecamatan' },
      ]
    : [];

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
    const transactions = Array.isArray(safeReport.transactions) ? safeReport.transactions : [];
    const productCategories = safeReport.product_categories || {};

    if (dataset === 'transactions') {
      return {
        filename: `laporan-transaksi-${scopeSlug}-${dateTag}.csv`,
        columns: [
          { key: 'order_number', label: 'No. Transaksi' },
          { key: 'date_wib', label: 'Tanggal (WIB)' },
          { key: 'time_wib', label: 'Jam (WIB)' },
          ...villageCols,
          { key: 'channel_label', label: 'Sumber' },
          { key: 'status_label', label: 'Status' },
          { key: 'customer_name', label: 'Nama Pemesan' },
          { key: 'customer_phone', label: 'No. WA' },
          { key: 'customer_address', label: 'Alamat' },
          { key: 'nik_text', label: 'NIK' },
          { key: 'kk_text', label: 'No. KK' },
          { key: 'items_summary', label: 'Daftar Item' },
          { key: 'total_qty', label: 'Total Qty Item' },
          { key: 'delivery_method', label: 'Metode Pengiriman' },
          { key: 'payment_method', label: 'Metode Pembayaran' },
          { key: 'subtotal', label: 'Subtotal Produk (Rp)' },
          { key: 'discount_amount', label: 'Diskon (Rp)' },
          { key: 'delivery_fee', label: 'Ongkir (Rp)' },
          { key: 'total', label: 'Total Bayar (Rp)' },
          { key: 'note', label: 'Catatan' },
        ],
        rows: buildTransactionRows(transactions, isAllVillages),
      };
    }

    if (dataset === 'transaction_items') {
      return {
        filename: `laporan-detail-item-${scopeSlug}-${dateTag}.csv`,
        columns: [
          { key: 'order_number', label: 'No. Transaksi' },
          { key: 'date_wib', label: 'Tanggal (WIB)' },
          { key: 'time_wib', label: 'Jam (WIB)' },
          ...villageCols,
          { key: 'channel_label', label: 'Sumber' },
          { key: 'status_label', label: 'Status' },
          { key: 'customer_name', label: 'Nama Pemesan' },
          { key: 'nik_text', label: 'NIK' },
          { key: 'kk_text', label: 'No. KK' },
          { key: 'product_name', label: 'Nama Produk' },
          { key: 'category_name', label: 'Kategori' },
          { key: 'qty', label: 'Qty' },
          { key: 'unit', label: 'Satuan Jual' },
          { key: 'conversion_factor', label: 'Isi Kemasan' },
          { key: 'base_qty', label: 'Qty Satuan Dasar' },
          { key: 'base_unit', label: 'Satuan Dasar' },
          { key: 'unit_price', label: 'Harga Satuan (Rp)' },
          { key: 'item_discount', label: 'Diskon Item (Rp)' },
          { key: 'item_subtotal', label: 'Subtotal Item (Rp)' },
          { key: 'delivery_method', label: 'Metode Pengiriman' },
          { key: 'payment_method', label: 'Metode Pembayaran' },
        ],
        rows: buildTransactionItemRows(transactions, productCategories, isAllVillages),
      };
    }

    if (dataset === 'product_sales') {
      return {
        filename: `laporan-rekap-produk-${scopeSlug}-${dateTag}.csv`,
        columns: [
          ...villageCols,
          { key: 'product_name', label: 'Nama Produk' },
          { key: 'category_name', label: 'Kategori' },
          { key: 'base_unit', label: 'Satuan Dasar' },
          { key: 'tx_count', label: 'Jumlah Transaksi' },
          { key: 'base_qty', label: 'Total Qty Terjual (Satuan Dasar)' },
          { key: 'discount_total', label: 'Total Diskon Item (Rp)' },
          { key: 'net_sales', label: 'Total Omzet Produk (Rp)' },
        ],
        rows: buildProductSalesRows(transactions, productCategories, isAllVillages),
      };
    }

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
  if (dataset === 'all_products') {
    const rawRows = safeReport.rows || safeReport.all_products || [];
    const rows = rawRows.map((p) => {
      const hasPack =
        Boolean(p.pack_unit) && Number(p.pack_qty || 0) >= 2;
      const dt = splitJakartaCsvDateTime(p.updated_at);
      return {
        ...(isAllVillages
          ? {
              kdkmp_name: p.kdkmp_name || '',
              subdistrict_name: p.subdistrict_name || '',
            }
          : {}),
        name: p.name || '',
        category_name: p.category_name || '',
        barcode_text: formatCsvTextCode(p.barcode),
        unit: p.unit || 'pcs',
        pack_info: hasPack ? `${p.pack_unit} (x${p.pack_qty})` : '',
        sale_mode: hasPack
          ? p.retail_only !== false
            ? 'Eceran saja'
            : 'Eceran & Kemasan'
          : 'Eceran',
        track_stock_label: p.track_stock ? 'Ya' : 'Tidak',
        stock_qty: Math.max(0, Number(p.stock_qty || 0)),
        min_stock: Math.max(0, Number(p.min_stock ?? 0)),
        stock_status_label: getStockStatusLabel(p.stock_status),
        price: Math.max(0, Number(p.price || 0)),
        limit_label: p.purchase_limit_enabled ? 'Ya' : 'Tidak',
        updated_at_wib: dt.dateTime,
      };
    });

    return {
      filename: `laporan-stok-produk-${scopeSlug}-${dateTag}.csv`,
      columns: [
        ...villageCols,
        { key: 'name', label: 'Nama Produk' },
        { key: 'category_name', label: 'Kategori' },
        { key: 'barcode_text', label: 'Barcode' },
        { key: 'unit', label: 'Satuan Dasar' },
        { key: 'pack_info', label: 'Kemasan' },
        { key: 'sale_mode', label: 'Mode Jual' },
        { key: 'track_stock_label', label: 'Pantau Stok' },
        { key: 'stock_qty', label: 'Stok Saat Ini' },
        { key: 'min_stock', label: 'Batas Minimum' },
        { key: 'stock_status_label', label: 'Status Stok' },
        { key: 'price', label: 'Harga Jual (Rp)' },
        { key: 'limit_label', label: 'Pembatasan KTP/KK' },
        { key: 'updated_at_wib', label: 'Diperbarui (WIB)' },
      ],
      rows,
    };
  }

  if (dataset === 'stock_movements') {
    const rawRows = safeReport.rows || safeReport.stock_movements || [];
    const rows = rawRows.map((mv) => {
      const dt = splitJakartaCsvDateTime(mv.created_at);
      return {
        date_wib: dt.date,
        time_wib: dt.time,
        ...(isAllVillages
          ? {
              kdkmp_name: mv.kdkmp_name || '',
              subdistrict_name: mv.subdistrict_name || '',
            }
          : {}),
        product_name: mv.product_name || 'Produk',
        barcode_text: formatCsvTextCode(mv.barcode),
        unit: mv.unit || 'pcs',
        movement_label: getMovementTypeLabel(mv.movement_type),
        qty_before: Number(mv.qty_before || 0),
        qty_delta: Number(mv.qty_delta || 0),
        qty_after: Number(mv.qty_after || 0),
        note: mv.note || '',
      };
    });

    return {
      filename: `laporan-detail-mutasi-stok-${scopeSlug}-${dateTag}.csv`,
      columns: [
        { key: 'date_wib', label: 'Tanggal (WIB)' },
        { key: 'time_wib', label: 'Jam (WIB)' },
        ...villageCols,
        { key: 'product_name', label: 'Produk' },
        { key: 'barcode_text', label: 'Barcode' },
        { key: 'unit', label: 'Satuan' },
        { key: 'movement_label', label: 'Jenis Mutasi' },
        { key: 'qty_before', label: 'Stok Sebelum' },
        { key: 'qty_delta', label: 'Perubahan' },
        { key: 'qty_after', label: 'Stok Sesudah' },
        { key: 'note', label: 'Catatan' },
      ],
      rows,
    };
  }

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
    const rawRows = safeReport.rows || safeReport.manual_adjustments || [];
    const rows = rawRows.map((adj) => ({
      ...adj,
      created_at_wib: splitJakartaCsvDateTime(adj.created_at).dateTime || adj.created_at || '',
    }));
    return {
      filename: `laporan-edit-manual-stok-${scopeSlug}-${dateTag}.csv`,
      columns: [
        { key: 'created_at_wib', label: 'Waktu (WIB)' },
        { key: 'kdkmp_name', label: 'KDKMP' },
        { key: 'product_name', label: 'Produk' },
        { key: 'unit', label: 'Satuan' },
        { key: 'qty_before', label: 'Stok Sebelum' },
        { key: 'qty_delta', label: 'Perubahan' },
        { key: 'qty_after', label: 'Stok Sesudah' },
        { key: 'note', label: 'Catatan' },
      ],
      rows,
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
    rows: safeReport.rows || safeReport.low_stock_products || [],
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
  const res = downloadCsv({
    filename: spec.filename,
    columns: spec.columns,
    rows: spec.rows,
    includeBom: true,
  });
  return {
    ...res,
    rowCount: spec.rows.length,
  };
}
