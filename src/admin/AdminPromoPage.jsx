import {
  useState,
  useEffect,
  useMemo,
  useRef,
  useCallback,
  useId,
} from 'react';
import { useInRouterContext, useLocation } from 'react-router';
import {
  ArrowDown,
  ArrowUp,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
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
  CATALOG_ORDER_PRESETS,
  MAX_PROMO_PRODUCTS,
  POSTER_MODES,
  PROMO_BADGE_PRESETS,
  PROMO_FORMATS,
  PROMO_HEADLINE_FONTS,
  PROMO_LAYOUT_MODES,
  PROMO_STYLES,
  buildPromoCaption,
  buildPromoPosterFilename,
  downscaleLocalPhotoForPoster,
  downloadCanvasAsImage,
  ensurePromoHeadlineFontsLoaded,
  getPosterModeSpec,
  getPromoFormatSpec,
  getPromoHeadlineFontSpec,
  getPromoMaxProducts,
  mergeCatalogOrderIds,
  moveCatalogOrderItem,
  orderCatalogProducts,
  paginateCatalogProducts,
  prunePosterImageCache,
  releasePosterImageCache,
  renderPromoPoster,
  sortCatalogOrderIds,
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

export function PromoFontSelect({
  label = 'Gaya Huruf Label Promo',
  value = 'standard',
  previewText = 'PROMO SPESIAL',
  onChange,
  initialOpen = false,
}) {
  const selectId = useId();
  const [isOpen, setIsOpen] = useState(Boolean(initialOpen));
  const containerRef = useRef(null);
  const selected = getPromoHeadlineFontSpec(value);
  const sampleText = String(previewText ?? '').trim() || 'PROMO SPESIAL';

  useEffect(() => {
    if (!isOpen) return undefined;
    const handleClickOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setIsOpen(false);
      }
    };
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  return (
    <div ref={containerRef} className="relative w-full">
      {label && (
        <label
          htmlFor={selectId}
          className="mb-1.5 block text-sm font-medium text-text"
        >
          {label}
        </label>
      )}
      <button
        id={selectId}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        onClick={() => setIsOpen((prev) => !prev)}
        className="flex min-h-11 w-full items-center justify-between gap-2 rounded-lg border border-border bg-surface px-3.5 py-2 text-left transition outline-none hover:bg-surface-3 focus-visible:border-primary-700 focus-visible:ring-1 focus-visible:ring-primary-700 cursor-pointer"
      >
        <div className="min-w-0 flex-1">
          <span
            style={{
              fontFamily: selected.fontFamily,
              fontWeight: selected.fontWeight,
            }}
            className="block truncate text-sm leading-snug text-text"
          >
            {selected.label}
          </span>
          <span className="block truncate text-[11px] font-medium text-text-3">
            {selected.fontName} · {selected.hint}
          </span>
        </div>
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-text-3 transition-transform duration-200 ${
            isOpen ? 'rotate-180 text-primary-700' : ''
          }`}
          aria-hidden="true"
        />
      </button>

      {isOpen && (
        <div
          role="listbox"
          aria-label={label}
          className="absolute z-30 mt-1 max-h-72 w-full overflow-y-auto divide-y divide-border/50 rounded-lg border border-border bg-surface p-1 shadow-lg"
        >
          {PROMO_HEADLINE_FONTS.map((opt) => {
            const isSelected = opt.id === selected.id;
            return (
              <button
                key={opt.id}
                type="button"
                role="option"
                aria-selected={isSelected}
                onClick={() => {
                  onChange?.(opt.id);
                  setIsOpen(false);
                }}
                className={`flex min-h-11 w-full items-center justify-between gap-2 rounded-md px-3 py-2 text-left transition-colors cursor-pointer ${
                  isSelected
                    ? 'bg-primary-50 text-primary-700'
                    : 'text-text hover:bg-surface-3'
                }`}
              >
                <div className="min-w-0 flex-1">
                  <span
                    style={{
                      fontFamily: opt.fontFamily,
                      fontWeight: opt.fontWeight,
                    }}
                    className={`block truncate text-base leading-snug ${
                      isSelected ? 'text-primary-700' : 'text-text'
                    }`}
                  >
                    {sampleText}
                  </span>
                  <span className="block truncate text-[11px] font-medium text-text-2">
                    {opt.label} ({opt.fontName}) · {opt.hint}
                  </span>
                </div>
                {isSelected && (
                  <Check
                    className="h-4 w-4 shrink-0 text-primary-700"
                    aria-hidden="true"
                  />
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function AdminPromoPage({
  initialProducts = null,
  initialVillage = null,
  initialPreselectedProductId = '',
  initialPosterMode = '',
  initialLayoutMode = 'brochure',
  initialSelectedIds = null,
  initialIsDesktopLg = null,
  initialPreviewOpen = false,
  initialShowLogo = true,
  initialShowCatalogProducts = false,
  initialCatalogOrderIds = null,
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

  const urlPosterMode = useMemo(() => {
    if (initialPosterMode) return getPosterModeSpec(initialPosterMode).id;
    if (!routerSearch) return 'promo';
    const rawMode = new URLSearchParams(routerSearch).get('mode');
    return rawMode === 'katalog' || rawMode === 'catalog' ? 'catalog' : 'promo';
  }, [initialPosterMode, routerSearch]);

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
  const [posterMode, setPosterMode] = useState(urlPosterMode);
  const [catalogCategoryId, setCatalogCategoryId] = useState('');
  const [hideOutOfStock, setHideOutOfStock] = useState(false);
  const [catalogOrderState, setCatalogOrderState] = useState(() => ({
    scopeKey: activeVillageId || '',
    preset: Array.isArray(initialCatalogOrderIds) ? 'custom' : 'default',
    ids: Array.isArray(initialCatalogOrderIds) ? initialCatalogOrderIds : null,
  }));
  const [catalogPageIndex, setCatalogPageIndex] = useState(0);
  const [showCatalogProducts, setShowCatalogProducts] = useState(() =>
    Boolean(initialShowCatalogProducts)
  );
  const [downloadProgress, setDownloadProgress] = useState(null);

  const [formatId, setFormatId] = useState('feed');
  const [styleId, setStyleId] = useState('red-spotlight');
  const [layoutMode, setLayoutMode] = useState(initialLayoutMode);
  const [headline, setHeadline] = useState(() =>
    urlPosterMode === 'catalog' ? 'KATALOG PRODUK' : 'PROMO SPESIAL'
  );
  const [headlineFontId, setHeadlineFontId] = useState('standard');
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

  // Preload curated poster headline display fonts when opening /admin/promosi
  useEffect(() => {
    void ensurePromoHeadlineFontsLoaded();
  }, []);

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

  const isCatalogMode = posterMode === 'catalog';

  const catalogCategoryOptions = useMemo(() => {
    const map = new Map();
    for (const p of products) {
      const cid = String(p?.category_id ?? '').trim();
      const cname = String(
        p?.category_name ?? p?.categories?.name ?? ''
      ).trim();
      if (cid && cname && !map.has(cid)) {
        map.set(cid, cname);
      }
    }
    const opts = [{ value: '', label: 'Semua Kategori' }];
    for (const [value, label] of map.entries()) {
      opts.push({ value, label });
    }
    return opts;
  }, [products]);

  const effectiveCategoryId = useMemo(
    () =>
      catalogCategoryOptions.some((o) => o.value === catalogCategoryId)
        ? catalogCategoryId
        : '',
    [catalogCategoryOptions, catalogCategoryId]
  );

  const hasOutOfStockProducts = useMemo(
    () => products.some((p) => p.stock_status === 'habis'),
    [products]
  );

  const catalogScopeKey = activeVillageId || '';
  const activeCatalogOrder = useMemo(() => {
    if (
      catalogOrderState.scopeKey === catalogScopeKey &&
      (Array.isArray(catalogOrderState.ids) ||
        catalogOrderState.preset !== 'default')
    ) {
      return {
        preset: catalogOrderState.preset,
        ids: catalogOrderState.ids,
      };
    }
    return { preset: 'default', ids: null };
  }, [catalogOrderState, catalogScopeKey]);

  const orderedAllCatalogProducts = useMemo(
    () => orderCatalogProducts(products, activeCatalogOrder.ids),
    [products, activeCatalogOrder.ids]
  );

  const filterCatalogList = useCallback(
    (list) => {
      let next = list;
      if (effectiveCategoryId) {
        next = next.filter(
          (p) => String(p.category_id ?? '') === effectiveCategoryId
        );
      }
      if (hideOutOfStock) {
        next = next.filter((p) => p.stock_status !== 'habis');
      }
      return next;
    },
    [effectiveCategoryId, hideOutOfStock]
  );

  const catalogProducts = useMemo(
    () => filterCatalogList(orderedAllCatalogProducts),
    [filterCatalogList, orderedAllCatalogProducts]
  );

  const catalogPages = useMemo(
    () => paginateCatalogProducts(catalogProducts, formatId),
    [catalogProducts, formatId]
  );

  const catalogPageSlices = useMemo(() => {
    const slices = [];
    let offset = 0;
    for (let pageIdx = 0; pageIdx < catalogPages.length; pageIdx += 1) {
      const pageItems = catalogPages[pageIdx];
      slices.push({ pageIdx, startIndex: offset, items: pageItems });
      offset += pageItems.length;
    }
    return slices;
  }, [catalogPages]);

  const catalogOrderOptions = useMemo(() => {
    const opts = CATALOG_ORDER_PRESETS.map((preset) => ({
      value: preset.id,
      label: preset.label,
    }));
    if (activeCatalogOrder.preset === 'custom') {
      opts.push({ value: 'custom', label: 'Urutan Sendiri' });
    }
    return opts;
  }, [activeCatalogOrder.preset]);

  const isCustomCatalogOrder =
    activeCatalogOrder.preset !== 'default' ||
    Array.isArray(activeCatalogOrder.ids);

  const totalPages = isCatalogMode ? catalogPages.length : 1;
  const safePageIndex = isCatalogMode
    ? Math.min(catalogPageIndex, Math.max(0, totalPages - 1))
    : 0;
  const activePageNumber = safePageIndex + 1;

  const activeProducts = useMemo(
    () =>
      isCatalogMode ? catalogPages[safePageIndex] || [] : selectedProducts,
    [isCatalogMode, catalogPages, safePageIndex, selectedProducts]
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

  const buildKeepKeys = useCallback(
    (targetProducts) => {
      const keepKeys = showLogo ? [`logo:${DEFAULT_COOPERATIVE_LOGO_SRC}`] : [];
      if (showQr && catalogUrl) {
        keepKeys.push(`qr:${catalogUrl}`);
      }
      for (const product of targetProducts) {
        const override = localPhotoOverrides[product.id] || '';
        const rawUrl = String(product?.image_url ?? '').trim();
        if (override) {
          keepKeys.push(`override:${product.id}:${override}`);
        } else if (rawUrl) {
          keepKeys.push(`prod:${rawUrl}`);
        }
      }
      return keepKeys;
    },
    [showLogo, showQr, catalogUrl, localPhotoOverrides]
  );

  // Keep imageCache bounded to active products + logo + QR to prevent RAM bloat
  useEffect(() => {
    const cacheProducts = isCatalogMode ? activeProducts : allSelectedProducts;
    prunePosterImageCache(
      imageCacheRef.current,
      buildKeepKeys(cacheProducts),
      Math.max(22, cacheProducts.length + 4)
    );
  }, [isCatalogMode, activeProducts, allSelectedProducts, buildKeepKeys]);

  // Render canvas only when mounted (desktop inline or mobile preview modal open)
  useEffect(() => {
    if (!canvasNode || activeProducts.length === 0) {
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
        products: activeProducts,
        formatId,
        styleId,
        posterMode,
        layoutMode,
        pageNumber: activePageNumber,
        totalPages,
        headline,
        headlineFontId,
        subtitle,
        footerNote,
        showQr: showQr && Boolean(catalogUrl),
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
    activeProducts,
    formatId,
    styleId,
    posterMode,
    layoutMode,
    activePageNumber,
    totalPages,
    headline,
    headlineFontId,
    subtitle,
    footerNote,
    showQr,
    showLogo,
    catalogUrl,
    localPhotoOverrides,
  ]);

  const handleChangePosterMode = (nextMode) => {
    if (nextMode === posterMode) return;
    setPosterMode(nextMode);
    setCatalogPageIndex(0);
    setActionError('');
    if (nextMode === 'catalog' && headline === 'PROMO SPESIAL') {
      setHeadline('KATALOG PRODUK');
    } else if (nextMode === 'promo' && headline === 'KATALOG PRODUK') {
      setHeadline('PROMO SPESIAL');
    }
  };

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

  const handleChangeCatalogSortPreset = (e) => {
    const nextPreset = e?.target?.value || 'default';
    if (nextPreset === 'custom') return;
    if (nextPreset === 'default') {
      setCatalogOrderState({
        scopeKey: catalogScopeKey,
        preset: 'default',
        ids: null,
      });
      setCatalogPageIndex(0);
      return;
    }
    const nextIds = sortCatalogOrderIds(products, nextPreset);
    setCatalogOrderState({
      scopeKey: catalogScopeKey,
      preset: nextPreset,
      ids: nextIds,
    });
    setCatalogPageIndex(0);
  };

  const handleResetCatalogOrder = () => {
    setCatalogOrderState({
      scopeKey: catalogScopeKey,
      preset: 'default',
      ids: null,
    });
    setCatalogPageIndex(0);
  };

  const handleMoveCatalogProductTo = (productId, targetFilteredIndex) => {
    const baseFullIds = mergeCatalogOrderIds(products, activeCatalogOrder.ids);
    const visibleIds = catalogProducts.map((p) => p.id);
    const nextFullIds = moveCatalogOrderItem(
      baseFullIds,
      visibleIds,
      productId,
      targetFilteredIndex
    );
    const changed =
      nextFullIds.length === baseFullIds.length &&
      nextFullIds.some((id, idx) => String(id) !== String(baseFullIds[idx]));
    if (!changed) return;

    setCatalogOrderState({
      scopeKey: catalogScopeKey,
      preset: 'custom',
      ids: nextFullIds,
    });

    const filteredNext = filterCatalogList(
      orderCatalogProducts(products, nextFullIds)
    );
    const nextPages = paginateCatalogProducts(filteredNext, formatId);
    const nextPageIdx = nextPages.findIndex((page) =>
      page.some((p) => String(p.id) === String(productId))
    );
    if (nextPageIdx >= 0) {
      setCatalogPageIndex(nextPageIdx);
    }
  };

  const handleMoveCatalogProduct = (productId, direction) => {
    const currentIndex = catalogProducts.findIndex(
      (p) => String(p.id) === String(productId)
    );
    if (currentIndex === -1) return;
    handleMoveCatalogProductTo(productId, currentIndex + direction);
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
    if (activeProducts.length === 0 || !canvasNode) return;
    setActionError('');
    setIsDownloading(true);
    try {
      await renderPromoPoster(canvasNode, {
        village: resolvedVillage,
        products: activeProducts,
        formatId,
        styleId,
        posterMode,
        layoutMode,
        pageNumber: activePageNumber,
        totalPages,
        headline,
        headlineFontId,
        subtitle,
        footerNote,
        showQr: showQr && Boolean(catalogUrl),
        showLogo,
        localPhotoOverrides,
        imageCache: imageCacheRef.current,
      });

      const filename = buildPromoPosterFilename({
        village: resolvedVillage,
        formatId,
        ext,
        posterMode,
        pageNumber: activePageNumber,
        totalPages,
      });
      await downloadCanvasAsImage(canvasNode, {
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

  const handleDownloadAll = async (ext) => {
    if (!isCatalogMode || catalogPages.length === 0) return;
    if (catalogPages.length === 1) {
      await handleDownload(ext);
      return;
    }

    setActionError('');
    setIsDownloading(true);
    const hasTempCanvas = typeof document?.createElement === 'function';
    const exportCanvas = hasTempCanvas
      ? document.createElement('canvas')
      : canvasNode;

    if (!exportCanvas) {
      setIsDownloading(false);
      return;
    }

    try {
      for (let i = 0; i < catalogPages.length; i += 1) {
        if (!isMountedRef.current) break;
        const pageNo = i + 1;
        setDownloadProgress({ current: pageNo, total: catalogPages.length });
        await renderPromoPoster(exportCanvas, {
          village: resolvedVillage,
          products: catalogPages[i],
          formatId,
          styleId,
          posterMode: 'catalog',
          layoutMode: 'catalog',
          pageNumber: pageNo,
          totalPages: catalogPages.length,
          headline,
          headlineFontId,
          subtitle,
          footerNote,
          showQr: showQr && Boolean(catalogUrl),
          showLogo,
          localPhotoOverrides,
          imageCache: imageCacheRef.current,
        });

        const filename = buildPromoPosterFilename({
          village: resolvedVillage,
          formatId,
          ext,
          posterMode: 'catalog',
          pageNumber: pageNo,
          totalPages: catalogPages.length,
        });
        await downloadCanvasAsImage(exportCanvas, {
          filename,
          mimeType: ext === 'jpg' ? 'image/jpeg' : 'image/png',
          quality: 0.92,
        });

        if (i < catalogPages.length - 1) {
          await new Promise((resolve) => setTimeout(resolve, 220));
        }
      }
    } catch (err) {
      setActionError(err?.message || 'Gagal mengunduh semua gambar katalog.');
    } finally {
      if (hasTempCanvas && exportCanvas) {
        exportCanvas.width = 0;
        exportCanvas.height = 0;
      }
      prunePosterImageCache(
        imageCacheRef.current,
        buildKeepKeys(activeProducts),
        Math.max(22, activeProducts.length + 4)
      );
      setDownloadProgress(null);
      setIsDownloading(false);
    }
  };

  const handleCopyCaption = async () => {
    const caption = buildPromoCaption({
      village: resolvedVillage,
      products: isCatalogMode ? catalogProducts : selectedProducts,
      posterMode,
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
    activeProducts.some((p) => p.id === id)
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
        <div className="grid grid-cols-2 gap-2">
          {PROMO_STYLES.map((st, idx) => {
            const active = styleId === st.id;
            const isOddLast =
              PROMO_STYLES.length % 2 === 1 && idx === PROMO_STYLES.length - 1;
            return (
              <button
                key={st.id}
                type="button"
                aria-pressed={active}
                onClick={() => setStyleId(st.id)}
                className={`min-h-11 rounded-lg border px-2 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                  isOddLast ? 'col-span-2' : ''
                } ${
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

  const isMultiPage = isCatalogMode && totalPages > 1;
  const emptyPreviewMessage = isCatalogMode
    ? 'Tidak ada produk yang cocok untuk dibuat katalog.'
    : 'Pilih minimal 1 produk untuk melihat pratinjau poster.';

  const renderPageSwitcher = ({ compact = false } = {}) => {
    if (!isMultiPage) return null;
    return (
      <div
        role="navigation"
        aria-label="Halaman poster katalog"
        className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-surface ${
          compact ? 'px-2 py-1.5' : 'px-3 py-2'
        }`}
      >
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={safePageIndex === 0}
            onClick={() => setCatalogPageIndex((prev) => Math.max(0, prev - 1))}
            aria-label="Poster sebelumnya"
            className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg border border-border bg-surface text-text hover:bg-surface-3 disabled:opacity-40 cursor-pointer md:min-h-9 md:min-w-9"
          >
            <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          </button>

          <span className="px-1.5 text-xs font-semibold tabular-nums text-text">
            Hal. <Num value={activePageNumber} /> / <Num value={totalPages} />
          </span>

          <button
            type="button"
            disabled={safePageIndex >= totalPages - 1}
            onClick={() =>
              setCatalogPageIndex((prev) =>
                Math.min(totalPages - 1, Math.max(0, prev) + 1)
              )
            }
            aria-label="Poster berikutnya"
            className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg border border-border bg-surface text-text hover:bg-surface-3 disabled:opacity-40 cursor-pointer md:min-h-9 md:min-w-9"
          >
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <button
          type="button"
          disabled={isDownloading || activeProducts.length === 0}
          onClick={() => handleDownload('png')}
          className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-border bg-surface px-2.5 py-1.5 text-xs font-semibold text-text hover:bg-surface-3 disabled:opacity-50 cursor-pointer md:min-h-9"
        >
          <Download className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>
            Unduh Hal. <Num value={activePageNumber} />
          </span>
        </button>
      </div>
    );
  };

  const renderSelectedProductItem = (
    product,
    {
      index = 0,
      totalCount = allSelectedProducts.length,
      editableOrder = false,
      allowRemove = true,
      showPositionSelect = false,
      onMove = null,
      onMoveTo = null,
    } = {}
  ) => {
    const isOverLimit = !isCatalogMode && editableOrder && index >= maxProducts;
    const discount = calcDiscountPercent(product.original_price, product.price);
    const limitLabel = formatPurchaseLimitLabel(product);
    const overrideUrl = localPhotoOverrides[product.id] || '';
    const isCorsBlocked = !overrideUrl && corsBlockedIds.includes(product.id);

    const reorderButtons = totalCount > 1 && (
      <>
        <button
          type="button"
          disabled={index === 0}
          onClick={() => (onMove ? onMove(-1) : handleMoveProduct(index, -1))}
          aria-label={`Naikkan ${product.name}`}
          className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg border border-border bg-surface text-text-2 hover:bg-surface-3 disabled:opacity-40 cursor-pointer md:min-h-9 md:min-w-9"
        >
          <ArrowUp className="h-4 w-4" aria-hidden="true" />
        </button>
        <button
          type="button"
          disabled={index === totalCount - 1}
          onClick={() => (onMove ? onMove(1) : handleMoveProduct(index, 1))}
          aria-label={`Turunkan ${product.name}`}
          className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg border border-border bg-surface text-text-2 hover:bg-surface-3 disabled:opacity-40 cursor-pointer md:min-h-9 md:min-w-9"
        >
          <ArrowDown className="h-4 w-4" aria-hidden="true" />
        </button>
      </>
    );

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
                <span className="text-text-3">/ {product.unit}</span>
              )}
              {discount > 0 && (
                <Badge variant="primary">
                  -<Num value={discount} />%
                </Badge>
              )}
              {limitLabel && <Badge variant="warn">{limitLabel}</Badge>}
              {isOverLimit && <Badge variant="mute">Lewat batas</Badge>}
            </div>
          </div>

          {editableOrder && showPositionSelect && totalCount > 1 && (
            <select
              aria-label={`Posisi urutan ${product.name}`}
              value={index}
              onChange={(e) => onMoveTo?.(Number(e.target.value))}
              className="min-h-11 shrink-0 rounded-lg border border-border bg-surface px-2 text-xs font-bold tabular-nums text-text outline-none focus:border-primary-700 focus:ring-1 focus:ring-primary-700 cursor-pointer md:min-h-9"
            >
              {Array.from({ length: totalCount }, (_, posIdx) => (
                <option key={posIdx} value={posIdx}>
                  #{posIdx + 1}
                </option>
              ))}
            </select>
          )}

          {editableOrder && !showPositionSelect && (
            <div className="flex shrink-0 items-center gap-1">
              {reorderButtons}
              {allowRemove && (
                <button
                  type="button"
                  onClick={() => handleRemoveProduct(product.id)}
                  aria-label={`Hapus ${product.name} dari poster`}
                  className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg text-primary-700 hover:bg-primary-50 cursor-pointer md:min-h-9 md:min-w-9"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              )}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-2">
          {editableOrder && showPositionSelect && totalCount > 1 && (
            <div className="flex items-center gap-1">
              {reorderButtons}
            </div>
          )}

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
  };

  const renderDesktopActionButtons = () => (
    <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
      <Button
        type="button"
        variant="primary"
        disabled={activeProducts.length === 0 || isDownloading}
        onClick={() =>
          isMultiPage ? handleDownloadAll('png') : handleDownload('png')
        }
        className="w-full"
      >
        <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
        {isDownloading ? (
          downloadProgress ? (
            <>
              Mengunduh <Num value={downloadProgress.current} />/
              <Num value={downloadProgress.total} />…
            </>
          ) : (
            'Menyiapkan...'
          )
        ) : isMultiPage ? (
          <>
            Unduh Semua PNG (<Num value={totalPages} />)
          </>
        ) : (
          'Unduh PNG'
        )}
      </Button>
      <Button
        type="button"
        variant="secondary"
        disabled={activeProducts.length === 0 || isDownloading}
        onClick={() =>
          isMultiPage ? handleDownloadAll('jpg') : handleDownload('jpg')
        }
        className="w-full"
      >
        <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
        {isMultiPage ? (
          <>
            Unduh Semua JPG (<Num value={totalPages} />)
          </>
        ) : (
          'Unduh JPG'
        )}
      </Button>
      <Button
        type="button"
        variant="secondary"
        disabled={
          (isCatalogMode ? catalogProducts.length : activeProducts.length) === 0
        }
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

  const modalFooter = (
    <div className="grid grid-cols-[1fr_1fr_1.18fr] gap-1.5">
      <button
        type="button"
        disabled={activeProducts.length === 0 || isDownloading}
        onClick={() =>
          isMultiPage ? handleDownloadAll('png') : handleDownload('png')
        }
        className="inline-flex min-h-11 items-center justify-center gap-1 rounded-lg bg-primary-700 px-1.5 py-2 text-[11px] font-semibold text-white transition-colors hover:bg-primary-800 focus-visible:ring-2 focus-visible:ring-primary-600 focus-visible:ring-offset-1 outline-none disabled:pointer-events-none disabled:opacity-50 cursor-pointer sm:gap-1.5 sm:px-2.5 sm:text-xs"
      >
        <Download className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span className="truncate">
          {isDownloading ? (
            downloadProgress ? (
              <>
                <Num value={downloadProgress.current} />/
                <Num value={downloadProgress.total} />…
              </>
            ) : (
              'Menyiapkan...'
            )
          ) : isMultiPage ? (
            <>
              Semua PNG (<Num value={totalPages} />)
            </>
          ) : (
            'Unduh PNG'
          )}
        </span>
      </button>
      <button
        type="button"
        disabled={activeProducts.length === 0 || isDownloading}
        onClick={() =>
          isMultiPage ? handleDownloadAll('jpg') : handleDownload('jpg')
        }
        className="inline-flex min-h-11 items-center justify-center gap-1 rounded-lg border border-border bg-surface px-1.5 py-2 text-[11px] font-semibold text-text transition-colors hover:bg-surface-3 focus-visible:ring-2 focus-visible:ring-primary-600 focus-visible:ring-offset-1 outline-none disabled:pointer-events-none disabled:opacity-50 cursor-pointer sm:gap-1.5 sm:px-2.5 sm:text-xs"
      >
        <Download className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span className="truncate">
          {isMultiPage ? (
            <>
              Semua JPG (<Num value={totalPages} />)
            </>
          ) : (
            'Unduh JPG'
          )}
        </span>
      </button>
      <button
        type="button"
        disabled={
          (isCatalogMode ? catalogProducts.length : activeProducts.length) === 0
        }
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
          {isMultiPage && (
            <Badge variant="primary">
              Hal. <Num value={activePageNumber} />/<Num value={totalPages} />
            </Badge>
          )}
          {isRendering && <Badge variant="mute">Memuat…</Badge>}
        </div>
        <span className="text-xs font-medium tabular-nums text-text-2">
          <Num value={formatSpec.width} /> × <Num value={formatSpec.height} /> px
        </span>
      </div>

      {activeProducts.length === 0 ? (
        <EmptyState message={emptyPreviewMessage} />
      ) : (
        <div className="flex items-center justify-center rounded-lg bg-surface-3 py-1">
          <canvas
            ref={setCanvasElement}
            width={formatSpec.width}
            height={formatSpec.height}
            aria-label={
              isCatalogMode
                ? 'Pratinjau Poster Katalog Produk'
                : 'Pratinjau Poster Promo'
            }
            style={{
              aspectRatio: `${formatSpec.width} / ${formatSpec.height}`,
            }}
            className="max-h-[560px] w-auto max-w-full rounded-lg border border-border bg-white shadow-sm"
          />
        </div>
      )}

      {renderPageSwitcher()}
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
            {/* Poster Mode & Product Card */}
            <section className="space-y-3 rounded-xl border border-border bg-surface p-4">
              <div
                role="group"
                aria-label="Jenis poster"
                className="grid grid-cols-2 gap-2"
              >
                {POSTER_MODES.map((mode) => {
                  const active = posterMode === mode.id;
                  return (
                    <button
                      key={mode.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => handleChangePosterMode(mode.id)}
                      className={`min-h-11 rounded-lg border px-2.5 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                        active
                          ? 'border-primary-700 bg-primary-700 text-white'
                          : 'border-border bg-surface text-text hover:bg-surface-3'
                      }`}
                    >
                      {mode.label}
                    </button>
                  );
                })}
              </div>

              {isCatalogMode ? (
                <div className="space-y-3 border-t border-border/70 pt-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-sm font-bold text-text">
                      Semua Produk (<Num value={catalogProducts.length} />)
                    </h2>
                    <div className="flex items-center gap-1.5">
                      {isCustomCatalogOrder && (
                        <button
                          type="button"
                          onClick={handleResetCatalogOrder}
                          className="inline-flex min-h-11 items-center gap-1 rounded-lg border border-border bg-surface px-2.5 py-1 text-xs font-semibold text-text-2 hover:bg-surface-3 cursor-pointer md:min-h-8 md:px-2"
                        >
                          <RotateCcw className="h-3 w-3" aria-hidden="true" />
                          Reset Urutan
                        </button>
                      )}
                      <Badge variant="primary">
                        <Num value={totalPages} /> Poster
                      </Badge>
                    </div>
                  </div>

                  {catalogCategoryOptions.length > 2 && (
                    <Select
                      aria-label="Filter kategori katalog"
                      value={effectiveCategoryId}
                      onChange={(e) => {
                        setCatalogCategoryId(e.target.value);
                        setCatalogPageIndex(0);
                      }}
                      options={catalogCategoryOptions}
                    />
                  )}

                  {products.length > 1 && (
                    <Select
                      aria-label="Urutan produk katalog"
                      value={activeCatalogOrder.preset}
                      onChange={handleChangeCatalogSortPreset}
                      options={catalogOrderOptions}
                    />
                  )}

                  {hasOutOfStockProducts && (
                    <button
                      type="button"
                      role="switch"
                      aria-checked={hideOutOfStock}
                      onClick={() => {
                        setHideOutOfStock((prev) => !prev);
                        setCatalogPageIndex(0);
                      }}
                      className={`flex min-h-11 w-full items-center justify-between rounded-lg border px-3 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                        hideOutOfStock
                          ? 'border-primary-700 bg-primary-50 text-primary-700'
                          : 'border-border bg-surface-3 text-text-2'
                      }`}
                    >
                      <span>Sembunyikan produk habis</span>
                      <span>{hideOutOfStock ? 'Aktif' : 'Nonaktif'}</span>
                    </button>
                  )}

                  {catalogProducts.length > 0 && (
                    <div className="space-y-2">
                      <button
                        type="button"
                        aria-expanded={showCatalogProducts || hasCorsNotice}
                        onClick={() => setShowCatalogProducts((prev) => !prev)}
                        className="flex min-h-11 w-full items-center justify-between rounded-lg border border-border bg-surface px-3 py-2 text-xs font-semibold text-text-2 hover:bg-surface-3 cursor-pointer"
                      >
                        <span>
                          Atur Urutan Produk &amp; Foto Lokal (
                          <Num value={catalogProducts.length} />)
                        </span>
                        {showCatalogProducts || hasCorsNotice ? (
                          <ChevronUp className="h-4 w-4 shrink-0" aria-hidden="true" />
                        ) : (
                          <ChevronDown className="h-4 w-4 shrink-0" aria-hidden="true" />
                        )}
                      </button>

                      {(showCatalogProducts || hasCorsNotice) && (
                        <div className="space-y-2 lg:max-h-[420px] lg:overflow-y-auto lg:pr-1">
                          {catalogPageSlices.map((slice) => (
                            <div key={slice.pageIdx} className="space-y-2">
                              {catalogPageSlices.length > 1 && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setCatalogPageIndex(slice.pageIdx)
                                  }
                                  className={`flex min-h-11 w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-xs font-bold transition-colors cursor-pointer md:min-h-8 ${
                                    slice.pageIdx === safePageIndex
                                      ? 'bg-primary-50 text-primary-700'
                                      : 'bg-surface-3 text-text-2 hover:text-text'
                                  }`}
                                >
                                  <span>
                                    Halaman{' '}
                                    <Num value={slice.pageIdx + 1} />
                                  </span>
                                  <span>
                                    #<Num value={slice.startIndex + 1} />–#
                                    <Num
                                      value={
                                        slice.startIndex + slice.items.length
                                      }
                                    />
                                  </span>
                                </button>
                              )}
                              {slice.items.map((product, localIndex) =>
                                renderSelectedProductItem(product, {
                                  index: slice.startIndex + localIndex,
                                  totalCount: catalogProducts.length,
                                  editableOrder: catalogProducts.length > 1,
                                  allowRemove: false,
                                  showPositionSelect:
                                    catalogProducts.length > 1,
                                  onMove: (dir) =>
                                    handleMoveCatalogProduct(product.id, dir),
                                  onMoveTo: (targetIdx) =>
                                    handleMoveCatalogProductTo(
                                      product.id,
                                      targetIdx
                                    ),
                                })
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ) : (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/70 pt-3">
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
                      {allSelectedProducts.map((product, index) =>
                        renderSelectedProductItem(product, {
                          index,
                          editableOrder: true,
                        })
                      )}
                    </div>
                  )}
                </>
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
                  placeholder={isCatalogMode ? 'KATALOG PRODUK' : 'PROMO SPESIAL'}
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

              <PromoFontSelect
                label="Gaya Huruf Label Promo"
                value={headlineFontId}
                previewText={
                  headline || (isCatalogMode ? 'KATALOG PRODUK' : 'PROMO SPESIAL')
                }
                onChange={setHeadlineFontId}
              />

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
                  <span>Nomor WhatsApp (Caption)</span>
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
              {activeProducts.length === 0 ? (
                <span className="text-text-2">
                  {isCatalogMode
                    ? 'Tidak ada produk sesuai filter'
                    : 'Pilih minimal 1 produk'}
                </span>
              ) : isCatalogMode ? (
                <>
                  <Num
                    value={catalogProducts.length}
                    className="font-bold text-primary-700"
                  />{' '}
                  produk · <Num value={totalPages} /> poster · {formatSpec.label}
                </>
              ) : (
                <>
                  <Num
                    value={activeProducts.length}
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
              disabled={activeProducts.length === 0}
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
            <div className="flex shrink-0 items-center gap-1.5">
              {isMultiPage && (
                <Badge variant="primary">
                  <Num value={activePageNumber} />/<Num value={totalPages} />
                </Badge>
              )}
              <span className="shrink-0 text-xs font-medium tabular-nums text-text-2">
                <Num value={formatSpec.width} /> × <Num value={formatSpec.height} /> px
              </span>
            </div>
          )
        }
        mobileFull
        bodyClassName="flex flex-col overflow-hidden bg-surface-3 p-2 md:p-3"
        footerClassName="px-3 py-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))] md:px-4"
        footer={modalFooter}
      >
        <div className="flex min-h-0 w-full flex-1 flex-col gap-2">
          {activeProducts.length === 0 ? (
            <div className="flex flex-1 items-center justify-center">
              <EmptyState message={emptyPreviewMessage} />
            </div>
          ) : (
            <div className="relative min-h-0 w-full flex-1">
              <div className="absolute inset-0 flex items-center justify-center">
                <canvas
                  ref={setCanvasElement}
                  width={formatSpec.width}
                  height={formatSpec.height}
                  aria-label={
                    isCatalogMode
                      ? 'Pratinjau Poster Katalog Produk'
                      : 'Pratinjau Poster Promo'
                  }
                  style={{
                    aspectRatio: `${formatSpec.width} / ${formatSpec.height}`,
                  }}
                  className="h-auto max-h-full w-auto max-w-full rounded-lg border border-border bg-white shadow-sm"
                />
              </div>
            </div>
          )}
          {renderPageSwitcher({ compact: true })}
          {renderPreviewNotices()}
        </div>
      </Sheet>
    </div>
  );
}

export default AdminPromoPage;
