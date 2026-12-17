import {
  getAvailableStockLimit,
  getProductPackOption,
  resolveProductSaleUnit,
} from '../../lib/inventory';
import { getMaxOrderableQty } from '../../lib/purchaseLimit';
import { resolveStockStatus } from '../catalog/productUtils';

export const CART_STORAGE_PREFIX = 'cart:';

export function getCartStorageKey(villageId) {
  const id = String(villageId ?? '').trim();
  return id ? `${CART_STORAGE_PREFIX}${id}` : '';
}

export function getCartItemKey(productIdOrItem, unit = '') {
  if (productIdOrItem && typeof productIdOrItem === 'object') {
    const pid = String(
      productIdOrItem.productId ?? productIdOrItem.product_id ?? productIdOrItem.id ?? ''
    ).trim();
    const u = String(productIdOrItem.unit ?? '').trim().toLowerCase();
    return u ? `${pid}::${u}` : pid;
  }
  const pid = String(productIdOrItem ?? '').trim();
  const u = String(unit ?? '').trim().toLowerCase();
  return u ? `${pid}::${u}` : pid;
}

export function sameCartItemLine(item, targetProductId, targetUnit = '') {
  if (!item) return false;
  const pid = String(targetProductId ?? '').trim();
  if (!pid || item.productId !== pid) return false;
  const u = String(targetUnit ?? '').trim().toLowerCase();
  if (!u) return true;
  return String(item.unit ?? '').trim().toLowerCase() === u;
}

export function normalizeCartItem(raw) {
  if (!raw || typeof raw !== 'object') return null;

  const productId = String(raw.productId ?? raw.id ?? '').trim();
  if (!productId) return null;

  const qty = Math.floor(Number(raw.qty ?? 0));
  if (!Number.isFinite(qty) || qty <= 0) return null;

  const priceNum = Math.round(Number(raw.price ?? 0));
  const price = Number.isFinite(priceNum) && priceNum >= 0 ? priceNum : 0;

  const item = {
    productId,
    name: String(raw.name ?? '').trim(),
    unit: String(raw.unit ?? '').trim(),
    price,
    qty,
  };

  const factor = Math.round(Number(raw.conversionFactor ?? raw.conversion_factor ?? 1));
  if (Number.isFinite(factor) && factor > 1) {
    item.conversionFactor = factor;
    const baseUnit = String(raw.baseUnit ?? raw.base_unit ?? '').trim();
    if (baseUnit) {
      item.baseUnit = baseUnit;
    }
  }

  return item;
}

export function readCartFromStorage(villageId, storage = globalThis?.localStorage) {
  const key = getCartStorageKey(villageId);
  if (!key || !storage || typeof storage.getItem !== 'function') {
    return [];
  }

  try {
    const raw = storage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.map(normalizeCartItem).filter(Boolean);
  } catch {
    return [];
  }
}

export function writeCartToStorage(
  villageId,
  items,
  storage = globalThis?.localStorage
) {
  const key = getCartStorageKey(villageId);
  if (!key || !storage || typeof storage.setItem !== 'function') {
    return;
  }

  try {
    const normalized = Array.isArray(items)
      ? items.map(normalizeCartItem).filter(Boolean)
      : [];
    storage.setItem(key, JSON.stringify(normalized));
  } catch {
    // Ignore storage quota or private mode errors
  }
}

export function revalidateCartItems(cartItems = [], catalogProducts = []) {
  const safeCart = Array.isArray(cartItems)
    ? cartItems.map(normalizeCartItem).filter(Boolean)
    : [];

  if (safeCart.length === 0) {
    return {
      items: [],
      removedCount: 0,
      priceChangedCount: 0,
      changed: false,
      notice: null,
    };
  }

  const productMap = new Map();
  if (Array.isArray(catalogProducts)) {
    for (const product of catalogProducts) {
      if (product && product.id !== undefined && product.id !== null) {
        productMap.set(String(product.id).trim(), product);
      }
    }
  }

  const nextItems = [];
  const mergedIndexByKey = new Map();
  const remainingLimitByProduct = new Map();
  let removedCount = 0;
  let priceChangedCount = 0;
  let qtyAdjustedCount = 0;
  let metaChanged = false;

  for (const item of safeCart) {
    const catalogProduct = productMap.get(item.productId);
    if (!catalogProduct) {
      removedCount += 1;
      continue;
    }

    const stockKey = resolveStockStatus(catalogProduct.stock_status);
    const stockLimit = getAvailableStockLimit(catalogProduct);
    const orderLimit = getMaxOrderableQty(catalogProduct);
    if (stockKey === 'habis' || stockLimit <= 0 || orderLimit <= 0) {
      removedCount += 1;
      continue;
    }

    if (!remainingLimitByProduct.has(item.productId)) {
      remainingLimitByProduct.set(item.productId, orderLimit);
    }
    const remainingBase = remainingLimitByProduct.get(item.productId);

    // Subsidized products enforce retail-only; non-limited products match requested unit or fall back to base unit
    const reqUnit = String(item.unit || '').trim();
    const packOpt = getProductPackOption(catalogProduct, { allowWhenLimited: false });
    const sale = resolveProductSaleUnit(catalogProduct, reqUnit, { allowWhenLimited: false });
    const factor = sale.conversionFactor;

    const maxQtyForLine = Number.isFinite(remainingBase)
      ? Math.floor(Math.max(0, remainingBase) / factor)
      : Infinity;

    if (Number.isFinite(maxQtyForLine) && maxQtyForLine <= 0) {
      removedCount += 1;
      continue;
    }

    let nextQty = item.qty;
    if (Number.isFinite(maxQtyForLine) && nextQty > maxQtyForLine) {
      nextQty = maxQtyForLine;
      qtyAdjustedCount += 1;
    }

    if (Number.isFinite(remainingBase)) {
      remainingLimitByProduct.set(item.productId, Math.max(0, remainingBase - nextQty * factor));
    }

    const latestPrice = sale.price;
    const latestName = String(catalogProduct.name ?? item.name).trim();
    const latestUnit = sale.unit || String(catalogProduct.unit ?? item.unit).trim();

    if (latestPrice !== item.price) {
      priceChangedCount += 1;
    }
    const prevFactor = Math.round(Number(item.conversionFactor ?? 1)) || 1;
    if (
      latestName !== item.name ||
      latestUnit !== item.unit ||
      factor !== prevFactor ||
      (!packOpt && prevFactor > 1)
    ) {
      metaChanged = true;
    }

    const nextEntry = {
      productId: item.productId,
      name: latestName,
      unit: latestUnit,
      price: latestPrice,
      qty: nextQty,
    };
    if (factor > 1) {
      nextEntry.conversionFactor = factor;
      nextEntry.baseUnit = sale.baseUnit;
    }

    const lineKey = getCartItemKey(nextEntry);
    if (mergedIndexByKey.has(lineKey)) {
      const idx = mergedIndexByKey.get(lineKey);
      nextItems[idx] = {
        ...nextItems[idx],
        qty: nextItems[idx].qty + nextQty,
      };
      metaChanged = true;
    } else {
      mergedIndexByKey.set(lineKey, nextItems.length);
      nextItems.push(nextEntry);
    }
  }

  const changed =
    removedCount > 0 || priceChangedCount > 0 || qtyAdjustedCount > 0 || metaChanged;

  let notice = null;
  if (qtyAdjustedCount > 0 && removedCount === 0 && priceChangedCount === 0) {
    notice = 'Keranjang diperbarui: jumlah produk disesuaikan dengan stok tersedia.';
  } else if (qtyAdjustedCount > 0) {
    notice = 'Keranjang diperbarui: ketersediaan, jumlah stok, dan harga disesuaikan.';
  } else if (removedCount > 0 && priceChangedCount > 0) {
    notice = 'Keranjang diperbarui: produk habis dihapus dan harga disesuaikan.';
  } else if (removedCount > 0) {
    notice = 'Keranjang diperbarui: produk tidak tersedia dihapus dari keranjang.';
  } else if (priceChangedCount > 0) {
    notice = 'Keranjang diperbarui: harga produk disesuaikan dengan katalog terbaru.';
  }

  return {
    items: nextItems,
    removedCount,
    priceChangedCount,
    qtyAdjustedCount,
    changed,
    notice,
  };
}

export function calculateCartTotals(items = []) {
  if (!Array.isArray(items)) {
    return { totalItems: 0, totalPrice: 0 };
  }

  let totalItems = 0;
  let totalPrice = 0;

  for (const item of items) {
    const qty = Math.max(0, Math.floor(Number(item?.qty ?? 0)));
    const price = Math.max(0, Math.round(Number(item?.price ?? 0)));
    totalItems += qty;
    totalPrice += price * qty;
  }

  return { totalItems, totalPrice };
}

export function calculateFreeDeliveryProgress(totalPrice = 0, freeDeliveryMin = 0) {
  const min = Math.max(0, Math.round(Number(freeDeliveryMin ?? 0)));
  const total = Math.max(0, Math.round(Number(totalPrice ?? 0)));
  const hasFreeDelivery = Number.isFinite(min) && min > 0;

  if (!hasFreeDelivery) {
    return {
      hasFreeDelivery: false,
      freeDeliveryMin: 0,
      remaining: 0,
      progressPercent: 0,
      isReached: false,
    };
  }

  const remaining = Math.max(0, min - total);
  const progressPercent = Math.min(100, Math.round((total / min) * 100));

  return {
    hasFreeDelivery: true,
    freeDeliveryMin: min,
    remaining,
    progressPercent,
    isReached: remaining === 0 && total > 0,
  };
}

