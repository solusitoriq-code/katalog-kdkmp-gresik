import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Link,
  useInRouterContext,
  useLocation,
  useNavigate,
  useParams,
  useSearchParams,
} from 'react-router';
import {
  ArrowLeft,
  Plus,
  Minus,
  Search,
  ScanBarcode,
  Trash2,
  CheckCircle2,
  Ban,
  X,
} from 'lucide-react';
import {
  Button,
  Badge,
  Input,
  Select,
  Sheet,
  Skeleton,
  Switch,
  EmptyState,
  Num,
  DateText,
} from '../components/ui';
import {
  approvePoNote,
  cancelAdminPurchaseOrder,
  createPoNote,
  deleteAdminPurchaseOrder,
  getAdminProducts,
  getAdminPurchaseOrderById,
  getAdminSuppliers,
  updateAdminPurchaseOrder,
} from '../lib/api';
import {
  getJakartaTodayDateString,
  getProductPackOption,
  resolveProductSaleUnit,
} from '../lib/inventory';
import { formatDigitsInput, parseFormattedInt } from '../lib/format';
import { useAuth } from './AuthContext';
import { BarcodeScannerModal } from './BarcodeScannerModal';
import { SuppliersSheet } from './SuppliersSheet';
import { ProductUnitToggle } from '../features/catalog/ProductUnitToggle';

const PO_STATUS_CONFIG = {
  draft: { label: 'Menunggu POS Asli', variant: 'warn' },
  ordered: { label: 'Menunggu POS Asli', variant: 'warn' },
  partial: { label: 'Menunggu POS Asli', variant: 'warn' },
  received: { label: 'Disetujui POS Asli', variant: 'ok' },
  cancelled: { label: 'Dibatalkan', variant: 'mute' },
};

function isPendingPosStatus(status) {
  return status === 'draft' || status === 'ordered' || status === 'partial';
}

function buildDraftPoItemFromProduct(prod, qty = 1) {
  const baseUnit = String(prod.unit || 'pcs').trim() || 'pcs';
  return {
    product_id: prod.id,
    product_name: prod.name,
    product_unit: baseUnit,
    unit: baseUnit,
    conversion_factor: 1,
    current_stock_qty: Number(prod.stock_qty ?? 0),
    qtyDigits: String(Math.max(1, Number(qty) || 1)),
  };
}

function mapPoItemsToDraft(items = []) {
  return items.map((it) => {
    const baseUnit = String(it.product_unit || 'pcs').trim() || 'pcs';
    const factor = Math.max(1, Math.round(Number(it.conversion_factor ?? 1) || 1));
    return {
      product_id: it.product_id,
      product_name: it.product_name || 'Produk',
      product_unit: baseUnit,
      unit: String(it.unit || baseUnit).trim() || baseUnit,
      conversion_factor: factor,
      current_stock_qty: Number(it.current_stock_qty ?? 0),
      qtyDigits: String(Math.max(1, Number(it.qty_ordered ?? it.qty ?? 1))),
    };
  });
}

const EMPTY_SEARCH_PARAMS = new URLSearchParams();

export function PurchaseOrderFormPage(props) {
  const inRouter = useInRouterContext();
  if (inRouter) {
    return <PurchaseOrderFormWithRouter {...props} />;
  }
  return (
    <PurchaseOrderFormBody
      {...props}
      routeParams={{}}
      navigateFn={null}
      locationObj={null}
      searchParams={EMPTY_SEARCH_PARAMS}
    />
  );
}

function PurchaseOrderFormWithRouter(props) {
  const routeParams = useParams() || {};
  const navigateFn = useNavigate();
  const locationObj = useLocation();
  const [searchParams] = useSearchParams();
  return (
    <PurchaseOrderFormBody
      {...props}
      routeParams={routeParams}
      navigateFn={navigateFn}
      locationObj={locationObj}
      searchParams={searchParams}
    />
  );
}

function PurchaseOrderFormBody({
  initialPo = null,
  initialProducts = null,
  initialSuppliers = null,
  defaultVillageId = '',
  routeParams = {},
  navigateFn = null,
  locationObj = null,
  searchParams = EMPTY_SEARCH_PARAMS,
}) {
  let auth;
  try {
    // eslint-disable-next-line react-hooks/rules-of-hooks
    auth = useAuth();
  } catch {
    auth = null;
  }

  const poId = routeParams.poId || initialPo?.id || '';
  const isDetailRoute = Boolean(poId);
  const role = auth?.role || 'village_admin';
  const isSuperAdmin = role === 'super_admin';
  const isDemo = auth?.session?.is_demo ? true : undefined;
  const activeVillageId = defaultVillageId || auth?.activeVillageId || initialPo?.village_id || '';
  const preselectProductId =
    searchParams.get('product') || locationObj?.state?.productId || '';

  const [po, setPo] = useState(initialPo);
  const [products, setProducts] = useState(() => initialProducts || []);
  const [suppliers, setSuppliers] = useState(() => initialSuppliers || []);
  const [loading, setLoading] = useState(() =>
    isDetailRoute ? initialPo === null : initialProducts === null && Boolean(activeVillageId)
  );
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const [purchaseDate, setPurchaseDate] = useState(() =>
    initialPo?.purchase_date || getJakartaTodayDateString()
  );
  const [supplierId, setSupplierId] = useState(() => initialPo?.supplier_id || '');
  const [note, setNote] = useState(() => initialPo?.note || '');
  const [alreadyApproved, setAlreadyApproved] = useState(false);
  const [draftItems, setDraftItems] = useState(() => {
    if (initialPo) {
      return mapPoItemsToDraft(initialPo.items || []);
    }
    if (!isDetailRoute && preselectProductId && Array.isArray(initialProducts)) {
      const match = initialProducts.find((p) => p.id === preselectProductId);
      if (match) {
        return [buildDraftPoItemFromProduct(match, 1)];
      }
    }
    return [];
  });

  const [productQuery, setProductQuery] = useState('');
  const [mobilePickerOpen, setMobilePickerOpen] = useState(false);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [supplierModalOpen, setSupplierModalOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [confirmAction, setConfirmAction] = useState(''); // 'approve' | 'cancel' | 'delete' | ''

  const hydrateFromPo = useCallback((loadedPo) => {
    setPo(loadedPo);
    if (!loadedPo) return;
    setPurchaseDate(loadedPo.purchase_date || getJakartaTodayDateString());
    setSupplierId(loadedPo.supplier_id || '');
    setNote(loadedPo.note || '');
    setDraftItems(mapPoItemsToDraft(loadedPo.items || []));
  }, []);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      if (!activeVillageId && !isDetailRoute) {
        setLoading(false);
        return;
      }
      if (isDetailRoute && initialPo !== null && initialProducts !== null && initialSuppliers !== null) {
        return;
      }
      if (!isDetailRoute && initialProducts !== null && initialSuppliers !== null) {
        return;
      }

      setLoading(true);
      setError('');
      try {
        let loadedPo = initialPo;
        if (isDetailRoute && initialPo === null) {
          loadedPo = await getAdminPurchaseOrderById(poId, {
            villageId: activeVillageId,
            isSuperAdmin,
            isDemo,
          });
          if (cancelled) return;
          if (!loadedPo) {
            setError('Catatan PO tidak ditemukan.');
            setLoading(false);
            return;
          }
          hydrateFromPo(loadedPo);
        }

        const vid = loadedPo?.village_id || activeVillageId;
        const [prodList, supList] = await Promise.all([
          initialProducts !== null
            ? Promise.resolve(initialProducts)
            : vid
              ? getAdminProducts(vid, { isDemo })
              : Promise.resolve([]),
          initialSuppliers !== null
            ? Promise.resolve(initialSuppliers)
            : getAdminSuppliers(
                { villageId: vid, activeOnly: false, isSuperAdmin },
                { isDemo }
              ),
        ]);

        if (cancelled) return;
        setProducts(prodList || []);
        setSuppliers(supList || []);

        if (!isDetailRoute && preselectProductId && (prodList || []).length > 0) {
          const match = prodList.find((p) => p.id === preselectProductId);
          if (match) {
            setDraftItems((prev) => {
              if (prev.some((it) => it.product_id === match.id)) return prev;
              return [...prev, buildDraftPoItemFromProduct(match, 1)];
            });
          }
        }
      } catch (err) {
        if (!cancelled) {
          setError(err?.message || 'Gagal memuat data Catatan PO.');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [
    activeVillageId,
    isDetailRoute,
    poId,
    initialPo,
    initialProducts,
    initialSuppliers,
    isSuperAdmin,
    isDemo,
    hydrateFromPo,
    preselectProductId,
  ]);

  const supplierOptions = useMemo(() => {
    const activeSuppliers = suppliers.filter((s) => s.is_active !== false || s.id === supplierId);
    return [
      { value: '', label: 'Tanpa Supplier' },
      ...activeSuppliers.map((s) => ({
        value: s.id,
        label: s.is_po_agrinas ? `${s.name} (PO Agrinas)` : s.name,
      })),
    ];
  }, [suppliers, supplierId]);

  const selectedSupplier = useMemo(
    () => suppliers.find((s) => s.id === supplierId) || po?.supplier || null,
    [suppliers, supplierId, po]
  );

  const filteredProducts = useMemo(() => {
    const q = productQuery.trim().toLowerCase();
    const list = products || [];
    if (!q) return list.slice(0, 8);
    return list
      .filter(
        (p) =>
          p.name?.toLowerCase().includes(q) ||
          (p.barcode && String(p.barcode).toLowerCase().includes(q))
      )
      .slice(0, 12);
  }, [products, productQuery]);

  const pickerProducts = useMemo(() => {
    const q = productQuery.trim().toLowerCase();
    const list = products || [];
    if (!q) return list.slice(0, 30);
    return list
      .filter(
        (p) =>
          p.name?.toLowerCase().includes(q) ||
          (p.barcode && String(p.barcode).toLowerCase().includes(q))
      )
      .slice(0, 30);
  }, [products, productQuery]);

  const totalQty = useMemo(() => {
    return draftItems.reduce(
      (sum, it) => sum + Math.max(0, parseFormattedInt(it.qtyDigits) ?? 0),
      0
    );
  }, [draftItems]);

  const isPending = isDetailRoute ? isPendingPosStatus(po?.status) : false;
  const canEditFields = !isSuperAdmin && (!isDetailRoute || po?.status === 'draft');
  const canApprove = !isSuperAdmin && isDetailRoute && isPending;
  const canCancel = !isSuperAdmin && isDetailRoute && isPending;
  const canDelete = !isSuperAdmin && isDetailRoute && (po?.status === 'draft' || po?.status === 'cancelled');

  const handleAddProduct = (prod) => {
    if (!prod || !canEditFields) return;
    setError('');
    setDraftItems((prev) => {
      const idx = prev.findIndex((it) => it.product_id === prod.id);
      if (idx >= 0) {
        return prev.map((it, i) =>
          i === idx
            ? { ...it, qtyDigits: String((parseFormattedInt(it.qtyDigits) ?? 0) + 1) }
            : it
        );
      }
      return [...prev, buildDraftPoItemFromProduct(prod, 1)];
    });
  };

  const handleScanBarcode = (code) => {
    setScannerOpen(false);
    const clean = String(code || '').trim();
    if (!clean) return;
    const match = products.find((p) => String(p.barcode || '').trim() === clean);
    if (match) {
      handleAddProduct(match);
      setSuccessMsg(`Produk "${match.name}" ditambahkan ke daftar.`);
      setTimeout(() => setSuccessMsg(''), 2500);
    } else {
      setProductQuery(clean);
      setError(`Produk dengan barcode "${clean}" tidak ditemukan.`);
    }
  };

  const handleUpdateQty = (productId, rawValue) => {
    const clean = rawValue.replace(/\D/g, '');
    setDraftItems((prev) =>
      prev.map((it) => (it.product_id === productId ? { ...it, qtyDigits: clean } : it))
    );
  };

  const handleStepQty = (productId, delta) => {
    setDraftItems((prev) =>
      prev.map((it) => {
        if (it.product_id !== productId) return it;
        const current = parseFormattedInt(it.qtyDigits) ?? 0;
        const next = Math.max(1, current + delta);
        return { ...it, qtyDigits: String(next) };
      })
    );
  };

  const handleUpdateUnit = (productId, targetUnit) => {
    const prod = products.find((p) => p.id === productId);
    if (!prod) return;
    const sale = resolveProductSaleUnit(prod, targetUnit, {
      allowWhenLimited: false,
      allowWhenRetailOnly: true,
    });
    setDraftItems((prev) =>
      prev.map((it) =>
        it.product_id === productId
          ? {
              ...it,
              unit: sale.unit,
              conversion_factor: sale.conversionFactor,
            }
          : it
      )
    );
  };

  const handleRemoveItem = (productId) => {
    setDraftItems((prev) => prev.filter((it) => it.product_id !== productId));
  };

  const validateForm = () => {
    if (!purchaseDate) {
      setError('Tanggal PO wajib diisi.');
      return null;
    }
    if (draftItems.length === 0) {
      setError('Pilih minimal 1 produk dari daftar katalog.');
      return null;
    }
    const items = [];
    for (const it of draftItems) {
      const qty = parseFormattedInt(it.qtyDigits) ?? 0;
      if (qty <= 0) {
        setError(`Jumlah untuk "${it.product_name}" harus lebih dari 0.`);
        return null;
      }
      const factor = Math.max(1, Math.round(Number(it.conversion_factor ?? 1) || 1));
      const itemPayload = {
        product_id: it.product_id,
        qty,
        qty_ordered: qty,
        unit_cost: 0,
      };
      if (factor > 1) {
        itemPayload.unit = it.unit;
        itemPayload.conversion_factor = factor;
      }
      items.push(itemPayload);
    }
    return items;
  };

  const handleCreatePoNote = async () => {
    const items = validateForm();
    if (!items || submitting) return;

    setSubmitting(true);
    setError('');
    setSuccessMsg('');
    try {
      const created = await createPoNote(
        activeVillageId,
        {
          supplierId: supplierId || null,
          purchaseDate,
          items,
          note: note.trim() || null,
          approve: alreadyApproved,
        },
        { isDemo }
      );
      if (navigateFn) {
        navigateFn(`/admin/pembelian/${created.id}`);
      } else {
        hydrateFromPo(created);
        setSuccessMsg(
          alreadyApproved
            ? 'Catatan PO disimpan dan stok produk telah ditambahkan.'
            : 'Catatan PO disimpan dengan status Menunggu POS Asli.'
        );
      }
    } catch (err) {
      setError(err?.message || 'Gagal menyimpan Catatan PO.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleUpdateDraft = async () => {
    const items = validateForm();
    if (!items || submitting || !po?.id) return;

    setSubmitting(true);
    setError('');
    setSuccessMsg('');
    try {
      const updated = await updateAdminPurchaseOrder(
        po.id,
        {
          supplier_id: supplierId || null,
          purchase_date: purchaseDate,
          note: note.trim() || null,
          items,
        },
        { villageId: po.village_id || activeVillageId, isDemo }
      );
      hydrateFromPo(updated);
      setSuccessMsg('Perubahan Catatan PO berhasil disimpan.');
    } catch (err) {
      setError(err?.message || 'Gagal memperbarui Catatan PO.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleApprovePoNote = async () => {
    if (!po?.id || submitting) return;
    setSubmitting(true);
    setError('');
    try {
      const approved = await approvePoNote(
        po.id,
        {},
        { villageId: po.village_id || activeVillageId, isDemo }
      );
      hydrateFromPo(approved);
      setConfirmAction('');
      setSuccessMsg('Catatan PO disetujui. Stok produk berhasil ditambahkan.');
    } catch (err) {
      setError(err?.message || 'Gagal menyetujui Catatan PO.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmCancelPo = async () => {
    if (!po?.id || submitting) return;
    setSubmitting(true);
    setError('');
    try {
      const cancelled = await cancelAdminPurchaseOrder(po.id, {
        villageId: po.village_id || activeVillageId,
        isDemo,
      });
      hydrateFromPo(cancelled);
      setConfirmAction('');
      setSuccessMsg('Catatan PO dibatalkan.');
    } catch (err) {
      setError(err?.message || 'Gagal membatalkan Catatan PO.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmDeletePo = async () => {
    if (!po?.id || submitting) return;
    setSubmitting(true);
    setError('');
    try {
      await deleteAdminPurchaseOrder(po.id, {
        villageId: po.village_id || activeVillageId,
        isDemo,
      });
      if (navigateFn) {
        navigateFn('/admin/pembelian');
      }
    } catch (err) {
      setError(err?.message || 'Gagal menghapus Catatan PO.');
    } finally {
      setSubmitting(false);
    }
  };

  const statusMeta = PO_STATUS_CONFIG[po?.status] || PO_STATUS_CONFIG.draft;

  if (loading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-10 w-64 rounded-lg" />
        <Skeleton className="h-48 w-full rounded-xl" />
      </div>
    );
  }

  return (
    <div className={`space-y-4 ${canEditFields ? 'pb-24 md:pb-0' : ''}`}>
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2.5">
          <Link to="/admin/pembelian">
            <Button type="button" variant="secondary" size="sm" className="min-h-11">
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Kembali
            </Button>
          </Link>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-lg font-extrabold text-text md:text-xl">
                {isDetailRoute ? `Catatan PO ${po?.po_number || ''}` : 'Tambah Catatan PO'}
              </h1>
              {isDetailRoute && po && (
                <Badge variant={statusMeta.variant}>{statusMeta.label}</Badge>
              )}
              {selectedSupplier?.is_po_agrinas && (
                <Badge variant="ok">PO Agrinas</Badge>
              )}
            </div>
            {isDetailRoute && po?.received_at && po?.status === 'received' && (
              <p className="mt-0.5 text-xs text-text-3 tabular-nums">
                Stok disetujui pada <DateText value={po.received_at} mode="datetime" />
              </p>
            )}
          </div>
        </div>

        {/* Action buttons for Detail View */}
        {isDetailRoute && po && (
          <div className="flex flex-wrap items-center gap-2">
            {canApprove && confirmAction !== 'approve' && (
              <Button
                type="button"
                variant="primary"
                size="sm"
                className="min-h-11"
                disabled={submitting}
                onClick={() => setConfirmAction('approve')}
              >
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                Disetujui POS Asli
              </Button>
            )}

            {canCancel && confirmAction !== 'cancel' && (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                className="min-h-11"
                disabled={submitting}
                onClick={() => setConfirmAction('cancel')}
              >
                <Ban className="h-4 w-4" aria-hidden="true" />
                Batalkan
              </Button>
            )}

            {canDelete && confirmAction !== 'delete' && (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                className="min-h-11 text-primary-700"
                disabled={submitting}
                onClick={() => setConfirmAction('delete')}
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
                Hapus
              </Button>
            )}
          </div>
        )}
      </div>

      {/* Inline Confirm Panels */}
      {confirmAction === 'approve' && (
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between rounded-xl border border-ok-700/30 bg-ok-50 p-3.5 text-sm">
          <span className="font-semibold text-ok-700">
            Tambahan stok sudah disetujui / masuk di POS asli? Stok <Num value={totalQty} /> unit akan ditambahkan ke katalog.
          </span>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              className="min-h-11"
              disabled={submitting}
              onClick={() => setConfirmAction('')}
            >
              Batal
            </Button>
            <Button
              type="button"
              variant="primary"
              size="sm"
              className="min-h-11"
              disabled={submitting}
              onClick={handleApprovePoNote}
            >
              {submitting ? 'Menyimpan...' : 'Ya, Tambah Stok'}
            </Button>
          </div>
        </div>
      )}

      {confirmAction === 'cancel' && (
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between rounded-xl border border-warn-700/30 bg-warn-50 p-3.5 text-sm">
          <span className="font-semibold text-warn-700">
            Batalkan Catatan PO ini?
          </span>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              className="min-h-11"
              disabled={submitting}
              onClick={() => setConfirmAction('')}
            >
              Batal
            </Button>
            <Button
              type="button"
              variant="primary"
              size="sm"
              className="min-h-11"
              disabled={submitting}
              onClick={handleConfirmCancelPo}
            >
              Ya, Batalkan
            </Button>
          </div>
        </div>
      )}

      {confirmAction === 'delete' && (
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between rounded-xl border border-primary-600 bg-primary-50 p-3.5 text-sm">
          <span className="font-semibold text-primary-800">
            Hapus permanen Catatan PO ini?
          </span>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              className="min-h-11"
              disabled={submitting}
              onClick={() => setConfirmAction('')}
            >
              Batal
            </Button>
            <Button
              type="button"
              variant="primary"
              size="sm"
              className="min-h-11"
              disabled={submitting}
              onClick={handleConfirmDeletePo}
            >
              Ya, Hapus
            </Button>
          </div>
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-primary-600 bg-primary-50 px-4 py-3 text-sm font-medium text-primary-800">
          {error}
        </div>
      )}
      {successMsg && (
        <div className="rounded-xl border border-ok-700/30 bg-ok-50 px-4 py-3 text-sm font-medium text-ok-700">
          {successMsg}
        </div>
      )}

      {/* Header Fields: PO Dari (Supplier), Tanggal PO, Catatan */}
      <div className="rounded-xl border border-border bg-surface p-4 space-y-3">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <div>
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <label className="text-xs font-semibold uppercase tracking-wide text-text-3">
                PO Dari (Supplier)
              </label>
              {canEditFields && (
                <button
                  type="button"
                  onClick={() => setSupplierModalOpen(true)}
                  className="min-h-11 px-2 text-xs font-semibold text-primary-700 hover:underline cursor-pointer"
                >
                  + Supplier
                </button>
              )}
            </div>
            <Select
              aria-label="Supplier"
              value={supplierId}
              disabled={!canEditFields}
              onChange={(e) => setSupplierId(e.target.value)}
              options={supplierOptions}
            />
          </div>

          <Input
            label="Tanggal PO"
            type="date"
            value={purchaseDate}
            disabled={!canEditFields}
            onChange={(e) => setPurchaseDate(e.target.value)}
          />
        </div>

        <Input
          label="Catatan (Opsional)"
          value={note}
          disabled={!canEditFields}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Contoh: Kiriman beras mingguan, surat jalan #12"
        />

        {!isDetailRoute && !isSuperAdmin && (
          <label
            htmlFor="po-already-approved-switch"
            className="flex min-h-11 cursor-pointer items-center justify-between gap-3 rounded-lg border border-border bg-surface-3/40 px-3.5 py-2"
          >
            <span className="text-sm font-semibold text-text">
              Sudah disetujui / stok masuk di POS asli
            </span>
            <Switch
              id="po-already-approved-switch"
              checked={alreadyApproved}
              onChange={(nextVal) => setAlreadyApproved(Boolean(nextVal))}
              aria-label="Sudah disetujui / stok masuk di POS asli"
            />
          </label>
        )}
      </div>

      {/* Picker Produk (Desktop / Tablet inline) */}
      {canEditFields && (
        <div className="hidden md:block rounded-xl border border-border bg-surface p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-text">Pilih Produk dari Katalog</h2>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              className="min-h-11"
              onClick={() => setScannerOpen(true)}
            >
              <ScanBarcode className="h-4 w-4" aria-hidden="true" />
              Scan Barcode
            </Button>
          </div>

          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-text-3"
              aria-hidden="true"
            />
            <Input
              type="search"
              enterKeyHint="search"
              value={productQuery}
              onChange={(e) => setProductQuery(e.target.value)}
              placeholder="Cari nama produk atau barcode..."
              aria-label="Cari produk"
              className="pl-9"
            />
          </div>

          {filteredProducts.length > 0 && (
            <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
              {filteredProducts.map((prod) => (
                <button
                  key={prod.id}
                  type="button"
                  onClick={() => handleAddProduct(prod)}
                  className="flex min-h-11 items-center justify-between gap-2 rounded-lg border border-border px-3 py-2 text-left text-xs hover:border-primary-700 hover:bg-primary-50/40 cursor-pointer"
                >
                  <div className="min-w-0">
                    <div className="truncate font-semibold text-text">{prod.name}</div>
                    <div className="text-text-3 tabular-nums">
                      Stok saat ini: <Num value={prod.stock_qty ?? 0} /> {prod.unit || 'pcs'}
                    </div>
                  </div>
                  <span className="shrink-0 inline-flex items-center gap-1 font-bold text-primary-700">
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    Tambah
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Daftar Item Terpilih */}
      <div className="rounded-xl border border-border bg-surface p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-bold text-text">Daftar Item Catatan PO</h2>
          <div className="text-xs font-semibold text-text-2 tabular-nums">
            <Num value={draftItems.length} /> produk · Total <Num value={totalQty} /> unit
          </div>
        </div>

        {/* Mobile trigger untuk membuka Sheet Picker Produk (< md) */}
        {canEditFields && (
          <div className="flex items-center gap-2 md:hidden">
            <Button
              type="button"
              variant="primary"
              size="md"
              className="min-h-11 flex-1 font-semibold"
              onClick={() => setMobilePickerOpen(true)}
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Pilih Produk</span>
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="md"
              className="min-h-11 shrink-0 px-3.5 font-semibold"
              onClick={() => setScannerOpen(true)}
              aria-label="Scan barcode produk PO"
            >
              <ScanBarcode className="h-4 w-4 text-primary-700" aria-hidden="true" />
              <span>Scan</span>
            </Button>
          </div>
        )}

        {draftItems.length === 0 ? (
          <EmptyState message="Belum ada item produk." />
        ) : (
          <div className="divide-y divide-border rounded-lg border border-border">
            {draftItems.map((it) => {
              const qty = parseFormattedInt(it.qtyDigits) ?? 0;
              const prod = products.find((p) => p.id === it.product_id);
              const packOption = prod
                ? getProductPackOption(prod, {
                    allowWhenLimited: false,
                    allowWhenRetailOnly: true,
                  })
                : null;
              const factor = Math.max(1, Math.round(Number(it.conversion_factor ?? 1) || 1));
              const activeUnit = it.unit || it.product_unit;
              const baseAddQty = qty * factor;

              return (
                <div
                  key={it.product_id}
                  className="p-3 space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="font-semibold text-sm text-text break-words">
                        {it.product_name}
                      </div>
                      <div className="mt-0.5 text-xs text-text-3 tabular-nums">
                        Satuan: {activeUnit}
                        {factor > 1 ? (
                          <>
                            {' '}· Masuk stok: +<Num value={baseAddQty} /> {it.product_unit}
                          </>
                        ) : null}{' '}
                        · Stok saat ini: <Num value={it.current_stock_qty} />
                      </div>
                    </div>

                    {canEditFields && (
                      <button
                        type="button"
                        onClick={() => handleRemoveItem(it.product_id)}
                        aria-label={`Hapus ${it.product_name}`}
                        className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-lg border border-transparent text-text-3 hover:border-primary-600/30 hover:bg-primary-50 hover:text-primary-700 cursor-pointer"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2.5">
                    <div className="min-w-0">
                      {canEditFields && packOption && (
                        <ProductUnitToggle
                          baseUnit={prod.unit || it.product_unit}
                          packOption={packOption}
                          selectedUnit={activeUnit}
                          onChange={(nextUnit) => handleUpdateUnit(it.product_id, nextUnit)}
                          size="sm"
                          className="max-w-[230px]"
                        />
                      )}
                    </div>

                    {canEditFields ? (
                      <div className="flex items-center gap-1 rounded-lg border border-border bg-surface-3/30 p-0.5">
                        <button
                          type="button"
                          onClick={() => handleStepQty(it.product_id, -1)}
                          disabled={qty <= 1}
                          aria-label={`Kurangi jumlah ${it.product_name}`}
                          className="inline-flex min-h-11 min-w-11 md:min-h-9 md:min-w-9 items-center justify-center rounded-md text-text-2 hover:bg-surface disabled:opacity-30 disabled:pointer-events-none cursor-pointer"
                        >
                          <Minus className="h-4 w-4" aria-hidden="true" />
                        </button>
                        <input
                          type="text"
                          inputMode="numeric"
                          aria-label={`Jumlah ${it.product_name}`}
                          className="min-h-11 md:min-h-9 w-16 rounded-md bg-surface px-2 text-center text-base md:text-sm font-bold text-text tabular-nums outline-none focus:ring-1 focus:ring-primary-700"
                          value={formatDigitsInput(it.qtyDigits)}
                          onChange={(e) => handleUpdateQty(it.product_id, e.target.value)}
                        />
                        <button
                          type="button"
                          onClick={() => handleStepQty(it.product_id, 1)}
                          aria-label={`Tambah jumlah ${it.product_name}`}
                          className="inline-flex min-h-11 min-w-11 md:min-h-9 md:min-w-9 items-center justify-center rounded-md text-text-2 hover:bg-surface cursor-pointer"
                        >
                          <Plus className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>
                    ) : (
                      <div className="text-right text-sm font-bold text-text tabular-nums">
                        <Num value={qty} /> {activeUnit}
                        {factor > 1 ? (
                          <div className="text-xs font-normal text-text-3">
                            +<Num value={baseAddQty} /> {it.product_unit}
                          </div>
                        ) : null}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Footer Submit (Desktop / Tablet) */}
        {canEditFields && (
          <div className="hidden md:flex flex-row items-center justify-between gap-2 pt-3 border-t border-border">
            <Link to="/admin/pembelian">
              <Button type="button" variant="secondary" className="min-h-11">
                Kembali
              </Button>
            </Link>
            <div className="flex items-center gap-2">
              {!isDetailRoute ? (
                <Button
                  type="button"
                  variant="primary"
                  className="min-h-11"
                  disabled={submitting}
                  onClick={handleCreatePoNote}
                >
                  {submitting
                    ? 'Menyimpan...'
                    : alreadyApproved
                      ? 'Simpan & Tambah Stok'
                      : 'Simpan Catatan PO'}
                </Button>
              ) : (
                <Button
                  type="button"
                  variant="primary"
                  className="min-h-11"
                  disabled={submitting}
                  onClick={handleUpdateDraft}
                >
                  {submitting ? 'Menyimpan...' : 'Simpan Perubahan'}
                </Button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Mobile Sticky Bottom Action Bar (< md) */}
      {canEditFields && (
        <aside
          aria-label="Ringkasan simpan catatan PO"
          className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-surface px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-lg md:hidden"
        >
          <div className="mx-auto flex max-w-lg items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-xs font-medium text-text-3 tabular-nums">
                <Num value={draftItems.length} /> produk
              </div>
              <div className="text-sm font-bold text-text tabular-nums">
                Total <Num value={totalQty} /> unit
              </div>
            </div>
            {!isDetailRoute ? (
              <Button
                type="button"
                variant="primary"
                className="min-h-11 shrink-0 px-4 font-semibold"
                disabled={submitting}
                onClick={handleCreatePoNote}
              >
                {submitting
                  ? 'Menyimpan...'
                  : alreadyApproved
                    ? 'Simpan & Tambah Stok'
                    : 'Simpan Catatan PO'}
              </Button>
            ) : (
              <Button
                type="button"
                variant="primary"
                className="min-h-11 shrink-0 px-4 font-semibold"
                disabled={submitting}
                onClick={handleUpdateDraft}
              >
                {submitting ? 'Menyimpan...' : 'Simpan Perubahan'}
              </Button>
            )}
          </div>
        </aside>
      )}

      {/* Mobile Full-Screen Product Picker Sheet (< md) */}
      <Sheet
        open={mobilePickerOpen}
        onClose={() => setMobilePickerOpen(false)}
        title="Pilih Produk PO"
        mobileFull
        closeOnBackdrop={false}
        footer={
          <div className="flex items-center justify-between gap-3">
            <div className="text-xs font-semibold text-text-2 tabular-nums">
              <Num value={draftItems.length} /> produk · <Num value={totalQty} /> unit
            </div>
            <Button
              type="button"
              variant="primary"
              className="min-h-11 px-5 font-semibold"
              onClick={() => setMobilePickerOpen(false)}
            >
              Selesai
            </Button>
          </div>
        }
      >
        <div className="space-y-3">
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-text-3"
                aria-hidden="true"
              />
              <Input
                type="search"
                enterKeyHint="search"
                value={productQuery}
                onChange={(e) => setProductQuery(e.target.value)}
                placeholder="Cari nama produk atau barcode..."
                aria-label="Cari produk PO di picker"
                className="pl-9 pr-10"
              />
              {productQuery && (
                <button
                  type="button"
                  onClick={() => setProductQuery('')}
                  aria-label="Bersihkan pencarian produk PO"
                  className="absolute right-1.5 top-1/2 inline-flex min-h-9 min-w-9 -translate-y-1/2 items-center justify-center rounded text-text-3 hover:text-text cursor-pointer"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              )}
            </div>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              className="min-h-11 shrink-0 px-3"
              onClick={() => setScannerOpen(true)}
              aria-label="Scan barcode dari picker PO"
            >
              <ScanBarcode className="h-4 w-4 text-primary-700" aria-hidden="true" />
            </Button>
          </div>

          {pickerProducts.length === 0 ? (
            <EmptyState message="Produk tidak ditemukan." />
          ) : (
            <div className="divide-y divide-border rounded-xl border border-border bg-surface">
              {pickerProducts.map((prod) => {
                const existing = draftItems.find((it) => it.product_id === prod.id);
                const existingQty = existing ? parseFormattedInt(existing.qtyDigits) ?? 0 : 0;

                return (
                  <div
                    key={prod.id}
                    className="flex items-center justify-between gap-3 p-3"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="line-clamp-2 break-words text-sm font-semibold text-text">
                        {prod.name}
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-text-3 tabular-nums">
                        <span>
                          Stok: <Num value={prod.stock_qty ?? 0} /> {prod.unit || 'pcs'}
                        </span>
                        {existingQty > 0 && (
                          <Badge variant="primary">
                            Di daftar: <Num value={existingQty} />
                          </Badge>
                        )}
                      </div>
                    </div>

                    <Button
                      type="button"
                      variant={existingQty > 0 ? 'secondary' : 'primary'}
                      size="sm"
                      className="min-h-11 shrink-0 px-3.5"
                      onClick={() => handleAddProduct(prod)}
                    >
                      <Plus className="h-4 w-4" aria-hidden="true" />
                      <span>Tambah</span>
                    </Button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </Sheet>

      <BarcodeScannerModal
        open={scannerOpen}
        onClose={() => setScannerOpen(false)}
        onDetected={handleScanBarcode}
      />

      <SuppliersSheet
        open={supplierModalOpen}
        onClose={() => setSupplierModalOpen(false)}
        villageId={po?.village_id || activeVillageId}
        readOnly={isSuperAdmin}
        defaultStartCreating
        onChanged={({ supplier: savedSup, suppliers: updatedList }) => {
          if (Array.isArray(updatedList)) {
            setSuppliers(updatedList);
          }
          if (savedSup?.id) {
            setSupplierId(savedSup.id);
          }
        }}
      />
    </div>
  );
}

export default PurchaseOrderFormPage;
