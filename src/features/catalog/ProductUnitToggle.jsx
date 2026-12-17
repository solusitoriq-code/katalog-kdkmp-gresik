import { Num } from '../../components/ui';

/**
 * Compact retail vs pack unit switcher for products with an active pack/carton option.
 */
export function ProductUnitToggle({
  baseUnit = 'pcs',
  packOption = null,
  selectedUnit = '',
  onChange,
  size = 'sm',
  className = '',
}) {
  if (!packOption) return null;

  const cleanBase = String(baseUnit || 'pcs').trim() || 'pcs';
  const activeKey = String(selectedUnit || cleanBase).trim().toLowerCase();
  const isPackActive = activeKey === String(packOption.unit || '').trim().toLowerCase();
  const btnHeight =
    size === 'md'
      ? 'min-h-11 px-3 text-sm md:min-h-10'
      : 'min-h-11 px-2 text-xs md:min-h-8 md:text-[11px]';

  return (
    <div
      role="group"
      aria-label="Pilih satuan pembelian"
      className={`grid grid-cols-2 gap-1.5 ${className}`}
    >
      <button
        type="button"
        aria-pressed={!isPackActive}
        onClick={(e) => {
          e.stopPropagation();
          onChange?.(cleanBase);
        }}
        className={`inline-flex items-center justify-center truncate rounded-lg border transition-colors ${btnHeight} ${
          !isPackActive
            ? 'border-primary-700 bg-primary-50 font-semibold text-primary-800'
            : 'border-border bg-surface text-text-2 hover:bg-surface-3'
        }`}
      >
        <span className="truncate">{cleanBase}</span>
      </button>
      <button
        type="button"
        aria-pressed={isPackActive}
        onClick={(e) => {
          e.stopPropagation();
          onChange?.(packOption.unit);
        }}
        className={`inline-flex items-center justify-center gap-1 truncate rounded-lg border transition-colors ${btnHeight} ${
          isPackActive
            ? 'border-primary-700 bg-primary-50 font-semibold text-primary-800'
            : 'border-border bg-surface text-text-2 hover:bg-surface-3'
        }`}
      >
        <span className="truncate">{packOption.unit}</span>
        <span className="shrink-0">
          ×<Num value={packOption.conversionFactor} />
        </span>
      </button>
    </div>
  );
}

export default ProductUnitToggle;
