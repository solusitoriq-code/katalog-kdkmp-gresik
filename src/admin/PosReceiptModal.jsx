import { useMemo, useState } from 'react';
import { MessageCircle, Printer } from 'lucide-react';
import { Button, DateText, Input, Money, Num, Sheet } from '../components/ui';
import { buildWaUrl, isValidPhone } from '../lib/whatsapp';
import { buildPosReceiptWaMessage } from './posUtils';

export function PosReceiptModal({ open, onClose, order = null, village = null }) {
  const modalKey = `${open ? '1' : '0'}:${order?.id || ''}:${order?.customer_phone || ''}`;
  const [paperWidth, setPaperWidth] = useState('58');
  const [waState, setWaState] = useState(() => ({
    key: modalKey,
    phone: order?.customer_phone || '',
    error: '',
  }));

  const waPhone = waState.key === modalKey ? waState.phone : order?.customer_phone || '';
  const waError = waState.key === modalKey ? waState.error : '';

  const items = useMemo(() => (Array.isArray(order?.items) ? order.items : []), [order]);

  const subtotal = useMemo(() => {
    if (order?.subtotal !== undefined && order?.subtotal !== null) {
      return Math.max(0, Math.round(Number(order.subtotal) || 0));
    }
    return items.reduce(
      (sum, it) => sum + Math.max(1, Number(it?.qty) || 1) * Math.max(0, Number(it?.price) || 0),
      0
    );
  }, [order, items]);

  const discountAmount = Math.max(0, Math.round(Number(order?.discount_amount ?? 0) || 0));
  const deliveryFee = Math.max(0, Math.round(Number(order?.delivery_fee ?? 0) || 0));
  const total = Math.max(0, Math.round(Number(order?.total ?? 0) || 0));
  const paymentMethod = order?.payment_method || 'Tunai';
  const paidAmount =
    paymentMethod === 'Tunai' &&
    order?.cash_tendered !== null &&
    order?.cash_tendered !== undefined
      ? Math.max(0, Math.round(Number(order.cash_tendered) || 0))
      : total;
  const changeAmount = Math.max(0, Math.round(Number(order?.change_amount ?? 0) || 0));

  function handlePrint() {
    if (typeof window !== 'undefined' && typeof window.print === 'function') {
      window.print();
    }
  }

  function handleSendWa() {
    if (!isValidPhone(waPhone)) {
      setWaState({
        key: modalKey,
        phone: waPhone,
        error: 'Nomor WhatsApp tidak valid (contoh: 08123456789).',
      });
      return;
    }
    setWaState({ key: modalKey, phone: waPhone, error: '' });
    const message = buildPosReceiptWaMessage({ order, village });
    const url = buildWaUrl(waPhone, message);
    if (typeof window !== 'undefined' && typeof window.open === 'function') {
      window.open(url, '_blank', 'noopener,noreferrer');
    }
  }

  const businessName =
    village?.business_name || village?.name || order?.village_name || 'KDKMP';

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Struk Transaksi"
      dialogOnLg
      footer={
        <div className="space-y-3 no-print">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
            <Input
              id="receipt-wa-phone"
              label="No. WhatsApp Pelanggan"
              value={waPhone}
              onChange={(e) => {
                setWaState({
                  key: modalKey,
                  phone: e.target.value,
                  error: '',
                });
              }}
              error={waError}
              placeholder="08xxxxxxxxxx"
              containerClassName="flex-1"
            />
            <Button
              type="button"
              variant="secondary"
              onClick={handleSendWa}
              disabled={!order}
              className="min-h-11 gap-1.5 sm:shrink-0"
            >
              <MessageCircle className="h-4 w-4" />
              <span>Kirim ke WA</span>
            </Button>
          </div>

          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="secondary"
              onClick={() => onClose?.()}
              className="min-h-11 flex-1"
            >
              Tutup
            </Button>
            <Button
              type="button"
              onClick={handlePrint}
              disabled={!order}
              className="min-h-11 flex-1 gap-1.5"
            >
              <Printer className="h-4 w-4" />
              <span>Cetak Struk</span>
            </Button>
          </div>
        </div>
      }
    >
      {order ? (
        <div className="space-y-4">
          <div className="flex items-center justify-center gap-2 no-print">
            <button
              type="button"
              aria-pressed={paperWidth === '58'}
              onClick={() => setPaperWidth('58')}
              className={`min-h-11 rounded-lg border px-4 text-xs font-semibold transition-colors cursor-pointer ${
                paperWidth === '58'
                  ? 'border-primary-700 bg-primary-50 text-primary-700'
                  : 'border-border bg-surface text-text-2 hover:text-text'
              }`}
            >
              58mm
            </button>
            <button
              type="button"
              aria-pressed={paperWidth === '80'}
              onClick={() => setPaperWidth('80')}
              className={`min-h-11 rounded-lg border px-4 text-xs font-semibold transition-colors cursor-pointer ${
                paperWidth === '80'
                  ? 'border-primary-700 bg-primary-50 text-primary-700'
                  : 'border-border bg-surface text-text-2 hover:text-text'
              }`}
            >
              80mm
            </button>
          </div>

          <div
            id="pos-receipt-printable"
            data-paper={paperWidth}
            className={`mx-auto rounded-lg border border-border bg-surface p-3.5 font-mono text-xs text-text ${
              paperWidth === '58' ? 'w-full max-w-60' : 'w-full max-w-80'
            }`}
          >
            <div className="text-center space-y-0.5">
              <div className="text-sm font-bold text-text">{businessName}</div>
              {village?.address && (
                <div className="text-[11px] text-text-2">{village.address}</div>
              )}
              <div className="pt-1 text-[11px] text-text-2">
                No: {order.order_number}
              </div>
              <div className="text-[11px] text-text-2">
                <DateText value={order.created_at} mode="datetime" />
              </div>
              {order.customer_name && (
                <div className="text-[11px] text-text-2">
                  Pelanggan: {order.customer_name}
                </div>
              )}
            </div>

            <div className="my-2.5 border-t border-dashed border-border" />

            <ul className="space-y-2">
              {items.map((item, idx) => {
                const qty = Math.max(1, Math.round(Number(item?.qty) || 1));
                const price = Math.max(0, Math.round(Number(item?.price) || 0));
                const itemDisc = Math.max(0, Math.round(Number(item?.discount_amount ?? 0) || 0));
                const lineTotal = Math.max(0, qty * price - itemDisc);

                return (
                  <li key={`${item?.product_id || idx}-${idx}`} className="space-y-0.5">
                    <div className="font-semibold text-text">{item?.name || 'Produk'}</div>
                    <div className="flex items-center justify-between gap-2 text-[11px] text-text-2">
                      <span>
                        <Num value={qty} /> {item?.unit || 'pcs'} x <Money value={price} />
                      </span>
                      <Money value={lineTotal} className="font-semibold text-text" />
                    </div>
                    {itemDisc > 0 && (
                      <div className="flex items-center justify-between gap-2 text-[11px] text-text-3">
                        <span>Diskon item</span>
                        <span>
                          -<Money value={itemDisc} />
                        </span>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>

            <div className="my-2.5 border-t border-dashed border-border" />

            <div className="space-y-1 text-[11px]">
              <div className="flex items-center justify-between gap-2">
                <span className="text-text-2">Subtotal</span>
                <Money value={subtotal} className="text-text" />
              </div>
              {discountAmount > 0 && (
                <div className="flex items-center justify-between gap-2">
                  <span className="text-text-2">Diskon</span>
                  <span className="text-text">
                    -<Money value={discountAmount} />
                  </span>
                </div>
              )}
              {deliveryFee > 0 && (
                <div className="flex items-center justify-between gap-2">
                  <span className="text-text-2">Ongkir</span>
                  <Money value={deliveryFee} className="text-text" />
                </div>
              )}
              <div className="flex items-center justify-between gap-2 border-t border-dashed border-border pt-1.5 text-xs font-bold text-text">
                <span>TOTAL</span>
                <Money value={total} />
              </div>
              <div className="flex items-center justify-between gap-2 pt-0.5">
                <span className="text-text-2">Bayar ({paymentMethod})</span>
                <Money value={paidAmount} className="text-text" />
              </div>
              {paymentMethod === 'Tunai' && (
                <div className="flex items-center justify-between gap-2 font-semibold text-text">
                  <span>Kembali</span>
                  <Money value={changeAmount} />
                </div>
              )}
            </div>

            <div className="mt-3 border-t border-dashed border-border pt-2 text-center text-[11px] text-text-2">
              Terima kasih telah berbelanja
            </div>
          </div>
        </div>
      ) : null}
    </Sheet>
  );
}

export default PosReceiptModal;
