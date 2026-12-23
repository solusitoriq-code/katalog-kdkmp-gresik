import { useId } from 'react';
import { Input, Select } from '../components/ui';
import { formatDigitsInput } from '../lib/format';
import {
  PURCHASE_LIMIT_IDENTITY_OPTIONS,
  PURCHASE_LIMIT_PERIOD_OPTIONS,
} from '../lib/purchaseLimit';

/**
 * Shared purchase limit configuration fields for product creation/edit and master adoption.
 */
export function PurchaseLimitFields({
  enabled = false,
  onToggleEnabled,
  identity = 'ktp',
  onIdentityChange,
  maxQtyInput = '1',
  onMaxQtyChange,
  maxQtyError = '',
  period = 'daily',
  onPeriodChange,
  requireKk = false,
  onRequireKkChange,
  packWarningText = '',
}) {
  const requireKkId = useId();
  const isKkIdentity = identity === 'kk';
  const effectiveRequireKk = isKkIdentity ? true : Boolean(requireKk);

  return (
    <div className="space-y-3 rounded-lg border border-border bg-surface px-3.5 py-2.5">
      <div className="flex items-center justify-between gap-3">
        <span className="text-sm font-medium text-text">
          Batasi Pembelian per Pembeli
        </span>
        <button
          type="button"
          role="switch"
          aria-checked={enabled}
          aria-label="Batasi Pembelian per Pembeli"
          onClick={() => onToggleEnabled?.()}
          className={`inline-flex min-h-11 min-w-16 items-center justify-center rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
            enabled
              ? 'border-primary-700 bg-primary-700 text-white'
              : 'border-border bg-surface-3 text-text-2'
          }`}
        >
          {enabled ? 'Aktif' : 'Nonaktif'}
        </button>
      </div>

      {packWarningText ? (
        <p className="text-xs font-medium text-warn-700">{packWarningText}</p>
      ) : null}

      {enabled && (
        <div className="space-y-3 border-t border-border pt-3">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            <Select
              label="Basis Identitas"
              value={identity}
              onChange={(e) => onIdentityChange?.(e.target.value)}
              options={PURCHASE_LIMIT_IDENTITY_OPTIONS}
            />

            <Input
              label="Maksimal Jumlah"
              type="text"
              inputMode="numeric"
              value={maxQtyInput}
              onChange={(e) =>
                onMaxQtyChange?.(formatDigitsInput(e.target.value))
              }
              error={maxQtyError}
              placeholder="1"
              className="tabular-nums text-right"
            />

            <Select
              label="Periode Reset"
              value={period}
              onChange={(e) => onPeriodChange?.(e.target.value)}
              options={PURCHASE_LIMIT_PERIOD_OPTIONS}
            />
          </div>

          <label
            htmlFor={requireKkId}
            className={`flex min-h-11 items-center gap-2.5 rounded-lg border border-border bg-surface-3/40 px-3 py-2 text-sm font-medium text-text ${
              isKkIdentity
                ? 'cursor-not-allowed opacity-75'
                : 'cursor-pointer hover:bg-surface-3'
            }`}
          >
            <input
              id={requireKkId}
              type="checkbox"
              checked={effectiveRequireKk}
              disabled={isKkIdentity}
              onChange={(e) => onRequireKkChange?.(e.target.checked)}
              className="h-4 w-4 shrink-0 rounded border-border accent-primary-700 cursor-pointer disabled:cursor-not-allowed"
            />
            <span>Perlu KK</span>
          </label>
        </div>
      )}
    </div>
  );
}

export default PurchaseLimitFields;
