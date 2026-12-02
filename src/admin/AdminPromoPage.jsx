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
  Skeleton,
} from '../components/ui';
import { ProductImage } from '../components/ProductImage';
import { getAdminProducts, getAdminVillageSettings } from '../lib/api';
import { buildVillageCatalogUrl } from '../lib/catalogShare';
import { calcDiscountPercent, formatRupiah } from '../lib/format';
import {
  MAX_PROMO_PRODUCTS,
  PROMO_BADGE_PRESETS,
  PROMO_FORMATS,
  PROMO_STYLES,
  buildPromoCaption,
  buildPromoPosterFilename,
  downloadCanvasAsImage,
  getPromoFormatSpec,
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
    ids: initialProducts
      ? pickInitialProducts(initialProducts, urlProductId)
      : null,
  }));
  const [formatId, setFormatId] = useState('feed');
  const [styleId, setStyleId] = useState('red-spotlight');
  const [headline, setHeadline] = useState('PROMO SPESIAL');
  const [subtitle, setSubtitle] = useState('');
  const [footerNote, setFooterNote] = useState('');
  const [showQr, setShowQr] = useState(true);
  const [showWhatsapp, setShowWhatsapp] = useState(true);

  const [localPhotoOverrides, setLocalPhotoOverrides] = useState({});
  const [corsBlockedIds, setCorsBlockedIds] = useState([]);
  const [isRendering, setIsRendering] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);
  const [actionError, setActionError] = useState('');
  const [copiedCaption, setCopiedCaption] = useState(false);

  const canvasRef = useRef(null);
  const imageCacheRef = useRef(new Map());
  const localObjectUrlsRef = useRef(new Set());
  const renderEpochRef = useRef(0);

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

  // Cleanup cached blobs & local file object URLs on unmount
  useEffect(() => {
    const cache = imageCacheRef.current;
    const localUrls = localObjectUrlsRef.current;
    return () => {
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

  const selectedProducts = useMemo(() => {
    const byId = new Map(products.map((p) => [String(p.id), p]));
    return selectedIds
      .map((id) => byId.get(String(id)))
      .filter(Boolean)
      .slice(0, MAX_PROMO_PRODUCTS);
  }, [products, selectedIds]);

  const pickerOptions = useMemo(() => {
    const chosenSet = new Set(selectedIds.map(String));
    return products
      .filter((p) => !chosenSet.has(String(p.id)))
      .map((p) => {
        const discount = calcDiscountPercent(p.original_price, p.price);
        const parts = [formatRupiah(p.price)];
        if (p.unit) parts.push(`/ ${p.unit}`);
        if (discount > 0) parts.push(`· Hemat ${discount}%`);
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

  // Render canvas whenever poster options change (debounced slightly for smooth typing)
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || selectedProducts.length === 0) return undefined;

    let active = true;
    const currentEpoch = ++renderEpochRef.current;
    const timer = setTimeout(() => {
      setIsRendering(true);
      renderPromoPoster(canvas, {
        village: resolvedVillage,
        products: selectedProducts,
        formatId,
        styleId,
        headline,
        subtitle,
        footerNote,
        showQr: showQr && Boolean(catalogUrl),
        showWhatsapp,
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
    }, 60);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [
    resolvedVillage,
    selectedProducts,
    formatId,
    styleId,
    headline,
    subtitle,
    footerNote,
    showQr,
    showWhatsapp,
    catalogUrl,
    localPhotoOverrides,
  ]);

  const handleAddProduct = (e) => {
    const nextId = e?.target?.value;
    if (!nextId) return;
    updateSelectedIds((prev) => {
      if (prev.includes(nextId) || prev.length >= MAX_PROMO_PRODUCTS) {
        return prev;
      }
      return [...prev, nextId];
    });
    setActionError('');
  };

  const handleRemoveProduct = (productId) => {
    updateSelectedIds((prev) => prev.filter((id) => id !== productId));
  };

  const handleMoveProduct = (index, direction) => {
    updateSelectedIds((prev) => {
      const target = index + direction;
      if (target < 0 || target >= prev.length) return prev;
      const copy = [...prev];
      const temp = copy[index];
      copy[index] = copy[target];
      copy[target] = temp;
      return copy;
    });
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
    updateSelectedIds(picked.slice(0, MAX_PROMO_PRODUCTS).map((p) => p.id));
    if (mode === 'discount') {
      setHeadline('HARGA HEMAT');
    } else {
      setHeadline('PRODUK UNGGULAN');
    }
  };

  const handlePickLocalPhoto = (productId, file) => {
    if (!file || typeof URL?.createObjectURL !== 'function') return;
    const objectUrl = URL.createObjectURL(file);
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

  const handleClearLocalPhoto = (productId) => {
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
      const next = { ...prev };
      delete next[productId];
      return next;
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
        headline,
        subtitle,
        footerNote,
        showQr: showQr && Boolean(catalogUrl),
        showWhatsapp,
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

  return (
    <div className="space-y-4">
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
          {/* Preview & Download (first on mobile for instant check, sticky right on desktop) */}
          <section className="order-first space-y-3 rounded-xl border border-border bg-surface-3 p-3 sm:p-4 lg:order-last lg:col-span-7 lg:sticky lg:top-20">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-bold text-text">Pratinjau Poster</h2>
                {isRendering && (
                  <Badge variant="mute">Memuat…</Badge>
                )}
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
                  ref={canvasRef}
                  width={formatSpec.width}
                  height={formatSpec.height}
                  aria-label="Pratinjau Poster Promo"
                  style={{
                    aspectRatio: `${formatSpec.width} / ${formatSpec.height}`,
                  }}
                  className="max-h-[380px] w-auto max-w-full rounded-lg border border-border bg-white shadow-sm sm:max-h-[460px] lg:max-h-[560px]"
                />
              </div>
            )}

            {hasCorsNotice && (
              <p
                role="status"
                className="rounded-lg border border-border bg-warn-50 px-3 py-2 text-xs font-medium text-warn-700"
              >
                Sebagian foto produk eksternal diblokir oleh CORS browser. Gunakan tombol Foto Lokal pada produk terkait agar gambar tampil penuh saat diunduh.
              </p>
            )}

            {actionError && (
              <p
                role="alert"
                className="rounded-lg border border-primary-700 bg-primary-50 px-3 py-2 text-xs font-medium text-primary-700"
              >
                {actionError}
              </p>
            )}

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
          </section>

          {/* Controls */}
          <div className="order-last space-y-4 lg:order-first lg:col-span-5">
            {/* Product Picker Card */}
            <section className="space-y-3 rounded-xl border border-border bg-surface p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-text">
                  Produk (<Num value={selectedProducts.length} />/
                  <Num value={MAX_PROMO_PRODUCTS} />)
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

              <SearchableSelect
                aria-label="Tambah produk ke poster"
                value=""
                onChange={handleAddProduct}
                disabled={selectedProducts.length >= MAX_PROMO_PRODUCTS}
                options={pickerOptions}
                placeholder={
                  selectedProducts.length >= MAX_PROMO_PRODUCTS
                    ? 'Maksimal 4 produk per poster'
                    : 'Tambah produk ke poster...'
                }
                searchPlaceholder="Cari nama produk..."
              />

              {selectedProducts.length > 0 && (
                <div className="space-y-2">
                  {selectedProducts.map((product, index) => {
                    const discount = calcDiscountPercent(
                      product.original_price,
                      product.price
                    );
                    const overrideUrl = localPhotoOverrides[product.id] || '';
                    const isCorsBlocked =
                      !overrideUrl && corsBlockedIds.includes(product.id);

                    return (
                      <div
                        key={product.id}
                        className="flex flex-col gap-2 rounded-lg border border-border bg-surface-3/40 p-2.5"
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
                            </div>
                          </div>

                          <div className="flex shrink-0 items-center gap-1">
                            {selectedProducts.length > 1 && (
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
                                  disabled={index === selectedProducts.length - 1}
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
              <div className="space-y-2">
                <h2 className="text-sm font-bold text-text">Ukuran Gambar</h2>
                <div className="grid grid-cols-3 gap-2">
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
        </div>
      )}
    </div>
  );
}

export default AdminPromoPage;
