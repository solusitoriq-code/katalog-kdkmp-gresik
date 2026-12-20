import { useState, useEffect, useMemo, useCallback, useId } from 'react';
import {
  Copy,
  Check,
  Download,
  ExternalLink,
  Plus,
  X,
} from 'lucide-react';
import {
  Badge,
  Button,
  EmptyState,
  Input,
  Num,
  Skeleton,
  Switch,
} from '../components/ui';
import { CooperativeLogo } from '../components/CooperativeLogo';
import { StoreHeader } from '../features/catalog/StoreHeader';
import {
  getAdminVillageSettings,
  updateAdminVillageSettings,
} from '../lib/api';
import {
  buildVillageCatalogUrl,
  generateCatalogQrDataUrl,
} from '../lib/catalogShare';
import {
  buildCooperativeLogoFilename,
  formatCooperativeLogoLabel,
  generateCooperativeLogoPngDataUrl,
} from '../lib/cooperativeLogo';
import { formatDigitsInput, parseFormattedInt } from '../lib/format';
import {
  WEEK_DAYS,
  deriveSummaryHoursFromOperatingHours,
  isValidClockTime,
  normalizeOperatingHours,
} from '../lib/storeHours';
import {
  MAX_PAYMENT_METHODS,
  MAX_PAYMENT_METHOD_LENGTH,
  normalizePaymentMethods,
  validatePaymentMethods,
} from '../lib/villageOptions';
import { useAuth } from './AuthContext';

// eslint-disable-next-line react-refresh/only-export-components
export { buildVillageCatalogUrl, generateCatalogQrDataUrl };

function extractLocalPhone(rawPhone) {
  if (!rawPhone) return '';
  let digits = String(rawPhone).replace(/\D/g, '');
  if (digits.startsWith('62')) {
    digits = digits.slice(2);
  } else if (digits.startsWith('0')) {
    digits = digits.slice(1);
  }
  return digits;
}

function VillageSettingsEditor({
  village,
  isDemo,
  actorUserId,
  initialQrDataUrl = '',
  onSaved,
}) {
  const closeSwitchId = useId();
  const deliverySwitchId = useId();
  const addressId = useId();
  const deliveryNoteId = useId();

  const [businessName, setBusinessName] = useState(
    () => village?.business_name ?? ''
  );
  const [whatsappInput, setWhatsappInput] = useState(
    () => extractLocalPhone(village?.whatsapp_number)
  );
  const [address, setAddress] = useState(() => village?.address ?? '');
  const [gmapsUrl, setGmapsUrl] = useState(() => village?.gmaps_url ?? '');
  const [operatingHours, setOperatingHours] = useState(() =>
    normalizeOperatingHours(
      village?.operating_hours,
      String(village?.opening_hour ?? '07:00').slice(0, 5),
      String(village?.closing_hour ?? '20:00').slice(0, 5)
    )
  );
  const [isTempClosed, setIsTempClosed] = useState(() =>
    Boolean(village?.is_temp_closed)
  );
  const [tempCloseNote, setTempCloseNote] = useState(
    () => village?.temp_close_note ?? ''
  );
  const [deliveryEnabled, setDeliveryEnabled] = useState(
    () => village?.delivery_enabled !== false
  );
  const [paymentMethods, setPaymentMethods] = useState(() =>
    normalizePaymentMethods(village?.payment_methods)
  );
  const [newPaymentInput, setNewPaymentInput] = useState('');
  const [deliveryFeeInput, setDeliveryFeeInput] = useState(() =>
    village?.delivery_fee !== undefined && village?.delivery_fee !== null
      ? formatDigitsInput(village.delivery_fee)
      : '0'
  );
  const [freeDeliveryMinInput, setFreeDeliveryMinInput] = useState(() =>
    village?.free_delivery_min !== undefined &&
    village?.free_delivery_min !== null
      ? formatDigitsInput(village.free_delivery_min)
      : '0'
  );
  const [deliveryNote, setDeliveryNote] = useState(
    () => village?.delivery_note ?? ''
  );

  const [isDownloadingLogo, setIsDownloadingLogo] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [toastMessage, setToastMessage] = useState('');

  const [copied, setCopied] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState(() => initialQrDataUrl || '');

  const catalogUrl = useMemo(
    () => buildVillageCatalogUrl(village),
    [village]
  );

  useEffect(() => {
    if (initialQrDataUrl || !catalogUrl) return undefined;
    let active = true;

    generateCatalogQrDataUrl(catalogUrl)
      .then((dataUrl) => {
        if (active) {
          setQrDataUrl(dataUrl);
        }
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [catalogUrl, initialQrDataUrl]);

  const previewVillage = useMemo(() => {
    let cleanWaDigits = String(whatsappInput ?? '').replace(/\D/g, '');
    if (cleanWaDigits.startsWith('62')) {
      cleanWaDigits = cleanWaDigits.slice(2);
    } else if (cleanWaDigits.startsWith('0')) {
      cleanWaDigits = cleanWaDigits.slice(1);
    }
    const normalizedWa = cleanWaDigits ? `62${cleanWaDigits}` : '';
    const parsedDeliveryFee = parseFormattedInt(deliveryFeeInput) ?? 0;
    const parsedFreeMin = parseFormattedInt(freeDeliveryMinInput) ?? 0;
    const summaryHours = deriveSummaryHoursFromOperatingHours(
      operatingHours,
      String(village?.opening_hour ?? '07:00').slice(0, 5),
      String(village?.closing_hour ?? '20:00').slice(0, 5)
    );
    return {
      ...village,
      business_name: businessName.trim() || village?.business_name || 'KDKMP',
      whatsapp_number: normalizedWa,
      address: address.trim() || null,
      gmaps_url: gmapsUrl.trim() || null,
      logo_url: null,
      opening_hour: summaryHours.opening_hour,
      closing_hour: summaryHours.closing_hour,
      operating_hours: operatingHours,
      delivery_enabled: deliveryEnabled,
      payment_methods: paymentMethods,
      is_temp_closed: isTempClosed,
      temp_close_note: tempCloseNote.trim() || null,
      delivery_fee: deliveryEnabled ? parsedDeliveryFee : 0,
      free_delivery_min: deliveryEnabled ? parsedFreeMin : 0,
      delivery_note: deliveryEnabled ? (deliveryNote.trim() || null) : null,
    };
  }, [
    village,
    businessName,
    whatsappInput,
    address,
    gmapsUrl,
    operatingHours,
    deliveryEnabled,
    paymentMethods,
    isTempClosed,
    tempCloseNote,
    deliveryFeeInput,
    freeDeliveryMinInput,
    deliveryNote,
  ]);

  const logoLabel = useMemo(
    () => formatCooperativeLogoLabel(village),
    [village]
  );

  const handlePhoneChange = (e) => {
    let val = e.target.value.replace(/\D/g, '');
    if (val.startsWith('62')) {
      val = val.slice(2);
    } else if (val.startsWith('0')) {
      val = val.slice(1);
    }
    setWhatsappInput(val);
    if (errors.whatsapp_number) {
      setErrors((prev) => ({ ...prev, whatsapp_number: '' }));
    }
  };

  const handlePhoneBlur = () => {
    let val = String(whatsappInput ?? '').replace(/\D/g, '');
    if (val.startsWith('62')) {
      val = val.slice(2);
    } else if (val.startsWith('0')) {
      val = val.slice(1);
    }
    setWhatsappInput(val);
  };

  const handleDownloadLogo = async () => {
    setFormError('');
    setIsDownloadingLogo(true);
    try {
      const dataUrl = await generateCooperativeLogoPngDataUrl(previewVillage);
      if (!dataUrl || typeof document === 'undefined') return;
      const link = document.createElement('a');
      link.href = dataUrl;
      link.download = buildCooperativeLogoFilename(village);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } catch (err) {
      setFormError(err?.message || 'Gagal membuat file logo PNG.');
    } finally {
      setIsDownloadingLogo(false);
    }
  };

  const handleCopyUrl = async () => {
    if (!catalogUrl) return;
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(catalogUrl);
      }
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleDownloadQr = () => {
    if (!qrDataUrl || typeof document === 'undefined') return;
    const link = document.createElement('a');
    link.href = qrDataUrl;
    link.download = `qr-kdkmp-${village?.slug || 'koperasi'}.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleDayToggle = (dayKey, nextOpen) => {
    setOperatingHours((prev) => ({
      ...prev,
      [dayKey]: {
        ...prev[dayKey],
        is_open: Boolean(nextOpen),
      },
    }));
  };

  const handleDayTimeChange = (dayKey, field, value) => {
    setOperatingHours((prev) => ({
      ...prev,
      [dayKey]: {
        ...prev[dayKey],
        [field]: value,
      },
    }));
    const errKey = `operating_hours_${dayKey}_${field}`;
    if (errors[errKey]) {
      setErrors((prev) => ({ ...prev, [errKey]: '' }));
    }
  };

  const handleApplyHoursToAllDays = () => {
    const sourceDay =
      WEEK_DAYS.find((d) => operatingHours[d.key]?.is_open) || WEEK_DAYS[0];
    const sourceEntry = operatingHours[sourceDay.key] || {
      open: '07:00',
      close: '20:00',
    };
    const nextSchedule = {};
    for (const day of WEEK_DAYS) {
      nextSchedule[day.key] = {
        is_open: true,
        open: sourceEntry.open,
        close: sourceEntry.close,
      };
    }
    setOperatingHours(nextSchedule);
    setErrors((prev) => {
      const cleaned = { ...prev };
      for (const day of WEEK_DAYS) {
        delete cleaned[`operating_hours_${day.key}_open`];
        delete cleaned[`operating_hours_${day.key}_close`];
      }
      return cleaned;
    });
  };

  const handleAddPaymentMethod = () => {
    const clean = newPaymentInput
      .trim()
      .replace(/\s+/g, ' ')
      .slice(0, MAX_PAYMENT_METHOD_LENGTH);

    if (!clean) {
      setErrors((prev) => ({
        ...prev,
        payment_methods: 'Nama pilihan pembayaran wajib diisi.',
      }));
      return;
    }

    if (
      paymentMethods.some((m) => m.toLowerCase() === clean.toLowerCase())
    ) {
      setErrors((prev) => ({
        ...prev,
        payment_methods: 'Pilihan pembayaran sudah ada.',
      }));
      return;
    }

    if (paymentMethods.length >= MAX_PAYMENT_METHODS) {
      setErrors((prev) => ({
        ...prev,
        payment_methods: `Maksimal ${MAX_PAYMENT_METHODS} pilihan pembayaran.`,
      }));
      return;
    }

    setPaymentMethods((prev) => [...prev, clean]);
    setNewPaymentInput('');
    if (errors.payment_methods) {
      setErrors((prev) => ({ ...prev, payment_methods: '' }));
    }
  };

  const handleRemovePaymentMethod = (targetMethod) => {
    setPaymentMethods((prev) => {
      if (prev.length <= 1) return prev;
      return prev.filter((m) => m !== targetMethod);
    });
    if (errors.payment_methods) {
      setErrors((prev) => ({ ...prev, payment_methods: '' }));
    }
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setFormError('');
    setToastMessage('');

    const nextErrors = {};
    const cleanBusinessName = businessName.trim();
    if (!cleanBusinessName) {
      nextErrors.business_name = 'Nama koperasi wajib diisi.';
    } else if (cleanBusinessName.length > 150) {
      nextErrors.business_name = 'Nama koperasi maksimal 150 karakter.';
    }

    let cleanWaDigits = String(whatsappInput ?? '').replace(/\D/g, '');
    if (cleanWaDigits.startsWith('62')) {
      cleanWaDigits = cleanWaDigits.slice(2);
    } else if (cleanWaDigits.startsWith('0')) {
      cleanWaDigits = cleanWaDigits.slice(1);
    }
    setWhatsappInput(cleanWaDigits);

    if (!cleanWaDigits) {
      nextErrors.whatsapp_number = 'Nomor WhatsApp wajib diisi.';
    } else if (!cleanWaDigits.startsWith('8')) {
      nextErrors.whatsapp_number =
        'Nomor WhatsApp harus dimulai dengan angka 8.';
    } else if (cleanWaDigits.length < 8 || cleanWaDigits.length > 13) {
      nextErrors.whatsapp_number =
        'Nomor WhatsApp harus 8–13 digit setelah +62.';
    }

    const normalizedWa = `62${cleanWaDigits}`;

    const cleanMaps = gmapsUrl.trim();
    if (cleanMaps && !/^https?:\/\/.+/i.test(cleanMaps)) {
      nextErrors.gmaps_url = 'URL Maps harus diawali http:// atau https://.';
    }

    for (const day of WEEK_DAYS) {
      const entry = operatingHours[day.key];
      if (!isValidClockTime(entry?.open)) {
        nextErrors[`operating_hours_${day.key}_open`] =
          `Format jam buka ${day.label} tidak valid.`;
      }
      if (!isValidClockTime(entry?.close)) {
        nextErrors[`operating_hours_${day.key}_close`] =
          `Format jam tutup ${day.label} tidak valid.`;
      }
    }

    const cleanTempNote = tempCloseNote.trim();
    if (cleanTempNote.length > 120) {
      nextErrors.temp_close_note = 'Catatan tutup maksimal 120 karakter.';
    }

    const parsedDeliveryFee = deliveryEnabled
      ? (parseFormattedInt(deliveryFeeInput) ?? 0)
      : Math.max(0, Math.round(Number(village?.delivery_fee ?? 0) || 0));
    if (deliveryEnabled && parsedDeliveryFee < 0) {
      nextErrors.delivery_fee = 'Tarif ongkir dasar harus minimal Rp 0.';
    }

    const parsedFreeDelivery = deliveryEnabled
      ? (parseFormattedInt(freeDeliveryMinInput) ?? 0)
      : Math.max(0, Math.round(Number(village?.free_delivery_min ?? 0) || 0));
    if (deliveryEnabled && parsedFreeDelivery < 0) {
      nextErrors.free_delivery_min =
        'Minimal gratis ongkir harus minimal Rp 0.';
    }

    const paymentCheck = validatePaymentMethods(paymentMethods);
    if (!paymentCheck.isValid) {
      nextErrors.payment_methods = paymentCheck.error;
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    setErrors({});
    setIsSubmitting(true);

    const summaryHours = deriveSummaryHoursFromOperatingHours(
      operatingHours,
      String(village?.opening_hour ?? '07:00').slice(0, 5),
      String(village?.closing_hour ?? '20:00').slice(0, 5)
    );

    try {
      const updated = await updateAdminVillageSettings(
        village.id,
        {
          business_name: cleanBusinessName,
          whatsapp_number: normalizedWa,
          address: address.trim() || null,
          gmaps_url: cleanMaps || null,
          logo_url: null,
          opening_hour: summaryHours.opening_hour,
          closing_hour: summaryHours.closing_hour,
          operating_hours: operatingHours,
          delivery_enabled: deliveryEnabled,
          payment_methods: paymentCheck.methods,
          is_temp_closed: isTempClosed,
          temp_close_note: cleanTempNote || null,
          delivery_fee: parsedDeliveryFee,
          free_delivery_min: parsedFreeDelivery,
          delivery_note: deliveryNote.trim() || null,
        },
        { isDemo, actorUserId }
      );

      setToastMessage('Tersimpan.');
      onSaved?.(updated);
    } catch (err) {
      setFormError(err?.message || 'Gagal menyimpan pengaturan koperasi.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-4">
      {formError && (
        <div
          role="alert"
          className="rounded-lg border border-primary-700 bg-primary-50 px-3.5 py-2.5 text-xs font-medium text-primary-700"
        >
          {formError}
        </div>
      )}

      {toastMessage && (
        <div
          role="status"
          className="rounded-lg border border-border bg-ok-50 px-3.5 py-2.5 text-xs font-semibold text-ok-700"
        >
          {toastMessage}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2 lg:items-start">
        <form
          onSubmit={handleSubmit}
          noValidate
          className="space-y-4 rounded-xl border border-border bg-surface p-4"
        >
          <Input
            label="Nama Koperasi"
            value={businessName}
            onChange={(e) => {
              setBusinessName(e.target.value);
              if (errors.business_name) {
                setErrors((prev) => ({ ...prev, business_name: '' }));
              }
            }}
            error={errors.business_name}
            placeholder="Contoh: KDKMP Desa Golokan"
            required
          />

          <Input
            label="Nomor WhatsApp"
            prefix="+62"
            type="tel"
            inputMode="numeric"
            value={whatsappInput}
            onChange={handlePhoneChange}
            onBlur={handlePhoneBlur}
            error={errors.whatsapp_number}
            placeholder="81234567890"
            className="tabular-nums"
            required
          />

          <div>
            <label
              htmlFor={addressId}
              className="mb-1.5 block text-sm font-medium text-text"
            >
              Alamat
            </label>
            <textarea
              id={addressId}
              rows={2}
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="Alamat lengkap koperasi"
              className="w-full rounded-lg border border-border bg-surface px-3.5 py-2.5 text-sm text-text placeholder:text-text-3 outline-none transition focus:border-primary-700 focus:ring-1 focus:ring-primary-700"
            />
          </div>

          <Input
            label="URL Maps"
            type="url"
            value={gmapsUrl}
            onChange={(e) => {
              setGmapsUrl(e.target.value);
              if (errors.gmaps_url) {
                setErrors((prev) => ({ ...prev, gmaps_url: '' }));
              }
            }}
            error={errors.gmaps_url}
            placeholder="https://maps.google.com/?q=..."
          />

          <div className="space-y-3 rounded-xl border border-border bg-surface p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm font-medium text-text">
                Logo Koperasi
              </span>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={handleDownloadLogo}
                disabled={isDownloadingLogo || isSubmitting}
              >
                <Download className="h-4 w-4" aria-hidden="true" />
                {isDownloadingLogo ? 'Menyiapkan...' : 'Unduh Logo (PNG)'}
              </Button>
            </div>

            <div className="flex items-center gap-3">
              <CooperativeLogo village={previewVillage} size="lg" />
              <div className="min-w-0 text-xs text-text-2">
                <div className="font-medium text-text">Logo standar KDKMP</div>
                {logoLabel && <div className="truncate">{logoLabel}</div>}
              </div>
            </div>
          </div>

          <div className="space-y-3 rounded-xl border border-border bg-surface p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm font-medium text-text">
                Jam Operasional (WIB)
              </span>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={handleApplyHoursToAllDays}
                disabled={isSubmitting}
              >
                Samakan semua hari
              </Button>
            </div>

            <div className="divide-y divide-border rounded-lg border border-border">
              {WEEK_DAYS.map((day) => {
                const entry = operatingHours[day.key] || {
                  is_open: true,
                  open: '07:00',
                  close: '20:00',
                };
                const openError = errors[`operating_hours_${day.key}_open`];
                const closeError = errors[`operating_hours_${day.key}_close`];
                return (
                  <div
                    key={day.key}
                    className="flex flex-col gap-2.5 p-3 sm:flex-row sm:items-center sm:justify-between sm:gap-3"
                  >
                    <div className="flex items-center justify-between gap-2 sm:w-44 sm:shrink-0">
                      <span className="text-sm font-medium text-text">
                        {day.label}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <Badge variant={entry.is_open ? 'ok' : 'mute'}>
                          {entry.is_open ? 'Buka' : 'Tutup'}
                        </Badge>
                        <Switch
                          checked={entry.is_open}
                          onChange={(nextVal) =>
                            handleDayToggle(day.key, nextVal)
                          }
                          aria-label={`Status operasional ${day.label}`}
                          disabled={isSubmitting}
                        />
                      </div>
                    </div>

                    {entry.is_open ? (
                      <div className="grid grid-cols-2 gap-2 sm:flex-1">
                        <Input
                          label="Buka"
                          type="time"
                          aria-label={`Jam buka ${day.label}`}
                          value={entry.open}
                          onChange={(e) =>
                            handleDayTimeChange(day.key, 'open', e.target.value)
                          }
                          error={openError}
                          className="tabular-nums"
                          required
                        />
                        <Input
                          label="Tutup"
                          type="time"
                          aria-label={`Jam tutup ${day.label}`}
                          value={entry.close}
                          onChange={(e) =>
                            handleDayTimeChange(
                              day.key,
                              'close',
                              e.target.value
                            )
                          }
                          error={closeError}
                          className="tabular-nums"
                          required
                        />
                      </div>
                    ) : (
                      <div className="text-xs font-medium text-text-3 sm:flex-1 sm:text-right">
                        Libur / Tutup seharian
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          <div className="space-y-3 rounded-xl border border-border bg-surface p-3.5">
            <div className="flex items-center justify-between gap-3">
              <label
                htmlFor={closeSwitchId}
                className="text-sm font-medium text-text cursor-pointer"
              >
                Tutup
              </label>
              <Switch
                id={closeSwitchId}
                checked={isTempClosed}
                onChange={setIsTempClosed}
                aria-label="Tutup"
                disabled={isSubmitting}
              />
            </div>

            <Input
              label="Catatan Tutup"
              type="text"
              maxLength={120}
              value={tempCloseNote}
              onChange={(e) => {
                setTempCloseNote(e.target.value);
                if (errors.temp_close_note) {
                  setErrors((prev) => ({ ...prev, temp_close_note: '' }));
                }
              }}
              error={errors.temp_close_note}
              placeholder="Contoh: Sedang stok opname sampai pukul 14.00"
              suffix={
                <span className="text-[11px] font-medium tabular-nums text-text-3">
                  <Num value={tempCloseNote.length} />/
                  <Num value={120} />
                </span>
              }
            />
          </div>

          <div className="space-y-3 rounded-xl border border-border bg-surface p-3.5">
            <div className="flex items-center justify-between gap-3">
              <label
                htmlFor={deliverySwitchId}
                className="text-sm font-medium text-text cursor-pointer"
              >
                Melayani Pengiriman
              </label>
              <Switch
                id={deliverySwitchId}
                checked={deliveryEnabled}
                onChange={setDeliveryEnabled}
                aria-label="Melayani Pengiriman"
                disabled={isSubmitting}
              />
            </div>

            {deliveryEnabled && (
              <>
                <div className="grid grid-cols-1 gap-3 border-t border-border pt-3 md:grid-cols-2">
                  <Input
                    label="Tarif Ongkir Dasar (Rp)"
                    type="text"
                    inputMode="numeric"
                    value={deliveryFeeInput}
                    onChange={(e) => {
                      setDeliveryFeeInput(formatDigitsInput(e.target.value));
                      if (errors.delivery_fee) {
                        setErrors((prev) => ({ ...prev, delivery_fee: '' }));
                      }
                    }}
                    error={errors.delivery_fee}
                    placeholder="0"
                    className="tabular-nums text-right"
                  />

                  <Input
                    label="Minimal Gratis Ongkir (Rp)"
                    type="text"
                    inputMode="numeric"
                    value={freeDeliveryMinInput}
                    onChange={(e) => {
                      setFreeDeliveryMinInput(formatDigitsInput(e.target.value));
                      if (errors.free_delivery_min) {
                        setErrors((prev) => ({ ...prev, free_delivery_min: '' }));
                      }
                    }}
                    error={errors.free_delivery_min}
                    placeholder="0"
                    className="tabular-nums text-right"
                  />
                </div>

                <div>
                  <label
                    htmlFor={deliveryNoteId}
                    className="mb-1.5 block text-sm font-medium text-text"
                  >
                    Catatan Pengantaran
                  </label>
                  <textarea
                    id={deliveryNoteId}
                    rows={2}
                    value={deliveryNote}
                    onChange={(e) => setDeliveryNote(e.target.value)}
                    placeholder="Contoh: Gratis ongkir area desa min. belanja Rp 50.000"
                    className="w-full rounded-lg border border-border bg-surface px-3.5 py-2.5 text-sm text-text placeholder:text-text-3 outline-none transition focus:border-primary-700 focus:ring-1 focus:ring-primary-700"
                  />
                </div>
              </>
            )}
          </div>

          <div className="space-y-3 rounded-xl border border-border bg-surface p-3.5">
            <span className="block text-sm font-medium text-text">
              Pilihan Pembayaran
            </span>

            <div className="flex flex-wrap gap-2">
              {paymentMethods.map((method) => (
                <span
                  key={method}
                  className="inline-flex min-h-11 items-center gap-1 rounded-lg border border-border bg-surface-3 px-3 py-1.5 text-xs font-semibold text-text"
                >
                  <span>{method}</span>
                  {paymentMethods.length > 1 && (
                    <button
                      type="button"
                      onClick={() => handleRemovePaymentMethod(method)}
                      aria-label={`Hapus pembayaran ${method}`}
                      disabled={isSubmitting}
                      className="-my-2 -mr-1.5 inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg text-text-3 transition-colors hover:text-primary-700 focus-visible:ring-2 focus-visible:ring-primary-600 outline-none cursor-pointer"
                    >
                      <X className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  )}
                </span>
              ))}
            </div>

            <div className="flex items-start gap-2">
              <div className="min-w-0 flex-1">
                <Input
                  type="text"
                  aria-label="Tambah pilihan pembayaran"
                  maxLength={MAX_PAYMENT_METHOD_LENGTH}
                  value={newPaymentInput}
                  onChange={(e) => {
                    setNewPaymentInput(e.target.value);
                    if (errors.payment_methods) {
                      setErrors((prev) => ({ ...prev, payment_methods: '' }));
                    }
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddPaymentMethod();
                    }
                  }}
                  error={errors.payment_methods}
                  placeholder="Tambah metode (contoh: QRIS, Transfer Bank)"
                  disabled={isSubmitting || paymentMethods.length >= MAX_PAYMENT_METHODS}
                />
              </div>
              <Button
                type="button"
                variant="secondary"
                onClick={handleAddPaymentMethod}
                disabled={isSubmitting || paymentMethods.length >= MAX_PAYMENT_METHODS}
                className="shrink-0"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>Tambah</span>
              </Button>
            </div>
          </div>

          <div className="sticky bottom-14 z-20 -mx-4 border-t border-border bg-surface px-4 py-3 md:static md:mx-0 md:border-0 md:bg-transparent md:p-0">
            <Button
              type="submit"
              variant="primary"
              disabled={isSubmitting}
              className="w-full md:w-auto"
            >
              {isSubmitting ? 'Menyimpan...' : 'Simpan Pengaturan'}
            </Button>
          </div>
        </form>

        <div className="space-y-6 lg:sticky lg:top-20">
          <section className="space-y-3 rounded-xl border border-border bg-surface p-4">
            <h2 className="text-base font-bold text-text">
              Pratinjau Header Katalog
            </h2>
            <StoreHeader village={previewVillage} />
          </section>

          <section className="space-y-4 rounded-xl border border-border bg-surface p-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-bold text-text">Bagikan Katalog</h2>
              {village?.subdistrict_slug && village?.slug && (
                <a
                  href={`/${village.subdistrict_slug}/${village.slug}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-primary-700 hover:bg-primary-50"
                >
                  <span>Lihat Katalog</span>
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                </a>
              )}
            </div>

            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <input
                type="text"
                readOnly
                aria-label="URL Katalog"
                value={catalogUrl}
                className="min-h-11 w-full flex-1 rounded-lg border border-border bg-surface-3 px-3.5 py-2.5 text-xs font-medium text-text outline-none"
              />
              <Button
                type="button"
                variant="secondary"
                onClick={handleCopyUrl}
                className="shrink-0"
              >
                {copied ? (
                  <>
                    <Check
                      className="h-4 w-4 text-ok-700"
                      aria-hidden="true"
                    />
                    Tersalin
                  </>
                ) : (
                  <>
                    <Copy className="h-4 w-4" aria-hidden="true" />
                    Salin
                  </>
                )}
              </Button>
            </div>

            <div className="flex flex-col items-center gap-3 rounded-xl border border-border bg-surface-3 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex h-36 w-36 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-border bg-white p-2">
                {qrDataUrl ? (
                  <img
                    src={qrDataUrl}
                    alt={`QR Katalog ${previewVillage.business_name}`}
                    width="128"
                    height="128"
                    className="h-full w-full object-contain"
                  />
                ) : (
                  <Skeleton className="h-full w-full rounded-lg" />
                )}
              </div>

              <div className="flex w-full flex-col gap-2 sm:w-auto">
                <Button
                  type="button"
                  variant="primary"
                  onClick={handleDownloadQr}
                  disabled={!qrDataUrl}
                  className="w-full sm:w-auto"
                >
                  <Download className="h-4 w-4" aria-hidden="true" />
                  Unduh QR (PNG)
                </Button>
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}

export function AdminSettingsPage({
  initialVillage = null,
  initialQrDataUrl = '',
}) {
  const { activeVillageId, activeVillage, session, refreshProfile } = useAuth();
  const isDemo = Boolean(session?.is_demo);
  const actorUserId = session?.user?.id;

  const [fetchedVillage, setFetchedVillage] = useState(
    () => initialVillage ?? null
  );
  const [isLoading, setIsLoading] = useState(
    () => !initialVillage && !activeVillage && Boolean(activeVillageId)
  );
  const [loadError, setLoadError] = useState('');

  const resolvedVillage = useMemo(() => {
    if (fetchedVillage && fetchedVillage.id === activeVillageId) {
      return fetchedVillage;
    }
    if (initialVillage && initialVillage.id === activeVillageId) {
      return initialVillage;
    }
    if (activeVillage && activeVillage.id === activeVillageId) {
      return activeVillage;
    }
    return initialVillage || activeVillage || fetchedVillage || null;
  }, [fetchedVillage, initialVillage, activeVillage, activeVillageId]);

  const fetchVillage = useCallback(async () => {
    if (!activeVillageId) {
      setFetchedVillage(null);
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    setLoadError('');
    try {
      const data = await getAdminVillageSettings(activeVillageId, {
        isDemo,
        actorUserId,
      });
      setFetchedVillage(data);
    } catch (err) {
      setLoadError(err?.message || 'Gagal memuat pengaturan koperasi.');
    } finally {
      setIsLoading(false);
    }
  }, [activeVillageId, isDemo, actorUserId]);

  useEffect(() => {
    if (initialVillage !== null) return undefined;
    let active = true;

    Promise.resolve()
      .then(() => {
        if (!active) return null;
        if (!activeVillageId) {
          setFetchedVillage(null);
          setIsLoading(false);
          return null;
        }
        return getAdminVillageSettings(activeVillageId, {
          isDemo,
          actorUserId,
        });
      })
      .then((data) => {
        if (!active || !data) return;
        setFetchedVillage(data);
        setIsLoading(false);
      })
      .catch((err) => {
        if (!active) return;
        setLoadError(err?.message || 'Gagal memuat pengaturan koperasi.');
        setIsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [activeVillageId, isDemo, actorUserId, initialVillage]);

  const handleSaved = useCallback(
    async (updatedVillage) => {
      setFetchedVillage(updatedVillage);
      await refreshProfile?.();
    },
    [refreshProfile]
  );

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold text-text md:text-2xl">
        Pengaturan Koperasi
      </h1>

      {loadError && !resolvedVillage ? (
        <EmptyState
          message={loadError}
          actionLabel="Coba lagi"
          onAction={fetchVillage}
        />
      ) : isLoading && !resolvedVillage ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2" aria-busy="true">
          <Skeleton className="h-96 w-full rounded-xl" />
          <div className="space-y-6">
            <Skeleton className="h-36 w-full rounded-xl" />
            <Skeleton className="h-56 w-full rounded-xl" />
          </div>
        </div>
      ) : !resolvedVillage ? (
        <EmptyState message="Data koperasi tidak ditemukan." />
      ) : (
        <VillageSettingsEditor
          key={resolvedVillage.id}
          village={resolvedVillage}
          isDemo={isDemo}
          actorUserId={actorUserId}
          initialQrDataUrl={initialQrDataUrl}
          onSaved={handleSaved}
        />
      )}
    </div>
  );
}

export default AdminSettingsPage;

