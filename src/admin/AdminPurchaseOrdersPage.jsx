import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router';
import {
  Plus,
  Search,
  Users,
  PackageCheck,
  Wallet,
  Eye,
  Building2,
} from 'lucide-react';
import {
  Button,
  Badge,
  Input,
  Select,
  Skeleton,
  EmptyState,
  Money,
  Num,
  DateText,
  Pagination,
} from '../components/ui';
import { getAdminPurchaseOrders, getAdminSuppliers } from '../lib/api';
import { getPoDueStatus } from '../lib/inventory';
import { useAuth } from './AuthContext';
import { SuppliersSheet } from './SuppliersSheet';
import { PoReceiveSheet } from './PoReceiveSheet';

const STATUS_TABS = [
  { value: 'all', label: 'Semua' },
  { value: 'draft', label: 'Draft' },
  { value: 'ordered', label: 'Dipesan' },
  { value: 'partial', label: 'Parsial' },
  { value: 'received', label: 'Diterima' },
  { value: 'cancelled', label: 'Dibatalkan' },
];

const PO_STATUS_CONFIG = {
  draft: { label: 'Draft', variant: 'mute' },
  ordered: { label: 'Dipesan', variant: 'warn' },
  partial: { label: 'Parsial', variant: 'warn' },
  received: { label: 'Diterima', variant: 'ok' },
  cancelled: { label: 'Dibatalkan', variant: 'mute' },
};

const PAYMENT_STATUS_CONFIG = {
  unpaid: { label: 'Belum Lunas', variant: 'primary' },
  partial: { label: 'Sebagian', variant: 'warn' },
  paid: { label: 'Lunas', variant: 'ok' },
};

const PAGE_SIZE = 15;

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
  const villages = auth?.villages || [];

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
    initialTotal !== null ? initialTotal : Array.isArray(initialPurchaseOrders) ? initialPurchaseOrders.length : 0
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

  const [suppliersSheetOpen, setSuppliersSheetOpen] = useState(false);
  const [receiveSheetState, setReceiveSheetState] = useState({
    open: false,
    po: null,
    tab: 'receive',
  });

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
    }, 250);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const loadPurchaseOrders = useCallback(async () => {
    if (!isSuperAdmin && !effectiveVillageId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const res = await getAdminPurchaseOrders(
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
      );
      setPurchaseOrders(res.purchaseOrders || []);
      setTotal(Number(res.total || 0));
      setTotalPages(Math.max(1, Number(res.totalPages || 1)));
    } catch (err) {
      setError(err?.message || 'Gagal memuat daftar pembelian.');
    } finally {
      setLoading(false);
    }
  }, [
    effectiveVillageId,
    isSuperAdmin,
    statusFilter,
    supplierFilter,
    debouncedSearch,
    page,
    isDemo,
  ]);

  useEffect(() => {
    if (initialSuppliers !== null) return undefined;
    if (!isSuperAdmin && !effectiveVillageId) return undefined;
    let active = true;
    Promise.resolve()
      .then(() =>
        getAdminSuppliers(
          {
            villageId: effectiveVillageId,
            isSuperAdmin,
          },
          { isDemo }
        )
      )
      .then((list) => {
        if (!active) return;
        setSuppliers(Array.isArray(list) ? list : []);
      })
      .catch(() => {
        // ignore supplier list failure in filter dropdown
      });
    return () => {
      active = false;
    };
  }, [effectiveVillageId, isSuperAdmin, isDemo, initialSuppliers]);

  useEffect(() => {
    if (
      initialPurchaseOrders !== null &&
      statusFilter === initialStatus &&
      debouncedSearch === initialSearch &&
      supplierFilter === 'all' &&
      page === initialPage
    ) {
      return undefined;
    }
    if (!isSuperAdmin && !effectiveVillageId) {
      return undefined;
    }
    let active = true;
    Promise.resolve()
      .then(() => {
        if (!active) return null;
        setLoading(true);
        setError('');
        return getAdminPurchaseOrders(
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
        );
      })
      .then((res) => {
        if (!active || !res) return;
        setPurchaseOrders(res.purchaseOrders || []);
        setTotal(Number(res.total || 0));
        setTotalPages(Math.max(1, Number(res.totalPages || 1)));
      })
      .catch((err) => {
        if (!active) return;
        setError(err?.message || 'Gagal memuat daftar pembelian.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [
    effectiveVillageId,
    isSuperAdmin,
    statusFilter,
    supplierFilter,
    debouncedSearch,
    page,
    isDemo,
    initialPurchaseOrders,
    initialStatus,
    initialSearch,
    initialPage,
  ]);

  const summary = useMemo(() => {
    let unpaidTotal = 0;
    let overdueCount = 0;
    for (const po of purchaseOrders) {
      if (po.status === 'cancelled') continue;
      const rem = Math.max(0, Number(po.total_amount || 0) - Number(po.paid_amount || 0));
      if (rem > 0) {
        unpaidTotal += rem;
        const due = getPoDueStatus(po);
        if (due.state === 'overdue' || due.state === 'due_today') {
          overdueCount += 1;
        }
      }
    }
    return { unpaidTotal, overdueCount };
  }, [purchaseOrders]);

  const handleOpenSheet = (po, tab) => {
    setReceiveSheetState({ open: true, po, tab });
  };

  const handlePoUpdated = () => {
    loadPurchaseOrders();
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h1 className="text-lg font-bold text-text md:text-xl">Pembelian & PO</h1>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="secondary"
            onClick={() => setSuppliersSheetOpen(true)}
          >
            <Users className="h-4 w-4" aria-hidden="true" />
            Data Supplier
          </Button>
          {!isSuperAdmin && (
            <Link to="/admin/pembelian/tambah">
              <Button type="button" variant="primary">
                <Plus className="h-4 w-4" aria-hidden="true" />
                Catat Pembelian
              </Button>
            </Link>
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-border bg-surface p-3">
          <div className="text-xs text-text-3">Total PO (Filter)</div>
          <div className="mt-1 text-base font-bold text-text">
            <Num value={total} />
          </div>
        </div>
        <div className="rounded-xl border border-border bg-surface p-3">
          <div className="text-xs text-text-3">Sisa Hutang (Halaman)</div>
          <div className="mt-1 text-base font-bold text-primary-700">
            <Money value={summary.unpaidTotal} />
          </div>
        </div>
        <div className="col-span-2 sm:col-span-1 rounded-xl border border-border bg-surface p-3">
          <div className="text-xs text-text-3">Jatuh Tempo / Terlambat</div>
          <div className="mt-1 text-base font-bold text-warn-700">
            <Num value={summary.overdueCount} suffix=" PO" />
          </div>
        </div>
      </div>

      <div className="flex gap-1.5 overflow-x-auto pb-1">
        {STATUS_TABS.map((tab) => {
          const active = statusFilter === tab.value;
          return (
            <button
              key={tab.value}
              type="button"
              onClick={() => {
                setStatusFilter(tab.value);
                setPage(1);
              }}
              className={`min-h-11 inline-flex items-center rounded-lg px-3 py-2 text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                active
                  ? 'bg-primary-700 text-white'
                  : 'border border-border bg-surface text-text-2 hover:bg-surface-3 hover:text-text'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-1 gap-2.5 md:grid-cols-12">
        <div className={isSuperAdmin ? 'md:col-span-5' : 'md:col-span-7'}>
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-text-3"
              aria-hidden="true"
            />
            <Input
              aria-label="Cari nomor PO atau supplier"
              className="pl-9"
              value={searchInput}
              onChange={(e) => {
                setSearchInput(e.target.value);
                setPage(1);
              }}
              placeholder="Cari no. PO / supplier / produk..."
            />
          </div>
        </div>

        <div className={isSuperAdmin ? 'md:col-span-4' : 'md:col-span-5'}>
          <Select
            aria-label="Filter supplier"
            value={supplierFilter}
            onChange={(e) => {
              setSupplierFilter(e.target.value);
              setPage(1);
            }}
          >
            <option value="all">Semua Supplier</option>
            <option value="none">Tanpa Supplier (Tunai)</option>
            {suppliers.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
                {s.is_po_agrinas ? ' · PO Agrinas' : ''}
              </option>
            ))}
          </Select>
        </div>

        {isSuperAdmin && (
          <div className="md:col-span-3">
            <Select
              aria-label="Filter KDKMP"
              value={selectedVillageId}
              onChange={(e) => {
                setSelectedVillageId(e.target.value);
                setSupplierFilter('all');
                setPage(1);
              }}
            >
              <option value="all">Semua KDKMP</option>
              {villages.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.business_name || v.name}
                </option>
              ))}
            </Select>
          </div>
        )}
      </div>

      {error && (
        <div className="rounded-xl border border-primary-600 bg-primary-50 px-3.5 py-2.5 text-xs font-medium text-primary-800">
          {error}
        </div>
      )}

      {loading ? (
        <div className="space-y-2.5">
          {[1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-20 w-full rounded-xl" />
          ))}
        </div>
      ) : purchaseOrders.length === 0 ? (
        <EmptyState
          message="Belum ada catatan pembelian atau PO."
          actionLabel={!isSuperAdmin ? 'Catat Pembelian' : undefined}
          action={
            !isSuperAdmin ? (
              <Link to="/admin/pembelian/tambah">
                <Button type="button" variant="secondary">
                  Catat Pembelian
                </Button>
              </Link>
            ) : undefined
          }
        />
      ) : (
        <>
          {/* Mobile Cards (360px - 767px) */}
          <div className="space-y-2.5 md:hidden">
            {purchaseOrders.map((po) => {
              const st = PO_STATUS_CONFIG[po.status] || PO_STATUS_CONFIG.draft;
              const pay = PAYMENT_STATUS_CONFIG[po.payment_status] || PAYMENT_STATUS_CONFIG.unpaid;
              const due = getPoDueStatus(po);
              const remainingDebt = Math.max(0, Number(po.total_amount || 0) - Number(po.paid_amount || 0));
              const canReceive =
                !isSuperAdmin &&
                ['draft', 'ordered', 'partial'].includes(po.status);
              const canPay =
                !isSuperAdmin &&
                !['draft', 'cancelled'].includes(po.status) &&
                remainingDebt > 0;

              return (
                <div
                  key={po.id}
                  className="rounded-xl border border-border bg-surface p-3.5 space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <Link
                        to={`/admin/pembelian/${po.id}`}
                        className="text-sm font-bold text-text hover:text-primary-700"
                      >
                        {po.po_number}
                      </Link>
                      <div className="text-xs text-text-3">
                        <DateText value={po.purchase_date} mode="date" />
                      </div>
                    </div>
                    <div className="flex flex-wrap justify-end gap-1">
                      <Badge variant={st.variant}>{st.label}</Badge>
                      {po.status !== 'cancelled' && <Badge variant={pay.variant}>{pay.label}</Badge>}
                    </div>
                  </div>

                  <div className="text-xs text-text-2 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5 font-medium text-text">
                      <span>{po.supplier?.name || 'Pembelian Tunai'}</span>
                      {po.supplier && (
                        <Badge variant={po.supplier.is_po_agrinas ? 'primary' : 'mute'}>
                          {po.supplier.is_po_agrinas ? 'PO Agrinas' : 'Supplier Lain'}
                        </Badge>
                      )}
                    </div>
                    {isSuperAdmin && (
                      <div className="inline-flex items-center gap-1 text-text-3">
                        <Building2 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{po.kdkmp_name}</span>
                      </div>
                    )}
                    {due.label && due.state !== 'paid' && due.state !== 'none' && (
                      <div>
                        <Badge variant={due.badgeVariant}>{due.label}</Badge>
                      </div>
                    )}
                  </div>

                  <div className="flex items-center justify-between border-t border-border pt-2 text-xs">
                    <div>
                      <span className="text-text-3">Total: </span>
                      <Money value={po.total_amount} className="font-bold text-text" />
                    </div>
                    {remainingDebt > 0 && po.status !== 'cancelled' && (
                      <div>
                        <span className="text-text-3">Sisa: </span>
                        <Money value={remainingDebt} className="font-semibold text-primary-700" />
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap gap-2 pt-1">
                    {canReceive && (
                      <Button
                        type="button"
                        variant="primary"
                        size="sm"
                        onClick={() => handleOpenSheet(po, 'receive')}
                      >
                        <PackageCheck className="h-4 w-4" aria-hidden="true" />
                        Terima
                      </Button>
                    )}
                    {canPay && (
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() => handleOpenSheet(po, 'payment')}
                      >
                        <Wallet className="h-4 w-4" aria-hidden="true" />
                        Bayar
                      </Button>
                    )}
                    <Link to={`/admin/pembelian/${po.id}`} className="ml-auto">
                      <Button type="button" variant="ghost" size="sm">
                        <Eye className="h-4 w-4" aria-hidden="true" />
                        Detail
                      </Button>
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Desktop / Tablet Table (768px+) */}
          <div className="hidden md:block overflow-x-auto rounded-xl border border-border bg-surface">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-border bg-surface-3 text-xs font-semibold text-text-2">
                  <th className="px-4 py-3">No. PO / Tanggal</th>
                  <th className="px-4 py-3">Supplier</th>
                  {isSuperAdmin && <th className="px-4 py-3">KDKMP</th>}
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Pembayaran</th>
                  <th className="px-4 py-3 text-right">Total</th>
                  <th className="px-4 py-3 text-right">Sisa</th>
                  <th className="px-4 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {purchaseOrders.map((po) => {
                  const st = PO_STATUS_CONFIG[po.status] || PO_STATUS_CONFIG.draft;
                  const pay =
                    PAYMENT_STATUS_CONFIG[po.payment_status] || PAYMENT_STATUS_CONFIG.unpaid;
                  const due = getPoDueStatus(po);
                  const remainingDebt = Math.max(
                    0,
                    Number(po.total_amount || 0) - Number(po.paid_amount || 0)
                  );
                  const canReceive =
                    !isSuperAdmin &&
                    ['draft', 'ordered', 'partial'].includes(po.status);
                  const canPay =
                    !isSuperAdmin &&
                    !['draft', 'cancelled'].includes(po.status) &&
                    remainingDebt > 0;

                  return (
                    <tr key={po.id} className="hover:bg-surface-3">
                      <td className="px-4 py-3 align-top">
                        <Link
                          to={`/admin/pembelian/${po.id}`}
                          className="font-semibold text-text hover:text-primary-700"
                        >
                          {po.po_number}
                        </Link>
                        <div className="text-xs text-text-3">
                          <DateText value={po.purchase_date} mode="date" />
                        </div>
                      </td>
                      <td className="px-4 py-3 align-top">
                        <div className="flex flex-wrap items-center gap-1.5 font-medium text-text">
                          <span>{po.supplier?.name || 'Pembelian Tunai'}</span>
                          {po.supplier && (
                            <Badge variant={po.supplier.is_po_agrinas ? 'primary' : 'mute'}>
                              {po.supplier.is_po_agrinas ? 'PO Agrinas' : 'Supplier Lain'}
                            </Badge>
                          )}
                        </div>
                        <div className="text-xs text-text-3">
                          <Num value={po.items?.length || 0} suffix=" item" />
                        </div>
                      </td>
                      {isSuperAdmin && (
                        <td className="px-4 py-3 align-top text-xs text-text-2">
                          {po.kdkmp_name}
                        </td>
                      )}
                      <td className="px-4 py-3 align-top">
                        <Badge variant={st.variant}>{st.label}</Badge>
                      </td>
                      <td className="px-4 py-3 align-top">
                        <div className="flex flex-col items-start gap-1">
                          {po.status !== 'cancelled' ? (
                            <Badge variant={pay.variant}>{pay.label}</Badge>
                          ) : (
                            <span className="text-xs text-text-3">-</span>
                          )}
                          {due.label && due.state !== 'paid' && due.state !== 'none' && (
                            <Badge variant={due.badgeVariant}>{due.label}</Badge>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3 align-top text-right font-semibold text-text">
                        <Money value={po.total_amount} />
                      </td>
                      <td className="px-4 py-3 align-top text-right font-semibold text-primary-700">
                        {po.status !== 'cancelled' ? <Money value={remainingDebt} /> : '-'}
                      </td>
                      <td className="px-4 py-3 align-top">
                        <div className="flex items-center justify-end gap-1.5">
                          {canReceive && (
                            <Button
                              type="button"
                              variant="primary"
                              size="sm"
                              onClick={() => handleOpenSheet(po, 'receive')}
                            >
                              Terima
                            </Button>
                          )}
                          {canPay && (
                            <Button
                              type="button"
                              variant="secondary"
                              size="sm"
                              onClick={() => handleOpenSheet(po, 'payment')}
                            >
                              Bayar
                            </Button>
                          )}
                          <Link to={`/admin/pembelian/${po.id}`}>
                            <Button type="button" variant="ghost" size="sm">
                              Detail
                            </Button>
                          </Link>
                        </div>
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

      <PoReceiveSheet
        open={receiveSheetState.open}
        onClose={() => setReceiveSheetState((prev) => ({ ...prev, open: false }))}
        po={receiveSheetState.po}
        initialTab={receiveSheetState.tab}
        readOnly={isSuperAdmin}
        onUpdated={handlePoUpdated}
      />
    </div>
  );
}

export default AdminPurchaseOrdersPage;
