import { Clock, RotateCcw, CheckCircle2, XCircle } from 'lucide-react';

export const STATUS_CONFIG = Object.freeze({
  pending: { label: 'Menunggu', badgeVariant: 'warn', icon: Clock },
  processing: { label: 'Diproses', badgeVariant: 'primary', icon: RotateCcw },
  completed: { label: 'Selesai', badgeVariant: 'ok', icon: CheckCircle2 },
  cancelled: { label: 'Dibatalkan', badgeVariant: 'mute', icon: XCircle },
});

export const STATUS_TABS = Object.freeze([
  { value: 'all', label: 'Semua' },
  { value: 'pending', label: 'Menunggu' },
  { value: 'processing', label: 'Diproses' },
  { value: 'completed', label: 'Selesai' },
  { value: 'cancelled', label: 'Dibatalkan' },
]);

export const CHANNEL_CONFIG = Object.freeze({
  catalog_wa: { label: 'Order WA', badgeVariant: 'mute' },
  kopdes: { label: 'Order Kopdes', badgeVariant: 'primary' },
  pos: { label: 'POS', badgeVariant: 'primary' },
});

export const CHANNEL_FILTER_OPTIONS = Object.freeze([
  { value: 'all', label: 'Semua Sumber' },
  { value: 'catalog_wa', label: 'Order WA' },
  { value: 'kopdes', label: 'Order Kopdes' },
]);

export function getOrderChannelConfig(channel) {
  const key = String(channel || '').trim().toLowerCase();
  return CHANNEL_CONFIG[key] || CHANNEL_CONFIG.catalog_wa;
}

export function computeOrderItemsCount(items = []) {
  if (!Array.isArray(items)) return 0;
  return items.reduce(
    (sum, it) => sum + Math.max(1, Math.round(Number(it?.qty) || 1)),
    0
  );
}

