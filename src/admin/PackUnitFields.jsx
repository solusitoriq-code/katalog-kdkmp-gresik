import { Input, Money, Num, Select } from '../components/ui';
import { formatDigitsInput } from '../lib/format';

/**
 * Shared pack/carton configuration fields for product and master product forms.
 */
export function PackUnitFields({
  baseUnit = 'pcs',
  basePrice = 0,
  packUnitSelect = '',
  onPackUnitSelectChange,
  customPackUnit = '',
  onCustomPackUnitChange,
  packQty = '',
  onPackQtyChange,
  packUnitOptions = [],
  errors = {},
  disabled = false,
  lockedByLimit = false,
}) {
  const resolvedPackUnit =
    packUnitSelect === 'lainnya' ? customPackUnit.trim() : packUnitSelect.trim();
  const parsedQty = Number(String(packQty ?? '').trim());
  const hasValidPreview =
    !lockedByLimit &&
    Boolean(resolvedPackUnit) &&
    Number.isFinite(parsedQty) &&
    Number.isInteger(parsedQty) &&
    parsedQty >= 2;
  const cleanPrice = Number.isFinite(Number(basePrice))
    ? Math.max(0, Math.round(Number(basePrice)))
    : 0;

  return (
    <div className="space-y-3 rounded-lg border border-border bg-surface px-3.5 py-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-sm font-medium text-text">
          Satuan Kemasan / Karton (Opsional)
        </span>
        {lockedByLimit && (
          <span className="text-xs font-medium text-warn-700">
            Produk subsidi hanya dijual eceran ({baseUnit || 'pcs'})
          </span>
        )}
      </div>

      {!lockedByLimit && (
        <>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <Select
              label="Satuan Kemasan"
              value={packUnitSelect}
              onChange={(e) => onPackUnitSelectChange?.(e.target.value)}
              options={packUnitOptions}
              error={errors.pack_unit}
              disabled={disabled}
            />

            <Input
              label="Isi per Kemasan"
              type="text"
              inputMode="numeric"
              value={packQty}
              onChange={(e) => onPackQtyChange?.(formatDigitsInput(e.target.value))}
              placeholder="Contoh: 24"
              error={errors.pack_qty}
              disabled={disabled || !packUnitSelect}
              className="tabular-nums text-right"
            />
          </div>

          {packUnitSelect === 'lainnya' && (
            <Input
              label="Nama Satuan Kemasan"
              value={customPackUnit}
              onChange={(e) => onCustomPackUnitChange?.(e.target.value)}
              placeholder="Contoh: karton, ctn, bal"
              error={errors.pack_unit}
              disabled={disabled}
            />
          )}

          {hasValidPreview && (
            <p className="text-xs text-text-2">
              Harga 1 {resolvedPackUnit} ({' '}
              <Num value={parsedQty} /> {baseUnit || 'pcs'}):{' '}
              <Money value={cleanPrice * parsedQty} className="font-semibold text-primary-700" />
            </p>
          )}
        </>
      )}
    </div>
  );
}

export default PackUnitFields;
