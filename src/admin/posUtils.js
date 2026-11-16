import { formatDateTime, formatRupiah } from '../lib/format';

export const POS_HOLD_STORAGE_PREFIX = 'kdkmp:pos_hold_orders:';

export function computePosLineTotals(item = {}) {
  const qty = Math.max(1, Math.round(Number(item.qty) || 1));
  const price = Math.max(0, Math.round(Number(item.price) || 0));
  const gross = qty * price;
  const rawDiscount = Math.round(Number(item.discount_amount) || 0);
  const discount = Math.min(gross, Math.max(0, rawDiscount));
  return {
    qty,
    price,
    gross,
    discount_amount: discount,
    line_total: gross - discount,
  };
}

export function computePosCartSummary({
  items = [],
  orderDiscount = 0,
  deliveryFee = 0,
} = {}) {
  const safeItems = Array.isArray(items) ? items : [];
  let itemsCount = 0;
  let subtotal = 0;
  let itemsDiscount = 0;

  for (const item of safeItems) {
    const line = computePosLineTotals(item);
    itemsCount += line.qty;
    subtotal += line.gross;
    itemsDiscount += line.discount_amount;
  }

  const maxOrderDiscount = Math.max(0, subtotal - itemsDiscount);
  const safeOrderDiscount = Math.min(
    maxOrderDiscount,
    Math.max(0, Math.round(Number(orderDiscount) || 0))
  );
  const discountTotal = itemsDiscount + safeOrderDiscount;
  const safeDeliveryFee = Math.max(0, Math.round(Number(deliveryFee) || 0));
  const total = Math.max(0, subtotal - discountTotal) + safeDeliveryFee;

  return {
    itemsCount,
    subtotal,
    itemsDiscount,
    orderDiscount: safeOrderDiscount,
    discountTotal,
    deliveryFee: safeDeliveryFee,
    total,
  };
}

export function computeCashChange({
  total = 0,
  cashTendered = null,
  paymentMethod = 'Tunai',
} = {}) {
  const safeTotal = Math.max(0, Math.round(Number(total) || 0));
  if (paymentMethod !== 'Tunai') {
    return {
      isCash: false,
      valid: safeTotal >= 0,
      tendered: null,
      change: 0,
      shortfall: 0,
    };
  }

  if (cashTendered === null || cashTendered === undefined || cashTendered === '') {
    return {
      isCash: true,
      valid: safeTotal === 0,
      tendered: safeTotal === 0 ? 0 : null,
      change: 0,
      shortfall: safeTotal,
    };
  }

  const parsed = Math.round(Number(cashTendered));
  if (!Number.isFinite(parsed) || parsed < 0) {
    return {
      isCash: true,
      valid: false,
      tendered: null,
      change: 0,
      shortfall: safeTotal,
    };
  }

  const valid = parsed >= safeTotal;
  return {
    isCash: true,
    valid,
    tendered: parsed,
    change: valid ? parsed - safeTotal : 0,
    shortfall: valid ? 0 : safeTotal - parsed,
  };
}

export function buildQuickCashSuggestions(total = 0) {
  const safeTotal = Math.max(0, Math.round(Number(total) || 0));
  if (safeTotal <= 0) return [0];

  const candidates = new Set([safeTotal]);
  const steps = [5000, 10000, 20000, 50000, 100000];
  for (const step of steps) {
    const rounded = Math.ceil(safeTotal / step) * step;
    if (rounded >= safeTotal) {
      candidates.add(rounded);
    }
    if (safeTotal < step) {
      candidates.add(step);
    }
  }

  return Array.from(candidates)
    .sort((a, b) => a - b)
    .slice(0, 5);
}

export function buildCashShiftSummary({ shift, orders = [], drawerLogs = [] } = {}) {
  const openingCash = Math.max(0, Math.round(Number(shift?.opening_cash ?? 0) || 0));
  const shiftOrders = (Array.isArray(orders) ? orders : []).filter(
    (o) => o && o.shift_id === shift?.id && o.status !== 'cancelled'
  );

  let cashSales = 0;
  let cashSalesCount = 0;
  let nonCashSales = 0;
  for (const order of shiftOrders) {
    const orderTotal = Math.max(0, Math.round(Number(order.total ?? 0) || 0));
    if (order.payment_status === 'paid' && String(order.payment_method || '').toLowerCase() === 'tunai') {
      cashSales += orderTotal;
      cashSalesCount += 1;
    } else if (order.payment_status === 'paid') {
      nonCashSales += orderTotal;
    }
  }

  const logs = (Array.isArray(drawerLogs) ? drawerLogs : []).filter(
    (l) => !shift?.id || l.shift_id === shift.id
  );
  let cashIn = 0;
  let cashOut = 0;
  for (const log of logs) {
    const amount = Math.max(0, Math.round(Number(log.amount ?? 0) || 0));
    if (log.type === 'in') cashIn += amount;
    if (log.type === 'out') cashOut += amount;
  }

  const expectedCash =
    shift?.status === 'closed' && shift?.expected_cash !== null && shift?.expected_cash !== undefined
      ? Math.round(Number(shift.expected_cash) || 0)
      : openingCash + cashSales + cashIn - cashOut;

  return {
    openingCash,
    cashSales,
    cashSalesCount,
    nonCashSales,
    totalOrdersCount: shiftOrders.length,
    cashIn,
    cashOut,
    expectedCash,
  };
}

export function buildPosReceiptWaMessage({ order, village } = {}) {
  const businessName = village?.business_name || village?.name || order?.village_name || 'KDKMP';
  const items = Array.isArray(order?.items) ? order.items : [];
  const subtotal = Math.max(
    0,
    Math.round(
      Number(
        order?.subtotal ??
          items.reduce(
            (sum, it) => sum + Math.max(1, Number(it.qty) || 1) * Math.max(0, Number(it.price) || 0),
            0
          )
      ) || 0
    )
  );
  const discountAmount = Math.max(0, Math.round(Number(order?.discount_amount ?? 0) || 0));
  const deliveryFee = Math.max(0, Math.round(Number(order?.delivery_fee ?? 0) || 0));
  const total = Math.max(0, Math.round(Number(order?.total ?? 0) || 0));
  const paymentMethod = order?.payment_method || 'Tunai';

  const lines = [
    `*STRUK ${businessName}*`,
    `No: ${order?.order_number || '-'}`,
    `Waktu: ${formatDateTime(order?.created_at || new Date())}`,
    order?.customer_name ? `Pelanggan: ${order.customer_name}` : null,
    '--------------------------------',
    ...items.map((item, idx) => {
      const qty = Math.max(1, Math.round(Number(item?.qty) || 1));
      const price = Math.max(0, Math.round(Number(item?.price) || 0));
      const itemDisc = Math.max(0, Math.round(Number(item?.discount_amount ?? 0) || 0));
      const lineTotal = Math.max(0, qty * price - itemDisc);
      const unit = item?.unit ? ` ${item.unit}` : '';
      const discText = itemDisc > 0 ? ` (Diskon ${formatRupiah(itemDisc)})` : '';
      return `${idx + 1}. ${item?.name || 'Produk'} (${qty}${unit} x ${formatRupiah(price)})${discText} = ${formatRupiah(lineTotal)}`;
    }),
    '--------------------------------',
    `Subtotal: ${formatRupiah(subtotal)}`,
    discountAmount > 0 ? `Diskon: -${formatRupiah(discountAmount)}` : null,
    deliveryFee > 0 ? `Ongkir: ${formatRupiah(deliveryFee)}` : null,
    `*Total: ${formatRupiah(total)}*`,
    `Bayar (${paymentMethod}): ${
      paymentMethod === 'Tunai' && order?.cash_tendered !== null && order?.cash_tendered !== undefined
        ? formatRupiah(order.cash_tendered)
        : formatRupiah(total)
    }`,
    paymentMethod === 'Tunai' ? `Kembali: ${formatRupiah(order?.change_amount ?? 0)}` : null,
  ].filter(Boolean);

  return lines.join('\n');
}

export function getPosHoldStorageKey(villageId) {
  return `${POS_HOLD_STORAGE_PREFIX}${String(villageId || 'default').trim()}`;
}

export function loadHeldPosOrders(villageId) {
  if (!villageId || typeof window === 'undefined' || !window.localStorage) return [];
  try {
    const raw = window.localStorage.getItem(getPosHoldStorageKey(villageId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function persistHeldPosOrders(villageId, list) {
  if (!villageId || typeof window === 'undefined' || !window.localStorage) return;
  try {
    if (!Array.isArray(list) || list.length === 0) {
      window.localStorage.removeItem(getPosHoldStorageKey(villageId));
    } else {
      window.localStorage.setItem(getPosHoldStorageKey(villageId), JSON.stringify(list));
    }
  } catch {
    // ignore storage quota failures
  }
}

export function saveHeldPosOrder(villageId, entry) {
  if (!villageId || !entry) return [];
  const current = loadHeldPosOrders(villageId);
  const nextEntry = {
    id: entry.id || `hold-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    label: String(entry.label || entry.customerName || 'Antrean').trim(),
    saved_at: entry.saved_at || new Date().toISOString(),
    items: Array.isArray(entry.items) ? entry.items : [],
    orderDiscount: Math.max(0, Math.round(Number(entry.orderDiscount) || 0)),
    deliveryFee: Math.max(0, Math.round(Number(entry.deliveryFee) || 0)),
    customerName: String(entry.customerName || '').trim(),
    customerPhone: String(entry.customerPhone || '').trim(),
    customerAddress: String(entry.customerAddress || '').trim(),
    deliveryMethod: String(entry.deliveryMethod || 'Ambil di Koperasi').trim(),
    paymentMethod: String(entry.paymentMethod || 'Tunai').trim(),
    note: String(entry.note || '').trim(),
  };
  const next = [nextEntry, ...current.filter((h) => h.id !== nextEntry.id)].slice(0, 15);
  persistHeldPosOrders(villageId, next);
  return next;
}

export function removeHeldPosOrder(villageId, holdId) {
  if (!villageId) return [];
  const next = loadHeldPosOrders(villageId).filter((h) => h.id !== holdId);
  persistHeldPosOrders(villageId, next);
  return next;
}
