import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ClipboardCheck,
  Plus,
  Search,
  Trash2,
  Eye,
  Lock,
  CheckSquare,
} from 'lucide-react';
import { useInRouterContext, useNavigate } from 'react-router';
import {
  Badge,
  Button,
  DateText,
  EmptyState,
  Input,
  Money,
  Num,
  Pagination,
  Select,
  Sheet,
} from '../components/ui';
import {
  OPNAME_SCOPE_LABELS,
  createStockOpnameSession,
  deleteStockOpnameSession,
  getAdminCategories,
  getAdminProducts,
  getAdminStockOpnames,
} from '../lib/api';
import { isLowStock } from '../lib/inventory';
import { matchesProduct } from '../lib/search';
import { useAuth } from './AuthContext';

const PAGE_SIZE = 15;

const STATUS_TABS = [
  { id: 'all', label: 'Semua' },
  { id: 'draft', label: 'Draft' },
  { id: 'finalized', label: 'Selesai' },
  { id: 'cancelled', label: 'Dibatalkan' },
];

const STATUS_META = {
  draft: { label: 'Draft', variant: 'warn' },
  finalized: { label: 'Selesai', variant: 'ok' },
  cancelled: { label: 'Dibatalkan', variant: 'mute' },
};

const SCOPE_CHOICES = [
  { id: 'all', label: 'Semua Produk' },
  { id: 'category', label: 'Per Kategori' },
  { id: 'low_stock', label: 'Stok Menipis' },
  { id: 'selected', label: 'Pilih Manual' },
];

function useSafeNavigate() {
  const inRouter = useInRouterContext();
  // eslint-disable-next-line react-hooks/rules-of-hooks
  const nav = inRouter ? useNavigate() : null;
  return nav;
}

function useOptionalAuth() {
  try {
    return useAuth();
  } catch {
    return null;
  }
}

function getScopeDisplay(so) {
  const base = OPNAME_SCOPE_LABELS[so?.scope_type] || so?.scope_type || 'Semua Produk';
  if (so?.scope_type === 'category' && so?.category_name) {
    return `${base}: ${so.category_name}`;
  }
  return base;
}

function renderDiffQty(qty) {
  const n = Number(qty || 0);
  if (n > 0) {
    return (
      <span className="font-semibold text-ok-700 tabular-nums">
        <Num value={n} prefix="+" />
      </span>
    );
  }
  if (n < 0) {
    return (
      <span className="font-semibold text-primary-700 tabular-nums">
        <Num value={n} />
      </span>
    );
  }
  return (
    <span className="text-text-3 tabular-nums">
      <Num value={0} />
    </span>
  );
}

function renderDiffValue(val) {
  const n = Number(val || 0);
  if (n > 0) {
    return (
      <span className="font-semibold text-ok-700 tabular-nums">
        +<Money value={n} />
      </span>
    );
  }
  if (n < 0) {
    return (
      <span className="font-semibold text-primary-700 tabular-nums">
        <Money value={n} />
      </span>
    );
  }
  return (
    <span className="text-text-3 tabular-nums">
      <Money value={0} />
    </span>
  );
}

export function AdminStockOpnamePage({
  initialStockOpnames = null,
  initialProducts = null,
  initialCategories = null,
  initialStatus = 'all',
  initialScope = 'all',
}) {
  const auth = useOptionalAuth();
  const hasAuth = Boolean(auth);

  const navigate = useSafeNavigate();
  const role = auth?.role || 'village_admin';
  const isSuperAdmin = role === 'super_admin';
  const activeVillageId = auth?.activeVillageId || null;
  const villages = auth?.villages || [];
  const actorUserId = auth?.user?.id || null;
  const isDemo = Boolean(auth?.session?.is_demo);

  const [selectedVillageId, setSelectedVillageId] = useState(
    isSuperAdmin ? 'all' : activeVillageId
  );
  const effectiveVillageId = isSuperAdmin
    ? selectedVillageId === 'all'
      ? null
      : selectedVillageId
    : activeVillageId;

  const [statusFilter, setStatusFilter] = useState(initialStatus);
  const [scopeFilter, setScopeFilter] = useState(initialScope);
  const [searchInput, setSearchInput] = useState('');
  const [page, setPage] = useState(1);

  const [opnames, setOpnames] = useState(() =>
    Array.isArray(initialStockOpnames) ? initialStockOpnames : []
  );
  const [total, setTotal] = useState(() =>
    Array.isArray(initialStockOpnames) ? initialStockOpnames.length : 0
  );
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(!Array.isArray(initialStockOpnames));
  const [loadError, setLoadError] = useState('');

  const [products, setProducts] = useState(() =>
    Array.isArray(initialProducts) ? initialProducts : []
  );
  const [categories, setCategories] = useState(() =>
    Array.isArray(initialCategories) ? initialCategories : []
  );
  const [loadingMeta, setLoadingMeta] = useState(false);

  const [createOpen, setCreateOpen] = useState(false);
  const [scopeType, setScopeType] = useState('all');
  const [categoryId, setCategoryId] = useState('');
  const [selectedProductIds, setSelectedProductIds] = useState([]);
  const [manualSearch, setManualSearch] = useState('');
  const [sessionNote, setSessionNote] = useState('');
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [confirmDeleteId, setConfirmDeleteId] = useState('');
  const [actionBusyId, setActionBusyId] = useState('');

  const goTo = useCallback(
    (path) => {
      if (navigate) {
        navigate(path);
      } else if (typeof window !== 'undefined') {
        window.location.href = path;
      }
    },
    [navigate]
  );

  const fetchOpnames = useCallback(async () => {
    if (Array.isArray(initialStockOpnames) && !hasAuth) {
      return;
    }
    if (!isSuperAdmin && !activeVillageId) {
      setOpnames([]);
      setTotal(0);
      setTotalPages(1);
      setLoading(false);
      return;
    }

    setLoading(true);
    setLoadError('');
    try {
      const res = await getAdminStockOpnames(
        {
          villageId: effectiveVillageId || 'all',
          status: statusFilter,
          scopeType: scopeFilter,
          search: searchInput.trim(),
          page,
          pageSize: PAGE_SIZE,
          isSuperAdmin,
        },
        { isDemo, actorUserId, isSuperAdmin }
      );
      setOpnames(res.stockOpnames || []);
      setTotal(res.total || 0);
      setTotalPages(res.totalPages || 1);
    } catch (err) {
      setLoadError(err?.message || 'Gagal memuat daftar stock opname.');
    } finally {
      setLoading(false);
    }
  }, [
    initialStockOpnames,
    hasAuth,
    isSuperAdmin,
    activeVillageId,
    effectiveVillageId,
    statusFilter,
    scopeFilter,
    searchInput,
    page,
    isDemo,
    actorUserId,
  ]);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (!active) return;
      fetchOpnames();
    });
    return () => {
      active = false;
    };
  }, [fetchOpnames]);

  const loadCreateMetadata = useCallback(async () => {
    if (isSuperAdmin || !activeVillageId) return;
    if (Array.isArray(initialProducts) && Array.isArray(initialCategories)) return;
    setLoadingMeta(true);
    try {
      const [prodsData, catsData] = await Promise.all([
        Array.isArray(initialProducts)
          ? Promise.resolve(initialProducts)
          : getAdminProducts(activeVillageId, { isDemo, actorUserId, isSuperAdmin: false }),
        Array.isArray(initialCategories)
          ? Promise.resolve(initialCategories)
          : getAdminCategories(activeVillageId, { isDemo, actorUserId, isSuperAdmin: false }),
      ]);
      setProducts(prodsData || []);
      setCategories(catsData || []);
    } catch (err) {
      setFormError(err?.message || 'Gagal memuat data produk dan kategori.');
    } finally {
      setLoadingMeta(false);
    }
  }, [isSuperAdmin, activeVillageId, initialProducts, initialCategories, isDemo, actorUserId]);

  const openCreateSheet = () => {
    if (isSuperAdmin) return;
    setScopeType('all');
    setCategoryId('');
    setSelectedProductIds([]);
    setManualSearch('');
    setSessionNote('');
    setFormError('');
    setCreateOpen(true);
    loadCreateMetadata();
  };

  const categoryOptionsWithCount = useMemo(() => {
    const countMap = new Map();
    for (const p of products) {
      if (p.category_id) {
        countMap.set(p.category_id, (countMap.get(p.category_id) || 0) + 1);
      }
    }
    return categories
      .filter((c) => !c.village_id || c.village_id === activeVillageId)
      .map((c) => ({
        ...c,
        productCount: countMap.get(c.id) || 0,
      }));
  }, [categories, products, activeVillageId]);

  const visibleManualProducts = useMemo(() => {
    const q = manualSearch.trim();
    if (!q) return products;
    return products.filter((p) => matchesProduct(p, q));
  }, [products, manualSearch]);

  const matchingProducts = useMemo(() => {
    if (scopeType === 'all') return products;
    if (scopeType === 'category') {
      if (!categoryId) return [];
      return products.filter((p) => p.category_id === categoryId);
    }
    if (scopeType === 'low_stock') {
      return products.filter((p) => isLowStock(p));
    }
    if (scopeType === 'selected') {
      const idSet = new Set(selectedProductIds);
      return products.filter((p) => idSet.has(p.id));
    }
    return [];
  }, [scopeType, categoryId, selectedProductIds, products]);

  const toggleManualProduct = (prodId) => {
    setFormError('');
    setSelectedProductIds((prev) =>
      prev.includes(prodId) ? prev.filter((id) => id !== prodId) : [...prev, prodId]
    );
  };

  const handleSelectAllVisibleManual = () => {
    setFormError('');
    setSelectedProductIds((prev) => {
      const set = new Set(prev);
      for (const p of visibleManualProducts) set.add(p.id);
      return Array.from(set);
    });
  };

  const handleClearManualSelection = () => {
    setSelectedProductIds([]);
  };

  const handleCreateSession = async (e) => {
    e.preventDefault();
    if (isSuperAdmin || submitting) return;

    if (scopeType === 'category' && !categoryId) {
      setFormError('Pilih kategori terlebih dahulu.');
      return;
    }
    if (scopeType === 'selected' && selectedProductIds.length === 0) {
      setFormError('Pilih minimal 1 produk untuk cakupan Pilih Manual.');
      return;
    }
    if (!loadingMeta && matchingProducts.length === 0) {
      setFormError('Tidak ada produk yang memenuhi cakupan ini.');
      return;
    }

    setSubmitting(true);
    setFormError('');
    try {
      const created = await createStockOpnameSession(
        activeVillageId,
        {
          scopeType,
          categoryId: scopeType === 'category' ? categoryId : null,
          productIds: scopeType === 'selected' ? selectedProductIds : null,
          note: sessionNote.trim() || null,
        },
        { isDemo, actorUserId, isSuperAdmin: false }
      );
      setCreateOpen(false);
      goTo(`/admin/stock-opname/${created.id}`);
    } catch (err) {
      setFormError(err?.message || 'Gagal membuat sesi stock opname.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteDraft = async (opnameId) => {
    if (isSuperAdmin || !opnameId) return;
    setActionBusyId(opnameId);
    setLoadError('');
    try {
      await deleteStockOpnameSession(opnameId, {
        isDemo,
        actorUserId,
        villageId: activeVillageId,
        isSuperAdmin: false,
      });
      setConfirmDeleteId('');
      await fetchOpnames();
    } catch (err) {
      setLoadError(err?.message || 'Gagal menghapus draft stock opname.');
    } finally {
      setActionBusyId('');
    }
  };

  const summary = useMemo(() => {
    const draftCount = opnames.filter((o) => o.status === 'draft').length;
    const finalizedCount = opnames.filter((o) => o.status === 'finalized').length;
    const netDiffValue = opnames
      .filter((o) => o.status !== 'cancelled')
      .reduce((acc, o) => acc + Number(o.total_diff_value || 0), 0);
    return {
      total: total || opnames.length,
      drafts: draftCount,
      finalized: finalizedCount,
      netDiffValue,
    };
  }, [opnames, total]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-bold text-text md:text-2xl">Stock Opname</h1>
        {!isSuperAdmin && (
          <Button type="button" onClick={openCreateSheet} className="min-h-11">
            <Plus className="h-4 w-4" aria-hidden="true" />
            Buat Sesi Opname
          </Button>
        )}
      </div>

      {isSuperAdmin && (
        <div className="flex items-center gap-2 rounded-xl border border-border bg-surface-3 px-3 py-2 text-xs font-medium text-text-2">
          <Lock className="h-4 w-4 shrink-0 text-text-3" aria-hidden="true" />
          <span>Mode baca-saja untuk Super Admin.</span>
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-xl border border-border bg-surface p-3">
          <p className="text-xs font-medium text-text-3">Total Sesi</p>
          <p className="mt-1 text-lg font-bold text-text tabular-nums">
            <Num value={summary.total} />
          </p>
        </div>
        <div className="rounded-xl border border-border bg-surface p-3">
          <p className="text-xs font-medium text-text-3">Draft Aktif</p>
          <p className="mt-1 text-lg font-bold text-warn-700 tabular-nums">
            <Num value={summary.drafts} />
          </p>
        </div>
        <div className="rounded-xl border border-border bg-surface p-3">
          <p className="text-xs font-medium text-text-3">Selesai</p>
          <p className="mt-1 text-lg font-bold text-ok-700 tabular-nums">
            <Num value={summary.finalized} />
          </p>
        </div>
        <div className="rounded-xl border border-border bg-surface p-3">
          <p className="text-xs font-medium text-text-3">Nilai Selisih</p>
          <p className="mt-1 text-lg font-bold tabular-nums">
            {renderDiffValue(summary.netDiffValue)}
          </p>
        </div>
      </div>

      <div className="space-y-3 rounded-xl border border-border bg-surface p-3">
        <div className="flex flex-wrap gap-2" role="tablist" aria-label="Filter status opname">
          {STATUS_TABS.map((tab) => {
            const active = statusFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  setStatusFilter(tab.id);
                  setPage(1);
                }}
                className={`min-h-11 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors ${
                  active
                    ? 'border-primary-700 bg-primary-50 text-primary-700'
                    : 'border-border bg-surface text-text-2 hover:bg-surface-3'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-1 gap-2 md:grid-cols-3">
          <div className={`relative ${isSuperAdmin ? '' : 'md:col-span-2'}`}>
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-text-3"
              aria-hidden="true"
            />
            <Input
              aria-label="Cari sesi stock opname"
              placeholder="Cari nomor opname atau catatan..."
              value={searchInput}
              onChange={(e) => {
                setSearchInput(e.target.value);
                setPage(1);
              }}
              className="pl-9"
            />
          </div>

          <Select
            aria-label="Filter cakupan opname"
            value={scopeFilter}
            onChange={(e) => {
              setScopeFilter(e.target.value);
              setPage(1);
            }}
          >
            <option value="all">Semua Cakupan</option>
            <option value="category">Per Kategori</option>
            <option value="low_stock">Stok Menipis</option>
            <option value="selected">Pilih Manual</option>
          </Select>

          {isSuperAdmin && (
            <Select
              aria-label="Filter KDKMP"
              value={selectedVillageId || 'all'}
              onChange={(e) => {
                setSelectedVillageId(e.target.value);
                setPage(1);
              }}
            >
              <option value="all">Semua KDKMP</option>
              {villages.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.business_name || `KDKMP Desa ${v.name}`}
                </option>
              ))}
            </Select>
          )}
        </div>
      </div>

      {loadError && (
        <div
          role="alert"
          className="rounded-xl border border-primary-700/30 bg-primary-50 px-3 py-2 text-xs font-medium text-primary-700"
        >
          {loadError}
        </div>
      )}

      {loading ? (
        <div className="space-y-2">
          {[1, 2, 3].map((n) => (
            <div key={n} className="h-24 animate-pulse rounded-xl border border-border bg-surface-3" />
          ))}
        </div>
      ) : opnames.length === 0 ? (
        <div className="rounded-xl border border-border bg-surface py-10">
          <EmptyState
            message="Belum ada sesi stock opname."
            actionLabel={!isSuperAdmin ? 'Buat Sesi Opname' : undefined}
            onAction={!isSuperAdmin ? openCreateSheet : undefined}
          />
        </div>
      ) : (
        <>
          <div className="space-y-3 md:hidden">
            {opnames.map((so) => {
              const meta = STATUS_META[so.status] || STATUS_META.draft;
              const isDraft = so.status === 'draft';
              const confirmingDelete = confirmDeleteId === so.id;
              return (
                <article
                  key={so.id}
                  className="space-y-2.5 rounded-xl border border-border bg-surface p-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-text tabular-nums">
                        {so.opname_number}
                      </p>
                      <p className="text-xs text-text-3">
                        <DateText value={so.created_at} mode="datetime" />
                      </p>
                    </div>
                    <Badge variant={meta.variant}>{meta.label}</Badge>
                  </div>

                  {isSuperAdmin && (
                    <p className="text-xs font-medium text-text-2">{so.kdkmp_name}</p>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-surface-3 px-2.5 py-2 text-xs">
                    <span className="font-medium text-text-2">{getScopeDisplay(so)}</span>
                    <span className="font-semibold text-text tabular-nums">
                      <Num value={so.total_items} /> item
                    </span>
                  </div>

                  <div className="flex items-center justify-between text-xs">
                    <span className="text-text-3">
                      Selisih qty: {renderDiffQty(so.total_diff_qty)}
                    </span>
                    <span className="text-text-3">
                      Nilai: {renderDiffValue(so.total_diff_value)}
                    </span>
                  </div>

                  {so.note && (
                    <p className="truncate text-xs text-text-3">{so.note}</p>
                  )}

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <Button
                      type="button"
                      variant={isDraft && !isSuperAdmin ? 'primary' : 'secondary'}
                      size="sm"
                      className="min-h-11 flex-1"
                      onClick={() => goTo(`/admin/stock-opname/${so.id}`)}
                    >
                      {isDraft && !isSuperAdmin ? (
                        <>
                          <ClipboardCheck className="h-4 w-4" aria-hidden="true" />
                          Hitung Fisik
                        </>
                      ) : (
                        <>
                          <Eye className="h-4 w-4" aria-hidden="true" />
                          Lihat Hasil
                        </>
                      )}
                    </Button>

                    {isDraft && !isSuperAdmin && (
                      confirmingDelete ? (
                        <div className="flex items-center gap-1.5">
                          <Button
                            type="button"
                            variant="primary"
                            size="sm"
                            className="min-h-11"
                            disabled={actionBusyId === so.id}
                            onClick={() => handleDeleteDraft(so.id)}
                          >
                            Ya, Hapus
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            className="min-h-11"
                            onClick={() => setConfirmDeleteId('')}
                          >
                            Batal
                          </Button>
                        </div>
                      ) : (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="min-h-11 text-primary-700"
                          aria-label={`Hapus draft ${so.opname_number}`}
                          onClick={() => setConfirmDeleteId(so.id)}
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </Button>
                      )
                    )}
                  </div>
                </article>
              );
            })}
          </div>

          <div className="hidden overflow-hidden rounded-xl border border-border bg-surface md:block">
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead className="border-b border-border bg-surface-3 text-xs font-semibold text-text-2">
                  <tr>
                    <th className="px-4 py-3">Nomor &amp; Tanggal</th>
                    {isSuperAdmin && <th className="px-4 py-3">KDKMP</th>}
                    <th className="px-4 py-3">Cakupan</th>
                    <th className="px-4 py-3 text-right">Produk</th>
                    <th className="px-4 py-3 text-right">Selisih Qty</th>
                    <th className="px-4 py-3 text-right">Nilai Selisih</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {opnames.map((so) => {
                    const meta = STATUS_META[so.status] || STATUS_META.draft;
                    const isDraft = so.status === 'draft';
                    const confirmingDelete = confirmDeleteId === so.id;
                    return (
                      <tr key={so.id} className="hover:bg-surface-3/60">
                        <td className="px-4 py-3 align-top">
                          <div className="font-semibold text-text tabular-nums">
                            {so.opname_number}
                          </div>
                          <div className="text-xs text-text-3">
                            <DateText value={so.created_at} mode="datetime" />
                          </div>
                          {so.note && (
                            <div className="mt-0.5 max-w-xs truncate text-xs text-text-3">
                              {so.note}
                            </div>
                          )}
                        </td>
                        {isSuperAdmin && (
                          <td className="px-4 py-3 align-top text-xs font-medium text-text-2">
                            {so.kdkmp_name}
                          </td>
                        )}
                        <td className="px-4 py-3 align-top text-xs font-medium text-text-2">
                          {getScopeDisplay(so)}
                        </td>
                        <td className="px-4 py-3 text-right align-top tabular-nums">
                          <Num value={so.total_items} />
                        </td>
                        <td className="px-4 py-3 text-right align-top tabular-nums">
                          {renderDiffQty(so.total_diff_qty)}
                        </td>
                        <td className="px-4 py-3 text-right align-top tabular-nums">
                          {renderDiffValue(so.total_diff_value)}
                        </td>
                        <td className="px-4 py-3 align-top">
                          <Badge variant={meta.variant}>{meta.label}</Badge>
                        </td>
                        <td className="px-4 py-3 text-right align-top">
                          <div className="inline-flex items-center justify-end gap-1.5">
                            <Button
                              type="button"
                              variant={isDraft && !isSuperAdmin ? 'primary' : 'secondary'}
                              size="sm"
                              onClick={() => goTo(`/admin/stock-opname/${so.id}`)}
                            >
                              {isDraft && !isSuperAdmin ? 'Hitung Fisik' : 'Detail'}
                            </Button>

                            {isDraft && !isSuperAdmin && (
                              confirmingDelete ? (
                                <>
                                  <Button
                                    type="button"
                                    variant="primary"
                                    size="sm"
                                    disabled={actionBusyId === so.id}
                                    onClick={() => handleDeleteDraft(so.id)}
                                  >
                                    Hapus
                                  </Button>
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="sm"
                                    onClick={() => setConfirmDeleteId('')}
                                  >
                                    Batal
                                  </Button>
                                </>
                              ) : (
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="sm"
                                  className="text-primary-700"
                                  aria-label={`Hapus draft ${so.opname_number}`}
                                  onClick={() => setConfirmDeleteId(so.id)}
                                >
                                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                                </Button>
                              )
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          <Pagination
            currentPage={page}
            totalPages={totalPages}
            totalItems={total}
            pageSize={PAGE_SIZE}
            onPageChange={setPage}
          />
        </>
      )}

      <Sheet
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Buat Sesi Stock Opname"
        dialogOnLg
        footer={
          <div className="flex flex-wrap items-center justify-end gap-2">
            <Button
              type="button"
              variant="secondary"
              className="min-h-11"
              onClick={() => setCreateOpen(false)}
              disabled={submitting}
            >
              Batal
            </Button>
            <Button
              type="submit"
              form="create-stock-opname-form"
              className="min-h-11"
              disabled={submitting || loadingMeta || matchingProducts.length === 0}
            >
              <CheckSquare className="h-4 w-4" aria-hidden="true" />
              {submitting ? 'Membuat...' : 'Mulai Opname'}
            </Button>
          </div>
        }
      >
        <form id="create-stock-opname-form" onSubmit={handleCreateSession} className="space-y-4">
          <div className="space-y-1.5">
            <span className="block text-xs font-semibold text-text-2">Cakupan Produk</span>
            <div className="grid grid-cols-2 gap-2">
              {SCOPE_CHOICES.map((opt) => {
                const active = scopeType === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      setScopeType(opt.id);
                      setFormError('');
                    }}
                    className={`min-h-11 rounded-xl border px-3 py-2 text-left text-xs font-semibold transition-colors ${
                      active
                        ? 'border-primary-700 bg-primary-50 text-primary-700'
                        : 'border-border bg-surface text-text-2 hover:bg-surface-3'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {scopeType === 'category' && (
            <Select
              label="Pilih Kategori"
              value={categoryId}
              onChange={(e) => {
                setCategoryId(e.target.value);
                setFormError('');
              }}
              required
            >
              <option value="">-- Pilih Kategori --</option>
              {categoryOptionsWithCount.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.name} ({cat.productCount})
                </option>
              ))}
            </Select>
          )}

          {scopeType === 'selected' && (
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-text-2">
                  Pilih Produk (<Num value={selectedProductIds.length} />)
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleSelectAllVisibleManual}
                    className="text-xs font-semibold text-primary-700 hover:underline"
                  >
                    Pilih Semua Tampak
                  </button>
                  <button
                    type="button"
                    onClick={handleClearManualSelection}
                    className="text-xs font-semibold text-text-3 hover:underline"
                  >
                    Kosongkan
                  </button>
                </div>
              </div>

              <div className="relative">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-text-3"
                  aria-hidden="true"
                />
                <Input
                  aria-label="Cari produk untuk opname manual"
                  placeholder="Cari nama atau barcode produk..."
                  value={manualSearch}
                  onChange={(e) => setManualSearch(e.target.value)}
                  className="pl-9"
                />
              </div>

              <div className="max-h-60 divide-y divide-border overflow-y-auto rounded-xl border border-border bg-surface">
                {visibleManualProducts.length === 0 ? (
                  <p className="px-3 py-4 text-center text-xs text-text-3">
                    Produk tidak ditemukan.
                  </p>
                ) : (
                  visibleManualProducts.map((p) => {
                    const checked = selectedProductIds.includes(p.id);
                    return (
                      <label
                        key={p.id}
                        className="flex min-h-11 cursor-pointer items-center justify-between gap-2 px-3 py-2 text-xs hover:bg-surface-3"
                      >
                        <span className="flex min-w-0 items-center gap-2">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleManualProduct(p.id)}
                            className="h-4 w-4 shrink-0 rounded border-border text-primary-700 focus:ring-primary-700"
                          />
                          <span className="truncate font-medium text-text">{p.name}</span>
                        </span>
                        <span className="shrink-0 text-text-3 tabular-nums">
                          <Num value={p.stock_qty ?? 0} /> {p.unit || 'pcs'}
                        </span>
                      </label>
                    );
                  })
                )}
              </div>
            </div>
          )}

          <div
            className={`rounded-xl border px-3 py-2 text-xs font-medium ${
              matchingProducts.length === 0 && !loadingMeta
                ? 'border-primary-700/30 bg-primary-50 text-primary-700'
                : 'border-border bg-surface-3 text-text-2'
            }`}
          >
            {loadingMeta ? (
              <span>Memuat daftar produk...</span>
            ) : (
              <span>
                <strong className="text-text tabular-nums">
                  <Num value={matchingProducts.length} />
                </strong>{' '}
                produk akan masuk ke sesi ini.
              </span>
            )}
          </div>

          <Input
            label="Catatan Sesi (Opsional)"
            placeholder="Misal: Opname rutin rak sembako"
            value={sessionNote}
            onChange={(e) => setSessionNote(e.target.value)}
            maxLength={300}
          />

          {formError && (
            <p role="alert" className="text-xs font-medium text-primary-700">
              {formError}
            </p>
          )}
        </form>
      </Sheet>
    </div>
  );
}

export default AdminStockOpnamePage;
