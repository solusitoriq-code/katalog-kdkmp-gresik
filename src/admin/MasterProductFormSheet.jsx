import { useState, useId, useEffect, useMemo } from 'react';
import { Camera, Trash2, Package, ScanBarcode, ChevronDown } from 'lucide-react';
import { Badge, Button, Input, Money, Num, Select, Sheet } from '../components/ui';
import { ProductImage } from '../components/ProductImage';
import {
  PRODUCT_UNITS,
  getAdminProductUnits,
  uploadProductImage,
  deleteProductImage,
  createMasterProduct,
  updateMasterProduct,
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

const STANDARD_UNITS = PRODUCT_UNITS.filter((u) => u !== 'lainnya');

export function MasterProductFormSheet({
  open,
  onClose,
  initialMasterProduct = null,
  categories = [],
  units = null,
  isDemo = false,
  actorUserId,
  onSaved,
}) {
  const isEdit = Boolean(initialMasterProduct?.id);
  const descId = useId();
  const fileInputId = useId();
  const barcodeInputId = useId();

  const [availableUnits, setAvailableUnits] = useState(() => units || []);

  useEffect(() => {
    if (units && units.length > 0) {
      setAvailableUnits(units);
      return undefined;
    }
    let active = true;
    getAdminProductUnits({ isDemo, actorUserId })
      .then((data) => {
        if (active && data && data.length > 0) {
          setAvailableUnits(data);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [units, isDemo, actorUserId]);

  const unitNames = useMemo(
    () => resolveUnitNames(availableUnits, PRODUCT_UNITS),
    [availableUnits]
  );

  const initUnit = getInitialUnitState(
    initialMasterProduct?.unit,
    units && units.length > 0
      ? resolveUnitNames(units, PRODUCT_UNITS).filter((u) => u !== 'lainnya')
      : STANDARD_UNITS
  );

  const [name, setName] = useState(() => initialMasterProduct?.name ?? '');
  const [barcode, setBarcode] = useState(() => initialMasterProduct?.barcode ?? '');
  const [isBarcodeScannerOpen, setIsBarcodeScannerOpen] = useState(false);
  const [categoryId, setCategoryId] = useState(
    () => initialMasterProduct?.category_id ?? ''
  );
  const [priceInput, setPriceInput] = useState(() =>
    initialMasterProduct?.price !== undefined && initialMasterProduct?.price !== null
      ? formatDigitsInput(initialMasterProduct.price)
      : ''
  );
  const [originalPriceInput, setOriginalPriceInput] = useState(() =>
    initialMasterProduct?.original_price
      ? formatDigitsInput(initialMasterProduct.original_price)
      : ''
  );
  const [costPriceInput, setCostPriceInput] = useState(() =>
    initialMasterProduct?.cost_price !== undefined &&
    initialMasterProduct?.cost_price !== null
      ? formatDigitsInput(initialMasterProduct.cost_price)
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
    initialMasterProduct?.pack_unit,
    initialMasterProduct?.pack_qty,
    resolvePackUnitOptions(unitNames, initialMasterProduct?.unit || initUnit.unitSelect)
  );
  const [packUnitSelect, setPackUnitSelect] = useState(() => initPack.packUnitSelect);
  const [customPackUnit, setCustomPackUnit] = useState(() => initPack.customPackUnit);
  const [packQtyInput, setPackQtyInput] = useState(() => initPack.packQty);
  const [isActive, setIsActive] = useState(() =>
    initialMasterProduct?.is_active === undefined
      ? true
      : Boolean(initialMasterProduct.is_active)
  );
  const [description, setDescription] = useState(
    () => initialMasterProduct?.description ?? ''
  );
  const [imageUrl, setImageUrl] = useState(
    () => initialMasterProduct?.image_url ?? ''
  );
  const [sessionUploadedUrl, setSessionUploadedUrl] = useState(null);
  const [compressionMeta, setCompressionMeta] = useState(null);
  const [isUploading, setIsUploading] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [showAdvancedMobile, setShowAdvancedMobile] = useState(() =>
    Boolean(
      isEdit &&
        (initialMasterProduct?.barcode ||
          initialMasterProduct?.original_price ||
          Number(initialMasterProduct?.cost_price) > 0 ||
          initialMasterProduct?.pack_unit ||
          initialMasterProduct?.description)
    )
  );

  const categoryOptions = useMemo(
    () => [
      { value: '', label: 'Tanpa Kategori' },
      ...categories.map((cat) => ({
        value: cat.id,
        label: cat.name,
      })),
    ],
    [categories]
  );

  const unitOptions = useMemo(
    () => unitNames.map((u) => ({ value: u, label: u })),
    [unitNames]
  );

  const handleFileChange = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;

    setFormError('');
    setErrors((prev) => ({ ...prev, image_url: '' }));
    setIsUploading(true);

    try {
      const result = await uploadProductImage(
        {
          scope: 'master',
          file,
          previousImageUrl: sessionUploadedUrl,
        },
        { isDemo, actorUserId, isSuperAdmin: true }
      );

      setSessionUploadedUrl(result.publicUrl);
      setImageUrl(result.publicUrl);
      setCompressionMeta({
        width: result.width,
        height: result.height,
        compressedSizeKb: Math.max(1, Math.round(result.compressedSize / 1024)),
      });
    } catch (err) {
      setErrors((prev) => ({
        ...prev,
        image_url: err?.message || 'Gagal mengunggah foto produk master.',
      }));
    } finally {
      setIsUploading(false);
      if (event.target) {
        event.target.value = '';
      }
    }
  };

  const handleRemovePhoto = async () => {
    setErrors((prev) => ({ ...prev, image_url: '' }));
    if (sessionUploadedUrl) {
      const toDelete = sessionUploadedUrl;
      setSessionUploadedUrl(null);
      await deleteProductImage(toDelete, {
        scope: 'master',
        isDemo,
        actorUserId,
        isSuperAdmin: true,
      }).catch(() => {});
    }
    setCompressionMeta(null);
    setImageUrl('');
  };

  const handleCancel = async () => {
    if (sessionUploadedUrl) {
      await deleteProductImage(sessionUploadedUrl, {
        scope: 'master',
        isDemo,
        actorUserId,
        isSuperAdmin: true,
      }).catch(() => {});
    }
    onClose?.();
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setFormError('');

    const nextErrors = {};
    const cleanName = name.trim();
    if (!cleanName) {
      nextErrors.name = 'Nama produk wajib diisi.';
    } else if (cleanName.length > 150) {
      nextErrors.name = 'Nama produk maksimal 150 karakter.';
    }

    const parsedPrice = parseFormattedInt(priceInput);
    if (parsedPrice === null || parsedPrice < 0) {
      nextErrors.price = 'Harga jual wajib diisi.';
    }

    const parsedOrig = parseFormattedInt(originalPriceInput);
    if (
      parsedOrig !== null &&
      parsedPrice !== null &&
      parsedOrig <= parsedPrice
    ) {
      nextErrors.original_price =
        'Harga coret harus lebih besar dari harga jual.';
    }

    const parsedCostPrice =
      costPriceInput.trim() === '' ? 0 : parseFormattedInt(costPriceInput);
    if (parsedCostPrice === null || parsedCostPrice < 0) {
      nextErrors.cost_price = 'HPP tidak valid.';
    }

    const resolvedUnit =
      unitSelect === 'lainnya'
        ? customUnit.trim() || 'lainnya'
        : unitSelect.trim() || 'pcs';

    const packValidation = validatePackUnitFields({
      unit: resolvedUnit,
      packUnitSelect,
      customPackUnit,
      packQty: packQtyInput.replace(/\D/g, ''),
      purchaseLimitEnabled: false,
    });
    if (!packValidation.ok) {
      Object.assign(nextErrors, packValidation.errors);
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      if (
        nextErrors.original_price ||
        nextErrors.cost_price ||
        nextErrors.pack_unit ||
        nextErrors.pack_qty
      ) {
        setShowAdvancedMobile(true);
      }
      return;
    }

    setErrors({});
    setIsSubmitting(true);

    try {
      const payload = {
        name: cleanName,
        barcode: barcode.trim() || null,
        category_id: categoryId || null,
        price: parsedPrice,
        original_price: parsedOrig,
        cost_price: parsedCostPrice ?? 0,
        unit: resolvedUnit,
        pack_unit: packValidation.pack_unit,
        pack_qty: packValidation.pack_qty,
        description: description.trim() || null,
        image_url: imageUrl.trim() ? driveImageUrl(imageUrl.trim()) : null,
        is_active: isActive,
      };

      const saved = isEdit
        ? await updateMasterProduct(initialMasterProduct.id, payload, {
            isDemo,
            actorUserId,
            isSuperAdmin: true,
          })
        : await createMasterProduct(payload, {
            isDemo,
            actorUserId,
            isSuperAdmin: true,
          });

      setSessionUploadedUrl(null);
      onSaved?.(saved);
      onClose?.();
    } catch (err) {
      setFormError(err?.message || 'Gagal menyimpan master produk.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const previewUrl = imageUrl ? driveImageUrl(imageUrl) : '';
  const livePrice = parseFormattedInt(priceInput) ?? 0;
  const liveCost = parseFormattedInt(costPriceInput) ?? 0;
  const marginAmount = livePrice - liveCost;
  const marginPercent = computeMarginPercent(livePrice, liveCost, {
    decimals: 1,
  });
  const marginVariant =
    marginAmount > 0 ? 'ok' : marginAmount < 0 ? 'primary' : 'mute';

  return (
    <>
      <Sheet
        open={open}
        onClose={handleCancel}
        title={isEdit ? 'Ubah Master Produk' : 'Tambah Master Produk'}
        mobileFull
        dialogOnLg
        closeOnBackdrop={false}
        footer={
          <div className="flex w-full items-center gap-3 md:justify-end">
            <Button
              type="button"
              variant="secondary"
              onClick={handleCancel}
              disabled={isSubmitting || isUploading}
              className="min-h-11 shrink-0"
            >
              Batal
            </Button>
            <Button
              type="submit"
              form="admin-master-product-form"
              variant="primary"
              disabled={isSubmitting || isUploading}
              className="min-h-11 flex-1 md:flex-initial"
            >
              {isSubmitting ? 'Menyimpan...' : 'Simpan Master Produk'}
            </Button>
          </div>
        }
      >
        <form
          id="admin-master-product-form"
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

          <Input
            label="Nama Produk"
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              if (errors.name) setErrors((prev) => ({ ...prev, name: '' }));
            }}
            error={errors.name}
            placeholder="Contoh: Beras SPHP Bulog 5kg"
            required
          />

          <Select
            label="Kategori"
            value={categoryId}
            onChange={(e) => setCategoryId(e.target.value)}
            options={categoryOptions}
          />

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <Input
              label="Harga Jual (Rp)"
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
              required
            />

            <Select
              label="Satuan"
              value={unitSelect}
              onChange={(e) => setUnitSelect(e.target.value)}
              options={unitOptions}
              error={errors.unit}
            />
          </div>

          {unitSelect === 'lainnya' && (
            <Input
              label="Satuan Lainnya"
              value={customUnit}
              onChange={(e) => setCustomUnit(e.target.value)}
              placeholder="Contoh: bungkus, pouch, kotak"
            />
          )}

          <div className="flex min-h-11 items-center justify-between rounded-lg border border-border bg-surface px-3.5 py-2">
            <span className="text-sm font-medium text-text">Status Aktif</span>
            <button
              type="button"
              role="switch"
              aria-checked={isActive}
              aria-label="Status Aktif Master Produk"
              onClick={() => setIsActive((prev) => !prev)}
              className={`inline-flex min-h-11 min-w-20 items-center justify-center rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                isActive
                  ? 'border-ok-700 bg-ok-50 text-ok-700'
                  : 'border-border bg-surface-3 text-text-2'
              }`}
            >
              {isActive ? 'Aktif' : 'Nonaktif'}
            </button>
          </div>

          <div className="space-y-3 rounded-xl border border-border bg-surface p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm font-medium text-text">Foto Produk</span>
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
            </div>

            {previewUrl ? (
              <div className="flex items-center gap-3">
                <ProductImage
                  src={previewUrl}
                  alt={name || 'Pratinjau foto produk master'}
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

            {isGoogleDriveImageUrl(previewUrl) && (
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

          <button
            type="button"
            onClick={() => setShowAdvancedMobile((prev) => !prev)}
            aria-expanded={showAdvancedMobile}
            className="flex min-h-11 w-full items-center justify-between gap-2 rounded-xl border border-border bg-surface-3 px-3.5 py-2.5 text-left text-xs font-bold text-text md:hidden cursor-pointer"
          >
            <span>Opsi Lanjutan (Barcode, HPP, Kemasan, Deskripsi)</span>
            <ChevronDown
              className={`h-4 w-4 shrink-0 text-text-2 transition-transform ${
                showAdvancedMobile ? 'rotate-180' : ''
              }`}
              aria-hidden="true"
            />
          </button>

          <div className={`space-y-4 ${showAdvancedMobile ? 'block' : 'hidden md:block'}`}>
            <div className="space-y-1.5">
              <label
                htmlFor={barcodeInputId}
                className="text-xs font-semibold text-text"
              >
                Barcode / Kode Produk (Opsional)
              </label>
              <div className="flex items-center gap-2">
                <Input
                  id={barcodeInputId}
                  value={barcode}
                  onChange={(e) => setBarcode(e.target.value)}
                  placeholder="Contoh: 899000100001"
                  className="min-h-11 flex-1 font-mono tabular-nums text-base md:text-sm"
                  aria-label="Barcode / Kode Produk (Opsional)"
                  containerClassName="flex-1"
                />
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => setIsBarcodeScannerOpen(true)}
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
                label="Harga Coret / Diskon (Rp)"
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
              />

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
              />
            </div>

            <div className="flex min-h-11 items-center justify-between gap-2 rounded-lg border border-border bg-surface-3 px-3.5 py-2 text-sm">
              <span className="font-medium text-text-2">Margin Laba</span>
              <div className="flex items-center gap-2">
                <Money value={marginAmount} className="font-bold text-text" />
                <Badge variant={marginVariant}>
                  <Num value={marginPercent} suffix="%" />
                </Badge>
              </div>
            </div>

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
            />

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
                className="w-full rounded-lg border border-border bg-surface px-3.5 py-2.5 text-base md:text-sm text-text placeholder:text-text-3 outline-none transition focus:border-primary-700 focus:ring-1 focus:ring-primary-700"
              />
            </div>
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
        title="Pindai Barcode Master Produk"
      />
    </>
  );
}

export default MasterProductFormSheet;
