import { useState, useEffect, useMemo, useRef, useCallback, lazy, Suspense } from 'react';
import { Link, useParams, useSearchParams } from 'react-router';
import { ChevronRight } from 'lucide-react';
import { isReservedSlug } from '../config/reservedSlugs';
import { Button, EmptyState, Num } from '../components/ui';
import {
  StoreHeader,
  ProductCard,
  ProductDetailSheet,
  CatalogToolbar,
  CategorySidebar,
  FeaturedSection,
  CatalogSkeleton,
  slugifyCategory,
} from '../features/catalog';
import {
  CartProvider,
  CartSheet,
  FloatingCartBar,
  CartRevalidationBanner,
  useOptionalCart,
} from '../features/cart';
import {
  getVillageCatalog,
  getVillageLiveStatus,
  hasVillageLiveChanges,
  invalidateVillageCatalogCache,
  mergeVillageLivePatch,
  patchCachedVillage,
} from '../lib/publicApi';
import { useQuery } from '../lib/hooks/useQuery';
import { useDebouncedValue } from '../lib/hooks/useDebouncedValue';
import { useLiveClock } from '../lib/hooks/useLiveClock';
import { usePublicFreshness } from '../lib/hooks/usePublicFreshness';
import {
  SORT_OPTIONS,
  matchesProduct,
  sortProducts,
} from '../lib/search';
import { saveLastVisitedVillage } from '../lib/recentVillages';
import { getStoreClosedNoticeInfo } from '../lib/storeHours';
import { NotFoundPage } from './NotFoundPage';

const DEFAULT_DOCUMENT_TITLE = 'Katalog KDKMP Gresik';
const INITIAL_VISIBLE_PRODUCTS = 24;
const LOAD_MORE_STEP = 24;
const CATALOG_BUST_PREFIXES = ['catalog:', 'directory:'];

const loadCheckoutSheet = () => import('../features/checkout/CheckoutSheet');
const CheckoutSheet = lazy(loadCheckoutSheet);
const WaBlockedSheet = lazy(() =>
  loadCheckoutSheet().then((mod) => ({ default: mod.WaBlockedSheet }))
);

function matchesCategoryFilter(product, rawKat, matchedCategory = null) {
  if (!rawKat) return true;
  if (!product) return false;

  if (matchedCategory) {
    if (
      matchedCategory.id &&
      String(product.category_id ?? '') === String(matchedCategory.id)
    ) {
      return true;
    }
    if (
      matchedCategory.name &&
      String(product.category_name || product.category || '').toLowerCase() ===
        String(matchedCategory.name).toLowerCase()
    ) {
      return true;
    }
    return false;
  }

  const trimmed = String(rawKat).trim();
  const lower = trimmed.toLowerCase();
  const slug = slugifyCategory(trimmed);

  const prodCatId = String(product.category_id ?? '').trim();
  const prodCatName = String(
    product.category_name || product.category || ''
  ).trim();

  return (
    prodCatId === trimmed ||
    prodCatName.toLowerCase() === lower ||
    (Boolean(slug) && slugifyCategory(prodCatName) === slug)
  );
}

function CatalogPageShell({ children }) {
  const cart = useOptionalCart();
  const hasCartItems = Number(cart?.totalItems ?? 0) > 0;

  return (
    <div
      className={
        hasCartItems
          ? 'space-y-4 pb-24 md:space-y-5'
          : 'space-y-4 pb-6 md:space-y-5'
      }
    >
      {children}
    </div>
  );
}

function CatalogRevalidationNotice() {
  const cart = useOptionalCart();
  if (!cart?.revalidationNotice) return null;

  return (
    <CartRevalidationBanner
      notice={cart.revalidationNotice}
      onDismiss={cart.dismissNotice}
    />
  );
}

export function VillageCatalogPage({
  now,
  onAddProduct,
  onCheckout,
  cartPanel,
}) {
  const liveNow = useLiveClock({ enabled: !now });
  const effectiveNow = now ?? liveNow;

  const { kecamatan, desa } = useParams();
  const kecSlug = String(kecamatan ?? '').trim().toLowerCase();
  const desaSlug = String(desa ?? '').trim().toLowerCase();
  const isReserved =
    !kecSlug ||
    !desaSlug ||
    isReservedSlug(kecSlug) ||
    isReservedSlug(desaSlug);

  const [searchParams, setSearchParams] = useSearchParams();
  const urlQ = searchParams.get('q') ?? '';
  const urlKat = (searchParams.get('kat') ?? '').trim();
  const rawSort = (searchParams.get('sort') ?? 'ready').trim().toLowerCase();
  const sortBy = SORT_OPTIONS.some((opt) => opt.value === rawSort)
    ? rawSort
    : 'ready';

  const [searchInput, setSearchInput] = useState(urlQ);
  const [cartSheetOpen, setCartSheetOpen] = useState(false);
  const [checkoutSheetOpen, setCheckoutSheetOpen] = useState(false);
  const [waBlockedUrl, setWaBlockedUrl] = useState('');
  const [selectedProductId, setSelectedProductId] = useState(null);
  const [visibleState, setVisibleState] = useState({
    key: '',
    count: INITIAL_VISIBLE_PRODUCTS,
  });
  const debouncedSearch = useDebouncedValue(searchInput, 200);
  const lastSyncedQRef = useRef(urlQ);

  const handleOpenCart = useCallback(() => {
    setCartSheetOpen(true);
    void loadCheckoutSheet();
  }, []);

  useEffect(() => {
    if (urlQ !== lastSyncedQRef.current) {
      lastSyncedQRef.current = urlQ;
      setSearchInput(urlQ);
    }
  }, [urlQ]);

  useEffect(() => {
    const trimmed = debouncedSearch.trim();
    if (trimmed === lastSyncedQRef.current) return;

    lastSyncedQRef.current = trimmed;
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (trimmed) {
          next.set('q', trimmed);
        } else {
          next.delete('q');
        }
        return next;
      },
      { replace: true }
    );
  }, [debouncedSearch, setSearchParams]);

  const { data, error, isLoading, refetch, setData } = useQuery(
    async ({ force = false, onBackgroundUpdate } = {}) =>
      getVillageCatalog(kecSlug, desaSlug, {
        force,
        onRevalidate: (freshCatalog) => {
          if (freshCatalog) {
            onBackgroundUpdate?.(freshCatalog);
          }
        },
      }),
    [kecSlug, desaSlug],
    { enabled: !isReserved }
  );

  const isRouteDataMatched = useMemo(() => {
    if (!data?.village) return false;
    const loadedDesa = String(data.village.slug ?? '').trim().toLowerCase();
    const loadedKec = String(
      data.subdistrict?.slug ?? data.village.subdistrict_slug ?? ''
    )
      .trim()
      .toLowerCase();
    return loadedDesa === desaSlug && (!loadedKec || loadedKec === kecSlug);
  }, [data, kecSlug, desaSlug]);

  const village = isRouteDataMatched ? data?.village ?? null : null;
  const subdistrict = isRouteDataMatched ? data?.subdistrict ?? null : null;
  const categories = useMemo(
    () => (isRouteDataMatched ? data?.categories ?? [] : []),
    [data, isRouteDataMatched]
  );
  const products = useMemo(
    () => (isRouteDataMatched ? data?.products ?? [] : []),
    [data, isRouteDataMatched]
  );

  const villageRef = useRef(village);
  const productsCountRef = useRef(products.length);
  const routeKeyRef = useRef(`${kecSlug}:${desaSlug}`);

  useEffect(() => {
    villageRef.current = village;
    productsCountRef.current = products.length;
    routeKeyRef.current = `${kecSlug}:${desaSlug}`;
  }, [village, products.length, kecSlug, desaSlug]);

  const syncLiveVillageStatus = useCallback(async () => {
    if (isReserved || !kecSlug || !desaSlug) return;
    const targetRouteKey = `${kecSlug}:${desaSlug}`;
    try {
      const liveVillage = await getVillageLiveStatus(kecSlug, desaSlug);
      if (routeKeyRef.current !== targetRouteKey) return;

      if (!liveVillage || liveVillage.is_active === false) {
        invalidateVillageCatalogCache();
        await refetch({ force: true, background: true });
        return;
      }

      const currentVillage = villageRef.current;
      const currentProductsCount = productsCountRef.current;
      const countChanged =
        liveVillage.product_count !== undefined &&
        liveVillage.product_count !== null &&
        Number(liveVillage.product_count) !== currentProductsCount;

      if (hasVillageLiveChanges(currentVillage, liveVillage)) {
        patchCachedVillage(kecSlug, desaSlug, liveVillage);
        setData((prev) => {
          if (!prev?.village) return prev;
          if (String(prev.village.slug ?? '').trim().toLowerCase() !== desaSlug) {
            return prev;
          }
          return {
            ...prev,
            village: mergeVillageLivePatch(prev.village, liveVillage),
          };
        });
      }

      if (countChanged) {
        await refetch({ force: true, background: true });
      }
    } catch {
      // Abaikan gangguan jaringan saat sinkronisasi status latar belakang
    }
  }, [isReserved, kecSlug, desaSlug, refetch, setData]);

  const handleCrossTabCatalogUpdate = useCallback(() => {
    void refetch({ force: true, background: true });
  }, [refetch]);

  usePublicFreshness({
    enabled: !isReserved,
    hasData: isRouteDataMatched,
    cacheKey: kecSlug && desaSlug ? `catalog:${kecSlug}:${desaSlug}` : '',
    bustPrefixes: CATALOG_BUST_PREFIXES,
    mountStaleMs: 15_000,
    focusThrottleMs: 15_000,
    onSync: syncLiveVillageStatus,
    onStorageUpdate: handleCrossTabCatalogUpdate,
  });

  const handleOpenCheckout = useCallback(
    (payload) => {
      if (getStoreClosedNoticeInfo(village, effectiveNow).isClosed) {
        return;
      }
      setWaBlockedUrl('');
      setCartSheetOpen(false);
      setCheckoutSheetOpen(true);
      onCheckout?.(payload);
    },
    [onCheckout, village, effectiveNow]
  );

  useEffect(() => {
    if (!village || village.is_active === false) return;
    saveLastVisitedVillage({
      ...village,
      product_count: products.length,
    });
  }, [village, products.length]);

  useEffect(() => {
    if (!village?.business_name) return undefined;
    document.title = `${village.business_name} – ${DEFAULT_DOCUMENT_TITLE}`;
    return () => {
      document.title = DEFAULT_DOCUMENT_TITLE;
    };
  }, [village?.business_name]);

  const matchedCategory = useMemo(() => {
    if (!urlKat) return null;
    const lower = urlKat.toLowerCase();
    const slug = slugifyCategory(urlKat);
    return (
      categories.find(
        (cat) =>
          String(cat.id || '') === urlKat ||
          String(cat.name || '').toLowerCase() === lower ||
          (Boolean(slug) && slugifyCategory(cat.name) === slug)
      ) || null
    );
  }, [categories, urlKat]);

  const activeCategoryKey = matchedCategory
    ? slugifyCategory(matchedCategory.name) || String(matchedCategory.id || '')
    : urlKat;

  const countsByCategory = useMemo(() => {
    const counts = {};
    for (const product of products) {
      const catId = String(product.category_id ?? '');
      const catName = String(product.category_name || product.category || '');
      if (catId) {
        counts[catId] = (counts[catId] || 0) + 1;
      }
      if (catName) {
        counts[catName] = (counts[catName] || 0) + 1;
      }
    }
    return counts;
  }, [products]);

  const featuredProducts = useMemo(() => {
    const query = debouncedSearch.trim();
    const featured = products.filter(
      (product) =>
        Boolean(product.is_featured) &&
        matchesCategoryFilter(product, urlKat, matchedCategory) &&
        matchesProduct(product, query)
    );
    return sortProducts(featured, 'ready');
  }, [products, urlKat, matchedCategory, debouncedSearch]);

  const filteredProducts = useMemo(() => {
    const query = debouncedSearch.trim();
    const matched = products.filter(
      (product) =>
        matchesCategoryFilter(product, urlKat, matchedCategory) &&
        matchesProduct(product, query)
    );
    return sortProducts(matched, sortBy);
  }, [products, urlKat, matchedCategory, debouncedSearch, sortBy]);

  const selectedProduct = useMemo(() => {
    if (!selectedProductId) return null;
    return (
      products.find(
        (product) => String(product.id) === String(selectedProductId)
      ) ?? null
    );
  }, [products, selectedProductId]);

  const handleSelectProduct = useCallback((product) => {
    if (!product?.id) return;
    setSelectedProductId(String(product.id));
  }, []);

  const handleCloseProductDetail = useCallback(() => {
    setSelectedProductId(null);
  }, []);

  const handleClearSearch = useCallback(() => {
    lastSyncedQRef.current = '';
    setSearchInput('');
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.delete('q');
        return next;
      },
      { replace: true }
    );
  }, [setSearchParams]);

  const handleSelectCategory = useCallback(
    (categoryKey) => {
      const trimmed = String(categoryKey ?? '').trim();
      const normalized = trimmed ? slugifyCategory(trimmed) || trimmed : '';
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          if (normalized) {
            next.set('kat', normalized);
          } else {
            next.delete('kat');
          }
          return next;
        },
        { replace: true }
      );
    },
    [setSearchParams]
  );

  const handleSortChange = useCallback(
    (nextSort) => {
      const normalized = String(nextSort ?? 'ready').trim().toLowerCase();
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          if (normalized && normalized !== 'ready') {
            next.set('sort', normalized);
          } else {
            next.delete('sort');
          }
          return next;
        },
        { replace: true }
      );
    },
    [setSearchParams]
  );

  const handleResetAll = useCallback(() => {
    lastSyncedQRef.current = '';
    setSearchInput('');
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.delete('q');
        next.delete('kat');
        next.delete('sort');
        return next;
      },
      { replace: true }
    );
  }, [setSearchParams]);

  if (isReserved) {
    return <NotFoundPage />;
  }

  if (error) {
    return (
      <section className="py-4">
        <EmptyState
          message="Gagal memuat katalog koperasi."
          actionLabel="Coba lagi"
          onAction={() => refetch({ force: true })}
        />
      </section>
    );
  }

  if (isLoading && !isRouteDataMatched) {
    return <CatalogSkeleton count={8} />;
  }

  if (!village || village.is_active === false) {
    return <NotFoundPage />;
  }

  const subdistrictName = subdistrict?.name || village.subdistrict_name || '';
  const subdistrictSlug =
    subdistrict?.slug || village.subdistrict_slug || kecSlug;
  const trimmedSearch = debouncedSearch.trim();
  const hasActiveFilter = Boolean(urlKat || trimmedSearch);
  const isDefaultBrowse = !hasActiveFilter && sortBy === 'ready';
  const showFeaturedSection = isDefaultBrowse && featuredProducts.length > 0;

  const filterKey = `${kecSlug}:${desaSlug}:${urlKat}:${trimmedSearch}:${sortBy}`;
  const visibleLimit =
    visibleState.key === filterKey
      ? visibleState.count
      : INITIAL_VISIBLE_PRODUCTS;
  const visibleProducts = filteredProducts.slice(0, visibleLimit);
  const remainingProductsCount = Math.max(
    0,
    filteredProducts.length - visibleProducts.length
  );

  return (
    <CartProvider villageId={village.id} products={products}>
      <CatalogPageShell>
        <nav
          aria-label="Breadcrumb"
          className="flex min-w-0 items-center gap-1.5 text-xs text-text-2"
        >
          <Link
            to="/"
            className="inline-flex min-h-11 -my-3 shrink-0 items-center rounded py-2 hover:text-primary-700 focus-visible:ring-2 focus-visible:ring-primary-600 outline-none"
          >
            Beranda
          </Link>
          {subdistrictName && (
            <>
              <ChevronRight
                className="h-3.5 w-3.5 shrink-0 text-text-3"
                aria-hidden="true"
              />
              <Link
                to={`/${subdistrictSlug}`}
                className="inline-flex min-h-11 -my-3 shrink-0 items-center rounded py-2 hover:text-primary-700 focus-visible:ring-2 focus-visible:ring-primary-600 outline-none"
              >
                Kec. {subdistrictName}
              </Link>
            </>
          )}
          <ChevronRight
            className="h-3.5 w-3.5 shrink-0 text-text-3"
            aria-hidden="true"
          />
          <span className="truncate font-medium text-text" aria-current="page">
            {village.business_name}
          </span>
        </nav>

        <StoreHeader village={village} now={effectiveNow} />

        <CatalogRevalidationNotice />

        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:gap-6">
          <CategorySidebar
            categories={categories}
            countsByCategory={countsByCategory}
            totalCount={products.length}
            selectedCategory={activeCategoryKey}
            onSelectCategory={handleSelectCategory}
          />

          <div className="min-w-0 flex-1 space-y-4 md:space-y-5">
            <CatalogToolbar
              searchValue={searchInput}
              onSearchChange={setSearchInput}
              onSearchClear={handleClearSearch}
              categories={categories}
              countsByCategory={countsByCategory}
              totalCount={products.length}
              selectedCategory={activeCategoryKey}
              onSelectCategory={handleSelectCategory}
              sortBy={sortBy}
              onSortChange={handleSortChange}
              onOpenCart={handleOpenCart}
            />

            {showFeaturedSection && (
              <FeaturedSection
                products={featuredProducts}
                onAddProduct={onAddProduct}
                onSelectProduct={handleSelectProduct}
              />
            )}

            {filteredProducts.length === 0 ? (
              <EmptyState
                message="Produk tidak ditemukan."
                actionLabel={hasActiveFilter ? 'Reset Filter' : undefined}
                onAction={hasActiveFilter ? handleResetAll : undefined}
              />
            ) : (
              <section aria-label="Daftar produk" className="space-y-3">
                {showFeaturedSection ? (
                  <h2 className="text-base font-bold text-text">Semua Produk</h2>
                ) : (
                  <div className="flex min-h-7 items-center justify-between gap-2 text-xs text-text-2">
                    <span className="min-w-0 truncate">
                      <Num
                        value={filteredProducts.length}
                        className="font-semibold text-text"
                      />{' '}
                      produk
                      {matchedCategory?.name ? ` · ${matchedCategory.name}` : ''}
                      {trimmedSearch ? ` · "${trimmedSearch}"` : ''}
                    </span>
                    {hasActiveFilter && (
                      <button
                        type="button"
                        onClick={handleResetAll}
                        className="inline-flex min-h-11 -my-2.5 shrink-0 items-center rounded-lg px-2 font-semibold text-primary-700 hover:bg-primary-50 focus-visible:ring-2 focus-visible:ring-primary-600 outline-none cursor-pointer"
                      >
                        Reset
                      </button>
                    )}
                  </div>
                )}

                <div className="grid grid-cols-2 gap-3 md:grid-cols-3 md:gap-4 lg:grid-cols-3 lg:gap-4 xl:grid-cols-4">
                  {visibleProducts.map((product) => (
                    <ProductCard
                      key={product.id}
                      product={product}
                      onAdd={onAddProduct}
                      onSelectProduct={handleSelectProduct}
                    />
                  ))}
                </div>

                {remainingProductsCount > 0 && (
                  <div className="flex justify-center pt-1">
                    <Button
                      variant="secondary"
                      size="md"
                      onClick={() =>
                        setVisibleState({
                          key: filterKey,
                          count: visibleLimit + LOAD_MORE_STEP,
                        })
                      }
                      className="min-h-11 w-full md:w-auto md:min-w-60"
                    >
                      <span>
                        Tampilkan lebih banyak (
                        <Num value={remainingProductsCount} /> lagi)
                      </span>
                    </Button>
                  </div>
                )}
              </section>
            )}
          </div>

          {cartPanel ? (
            <aside
              aria-label="Keranjang belanja"
              className="hidden lg:block lg:w-80 lg:shrink-0"
            >
              {cartPanel}
            </aside>
          ) : null}
        </div>

        <FloatingCartBar onOpen={handleOpenCart} />

        <ProductDetailSheet
          product={selectedProduct}
          open={Boolean(selectedProduct)}
          onClose={handleCloseProductDetail}
          onAdd={onAddProduct}
        />

        <CartSheet
          open={cartSheetOpen}
          onClose={() => setCartSheetOpen(false)}
          village={village}
          now={effectiveNow}
          onCheckout={handleOpenCheckout}
        />

        {checkoutSheetOpen && (
          <Suspense fallback={null}>
            <CheckoutSheet
              open={checkoutSheetOpen}
              onClose={() => setCheckoutSheetOpen(false)}
              onWaBlocked={(result) => setWaBlockedUrl(result?.url || '')}
              village={village}
              products={products}
              now={effectiveNow}
            />
          </Suspense>
        )}

        {waBlockedUrl && (
          <Suspense fallback={null}>
            <WaBlockedSheet
              open={Boolean(waBlockedUrl)}
              url={waBlockedUrl}
              onClose={() => setWaBlockedUrl('')}
            />
          </Suspense>
        )}
      </CatalogPageShell>
    </CartProvider>
  );
}

export default VillageCatalogPage;
