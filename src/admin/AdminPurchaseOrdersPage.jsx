import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router';
import {
  Plus,
  Search,
  Users,
  CheckCircle2,
  ClipboardList,
  Clock,
  Building2,
} from 'lucide-react';
import {
  Button,
  Badge,
  Input,
  Select,
  Skeleton,
  EmptyState,
  Num,
  DateText,
  Pagination,
} from '../components/ui';
import {
  approvePoNote,
  getAdminPurchaseOrders,
  getAdminSuppliers,
} from '../lib/api';
import { useAuth } from './AuthContext';
import { SuppliersSheet } from './SuppliersSheet';

const STATUS_TABS = [
  { value: 'all', label: 'Semua' },
  { value: 'pending_pos', label: 'Menunggu POS Asli' },
  { value: 'received', label: 'Disetujui POS Asli' },
  { value: 'cancelled', label: 'Dibatalkan' },
];

const PO_STATUS_CONFIG = {
  draft: { label: 'Menunggu POS Asli', variant: 'warn' },
  ordered: { label: 'Menunggu POS Asli', variant: 'warn' },
  partial: { label: 'Menunggu POS Asli', variant: 'warn' },
  received: { label: 'Disetujui POS Asli', variant: 'ok' },
  cancelled: { label: 'Dibatalkan', variant: 'mute' },
};

const PAGE_SIZE = 15;

function isPendingPosStatus(status) {
  return status === 'draft' || status === 'ordered' || status === 'partial';
}

function getPoItemSummary(po) {
  const items = Array.isArray(po?.items) ? po.items : [];
  const totalQty = items.reduce(
    (sum, it) => sum + Math.max(0, Number(it.qty_ordered ?? it.qty ?? 0)),
    0
  );
  const previewNames = items
    .slice(0, 2)
    .map((it) => it.product_name || 'Produk')
    .filter(Boolean)
    .join(', ');
  const extraCount = Math.max(0, items.length - 2);
  return {
    itemCount: items.length,
    totalQty,
    previewText: extraCount > 0 ? `${previewNames} +${extraCount} lainnya` : previewNames,
  };
}

export function AdminPurchaseOrdersPage({
  initialPurchaseOrders = null,
  initialSuppliers = null,
  initialStatus = 'all',
  initialSearch = '',
  initialPage = 1,
  initialTotal = null,
}) {
  let auth = null;
  try {
    // eslint-disable-next-line react-hooks/rules-of-hooks
    auth = useAuth();
  } catch {
    // fallback when rendered outside AuthProvider in unit tests
  }

  const role = auth?.role || 'village_admin';
  const isSuperAdmin = role === 'super_admin';
  const isDemo = auth?.session?.is_demo ? true : undefined;
  const activeVillageId = auth?.activeVillageId || '';

  const [selectedVillageId, setSelectedVillageId] = useState(
    isSuperAdmin ? 'all' : activeVillageId
  );
  const effectiveVillageId = isSuperAdmin
    ? selectedVillageId === 'all'
      ? null
      : selectedVillageId
    : activeVillageId;

  const [statusFilter, setStatusFilter] = useState(initialStatus);
  const [supplierFilter, setSupplierFilter] = useState('all');
  const [searchInput, setSearchInput] = useState(initialSearch);
  const [debouncedSearch, setDebouncedSearch] = useState(initialSearch);
  const [page, setPage] = useState(initialPage);

  const [purchaseOrders, setPurchaseOrders] = useState(() => initialPurchaseOrders || []);
  const [suppliers, setSuppliers] = useState(() => initialSuppliers || []);
  const [total, setTotal] = useState(() =>
    initialTotal !== null
      ? initialTotal
      : Array.isArray(initialPurchaseOrders)
        ? initialPurchaseOrders.length
        : 0
  );
  const [totalPages, setTotalPages] = useState(() =>
    Math.max(
      1,
      Math.ceil(
        (initialTotal !== null
          ? initialTotal
          : Array.isArray(initialPurchaseOrders)
            ? initialPurchaseOrders.length
            : 0) / PAGE_SIZE
      )
    )
  );
  const [loading, setLoading] = useState(() => initialPurchaseOrders === null);
  const [error, setError] = useState('');
  const [toastMsg, setToastMsg] = useState('');
  const [suppliersSheetOpen, setSuppliersSheetOpen] = useState(false);
  const [confirmApproveId, setConfirmApproveId] = useState('');
  const [approvingId, setApprovingId] = useState('');

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSearch(searchInput);
      setPage(1);
    }, 250);
    return () => clearTimeout(t);
  }, [searchInput]);

  useEffect(() => {
    if (!toastMsg) return undefined;
    const t = setTimeout(() => setToastMsg(''), 3200);
    return () => clearTimeout(t);
  }, [toastMsg]);

  const fetchData = useCallback(async () => {
    if (!isSuperAdmin && !effectiveVillageId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const [poRes, supRes] = await Promise.all([
        getAdminPurchaseOrders(
          {
            villageId: effectiveVillageId,
            status: statusFilter,
            supplierId: supplierFilter,
            search: debouncedSearch,
            page,
            pageSize: PAGE_SIZE,
            isSuperAdmin,
          },
          { isDemo }
        ),
        getAdminSuppliers(
          {
            villageId: effectiveVillageId,
            activeOnly: false,
            isSuperAdmin,
          },
          { isDemo }
        ),
      ]);
      setPurchaseOrders(poRes.purchaseOrders || []);
      setTotal(poRes.total || 0);
      setTotalPages(poRes.totalPages || 1);
      setSuppliers(supRes || []);
    } catch (err) {
      setError(err?.message || 'Gagal memuat Catatan PO.');
    } finally {
      setLoading(false);
    }
  }, [
    isSuperAdmin,
    effectiveVillageId,
    statusFilter,
    supplierFilter,
    debouncedSearch,
    page,
    isDemo,
  ]);

  useEffect(() => {
    if (initialPurchaseOrders !== null) {
      return undefined;
    }
    if (!isSuperAdmin && !effectiveVillageId) {
      return undefined;
    }
    let cancelled = false;
    Promise.resolve().then(() => {
      if (!cancelled) {
        fetchData();
      }
    });
    return () => {
      cancelled = true;
    };
  }, [fetchData, initialPurchaseOrders, isSuperAdmin, effectiveVillageId]);

  const handleStatusChange = (nextStatus) => {
    setStatusFilter(nextStatus);
    setPage(1);
    setConfirmApproveId('');
  };

  const handleVillageChange = (e) => {
    setSelectedVillageId(e.target.value);
    setSupplierFilter('all');
    setPage(1);
    setConfirmApproveId('');
  };

  const handleConfirmApprove = async (po) => {
    if (isSuperAdmin || !po?.id || approvingId) return;
    setApprovingId(po.id);
    setError('');
    try {
      const updated = await approvePoNote(
        po.id,
        {},
        {
          villageId: po.village_id || effectiveVillageId,
          isDemo,
        }
      );
      setPurchaseOrders((prev) =>
        prev.map((row) => (row.id === updated.id ? updated : row))
      );
      setConfirmApproveId('');
      setToastMsg('Catatan PO disetujui. Stok produk berhasil ditambahkan.');
    } catch (err) {
      setError(err?.message || 'Gagal menyetujui Catatan PO.');
    } finally {
      setApprovingId('');
    }
  };

  const summaryStats = useMemo(() => {
    let pendingCount = 0;
    let approvedCount = 0;

    for (const po of purchaseOrders) {
      if (isPendingPosStatus(po.status)) {
        pendingCount += 1;
      } else if (po.status === 'received') {
        approvedCount += 1;
      }
    }

    return { pendingCount, approvedCount };
  }, [purchaseOrders]);

  const villageOptions = useMemo(() => {
    const list = Array.isArray(auth?.villages) ? auth.villages : [];
    return [
      { value: 'all', label: 'Semua KDKMP' },
      ...list.map((v) => ({
        value: v.id,
        label: v.business_name || `KDKMP ${v.name}`,
      })),
    ];
  }, [auth]);

  const supplierOptions = useMemo(() => {
    return [
      { value: 'all', label: 'Semua Supplier' },
      { value: 'none', label: 'Tanpa Supplier' },
      ...suppliers.map((s) => ({
        value: s.id,
        label: s.is_po_agrinas ? `${s.name} (PO Agrinas)` : s.name,
      })),
    ];
  }, [suppliers]);

  return (
    <div className="space-y-4">
      {toastMsg && (
        <div
          role="status"
          className="rounded-lg border border-ok-700/30 bg-ok-50 px-3.5 py-2.5 text-sm font-semibold text-ok-700"
        >
          {toastMsg}
        </div>
      )}

      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <h1 className="text-lg font-extrabold text-text md:text-xl">
          Catatan PO
        </h1>
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            className="min-h-11"
            onClick={() => setSuppliersSheetOpen(true)}
          >
            <Users className="h-4 w-4" aria-hidden="true" />
            Supplier
          </Button>
          {!isSuperAdmin && (
            <Link to="/admin/pembelian/tambah">
              <Button type="button" variant="primary" size="sm" className="min-h-11">
                <Plus className="h-4 w-4" aria-hidden="true" />
                Catatan PO
              </Button>
            </Link>
          )}
        </div>
      </div>

      {/* Ringkasan */}
      <div className="grid grid-cols-3 gap-2 sm:gap-3">
        <div className="rounded-xl border border-border bg-surface p-2.5 sm:p-3.5">
          <div className="flex items-center justify-between gap-1 text-[11px] sm:text-xs font-medium text-text-3">
            <span className="line-clamp-2 leading-tight">Total Catatan PO</span>
            <ClipboardList className="hidden sm:block h-4 w-4 shrink-0 text-text-3" aria-hidden="true" />
          </div>
          <div className="mt-1 text-lg sm:text-xl font-extrabold text-text tabular-nums">
            <Num value={total} />
          </div>
        </div>

        <div className="rounded-xl border border-border bg-surface p-2.5 sm:p-3.5">
          <div className="flex items-center justify-between gap-1 text-[11px] sm:text-xs font-medium text-text-3">
            <span className="line-clamp-2 leading-tight">Menunggu POS Asli</span>
            <Clock className="hidden sm:block h-4 w-4 shrink-0 text-warn-700" aria-hidden="true" />
          </div>
          <div className="mt-1 text-lg sm:text-xl font-extrabold text-warn-700 tabular-nums">
            <Num value={summaryStats.pendingCount} />
          </div>
        </div>

        <div className="rounded-xl border border-border bg-surface p-2.5 sm:p-3.5">
          <div className="flex items-center justify-between gap-1 text-[11px] sm:text-xs font-medium text-text-3">
            <span className="line-clamp-2 leading-tight">Disetujui POS Asli</span>
            <CheckCircle2 className="hidden sm:block h-4 w-4 shrink-0 text-ok-700" aria-hidden="true" />
          </div>
          <div className="mt-1 text-lg sm:text-xl font-extrabold text-ok-700 tabular-nums">
            <Num value={summaryStats.approvedCount} />
          </div>
        </div>
      </div>

      {/* Tab Status */}
      <div
        className="no-scrollbar flex flex-nowrap items-center gap-1.5 overflow-x-auto pb-1"
        role="tablist"
        aria-label="Filter status Catatan PO"
      >
        {STATUS_TABS.map((tab) => {
          const active = statusFilter === tab.value;
          return (
            <button
              key={tab.value}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => handleStatusChange(tab.value)}
              className={`min-h-11 shrink-0 rounded-lg border px-3 text-xs font-semibold transition-colors cursor-pointer ${
                active
                  ? 'border-primary-700 bg-primary-700 text-white'
                  : 'border-border bg-surface text-text-2 hover:bg-surface-3 hover:text-text'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Filter Bar */}
      <div className="flex flex-col gap-2 md:flex-row md:items-center">
        <div className="relative flex-1">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-text-3"
            aria-hidden="true"
          />
          <Input
            type="search"
            enterKeyHint="search"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Cari nomor PO atau catatan..."
            aria-label="Cari Catatan PO"
            className="pl-9"
          />
        </div>

        <div className={`grid gap-2 sm:flex sm:items-center ${isSuperAdmin ? 'grid-cols-2' : 'grid-cols-1'}`}>
          <Select
            aria-label="Filter Supplier"
            value={supplierFilter}
            onChange={(e) => {
              setSupplierFilter(e.target.value);
              setPage(1);
            }}
            options={supplierOptions}
            containerClassName="min-w-0 sm:min-w-[190px]"
          />

          {isSuperAdmin && (
            <Select
              aria-label="Filter KDKMP"
              value={selectedVillageId}
              onChange={handleVillageChange}
              options={villageOptions}
              containerClassName="min-w-0 sm:min-w-[200px]"
            />
          )}
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-primary-600 bg-primary-50 px-4 py-3 text-sm font-medium text-primary-800">
          {error}
        </div>
      )}

      {/* Content */}
      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-24 w-full rounded-xl" />
          ))}
        </div>
      ) : purchaseOrders.length === 0 ? (
        <EmptyState
          message="Belum ada Catatan PO."
          action={
            !isSuperAdmin ? (
              <Link to="/admin/pembelian/tambah">
                <Button type="button" variant="primary" size="sm">
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  Catatan PO
                </Button>
              </Link>
            ) : null
          }
        />
      ) : (
        <>
          {/* Mobile cards */}
          <div className="space-y-3 md:hidden">
            {purchaseOrders.map((po) => {
              const statusMeta = PO_STATUS_CONFIG[po.status] || PO_STATUS_CONFIG.draft;
              const { itemCount, totalQty, previewText } = getPoItemSummary(po);
              const isPending = isPendingPosStatus(po.status);
              const canApprove = !isSuperAdmin && isPending;
              const isConfirming = confirmApproveId === po.id;
              const isApproving = approvingId === po.id;

              return (
                <div
                  key={po.id}
                  className="rounded-xl border border-border bg-surface p-3.5 space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <Link
                        to={`/admin/pembelian/${po.id}`}
                        className="font-mono text-sm font-bold text-primary-700 hover:underline"
                      >
                        {po.po_number}
                      </Link>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5">
                        <Badge variant={statusMeta.variant}>{statusMeta.label}</Badge>
                        {po.supplier?.is_po_agrinas && (
                          <Badge variant="ok">PO Agrinas</Badge>
                        )}
                      </div>
                    </div>
                    <div className="shrink-0 text-right">
                      <div className="text-xs font-medium text-text-3">Tanggal PO</div>
                      <div className="text-xs font-semibold text-text tabular-nums">
                        <DateText value={po.purchase_date} />
                      </div>
                    </div>
                  </div>

                  <div className="text-xs text-text-2 space-y-0.5">
                    <div className="font-semibold text-text">
                      {po.supplier?.name || 'Tanpa Supplier'}
                    </div>
                    {isSuperAdmin && po.kdkmp_name && (
                      <div className="inline-flex items-center gap-1 text-text-3">
                        <Building2 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{po.kdkmp_name}</span>
                      </div>
                    )}
                    <div className="tabular-nums text-text-2">
                      <Num value={itemCount} /> produk · <Num value={totalQty} /> unit
                    </div>
                    {previewText && (
                      <p className="truncate text-text-3">{previewText}</p>
                    )}
                  </div>

                  {isConfirming ? (
                    <div className="rounded-lg border border-border bg-surface-3 p-2.5 space-y-2">
                      <p className="text-xs font-semibold text-text">
                        Stok di POS asli sudah masuk? Tambah <Num value={totalQty} /> unit ke katalog.
                      </p>
                      <div className="grid grid-cols-2 gap-2">
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          className="min-h-11 w-full"
                          disabled={isApproving}
                          onClick={() => setConfirmApproveId('')}
                        >
                          Batal
                        </Button>
                        <Button
                          type="button"
                          variant="primary"
                          size="sm"
                          className="min-h-11 w-full"
                          disabled={isApproving}
                          onClick={() => handleConfirmApprove(po)}
                        >
                          {isApproving ? 'Menyimpan...' : 'Ya, Tambah Stok'}
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <div className={`grid gap-2 pt-2 border-t border-border ${canApprove ? 'grid-cols-2' : 'grid-cols-1'}`}>
                      <Link to={`/admin/pembelian/${po.id}`} className="min-h-11">
                        <Button type="button" variant="secondary" size="sm" className="min-h-11 w-full">
                          Detail
                        </Button>
                      </Link>
                      {canApprove && (
                        <Button
                          type="button"
                          variant="primary"
                          size="sm"
                          className="min-h-11 w-full"
                          onClick={() => setConfirmApproveId(po.id)}
                        >
                          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                          <span>Disetujui POS Asli</span>
                        </Button>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Desktop table */}
          <div className="hidden md:block overflow-x-auto rounded-xl border border-border bg-surface">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border bg-surface-3 text-xs font-semibold uppercase tracking-wide text-text-3">
                <tr>
                  <th className="px-4 py-3">Nomor PO &amp; Status</th>
                  <th className="px-4 py-3">Tanggal PO</th>
                  <th className="px-4 py-3">PO Dari</th>
                  {isSuperAdmin && <th className="px-4 py-3">KDKMP</th>}
                  <th className="px-4 py-3 text-right">Item</th>
                  <th className="px-4 py-3 text-right">Total Unit</th>
                  <th className="px-4 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {purchaseOrders.map((po) => {
                  const statusMeta = PO_STATUS_CONFIG[po.status] || PO_STATUS_CONFIG.draft;
                  const { itemCount, totalQty, previewText } = getPoItemSummary(po);
                  const isPending = isPendingPosStatus(po.status);
                  const canApprove = !isSuperAdmin && isPending;
                  const isConfirming = confirmApproveId === po.id;
                  const isApproving = approvingId === po.id;

                  return (
                    <tr key={po.id} className="hover:bg-surface-3/40">
                      <td className="px-4 py-3 align-top">
                        <Link
                          to={`/admin/pembelian/${po.id}`}
                          className="font-mono font-bold text-primary-700 hover:underline"
                        >
                          {po.po_number}
                        </Link>
                        <div className="mt-1 flex flex-wrap items-center gap-1.5">
                          <Badge variant={statusMeta.variant}>{statusMeta.label}</Badge>
                          {po.supplier?.is_po_agrinas && (
                            <Badge variant="ok">PO Agrinas</Badge>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3 align-top text-xs text-text-2 tabular-nums">
                        <div className="font-semibold text-text">
                          <DateText value={po.purchase_date} />
                        </div>
                        {po.received_at && po.status === 'received' && (
                          <div className="mt-0.5 text-text-3">
                            Disetujui: <DateText value={po.received_at} />
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 align-top">
                        <div className="font-medium text-text">
                          {po.supplier?.name || 'Tanpa Supplier'}
                        </div>
                        {previewText && (
                          <div className="mt-0.5 max-w-xs truncate text-xs text-text-3">
                            {previewText}
                          </div>
                        )}
                      </td>
                      {isSuperAdmin && (
                        <td className="px-4 py-3 align-top text-xs text-text-2">
                          {po.kdkmp_name}
                        </td>
                      )}
                      <td className="px-4 py-3 align-top text-right font-semibold text-text tabular-nums">
                        <Num value={itemCount} />
                      </td>
                      <td className="px-4 py-3 align-top text-right font-semibold text-text tabular-nums">
                        <Num value={totalQty} />
                      </td>
                      <td className="px-4 py-3 align-top">
                        {isConfirming ? (
                          <div className="flex items-center justify-end gap-1.5">
                            <Button
                              type="button"
                              variant="secondary"
                              size="sm"
                              disabled={isApproving}
                              onClick={() => setConfirmApproveId('')}
                            >
                              Batal
                            </Button>
                            <Button
                              type="button"
                              variant="primary"
                              size="sm"
                              disabled={isApproving}
                              onClick={() => handleConfirmApprove(po)}
                            >
                              {isApproving ? 'Menyimpan...' : 'Ya, Tambah Stok'}
                            </Button>
                          </div>
                        ) : (
                          <div className="flex items-center justify-end gap-1.5">
                            {canApprove && (
                              <Button
                                type="button"
                                variant="primary"
                                size="sm"
                                onClick={() => setConfirmApproveId(po.id)}
                              >
                                Disetujui POS Asli
                              </Button>
                            )}
                            <Link to={`/admin/pembelian/${po.id}`}>
                              <Button type="button" variant="secondary" size="sm">
                                Detail
                              </Button>
                            </Link>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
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

      <SuppliersSheet
        open={suppliersSheetOpen}
        onClose={() => setSuppliersSheetOpen(false)}
        villageId={effectiveVillageId}
        readOnly={isSuperAdmin}
        onChanged={({ suppliers: updatedList }) => {
          if (Array.isArray(updatedList)) {
            setSuppliers(updatedList);
          }
        }}
      />
    </div>
  );
}

export default AdminPurchaseOrdersPage;
