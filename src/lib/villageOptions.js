export const DEFAULT_PAYMENT_METHODS = Object.freeze(['Cash']);
export const MAX_PAYMENT_METHODS = 10;
export const MAX_PAYMENT_METHOD_LENGTH = 40;

export function isDeliveryEnabled(village) {
  if (!village || typeof village !== 'object') return true;
  return village.delivery_enabled !== false;
}

export function normalizePaymentMethods(
  rawMethods,
  fallback = DEFAULT_PAYMENT_METHODS
) {
  let source = rawMethods;
  if (typeof source === 'string') {
    try {
      source = JSON.parse(source);
    } catch {
      source = source
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
    }
  }

  if (!Array.isArray(source)) {
    return [...fallback];
  }

  const seen = new Set();
  const out = [];
  for (const item of source) {
    const clean = String(item ?? '')
      .trim()
      .replace(/\s+/g, ' ');
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(clean.slice(0, MAX_PAYMENT_METHOD_LENGTH));
    if (out.length >= MAX_PAYMENT_METHODS) break;
  }

  return out.length > 0 ? out : [...fallback];
}

export function validatePaymentMethods(rawMethods) {
  if (!Array.isArray(rawMethods) || rawMethods.length === 0) {
    return {
      isValid: false,
      error: 'Minimal harus ada 1 pilihan pembayaran.',
    };
  }
  const normalized = normalizePaymentMethods(rawMethods, []);
  if (normalized.length === 0) {
    return {
      isValid: false,
      error: 'Minimal harus ada 1 pilihan pembayaran.',
    };
  }
  return { isValid: true, error: null, methods: normalized };
}

export function getVillagePaymentOptions(village) {
  const methods = normalizePaymentMethods(village?.payment_methods);
  return methods.map((method) => ({
    value: method,
    label: method,
  }));
}

export function resolveVillagePaymentMethod(rawMethod, village) {
  const methods = normalizePaymentMethods(village?.payment_methods);
  const trimmed = String(rawMethod ?? '').trim();
  if (trimmed) {
    const matched = methods.find(
      (m) => m.toLowerCase() === trimmed.toLowerCase()
    );
    if (matched) return matched;
  }
  return methods[0] || DEFAULT_PAYMENT_METHODS[0];
}
