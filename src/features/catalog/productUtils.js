import {
  getAvailableStockLimit,
  getProductPackOption,
  resolveProductSaleUnit,
} from '../../lib/inventory';
import {
  formatPurchaseLimitLabel,
  getPurchaseLimitPerOrderMax,
  normalizePurchaseLimitConfig,
} from '../../lib/purchaseLimit';
import { normalize } from '../../lib/search';

export const PRODUCT_STATUS_MAP = {
  ready: { label: 'Tersedia', variant: 'ok' },
  'pre-order': { label: 'Pre-Order', variant: 'warn' },
  habis: { label: 'Habis', variant: 'mute' },
};

export function resolveStockStatus(rawStatus) {
  if (!rawStatus) return 'ready';
  const normalized = String(rawStatus).toLowerCase().trim();
  if (normalized === 'ready' || normalized === 'tersedia') return 'ready';
  if (normalized.includes('pre') || normalized === 'po') return 'pre-order';
  if (
    normalized === 'habis' ||
    normalized === 'kosong' ||
    normalized.includes('sold')
  ) {
    return 'habis';
  }
  return 'ready';
}

export function calculateDiscountPercent(price, originalPrice) {
  const numPrice = Number(price);
  const numOriginal = Number(originalPrice);
  if (
    !Number.isFinite(numPrice) ||
    !Number.isFinite(numOriginal) ||
    numOriginal <= 0 ||
    numOriginal <= numPrice
  ) {
    return 0;
  }
  return Math.max(1, Math.round(((numOriginal - numPrice) / numOriginal) * 100));
}

export function getProductDisplayState(product, rawQty = 0, options = {}) {
  if (!product) return null;

  const selectedUnit = options?.selectedUnit ? String(options.selectedUnit).trim() : '';
  const usedOtherBaseQty = Math.max(0, Math.floor(Number(options?.usedOtherBaseQty ?? 0) || 0));

  const name = String(product.name || '');
  const categoryName = String(product.category_name || product.category || '');
  const description = String(product.description ?? '').trim();
  const basePrice = Number(product.price ?? 0);
  const baseUnit = String(product.unit ?? '').trim();
  const packOption = getProductPackOption(product, { allowWhenLimited: false });
  const sale = resolveProductSaleUnit(product, selectedUnit, { allowWhenLimited: false });
  const price = sale.price;
  const originalPrice = sale.originalPrice;
  const unit = sale.unit || baseUnit;
  const conversionFactor = sale.conversionFactor;
  const isPack = sale.isPack;

  const stockKey = resolveStockStatus(product.stock_status);
  const status = PRODUCT_STATUS_MAP[stockKey] || PRODUCT_STATUS_MAP.ready;
  const baseStockMax = getAvailableStockLimit(product);
  const remainingBaseForUnit = Number.isFinite(baseStockMax)
    ? Math.max(0, baseStockMax - usedOtherBaseQty)
    : Infinity;
  const maxStockLimit = Number.isFinite(remainingBaseForUnit)
    ? Math.floor(remainingBaseForUnit / conversionFactor)
    : Infinity;

  const purchaseLimit = normalizePurchaseLimitConfig(product);
  const purchaseLimitLabel = formatPurchaseLimitLabel(product);
  const purchaseLimitMaxBase = getPurchaseLimitPerOrderMax(product);
  const purchaseLimitMaxQty = Number.isFinite(purchaseLimitMaxBase)
    ? Math.floor(purchaseLimitMaxBase / conversionFactor)
    : Infinity;
  const maxOrderQty = Math.min(maxStockLimit, purchaseLimitMaxQty);
  const soldOut = stockKey === 'habis' || baseStockMax <= 0;

  const discountPercent = calculateDiscountPercent(price, originalPrice);
  const hasDiscount = discountPercent > 0;

  const numQty = Number(rawQty);
  const qty =
    !soldOut && Number.isFinite(numQty) && numQty > 0 ? Math.floor(numQty) : 0;
  const hasTrackedStock =
    Boolean(product.track_stock) &&
    stockKey !== 'pre-order' &&
    Number.isFinite(baseStockMax);
  const atStockLimit = Number.isFinite(maxStockLimit) && qty >= maxStockLimit;
  const atPurchaseLimit =
    Number.isFinite(purchaseLimitMaxQty) && qty >= purchaseLimitMaxQty;
  const atOrderLimit = Number.isFinite(maxOrderQty) && qty >= maxOrderQty;
  const packUnavailableDueToStock = isPack && !soldOut && maxStockLimit <= 0;

  return {
    name,
    categoryName,
    description,
    price,
    originalPrice,
    unit,
    baseUnit,
    basePrice,
    packOption,
    selectedUnit: unit,
    conversionFactor,
    isPack,
    stockKey,
    status,
    baseStockMax,
    remainingBaseForUnit,
    maxStockLimit,
    purchaseLimit,
    purchaseLimitLabel,
    purchaseLimitMaxQty,
    maxOrderQty,
    soldOut,
    packUnavailableDueToStock,
    discountPercent,
    hasDiscount,
    qty,
    hasTrackedStock,
    atStockLimit,
    atPurchaseLimit,
    atOrderLimit,
  };
}

export function slugifyCategory(value) {
  return normalize(value).replace(/\s+/g, '-');
}

export function buildCategoryFilterItems(
  categories = [],
  countsByCategory = {},
  totalCount = 0
) {
  return [
    {
      key: '',
      id: '',
      name: '',
      label: 'Semua Kategori',
      chipLabel: 'Semua',
      count: Number(totalCount) || 0,
    },
    ...(Array.isArray(categories) ? categories : []).map((cat) => {
      const id = String(cat?.id ?? '').trim();
      const name = String(cat?.name ?? '').trim();
      const key = slugifyCategory(name) || id || name;
      return {
        key,
        id,
        name,
        label: name,
        chipLabel: name,
        count: Number(countsByCategory[name] ?? countsByCategory[id] ?? 0),
      };
    }),
  ];
}

export function isCategoryItemSelected(selectedCategory, item) {
  const selected = String(selectedCategory ?? '').trim();
  if (!selected) {
    return !item?.key;
  }
  if (!item?.key) {
    return false;
  }

  const lowerSelected = selected.toLowerCase();
  const slugSelected = slugifyCategory(selected);
  const itemLabel = String(item.label ?? '').trim();
  const itemSlug = slugifyCategory(itemLabel);

  return (
    selected === item.key ||
    (Boolean(item.id) && selected === item.id) ||
    (Boolean(itemLabel) && lowerSelected === itemLabel.toLowerCase()) ||
    (Boolean(slugSelected) && Boolean(itemSlug) && slugSelected === itemSlug)
  );
}

