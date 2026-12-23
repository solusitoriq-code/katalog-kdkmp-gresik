import { Clock, RotateCcw, CheckCircle2, XCircle } from 'lucide-react';
import { getJakartaTodayDateString } from '../lib/inventory';

export const DEFAULT_ORDER_CUSTOMER_NAME = 'Pelanggan Umum';
export const DEFAULT_ADMIN_DELIVERY_METHOD = 'Ambil di Koperasi';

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

export function resolveOrderCustomerName(
  rawName,
  fallback = DEFAULT_ORDER_CUSTOMER_NAME
) {
  return String(rawName ?? '').trim() || fallback;
}

function isValidIsoCalendarDate(dateStr) {
  const match = String(dateStr || '').trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const check = new Date(Date.UTC(year, month - 1, day));
  return (
    check.getUTCFullYear() === year &&
    check.getUTCMonth() + 1 === month &&
    check.getUTCDate() === day
  );
}

function formatJakartaTimeHms(dateInput) {
  const dateObj = dateInput instanceof Date ? dateInput : new Date(dateInput);
  if (Number.isNaN(dateObj.getTime())) return '12:00:00';
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Jakarta',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(dateObj);
  const rawHour = parts.find((p) => p.type === 'hour')?.value || '12';
  const hour = rawHour === '24' ? '00' : rawHour.padStart(2, '0');
  const minute = (parts.find((p) => p.type === 'minute')?.value || '00').padStart(2, '0');
  const second = (parts.find((p) => p.type === 'second')?.value || '00').padStart(2, '0');
  return `${hour}:${minute}:${second}`;
}

export function getJakartaDateInputValue(value, fallbackNow = new Date()) {
  if (value !== null && value !== undefined && value !== '') {
    const d = value instanceof Date ? value : new Date(value);
    if (!Number.isNaN(d.getTime())) {
      return getJakartaTodayDateString(d);
    }
  }
  return getJakartaTodayDateString(fallbackNow);
}

export function buildOrderCreatedAtFromPurchaseDate(
  purchaseDateStr,
  existingCreatedAt = null,
  now = new Date()
) {
  const cleanDate = String(purchaseDateStr ?? '').trim();
  if (!cleanDate) return null;
  if (!isValidIsoCalendarDate(cleanDate)) {
    throw new Error('Tanggal pembelian tidak valid.');
  }

  if (existingCreatedAt) {
    const existingObj =
      existingCreatedAt instanceof Date ? existingCreatedAt : new Date(existingCreatedAt);
    if (!Number.isNaN(existingObj.getTime())) {
      const origJakartaDate = getJakartaTodayDateString(existingObj);
      if (cleanDate === origJakartaDate) {
        return null;
      }
      const hms = formatJakartaTimeHms(existingObj);
      return new Date(`${cleanDate}T${hms}+07:00`).toISOString();
    }
  }

  const todayJakarta = getJakartaTodayDateString(now);
  if (cleanDate === todayJakarta) {
    return null;
  }

  const hms = formatJakartaTimeHms(now);
  return new Date(`${cleanDate}T${hms}+07:00`).toISOString();
}

