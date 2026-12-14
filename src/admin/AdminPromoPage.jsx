import {
  useState,
  useEffect,
  useMemo,
  useRef,
  useCallback,
} from 'react';
import { useInRouterContext, useLocation } from 'react-router';
import {
  ArrowDown,
  ArrowUp,
  Check,
  Copy,
  Download,
  Eye,
  ImagePlus,
  RotateCcw,
  Sparkles,
  Tag,
  X,
} from 'lucide-react';
import {
  Badge,
  Button,
  EmptyState,
  Input,
  Money,
  Num,
  SearchableSelect,
  Select,
  Sheet,
  Skeleton,
} from '../components/ui';
import { ProductImage } from '../components/ProductImage';
import { getAdminProducts, getAdminVillageSettings } from '../lib/api';
import { buildVillageCatalogUrl } from '../lib/catalogShare';
import { DEFAULT_COOPERATIVE_LOGO_SRC } from '../lib/cooperativeLogo';
import { calcDiscountPercent, formatRupiah } from '../lib/format';
import { formatPurchaseLimitLabel } from '../lib/purchaseLimit';
import {
  MAX_PROMO_PRODUCTS,
  PROMO_BADGE_PRESETS,
  PROMO_FORMATS,
  PROMO_LAYOUT_MODES,
  PROMO_STYLES,
  buildPromoCaption,
  buildPromoPosterFilename,
  downscaleLocalPhotoForPoster,
  downloadCanvasAsImage,
  getPromoFormatSpec,
  getPromoMaxProducts,
  prunePosterImageCache,
  releasePosterImageCache,
  renderPromoPoster,
} from '../lib/promoPoster';
import { useAuth } from './AuthContext';

function useOptionalRouterSearch() {
  const inRouter = useInRouterContext();
  // eslint-disable-next-line react-hooks/rules-of-hooks
  const location = inRouter ? useLocation() : null;
  return location?.search || '';
}

function pickInitialProducts(products, preselectedId) {
  const list = Array.isArray(products) ? products : [];
  if (list.length === 0) return [];

  if (preselectedId) {
    const matched = list.find((p) => String(p.id) === String(preselectedId));
    if (matched) return [matched.id];
  }

  const available = list.filter((p) => p.stock_status !== 'habis');
  const pool = available.length > 0 ? available : list;
  const preferred =
    pool.find(
      (p) => calcDiscountPercent(p.original_price, p.price) > 0 && p.image_url
    ) ||
    pool.find((p) => p.is_featured && p.image_url) ||
    pool.find((p) => p.image_url) ||
    pool[0];

  return preferred ? [preferred.id] : [];
}

export function AdminPromoPage({
  initialProducts = null,
  initialVillage = null,
  initialPreselectedProductId = '',
  initialLayoutMode = 'brochure',
  initialSelectedIds = null,
  initialIsDesktopLg = null,
  initialPreviewOpen = false,
  initialShowLogo = true,
}) {
  const {
    activeVillageId,
    activeVillage,
    villages,
    setActiveVillageId,
    role,
    session,
  } = useAuth();
  const isDemo = Boolean(session?.is_demo);
  const isSuperAdmin = role === 'super_admin';
  const actorUserId = session?.user?.id;
  const routerSearch = useOptionalRouterSearch();

  const urlProductId = useMemo(() => {
    if (initialPreselectedProductId) return initialPreselectedProductId;
    if (!routerSearch) return '';
    return new URLSearchParams(routerSearch).get('productId') || '';
  }, [initialPreselectedProductId, routerSearch]);

  const [productsState, setProductsState] = useState(() => ({
    villageId: initialProducts ? activeVillageId : '',
    items: Array.isArray(initialProducts) ? initialProducts : [],
  }));
  const [villageDetail, setVillageDetail] = useState(
    () => initialVillage ?? activeVillage ?? null
  );
  const [isRetrying, setIsRetrying] = useState(false);
  const [loadError, setLoadError] = useState('');

  const [selectionState, setSelectionState] = useState(() => ({
    scopeKey: `${activeVillageId || ''}:${urlProductId}`,
    ids: Array.isArray(initialSelectedIds)
      ? initialSelectedIds
      : initialProducts
        ? pickInitialProducts(initialProducts, urlProductId)
        : null,
  }));
  const [formatId, setFormatId] = useState('feed');
  const [styleId, setStyleId] = useState('red-spotlight');
  const [layoutMode, setLayoutMode] = useState(initialLayoutMode);
  const [headline, setHeadline] = useState('PROMO SPESIAL');
  const [subtitle, setSubtitle] = useState('');
  const [footerNote, setFooterNote] = useState('');
  const [showLogo, setShowLogo] = useState(() => Boolean(initialShowLogo));
  const [showQr, setShowQr] = useState(true);
  const [showWhatsapp, setShowWhatsapp] = useState(true);

  const [localPhotoOverrides, setLocalPhotoOverrides] = useState({});
  const [corsBlockedIds, setCorsBlockedIds] = useState([]);
  const [isRendering, setIsRendering] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);
  const [actionError, setActionError] = useState('');
  const [copiedCaption, setCopiedCaption] = useState(false);

  const [isDesktopLg, setIsDesktopLg] = useState(() => {
    if (typeof initialIsDesktopLg === 'boolean') return initialIsDesktopLg;
    if (
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function'
    ) {
      return window.matchMedia('(min-width: 1024px)').matches;
    }
    return true;
  });
  const [isPreviewOpen, setIsPreviewOpen] = useState(() =>
    Boolean(initialPreviewOpen)
  );
  const [canvasNode, setCanvasNode] = useState(null);

  const canvasRef = useRef(null);
  const lastRenderedCanvasRef = useRef(null);
  const imageCacheRef = useRef(new Map());
  const localObjectUrlsRef = useRef(new Set());
  const localPhotoEpochRef = useRef({});
  const isMountedRef = useRef(true);
  const renderEpochRef = useRef(0);

  const setCanvasElement = useCallback((node) => {
    const prev = canvasRef.current;
    if (prev && prev !== node) {
      prev.width = 0;
      prev.height = 0;
    }
    canvasRef.current = node;
    setCanvasNode(node);
  }, []);

  useEffect(() => {
    if (
      typeof initialIsDesktopLg === 'boolean' ||
      typeof window === 'undefined' ||
      typeof window.matchMedia !== 'function'
    ) {
      return undefined;
    }
    const mql = window.matchMedia('(min-width: 1024px)');
    const handleChange = (event) => {
      setIsDesktopLg(event.matches);
      if (event.matches) {
        setIsPreviewOpen(false);
      }
    };
    if (typeof mql.addEventListener === 'function') {
      mql.addEventListener('change', handleChange);
      return () => mql.removeEventListener('change', handleChange);
    }
    mql.addListener?.(handleChange);
    return () => mql.removeListener?.(handleChange);
  }, [initialIsDesktopLg]);

  const resolvedVillage = useMemo(() => {
    if (villageDetail && villageDetail.id === activeVillageId) {
      return villageDetail;
    }
    if (activeVillage && activeVillage.id === activeVillageId) {
      return activeVillage;
    }
    return initialVillage || villageDetail || activeVillage || null;
  }, [villageDetail, activeVillage, activeVillageId, initialVillage]);

  const fetchVillageProducts = useCallback(
    async (targetVillageId) => {
      const [prods, vData] = await Promise.all([
        getAdminProducts(targetVillageId, {
          isDemo,
          actorUserId,
          isSuperAdmin,
        }),
        activeVillage && activeVillage.id === targetVillageId
          ? Promise.resolve(activeVillage)
          : getAdminVillageSettings(targetVillageId, { isDemo, actorUserId }),
      ]);
      return {
        items: Array.isArray(prods) ? prods : [],
        village: vData || null,
      };
    },
    [activeVillage, isDemo, actorUserId, isSuperAdmin]
  );

  const handleRetryLoad = useCallback(async () => {
    if (!activeVillageId) return;
    setIsRetrying(true);
    setLoadError('');
    try {
      const { items, village } = await fetchVillageProducts(activeVillageId);
      setProductsState({ villageId: activeVillageId, items });
      if (village) setVillageDetail(village);
    } catch (err) {
      setLoadError(err?.message || 'Gagal memuat daftar produk koperasi.');
    } finally {
      setIsRetrying(false);
    }
  }, [activeVillageId, fetchVillageProducts]);

  useEffect(() => {
    if (initialProducts !== null && productsState.villageId === activeVillageId) {
      return undefined;
    }
    if (!activeVillageId) {
      return undefined;
    }

    let active = true;
    Promise.resolve()
      .then(() => {
        if (!active) return null;
        setLoadError('');
        return fetchVillageProducts(activeVillageId);
      })
      .then((res) => {
        if (!active || !res) return;
        setProductsState({ villageId: activeVillageId, items: res.items });
        if (res.village) setVillageDetail(res.village);
      })
      .catch((err) => {
        if (!active) return;
        setLoadError(err?.message || 'Gagal memuat daftar produk koperasi.');
      });

    return () => {
      active = false;
    };
  }, [
    activeVillageId,
    initialProducts,
    productsState.villageId,
    fetchVillageProducts,
  ]);

  const isLoading =
    isRetrying ||
    (initialProducts === null &&
      Boolean(activeVillageId) &&
      productsState.villageId !== activeVillageId &&
      !loadError);

  // Cleanup cached blobs, local object URLs, and canvas buffer on unmount
  useEffect(() => {
    isMountedRef.current = true;
    const cache = imageCacheRef.current;
    const localUrls = localObjectUrlsRef.current;
    return () => {
      isMountedRef.current = false;
      if (canvasRef.current) {
        canvasRef.current.width = 0;
        canvasRef.current.height = 0;
      }
      releasePosterImageCache(cache);
      for (const u of localUrls) {
        if (typeof URL?.revokeObjectURL === 'function') {
          try {
            URL.revokeObjectURL(u);
          } catch {
            // ignore
          }
        }
      }
      localUrls.clear();
    };
  }, []);

  const products = useMemo(
    () => (activeVillageId && productsState.villageId === activeVillageId ? productsState.items : initialProducts || []),
    [activeVillageId, productsState, initialProducts]
  );

  const scopeKey = `${activeVillageId || ''}:${urlProductId}`;
  const selectedIds = useMemo(() => {
    if (
      selectionState.scopeKey === scopeKey &&
      Array.isArray(selectionState.ids)
    ) {
      return selectionState.ids;
    }
    return pickInitialProducts(products, urlProductId);
  }, [selectionState, scopeKey, products, urlProductId]);

  const updateSelectedIds = useCallback(
    (updater) => {
      setSelectionState((prev) => {
        const baseIds =
          prev.scopeKey === scopeKey && Array.isArray(prev.ids)
            ? prev.ids
            : pickInitialProducts(products, urlProductId);
        const nextIds =
          typeof updater === 'function' ? updater(baseIds) : updater;
        return { scopeKey, ids: nextIds };
      });
    },
    [scopeKey, products, urlProductId]
  );

  const maxProducts = useMemo(
    () => getPromoMaxProducts(layoutMode),
    [layoutMode]
  );

  const allSelectedProducts = useMemo(() => {
    const byId = new Map(products.map((p) => [String(p.id), p]));
    return selectedIds
      .map((id) => byId.get(String(id)))
      .filter(Boolean)
      .slice(0, MAX_PROMO_PRODUCTS);
  }, [products, selectedIds]);

  const selectedProducts = useMemo(
    () => allSelectedProducts.slice(0, maxProducts),
    [allSelectedProducts, maxProducts]
  );

  const pickerOptions = useMemo(() => {
    const chosenSet = new Set(selectedIds.map(String));
    return products
      .filter((p) => !chosenSet.has(String(p.id)))
      .map((p) => {
        const discount = calcDiscountPercent(p.original_price, p.price);
        const limitLabel = formatPurchaseLimitLabel(p);
        const parts = [formatRupiah(p.price)];
        if (p.unit) parts.push(`/ ${p.unit}`);
        if (discount > 0) parts.push(`· Hemat ${discount}%`);
        if (limitLabel) parts.push(`· ${limitLabel}`);
        if (p.stock_status === 'habis') parts.push('· Habis');
        return {
          value: p.id,
          label: p.name,
          sublabel: parts.join(' '),
        };
      });
  }, [products, selectedIds]);

  const formatSpec = useMemo(() => getPromoFormatSpec(formatId), [formatId]);
  const catalogUrl = useMemo(
    () => buildVillageCatalogUrl(resolvedVillage),
    [resolvedVillage]
  );

  // Keep imageCache bounded to active products + logo + QR to prevent RAM bloat
  useEffect(() => {
    const keepKeys = showLogo ? [`logo:${DEFAULT_COOPERATIVE_LOGO_SRC}`] : [];
    if (showQr && catalogUrl) {
      keepKeys.push(`qr:${catalogUrl}`);
    }
    for (const product of allSelectedProducts) {
      const override = localPhotoOverrides[product.id] || '';
      const rawUrl = String(product?.image_url ?? '').trim();
      if (override) {
        keepKeys.push(`override:${product.id}:${override}`);
      } else if (rawUrl) {
        keepKeys.push(`prod:${rawUrl}`);
      }
    }
    prunePosterImageCache(imageCacheRef.current, keepKeys, 14);
  }, [allSelectedProducts, localPhotoOverrides, catalogUrl, showQr, showLogo]);

  // Render canvas only when mounted (desktop inline or mobile preview modal open)
  useEffect(() => {
    if (!canvasNode || selectedProducts.length === 0) {
      lastRenderedCanvasRef.current = null;
      return undefined;
    }

    let active = true;
    const currentEpoch = ++renderEpochRef.current;
    const delayMs = lastRenderedCanvasRef.current === canvasNode ? 60 : 0;
    lastRenderedCanvasRef.current = canvasNode;

    const timer = setTimeout(() => {
      setIsRendering(true);
      renderPromoPoster(canvasNode, {
        village: resolvedVillage,
        products: selectedProducts,
        formatId,
        styleId,
        layoutMode,
        headline,
        subtitle,
        footerNote,
        showQr: showQr && Boolean(catalogUrl),
        showWhatsapp,
        showLogo,
        localPhotoOverrides,
        imageCache: imageCacheRef.current,
      })
        .then((res) => {
          if (!active || currentEpoch !== renderEpochRef.current) return;
          setCorsBlockedIds(res?.corsBlockedProductIds || []);
        })
        .catch(() => {})
        .finally(() => {
          if (active && currentEpoch === renderEpochRef.current) {
            setIsRendering(false);
          }
        });
    }, delayMs);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [
    canvasNode,
    resolvedVillage,
    selectedProducts,
    formatId,
    styleId,
    layoutMode,
    headline,
    subtitle,
    footerNote,
    showQr,
    showWhatsapp,
    showLogo,
    catalogUrl,
    localPhotoOverrides,
  ]);

  const handleAddProduct = (e) => {
    const nextId = e?.target?.value;
    if (!nextId) return;
    updateSelectedIds((prev) => {
      if (
        prev.some((id) => String(id) === String(nextId)) ||
        prev.length >= maxProducts
      ) {
        return prev;
      }
      return [...prev, nextId];
    });
    setActionError('');
  };

  const handleClearLocalPhoto = (productId) => {
    localPhotoEpochRef.current[productId] =
      (localPhotoEpochRef.current[productId] || 0) + 1;
    setLocalPhotoOverrides((prev) => {
      const prevUrl = prev[productId];
      if (!prevUrl) return prev;
      if (localObjectUrlsRef.current.has(prevUrl)) {
        try {
          URL.revokeObjectURL(prevUrl);
        } catch {
          // ignore
        }
        localObjectUrlsRef.current.delete(prevUrl);
      }
      const next = { ...prev };
      delete next[productId];
      return next;
    });
  };

  const handleRemoveProduct = (productId) => {
    handleClearLocalPhoto(productId);
    updateSelectedIds((prev) =>
      prev.filter((id) => String(id) !== String(productId))
    );
  };

  const handleMoveProduct = (index, direction) => {
    const target = index + direction;
    if (target < 0 || target >= allSelectedProducts.length) return;
    const reordered = allSelectedProducts.map((p) => p.id);
    const temp = reordered[index];
    reordered[index] = reordered[target];
    reordered[target] = temp;
    updateSelectedIds(reordered);
  };

  const handleQuickFill = (mode) => {
    const available = products.filter((p) => p.stock_status !== 'habis');
    const pool = available.length > 0 ? available : products;
    let picked;
    if (mode === 'discount') {
      picked = pool.filter(
        (p) => calcDiscountPercent(p.original_price, p.price) > 0
      );
      if (picked.length === 0) picked = pool;
    } else {
      picked = pool.filter((p) => p.is_featured);
      if (picked.length === 0) picked = pool;
    }
    updateSelectedIds(picked.slice(0, maxProducts).map((p) => p.id));
    if (mode === 'discount') {
      setHeadline('HARGA HEMAT');
    } else {
      setHeadline('PRODUK UNGGULAN');
    }
  };

  const handlePickLocalPhoto = async (productId, file) => {
    if (!file || typeof URL?.createObjectURL !== 'function') return;
    const nextEpoch = (localPhotoEpochRef.current[productId] || 0) + 1;
    localPhotoEpochRef.current[productId] = nextEpoch;

    const objectUrl = await downscaleLocalPhotoForPoster(file, {
      maxSide: 800,
      quality: 0.88,
    });
    if (!objectUrl) return;

    if (
      !isMountedRef.current ||
      localPhotoEpochRef.current[productId] !== nextEpoch
    ) {
      if (typeof URL?.revokeObjectURL === 'function') {
        try {
          URL.revokeObjectURL(objectUrl);
        } catch {
          // ignore
        }
      }
      return;
    }

    localObjectUrlsRef.current.add(objectUrl);

    setLocalPhotoOverrides((prev) => {
      const prevUrl = prev[productId];
      if (prevUrl && localObjectUrlsRef.current.has(prevUrl)) {
        try {
          URL.revokeObjectURL(prevUrl);
        } catch {
          // ignore
        }
        localObjectUrlsRef.current.delete(prevUrl);
      }
      return { ...prev, [productId]: objectUrl };
    });
  };

  const handleDownload = async (ext) => {
    if (selectedProducts.length === 0 || !canvasRef.current) return;
    setActionError('');
    setIsDownloading(true);
    try {
      await renderPromoPoster(canvasRef.current, {
        village: resolvedVillage,
        products: selectedProducts,
        formatId,
        styleId,
        layoutMode,
        headline,
        subtitle,
        footerNote,
        showQr: showQr && Boolean(catalogUrl),
        showWhatsapp,
        showLogo,
        localPhotoOverrides,
        imageCache: imageCacheRef.current,
      });

      const filename = buildPromoPosterFilename({
        village: resolvedVillage,
        formatId,
        ext,
      });
      await downloadCanvasAsImage(canvasRef.current, {
        filename,
        mimeType: ext === 'jpg' ? 'image/jpeg' : 'image/png',
        quality: 0.92,
      });
    } catch (err) {
      setActionError(err?.message || 'Gagal mengunduh gambar poster.');
    } finally {
      setIsDownloading(false);
    }
  };

  const handleCopyCaption = async () => {
    const caption = buildPromoCaption({
      village: resolvedVillage,
      products: selectedProducts,
      layoutMode,
      headline,
      subtitle,
      footerNote,
      catalogUrl,
      showWhatsapp,
    });

    try {
      if (navigator?.clipboard?.writeText) {
        await navigator.clipboard.writeText(caption);
      }
      setCopiedCaption(true);
      setTimeout(() => setCopiedCaption(false), 2000);
    } catch {
      setActionError('Gagal menyalin caption ke clipboard.');
    }
  };

  const villageSelectOptions = useMemo(
    () =>
      (Array.isArray(villages) ? villages : []).map((v) => ({
        value: v.id,
        label: v.business_name || `KDKMP ${v.name}`,
      })),
    [villages]
  );

  const hasCorsNotice = corsBlockedIds.some((id) =>
    selectedProducts.some((p) => p.id === id)
  );

  const renderFormatStyleSelectors = () => (
    <>
      <div className="space-y-2">
        <h2 className="text-sm font-bold text-text">Ukuran Gambar</h2>
        <div
          role="group"
          aria-label="Ukuran Gambar"
          className="grid grid-cols-3 gap-2"
        >
          {PROMO_FORMATS.map((fmt) => {
            const active = formatId === fmt.id;
            return (
              <button
                key={fmt.id}
                type="button"
                aria-pressed={active}
                onClick={() => setFormatId(fmt.id)}
                className={`min-h-11 rounded-lg border px-2 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                  active
                    ? 'border-primary-700 bg-primary-700 text-white'
                    : 'border-border bg-surface text-text hover:bg-surface-3'
                }`}
              >
                {fmt.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="space-y-2">
        <h2 className="text-sm font-bold text-text">Gaya Desain</h2>
        <div className="grid grid-cols-3 gap-2">
          {PROMO_STYLES.map((st) => {
            const active = styleId === st.id;
            return (
              <button
                key={st.id}
                type="button"
                aria-pressed={active}
                onClick={() => setStyleId(st.id)}
                className={`min-h-11 rounded-lg border px-2 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                  active
                    ? 'border-primary-700 bg-primary-50 text-primary-700'
                    : 'border-border bg-surface text-text hover:bg-surface-3'
                }`}
              >
                {st.label}
              </button>
            );
          })}
        </div>
      </div>
    </>
  );

  const renderPreviewNotices = () => (
    <>
      {hasCorsNotice && (
        <p
          role="status"
          className="shrink-0 rounded-lg border border-border bg-warn-50 px-3 py-2 text-xs font-medium text-warn-700"
        >
          Sebagian foto produk eksternal diblokir oleh CORS browser. Gunakan tombol Foto Lokal pada produk terkait agar gambar tampil penuh saat diunduh.
        </p>
      )}

      {actionError && (
        <p
          role="alert"
          className="shrink-0 rounded-lg border border-primary-700 bg-primary-50 px-3 py-2 text-xs font-medium text-primary-700"
        >
          {actionError}
        </p>
      )}
    </>
  );

  const renderDesktopActionButtons = () => (
    <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
      <Button
        type="button"
        variant="primary"
        disabled={selectedProducts.length === 0 || isDownloading}
        onClick={() => handleDownload('png')}
        className="w-full"
      >
        <Download className="h-4 w-4" aria-hidden="true" />
        {isDownloading ? 'Menyiapkan...' : 'Unduh PNG'}
      </Button>
      <Button
        type="button"
        variant="secondary"
        disabled={selectedProducts.length === 0 || isDownloading}
        onClick={() => handleDownload('jpg')}
        className="w-full"
      >
        <Download className="h-4 w-4" aria-hidden="true" />
        Unduh JPG
      </Button>
      <Button
        type="button"
        variant="secondary"
        disabled={selectedProducts.length === 0}
        onClick={handleCopyCaption}
        className="w-full"
      >
        {copiedCaption ? (
          <>
            <Check className="h-4 w-4 text-ok-700" aria-hidden="true" />
            Tersalin
          </>
        ) : (
          <>
            <Copy className="h-4 w-4" aria-hidden="true" />
            Salin Caption
          </>
        )}
      </Button>
    </div>
  );

  const renderModalFooter = () => (
    <div className="grid grid-cols-[1fr_1fr_1.18fr] gap-1.5">
      <button
        type="button"
        disabled={selectedProducts.length === 0 || isDownloading}
        onClick={() => handleDownload('png')}
        className="inline-flex min-h-11 items-center justify-center gap-1 rounded-lg bg-primary-700 px-1.5 py-2 text-[11px] font-semibold text-white transition-colors hover:bg-primary-800 focus-visible:ring-2 focus-visible:ring-primary-600 focus-visible:ring-offset-1 outline-none disabled:pointer-events-none disabled:opacity-50 cursor-pointer sm:gap-1.5 sm:px-2.5 sm:text-xs"
      >
        <Download className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span className="truncate">
          {isDownloading ? 'Menyiapkan...' : 'Unduh PNG'}
        </span>
      </button>
      <button
        type="button"
        disabled={selectedProducts.length === 0 || isDownloading}
        onClick={() => handleDownload('jpg')}
        className="inline-flex min-h-11 items-center justify-center gap-1 rounded-lg border border-border bg-surface px-1.5 py-2 text-[11px] font-semibold text-text transition-colors hover:bg-surface-3 focus-visible:ring-2 focus-visible:ring-primary-600 focus-visible:ring-offset-1 outline-none disabled:pointer-events-none disabled:opacity-50 cursor-pointer sm:gap-1.5 sm:px-2.5 sm:text-xs"
      >
        <Download className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span className="truncate">Unduh JPG</span>
      </button>
      <button
        type="button"
        disabled={selectedProducts.length === 0}
        onClick={handleCopyCaption}
        className="inline-flex min-h-11 items-center justify-center gap-1 rounded-lg border border-border bg-surface px-1.5 py-2 text-[11px] font-semibold text-text transition-colors hover:bg-surface-3 focus-visible:ring-2 focus-visible:ring-primary-600 focus-visible:ring-offset-1 outline-none disabled:pointer-events-none disabled:opacity-50 cursor-pointer sm:gap-1.5 sm:px-2.5 sm:text-xs"
      >
        {copiedCaption ? (
          <>
            <Check className="h-3.5 w-3.5 shrink-0 text-ok-700" aria-hidden="true" />
            <span className="truncate">Tersalin</span>
          </>
        ) : (
          <>
            <Copy className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span className="truncate">Salin Caption</span>
          </>
        )}
      </button>
    </div>
  );

  const renderDesktopPreview = () => (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h2 className="text-sm font-bold text-text">Pratinjau Poster</h2>
          {isRendering && <Badge variant="mute">Memuat…</Badge>}
        </div>
        <span className="text-xs font-medium tabular-nums text-text-2">
          <Num value={formatSpec.width} /> × <Num value={formatSpec.height} /> px
        </span>
      </div>

      {selectedProducts.length === 0 ? (
        <EmptyState message="Pilih minimal 1 produk untuk melihat pratinjau poster." />
      ) : (
        <div className="flex items-center justify-center rounded-lg bg-surface-3 py-1">
          <canvas
            ref={setCanvasElement}
            width={formatSpec.width}
            height={formatSpec.height}
            aria-label="Pratinjau Poster Promo"
            style={{
              aspectRatio: `${formatSpec.width} / ${formatSpec.height}`,
            }}
            className="max-h-[560px] w-auto max-w-full rounded-lg border border-border bg-white shadow-sm"
          />
        </div>
      )}

      {renderPreviewNotices()}
      {renderDesktopActionButtons()}
    </>
  );

  return (
    <div className="space-y-4 pb-24 lg:pb-0">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h1 className="text-xl font-bold text-text md:text-2xl">
          Poster Promo
        </h1>

        {isSuperAdmin && villageSelectOptions.length > 0 && (
          <div className="w-full sm:w-72">
            <Select
              aria-label="Pilih KDKMP"
              value={activeVillageId || ''}
              onChange={(e) => setActiveVillageId?.(e.target.value)}
              options={villageSelectOptions}
            />
          </div>
        )}
      </div>

      {loadError && products.length === 0 ? (
        <EmptyState
          message={loadError}
          actionLabel="Coba lagi"
          onAction={handleRetryLoad}
        />
      ) : isLoading && products.length === 0 ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12" aria-busy="true">
          <div className="space-y-4 lg:col-span-5">
            <Skeleton className="h-56 w-full rounded-xl" />
            <Skeleton className="h-44 w-full rounded-xl" />
          </div>
          <div className="lg:col-span-7">
            <Skeleton className="h-[460px] w-full rounded-xl" />
          </div>
        </div>
      ) : products.length === 0 ? (
        <EmptyState message="Belum ada produk untuk dibuat poster promo." />
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
          {/* Controls */}
          <div className="space-y-4 lg:col-span-5">
            {/* Product Picker Card */}
            <section className="space-y-3 rounded-xl border border-border bg-surface p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-text">
                  Produk (<Num value={selectedProducts.length} />/
                  <Num value={maxProducts} />)
                </h2>
                <div className="flex flex-wrap items-center gap-1.5">
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => handleQuickFill('discount')}
                  >
                    <Tag className="h-3.5 w-3.5" aria-hidden="true" />
                    Promo Diskon
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => handleQuickFill('featured')}
                  >
                    <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                    Unggulan
                  </Button>
                </div>
              </div>

              <div
                role="group"
                aria-label="Mode tata letak produk"
                className="grid grid-cols-2 gap-2"
              >
                {PROMO_LAYOUT_MODES.map((mode) => {
                  const active = layoutMode === mode.id;
                  return (
                    <button
                      key={mode.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setLayoutMode(mode.id)}
                      className={`min-h-11 rounded-lg border px-2.5 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                        active
                          ? 'border-primary-700 bg-primary-50 text-primary-700'
                          : 'border-border bg-surface text-text hover:bg-surface-3'
                      }`}
                    >
                      {mode.label}
                    </button>
                  );
                })}
              </div>

              <SearchableSelect
                aria-label="Tambah produk ke poster"
                value=""
                onChange={handleAddProduct}
                disabled={allSelectedProducts.length >= maxProducts}
                options={pickerOptions}
                placeholder={
                  allSelectedProducts.length >= maxProducts
                    ? `Maksimal ${maxProducts} produk per poster`
                    : 'Tambah produk ke poster...'
                }
                searchPlaceholder="Cari nama produk..."
              />

              {allSelectedProducts.length > 0 && (
                <div
                  className={`space-y-2 ${
                    allSelectedProducts.length > 4
                      ? 'lg:max-h-[460px] lg:overflow-y-auto lg:pr-1'
                      : ''
                  }`}
                >
                  {allSelectedProducts.map((product, index) => {
                    const isOverLimit = index >= maxProducts;
                    const discount = calcDiscountPercent(
                      product.original_price,
                      product.price
                    );
                    const limitLabel = formatPurchaseLimitLabel(product);
                    const overrideUrl = localPhotoOverrides[product.id] || '';
                    const isCorsBlocked =
                      !overrideUrl && corsBlockedIds.includes(product.id);

                    return (
                      <div
                        key={product.id}
                        className={`flex flex-col gap-2 rounded-lg border p-2.5 ${
                          isOverLimit
                            ? 'border-border bg-surface-3/20 opacity-65'
                            : 'border-border bg-surface-3/40'
                        }`}
                      >
                        <div className="flex items-center gap-2.5">
                          <div className="h-12 w-12 shrink-0 overflow-hidden rounded-lg border border-border bg-white p-1">
                            {overrideUrl ? (
                              <img
                                src={overrideUrl}
                                alt={product.name}
                                className="h-full w-full object-contain"
                              />
                            ) : (
                              <ProductImage
                                src={product.image_url}
                                alt={product.name}
                                maxWidth={160}
                              />
                            )}
                          </div>

                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-semibold text-text">
                              {product.name}
                            </p>
                            <div className="flex flex-wrap items-center gap-1.5 text-xs">
                              <span className="font-bold text-primary-700">
                                <Money value={product.price} />
                              </span>
                              {product.unit && (
                                <span className="text-text-3">
                                  / {product.unit}
                                </span>
                              )}
                              {discount > 0 && (
                                <Badge variant="primary">
                                  -<Num value={discount} />%
                                </Badge>
                              )}
                              {limitLabel && (
                                <Badge variant="warn">{limitLabel}</Badge>
                              )}
                              {isOverLimit && (
                                <Badge variant="mute">Lewat batas</Badge>
                              )}
                            </div>
                          </div>

                          <div className="flex shrink-0 items-center gap-1">
                            {allSelectedProducts.length > 1 && (
                              <>
                                <button
                                  type="button"
                                  disabled={index === 0}
                                  onClick={() => handleMoveProduct(index, -1)}
                                  aria-label={`Naikkan ${product.name}`}
                                  className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg border border-border bg-surface text-text-2 hover:bg-surface-3 disabled:opacity-40 cursor-pointer md:min-h-9 md:min-w-9"
                                >
                                  <ArrowUp className="h-4 w-4" aria-hidden="true" />
                                </button>
                                <button
                                  type="button"
                                  disabled={index === allSelectedProducts.length - 1}
                                  onClick={() => handleMoveProduct(index, 1)}
                                  aria-label={`Turunkan ${product.name}`}
                                  className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg border border-border bg-surface text-text-2 hover:bg-surface-3 disabled:opacity-40 cursor-pointer md:min-h-9 md:min-w-9"
                                >
                                  <ArrowDown className="h-4 w-4" aria-hidden="true" />
                                </button>
                              </>
                            )}
                            <button
                              type="button"
                              onClick={() => handleRemoveProduct(product.id)}
                              aria-label={`Hapus ${product.name} dari poster`}
                              className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg text-primary-700 hover:bg-primary-50 cursor-pointer md:min-h-9 md:min-w-9"
                            >
                              <X className="h-4 w-4" aria-hidden="true" />
                            </button>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-2">
                          <label
                            className={`inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors md:min-h-9 ${
                              isCorsBlocked
                                ? 'border-warn-700 bg-warn-50 text-warn-700'
                                : 'border-border bg-surface text-text-2 hover:bg-surface-3'
                            }`}
                          >
                            <ImagePlus className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>
                              {overrideUrl
                                ? 'Ganti Foto Lokal'
                                : isCorsBlocked
                                  ? 'Pilih Foto Lokal (CORS)'
                                  : 'Pakai Foto Lokal'}
                            </span>
                            <input
                              type="file"
                              accept="image/*"
                              className="sr-only"
                              onChange={(e) => {
                                const file = e.target.files?.[0];
                                if (file) {
                                  handlePickLocalPhoto(product.id, file);
                                }
                                e.target.value = '';
                              }}
                            />
                          </label>

                          {overrideUrl && (
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              onClick={() => handleClearLocalPhoto(product.id)}
                            >
                              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                              Foto Katalog
                            </Button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Format & Visual Style Card */}
            <section className="space-y-4 rounded-xl border border-border bg-surface p-4">
              {renderFormatStyleSelectors()}
            </section>

            {/* Texts & Footer Toggles Card */}
            <section className="space-y-3 rounded-xl border border-border bg-surface p-4">
              <h2 className="text-sm font-bold text-text">Teks &amp; Footer</h2>

              <div className="space-y-2">
                <Input
                  label="Label Promo"
                  type="text"
                  maxLength={28}
                  value={headline}
                  onChange={(e) => setHeadline(e.target.value)}
                  placeholder="PROMO SPESIAL"
                />
                <div className="flex flex-wrap gap-1.5">
                  {PROMO_BADGE_PRESETS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setHeadline(preset)}
                      className={`min-h-11 md:min-h-9 rounded-full border px-3 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                        headline === preset
                          ? 'border-primary-700 bg-primary-50 text-primary-700'
                          : 'border-border bg-surface-3 text-text-2 hover:text-text'
                      }`}
                    >
                      {preset}
                    </button>
                  ))}
                </div>
              </div>

              <Input
                label="Subjudul / Periode"
                type="text"
                maxLength={48}
                value={subtitle}
                onChange={(e) => setSubtitle(e.target.value)}
                placeholder="Contoh: Berlaku 2 - 8 Desember"
              />

              <Input
                label="Catatan Bawah"
                type="text"
                maxLength={60}
                value={footerNote}
                onChange={(e) => setFooterNote(e.target.value)}
                placeholder="Contoh: Pesan mudah lewat Katalog Online"
              />

              <div className="grid grid-cols-1 gap-2 pt-1 sm:grid-cols-2">
                <button
                  type="button"
                  role="switch"
                  aria-checked={showLogo}
                  onClick={() => setShowLogo((prev) => !prev)}
                  className={`flex min-h-11 items-center justify-between rounded-lg border px-3 py-2 text-xs font-semibold transition-colors cursor-pointer sm:col-span-2 ${
                    showLogo
                      ? 'border-primary-700 bg-primary-50 text-primary-700'
                      : 'border-border bg-surface-3 text-text-2'
                  }`}
                >
                  <span>Logo Kopdes</span>
                  <span>{showLogo ? 'Aktif' : 'Nonaktif'}</span>
                </button>

                <button
                  type="button"
                  role="switch"
                  aria-checked={Boolean(showQr && catalogUrl)}
                  disabled={!catalogUrl}
                  onClick={() => setShowQr((prev) => !prev)}
                  className={`flex min-h-11 items-center justify-between rounded-lg border px-3 py-2 text-xs font-semibold transition-colors cursor-pointer disabled:cursor-not-allowed disabled:opacity-50 ${
                    showQr && catalogUrl
                      ? 'border-primary-700 bg-primary-50 text-primary-700'
                      : 'border-border bg-surface-3 text-text-2'
                  }`}
                >
                  <span>QR Katalog</span>
                  <span>{showQr && catalogUrl ? 'Aktif' : 'Nonaktif'}</span>
                </button>

                <button
                  type="button"
                  role="switch"
                  aria-checked={Boolean(showWhatsapp && resolvedVillage?.whatsapp_number)}
                  disabled={!resolvedVillage?.whatsapp_number}
                  onClick={() => setShowWhatsapp((prev) => !prev)}
                  className={`flex min-h-11 items-center justify-between rounded-lg border px-3 py-2 text-xs font-semibold transition-colors cursor-pointer disabled:cursor-not-allowed disabled:opacity-50 ${
                    showWhatsapp && resolvedVillage?.whatsapp_number
                      ? 'border-primary-700 bg-primary-50 text-primary-700'
                      : 'border-border bg-surface-3 text-text-2'
                  }`}
                >
                  <span>Nomor WhatsApp</span>
                  <span>
                    {showWhatsapp && resolvedVillage?.whatsapp_number
                      ? 'Aktif'
                      : 'Nonaktif'}
                  </span>
                </button>
              </div>
            </section>
          </div>

          {/* Desktop sticky preview (single canvas mounted only on >= lg) */}
          {isDesktopLg && (
            <section className="hidden space-y-3 rounded-xl border border-border bg-surface-3 p-4 lg:sticky lg:top-20 lg:col-span-7 lg:block">
              {renderDesktopPreview()}
            </section>
          )}
        </div>
      )}

      {products.length > 0 && (
        <div
          role="region"
          aria-label="Ringkasan pratinjau poster"
          className="fixed inset-x-0 bottom-14 z-20 border-t border-border bg-surface px-4 py-2.5 shadow-lg md:bottom-0 md:left-20 md:px-6 lg:hidden"
        >
          <div className="mx-auto flex max-w-6xl items-center justify-between gap-3">
            <div className="min-w-0 flex-1 truncate text-xs font-semibold text-text sm:text-sm">
              {selectedProducts.length === 0 ? (
                <span className="text-text-2">Pilih minimal 1 produk</span>
              ) : (
                <>
                  <Num
                    value={selectedProducts.length}
                    className="font-bold text-primary-700"
                  />{' '}
                  produk · {formatSpec.label}
                </>
              )}
            </div>
            <Button
              type="button"
              variant="primary"
              size="md"
              disabled={selectedProducts.length === 0}
              onClick={() => setIsPreviewOpen(true)}
              className="shrink-0"
            >
              <Eye className="h-4 w-4" aria-hidden="true" />
              <span>Lihat Pratinjau</span>
            </Button>
          </div>
        </div>
      )}

      <Sheet
        open={!isDesktopLg && isPreviewOpen}
        onClose={() => setIsPreviewOpen(false)}
        title="Pratinjau Poster"
        headerExtra={
          isRendering ? (
            <Badge variant="mute">Memuat…</Badge>
          ) : (
            <span className="shrink-0 text-xs font-medium tabular-nums text-text-2">
              <Num value={formatSpec.width} /> × <Num value={formatSpec.height} /> px
            </span>
          )
        }
        mobileFull
        bodyClassName="flex flex-col overflow-hidden bg-surface-3 p-2 md:p-3"
        footerClassName="px-3 py-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))] md:px-4"
        footer={renderModalFooter()}
      >
        <div className="flex min-h-0 w-full flex-1 flex-col gap-2">
          {selectedProducts.length === 0 ? (
            <div className="flex flex-1 items-center justify-center">
              <EmptyState message="Pilih minimal 1 produk untuk melihat pratinjau poster." />
            </div>
          ) : (
            <div className="relative min-h-0 w-full flex-1">
              <div className="absolute inset-0 flex items-center justify-center">
                <canvas
                  ref={setCanvasElement}
                  width={formatSpec.width}
                  height={formatSpec.height}
                  aria-label="Pratinjau Poster Promo"
                  style={{
                    aspectRatio: `${formatSpec.width} / ${formatSpec.height}`,
                  }}
                  className="h-auto max-h-full w-auto max-w-full rounded-lg border border-border bg-white shadow-sm"
                />
              </div>
            </div>
          )}
          {renderPreviewNotices()}
        </div>
      </Sheet>
    </div>
  );
}

export default AdminPromoPage;
