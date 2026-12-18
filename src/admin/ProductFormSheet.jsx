import { useState, useId, useEffect, useMemo } from 'react';
import { Camera, Trash2, Star, Package, ScanBarcode } from 'lucide-react';
import { Badge, Button, Input, Money, Num, Select, Sheet } from '../components/ui';
import { ProductImage } from '../components/ProductImage';
import {
  PRODUCT_UNITS,
  PRODUCT_STOCK_OPTIONS,
  getAdminProductUnits,
  uploadProductImage,
  deleteProductImage,
  createAdminProduct,
  updateAdminProduct,
  adjustProductStock,
} from '../lib/api';
import { formatDigitsInput, parseFormattedInt } from '../lib/format';
import { driveImageUrl, isGoogleDriveImageUrl } from '../lib/image';
import { computeMarginPercent } from '../lib/inventory';
import { BarcodeScannerModal } from './BarcodeScannerModal';
import { PackUnitFields } from './PackUnitFields';
import {
  getInitialPackUnitState,
  getInitialUnitState,
  resolvePackUnitOptions,
  resolveUnitNames,
  validatePackUnitFields,
} from './adminProductUtils';
import {
  PURCHASE_LIMIT_IDENTITY_OPTIONS,
  PURCHASE_LIMIT_PERIOD_OPTIONS,
  normalizePurchaseLimitConfig,
} from '../lib/purchaseLimit';

const STANDARD_UNITS = PRODUCT_UNITS.filter((u) => u !== 'lainnya');

export function ProductFormSheet({
  open,
  onClose,
  initialProduct = null,
  categories = [],
  units = null,
  masterProducts = [],
  existingProducts = [],
  onPickMasterProduct = null,
  villageId,
  isDemo = false,
  actorUserId,
  onSaved,
}) {
  const isEdit = Boolean(initialProduct?.id);
  const isLockedMaster = Boolean(isEdit && initialProduct?.master_product_id);
  const hasMasterPack = Boolean(
    isLockedMaster &&
      initialProduct?.pack_unit &&
      String(initialProduct.pack_unit).trim() &&
      Number(initialProduct?.pack_qty) >= 2
  );
  const descId = useId();
  const fileInputId = useId();

  const [availableUnits, setAvailableUnits] = useState(() => units || []);

  useEffect(() => {
    if (units && units.length > 0) {
      setAvailableUnits(units);
      return;
    }
    let active = true;
    getAdminProductUnits({ isDemo, actorUserId })
      .then((data) => {
        if (active && data && data.length > 0) {
          setAvailableUnits(data);
        }
      })
      .catch(() => { });
    return () => {
      active = false;
    };
  }, [units, isDemo, actorUserId]);

  const unitNames = useMemo(
    () => resolveUnitNames(availableUnits, PRODUCT_UNITS),
    [availableUnits]
  );

  const initUnit = getInitialUnitState(
    initialProduct?.unit,
    units && units.length > 0
      ? resolveUnitNames(units, PRODUCT_UNITS).filter((u) => u !== 'lainnya')
      : STANDARD_UNITS
  );

  const [name, setName] = useState(() => initialProduct?.name ?? '');
  const [barcode, setBarcode] = useState(() => initialProduct?.barcode ?? '');
  const [isBarcodeScannerOpen, setIsBarcodeScannerOpen] = useState(false);
  const [categoryId, setCategoryId] = useState(
    () => initialProduct?.category_id ?? ''
  );
  const [priceInput, setPriceInput] = useState(() =>
    initialProduct?.price !== undefined && initialProduct?.price !== null
      ? formatDigitsInput(initialProduct.price)
      : ''
  );
  const [originalPriceInput, setOriginalPriceInput] = useState(() =>
    initialProduct?.original_price
      ? formatDigitsInput(initialProduct.original_price)
      : ''
  );
  const [costPriceInput, setCostPriceInput] = useState(() =>
    initialProduct?.cost_price !== undefined && initialProduct?.cost_price !== null
      ? formatDigitsInput(initialProduct.cost_price)
      : '0'
  );
  const [unitSelect, setUnitSelect] = useState(() => initUnit.unitSelect);
  const [customUnit, setCustomUnit] = useState(() => initUnit.customUnit);
  const resolvedBaseUnitPreview =
    unitSelect === 'lainnya' ? customUnit.trim() || 'pcs' : unitSelect.trim() || 'pcs';
  const packUnitOptions = useMemo(
    () => resolvePackUnitOptions(unitNames, resolvedBaseUnitPreview),
    [unitNames, resolvedBaseUnitPreview]
  );
  const initPack = getInitialPackUnitState(
    initialProduct?.pack_unit,
    initialProduct?.pack_qty,
    resolvePackUnitOptions(unitNames, initialProduct?.unit || initUnit.unitSelect)
  );
  const [packUnitSelect, setPackUnitSelect] = useState(() => initPack.packUnitSelect);
  const [customPackUnit, setCustomPackUnit] = useState(() => initPack.customPackUnit);
  const [packQtyInput, setPackQtyInput] = useState(() => initPack.packQty);
  const [retailOnly, setRetailOnly] = useState(() =>
    initialProduct?.retail_only === undefined
      ? true
      : Boolean(initialProduct.retail_only)
  );
  const [stockStatus, setStockStatus] = useState(
    () => initialProduct?.stock_status ?? 'ready'
  );
  const [trackStock, setTrackStock] = useState(() =>
    isEdit ? Boolean(initialProduct?.track_stock) : true
  );
  const [stockQtyInput, setStockQtyInput] = useState(() =>
    formatDigitsInput(initialProduct?.stock_qty ?? 0)
  );
  const [stockNote, setStockNote] = useState('');
  const [minStockInput, setMinStockInput] = useState(() =>
    formatDigitsInput(initialProduct?.min_stock ?? 0)
  );
  const [isFeatured, setIsFeatured] = useState(() =>
    Boolean(initialProduct?.is_featured)
  );
  const initialPurchaseLimit = normalizePurchaseLimitConfig(initialProduct);
  const [purchaseLimitEnabled, setPurchaseLimitEnabled] = useState(
    () => initialPurchaseLimit.enabled
  );
  const [purchaseLimitIdentity, setPurchaseLimitIdentity] = useState(
    () => initialPurchaseLimit.identity
  );
  const [purchaseLimitMaxQtyInput, setPurchaseLimitMaxQtyInput] = useState(() =>
    formatDigitsInput(initialPurchaseLimit.maxQty)
  );
  const [purchaseLimitPeriod, setPurchaseLimitPeriod] = useState(
    () => initialPurchaseLimit.period
  );
  const [description, setDescription] = useState(
    () => initialProduct?.description ?? ''
  );
  const [imageUrl, setImageUrl] = useState(
    () => initialProduct?.image_url ?? ''
  );
  const [sessionUploadedUrl, setSessionUploadedUrl] = useState(null);
  const [compressionMeta, setCompressionMeta] = useState(null);
  const [isUploading, setIsUploading] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');

  const categoryOptions = [
    { value: '', label: 'Tanpa Kategori' },
    ...categories.map((cat) => ({
      value: cat.id,
      label: cat.name,
    })),
  ];

  const unitOptions = useMemo(
    () => unitNames.map((u) => ({ value: u, label: u })),
    [unitNames]
  );

  const handleFileChange = async (event) => {
    if (isLockedMaster) return;
    const file = event.target.files?.[0];
    if (!file) return;

    setFormError('');
    setErrors((prev) => ({ ...prev, image_url: '' }));
    setIsUploading(true);

    try {
      const result = await uploadProductImage(
        {
          villageId,
          file,
          previousImageUrl: sessionUploadedUrl,
        },
        { isDemo, actorUserId }
      );

      setSessionUploadedUrl(result.publicUrl);
      setImageUrl(result.publicUrl);
      setCompressionMeta({
        width: result.width,
        height: result.height,
        originalSizeKb: Math.max(1, Math.round(result.originalSize / 1024)),
        compressedSizeKb: Math.max(1, Math.round(result.compressedSize / 1024)),
        compressedBytes: result.compressedSize,
      });
    } catch (err) {
      setErrors((prev) => ({
        ...prev,
        image_url: err?.message || 'Gagal mengunggah foto produk.',
      }));
    } finally {
      setIsUploading(false);
      if (event.target) {
        event.target.value = '';
      }
    }
  };

  const handleRemovePhoto = async () => {
    if (isLockedMaster) return;
    setErrors((prev) => ({ ...prev, image_url: '' }));
    if (sessionUploadedUrl) {
      const toDelete = sessionUploadedUrl;
      setSessionUploadedUrl(null);
      await deleteProductImage(toDelete, {
        villageId,
        isDemo,
        actorUserId,
      }).catch(() => { });
    }
    setCompressionMeta(null);
    setImageUrl('');
  };

  const handleCancel = async () => {
    if (sessionUploadedUrl) {
      await deleteProductImage(sessionUploadedUrl, {
        villageId,
        isDemo,
        actorUserId,
      }).catch(() => { });
    }
    onClose?.();
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setFormError('');

    const nextErrors = {};
    const cleanName = name.trim();
    const parsedPrice = parseFormattedInt(priceInput);
    const parsedOrig = parseFormattedInt(originalPriceInput);
    const parsedCostPrice =
      costPriceInput.trim() === '' ? 0 : parseFormattedInt(costPriceInput);

    if (!isLockedMaster) {
      if (!cleanName) {
        nextErrors.name = 'Nama produk wajib diisi.';
      } else if (cleanName.length > 150) {
        nextErrors.name = 'Nama produk maksimal 150 karakter.';
      }

      if (parsedPrice === null || parsedPrice < 0) {
        nextErrors.price = 'Harga wajib diisi.';
      }

      if (
        parsedOrig !== null &&
        parsedPrice !== null &&
        parsedOrig <= parsedPrice
      ) {
        nextErrors.original_price =
          'Harga coret harus lebih besar dari harga jual.';
      }

      if (parsedCostPrice === null || parsedCostPrice < 0) {
        nextErrors.cost_price = 'HPP tidak valid.';
      }
    }

    const parsedStockQty =
      stockQtyInput.trim() === '' ? 0 : parseFormattedInt(stockQtyInput);
    if (trackStock && (parsedStockQty === null || parsedStockQty < 0)) {
      nextErrors.stock_qty = 'Jumlah stok minimal 0.';
    }

    const parsedMinStock =
      minStockInput.trim() === '' ? 0 : parseFormattedInt(minStockInput);
    if (trackStock && (parsedMinStock === null || parsedMinStock < 0)) {
      nextErrors.min_stock = 'Stok minimum minimal 0.';
    }

    const parsedPurchaseLimitMaxQty = purchaseLimitEnabled
      ? parseFormattedInt(purchaseLimitMaxQtyInput)
      : 1;
    if (
      purchaseLimitEnabled &&
      (parsedPurchaseLimitMaxQty === null || parsedPurchaseLimitMaxQty < 1)
    ) {
      nextErrors.purchase_limit_max_qty = 'Maksimal pembelian minimal 1.';
    }

    const resolvedUnit =
      unitSelect === 'lainnya'
        ? customUnit.trim() || 'lainnya'
        : unitSelect.trim() || 'pcs';

    const packValidation = isLockedMaster
      ? { ok: true, errors: {}, pack_unit: null, pack_qty: null }
      : validatePackUnitFields({
          unit: resolvedUnit,
          packUnitSelect,
          customPackUnit,
          packQty: packQtyInput.replace(/\D/g, ''),
          purchaseLimitEnabled,
        });
    if (!packValidation.ok) {
      Object.assign(nextErrors, packValidation.errors);
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    setErrors({});
    setIsSubmitting(true);

    try {
      const purchaseLimitFields = {
        purchase_limit_enabled: purchaseLimitEnabled,
        purchase_limit_identity: purchaseLimitIdentity,
        purchase_limit_max_qty: purchaseLimitEnabled
          ? parsedPurchaseLimitMaxQty ?? 1
          : 1,
        purchase_limit_period: purchaseLimitPeriod,
      };
      const payload = isLockedMaster
        ? {
            stock_status: stockStatus,
            track_stock: trackStock,
            min_stock: parsedMinStock ?? 0,
            is_featured: isFeatured,
            retail_only: hasMasterPack
              ? purchaseLimitEnabled
                ? true
                : retailOnly
              : true,
            ...purchaseLimitFields,
          }
        : {
            village_id: villageId,
            name: cleanName,
            barcode: barcode.trim() || null,
            category_id: categoryId || null,
            price: parsedPrice,
            original_price: parsedOrig,
            cost_price: parsedCostPrice ?? 0,
            unit: resolvedUnit,
            pack_unit: packValidation.pack_unit,
            pack_qty: packValidation.pack_qty,
            retail_only: purchaseLimitEnabled || !packValidation.pack_unit,
            stock_status: stockStatus,
            track_stock: trackStock,
            min_stock: parsedMinStock ?? 0,
            is_featured: isFeatured,
            ...purchaseLimitFields,
            description: description.trim() || null,
            image_url: imageUrl.trim() ? driveImageUrl(imageUrl.trim()) : null,
          };

      let saved;
      if (isEdit) {
        saved = await updateAdminProduct(initialProduct.id, payload, {
          villageId,
          isDemo,
          actorUserId,
        });
        const initialStockQty = Number(initialProduct?.stock_qty ?? 0);
        const nextStockQty = parsedStockQty ?? 0;
        if (trackStock && nextStockQty !== initialStockQty) {
          const adj = await adjustProductStock(
            initialProduct.id,
            nextStockQty,
            stockNote.trim() || 'Koreksi stok via form produk',
            { villageId, isDemo, actorUserId }
          );
          if (adj?.product) {
            saved = { ...saved, ...adj.product };
          }
        }
      } else {
        saved = await createAdminProduct(
          {
            ...payload,
            stock_qty: parsedStockQty ?? 0,
          },
          {
            isDemo,
            actorUserId,
          }
        );
      }

      setSessionUploadedUrl(null);
      onSaved?.(saved);
      onClose?.();
    } catch (err) {
      setFormError(err?.message || 'Gagal menyimpan produk.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const matchedMasterSuggestion = useMemo(() => {
    if (
      isEdit ||
      !Array.isArray(masterProducts) ||
      masterProducts.length === 0 ||
      typeof onPickMasterProduct !== 'function'
    ) {
      return null;
    }
    const cleanBarcode = barcode.trim().toLowerCase();
    const cleanName = name.trim().toLowerCase();
    if (!cleanBarcode && !cleanName) return null;
    const adoptedIds = new Set(
      (existingProducts || []).map((p) => p?.master_product_id).filter(Boolean)
    );
    return (
      masterProducts.find((m) => {
        if (m.is_active === false || adoptedIds.has(m.id)) return false;
        if (cleanBarcode && m.barcode && m.barcode.trim().toLowerCase() === cleanBarcode) {
          return true;
        }
        if (cleanName && m.name && m.name.trim().toLowerCase() === cleanName) {
          return true;
        }
        return false;
      }) || null
    );
  }, [isEdit, masterProducts, existingProducts, barcode, name, onPickMasterProduct]);

  const previewUrl = imageUrl ? driveImageUrl(imageUrl) : '';

  return (
    <>
      <Sheet
        open={open}
        onClose={handleCancel}
        title={isEdit ? 'Ubah Produk' : 'Tambah Produk'}
        dialogOnLg
        footer={
          <div className="flex items-center justify-end gap-2">
            <Button
              type="button"
              variant="secondary"
              onClick={handleCancel}
              disabled={isSubmitting || isUploading}
            >
              Batal
            </Button>
            <Button
              type="submit"
              form="admin-product-form"
              variant="primary"
              disabled={isSubmitting || isUploading}
            >
              {isSubmitting ? 'Menyimpan...' : 'Simpan Produk'}
            </Button>
          </div>
        }
      >
        <form
          id="admin-product-form"
          onSubmit={handleSubmit}
          noValidate
          className="space-y-4"
        >
          {formError && (
            <div
              role="alert"
              className="rounded-lg border border-primary-700 bg-primary-50 px-3 py-2 text-xs font-medium text-primary-700"
            >
              {formError}
            </div>
          )}

          {isLockedMaster && (
            <div className="flex items-center justify-between gap-2 rounded-lg border border-border bg-surface-3 px-3 py-2 text-xs text-text-2">
              <span>
                Data produk master dikelola Super Admin. Anda dapat mengatur stok dan unggulan.
              </span>
              <Badge variant="mute">Master</Badge>
            </div>
          )}

          {matchedMasterSuggestion && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-primary-700 bg-primary-50 px-3 py-2 text-xs">
              <span className="font-medium text-primary-700">
                Produk &ldquo;{matchedMasterSuggestion.name}&rdquo; tersedia di Master Produk.
              </span>
              <Button
                type="button"
                variant="primary"
                size="sm"
                onClick={() => onPickMasterProduct(matchedMasterSuggestion)}
              >
                Gunakan Master
              </Button>
            </div>
          )}

          <Input
            label="Nama Produk"
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              if (errors.name) setErrors((prev) => ({ ...prev, name: '' }));
            }}
            error={errors.name}
            placeholder="Contoh: Beras Pandan Wangi 5kg"
            disabled={isLockedMaster}
            required
          />

          <Select
            label="Kategori"
            value={categoryId}
            onChange={(e) => setCategoryId(e.target.value)}
            options={categoryOptions}
            disabled={isLockedMaster}
          />

          <div className="space-y-1.5">
            <label
              htmlFor="product-form-barcode"
              className="text-xs font-semibold text-text"
            >
              Barcode / Kode Produk (Opsional)
            </label>
            <div className="flex items-center gap-2">
              <Input
                id="product-form-barcode"
                value={barcode}
                onChange={(e) => setBarcode(e.target.value)}
                placeholder="Contoh: 899100100001"
                className="min-h-11 flex-1 font-mono tabular-nums text-xs md:text-sm"
                aria-label="Barcode / Kode Produk (Opsional)"
                containerClassName="flex-1"
                disabled={isLockedMaster}
              />
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => setIsBarcodeScannerOpen(true)}
                disabled={isLockedMaster}
                className="min-h-11 shrink-0 px-3 font-semibold flex items-center gap-1.5"
                title="Pindai Barcode via Kamera"
                aria-label="Pindai barcode via kamera"
              >
                <ScanBarcode className="h-4 w-4 text-primary-700" aria-hidden="true" />
                <span>Scan Barcode</span>
              </Button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <Input
              label="Harga (Rp)"
              type="text"
              inputMode="numeric"
              value={priceInput}
              onChange={(e) => {
                setPriceInput(formatDigitsInput(e.target.value));
                if (errors.price) setErrors((prev) => ({ ...prev, price: '' }));
              }}
              error={errors.price}
              placeholder="0"
              className="tabular-nums text-right"
              disabled={isLockedMaster}
              required
            />

            <Input
              label="Harga Coret (Rp)"
              type="text"
              inputMode="numeric"
              value={originalPriceInput}
              onChange={(e) => {
                setOriginalPriceInput(formatDigitsInput(e.target.value));
                if (errors.original_price) {
                  setErrors((prev) => ({ ...prev, original_price: '' }));
                }
              }}
              error={errors.original_price}
              placeholder="Opsional"
              className="tabular-nums text-right"
              disabled={isLockedMaster}
            />
          </div>

          {(() => {
            const livePrice = parseFormattedInt(priceInput) ?? 0;
            const liveCost = parseFormattedInt(costPriceInput) ?? 0;
            const marginAmount = livePrice - liveCost;
            const marginPercent = computeMarginPercent(livePrice, liveCost, {
              decimals: 1,
            });
            const marginVariant =
              marginAmount > 0 ? 'ok' : marginAmount < 0 ? 'primary' : 'mute';

            return (
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2 md:items-end">
                <Input
                  label="Harga Beli / HPP (Rp)"
                  type="text"
                  inputMode="numeric"
                  value={costPriceInput}
                  onChange={(e) => {
                    setCostPriceInput(formatDigitsInput(e.target.value));
                    if (errors.cost_price) {
                      setErrors((prev) => ({ ...prev, cost_price: '' }));
                    }
                  }}
                  error={errors.cost_price}
                  placeholder="0"
                  className="tabular-nums text-right"
                  disabled={isLockedMaster}
                />

                <div className="flex min-h-11 items-center justify-between gap-2 rounded-lg border border-border bg-surface-3 px-3.5 py-2 text-sm">
                  <span className="font-medium text-text-2">Margin Laba</span>
                  <div className="flex items-center gap-2">
                    <Money value={marginAmount} className="font-bold text-text" />
                    <Badge variant={marginVariant}>
                      <Num value={marginPercent} suffix="%" />
                    </Badge>
                  </div>
                </div>
              </div>
            );
          })()}

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <Select
              label="Satuan"
              value={unitSelect}
              onChange={(e) => setUnitSelect(e.target.value)}
              options={unitOptions}
              error={errors.unit}
              disabled={isLockedMaster}
            />

            <Select
              label="Stok"
              value={stockStatus}
              onChange={(e) => setStockStatus(e.target.value)}
              options={PRODUCT_STOCK_OPTIONS}
            />
          </div>

          {unitSelect === 'lainnya' && (
            <Input
              label="Satuan Lainnya"
              value={customUnit}
              onChange={(e) => setCustomUnit(e.target.value)}
              placeholder="Contoh: bungkus, pouch, kotak"
              disabled={isLockedMaster}
            />
          )}

          {(!isLockedMaster || hasMasterPack) && (
            <PackUnitFields
              baseUnit={resolvedBaseUnitPreview}
              basePrice={parseFormattedInt(priceInput) ?? 0}
              packUnitSelect={packUnitSelect}
              onPackUnitSelectChange={(val) => {
                setPackUnitSelect(val);
                if (!val) setPackQtyInput('');
                setErrors((prev) => ({ ...prev, pack_unit: '', pack_qty: '' }));
              }}
              customPackUnit={customPackUnit}
              onCustomPackUnitChange={(val) => {
                setCustomPackUnit(val);
                setErrors((prev) => ({ ...prev, pack_unit: '' }));
              }}
              packQty={packQtyInput}
              onPackQtyChange={(val) => {
                setPackQtyInput(val);
                setErrors((prev) => ({ ...prev, pack_qty: '' }));
              }}
              packUnitOptions={packUnitOptions}
              errors={errors}
              disabled={isLockedMaster}
              lockedByLimit={purchaseLimitEnabled}
              showRetailOnlyToggle={hasMasterPack}
              retailOnly={hasMasterPack ? (purchaseLimitEnabled || retailOnly) : true}
              onRetailOnlyChange={(nextVal) => setRetailOnly(Boolean(nextVal))}
            />
          )}

          <div className="space-y-3 rounded-lg border border-border bg-surface px-3.5 py-2.5">
            <div className="flex items-center justify-between gap-3">
              <span className="text-sm font-semibold text-text">
                Pantau Jumlah Stok
              </span>
              <button
                type="button"
                role="switch"
                aria-checked={trackStock}
                aria-label="Pantau Jumlah Stok"
                onClick={() => setTrackStock((prev) => !prev)}
                className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border transition-colors ${trackStock
                  ? 'border-ok-700 bg-ok-700'
                  : 'border-border bg-surface-3'
                  }`}
              >
                <span
                  className={`inline-block h-4 w-4 rounded-full bg-surface shadow-sm transition-transform ${trackStock ? 'translate-x-6' : 'translate-x-1'
                    }`}
                />
              </button>
            </div>

            {trackStock && (
              <div className="space-y-3 border-t border-border pt-3">
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  <Input
                    label="Jumlah Stok"
                    type="text"
                    inputMode="numeric"
                    value={stockQtyInput}
                    onChange={(e) => {
                      const formatted = formatDigitsInput(e.target.value);
                      setStockQtyInput(formatted);
                      if (errors.stock_qty) {
                        setErrors((prev) => ({ ...prev, stock_qty: '' }));
                      }
                      const parsed = parseFormattedInt(formatted) ?? 0;
                      if (stockStatus !== 'pre-order') {
                        setStockStatus(parsed > 0 ? 'ready' : 'habis');
                      }
                    }}
                    error={errors.stock_qty}
                    placeholder="0"
                    className="tabular-nums text-right"
                  />

                  <Input
                    label="Stok Minimum"
                    type="text"
                    inputMode="numeric"
                    value={minStockInput}
                    onChange={(e) => {
                      setMinStockInput(formatDigitsInput(e.target.value));
                      if (errors.min_stock) {
                        setErrors((prev) => ({ ...prev, min_stock: '' }));
                      }
                    }}
                    error={errors.min_stock}
                    placeholder="0"
                    className="tabular-nums text-right"
                  />
                </div>

                {isEdit &&
                  (parseFormattedInt(stockQtyInput) ?? 0) !==
                    Number(initialProduct?.stock_qty ?? 0) && (
                    <div className="space-y-2 border-t border-border pt-3">
                      <Input
                        label="Catatan Perubahan Stok"
                        type="text"
                        value={stockNote}
                        onChange={(e) => setStockNote(e.target.value)}
                        maxLength={120}
                        placeholder="Contoh: Penjualan di tempat / POS asli, koreksi hitung"
                      />
                      <div className="flex flex-wrap gap-2">
                        {[
                          'Penjualan di tempat / POS asli',
                          'Koreksi hitung fisik',
                        ].map((preset) => (
                          <button
                            key={preset}
                            type="button"
                            onClick={() => setStockNote(preset)}
                            className="inline-flex min-h-11 items-center rounded-lg border border-border bg-surface-3 px-3 text-xs font-medium text-text-2 transition hover:border-primary-700 hover:bg-primary-50 hover:text-primary-700 cursor-pointer"
                          >
                            {preset}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
              </div>
            )}
          </div>

          <div className="space-y-3 rounded-lg border border-border bg-surface px-3.5 py-2.5">
            <div className="flex items-center justify-between gap-3">
              <span className="text-sm font-medium text-text">
                Batasi Pembelian per Pembeli
              </span>
              <button
                type="button"
                role="switch"
                aria-checked={purchaseLimitEnabled}
                aria-label="Batasi Pembelian per Pembeli"
                onClick={() => {
                  setPurchaseLimitEnabled((prev) => {
                    const next = !prev;
                    if (next) {
                      if (isLockedMaster) {
                        setRetailOnly(true);
                      } else {
                        setPackUnitSelect('');
                        setCustomPackUnit('');
                        setPackQtyInput('');
                        setErrors((e) => ({ ...e, pack_unit: '', pack_qty: '' }));
                      }
                    }
                    return next;
                  });
                }}
                className={`inline-flex min-h-11 min-w-16 items-center justify-center rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${purchaseLimitEnabled
                  ? 'border-primary-700 bg-primary-700 text-white'
                  : 'border-border bg-surface-3 text-text-2'
                  }`}
              >
                {purchaseLimitEnabled ? 'Aktif' : 'Nonaktif'}
              </button>
            </div>

            {purchaseLimitEnabled && (
              <div className="grid grid-cols-1 gap-3 border-t border-border pt-3 md:grid-cols-3">
                <Select
                  label="Basis Identitas"
                  value={purchaseLimitIdentity}
                  onChange={(e) => setPurchaseLimitIdentity(e.target.value)}
                  options={PURCHASE_LIMIT_IDENTITY_OPTIONS}
                />

                <Input
                  label="Maksimal Jumlah"
                  type="text"
                  inputMode="numeric"
                  value={purchaseLimitMaxQtyInput}
                  onChange={(e) => {
                    setPurchaseLimitMaxQtyInput(formatDigitsInput(e.target.value));
                    if (errors.purchase_limit_max_qty) {
                      setErrors((prev) => ({
                        ...prev,
                        purchase_limit_max_qty: '',
                      }));
                    }
                  }}
                  error={errors.purchase_limit_max_qty}
                  placeholder="1"
                  className="tabular-nums text-right"
                />

                <Select
                  label="Periode Reset"
                  value={purchaseLimitPeriod}
                  onChange={(e) => setPurchaseLimitPeriod(e.target.value)}
                  options={PURCHASE_LIMIT_PERIOD_OPTIONS}
                />
              </div>
            )}
          </div>

          <div className="flex items-center justify-between rounded-lg border border-border bg-surface px-3.5 py-2.5">
            <span className="inline-flex items-center gap-2 text-sm font-medium text-text">
              <Star className="h-4 w-4 text-primary-700" aria-hidden="true" />
              Produk Unggulan
            </span>
            <button
              type="button"
              role="switch"
              aria-checked={isFeatured}
              aria-label="Produk Unggulan"
              onClick={() => setIsFeatured((prev) => !prev)}
              className={`inline-flex min-h-11 min-w-16 items-center justify-center rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${isFeatured
                ? 'border-primary-700 bg-primary-700 text-white'
                : 'border-border bg-surface-3 text-text-2'
                }`}
            >
              {isFeatured ? 'Aktif' : 'Nonaktif'}
            </button>
          </div>

          <div>
            <label
              htmlFor={descId}
              className="mb-1.5 block text-sm font-medium text-text"
            >
              Deskripsi
            </label>
            <textarea
              id={descId}
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Deskripsi singkat produk"
              disabled={isLockedMaster}
              className="w-full rounded-lg border border-border bg-surface px-3.5 py-2.5 text-sm text-text placeholder:text-text-3 outline-none transition focus:border-primary-700 focus:ring-1 focus:ring-primary-700 disabled:cursor-not-allowed disabled:bg-surface-3 disabled:text-text-3"
            />
          </div>

          <div className="space-y-3 rounded-xl border border-border bg-surface p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm font-medium text-text">Foto Produk</span>
              {!isLockedMaster && (
                <div className="flex items-center gap-2">
                  <label
                    htmlFor={fileInputId}
                    className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-border bg-surface px-3 py-2 text-xs font-medium text-text transition-colors hover:bg-surface-3 cursor-pointer"
                  >
                    <Camera className="h-4 w-4 text-primary-700" aria-hidden="true" />
                    {isUploading ? 'Mengompres...' : 'Ambil / Pilih Foto'}
                  </label>
                  <input
                    id={fileInputId}
                    type="file"
                    accept="image/*"
                    capture="environment"
                    onChange={handleFileChange}
                    disabled={isUploading || isSubmitting}
                    className="sr-only"
                  />
                  {previewUrl && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={handleRemovePhoto}
                      aria-label="Hapus Foto"
                    >
                      <Trash2 className="h-4 w-4 text-primary-700" aria-hidden="true" />
                      Hapus Foto
                    </Button>
                  )}
                </div>
              )}
            </div>

            {previewUrl ? (
              <div className="flex items-center gap-3">
                <ProductImage
                  src={previewUrl}
                  alt={name || 'Pratinjau foto produk'}
                  width="120"
                  height="90"
                  loading="eager"
                  className="aspect-[4/3] h-20 w-28 shrink-0 rounded-lg border border-border bg-surface object-contain"
                  fallbackClassName="flex aspect-[4/3] h-20 w-28 shrink-0 items-center justify-center rounded-lg border border-border bg-surface-3 text-text-3"
                  iconClassName="h-5 w-5"
                />
                {compressionMeta && (
                  <div className="text-xs text-text-2">
                    <div>
                      WebP · <Num value={compressionMeta.width} />×
                      <Num value={compressionMeta.height} /> px
                    </div>
                    <div>
                      Ukuran: <Num value={compressionMeta.compressedSizeKb} /> KB
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="flex h-20 items-center justify-center gap-2 rounded-lg border border-dashed border-border bg-surface-3 text-xs text-text-3">
                <Package className="h-4 w-4" aria-hidden="true" />
                <span>Belum ada foto</span>
              </div>
            )}

            {isGoogleDriveImageUrl(previewUrl) && !isLockedMaster && (
              <p className="text-xs font-medium text-warn-700">
                Foto masih memakai link Google Drive. Unggah ulang foto agar selalu tampil.
              </p>
            )}

            {errors.image_url && (
              <p role="alert" className="text-xs font-medium text-primary-700">
                {errors.image_url}
              </p>
            )}
          </div>
        </form>
      </Sheet>
      <BarcodeScannerModal
        open={isBarcodeScannerOpen}
        onClose={() => setIsBarcodeScannerOpen(false)}
        onScan={(scannedCode) => {
          setBarcode(scannedCode);
        }}
        mode="raw"
        title="Pindai Barcode Produk"
      />
    </>
  );
}

export default ProductFormSheet;

