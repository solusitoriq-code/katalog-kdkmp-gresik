import { computeDeliveryFee } from '../../lib/inventory';
import { isValidKk, isValidNik, sanitizeDigitId } from '../../lib/purchaseLimit';
import {
  DEFAULT_PAYMENT_METHODS,
  isDeliveryEnabled,
} from '../../lib/villageOptions';
import { calculateCartTotals } from '../cart/cartUtils';

export const BUYER_STORAGE_KEY = 'kdkmp:buyer';

export const DELIVERY_OPTIONS = [
  { value: 'Diantar', label: 'Diantar' },
  { value: 'Ambil di Koperasi', label: 'Ambil di Koperasi' },
];

export const PAYMENT_OPTIONS = [
  { value: 'Cash', label: 'Cash' },
];

function getStorage(customStorage) {
  if (customStorage) return customStorage;
  try {
    if (typeof globalThis !== 'undefined' && globalThis.localStorage) {
      return globalThis.localStorage;
    }
  } catch {
    // Ignore storage access errors
  }
  return null;
}

export function normalizeDeliveryOption(rawValue) {
  const lower = String(rawValue ?? '')
    .trim()
    .toLowerCase();

  if (
    lower === 'pickup' ||
    lower === 'ambil' ||
    lower.includes('ambil di koperasi') ||
    lower.includes('ambil sendiri')
  ) {
    return 'Ambil di Koperasi';
  }
  return 'Diantar';
}

export function normalizePaymentOption(rawValue, allowedMethods = null) {
  const trimmed = String(rawValue ?? '').trim();
  if (Array.isArray(allowedMethods) && allowedMethods.length > 0) {
    if (trimmed) {
      const matched = allowedMethods.find(
        (m) => String(m).trim().toLowerCase() === trimmed.toLowerCase()
      );
      if (matched) return String(matched).trim();
    }
    return String(allowedMethods[0]).trim() || DEFAULT_PAYMENT_METHODS[0];
  }

  return trimmed || DEFAULT_PAYMENT_METHODS[0];
}

export const DEFAULT_BUYER_PREFS = Object.freeze({
  name: '',
  address: '',
  deliveryMethod: 'Diantar',
  paymentMethod: DEFAULT_PAYMENT_METHODS[0],
});

export function sanitizeBuyerPrefs(buyer = {}) {
  return {
    name: String(buyer?.name ?? ''),
    address: String(buyer?.address ?? ''),
    deliveryMethod: normalizeDeliveryOption(
      buyer?.deliveryMethod ?? buyer?.delivery
    ),
    paymentMethod: normalizePaymentOption(
      buyer?.paymentMethod ?? buyer?.payment
    ),
  };
}

export function readBuyerFromStorage(customStorage) {
  const storage = getStorage(customStorage);
  if (!storage) return { ...DEFAULT_BUYER_PREFS };

  try {
    const raw = storage.getItem(BUYER_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_BUYER_PREFS };
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') {
      return { ...DEFAULT_BUYER_PREFS };
    }
    return sanitizeBuyerPrefs(parsed);
  } catch {
    return { ...DEFAULT_BUYER_PREFS };
  }
}

export function writeBuyerToStorage(buyer, customStorage) {
  const storage = getStorage(customStorage);
  const sanitized = sanitizeBuyerPrefs(buyer);
  if (!storage) return sanitized;

  try {
    storage.setItem(BUYER_STORAGE_KEY, JSON.stringify(sanitized));
  } catch {
    // Ignore storage quota errors
  }
  return sanitized;
}

export function validateCheckoutForm(
  buyer = {},
  { requireNik = false, requireKk = false, deliveryEnabled = true } = {}
) {
  const errors = {};
  const trimmedName = String(buyer?.name ?? '').trim();
  const deliveryMethod = deliveryEnabled
    ? normalizeDeliveryOption(buyer?.deliveryMethod ?? buyer?.delivery)
    : 'Ambil di Koperasi';
  const trimmedAddress = String(buyer?.address ?? '').trim();
  const cleanNik = sanitizeDigitId(buyer?.nik, 16);
  const cleanKk = sanitizeDigitId(buyer?.kkNumber ?? buyer?.kk, 16);

  if (!trimmedName) {
    errors.name = 'Nama penerima wajib diisi.';
  }

  if (deliveryMethod === 'Diantar' && !trimmedAddress) {
    errors.address = 'Alamat / patokan RT-RW wajib diisi.';
  }

  if (requireNik && !isValidNik(cleanNik)) {
    errors.nik = 'NIK wajib 16 digit angka.';
  }

  if (requireKk && !isValidKk(cleanKk)) {
    errors.kkNumber = 'No. KK wajib 16 digit angka.';
  }

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
  };
}

export function computeOrderPricing({
  items = [],
  itemsTotal,
  deliveryMethod = 'Diantar',
  deliveryFee,
  freeDeliveryMin,
  village = null,
} = {}) {
  const resolvedItemsTotal =
    itemsTotal !== undefined && itemsTotal !== null
      ? Math.max(0, Math.round(Number(itemsTotal) || 0))
      : calculateCartTotals(items).totalPrice;

  const deliveryEnabled = village ? isDeliveryEnabled(village) : true;
  const normalizedMethod = deliveryEnabled
    ? normalizeDeliveryOption(deliveryMethod)
    : 'Ambil di Koperasi';
  const fee = computeDeliveryFee({
    itemsTotal: resolvedItemsTotal,
    deliveryMethod: normalizedMethod,
    deliveryFee,
    freeDeliveryMin,
    village,
  });

  return {
    itemsTotal: resolvedItemsTotal,
    deliveryFee: fee,
    grandTotal: resolvedItemsTotal + fee,
    isFreeDelivery: fee === 0,
    isPickup: normalizedMethod === 'Ambil di Koperasi',
  };
}

function severWindowOpener(openedWin) {
  if (!openedWin) return;
  try {
    openedWin.opener = null;
  } catch {
    // Ignore cross-origin or read-only opener errors
  }
}

export function preOpenWhatsAppTab(win) {
  const targetWin =
    win || (typeof window !== 'undefined' ? window : undefined);
  if (!targetWin || typeof targetWin.open !== 'function') {
    return null;
  }

  try {
    // Omit 'noopener' so window.open returns the tab handle; opener is severed below.
    const opened = targetWin.open('', '_blank');
    if (opened && !opened.closed) {
      severWindowOpener(opened);
      return opened;
    }
  } catch {
    // Ignore popup errors; caller handles blocked fallback
  }

  return null;
}

export function openWhatsAppUrl(url, win, { targetWindow = null } = {}) {
  const targetUrl = String(url ?? '').trim();
  if (!targetUrl) return { method: 'none', url: '' };

  if (targetWindow && !targetWindow.closed) {
    severWindowOpener(targetWindow);
    try {
      if (targetWindow.location) {
        targetWindow.location.href = targetUrl;
        return { method: 'window.open', url: targetUrl };
      }
    } catch {
      // Fall through to fresh window.open attempt
    }
  }

  const targetWin =
    win || (typeof window !== 'undefined' ? window : undefined);
  if (!targetWin) return { method: 'none', url: targetUrl };

  try {
    if (typeof targetWin.open === 'function') {
      const opened = targetWin.open(targetUrl, '_blank');
      if (opened && !opened.closed) {
        severWindowOpener(opened);
        return { method: 'window.open', url: targetUrl };
      }
    }
  } catch {
    // Blocked by popup blocker; never navigate the current catalog tab
  }

  return { method: 'blocked', url: targetUrl };
}

export function applyCheckoutSuccess({
  result,
  clearCart,
  resetForm,
  onSubmitOrder,
  onWaBlocked,
  onClose,
  onBlockedFallback,
} = {}) {
  clearCart?.();
  resetForm?.();
  onSubmitOrder?.(result);

  if (result?.openResult?.method === 'blocked' && result?.url) {
    if (onWaBlocked) {
      onClose?.();
      onWaBlocked(result);
      return 'blocked-parent';
    }
    onBlockedFallback?.(result.url);
    return 'blocked-local';
  }

  onClose?.();
  return 'closed';
}

