import { useState, useEffect, useMemo } from 'react';
import { useInRouterContext, useNavigate, useSearchParams } from 'react-router';
import {
  Plus,
  Pencil,
  Trash2,
  Star,
  Check,
  ScanBarcode,
  History,
  Truck,
  Layers,
  ImagePlus,
} from 'lucide-react';
import {
  Button,
  Badge,
  EmptyState,
  Input,
  Money,
  Num,
  Select,
  Skeleton,
  Pagination,
} from '../components/ui';
import { ProductImage } from '../components/ProductImage';
import {
  getAdminProducts,
  getAdminCategories,
  getMasterProducts,
  updateMasterProduct,
  updateAdminProduct,
  batchUpdateAdminProductPrices,
  deleteAdminProduct,
  PRODUCT_STOCK_OPTIONS,
} from '../lib/api';
import { formatDigitsInput, parseFormattedInt } from '../lib/format';
import { isLowStock } from '../lib/inventory';
import { formatPurchaseLimitLabel } from '../lib/purchaseLimit';
import { matchesProduct } from '../lib/search';
import { useAuth } from './AuthContext';
import { ProductFormSheet } from './ProductFormSheet';
import { MasterProductFormSheet } from './MasterProductFormSheet';
import { MasterProductPickerSheet } from './MasterProductPickerSheet';
import { StockCardSheet } from './StockCardSheet';
import { BarcodeScannerModal } from './BarcodeScannerModal';
import {
  applyOptimisticProductPatch,
  rollbackOptimisticProduct,
  computeQuickPriceChanges,
  shouldLoadMasterProductsOnMount,
} from './adminProductUtils';

const NO_CATEGORY_FILTER = '__none__';
const LOW_STOCK_FILTER = 'low_stock';
const PAGE_SIZE = 10;
const EMPTY_SEARCH_PARAMS = new URLSearchParams();

function getStockBadgeVariant(status) {
  if (status === 'ready') return 'ok';
  if (status === 'pre-order') return 'warn';
  return 'mute';
}

function getStockLabel(status) {
  if (status === 'ready') return 'Tersedia';
  if (status === 'pre-order') return 'Pre-Order';
  return 'Habis';
}

export function AdminProductsPage(props) {
  const inRouter = useInRouterContext();
  if (inRouter) {
    return <AdminProductsWithRouter {...props} />;
  }
  return (
    <AdminProductsBody
      {...props}
      navigateFn={null}
      searchParams={EMPTY_SEARCH_PARAMS}
      setSearchParams={null}
    />
  );
}

function AdminProductsWithRouter(props) {
  const navigateFn = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  return (
    <AdminProductsBody
      {...props}
      navigateFn={navigateFn}
      searchParams={searchParams}
      setSearchParams={setSearchParams}
    />
  );
}

function AdminProductsBody({
  initialProducts = null,
  initialMasterProducts = null,
  initialCategories = null,
  initialQuickPriceMode = false,
  initialPage = 1,
  initialMasterPage = 1,
  initialStockFilter = '',
  initialTab = 'kdkmp',
  navigateFn = null,
  searchParams = EMPTY_SEARCH_PARAMS,
  setSearchParams = null,
}) {
  const { activeVillageId, session, role } = useAuth();
  const navigate = navigateFn;
  const isSuperAdmin = role === 'super_admin';
  const isDemo = Boolean(session?.is_demo);
  const actorUserId = session?.user?.id;

  const urlTab = searchParams.get('tab');
  const [localTab, setLocalTab] = useState(
    () => (urlTab === 'master' || initialTab === 'master' ? 'master' : 'kdkmp')
  );
  const activeTab = isSuperAdmin
    ? urlTab === 'master' || urlTab === 'kdkmp'
      ? urlTab
      : localTab
    : 'kdkmp';

  const handleSelectTab = (nextTab) => {
    setActionError('');
    setActionNotice('');
    setLocalTab(nextTab);
    if (setSearchParams) {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          next.set('tab', nextTab);
          return next;
        },
        { replace: true }
      );
    }
  };

  const [products, setProducts] = useState(() => initialProducts ?? []);
  const [masterProducts, setMasterProducts] = useState(
    () => initialMasterProducts ?? []
  );
  const [hasLoadedMasters, setHasLoadedMasters] = useState(
    () => initialMasterProducts !== null
  );
  const [categories, setCategories] = useState(() => initialCategories ?? []);
  const [isLoading, setIsLoading] = useState(
    () => initialProducts === null && Boolean(activeVillageId || isSuperAdmin)
  );
  const [isLoadingMasters, setIsLoadingMasters] = useState(
    () => shouldLoadMasterProductsOnMount({ isSuperAdmin, initialMasterProducts })
  );
  const [loadError, setLoadError] = useState('');
  const [masterLoadError, setMasterLoadError] = useState('');
  const [actionError, setActionError] = useState('');
  const [actionNotice, setActionNotice] = useState('');

  const [page, setPage] = useState(initialPage);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedVillage, setSelectedVillage] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('');
  const [selectedStock, setSelectedStock] = useState(initialStockFilter);

  const [masterPage, setMasterPage] = useState(initialMasterPage);
  const [masterSearchQuery, setMasterSearchQuery] = useState('');
  const [masterCategoryFilter, setMasterCategoryFilter] = useState('');
  const [masterStatusFilter, setMasterStatusFilter] = useState('');
  const [isMasterBarcodeOpen, setIsMasterBarcodeOpen] = useState(false);

  const [quickPriceMode, setQuickPriceMode] = useState(
    () => Boolean(initialQuickPriceMode)
  );
  const [draftPrices, setDraftPrices] = useState(() => {
    if (!initialQuickPriceMode || !Array.isArray(initialProducts)) return {};
    const map = {};
    for (const p of initialProducts) {
      if (!p.master_product_id) {
        map[p.id] = formatDigitsInput(p.price);
      }
    }
    return map;
  });
  const [isSavingQuickPrices, setIsSavingQuickPrices] = useState(false);

  const [formOpen, setFormOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState(null);
  const [masterFormOpen, setMasterFormOpen] = useState(false);
  const [editingMasterProduct, setEditingMasterProduct] = useState(null);
  const [masterPickerOpen, setMasterPickerOpen] = useState(false);
  const [preselectedMasterForPicker, setPreselectedMasterForPicker] =
    useState(null);
  const [togglingMasterId, setTogglingMasterId] = useState(null);
  const [stockCardProduct, setStockCardProduct] = useState(null);
  const [isBarcodeSearchOpen, setIsBarcodeSearchOpen] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const [isDeletingId, setIsDeletingId] = useState(null);

  const fetchAll = async () => {
    const targetVillage = isSuperAdmin ? null : activeVillageId;
    if (!targetVillage && !isSuperAdmin) {
      setProducts([]);
      setMasterProducts([]);
      setHasLoadedMasters(false);
      setCategories([]);
      setIsLoading(false);
      setIsLoadingMasters(false);
      return;
    }

    setIsLoading(true);
    if (isSuperAdmin) {
      setIsLoadingMasters(true);
      setMasterLoadError('');
    }
    setLoadError('');
    try {
      const [prodsData, catsData, mastersData] = await Promise.all([
        getAdminProducts(targetVillage, { isDemo, actorUserId, isSuperAdmin }),
        getAdminCategories(targetVillage, { isDemo, actorUserId, isSuperAdmin }),
        isSuperAdmin
          ? getMasterProducts({
              activeOnly: false,
              force: true,
              isDemo,
              actorUserId,
              isSuperAdmin,
            })
          : Promise.resolve(null),
      ]);
      setProducts(prodsData);
      setCategories(catsData);
      if (mastersData !== null) {
        setMasterProducts(mastersData);
        setHasLoadedMasters(true);
      }
    } catch (err) {
      const msg = err?.message || 'Gagal memuat daftar produk.';
      setLoadError(msg);
      if (isSuperAdmin) {
        setMasterLoadError(msg);
      }
    } finally {
      setIsLoading(false);
      setIsLoadingMasters(false);
    }
  };

  useEffect(() => {
    const shouldLoadMasters = shouldLoadMasterProductsOnMount({
      isSuperAdmin,
      initialMasterProducts,
    });
    if (initialProducts !== null && initialCategories !== null && !shouldLoadMasters) {
      return undefined;
    }
    let active = true;

    Promise.resolve()
      .then(() => {
        if (!active) return null;
        const targetVillage = isSuperAdmin ? null : activeVillageId;
        if (!targetVillage && !isSuperAdmin) {
          setProducts([]);
          setMasterProducts([]);
          setHasLoadedMasters(false);
          setCategories([]);
          setIsLoading(false);
          setIsLoadingMasters(false);
          return null;
        }
        if (initialProducts === null) {
          setIsLoading(true);
          setLoadError('');
        }
        if (shouldLoadMasters) {
          setIsLoadingMasters(true);
          setMasterLoadError('');
        }
        return Promise.all([
          initialProducts === null
            ? getAdminProducts(targetVillage, {
                isDemo,
                actorUserId,
                isSuperAdmin,
              })
            : Promise.resolve(null),
          initialCategories === null
            ? getAdminCategories(targetVillage, {
                isDemo,
                actorUserId,
                isSuperAdmin,
              })
            : Promise.resolve(null),
          shouldLoadMasters
            ? getMasterProducts({
                activeOnly: false,
                isDemo,
                actorUserId,
                isSuperAdmin,
              })
            : Promise.resolve(null),
        ]);
      })
      .then((res) => {
        if (!active || !res) return;
        if (res[0] !== null) {
          setProducts(res[0]);
          setIsLoading(false);
        }
        if (res[1] !== null) {
          setCategories(res[1]);
        }
        if (res[2] !== null) {
          setMasterProducts(res[2]);
          setHasLoadedMasters(true);
          setIsLoadingMasters(false);
        }
      })
      .catch((err) => {
        if (!active) return;
        const msg = err?.message || 'Gagal memuat daftar produk.';
        if (initialProducts === null) {
          setLoadError(msg);
          setIsLoading(false);
        }
        if (shouldLoadMasters) {
          setMasterLoadError(msg);
          setIsLoadingMasters(false);
        }
      });

    return () => {
      active = false;
    };
  }, [
    activeVillageId,
    isDemo,
    actorUserId,
    initialProducts,
    initialCategories,
    initialMasterProducts,
    isSuperAdmin,
  ]);

  const villageFilterOptions = useMemo(() => {
    if (!isSuperAdmin) return [];
    const map = new Map();
    for (const p of products) {
      if (p.village_id) {
        const label = p.kdkmp_name || `KDKMP Desa ${p.village_name || ''}`;
        if (!map.has(p.village_id)) {
          map.set(p.village_id, label);
        }
      }
    }
    return [
      { value: '', label: 'Semua KDKMP' },
      ...Array.from(map.entries())
        .map(([id, label]) => ({ value: id, label }))
        .sort((a, b) => a.label.localeCompare(b.label, 'id')),
    ];
  }, [isSuperAdmin, products]);

  const categoryFilterOptions = useMemo(() => {
    return [
      { value: '', label: 'Semua Kategori' },
      { value: NO_CATEGORY_FILTER, label: 'Tanpa Kategori' },
      ...categories.map((c) => ({
        value: c.id,
        label: c.name,
      })),
    ];
  }, [categories]);

  const stockFilterOptions = useMemo(() => {
    return [
      { value: '', label: 'Semua Stok' },
      ...PRODUCT_STOCK_OPTIONS,
      { value: LOW_STOCK_FILTER, label: 'Stok Menipis' },
    ];
  }, []);

  const masterStatusOptions = useMemo(
    () => [
      { value: '', label: 'Semua Status' },
      { value: 'active', label: 'Aktif' },
      { value: 'inactive', label: 'Nonaktif' },
    ],
    []
  );

  const filteredProducts = useMemo(() => {
    return products.filter((prod) => {
      if (isSuperAdmin && selectedVillage && prod.village_id !== selectedVillage) {
        return false;
      }

      if (selectedCategory === NO_CATEGORY_FILTER) {
        if (prod.category_id) return false;
      } else if (selectedCategory && prod.category_id !== selectedCategory) {
        return false;
      }

      if (selectedStock === LOW_STOCK_FILTER) {
        if (!isLowStock(prod)) return false;
      } else if (selectedStock && prod.stock_status !== selectedStock) {
        return false;
      }

      return matchesProduct(prod, searchQuery);
    });
  }, [
    products,
    isSuperAdmin,
    selectedVillage,
    selectedCategory,
    selectedStock,
    searchQuery,
  ]);

  const filteredMasterProducts = useMemo(() => {
    return masterProducts.filter((item) => {
      if (masterCategoryFilter === NO_CATEGORY_FILTER) {
        if (item.category_id) return false;
      } else if (
        masterCategoryFilter &&
        item.category_id !== masterCategoryFilter
      ) {
        return false;
      }

      if (masterStatusFilter === 'active' && item.is_active === false) {
        return false;
      }
      if (masterStatusFilter === 'inactive' && item.is_active !== false) {
        return false;
      }

      return matchesProduct(item, masterSearchQuery);
    });
  }, [
    masterProducts,
    masterCategoryFilter,
    masterStatusFilter,
    masterSearchQuery,
  ]);

  const totalPages = Math.max(1, Math.ceil(filteredProducts.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paginatedProducts = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredProducts.slice(start, start + PAGE_SIZE);
  }, [filteredProducts, safePage]);

  const masterTotalPages = Math.max(
    1,
    Math.ceil(filteredMasterProducts.length / PAGE_SIZE)
  );
  const safeMasterPage = Math.min(masterPage, masterTotalPages);
  const paginatedMasterProducts = useMemo(() => {
    const start = (safeMasterPage - 1) * PAGE_SIZE;
    return filteredMasterProducts.slice(start, start + PAGE_SIZE);
  }, [filteredMasterProducts, safeMasterPage]);

  const handleToggleStock = async (product) => {
    setActionError('');
    setActionNotice('');
    const previous = { ...product };
    const nextStatus = product.stock_status === 'habis' ? 'ready' : 'habis';

    setProducts((prev) =>
      applyOptimisticProductPatch(prev, product.id, {
        stock_status: nextStatus,
      })
    );

    try {
      const updated = await updateAdminProduct(
        product.id,
        { stock_status: nextStatus },
        { villageId: activeVillageId, isDemo, actorUserId }
      );
      setProducts((prev) =>
        applyOptimisticProductPatch(prev, product.id, updated)
      );
    } catch (err) {
      setProducts((prev) => rollbackOptimisticProduct(prev, previous));
      setActionError(
        err?.message || 'Gagal mengubah status stok. Perubahan dibatalkan.'
      );
    }
  };

  const handleToggleFeatured = async (product) => {
    setActionError('');
    setActionNotice('');
    const previous = { ...product };
    const nextFeatured = !product.is_featured;

    setProducts((prev) =>
      applyOptimisticProductPatch(prev, product.id, {
        is_featured: nextFeatured,
      })
    );

    try {
      const updated = await updateAdminProduct(
        product.id,
        { is_featured: nextFeatured },
        { villageId: activeVillageId, isDemo, actorUserId }
      );
      setProducts((prev) =>
        applyOptimisticProductPatch(prev, product.id, updated)
      );
    } catch (err) {
      setProducts((prev) => rollbackOptimisticProduct(prev, previous));
      setActionError(
        err?.message || 'Gagal mengubah status unggulan. Perubahan dibatalkan.'
      );
    }
  };

  const handleEnterQuickPriceMode = () => {
    setActionError('');
    setActionNotice('');
    const initialMap = {};
    for (const p of products) {
      if (!p.master_product_id) {
        initialMap[p.id] = formatDigitsInput(p.price);
      }
    }
    setDraftPrices(initialMap);
    setQuickPriceMode(true);
  };

  const handleCancelQuickPriceMode = () => {
    setQuickPriceMode(false);
    setDraftPrices({});
    setActionError('');
  };

  const changedQuickPrices = useMemo(
    () => computeQuickPriceChanges(products, draftPrices),
    [products, draftPrices]
  );

  const handleSaveQuickPrices = async (event) => {
    if (event) event.preventDefault();
    setActionError('');
    setActionNotice('');

    if (changedQuickPrices.length === 0) {
      setQuickPriceMode(false);
      return;
    }

    setIsSavingQuickPrices(true);
    try {
      const result = await batchUpdateAdminProductPrices(changedQuickPrices, {
        villageId: activeVillageId,
        isDemo,
        actorUserId,
      });
      setProducts(result.products);
      setQuickPriceMode(false);
      setDraftPrices({});
      setActionNotice('Harga produk berhasil disimpan.');
    } catch (err) {
      setActionError(err?.message || 'Gagal menyimpan perubahan harga.');
    } finally {
      setIsSavingQuickPrices(false);
    }
  };

  const ensureMasterProducts = async () => {
    if (isSuperAdmin || hasLoadedMasters) return;
    try {
      const rows = await getMasterProducts({
        activeOnly: true,
        isDemo,
        actorUserId,
        isSuperAdmin: false,
      });
      setMasterProducts(rows);
      setHasLoadedMasters(true);
    } catch {
      // Non-blocking untuk form manual; picker menangani error muat tersendiri
    }
  };

  const handleOpenCreate = () => {
    setActionError('');
    setActionNotice('');
    setEditingProduct(null);
    setFormOpen(true);
    void ensureMasterProducts();
  };

  const handleOpenMasterPicker = (preselectedMaster = null) => {
    setActionError('');
    setActionNotice('');
    setPreselectedMasterForPicker(preselectedMaster);
    setMasterPickerOpen(true);
  };

  const handleOpenEdit = (product) => {
    setActionError('');
    setActionNotice('');
    setEditingProduct(product);
    setFormOpen(true);
  };

  const handleProductSaved = (savedProduct) => {
    if (!savedProduct?.id) {
      fetchAll();
      return;
    }
    setProducts((prev) => {
      const exists = prev.some((p) => p.id === savedProduct.id);
      if (exists) {
        return prev.map((p) => (p.id === savedProduct.id ? savedProduct : p));
      }
      return [...prev, savedProduct];
    });
    setActionNotice('Produk berhasil disimpan.');
  };

  const handleOpenMasterCreate = () => {
    setActionError('');
    setActionNotice('');
    setEditingMasterProduct(null);
    setMasterFormOpen(true);
  };

  const handleOpenMasterEdit = (masterItem) => {
    setActionError('');
    setActionNotice('');
    setEditingMasterProduct(masterItem);
    setMasterFormOpen(true);
  };

  const handleMasterProductSaved = (savedMaster) => {
    if (!savedMaster?.id) {
      fetchAll();
      return;
    }
    setMasterProducts((prev) => {
      const exists = prev.some((m) => m.id === savedMaster.id);
      if (exists) {
        return prev.map((m) => (m.id === savedMaster.id ? savedMaster : m));
      }
      return [...prev, savedMaster];
    });
    setProducts((prev) =>
      prev.map((p) =>
        p.master_product_id === savedMaster.id
          ? {
              ...p,
              name: savedMaster.name,
              image_url: savedMaster.image_url,
              category_id: savedMaster.category_id,
              category_name: savedMaster.category_name,
              unit: savedMaster.unit,
              pack_unit: p.purchase_limit_enabled ? null : (savedMaster.pack_unit ?? null),
              pack_qty: p.purchase_limit_enabled ? null : (savedMaster.pack_qty ?? null),
              retail_only:
                p.purchase_limit_enabled ||
                !(savedMaster.pack_unit && Number(savedMaster.pack_qty) >= 2)
                  ? true
                  : p.retail_only !== undefined
                    ? Boolean(p.retail_only)
                    : true,
              barcode: savedMaster.barcode,
              description: savedMaster.description,
              price: savedMaster.price,
              original_price: savedMaster.original_price,
              cost_price: savedMaster.cost_price,
              updated_at: savedMaster.updated_at,
            }
          : p
      )
    );
    setActionNotice('Master produk berhasil disimpan.');
  };

  const handleToggleMasterActive = async (masterItem) => {
    setActionError('');
    setActionNotice('');
    setTogglingMasterId(masterItem.id);
    try {
      const updated = await updateMasterProduct(
        masterItem.id,
        { is_active: masterItem.is_active === false },
        { isDemo, actorUserId, isSuperAdmin: true }
      );
      setMasterProducts((prev) =>
        prev.map((m) => (m.id === masterItem.id ? updated : m))
      );
      setActionNotice(
        updated.is_active
          ? 'Master produk diaktifkan.'
          : 'Master produk dinonaktifkan.'
      );
    } catch (err) {
      setActionError(err?.message || 'Gagal memperbarui status master produk.');
    } finally {
      setTogglingMasterId(null);
    }
  };

  const handleConfirmDelete = async (product) => {
    setActionError('');
    setActionNotice('');
    setIsDeletingId(product.id);
    try {
      await deleteAdminProduct(product.id, {
        villageId: activeVillageId,
        isDemo,
        actorUserId,
      });
      setProducts((prev) => prev.filter((p) => p.id !== product.id));
      setConfirmDeleteId(null);
      setActionNotice('Produk berhasil dihapus.');
    } catch (err) {
      setActionError(err?.message || 'Gagal menghapus produk.');
    } finally {
      setIsDeletingId(null);
    }
  };

  const hasEditableLocalProducts = useMemo(
    () => products.some((p) => !p.master_product_id),
    [products]
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <h1 className="text-xl font-bold text-text md:text-2xl">Produk</h1>
          {isSuperAdmin && <Badge variant="mute">Semua KDKMP</Badge>}
        </div>

        {isSuperAdmin ? (
          activeTab === 'master' && (
            <Button
              type="button"
              variant="primary"
              onClick={handleOpenMasterCreate}
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              Tambah Master Produk
            </Button>
          )
        ) : (
          <div className="flex flex-wrap items-center gap-2">
            {quickPriceMode ? (
              <>
                <Button
                  type="button"
                  variant="secondary"
                  onClick={handleCancelQuickPriceMode}
                  disabled={isSavingQuickPrices}
                >
                  Batal
                </Button>
                <Button
                  type="button"
                  variant="primary"
                  onClick={handleSaveQuickPrices}
                  disabled={isSavingQuickPrices}
                >
                  <Check className="h-4 w-4" aria-hidden="true" />
                  {isSavingQuickPrices ? 'Menyimpan...' : 'Simpan'}
                  {changedQuickPrices.length > 0 && (
                    <span>
                      (<Num value={changedQuickPrices.length} />)
                    </span>
                  )}
                </Button>
              </>
            ) : (
              <>
                <a
                  href="/admin/promosi"
                  onClick={(e) => {
                    if (navigate) {
                      e.preventDefault();
                      navigate('/admin/promosi');
                    }
                  }}
                >
                  <Button type="button" variant="secondary">
                    <ImagePlus className="h-4 w-4" aria-hidden="true" />
                    Poster Promo
                  </Button>
                </a>
                <a
                  href="/admin/pembelian/tambah"
                  onClick={(e) => {
                    if (navigate) {
                      e.preventDefault();
                      navigate('/admin/pembelian/tambah');
                    }
                  }}
                >
                  <Button type="button" variant="secondary">
                    <Truck className="h-4 w-4" aria-hidden="true" />
                    Catatan PO
                  </Button>
                </a>
                <Button
                  type="button"
                  variant="secondary"
                  onClick={handleEnterQuickPriceMode}
                  disabled={!hasEditableLocalProducts}
                >
                  Ubah Harga Cepat
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => handleOpenMasterPicker(null)}
                >
                  <Layers className="h-4 w-4" aria-hidden="true" />
                  Pakai Produk Master
                </Button>
                <Button
                  type="button"
                  variant="primary"
                  onClick={handleOpenCreate}
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  Tambah Produk
                </Button>
              </>
            )}
          </div>
        )}
      </div>

      {isSuperAdmin && (
        <div
          role="tablist"
          aria-label="Tab Produk Super Admin"
          className="flex flex-wrap gap-2 border-b border-border pb-3"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'kdkmp'}
            onClick={() => handleSelectTab('kdkmp')}
            className={`min-h-11 rounded-lg px-4 text-xs font-semibold transition-colors cursor-pointer ${
              activeTab === 'kdkmp'
                ? 'bg-primary-700 text-white'
                : 'border border-border bg-surface text-text-2 hover:bg-surface-3'
            }`}
          >
            Produk KDKMP (<Num value={products.length} />)
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'master'}
            onClick={() => handleSelectTab('master')}
            className={`min-h-11 rounded-lg px-4 text-xs font-semibold transition-colors cursor-pointer ${
              activeTab === 'master'
                ? 'bg-primary-700 text-white'
                : 'border border-border bg-surface text-text-2 hover:bg-surface-3'
            }`}
          >
            Master Produk (<Num value={masterProducts.length} />)
          </button>
        </div>
      )}

      {actionError && (
        <div
          role="alert"
          className="rounded-lg border border-primary-700 bg-primary-50 px-3.5 py-2.5 text-xs font-medium text-primary-700"
        >
          {actionError}
        </div>
      )}

      {actionNotice && (
        <div
          role="status"
          className="rounded-lg border border-border bg-ok-50 px-3.5 py-2.5 text-xs font-medium text-ok-700"
        >
          {actionNotice}
        </div>
      )}

      {isSuperAdmin && activeTab === 'master' ? (
        <>
          <div className="grid grid-cols-1 gap-2.5 md:grid-cols-3">
            <div className="flex items-center gap-1.5">
              <Input
                aria-label="Cari master produk"
                placeholder="Cari master produk..."
                value={masterSearchQuery}
                onChange={(e) => {
                  setMasterSearchQuery(e.target.value);
                  setMasterPage(1);
                }}
                className="flex-1"
              />
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => setIsMasterBarcodeOpen(true)}
                className="min-h-11 shrink-0 px-2.5 font-semibold flex items-center gap-1"
                title="Pindai Barcode untuk Cari Master Produk"
                aria-label="Pindai barcode untuk cari master produk"
              >
                <ScanBarcode className="h-4 w-4 text-primary-700" aria-hidden="true" />
                <span className="hidden sm:inline">Scan</span>
              </Button>
            </div>
            <Select
              aria-label="Filter kategori master"
              value={masterCategoryFilter}
              onChange={(e) => {
                setMasterCategoryFilter(e.target.value);
                setMasterPage(1);
              }}
              options={categoryFilterOptions}
            />
            <Select
              aria-label="Filter status master"
              value={masterStatusFilter}
              onChange={(e) => {
                setMasterStatusFilter(e.target.value);
                setMasterPage(1);
              }}
              options={masterStatusOptions}
            />
          </div>

          {masterLoadError ? (
            <EmptyState
              message={masterLoadError}
              actionLabel="Coba lagi"
              onAction={fetchAll}
            />
          ) : isLoadingMasters ? (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2" aria-busy="true">
              <Skeleton className="h-28 w-full rounded-xl" />
              <Skeleton className="h-28 w-full rounded-xl" />
            </div>
          ) : filteredMasterProducts.length === 0 ? (
            <EmptyState
              message={
                masterProducts.length === 0
                  ? 'Belum ada master produk.'
                  : 'Master produk tidak ditemukan.'
              }
              actionLabel={
                masterProducts.length === 0
                  ? 'Tambah Master Produk'
                  : 'Reset Filter'
              }
              onAction={() => {
                if (masterProducts.length === 0) {
                  handleOpenMasterCreate();
                } else {
                  setMasterSearchQuery('');
                  setMasterCategoryFilter('');
                  setMasterStatusFilter('');
                  setMasterPage(1);
                }
              }}
            />
          ) : (
            <>
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:hidden">
                {paginatedMasterProducts.map((item) => {
                  const activeFlag = item.is_active !== false;

                  return (
                    <div
                      key={item.id}
                      className="flex flex-col justify-between gap-3 rounded-xl border border-border bg-surface p-3.5"
                    >
                      <div className="flex items-start gap-3">
                        <ProductImage
                          src={item.image_url}
                          alt={item.name}
                          width="64"
                          height="64"
                          loading="lazy"
                          decoding="async"
                          className="h-16 w-16 shrink-0 rounded-lg border border-border bg-surface object-contain"
                          fallbackClassName="flex h-16 w-16 shrink-0 items-center justify-center rounded-lg border border-border bg-surface-3 text-text-3"
                          iconClassName="h-6 w-6"
                        />

                        <div className="min-w-0 flex-1">
                          <div className="flex items-start justify-between gap-2">
                            <h2 className="line-clamp-2 text-sm font-semibold text-text">
                              {item.name}
                            </h2>
                            <Badge variant={activeFlag ? 'ok' : 'mute'}>
                              {activeFlag ? 'Aktif' : 'Nonaktif'}
                            </Badge>
                          </div>

                          <div className="mt-0.5 truncate text-xs text-text-2">
                            {item.category_name || 'Tanpa Kategori'}
                            {item.barcode ? ` · ${item.barcode}` : ''}
                          </div>

                          <div className="mt-1.5 flex flex-wrap items-baseline gap-2">
                            <Money
                              value={item.price}
                              className="text-sm font-bold text-primary-700"
                            />
                            <span className="text-xs text-text-2">
                              / {item.unit}
                            </span>
                            {item.pack_unit && Number(item.pack_qty) >= 2 && (
                              <span className="text-xs text-text-3">
                                · <Money value={item.price * item.pack_qty} />/{item.pack_unit} (×
                                <Num value={item.pack_qty} />)
                              </span>
                            )}
                            <span className="text-xs text-text-3">
                              HPP <Money value={item.cost_price ?? 0} />
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-2.5">
                        <button
                          type="button"
                          onClick={() => handleToggleMasterActive(item)}
                          disabled={togglingMasterId === item.id}
                          className={`inline-flex min-h-11 items-center rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                            activeFlag
                              ? 'border-border bg-ok-50 text-ok-700'
                              : 'border-border bg-mute-50 text-mute-700'
                          }`}
                        >
                          {activeFlag ? 'Nonaktifkan' : 'Aktifkan'}
                        </button>

                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          onClick={() => handleOpenMasterEdit(item)}
                          aria-label={`Ubah Master ${item.name}`}
                        >
                          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                          Ubah
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="hidden lg:block overflow-x-auto rounded-xl border border-border bg-surface">
                <table className="w-full border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-border bg-surface-3 text-xs font-semibold text-text-2">
                      <th className="w-16 px-4 py-3">Foto</th>
                      <th className="px-4 py-3">Nama</th>
                      <th className="px-4 py-3">Kategori</th>
                      <th className="px-4 py-3 text-right">Harga Jual</th>
                      <th className="px-4 py-3 text-right">HPP</th>
                      <th className="px-4 py-3">Satuan</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {paginatedMasterProducts.map((item) => {
                      const activeFlag = item.is_active !== false;

                      return (
                        <tr key={item.id} className="hover:bg-surface-3/50">
                          <td className="px-4 py-3">
                            <ProductImage
                              src={item.image_url}
                              alt={item.name}
                              width="48"
                              height="48"
                              loading="lazy"
                              decoding="async"
                              className="h-12 w-12 rounded-lg border border-border bg-surface object-contain"
                              fallbackClassName="flex h-12 w-12 items-center justify-center rounded-lg border border-border bg-surface-3 text-text-3"
                              iconClassName="h-5 w-5"
                            />
                          </td>
                          <td className="px-4 py-3">
                            <div className="font-semibold text-text">
                              {item.name}
                            </div>
                            {item.barcode && (
                              <div className="font-mono text-xs text-text-3 tabular-nums">
                                {item.barcode}
                              </div>
                            )}
                          </td>
                          <td className="px-4 py-3 text-text-2">
                            {item.category_name || 'Tanpa Kategori'}
                          </td>
                          <td className="px-4 py-3 text-right">
                            <Money
                              value={item.price}
                              className="font-bold text-primary-700"
                            />
                            {item.original_price > item.price && (
                              <div>
                                <Money
                                  value={item.original_price}
                                  className="text-xs text-text-3 line-through"
                                />
                              </div>
                            )}
                          </td>
                          <td className="px-4 py-3 text-right">
                            <Money
                              value={item.cost_price ?? 0}
                              className="text-text-2"
                            />
                          </td>
                          <td className="px-4 py-3 text-text-2">
                            <span>{item.unit}</span>
                            {item.pack_unit && Number(item.pack_qty) >= 2 && (
                              <span className="ml-1 text-xs text-text-3">
                                / {item.pack_unit} (×<Num value={item.pack_qty} />)
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3">
                            <Badge variant={activeFlag ? 'ok' : 'mute'}>
                              {activeFlag ? 'Aktif' : 'Nonaktif'}
                            </Badge>
                          </td>
                          <td className="px-4 py-3 text-right">
                            <div className="inline-flex items-center justify-end gap-1.5">
                              <Button
                                type="button"
                                variant="secondary"
                                size="sm"
                                onClick={() => handleToggleMasterActive(item)}
                                disabled={togglingMasterId === item.id}
                              >
                                {activeFlag ? 'Nonaktifkan' : 'Aktifkan'}
                              </Button>
                              <Button
                                type="button"
                                variant="secondary"
                                size="sm"
                                onClick={() => handleOpenMasterEdit(item)}
                                aria-label={`Ubah Master ${item.name}`}
                              >
                                <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                                Ubah
                              </Button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <Pagination
                currentPage={safeMasterPage}
                totalPages={masterTotalPages}
                totalItems={filteredMasterProducts.length}
                pageSize={PAGE_SIZE}
                onPageChange={setMasterPage}
              />
            </>
          )}
        </>
      ) : (
        <>
          <div
            className={`grid grid-cols-1 gap-2.5 ${
              isSuperAdmin ? 'md:grid-cols-4' : 'md:grid-cols-3'
            }`}
          >
            <div className="flex items-center gap-1.5">
              <Input
                aria-label="Cari produk"
                placeholder="Cari produk..."
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setPage(1);
                }}
                className="flex-1"
              />
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => setIsBarcodeSearchOpen(true)}
                className="min-h-11 shrink-0 px-2.5 font-semibold flex items-center gap-1"
                title="Pindai Barcode untuk Cari Produk"
                aria-label="Pindai barcode untuk cari produk"
              >
                <ScanBarcode className="h-4 w-4 text-primary-700" aria-hidden="true" />
                <span className="hidden sm:inline">Scan</span>
              </Button>
            </div>
            {isSuperAdmin && (
              <Select
                aria-label="Filter KDKMP"
                value={selectedVillage}
                onChange={(e) => {
                  setSelectedVillage(e.target.value);
                  setPage(1);
                }}
                options={villageFilterOptions}
              />
            )}
            <Select
              aria-label="Filter kategori"
              value={selectedCategory}
              onChange={(e) => {
                setSelectedCategory(e.target.value);
                setPage(1);
              }}
              options={categoryFilterOptions}
            />
            <Select
              aria-label="Filter stok"
              value={selectedStock}
              onChange={(e) => {
                setSelectedStock(e.target.value);
                setPage(1);
              }}
              options={stockFilterOptions}
            />
          </div>

          {loadError ? (
            <EmptyState
              message={loadError}
              actionLabel="Coba lagi"
              onAction={fetchAll}
            />
          ) : isLoading ? (
            <div
              className="grid grid-cols-1 gap-3 md:grid-cols-2"
              aria-busy="true"
            >
              <Skeleton className="h-28 w-full rounded-xl" />
              <Skeleton className="h-28 w-full rounded-xl" />
              <Skeleton className="h-28 w-full rounded-xl" />
              <Skeleton className="h-28 w-full rounded-xl" />
            </div>
          ) : filteredProducts.length === 0 ? (
            <EmptyState
              message={
                products.length === 0
                  ? isSuperAdmin
                    ? 'Belum ada produk yang terdaftar di seluruh KDKMP.'
                    : 'Belum ada produk di koperasi ini.'
                  : 'Produk tidak ditemukan.'
              }
              actionLabel={
                products.length === 0
                  ? isSuperAdmin
                    ? ''
                    : 'Tambah Produk'
                  : 'Reset Filter'
              }
              onAction={() => {
                if (products.length === 0) {
                  if (!isSuperAdmin) handleOpenCreate();
                } else {
                  setSearchQuery('');
                  setSelectedVillage('');
                  setSelectedCategory('');
                  setSelectedStock('');
                  setPage(1);
                }
              }}
            />
          ) : quickPriceMode && !isSuperAdmin ? (
            <form
              onSubmit={handleSaveQuickPrices}
              className="space-y-3 rounded-xl border border-border bg-surface p-4"
            >
              <div className="divide-y divide-border">
                {paginatedProducts.map((product) => {
                  const isMasterLocked = Boolean(product.master_product_id);
                  const currentDraft =
                    draftPrices[product.id] ?? formatDigitsInput(product.price);
                  const parsedDraft = parseFormattedInt(currentDraft);
                  const isChanged =
                    !isMasterLocked &&
                    parsedDraft !== null &&
                    parsedDraft !== Number(product.price);

                  return (
                    <div
                      key={product.id}
                      className="flex flex-col gap-2 py-3 first:pt-0 last:pb-0 md:flex-row md:items-center md:justify-between"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="truncate text-sm font-semibold text-text">
                            {product.name}
                          </span>
                          {isMasterLocked && <Badge variant="mute">Master</Badge>}
                        </div>
                        <div className="text-xs text-text-2">
                          Harga saat ini: <Money value={product.price} /> /{' '}
                          {product.unit}
                        </div>
                      </div>

                      {isMasterLocked ? (
                        <div className="flex items-center justify-end gap-2 md:w-56">
                          <Money
                            value={product.price}
                            className="text-sm font-semibold text-text-2"
                          />
                          <Badge variant="mute">Terkunci</Badge>
                        </div>
                      ) : (
                        <div className="flex items-center gap-2 md:w-56">
                          <span className="text-xs font-medium text-text-2">
                            Rp
                          </span>
                          <input
                            type="text"
                            inputMode="numeric"
                            aria-label={`Harga ${product.name}`}
                            value={currentDraft}
                            onChange={(e) => {
                              const formatted = formatDigitsInput(e.target.value);
                              setDraftPrices((prev) => ({
                                ...prev,
                                [product.id]: formatted,
                              }));
                            }}
                            className={`min-h-11 w-full rounded-lg border bg-surface px-3 py-2 text-right text-sm font-semibold text-text tabular-nums outline-none transition focus:border-primary-700 focus:ring-1 focus:ring-primary-700 ${
                              isChanged
                                ? 'border-primary-700 bg-primary-50'
                                : 'border-border'
                            }`}
                          />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              <Pagination
                currentPage={safePage}
                totalPages={totalPages}
                totalItems={filteredProducts.length}
                pageSize={PAGE_SIZE}
                onPageChange={setPage}
              />

              <div className="flex items-center justify-end gap-2 border-t border-border pt-3">
                <Button
                  type="button"
                  variant="secondary"
                  onClick={handleCancelQuickPriceMode}
                  disabled={isSavingQuickPrices}
                >
                  Batal
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  disabled={isSavingQuickPrices}
                >
                  <Check className="h-4 w-4" aria-hidden="true" />
                  {isSavingQuickPrices ? 'Menyimpan...' : 'Simpan'}
                </Button>
              </div>
            </form>
          ) : (
            <>
              {/* Mobile (1 col) & Tablet md (2 cols) Card List */}
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:hidden">
                {paginatedProducts.map((product) => {
                  const isAvailable = product.stock_status !== 'habis';
                  const isConfirmingDelete = confirmDeleteId === product.id;

                  return (
                    <div
                      key={product.id}
                      className="flex flex-col justify-between gap-3 rounded-xl border border-border bg-surface p-3.5"
                    >
                      <div className="flex items-start gap-3">
                        <ProductImage
                          src={product.image_url}
                          alt={product.name}
                          width="64"
                          height="64"
                          loading="lazy"
                          decoding="async"
                          className="h-16 w-16 shrink-0 rounded-lg border border-border bg-surface object-contain"
                          fallbackClassName="flex h-16 w-16 shrink-0 items-center justify-center rounded-lg border border-border bg-surface-3 text-text-3"
                          iconClassName="h-6 w-6"
                        />

                        <div className="min-w-0 flex-1">
                          {isSuperAdmin && (
                            <div className="mb-0.5 truncate text-xs font-semibold text-primary-700">
                              {product.kdkmp_name || 'KDKMP'}
                            </div>
                          )}
                          <div className="flex items-start justify-between gap-2">
                            <h2 className="line-clamp-2 text-sm font-semibold text-text">
                              {product.name}
                            </h2>
                            <div className="flex shrink-0 flex-wrap items-center justify-end gap-1">
                              {product.master_product_id && (
                                <Badge variant="mute">Master</Badge>
                              )}
                              {product.master_product_id &&
                                product.pack_unit &&
                                Number(product.pack_qty) >= 2 &&
                                product.retail_only &&
                                !product.purchase_limit_enabled && (
                                  <Badge variant="mute">Eceran saja</Badge>
                                )}
                              {product.purchase_limit_enabled && (
                                <Badge variant="warn">
                                  {formatPurchaseLimitLabel(product)}
                                </Badge>
                              )}
                              {product.track_stock && (
                                <Badge variant={isLowStock(product) ? 'warn' : 'mute'}>
                                  Stok <Num value={product.stock_qty ?? 0} />
                                </Badge>
                              )}
                              <Badge
                                variant={getStockBadgeVariant(product.stock_status)}
                              >
                                {getStockLabel(product.stock_status)}
                              </Badge>
                            </div>
                          </div>

                          <div className="mt-0.5 flex items-center justify-between gap-2">
                            <span className="truncate text-xs text-text-2">
                              {product.category_name || 'Tanpa Kategori'}
                            </span>
                            {isSuperAdmin && product.is_featured && (
                              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-primary-700">
                                <Star
                                  className="h-3 w-3"
                                  fill="currentColor"
                                  aria-hidden="true"
                                />
                                Unggulan
                              </span>
                            )}
                          </div>

                          <div className="mt-1.5 flex flex-wrap items-baseline gap-1.5">
                            <Money
                              value={product.price}
                              className="text-sm font-bold text-primary-700"
                            />
                            <span className="text-xs text-text-2">
                              / {product.unit}
                            </span>
                            {!product.purchase_limit_enabled &&
                              !product.retail_only &&
                              product.pack_unit &&
                              Number(product.pack_qty) >= 2 && (
                                <span className="text-xs text-text-3">
                                  · <Money value={product.price * product.pack_qty} />/
                                  {product.pack_unit} (×<Num value={product.pack_qty} />)
                                </span>
                              )}
                            {product.original_price > product.price && (
                              <Money
                                value={product.original_price}
                                className="text-xs text-text-3 line-through"
                              />
                            )}
                          </div>
                        </div>
                      </div>

                      {!isSuperAdmin &&
                        (isConfirmingDelete ? (
                          <div className="flex items-center justify-between gap-2 rounded-lg border border-primary-700 bg-primary-50 px-3 py-2 text-xs">
                            <span className="truncate font-semibold text-primary-700">
                              Hapus produk ini?
                            </span>
                            <div className="flex shrink-0 items-center gap-1.5">
                              <Button
                                type="button"
                                variant="secondary"
                                size="sm"
                                onClick={() => setConfirmDeleteId(null)}
                                disabled={isDeletingId === product.id}
                              >
                                Batal
                              </Button>
                              <Button
                                type="button"
                                variant="primary"
                                size="sm"
                                onClick={() => handleConfirmDelete(product)}
                                disabled={isDeletingId === product.id}
                              >
                                Ya, Hapus
                              </Button>
                            </div>
                          </div>
                        ) : (
                          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-2.5">
                            <div className="flex items-center gap-1.5">
                              {product.track_stock ? (
                                <Button
                                  type="button"
                                  variant="secondary"
                                  size="sm"
                                  onClick={() => setStockCardProduct(product)}
                                  aria-label={`Kartu stok ${product.name}`}
                                  className="min-h-11"
                                >
                                  <History
                                    className="h-3.5 w-3.5"
                                    aria-hidden="true"
                                  />
                                  Kartu Stok
                                </Button>
                              ) : (
                                <button
                                  type="button"
                                  role="switch"
                                  aria-checked={isAvailable}
                                  aria-label={`Saklar stok ${product.name}`}
                                  onClick={() => handleToggleStock(product)}
                                  className={`inline-flex min-h-11 items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                                    isAvailable
                                      ? 'border-border bg-ok-50 text-ok-700'
                                      : 'border-border bg-mute-50 text-mute-700'
                                  }`}
                                >
                                  <span>
                                    {isAvailable ? 'Stok Tersedia' : 'Stok Habis'}
                                  </span>
                                </button>
                              )}

                              <button
                                type="button"
                                role="switch"
                                aria-checked={Boolean(product.is_featured)}
                                aria-label={`Unggulan ${product.name}`}
                                onClick={() => handleToggleFeatured(product)}
                                className={`inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                                  product.is_featured
                                    ? 'border-primary-700 bg-primary-50 text-primary-700'
                                    : 'border-border bg-surface text-text-3 hover:bg-surface-3'
                                }`}
                              >
                                <Star
                                  className="h-4 w-4"
                                  fill={
                                    product.is_featured ? 'currentColor' : 'none'
                                  }
                                  aria-hidden="true"
                                />
                              </button>
                            </div>

                            <div className="flex flex-wrap items-center gap-1.5">
                              {!product.track_stock && (
                                <Button
                                  type="button"
                                  variant="secondary"
                                  size="sm"
                                  onClick={() => setStockCardProduct(product)}
                                  aria-label={`Kartu stok ${product.name}`}
                                  className="min-h-11"
                                >
                                  <History
                                    className="h-3.5 w-3.5"
                                    aria-hidden="true"
                                  />
                                  Kartu Stok
                                </Button>
                              )}
                              <a
                                href={`/admin/promosi?productId=${encodeURIComponent(product.id)}`}
                                onClick={(e) => {
                                  if (navigate) {
                                    e.preventDefault();
                                    navigate(
                                      `/admin/promosi?productId=${encodeURIComponent(product.id)}`
                                    );
                                  }
                                }}
                                aria-label={`Buat poster ${product.name}`}
                                title="Buat Poster Promo"
                              >
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="sm"
                                  className="min-h-11"
                                >
                                  <ImagePlus
                                    className="h-4 w-4 text-text-2"
                                    aria-hidden="true"
                                  />
                                </Button>
                              </a>
                              <Button
                                type="button"
                                variant="secondary"
                                size="sm"
                                onClick={() => handleOpenEdit(product)}
                                aria-label={`Ubah ${product.name}`}
                              >
                                <Pencil
                                  className="h-3.5 w-3.5"
                                  aria-hidden="true"
                                />
                                Ubah
                              </Button>
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                onClick={() => setConfirmDeleteId(product.id)}
                                aria-label={`Hapus ${product.name}`}
                              >
                                <Trash2
                                  className="h-4 w-4 text-primary-700"
                                  aria-hidden="true"
                                />
                              </Button>
                            </div>
                          </div>
                        ))}
                    </div>
                  );
                })}
              </div>

              {/* Desktop lg Table: Foto, Nama, [KDKMP if super_admin], Kategori, Harga kanan, Satuan, Stok, Unggulan, [Aksi if !super_admin] */}
              <div className="hidden lg:block overflow-x-auto rounded-xl border border-border bg-surface">
                <table className="w-full border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-border bg-surface-3 text-xs font-semibold text-text-2">
                      <th className="w-16 px-4 py-3">Foto</th>
                      <th className="px-4 py-3">Nama</th>
                      {isSuperAdmin && <th className="px-4 py-3">KDKMP</th>}
                      <th className="px-4 py-3">Kategori</th>
                      <th className="px-4 py-3 text-right">Harga</th>
                      <th className="px-4 py-3">Satuan</th>
                      <th className="px-4 py-3">Stok</th>
                      <th className="px-4 py-3 text-center">Unggulan</th>
                      {!isSuperAdmin && (
                        <th className="px-4 py-3 text-right">Aksi</th>
                      )}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {paginatedProducts.map((product) => {
                      const isAvailable = product.stock_status !== 'habis';
                      const isConfirmingDelete = confirmDeleteId === product.id;

                      return (
                        <tr key={product.id} className="hover:bg-surface-3/50">
                          <td className="px-4 py-3">
                            <ProductImage
                              src={product.image_url}
                              alt={product.name}
                              width="48"
                              height="48"
                              loading="lazy"
                              decoding="async"
                              className="h-12 w-12 rounded-lg border border-border bg-surface object-contain"
                              fallbackClassName="flex h-12 w-12 items-center justify-center rounded-lg border border-border bg-surface-3 text-text-3"
                              iconClassName="h-5 w-5"
                            />
                          </td>

                          <td className="px-4 py-3 font-semibold text-text">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span>{product.name}</span>
                              {product.master_product_id && (
                                <Badge variant="mute">Master</Badge>
                              )}
                              {product.master_product_id &&
                                product.pack_unit &&
                                Number(product.pack_qty) >= 2 &&
                                product.retail_only &&
                                !product.purchase_limit_enabled && (
                                  <Badge variant="mute">Eceran saja</Badge>
                                )}
                              {product.purchase_limit_enabled && (
                                <Badge variant="warn">
                                  {formatPurchaseLimitLabel(product)}
                                </Badge>
                              )}
                            </div>
                          </td>

                          {isSuperAdmin && (
                            <td className="px-4 py-3 text-xs font-semibold text-primary-700 whitespace-nowrap">
                              {product.kdkmp_name || 'KDKMP'}
                            </td>
                          )}

                          <td className="px-4 py-3 text-text-2">
                            {product.category_name || 'Tanpa Kategori'}
                          </td>

                          <td className="px-4 py-3 text-right">
                            <Money
                              value={product.price}
                              className="font-bold text-primary-700"
                            />
                            {product.original_price > product.price && (
                              <div>
                                <Money
                                  value={product.original_price}
                                  className="text-xs text-text-3 line-through"
                                />
                              </div>
                            )}
                          </td>

                          <td className="px-4 py-3 text-text-2">
                            <span>{product.unit}</span>
                            {!product.purchase_limit_enabled &&
                              !product.retail_only &&
                              product.pack_unit &&
                              Number(product.pack_qty) >= 2 && (
                                <span className="ml-1 text-xs text-text-3">
                                  / {product.pack_unit} (×<Num value={product.pack_qty} />)
                                </span>
                              )}
                          </td>

                          <td className="px-4 py-3">
                            {isSuperAdmin ? (
                              <div className="flex flex-wrap items-center gap-1.5">
                                <Badge
                                  variant={getStockBadgeVariant(
                                    product.stock_status
                                  )}
                                >
                                  {getStockLabel(product.stock_status)}
                                </Badge>
                                {product.track_stock && (
                                  <Badge
                                    variant={isLowStock(product) ? 'warn' : 'mute'}
                                  >
                                    Stok <Num value={product.stock_qty ?? 0} />
                                  </Badge>
                                )}
                              </div>
                            ) : product.track_stock ? (
                              <div className="flex flex-wrap items-center gap-1.5">
                                <Badge
                                  variant={getStockBadgeVariant(
                                    product.stock_status
                                  )}
                                >
                                  {getStockLabel(product.stock_status)}
                                </Badge>
                                <Badge
                                  variant={isLowStock(product) ? 'warn' : 'mute'}
                                >
                                  Stok <Num value={product.stock_qty ?? 0} />
                                </Badge>
                              </div>
                            ) : (
                              <button
                                type="button"
                                role="switch"
                                aria-checked={isAvailable}
                                aria-label={`Saklar stok ${product.name}`}
                                onClick={() => handleToggleStock(product)}
                                className={`inline-flex min-h-9 items-center gap-2 rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                                  product.stock_status === 'ready'
                                    ? 'border-border bg-ok-50 text-ok-700'
                                    : product.stock_status === 'pre-order'
                                      ? 'border-border bg-warn-50 text-warn-700'
                                      : 'border-border bg-mute-50 text-mute-700'
                                }`}
                              >
                                <span>{getStockLabel(product.stock_status)}</span>
                              </button>
                            )}
                          </td>

                          <td className="px-4 py-3 text-center">
                            {isSuperAdmin ? (
                              <div className="flex items-center justify-center">
                                <Star
                                  className="h-4 w-4 text-primary-700"
                                  fill={
                                    product.is_featured ? 'currentColor' : 'none'
                                  }
                                  aria-hidden="true"
                                />
                              </div>
                            ) : (
                              <button
                                type="button"
                                role="switch"
                                aria-checked={Boolean(product.is_featured)}
                                aria-label={`Saklar unggulan ${product.name}`}
                                onClick={() => handleToggleFeatured(product)}
                                className={`inline-flex min-h-9 min-w-9 items-center justify-center rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                                  product.is_featured
                                    ? 'border-primary-700 bg-primary-50 text-primary-700'
                                    : 'border-border bg-surface text-text-3 hover:bg-surface-3'
                                }`}
                              >
                                <Star
                                  className="h-4 w-4"
                                  fill={
                                    product.is_featured ? 'currentColor' : 'none'
                                  }
                                  aria-hidden="true"
                                />
                              </button>
                            )}
                          </td>

                          {!isSuperAdmin && (
                            <td className="px-4 py-3 text-right">
                              {isConfirmingDelete ? (
                                <div className="inline-flex items-center justify-end gap-1.5">
                                  <span className="text-xs font-semibold text-primary-700">
                                    Hapus?
                                  </span>
                                  <Button
                                    type="button"
                                    variant="secondary"
                                    size="sm"
                                    onClick={() => setConfirmDeleteId(null)}
                                    disabled={isDeletingId === product.id}
                                  >
                                    Batal
                                  </Button>
                                  <Button
                                    type="button"
                                    variant="primary"
                                    size="sm"
                                    onClick={() => handleConfirmDelete(product)}
                                    disabled={isDeletingId === product.id}
                                  >
                                    Ya, Hapus
                                  </Button>
                                </div>
                              ) : (
                                <div className="inline-flex items-center justify-end gap-1.5">
                                  <a
                                    href={`/admin/promosi?productId=${encodeURIComponent(product.id)}`}
                                    onClick={(e) => {
                                      if (navigate) {
                                        e.preventDefault();
                                        navigate(
                                          `/admin/promosi?productId=${encodeURIComponent(product.id)}`
                                        );
                                      }
                                    }}
                                    aria-label={`Buat poster ${product.name}`}
                                    title="Buat Poster Promo"
                                  >
                                    <Button
                                      type="button"
                                      variant="ghost"
                                      size="sm"
                                    >
                                      <ImagePlus
                                        className="h-4 w-4 text-text-2"
                                        aria-hidden="true"
                                      />
                                    </Button>
                                  </a>
                                  <Button
                                    type="button"
                                    variant="secondary"
                                    size="sm"
                                    onClick={() => setStockCardProduct(product)}
                                    aria-label={`Kartu stok ${product.name}`}
                                  >
                                    <History
                                      className="h-3.5 w-3.5"
                                      aria-hidden="true"
                                    />
                                    Kartu Stok
                                  </Button>
                                  <Button
                                    type="button"
                                    variant="secondary"
                                    size="sm"
                                    onClick={() => handleOpenEdit(product)}
                                    aria-label={`Ubah ${product.name}`}
                                  >
                                    <Pencil
                                      className="h-3.5 w-3.5"
                                      aria-hidden="true"
                                    />
                                    Ubah
                                  </Button>
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="sm"
                                    onClick={() => setConfirmDeleteId(product.id)}
                                    aria-label={`Hapus ${product.name}`}
                                  >
                                    <Trash2
                                      className="h-4 w-4 text-primary-700"
                                      aria-hidden="true"
                                    />
                                  </Button>
                                </div>
                              )}
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <Pagination
                currentPage={safePage}
                totalPages={totalPages}
                totalItems={filteredProducts.length}
                pageSize={PAGE_SIZE}
                onPageChange={setPage}
              />
            </>
          )}
        </>
      )}

      {!isSuperAdmin && formOpen && (
        <ProductFormSheet
          key={editingProduct?.id || 'new-product'}
          open={formOpen}
          onClose={() => setFormOpen(false)}
          initialProduct={editingProduct}
          categories={categories}
          masterProducts={masterProducts}
          existingProducts={products}
          onPickMasterProduct={(matchedMaster) => {
            setFormOpen(false);
            handleOpenMasterPicker(matchedMaster);
          }}
          villageId={activeVillageId}
          isDemo={isDemo}
          actorUserId={actorUserId}
          onSaved={handleProductSaved}
        />
      )}

      {!isSuperAdmin && masterPickerOpen && (
        <MasterProductPickerSheet
          key={preselectedMasterForPicker?.id || 'master-picker'}
          open={masterPickerOpen}
          onClose={() => {
            setMasterPickerOpen(false);
            setPreselectedMasterForPicker(null);
          }}
          villageId={activeVillageId}
          categories={categories}
          existingProducts={products}
          initialMasterProducts={hasLoadedMasters ? masterProducts : null}
          initialSelectedMasterProduct={preselectedMasterForPicker}
          isDemo={isDemo}
          actorUserId={actorUserId}
          onLoaded={(rows) => {
            setMasterProducts(rows);
            setHasLoadedMasters(true);
          }}
          onAdopted={(adoptedProduct) => {
            handleProductSaved(adoptedProduct);
            setActionNotice('Produk master berhasil ditambahkan ke koperasi.');
          }}
        />
      )}

      {isSuperAdmin && masterFormOpen && (
        <MasterProductFormSheet
          key={editingMasterProduct?.id || 'new-master-product'}
          open={masterFormOpen}
          onClose={() => setMasterFormOpen(false)}
          initialMasterProduct={editingMasterProduct}
          categories={categories}
          isDemo={isDemo}
          actorUserId={actorUserId}
          onSaved={handleMasterProductSaved}
        />
      )}

      {!isSuperAdmin && stockCardProduct && (
        <StockCardSheet
          key={`stock-card-${stockCardProduct.id}`}
          open={Boolean(stockCardProduct)}
          onClose={() => setStockCardProduct(null)}
          product={stockCardProduct}
          villageId={activeVillageId}
          isDemo={isDemo}
          actorUserId={actorUserId}
          onAdjusted={(updatedProduct) => {
            handleProductSaved(updatedProduct);
            setStockCardProduct(updatedProduct);
          }}
        />
      )}

      {/* Modal Scanner Barcode untuk Pencarian Produk */}
      <BarcodeScannerModal
        open={isBarcodeSearchOpen}
        onClose={() => setIsBarcodeSearchOpen(false)}
        onScan={(scannedCode) => {
          setSearchQuery(scannedCode);
          setPage(1);
        }}
        mode="raw"
        title="Pindai Barcode untuk Cari Produk"
      />

      {/* Modal Scanner Barcode untuk Pencarian Master Produk */}
      <BarcodeScannerModal
        open={isMasterBarcodeOpen}
        onClose={() => setIsMasterBarcodeOpen(false)}
        onScan={(scannedCode) => {
          setMasterSearchQuery(scannedCode);
          setMasterPage(1);
        }}
        mode="raw"
        title="Pindai Barcode Master Produk"
      />
    </div>
  );
}

export default AdminProductsPage;
