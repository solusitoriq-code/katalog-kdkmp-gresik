import {
  createContext,
  useContext,
  useState,
  useEffect,
  useMemo,
  useCallback,
} from 'react';
import { getMaxOrderableQty } from '../../lib/purchaseLimit';
import { resolveStockStatus } from '../catalog/productUtils';
import {
  readCartFromStorage,
  writeCartToStorage,
  revalidateCartItems,
  calculateCartTotals,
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

  const getItemMaxQty = useCallback(
    (productOrId) => {
      const target = resolveCatalogProduct(productOrId);
      if (!target) return Infinity;
      return getMaxOrderableQty(target);
    },
    [resolveCatalogProduct]
  );

  const getItemQty = useCallback(
    (productId) => {
      const pid = String(productId ?? '').trim();
      if (!pid) return 0;
      const found = items.find((item) => item.productId === pid);
      return found ? found.qty : 0;
    },
    [items]
  );

  const addItem = useCallback(
    (product, addQty = 1) => {
      if (!activeVillageId || !product) return false;

      const targetProduct = resolveCatalogProduct(product);
      if (!targetProduct) return false;

      const stockKey = resolveStockStatus(targetProduct.stock_status);
      const maxLimit = getMaxOrderableQty(targetProduct);
      if (stockKey === 'habis' || maxLimit <= 0) return false;

      const pid = String(
        targetProduct.id ?? product.id ?? product.productId ?? ''
      ).trim();
      if (!pid) return false;

      const currentQty = getItemQty(pid);
      if (Number.isFinite(maxLimit) && currentQty >= maxLimit) {
        return false;
      }

      const delta = Math.max(1, Math.floor(Number(addQty ?? 1)));
      const name = String(targetProduct.name ?? product.name ?? '').trim();
      const unit = String(targetProduct.unit ?? product.unit ?? '').trim();
      const price = Math.max(
        0,
        Math.round(Number(targetProduct.price ?? product.price ?? 0))
      );

      updateVillageItems((prevItems) => {
        const existingIndex = prevItems.findIndex(
          (item) => item.productId === pid
        );
        if (existingIndex === -1) {
          const initialQty = Number.isFinite(maxLimit)
            ? Math.min(delta, maxLimit)
            : delta;
          if (initialQty <= 0) return prevItems;
          return [
            ...prevItems,
            {
              productId: pid,
              name,
              unit,
              price,
              qty: initialQty,
            },
          ];
        }

        return prevItems.map((item, idx) => {
          if (idx !== existingIndex) return item;
          const nextQty = Number.isFinite(maxLimit)
            ? Math.min(item.qty + delta, maxLimit)
            : item.qty + delta;
          return {
            ...item,
            name: name || item.name,
            unit: unit || item.unit,
            price,
            qty: nextQty,
          };
        });
      });

      return true;
    },
    [activeVillageId, getItemQty, resolveCatalogProduct, updateVillageItems]
  );

  const incrementItem = useCallback(
    (productOrId) => {
      if (!activeVillageId || !productOrId) return false;

      if (typeof productOrId === 'object') {
        return addItem(productOrId, 1);
      }

      const pid = String(productOrId).trim();
      if (!pid) return false;

      const catalogProduct = resolveCatalogProduct(pid);
      if (
        catalogProduct &&
        resolveStockStatus(catalogProduct.stock_status) === 'habis'
      ) {
        return false;
      }

      const maxLimit = catalogProduct
        ? getMaxOrderableQty(catalogProduct)
        : Infinity;
      if (maxLimit <= 0) return false;

      const currentQty = getItemQty(pid);
      if (Number.isFinite(maxLimit) && currentQty >= maxLimit) {
        return false;
      }

      updateVillageItems((prevItems) =>
        prevItems.map((item) => {
          if (item.productId !== pid) return item;
          const nextQty = Number.isFinite(maxLimit)
            ? Math.min(item.qty + 1, maxLimit)
            : item.qty + 1;
          return { ...item, qty: nextQty };
        })
      );
      return true;
    },
    [activeVillageId, addItem, getItemQty, resolveCatalogProduct, updateVillageItems]
  );

  const decrementItem = useCallback(
    (productOrId) => {
      if (!activeVillageId || !productOrId) return;
      const pid =
        typeof productOrId === 'object'
          ? String(productOrId.id ?? productOrId.productId ?? '').trim()
          : String(productOrId).trim();
      if (!pid) return;

      updateVillageItems((prevItems) =>
        prevItems
          .map((item) =>
            item.productId === pid ? { ...item, qty: item.qty - 1 } : item
          )
          .filter((item) => item.qty > 0)
      );
    },
    [activeVillageId, updateVillageItems]
  );

  const setItemQty = useCallback(
    (productId, nextQty) => {
      if (!activeVillageId) return;
      const pid = String(productId ?? '').trim();
      if (!pid) return;

      const catalogProduct = resolveCatalogProduct(pid);
      const maxLimit = catalogProduct
        ? getMaxOrderableQty(catalogProduct)
        : Infinity;

      const parsedQty = Math.floor(Number(nextQty ?? 0));
      const clampedQty = Number.isFinite(maxLimit)
        ? Math.min(parsedQty, maxLimit)
        : parsedQty;

      updateVillageItems((prevItems) => {
        if (!Number.isFinite(clampedQty) || clampedQty <= 0) {
          return prevItems.filter((item) => item.productId !== pid);
        }
        return prevItems.map((item) =>
          item.productId === pid ? { ...item, qty: clampedQty } : item
        );
      });
    },
    [activeVillageId, resolveCatalogProduct, updateVillageItems]
  );

  const removeItem = useCallback(
    (productId) => {
      if (!activeVillageId) return;
      const pid = String(productId ?? '').trim();
      if (!pid) return;

      updateVillageItems((prevItems) =>
        prevItems.filter((item) => item.productId !== pid)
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

