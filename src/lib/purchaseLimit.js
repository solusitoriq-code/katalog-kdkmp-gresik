import {
  computeOrderItemBaseQty,
  getAvailableStockLimit,
  getJakartaTodayDateString,
  shiftIsoDate,
} from './inventory';

export const PURCHASE_LIMIT_IDENTITY_OPTIONS = [
  { value: 'ktp', label: 'Per KTP (NIK)' },
  { value: 'kk', label: 'Per KK' },
];

export const PURCHASE_LIMIT_PERIOD_OPTIONS = [
  { value: 'daily', label: 'Per Hari' },
  { value: 'weekly', label: 'Per 7 Hari' },
];

export function sanitizeDigitId(rawValue, maxLength = 16) {
  return String(rawValue ?? '')
    .replace(/\D/g, '')
    .slice(0, maxLength);
}

export function isValidNik(nik) {
  return /^\d{16}$/.test(String(nik ?? '').trim());
}

export function isValidKk(kk) {
  return /^\d{16}$/.test(String(kk ?? '').trim());
}

export function maskIdNumber(rawValue) {
  const digits = sanitizeDigitId(rawValue, 16);
  if (!digits) return '';
  if (digits.length <= 8) return digits;
  return `${digits.slice(0, 6)}••••••${digits.slice(-4)}`;
}

export function normalizePurchaseLimitConfig(product) {
  const enabled = Boolean(product?.purchase_limit_enabled);
  const identity = product?.purchase_limit_identity === 'kk' ? 'kk' : 'ktp';
  const rawMax = Number(product?.purchase_limit_max_qty ?? 1);
  const maxQty =
    Number.isFinite(rawMax) && rawMax >= 1 ? Math.floor(rawMax) : 1;
  const period = product?.purchase_limit_period === 'weekly' ? 'weekly' : 'daily';
  const requireKk = enabled
    ? identity === 'kk' || Boolean(product?.purchase_limit_require_kk)
    : false;

  return {
    enabled,
    identity,
    maxQty,
    period,
    requireKk,
  };
}

export function formatPurchaseLimitLabel(product) {
  const cfg = normalizePurchaseLimitConfig(product);
  if (!cfg.enabled) return '';
  const idLabel = cfg.identity === 'kk' ? 'KK' : 'KTP';
  const periodLabel = cfg.period === 'weekly' ? '7 hari' : 'hari';
  const base = `Maks. ${cfg.maxQty} / ${idLabel} / ${periodLabel}`;
  if (cfg.identity === 'ktp' && cfg.requireKk) {
    return `${base} · Perlu KK`;
  }
  return base;
}

export function cartRequiresKk(limitedItems = []) {
  return (limitedItems || []).some((it) =>
    Boolean(
      it?.purchase_limit_require_kk ||
        it?.requireKk ||
        it?.identity === 'kk' ||
        it?.purchase_limit_identity === 'kk'
    )
  );
}

export function getPurchaseLimitPerOrderMax(product) {
  if (!product || !product.purchase_limit_enabled) {
    return Infinity;
  }
  const rawMax = Number(product.purchase_limit_max_qty ?? 1);
  if (!Number.isFinite(rawMax) || rawMax < 1) {
    return 1;
  }
  return Math.floor(rawMax);
}

export function getMaxOrderableQty(product) {
  const stockLimit = getAvailableStockLimit(product);
  const purchaseLimit = getPurchaseLimitPerOrderMax(product);
  return Math.min(stockLimit, purchaseLimit);
}

export function getLimitedItemsInCart(items = [], products = []) {
  const productMap = new Map();
  for (const prod of products || []) {
    if (prod && prod.id !== undefined && prod.id !== null) {
      productMap.set(String(prod.id).trim(), prod);
    }
  }

  const aggregated = new Map();
  for (const rawItem of items || []) {
    if (!rawItem || typeof rawItem !== 'object') continue;
    const pid = String(rawItem.product_id ?? rawItem.productId ?? rawItem.id ?? '').trim();
    if (!pid) continue;
    const catalogProd = productMap.get(pid);
    const merged = catalogProd ? { ...rawItem, ...catalogProd } : rawItem;
    if (!merged.purchase_limit_enabled) continue;

    const cfg = normalizePurchaseLimitConfig(merged);
    const qty = Math.max(1, Math.floor(Number(rawItem.qty ?? 1) || 1));
    const baseQty = computeOrderItemBaseQty(rawItem) || qty;
    const rawFactor = Number(
      rawItem.conversion_factor ?? rawItem.conversionFactor ?? 1
    );
    const factor =
      Number.isFinite(rawFactor) && rawFactor >= 1 ? Math.floor(rawFactor) : 1;
    const existing = aggregated.get(pid);
    if (existing) {
      existing.qty += baseQty;
      if (factor > 1) {
        existing.conversion_factor = factor;
      }
    } else {
      aggregated.set(pid, {
        product_id: pid,
        name: String(merged.name || rawItem.name || 'Produk').trim(),
        unit: String(merged.unit || rawItem.unit || 'pcs').trim(),
        qty: baseQty,
        ...(factor > 1 ? { conversion_factor: factor } : {}),
        purchase_limit_enabled: true,
        purchase_limit_identity: cfg.identity,
        purchase_limit_max_qty: cfg.maxQty,
        purchase_limit_period: cfg.period,
        purchase_limit_require_kk: cfg.requireKk,
      });
    }
  }

  return Array.from(aggregated.values());
}

export function getRollingWindowRange(period = 'daily', referenceDate = new Date()) {
  const todayStr = getJakartaTodayDateString(referenceDate);
  const startDateStr =
    period === 'weekly' ? shiftIsoDate(todayStr, -6) || todayStr : todayStr;
  return {
    startDateStr,
    endDateStr: todayStr,
  };
}

function formatIsoDateDdMmYyyy(isoDateStr) {
  const match = String(isoDateStr || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return String(isoDateStr || '-');
  return `${match[3]}/${match[2]}/${match[1]}`;
}

export function evaluatePurchaseLimits({
  villageId,
  nik = '',
  kkNumber = '',
  items = [],
  products = [],
  orders = [],
  customers = [],
  excludeOrderId = null,
  allowOverrideKk = false,
  includeCustomer = false,
  referenceDate = new Date(),
} = {}) {
  const cleanVillageId = String(villageId ?? '').trim();
  const cleanNik = sanitizeDigitId(nik, 16);
  const cleanInputKk = sanitizeDigitId(kkNumber, 16);
  const nikValid = isValidNik(cleanNik);
  const kkInputValid = isValidKk(cleanInputKk);

  const villageCustomers = (customers || []).filter(
    (c) => c && String(c.village_id ?? '').trim() === cleanVillageId
  );

  const foundCustomer = nikValid
    ? villageCustomers.find((c) => sanitizeDigitId(c.nik, 16) === cleanNik) ?? null
    : null;

  const nikRegistered = Boolean(foundCustomer);
  const storedKk = foundCustomer
    ? sanitizeDigitId(foundCustomer.kk_number, 16)
    : '';
  const hasKk = isValidKk(storedKk);

  let effectiveKk = '';
  if (allowOverrideKk && kkInputValid) {
    effectiveKk = cleanInputKk;
  } else if (hasKk) {
    effectiveKk = storedKk;
  } else if (kkInputValid) {
    effectiveKk = cleanInputKk;
  }

  const productMap = new Map();
  for (const prod of products || []) {
    if (!prod || prod.id === undefined || prod.id === null) continue;
    if (cleanVillageId && String(prod.village_id ?? '').trim() !== cleanVillageId) {
      continue;
    }
    productMap.set(String(prod.id).trim(), prod);
  }

  const aggregatedReq = new Map();
  for (const rawItem of items || []) {
    if (!rawItem || typeof rawItem !== 'object') continue;
    const pid = String(rawItem.product_id ?? rawItem.productId ?? rawItem.id ?? '').trim();
    if (!pid) continue;
    const prod = productMap.get(pid);
    if (!prod || !prod.purchase_limit_enabled) continue;
    const qty = Math.max(1, Math.floor(Number(rawItem.qty ?? 1) || 1));
    const rawFactor = Number(
      rawItem.conversion_factor ?? rawItem.conversionFactor ?? 1
    );
    const factor =
      Number.isFinite(rawFactor) && rawFactor >= 1 ? Math.floor(rawFactor) : 1;
    const reqUnit = String(rawItem.unit ?? '').trim().toLowerCase();
    const packUnit = String(prod.pack_unit ?? '').trim().toLowerCase();
    const isPackReq =
      factor > 1 || (Boolean(packUnit) && reqUnit === packUnit);
    const baseQty = computeOrderItemBaseQty(rawItem) || qty * factor;

    const current = aggregatedReq.get(pid);
    if (current) {
      current.requestedQty += baseQty;
      current.hasPackReq = current.hasPackReq || isPackReq;
    } else {
      aggregatedReq.set(pid, {
        product: prod,
        requestedQty: baseQty,
        hasPackReq: isPackReq,
      });
    }
  }

  const matchingKkNiks = new Set();
  if (effectiveKk) {
    for (const c of villageCustomers) {
      if (sanitizeDigitId(c.kk_number, 16) === effectiveKk) {
        matchingKkNiks.add(sanitizeDigitId(c.nik, 16));
      }
    }
  }

  const todayStr = getJakartaTodayDateString(referenceDate);
  let hasLimitedItems = false;
  let requiresKk = false;
  let allAllowed = true;
  let firstReason = null;
  const itemResults = [];

  for (const [pid, entry] of aggregatedReq.entries()) {
    hasLimitedItems = true;
    const prod = entry.product;
    const cfg = normalizePurchaseLimitConfig(prod);
    const idLabel = cfg.identity === 'kk' ? 'KK' : 'KTP';
    const itemRequiresKk = cfg.identity === 'kk' || cfg.requireKk;

    if (itemRequiresKk && !hasKk) {
      requiresKk = true;
    }

    const { startDateStr } = getRollingWindowRange(cfg.period, referenceDate);

    let usedQty = 0;
    let oldestTxDate = null;

    if (
      (cfg.identity === 'ktp' && nikValid) ||
      (cfg.identity === 'kk' && effectiveKk)
    ) {
      for (const order of orders || []) {
        if (!order || String(order.village_id ?? '').trim() !== cleanVillageId) {
          continue;
        }
        if (order.status === 'cancelled') continue;
        if (excludeOrderId && String(order.id) === String(excludeOrderId)) {
          continue;
        }

        const orderDateStr = getJakartaTodayDateString(
          order.created_at || referenceDate
        );
        if (orderDateStr < startDateStr || orderDateStr > todayStr) {
          continue;
        }

        const orderNik = sanitizeDigitId(order.customer_nik, 16);
        const orderKk = sanitizeDigitId(order.customer_kk, 16);

        const matchesIdentity =
          cfg.identity === 'ktp'
            ? orderNik === cleanNik
            : orderKk === effectiveKk || (orderNik && matchingKkNiks.has(orderNik));

        if (!matchesIdentity) continue;

        let orderProdQty = 0;
        for (const it of order.items || []) {
          const itPid = String(
            it?.product_id ?? it?.productId ?? it?.id ?? ''
          ).trim();
          if (itPid === pid) {
            orderProdQty += computeOrderItemBaseQty(it);
          }
        }

        if (orderProdQty > 0) {
          usedQty += orderProdQty;
          if (!oldestTxDate || orderDateStr < oldestTxDate) {
            oldestTxDate = orderDateStr;
          }
        }
      }
    }

    const remainingQty = Math.max(0, cfg.maxQty - usedQty);
    let itemAllowed = true;
    let itemReason = null;
    let nextAvailableDate = null;

    if (entry.hasPackReq) {
      itemAllowed = false;
      itemReason = `Produk ${prod.name} dengan pembatasan pembelian hanya dapat dibeli eceran (${prod.unit || 'pcs'}).`;
    } else if (!nikValid) {
      itemAllowed = false;
      itemReason = 'NIK wajib 16 digit angka.';
    } else if (itemRequiresKk && !effectiveKk) {
      itemAllowed = false;
      itemReason = `No. KK (16 digit) wajib diisi untuk pembelian ${prod.name}.`;
    } else if (entry.requestedQty > remainingQty) {
      itemAllowed = false;
      nextAvailableDate =
        cfg.period === 'weekly'
          ? shiftIsoDate(oldestTxDate || todayStr, 7)
          : shiftIsoDate(todayStr, 1);
      const nextDateLabel = formatIsoDateDdMmYyyy(nextAvailableDate);

      if (remainingQty === 0) {
        itemReason = `Kuota ${prod.name} untuk ${idLabel} ini sudah habis (${usedQty}/${cfg.maxQty} ${cfg.period === 'weekly' ? 'dalam 7 hari terakhir' : 'hari ini'
          }). Bisa beli lagi mulai ${nextDateLabel}.`;
      } else {
        itemReason = `Jumlah ${prod.name} melebihi sisa kuota ${idLabel} (sisa ${remainingQty} dari maks. ${cfg.maxQty} ${cfg.period === 'weekly' ? 'per 7 hari' : 'hari ini'
          }).`;
      }
    }

    if (!itemAllowed) {
      allAllowed = false;
      if (!firstReason) {
        firstReason = itemReason;
      }
    }

    itemResults.push({
      product_id: pid,
      product_name: prod.name,
      unit: prod.unit || 'pcs',
      limit_identity: cfg.identity,
      limit_max_qty: cfg.maxQty,
      limit_period: cfg.period,
      limit_require_kk: itemRequiresKk,
      requested_qty: entry.requestedQty,
      used_qty: usedQty,
      remaining_qty: remainingQty,
      allowed: itemAllowed,
      next_available_date: nextAvailableDate,
      reason: itemReason,
    });
  }

  const result = {
    nik_valid: nikValid,
    nik_registered: nikRegistered,
    has_kk: hasKk,
    requires_kk: requiresKk,
    has_limited_items: hasLimitedItems,
    allowed: hasLimitedItems ? allAllowed : true,
    reason: firstReason,
    items: itemResults,
  };

  if (includeCustomer) {
    result.customer = foundCustomer
      ? {
        id: foundCustomer.id,
        nik: foundCustomer.nik,
        kk_number: foundCustomer.kk_number || null,
        full_name: foundCustomer.full_name || '',
        phone: foundCustomer.phone || null,
        address: foundCustomer.address || null,
      }
      : null;
  }

  return result;
}
