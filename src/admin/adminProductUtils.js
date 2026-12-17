import { parseFormattedInt } from '../lib/format';
import { matchesProduct } from '../lib/search';

export const MASTER_PICKER_PAGE_STEP = 20;

export function shouldLoadMasterProductsOnMount({
  isSuperAdmin = false,
  initialMasterProducts = null,
} = {}) {
  return Boolean(isSuperAdmin && initialMasterProducts === null);
}

/**
 * Filters active master products and orders unadopted items ahead of adopted ones.
 */
export function filterAndOrderMasterProducts(
  masterProducts = [],
  {
    adoptedMasterIds = new Set(),
    selectedCategory = '',
    searchQuery = '',
    onlyUnadopted = false,
  } = {}
) {
  const adoptedSet =
    adoptedMasterIds instanceof Set
      ? adoptedMasterIds
      : new Set(adoptedMasterIds || []);
  const unadopted = [];
  const adopted = [];

  for (const item of masterProducts || []) {
    if (!item || item.is_active === false) continue;
    if (selectedCategory && item.category_id !== selectedCategory) continue;
    if (!matchesProduct(item, searchQuery)) continue;

    if (adoptedSet.has(item.id)) {
      adopted.push(item);
    } else {
      unadopted.push(item);
    }
  }

  return {
    items: onlyUnadopted ? unadopted : [...unadopted, ...adopted],
    unadoptedCount: unadopted.length,
  };
}

export function resolveUnitNames(availableUnits = [], fallbackUnits = []) {
  const list = (availableUnits || []).map((u) => u?.name || u).filter(Boolean);
  if (list.length === 0) return fallbackUnits;
  return list.includes('lainnya') ? list : [...list, 'lainnya'];
}

export function getInitialUnitState(unit, standardUnits = []) {
  const clean = String(unit ?? 'pcs').trim();
  if (!clean) {
    return { unitSelect: 'pcs', customUnit: '' };
  }
  if (standardUnits.includes(clean)) {
    return { unitSelect: clean, customUnit: '' };
  }
  if (clean === 'lainnya') {
    return { unitSelect: 'lainnya', customUnit: '' };
  }
  return { unitSelect: 'lainnya', customUnit: clean };
}

export const DEFAULT_PACK_UNIT_SUGGESTIONS = ['karton', 'ctn', 'dus', 'pack', 'lusin'];

export function resolvePackUnitOptions(availableUnitNames = [], baseUnit = '') {
  const baseKey = String(baseUnit || '').trim().toLowerCase();
  const seen = new Set();
  const merged = [];
  for (const candidate of [...DEFAULT_PACK_UNIT_SUGGESTIONS, ...(availableUnitNames || [])]) {
    const clean = String(candidate || '').trim();
    if (!clean || clean === 'lainnya') continue;
    const key = clean.toLowerCase();
    if (key === baseKey || seen.has(key)) continue;
    seen.add(key);
    merged.push(clean);
  }
  return [
    { value: '', label: 'Tidak ada (eceran saja)' },
    ...merged.map((u) => ({ value: u, label: u })),
    { value: 'lainnya', label: 'Lainnya' },
  ];
}

export function getInitialPackUnitState(packUnit, packQty, packUnitOptions = []) {
  const cleanUnit = String(packUnit ?? '').trim();
  const cleanQty =
    packUnit && packQty !== null && packQty !== undefined && Number(packQty) >= 2
      ? String(Math.round(Number(packQty)))
      : '';
  if (!cleanUnit) {
    return { packUnitSelect: '', customPackUnit: '', packQty: cleanQty };
  }
  const knownValues = (packUnitOptions || [])
    .map((opt) => (typeof opt === 'string' ? opt : opt?.value))
    .filter((v) => v && v !== 'lainnya');
  const match = knownValues.find((v) => v.toLowerCase() === cleanUnit.toLowerCase());
  if (match) {
    return { packUnitSelect: match, customPackUnit: '', packQty: cleanQty };
  }
  return { packUnitSelect: 'lainnya', customPackUnit: cleanUnit, packQty: cleanQty };
}

export function validatePackUnitFields({
  unit = 'pcs',
  packUnitSelect = '',
  customPackUnit = '',
  packQty = '',
  purchaseLimitEnabled = false,
} = {}) {
  if (purchaseLimitEnabled) {
    return { ok: true, errors: {}, pack_unit: null, pack_qty: null };
  }

  const rawUnit =
    packUnitSelect === 'lainnya'
      ? String(customPackUnit ?? '').trim()
      : String(packUnitSelect ?? '').trim();
  const rawQtyStr = String(packQty ?? '').trim();
  const hasQty = rawQtyStr !== '';

  if (!rawUnit && !hasQty) {
    return { ok: true, errors: {}, pack_unit: null, pack_qty: null };
  }

  const errors = {};
  if (!rawUnit) {
    errors.pack_unit = 'Satuan kemasan wajib dipilih.';
  } else if (rawUnit.toLowerCase() === String(unit || '').trim().toLowerCase()) {
    errors.pack_unit = 'Satuan kemasan harus berbeda dari satuan eceran.';
  }

  if (!hasQty) {
    errors.pack_qty = 'Isi per kemasan wajib diisi.';
  } else {
    const parsedQty = Number(rawQtyStr);
    if (!Number.isFinite(parsedQty) || !Number.isInteger(parsedQty) || parsedQty < 2) {
      errors.pack_qty = 'Isi per kemasan minimal 2.';
    }
  }

  if (Object.keys(errors).length > 0) {
    return { ok: false, errors, pack_unit: null, pack_qty: null };
  }

  return {
    ok: true,
    errors: {},
    pack_unit: rawUnit,
    pack_qty: Math.round(Number(rawQtyStr)),
  };
}

export function applyOptimisticProductPatch(products, productId, patch) {
  return (products || []).map((item) =>
    item.id === productId ? { ...item, ...patch } : item
  );
}

export function rollbackOptimisticProduct(products, previousProduct) {
  if (!previousProduct?.id) return products || [];
  return (products || []).map((item) =>
    item.id === previousProduct.id ? { ...previousProduct } : item
  );
}

export function computeQuickPriceChanges(products = [], draftPrices = {}) {
  const changes = [];
  for (const prod of products) {
    if (!prod?.id || prod.master_product_id) continue;
    if (!Object.prototype.hasOwnProperty.call(draftPrices, prod.id)) continue;
    const parsed = parseFormattedInt(draftPrices[prod.id]);
    if (parsed === null || parsed < 0) continue;
    if (parsed !== Number(prod.price)) {
      changes.push({
        id: prod.id,
        price: parsed,
      });
    }
  }
  return changes;
}

export function swapCategoryOrder(categories = [], indexA, indexB) {
  const list = [...categories];
  if (
    indexA < 0 ||
    indexB < 0 ||
    indexA >= list.length ||
    indexB >= list.length ||
    indexA === indexB
  ) {
    return list;
  }
  const temp = list[indexA];
  list[indexA] = list[indexB];
  list[indexB] = temp;
  return list.map((item, idx) => ({
    ...item,
    sort_order: idx + 1,
  }));
}

