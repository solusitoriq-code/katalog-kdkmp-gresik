import { useState, useId, useEffect, useMemo } from 'react';
import { MessageCircle } from 'lucide-react';
import {
  Badge,
  Button,
  DateText,
  Input,
  Money,
  Num,
  Sheet,
} from '../../components/ui';
import { checkPublicPurchaseLimit } from '../../lib/publicApi';
import {
  formatPurchaseLimitLabel,
  getLimitedItemsInCart,
  isValidKk,
  isValidNik,
  sanitizeDigitId,
} from '../../lib/purchaseLimit';
import { getStoreClosedNoticeInfo } from '../../lib/storeHours';
import {
  getVillagePaymentOptions,
  isDeliveryEnabled,
  resolveVillagePaymentMethod,
} from '../../lib/villageOptions';
import { useOptionalCart } from '../cart/CartContext';
import { calculateCartTotals, getCartItemKey } from '../cart/cartUtils';
import {
  DELIVERY_OPTIONS,
  applyCheckoutSuccess,
  computeOrderPricing,
  normalizeDeliveryOption,
  normalizePaymentOption,
  preOpenWhatsAppTab,
  readBuyerFromStorage,
  validateCheckoutForm,
  writeBuyerToStorage,
} from './checkoutUtils';
import {
  submitCheckoutOrder,
  submitCheckoutOrderWithLimits,
} from './checkoutSubmit';

export function CheckoutOrderSummary({
  items = [],
  village = null,
  deliveryMethod = 'Diantar',
  deliveryFee: propDeliveryFee,
  freeDeliveryMin: propFreeDeliveryMin,
}) {
  const deliveryEnabled = isDeliveryEnabled(village);
  const effectiveDeliveryMethod = deliveryEnabled
    ? deliveryMethod
    : 'Ambil di Koperasi';
  const { totalItems } = calculateCartTotals(items);
  const pricing = computeOrderPricing({
    items,
    deliveryMethod: effectiveDeliveryMethod,
    deliveryFee: propDeliveryFee,
    freeDeliveryMin: propFreeDeliveryMin,
    village,
  });
  const baseDeliveryFee = Math.max(
    0,
    Math.round(Number(propDeliveryFee ?? village?.delivery_fee ?? 0) || 0)
  );
  const isWaivedFree = deliveryEnabled && baseDeliveryFee > 0 && pricing.deliveryFee === 0;

  return (
    <section
      aria-label="Ringkasan pesanan"
      className="rounded-xl border border-border bg-surface-3/60 p-3.5"
    >
      <h3 className="mb-2.5 text-xs font-bold uppercase tracking-wider text-text-2">
        Ringkasan Pesanan
      </h3>

      <ul className="divide-y divide-border" aria-label="Item checkout">
        {items.map((item, idx) => {
          const qty = Math.max(1, Math.round(Number(item?.qty) || 1));
          const price = Math.max(0, Math.round(Number(item?.price) || 0));
          const factor = Math.max(
            1,
            Math.round(Number(item?.conversionFactor ?? item?.conversion_factor ?? 1) || 1)
          );
          const subtotal = qty * price;
          const key = getCartItemKey(item) || `${item.name}-${idx}`;

          return (
            <li
              key={key}
              className="flex items-baseline justify-between gap-3 py-2 text-xs first:pt-0 last:pb-0"
            >
              <span className="min-w-0 flex-1 text-text">
                <span className="font-medium">{item.name}</span>{' '}
                <span className="text-text-2">
                  {factor > 1 ? (
                    <>
                      (<Num value={qty} /> {item.unit} · ×<Num value={factor} />)
                    </>
                  ) : (
                    <>
                      (<Num value={qty} />x)
                    </>
                  )}
                </span>
              </span>
              <Money
                value={subtotal}
                className="ml-auto shrink-0 text-right font-semibold text-text"
              />
            </li>
          );
        })}
      </ul>

      <div className="mt-2.5 space-y-1.5 border-t border-border pt-2.5">
        <div className="flex items-baseline justify-between gap-3 text-xs text-text-2">
          <span>
            Subtotal (<Num value={totalItems} /> item)
          </span>
          <Money
            value={pricing.itemsTotal}
            className="ml-auto shrink-0 text-right font-semibold text-text"
          />
        </div>

        {deliveryEnabled && (
          <div className="flex items-baseline justify-between gap-3 text-xs text-text-2">
            <span>
              Ongkir
              {isWaivedFree ? (
                <span className="ml-1 font-semibold text-ok-700">(Gratis)</span>
              ) : null}
            </span>
            <Money
              value={pricing.deliveryFee}
              className={`ml-auto shrink-0 text-right font-semibold ${isWaivedFree ? 'text-ok-700' : 'text-text'
                }`}
            />
          </div>
        )}

        <div className="flex items-baseline justify-between gap-3 border-t border-border pt-2">
          <span className="text-sm font-semibold text-text">Total Akhir</span>
          <Money
            value={pricing.grandTotal}
            className="ml-auto shrink-0 text-right text-base font-bold text-primary-700"
          />
        </div>
      </div>
    </section>
  );
}

export function CheckoutClosedNotice({ village, now }) {
  const closedInfo = getStoreClosedNoticeInfo(village, now);
  if (!closedInfo.isClosed) return null;

  if (closedInfo.isTempClosed || !closedInfo.nextOpenTime) {
    return (
      <div
        role="status"
        aria-live="polite"
        title={closedInfo.tempCloseNote || undefined}
        className="truncate rounded-lg border border-warn-700/25 bg-warn-50 px-3 py-2 text-xs font-medium text-warn-700"
      >
        {closedInfo.message}
      </div>
    );
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className="truncate rounded-lg border border-warn-700/25 bg-warn-50 px-3 py-2 text-xs font-medium text-warn-700"
    >
      Koperasi tutup. Buka kembali{' '}
      {closedInfo.nextOpenDayLabel ? `${closedInfo.nextOpenDayLabel} ` : ''}
      <DateText value={closedInfo.nextOpenTime} mode="time" /> WIB.
    </div>
  );
}

export function WaBlockedNotice() {
  return (
    <div
      role="status"
      aria-live="polite"
      className="rounded-xl border border-border bg-surface-3 p-4 text-center text-sm font-medium text-text"
    >
      Tab baru WhatsApp terblokir browser.
    </div>
  );
}

export function WaBlockedActions({ url, onClose }) {
  return (
    <div className="flex items-center gap-2">
      <Button
        variant="secondary"
        size="md"
        onClick={onClose}
        className="min-h-11 flex-1"
      >
        Tutup
      </Button>
      <a
        href={url}
        target="_blank"
        rel="noopener noreferrer"
        onClick={onClose}
        className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-lg bg-primary-700 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-primary-800 focus-visible:ring-2 focus-visible:ring-primary-600 focus-visible:ring-offset-1 outline-none"
      >
        <MessageCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span>Buka WhatsApp</span>
      </a>
    </div>
  );
}

export function WaBlockedSheet({ open, url, onClose }) {
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Buka WhatsApp"
      dialogOnLg
      footer={<WaBlockedActions url={url} onClose={onClose} />}
    >
      <WaBlockedNotice />
    </Sheet>
  );
}

export function CheckoutSheet({
  open,
  onClose,
  village,
  items: propItems,
  products: propProducts,
  now,
  onClearCart,
  onOpenWa,
  onSubmitOrder,
  onWaBlocked,
  onRecordOrderLog,
  onCreateOrder,
  onCheckPurchaseLimit,
  onSubmitPublicOrder,
  initialBuyer,
  initialNote = '',
  initialNik = '',
  initialKk = '',
  initialLimitCheck = null,
  initialErrors,
  initialBlockedWaUrl = '',
}) {
  const cart = useOptionalCart();
  const formId = useId();
  const deliveryLabelId = useId();
  const paymentLabelId = useId();

  const items = useMemo(
    () => propItems ?? cart?.items ?? [],
    [propItems, cart?.items]
  );
  const catalogProducts = useMemo(
    () => propProducts ?? cart?.catalogProducts ?? [],
    [propProducts, cart?.catalogProducts]
  );

  const limitedItems = useMemo(
    () => getLimitedItemsInCart(items, catalogProducts),
    [items, catalogProducts]
  );
  const hasLimitedItems = limitedItems.length > 0;
  const hasKkLimitedItem = limitedItems.some(
    (it) => it.purchase_limit_identity === 'kk'
  );

  const [buyer, setBuyer] = useState(() => {
    if (initialBuyer) {
      return {
        name: String(initialBuyer.name ?? ''),
        address: String(initialBuyer.address ?? ''),
        deliveryMethod: normalizeDeliveryOption(
          initialBuyer.deliveryMethod ?? initialBuyer.delivery
        ),
        paymentMethod: normalizePaymentOption(
          initialBuyer.paymentMethod ?? initialBuyer.payment
        ),
      };
    }
    return readBuyerFromStorage();
  });

  const [nik, setNik] = useState(() => sanitizeDigitId(initialNik, 16));
  const [kkNumber, setKkNumber] = useState(() => sanitizeDigitId(initialKk, 16));
  const [limitCheckState, setLimitCheckState] = useState(() => ({
    loading: false,
    data: initialLimitCheck,
    error: '',
    checkedKey: '',
  }));
  const [note, setNote] = useState(initialNote);
  const [errors, setErrors] = useState(() => initialErrors ?? {});
  const [submitError, setSubmitError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [blockedWaUrl, setBlockedWaUrl] = useState(initialBlockedWaUrl);

  const deliveryEnabled = isDeliveryEnabled(village);
  const effectiveDeliveryMethod = deliveryEnabled
    ? buyer.deliveryMethod
    : 'Ambil di Koperasi';
  const isPickup = !deliveryEnabled || effectiveDeliveryMethod === 'Ambil di Koperasi';
  const paymentOptions = useMemo(
    () => getVillagePaymentOptions(village),
    [village]
  );
  const effectivePaymentMethod = useMemo(
    () => resolveVillagePaymentMethod(buyer.paymentMethod, village),
    [buyer.paymentMethod, village]
  );

  const cleanNik = sanitizeDigitId(nik, 16);
  const cleanKk = sanitizeDigitId(kkNumber, 16);
  const nikReady = isValidNik(cleanNik);
  const kkReady = isValidKk(cleanKk);

  const limitedItemsKey = useMemo(
    () =>
      limitedItems
        .map((it) => `${it.product_id}:${it.qty}`)
        .sort()
        .join(','),
    [limitedItems]
  );

  const activeCheckData =
    nikReady && limitCheckState.data ? limitCheckState.data : null;

  const showKkInput = Boolean(
    hasLimitedItems &&
    hasKkLimitedItem &&
    nikReady &&
    activeCheckData &&
    activeCheckData.requires_kk &&
    !activeCheckData.has_kk
  );

  const requireKkForValidation = Boolean(
    hasLimitedItems &&
    hasKkLimitedItem &&
    nikReady &&
    activeCheckData &&
    activeCheckData.requires_kk &&
    !activeCheckData.has_kk
  );

  useEffect(() => {
    if (!open || !hasLimitedItems || !village?.id || !nikReady) {
      return undefined;
    }

    const effectiveKkArg = kkReady ? cleanKk : '';
    const requestKey = `${village.id}|${cleanNik}|${effectiveKkArg}|${limitedItemsKey}`;
    if (limitCheckState.checkedKey === requestKey && limitCheckState.data) {
      return undefined;
    }

    let active = true;
    const checker = onCheckPurchaseLimit || checkPublicPurchaseLimit;

    Promise.resolve()
      .then(() => {
        if (!active) return null;
        setLimitCheckState((prev) => ({
          ...prev,
          loading: true,
          error: '',
        }));
        return checker({
          villageId: village.id,
          nik: cleanNik,
          kkNumber: effectiveKkArg,
          items: limitedItems.map((it) => ({
            product_id: it.product_id,
            qty: it.qty,
            ...(it.unit ? { unit: it.unit } : {}),
            ...(it.conversion_factor > 1 ? { conversion_factor: it.conversion_factor } : {}),
          })),
          now,
        });
      })
      .then((res) => {
        if (!active || !res) return;
        setLimitCheckState({
          loading: false,
          data: res,
          error: '',
          checkedKey: requestKey,
        });
      })
      .catch((err) => {
        if (!active) return;
        setLimitCheckState({
          loading: false,
          data: null,
          error: err?.message || 'Gagal memeriksa kuota pembelian.',
          checkedKey: requestKey,
        });
      });

    return () => {
      active = false;
    };
  }, [
    open,
    hasLimitedItems,
    village?.id,
    nikReady,
    cleanNik,
    kkReady,
    cleanKk,
    limitedItemsKey,
    limitedItems,
    limitCheckState.checkedKey,
    limitCheckState.data,
    onCheckPurchaseLimit,
    now,
  ]);

  const handleFieldChange = (field, rawVal) => {
    const value =
      field === 'deliveryMethod'
        ? normalizeDeliveryOption(rawVal)
        : field === 'paymentMethod'
          ? normalizePaymentOption(rawVal)
          : String(rawVal ?? '');

    setBuyer((prev) => {
      const next = {
        ...prev,
        [field]: value,
      };
      writeBuyerToStorage(next);
      return next;
    });

    setErrors((prev) => {
      if (!prev || Object.keys(prev).length === 0) return prev;
      const nextErrors = { ...prev };
      if (field === 'name') {
        delete nextErrors.name;
      }
      if (field === 'address' || field === 'deliveryMethod') {
        delete nextErrors.address;
      }
      return nextErrors;
    });
  };

  const handleCloseSheet = () => {
    setBlockedWaUrl('');
    setSubmitError('');
    setErrors({});
    onClose?.();
  };

  const handleNikChange = (rawVal) => {
    const digits = sanitizeDigitId(rawVal, 16);
    setNik(digits);
    setSubmitError('');
    setLimitCheckState({
      loading: false,
      data: null,
      error: '',
      checkedKey: '',
    });
    setErrors((prev) => {
      if (!prev?.nik && !prev?.kkNumber) return prev;
      const next = { ...prev };
      delete next.nik;
      delete next.kkNumber;
      return next;
    });
  };

  const handleKkChange = (rawVal) => {
    const digits = sanitizeDigitId(rawVal, 16);
    setKkNumber(digits);
    setSubmitError('');
    setErrors((prev) => {
      if (!prev?.kkNumber) return prev;
      const next = { ...prev };
      delete next.kkNumber;
      return next;
    });
  };

  const completeCheckoutSuccess = (result) => {
    applyCheckoutSuccess({
      result,
      clearCart: () => {
        if (onClearCart) {
          onClearCart();
        } else {
          cart?.clearCart();
        }
      },
      resetForm: () => {
        setNote('');
        setErrors({});
        setSubmitError('');
      },
      onSubmitOrder,
      onWaBlocked,
      onClose: () => {
        setBlockedWaUrl('');
        onClose?.();
      },
      onBlockedFallback: (url) => setBlockedWaUrl(url),
    });
  };

  const closedInfo = getStoreClosedNoticeInfo(village, now);
  const isStoreClosed = closedInfo.isClosed;

  const handleSubmit = async (e) => {
    e?.preventDefault?.();
    if (items.length === 0 || isSubmitting || limitCheckState.loading) return;

    if (isStoreClosed) {
      setSubmitError('Koperasi sedang tutup. Checkout tidak dapat diproses.');
      return;
    }

    setSubmitError('');

    const effectiveBuyer = {
      ...buyer,
      deliveryMethod: effectiveDeliveryMethod,
      address: isPickup ? '' : buyer.address,
      paymentMethod: effectivePaymentMethod,
      nik: cleanNik,
      kkNumber: cleanKk,
    };

    const validation = validateCheckoutForm(
      effectiveBuyer,
      {
        requireNik: hasLimitedItems,
        requireKk: requireKkForValidation,
        deliveryEnabled,
      }
    );
    if (!validation.isValid) {
      setErrors(validation.errors);
      return;
    }

    if (hasLimitedItems && activeCheckData && !activeCheckData.allowed) {
      setSubmitError(
        activeCheckData.reason || 'Melebihi batas pembelian produk.'
      );
      return;
    }

    setErrors({});

    if (hasLimitedItems) {
      const pendingTab = onOpenWa ? null : preOpenWhatsAppTab();
      setIsSubmitting(true);
      try {
        const result = await submitCheckoutOrderWithLimits({
          village,
          items,
          buyer: effectiveBuyer,
          nik: cleanNik,
          kkNumber: cleanKk,
          note,
          now,
          onRecordOrderLog,
          onSubmitPublicOrder,
          onOpenWa,
          targetWindow: pendingTab,
        });
        completeCheckoutSuccess(result);
      } catch (err) {
        if (pendingTab && !pendingTab.closed) {
          try {
            pendingTab.close?.();
          } catch {
            // Ignore close errors
          }
        }
        setSubmitError(err?.message || 'Gagal memproses pesanan.');
      } finally {
        setIsSubmitting(false);
      }
      return;
    }

    const result = submitCheckoutOrder({
      village,
      items,
      buyer: effectiveBuyer,
      note,
      now,
      onRecordOrderLog,
      onCreateOrder,
      onOpenWa,
    });

    completeCheckoutSuccess(result);
  };

  const quotaBlocked = Boolean(
    hasLimitedItems &&
    activeCheckData &&
    !activeCheckData.allowed &&
    (!activeCheckData.requires_kk || kkReady)
  );

  return (
    <Sheet
      open={open}
      onClose={handleCloseSheet}
      title={blockedWaUrl ? 'Buka WhatsApp' : 'Checkout'}
      mobileFull={!blockedWaUrl}
      footer={
        blockedWaUrl ? (
          <WaBlockedActions url={blockedWaUrl} onClose={handleCloseSheet} />
        ) : (
          <Button
            type="submit"
            form={formId}
            variant="primary"
            size="md"
            disabled={
              items.length === 0 ||
              isSubmitting ||
              limitCheckState.loading ||
              quotaBlocked ||
              isStoreClosed
            }
            className="min-h-11 w-full"
          >
            <MessageCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              {isSubmitting ? 'Memproses...' : 'Kirim via WhatsApp'}
            </span>
          </Button>
        )
      }
    >
      {blockedWaUrl ? (
        <WaBlockedNotice />
      ) : (
        <div className="space-y-4">
          <CheckoutClosedNotice village={village} now={now} />

        {submitError && (
          <div
            role="alert"
            className="rounded-xl border border-primary-700/25 bg-primary-50 px-3.5 py-2.5 text-xs font-semibold text-primary-700"
          >
            {submitError}
          </div>
        )}

        <CheckoutOrderSummary
          items={items}
          village={village}
          deliveryMethod={effectiveDeliveryMethod}
        />

        <form
          id={formId}
          onSubmit={handleSubmit}
          noValidate
          className="space-y-3.5"
        >
          <Input
            label="Nama Penerima *"
            name="name"
            autoComplete="name"
            value={buyer.name}
            onChange={(e) => handleFieldChange('name', e.target.value)}
            error={errors.name}
          />

          {hasLimitedItems && (
            <section
              aria-label="Verifikasi pembelian terbatas"
              className="space-y-3 rounded-xl border border-border bg-surface-3/50 p-3.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-text-2">
                  Verifikasi Pembelian Terbatas
                </h3>
                <div className="flex flex-wrap gap-1">
                  {limitedItems.map((it) => (
                    <Badge key={it.product_id} variant="warn">
                      {formatPurchaseLimitLabel(it)}
                    </Badge>
                  ))}
                </div>
              </div>

              <Input
                label="NIK (16 digit) *"
                name="nik"
                type="text"
                inputMode="numeric"
                maxLength={16}
                placeholder="16 digit angka NIK"
                value={nik}
                onChange={(e) => handleNikChange(e.target.value)}
                error={errors.nik}
                className="font-mono tabular-nums"
              />

              {limitCheckState.loading && (
                <p
                  role="status"
                  aria-live="polite"
                  className="text-xs font-medium text-text-2"
                >
                  Memeriksa kuota NIK...
                </p>
              )}

              {limitCheckState.error && (
                <p role="alert" className="text-xs font-medium text-primary-700">
                  {limitCheckState.error}
                </p>
              )}

              {showKkInput && (
                <div className="space-y-2 border-t border-border pt-2.5">
                  <div
                    role="status"
                    className="rounded-lg border border-warn-700/25 bg-warn-50 px-3 py-2 text-xs font-medium text-warn-700"
                  >
                    {activeCheckData.nik_registered
                      ? 'NIK terdaftar tanpa data KK. Masukkan No. KK (16 digit).'
                      : 'NIK belum terdaftar. Masukkan No. KK (16 digit) untuk produk berbasis KK.'}
                  </div>
                  <Input
                    label="No. KK (16 digit) *"
                    name="kkNumber"
                    type="text"
                    inputMode="numeric"
                    maxLength={16}
                    placeholder="16 digit angka No. KK"
                    value={kkNumber}
                    onChange={(e) => handleKkChange(e.target.value)}
                    error={errors.kkNumber}
                    className="font-mono tabular-nums"
                  />
                </div>
              )}

              {activeCheckData && !limitCheckState.loading && (!showKkInput || kkReady) && (
                <div
                  role={activeCheckData.allowed ? 'status' : 'alert'}
                  className={`space-y-1.5 rounded-lg border px-3 py-2.5 text-xs ${activeCheckData.allowed
                      ? 'border-ok-700/25 bg-ok-50 text-ok-700'
                      : 'border-primary-700/25 bg-primary-50 text-primary-700'
                    }`}
                >
                  <div className="font-semibold">
                    {activeCheckData.nik_registered
                      ? activeCheckData.has_kk
                        ? 'NIK & KK sudah terdaftar.'
                        : 'NIK sudah terdaftar.'
                      : 'NIK baru.'}
                  </div>
                  <ul className="space-y-1">
                    {(activeCheckData.items || []).map((itemRes) => (
                      <li key={itemRes.product_id} className="font-medium">
                        {itemRes.allowed ? (
                          <span>
                            {itemRes.product_name}: Sisa kuota{' '}
                            <Num value={itemRes.remaining_qty} /> /{' '}
                            <Num value={itemRes.limit_max_qty} />{' '}
                            {itemRes.limit_period === 'weekly'
                              ? '(7 hari)'
                              : 'hari ini'}
                          </span>
                        ) : (
                          <span>{itemRes.reason}</span>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </section>
          )}

          {deliveryEnabled && (
            <div>
              <span
                id={deliveryLabelId}
                className="mb-1.5 block text-sm font-medium text-text"
              >
                Pengiriman *
              </span>
              <div
                role="radiogroup"
                aria-labelledby={deliveryLabelId}
                className="grid grid-cols-2 gap-2"
              >
                {DELIVERY_OPTIONS.map((opt) => {
                  const active = effectiveDeliveryMethod === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() =>
                        handleFieldChange('deliveryMethod', opt.value)
                      }
                      className={`inline-flex min-h-11 items-center justify-center rounded-lg border px-3 py-2 text-xs font-semibold transition-colors outline-none focus-visible:ring-2 focus-visible:ring-primary-600 cursor-pointer ${active
                          ? 'border-primary-700 bg-primary-50 text-primary-700'
                          : 'border-border bg-surface text-text-2 hover:bg-surface-3 hover:text-text'
                        }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
              {errors.deliveryMethod && (
                <p
                  role="alert"
                  className="mt-1 truncate text-xs text-primary-700"
                >
                  {errors.deliveryMethod}
                </p>
              )}
            </div>
          )}

          {!isPickup && (
            <Input
              label="Alamat / Patokan RT-RW *"
              name="address"
              autoComplete="street-address"
              value={buyer.address}
              onChange={(e) => handleFieldChange('address', e.target.value)}
              error={errors.address}
            />
          )}

          <div>
            <span
              id={paymentLabelId}
              className="mb-1.5 block text-sm font-medium text-text"
            >
              Pembayaran *
            </span>
            <div
              role="radiogroup"
              aria-labelledby={paymentLabelId}
              className={`grid gap-2 ${
                paymentOptions.length === 1 ? 'grid-cols-1' : 'grid-cols-2'
              }`}
            >
              {paymentOptions.map((opt) => {
                const active = effectivePaymentMethod === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() =>
                      handleFieldChange('paymentMethod', opt.value)
                    }
                    className={`inline-flex min-h-11 items-center justify-center rounded-lg border px-3 py-2 text-xs font-semibold transition-colors outline-none focus-visible:ring-2 focus-visible:ring-primary-600 cursor-pointer ${active
                        ? 'border-primary-700 bg-primary-50 text-primary-700'
                        : 'border-border bg-surface text-text-2 hover:bg-surface-3 hover:text-text'
                      }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
            {errors.paymentMethod && (
              <p
                role="alert"
                className="mt-1 truncate text-xs text-primary-700"
              >
                {errors.paymentMethod}
              </p>
            )}
          </div>

          <Input
            label="Catatan"
            name="note"
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        </form>
        </div>
      )}
    </Sheet>
  );
}

export default CheckoutSheet;

