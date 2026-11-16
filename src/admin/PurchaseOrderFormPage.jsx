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
  Search,
  ScanBarcode,
  Trash2,
  PackageCheck,
  Wallet,
  RotateCcw,
  MessageCircle,
  Ban,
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
} from '../components/ui';
import {
  getAdminProducts,
  getAdminSuppliers,
  getAdminPurchaseOrderById,
  createAdminPurchaseOrder,
  updateAdminPurchaseOrder,
  cancelAdminPurchaseOrder,
  deleteAdminPurchaseOrder,
  createDirectPurchase,
} from '../lib/api';
import {
  computeMovingAverageCost,
  computePoDueDate,
  getJakartaTodayDateString,
  getPoDueStatus,
} from '../lib/inventory';
import { formatDigitsInput, parseFormattedInt } from '../lib/format';
import { buildPoMessage, buildWaUrl, isValidPhone } from '../lib/whatsapp';
import { useAuth } from './AuthContext';
import { BarcodeScannerModal } from './BarcodeScannerModal';
import { SuppliersSheet } from './SuppliersSheet';
import { PoReceiveSheet } from './PoReceiveSheet';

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

function mapPoItemsToDraft(items = []) {
  return items.map((it) => ({
    product_id: it.product_id,
    product_name: it.product_name || 'Produk',
    product_unit: it.product_unit || 'pcs',
    current_stock_qty: Number(it.current_stock_qty ?? 0),
    current_cost_price: Number(it.current_cost_price ?? 0),
    qtyDigits: String(Math.max(1, Number(it.qty_ordered ?? 1))),
    costDigits: String(Math.max(0, Math.round(Number(it.unit_cost ?? 0)))),
  }));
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
  initialMode = 'po',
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
  const activeVillage = auth?.activeVillage || null;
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

  const [mode, setMode] = useState(() => {
    const qMode = searchParams.get('mode');
    if (qMode === 'direct' || initialMode === 'direct') return 'direct';
    return 'po';
  });
  const [purchaseDate, setPurchaseDate] = useState(() =>
    initialPo?.purchase_date || getJakartaTodayDateString()
  );
  const [supplierId, setSupplierId] = useState(() => initialPo?.supplier_id || '');
  const [dueDateOverride, setDueDateOverride] = useState(() =>
    initialPo?.due_date ? initialPo.due_date : null
  );
  const [note, setNote] = useState(() => initialPo?.note || '');
  const [draftItems, setDraftItems] = useState(() => {
    if (initialPo) {
      return mapPoItemsToDraft(initialPo.items || []);
    }
    if (!isDetailRoute && preselectProductId && Array.isArray(initialProducts)) {
      const match = initialProducts.find((p) => p.id === preselectProductId);
      if (match) {
        return [
          {
            product_id: match.id,
            product_name: match.name,
            product_unit: match.unit || 'pcs',
            current_stock_qty: Number(match.stock_qty ?? 0),
            current_cost_price: Number(match.cost_price ?? 0),
            qtyDigits: '1',
            costDigits: String(Math.max(0, Math.round(Number(match.cost_price ?? 0)))),
          },
        ];
      }
    }
    return [];
  });

  const [productQuery, setProductQuery] = useState('');
  const [scannerOpen, setScannerOpen] = useState(false);
  const [supplierModalOpen, setSupplierModalOpen] = useState(false);
  const [receiveSheet, setReceiveSheet] = useState({
    open: false,
    tab: 'receive',
  });
  const [submitting, setSubmitting] = useState(false);
  const [confirmAction, setConfirmAction] = useState(''); // 'cancel' | 'delete' | ''

  const hydrateFromPo = useCallback((loadedPo) => {
    if (!loadedPo) return;
    setPo(loadedPo);
    setPurchaseDate(loadedPo.purchase_date || getJakartaTodayDateString());
    setSupplierId(loadedPo.supplier_id || '');
    setDueDateOverride(loadedPo.due_date || null);
    setNote(loadedPo.note || '');
    setDraftItems(mapPoItemsToDraft(loadedPo.items || []));
  }, []);

  useEffect(() => {
    const needsFetch =
      (isDetailRoute && initialPo === null) ||
      (!isDetailRoute && (initialProducts === null || initialSuppliers === null));
    if (!needsFetch) return undefined;

    let active = true;
    const targetVillageId = po?.village_id || activeVillageId;

    Promise.resolve()
      .then(async () => {
        if (!active) return;
        setLoading(true);
        setError('');
        let fetchedPo = initialPo;
        if (isDetailRoute && !fetchedPo) {
          fetchedPo = await getAdminPurchaseOrderById(poId, {
            villageId: isSuperAdmin ? null : activeVillageId || null,
            isSuperAdmin,
            isDemo,
          });
          if (!active) return;
          if (!fetchedPo) {
            setError('Purchase Order tidak ditemukan.');
            return;
          }
          hydrateFromPo(fetchedPo);
        }

        const vid = fetchedPo?.village_id || targetVillageId;
        if (vid) {
          const [prodList, supList] = await Promise.all([
            initialProducts !== null
              ? Promise.resolve(initialProducts)
              : getAdminProducts(vid, { isDemo }),
            initialSuppliers !== null
              ? Promise.resolve(initialSuppliers)
              : getAdminSuppliers({ villageId: vid, isSuperAdmin }, { isDemo }),
          ]);
          if (!active) return;
          const safeProducts = Array.isArray(prodList) ? prodList : [];
          setProducts(safeProducts);
          setSuppliers(Array.isArray(supList) ? supList : []);
          if (!isDetailRoute && preselectProductId) {
            const match = safeProducts.find((p) => p.id === preselectProductId);
            if (match) {
              setDraftItems((prev) =>
                prev.some((it) => it.product_id === match.id)
                  ? prev
                  : [
                      ...prev,
                      {
                        product_id: match.id,
                        product_name: match.name,
                        product_unit: match.unit || 'pcs',
                        current_stock_qty: Number(match.stock_qty ?? 0),
                        current_cost_price: Number(match.cost_price ?? 0),
                        qtyDigits: '1',
                        costDigits: String(Math.max(0, Math.round(Number(match.cost_price ?? 0)))),
                      },
                    ]
              );
            }
          }
        }
      })
      .catch((err) => {
        if (!active) return;
        setError(err?.message || 'Gagal memuat data pembelian.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [
    isDetailRoute,
    poId,
    activeVillageId,
    isSuperAdmin,
    isDemo,
    initialPo,
    initialProducts,
    initialSuppliers,
    po?.village_id,
    preselectProductId,
    hydrateFromPo,
  ]);

  const selectedSupplier = useMemo(
    () => suppliers.find((s) => s.id === supplierId) || po?.supplier || null,
    [suppliers, supplierId, po?.supplier]
  );

  const effectiveDueDate =
    dueDateOverride !== null
      ? dueDateOverride
      : mode === 'direct'
        ? purchaseDate
        : computePoDueDate(purchaseDate, Number(selectedSupplier?.payment_term_days ?? 0)) ||
          purchaseDate;

  const activeSuppliers = useMemo(
    () => suppliers.filter((s) => s.is_active !== false || s.id === supplierId),
    [suppliers, supplierId]
  );

  const filteredProducts = useMemo(() => {
    const q = productQuery.trim().toLowerCase();
    if (!q) return products.slice(0, 8);
    return products
      .filter(
        (p) =>
          (p.name || '').toLowerCase().includes(q) ||
          (p.barcode && String(p.barcode).toLowerCase().includes(q))
      )
      .slice(0, 10);
  }, [products, productQuery]);

  const handleAddProduct = (prod) => {
    if (!prod) return;
    setDraftItems((prev) => {
      const idx = prev.findIndex((it) => it.product_id === prod.id);
      if (idx !== -1) {
        const next = [...prev];
        const currentQty = parseFormattedInt(next[idx].qtyDigits);
        next[idx] = {
          ...next[idx],
          qtyDigits: String(currentQty + 1),
        };
        return next;
      }
      return [
        ...prev,
        {
          product_id: prod.id,
          product_name: prod.name,
          product_unit: prod.unit || 'pcs',
          current_stock_qty: Number(prod.stock_qty ?? 0),
          current_cost_price: Number(prod.cost_price ?? 0),
          qtyDigits: '1',
          costDigits: String(Math.max(0, Math.round(Number(prod.cost_price ?? 0)))),
        },
      ];
    });
    setProductQuery('');
    setError('');
  };

  const handleSearchKeyDown = (e) => {
    if (e.key !== 'Enter') return;
    const q = productQuery.trim().toLowerCase();
    if (!q) return;
    const exactBarcode = products.find(
      (p) => p.barcode && String(p.barcode).toLowerCase() === q
    );
    if (exactBarcode) {
      e.preventDefault();
      handleAddProduct(exactBarcode);
      return;
    }
    if (filteredProducts.length === 1) {
      e.preventDefault();
      handleAddProduct(filteredProducts[0]);
    }
  };

  const grandTotal = useMemo(
    () =>
      draftItems.reduce(
        (sum, it) => sum + parseFormattedInt(it.qtyDigits) * parseFormattedInt(it.costDigits),
        0
      ),
    [draftItems]
  );

  const isFormEditable =
    !isSuperAdmin && (!isDetailRoute || (po && ['draft', 'ordered'].includes(po.status)));

  const buildItemsPayload = () => {
    if (draftItems.length === 0) {
      throw new Error('Tambahkan minimal satu produk ke daftar pembelian.');
    }
    return draftItems.map((it) => {
      const qty = parseFormattedInt(it.qtyDigits);
      const cost = parseFormattedInt(it.costDigits);
      if (qty <= 0) {
        throw new Error(`Jumlah ${it.product_name} harus lebih dari 0.`);
      }
      return {
        product_id: it.product_id,
        qty_ordered: qty,
        qty,
        unit_cost: cost,
      };
    });
  };

  const handleSavePo = async (targetStatus) => {
    if (isSuperAdmin) return;
    setError('');
    setSuccessMsg('');
    try {
      const itemsPayload = buildItemsPayload();
      setSubmitting(true);

      let saved;
      if (isDetailRoute && po) {
        saved = await updateAdminPurchaseOrder(
          po.id,
          {
            supplier_id: supplierId || null,
            purchase_date: purchaseDate,
            due_date: effectiveDueDate || purchaseDate,
            status: targetStatus,
            note: note.trim() || null,
            items: itemsPayload,
          },
          { villageId: po.village_id, isDemo }
        );
        hydrateFromPo(saved);
        setSuccessMsg(
          targetStatus === 'ordered' ? 'PO berhasil dipesan ke supplier.' : 'Draft PO diperbarui.'
        );
      } else {
        saved = await createAdminPurchaseOrder(
          activeVillageId,
          {
            supplier_id: supplierId || null,
            purchase_date: purchaseDate,
            due_date: effectiveDueDate || purchaseDate,
            status: targetStatus,
            note: note.trim() || null,
            items: itemsPayload,
          },
          { isDemo }
        );
        if (navigateFn) {
          navigateFn(`/admin/pembelian/${saved.id}`, { replace: true });
        } else {
          hydrateFromPo(saved);
        }
      }
    } catch (err) {
      setError(err?.message || 'Gagal menyimpan PO.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmitDirectPurchase = async () => {
    if (isSuperAdmin) return;
    setError('');
    setSuccessMsg('');
    try {
      const itemsPayload = buildItemsPayload();
      setSubmitting(true);
      const created = await createDirectPurchase(
        activeVillageId,
        {
          supplierId: supplierId || null,
          purchaseDate,
          items: itemsPayload,
          note: note.trim() || null,
        },
        { isDemo }
      );
      if (navigateFn) {
        navigateFn(`/admin/pembelian/${created.id}`, { replace: true });
      } else {
        hydrateFromPo(created);
      }
    } catch (err) {
      setError(err?.message || 'Gagal mencatat pembelian langsung.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmCancelPo = async () => {
    if (!po || isSuperAdmin) return;
    setSubmitting(true);
    setError('');
    try {
      const updated = await cancelAdminPurchaseOrder(po.id, {
        villageId: po.village_id,
        isDemo,
      });
      hydrateFromPo(updated);
      setConfirmAction('');
      setSuccessMsg('PO telah dibatalkan.');
    } catch (err) {
      setError(err?.message || 'Gagal membatalkan PO.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmDeletePo = async () => {
    if (!po || isSuperAdmin) return;
    setSubmitting(true);
    setError('');
    try {
      await deleteAdminPurchaseOrder(po.id, {
        villageId: po.village_id,
        isDemo,
      });
      if (navigateFn) {
        navigateFn('/admin/pembelian', { replace: true });
      }
    } catch (err) {
      setError(err?.message || 'Gagal menghapus PO.');
      setSubmitting(false);
    }
  };

  const waOrderUrl = useMemo(() => {
    const phone = selectedSupplier?.phone || po?.supplier?.phone;
    if (!phone || !isValidPhone(phone)) return null;
    const msg = buildPoMessage({
      village: activeVillage,
      po: po || {
        purchase_date: purchaseDate,
        due_date: effectiveDueDate,
        note,
      },
      supplier: selectedSupplier || po?.supplier,
      items: draftItems.map((it) => ({
        product_name: it.product_name,
        product_unit: it.product_unit,
        qty_ordered: parseFormattedInt(it.qtyDigits),
        unit_cost: parseFormattedInt(it.costDigits),
      })),
    });
    return buildWaUrl(phone, msg);
  }, [selectedSupplier, po, activeVillage, purchaseDate, effectiveDueDate, note, draftItems]);

  if (loading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-10 w-56 rounded-lg" />
        <Skeleton className="h-64 w-full rounded-xl" />
      </div>
    );
  }

  if (isDetailRoute && !po) {
    return (
      <div className="space-y-4">
        <Link to="/admin/pembelian">
          <Button type="button" variant="secondary" size="sm">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Kembali
          </Button>
        </Link>
        <EmptyState message={error || 'Purchase Order tidak ditemukan.'} />
      </div>
    );
  }

  const poStatusCfg = po ? PO_STATUS_CONFIG[po.status] || PO_STATUS_CONFIG.draft : null;
  const payStatusCfg = po
    ? PAYMENT_STATUS_CONFIG[po.payment_status] || PAYMENT_STATUS_CONFIG.unpaid
    : null;
  const dueStatus = po ? getPoDueStatus(po) : null;
  const remainingDebt = po
    ? Math.max(0, Number(po.total_amount || 0) - Number(po.paid_amount || 0))
    : 0;
  const canReceive = Boolean(
    !isSuperAdmin &&
      po &&
      ['draft', 'ordered', 'partial'].includes(po.status) &&
      (po.items || []).some((it) => Number(it.qty_ordered || 0) > Number(it.qty_received || 0))
  );
  const canPay = Boolean(
    !isSuperAdmin && po && !['draft', 'cancelled'].includes(po.status) && remainingDebt > 0
  );
  const canReturn = Boolean(
    !isSuperAdmin &&
      po &&
      ['partial', 'received'].includes(po.status) &&
      (po.items || []).some((it) => Number(it.qty_received || 0) > Number(it.qty_returned || 0))
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2.5">
          <Link to="/admin/pembelian">
            <Button type="button" variant="secondary" size="sm" aria-label="Kembali ke daftar PO">
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            </Button>
          </Link>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-lg font-bold text-text md:text-xl">
              {isDetailRoute ? po.po_number : 'Catat Pembelian'}
            </h1>
            {poStatusCfg && <Badge variant={poStatusCfg.variant}>{poStatusCfg.label}</Badge>}
            {po && po.status !== 'cancelled' && payStatusCfg && (
              <Badge variant={payStatusCfg.variant}>{payStatusCfg.label}</Badge>
            )}
            {dueStatus?.label && dueStatus.state !== 'paid' && dueStatus.state !== 'none' && (
              <Badge variant={dueStatus.badgeVariant}>{dueStatus.label}</Badge>
            )}
          </div>
        </div>

        {isDetailRoute && (
          <div className="flex flex-wrap items-center gap-2">
            {waOrderUrl && po?.status !== 'cancelled' && (
              <a href={waOrderUrl} target="_blank" rel="noopener noreferrer">
                <Button type="button" variant="secondary" size="sm">
                  <MessageCircle className="h-4 w-4" aria-hidden="true" />
                  Kirim WA Supplier
                </Button>
              </a>
            )}
            {canReceive && (
              <Button
                type="button"
                variant="primary"
                size="sm"
                onClick={() => setReceiveSheet({ open: true, tab: 'receive' })}
              >
                <PackageCheck className="h-4 w-4" aria-hidden="true" />
                Terima Barang
              </Button>
            )}
            {canPay && (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => setReceiveSheet({ open: true, tab: 'payment' })}
              >
                <Wallet className="h-4 w-4" aria-hidden="true" />
                Bayar Hutang
              </Button>
            )}
            {canReturn && (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => setReceiveSheet({ open: true, tab: 'return' })}
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                Retur Supplier
              </Button>
            )}
          </div>
        )}
      </div>

      {error && (
        <div className="rounded-xl border border-primary-600 bg-primary-50 px-3.5 py-2.5 text-xs font-medium text-primary-800">
          {error}
        </div>
      )}
      {successMsg && (
        <div className="rounded-xl border border-border bg-ok-50 px-3.5 py-2.5 text-xs font-medium text-ok-700">
          {successMsg}
        </div>
      )}

      {isFormEditable ? (
        <>
          {!isDetailRoute && (
            <div className="inline-flex rounded-xl border border-border bg-surface p-1 gap-1">
              <button
                type="button"
                onClick={() => setMode('po')}
                className={`min-h-11 rounded-lg px-4 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                  mode === 'po'
                    ? 'bg-primary-700 text-white'
                    : 'text-text-2 hover:bg-surface-3 hover:text-text'
                }`}
              >
                PO Bertahap
              </button>
              <button
                type="button"
                onClick={() => setMode('direct')}
                className={`min-h-11 rounded-lg px-4 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                  mode === 'direct'
                    ? 'bg-primary-700 text-white'
                    : 'text-text-2 hover:bg-surface-3 hover:text-text'
                }`}
              >
                Pembelian Langsung (Tunai)
              </button>
            </div>
          )}

          <div className="rounded-xl border border-border bg-surface p-4 space-y-3">
            <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
              <div className="md:col-span-5">
                <div className="flex items-end gap-2">
                  <div className="flex-1">
                    <Select
                      label="Supplier"
                      value={supplierId}
                      onChange={(e) => {
                        setSupplierId(e.target.value);
                        setDueDateOverride(null);
                      }}
                    >
                      <option value="">
                        {mode === 'direct' ? 'Tanpa Supplier (Pembelian Tunai)' : '-- Pilih Supplier --'}
                      </option>
                      {activeSuppliers.map((sup) => (
                        <option key={sup.id} value={sup.id}>
                          {sup.name}
                          {sup.is_po_agrinas ? ' · PO Agrinas' : ''}
                          {Number(sup.payment_term_days || 0) > 0
                            ? ` (Tempo ${sup.payment_term_days} hr)`
                            : ''}
                        </option>
                      ))}
                    </Select>
                  </div>
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={() => setSupplierModalOpen(true)}
                    aria-label="Tambah supplier baru"
                  >
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    Supplier
                  </Button>
                </div>
              </div>

              <div className={mode === 'direct' ? 'md:col-span-4' : 'md:col-span-3'}>
                <Input
                  label="Tanggal Nota / Pembelian *"
                  type="date"
                  value={purchaseDate}
                  onChange={(e) => setPurchaseDate(e.target.value)}
                />
              </div>

              {mode === 'po' && (
                <div className="md:col-span-4">
                  <Input
                    label="Jatuh Tempo"
                    type="date"
                    value={effectiveDueDate}
                    onChange={(e) => {
                      setDueDateOverride(e.target.value);
                    }}
                  />
                </div>
              )}

              {mode === 'direct' && (
                <div className="md:col-span-3 flex items-end">
                  <div className="w-full rounded-lg border border-border bg-ok-50 px-3 py-2.5 text-xs font-semibold text-ok-700">
                    Status: Diterima &amp; Lunas
                  </div>
                </div>
              )}
            </div>

            <Input
              label="Catatan"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="No. faktur / keterangan pembelian"
            />
          </div>

          <div className="rounded-xl border border-border bg-surface p-4 space-y-3">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
              <div className="flex-1">
                <div className="relative">
                  <Search
                    className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-text-3"
                    aria-hidden="true"
                  />
                  <Input
                    aria-label="Cari produk atau scan barcode"
                    className="pl-9"
                    value={productQuery}
                    onChange={(e) => setProductQuery(e.target.value)}
                    onKeyDown={handleSearchKeyDown}
                    placeholder="Cari nama produk atau scan barcode..."
                  />
                </div>
              </div>
              <Button
                type="button"
                variant="secondary"
                onClick={() => setScannerOpen(true)}
              >
                <ScanBarcode className="h-4 w-4" aria-hidden="true" />
                Scan Barcode
              </Button>
            </div>

            {filteredProducts.length > 0 && (
              <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
                {filteredProducts.map((prod) => (
                  <button
                    key={prod.id}
                    type="button"
                    onClick={() => handleAddProduct(prod)}
                    className="min-h-11 flex items-center justify-between gap-2 rounded-lg border border-border bg-surface px-3 py-2 text-left text-xs hover:bg-surface-3 cursor-pointer"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-text truncate">{prod.name}</div>
                      <div className="text-text-3 flex gap-2">
                        <span>
                          Stok: <Num value={prod.stock_qty ?? 0} suffix={` ${prod.unit}`} />
                        </span>
                        <span>
                          HPP: <Money value={prod.cost_price ?? 0} />
                        </span>
                      </div>
                    </div>
                    <Plus className="h-4 w-4 shrink-0 text-primary-700" aria-hidden="true" />
                  </button>
                ))}
              </div>
            )}
          </div>

          {draftItems.length === 0 ? (
            <EmptyState message="Belum ada produk dipilih. Pilih atau scan produk di atas." />
          ) : (
            <div className="rounded-xl border border-border bg-surface overflow-hidden">
              {/* Mobile cards */}
              <div className="divide-y divide-border md:hidden">
                {draftItems.map((it) => {
                  const qty = parseFormattedInt(it.qtyDigits);
                  const cost = parseFormattedInt(it.costDigits);
                  const subtotal = qty * cost;
                  const nextAvgHpp =
                    qty > 0
                      ? computeMovingAverageCost({
                          currentStock: it.current_stock_qty,
                          currentCost: it.current_cost_price,
                          incomingQty: qty,
                          incomingCost: cost,
                        })
                      : it.current_cost_price;

                  return (
                    <div key={it.product_id} className="p-3.5 space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="text-sm font-semibold text-text">{it.product_name}</div>
                          <div className="text-xs text-text-3">
                            Stok: <Num value={it.current_stock_qty} suffix={` ${it.product_unit}`} /> · HPP:{' '}
                            <Money value={it.current_cost_price} />
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            setDraftItems((prev) =>
                              prev.filter((row) => row.product_id !== it.product_id)
                            )
                          }
                          className="min-h-11 min-w-11 inline-flex items-center justify-center rounded-lg text-text-3 hover:bg-primary-50 hover:text-primary-700 cursor-pointer"
                          aria-label={`Hapus ${it.product_name}`}
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>

                      <div className="grid grid-cols-2 gap-2.5">
                        <Input
                          label="Jumlah"
                          inputMode="numeric"
                          className="text-right tabular-nums"
                          value={formatDigitsInput(it.qtyDigits)}
                          onChange={(e) => {
                            const digits = e.target.value.replace(/\D/g, '');
                            setDraftItems((prev) =>
                              prev.map((row) =>
                                row.product_id === it.product_id
                                  ? { ...row, qtyDigits: digits }
                                  : row
                              )
                            );
                          }}
                        />
                        <Input
                          label="Harga Beli (Rp)"
                          inputMode="numeric"
                          className="text-right tabular-nums"
                          value={formatDigitsInput(it.costDigits)}
                          onChange={(e) => {
                            const digits = e.target.value.replace(/\D/g, '');
                            setDraftItems((prev) =>
                              prev.map((row) =>
                                row.product_id === it.product_id
                                  ? { ...row, costDigits: digits }
                                  : row
                              )
                            );
                          }}
                        />
                      </div>

                      <div className="flex items-center justify-between text-xs pt-1">
                        <span className="text-text-2">
                          Est. HPP Baru: <Money value={nextAvgHpp} className="font-semibold text-text" />
                        </span>
                        <Money value={subtotal} className="text-sm font-bold text-text" />
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Desktop table */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-border bg-surface-3 text-xs font-semibold text-text-2">
                      <th className="px-4 py-3">Produk</th>
                      <th className="px-4 py-3 text-right">Qty</th>
                      <th className="px-4 py-3 text-right">Harga Beli (Rp)</th>
                      <th className="px-4 py-3 text-right">Est. HPP Baru</th>
                      <th className="px-4 py-3 text-right">Subtotal</th>
                      <th className="px-4 py-3 text-right">Hapus</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {draftItems.map((it) => {
                      const qty = parseFormattedInt(it.qtyDigits);
                      const cost = parseFormattedInt(it.costDigits);
                      const subtotal = qty * cost;
                      const nextAvgHpp =
                        qty > 0
                          ? computeMovingAverageCost({
                              currentStock: it.current_stock_qty,
                              currentCost: it.current_cost_price,
                              incomingQty: qty,
                              incomingCost: cost,
                            })
                          : it.current_cost_price;

                      return (
                        <tr key={it.product_id}>
                          <td className="px-4 py-3">
                            <div className="font-semibold text-text">{it.product_name}</div>
                            <div className="text-xs text-text-3">
                              Stok: <Num value={it.current_stock_qty} suffix={` ${it.product_unit}`} /> · HPP lama:{' '}
                              <Money value={it.current_cost_price} />
                            </div>
                          </td>
                          <td className="px-4 py-3 w-28">
                            <Input
                              aria-label={`Jumlah ${it.product_name}`}
                              inputMode="numeric"
                              className="text-right tabular-nums"
                              value={formatDigitsInput(it.qtyDigits)}
                              onChange={(e) => {
                                const digits = e.target.value.replace(/\D/g, '');
                                setDraftItems((prev) =>
                                  prev.map((row) =>
                                    row.product_id === it.product_id
                                      ? { ...row, qtyDigits: digits }
                                      : row
                                  )
                                );
                              }}
                            />
                          </td>
                          <td className="px-4 py-3 w-40">
                            <Input
                              aria-label={`Harga beli ${it.product_name}`}
                              inputMode="numeric"
                              className="text-right tabular-nums"
                              value={formatDigitsInput(it.costDigits)}
                              onChange={(e) => {
                                const digits = e.target.value.replace(/\D/g, '');
                                setDraftItems((prev) =>
                                  prev.map((row) =>
                                    row.product_id === it.product_id
                                      ? { ...row, costDigits: digits }
                                      : row
                                  )
                                );
                              }}
                            />
                          </td>
                          <td className="px-4 py-3 text-right font-medium text-text-2">
                            <Money value={nextAvgHpp} />
                          </td>
                          <td className="px-4 py-3 text-right font-semibold text-text">
                            <Money value={subtotal} />
                          </td>
                          <td className="px-4 py-3 text-right">
                            <button
                              type="button"
                              onClick={() =>
                                setDraftItems((prev) =>
                                  prev.filter((row) => row.product_id !== it.product_id)
                                )
                              }
                              className="min-h-9 min-w-9 inline-flex items-center justify-center rounded-lg text-text-3 hover:bg-primary-50 hover:text-primary-700 cursor-pointer"
                              aria-label={`Hapus ${it.product_name}`}
                            >
                              <Trash2 className="h-4 w-4" aria-hidden="true" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="flex flex-col gap-3 border-t border-border bg-surface-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <div className="text-xs text-text-3">Total Pembelian</div>
                  <div className="text-lg font-bold text-text">
                    <Money value={grandTotal} />
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {isDetailRoute && po && ['draft', 'ordered'].includes(po.status) && (
                    <>
                      <Button
                        type="button"
                        variant="ghost"
                        onClick={() =>
                          setConfirmAction(confirmAction === 'cancel' ? '' : 'cancel')
                        }
                        disabled={submitting}
                      >
                        <Ban className="h-4 w-4" aria-hidden="true" />
                        Batalkan PO
                      </Button>
                      {po.status === 'draft' && (
                        <Button
                          type="button"
                          variant="ghost"
                          onClick={() =>
                            setConfirmAction(confirmAction === 'delete' ? '' : 'delete')
                          }
                          disabled={submitting}
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                          Hapus
                        </Button>
                      )}
                    </>
                  )}

                  {mode === 'direct' && !isDetailRoute ? (
                    <Button
                      type="button"
                      variant="primary"
                      disabled={submitting || draftItems.length === 0}
                      onClick={handleSubmitDirectPurchase}
                    >
                      <PackageCheck className="h-4 w-4" aria-hidden="true" />
                      {submitting ? 'Memproses...' : 'Terima & Lunas Sekarang'}
                    </Button>
                  ) : (
                    <>
                      <Button
                        type="button"
                        variant="secondary"
                        disabled={submitting || draftItems.length === 0}
                        onClick={() => handleSavePo('draft')}
                      >
                        {submitting ? 'Menyimpan...' : 'Simpan Draft'}
                      </Button>
                      <Button
                        type="button"
                        variant="primary"
                        disabled={submitting || draftItems.length === 0}
                        onClick={() => handleSavePo('ordered')}
                      >
                        {submitting ? 'Memproses...' : 'Pesan ke Supplier'}
                      </Button>
                    </>
                  )}
                </div>
              </div>
            </div>
          )}

          {confirmAction && isDetailRoute && po && (
            <div className="flex flex-col gap-2 rounded-xl border border-primary-600 bg-primary-50 p-3.5 text-xs sm:flex-row sm:items-center sm:justify-between">
              <span className="font-semibold text-primary-800">
                {confirmAction === 'delete'
                  ? `Hapus permanen draft ${po.po_number}?`
                  : `Batalkan PO ${po.po_number}?`}
              </span>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => setConfirmAction('')}
                >
                  Kembali
                </Button>
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  disabled={submitting}
                  onClick={
                    confirmAction === 'delete'
                      ? handleConfirmDeletePo
                      : handleConfirmCancelPo
                  }
                >
                  {confirmAction === 'delete' ? 'Ya, Hapus' : 'Ya, Batalkan'}
                </Button>
              </div>
            </div>
          )}
        </>
      ) : (
        /* Read-only / Processed Detail View (partial, received, cancelled, or Super Admin) */
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-3 rounded-xl border border-border bg-surface p-4 sm:grid-cols-2 lg:grid-cols-4 text-xs">
            <div>
              <div className="text-text-3">Supplier</div>
              <div className="mt-1 flex flex-wrap items-center gap-1.5 font-semibold text-text">
                <span>{po.supplier?.name || 'Pembelian Tunai'}</span>
                {po.supplier && (
                  <Badge variant={po.supplier.is_po_agrinas ? 'primary' : 'mute'}>
                    {po.supplier.is_po_agrinas ? 'PO Agrinas' : 'Supplier Lain'}
                  </Badge>
                )}
              </div>
            </div>
            <div>
              <div className="text-text-3">Tanggal Nota</div>
              <div className="mt-1 font-semibold text-text">
                <DateText value={po.purchase_date} mode="date" />
              </div>
            </div>
            <div>
              <div className="text-text-3">Jatuh Tempo</div>
              <div className="mt-1 font-semibold text-text">
                {po.due_date ? <DateText value={po.due_date} mode="date" /> : '-'}
              </div>
            </div>
            <div>
              <div className="text-text-3">Pembayaran</div>
              <div className="mt-1 flex items-center gap-2 font-semibold text-text">
                <Money value={po.paid_amount} /> / <Money value={po.total_amount} />
              </div>
            </div>
          </div>

          {po.note && (
            <div className="rounded-xl border border-border bg-surface p-3.5 text-xs text-text-2 whitespace-pre-line">
              {po.note}
            </div>
          )}

          <div className="rounded-xl border border-border bg-surface overflow-hidden">
            {/* Mobile cards */}
            <div className="divide-y divide-border md:hidden">
              {(po.items || []).map((it) => (
                <div key={it.id} className="p-3.5 space-y-1.5 text-xs">
                  <div className="font-semibold text-sm text-text">{it.product_name}</div>
                  <div className="flex flex-wrap gap-x-3 gap-y-1 text-text-2">
                    <span>
                      Pesan: <Num value={it.qty_ordered} suffix={` ${it.product_unit}`} />
                    </span>
                    <span>
                      Terima: <Num value={it.qty_received} />
                    </span>
                    {Number(it.qty_returned || 0) > 0 && (
                      <span className="text-primary-700">
                        Retur: <Num value={it.qty_returned} />
                      </span>
                    )}
                  </div>
                  <div className="flex items-center justify-between pt-1">
                    <span className="text-text-3">
                      @ <Money value={it.unit_cost} />
                    </span>
                    <Money value={it.subtotal} className="font-bold text-text" />
                  </div>
                </div>
              ))}
            </div>

            {/* Desktop table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-border bg-surface-3 text-xs font-semibold text-text-2">
                    <th className="px-4 py-3">Produk</th>
                    <th className="px-4 py-3 text-right">Pesan</th>
                    <th className="px-4 py-3 text-right">Terima</th>
                    <th className="px-4 py-3 text-right">Retur</th>
                    <th className="px-4 py-3 text-right">Harga Beli</th>
                    <th className="px-4 py-3 text-right">Subtotal</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {(po.items || []).map((it) => (
                    <tr key={it.id}>
                      <td className="px-4 py-3 font-medium text-text">
                        {it.product_name}{' '}
                        <span className="text-xs text-text-3">({it.product_unit})</span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <Num value={it.qty_ordered} />
                      </td>
                      <td className="px-4 py-3 text-right">
                        <Num value={it.qty_received} />
                      </td>
                      <td className="px-4 py-3 text-right">
                        <Num value={it.qty_returned || 0} />
                      </td>
                      <td className="px-4 py-3 text-right">
                        <Money value={it.unit_cost} />
                      </td>
                      <td className="px-4 py-3 text-right font-semibold text-text">
                        <Money value={it.subtotal} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border bg-surface-3 p-4 text-sm">
              <div className="text-text-2">
                Sisa Tagihan:{' '}
                <Money value={remainingDebt} className="font-bold text-primary-700" />
              </div>
              <div className="font-bold text-text">
                Total: <Money value={po.total_amount} />
              </div>
            </div>
          </div>

          {!isSuperAdmin && po.status === 'cancelled' && Number(po.paid_amount || 0) === 0 && (
            <div className="flex justify-end">
              {confirmAction === 'delete' ? (
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => setConfirmAction('')}
                  >
                    Batal
                  </Button>
                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    disabled={submitting}
                    onClick={handleConfirmDeletePo}
                  >
                    Ya, Hapus PO
                  </Button>
                </div>
              ) : (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setConfirmAction('delete')}
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                  Hapus PO
                </Button>
              )}
            </div>
          )}
        </div>
      )}

      <BarcodeScannerModal
        open={scannerOpen}
        onClose={() => setScannerOpen(false)}
        products={products}
        mode="lookup"
        onScan={(matchedProduct) => {
          handleAddProduct(matchedProduct);
        }}
      />

      <SuppliersSheet
        open={supplierModalOpen}
        onClose={() => setSupplierModalOpen(false)}
        villageId={po?.village_id || activeVillageId}
        initialSuppliers={suppliers}
        defaultStartCreating
        readOnly={isSuperAdmin}
        onChanged={({ supplier: savedSupplier, suppliers: nextSuppliers, action }) => {
          if (Array.isArray(nextSuppliers)) {
            setSuppliers(nextSuppliers);
          }
          if (savedSupplier && action === 'create') {
            setSupplierId(savedSupplier.id);
            setDueDateOverride(null);
          }
        }}
      />

      <PoReceiveSheet
        open={receiveSheet.open}
        onClose={() => setReceiveSheet((prev) => ({ ...prev, open: false }))}
        po={po}
        initialTab={receiveSheet.tab}
        readOnly={isSuperAdmin}
        onUpdated={(updatedPo) => {
          hydrateFromPo(updatedPo);
          setSuccessMsg('Data PO berhasil diperbarui.');
        }}
      />
    </div>
  );
}

export default PurchaseOrderFormPage;
