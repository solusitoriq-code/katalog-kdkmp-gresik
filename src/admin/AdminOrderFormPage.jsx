import { useState, useEffect, useMemo, useRef } from 'react';
import { useNavigate, useParams, Link } from 'react-router';
import {
  ArrowLeft,
  Plus,
  Minus,
  Trash2,
  Check,
  Search,
  X,
  ScanBarcode,
  CheckCircle2,
  ShoppingBag,
  ChevronUp,
} from 'lucide-react';
import {
  Button,
  Input,
  Select,
  Sheet,
  Money,
  Num,
  Skeleton,
  EmptyState,
} from '../components/ui';
import { ProductImage } from '../components/ProductImage';
import {
  createOrder,
  updateAdminOrder,
  transitionOrderStatus,
  getAdminOrderById,
  getAdminProducts,
  checkAdminPurchaseLimit,
  saveAdminOrderWithLimits,
} from '../lib/api';
import { useAuth } from './AuthContext';
import { BarcodeScannerModal } from './BarcodeScannerModal';
import { normalizeDeliveryOption } from '../features/checkout/checkoutUtils';
import {
  isDeliveryEnabled,
  normalizePaymentMethods,
} from '../lib/villageOptions';
import {
  DEFAULT_ADMIN_DELIVERY_METHOD,
  DEFAULT_ORDER_CUSTOMER_NAME,
  buildOrderCreatedAtFromPurchaseDate,
  computeOrderItemsCount,
  getJakartaDateInputValue,
  resolveOrderCustomerName,
} from './adminOrderUtils';
import {
  getProductPackOption,
  resolveProductSaleUnit,
} from '../lib/inventory';
import { ProductUnitToggle } from '../features/catalog/ProductUnitToggle';
import {
  cartRequiresKk,
  formatPurchaseLimitLabel,
  getLimitedItemsInCart,
  isValidKk,
  isValidNik,
  sanitizeDigitId,
} from '../lib/purchaseLimit';

function mapOrderItemToDraft(it) {
  const factor = Math.max(1, Math.round(Number(it?.conversion_factor ?? 1) || 1));
  const qty = Math.max(1, Number(it?.qty) || 1);
  const entry = {
    product_id: it?.product_id || it?.productId || it?.id || '',
    name: it?.name || it?.product_name || it?.productName || '',
    qty,
    price: Math.max(0, Number(it?.price) || 0),
    unit: it?.unit || 'pcs',
  };
  if (factor > 1) {
    entry.conversion_factor = factor;
    entry.base_qty = Number(it?.base_qty) > 0 ? Number(it.base_qty) : qty * factor;
    if (it?.base_unit) entry.base_unit = it.base_unit;
  }
  return entry;
}

export function AdminOrderFormPage({
  mode = 'create',
  initialOrder = null,
  order: propOrder = null,
  initialProducts = null,
  products: propProducts = null,
  defaultVillageId = '',
  initialSearchOpen = false,
  onSave = null,
  onClose = null,
}) {
  const navigate = useNavigate();
  const params = useParams();

  const effectiveInitialOrder = propOrder || initialOrder;
  const orderId = params?.orderId || effectiveInitialOrder?.id;
  const isEditing = mode === 'edit' || Boolean(orderId);

  let auth = null;
  try {
    // eslint-disable-next-line react-hooks/rules-of-hooks
    auth = useAuth();
  } catch {
    // fallback when rendered outside AuthProvider
  }

  const role = auth?.role || 'village_admin';
  const isSuperAdmin = role === 'super_admin';
  const activeVillageId =
    defaultVillageId ||
    auth?.activeVillageId ||
    auth?.admin?.village_id ||
    auth?.activeVillage?.id ||
    effectiveInitialOrder?.village_id;
  const villageId = activeVillageId;
  const session = auth?.session;
  const isDemo = Boolean(session?.is_demo);

  const [order, setOrder] = useState(effectiveInitialOrder);
  const [loadingOrder, setLoadingOrder] = useState(() => isEditing && !effectiveInitialOrder);
  const [orderError, setOrderError] = useState('');

  const [products, setProducts] = useState(() => propProducts ?? initialProducts ?? []);
  const [loadingProducts, setLoadingProducts] = useState(
    () => propProducts === null && initialProducts === null && Boolean(villageId)
  );

  // Form states
  const activeVillage = auth?.activeVillage || null;
  const villageDeliveryEnabled = isDeliveryEnabled(activeVillage);
  const activePaymentMethods = activeVillage?.payment_methods;
  const initialOrderPaymentMethod = (order || effectiveInitialOrder)?.payment_method;
  const villagePaymentOptions = useMemo(() => {
    const base = Array.isArray(activePaymentMethods)
      ? normalizePaymentMethods(activePaymentMethods)
      : ['Cash', 'COD', 'Tunai', 'Transfer-QRIS'];
    const extras = ['COD', 'Tunai', 'Transfer-QRIS', initialOrderPaymentMethod];
    const seen = new Set(base.map((m) => m.toLowerCase()));
    const combined = [...base];
    for (const extra of extras) {
      const clean = String(extra ?? '').trim();
      if (!clean) continue;
      if (!seen.has(clean.toLowerCase())) {
        seen.add(clean.toLowerCase());
        combined.push(clean);
      }
    }
    return combined;
  }, [activePaymentMethods, initialOrderPaymentMethod]);

  const [customerName, setCustomerName] = useState(() => effectiveInitialOrder?.customer_name || '');
  const [customerPhone, setCustomerPhone] = useState(() => effectiveInitialOrder?.customer_phone || '');
  const [deliveryMethod, setDeliveryMethod] = useState(() =>
    effectiveInitialOrder?.delivery_method
      ? normalizeDeliveryOption(effectiveInitialOrder.delivery_method)
      : DEFAULT_ADMIN_DELIVERY_METHOD
  );
  const [customerAddress, setCustomerAddress] = useState(() => effectiveInitialOrder?.customer_address || '');
  const [paymentMethod, setPaymentMethod] = useState(
    () =>
      effectiveInitialOrder?.payment_method ||
      (Array.isArray(activeVillage?.payment_methods)
        ? normalizePaymentMethods(activeVillage.payment_methods)[0]
        : 'COD')
  );
  const [status, setStatus] = useState(() => effectiveInitialOrder?.status || 'pending');
  const [note, setNote] = useState(() => effectiveInitialOrder?.note || '');
  const [purchaseDate, setPurchaseDate] = useState(() =>
    getJakartaDateInputValue(effectiveInitialOrder?.created_at)
  );
  const [customerNik, setCustomerNik] = useState(() => effectiveInitialOrder?.customer_nik || '');
  const [customerKk, setCustomerKk] = useState(() => effectiveInitialOrder?.customer_kk || '');
  const [allowOverrideKk, setAllowOverrideKk] = useState(false);
  const [limitCheckState, setLimitCheckState] = useState({
    loading: false,
    data: null,
    error: '',
    checkedKey: '',
  });
  const isCompletedOrder = Boolean(isEditing && order?.status === 'completed');
  const isCancelledOrder = Boolean(isEditing && order?.status === 'cancelled');
  const isStockLocked = Boolean(isEditing && (order?.stock_deducted || isCompletedOrder));
  const [items, setItems] = useState(() => {
    if (effectiveInitialOrder?.items && Array.isArray(effectiveInitialOrder.items)) {
      return effectiveInitialOrder.items.map(mapOrderItemToDraft);
    }
    return [];
  });

  // Product picker states
  const [searchQuery, setSearchQuery] = useState('');
  const [isSearchOpen, setIsSearchOpen] = useState(() => Boolean(initialSearchOpen));
  const [isBarcodeModalOpen, setIsBarcodeModalOpen] = useState(false);
  const [isCartSheetOpen, setIsCartSheetOpen] = useState(false);
  const [barcodeFeedback, setBarcodeFeedback] = useState(null);
  const feedbackTimeoutRef = useRef(null);
  const searchContainerRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (searchContainerRef.current && !searchContainerRef.current.contains(e.target)) {
        setIsSearchOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('touchstart', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('touchstart', handleClickOutside);
      if (feedbackTimeoutRef.current) {
        clearTimeout(feedbackTimeoutRef.current);
      }
    };
  }, []);

  // Filtered products based on search query (name, category, barcode, description)
  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return products;
    return products.filter((p) => {
      const nameMatch = p.name?.toLowerCase().includes(q);
      const catMatch = (p.categories?.name || p.category_name || '').toLowerCase().includes(q);
      const barcodeMatch = p.barcode?.toLowerCase().includes(q);
      const descMatch = p.description?.toLowerCase().includes(q);
      return Boolean(nameMatch || catMatch || barcodeMatch || descMatch);
    });
  }, [products, searchQuery]);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  // 1. Fetch Order if in edit mode
  useEffect(() => {
    if (!isEditing || effectiveInitialOrder !== null || !orderId) return;
    let active = true;

    getAdminOrderById(orderId, { isDemo, isSuperAdmin: false, villageId })
      .then((data) => {
        if (!active) return;
        if (!data) {
          setOrderError('Transaksi tidak ditemukan atau Anda tidak memiliki akses.');
          setLoadingOrder(false);
          return;
        }

        if (data.status === 'cancelled') {
          setOrderError('Transaksi dengan status Dibatalkan tidak dapat diedit.');
          setLoadingOrder(false);
          return;
        }

        setOrder(data);
        setCustomerName(data.customer_name || '');
        setCustomerPhone(data.customer_phone || '');
        setDeliveryMethod(
          data.delivery_method
            ? normalizeDeliveryOption(data.delivery_method)
            : DEFAULT_ADMIN_DELIVERY_METHOD
        );
        setCustomerAddress(data.customer_address || '');
        setPaymentMethod(data.payment_method || 'COD');
        setStatus(data.status || 'pending');
        setNote(data.note || '');
        setPurchaseDate(getJakartaDateInputValue(data.created_at));
        setCustomerNik(data.customer_nik || '');
        setCustomerKk(data.customer_kk || '');
        setAllowOverrideKk(false);
        setItems(
          Array.isArray(data.items)
            ? data.items.map(mapOrderItemToDraft)
            : []
        );
        setLoadingOrder(false);
      })
      .catch((err) => {
        if (!active) return;
        setOrderError(err.message || 'Gagal memuat data transaksi.');
        setLoadingOrder(false);
      });

    return () => {
      active = false;
    };
  }, [isEditing, orderId, effectiveInitialOrder, isDemo, villageId]);

  // 2. Fetch Village Products
  useEffect(() => {
    if (propProducts !== null || initialProducts !== null || !villageId) return;
    let active = true;

    getAdminProducts(villageId, { isDemo, isSuperAdmin: false })
      .then((prods) => {
        if (!active) return;
        setProducts(prods || []);
        setLoadingProducts(false);
      })
      .catch(() => {
        if (!active) return;
        setLoadingProducts(false);
      });

    return () => {
      active = false;
    };
  }, [villageId, isDemo, initialProducts, propProducts]);

  const limitedItems = useMemo(
    () => getLimitedItemsInCart(items, products),
    [items, products]
  );
  const hasLimitedItems = limitedItems.length > 0;
  const hasKkLimitedItem = cartRequiresKk(limitedItems);
  const cleanNik = sanitizeDigitId(customerNik, 16);
  const cleanKk = sanitizeDigitId(customerKk, 16);
  const nikReady = isValidNik(cleanNik);
  const kkReady = isValidKk(cleanKk);

  const limitedItemsKey = useMemo(
    () =>
      limitedItems
        .map((it) => `${it.product_id}:${it.qty}`)
        .sort()
        .join(','),
    [limitedItems]
  );

  const currentCheckKey = useMemo(() => {
    const effectiveKkArg = kkReady ? cleanKk : '';
    return `${villageId || ''}|${cleanNik}|${effectiveKkArg}|${limitedItemsKey}|${orderId || ''}|${allowOverrideKk ? '1' : '0'}|${purchaseDate}`;
  }, [villageId, cleanNik, kkReady, cleanKk, limitedItemsKey, orderId, allowOverrideKk, purchaseDate]);

  const activeLimitData =
    nikReady &&
    limitCheckState.data &&
    limitCheckState.checkedKey.startsWith(`${villageId || ''}|${cleanNik}|`)
      ? limitCheckState.data
      : null;

  const storedHasKk = Boolean(activeLimitData?.has_kk);
  const registeredKkNumber = activeLimitData?.customer?.kk_number || '';

  const showKkInput = Boolean(
    hasLimitedItems &&
      hasKkLimitedItem &&
      nikReady &&
      activeLimitData &&
      (!storedHasKk || allowOverrideKk)
  );

  useEffect(() => {
    if (isSuperAdmin || !villageId || !nikReady) {
      return undefined;
    }

    if (limitCheckState.checkedKey === currentCheckKey && limitCheckState.data) {
      return undefined;
    }

    let active = true;
    const effectiveKkArg = kkReady ? cleanKk : '';

    Promise.resolve()
      .then(() => {
        if (!active) return null;
        setLimitCheckState((prev) => ({
          ...prev,
          loading: true,
          error: '',
        }));
        return checkAdminPurchaseLimit(
          {
            villageId,
            nik: cleanNik,
            kkNumber: effectiveKkArg,
            items: limitedItems.map((it) => ({
              product_id: it.product_id,
              qty: it.qty,
              ...(it.unit ? { unit: it.unit } : {}),
              ...(it.conversion_factor > 1 ? { conversion_factor: it.conversion_factor } : {}),
            })),
            excludeOrderId: isEditing ? orderId : null,
            allowOverrideKk,
            referenceDate: purchaseDate,
          },
          { isDemo }
        );
      })
      .then((res) => {
        if (!active || !res) return;
        setLimitCheckState({
          loading: false,
          data: res,
          error: '',
          checkedKey: currentCheckKey,
        });
        if (res.customer) {
          const foundName = String(res.customer.full_name || '').trim();
          if (foundName && foundName !== DEFAULT_ORDER_CUSTOMER_NAME) {
            setCustomerName((prev) => {
              const trimmed = prev.trim();
              return !trimmed || trimmed === DEFAULT_ORDER_CUSTOMER_NAME
                ? foundName
                : prev;
            });
          }
          setCustomerPhone((prev) => (prev.trim() ? prev : res.customer.phone || prev));
          setCustomerAddress((prev) => (prev.trim() ? prev : res.customer.address || prev));
        }
      })
      .catch((err) => {
        if (!active) return;
        setLimitCheckState({
          loading: false,
          data: null,
          error: err?.message || 'Gagal memeriksa kuota pembelian.',
          checkedKey: currentCheckKey,
        });
      });

    return () => {
      active = false;
    };
  }, [
    isSuperAdmin,
    villageId,
    nikReady,
    cleanNik,
    kkReady,
    cleanKk,
    limitedItems,
    currentCheckKey,
    limitCheckState.checkedKey,
    limitCheckState.data,
    isEditing,
    orderId,
    allowOverrideKk,
    purchaseDate,
    isDemo,
  ]);

  // Block Super Admin from accessing this page
  if (isSuperAdmin) {
    return (
      <div className="space-y-4 py-8 text-center">
        <EmptyState
          message="Super Admin hanya dapat melihat daftar dan rincian transaksi."
          action={
            <Link to="/admin/transaksi">
              <Button variant="secondary" size="sm">
                Kembali ke Daftar Transaksi
              </Button>
            </Link>
          }
        />
      </div>
    );
  }

  if (isCancelledOrder) {
    return (
      <div className="space-y-4 py-8 text-center max-w-lg mx-auto">
        <EmptyState
          message="Transaksi dengan status Dibatalkan tidak dapat diedit."
          action={
            <Link to="/admin/transaksi">
              <Button variant="secondary" size="sm">
                Kembali ke Transaksi
              </Button>
            </Link>
          }
        />
      </div>
    );
  }

  const triggerFeedback = (type, message) => {
    if (feedbackTimeoutRef.current) {
      clearTimeout(feedbackTimeoutRef.current);
    }
    setBarcodeFeedback({ type, message });
    feedbackTimeoutRef.current = setTimeout(() => {
      setBarcodeFeedback(null);
    }, 3500);
  };

  const handleQuickAddProduct = (prod, qtyToAdd = 1, unitOverride = '') => {
    if (!prod) return;
    if (isStockLocked) {
      triggerFeedback('error', 'Stok transaksi sudah dipotong; daftar item tidak dapat diubah.');
      return;
    }
    const safeQty = Math.max(1, Number(qtyToAdd) || 1);
    const sale = resolveProductSaleUnit(prod, unitOverride, { allowWhenLimited: false });
    const targetUnit = sale.unit || prod.unit || 'pcs';
    const targetUnitKey = targetUnit.toLowerCase();

    setItems((prev) => {
      const existingIdx = prev.findIndex(
        (it) =>
          it.product_id === prod.id &&
          String(it.unit || prod.unit || 'pcs').trim().toLowerCase() === targetUnitKey
      );
      if (existingIdx >= 0) {
        return prev.map((it, idx) => {
          if (idx !== existingIdx) return it;
          const nextQty = it.qty + safeQty;
          const factor = Math.max(1, Math.round(Number(it.conversion_factor ?? sale.conversionFactor) || 1));
          return {
            ...it,
            qty: nextQty,
            ...(factor > 1 ? { base_qty: nextQty * factor } : {}),
          };
        });
      }
      const nextEntry = {
        product_id: prod.id,
        name: prod.name,
        qty: safeQty,
        price: sale.price,
        unit: targetUnit,
      };
      if (sale.conversionFactor > 1) {
        nextEntry.conversion_factor = sale.conversionFactor;
        nextEntry.base_qty = safeQty * sale.conversionFactor;
        nextEntry.base_unit = sale.baseUnit;
      }
      return [...prev, nextEntry];
    });

    setErrorMessage('');
    triggerFeedback('success', `${prod.name} ditambahkan (+${safeQty}).`);
  };

  const handleSearchKeyDown = (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      const q = searchQuery.trim().toLowerCase();
      if (!q) return;

      // 1. Exact barcode match
      let match = products.find((p) => p.barcode && p.barcode.toLowerCase() === q);
      // 2. Exact name match
      if (!match) {
        match = products.find((p) => p.name.toLowerCase() === q);
      }
      // 3. Exact single search result
      if (!match && filteredProducts.length === 1) {
        match = filteredProducts[0];
      }

      if (match) {
        handleQuickAddProduct(match, 1);
        setSearchQuery('');
        setIsSearchOpen(false);
      } else {
        triggerFeedback('error', `Produk "${searchQuery.trim()}" tidak ditemukan.`);
      }
    }
  };

  const handleBarcodeScanned = (matchedProduct) => {
    handleQuickAddProduct(matchedProduct, 1);
    setIsSearchOpen(false);
    triggerFeedback('success', `Barcode cocok: ${matchedProduct.name} ditambahkan.`);
  };

  const handleUpdateItemQty = (index, newQty) => {
    if (isStockLocked) {
      triggerFeedback('error', 'Stok transaksi sudah dipotong; daftar item tidak dapat diubah.');
      return;
    }
    const safeQty = Math.max(1, Number(newQty) || 1);
    setItems((prev) =>
      prev.map((it, idx) => {
        if (idx !== index) return it;
        const factor = Math.max(1, Math.round(Number(it.conversion_factor ?? 1) || 1));
        return {
          ...it,
          qty: safeQty,
          ...(factor > 1 ? { base_qty: safeQty * factor } : {}),
        };
      })
    );
  };

  const handleSwitchItemUnit = (index, prod, targetUnit) => {
    if (isStockLocked || !prod) return;
    const sale = resolveProductSaleUnit(prod, targetUnit, { allowWhenLimited: false });
    const targetKey = String(sale.unit || prod.unit || 'pcs').trim().toLowerCase();

    setItems((prev) => {
      const current = prev[index];
      if (!current) return prev;
      if (String(current.unit || '').trim().toLowerCase() === targetKey) return prev;

      const duplicateIdx = prev.findIndex(
        (it, idx) =>
          idx !== index &&
          it.product_id === current.product_id &&
          String(it.unit || prod.unit || 'pcs').trim().toLowerCase() === targetKey
      );
      if (duplicateIdx >= 0) {
        return prev
          .map((it, idx) => {
            if (idx !== duplicateIdx) return it;
            const mergedQty = it.qty + current.qty;
            return {
              ...it,
              qty: mergedQty,
              ...(sale.conversionFactor > 1
                ? {
                    conversion_factor: sale.conversionFactor,
                    base_qty: mergedQty * sale.conversionFactor,
                    base_unit: sale.baseUnit,
                  }
                : {}),
            };
          })
          .filter((_, idx) => idx !== index);
      }

      return prev.map((it, idx) => {
        if (idx !== index) return it;
        const nextEntry = {
          product_id: it.product_id,
          name: it.name,
          qty: it.qty,
          price: sale.price,
          unit: sale.unit,
        };
        if (sale.conversionFactor > 1) {
          nextEntry.conversion_factor = sale.conversionFactor;
          nextEntry.base_qty = it.qty * sale.conversionFactor;
          nextEntry.base_unit = sale.baseUnit;
        }
        return nextEntry;
      });
    });
  };

  const handleRemoveItem = (index) => {
    if (isStockLocked) {
      triggerFeedback('error', 'Stok transaksi sudah dipotong; daftar item tidak dapat diubah.');
      return;
    }
    setItems((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleScrollToCustomerData = () => {
    setIsCartSheetOpen(false);
    const customerSection = document.getElementById('order-customer-section');
    if (customerSection) {
      customerSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
      const input = document.getElementById('order-customer-name');
      if (input) {
        input.focus({ preventScroll: true });
      }
    }
  };

  const computedTotal = items.reduce((sum, it) => sum + it.qty * it.price, 0);
  const computedItemsCount = computeOrderItemsCount(items);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMessage('');

    if (items.length === 0) {
      setErrorMessage('Pilih minimal 1 produk dari katalog koperasi untuk transaksi ini.');
      return;
    }

    if (!villageId) {
      setErrorMessage('Koperasi desa tidak ditemukan.');
      return;
    }

    if (!purchaseDate) {
      setErrorMessage('Tanggal pembelian wajib diisi.');
      return;
    }

    let resolvedCreatedAt;
    try {
      resolvedCreatedAt = buildOrderCreatedAtFromPurchaseDate(
        purchaseDate,
        isEditing ? order?.created_at : null
      );
    } catch (err) {
      setErrorMessage(err.message || 'Tanggal pembelian tidak valid.');
      return;
    }

    if (hasLimitedItems && !nikReady) {
      setErrorMessage('NIK pembeli wajib 16 digit untuk produk dengan batas pembelian.');
      return;
    }

    if (!hasLimitedItems && cleanNik.length > 0 && !nikReady) {
      setErrorMessage('NIK pembeli harus 16 digit angka.');
      return;
    }

    const rawCustomerName = customerName.trim();
    const resolvedCustomerName = resolveOrderCustomerName(rawCustomerName);

    setIsSubmitting(true);
    try {
      let resolvedCheck = null;
      if (hasLimitedItems) {
        resolvedCheck =
          limitCheckState.checkedKey === currentCheckKey && limitCheckState.data
            ? limitCheckState.data
            : await checkAdminPurchaseLimit(
                {
                  villageId,
                  nik: cleanNik,
                  kkNumber: kkReady ? cleanKk : '',
                  items: limitedItems.map((it) => ({
                    product_id: it.product_id,
                    qty: it.qty,
                    ...(it.unit ? { unit: it.unit } : {}),
                    ...(it.conversion_factor > 1 ? { conversion_factor: it.conversion_factor } : {}),
                  })),
                  excludeOrderId: isEditing ? orderId : null,
                  allowOverrideKk,
                  referenceDate: purchaseDate,
                },
                { isDemo }
              );

        setLimitCheckState({
          loading: false,
          data: resolvedCheck,
          error: '',
          checkedKey: currentCheckKey,
        });

        const needsKkNow = Boolean(
          hasKkLimitedItem &&
            (resolvedCheck?.requires_kk || !resolvedCheck?.has_kk || allowOverrideKk)
        );
        if (needsKkNow && !kkReady) {
          setErrorMessage('No. KK wajib 16 digit angka untuk produk yang memerlukan KK.');
          setIsSubmitting(false);
          return;
        }

        if (!resolvedCheck?.allowed) {
          setErrorMessage(
            resolvedCheck?.reason || 'Melebihi batas pembelian produk untuk identitas ini.'
          );
          setIsSubmitting(false);
          return;
        }
      }

      const effectiveKkToSave = cleanNik
        ? allowOverrideKk || !storedHasKk
          ? cleanKk
          : ''
        : '';

      if (onSave) {
        await onSave({
          villageId,
          channel: isEditing ? (order?.channel || 'catalog_wa') : 'kopdes',
          customerName: resolvedCustomerName,
          customerPhone: customerPhone.trim(),
          customerAddress: deliveryMethod === 'Diantar' ? customerAddress.trim() : '',
          deliveryMethod,
          paymentMethod,
          status,
          note: note.trim(),
          items,
          itemsCount: computedItemsCount,
          total: computedTotal,
          ...(resolvedCreatedAt ? { createdAt: resolvedCreatedAt } : {}),
          ...(cleanNik ? { customerNik: cleanNik } : {}),
          ...(effectiveKkToSave ? { customerKk: effectiveKkToSave } : {}),
        });
      } else if (hasLimitedItems || cleanNik || Boolean(isEditing && order?.customer_nik)) {
        const saved = await saveAdminOrderWithLimits(
          {
            orderId: isEditing ? orderId : null,
            villageId,
            customerName: rawCustomerName,
            customerPhone: customerPhone.trim(),
            customerAddress: deliveryMethod === 'Diantar' ? customerAddress.trim() : '',
            deliveryMethod,
            paymentMethod,
            note: note.trim(),
            items: isStockLocked && isEditing ? order?.items || items : items,
            itemsCount:
              isStockLocked && isEditing
                ? order?.items_count || computedItemsCount
                : computedItemsCount,
            total:
              isStockLocked && isEditing
                ? order?.total ?? computedTotal
                : computedTotal,
            customerNik: cleanNik || null,
            customerKk: effectiveKkToSave || null,
            allowOverrideKk,
            ...(resolvedCreatedAt ? { createdAt: resolvedCreatedAt } : {}),
          },
          { isDemo, isSuperAdmin: false, villageId }
        );

        const targetId = saved?.id || orderId;
        const currentSavedStatus =
          saved?.status || (isEditing ? order?.status : 'pending') || 'pending';
        if (!isCompletedOrder && targetId && status && status !== currentSavedStatus) {
          await transitionOrderStatus(targetId, status, {
            isDemo,
            isSuperAdmin: false,
            villageId,
            actorUserId: auth?.user?.id,
          });
        }
      } else if (isEditing && orderId) {
        const patch = {
          customer_name: resolvedCustomerName,
          customer_phone: customerPhone.trim(),
          customer_address: deliveryMethod === 'Diantar' ? customerAddress.trim() : '',
          delivery_method: deliveryMethod,
          payment_method: paymentMethod,
          note: note.trim(),
          ...(resolvedCreatedAt ? { created_at: resolvedCreatedAt } : {}),
          ...(isStockLocked
            ? {}
            : {
                items,
                items_count: computedItemsCount,
                total: computedTotal,
              }),
        };

        await updateAdminOrder(orderId, patch, {
          isDemo,
          isSuperAdmin: false,
          villageId,
        });

        if (!isCompletedOrder && status && order?.status && status !== order.status) {
          await transitionOrderStatus(orderId, status, {
            isDemo,
            isSuperAdmin: false,
            villageId,
            actorUserId: auth?.user?.id,
          });
        }
      } else {
        const created = await createOrder(
          {
            villageId,
            channel: 'kopdes',
            customerName: resolvedCustomerName,
            customerPhone: customerPhone.trim(),
            customerAddress: deliveryMethod === 'Diantar' ? customerAddress.trim() : '',
            deliveryMethod,
            paymentMethod,
            items,
            itemsCount: computedItemsCount,
            total: computedTotal,
            note: note.trim(),
            status: 'pending',
            ...(resolvedCreatedAt ? { createdAt: resolvedCreatedAt } : {}),
          },
          { isDemo }
        );

        if (status && status !== 'pending' && created?.id) {
          await transitionOrderStatus(created.id, status, {
            isDemo,
            isSuperAdmin: false,
            villageId,
            actorUserId: auth?.user?.id,
          });
        }
      }

      if (onClose) {
        onClose();
      } else {
        navigate('/admin/transaksi', { replace: true });
      }
    } catch (err) {
      setErrorMessage(err.message || 'Gagal menyimpan transaksi.');
      setIsSubmitting(false);
    }
  };

  if (loadingOrder) {
    return (
      <div className="space-y-4 max-w-4xl mx-auto py-6">
        <Skeleton className="h-8 w-48 rounded-lg" />
        <Skeleton className="h-44 w-full rounded-xl" />
        <Skeleton className="h-44 w-full rounded-xl" />
      </div>
    );
  }

  if (orderError) {
    return (
      <div className="space-y-4 py-8 text-center max-w-lg mx-auto">
        <EmptyState
          message={orderError}
          action={
            <Link to="/admin/transaksi">
              <Button variant="secondary" size="sm">
                Kembali ke Transaksi
              </Button>
            </Link>
          }
        />
      </div>
    );
  }

  const currentOrderNumber = order?.order_number || effectiveInitialOrder?.order_number;

  return (
    <div
      className={`space-y-5 max-w-5xl mx-auto ${items.length > 0 ? 'pb-36 md:pb-24 lg:pb-0' : 'pb-16 lg:pb-0'}`}
      aria-label="Halaman Form Transaksi"
    >
      {/* Top Bar Navigation */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between border-b border-border pb-4">
        <div className="flex items-center gap-3">
          <Link
            to="/admin/transaksi"
            className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-border bg-surface px-3 py-2 text-xs font-semibold text-text hover:bg-surface-3 transition-colors"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Kembali</span>
          </Link>
          <h1 className="text-lg font-bold text-text md:text-xl">
            {isEditing
              ? currentOrderNumber
                ? `Edit Transaksi #${currentOrderNumber}`
                : 'Edit Transaksi'
              : 'Tambah Transaksi'}
          </h1>
        </div>
      </div>

      {errorMessage && (
        <div
          role="alert"
          className="rounded-xl border border-primary-700/20 bg-primary-50 p-3.5 text-xs font-semibold text-primary-700"
        >
          {errorMessage}
        </div>
      )}

      <form id="order-form-page" onSubmit={handleSubmit} className="space-y-6">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Kolom Kiri: Input Cari Produk & Daftar Item Pesanan (7 Cols) */}
          <div className="lg:col-span-7 space-y-4">
            {/* Box 1: Pencarian Cepat & Scan Barcode Produk (Search-to-Add) */}
            {!isStockLocked && (
              <div
                ref={searchContainerRef}
                className="relative rounded-xl border border-border bg-surface p-4 space-y-3 shadow-xs"
              >
              <div className="flex items-center justify-between border-b border-border pb-2.5">
                <h2 className="text-xs font-bold uppercase tracking-wider text-text-2">
                  Pilih Produk Koperasi
                </h2>
                <span className="text-xs text-text-3 tabular-nums">
                  <Num value={products.length} /> produk tersedia
                </span>
              </div>

              {loadingProducts ? (
                <div className="space-y-2">
                  <Skeleton className="h-11 w-full rounded-lg" />
                  <Skeleton className="h-9 w-48 rounded-lg" />
                </div>
              ) : products.length === 0 ? (
                <div className="rounded-lg border border-dashed border-border p-4 text-center space-y-2">
                  <p className="text-xs text-text-3">
                    Koperasi belum memiliki produk di katalog.
                  </p>
                  <Link to="/admin/produk">
                    <Button variant="secondary" size="sm">
                      Tambah Produk Koperasi
                    </Button>
                  </Link>
                </div>
              ) : (
                <div className="space-y-3">
                  {/* Search Bar + Barcode Scanner Trigger */}
                  <div className="flex items-center gap-2">
                    <div className="relative flex-1">
                      <Search
                        className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-text-3"
                        aria-hidden="true"
                      />
                      <Input
                        value={searchQuery}
                        onChange={(e) => {
                          setSearchQuery(e.target.value);
                          setIsSearchOpen(true);
                        }}
                        onFocus={() => setIsSearchOpen(true)}
                        onKeyDown={handleSearchKeyDown}
                        placeholder="Cari produk atau scan barcode..."
                        className="min-h-11 pl-9 pr-9 text-base md:text-sm"
                        aria-label="Pilih produk dari katalog"
                      />
                      {searchQuery && (
                        <button
                          type="button"
                          onClick={() => setSearchQuery('')}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-text-3 hover:text-text"
                          aria-label="Bersihkan pencarian"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => setIsBarcodeModalOpen(true)}
                      className="min-h-11 shrink-0 px-3 font-semibold flex items-center gap-1.5"
                      title="Pindai Barcode via Kamera"
                      aria-label="Pindai barcode via kamera"
                    >
                      <ScanBarcode className="h-4 w-4 text-primary-700" aria-hidden="true" />
                      <span className="hidden sm:inline">Scan Barcode</span>
                    </Button>
                  </div>

                  {/* Feedback Notification (Auto-dismiss) */}
                  {barcodeFeedback && (
                    <div
                      role={barcodeFeedback.type === 'error' ? 'alert' : 'status'}
                      className={`rounded-xl border p-2.5 text-xs font-semibold flex items-center justify-between ${
                        barcodeFeedback.type === 'error'
                          ? 'border-primary-700/20 bg-primary-50 text-primary-700'
                          : 'border-ok-700/20 bg-ok-50 text-ok-700'
                      }`}
                    >
                      <span className="flex items-center gap-1.5">
                        {barcodeFeedback.type === 'error' ? (
                          <X className="h-4 w-4 shrink-0" />
                        ) : (
                          <CheckCircle2 className="h-4 w-4 shrink-0" />
                        )}
                        <span>{barcodeFeedback.message}</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => setBarcodeFeedback(null)}
                        className="text-text-3 hover:text-text p-1"
                        aria-label="Tutup notifikasi"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}

                  {/* Autocomplete / Quick Picker Suggestions Dropdown */}
                  {isSearchOpen && (
                    <div
                      className="absolute left-0 right-0 top-full mt-1.5 z-30 max-h-[55dvh] sm:max-h-80 overflow-y-auto rounded-xl border border-border bg-surface shadow-xl divide-y divide-border"
                      role="listbox"
                      aria-label="Saran produk"
                    >
                      {filteredProducts.length === 0 ? (
                        <div className="p-4 text-center text-xs text-text-3">
                          Produk "{searchQuery}" tidak ditemukan.
                        </div>
                      ) : (
                        <>
                          <div className="sticky top-0 z-10 border-b border-border bg-surface-3 px-3 py-1.5 text-xs font-semibold text-text-3 flex items-center justify-between">
                            <span>
                              {searchQuery
                                ? `Hasil Pencarian (${filteredProducts.length})`
                                : `Pilihan Cepat (${Math.min(filteredProducts.length, 6)})`}
                            </span>
                            <button
                              type="button"
                              onClick={() => setIsSearchOpen(false)}
                              className="inline-flex min-h-9 items-center rounded-lg px-2 text-xs font-medium text-text-2 hover:bg-surface hover:text-text"
                            >
                              Tutup
                            </button>
                          </div>
                          {(searchQuery
                            ? filteredProducts.slice(0, 10)
                            : filteredProducts.slice(0, 6)
                          ).map((p) => {
                            const catName = p.categories?.name || p.category_name;
                            const isOutOfStock = p.stock_status === 'habis';
                            const alreadyInCart = items.find((it) => it.product_id === p.id);
                            const packOpt = getProductPackOption(p, {
                              allowWhenLimited: false,
                            });

                            return (
                              <div
                                key={p.id}
                                onClick={() => {
                                  handleQuickAddProduct(p, 1);
                                  setSearchQuery('');
                                  setIsSearchOpen(false);
                                }}
                                className={`p-3 flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between sm:gap-3 hover:bg-surface-3/60 transition-colors cursor-pointer ${
                                  isOutOfStock ? 'opacity-60' : ''
                                }`}
                              >
                                <div className="flex items-start gap-3 min-w-0 flex-1">
                                  <div className="h-11 w-11 sm:h-10 sm:w-10 shrink-0 overflow-hidden rounded-lg border border-border bg-surface-3 flex items-center justify-center">
                                    <ProductImage
                                      src={p.image_url}
                                      alt=""
                                      loading="lazy"
                                      className="h-full w-full object-cover"
                                      fallbackClassName="flex h-full w-full items-center justify-center text-text-3"
                                      iconClassName="h-4 w-4"
                                    />
                                  </div>
                                  <div className="min-w-0 flex-1">
                                    <p className="text-sm font-semibold text-text leading-snug line-clamp-2 break-words">
                                      {p.name}
                                    </p>
                                    <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-text-3">
                                      {p.stock_status === 'ready' && (
                                        <span className="inline-flex items-center rounded px-1.5 py-0.5 text-[11px] font-semibold bg-ok-50 text-ok-700">
                                          Tersedia
                                        </span>
                                      )}
                                      {p.stock_status === 'pre-order' && (
                                        <span className="inline-flex items-center rounded px-1.5 py-0.5 text-[11px] font-semibold bg-warn-50 text-warn-700">
                                          Pre-Order
                                        </span>
                                      )}
                                      {p.stock_status === 'habis' && (
                                        <span className="inline-flex items-center rounded px-1.5 py-0.5 text-[11px] font-semibold bg-mute-50 text-mute-700">
                                          Habis
                                        </span>
                                      )}
                                      {catName && <span className="truncate max-w-full">{catName}</span>}
                                      {p.barcode && (
                                        <span className="font-mono tabular-nums text-[11px]">
                                          · {p.barcode}
                                        </span>
                                      )}
                                    </div>
                                  </div>
                                </div>

                                <div
                                  onClick={(e) => e.stopPropagation()}
                                  className="flex flex-wrap items-center justify-between gap-2 sm:shrink-0 sm:justify-end"
                                >
                                  <div className="text-left sm:text-right">
                                    <Money
                                      value={p.price}
                                      className="text-sm font-bold text-primary-700 sm:text-text tabular-nums"
                                    />
                                    <span className="ml-1 sm:ml-0 sm:block text-xs sm:text-[11px] font-normal text-text-3">
                                      /{p.unit || 'pcs'}
                                    </span>
                                  </div>
                                  <div className="flex items-center gap-1.5">
                                    <Button
                                      type="button"
                                      variant="secondary"
                                      size="sm"
                                      className="min-h-11 sm:min-h-9 px-3 text-xs font-semibold hover:border-primary-700 hover:text-primary-700"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        handleQuickAddProduct(p, 1, p.unit || '');
                                        setSearchQuery('');
                                        setIsSearchOpen(false);
                                      }}
                                      aria-label={`Tambah ${p.name}`}
                                    >
                                      <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                                      <span>{alreadyInCart ? `+${alreadyInCart.qty}` : 'Tambah'}</span>
                                    </Button>
                                    {packOpt && (
                                      <Button
                                        type="button"
                                        variant="secondary"
                                        size="sm"
                                        className="min-h-11 sm:min-h-9 px-3 text-xs font-semibold hover:border-primary-700 hover:text-primary-700 whitespace-nowrap"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          handleQuickAddProduct(p, 1, packOpt.unit);
                                          setSearchQuery('');
                                          setIsSearchOpen(false);
                                        }}
                                        aria-label={`Tambah ${p.name} (${packOpt.unit})`}
                                      >
                                        + {packOpt.unit}
                                      </Button>
                                    )}
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                        </>
                      )}
                    </div>
                  )}
                </div>
              )}
              </div>
            )}

            {/* Box 2: Daftar Item Pesanan (Satu-satunya daftar produk di halaman) */}
            <div className="rounded-xl border border-border bg-surface p-4 space-y-3 shadow-xs">
              <div className="flex items-center justify-between border-b border-border pb-2.5">
                <div className="flex items-center gap-2">
                  <h2 className="text-xs font-bold uppercase tracking-wider text-text-2">
                    Daftar Item ({items.length})
                  </h2>
                  <span className="rounded-full bg-primary-50 px-2 py-0.5 text-[11px] font-bold text-primary-700 tabular-nums">
                    <Num value={items.length} />
                  </span>
                </div>
                <span className="text-xs text-text-3 font-medium">
                  Total: <Money value={computedTotal} className="font-bold text-primary-700" />
                </span>
              </div>

              {isStockLocked && (
                <div className="rounded-lg border border-border bg-warn-50 px-3 py-2 text-xs text-warn-700">
                  {isCompletedOrder
                    ? 'Transaksi sudah selesai: data pembeli, Nomor KTP, dan tanggal pembelian masih dapat diubah, sedangkan daftar item dan status terkunci.'
                    : 'Stok transaksi sudah dipotong sehingga daftar item dikunci.'}
                </div>
              )}

              {items.length === 0 ? (
                <div className="py-8 text-center text-xs text-text-3 border border-dashed border-border rounded-xl">
                  Belum ada item pesanan. Ketik nama produk atau scan barcode di atas untuk menambah produk.
                </div>
              ) : (
                <div className="divide-y divide-border">
                  {items.map((it, idx) => {
                    const subtotal = it.qty * it.price;
                    const prod = products.find((p) => p.id === it.product_id);
                    const displayName =
                      it.name ||
                      it.product_name ||
                      it.productName ||
                      prod?.name ||
                      'Produk';
                    const displayUnit =
                      it.unit ||
                      prod?.unit ||
                      'pcs';
                    const displayImage = prod?.image_url;
                    const factor = Math.max(1, Math.round(Number(it.conversion_factor ?? 1) || 1));
                    const packOption = prod
                      ? getProductPackOption(prod, { allowWhenLimited: false })
                      : null;

                    return (
                      <div
                        key={`${it.product_id || idx}::${displayUnit}`}
                        className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div className="flex items-center gap-2.5 min-w-0 flex-1">
                          <div className="h-9 w-9 shrink-0 overflow-hidden rounded-lg border border-border bg-surface-3 flex items-center justify-center">
                            <ProductImage
                              src={displayImage}
                              alt=""
                              loading="lazy"
                              className="h-full w-full object-cover"
                              fallbackClassName="flex h-full w-full items-center justify-center text-text-3"
                              iconClassName="h-4 w-4"
                            />
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="text-xs md:text-sm font-semibold text-text">
                              {displayName}
                            </p>
                            <p className="text-xs text-text-3 tabular-nums">
                              <Money value={it.price} /> /{displayUnit}
                              {factor > 1 ? (
                                <span className="ml-1">
                                  (×<Num value={factor} /> = <Num value={it.qty * factor} />{' '}
                                  {it.base_unit || prod?.unit || ''})
                                </span>
                              ) : null}
                            </p>
                            {!isStockLocked && packOption && (
                              <ProductUnitToggle
                                baseUnit={prod.unit}
                                packOption={packOption}
                                selectedUnit={displayUnit}
                                onChange={(nextUnit) => handleSwitchItemUnit(idx, prod, nextUnit)}
                                size="sm"
                                className="mt-1.5 max-w-[220px]"
                              />
                            )}
                          </div>
                        </div>

                        <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                          {/* Stepper */}
                          <div className="flex items-center gap-1 border border-border rounded-lg bg-surface-3/30 p-0.5">
                            <button
                              type="button"
                              onClick={() => handleUpdateItemQty(idx, Math.max(1, it.qty - 1))}
                              disabled={isStockLocked || it.qty <= 1}
                              className="h-11 w-10 sm:h-8 sm:w-8 flex items-center justify-center rounded text-text-2 hover:bg-surface disabled:opacity-30 disabled:pointer-events-none"
                              aria-label={`Kurangi qty ${displayName}`}
                            >
                              <Minus className="h-3.5 w-3.5" />
                            </button>
                            <span className="w-8 text-center text-xs font-bold tabular-nums text-text">
                              <Num value={it.qty} />
                            </span>
                            <button
                              type="button"
                              onClick={() => handleUpdateItemQty(idx, it.qty + 1)}
                              disabled={isStockLocked}
                              className="h-11 w-10 sm:h-8 sm:w-8 flex items-center justify-center rounded text-text-2 hover:bg-surface disabled:opacity-30 disabled:pointer-events-none"
                              aria-label={`Tambah qty ${displayName}`}
                            >
                              <Plus className="h-3.5 w-3.5" />
                            </button>
                          </div>

                          {/* Subtotal */}
                          <div className="w-24 text-right">
                            <Money
                              value={subtotal}
                              className="text-xs md:text-sm font-bold text-text tabular-nums"
                            />
                          </div>

                          {/* Remove button */}
                          {!isStockLocked && (
                            <button
                              type="button"
                              onClick={() => handleRemoveItem(idx)}
                              className="h-11 w-10 sm:h-8 sm:w-8 inline-flex items-center justify-center rounded text-text-3 hover:text-primary-700 hover:bg-primary-50 transition-colors"
                              title="Hapus produk"
                              aria-label={`Hapus ${displayName}`}
                            >
                              <Trash2 className="h-4 w-4" aria-hidden="true" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Total Summary */}
              {items.length > 0 && (
                <div className="rounded-xl border border-border bg-surface-3/60 p-3.5 flex items-center justify-between">
                  <span className="text-xs md:text-sm font-bold text-text">
                    Total Pembayaran
                  </span>
                  <Money
                    value={computedTotal}
                    className="text-base md:text-lg font-bold text-primary-700 tabular-nums"
                  />
                </div>
              )}
            </div>
          </div>

          {/* Kolom Kanan: Data Pemesan & Pengiriman (5 Cols) */}
          <div className="lg:col-span-5 space-y-4">
            <div id="order-customer-section" className="rounded-xl border border-border bg-surface p-4 space-y-4 shadow-xs">
              <h2 className="text-xs font-bold uppercase tracking-wider text-text-2 border-b border-border pb-2.5">
                Data Pemesan & Pengiriman
              </h2>

              <div className="space-y-1.5">
                <label htmlFor="order-purchase-date" className="text-xs font-semibold text-text">
                  Tanggal Pembelian
                </label>
                <Input
                  id="order-purchase-date"
                  type="date"
                  value={purchaseDate}
                  onChange={(e) => setPurchaseDate(e.target.value)}
                  className="min-h-11 text-xs md:text-sm tabular-nums"
                  required
                />
              </div>

              {hasLimitedItems ? (
                <div className="space-y-3 rounded-lg border border-border bg-surface-3/40 p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold text-text">
                      Verifikasi Pembelian Terbatas
                    </span>
                    <div className="flex flex-wrap gap-1">
                      {limitedItems.map((it) => (
                        <span
                          key={it.product_id}
                          className="rounded border border-warn-700/30 bg-warn-50 px-1.5 py-0.5 text-[11px] font-medium text-warn-700"
                        >
                          {it.name} · {formatPurchaseLimitLabel(it)}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="order-customer-nik" className="text-xs font-semibold text-text">
                      NIK Pembeli (16 digit) <span className="text-primary-700">*</span>
                    </label>
                    <Input
                      id="order-customer-nik"
                      type="text"
                      inputMode="numeric"
                      maxLength={16}
                      value={cleanNik}
                      onChange={(e) => {
                        const nextNik = sanitizeDigitId(e.target.value, 16);
                        setCustomerNik(nextNik);
                        setAllowOverrideKk(false);
                      }}
                      placeholder="16 digit NIK KTP"
                      className="min-h-11 text-xs md:text-sm tabular-nums"
                      required
                    />
                  </div>

                  {limitCheckState.loading && (
                    <div role="status" aria-live="polite" className="text-xs text-text-2">
                      Memeriksa riwayat & kuota pembelian...
                    </div>
                  )}

                  {!limitCheckState.loading && nikReady && storedHasKk && !allowOverrideKk && (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-surface px-3 py-2 text-xs">
                      <span className="text-text-2">
                        No. KK terdaftar:{' '}
                        <span className="font-semibold text-text tabular-nums">
                          {registeredKkNumber || 'Tersimpan'}
                        </span>
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setAllowOverrideKk(true);
                          setCustomerKk(registeredKkNumber || '');
                        }}
                        className="inline-flex min-h-11 items-center rounded-lg border border-border px-3 text-xs font-semibold text-primary-700 hover:bg-primary-50 cursor-pointer"
                      >
                        Ubah No. KK
                      </button>
                    </div>
                  )}

                  {showKkInput && (
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <label htmlFor="order-customer-kk" className="text-xs font-semibold text-text">
                          Nomor KK (16 digit) <span className="text-primary-700">*</span>
                        </label>
                        {allowOverrideKk && storedHasKk && (
                          <button
                            type="button"
                            onClick={() => {
                              setAllowOverrideKk(false);
                              setCustomerKk('');
                            }}
                            className="inline-flex min-h-11 items-center px-2 text-xs font-medium text-text-2 hover:text-text cursor-pointer"
                          >
                            Batal Ubah
                          </button>
                        )}
                      </div>
                      <Input
                        id="order-customer-kk"
                        type="text"
                        inputMode="numeric"
                        maxLength={16}
                        value={cleanKk}
                        onChange={(e) => setCustomerKk(sanitizeDigitId(e.target.value, 16))}
                        placeholder="16 digit Nomor Kartu Keluarga"
                        className="min-h-11 text-xs md:text-sm tabular-nums"
                        required
                      />
                    </div>
                  )}

                  {!limitCheckState.loading && nikReady && limitCheckState.error && (
                    <div
                      role="alert"
                      className="rounded-lg border border-primary-700/30 bg-primary-50 px-3 py-2 text-xs font-medium text-primary-700"
                    >
                      {limitCheckState.error}
                    </div>
                  )}

                  {!limitCheckState.loading &&
                    nikReady &&
                    activeLimitData &&
                    activeLimitData.items?.length > 0 && (
                      <div
                        role={activeLimitData.allowed ? 'status' : 'alert'}
                        className={`space-y-1 rounded-lg border px-3 py-2 text-xs ${
                          activeLimitData.allowed
                            ? 'border-ok-700/25 bg-ok-50 text-ok-700'
                            : 'border-primary-700/30 bg-primary-50 text-primary-700'
                        }`}
                      >
                        {activeLimitData.items.map((itemStatus) => (
                          <div
                            key={itemStatus.product_id}
                            className="flex flex-wrap items-center justify-between gap-2"
                          >
                            <span className="font-semibold">{itemStatus.product_name}</span>
                            <span className="tabular-nums">
                              {itemStatus.allowed
                                ? `Sisa kuota ${itemStatus.remaining_qty} (beli ${itemStatus.requested_qty})`
                                : itemStatus.reason || 'Melebihi batas pembelian'}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                </div>
              ) : (
                <div className="space-y-2">
                  <div className="space-y-1.5">
                    <label htmlFor="order-customer-nik" className="text-xs font-semibold text-text">
                      Nomor KTP / NIK (16 digit)
                    </label>
                    <Input
                      id="order-customer-nik"
                      type="text"
                      inputMode="numeric"
                      maxLength={16}
                      value={cleanNik}
                      onChange={(e) => {
                        const nextNik = sanitizeDigitId(e.target.value, 16);
                        setCustomerNik(nextNik);
                        setAllowOverrideKk(false);
                      }}
                      placeholder="Opsional, 16 digit NIK KTP"
                      className="min-h-11 text-xs md:text-sm tabular-nums"
                    />
                  </div>
                  {limitCheckState.loading && nikReady && (
                    <div role="status" aria-live="polite" className="text-xs text-text-2">
                      Memeriksa data NIK...
                    </div>
                  )}
                  {!limitCheckState.loading && nikReady && activeLimitData?.nik_registered && (
                    <div className="rounded-lg border border-border bg-surface-3/40 px-3 py-2 text-xs text-text-2">
                      NIK terdaftar
                      {storedHasKk ? (
                        <span className="tabular-nums"> · No. KK {registeredKkNumber}</span>
                      ) : null}
                    </div>
                  )}
                </div>
              )}

              <div className="space-y-1.5">
                <label htmlFor="order-customer-name" className="text-xs font-semibold text-text">
                  Nama Pemesan
                </label>
                <Input
                  id="order-customer-name"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="Opsional (default: Pelanggan Umum)"
                  className="min-h-11 text-xs md:text-sm"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="order-customer-phone" className="text-xs font-semibold text-text">
                  No. WhatsApp
                </label>
                <Input
                  id="order-customer-phone"
                  type="tel"
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  placeholder="Contoh: 08123456789"
                  className="min-h-11 text-xs md:text-sm"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label htmlFor="order-delivery-method" className="text-xs font-semibold text-text">
                    Pengiriman
                  </label>
                  <Select
                    id="order-delivery-method"
                    value={deliveryMethod}
                    onChange={(e) => setDeliveryMethod(e.target.value)}
                    className="min-h-11 w-full text-xs md:text-sm"
                  >
                    <option value="Ambil di Koperasi">Ambil di Koperasi</option>
                    {(villageDeliveryEnabled || deliveryMethod === 'Diantar') && (
                      <option value="Diantar">Diantar</option>
                    )}
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="order-payment-method" className="text-xs font-semibold text-text">
                    Pembayaran
                  </label>
                  <Select
                    id="order-payment-method"
                    value={paymentMethod}
                    onChange={(e) => setPaymentMethod(e.target.value)}
                    className="min-h-11 w-full text-xs md:text-sm"
                  >
                    {villagePaymentOptions.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt === 'COD'
                          ? 'COD (Bayar di Tempat)'
                          : opt === 'Transfer-QRIS'
                            ? 'Transfer / QRIS'
                            : opt}
                      </option>
                    ))}
                  </Select>
                </div>
              </div>

              {deliveryMethod === 'Diantar' && (
                <div className="space-y-1.5">
                  <label htmlFor="order-customer-address" className="text-xs font-semibold text-text">
                    Alamat Pengiriman
                  </label>
                  <textarea
                    id="order-customer-address"
                    value={customerAddress}
                    onChange={(e) => setCustomerAddress(e.target.value)}
                    placeholder="RT / RW, nomor rumah, patokan..."
                    rows={2}
                    className="w-full rounded-xl border border-border bg-surface px-3 py-2 text-xs md:text-sm text-text focus:border-primary-700 focus:outline-none"
                  />
                </div>
              )}

              {isEditing && (
                <div className="space-y-1.5">
                  <label htmlFor="order-status" className="text-xs font-semibold text-text">
                    Status Transaksi
                  </label>
                  <Select
                    id="order-status"
                    value={status}
                    disabled={isCompletedOrder}
                    onChange={(e) => setStatus(e.target.value)}
                    className="min-h-11 w-full text-xs md:text-sm"
                  >
                    <option value="pending">Menunggu</option>
                    <option value="processing">Diproses</option>
                    <option value="completed">Selesai</option>
                    <option value="cancelled">Dibatalkan</option>
                  </Select>
                </div>
              )}

              <div className="space-y-1.5">
                <label htmlFor="order-note" className="text-xs font-semibold text-text">
                  Catatan Tambahan
                </label>
                <Input
                  id="order-note"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Catatan pesanan (opsional)"
                  className="min-h-11 text-xs md:text-sm"
                />
              </div>

              {/* Submit Buttons */}
              <div className="border-t border-border pt-4 flex items-center justify-end gap-2.5">
                {onClose ? (
                  <Button
                    type="button"
                    variant="secondary"
                    size="md"
                    onClick={onClose}
                    className="min-h-11"
                  >
                    Batal
                  </Button>
                ) : (
                  <Link to="/admin/transaksi">
                    <Button
                      type="button"
                      variant="secondary"
                      size="md"
                      className="min-h-11"
                    >
                      Batal
                    </Button>
                  </Link>
                )}
                <Button
                  type="submit"
                  variant="primary"
                  size="md"
                  disabled={isSubmitting || items.length === 0}
                  className="min-h-11 font-semibold flex items-center gap-1.5"
                >
                  <Check className="h-4 w-4" aria-hidden="true" />
                  <span>
                    {isSubmitting
                      ? 'Menyimpan...'
                      : isEditing
                      ? 'Simpan Perubahan'
                      : 'Simpan Transaksi'}
                  </span>
                </Button>
              </div>
            </div>
          </div>
        </div>
      </form>

      {/* Floating Sticky Bottom Bar di Layar Mobile (< lg), ditempatkan di atas bottom nav admin (bottom-14 di mobile, bottom-0 di tablet) */}
      {items.length > 0 && (
        <aside
          aria-label="Ringkasan belanja mengambang"
          className="fixed bottom-14 md:bottom-0 left-0 right-0 z-40 border-t border-border bg-surface p-3 shadow-lg lg:hidden"
        >
          <div className="flex items-center justify-between gap-3 max-w-lg mx-auto">
            <button
              type="button"
              onClick={() => setIsCartSheetOpen(true)}
              className="flex items-center gap-2.5 min-w-0 text-left hover:opacity-80 transition-opacity"
              aria-label="Buka rincian item pesanan"
            >
              <div className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary-50 text-primary-700">
                <ShoppingBag className="h-5 w-5" aria-hidden="true" />
                <span className="absolute -top-1 -right-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-primary-700 px-1 text-[10px] font-bold text-white tabular-nums">
                  <Num value={items.length} />
                </span>
              </div>
              <div className="min-w-0">
                <p className="text-[11px] font-medium text-text-3">
                  Total (<Num value={items.length} /> item)
                </p>
                <Money
                  value={computedTotal}
                  className="text-sm font-bold text-primary-700 tabular-nums block truncate"
                />
              </div>
              <ChevronUp className="h-4 w-4 text-text-3 shrink-0" aria-hidden="true" />
            </button>

            <div className="flex items-center gap-2 shrink-0">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => setIsCartSheetOpen(true)}
                className="min-h-11 px-3 text-xs font-semibold"
              >
                Lihat Item
              </Button>
              <Button
                type="button"
                variant="primary"
                size="sm"
                onClick={handleScrollToCustomerData}
                className="min-h-11 px-3.5 text-xs font-semibold flex items-center gap-1"
              >
                <span>Isi Data</span>
              </Button>
            </div>
          </div>
        </aside>
      )}

      {/* Mobile Bottom Sheet untuk Daftar Item Pesanan */}
      <Sheet
        open={isCartSheetOpen}
        onClose={() => setIsCartSheetOpen(false)}
        title={`Rincian Pesanan (${items.length} item)`}
        footer={
          <div className="space-y-2.5 w-full">
            <div className="flex items-center justify-between text-xs font-semibold text-text border-t border-border pt-2.5">
              <span>Total Pembayaran</span>
              <Money
                value={computedTotal}
                className="text-base font-bold text-primary-700 tabular-nums"
              />
            </div>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="secondary"
                size="md"
                onClick={() => setIsCartSheetOpen(false)}
                className="min-h-11 flex-1 text-xs font-semibold"
              >
                {isStockLocked ? 'Tutup' : 'Tambah Produk Lain'}
              </Button>
              <Button
                type="button"
                variant="primary"
                size="md"
                onClick={handleScrollToCustomerData}
                className="min-h-11 flex-1 text-xs font-semibold"
              >
                Lanjut Isi Data
              </Button>
            </div>
          </div>
        }
      >
        <div className="divide-y divide-border">
          {items.map((it, idx) => {
            const subtotal = it.qty * it.price;
            const displayName =
              it.name ||
              it.product_name ||
              it.productName ||
              products.find((p) => p.id === it.product_id)?.name ||
              'Produk';
            const prod = products.find((p) => p.id === it.product_id);
            const displayUnit =
              it.unit ||
              prod?.unit ||
              'pcs';
            const factor = Math.max(1, Math.round(Number(it.conversion_factor ?? 1) || 1));
            const packOption = prod
              ? getProductPackOption(prod, { allowWhenLimited: false })
              : null;

            return (
              <div
                key={`${it.product_id || idx}::${displayUnit}`}
                className="py-3 flex flex-col gap-2.5"
              >
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-text leading-snug line-clamp-2 break-words">
                    {displayName}
                  </p>
                  <p className="mt-0.5 text-xs text-text-3 tabular-nums">
                    <Money value={it.price} /> /{displayUnit}
                    {factor > 1 ? (
                      <span className="ml-1">
                        (×<Num value={factor} /> = <Num value={it.qty * factor} />{' '}
                        {it.base_unit || prod?.unit || ''})
                      </span>
                    ) : null}
                  </p>
                  {!isStockLocked && packOption && (
                    <ProductUnitToggle
                      baseUnit={prod.unit}
                      packOption={packOption}
                      selectedUnit={displayUnit}
                      onChange={(nextUnit) => handleSwitchItemUnit(idx, prod, nextUnit)}
                      size="sm"
                      className="mt-1.5 max-w-[220px]"
                    />
                  )}
                </div>

                <div className="flex items-center justify-between gap-2">
                  {/* Stepper */}
                  <div className="flex items-center gap-1 border border-border rounded-lg bg-surface-3/30 p-0.5">
                    <button
                      type="button"
                      onClick={() => handleUpdateItemQty(idx, Math.max(1, it.qty - 1))}
                      disabled={isStockLocked || it.qty <= 1}
                      className="h-11 w-10 flex items-center justify-center rounded text-text-2 hover:bg-surface disabled:opacity-30 disabled:pointer-events-none"
                      aria-label={`Kurangi qty ${displayName}`}
                    >
                      <Minus className="h-3.5 w-3.5" />
                    </button>
                    <span className="w-7 text-center text-xs font-bold tabular-nums text-text">
                      <Num value={it.qty} />
                    </span>
                    <button
                      type="button"
                      onClick={() => handleUpdateItemQty(idx, it.qty + 1)}
                      disabled={isStockLocked}
                      className="h-11 w-10 flex items-center justify-center rounded text-text-2 hover:bg-surface disabled:opacity-30 disabled:pointer-events-none"
                      aria-label={`Tambah qty ${displayName}`}
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <div className="flex items-center gap-2">
                    <Money
                      value={subtotal}
                      className="text-sm font-bold text-text tabular-nums"
                    />
                    {!isStockLocked && (
                      <button
                        type="button"
                        onClick={() => handleRemoveItem(idx)}
                        className="h-11 w-10 inline-flex items-center justify-center rounded text-text-3 hover:text-primary-700 hover:bg-primary-50 transition-colors"
                        title="Hapus produk"
                        aria-label={`Hapus ${displayName}`}
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </Sheet>

      {/* Barcode Scanner Modal via Kamera / Input Manual */}
      <BarcodeScannerModal
        open={isBarcodeModalOpen}
        onClose={() => setIsBarcodeModalOpen(false)}
        onScan={handleBarcodeScanned}
        products={products}
      />
    </div>
  );
}

export default AdminOrderFormPage;
