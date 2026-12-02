import { MapPin, MessageCircle } from 'lucide-react';
import { Badge, Money } from '../../components/ui';
import { CooperativeLogo } from '../../components/CooperativeLogo';
import { getStoreStatus } from '../../lib/storeHours';
import { buildWaUrl } from '../../lib/whatsapp';
import { formatVillageLocation } from '../../lib/recentVillages';

export function StoreHeader({ village, now }) {
  if (!village) return null;

  const locationLabel = formatVillageLocation(village);
  const storeStatus = getStoreStatus(
    village.opening_hour,
    village.closing_hour,
    now,
    {
      isTempClosed: village.is_temp_closed,
      tempCloseNote: village.temp_close_note,
    }
  );

  const deliveryFee = Number(village.delivery_fee ?? 0);
  const hasDeliveryFee = Number.isFinite(deliveryFee) && deliveryFee > 0;
  const freeDeliveryMin = Number(village.free_delivery_min ?? 0);
  const hasFreeDelivery = Number.isFinite(freeDeliveryMin) && freeDeliveryMin > 0;
  const deliveryNote = String(village.delivery_note ?? '').trim();
  const hasDeliveryMeta = hasDeliveryFee || hasFreeDelivery || Boolean(deliveryNote);

  const waHref = village.whatsapp_number
    ? buildWaUrl(
      village.whatsapp_number,
      `Halo ${village.business_name}, saya ingin bertanya mengenai produk di katalog.`
    )
    : '';
  const mapsHref = String(village.gmaps_url ?? '').trim();

  return (
    <header className="flex flex-col gap-3 rounded-xl border border-border bg-surface p-3.5 md:flex-row md:items-center md:justify-between md:gap-4 md:p-4">
      <div className="flex min-w-0 flex-1 flex-row items-start gap-3 md:items-center md:gap-4">
        <CooperativeLogo village={village} size="md" />

        <div className="min-w-0 flex-1 space-y-1">
          <h1 className="line-clamp-2 text-base font-bold leading-snug text-text md:text-xl">
            {village.business_name}
          </h1>

          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-text-2">
            {locationLabel && <span>{locationLabel}</span>}
            <Badge variant={storeStatus.isOpen ? 'ok' : 'mute'}>
              {storeStatus.label}
            </Badge>
          </div>

          {storeStatus.isTempClosed && storeStatus.tempCloseNote && (
            <p
              role="status"
              title={storeStatus.tempCloseNote}
              className="truncate rounded-md border border-warn-700/25 bg-warn-50 px-2.5 py-1 text-xs font-medium text-warn-700"
            >
              {storeStatus.tempCloseNote}
            </p>
          )}

          {hasDeliveryMeta && (
            <div className="flex min-w-0 flex-row flex-wrap items-baseline gap-x-2 gap-y-0.5 text-xs text-text-2">
              {hasDeliveryFee && (
                <span className="shrink-0">
                  Ongkir{' '}
                  <Money
                    value={deliveryFee}
                    className="font-semibold text-text"
                  />
                </span>
              )}
              {hasDeliveryFee && (hasFreeDelivery || deliveryNote) && (
                <span aria-hidden="true" className="text-text-3">
                  ·
                </span>
              )}
              {hasFreeDelivery && (
                <span className="shrink-0">
                  Gratis ongkir min.{' '}
                  <Money
                    value={freeDeliveryMin}
                    className="font-semibold text-text"
                  />
                </span>
              )}
              {hasFreeDelivery && deliveryNote && (
                <span aria-hidden="true" className="text-text-3">
                  ·
                </span>
              )}
              {deliveryNote && (
                <span
                  className="min-w-0 max-w-full truncate text-text-2"
                  title={deliveryNote}
                >
                  {deliveryNote}
                </span>
              )}
            </div>
          )}
        </div>
      </div>

      {(waHref || mapsHref) && (
        <div className="flex items-center gap-2 md:shrink-0">
          {waHref && (
            <a
              href={waHref}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-lg border border-border bg-surface px-3 py-2 text-xs font-medium text-text transition-colors hover:bg-surface-3 focus-visible:ring-2 focus-visible:ring-primary-600 outline-none md:flex-initial md:px-3.5 md:text-sm"
            >
              <MessageCircle
                className="h-4 w-4 shrink-0 text-ok-700"
                aria-hidden="true"
              />
              <span>WhatsApp</span>
            </a>
          )}
          {mapsHref && (
            <a
              href={mapsHref}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-lg border border-border bg-surface px-3 py-2 text-xs font-medium text-text transition-colors hover:bg-surface-3 focus-visible:ring-2 focus-visible:ring-primary-600 outline-none md:flex-initial md:px-3.5 md:text-sm"
            >
              <MapPin
                className="h-4 w-4 shrink-0 text-primary-700"
                aria-hidden="true"
              />
              <span>Maps</span>
            </a>
          )}
        </div>
      )}
    </header>
  );
}

export default StoreHeader;

