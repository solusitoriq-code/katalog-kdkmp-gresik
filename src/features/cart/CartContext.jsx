import {
  createContext,
  useContext,
  useState,
  useEffect,
  useMemo,
  useCallback,
} from 'react';
import {
  computeOrderItemBaseQty,
  resolveProductSaleUnit,
} from '../../lib/inventory';
import {
  getMaxOrderableQty,
  normalizePurchaseLimitConfig,
} from '../../lib/purchaseLimit';
import { resolveStockStatus } from '../catalog/productUtils';
import {
  getCartItemKey,
  readCartFromStorage,
  writeCartToStorage,
  revalidateCartItems,
  calculateCartTotals,
  sameCartItemLine,
} from './cartUtils';

const CartContext = createContext(null);

export function CartProvider({ villageId: propVillageId, products, children }) {
  const activeVillageId = useMemo(
    () => String(propVillageId ?? '').trim(),
    [propVillageId]
  );

  // Per-village state overrides when mutated in-session
  const [villageStates, setVillageStates] = useState({});

  const currentEntry = activeVillageId ? villageStates[activeVillageId] : null;

  const baseItems = useMemo(() => {
    if (!activeVillageId) return [];
    if (currentEntry?.items) return currentEntry.items;
    return readCartFromStorage(activeVillageId);
  }, [activeVillageId, currentEntry]);

  const hasCatalogProducts = Array.isArray(products);

  const revalidation = useMemo(() => {
    if (!activeVillageId || !hasCatalogProducts) {
      return {
        items: baseItems,
        removedCount: 0,
        priceChangedCount: 0,
        changed: false,
        notice: null,
      };
    }
    return revalidateCartItems(baseItems, products);
  }, [activeVillageId, baseItems, hasCatalogProducts, products]);

  const items = revalidation.items;

  // Persist revalidated items to localStorage whenever revalidation modifies the stored snapshot
  useEffect(() => {
    if (!activeVillageId || !revalidation.changed) return;
    writeCartToStorage(activeVillageId, revalidation.items);
  }, [activeVillageId, revalidation]);

  const revalidationNotice = useMemo(() => {
    if (!activeVillageId) return null;
    if (currentEntry?.manualNotice !== undefined) {
      return currentEntry.manualNotice;
    }
    if (currentEntry?.noticeDismissed) {
      return null;
    }
    return revalidation.notice;
  }, [activeVillageId, currentEntry, revalidation.notice]);

  const updateVillageItems = useCallback(
    (updater, nextManualNotice = undefined) => {
      if (!activeVillageId) return;

      setVillageStates((prev) => {
        const prevEntry = prev[activeVillageId];
        const prevItems = prevEntry?.items ?? items;
        const nextItems =
          typeof updater === 'function' ? updater(prevItems) : updater;

        writeCartToStorage(activeVillageId, nextItems);

        return {
          ...prev,
          [activeVillageId]: {
            items: nextItems,
            noticeDismissed:
              nextManualNotice === undefined
                ? Boolean(prevEntry?.noticeDismissed)
                : false,
            manualNotice:
              nextManualNotice !== undefined
                ? nextManualNotice
                : prevEntry?.manualNotice,
          },
        };
      });
    },
    [activeVillageId, items]
  );

  const dismissNotice = useCallback(() => {
    if (!activeVillageId) return;
    setVillageStates((prev) => {
      const prevEntry = prev[activeVillageId];
      return {
        ...prev,
        [activeVillageId]: {
          items: prevEntry?.items ?? items,
          noticeDismissed: true,
          manualNotice: null,
        },
      };
    });
  }, [activeVillageId, items]);

  const productMap = useMemo(() => {
    const map = new Map();
    if (Array.isArray(products)) {
      for (const product of products) {
        if (product && product.id !== undefined && product.id !== null) {
          map.set(String(product.id).trim(), product);
        }
      }
    }
    return map;
  }, [products]);

  const resolveCatalogProduct = useCallback(
    (productOrId) => {
      if (!productOrId) return null;
      if (typeof productOrId === 'object') {
        const pid = String(productOrId.id ?? productOrId.productId ?? '').trim();
        const fromCatalog = pid ? productMap.get(pid) : null;
        return fromCatalog ? { ...productOrId, ...fromCatalog } : productOrId;
      }
      const pid = String(productOrId).trim();
      return pid ? productMap.get(pid) ?? null : null;
    },
    [productMap]
  );

  const getUsedBaseQty = useCallback(
    (productOrId, excludeUnit = '') => {
      const pid =
        typeof productOrId === 'object' && productOrId !== null
          ? String(productOrId.id ?? productOrId.productId ?? '').trim()
          : String(productOrId ?? '').trim();
      if (!pid) return 0;
      const excl = String(excludeUnit ?? '').trim().toLowerCase();
      return items.reduce((sum, item) => {
        if (item.productId !== pid) return sum;
        if (excl && String(item.unit ?? '').trim().toLowerCase() === excl) return sum;
        return sum + computeOrderItemBaseQty(item);
      }, 0);
    },
    [items]
  );

  const getItemMaxQty = useCallback(
    (productOrId, unitOverride = '') => {
      const target = resolveCatalogProduct(productOrId);
      if (!target) return Infinity;
      const baseMax = getMaxOrderableQty(target);
      if (!Number.isFinite(baseMax)) return Infinity;
      const reqUnit = String(
        unitOverride ||
          (typeof productOrId === 'object' && productOrId !== null
            ? (productOrId.selectedUnit ?? productOrId.unit ?? '')
            : '')
      ).trim();
      const sale = resolveProductSaleUnit(target, reqUnit, { allowWhenLimited: false });
      const usedOther = reqUnit ? getUsedBaseQty(target.id, sale.unit) : 0;
      const remainingBase = Math.max(0, baseMax - usedOther);
      return Math.floor(remainingBase / sale.conversionFactor);
    },
    [getUsedBaseQty, resolveCatalogProduct]
  );

  const getItemQty = useCallback(
    (productId, unitOverride = '') => {
      const pid = String(productId ?? '').trim();
      if (!pid) return 0;
      const unit = String(unitOverride ?? '').trim();
      if (unit) {
        const found = items.find((item) => sameCartItemLine(item, pid, unit));
        return found ? found.qty : 0;
      }
      return items.reduce((sum, item) => (item.productId === pid ? sum + item.qty : sum), 0);
    },
    [items]
  );

  const addItem = useCallback(
    (product, addQty = 1, unitOverride = '') => {
      if (!activeVillageId || !product) return false;

      const targetProduct = resolveCatalogProduct(product);
      if (!targetProduct) return false;

      const stockKey = resolveStockStatus(targetProduct.stock_status);
      const baseMaxLimit = getMaxOrderableQty(targetProduct);
      if (stockKey === 'habis' || baseMaxLimit <= 0) return false;

      const pid = String(
        targetProduct.id ?? product.id ?? product.productId ?? ''
      ).trim();
      if (!pid) return false;

      const reqUnit = String(
        unitOverride ||
          (typeof product === 'object' && product !== null
            ? (product.selectedUnit ?? product.unit ?? '')
            : '')
      ).trim();
      const limitCfg = normalizePurchaseLimitConfig(targetProduct);
      const isPackAttempt =
        (targetProduct.pack_unit &&
          reqUnit &&
          reqUnit.toLowerCase() === String(targetProduct.pack_unit).trim().toLowerCase()) ||
        Number(product?.conversionFactor ?? product?.conversion_factor) > 1;
      if ((limitCfg.enabled || Boolean(targetProduct.retail_only)) && isPackAttempt) {
        return false;
      }

      const sale = resolveProductSaleUnit(targetProduct, reqUnit, {
        allowWhenLimited: false,
      });
      const factor = sale.conversionFactor;
      const unit = sale.unit || String(targetProduct.unit ?? product.unit ?? '').trim();
      const usedOtherBase = getUsedBaseQty(pid, unit);
      const maxLineLimit = Number.isFinite(baseMaxLimit)
        ? Math.floor(Math.max(0, baseMaxLimit - usedOtherBase) / factor)
        : Infinity;

      const currentQty = getItemQty(pid, unit);
      if (maxLineLimit <= 0 || (Number.isFinite(maxLineLimit) && currentQty >= maxLineLimit)) {
        return false;
      }

      const delta = Math.max(1, Math.floor(Number(addQty ?? 1)));
      const name = String(targetProduct.name ?? product.name ?? '').trim();
      const price = Math.max(
        0,
        Math.round(Number(sale.isPack ? sale.price : (targetProduct.price ?? product.price ?? 0)))
      );

      updateVillageItems((prevItems) => {
        const innerUsedOther = prevItems.reduce((sum, item) => {
          if (item.productId !== pid) return sum;
          if (unit && String(item.unit ?? '').trim().toLowerCase() === unit.toLowerCase()) {
            return sum;
          }
          if (!unit && !item.unit) return sum;
          return sum + computeOrderItemBaseQty(item);
        }, 0);
        const innerMaxLimit = Number.isFinite(baseMaxLimit)
          ? Math.floor(Math.max(0, baseMaxLimit - innerUsedOther) / factor)
          : Infinity;

        const existingIndex = prevItems.findIndex((item) =>
          sameCartItemLine(item, pid, unit)
        );
        if (existingIndex === -1) {
          const initialQty = Number.isFinite(innerMaxLimit)
            ? Math.min(delta, innerMaxLimit)
            : delta;
          if (initialQty <= 0) return prevItems;
          const nextEntry = {
            productId: pid,
            name,
            unit,
            price,
            qty: initialQty,
          };
          if (factor > 1) {
            nextEntry.conversionFactor = factor;
            nextEntry.baseUnit = sale.baseUnit;
          }
          return [...prevItems, nextEntry];
        }

        return prevItems.map((item, idx) => {
          if (idx !== existingIndex) return item;
          const nextQty = Number.isFinite(innerMaxLimit)
            ? Math.min(item.qty + delta, innerMaxLimit)
            : item.qty + delta;
          const nextEntry = {
            ...item,
            name: name || item.name,
            unit: unit || item.unit,
            price,
            qty: nextQty,
          };
          if (factor > 1) {
            nextEntry.conversionFactor = factor;
            nextEntry.baseUnit = sale.baseUnit;
          } else {
            delete nextEntry.conversionFactor;
            delete nextEntry.baseUnit;
          }
          return nextEntry;
        });
      });

      return true;
    },
    [activeVillageId, getItemQty, getUsedBaseQty, resolveCatalogProduct, updateVillageItems]
  );

  const incrementItem = useCallback(
    (productOrId, unitOverride = '') => {
      if (!activeVillageId || !productOrId) return false;

      if (typeof productOrId === 'object') {
        return addItem(productOrId, 1, unitOverride);
      }

      const pid = String(productOrId).trim();
      if (!pid) return false;
      const reqUnit = String(unitOverride ?? '').trim();

      const catalogProduct = resolveCatalogProduct(pid);
      if (
        catalogProduct &&
        resolveStockStatus(catalogProduct.stock_status) === 'habis'
      ) {
        return false;
      }

      const existingLine = items.find((item) => sameCartItemLine(item, pid, reqUnit)) || null;
      const targetUnit = reqUnit || existingLine?.unit || '';
      const factor = catalogProduct
        ? resolveProductSaleUnit(catalogProduct, targetUnit, { allowWhenLimited: false })
            .conversionFactor
        : Math.max(1, Math.round(Number(existingLine?.conversionFactor ?? 1) || 1));

      const baseMaxLimit = catalogProduct
        ? getMaxOrderableQty(catalogProduct)
        : Infinity;
      const usedOther = targetUnit ? getUsedBaseQty(pid, targetUnit) : 0;
      const maxLineLimit = Number.isFinite(baseMaxLimit)
        ? Math.floor(Math.max(0, baseMaxLimit - usedOther) / factor)
        : Infinity;
      if (maxLineLimit <= 0) return false;

      const currentQty = existingLine ? existingLine.qty : 0;
      if (Number.isFinite(maxLineLimit) && currentQty >= maxLineLimit) {
        return false;
      }

      updateVillageItems((prevItems) => {
        const innerUsedOther = targetUnit
          ? prevItems.reduce((sum, item) => {
              if (item.productId !== pid) return sum;
              if (String(item.unit ?? '').trim().toLowerCase() === targetUnit.toLowerCase()) {
                return sum;
              }
              return sum + computeOrderItemBaseQty(item);
            }, 0)
          : 0;
        const innerMaxLimit = Number.isFinite(baseMaxLimit)
          ? Math.floor(Math.max(0, baseMaxLimit - innerUsedOther) / factor)
          : Infinity;

        return prevItems.map((item) => {
          if (!sameCartItemLine(item, pid, targetUnit)) return item;
          const nextQty = Number.isFinite(innerMaxLimit)
            ? Math.min(item.qty + 1, innerMaxLimit)
            : item.qty + 1;
          return { ...item, qty: nextQty };
        });
      });
      return true;
    },
    [activeVillageId, addItem, getUsedBaseQty, items, resolveCatalogProduct, updateVillageItems]
  );

  const decrementItem = useCallback(
    (productOrId, unitOverride = '') => {
      if (!activeVillageId || !productOrId) return;
      const pid =
        typeof productOrId === 'object'
          ? String(productOrId.id ?? productOrId.productId ?? '').trim()
          : String(productOrId).trim();
      if (!pid) return;
      const unit = String(
        unitOverride ||
          (typeof productOrId === 'object' && productOrId !== null
            ? (productOrId.selectedUnit ?? productOrId.unit ?? '')
            : '')
      ).trim();

      updateVillageItems((prevItems) =>
        prevItems
          .map((item) =>
            sameCartItemLine(item, pid, unit) ? { ...item, qty: item.qty - 1 } : item
          )
          .filter((item) => item.qty > 0)
      );
    },
    [activeVillageId, updateVillageItems]
  );

  const setItemQty = useCallback(
    (productId, nextQty, unitOverride = '') => {
      if (!activeVillageId) return;
      const pid = String(productId ?? '').trim();
      if (!pid) return;
      const unit = String(unitOverride ?? '').trim();

      const catalogProduct = resolveCatalogProduct(pid);
      const baseMaxLimit = catalogProduct
        ? getMaxOrderableQty(catalogProduct)
        : Infinity;

      const parsedQty = Math.floor(Number(nextQty ?? 0));

      updateVillageItems((prevItems) => {
        const targetItem =
          prevItems.find((item) => sameCartItemLine(item, pid, unit)) || null;
        if (!targetItem) return prevItems;

        const targetUnitKey = String(targetItem.unit || unit).trim().toLowerCase();
        const factor = catalogProduct
          ? resolveProductSaleUnit(catalogProduct, targetItem.unit || unit, {
              allowWhenLimited: false,
            }).conversionFactor
          : Math.max(1, Math.round(Number(targetItem.conversionFactor ?? 1) || 1));

        const usedOtherBase = prevItems.reduce((sum, item) => {
          if (item.productId !== pid) return sum;
          if (String(item.unit ?? '').trim().toLowerCase() === targetUnitKey) return sum;
          return sum + computeOrderItemBaseQty(item);
        }, 0);

        const maxLineLimit = Number.isFinite(baseMaxLimit)
          ? Math.floor(Math.max(0, baseMaxLimit - usedOtherBase) / factor)
          : Infinity;

        const clampedQty = Number.isFinite(maxLineLimit)
          ? Math.min(parsedQty, maxLineLimit)
          : parsedQty;

        if (!Number.isFinite(clampedQty) || clampedQty <= 0) {
          return prevItems.filter((item) => getCartItemKey(item) !== getCartItemKey(targetItem));
        }
        return prevItems.map((item) =>
          getCartItemKey(item) === getCartItemKey(targetItem)
            ? { ...item, qty: clampedQty }
            : item
        );
      });
    },
    [activeVillageId, resolveCatalogProduct, updateVillageItems]
  );

  const removeItem = useCallback(
    (productId, unitOverride = '') => {
      if (!activeVillageId) return;
      const pid = String(productId ?? '').trim();
      if (!pid) return;
      const unit = String(unitOverride ?? '').trim();

      updateVillageItems((prevItems) =>
        prevItems.filter((item) => !sameCartItemLine(item, pid, unit))
      );
    },
    [activeVillageId, updateVillageItems]
  );

  const clearCart = useCallback(() => {
    if (!activeVillageId) return;
    updateVillageItems([], null);
  }, [activeVillageId, updateVillageItems]);

  const revalidateCart = useCallback(
    (catalogProducts) => {
      if (!activeVillageId || !Array.isArray(catalogProducts)) {
        return {
          items: [],
          removedCount: 0,
          priceChangedCount: 0,
          changed: false,
          notice: null,
        };
      }
      const res = revalidateCartItems(items, catalogProducts);
      if (res.changed || res.notice) {
        updateVillageItems(res.items, res.notice);
      }
      return res;
    },
    [activeVillageId, items, updateVillageItems]
  );

  const { totalItems, totalPrice } = useMemo(
    () => calculateCartTotals(items),
    [items]
  );

  const catalogProducts = useMemo(
    () => (Array.isArray(products) ? products : []),
    [products]
  );

  const value = useMemo(
    () => ({
      villageId: activeVillageId,
      catalogProducts,
      items,
      totalItems,
      totalPrice,
      revalidationNotice,
      dismissNotice,
      getItemQty,
      getItemMaxQty,
      getUsedBaseQty,
      addItem,
      incrementItem,
      decrementItem,
      setItemQty,
      removeItem,
      clearCart,
      revalidateCart,
    }),
    [
      activeVillageId,
      catalogProducts,
      items,
      totalItems,
      totalPrice,
      revalidationNotice,
      dismissNotice,
      getItemQty,
      getItemMaxQty,
      getUsedBaseQty,
      addItem,
      incrementItem,
      decrementItem,
      setItemQty,
      removeItem,
      clearCart,
      revalidateCart,
    ]
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) {
    throw new Error('useCart harus digunakan di dalam CartProvider.');
  }
  return ctx;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useOptionalCart() {
  return useContext(CartContext);
}

export default CartProvider;

