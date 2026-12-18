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
  showRetailOnlyToggle = false,
  retailOnly = true,
  onRetailOnlyChange,
}) {
  const resolvedPackUnit =
    packUnitSelect === 'lainnya' ? customPackUnit.trim() : packUnitSelect.trim();
  const parsedQty = Number(String(packQty ?? '').trim());
  const hasValidPack =
    Boolean(resolvedPackUnit) &&
    Number.isFinite(parsedQty) &&
    Number.isInteger(parsedQty) &&
    parsedQty >= 2;
  const effectiveRetailOnly = showRetailOnlyToggle
    ? Boolean(lockedByLimit || retailOnly)
    : false;
  const showPackInputs = !lockedByLimit && (!showRetailOnlyToggle || !effectiveRetailOnly);
  const hasValidPreview = showPackInputs && hasValidPack;
  const cleanPrice = Number.isFinite(Number(basePrice))
    ? Math.max(0, Math.round(Number(basePrice)))
    : 0;

  return (
    <div className="space-y-3 rounded-lg border border-border bg-surface px-3.5 py-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-sm font-medium text-text">
          {showRetailOnlyToggle
            ? 'Satuan Kemasan / Karton'
            : 'Satuan Kemasan / Karton (Opsional)'}
        </span>
        {lockedByLimit && (
          <span className="text-xs font-medium text-warn-700">
            Produk subsidi hanya dijual eceran ({baseUnit || 'pcs'})
          </span>
        )}
      </div>

      {showRetailOnlyToggle && (
        <div className="space-y-1.5 border-t border-border pt-2.5">
          <div className="flex items-center justify-between gap-3">
            <span className="text-sm font-medium text-text">
              Hanya Jual Eceran
            </span>
            <button
              type="button"
              role="switch"
              aria-checked={effectiveRetailOnly}
              aria-label="Hanya Jual Eceran"
              disabled={lockedByLimit}
              onClick={() => {
                if (lockedByLimit) return;
                onRetailOnlyChange?.(!effectiveRetailOnly);
              }}
              className={`inline-flex min-h-11 min-w-11 shrink-0 items-center justify-end rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-700 ${
                lockedByLimit ? 'cursor-not-allowed opacity-50' : 'cursor-pointer'
              }`}
            >
              <span
                aria-hidden="true"
                className={`relative inline-flex h-6 w-11 items-center rounded-full border transition-colors ${
                  effectiveRetailOnly
                    ? 'border-primary-700 bg-primary-700'
                    : 'border-border bg-surface-3'
                }`}
              >
                <span
                  className={`pointer-events-none inline-block h-4 w-4 rounded-full bg-surface shadow-sm transition-transform ${
                    effectiveRetailOnly ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </span>
            </button>
          </div>
          {!lockedByLimit && effectiveRetailOnly && (
            <p className="text-xs text-text-2">
              Hanya jual eceran ({baseUnit || 'pcs'})
            </p>
          )}
        </div>
      )}

      {showPackInputs && (
        <div className={showRetailOnlyToggle ? 'space-y-3 border-t border-border pt-3' : 'space-y-3'}>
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
              {showRetailOnlyToggle ? (
                <>
                  Bisa jual {baseUnit || 'pcs'} &amp; {resolvedPackUnit} (
                  <Num value={parsedQty} /> {baseUnit || 'pcs'}):{' '}
                  <Money
                    value={cleanPrice * parsedQty}
                    className="font-semibold text-primary-700"
                  />{' '}
                  · Stok sama
                </>
              ) : (
                <>
                  Harga 1 {resolvedPackUnit} (<Num value={parsedQty} /> {baseUnit || 'pcs'}):{' '}
                  <Money
                    value={cleanPrice * parsedQty}
                    className="font-semibold text-primary-700"
                  />
                </>
              )}
            </p>
          )}
        </div>
      )}
    </div>
  );
}

export default PackUnitFields;
