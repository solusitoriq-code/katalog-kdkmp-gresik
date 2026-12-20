/**
 * Pure operational inventory, pricing, HPP, and stock limit helpers (Fase 2).
 */

function toSafeNonNegInt(value, fallback = 0) {
  if (value === null || value === undefined || value === '') return fallback;
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(0, Math.round(num));
}

function isPickupDeliveryMethod(deliveryMethod) {
  const lower = String(deliveryMethod ?? '')
    .trim()
    .toLowerCase();
  return (
    lower === 'pickup' ||
    lower === 'ambil' ||
    lower.includes('ambil di koperasi') ||
    lower.includes('ambil sendiri')
  );
}

/**
 * Compute delivery fee based on delivery method, subtotal, base fee, and free delivery threshold.
 * Free when picking up at cooperative or when freeDeliveryMin > 0 and itemsTotal >= freeDeliveryMin.
 */
export function computeDeliveryFee({
  itemsTotal = 0,
  deliveryMethod = 'Diantar',
  deliveryFee,
  freeDeliveryMin,
  village = null,
} = {}) {
  if (village && village.delivery_enabled === false) {
    return 0;
  }

  if (isPickupDeliveryMethod(deliveryMethod)) {
    return 0;
  }

  const fee = toSafeNonNegInt(deliveryFee ?? village?.delivery_fee, 0);
  if (fee <= 0) {
    return 0;
  }

  const freeMin = toSafeNonNegInt(
    freeDeliveryMin ?? village?.free_delivery_min,
    0
  );
  const subtotal = toSafeNonNegInt(itemsTotal, 0);

  if (freeMin > 0 && subtotal >= freeMin) {
    return 0;
  }

  return fee;
}

/**
 * Compute gross margin percentage: ((price - costPrice) / price) * 100.
 * Returns 0 if selling price <= 0.
 */
export function computeMarginPercent(
  price,
  costPrice = 0,
  { decimals = 1 } = {}
) {
  const sell = Number(price);
  if (!Number.isFinite(sell) || sell <= 0) {
    return 0;
  }

  const rawCost = Number(costPrice);
  const cost = Number.isFinite(rawCost) && rawCost > 0 ? rawCost : 0;
  const rawPct = ((sell - cost) / sell) * 100;

  const safeDecimals = Math.max(0, Math.min(4, Math.trunc(Number(decimals) || 0)));
  const factor = 10 ** safeDecimals;
  const rounded = Math.round(rawPct * factor) / factor;
  return Object.is(rounded, -0) ? 0 : rounded;
}

/**
 * Compute new Moving Average cost price (HPP) on PO receipt.
 * Matches SQL rule: ROUND(((old_qty * old_cost) + (qty_in * unit_cost)) / (old_qty + qty_in)).
 * When currentStock <= 0, directly adopts incomingCost.
 */
export function computeMovingAverageCost({
  currentStock = 0,
  currentCost = 0,
  incomingQty = 0,
  incomingCost = 0,
} = {}) {
  const rawOldQty = Number(currentStock);
  const oldQty = Number.isFinite(rawOldQty) ? Math.trunc(rawOldQty) : 0;
  const oldCost = toSafeNonNegInt(currentCost, 0);
  const rawInQty = Number(incomingQty);
  const qtyIn = Number.isFinite(rawInQty) ? Math.max(0, Math.trunc(rawInQty)) : 0;
  const unitCost = toSafeNonNegInt(incomingCost, 0);

  if (qtyIn <= 0) {
    return oldCost;
  }

  if (oldQty <= 0) {
    return unitCost;
  }

  const totalQty = oldQty + qtyIn;
  return Math.round((oldQty * oldCost + qtyIn * unitCost) / totalQty);
}

/**
 * Check whether a product is in low-stock state (track_stock && stock_qty <= min_stock).
 */
export function isLowStock(product) {
  if (!product || !product.track_stock) {
    return false;
  }
  const qty = Number(product.stock_qty ?? 0);
  const minStock = Number(product.min_stock ?? 5);
  if (!Number.isFinite(qty) || !Number.isFinite(minStock)) {
    return false;
  }
  return qty <= minStock;
}

/**
 * Determine maximum orderable quantity for a product (Decision #1 Opsi A):
 * - 'habis' -> 0
 * - 'pre-order' or track_stock === false -> Infinity (not constrained by stock_qty)
 * - track_stock === true -> max(0, floor(stock_qty))
 */
export function getAvailableStockLimit(product) {
  if (!product || product.stock_status === 'habis') {
    return 0;
  }
  if (product.stock_status === 'pre-order' || !product.track_stock) {
    return Infinity;
  }
  const qty = Number(product.stock_qty ?? 0);
  if (!Number.isFinite(qty)) {
    return 0;
  }
  return Math.max(0, Math.floor(qty));
}

/**
 * Resolve pack/carton unit option for a product.
 * Products with KTP/KK purchase limits (subsidized) or retail_only = true are retail-only for sales.
 */
export function getProductPackOption(
  product,
  { allowWhenLimited = false, allowWhenRetailOnly = false } = {}
) {
  if (!product || typeof product !== 'object') return null;
  if (!allowWhenLimited && Boolean(product.purchase_limit_enabled)) {
    return null;
  }
  if (!allowWhenRetailOnly && Boolean(product.retail_only)) {
    return null;
  }

  const baseUnit = String(product.unit ?? 'pcs').trim() || 'pcs';
  const packUnit = String(product.pack_unit ?? '').trim();
  const rawPackQty = Number(product.pack_qty ?? 0);
  const packQty = Number.isFinite(rawPackQty) ? Math.floor(rawPackQty) : 0;

  if (!packUnit || packQty < 2) {
    return null;
  }
  if (packUnit.toLowerCase() === baseUnit.toLowerCase()) {
    return null;
  }

  const basePrice = Math.max(0, Math.round(Number(product.price ?? 0) || 0));
  const rawOrig =
    product.original_price !== null &&
    product.original_price !== undefined &&
    product.original_price !== ''
      ? Math.max(0, Math.round(Number(product.original_price) || 0))
      : null;

  return {
    unit: packUnit,
    baseUnit,
    conversionFactor: packQty,
    price: basePrice * packQty,
    originalPrice: rawOrig !== null ? rawOrig * packQty : null,
  };
}

/**
 * Resolve active selling unit spec ('base' or 'pack' / unit string) for a product.
 */
export function resolveProductSaleUnit(
  product,
  requestedUnit = '',
  { allowWhenLimited = false, allowWhenRetailOnly = false } = {}
) {
  const baseUnit = String(product?.unit ?? 'pcs').trim() || 'pcs';
  const basePrice = Math.max(0, Math.round(Number(product?.price ?? 0) || 0));
  const rawOrig =
    product?.original_price !== null &&
    product?.original_price !== undefined &&
    product?.original_price !== ''
      ? Math.max(0, Math.round(Number(product.original_price) || 0))
      : null;

  const packOpt = getProductPackOption(product, {
    allowWhenLimited,
    allowWhenRetailOnly,
  });
  const req = String(requestedUnit ?? '').trim().toLowerCase();

  if (packOpt && (req === '__pack__' || req === packOpt.unit.toLowerCase())) {
    return {
      ...packOpt,
      isPack: true,
    };
  }

  return {
    unit: baseUnit,
    baseUnit,
    conversionFactor: 1,
    price: basePrice,
    originalPrice: rawOrig,
    isPack: false,
  };
}

/**
 * Compute max orderable quantity in the requested unit after subtracting base units already reserved.
 */
export function getAvailableStockForUnit(
  product,
  {
    unit = '',
    usedBaseQty = 0,
    allowWhenLimited = false,
    allowWhenRetailOnly = false,
  } = {}
) {
  const baseLimit = getAvailableStockLimit(product);
  if (!Number.isFinite(baseLimit)) {
    return Infinity;
  }
  const reserved = Math.max(0, Math.floor(Number(usedBaseQty) || 0));
  const remainingBase = Math.max(0, baseLimit - reserved);
  const spec = resolveProductSaleUnit(product, unit, {
    allowWhenLimited,
    allowWhenRetailOnly,
  });
  return Math.floor(remainingBase / spec.conversionFactor);
}

/**
 * Compute base-unit quantity from an order/cart item (supports legacy items without conversion_factor).
 */
export function computeOrderItemBaseQty(item) {
  if (!item || typeof item !== 'object') return 0;
  const rawBase = Number(item.base_qty ?? item.baseQty);
  if (Number.isFinite(rawBase) && rawBase > 0) {
    return Math.floor(rawBase);
  }
  const qty = Math.max(0, Math.floor(Number(item.qty ?? 0) || 0));
  const rawFactor = Number(item.conversion_factor ?? item.conversionFactor ?? 1);
  const factor = Number.isFinite(rawFactor) && rawFactor >= 1 ? Math.floor(rawFactor) : 1;
  return qty * factor;
}

function parseIsoDateUtcMs(dateStr) {
  const match = String(dateStr || '').trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const utcMs = Date.UTC(year, month - 1, day);
  const check = new Date(utcMs);
  if (
    check.getUTCFullYear() !== year
    || check.getUTCMonth() + 1 !== month
    || check.getUTCDate() !== day
  ) {
    return null;
  }
  return utcMs;
}

/**
 * Return current YYYY-MM-DD calendar date in Asia/Jakarta timezone.
 */
export function getJakartaTodayDateString(now = new Date()) {
  const dateObj = now instanceof Date ? now : new Date(now);
  if (Number.isNaN(dateObj.getTime())) {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Jakarta',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());
  }
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(dateObj);
}

function formatUtcDateIso(utcMs) {
  const d = new Date(utcMs);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/**
 * Shift an ISO YYYY-MM-DD calendar date string by deltaDays (positive or negative).
 */
export function shiftIsoDate(dateStr, deltaDays = 0) {
  const baseMs = parseIsoDateUtcMs(dateStr);
  if (baseMs === null) return null;
  const parsed = Number(deltaDays);
  const days = Number.isFinite(parsed) ? Math.trunc(parsed) : 0;
  return formatUtcDateIso(baseMs + days * 86400000);
}

/**
 * Add paymentTermDays calendar days to an ISO YYYY-MM-DD date string.
 */
export function computePoDueDate(purchaseDateStr, paymentTermDays = 0) {
  const parsedTerm = Number(paymentTermDays);
  const termDays = Number.isFinite(parsedTerm) ? Math.max(0, Math.trunc(parsedTerm)) : 0;
  return shiftIsoDate(purchaseDateStr, termDays);
}

/**
 * Compute PO payment status ('unpaid' | 'partial' | 'paid') from totals.
 */
export function computePoPaymentStatus(totalAmount, paidAmount, { allowZeroPaid = false } = {}) {
  const total = Math.max(0, Math.round(Number(totalAmount) || 0));
  const paid = Math.max(0, Math.round(Number(paidAmount) || 0));
  if (total === 0) {
    return allowZeroPaid ? 'paid' : 'unpaid';
  }
  if (paid >= total) {
    return 'paid';
  }
  if (paid > 0) {
    return 'partial';
  }
  return 'unpaid';
}

/**
 * Evaluate PO payment due status badge/state against a reference Asia/Jakarta date.
 */
export function getPoDueStatus(po, todayDateStr = getJakartaTodayDateString()) {
  if (!po || po.status === 'cancelled') {
    return { state: 'none', daysDiff: null, label: '', badgeVariant: 'mute' };
  }
  const total = Math.max(0, Number(po.total_amount ?? 0));
  const paid = Math.max(0, Number(po.paid_amount ?? 0));
  if (po.payment_status === 'paid' || (total > 0 && paid >= total)) {
    return { state: 'paid', daysDiff: null, label: 'Lunas', badgeVariant: 'ok' };
  }
  if (po.status === 'draft' && !po.due_date) {
    return { state: 'none', daysDiff: null, label: '', badgeVariant: 'mute' };
  }
  const dueMs = parseIsoDateUtcMs(po.due_date);
  const todayMs = parseIsoDateUtcMs(todayDateStr);
  if (dueMs === null || todayMs === null) {
    return { state: 'none', daysDiff: null, label: '', badgeVariant: 'mute' };
  }
  const daysDiff = Math.round((dueMs - todayMs) / 86400000);
  if (daysDiff < 0) {
    return {
      state: 'overdue',
      daysDiff,
      label: `Terlambat ${Math.abs(daysDiff)} hari`,
      badgeVariant: 'primary',
    };
  }
  if (daysDiff === 0) {
    return {
      state: 'due_today',
      daysDiff: 0,
      label: 'Jatuh Tempo Hari Ini',
      badgeVariant: 'warn',
    };
  }
  if (daysDiff <= 3) {
    return {
      state: 'due_soon',
      daysDiff,
      label: `Jatuh Tempo ${daysDiff} hari`,
      badgeVariant: 'warn',
    };
  }
  return {
    state: 'upcoming',
    daysDiff,
    label: `Tempo ${daysDiff} hari`,
    badgeVariant: 'mute',
  };
}

