import { useMemo, useState } from 'react';
import { PackageCheck, Wallet, RotateCcw } from 'lucide-react';
import { Sheet } from '../components/ui/Sheet';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { Badge } from '../components/ui/Badge';
import { Money } from '../components/ui/Money';
import { Num } from '../components/ui/Num';
import { DateText } from '../components/ui/DateText';
import {
  receivePurchaseOrder,
  recordPoPayment,
  returnPurchaseOrderItems,
} from '../lib/api';
import {
  computeMovingAverageCost,
  getJakartaTodayDateString,
  getPoDueStatus,
} from '../lib/inventory';
import { formatDigitsInput, parseFormattedInt } from '../lib/format';

function buildReceiveDraft(po) {
  const map = {};
  for (const it of po?.items || []) {
    const remaining = Math.max(0, Number(it.qty_ordered || 0) - Number(it.qty_received || 0));
    map[it.id] = {
      qtyDigits: String(remaining),
      costDigits: String(Math.max(0, Math.round(Number(it.unit_cost || 0)))),
    };
  }
  return map;
}

function buildReturnDraft(po) {
  const map = {};
  for (const it of po?.items || []) {
    map[it.id] = '0';
  }
  return map;
}

function PoReceiveSheetDialog({
  onClose,
  po,
  initialTab,
  readOnly,
  onUpdated,
}) {
  const canReceive = Boolean(
    ['draft', 'ordered', 'partial'].includes(po.status) &&
      (po.items || []).some((it) => Number(it.qty_ordered || 0) > Number(it.qty_received || 0))
  );
  const remainingDebt = Math.max(0, Number(po.total_amount || 0) - Number(po.paid_amount || 0));
  const canPay = Boolean(!['draft', 'cancelled'].includes(po.status) && remainingDebt > 0);
  const canReturn = Boolean(
    ['partial', 'received'].includes(po.status) &&
      (po.items || []).some((it) => Number(it.qty_received || 0) > Number(it.qty_returned || 0))
  );

  const resolvedDefaultTab = (() => {
    if (initialTab === 'payment' && canPay) return 'payment';
    if (initialTab === 'return' && canReturn) return 'return';
    if (initialTab === 'receive' && canReceive) return 'receive';
    if (canReceive) return 'receive';
    if (canPay) return 'payment';
    if (canReturn) return 'return';
    return 'receive';
  })();

  const [activeTab, setActiveTab] = useState(resolvedDefaultTab);
  const [purchaseDate, setPurchaseDate] = useState(
    () => po.purchase_date || getJakartaTodayDateString()
  );
  const [receiveNote, setReceiveNote] = useState('');
  const [receiveDraft, setReceiveDraft] = useState(() => buildReceiveDraft(po));
  const [paymentDigits, setPaymentDigits] = useState(() => String(remainingDebt));
  const [paymentNote, setPaymentNote] = useState('');
  const [returnDraft, setReturnDraft] = useState(() => buildReturnDraft(po));
  const [returnReason, setReturnReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const dueStatus = getPoDueStatus(po);

  const handleSubmitReceive = async (e) => {
    e.preventDefault();
    if (readOnly) return;

    const payloadItems = [];
    for (const it of po.items || []) {
      const rowDraft = receiveDraft[it.id] || {
        qtyDigits: '0',
        costDigits: String(it.unit_cost || 0),
      };
      const qtyNow = parseFormattedInt(rowDraft.qtyDigits);
      const unitCost = parseFormattedInt(rowDraft.costDigits);
      const remaining = Math.max(0, Number(it.qty_ordered || 0) - Number(it.qty_received || 0));

      if (qtyNow > remaining) {
        setError(`Jumlah terima ${it.product_name} melebihi sisa (${remaining}).`);
        return;
      }
      if (qtyNow > 0) {
        payloadItems.push({
          item_id: it.id,
          product_id: it.product_id,
          qty_now: qtyNow,
          unit_cost: unitCost,
        });
      }
    }

    if (payloadItems.length === 0) {
      setError('Isi minimal satu barang dengan jumlah diterima lebih dari 0.');
      return;
    }

    setSubmitting(true);
    setError('');
    try {
      const updated = await receivePurchaseOrder(po.id, payloadItems, {
        purchaseDate: purchaseDate || null,
        note: receiveNote.trim() || null,
      });
      onUpdated?.(updated, 'receive');
      onClose?.();
    } catch (err) {
      setError(err?.message || 'Gagal mencatat penerimaan barang.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmitPayment = async (e) => {
    e.preventDefault();
    if (readOnly) return;

    const amount = parseFormattedInt(paymentDigits);
    if (amount <= 0) {
      setError('Nominal pembayaran harus lebih dari Rp 0.');
      return;
    }
    if (amount > remainingDebt) {
      setError('Nominal pembayaran melebihi sisa tagihan PO.');
      return;
    }

    setSubmitting(true);
    setError('');
    try {
      const updated = await recordPoPayment(po.id, amount, paymentNote.trim());
      onUpdated?.(updated, 'payment');
      onClose?.();
    } catch (err) {
      setError(err?.message || 'Gagal mencatat pembayaran.');
    } finally {
      setSubmitting(false);
    }
  };

  const totalReturnValue = useMemo(() => {
    return (po.items || []).reduce((sum, it) => {
      const qtyRet = parseFormattedInt(returnDraft[it.id] || '0');
      return sum + qtyRet * Number(it.unit_cost || 0);
    }, 0);
  }, [po, returnDraft]);

  const handleSubmitReturn = async (e) => {
    e.preventDefault();
    if (readOnly) return;

    const payloadItems = [];
    for (const it of po.items || []) {
      const qtyRet = parseFormattedInt(returnDraft[it.id] || '0');
      const maxFromReceipt = Math.max(
        0,
        Number(it.qty_received || 0) - Number(it.qty_returned || 0)
      );
      const maxFromStock = Math.max(0, Number(it.current_stock_qty ?? 0));
      const maxAllowed = Math.min(maxFromReceipt, maxFromStock);

      if (qtyRet > maxFromReceipt) {
        setError(`Retur ${it.product_name} melebihi jumlah diterima tersisa (${maxFromReceipt}).`);
        return;
      }
      if (qtyRet > maxAllowed) {
        setError(
          `Stok ${it.product_name} saat ini hanya ${maxFromStock}, tidak cukup untuk retur ${qtyRet}.`
        );
        return;
      }
      if (qtyRet > 0) {
        payloadItems.push({
          item_id: it.id,
          product_id: it.product_id,
          qty_return: qtyRet,
        });
      }
    }

    if (payloadItems.length === 0) {
      setError('Isi minimal satu barang dengan jumlah retur lebih dari 0.');
      return;
    }

    setSubmitting(true);
    setError('');
    try {
      const updated = await returnPurchaseOrderItems(po.id, payloadItems, returnReason.trim());
      onUpdated?.(updated, 'return');
      onClose?.();
    } catch (err) {
      setError(err?.message || 'Gagal mencatat retur ke supplier.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Sheet
      open
      onClose={onClose}
      title={`Proses PO ${po.po_number}`}
      mobileFull
      footer={
        <div className="flex items-center justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            Tutup
          </Button>
          {!readOnly && activeTab === 'receive' && canReceive && (
            <Button
              type="submit"
              form="po-receive-form"
              variant="primary"
              disabled={submitting}
            >
              <PackageCheck className="h-4 w-4" aria-hidden="true" />
              {submitting ? 'Memproses...' : 'Simpan Penerimaan'}
            </Button>
          )}
          {!readOnly && activeTab === 'payment' && canPay && (
            <Button
              type="submit"
              form="po-payment-form"
              variant="primary"
              disabled={submitting}
            >
              <Wallet className="h-4 w-4" aria-hidden="true" />
              {submitting ? 'Menyimpan...' : 'Catat Pembayaran'}
            </Button>
          )}
          {!readOnly && activeTab === 'return' && canReturn && (
            <Button
              type="submit"
              form="po-return-form"
              variant="primary"
              disabled={submitting}
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              {submitting ? 'Memproses...' : 'Simpan Retur'}
            </Button>
          )}
        </div>
      }
    >
      <div className="space-y-4">
        <div className="rounded-xl border border-border bg-surface-3 p-3 text-xs space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-semibold text-text">
              {po.supplier?.name || 'Pembelian Tunai / Tanpa Supplier'}
            </span>
            <div className="flex items-center gap-1.5">
              {dueStatus.label && (
                <Badge variant={dueStatus.badgeVariant}>{dueStatus.label}</Badge>
              )}
            </div>
          </div>
          <div className="grid grid-cols-3 gap-2 pt-1">
            <div>
              <div className="text-text-3">Total PO</div>
              <div className="font-semibold text-text">
                <Money value={po.total_amount} />
              </div>
            </div>
            <div>
              <div className="text-text-3">Dibayar</div>
              <div className="font-semibold text-ok-700">
                <Money value={po.paid_amount} />
              </div>
            </div>
            <div>
              <div className="text-text-3">Sisa Tagihan</div>
              <div className="font-semibold text-primary-700">
                <Money value={remainingDebt} />
              </div>
            </div>
          </div>
        </div>

        <div className="flex gap-1.5 overflow-x-auto pb-1">
          {canReceive && (
            <button
              type="button"
              onClick={() => {
                setActiveTab('receive');
                setError('');
              }}
              className={`min-h-11 inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold whitespace-nowrap cursor-pointer ${
                activeTab === 'receive'
                  ? 'bg-primary-700 text-white'
                  : 'border border-border bg-surface text-text-2 hover:bg-surface-3'
              }`}
            >
              <PackageCheck className="h-4 w-4" aria-hidden="true" />
              Terima Barang
            </button>
          )}
          {canPay && (
            <button
              type="button"
              onClick={() => {
                setActiveTab('payment');
                setError('');
              }}
              className={`min-h-11 inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold whitespace-nowrap cursor-pointer ${
                activeTab === 'payment'
                  ? 'bg-primary-700 text-white'
                  : 'border border-border bg-surface text-text-2 hover:bg-surface-3'
              }`}
            >
              <Wallet className="h-4 w-4" aria-hidden="true" />
              Bayar Hutang
            </button>
          )}
          {canReturn && (
            <button
              type="button"
              onClick={() => {
                setActiveTab('return');
                setError('');
              }}
              className={`min-h-11 inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold whitespace-nowrap cursor-pointer ${
                activeTab === 'return'
                  ? 'bg-primary-700 text-white'
                  : 'border border-border bg-surface text-text-2 hover:bg-surface-3'
              }`}
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              Retur Supplier
            </button>
          )}
        </div>

        {error && (
          <div className="rounded-lg border border-primary-600 bg-primary-50 px-3 py-2 text-xs font-medium text-primary-800">
            {error}
          </div>
        )}

        {activeTab === 'receive' && canReceive && (
          <form id="po-receive-form" onSubmit={handleSubmitReceive} className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Input
                label="Tanggal Nota / Terima *"
                type="date"
                value={purchaseDate}
                disabled={readOnly}
                onChange={(e) => setPurchaseDate(e.target.value)}
              />
              <Input
                label="Catatan Penerimaan"
                value={receiveNote}
                disabled={readOnly}
                onChange={(e) => setReceiveNote(e.target.value)}
                placeholder="No. surat jalan / catatan"
              />
            </div>

            <div className="space-y-2.5">
              {(po.items || []).map((it) => {
                const remaining = Math.max(
                  0,
                  Number(it.qty_ordered || 0) - Number(it.qty_received || 0)
                );
                const draft = receiveDraft[it.id] || {
                  qtyDigits: '0',
                  costDigits: String(it.unit_cost || 0),
                };
                const qtyNow = parseFormattedInt(draft.qtyDigits);
                const unitCost = parseFormattedInt(draft.costDigits);
                const nextAvgHpp =
                  qtyNow > 0
                    ? computeMovingAverageCost({
                        currentStock: Number(it.current_stock_qty ?? 0),
                        currentCost: Number(it.current_cost_price ?? 0),
                        incomingQty: qtyNow,
                        incomingCost: unitCost,
                      })
                    : Number(it.current_cost_price ?? 0);

                return (
                  <div
                    key={it.id}
                    className="rounded-xl border border-border bg-surface p-3 space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-sm font-semibold text-text">{it.product_name}</div>
                        <div className="text-xs text-text-3 flex flex-wrap gap-x-2">
                          <span>
                            Pesan: <Num value={it.qty_ordered} suffix={` ${it.product_unit}`} />
                          </span>
                          <span>
                            Diterima: <Num value={it.qty_received} />
                          </span>
                          <span className="font-medium text-text-2">
                            Sisa: <Num value={remaining} />
                          </span>
                        </div>
                      </div>
                      {remaining === 0 && <Badge variant="ok">Lengkap</Badge>}
                    </div>

                    {remaining > 0 && (
                      <>
                        <div className="grid grid-cols-2 gap-2.5">
                          <Input
                            label="Qty Terima"
                            inputMode="numeric"
                            className="text-right tabular-nums"
                            disabled={readOnly}
                            value={formatDigitsInput(draft.qtyDigits)}
                            onChange={(e) => {
                              const digits = e.target.value.replace(/\D/g, '');
                              setReceiveDraft((prev) => ({
                                ...prev,
                                [it.id]: { ...draft, qtyDigits: digits },
                              }));
                              setError('');
                            }}
                          />
                          <Input
                            label="Harga Beli (Rp)"
                            inputMode="numeric"
                            className="text-right tabular-nums"
                            disabled={readOnly}
                            value={formatDigitsInput(draft.costDigits)}
                            onChange={(e) => {
                              const digits = e.target.value.replace(/\D/g, '');
                              setReceiveDraft((prev) => ({
                                ...prev,
                                [it.id]: { ...draft, costDigits: digits },
                              }));
                              setError('');
                            }}
                          />
                        </div>
                        <div className="flex flex-wrap items-center justify-between gap-1 text-xs text-text-2 bg-surface-3 rounded-lg px-2.5 py-1.5">
                          <span>
                            HPP Lama: <Money value={it.current_cost_price} />
                          </span>
                          <span className="font-semibold text-text">
                            HPP Baru: <Money value={nextAvgHpp} />
                          </span>
                        </div>
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          </form>
        )}

        {activeTab === 'payment' && canPay && (
          <form id="po-payment-form" onSubmit={handleSubmitPayment} className="space-y-3">
            {po.due_date && (
              <div className="text-xs text-text-2">
                Jatuh tempo:{' '}
                <DateText value={po.due_date} mode="date" className="font-semibold text-text" />
              </div>
            )}

            <div className="flex items-end gap-2">
              <div className="flex-1">
                <Input
                  label="Nominal Bayar (Rp) *"
                  inputMode="numeric"
                  className="text-right tabular-nums font-semibold"
                  disabled={readOnly}
                  value={formatDigitsInput(paymentDigits)}
                  onChange={(e) => {
                    setPaymentDigits(e.target.value.replace(/\D/g, ''));
                    setError('');
                  }}
                />
              </div>
              {!readOnly && (
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => {
                    setPaymentDigits(String(remainingDebt));
                    setError('');
                  }}
                >
                  Lunasi Semua
                </Button>
              )}
            </div>

            <Input
              label="Catatan Pembayaran"
              value={paymentNote}
              disabled={readOnly}
              onChange={(e) => setPaymentNote(e.target.value)}
              placeholder="Transfer BCA / Tunai kasir"
            />
          </form>
        )}

        {activeTab === 'return' && canReturn && (
          <form id="po-return-form" onSubmit={handleSubmitReturn} className="space-y-3">
            <div className="space-y-2.5">
              {(po.items || []).map((it) => {
                const maxFromReceipt = Math.max(
                  0,
                  Number(it.qty_received || 0) - Number(it.qty_returned || 0)
                );
                const maxFromStock = Math.max(0, Number(it.current_stock_qty ?? 0));
                const maxAllowed = Math.min(maxFromReceipt, maxFromStock);
                const retDigits = returnDraft[it.id] || '0';

                return (
                  <div
                    key={it.id}
                    className="rounded-xl border border-border bg-surface p-3 space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-sm font-semibold text-text">{it.product_name}</div>
                        <div className="text-xs text-text-3 flex flex-wrap gap-x-2">
                          <span>
                            Diterima: <Num value={it.qty_received} />
                          </span>
                          <span>
                            Sudah Retur: <Num value={it.qty_returned} />
                          </span>
                          <span>
                            Stok Sekarang: <Num value={it.current_stock_qty} />
                          </span>
                        </div>
                      </div>
                      <span className="text-xs font-medium text-text-2">
                        Maks: <Num value={maxAllowed} />
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2.5 items-center">
                      <Input
                        label="Qty Retur"
                        inputMode="numeric"
                        className="text-right tabular-nums"
                        disabled={readOnly || maxAllowed <= 0}
                        value={formatDigitsInput(retDigits)}
                        onChange={(e) => {
                          const digits = e.target.value.replace(/\D/g, '');
                          setReturnDraft((prev) => ({ ...prev, [it.id]: digits }));
                          setError('');
                        }}
                      />
                      <div className="text-right text-xs">
                        <div className="text-text-3">Nilai Potongan</div>
                        <div className="font-semibold text-primary-700">
                          <Money value={parseFormattedInt(retDigits) * Number(it.unit_cost || 0)} />
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="flex items-center justify-between rounded-xl border border-border bg-surface-3 px-3 py-2.5 text-sm">
              <span className="font-medium text-text-2">Total Pengurangan Tagihan</span>
              <Money value={totalReturnValue} className="font-bold text-primary-700" />
            </div>

            <Input
              label="Alasan Retur"
              value={returnReason}
              disabled={readOnly}
              onChange={(e) => setReturnReason(e.target.value)}
              placeholder="Barang rusak / kadaluarsa"
            />
          </form>
        )}
      </div>
    </Sheet>
  );
}

export function PoReceiveSheet({
  open = false,
  onClose,
  po = null,
  initialTab = 'receive',
  readOnly = false,
  onUpdated,
}) {
  if (!open || !po) return null;
  return (
    <PoReceiveSheetDialog
      key={`${po.id}:${initialTab}:${po.updated_at || ''}`}
      onClose={onClose}
      po={po}
      initialTab={initialTab}
      readOnly={readOnly}
      onUpdated={onUpdated}
    />
  );
}

export default PoReceiveSheet;
