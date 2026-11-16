import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Clock,
  Minus,
  PauseCircle,
  Play,
  Plus,
  ScanBarcode,
  Search,
  ShoppingCart,
  Star,
  Trash2,
  User,
  Wallet,
} from 'lucide-react';
import {
  Badge,
  Button,
  DateText,
  EmptyState,
  Input,
  Money,
  Num,
  Select,
  Sheet,
  Skeleton,
} from '../components/ui';
import {
  createPosOrder,
  getActiveCashShift,
  getAdminOrders,
  getAdminProducts,
  getAdminVillageSettings,
} from '../lib/api';
import { formatDigitsInput, parseFormattedInt } from '../lib/format';
import { computeDeliveryFee, getAvailableStockLimit } from '../lib/inventory';
import { useAuth } from './AuthContext';
import { BarcodeScannerModal } from './BarcodeScannerModal';
import { CashShiftSheet } from './CashShiftSheet';
import { PosReceiptModal } from './PosReceiptModal';
import {
  buildQuickCashSuggestions,
  computeCashChange,
  computePosCartSummary,
  computePosLineTotals,
  loadHeldPosOrders,
  removeHeldPosOrder,
  saveHeldPosOrder,
} from './posUtils';

function canAutoFocusSearch() {
  if (typeof window === 'undefined') return false;
  if (typeof window.matchMedia !== 'function') return true;
  return (
    window.matchMedia('(min-width: 1024px)').matches &&
    window.matchMedia('(pointer: fine)').matches
  );
}

export function AdminPosPage({
  initialProducts = null,
  initialVillage = null,
  initialShift = undefined,
  initialCartItems = null,
  initialCartSheetOpen = false,
  defaultVillageId = '',
}) {
  let auth = null;
  try {
    // eslint-disable-next-line react-hooks/rules-of-hooks
    auth = useAuth();
  } catch {
    // fallback when rendered outside AuthProvider in unit tests
  }

  const user = auth?.user || null;
  const isDemo = auth?.session?.is_demo ? true : undefined;
  const villageId =
    defaultVillageId ||
    auth?.activeVillageId ||
    auth?.admin?.village_id ||
    auth?.activeVillage?.id ||
    initialVillage?.id ||
    '';
  const searchInputRef = useRef(null);

  const POS_PAGE_STEP = 24;

  const [products, setProducts] = useState(() => initialProducts || []);
  const [village, setVillage] = useState(() => initialVillage || auth?.activeVillage || null);
  const [activeShift, setActiveShift] = useState(() =>
    initialShift === undefined ? null : initialShift
  );
  const [shiftOrders, setShiftOrders] = useState([]);
  const [loading, setLoading] = useState(() => initialProducts === null);
  const [loadError, setLoadError] = useState('');

  const [searchQuery, setSearchQuery] = useState('');
  const [catalogFilter, setCatalogFilter] = useState('all'); // 'all' | 'featured'
  const [selectedCategoryId, setSelectedCategoryId] = useState('all');
  const [hideOutOfStock, setHideOutOfStock] = useState(true);
  const [visibleCount, setVisibleCount] = useState(POS_PAGE_STEP);
  const [scannerOpen, setScannerOpen] = useState(false);

  const [cartItems, setCartItems] = useState(() =>
    Array.isArray(initialCartItems) ? initialCartItems : []
  );
  const [orderDiscountInput, setOrderDiscountInput] = useState('');
  const [deliveryMethod, setDeliveryMethod] = useState('Ambil di Koperasi');
  const [deliveryFeeInput, setDeliveryFeeInput] = useState('0');
  const [showCustomerBox, setShowCustomerBox] = useState(false);
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerAddress, setCustomerAddress] = useState('');
  const [orderNote, setOrderNote] = useState('');

  const [paymentMethod, setPaymentMethod] = useState('Tunai');
  const [cashTenderedInput, setCashTenderedInput] = useState('');

  const [heldState, setHeldState] = useState(() => ({
    villageId,
    list: loadHeldPosOrders(villageId),
  }));
  const heldOrders =
    heldState.villageId === villageId ? heldState.list : loadHeldPosOrders(villageId);
  const [holdSheetOpen, setHoldSheetOpen] = useState(false);
  const [shiftSheetOpen, setShiftSheetOpen] = useState(false);
  const [cartSheetOpen, setCartSheetOpen] = useState(() => Boolean(initialCartSheetOpen));
  const [receiptOrder, setReceiptOrder] = useState(null);

  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState(null); // { type: 'ok' | 'error', text }

  const showToast = useCallback((type, text) => {
    setFeedback({ type, text });
  }, []);

  const loadData = useCallback(async () => {
    if (!villageId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setLoadError('');
    try {
      const apiOpts = isDemo !== undefined ? { isDemo } : {};
      const [prodData, villageData, shiftData] = await Promise.all([
        initialProducts !== null
          ? Promise.resolve(initialProducts)
          : getAdminProducts(villageId, apiOpts),
        initialVillage !== null
          ? Promise.resolve(initialVillage)
          : getAdminVillageSettings(villageId, apiOpts),
        initialShift !== undefined
          ? Promise.resolve(initialShift)
          : getActiveCashShift(villageId, apiOpts),
      ]);

      setProducts(prodData || []);
      if (villageData) setVillage(villageData);
      setActiveShift(shiftData || null);

      if (shiftData?.id) {
        const ordRes = await getAdminOrders(
          {
            villageId,
            status: 'all',
            page: 1,
            pageSize: 100,
          },
          apiOpts
        );
        setShiftOrders(ordRes?.orders || []);
      } else {
        setShiftOrders([]);
      }
    } catch (err) {
      setLoadError(err?.message || 'Gagal memuat data POS.');
    } finally {
      setLoading(false);
    }
  }, [villageId, isDemo, initialProducts, initialVillage, initialShift]);

  useEffect(() => {
    if (
      initialProducts !== null &&
      (initialVillage !== null || !villageId) &&
      initialShift !== undefined
    ) {
      return undefined;
    }
    let cancelled = false;
    Promise.resolve().then(() => {
      if (!cancelled) {
        return loadData();
      }
      return null;
    });
    return () => {
      cancelled = true;
    };
  }, [villageId, initialProducts, initialVillage, initialShift, loadData]);

  useEffect(() => {
    if (!loading && canAutoFocusSearch() && searchInputRef.current) {
      searchInputRef.current.focus();
    }
  }, [loading]);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return undefined;
    }
    const mq = window.matchMedia('(min-width: 1024px)');
    const handleChange = (e) => {
      if (e.matches) {
        setCartSheetOpen(false);
      }
    };
    mq.addEventListener?.('change', handleChange);
    return () => mq.removeEventListener?.('change', handleChange);
  }, []);

  const featuredProducts = useMemo(
    () => products.filter((p) => Boolean(p.is_featured)),
    [products]
  );

  const outOfStockCount = useMemo(
    () => products.filter((p) => getAvailableStockLimit(p) <= 0).length,
    [products]
  );

  const categoryOptions = useMemo(() => {
    const map = new Map();
    for (const p of products) {
      const catId = p.category_id ? String(p.category_id) : '';
      const catName = p.category_name ? String(p.category_name).trim() : '';
      if (catId && catName && !map.has(catId)) {
        map.set(catId, { id: catId, name: catName });
      }
    }
    return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name, 'id'));
  }, [products]);

  const hasActiveSearch = Boolean(searchQuery.trim());
  const isDefaultBrowse =
    !hasActiveSearch && catalogFilter === 'all' && selectedCategoryId === 'all';

  const visibleFeaturedProducts = useMemo(() => {
    if (!isDefaultBrowse) return [];
    return featuredProducts.filter((p) => !hideOutOfStock || getAvailableStockLimit(p) > 0);
  }, [isDefaultBrowse, featuredProducts, hideOutOfStock]);

  const searchedProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return products;
    return products.filter(
      (p) =>
        String(p.name || '').toLowerCase().includes(q) ||
        String(p.barcode || '').toLowerCase().includes(q) ||
        String(p.category_name || '').toLowerCase().includes(q)
    );
  }, [products, searchQuery]);

  const filteredProducts = useMemo(() => {
    let list = hasActiveSearch
      ? searchedProducts
      : catalogFilter === 'featured'
        ? featuredProducts
        : products;

    if (selectedCategoryId !== 'all') {
      list = list.filter((p) => String(p.category_id || '') === selectedCategoryId);
    }

    if (!hasActiveSearch && hideOutOfStock) {
      list = list.filter((p) => getAvailableStockLimit(p) > 0);
    }

    if (isDefaultBrowse && visibleFeaturedProducts.length > 0) {
      const featIds = new Set(visibleFeaturedProducts.map((p) => p.id));
      list = list.filter((p) => !featIds.has(p.id));
    }

    return list;
  }, [
    hasActiveSearch,
    searchedProducts,
    catalogFilter,
    featuredProducts,
    products,
    selectedCategoryId,
    hideOutOfStock,
    isDefaultBrowse,
    visibleFeaturedProducts,
  ]);

  const visibleMainProducts = useMemo(
    () => filteredProducts.slice(0, visibleCount),
    [filteredProducts, visibleCount]
  );

  const remainingMainCount = Math.max(0, filteredProducts.length - visibleMainProducts.length);

  const orderDiscount = parseFormattedInt(orderDiscountInput) ?? 0;
  const parsedDeliveryFee =
    deliveryMethod === 'Diantar' ? parseFormattedInt(deliveryFeeInput) ?? 0 : 0;

  const summary = useMemo(
    () =>
      computePosCartSummary({
        items: cartItems,
        orderDiscount,
        deliveryFee: parsedDeliveryFee,
      }),
    [cartItems, orderDiscount, parsedDeliveryFee]
  );

  const cashCalc = useMemo(() => {
    const parsedCash =
      paymentMethod === 'Tunai' ? parseFormattedInt(cashTenderedInput) : null;
    return computeCashChange({
      total: summary.total,
      cashTendered: parsedCash,
      paymentMethod,
    });
  }, [summary.total, cashTenderedInput, paymentMethod]);

  const quickCashValues = useMemo(
    () => buildQuickCashSuggestions(summary.total),
    [summary.total]
  );

  const handleAddToCart = useCallback(
    (product, addQty = 1) => {
      if (!product) return;
      const limit = getAvailableStockLimit(product);
      if (limit <= 0) {
        showToast('error', `Stok "${product.name}" habis.`);
        return;
      }

      const existing = cartItems.find((it) => it.product_id === product.id);
      const currentQty = existing ? existing.qty : 0;
      const desiredQty = currentQty + Math.max(1, addQty);
      if (limit !== Infinity && desiredQty > limit) {
        showToast(
          'error',
          `Stok "${product.name}" tersisa ${limit} ${product.unit || 'pcs'}.`
        );
        return;
      }

      showToast('ok', `${product.name} ditambahkan.`);
      setCartItems((prev) => {
        const idx = prev.findIndex((it) => it.product_id === product.id);
        if (idx >= 0) {
          return prev.map((it, i) =>
            i === idx ? { ...it, qty: it.qty + Math.max(1, addQty) } : it
          );
        }
        return [
          ...prev,
          {
            product_id: product.id,
            name: product.name,
            price: Number(product.price || 0),
            unit: product.unit || 'pcs',
            qty: Math.max(1, addQty),
            discount_amount: 0,
            stock_status: product.stock_status,
            track_stock: product.track_stock,
            stock_qty: product.stock_qty,
          },
        ];
      });
    },
    [cartItems, showToast]
  );

  const handleSearchKeyDown = (e) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    const q = searchQuery.trim().toLowerCase();
    if (!q) return;

    const exactBarcode = products.find(
      (p) => p.barcode && String(p.barcode).trim().toLowerCase() === q
    );
    const exactName = products.find(
      (p) => String(p.name || '').trim().toLowerCase() === q
    );
    const matched =
      exactBarcode || exactName || (searchedProducts.length === 1 ? searchedProducts[0] : null);

    if (matched) {
      handleAddToCart(matched, 1);
      setSearchQuery('');
      setVisibleCount(POS_PAGE_STEP);
      searchInputRef.current?.focus();
    } else if (searchedProducts.length === 0) {
      showToast('error', `Produk "${searchQuery.trim()}" tidak ditemukan.`);
    }
  };

  const handleScannerMatch = (matchedProduct) => {
    handleAddToCart(matchedProduct, 1);
    setScannerOpen(false);
    setSearchQuery('');
    setTimeout(() => {
      if (canAutoFocusSearch()) {
        searchInputRef.current?.focus();
      }
    }, 50);
  };

  const handleUpdateQty = (productId, delta) => {
    const product = products.find((p) => p.id === productId);
    const limit = product ? getAvailableStockLimit(product) : Infinity;

    setCartItems((prev) =>
      prev.flatMap((it) => {
        if (it.product_id !== productId) return [it];
        const nextQty = it.qty + delta;
        if (nextQty <= 0) return [];
        if (limit !== Infinity && nextQty > limit) {
          showToast(
            'error',
            `Stok "${it.name}" tersisa ${limit} ${it.unit || 'pcs'}.`
          );
          return [it];
        }
        const gross = nextQty * it.price;
        return [
          {
            ...it,
            qty: nextQty,
            discount_amount: Math.min(it.discount_amount || 0, gross),
          },
        ];
      })
    );
  };

  const handleUpdateItemDiscount = (productId, rawValue) => {
    const parsed = parseFormattedInt(rawValue) ?? 0;
    setCartItems((prev) =>
      prev.map((it) => {
        if (it.product_id !== productId) return it;
        const gross = it.qty * it.price;
        return {
          ...it,
          discount_amount: Math.min(gross, Math.max(0, parsed)),
        };
      })
    );
  };

  const handleRemoveItem = (productId) => {
    setCartItems((prev) => prev.filter((it) => it.product_id !== productId));
  };

  const handleDeliveryToggle = (nextMethod) => {
    setDeliveryMethod(nextMethod);
    if (nextMethod === 'Diantar' && village) {
      const fee = computeDeliveryFee({
        itemsTotal: Math.max(0, summary.subtotal - summary.discountTotal),
        deliveryMethod: 'Diantar',
        village,
      });
      setDeliveryFeeInput(formatDigitsInput(fee));
    } else if (nextMethod !== 'Diantar') {
      setDeliveryFeeInput('0');
    }
  };

  const resetCartForm = () => {
    setCartItems([]);
    setOrderDiscountInput('');
    setDeliveryMethod('Ambil di Koperasi');
    setDeliveryFeeInput('0');
    setCustomerName('');
    setCustomerPhone('');
    setCustomerAddress('');
    setOrderNote('');
    setCashTenderedInput('');
    setShowCustomerBox(false);
    setCartSheetOpen(false);
  };

  const handleHoldCart = () => {
    if (cartItems.length === 0) return;
    const label = customerName.trim() || `${cartItems.length} item`;
    const nextHeld = saveHeldPosOrder(villageId, {
      label,
      items: cartItems,
      orderDiscount,
      deliveryFee: parsedDeliveryFee,
      customerName,
      customerPhone,
      customerAddress,
      deliveryMethod,
      paymentMethod,
      note: orderNote,
    });
    setHeldState({ villageId, list: nextHeld });
    resetCartForm();
    showToast('ok', 'Keranjang ditahan sementara.');
    if (canAutoFocusSearch()) {
      searchInputRef.current?.focus();
    }
  };

  const handleRestoreHold = (held) => {
    setCartItems(held.items || []);
    setOrderDiscountInput(held.orderDiscount ? formatDigitsInput(held.orderDiscount) : '');
    setDeliveryMethod(held.deliveryMethod || 'Ambil di Koperasi');
    setDeliveryFeeInput(held.deliveryFee ? formatDigitsInput(held.deliveryFee) : '0');
    setCustomerName(held.customerName || '');
    setCustomerPhone(held.customerPhone || '');
    setCustomerAddress(held.customerAddress || '');
    setOrderNote(held.note || '');
    setPaymentMethod(held.paymentMethod || 'Tunai');
    setCashTenderedInput('');
    setShowCustomerBox(
      Boolean(held.customerName || held.customerPhone || held.deliveryMethod === 'Diantar')
    );

    const nextHeld = removeHeldPosOrder(villageId, held.id);
    setHeldState({ villageId, list: nextHeld });
    setHoldSheetOpen(false);
    showToast('ok', 'Keranjang ditahan dimuat kembali.');
  };

  const handleDeleteHold = (holdId) => {
    setHeldState({ villageId, list: removeHeldPosOrder(villageId, holdId) });
  };

  const handleCheckout = async (e) => {
    e?.preventDefault();
    if (cartItems.length === 0 || submitting) return;

    if (paymentMethod === 'Tunai' && !cashCalc.valid) {
      showToast('error', 'Nominal uang tunai masih kurang dari total.');
      return;
    }

    setSubmitting(true);
    setFeedback(null);
    try {
      const created = await createPosOrder(
        {
          villageId,
          items: cartItems.map((it) => ({
            product_id: it.product_id,
            qty: it.qty,
            discount_amount: it.discount_amount || 0,
          })),
          discountAmount: summary.orderDiscount,
          deliveryFee: summary.deliveryFee,
          customer: {
            name: customerName.trim() || 'Pelanggan Umum',
            phone: customerPhone.trim(),
            address: customerAddress.trim(),
            delivery_method: deliveryMethod,
          },
          paymentMethod,
          cashTendered: paymentMethod === 'Tunai' ? cashCalc.tendered : null,
          status: 'completed',
          note: orderNote.trim(),
        },
        { actorUserId: user?.id, ...(isDemo !== undefined ? { isDemo } : {}) }
      );

      setProducts((prev) =>
        prev.map((prod) => {
          const orderedQty = cartItems
            .filter((it) => it.product_id === prod.id)
            .reduce((s, it) => s + it.qty, 0);
          if (!orderedQty || !prod.track_stock || prod.stock_status === 'pre-order') {
            return prod;
          }
          const nextStock = Math.max(0, Number(prod.stock_qty ?? 0) - orderedQty);
          return {
            ...prod,
            stock_qty: nextStock,
            stock_status: nextStock === 0 ? 'habis' : 'ready',
          };
        })
      );

      if (activeShift?.id) {
        setShiftOrders((prev) => [created, ...prev]);
      }

      setReceiptOrder(created);
      resetCartForm();
      showToast('ok', `Transaksi ${created.order_number} berhasil.`);
    } catch (err) {
      showToast('error', err?.message || 'Gagal memproses transaksi POS.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleShiftChange = async (nextShift) => {
    setActiveShift(nextShift);
    if (nextShift?.id && villageId) {
      try {
        const res = await getAdminOrders(
          {
            villageId,
            status: 'all',
            page: 1,
            pageSize: 100,
          },
          isDemo !== undefined ? { isDemo } : {}
        );
        setShiftOrders(res?.orders || []);
      } catch {
        setShiftOrders([]);
      }
    } else {
      setShiftOrders([]);
    }
  };

  const renderProductTile = (product, keyPrefix = 'item') => {
    const limit = getAvailableStockLimit(product);
    const disabled = limit <= 0;
    return (
      <button
        key={`${keyPrefix}-${product.id}`}
        type="button"
        disabled={disabled}
        onClick={() => handleAddToCart(product, 1)}
        className={`flex min-h-24 min-w-0 flex-col justify-between overflow-hidden rounded-xl border p-3 text-left transition-colors ${
          disabled
            ? 'cursor-not-allowed border-border bg-surface-3/60 opacity-60'
            : 'cursor-pointer border-border bg-surface hover:border-primary-700 hover:bg-primary-50/40'
        }`}
      >
        <div className="min-w-0 space-y-1">
          <div className="line-clamp-2 text-sm font-semibold text-text">
            {product.name}
          </div>
          {product.barcode && (
            <div className="truncate font-mono text-[11px] text-text-3">
              {product.barcode}
            </div>
          )}
        </div>

        <div className="mt-2 flex min-w-0 flex-wrap items-end justify-between gap-1">
          <div className="min-w-0">
            <Money
              value={product.price}
              className="text-sm font-bold text-primary-700"
            />
            <span className="ml-1 text-[11px] text-text-3">
              /{product.unit || 'pcs'}
            </span>
          </div>

          {product.stock_status === 'habis' ? (
            <Badge variant="mute">Habis</Badge>
          ) : product.stock_status === 'pre-order' ? (
            <Badge variant="warn">Pre-Order</Badge>
          ) : product.track_stock ? (
            <Badge
              variant={
                Number(product.stock_qty) <= Number(product.min_stock || 0)
                  ? 'warn'
                  : 'ok'
              }
            >
              <Num value={product.stock_qty} />
            </Badge>
          ) : (
            <Badge variant="ok">Tersedia</Badge>
          )}
        </div>
      </button>
    );
  };

  const renderCartBody = (idPrefix = 'desktop', inSheet = false) => (
    <>
      {inSheet && feedback?.type === 'error' && (
        <div
          role="alert"
          className="mb-3 rounded-lg border border-primary-100 bg-primary-50 px-3 py-2 text-xs font-medium text-primary-700"
        >
          {feedback.text}
        </div>
      )}

      {cartItems.length === 0 ? (
        <div className="py-6 text-center text-sm text-text-2">
          Keranjang POS kosong.
        </div>
      ) : (
        <form onSubmit={handleCheckout} className="space-y-4">
          <ul className="space-y-3 lg:max-h-80 lg:overflow-y-auto lg:pr-1">
            {cartItems.map((item) => {
              const line = computePosLineTotals(item);
              const itemDiscId = `${idPrefix}-item-disc-${item.product_id}`;
              return (
                <li
                  key={item.product_id}
                  className="rounded-lg border border-border bg-surface p-2.5 space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="truncate text-sm font-semibold text-text">
                        {item.name}
                      </div>
                      <div className="text-xs text-text-2">
                        <Money value={item.price} /> / {item.unit}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRemoveItem(item.product_id)}
                      aria-label={`Hapus ${item.name}`}
                      className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg text-text-3 hover:bg-primary-50 hover:text-primary-700 cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="inline-flex items-center rounded-lg border border-border">
                      <button
                        type="button"
                        onClick={() => handleUpdateQty(item.product_id, -1)}
                        aria-label={`Kurangi ${item.name}`}
                        className="inline-flex min-h-11 min-w-11 items-center justify-center text-text hover:bg-surface-3 cursor-pointer"
                      >
                        <Minus className="h-4 w-4" />
                      </button>
                      <Num
                        value={item.qty}
                        className="min-w-9 text-center text-sm font-bold text-text"
                      />
                      <button
                        type="button"
                        onClick={() => handleUpdateQty(item.product_id, 1)}
                        aria-label={`Tambah ${item.name}`}
                        className="inline-flex min-h-11 min-w-11 items-center justify-center text-text hover:bg-surface-3 cursor-pointer"
                      >
                        <Plus className="h-4 w-4" />
                      </button>
                    </div>

                    <Money
                      value={line.line_total}
                      className="text-sm font-bold text-text"
                    />
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <label htmlFor={itemDiscId} className="text-xs text-text-2">
                      Diskon Item (Rp)
                    </label>
                    <input
                      id={itemDiscId}
                      type="text"
                      inputMode="numeric"
                      value={
                        item.discount_amount > 0
                          ? formatDigitsInput(item.discount_amount)
                          : ''
                      }
                      onChange={(e) =>
                        handleUpdateItemDiscount(item.product_id, e.target.value)
                      }
                      placeholder="0"
                      className="min-h-11 w-28 rounded-lg border border-border bg-surface px-2.5 text-right text-xs tabular-nums text-text focus:border-primary-700 focus:outline-none"
                    />
                  </div>
                </li>
              );
            })}
          </ul>

          <div className="space-y-2 border-t border-border pt-3">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor={`${idPrefix}-pos-order-discount`}
                className="text-xs text-text-2"
              >
                Diskon Nota (Rp)
              </label>
              <input
                id={`${idPrefix}-pos-order-discount`}
                type="text"
                inputMode="numeric"
                value={orderDiscountInput}
                onChange={(e) => setOrderDiscountInput(formatDigitsInput(e.target.value))}
                placeholder="0"
                className="min-h-11 w-32 rounded-lg border border-border bg-surface px-2.5 text-right text-sm tabular-nums text-text focus:border-primary-700 focus:outline-none"
              />
            </div>

            <button
              type="button"
              onClick={() => setShowCustomerBox((v) => !v)}
              className="inline-flex min-h-11 items-center gap-1.5 text-xs font-semibold text-primary-700 hover:underline cursor-pointer"
            >
              <User className="h-3.5 w-3.5" />
              <span>
                {showCustomerBox
                  ? 'Tutup Pelanggan & Pengiriman'
                  : 'Pelanggan / Pengiriman (Opsional)'}
              </span>
            </button>

            {showCustomerBox && (
              <div className="space-y-2.5 rounded-lg border border-border bg-surface-3/40 p-3">
                <Input
                  id={`${idPrefix}-pos-customer-name`}
                  label="Nama Pelanggan"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="Pelanggan Umum"
                />
                <Input
                  id={`${idPrefix}-pos-customer-phone`}
                  label="No. WhatsApp (Struk)"
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  placeholder="08xxxxxxxxxx"
                />
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => handleDeliveryToggle('Ambil di Koperasi')}
                    className={`min-h-11 rounded-lg border px-2 text-xs font-semibold cursor-pointer ${
                      deliveryMethod === 'Ambil di Koperasi'
                        ? 'border-primary-700 bg-primary-50 text-primary-700'
                        : 'border-border bg-surface text-text-2'
                    }`}
                  >
                    Ambil di Koperasi
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeliveryToggle('Diantar')}
                    className={`min-h-11 rounded-lg border px-2 text-xs font-semibold cursor-pointer ${
                      deliveryMethod === 'Diantar'
                        ? 'border-primary-700 bg-primary-50 text-primary-700'
                        : 'border-border bg-surface text-text-2'
                    }`}
                  >
                    Diantar
                  </button>
                </div>

                {deliveryMethod === 'Diantar' && (
                  <>
                    <Input
                      id={`${idPrefix}-pos-customer-address`}
                      label="Alamat Pengiriman"
                      value={customerAddress}
                      onChange={(e) => setCustomerAddress(e.target.value)}
                      placeholder="Alamat lengkap"
                    />
                    <Input
                      id={`${idPrefix}-pos-delivery-fee`}
                      label="Ongkir (Rp)"
                      prefix="Rp"
                      inputMode="numeric"
                      value={deliveryFeeInput}
                      onChange={(e) => setDeliveryFeeInput(formatDigitsInput(e.target.value))}
                    />
                  </>
                )}

                <Input
                  id={`${idPrefix}-pos-order-note`}
                  label="Catatan"
                  value={orderNote}
                  onChange={(e) => setOrderNote(e.target.value)}
                  placeholder="Catatan transaksi"
                />
              </div>
            )}
          </div>

          <div className="space-y-1.5 border-t border-border pt-3 text-sm">
            <div className="flex items-center justify-between text-text-2">
              <span>Subtotal</span>
              <Money value={summary.subtotal} />
            </div>
            {summary.discountTotal > 0 && (
              <div className="flex items-center justify-between text-text-2">
                <span>Total Diskon</span>
                <span>
                  -<Money value={summary.discountTotal} />
                </span>
              </div>
            )}
            {summary.deliveryFee > 0 && (
              <div className="flex items-center justify-between text-text-2">
                <span>Ongkir</span>
                <Money value={summary.deliveryFee} />
              </div>
            )}
            <div className="flex items-center justify-between border-t border-border pt-2 text-base font-bold text-text">
              <span>Total Bayar</span>
              <Money value={summary.total} className="text-primary-700" />
            </div>
          </div>

          <div className="space-y-3 border-t border-border pt-3">
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setPaymentMethod('Tunai')}
                className={`min-h-11 rounded-lg border px-3 text-xs font-semibold cursor-pointer ${
                  paymentMethod === 'Tunai'
                    ? 'border-primary-700 bg-primary-50 text-primary-700'
                    : 'border-border bg-surface text-text-2 hover:text-text'
                }`}
              >
                Tunai
              </button>
              <button
                type="button"
                onClick={() => setPaymentMethod('Transfer / QRIS')}
                className={`min-h-11 rounded-lg border px-3 text-xs font-semibold cursor-pointer ${
                  paymentMethod === 'Transfer / QRIS'
                    ? 'border-primary-700 bg-primary-50 text-primary-700'
                    : 'border-border bg-surface text-text-2 hover:text-text'
                }`}
              >
                Transfer / QRIS
              </button>
            </div>

            {paymentMethod === 'Tunai' && (
              <div className="space-y-2.5">
                <Input
                  id={`${idPrefix}-pos-cash-tendered`}
                  label="Uang Diterima (Rp)"
                  prefix="Rp"
                  inputMode="numeric"
                  value={cashTenderedInput}
                  onChange={(e) => setCashTenderedInput(formatDigitsInput(e.target.value))}
                  placeholder="0"
                />

                <div className="flex flex-wrap gap-1.5">
                  {quickCashValues.map((amount) => (
                    <button
                      key={amount}
                      type="button"
                      onClick={() => setCashTenderedInput(formatDigitsInput(amount))}
                      className="min-h-11 rounded-lg border border-border bg-surface-3 px-2.5 text-xs font-semibold text-text hover:border-primary-700 hover:bg-primary-50 cursor-pointer"
                    >
                      {amount === summary.total ? (
                        <span>Uang Pas</span>
                      ) : (
                        <Money value={amount} />
                      )}
                    </button>
                  ))}
                </div>

                <div className="flex items-center justify-between rounded-lg border border-border bg-surface-3/50 px-3 py-2 text-sm">
                  <span className="text-text-2">
                    {cashCalc.valid ? 'Kembalian' : 'Kurang Bayar'}
                  </span>
                  <Money
                    value={cashCalc.valid ? cashCalc.change : cashCalc.shortfall}
                    className={`font-bold ${
                      cashCalc.valid ? 'text-ok-700' : 'text-primary-700'
                    }`}
                  />
                </div>
              </div>
            )}
          </div>

          <div className="grid grid-cols-3 gap-2 pt-1">
            <Button
              type="button"
              variant="secondary"
              onClick={handleHoldCart}
              className="min-h-11 gap-1 text-xs"
            >
              <PauseCircle className="h-4 w-4" />
              <span>Tahan</span>
            </Button>
            <Button
              type="submit"
              disabled={submitting || (paymentMethod === 'Tunai' && !cashCalc.valid)}
              className="col-span-2 min-h-11 text-sm font-bold"
            >
              {submitting ? 'Memproses...' : 'Bayar & Selesai'}
            </Button>
          </div>
        </form>
      )}
    </>
  );

  return (
    <div className={`space-y-4 ${cartItems.length > 0 ? 'pb-24 lg:pb-0' : ''}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-xl font-bold text-text">Kasir (POS)</h1>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="secondary"
            onClick={() => setHoldSheetOpen(true)}
            className="min-h-11 gap-1.5 text-xs"
          >
            <PauseCircle className="h-4 w-4" />
            <span>
              Ditahan (<Num value={heldOrders.length} />)
            </span>
          </Button>

          <Button
            type="button"
            variant="secondary"
            onClick={() => setShiftSheetOpen(true)}
            className="min-h-11 gap-2 text-xs"
          >
            <Wallet className="h-4 w-4 text-primary-700" />
            <span>Shift Kasir</span>
            <Badge variant={activeShift ? 'ok' : 'mute'}>
              {activeShift ? 'Aktif' : 'Nonaktif'}
            </Badge>
          </Button>
        </div>
      </div>

      {feedback && (
        <div
          role={feedback.type === 'error' ? 'alert' : 'status'}
          className={`rounded-lg border px-3 py-2 text-xs font-medium ${
            feedback.type === 'error'
              ? 'border-primary-100 bg-primary-50 text-primary-700'
              : 'border-border bg-ok-50 text-ok-700'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {loadError ? (
        <div className="rounded-xl border border-primary-100 bg-primary-50 p-4 text-sm text-primary-700">
          {loadError}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:items-start">
          {/* Panel Produk & Barcode */}
          <section className="space-y-3 lg:col-span-7">
            <div className="rounded-xl border border-border bg-surface p-3 space-y-3">
              <div className="flex items-stretch gap-2">
                <div className="relative min-w-0 flex-1">
                  <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-text-3" />
                  <input
                    ref={searchInputRef}
                    type="search"
                    value={searchQuery}
                    onChange={(e) => {
                      setSearchQuery(e.target.value);
                      setVisibleCount(POS_PAGE_STEP);
                    }}
                    onKeyDown={handleSearchKeyDown}
                    aria-label="Cari produk atau scan barcode"
                    placeholder="Cari produk atau scan barcode (Enter)..."
                    className="min-h-11 w-full rounded-lg border border-border bg-surface pr-3 pl-9 text-sm text-text placeholder:text-text-3 focus:border-primary-700 focus:outline-none"
                  />
                </div>
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => setScannerOpen(true)}
                  aria-label="Scan barcode dengan kamera"
                  className="min-h-11 min-w-11 gap-1.5 px-3 shrink-0"
                >
                  <ScanBarcode className="h-4 w-4" />
                  <span className="hidden sm:inline">Scan</span>
                </Button>
              </div>

              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                  <button
                    type="button"
                    onClick={() => {
                      setCatalogFilter('all');
                      setSelectedCategoryId('all');
                      setVisibleCount(POS_PAGE_STEP);
                    }}
                    className={`min-h-11 shrink-0 rounded-lg border px-3 text-xs font-semibold cursor-pointer ${
                      catalogFilter === 'all' && selectedCategoryId === 'all'
                        ? 'border-primary-700 bg-primary-50 text-primary-700'
                        : 'border-border bg-surface text-text-2 hover:text-text'
                    }`}
                  >
                    Semua (<Num value={products.length} />)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setCatalogFilter('featured');
                      setSelectedCategoryId('all');
                      setVisibleCount(POS_PAGE_STEP);
                    }}
                    className={`inline-flex min-h-11 shrink-0 items-center gap-1 rounded-lg border px-3 text-xs font-semibold cursor-pointer ${
                      catalogFilter === 'featured'
                        ? 'border-primary-700 bg-primary-50 text-primary-700'
                        : 'border-border bg-surface text-text-2 hover:text-text'
                    }`}
                  >
                    <Star className="h-3.5 w-3.5" />
                    <span>
                      Unggulan (<Num value={featuredProducts.length} />)
                    </span>
                  </button>

                  {outOfStockCount > 0 && (
                    <button
                      type="button"
                      aria-pressed={hideOutOfStock}
                      onClick={() => {
                        setHideOutOfStock((v) => !v);
                        setVisibleCount(POS_PAGE_STEP);
                      }}
                      className={`min-h-11 shrink-0 rounded-lg border px-3 text-xs font-semibold cursor-pointer ${
                        hideOutOfStock
                          ? 'border-primary-700 bg-primary-50 text-primary-700'
                          : 'border-border bg-surface text-text-2 hover:text-text'
                      }`}
                    >
                      Sembunyikan Habis (<Num value={outOfStockCount} />)
                    </button>
                  )}
                </div>

                {categoryOptions.length > 0 && (
                  <Select
                    aria-label="Filter kategori produk"
                    value={selectedCategoryId}
                    onChange={(e) => {
                      const nextCategory = e.target.value;
                      setSelectedCategoryId(nextCategory);
                      if (nextCategory !== 'all') {
                        setCatalogFilter('all');
                      }
                      setVisibleCount(POS_PAGE_STEP);
                    }}
                    options={[
                      { value: 'all', label: 'Semua Kategori' },
                      ...categoryOptions.map((cat) => ({
                        value: cat.id,
                        label: cat.name,
                      })),
                    ]}
                    containerClassName="w-full sm:w-52 sm:shrink-0"
                    className="text-xs font-medium"
                  />
                )}
              </div>
            </div>

            {loading ? (
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                {Array.from({ length: 6 }).map((_, i) => (
                  <Skeleton key={i} className="h-28 w-full rounded-xl" />
                ))}
              </div>
            ) : visibleFeaturedProducts.length === 0 && filteredProducts.length === 0 ? (
              <EmptyState
                message={
                  !hasActiveSearch && hideOutOfStock && outOfStockCount > 0
                    ? 'Semua produk sedang habis.'
                    : 'Produk tidak ditemukan.'
                }
                action={
                  !hasActiveSearch && hideOutOfStock && outOfStockCount > 0 ? (
                    <Button
                      type="button"
                      variant="secondary"
                      onClick={() => setHideOutOfStock(false)}
                    >
                      Tampilkan Habis (<Num value={outOfStockCount} />)
                    </Button>
                  ) : null
                }
              />
            ) : (
              <div className="space-y-4">
                {visibleFeaturedProducts.length > 0 && (
                  <div className="space-y-2">
                    <div className="text-xs font-semibold uppercase tracking-wide text-text-2">
                      Produk Unggulan
                    </div>
                    <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                      {visibleFeaturedProducts.map((product) =>
                        renderProductTile(product, 'feat')
                      )}
                    </div>
                  </div>
                )}

                {visibleMainProducts.length > 0 && (
                  <div className="space-y-2">
                    {visibleFeaturedProducts.length > 0 && (
                      <div className="text-xs font-semibold uppercase tracking-wide text-text-2">
                        Produk Lainnya
                      </div>
                    )}
                    <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                      {visibleMainProducts.map((product) =>
                        renderProductTile(product, 'main')
                      )}
                    </div>
                    {remainingMainCount > 0 && (
                      <div className="pt-1 text-center">
                        <Button
                          type="button"
                          variant="secondary"
                          onClick={() => setVisibleCount((c) => c + POS_PAGE_STEP)}
                          className="min-h-11 w-full sm:w-auto"
                        >
                          Tampilkan lebih banyak (<Num value={remainingMainCount} /> lagi)
                        </Button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </section>

          {/* Panel Keranjang & Pembayaran Desktop */}
          <section className="hidden lg:block rounded-xl border border-border bg-surface p-4 space-y-4 lg:col-span-5 lg:sticky lg:top-4">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <div className="flex items-center gap-2 font-bold text-text">
                <ShoppingCart className="h-4 w-4 text-primary-700" />
                <span>Keranjang POS</span>
              </div>
              <Badge variant="primary">
                <Num value={summary.itemsCount} /> item
              </Badge>
            </div>

            {renderCartBody('desktop', false)}
          </section>
        </div>
      )}

      {/* Hold Order Sheet */}
      <Sheet
        open={holdSheetOpen}
        onClose={() => setHoldSheetOpen(false)}
        title="Transaksi Ditahan"
        dialogOnLg
      >
        {heldOrders.length === 0 ? (
          <EmptyState message="Belum ada transaksi ditahan." />
        ) : (
          <ul className="space-y-2.5">
            {heldOrders.map((held) => {
              const heldSummary = computePosCartSummary({
                items: held.items,
                orderDiscount: held.orderDiscount,
                deliveryFee: held.deliveryFee,
              });
              return (
                <li
                  key={held.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-border bg-surface p-3"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="truncate text-sm font-semibold text-text">
                      {held.label}
                    </div>
                    <div className="flex items-center gap-2 text-xs text-text-2">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3 w-3" />
                        <DateText value={held.saved_at} mode="time" />
                      </span>
                      <span>·</span>
                      <Money value={heldSummary.total} className="font-semibold text-text" />
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <Button
                      type="button"
                      variant="secondary"
                      onClick={() => handleRestoreHold(held)}
                      className="min-h-11 gap-1 text-xs"
                    >
                      <Play className="h-3.5 w-3.5" />
                      <span>Muat</span>
                    </Button>
                    <button
                      type="button"
                      onClick={() => handleDeleteHold(held.id)}
                      aria-label={`Hapus antrean ${held.label}`}
                      className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg border border-border text-text-3 hover:bg-primary-50 hover:text-primary-700 cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Sheet>

      {/* Shift Kasir Sheet */}
      <CashShiftSheet
        open={shiftSheetOpen}
        onClose={() => setShiftSheetOpen(false)}
        villageId={villageId}
        activeShift={activeShift}
        orders={shiftOrders}
        actorUserId={user?.id}
        isDemo={isDemo}
        onShiftChange={handleShiftChange}
      />

      {/* Mobile / Tablet Keranjang Sheet (< lg) */}
      <Sheet
        open={cartSheetOpen}
        onClose={() => setCartSheetOpen(false)}
        title="Keranjang POS"
      >
        <div className="mb-3 flex items-center justify-between border-b border-border pb-2.5">
          <span className="text-xs font-medium text-text-2">Item terpilih</span>
          <Badge variant="primary">
            <Num value={summary.itemsCount} /> item
          </Badge>
        </div>
        {renderCartBody('mobile', true)}
      </Sheet>

      {/* Receipt Modal */}
      <PosReceiptModal
        open={Boolean(receiptOrder)}
        onClose={() => {
          setReceiptOrder(null);
          if (canAutoFocusSearch()) {
            searchInputRef.current?.focus();
          }
        }}
        order={receiptOrder}
        village={village}
      />

      {/* Floating Mobile Bar ke Keranjang */}
      {cartItems.length > 0 && !loading && !loadError && (
        <aside
          aria-label="Ringkasan keranjang POS"
          className="fixed right-0 bottom-14 left-0 z-40 border-t border-border bg-surface p-3 shadow-lg md:bottom-0 lg:hidden"
        >
          <div className="mx-auto flex max-w-6xl items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-xs font-medium text-text-2">
                <Num value={summary.itemsCount} /> item
              </div>
              <Money value={summary.total} className="text-base font-bold text-primary-700" />
            </div>
            <Button
              type="button"
              onClick={() => setCartSheetOpen(true)}
              className="min-h-11 shrink-0 gap-1.5"
            >
              <ShoppingCart className="h-4 w-4" aria-hidden="true" />
              <span>Buka Keranjang</span>
            </Button>
          </div>
        </aside>
      )}

      {/* Camera Barcode Scanner */}
      <BarcodeScannerModal
        open={scannerOpen}
        onClose={() => setScannerOpen(false)}
        onScan={handleScannerMatch}
        products={products}
      />
    </div>
  );
}

export default AdminPosPage;
