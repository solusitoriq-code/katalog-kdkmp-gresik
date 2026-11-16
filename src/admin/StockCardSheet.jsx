import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import { History, Minus, Plus, Truck } from 'lucide-react';
import {
  Badge,
  Button,
  DateText,
  Input,
  Money,
  Num,
  Sheet,
  Skeleton,
} from '../components/ui';
import { adjustProductStock, getProductStockMovements } from '../lib/api';
import { formatDigitsInput, parseFormattedInt } from '../lib/format';
import { isLowStock } from '../lib/inventory';

const MOVEMENT_META = {
  sale_pos: { label: 'Penjualan', variant: 'primary' },
  sale_cancel: { label: 'Batal Jual', variant: 'warn' },
  po_receive: { label: 'Terima PO', variant: 'ok' },
  po_return: { label: 'Retur PO', variant: 'warn' },
  opname: { label: 'Stok Opname', variant: 'mute' },
  manual_adjust: { label: 'Koreksi Stok', variant: 'mute' },
};

const STOCK_STATUS_BADGE = {
  ready: { label: 'Tersedia', variant: 'ok' },
  'pre-order': { label: 'Pre-Order', variant: 'warn' },
  habis: { label: 'Habis', variant: 'mute' },
};

export function StockCardSheet({
  open,
  onClose,
  product = null,
  villageId,
  isDemo = false,
  actorUserId,
  readOnly = false,
  initialMovements = null,
  onAdjusted,
}) {
  let navigate = null;
  try {
    // eslint-disable-next-line react-hooks/rules-of-hooks
    navigate = useNavigate();
  } catch {
    // fallback when rendered outside Router in unit tests
  }

  const [adjustedProduct, setAdjustedProduct] = useState(null);
  const [fetchedState, setFetchedState] = useState({
    productId: null,
    rows: [],
    loading: false,
    error: '',
  });
  const [localAddedMovements, setLocalAddedMovements] = useState([]);
  const [saving, setSaving] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [qtyDraft, setQtyDraft] = useState(null);
  const [noteInput, setNoteInput] = useState('');

  useEffect(() => {
    if (!open || !product?.id || Array.isArray(initialMovements)) {
      return undefined;
    }

    let active = true;
    const targetProductId = product.id;

    Promise.resolve()
      .then(() => {
        if (!active) return null;
        setFetchedState((prev) => ({
          ...prev,
          productId: targetProductId,
          loading: true,
          error: '',
        }));
        return getProductStockMovements(targetProductId, 50, {
          villageId: villageId || product.village_id,
          isDemo,
          actorUserId,
          isSuperAdmin: readOnly,
        });
      })
      .then((rows) => {
        if (!active || rows === null) return;
        setFetchedState({
          productId: targetProductId,
          rows: Array.isArray(rows) ? rows : [],
          loading: false,
          error: '',
        });
      })
      .catch((err) => {
        if (!active) return;
        setFetchedState({
          productId: targetProductId,
          rows: [],
          loading: false,
          error: err?.message || 'Gagal memuat riwayat stok.',
        });
      });

    return () => {
      active = false;
    };
  }, [
    open,
    product?.id,
    product?.village_id,
    villageId,
    isDemo,
    actorUserId,
    readOnly,
    initialMovements,
  ]);

  const activeProduct =
    adjustedProduct && adjustedProduct.id === product?.id
      ? adjustedProduct
      : product;

  const baseMovements = Array.isArray(initialMovements)
    ? initialMovements
    : fetchedState.productId === product?.id
      ? fetchedState.rows
      : [];

  const localMovementsForProduct = localAddedMovements.filter(
    (mov) => !mov?.product_id || mov.product_id === activeProduct?.id
  );
  const movements = [...localMovementsForProduct, ...baseMovements];
  const loading =
    !Array.isArray(initialMovements) &&
    Boolean(open && product?.id) &&
    (fetchedState.loading || fetchedState.productId !== product.id);
  const error =
    submitError ||
    (!Array.isArray(initialMovements) && fetchedState.productId === product?.id
      ? fetchedState.error
      : '');

  const currentQty = Number(activeProduct?.stock_qty ?? 0);
  const displayedQtyInput =
    qtyDraft !== null ? qtyDraft : formatDigitsInput(currentQty);
  const lowStock = isLowStock(activeProduct);
  const statusMeta =
    STOCK_STATUS_BADGE[activeProduct?.stock_status] || STOCK_STATUS_BADGE.ready;

  const applyStockAdjustment = async (newQty, customNote) => {
    if (!activeProduct?.id || saving || readOnly) return;

    const targetQty = Math.max(0, Math.round(Number(newQty) || 0));
    setSaving(true);
    setSubmitError('');

    try {
      const res = await adjustProductStock(
        activeProduct.id,
        targetQty,
        String(customNote || noteInput || '').trim() || 'Koreksi stok',
        {
          villageId: villageId || activeProduct.village_id,
          isDemo,
          actorUserId,
        }
      );

      const mergedProduct = res?.product
        ? { ...activeProduct, ...res.product }
        : { ...activeProduct, stock_qty: targetQty };

      setAdjustedProduct(mergedProduct);
      setQtyDraft(null);
      setNoteInput('');

      if (res?.movement) {
        setLocalAddedMovements((prev) => [res.movement, ...prev]);
      }

      onAdjusted?.(mergedProduct, res?.movement || null);
    } catch (err) {
      setSubmitError(err?.message || 'Gagal menyimpan koreksi stok.');
    } finally {
      setSaving(false);
    }
  };

  const handleSubmitForm = async (event) => {
    event.preventDefault();
    const parsedQty =
      displayedQtyInput.trim() === '' ? 0 : parseFormattedInt(displayedQtyInput);
    if (parsedQty === null || parsedQty < 0) {
      setSubmitError('Jumlah stok baru minimal 0.');
      return;
    }
    await applyStockAdjustment(parsedQty, noteInput.trim() || 'Koreksi stok');
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Kartu Stok"
      mobileFull
      footer={
        <div className="flex items-center justify-between gap-2">
          {!readOnly && activeProduct?.id ? (
            <a
              href={`/admin/pembelian/tambah?product=${encodeURIComponent(activeProduct.id)}`}
              onClick={(e) => {
                if (navigate) {
                  e.preventDefault();
                  onClose?.();
                  navigate(`/admin/pembelian/tambah?product=${encodeURIComponent(activeProduct.id)}`);
                }
              }}
            >
              <Button type="button" variant="primary">
                <Truck className="h-4 w-4" aria-hidden="true" />
                Catat Pembelian
              </Button>
            </a>
          ) : (
            <span />
          )}
          <Button type="button" variant="secondary" onClick={onClose}>
            Tutup
          </Button>
        </div>
      }
    >
      {activeProduct && (
        <div className="space-y-4">
          <div className="rounded-xl border border-border bg-surface-3 p-3.5">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="truncate text-sm font-bold text-text">
                  {activeProduct.name}
                </p>
                <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                  <Badge variant={statusMeta.variant}>{statusMeta.label}</Badge>
                  {lowStock && (
                    <Badge variant="warn">Stok Menipis</Badge>
                  )}
                  {!activeProduct.track_stock && (
                    <Badge variant="mute">Tidak Dipantau</Badge>
                  )}
                </div>
              </div>

              <div className="shrink-0 text-right">
                <div className="text-xs font-medium text-text-3">
                  Stok Saat Ini
                </div>
                <div className="mt-0.5 text-lg font-extrabold text-text tabular-nums">
                  <Num value={currentQty} />{' '}
                  <span className="text-xs font-medium text-text-2">
                    {activeProduct.unit || 'pcs'}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-lg border border-primary-700 bg-primary-50 px-3 py-2 text-xs font-medium text-primary-800"
            >
              {error}
            </div>
          )}

          {!readOnly && (
            <form
              onSubmit={handleSubmitForm}
              className="space-y-3 rounded-xl border border-border bg-surface p-3.5"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold uppercase tracking-wide text-text-2">
                  Koreksi Non-Pembelian
                </span>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    disabled={saving || currentQty <= 0}
                    onClick={() =>
                      applyStockAdjustment(
                        Math.max(0, currentQty - 1),
                        noteInput.trim() || 'Koreksi cepat (-1)'
                      )
                    }
                    aria-label="Kurangi 1 stok"
                    className="inline-flex min-h-11 min-w-11 items-center justify-center gap-0.5 rounded-lg border border-border bg-surface px-2.5 text-xs font-bold text-text transition hover:bg-surface-3 disabled:opacity-40 cursor-pointer"
                  >
                    <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                    <Num value={1} />
                  </button>
                  {[1, 5, 10].map((step) => (
                    <button
                      key={step}
                      type="button"
                      disabled={saving}
                      onClick={() =>
                        applyStockAdjustment(
                          currentQty + step,
                          noteInput.trim() || `Koreksi cepat (+${step})`
                        )
                      }
                      aria-label={`Tambah ${step} stok`}
                      className="inline-flex min-h-11 min-w-11 items-center justify-center gap-0.5 rounded-lg border border-border bg-surface px-2.5 text-xs font-bold text-primary-700 transition hover:bg-primary-50 disabled:opacity-40 cursor-pointer"
                    >
                      <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                      <Num value={step} />
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                <Input
                  label="Stok Baru"
                  type="text"
                  inputMode="numeric"
                  value={displayedQtyInput}
                  onChange={(e) => setQtyDraft(formatDigitsInput(e.target.value))}
                  disabled={saving}
                  placeholder="0"
                  className="tabular-nums text-right"
                />

                <Input
                  label="Catatan Koreksi"
                  value={noteInput}
                  onChange={(e) => setNoteInput(e.target.value)}
                  disabled={saving}
                  maxLength={120}
                  placeholder="Contoh: Salah hitung, barang rusak, atau koreksi awal"
                />
              </div>

              <div className="flex justify-end">
                <Button
                  type="submit"
                  variant="primary"
                  size="sm"
                  disabled={saving}
                  className="min-h-11"
                >
                  {saving ? 'Menyimpan...' : 'Simpan Koreksi'}
                </Button>
              </div>
            </form>
          )}

          <div className="space-y-2">
            <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-text-2">
              <History className="h-3.5 w-3.5 text-text-3" aria-hidden="true" />
              <span>Riwayat Mutasi</span>
            </div>

            {loading ? (
              <div className="space-y-2">
                <Skeleton className="h-14 w-full rounded-lg" />
                <Skeleton className="h-14 w-full rounded-lg" />
              </div>
            ) : movements.length === 0 ? (
              <div className="rounded-xl border border-border bg-surface px-4 py-6 text-center text-sm text-text-3">
                Belum ada riwayat mutasi stok.
              </div>
            ) : (
              <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-surface">
                {movements.map((mov) => {
                  const meta = MOVEMENT_META[mov.movement_type] || {
                    label: mov.movement_type || 'Mutasi',
                    variant: 'mute',
                  };
                  const delta = Number(mov.qty_delta ?? 0);
                  const deltaClass =
                    delta > 0
                      ? 'text-ok-700'
                      : delta < 0
                        ? 'text-primary-700'
                        : 'text-text-2';

                  return (
                    <li
                      key={mov.id}
                      className="flex items-start justify-between gap-3 px-3.5 py-2.5 text-sm"
                    >
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge variant={meta.variant}>{meta.label}</Badge>
                          <DateText
                            value={mov.created_at}
                            mode="datetime"
                            className="text-xs text-text-3"
                          />
                        </div>
                        {mov.note && (
                          <p className="truncate text-xs text-text-2">
                            {mov.note}
                          </p>
                        )}
                        {mov.unit_cost !== null && mov.unit_cost !== undefined && (
                          <div className="text-xs text-text-3">
                            HPP <Money value={mov.unit_cost} />
                          </div>
                        )}
                      </div>

                      <div className="shrink-0 text-right tabular-nums">
                        <div className={`text-sm font-bold ${deltaClass}`}>
                          <Num value={delta} prefix={delta > 0 ? '+' : ''} />
                        </div>
                        <div className="text-xs text-text-3">
                          <Num value={mov.qty_before ?? 0} /> &rarr;{' '}
                          <Num value={mov.qty_after ?? 0} />
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      )}
    </Sheet>
  );
}
