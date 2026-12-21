import {
  buildVillageCatalogUrl,
  formatDisplayWhatsapp,
  generateCatalogQrDataUrl,
} from './catalogShare';
import {
  DEFAULT_COOPERATIVE_LOGO_SRC,
  drawCompactCooperativeLogoToCanvas,
  formatCooperativeLogoLabel,
} from './cooperativeLogo';
import { calcDiscountPercent, formatRupiah } from './format';
import { resolveProductImageSources } from './image';
import { formatPurchaseLimitLabel } from './purchaseLimit';
import { formatOperatingScheduleSummary } from './storeHours';

export const MAX_PROMO_PRODUCTS = 12;
export const MAX_CARD_PROMO_PRODUCTS = 6;

export const POSTER_MODES = [
  { id: 'promo', label: 'Poster Promo' },
  { id: 'catalog', label: 'Katalog Produk' },
];

export const CATALOG_MAX_PRODUCTS_PER_PAGE = {
  square: 10,
  feed: 12,
  story: 18,
};

export const CATALOG_ORDER_PRESETS = [
  { id: 'default', label: 'Urutan Bawaan' },
  { id: 'featured-first', label: 'Unggulan Dulu' },
  { id: 'discount-desc', label: 'Diskon Terbesar' },
  { id: 'ready-first', label: 'Stok Tersedia Dulu' },
  { id: 'price-asc', label: 'Harga Termurah' },
  { id: 'price-desc', label: 'Harga Termahal' },
  { id: 'name-asc', label: 'Nama A–Z' },
];

export const PROMO_LAYOUT_MODES = [
  {
    id: 'brochure',
    label: 'Brosur (s.d. 12)',
    maxProducts: MAX_PROMO_PRODUCTS,
  },
  {
    id: 'cards',
    label: 'Kartu Besar (s.d. 6)',
    maxProducts: MAX_CARD_PROMO_PRODUCTS,
  },
];

export const PROMO_FORMATS = [
  { id: 'feed', label: 'Feed IG 4:5', width: 1080, height: 1350 },
  { id: 'square', label: 'Persegi 1:1', width: 1080, height: 1080 },
  { id: 'story', label: 'Story / WA 9:16', width: 1080, height: 1920 },
];

export const PROMO_STYLES = [
  { id: 'red-spotlight', label: 'Sorotan Merah' },
  { id: 'white-editorial', label: 'Katalog Bersih' },
  { id: 'price-burst', label: 'Kupon Hemat' },
  { id: 'red-banner', label: 'Pita Merah' },
  { id: 'festive-gold', label: 'Promo Meriah' },
];

export const PROMO_BADGE_PRESETS = [
  'PROMO SPESIAL',
  'SOFT OPENING',
  'HARGA HEMAT',
  'PRODUK UNGGULAN',
  'TEBUS MURAH',
  'STOK TERBATAS',
  'KATALOG PRODUK',
  'DAFTAR HARGA',
];

const FONT_STACK =
  '"Plus Jakarta Sans", ui-sans-serif, system-ui, -apple-system, sans-serif';

export const PROMO_EXTRA_GOOGLE_FONTS_URL =
  'https://fonts.googleapis.com/css2?family=Anton&family=Fredoka:wght@700&family=Playfair+Display:wght@800&display=swap';

export const PROMO_HEADLINE_FONTS = [
  {
    id: 'standard',
    label: 'Standar KDKMP',
    fontName: 'Plus Jakarta Sans',
    hint: 'Biasa · Rapi & resmi',
    fontFamily: FONT_STACK,
    fontWeight: 800,
    googleSpec: '',
    scaleFactor: 1,
  },
  {
    id: 'impact',
    label: 'Tebal Promo',
    fontName: 'Anton',
    hint: 'Mencolok · Padat khas brosur',
    fontFamily:
      '"Anton", Impact, "Arial Narrow", ui-sans-serif, system-ui, sans-serif',
    fontWeight: 400,
    googleSpec: 'Anton',
    scaleFactor: 1.08,
  },
  {
    id: 'pop',
    label: 'Bulat Pop',
    fontName: 'Fredoka',
    hint: 'Mencolok · Bulat ramah',
    fontFamily:
      '"Fredoka", "Plus Jakarta Sans", ui-rounded, system-ui, sans-serif',
    fontWeight: 700,
    googleSpec: 'Fredoka:wght@700',
    scaleFactor: 1,
  },
  {
    id: 'classic',
    label: 'Klasik Elegan',
    fontName: 'Playfair Display',
    hint: 'Sorotan · Klasik berkelas',
    fontFamily: '"Playfair Display", Georgia, Cambria, ui-serif, serif',
    fontWeight: 800,
    googleSpec: 'Playfair+Display:wght@800',
    scaleFactor: 0.98,
  },
];

export function getPromoHeadlineFontSpec(fontId = 'standard') {
  return (
    PROMO_HEADLINE_FONTS.find((item) => item.id === fontId) ||
    PROMO_HEADLINE_FONTS[0]
  );
}

/**
 * Injects Google Fonts stylesheet for display poster fonts (admin-only, zero impact on public pages)
 * and awaits Web Font loading briefly so dropdown previews and Canvas 2D render true glyphs.
 */
export async function ensurePromoHeadlineFontsLoaded(fontId = '') {
  if (typeof document === 'undefined') return;

  if (
    document.head &&
    typeof document.createElement === 'function' &&
    !document.querySelector?.('link[data-kdkmp-promo-fonts]')
  ) {
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = PROMO_EXTRA_GOOGLE_FONTS_URL;
    link.setAttribute('data-kdkmp-promo-fonts', 'true');
    document.head.appendChild(link);
  }

  if (typeof document.fonts?.load === 'function') {
    const targets = fontId
      ? [getPromoHeadlineFontSpec(fontId)].filter((spec) => spec.googleSpec)
      : PROMO_HEADLINE_FONTS.filter((spec) => spec.googleSpec);

    if (targets.length > 0) {
      await Promise.race([
        Promise.all(
          targets.map((spec) =>
            document.fonts
              .load(`${spec.fontWeight} 48px "${spec.fontName}"`)
              .catch(() => {})
          )
        ),
        new Promise((resolve) => setTimeout(resolve, 1200)),
      ]);
    }
  }
}

export function getPosterModeSpec(posterMode = 'promo') {
  return (
    POSTER_MODES.find((item) => item.id === posterMode) || POSTER_MODES[0]
  );
}

export function getCatalogMaxProductsPerPage(formatId = 'feed') {
  return (
    CATALOG_MAX_PRODUCTS_PER_PAGE[formatId] ||
    CATALOG_MAX_PRODUCTS_PER_PAGE.feed
  );
}

/**
 * Splits catalog products across balanced poster pages so no trailing page
 * ends up nearly empty while honoring each format's per-page capacity.
 */
export function paginateCatalogProducts(products = [], formatId = 'feed') {
  const list = Array.isArray(products) ? products : [];
  if (list.length === 0) return [];
  const cap = getCatalogMaxProductsPerPage(formatId);
  const totalPages = Math.ceil(list.length / cap);
  if (totalPages <= 1) return [list];

  const baseSize = Math.floor(list.length / totalPages);
  const remainder = list.length % totalPages;
  const pages = [];
  let cursor = 0;
  for (let i = 0; i < totalPages; i += 1) {
    const size = baseSize + (i < remainder ? 1 : 0);
    pages.push(list.slice(cursor, cursor + size));
    cursor += size;
  }
  return pages;
}

function getStockOrderRank(stockStatus) {
  if (stockStatus === 'ready') return 0;
  if (stockStatus === 'pre-order') return 1;
  if (stockStatus === 'habis') return 2;
  return 1;
}

/**
 * Normalizes a custom catalog ID order against the current product list,
 * keeping existing custom positions first and appending newly added products.
 */
export function mergeCatalogOrderIds(products = [], customOrderIds = null) {
  const list = Array.isArray(products) ? products : [];
  if (list.length === 0) return [];
  if (!Array.isArray(customOrderIds) || customOrderIds.length === 0) {
    return list.map((p) => p.id);
  }

  const byKey = new Map(list.map((p) => [String(p.id), p.id]));
  const seen = new Set();
  const ordered = [];

  for (const rawId of customOrderIds) {
    const key = String(rawId);
    if (!byKey.has(key) || seen.has(key)) continue;
    seen.add(key);
    ordered.push(byKey.get(key));
  }

  for (const p of list) {
    const key = String(p.id);
    if (seen.has(key)) continue;
    seen.add(key);
    ordered.push(p.id);
  }

  return ordered;
}

/**
 * Computes ordered catalog product IDs for a named sort preset.
 */
export function sortCatalogOrderIds(products = [], presetId = 'default') {
  const list = Array.isArray(products) ? products : [];
  if (list.length <= 1 || !presetId || presetId === 'default') {
    return list.map((p) => p.id);
  }

  const indexed = list.map((product, index) => ({ product, index }));
  indexed.sort((a, b) => {
    const pa = a.product;
    const pb = b.product;
    let cmp = 0;

    if (presetId === 'featured-first') {
      cmp = (pb?.is_featured ? 1 : 0) - (pa?.is_featured ? 1 : 0);
      if (cmp === 0) {
        cmp =
          getStockOrderRank(pa?.stock_status) -
          getStockOrderRank(pb?.stock_status);
      }
    } else if (presetId === 'discount-desc') {
      const da = calcDiscountPercent(pa?.original_price, pa?.price);
      const db = calcDiscountPercent(pb?.original_price, pb?.price);
      cmp = db - da;
      if (cmp === 0) {
        cmp =
          getStockOrderRank(pa?.stock_status) -
          getStockOrderRank(pb?.stock_status);
      }
    } else if (presetId === 'ready-first') {
      cmp =
        getStockOrderRank(pa?.stock_status) -
        getStockOrderRank(pb?.stock_status);
    } else if (presetId === 'price-asc') {
      cmp = Number(pa?.price || 0) - Number(pb?.price || 0);
    } else if (presetId === 'price-desc') {
      cmp = Number(pb?.price || 0) - Number(pa?.price || 0);
    } else if (presetId === 'name-asc') {
      cmp = String(pa?.name ?? '').localeCompare(String(pb?.name ?? ''), 'id', {
        sensitivity: 'base',
      });
    }

    return cmp !== 0 ? cmp : a.index - b.index;
  });

  return indexed.map((entry) => entry.product.id);
}

/**
 * Moves a product within the currently visible list while preserving the slots
 * of hidden items (category filter / out-of-stock filter) inside the master list.
 */
export function moveCatalogOrderItem(
  fullIds = [],
  visibleIds = null,
  productId,
  targetVisibleIndex
) {
  const full = Array.isArray(fullIds) ? [...fullIds] : [];
  if (full.length <= 1) return full;

  const visible =
    Array.isArray(visibleIds) && visibleIds.length > 0
      ? [...visibleIds]
      : [...full];

  const targetKey = String(productId);
  const fromVisIdx = visible.findIndex((id) => String(id) === targetKey);
  if (fromVisIdx === -1) return full;

  const clampedTarget = Math.max(
    0,
    Math.min(visible.length - 1, Number(targetVisibleIndex) || 0)
  );
  if (fromVisIdx === clampedTarget) return full;

  const visibleSet = new Set(visible.map(String));
  const slotIndices = [];
  for (let i = 0; i < full.length; i += 1) {
    if (visibleSet.has(String(full[i]))) {
      slotIndices.push(i);
    }
  }
  if (slotIndices.length !== visible.length) return full;

  const reorderedVisible = [...visible];
  const [moved] = reorderedVisible.splice(fromVisIdx, 1);
  reorderedVisible.splice(clampedTarget, 0, moved);

  const nextFull = [...full];
  for (let i = 0; i < slotIndices.length; i += 1) {
    nextFull[slotIndices[i]] = reorderedVisible[i];
  }
  return nextFull;
}

/**
 * Returns products ordered according to customOrderIds (when set),
 * gracefully ignoring stale IDs and appending newly added products.
 */
export function orderCatalogProducts(products = [], customOrderIds = null) {
  const list = Array.isArray(products) ? products : [];
  if (
    list.length <= 1 ||
    !Array.isArray(customOrderIds) ||
    customOrderIds.length === 0
  ) {
    return list;
  }

  const orderedIds = mergeCatalogOrderIds(list, customOrderIds);
  const byKey = new Map(list.map((p) => [String(p.id), p]));
  return orderedIds.map((id) => byKey.get(String(id))).filter(Boolean);
}

export function getPromoFormatSpec(formatId) {
  return (
    PROMO_FORMATS.find((item) => item.id === formatId) || PROMO_FORMATS[0]
  );
}

export function getPromoStyleSpec(styleId) {
  return PROMO_STYLES.find((item) => item.id === styleId) || PROMO_STYLES[0];
}

export function getPromoLayoutModeSpec(layoutMode = 'brochure') {
  return (
    PROMO_LAYOUT_MODES.find((item) => item.id === layoutMode) ||
    PROMO_LAYOUT_MODES[0]
  );
}

export function getPromoMaxProducts(layoutMode = 'brochure') {
  return getPromoLayoutModeSpec(layoutMode).maxProducts;
}

export function resolvePromoPalette() {
  const fallback = {
    primary: 'rgb(215, 38, 47)',
    primarySubtle: 'rgb(193, 34, 42)',
    primaryDark: 'rgb(174, 30, 38)',
    primaryDeep: 'rgb(141, 24, 30)',
    primarySoft: 'rgb(252, 242, 242)',
    primaryTint: 'rgb(249, 222, 224)',
    surface: 'rgb(255, 255, 255)',
    surfaceMuted: 'rgb(245, 245, 244)',
    border: 'rgb(231, 229, 228)',
    text: 'rgb(28, 25, 23)',
    text2: 'rgb(87, 83, 78)',
    text3: 'rgb(120, 113, 108)',
    ok: 'rgb(21, 128, 61)',
    okSoft: 'rgb(240, 253, 244)',
    warn: 'rgb(161, 98, 7)',
    warnSoft: 'rgb(254, 252, 232)',
    goldSoft: 'rgb(254, 240, 138)',
    gold: 'rgb(250, 204, 21)',
    goldRich: 'rgb(234, 179, 8)',
    goldDark: 'rgb(133, 77, 14)',
  };

  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return fallback;
  }

  const styles = window.getComputedStyle(document.documentElement);
  const pick = (cssVar, fb) => styles.getPropertyValue(cssVar).trim() || fb;

  return {
    primary: pick('--color-primary-700', fallback.primary),
    primarySubtle: pick('--color-primary-750', fallback.primarySubtle),
    primaryDark: pick('--color-primary-800', fallback.primaryDark),
    primaryDeep: pick('--color-primary-900', fallback.primaryDeep),
    primarySoft: pick('--color-primary-50', fallback.primarySoft),
    primaryTint: pick('--color-primary-100', fallback.primaryTint),
    surface: pick('--color-surface', fallback.surface),
    surfaceMuted: pick('--color-surface-3', fallback.surfaceMuted),
    border: pick('--color-border', fallback.border),
    text: pick('--color-text', fallback.text),
    text2: pick('--color-text-2', fallback.text2),
    text3: pick('--color-text-3', fallback.text3),
    ok: pick('--color-ok-700', fallback.ok),
    okSoft: pick('--color-ok-50', fallback.okSoft),
    warn: pick('--color-warn-700', fallback.warn),
    warnSoft: pick('--color-warn-50', fallback.warnSoft),
    goldSoft: pick('--color-gold-200', fallback.goldSoft),
    gold: pick('--color-gold-400', fallback.gold),
    goldRich: pick('--color-gold-500', fallback.goldRich),
    goldDark: pick('--color-gold-700', fallback.goldDark),
  };
}

export function resolvePromoProductInfo(product) {
  const price = Math.max(0, Math.round(Number(product?.price ?? 0) || 0));
  const rawOriginal = Number(product?.original_price ?? 0) || 0;
  const originalPrice =
    rawOriginal > price ? Math.round(rawOriginal) : 0;
  const discountPercent = calcDiscountPercent(originalPrice, price);
  const savingsAmount = originalPrice > price ? originalPrice - price : 0;
  const purchaseLimitLabel =
    product?.purchase_limit_enabled !== undefined
      ? formatPurchaseLimitLabel(product)
      : String(product?.purchaseLimitLabel ?? '').trim();

  return {
    id: String(product?.id ?? ''),
    name: String(product?.name ?? 'Produk KDKMP').trim() || 'Produk KDKMP',
    unit: String(product?.unit ?? '').trim(),
    categoryName: String(
      product?.category_name ?? product?.categories?.name ?? ''
    ).trim(),
    price,
    originalPrice,
    discountPercent,
    savingsAmount,
    stockStatus: String(product?.stock_status ?? 'ready'),
    isFeatured: Boolean(product?.is_featured),
    purchaseLimitLabel,
    imageUrl: String(product?.image_url ?? '').trim(),
  };
}

export function buildPromoPosterFilename({
  village,
  formatId = 'feed',
  ext = 'png',
  posterMode = 'promo',
  pageNumber = 1,
  totalPages = 1,
} = {}) {
  const rawSlug = String(village?.slug ?? 'koperasi')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '');
  const formatTag =
    formatId === 'story'
      ? 'story-9x16'
      : formatId === 'square'
        ? 'persegi-1x1'
        : 'feed-4x5';
  const safeExt = ext === 'jpg' || ext === 'jpeg' ? 'jpg' : 'png';
  const isCatalog = getPosterModeSpec(posterMode).id === 'catalog';
  const prefix = isCatalog ? 'katalog-kdkmp' : 'poster-kdkmp';
  const safePage = Math.max(1, Math.round(Number(pageNumber) || 1));
  const safeTotal = Math.max(1, Math.round(Number(totalPages) || 1));
  const pageSuffix = isCatalog && safeTotal > 1 ? `-hal-${safePage}` : '';
  return `${prefix}-${rawSlug || 'koperasi'}-${formatTag}${pageSuffix}.${safeExt}`;
}

export function buildPromoCaption({
  village,
  products = [],
  posterMode = 'promo',
  layoutMode = 'brochure',
  headline = 'PROMO SPESIAL',
  subtitle = '',
  footerNote = '',
  catalogUrl = '',
  showWhatsapp = true,
} = {}) {
  const isCatalog = getPosterModeSpec(posterMode).id === 'catalog';
  const maxProducts = getPromoMaxProducts(layoutMode);
  const rawList = Array.isArray(products) ? products : [];
  const list = isCatalog ? rawList : rawList.slice(0, maxProducts);
  const coopName =
    String(village?.business_name ?? '').trim() ||
    (formatCooperativeLogoLabel(village)
      ? `KDKMP ${formatCooperativeLogoLabel(village)}`
      : 'KDKMP');
  const defaultHeadline = isCatalog ? 'KATALOG PRODUK' : 'PROMO SPESIAL';
  const cleanHeadline = String(headline ?? '').trim() || defaultHeadline;
  const cleanSubtitle = String(subtitle ?? '').trim();
  const cleanFooter = String(footerNote ?? '').trim();
  const displayWa = showWhatsapp
    ? formatDisplayWhatsapp(village?.whatsapp_number)
    : '';
  const resolvedUrl =
    String(catalogUrl ?? '').trim() || buildVillageCatalogUrl(village);

  const lines = [`${cleanHeadline} - ${coopName}`];
  if (cleanSubtitle) {
    lines.push(cleanSubtitle);
  }

  if (list.length > 0) {
    lines.push('');
    for (const rawProduct of list) {
      const item = resolvePromoProductInfo(rawProduct);
      const unitPart = item.unit ? ` / ${item.unit}` : '';
      let line = `- ${item.name}: ${formatRupiah(item.price)}${unitPart}`;
      if (item.originalPrice > item.price && item.discountPercent > 0) {
        line += ` (dari ${formatRupiah(item.originalPrice)}, Hemat ${item.discountPercent}%)`;
      }
      if (item.stockStatus === 'habis') {
        line += ' · Stok Habis';
      } else if (item.stockStatus === 'pre-order') {
        line += ' · Pre-Order';
      }
      if (item.purchaseLimitLabel) {
        line += ` · Syarat: ${item.purchaseLimitLabel}`;
      }
      lines.push(line);
    }
  }

  if (cleanFooter || resolvedUrl || displayWa) {
    lines.push('');
  }
  if (cleanFooter) {
    lines.push(cleanFooter);
  }
  if (resolvedUrl) {
    lines.push(`Pesan di Katalog Online: ${resolvedUrl}`);
  }
  if (displayWa) {
    lines.push(`WhatsApp: ${displayWa}`);
  }

  return lines.join('\n');
}

function loadImageElement(src, { crossOrigin } = {}) {
  return new Promise((resolve, reject) => {
    if (typeof Image === 'undefined') {
      reject(new Error('Browser API gambar tidak tersedia.'));
      return;
    }
    const img = new Image();
    if (crossOrigin) {
      img.crossOrigin = crossOrigin;
    }
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Gagal memuat gambar.'));
    img.src = src;
  });
}

function isSameOriginOrInlineUrl(url) {
  if (!url) return false;
  if (url.startsWith('data:') || url.startsWith('blob:') || url.startsWith('/')) {
    return true;
  }
  if (typeof window !== 'undefined' && window.location?.origin) {
    return url.startsWith(window.location.origin);
  }
  return false;
}

export const POSTER_IMAGE_DISK_CACHE_NAME = 'kdkmp-poster-images-v1';
export const MAX_DISK_CACHED_POSTER_IMAGES = 100;

export function isImmutableStorageImageUrl(url) {
  return /^https?:\/\/[^/]+\/storage\/v1\/object\/public\/product-images\/[^?#]+/i.test(
    String(url ?? '').trim()
  );
}

const inFlightBlobFetches = new Map();

async function openPosterDiskCache() {
  if (
    typeof globalThis === 'undefined' ||
    typeof globalThis.caches?.open !== 'function'
  ) {
    return null;
  }
  try {
    return await globalThis.caches.open(POSTER_IMAGE_DISK_CACHE_NAME);
  } catch {
    return null;
  }
}

async function deleteFromPosterDiskCache(url) {
  const diskCache = await openPosterDiskCache();
  if (!diskCache) return;
  try {
    await diskCache.delete(url);
  } catch {
    // ignore
  }
}

async function saveResponseToPosterDiskCache(url, response) {
  const diskCache = await openPosterDiskCache();
  if (!diskCache) return;
  try {
    await diskCache.put(url, response);
    const keys = await diskCache.keys();
    if (keys.length > MAX_DISK_CACHED_POSTER_IMAGES) {
      const excess = keys.length - MAX_DISK_CACHED_POSTER_IMAGES;
      for (let i = 0; i < excess; i += 1) {
        await diskCache.delete(keys[i]);
      }
    }
  } catch {
    // Ignore storage quota or private-browsing restrictions
  }
}

async function fetchCorsBlobWithDiskCache(url) {
  const canDiskCache = isImmutableStorageImageUrl(url);
  if (canDiskCache) {
    const diskCache = await openPosterDiskCache();
    if (diskCache) {
      try {
        const cachedResponse = await diskCache.match(url);
        if (cachedResponse && cachedResponse.ok) {
          const cachedBlob = await cachedResponse.blob();
          if (cachedBlob && cachedBlob.size > 0) {
            return cachedBlob;
          }
        }
      } catch {
        // Fall back to network fetch
      }
    }
  }

  if (inFlightBlobFetches.has(url)) {
    return inFlightBlobFetches.get(url);
  }

  const fetchPromise = (async () => {
    const response = await fetch(url, {
      mode: 'cors',
      credentials: 'omit',
      cache: 'no-store',
    });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    const cacheCandidate =
      canDiskCache && response.type !== 'opaque' && typeof response.clone === 'function'
        ? response.clone()
        : null;
    const blob = await response.blob();
    if (cacheCandidate && blob && blob.size > 0) {
      await saveResponseToPosterDiskCache(url, cacheCandidate);
    }
    return blob;
  })();

  inFlightBlobFetches.set(url, fetchPromise);
  try {
    return await fetchPromise;
  } finally {
    inFlightBlobFetches.delete(url);
  }
}

async function fetchCorsImageBitmap(url) {
  if (typeof fetch !== 'function' || typeof URL?.createObjectURL !== 'function') {
    const img = await loadImageElement(url, { crossOrigin: 'anonymous' });
    return { image: img, objectUrl: '' };
  }
  const blob = await fetchCorsBlobWithDiskCache(url);
  const objectUrl = URL.createObjectURL(blob);
  try {
    const img = await loadImageElement(objectUrl);
    return { image: img, objectUrl };
  } catch (err) {
    URL.revokeObjectURL(objectUrl);
    if (isImmutableStorageImageUrl(url)) {
      void deleteFromPosterDiskCache(url);
    }
    throw err;
  }
}

function revokeCacheEntryObjectUrl(entry) {
  if (entry?.objectUrl && typeof URL?.revokeObjectURL === 'function') {
    try {
      URL.revokeObjectURL(entry.objectUrl);
    } catch {
      // ignore
    }
  }
}

/**
 * Releases object URLs retained in a poster image cache.
 */
export function releasePosterImageCache(cache) {
  if (!(cache instanceof Map)) return;
  for (const entry of cache.values()) {
    revokeCacheEntryObjectUrl(entry);
  }
  cache.clear();
}

/**
 * Evicts stale local override entries immediately and trims unused cached
 * images beyond maxEntries, revoking retained object URLs.
 */
export function prunePosterImageCache(
  cache,
  keepKeys = [],
  maxEntries = 14
) {
  if (!(cache instanceof Map)) return;
  const keepSet =
    keepKeys instanceof Set ? keepKeys : new Set(keepKeys || []);

  for (const [key, entry] of cache.entries()) {
    if (keepSet.has(key)) continue;
    if (key.startsWith('override:') || cache.size > maxEntries) {
      revokeCacheEntryObjectUrl(entry);
      cache.delete(key);
    }
  }
}

/**
 * Downscales local camera/gallery photos to <= maxSide px before creating an
 * object URL so mobile browsers do not decode 12-48 MP bitmaps into RAM.
 */
export async function downscaleLocalPhotoForPoster(
  file,
  { maxSide = 800, quality = 0.88 } = {}
) {
  if (!file || typeof URL?.createObjectURL !== 'function') {
    return '';
  }
  if (typeof document === 'undefined') {
    return URL.createObjectURL(file);
  }

  let source = null;
  let fallbackObjectUrl = '';
  try {
    let srcW = 0;
    let srcH = 0;
    if (typeof createImageBitmap === 'function') {
      source = await createImageBitmap(file);
      srcW = source.width;
      srcH = source.height;
    } else {
      fallbackObjectUrl = URL.createObjectURL(file);
      source = await loadImageElement(fallbackObjectUrl);
      srcW = source.naturalWidth || source.width;
      srcH = source.naturalHeight || source.height;
    }

    const longest = Math.max(srcW, srcH);
    if (!longest || longest <= maxSide) {
      if (fallbackObjectUrl) {
        const keepUrl = fallbackObjectUrl;
        fallbackObjectUrl = '';
        return keepUrl;
      }
      return URL.createObjectURL(file);
    }

    const ratio = maxSide / longest;
    const targetW = Math.max(1, Math.round(srcW * ratio));
    const targetH = Math.max(1, Math.round(srcH * ratio));
    const tempCanvas = document.createElement('canvas');
    tempCanvas.width = targetW;
    tempCanvas.height = targetH;
    const ctx = tempCanvas.getContext('2d');
    if (!ctx || typeof tempCanvas.toBlob !== 'function') {
      tempCanvas.width = 0;
      tempCanvas.height = 0;
      return URL.createObjectURL(file);
    }
    ctx.drawImage(source, 0, 0, targetW, targetH);

    const blob = await new Promise((resolve) => {
      tempCanvas.toBlob((res) => resolve(res), 'image/webp', quality);
    });
    tempCanvas.width = 0;
    tempCanvas.height = 0;

    if (blob) {
      return URL.createObjectURL(blob);
    }
    return URL.createObjectURL(file);
  } catch {
    return URL.createObjectURL(file);
  } finally {
    if (fallbackObjectUrl && typeof URL?.revokeObjectURL === 'function') {
      try {
        URL.revokeObjectURL(fallbackObjectUrl);
      } catch {
        // ignore
      }
    }
    if (source && typeof source.close === 'function') {
      try {
        source.close();
      } catch {
        // ignore
      }
    }
  }
}

/**
 * Loads a product photo in a CORS-safe manner so <canvas> export never gets tainted.
 * Returns { image: HTMLImageElement | null, objectUrl: string, corsError: boolean }.
 */
export async function loadCanvasProductImage(rawUrl, localOverrideUrl = '') {
  const override = String(localOverrideUrl ?? '').trim();
  if (override) {
    try {
      const img = await loadImageElement(override);
      return { image: img, objectUrl: '', corsError: false };
    } catch {
      return { image: null, objectUrl: '', corsError: true };
    }
  }

  const { primaryUrl, fallbackUrl } = resolveProductImageSources(rawUrl, {
    maxWidth: 800,
  });
  if (!primaryUrl) {
    return { image: null, objectUrl: '', corsError: false };
  }

  const candidates = [primaryUrl];
  if (fallbackUrl && fallbackUrl !== primaryUrl) {
    candidates.push(fallbackUrl);
  }

  for (const candidate of candidates) {
    try {
      if (isSameOriginOrInlineUrl(candidate)) {
        const img = await loadImageElement(candidate);
        return { image: img, objectUrl: '', corsError: false };
      }
      const fetched = await fetchCorsImageBitmap(candidate);
      return {
        image: fetched.image,
        objectUrl: fetched.objectUrl,
        corsError: false,
      };
    } catch {
      // try next candidate
    }
  }

  return { image: null, objectUrl: '', corsError: true };
}

function roundedRectPath(ctx, x, y, w, h, radius) {
  const r = Math.max(0, Math.min(radius, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function fillRoundedRect(
  ctx,
  x,
  y,
  w,
  h,
  radius,
  { fill, stroke, lineWidth = 2, dash = null } = {}
) {
  ctx.save();
  roundedRectPath(ctx, x, y, w, h, radius);
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (stroke) {
    if (Array.isArray(dash) && typeof ctx.setLineDash === 'function') {
      ctx.setLineDash(dash);
    }
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lineWidth;
    ctx.stroke();
  }
  ctx.restore();
}

export function wrapCanvasTextLines(ctx, text, maxWidth, maxLines = 2) {
  const clean = String(text ?? '')
    .trim()
    .replace(/\s+/g, ' ');
  if (!clean) return [];

  const words = clean.split(' ');
  const lines = [];
  let current = '';

  for (let i = 0; i < words.length; i += 1) {
    const word = words[i];
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
      continue;
    }

    if (current) {
      lines.push(current);
      current = word;
      if (lines.length >= maxLines) {
        break;
      }
    } else {
      lines.push(word);
      current = '';
      if (lines.length >= maxLines) {
        break;
      }
    }
  }

  if (current && lines.length < maxLines) {
    lines.push(current);
  }

  if (lines.length === maxLines) {
    const joined = lines.join(' ');
    if (joined.length < clean.length) {
      let last = lines[maxLines - 1];
      while (last.length > 1 && ctx.measureText(`${last}…`).width > maxWidth) {
        last = last.slice(0, -1).trimEnd();
      }
      lines[maxLines - 1] = `${last}…`;
    }
  }

  return lines;
}

function fitTextSize(
  ctx,
  text,
  {
    weight = 800,
    startSize = 44,
    minSize = 24,
    maxWidth = 600,
    fontFamily = FONT_STACK,
  }
) {
  for (let size = startSize; size >= minSize; size -= 2) {
    ctx.font = `${weight} ${size}px ${fontFamily}`;
    if (ctx.measureText(text).width <= maxWidth) {
      return size;
    }
  }
  return minSize;
}

function fitWrappedText(
  ctx,
  text,
  { weight = 700, startSize = 40, minSize = 22, maxWidth = 600, maxLines = 2 }
) {
  for (let size = startSize; size >= minSize; size -= 2) {
    ctx.font = `${weight} ${size}px ${FONT_STACK}`;
    const lines = wrapCanvasTextLines(ctx, text, maxWidth, maxLines + 1);
    const fitsWithoutEllipsis =
      lines.length <= maxLines &&
      !lines[lines.length - 1]?.endsWith('…') &&
      lines.every((l) => ctx.measureText(l).width <= maxWidth);
    if (fitsWithoutEllipsis) {
      return { fontSize: size, lines };
    }
  }
  ctx.font = `${weight} ${minSize}px ${FONT_STACK}`;
  return {
    fontSize: minSize,
    lines: wrapCanvasTextLines(ctx, text, maxWidth, maxLines),
  };
}

function measureBadgePill(
  ctx,
  text,
  {
    fontSize = 22,
    minFontSize = 14,
    weight = 800,
    padX = 24,
    maxWidth = 600,
  } = {}
) {
  const label = String(text ?? '').trim();
  if (!label) return { label: '', fittedSize: fontSize, pillWidth: 0 };

  const textBudget = Math.max(20, maxWidth - padX * 2);
  const fittedSize = fitTextSize(ctx, label, {
    weight,
    startSize: fontSize,
    minSize: minFontSize,
    maxWidth: textBudget,
  });
  ctx.font = `${weight} ${fittedSize}px ${FONT_STACK}`;
  const textWidth = Math.min(ctx.measureText(label).width, textBudget);
  const pillWidth = Math.min(maxWidth, textWidth + padX * 2);
  return { label, fittedSize, pillWidth };
}

function drawBadgePill(
  ctx,
  text,
  centerX,
  centerY,
  {
    bg,
    color,
    border = null,
    borderWidth = 2,
    fontSize = 22,
    minFontSize = 14,
    weight = 800,
    padX = 24,
    height = 46,
    maxWidth = 600,
    align = 'center',
  }
) {
  const cleanLabel = String(text ?? '').trim();
  if (!cleanLabel) return { width: 0, height: 0 };

  ctx.save();
  const { label, fittedSize, pillWidth } = measureBadgePill(ctx, cleanLabel, {
    fontSize,
    minFontSize,
    weight,
    padX,
    maxWidth,
  });

  let leftX = centerX - pillWidth / 2;
  if (align === 'left') leftX = centerX;
  if (align === 'right') leftX = centerX - pillWidth;

  const topY = centerY - height / 2;
  fillRoundedRect(ctx, leftX, topY, pillWidth, height, height / 2, {
    fill: bg,
    stroke: border,
    lineWidth: border ? borderWidth : 0,
  });

  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `${weight} ${fittedSize}px ${FONT_STACK}`;
  ctx.fillText(label, leftX + pillWidth / 2, centerY + 1, pillWidth - padX * 1.4);
  ctx.restore();

  return { width: pillWidth, height };
}

function drawPurchaseLimitPill(
  ctx,
  label,
  x,
  centerY,
  palette,
  {
    fontSize = 14,
    minFontSize = 10,
    height = 24,
    padX = 10,
    maxWidth = 300,
    align = 'left',
  } = {}
) {
  if (!label) return { width: 0, height: 0 };
  return drawBadgePill(ctx, label, x, centerY, {
    bg: palette.gold,
    color: palette.text,
    border: palette.goldRich,
    borderWidth: 1,
    fontSize,
    minFontSize,
    weight: 700,
    padX,
    height,
    maxWidth,
    align,
  });
}

function convertImageToGrayscaleSource(img) {
  if (typeof document === 'undefined' || typeof document.createElement !== 'function') {
    return null;
  }
  try {
    const srcW = Math.max(1, Math.round(img.naturalWidth || img.width || 1));
    const srcH = Math.max(1, Math.round(img.naturalHeight || img.height || 1));
    const offscreen = document.createElement('canvas');
    offscreen.width = srcW;
    offscreen.height = srcH;
    const octx = offscreen.getContext('2d');
    if (!octx) return null;
    octx.drawImage(img, 0, 0, srcW, srcH);
    const imgData = octx.getImageData(0, 0, srcW, srcH);
    const { data } = imgData;
    for (let i = 0; i < data.length; i += 4) {
      const lum = Math.round(data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114);
      data[i] = lum;
      data[i + 1] = lum;
      data[i + 2] = lum;
    }
    octx.putImageData(imgData, 0, 0);
    return offscreen;
  } catch {
    return null;
  }
}

function drawContainImage(
  ctx,
  img,
  x,
  y,
  w,
  h,
  padding = 16,
  verticalAlign = 0.5,
  { grayscale = false } = {}
) {
  if (!img || !img.width || !img.height) return;
  const availW = Math.max(10, w - padding * 2);
  const availH = Math.max(10, h - padding * 2);
  const scale = Math.min(availW / img.width, availH / img.height);
  const drawW = img.width * scale;
  const drawH = img.height * scale;
  const drawX = x + (w - drawW) / 2;
  const drawY = y + padding + (availH - drawH) * verticalAlign;
  if (!grayscale) {
    ctx.drawImage(img, drawX, drawY, drawW, drawH);
    return;
  }

  const prevFilter = ctx.filter;
  const prevAlpha = Number.isFinite(ctx.globalAlpha) ? ctx.globalAlpha : 1;
  ctx.save();
  ctx.globalAlpha = prevAlpha * 0.7;
  if (
    typeof ctx.filter === 'string' ||
    typeof document === 'undefined' ||
    typeof document.createElement !== 'function'
  ) {
    ctx.filter = 'grayscale(100%)';
    ctx.drawImage(img, drawX, drawY, drawW, drawH);
  } else {
    const graySource = convertImageToGrayscaleSource(img);
    ctx.drawImage(graySource || img, drawX, drawY, drawW, drawH);
  }
  ctx.restore();
  ctx.filter = typeof prevFilter === 'string' ? prevFilter : 'none';
  ctx.globalAlpha = prevAlpha;
}

function drawOutOfStockWatermark(ctx, x, y, w, h, palette, radius = 16) {
  const minSide = Math.min(w, h);
  if (minSide <= 0) return;

  const prevAlpha = Number.isFinite(ctx.globalAlpha) ? ctx.globalAlpha : 1;
  ctx.save();
  ctx.globalAlpha = prevAlpha * 0.28;
  fillRoundedRect(ctx, x, y, w, h, radius, { fill: palette.surfaceMuted });
  ctx.restore();
  ctx.globalAlpha = prevAlpha;

  const canRotate =
    minSide >= 100 &&
    typeof ctx.translate === 'function' &&
    typeof ctx.rotate === 'function';

  let fontSize = Math.round(Math.max(10, Math.min(38, minSide * 0.16)));
  const maxStampW = Math.max(38, w - (canRotate ? 14 : 4));
  ctx.save();
  ctx.font = `800 ${fontSize}px ${FONT_STACK}`;
  let labelW =
    typeof ctx.measureText === 'function'
      ? ctx.measureText('HABIS').width
      : fontSize * 3.1;
  let padX = Math.max(6, Math.round(fontSize * 0.6));
  while (fontSize > 9 && labelW + padX * 2 > maxStampW) {
    fontSize -= 1;
    ctx.font = `800 ${fontSize}px ${FONT_STACK}`;
    labelW =
      typeof ctx.measureText === 'function'
        ? ctx.measureText('HABIS').width
        : fontSize * 3.1;
    padX = Math.max(5, Math.round(fontSize * 0.55));
  }

  const pillH = Math.round(Math.max(18, Math.min(60, fontSize * 1.65)));
  const pillW = Math.min(
    maxStampW,
    Math.max(Math.round(pillH * 1.8), Math.round(labelW + padX * 2))
  );
  const stampRadius = Math.round(pillH / 2);
  const borderW = minSide < 85 ? 1.5 : 2.5;
  const cx = x + w / 2;
  const cy = y + h / 2;

  if (canRotate) {
    ctx.translate(cx, cy);
    ctx.rotate(-0.2);
  }
  const bx = (canRotate ? 0 : cx) - pillW / 2;
  const by = (canRotate ? 0 : cy) - pillH / 2;
  const tx = canRotate ? 0 : cx;
  const ty = canRotate ? 0 : cy;

  ctx.globalAlpha = prevAlpha * 0.92;
  fillRoundedRect(
    ctx,
    bx - borderW,
    by - borderW,
    pillW + borderW * 2,
    pillH + borderW * 2,
    stampRadius + borderW,
    { fill: palette.surface }
  );
  ctx.globalAlpha = prevAlpha * 0.86;
  fillRoundedRect(ctx, bx, by, pillW, pillH, stampRadius, {
    fill: palette.text,
  });

  ctx.globalAlpha = prevAlpha;
  ctx.fillStyle = palette.surface;
  ctx.font = `800 ${fontSize}px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('HABIS', tx, ty, Math.max(20, pillW - 6));
  ctx.restore();
  ctx.globalAlpha = prevAlpha;
}

function drawProductPlaceholder(ctx, x, y, w, h, palette) {
  const size = Math.min(w, h) * 0.36;
  const cx = x + w / 2;
  const cy = y + h / 2;
  fillRoundedRect(ctx, cx - size / 2, cy - size / 2, size, size, 18, {
    fill: palette.surface,
    stroke: palette.border,
    lineWidth: 2,
  });
  ctx.save();
  ctx.strokeStyle = palette.text3;
  ctx.lineWidth = Math.max(3, Math.round(size * 0.04));
  ctx.strokeRect(
    cx - size * 0.24,
    cy - size * 0.2,
    size * 0.48,
    size * 0.4
  );
  ctx.beginPath();
  ctx.moveTo(cx - size * 0.24, cy - size * 0.05);
  ctx.lineTo(cx + size * 0.24, cy - size * 0.05);
  ctx.stroke();
  ctx.restore();
}

function drawDiscountCircleBadge(
  ctx,
  discountPercent,
  cx,
  cy,
  radius,
  palette,
  { muted = false } = {}
) {
  if (!discountPercent || discountPercent <= 0) return;
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.fillStyle = muted ? palette.text3 : palette.primary;
  ctx.fill();
  ctx.lineWidth = 5;
  ctx.strokeStyle = palette.surface;
  ctx.stroke();

  ctx.fillStyle = palette.surface;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `800 ${Math.round(radius * 0.34)}px ${FONT_STACK}`;
  ctx.fillText('HEMAT', cx, cy - radius * 0.26);
  ctx.font = `800 ${Math.round(radius * 0.56)}px ${FONT_STACK}`;
  ctx.fillText(`${discountPercent}%`, cx, cy + radius * 0.22);
  ctx.restore();
}

function drawStrikethroughText(
  ctx,
  text,
  x,
  y,
  { font, color, align = 'center' }
) {
  ctx.save();
  ctx.font = font;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x, y);

  const width = ctx.measureText(text).width;
  let lineStart = x - width / 2;
  if (align === 'left') lineStart = x;
  if (align === 'right') lineStart = x - width;

  ctx.strokeStyle = color;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(lineStart - 4, y);
  ctx.lineTo(lineStart + width + 4, y);
  ctx.stroke();
  ctx.restore();
}

function buildGridRects(
  zone,
  cols,
  rows,
  { gapX = 18, gapY = 18, variant = 'vertical' } = {}
) {
  const colW = (zone.w - gapX * (cols - 1)) / cols;
  const rowH = (zone.h - gapY * (rows - 1)) / rows;
  const resolvedVariant =
    variant === 'auto'
      ? colW > rowH * 1.25 && colW >= 420
        ? 'horizontal'
        : 'vertical'
      : variant;
  const rects = [];
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      rects.push({
        x: zone.x + c * (colW + gapX),
        y: zone.y + r * (rowH + gapY),
        w: colW,
        h: rowH,
        variant: resolvedVariant,
      });
    }
  }
  return rects;
}

function buildTwoZoneCatalogRects(
  bodyRect,
  {
    topCols,
    topRows = 1,
    botCols,
    botRows,
    topRatio,
    zoneGap = 16,
    topGapX = 16,
    topGapY = 14,
    botGapX = 16,
    botGapY = 12,
    topVariant = 'vertical',
    botVariant = 'brochure',
  }
) {
  const topH = Math.round((bodyRect.h - zoneGap) * topRatio);
  const botH = bodyRect.h - topH - zoneGap;
  const topRects = buildGridRects(
    { x: bodyRect.x, y: bodyRect.y, w: bodyRect.w, h: topH },
    topCols,
    topRows,
    { gapX: topGapX, gapY: topGapY, variant: topVariant }
  );
  const botRects = buildGridRects(
    { x: bodyRect.x, y: bodyRect.y + topH + zoneGap, w: bodyRect.w, h: botH },
    botCols,
    botRows,
    { gapX: botGapX, gapY: botGapY, variant: botVariant }
  );
  return [...topRects, ...botRects];
}

export function computeCatalogCardRects(bodyRect, count, formatId = 'feed') {
  if (!count || count <= 0) return [];
  const cap = getCatalogMaxProductsPerPage(formatId);
  const safeCount = Math.min(count, cap);
  const { x, y, w, h } = bodyRect;
  const isStory = formatId === 'story';
  const isSquare = formatId === 'square';

  if (safeCount === 1) {
    const maxH = Math.min(h, Math.round(w * (isStory ? 1.04 : 0.98)));
    return [
      {
        x,
        y: y + Math.round((h - maxH) / 2),
        w,
        h: maxH,
        variant: 'hero',
      },
    ];
  }

  if (safeCount === 2) {
    const gap = 22;
    if (isSquare) {
      const colW = (w - gap) / 2;
      const cardH = Math.min(h, Math.round(colW * 1.36));
      return buildGridRects(
        { x, y: y + Math.round((h - cardH) / 2), w, h: cardH },
        2,
        1,
        { gapX: gap, variant: 'vertical' }
      );
    }
    const cardH = Math.min((h - gap) / 2, Math.round(w * 0.54));
    const groupH = cardH * 2 + gap;
    return buildGridRects(
      { x, y: y + Math.round((h - groupH) / 2), w, h: groupH },
      1,
      2,
      { gapY: gap, variant: 'horizontal' }
    );
  }

  if (safeCount === 3) {
    const gap = 18;
    if (isSquare) {
      const colW = (w - gap * 2) / 3;
      const cardH = Math.min(h, Math.round(colW * 1.56));
      return buildGridRects(
        { x, y: y + Math.round((h - cardH) / 2), w, h: cardH },
        3,
        1,
        { gapX: gap, variant: 'vertical' }
      );
    }
    const cardH = Math.min((h - gap * 2) / 3, Math.round(w * 0.46));
    const groupH = cardH * 3 + gap * 2;
    return buildGridRects(
      { x, y: y + Math.round((h - groupH) / 2), w, h: groupH },
      1,
      3,
      { gapY: gap, variant: 'horizontal' }
    );
  }

  if (safeCount === 4) {
    const gap = 20;
    const colW = (w - gap) / 2;
    const maxRowH = isStory ? Math.round(colW * 1.38) : h;
    const rowH = Math.min((h - gap) / 2, maxRowH);
    const groupH = rowH * 2 + gap;
    return buildGridRects(
      { x, y: y + Math.round((h - groupH) / 2), w, h: groupH },
      2,
      2,
      { gapX: gap, gapY: gap, variant: 'auto' }
    );
  }

  if (safeCount === 5) {
    if (isStory) {
      return buildTwoZoneCatalogRects(bodyRect, {
        topCols: 1,
        botCols: 2,
        botRows: 2,
        topRatio: 0.31,
        zoneGap: 18,
        botGapX: 18,
        botGapY: 18,
        topVariant: 'horizontal',
        botVariant: 'vertical',
      });
    }
    return buildTwoZoneCatalogRects(bodyRect, {
      topCols: 2,
      botCols: 3,
      botRows: 1,
      topRatio: 0.36,
      zoneGap: 18,
      topGapX: 18,
      botGapX: 16,
      topVariant: 'horizontal',
      botVariant: 'vertical',
    });
  }

  if (safeCount === 6) {
    return buildGridRects(
      bodyRect,
      isStory ? 2 : 3,
      isStory ? 3 : 2,
      { gapX: 18, gapY: 18, variant: 'vertical' }
    );
  }

  if (safeCount === 7) {
    return buildTwoZoneCatalogRects(bodyRect, {
      topCols: 3,
      botCols: 2,
      botRows: 2,
      topRatio: isStory ? 0.33 : 0.47,
      zoneGap: 16,
      topGapX: 16,
      botGapX: 16,
      botGapY: 14,
      topVariant: 'vertical',
      botVariant: isStory ? 'vertical' : 'brochure',
    });
  }

  if (safeCount === 8) {
    return buildGridRects(bodyRect, 2, 4, {
      gapX: 16,
      gapY: 14,
      variant: 'brochure',
    });
  }

  if (safeCount === 9) {
    return buildGridRects(bodyRect, 3, 3, {
      gapX: 16,
      gapY: 14,
      variant: 'vertical',
    });
  }

  if (safeCount === 10) {
    return buildGridRects(bodyRect, 2, 5, {
      gapX: 16,
      gapY: 12,
      variant: 'brochure',
    });
  }

  if (safeCount === 11) {
    return buildTwoZoneCatalogRects(bodyRect, {
      topCols: 3,
      botCols: 2,
      botRows: 4,
      topRatio: isStory ? 0.28 : 0.31,
      zoneGap: 14,
      topGapX: 16,
      botGapX: 16,
      botGapY: 12,
      topVariant: 'vertical',
      botVariant: 'brochure',
    });
  }

  if (safeCount === 12) {
    return buildGridRects(bodyRect, 3, 4, {
      gapX: 16,
      gapY: 12,
      variant: 'vertical',
    });
  }

  if (safeCount === 13) {
    return buildTwoZoneCatalogRects(bodyRect, {
      topCols: 3,
      botCols: 2,
      botRows: 5,
      topRatio: 0.25,
      zoneGap: 14,
      topGapX: 16,
      botGapX: 16,
      botGapY: 10,
      topVariant: 'vertical',
      botVariant: 'brochure',
    });
  }

  if (safeCount === 14) {
    return buildGridRects(bodyRect, 2, 7, {
      gapX: 16,
      gapY: 10,
      variant: 'brochure',
    });
  }

  if (safeCount === 15) {
    return buildGridRects(bodyRect, 3, 5, {
      gapX: 16,
      gapY: 12,
      variant: 'vertical',
    });
  }

  if (safeCount === 16) {
    return buildGridRects(bodyRect, 2, 8, {
      gapX: 16,
      gapY: 10,
      variant: 'brochure',
    });
  }

  if (safeCount === 17) {
    return buildTwoZoneCatalogRects(bodyRect, {
      topCols: 3,
      botCols: 2,
      botRows: 7,
      topRatio: 0.21,
      zoneGap: 12,
      topGapX: 16,
      botGapX: 16,
      botGapY: 10,
      topVariant: 'vertical',
      botVariant: 'brochure',
    });
  }

  return buildGridRects(bodyRect, 3, 6, {
    gapX: 16,
    gapY: 10,
    variant: 'vertical',
  });
}

export function computeProductCardRects(
  bodyRect,
  count,
  formatId,
  layoutMode = 'brochure'
) {
  if (layoutMode === 'catalog') {
    return computeCatalogCardRects(bodyRect, count, formatId);
  }
  const { x, y, w, h } = bodyRect;
  const gap = 24;

  if (count <= 1) {
    return [{ x, y, w, h, variant: 'hero' }];
  }

  if (count === 2) {
    if (formatId === 'story') {
      const cardH = (h - gap) / 2;
      return [
        { x, y, w, h: cardH, variant: 'horizontal' },
        { x, y: y + cardH + gap, w, h: cardH, variant: 'horizontal' },
      ];
    }
    const cardW = (w - gap) / 2;
    return [
      { x, y, w: cardW, h, variant: 'vertical' },
      { x: x + cardW + gap, y, w: cardW, h, variant: 'vertical' },
    ];
  }

  if (count === 3) {
    if (formatId === 'story') {
      const cardH = (h - gap * 2) / 3;
      return [0, 1, 2].map((idx) => ({
        x,
        y: y + idx * (cardH + gap),
        w,
        h: cardH,
        variant: 'horizontal',
      }));
    }
    const topH = Math.round(h * 0.45);
    const botH = h - topH - gap;
    const halfW = (w - gap) / 2;
    return [
      { x, y, w, h: topH, variant: 'horizontal' },
      { x, y: y + topH + gap, w: halfW, h: botH, variant: 'vertical' },
      { x: x + halfW + gap, y: y + topH + gap, w: halfW, h: botH, variant: 'vertical' },
    ];
  }

  if (count === 4) {
    const colW = (w - gap) / 2;
    const rowH = (h - gap) / 2;
    return [
      { x, y, w: colW, h: rowH, variant: 'vertical' },
      { x: x + colW + gap, y, w: colW, h: rowH, variant: 'vertical' },
      { x, y: y + rowH + gap, w: colW, h: rowH, variant: 'vertical' },
      { x: x + colW + gap, y: y + rowH + gap, w: colW, h: rowH, variant: 'vertical' },
    ];
  }

  const useBrochure =
    layoutMode !== 'cards' || count > MAX_CARD_PROMO_PRODUCTS;

  if (!useBrochure) {
    const cardGap = 20;
    if (count === 5) {
      if (formatId === 'story') {
        const topH = Math.round((h - cardGap * 2) * 0.34);
        const botRowH = (h - topH - cardGap * 2) / 2;
        const colW = (w - cardGap) / 2;
        return [
          { x, y, w, h: topH, variant: 'horizontal' },
          { x, y: y + topH + cardGap, w: colW, h: botRowH, variant: 'vertical' },
          {
            x: x + colW + cardGap,
            y: y + topH + cardGap,
            w: colW,
            h: botRowH,
            variant: 'vertical',
          },
          {
            x,
            y: y + topH + cardGap + botRowH + cardGap,
            w: colW,
            h: botRowH,
            variant: 'vertical',
          },
          {
            x: x + colW + cardGap,
            y: y + topH + cardGap + botRowH + cardGap,
            w: colW,
            h: botRowH,
            variant: 'vertical',
          },
        ];
      }

      const availH = h - cardGap;
      const desiredTopH = Math.round(availH * 0.34);
      const minCardH = Math.min(252, Math.floor(availH * 0.44));
      const topH = Math.max(
        minCardH,
        Math.min(availH - minCardH, desiredTopH)
      );
      const botH = availH - topH;
      const col2W = (w - cardGap) / 2;
      const col3W = (w - cardGap * 2) / 3;
      const topVariant = col2W > topH * 1.25 ? 'horizontal' : 'vertical';
      return [
        { x, y, w: col2W, h: topH, variant: topVariant },
        { x: x + col2W + cardGap, y, w: col2W, h: topH, variant: topVariant },
        { x, y: y + topH + cardGap, w: col3W, h: botH, variant: 'vertical' },
        {
          x: x + col3W + cardGap,
          y: y + topH + cardGap,
          w: col3W,
          h: botH,
          variant: 'vertical',
        },
        {
          x: x + (col3W + cardGap) * 2,
          y: y + topH + cardGap,
          w: col3W,
          h: botH,
          variant: 'vertical',
        },
      ];
    }

    // count === 6
    const cols = formatId === 'story' ? 2 : 3;
    const rows = formatId === 'story' ? 3 : 2;
    const colW = (w - cardGap * (cols - 1)) / cols;
    const rowH = (h - cardGap * (rows - 1)) / rows;
    const rects = [];
    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        rects.push({
          x: x + c * (colW + cardGap),
          y: y + r * (rowH + cardGap),
          w: colW,
          h: rowH,
          variant: 'vertical',
        });
      }
    }
    return rects;
  }

  // Brochure compact horizontal grid (5..12 products)
  const safeCount = Math.min(count, MAX_PROMO_PRODUCTS);
  const rows = Math.ceil(safeCount / 2);
  const gapX = 16;
  const gapY = rows >= 5 ? 10 : 14;
  const rowH = (h - gapY * (rows - 1)) / rows;
  const colW = (w - gapX) / 2;
  const rects = [];
  const hasLeadRow = safeCount % 2 === 1;

  if (hasLeadRow) {
    rects.push({ x, y, w, h: rowH, variant: 'brochure-wide' });
  }

  const startRow = hasLeadRow ? 1 : 0;
  const pairCount = safeCount - (hasLeadRow ? 1 : 0);
  for (let i = 0; i < pairCount; i += 1) {
    const row = startRow + Math.floor(i / 2);
    const col = i % 2;
    rects.push({
      x: x + col * (colW + gapX),
      y: y + row * (rowH + gapY),
      w: colW,
      h: rowH,
      variant: 'brochure',
    });
  }

  return rects;
}

function drawHeroProduct(ctx, rect, item, image, palette) {
  const { x, y, w, h } = rect;
  const isOutOfStock = item.stockStatus === 'habis';
  const isCompact = h < 820;
  const hasLimit = Boolean(item.purchaseLimitLabel);
  const hasSavings = item.savingsAmount > 0;
  const hasOrig = item.originalPrice > item.price;
  const stagePad = 24;
  const stageW = w - stagePad * 2;
  const centerX = x + w / 2;

  const metaParts = [item.categoryName].filter(Boolean);
  const hasMeta = metaParts.length > 0;
  const metaStep = hasMeta ? (isCompact ? 42 : 48) : 0;

  const nameLayout = fitWrappedText(ctx, item.name, {
    weight: 800,
    startSize: h > 950 ? 48 : isCompact ? (hasLimit ? 36 : 40) : 44,
    minSize: isCompact ? 26 : 28,
    maxWidth: w - 72,
    maxLines: 2,
  });
  const lineH = Math.round(nameLayout.fontSize * 1.14);
  const nameBlockH = (nameLayout.lines.length - 1) * lineH + nameLayout.fontSize;
  const gapAfterName = hasOrig ? (isCompact ? 10 : 16) : isCompact ? 14 : 20;
  const origStep = hasOrig ? (isCompact ? 32 : 40) : 0;

  const priceText = formatRupiah(item.price);
  const unitLabel = item.unit ? ` / ${item.unit}` : '';
  const priceSize = h > 950 ? 60 : isCompact ? (hasLimit ? 46 : 50) : 56;
  const pillH = priceSize + (isCompact ? 22 : 28);

  const savingsText = hasSavings
    ? `Hemat ${formatRupiah(item.savingsAmount)}`
    : '';
  let badgesRowCount = 0;
  let sW = 0;
  let lW = 0;
  const badgeGap = 14;
  if (hasSavings && hasLimit) {
    ctx.save();
    sW = measureBadgePill(ctx, savingsText, {
      fontSize: 20,
      minFontSize: 13,
      weight: 800,
      padX: 20,
      maxWidth: w - 80,
    }).pillWidth;
    lW = measureBadgePill(ctx, item.purchaseLimitLabel, {
      fontSize: 20,
      minFontSize: 13,
      weight: 700,
      padX: 20,
      maxWidth: w - 80,
    }).pillWidth;
    ctx.restore();
    badgesRowCount = sW + badgeGap + lW <= w - 64 ? 1 : 2;
  } else if (hasSavings || hasLimit) {
    badgesRowCount = 1;
  }
  const badgesBlockH =
    badgesRowCount === 2 ? 80 : badgesRowCount === 1 ? 36 : 0;
  const gapBeforeBadges = badgesRowCount > 0 ? 12 : 0;

  const detailsH =
    metaStep +
    nameBlockH +
    gapAfterName +
    origStep +
    pillH +
    gapBeforeBadges +
    badgesBlockH;

  const stageToInfoGap = isCompact ? 12 : 14;
  const availInnerH = Math.max(240, h - stagePad * 2);
  const maxStageInnerH = Math.max(
    160,
    availInnerH - stageToInfoGap - detailsH
  );

  let stageInnerH;
  if (image && image.width && image.height) {
    const imgPad = 12;
    const availImgW = Math.max(40, stageW - imgPad * 2);
    const availImgH = Math.max(40, maxStageInnerH - imgPad * 2);
    const scale = Math.min(availImgW / image.width, availImgH / image.height);
    const drawnH = image.height * scale;
    stageInnerH = Math.min(
      maxStageInnerH,
      Math.max(150, Math.round(drawnH + imgPad * 2))
    );
  } else {
    stageInnerH = Math.min(maxStageInnerH, Math.round(stageW * 0.56));
  }

  const totalContentH = stageInnerH + stageToInfoGap + detailsH;
  const stageX = x + stagePad;
  const stageY =
    y + stagePad + Math.max(0, Math.round((availInnerH - totalContentH) / 2));

  fillRoundedRect(ctx, stageX, stageY, stageW, stageInnerH, 24, {
    fill: palette.surface,
  });

  if (image) {
    drawContainImage(ctx, image, stageX, stageY, stageW, stageInnerH, 12, 0.5, {
      grayscale: isOutOfStock,
    });
  } else {
    drawProductPlaceholder(ctx, stageX, stageY, stageW, stageInnerH, palette);
  }
  if (isOutOfStock) {
    drawOutOfStockWatermark(ctx, stageX, stageY, stageW, stageInnerH, palette, 24);
  }

  if (item.stockStatus === 'pre-order') {
    drawBadgePill(ctx, 'PRE-ORDER', stageX + 20, stageY + 38, {
      bg: palette.warnSoft,
      color: palette.warn,
      border: palette.warn,
      fontSize: 20,
      height: 42,
      padX: 18,
      align: 'left',
    });
  } else if (!isOutOfStock && item.isFeatured) {
    drawBadgePill(ctx, 'UNGGULAN', stageX + 20, stageY + 38, {
      bg: palette.primarySoft,
      color: palette.primary,
      border: palette.primaryTint,
      fontSize: 20,
      height: 42,
      padX: 18,
      align: 'left',
    });
  }

  if (item.discountPercent > 0) {
    drawDiscountCircleBadge(
      ctx,
      item.discountPercent,
      stageX + stageW - 56,
      stageY + 56,
      52,
      palette,
      { muted: isOutOfStock }
    );
  }

  // Details zone cohesively stacked right below the photo stage
  let cursorY = stageY + stageInnerH + stageToInfoGap;

  if (hasMeta) {
    drawBadgePill(ctx, metaParts.join(' · '), centerX, cursorY + 17, {
      bg: palette.surfaceMuted,
      color: palette.text2,
      fontSize: 20,
      weight: 700,
      height: 34,
      padX: 20,
      maxWidth: w - 64,
    });
    cursorY += metaStep;
  }

  ctx.save();
  ctx.fillStyle = palette.text;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.font = `800 ${nameLayout.fontSize}px ${FONT_STACK}`;
  for (let i = 0; i < nameLayout.lines.length; i += 1) {
    ctx.fillText(nameLayout.lines[i], centerX, cursorY + i * lineH);
  }
  ctx.restore();

  cursorY += nameBlockH + gapAfterName;

  if (hasOrig) {
    const origText = formatRupiah(item.originalPrice);
    drawStrikethroughText(ctx, origText, centerX, cursorY + 12, {
      font: `700 ${isCompact ? 26 : 30}px ${FONT_STACK}`,
      color: palette.text3,
      align: 'center',
    });
    cursorY += origStep;
  }

  // Big primary price pill
  ctx.save();
  ctx.font = `800 ${priceSize}px ${FONT_STACK}`;
  const priceWidth = ctx.measureText(priceText).width;
  ctx.font = `700 26px ${FONT_STACK}`;
  const unitWidth = unitLabel ? ctx.measureText(unitLabel).width : 0;
  const pillW = Math.min(w - 64, priceWidth + unitWidth + 68);
  const pillX = centerX - pillW / 2;
  const pillY = cursorY;

  fillRoundedRect(ctx, pillX, pillY, pillW, pillH, 20, {
    fill: isOutOfStock ? palette.text3 : palette.primary,
  });

  ctx.fillStyle = palette.surface;
  ctx.textBaseline = 'middle';
  const totalTextW = priceWidth + unitWidth;
  const textStartX = centerX - totalTextW / 2;
  ctx.textAlign = 'left';
  ctx.font = `800 ${priceSize}px ${FONT_STACK}`;
  ctx.fillText(priceText, textStartX, pillY + pillH / 2 + 2);
  if (unitLabel) {
    ctx.font = `700 26px ${FONT_STACK}`;
    ctx.fillText(
      unitLabel,
      textStartX + priceWidth,
      pillY + pillH / 2 + 5
    );
  }
  ctx.restore();

  cursorY += pillH + gapBeforeBadges;

  if (badgesRowCount > 0 && cursorY + 34 <= y + h) {
    if (hasSavings && hasLimit) {
      if (badgesRowCount === 1) {
        const startX = centerX - (sW + badgeGap + lW) / 2;
        drawBadgePill(ctx, savingsText, startX, cursorY + 18, {
          bg: palette.okSoft,
          color: palette.ok,
          border: palette.ok,
          fontSize: 20,
          minFontSize: 13,
          weight: 800,
          height: 36,
          padX: 20,
          maxWidth: sW + 4,
          align: 'left',
        });
        drawPurchaseLimitPill(
          ctx,
          item.purchaseLimitLabel,
          startX + sW + badgeGap,
          cursorY + 18,
          palette,
          {
            fontSize: 20,
            minFontSize: 13,
            height: 36,
            padX: 20,
            maxWidth: lW + 4,
            align: 'left',
          }
        );
      } else {
        drawBadgePill(ctx, savingsText, centerX, cursorY + 18, {
          bg: palette.okSoft,
          color: palette.ok,
          border: palette.ok,
          fontSize: 20,
          weight: 800,
          height: 36,
          padX: 20,
          maxWidth: w - 80,
        });
        if (cursorY + 44 + 34 <= y + h) {
          drawPurchaseLimitPill(
            ctx,
            item.purchaseLimitLabel,
            centerX,
            cursorY + 62,
            palette,
            {
              fontSize: 20,
              minFontSize: 13,
              height: 36,
              padX: 20,
              maxWidth: w - 80,
              align: 'center',
            }
          );
        }
      }
    } else if (hasSavings) {
      drawBadgePill(ctx, savingsText, centerX, cursorY + 18, {
        bg: palette.okSoft,
        color: palette.ok,
        border: palette.ok,
        fontSize: 20,
        weight: 800,
        height: 36,
        padX: 20,
        maxWidth: w - 80,
      });
    } else {
      drawPurchaseLimitPill(
        ctx,
        item.purchaseLimitLabel,
        centerX,
        cursorY + 18,
        palette,
        {
          fontSize: 20,
          minFontSize: 13,
          height: 36,
          padX: 20,
          maxWidth: w - 80,
          align: 'center',
        }
      );
    }
  }
}

function measureVerticalGridCardText(ctx, rect, item) {
  const { w, h } = rect;
  const hasLimit = Boolean(item.purchaseLimitLabel);
  const hasOrig = item.originalPrice > item.price;
  const isDenseCard = h < 265;
  const isTightCard = h < 340;
  const isCompactCard = h < 380;
  const pad = isDenseCard
    ? hasLimit
      ? 9
      : 11
    : isTightCard
      ? hasLimit
        ? 10
        : 12
      : 16;
  const innerW = Math.max(80, w - pad * 2);
  const availH = Math.max(90, h - pad * 2);
  const imgPad = isDenseCard ? 4 : isTightCard ? 6 : 10;

  const nameLayout = fitWrappedText(ctx, item.name, {
    weight: 800,
    startSize:
      h > 440
        ? hasLimit
          ? 27
          : 29
        : h >= 340
          ? hasLimit
            ? 24
            : 26
          : h >= 265
            ? hasLimit
              ? 20
              : 22
            : hasLimit
              ? 17
              : 19,
    minSize: isDenseCard ? 13 : isTightCard ? 15 : 18,
    maxWidth: innerW,
    maxLines: 2,
  });
  const lineH = Math.round(
    nameLayout.fontSize *
      (isDenseCard ? 1.08 : hasLimit && isTightCard ? 1.1 : 1.14)
  );
  const nameH = (nameLayout.lines.length - 1) * lineH + nameLayout.fontSize;

  const limitPillH = hasLimit
    ? isDenseCard
      ? 18
      : isTightCard
        ? 22
        : h > 420
          ? 28
          : 25
    : 0;
  const origFontSize = hasOrig
    ? isDenseCard
      ? 13
      : isTightCard
        ? 16
        : isCompactCard
          ? 18
          : 20
    : 0;

  const priceText = formatRupiah(item.price);
  const inlineUnit = Boolean(item.unit && isDenseCard);
  const unitReserve = inlineUnit ? Math.min(48, innerW * 0.24) : 0;
  const priceSize = fitTextSize(ctx, priceText, {
    weight: 800,
    startSize:
      h > 440
        ? hasLimit
          ? 35
          : 38
        : h >= 340
          ? 32
          : h >= 265
            ? hasLimit
              ? 26
              : 29
            : hasLimit
              ? 21
              : 24,
    minSize: isDenseCard ? 16 : isTightCard ? 18 : 22,
    maxWidth: Math.max(70, innerW - unitReserve),
  });
  const separateUnitFont =
    item.unit && !inlineUnit ? (isTightCard ? 16 : 19) : 0;

  const gapNameToLimit = hasLimit
    ? isDenseCard
      ? 4
      : isTightCard
        ? 6
        : 8
    : 0;
  const gapBeforeOrig = hasOrig
    ? isDenseCard
      ? 3
      : isTightCard
        ? 5
        : 8
    : 0;
  const gapBeforePrice = isDenseCard
    ? hasOrig
      ? 2
      : 5
    : isTightCard
      ? hasOrig
        ? 3
        : 8
      : hasOrig
        ? 4
        : 10;
  const gapPriceToUnit = separateUnitFont ? (isTightCard ? 3 : 4) : 0;

  const textBaseH =
    nameH + limitPillH + origFontSize + priceSize + separateUnitFont;
  const textGapsH =
    gapNameToLimit + gapBeforeOrig + gapBeforePrice + gapPriceToUnit;
  const textStackH = textBaseH + textGapsH;
  const photoToTextGap = isDenseCard ? 7 : isTightCard ? 10 : 12;

  return {
    hasLimit,
    hasOrig,
    isDenseCard,
    isTightCard,
    pad,
    innerW,
    availH,
    imgPad,
    nameLayout,
    lineH,
    nameH,
    limitPillH,
    origFontSize,
    priceText,
    inlineUnit,
    priceSize,
    separateUnitFont,
    gapNameToLimit,
    gapBeforeOrig,
    gapBeforePrice,
    gapPriceToUnit,
    textStackH,
    photoToTextGap,
  };
}

function computeVerticalIdealPhotoStageH(image, innerW, imgPad, maxPhotoH) {
  if (image && image.width && image.height) {
    const availImgW = Math.max(16, innerW - imgPad * 2);
    const availImgH = Math.max(16, maxPhotoH - imgPad * 2);
    const scale = Math.min(availImgW / image.width, availImgH / image.height);
    const drawnPhotoH = image.height * scale;
    return Math.min(
      maxPhotoH,
      Math.max(40, Math.round(drawnPhotoH + imgPad * 2))
    );
  }
  return Math.min(maxPhotoH, Math.round(innerW * 0.68));
}

function drawGridProductCard(
  ctx,
  rect,
  item,
  image,
  palette,
  styleId,
  rowAlignment = null
) {
  const { x, y, w, h, variant } = rect;
  const isHorizontal = variant === 'horizontal' || (!variant && w > h * 1.3);

  fillRoundedRect(ctx, x, y, w, h, 24, {
    fill: palette.surface,
    stroke:
      styleId === 'red-spotlight'
        ? palette.surface
        : styleId === 'price-burst'
          ? palette.primaryTint
          : palette.border,
    lineWidth: 2,
  });

  if (isHorizontal) {
    const isHalfHoriz = w < 560;
    const pad = h < 200 ? 14 : isHalfHoriz ? 16 : 18;
    const availH = Math.max(60, h - pad * 2);
    const isCompactHoriz = h < 310 || isHalfHoriz;
    const isWideHeroHoriz = !isCompactHoriz && w > 700;
    const isTallWideHoriz = isWideHeroHoriz && h >= 380;
    const maxImgByW = Math.round(
      w * (isWideHeroHoriz ? 0.44 : isHalfHoriz ? 0.37 : 0.42)
    );
    const imgW = Math.min(maxImgByW, Math.round(availH * 1.04));
    const imgH = availH;
    const imgX = x + pad;
    const imgY = y + pad;

    fillRoundedRect(ctx, imgX, imgY, imgW, imgH, 18, {
      fill: palette.surface,
    });
    const isOutOfStock = item.stockStatus === 'habis';
    if (image) {
      drawContainImage(ctx, image, imgX, imgY, imgW, imgH, 10, 0.5, {
        grayscale: isOutOfStock,
      });
    } else {
      drawProductPlaceholder(ctx, imgX, imgY, imgW, imgH, palette);
    }
    if (isOutOfStock) {
      drawOutOfStockWatermark(ctx, imgX, imgY, imgW, imgH, palette, 16);
    }

    if (item.discountPercent > 0) {
      const badgeRadius = Math.min(34, Math.max(24, Math.round(imgW * 0.16)));
      drawDiscountCircleBadge(
        ctx,
        item.discountPercent,
        imgX + imgW - badgeRadius - 4,
        imgY + badgeRadius + 4,
        badgeRadius,
        palette,
        { muted: isOutOfStock }
      );
    }

    const textGap = isWideHeroHoriz ? 32 : isHalfHoriz ? 14 : 20;
    const rightMargin = isHalfHoriz ? 16 : 24;
    const textX = imgX + imgW + textGap;
    const textW = Math.max(100, x + w - textX - rightMargin);
    const hasLimit = Boolean(item.purchaseLimitLabel);
    const hasOrig = item.originalPrice > item.price;

    const statusPrefix =
      item.stockStatus === 'pre-order'
        ? 'PRE-ORDER'
        : item.stockStatus === 'habis'
          ? 'HABIS'
          : '';
    const tagParts = isHalfHoriz
      ? [statusPrefix].filter(Boolean)
      : [statusPrefix, item.categoryName].filter(Boolean);
    const tagText = tagParts.join(' · ');
    const tagFontSize = tagText
      ? isCompactHoriz
        ? 17
        : isTallWideHoriz
          ? 22
          : 20
      : 0;

    const nameLayout = fitWrappedText(ctx, item.name, {
      weight: 800,
      startSize: isCompactHoriz
        ? hasLimit
          ? 24
          : 28
        : isTallWideHoriz
          ? 46
          : w > 700
            ? 42
            : 32,
      minSize: isCompactHoriz ? 18 : 22,
      maxWidth: textW,
      maxLines: 2,
    });
    const lineH = Math.round(
      nameLayout.fontSize * (isCompactHoriz ? 1.12 : 1.15)
    );
    const nameH = (nameLayout.lines.length - 1) * lineH + nameLayout.fontSize;
    const limitH = hasLimit ? (isCompactHoriz ? 24 : isTallWideHoriz ? 34 : 30) : 0;
    const origFontSize = hasOrig
      ? isCompactHoriz
        ? 20
        : isTallWideHoriz
          ? 28
          : 24
      : 0;

    const priceStr = formatRupiah(item.price);
    const priceSize = fitTextSize(ctx, priceStr, {
      weight: 800,
      startSize: isCompactHoriz ? 34 : isTallWideHoriz ? 58 : w > 700 ? 52 : 42,
      minSize: isCompactHoriz ? 22 : 28,
      maxWidth: textW,
    });
    const unitFontSize = item.unit
      ? isCompactHoriz
        ? 18
        : isTallWideHoriz
          ? 24
          : 22
      : 0;

    let gapAfterTag = tagText ? (isCompactHoriz ? 6 : isTallWideHoriz ? 12 : 10) : 0;
    let gapAfterName = hasLimit
      ? isCompactHoriz
        ? 8
        : isTallWideHoriz
          ? 14
          : 12
      : hasOrig
        ? isCompactHoriz
          ? 6
          : 10
        : isCompactHoriz
          ? 10
          : 14;
    let gapAfterLimit = hasLimit
      ? hasOrig
        ? isCompactHoriz
          ? 6
          : 10
        : isCompactHoriz
          ? 8
          : 14
      : 0;
    let gapAfterOrig = hasOrig ? (isCompactHoriz ? 4 : 6) : 0;
    let gapBeforeUnit = unitFontSize ? (isCompactHoriz ? 4 : 7) : 0;

    const contentH =
      tagFontSize + nameH + limitH + origFontSize + priceSize + unitFontSize;
    const gapsH =
      gapAfterTag +
      gapAfterName +
      gapAfterLimit +
      gapAfterOrig +
      gapBeforeUnit;
    if (contentH + gapsH > availH && gapsH > 0) {
      const scale = Math.max(0, (availH - contentH) / gapsH);
      gapAfterTag = Math.floor(gapAfterTag * scale);
      gapAfterName = Math.floor(gapAfterName * scale);
      gapAfterLimit = Math.floor(gapAfterLimit * scale);
      gapAfterOrig = Math.floor(gapAfterOrig * scale);
      gapBeforeUnit = Math.floor(gapBeforeUnit * scale);
    }

    const totalTextH =
      contentH +
      gapAfterTag +
      gapAfterName +
      gapAfterLimit +
      gapAfterOrig +
      gapBeforeUnit;
    let curY = y + pad + Math.max(0, Math.round((availH - totalTextH) / 2));

    if (tagText) {
      ctx.save();
      ctx.font = `700 ${tagFontSize}px ${FONT_STACK}`;
      ctx.fillStyle =
        item.stockStatus === 'pre-order' ? palette.warn : palette.text3;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText(tagText, textX, curY, textW);
      ctx.restore();
      curY += tagFontSize + gapAfterTag;
    }

    ctx.save();
    ctx.fillStyle = palette.text;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.font = `800 ${nameLayout.fontSize}px ${FONT_STACK}`;
    for (let i = 0; i < nameLayout.lines.length; i += 1) {
      ctx.fillText(nameLayout.lines[i], textX, curY + i * lineH, textW);
    }
    ctx.restore();
    curY += nameH + gapAfterName;

    if (hasLimit) {
      drawPurchaseLimitPill(
        ctx,
        item.purchaseLimitLabel,
        textX,
        curY + limitH / 2,
        palette,
        {
          fontSize: isCompactHoriz ? 13 : isTallWideHoriz ? 17 : 15,
          minFontSize: 10,
          height: limitH,
          padX: isCompactHoriz ? 10 : 15,
          maxWidth: textW,
          align: 'left',
        }
      );
      curY += limitH + gapAfterLimit;
    }

    if (hasOrig) {
      drawStrikethroughText(
        ctx,
        formatRupiah(item.originalPrice),
        textX,
        curY + origFontSize / 2,
        {
          font: `700 ${origFontSize}px ${FONT_STACK}`,
          color: palette.text3,
          align: 'left',
        }
      );
      curY += origFontSize + gapAfterOrig;
    }

    ctx.save();
    ctx.fillStyle = isOutOfStock ? palette.text3 : palette.primary;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.font = `800 ${priceSize}px ${FONT_STACK}`;
    ctx.fillText(priceStr, textX, curY, textW);
    ctx.restore();

    if (item.unit) {
      curY += priceSize + gapBeforeUnit;
      ctx.save();
      ctx.fillStyle = palette.text2;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.font = `600 ${unitFontSize}px ${FONT_STACK}`;
      ctx.fillText(`per ${item.unit}`, textX, curY, textW);
      ctx.restore();
    }
    return;
  }

  // Vertical card: measure text stack (shared per row when aligned) and fit uniform shelf-aligned photo zone
  const metrics =
    rowAlignment?.metrics || measureVerticalGridCardText(ctx, rect, item);
  const {
    hasLimit,
    hasOrig,
    isDenseCard,
    isTightCard,
    pad,
    innerW,
    availH,
    imgPad,
    nameLayout,
    lineH,
    nameH,
    limitPillH,
    origFontSize,
    priceText,
    inlineUnit,
    priceSize,
    separateUnitFont,
    gapNameToLimit,
    gapBeforeOrig,
    gapBeforePrice,
    gapPriceToUnit,
    textStackH,
    photoToTextGap,
  } = metrics;
  const centerX = x + w / 2;

  const effectiveTextBudget = Math.max(
    textStackH,
    Number(rowAlignment?.rowTextBudget) || 0
  );
  const maxPhotoH = Math.max(48, availH - photoToTextGap - effectiveTextBudget);

  const idealPhotoStageH = computeVerticalIdealPhotoStageH(
    image,
    innerW,
    imgPad,
    maxPhotoH
  );
  const photoStageH = Math.min(
    maxPhotoH,
    Math.max(idealPhotoStageH, Number(rowAlignment?.rowPhotoStageH) || 0)
  );

  const totalContentH = photoStageH + photoToTextGap + effectiveTextBudget;
  const groupTopY =
    y + pad + Math.max(0, Math.round((availH - totalContentH) / 2));
  const imgX = x + pad;
  const imgY = groupTopY;

  fillRoundedRect(
    ctx,
    imgX,
    imgY,
    innerW,
    photoStageH,
    isTightCard ? 14 : 18,
    { fill: palette.surface }
  );
  const isOutOfStock = item.stockStatus === 'habis';
  if (image) {
    drawContainImage(ctx, image, imgX, imgY, innerW, photoStageH, imgPad, 1, {
      grayscale: isOutOfStock,
    });
  } else {
    drawProductPlaceholder(ctx, imgX, imgY, innerW, photoStageH, palette);
  }
  if (isOutOfStock) {
    drawOutOfStockWatermark(ctx, imgX, imgY, innerW, photoStageH, palette, 14);
  }

  if (item.stockStatus === 'pre-order') {
    drawBadgePill(ctx, 'PRE-ORDER', x + pad + 2, y + pad + (isDenseCard ? 11 : 14), {
      bg: palette.warnSoft,
      color: palette.warn,
      border: palette.warn,
      borderWidth: 1.5,
      fontSize: isDenseCard ? 10 : 12,
      minFontSize: 9,
      height: isDenseCard ? 20 : 24,
      padX: isDenseCard ? 8 : 10,
      maxWidth: innerW * 0.65,
      align: 'left',
    });
  }

  if (item.discountPercent > 0) {
    const badgeRadius = isDenseCard
      ? 22
      : w < 340 || isTightCard
        ? 26
        : 32;
    drawDiscountCircleBadge(
      ctx,
      item.discountPercent,
      x + w - pad - badgeRadius,
      y + pad + badgeRadius,
      badgeRadius,
      palette,
      { muted: isOutOfStock }
    );
  }

  let curY = groupTopY + photoStageH + photoToTextGap;

  ctx.save();
  ctx.fillStyle = palette.text;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.font = `800 ${nameLayout.fontSize}px ${FONT_STACK}`;
  for (let i = 0; i < nameLayout.lines.length; i += 1) {
    ctx.fillText(nameLayout.lines[i], centerX, curY + i * lineH, innerW);
  }
  ctx.restore();
  curY += nameH;

  if (hasLimit) {
    curY += gapNameToLimit;
    drawPurchaseLimitPill(
      ctx,
      item.purchaseLimitLabel,
      centerX,
      curY + limitPillH / 2,
      palette,
      {
        fontSize: isDenseCard ? 10 : isTightCard ? 12 : h > 420 ? 15 : 13,
        minFontSize: 9,
        height: limitPillH,
        padX: isDenseCard ? 7 : isTightCard ? 10 : 14,
        maxWidth: innerW,
        align: 'center',
      }
    );
    curY += limitPillH;
  }

  if (hasOrig) {
    curY += gapBeforeOrig;
    drawStrikethroughText(
      ctx,
      formatRupiah(item.originalPrice),
      centerX,
      curY + origFontSize / 2,
      {
        font: `700 ${origFontSize}px ${FONT_STACK}`,
        color: palette.text3,
        align: 'center',
      }
    );
    curY += origFontSize;
  }

  curY += gapBeforePrice;

  if (inlineUnit) {
    const unitStr = ` / ${item.unit}`;
    const unitSize = 13;
    ctx.save();
    ctx.font = `800 ${priceSize}px ${FONT_STACK}`;
    const pW = ctx.measureText(priceText).width;
    ctx.font = `600 ${unitSize}px ${FONT_STACK}`;
    const uW = ctx.measureText(unitStr).width;
    if (pW + uW + 2 <= innerW) {
      const startX = centerX - (pW + uW) / 2;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillStyle = isOutOfStock ? palette.text3 : palette.primary;
      ctx.font = `800 ${priceSize}px ${FONT_STACK}`;
      ctx.fillText(priceText, startX, curY);
      ctx.fillStyle = palette.text2;
      ctx.font = `600 ${unitSize}px ${FONT_STACK}`;
      ctx.fillText(
        unitStr,
        startX + pW,
        curY + Math.max(1, priceSize - unitSize - 2)
      );
    } else {
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillStyle = isOutOfStock ? palette.text3 : palette.primary;
      ctx.font = `800 ${priceSize}px ${FONT_STACK}`;
      ctx.fillText(priceText, centerX, curY, innerW);
    }
    ctx.restore();
  } else {
    ctx.save();
    ctx.fillStyle = isOutOfStock ? palette.text3 : palette.primary;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.font = `800 ${priceSize}px ${FONT_STACK}`;
    ctx.fillText(priceText, centerX, curY, innerW);

    if (separateUnitFont > 0) {
      ctx.fillStyle = palette.text2;
      ctx.font = `600 ${separateUnitFont}px ${FONT_STACK}`;
      ctx.fillText(
        `per ${item.unit}`,
        centerX,
        curY + priceSize + gapPriceToUnit,
        innerW
      );
    }
    ctx.restore();
  }
}

function drawBrochureProductCard(ctx, rect, item, image, palette, styleId) {
  const { x, y, w, h, variant } = rect;
  const isWide = variant === 'brochure-wide' || w > 700;
  const isUltraCompact = h < 120;
  const hasLimit = Boolean(item.purchaseLimitLabel);
  const radius = isUltraCompact ? 16 : 20;

  fillRoundedRect(ctx, x, y, w, h, radius, {
    fill: palette.surface,
    stroke:
      styleId === 'red-spotlight'
        ? palette.surface
        : styleId === 'price-burst'
          ? palette.primaryTint
          : palette.border,
    lineWidth: 2,
  });

  const pad = isUltraCompact
    ? hasLimit
      ? 7
      : 9
    : h < 150
      ? hasLimit
        ? 10
        : 12
      : h >= 220
        ? 20
        : 16;
  const thumbRatio = isWide
    ? h >= 320
      ? 0.28
      : h >= 245
        ? 0.25
        : 0.22
    : h >= 245
      ? 0.37
      : h >= 195
        ? 0.35
        : 0.32;
  const maxThumbByW = Math.round(w * thumbRatio);
  const thumbSize = Math.max(48, Math.min(maxThumbByW, Math.round(h - pad * 2)));
  const imgX = x + pad;
  const imgY = y + (h - thumbSize) / 2;

  fillRoundedRect(ctx, imgX, imgY, thumbSize, thumbSize, isUltraCompact ? 12 : 14, {
    fill: palette.surface,
  });
  const isOutOfStock = item.stockStatus === 'habis';
  if (image) {
    drawContainImage(
      ctx,
      image,
      imgX,
      imgY,
      thumbSize,
      thumbSize,
      isUltraCompact ? 2 : 4,
      0.5,
      { grayscale: isOutOfStock }
    );
  } else {
    drawProductPlaceholder(ctx, imgX, imgY, thumbSize, thumbSize, palette);
  }
  if (isOutOfStock) {
    drawOutOfStockWatermark(
      ctx,
      imgX,
      imgY,
      thumbSize,
      thumbSize,
      palette,
      isUltraCompact ? 10 : 12
    );
  }

  const textX = imgX + thumbSize + (isUltraCompact ? 16 : 24);
  const textRight = x + w - (isUltraCompact ? 12 : 16);
  const textW = Math.max(80, textRight - textX);
  const availTopY = y + pad;
  const availH = Math.max(40, h - pad * 2);

  const priceText = formatRupiah(item.price);
  const unitText = item.unit ? ` / ${item.unit}` : '';
  const hasDiscount = item.originalPrice > item.price && item.discountPercent > 0;
  const origText = item.originalPrice > item.price ? formatRupiah(item.originalPrice) : '';

  if (isUltraCompact) {
    let nameLayout = fitWrappedText(ctx, item.name, {
      weight: 800,
      startSize: hasLimit ? 17 : 19,
      minSize: hasLimit ? 13 : 15,
      maxWidth: textW,
      maxLines: 2,
    });
    if (
      hasLimit &&
      nameLayout.lines.length >= 2 &&
      nameLayout.fontSize > 14 &&
      h < 105
    ) {
      nameLayout = fitWrappedText(ctx, item.name, {
        weight: 800,
        startSize: 14,
        minSize: 13,
        maxWidth: textW,
        maxLines: 2,
      });
    }

    const lineH = Math.round(nameLayout.fontSize * (hasLimit ? 1.08 : 1.12));
    const nameH = (nameLayout.lines.length - 1) * lineH + nameLayout.fontSize;
    const limitPillH = hasLimit ? 18 : 0;
    const pillH = 22;
    const pillLabel = `-${item.discountPercent}%`;
    let pillW = 0;
    if (hasDiscount) {
      ctx.save();
      pillW = measureBadgePill(ctx, pillLabel, {
        fontSize: 13,
        minFontSize: 10,
        weight: 800,
        padX: 9,
        maxWidth: 96,
      }).pillWidth;
      ctx.restore();
    }

    const availPriceRowW = Math.max(60, textW - (pillW > 0 ? pillW + 8 : 0));
    const priceSize = fitTextSize(ctx, priceText, {
      weight: 800,
      startSize: hasLimit ? 20 : 23,
      minSize: hasLimit ? 16 : 18,
      maxWidth: availPriceRowW,
    });
    const priceRowH = Math.max(priceSize, hasDiscount ? pillH : 0);

    let gapNameToLimit = hasLimit ? 3 : 0;
    let gapBeforePrice = hasLimit ? 3 : 7;
    const contentH = nameH + limitPillH + priceRowH;
    const gapsH = gapNameToLimit + gapBeforePrice;
    if (contentH + gapsH > availH && gapsH > 0) {
      const scale = Math.max(0, (availH - contentH) / gapsH);
      gapNameToLimit = Math.floor(gapNameToLimit * scale);
      gapBeforePrice = Math.floor(gapBeforePrice * scale);
    }

    const totalH = contentH + gapNameToLimit + gapBeforePrice;
    let curY = availTopY + Math.max(0, Math.floor((availH - totalH) / 2));

    ctx.save();
    ctx.fillStyle = palette.text;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.font = `800 ${nameLayout.fontSize}px ${FONT_STACK}`;
    for (let i = 0; i < nameLayout.lines.length; i += 1) {
      ctx.fillText(nameLayout.lines[i], textX, curY + i * lineH, textW);
    }
    ctx.restore();
    curY += nameH;

    if (hasLimit) {
      curY += gapNameToLimit;
      drawPurchaseLimitPill(
        ctx,
        item.purchaseLimitLabel,
        textX,
        curY + limitPillH / 2,
        palette,
        {
          fontSize: 11,
          minFontSize: 9,
          height: limitPillH,
          padX: 7,
          maxWidth: textW,
          align: 'left',
        }
      );
      curY += limitPillH;
    }

    curY += gapBeforePrice;
    const priceCenterY = curY + priceRowH / 2;

    if (hasDiscount) {
      drawBadgePill(ctx, pillLabel, textRight, priceCenterY, {
        bg: isOutOfStock ? palette.surfaceMuted : palette.primarySoft,
        color: isOutOfStock ? palette.text2 : palette.primary,
        border: isOutOfStock ? palette.border : palette.primaryTint,
        fontSize: 13,
        weight: 800,
        padX: 9,
        height: pillH,
        maxWidth: 96,
        align: 'right',
      });
    }

    ctx.save();
    ctx.font = `800 ${priceSize}px ${FONT_STACK}`;
    ctx.fillStyle = isOutOfStock ? palette.text3 : palette.primary;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(priceText, textX, priceCenterY, availPriceRowW);
    let cursorX = textX + Math.min(ctx.measureText(priceText).width, availPriceRowW);

    if (unitText) {
      ctx.font = `600 14px ${FONT_STACK}`;
      const unitW = ctx.measureText(unitText).width;
      if (cursorX + 2 + unitW <= textX + availPriceRowW) {
        ctx.fillStyle = palette.text2;
        ctx.fillText(unitText, cursorX + 2, priceCenterY + 1);
        cursorX += 2 + unitW;
      }
    }

    if (origText) {
      ctx.font = `600 14px ${FONT_STACK}`;
      const origW = ctx.measureText(origText).width;
      if (cursorX + 8 + origW <= textX + availPriceRowW) {
        drawStrikethroughText(ctx, origText, cursorX + 8, priceCenterY + 1, {
          font: `600 14px ${FONT_STACK}`,
          color: palette.text3,
          align: 'left',
        });
      }
    }
    ctx.restore();
    return;
  }

  // Spacious brochure row (h >= 120): stack metadata, title, limit, and price cohesively
  // and center the text stack vertically so tall cards (5-7 items / story) do not leave gaps.
  const metaLabel =
    item.stockStatus === 'pre-order'
      ? 'PRE-ORDER'
      : item.stockStatus === 'habis'
        ? 'HABIS'
        : item.categoryName;
  let showMetaLine =
    Boolean(metaLabel) &&
    (isWide ? h >= 150 : hasLimit ? h >= 200 : h >= 175);
  const metaFontSize = h >= 245 ? 20 : h >= 180 ? 18 : 16;

  const nameStartSize =
    h >= 320 && isWide
      ? hasLimit
        ? 38
        : 42
      : h >= 245
        ? isWide
          ? hasLimit
            ? 34
            : 38
          : hasLimit
            ? 28
            : 30
        : h >= 200
          ? isWide
            ? hasLimit
              ? 28
              : 32
            : hasLimit
              ? 24
              : 27
          : h >= 180
            ? hasLimit
              ? 23
              : 26
            : h >= 145
              ? hasLimit
                ? 20
                : 23
              : hasLimit
                ? 17
                : 21;
  const nameMinSize =
    h >= 245
      ? isWide
        ? hasLimit
          ? 24
          : 26
        : hasLimit
          ? 19
          : 21
      : h >= 200
        ? isWide
          ? hasLimit
            ? 20
            : 22
          : hasLimit
            ? 17
            : 19
        : hasLimit
          ? 14
          : 17;

  const nameLayout = fitWrappedText(ctx, item.name, {
    weight: 800,
    startSize: nameStartSize,
    minSize: nameMinSize,
    maxWidth: textW,
    maxLines: 2,
  });
  const lineH = Math.round(
    nameLayout.fontSize * (hasLimit && h < 175 ? 1.08 : 1.14)
  );
  const nameH = (nameLayout.lines.length - 1) * lineH + nameLayout.fontSize;

  const limitPillH = hasLimit ? (h >= 245 ? 28 : h >= 170 ? 24 : 19) : 0;
  const origFontSize = origText
    ? h >= 245
      ? 21
      : h >= 170
        ? 18
        : hasLimit
          ? 14
          : 16
    : 0;

  const pillH = h >= 245 ? 34 : h >= 165 ? 30 : 26;
  const pillFontSize = h >= 245 ? 17 : h >= 165 ? 16 : 14;
  const pillLabel = isWide
    ? `HEMAT ${item.discountPercent}%`
    : `-${item.discountPercent}%`;
  let pillW = 0;
  if (hasDiscount) {
    ctx.save();
    pillW = measureBadgePill(ctx, pillLabel, {
      fontSize: pillFontSize,
      minFontSize: 11,
      weight: 800,
      padX: 12,
      maxWidth: 150,
    }).pillWidth;
    ctx.restore();
  }

  const availPriceW = Math.max(80, textW - (pillW > 0 ? pillW + 10 : 0));
  const unitReserve = unitText ? Math.min(54, availPriceW * 0.24) : 0;
  const priceMaxFitW = Math.max(70, availPriceW - unitReserve);
  const priceStartSize =
    h >= 320 && isWide
      ? hasLimit
        ? 44
        : 48
      : h >= 245
        ? isWide
          ? hasLimit
            ? 40
            : 44
          : hasLimit
            ? 34
            : 38
        : h >= 200
          ? isWide
            ? hasLimit
              ? 34
              : 38
            : hasLimit
              ? 31
              : 34
          : h >= 180
            ? hasLimit
              ? 31
              : 34
            : h >= 145
              ? hasLimit
                ? 26
                : 29
              : hasLimit
                ? 22
                : 25;
  const priceMinSize = h >= 245 ? (hasLimit ? 24 : 26) : hasLimit ? 18 : 20;
  const priceSize = fitTextSize(ctx, priceText, {
    weight: 800,
    startSize: priceStartSize,
    minSize: priceMinSize,
    maxWidth: priceMaxFitW,
  });
  const priceRowH = Math.max(priceSize, hasDiscount ? pillH : 0);

  const baseContentH = nameH + limitPillH + origFontSize + priceRowH;
  const gapCountWithMeta = 2 + (hasLimit ? 1 : 0) + (origText ? 1 : 0);
  if (
    showMetaLine &&
    baseContentH + metaFontSize + gapCountWithMeta * 3 > availH
  ) {
    showMetaLine = false;
  }

  let gapAfterMeta = showMetaLine ? (h >= 245 ? 8 : 5) : 0;
  let gapBeforeLimit = hasLimit ? (h >= 245 ? 10 : h >= 170 ? 7 : 4) : 0;
  let gapBeforeOrig = origText
    ? h >= 245
      ? 14
      : h >= 170
        ? 10
        : hasLimit
          ? 5
          : 7
    : 0;
  let gapBeforePrice = origText
    ? h >= 245
      ? 6
      : h >= 170
        ? 4
        : 3
    : h >= 245
      ? 16
      : h >= 200
        ? 12
        : h >= 170
          ? 9
          : 6;

  const contentH = baseContentH + (showMetaLine ? metaFontSize : 0);
  const gapsH = gapAfterMeta + gapBeforeLimit + gapBeforeOrig + gapBeforePrice;
  if (contentH + gapsH > availH && gapsH > 0) {
    const scale = Math.max(0, (availH - contentH) / gapsH);
    gapAfterMeta = Math.floor(gapAfterMeta * scale);
    gapBeforeLimit = Math.floor(gapBeforeLimit * scale);
    gapBeforeOrig = Math.floor(gapBeforeOrig * scale);
    gapBeforePrice = Math.floor(gapBeforePrice * scale);
  }

  const totalH =
    contentH + gapAfterMeta + gapBeforeLimit + gapBeforeOrig + gapBeforePrice;
  let curY = availTopY + Math.max(0, Math.round((availH - totalH) / 2));

  if (showMetaLine) {
    ctx.save();
    ctx.font = `700 ${metaFontSize}px ${FONT_STACK}`;
    ctx.fillStyle =
      item.stockStatus === 'pre-order' ? palette.warn : palette.text3;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(metaLabel, textX, curY, textW);
    ctx.restore();
    curY += metaFontSize + gapAfterMeta;
  }

  ctx.save();
  ctx.fillStyle = palette.text;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.font = `800 ${nameLayout.fontSize}px ${FONT_STACK}`;
  for (let i = 0; i < nameLayout.lines.length; i += 1) {
    ctx.fillText(nameLayout.lines[i], textX, curY + i * lineH, textW);
  }
  ctx.restore();
  curY += nameH;

  if (hasLimit) {
    curY += gapBeforeLimit;
    drawPurchaseLimitPill(
      ctx,
      item.purchaseLimitLabel,
      textX,
      curY + limitPillH / 2,
      palette,
      {
        fontSize: h >= 245 ? 15 : h >= 170 ? 13 : 11,
        minFontSize: 9,
        height: limitPillH,
        padX: h >= 245 ? 12 : h >= 170 ? 10 : 8,
        maxWidth: textW,
        align: 'left',
      }
    );
    curY += limitPillH;
  }

  if (origText) {
    curY += gapBeforeOrig;
    drawStrikethroughText(ctx, origText, textX, curY + origFontSize / 2, {
      font: `700 ${origFontSize}px ${FONT_STACK}`,
      color: palette.text3,
      align: 'left',
    });
    curY += origFontSize;
  }

  curY += gapBeforePrice;
  const priceRowCenterY = curY + priceRowH / 2;
  const priceTopY = priceRowCenterY - priceSize / 2;

  if (hasDiscount) {
    drawBadgePill(ctx, pillLabel, textRight, priceRowCenterY, {
      bg: isOutOfStock ? palette.surfaceMuted : palette.primarySoft,
      color: isOutOfStock ? palette.text2 : palette.primary,
      border: isOutOfStock ? palette.border : palette.primaryTint,
      fontSize: pillFontSize,
      weight: 800,
      padX: 12,
      height: pillH,
      maxWidth: 150,
      align: 'right',
    });
  }

  ctx.save();
  ctx.fillStyle = isOutOfStock ? palette.text3 : palette.primary;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.font = `800 ${priceSize}px ${FONT_STACK}`;
  ctx.fillText(priceText, textX, priceTopY, availPriceW);
  const drawnPriceW = Math.min(ctx.measureText(priceText).width, availPriceW);

  if (unitText) {
    const unitFontSize = h >= 245 ? 20 : h >= 170 ? 18 : 15;
    ctx.font = `600 ${unitFontSize}px ${FONT_STACK}`;
    const unitW = ctx.measureText(unitText).width;
    if (drawnPriceW + 4 + unitW <= availPriceW) {
      ctx.fillStyle = palette.text2;
      ctx.fillText(
        unitText,
        textX + drawnPriceW + 4,
        priceTopY + Math.max(2, priceSize - unitFontSize - 2)
      );
    }
  }
  ctx.restore();
}

function drawPosterProductBody(
  ctx,
  bodyRect,
  products,
  productImages,
  { formatId, styleId, layoutMode, palette, singleBoxRadius = 0, singleBoxBorder = null }
) {
  if (products.length <= 1) {
    const heroRect =
      products.length === 1
        ? computeProductCardRects(bodyRect, 1, formatId, layoutMode)[0] ||
          bodyRect
        : bodyRect;
    if (singleBoxRadius > 0) {
      fillRoundedRect(
        ctx,
        heroRect.x,
        heroRect.y,
        heroRect.w,
        heroRect.h,
        singleBoxRadius,
        {
          fill: palette.surface,
          stroke: singleBoxBorder,
          lineWidth: singleBoxBorder ? 2 : 0,
        }
      );
    }
    if (products.length === 1) {
      drawHeroProduct(ctx, heroRect, products[0], productImages[0] || null, palette);
    }
    return;
  }

  const rects = computeProductCardRects(
    bodyRect,
    products.length,
    formatId,
    layoutMode
  );

  // Synchronize vertical grid cards within the same row so product photo zones & titles align horizontally
  const rowAlignmentByIndex = new Map();
  const verticalRowMap = new Map();
  for (let i = 0; i < rects.length; i += 1) {
    const cardRect = rects[i];
    const isBrochure =
      cardRect.variant === 'brochure' || cardRect.variant === 'brochure-wide';
    const isHorizontal =
      cardRect.variant === 'horizontal' ||
      (!cardRect.variant && cardRect.w > cardRect.h * 1.3);
    if (isBrochure || isHorizontal) continue;

    const rowKey = `${Math.round(cardRect.y)}:${Math.round(cardRect.h)}`;
    if (!verticalRowMap.has(rowKey)) {
      verticalRowMap.set(rowKey, []);
    }
    verticalRowMap.get(rowKey).push(i);
  }

  for (const rowIndices of verticalRowMap.values()) {
    const metricsList = rowIndices.map((idx) =>
      measureVerticalGridCardText(ctx, rects[idx], products[idx])
    );
    const rowTextBudget = Math.max(...metricsList.map((m) => m.textStackH));
    const rowPhotoStageH = Math.max(
      ...rowIndices.map((idx, pos) => {
        const m = metricsList[pos];
        const maxPhotoH = Math.max(
          48,
          m.availH - m.photoToTextGap - rowTextBudget
        );
        return computeVerticalIdealPhotoStageH(
          productImages[idx] || null,
          m.innerW,
          m.imgPad,
          maxPhotoH
        );
      })
    );

    for (let pos = 0; pos < rowIndices.length; pos += 1) {
      rowAlignmentByIndex.set(rowIndices[pos], {
        metrics: metricsList[pos],
        rowTextBudget,
        rowPhotoStageH,
      });
    }
  }

  for (let i = 0; i < rects.length; i += 1) {
    const cardRect = rects[i];
    if (
      cardRect.variant === 'brochure' ||
      cardRect.variant === 'brochure-wide'
    ) {
      drawBrochureProductCard(
        ctx,
        cardRect,
        products[i],
        productImages[i] || null,
        palette,
        styleId
      );
    } else {
      drawGridProductCard(
        ctx,
        cardRect,
        products[i],
        productImages[i] || null,
        palette,
        styleId,
        rowAlignmentByIndex.get(i) || null
      );
    }
  }
}

function resolvePromoCooperativeName(village) {
  return (
    String(village?.business_name ?? '').trim() ||
    (formatCooperativeLogoLabel(village)
      ? `KDKMP ${formatCooperativeLogoLabel(village)}`
      : 'KDKMP Gresik')
  );
}

function resolvePromoScheduleLabel(village) {
  return formatOperatingScheduleSummary(
    village?.operating_hours,
    village?.opening_hour || '07:00',
    village?.closing_hour || '20:00'
  );
}

function drawHeaderBar(
  ctx,
  headerRect,
  {
    village,
    headline,
    headlineFontId = 'standard',
    subtitle,
    darkMode,
    palette,
    padX = 0,
  }
) {
  const { x, y, w, h } = headerRect;
  const centerX = x + w / 2;
  const availW = Math.max(240, w - padX * 2);

  const coopName = resolvePromoCooperativeName(village);
  const cleanHeadline = String(headline ?? '').trim() || 'PROMO SPESIAL';
  const cleanSubtitle = String(subtitle ?? '').trim();

  const textPrimary = darkMode ? palette.surface : palette.text;
  const headlineColor = darkMode ? palette.surface : palette.primary;

  // Row 1 (identity): enlarged centered KDKMP cooperative name (without subdistrict/regency suffix)
  const coopMaxW = Math.max(200, availW - 16);
  const coopLayout = fitWrappedText(ctx, coopName, {
    weight: 800,
    startSize: h >= 156 ? 32 : 28,
    minSize: 18,
    maxWidth: coopMaxW,
    maxLines: 2,
  });
  const coopLineH = Math.round(coopLayout.fontSize * 1.14);
  const coopBlockH =
    (coopLayout.lines.length - 1) * coopLineH + coopLayout.fontSize;

  // Row 2 (focal point): larger centered promo/catalog headline + optional subtitle pill
  const subtitleMaxW = Math.max(200, availW - 24);
  const pillH = cleanSubtitle ? (h >= 156 ? 40 : h >= 138 ? 36 : 32) : 0;
  const pillFont = h >= 156 ? 21 : h >= 138 ? 19 : 17;

  const gapCoopToHeadline = cleanSubtitle
    ? h >= 156
      ? 12
      : 9
    : h >= 156
      ? 16
      : 12;
  const gapHeadlineToPill = cleanSubtitle ? (h >= 156 ? 12 : 8) : 0;
  const maxHeadlineBudget = Math.max(
    26,
    h - 10 - coopBlockH - gapCoopToHeadline - gapHeadlineToPill - pillH
  );

  const headlineFont = getPromoHeadlineFontSpec(headlineFontId);
  const headlineMaxW = Math.max(220, availW - 16);
  const baseHeadlineStart = cleanSubtitle
    ? h >= 156
      ? 56
      : 48
    : h >= 156
      ? 72
      : 64;
  const scaledHeadlineStart = Math.round(
    baseHeadlineStart * headlineFont.scaleFactor
  );
  const headlineStart = Math.min(maxHeadlineBudget, scaledHeadlineStart);
  const headlineSize = fitTextSize(ctx, cleanHeadline, {
    weight: headlineFont.fontWeight,
    startSize: Math.max(26, headlineStart),
    minSize: 26,
    maxWidth: headlineMaxW,
    fontFamily: headlineFont.fontFamily,
  });

  const totalStackH =
    coopBlockH +
    gapCoopToHeadline +
    headlineSize +
    (cleanSubtitle ? gapHeadlineToPill + pillH : 0);
  let curY = y + Math.max(4, Math.round((h - totalStackH) / 2));

  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillStyle = textPrimary;
  ctx.font = `800 ${coopLayout.fontSize}px ${FONT_STACK}`;
  for (let i = 0; i < coopLayout.lines.length; i += 1) {
    ctx.fillText(coopLayout.lines[i], centerX, curY + i * coopLineH, coopMaxW);
  }
  ctx.restore();

  curY += coopBlockH + gapCoopToHeadline;

  ctx.save();
  ctx.fillStyle = headlineColor;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.font = `${headlineFont.fontWeight} ${headlineSize}px ${headlineFont.fontFamily}`;
  ctx.fillText(cleanHeadline, centerX, curY, headlineMaxW);
  ctx.restore();

  if (cleanSubtitle) {
    const pillCenterY = curY + headlineSize + gapHeadlineToPill + pillH / 2;
    drawBadgePill(ctx, cleanSubtitle, centerX, pillCenterY, {
      bg: darkMode ? palette.surface : palette.primarySoft,
      color: palette.primary,
      border: darkMode ? null : palette.primaryTint,
      borderWidth: 1.5,
      fontSize: pillFont,
      minFontSize: 13,
      weight: 800,
      height: pillH,
      padX: 24,
      maxWidth: subtitleMaxW,
      align: 'center',
    });
  }
}

function drawFestiveSunburst(ctx, W, H, originY, palette) {
  const cx = W / 2;
  const radius = Math.hypot(W, H);
  const wedgeCount = 24;
  const step = (Math.PI * 2) / wedgeCount;
  const halfAngle = step * 0.48;

  ctx.save();
  ctx.fillStyle = palette.primarySubtle;
  for (let i = 0; i < wedgeCount; i += 2) {
    const angle = i * step - Math.PI / 2;
    ctx.beginPath();
    ctx.moveTo(cx, originY);
    ctx.lineTo(
      cx + Math.cos(angle - halfAngle) * radius,
      originY + Math.sin(angle - halfAngle) * radius
    );
    ctx.lineTo(
      cx + Math.cos(angle + halfAngle) * radius,
      originY + Math.sin(angle + halfAngle) * radius
    );
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

function drawFestiveSparkleStar(ctx, cx, cy, outerR, fillColor, innerColor = null) {
  const inner = outerR * 0.16;
  ctx.save();
  ctx.fillStyle = fillColor;
  ctx.beginPath();
  ctx.moveTo(cx, cy - outerR);
  ctx.quadraticCurveTo(cx + inner, cy - inner, cx + outerR, cy);
  ctx.quadraticCurveTo(cx + inner, cy + inner, cx, cy + outerR);
  ctx.quadraticCurveTo(cx - inner, cy + inner, cx - outerR, cy);
  ctx.quadraticCurveTo(cx - inner, cy - inner, cx, cy - outerR);
  ctx.closePath();
  ctx.fill();

  if (innerColor) {
    const r2 = outerR * 0.46;
    const i2 = r2 * 0.2;
    ctx.fillStyle = innerColor;
    ctx.beginPath();
    ctx.moveTo(cx, cy - r2);
    ctx.quadraticCurveTo(cx + i2, cy - i2, cx + r2, cy);
    ctx.quadraticCurveTo(cx + i2, cy + i2, cx, cy + r2);
    ctx.quadraticCurveTo(cx - i2, cy + i2, cx - r2, cy);
    ctx.quadraticCurveTo(cx - i2, cy - i2, cx, cy - r2);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

function drawFestiveCurledRibbon(ctx, x, y, dirX, scale, palette) {
  const sx = dirX * scale;
  const sy = scale;
  ctx.save();
  ctx.lineCap = 'round';

  // Solid deep gold shadow pass
  ctx.strokeStyle = palette.goldDark;
  ctx.lineWidth = Math.max(4, Math.round(7 * scale));
  ctx.beginPath();
  ctx.moveTo(x + 2, y + 3);
  ctx.quadraticCurveTo(x + 24 * sx + 2, y - 16 * sy + 3, x + 40 * sx + 2, y + 10 * sy + 3);
  ctx.quadraticCurveTo(x + 56 * sx + 2, y + 36 * sy + 3, x + 80 * sx + 2, y + 18 * sy + 3);
  ctx.stroke();

  // Main gold ribbon pass
  ctx.strokeStyle = palette.gold;
  ctx.lineWidth = Math.max(3.5, Math.round(6 * scale));
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.quadraticCurveTo(x + 24 * sx, y - 16 * sy, x + 40 * sx, y + 10 * sy);
  ctx.quadraticCurveTo(x + 56 * sx, y + 36 * sy, x + 80 * sx, y + 18 * sy);
  ctx.stroke();

  // Subtle solid bright edge
  ctx.strokeStyle = palette.goldSoft;
  ctx.lineWidth = Math.max(1.5, Math.round(2 * scale));
  ctx.beginPath();
  ctx.moveTo(x, y - 1);
  ctx.quadraticCurveTo(x + 24 * sx, y - 17 * sy, x + 40 * sx, y + 9 * sy);
  ctx.quadraticCurveTo(x + 56 * sx, y + 35 * sy, x + 80 * sx, y + 17 * sy);
  ctx.stroke();
  ctx.restore();
}

function drawFestiveConfettiPiece(ctx, cx, cy, w, h, color) {
  ctx.save();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(cx - w * 0.45, cy - h * 0.5);
  ctx.lineTo(cx + w * 0.55, cy - h * 0.2);
  ctx.lineTo(cx + w * 0.45, cy + h * 0.5);
  ctx.lineTo(cx - w * 0.55, cy + h * 0.2);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawFestiveBunting(
  ctx,
  startX,
  startY,
  endX,
  endY,
  ctrlX,
  ctrlY,
  flagCount,
  palette
) {
  ctx.save();
  ctx.strokeStyle = palette.goldRich;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(startX, startY);
  ctx.quadraticCurveTo(ctrlX, ctrlY, endX, endY);
  ctx.stroke();

  const dirSign = endX >= startX ? 1 : -1;
  for (let i = 0; i < flagCount; i += 1) {
    const t = (i + 0.65) / (flagCount + 0.3);
    const omt = 1 - t;
    const px = omt * omt * startX + 2 * omt * t * ctrlX + t * t * endX;
    const py = omt * omt * startY + 2 * omt * t * ctrlY + t * t * endY;
    const tx = 2 * omt * (ctrlX - startX) + 2 * t * (endX - ctrlX);
    const ty = 2 * omt * (ctrlY - startY) + 2 * t * (endY - ctrlY);
    const len = Math.max(1, Math.hypot(tx, ty));
    const ux = (tx / len) * dirSign;
    const uy = (ty / len) * dirSign;
    let nx = -uy;
    let ny = ux;
    if (ny < 0) {
      nx = -nx;
      ny = -ny;
    }

    const halfBase = Math.max(10, Math.round(17 - t * 6));
    const drop = Math.max(18, Math.round(34 - t * 12));
    const p1x = px - ux * halfBase;
    const p1y = py - uy * halfBase;
    const p2x = px + ux * halfBase;
    const p2y = py + uy * halfBase;
    const tipX = px + nx * drop;
    const tipY = py + ny * drop;

    ctx.fillStyle = i % 2 === 0 ? palette.gold : palette.goldRich;
    ctx.beginPath();
    ctx.moveTo(p1x, p1y);
    ctx.lineTo(p2x, p2y);
    ctx.lineTo(tipX, tipY);
    ctx.closePath();
    ctx.fill();

    // Crisp solid fold highlight along top edge of pennant
    ctx.strokeStyle = palette.goldSoft;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(p1x, p1y);
    ctx.lineTo(p2x, p2y);
    ctx.stroke();
  }
  ctx.restore();
}

function drawFestiveCurvedRibbonBanner(
  ctx,
  cx,
  baseTopY,
  bw,
  bh,
  arch,
  label,
  palette
) {
  const leftX = cx - bw / 2;
  const rightX = cx + bw / 2;
  const tailW = 46;
  const tailDrop = 12;

  ctx.save();
  // Folded ribbon tails (left & right)
  for (const side of [-1, 1]) {
    const edgeX = side === -1 ? leftX : rightX;
    const outerX = edgeX + side * tailW;
    const notchX = edgeX + side * (tailW - 14);
    const tailTop = baseTopY + tailDrop;
    const tailBot = baseTopY + bh + tailDrop;

    ctx.fillStyle = palette.goldRich;
    ctx.beginPath();
    ctx.moveTo(edgeX, tailTop);
    ctx.lineTo(outerX, tailTop);
    ctx.lineTo(notchX, (tailTop + tailBot) / 2);
    ctx.lineTo(outerX, tailBot);
    ctx.lineTo(edgeX, tailBot);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = palette.goldSoft;
    ctx.lineWidth = 2;
    ctx.stroke();

    // Underside dark shadow triangle connecting main banner corner to tail
    ctx.fillStyle = palette.goldDark;
    ctx.beginPath();
    ctx.moveTo(edgeX, baseTopY + bh);
    ctx.lineTo(edgeX + side * 20, baseTopY + bh);
    ctx.lineTo(edgeX, tailBot);
    ctx.closePath();
    ctx.fill();
  }

  // Main arched banner
  ctx.beginPath();
  ctx.moveTo(leftX, baseTopY);
  ctx.quadraticCurveTo(cx, baseTopY - arch * 2, rightX, baseTopY);
  ctx.lineTo(rightX, baseTopY + bh);
  ctx.quadraticCurveTo(cx, baseTopY + bh - arch * 2, leftX, baseTopY + bh);
  ctx.closePath();
  ctx.fillStyle = palette.primaryDark;
  ctx.fill();
  ctx.strokeStyle = palette.gold;
  ctx.lineWidth = 4.5;
  ctx.stroke();

  // Text along curved center arch
  const clean = String(label ?? '').trim();
  if (clean) {
    const textMaxW = Math.max(180, bw - 56);
    const fontSize = fitTextSize(ctx, clean, {
      weight: 800,
      startSize: bh >= 46 ? 26 : 22,
      minSize: 15,
      maxWidth: textMaxW,
    });
    ctx.font = `800 ${fontSize}px ${FONT_STACK}`;
    ctx.fillStyle = palette.surface;
    const midY = baseTopY + bh / 2;

    if (
      typeof ctx.translate === 'function' &&
      typeof ctx.rotate === 'function'
    ) {
      const chars = Array.from(clean);
      const widths = chars.map((ch) => ctx.measureText(ch).width);
      const rawSum = widths.reduce((sum, item) => sum + item, 0);
      const extraPad = rawSum + chars.length * 1.5 <= textMaxW ? 1.5 : 0;
      const totalSpan = rawSum + Math.max(0, chars.length - 1) * extraPad;
      let cursor = (bw - totalSpan) / 2;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      for (let i = 0; i < chars.length; i += 1) {
        const chW = widths[i];
        const px = cursor + chW / 2;
        const t = Math.max(0.03, Math.min(0.97, px / bw));
        const charX = leftX + bw * t;
        const charY = midY - 4 * arch * t * (1 - t);
        const angle = Math.atan2(-4 * arch * (1 - 2 * t), bw) * 0.85;

        ctx.save();
        ctx.translate(charX, charY);
        ctx.rotate(angle);
        ctx.fillText(chars[i], 0, 1);
        ctx.restore();
        cursor += chW + extraPad;
      }
    } else {
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(clean, cx, midY - arch * 0.72, textMaxW);
    }
  }
  ctx.restore();
}

function drawFestiveFlatRibbonBanner(
  ctx,
  cx,
  centerY,
  bw,
  bh,
  label,
  palette
) {
  const leftX = cx - bw / 2;
  const rightX = cx + bw / 2;
  const topY = centerY - bh / 2;
  const tailW = 36;
  const tailDrop = 7;

  ctx.save();
  for (const side of [-1, 1]) {
    const edgeX = side === -1 ? leftX : rightX;
    const outerX = edgeX + side * tailW;
    const notchX = edgeX + side * (tailW - 12);
    const tailTop = topY + tailDrop;
    const tailBot = topY + bh + tailDrop;

    ctx.fillStyle = palette.goldRich;
    ctx.beginPath();
    ctx.moveTo(edgeX, tailTop);
    ctx.lineTo(outerX, tailTop);
    ctx.lineTo(notchX, (tailTop + tailBot) / 2);
    ctx.lineTo(outerX, tailBot);
    ctx.lineTo(edgeX, tailBot);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = palette.goldDark;
    ctx.beginPath();
    ctx.moveTo(edgeX, topY + bh);
    ctx.lineTo(edgeX + side * 16, topY + bh);
    ctx.lineTo(edgeX, tailBot);
    ctx.closePath();
    ctx.fill();
  }

  // Main straight ribbon body
  ctx.fillStyle = palette.gold;
  ctx.fillRect(leftX, topY, bw, bh);
  ctx.fillStyle = palette.goldSoft;
  ctx.fillRect(leftX, topY, bw, 3);
  ctx.fillStyle = palette.goldRich;
  ctx.fillRect(leftX, topY + bh - 3, bw, 3);

  const clean = String(label ?? '').trim();
  if (clean) {
    const textMaxW = Math.max(180, bw - 36);
    const fontSize = fitTextSize(ctx, clean, {
      weight: 800,
      startSize: bh >= 42 ? 22 : 18,
      minSize: 13,
      maxWidth: textMaxW,
    });
    ctx.fillStyle = palette.primaryDeep;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `800 ${fontSize}px ${FONT_STACK}`;
    ctx.fillText(clean, cx, centerY + 1, textMaxW);
  }
  ctx.restore();
}

function splitBalancedHeadlineLines(text) {
  const clean = String(text ?? '')
    .trim()
    .replace(/\s+/g, ' ');
  if (!clean) return [];
  const words = clean.split(' ').filter(Boolean);
  if (words.length <= 1) return [clean];
  if (words.length === 2) return [words[0], words[1]];

  let bestIdx = 1;
  let bestScore = Infinity;
  for (let i = 1; i < words.length; i += 1) {
    const l1 = words.slice(0, i).join(' ').length;
    const l2 = words.slice(i).join(' ').length;
    const score = Math.max(l1, l2);
    if (score < bestScore) {
      bestScore = score;
      bestIdx = i;
    }
  }
  return [words.slice(0, bestIdx).join(' '), words.slice(bestIdx).join(' ')];
}

function drawFestive3DText(
  ctx,
  text,
  cx,
  topY,
  fontStr,
  fontSize,
  maxWidth,
  palette
) {
  ctx.save();
  ctx.font = fontStr;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.lineJoin = 'round';
  ctx.miterLimit = 2;

  const dropY = Math.max(4, Math.round(fontSize * 0.08));
  if (typeof ctx.strokeText === 'function') {
    ctx.strokeStyle = palette.goldDark;
    ctx.lineWidth = Math.max(8, Math.round(fontSize * 0.22));
    ctx.strokeText(text, cx + 2, topY + dropY, maxWidth);
    ctx.fillStyle = palette.goldDark;
    ctx.fillText(text, cx + 2, topY + dropY, maxWidth);

    ctx.strokeStyle = palette.goldRich;
    ctx.lineWidth = Math.max(7, Math.round(fontSize * 0.19));
    ctx.strokeText(text, cx, topY + 2, maxWidth);

    ctx.strokeStyle = palette.gold;
    ctx.lineWidth = Math.max(4, Math.round(fontSize * 0.12));
    ctx.strokeText(text, cx, topY, maxWidth);
  } else {
    ctx.fillStyle = palette.goldDark;
    ctx.fillText(text, cx + 2, topY + dropY, maxWidth);
  }

  ctx.fillStyle = palette.surface;
  ctx.fillText(text, cx, topY, maxWidth);
  ctx.restore();
}

function drawFestiveHeader(
  ctx,
  {
    W,
    topSafe,
    headerH,
    isCompact,
    village,
    headline,
    headlineFontId = 'standard',
    subtitle,
    palette,
  }
) {
  const cx = W / 2;
  const coopLabel = resolvePromoCooperativeName(village).toUpperCase();
  const cleanHeadline = String(headline ?? '').trim() || 'PROMO SPESIAL';
  const cleanSubtitle = String(subtitle ?? '').trim();

  // 1. Curved top KDKMP ribbon
  ctx.save();
  ctx.font = `800 ${isCompact ? 22 : 26}px ${FONT_STACK}`;
  const coopTextW = ctx.measureText(coopLabel).width;
  ctx.restore();
  const topRibbonW = Math.max(420, Math.min(720, Math.round(coopTextW + 96)));
  const topRibbonH = isCompact ? 38 : headerH < 290 ? 42 : 48;
  const topRibbonArch = isCompact ? 10 : headerH < 290 ? 12 : 16;
  const topRibbonBaseY = topSafe + (isCompact ? 24 : headerH < 290 ? 30 : 38);

  // 2. Top bunting flags tucked symmetrically clear of the curved ribbon
  const buntingEndX = Math.max(170, Math.min(310, Math.round(cx - topRibbonW / 2 - 14)));
  const buntingStartY = topSafe + (isCompact ? 42 : 58);
  const buntingEndY = topSafe + 4;
  drawFestiveBunting(
    ctx,
    0,
    buntingStartY,
    buntingEndX,
    buntingEndY,
    Math.round(buntingEndX * 0.45),
    topSafe + Math.round((buntingStartY - topSafe) * 0.72),
    isCompact ? 5 : 6,
    palette
  );
  drawFestiveBunting(
    ctx,
    W,
    buntingStartY,
    W - buntingEndX,
    buntingEndY,
    W - Math.round(buntingEndX * 0.45),
    topSafe + Math.round((buntingStartY - topSafe) * 0.72),
    isCompact ? 5 : 6,
    palette
  );

  // 3. Curled ribbons & deterministic confetti strictly in upper side gutters
  const gutterScale = isCompact ? 0.72 : 0.95;
  drawFestiveCurledRibbon(
    ctx,
    20,
    topSafe + Math.round(headerH * 0.56),
    1,
    gutterScale,
    palette
  );
  drawFestiveCurledRibbon(
    ctx,
    W - 20,
    topSafe + Math.round(headerH * 0.52),
    -1,
    gutterScale,
    palette
  );

  const confettiSpots = [
    [46, topSafe + Math.round(headerH * 0.36), 15, 9, palette.gold],
    [94, topSafe + Math.round(headerH * 0.44), 12, 8, palette.goldSoft],
    [W - 48, topSafe + Math.round(headerH * 0.38), 15, 9, palette.gold],
    [W - 96, topSafe + Math.round(headerH * 0.46), 12, 8, palette.goldSoft],
    [66, topSafe + Math.round(headerH * 0.80), 13, 8, palette.goldRich],
    [W - 66, topSafe + Math.round(headerH * 0.80), 13, 8, palette.goldRich],
  ];
  for (const [fx, fy, fw, fh, fc] of confettiSpots) {
    drawFestiveConfettiPiece(ctx, fx, fy, fw, fh, fc);
  }

  // Draw the curved top ribbon on top of bunting ropes
  drawFestiveCurvedRibbonBanner(
    ctx,
    cx,
    topRibbonBaseY,
    topRibbonW,
    topRibbonH,
    topRibbonArch,
    coopLabel,
    palette
  );

  // 4. Bottom tagline ribbon geometry
  const subRibbonH = cleanSubtitle ? (isCompact ? 34 : headerH < 290 ? 38 : 44) : 0;
  const subRibbonCenterY = cleanSubtitle
    ? topSafe + headerH - Math.round(subRibbonH / 2) - 8
    : 0;

  // 5. Large 3D gold-outlined headline (2 stacked lines on full promo header when >= 2 words)
  const headlineZoneTop = topRibbonBaseY + topRibbonH + (isCompact ? 10 : 12);
  const headlineZoneBot = cleanSubtitle
    ? subRibbonCenterY - Math.round(subRibbonH / 2) - (isCompact ? 8 : 12)
    : topSafe + headerH - 12;
  const headlineZoneH = Math.max(46, headlineZoneBot - headlineZoneTop);

  const headlineFont = getPromoHeadlineFontSpec(headlineFontId);
  const words = cleanHeadline.split(/\s+/).filter(Boolean);
  const lines =
    !isCompact && words.length >= 2
      ? splitBalancedHeadlineLines(cleanHeadline)
      : [cleanHeadline];

  const maxHeadlineW = W - (isCompact ? 220 : 250);
  const maxByHeight =
    lines.length === 2
      ? Math.floor((headlineZoneH - 8) / 2.02)
      : Math.floor(headlineZoneH - 8);
  const startHeadlineSize = Math.min(
    maxByHeight,
    Math.round((lines.length === 2 ? 90 : 74) * headlineFont.scaleFactor)
  );

  let fittedSize = Math.max(24, startHeadlineSize);
  for (let sz = Math.max(24, startHeadlineSize); sz >= 24; sz -= 2) {
    ctx.font = `${headlineFont.fontWeight} ${sz}px ${headlineFont.fontFamily}`;
    if (lines.every((line) => ctx.measureText(line).width <= maxHeadlineW)) {
      fittedSize = sz;
      break;
    }
    fittedSize = sz;
  }

  const lineStep = Math.round(fittedSize * 0.98);
  const headlineStackH =
    lines.length === 2 ? lineStep + fittedSize : fittedSize;
  const headlineStartY =
    headlineZoneTop + Math.max(0, Math.round((headlineZoneH - headlineStackH) / 2));
  const fontStr = `${headlineFont.fontWeight} ${fittedSize}px ${headlineFont.fontFamily}`;

  let maxDrawnLineW = 0;
  ctx.save();
  ctx.font = fontStr;
  for (const line of lines) {
    maxDrawnLineW = Math.max(
      maxDrawnLineW,
      Math.min(maxHeadlineW, ctx.measureText(line).width)
    );
  }
  ctx.restore();

  for (let i = 0; i < lines.length; i += 1) {
    drawFestive3DText(
      ctx,
      lines[i],
      cx,
      headlineStartY + i * lineStep,
      fontStr,
      fittedSize,
      maxHeadlineW,
      palette
    );
  }

  // Flanking 4-point sparkle stars next to the headline
  const starOffset = Math.min(
    Math.round(W / 2 - 44),
    Math.round(maxDrawnLineW / 2 + (isCompact ? 34 : 48))
  );
  const starY = headlineStartY + Math.round(fittedSize * 0.48);
  const starRadius = isCompact ? 16 : 22;
  drawFestiveSparkleStar(
    ctx,
    cx - starOffset,
    starY,
    starRadius,
    palette.gold,
    palette.goldSoft
  );
  drawFestiveSparkleStar(
    ctx,
    cx + starOffset,
    starY,
    starRadius,
    palette.gold,
    palette.goldSoft
  );

  // 6. Bottom flat gold ribbon with tagline/period
  if (cleanSubtitle) {
    ctx.save();
    ctx.font = `800 ${subRibbonH >= 42 ? 22 : 18}px ${FONT_STACK}`;
    const subW = ctx.measureText(cleanSubtitle).width;
    ctx.restore();
    const flatRibbonW = Math.max(380, Math.min(W - 180, Math.round(subW + 76)));
    drawFestiveFlatRibbonBanner(
      ctx,
      cx,
      subRibbonCenterY,
      flatRibbonW,
      subRibbonH,
      cleanSubtitle,
      palette
    );
  }
}

function drawFooterBar(
  ctx,
  footerRect,
  {
    village,
    logoImage,
    qrImage,
    showQr,
    footerNote,
    catalogUrl,
    darkMode,
    palette,
  }
) {
  const { x, y, w, h } = footerRect;
  const padX = h < 115 ? 16 : 20;
  const gapX = 16;

  const hasLogo = Boolean(logoImage);
  const logoH = hasLogo ? Math.min(116, Math.max(90, h - 12)) : 0;
  const logoW = hasLogo ? Math.round(logoH * 1.22) : 0;
  const logoX = x + padX;
  const logoY = y + (h - logoH) / 2;

  if (hasLogo) {
    fillRoundedRect(ctx, logoX, logoY, logoW, logoH, 14, {
      fill: palette.surface,
      stroke: darkMode ? null : palette.border,
      lineWidth: 1.5,
    });
    drawCompactCooperativeLogoToCanvas(
      ctx,
      { x: logoX, y: logoY, w: logoW, h: logoH },
      logoImage,
      village,
      { textColor: palette.text }
    );
  }

  const hasQr = Boolean(showQr && qrImage);
  const qrSize = hasQr ? Math.min(102, Math.max(88, h - 22)) : 0;
  const qrBoxW = hasQr ? qrSize + 14 : 0;
  const qrBoxH = hasQr ? Math.min(h - 4, qrSize + 18) : 0;
  const qrX = x + w - padX - qrBoxW;
  const qrY = y + (h - qrBoxH) / 2;

  const infoX = hasLogo ? logoX + logoW + gapX : x + padX;
  const infoRight = hasQr ? qrX - gapX : x + w - padX;
  const infoW = Math.max(160, infoRight - infoX);

  const scheduleLine = resolvePromoScheduleLabel(village);
  const cleanNote = String(footerNote ?? '').trim();
  const shortUrl = catalogUrl
    ? catalogUrl.replace(/^https?:\/\//i, '')
    : '';

  const textPrimary = darkMode ? palette.surface : palette.text;
  const textSecondary = darkMode ? palette.primarySoft : palette.text2;

  const footerLines = [{ text: scheduleLine, bold: true }];
  if (shortUrl) {
    footerLines.push({ text: `Katalog: ${shortUrl}`, bold: false });
  }
  if (cleanNote) {
    footerLines.push({ text: cleanNote, bold: false });
  }

  const lineCount = footerLines.length;
  const fontSize =
    lineCount >= 3 ? (h >= 118 ? 18 : 16) : h >= 118 ? 20 : 18;
  const lineStep = fontSize + (lineCount >= 3 ? 7 : 9);
  const totalBlockH = (lineCount - 1) * lineStep + fontSize;
  let curY = y + Math.max(8, Math.round((h - totalBlockH) / 2));

  ctx.save();
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  for (const item of footerLines) {
    ctx.fillStyle = item.bold ? textPrimary : textSecondary;
    ctx.font = `${item.bold ? 700 : 600} ${fontSize}px ${FONT_STACK}`;
    ctx.fillText(item.text, infoX, curY, infoW);
    curY += lineStep;
  }
  ctx.restore();

  if (hasQr) {
    const qrTopPad = qrSize < 96 ? 3 : 4;
    fillRoundedRect(ctx, qrX, qrY, qrBoxW, qrBoxH, 12, {
      fill: palette.surface,
      stroke: darkMode ? null : palette.border,
      lineWidth: 2,
    });
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(qrImage, qrX + 7, qrY + qrTopPad, qrSize, qrSize);
    ctx.restore();
    ctx.save();
    ctx.fillStyle = palette.text;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `800 ${qrSize < 96 ? 9 : 10}px ${FONT_STACK}`;
    ctx.fillText(
      'SCAN KATALOG',
      qrX + qrBoxW / 2,
      qrY + qrTopPad + qrSize + 7
    );
    ctx.restore();
  }
}

/**
 * Pure Canvas 2D renderer for IG/WA promo posters. All styling uses solid KDKMP palette fills.
 */
export function drawPromoPosterToCanvas(
  canvas,
  {
    village = null,
    products = [],
    formatId = 'feed',
    styleId = 'red-spotlight',
    posterMode = 'promo',
    layoutMode = 'brochure',
    pageNumber = 1,
    totalPages = 1,
    headline = 'PROMO SPESIAL',
    headlineFontId = 'standard',
    subtitle = '',
    footerNote = '',
    showQr = true,
    showLogo = true,
    catalogUrl = '',
    logoImage = null,
    qrImage = null,
    productImages = [],
    palette = resolvePromoPalette(),
  } = {}
) {
  if (!canvas || typeof canvas.getContext !== 'function') {
    throw new Error('Canvas tidak tersedia.');
  }
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D tidak didukung pada perangkat ini.');
  }

  const format = getPromoFormatSpec(formatId);
  const style = getPromoStyleSpec(styleId).id;
  const resolvedPosterMode = getPosterModeSpec(posterMode).id;
  const isCatalog = resolvedPosterMode === 'catalog';
  const resolvedLayoutMode = isCatalog
    ? 'catalog'
    : getPromoLayoutModeSpec(layoutMode).id;
  const maxProducts = isCatalog
    ? getCatalogMaxProductsPerPage(format.id)
    : getPromoMaxProducts(resolvedLayoutMode);
  const activeLogoImage = showLogo ? logoImage : null;
  const W = format.width;
  const H = format.height;

  canvas.width = W;
  canvas.height = H;

  const isStory = format.id === 'story';
  const topSafe = isStory ? 76 : 0;
  const bottomSafe = isStory ? 52 : 0;
  const marginX = 44;
  const innerW = W - marginX * 2;

  const safeProducts = (Array.isArray(products) ? products : [])
    .slice(0, maxProducts)
    .map(resolvePromoProductInfo);

  const defaultHeadline = isCatalog ? 'KATALOG PRODUK' : 'PROMO SPESIAL';
  const cleanHeadline = String(headline ?? '').trim() || defaultHeadline;
  const rawSubtitle = String(subtitle ?? '').trim();
  const safeTotalPages = Math.max(1, Math.round(Number(totalPages) || 1));
  const safePageNumber = Math.min(
    safeTotalPages,
    Math.max(1, Math.round(Number(pageNumber) || 1))
  );
  const pageBadgeText =
    isCatalog && safeTotalPages > 1
      ? `Hal. ${safePageNumber}/${safeTotalPages}`
      : '';
  const cleanSubtitle = pageBadgeText
    ? rawSubtitle
      ? `${rawSubtitle} · ${pageBadgeText}`
      : pageBadgeText
    : rawSubtitle;
  const resolvedCatalogUrl =
    String(catalogUrl ?? '').trim() || buildVillageCatalogUrl(village);

  const headerH = format.id === 'square' ? 178 : 194;
  const footerH = isStory ? 136 : format.id === 'square' ? 124 : 134;
  const bodyGap = 18;

  if (style === 'red-spotlight') {
    // Solid red background with symmetric geometric corner accents
    ctx.fillStyle = palette.primary;
    ctx.fillRect(0, 0, W, H);

    ctx.save();
    ctx.fillStyle = palette.primaryDark;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(180, 0);
    ctx.lineTo(0, 160);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(W - 180, 0);
    ctx.lineTo(W, 0);
    ctx.lineTo(W, 160);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.arc(90, H - 90, 220, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Header: top KDKMP identity + large centered promo/catalog title & period
    const headerTop = topSafe + (isStory ? 14 : 16);
    drawHeaderBar(
      ctx,
      {
        x: marginX,
        y: headerTop,
        w: innerW,
        h: headerH - (isStory ? 14 : 16) - 6,
      },
      {
        village,
        headline: cleanHeadline,
        headlineFontId,
        subtitle: cleanSubtitle,
        darkMode: true,
        palette,
      }
    );

    const bodyTop = topSafe + headerH;
    const footerTop = H - bottomSafe - 20 - footerH;
    const bodyH = Math.max(240, footerTop - bodyGap - bodyTop);

    drawPosterProductBody(
      ctx,
      { x: marginX, y: bodyTop, w: innerW, h: bodyH },
      safeProducts,
      productImages,
      {
        formatId: format.id,
        styleId: style,
        layoutMode: resolvedLayoutMode,
        palette,
        singleBoxRadius: 32,
      }
    );

    // Crisp white footer card with logo on the left
    fillRoundedRect(ctx, marginX, footerTop, innerW, footerH, 24, {
      fill: palette.surface,
    });
    drawFooterBar(
      ctx,
      { x: marginX, y: footerTop, w: innerW, h: footerH },
      {
        village,
        logoImage: activeLogoImage,
        qrImage,
        showQr,
        footerNote,
        catalogUrl: resolvedCatalogUrl,
        darkMode: false,
        palette,
      }
    );
    return;
  }

  if (style === 'white-editorial') {
    ctx.fillStyle = palette.surface;
    ctx.fillRect(0, 0, W, H);

    // Top red accent bar
    ctx.fillStyle = palette.primary;
    ctx.fillRect(0, 0, W, 16);

    const headerTop = topSafe + 20;
    const dividerY = topSafe + headerH - 10;
    drawHeaderBar(
      ctx,
      {
        x: marginX,
        y: headerTop,
        w: innerW,
        h: dividerY - headerTop - 6,
      },
      {
        village,
        headline: cleanHeadline,
        headlineFontId,
        subtitle: cleanSubtitle,
        darkMode: false,
        palette,
      }
    );

    ctx.fillStyle = palette.border;
    ctx.fillRect(marginX, dividerY, innerW, 2);

    const bodyTop = dividerY + 18;
    const footerTop = H - bottomSafe - footerH;
    const bodyH = Math.max(240, footerTop - bodyGap - bodyTop);

    drawPosterProductBody(
      ctx,
      { x: marginX, y: bodyTop, w: innerW, h: bodyH },
      safeProducts,
      productImages,
      {
        formatId: format.id,
        styleId: style,
        layoutMode: resolvedLayoutMode,
        palette,
        singleBoxRadius: 28,
        singleBoxBorder: palette.border,
      }
    );

    // Solid red bottom footer strip
    ctx.fillStyle = palette.primary;
    ctx.fillRect(0, footerTop, W, H - footerTop);
    if (bottomSafe > 0) {
      ctx.fillStyle = palette.primaryDark;
      ctx.fillRect(0, H - bottomSafe, W, bottomSafe);
    }
    drawFooterBar(
      ctx,
      { x: marginX - 16, y: footerTop, w: innerW + 32, h: footerH },
      {
        village,
        logoImage: activeLogoImage,
        qrImage,
        showQr,
        footerNote,
        catalogUrl: resolvedCatalogUrl,
        darkMode: true,
        palette,
      }
    );
    return;
  }

  if (style === 'red-banner') {
    // Style 4: red-banner ("Pita Merah") — full-bleed red header ribbon with symmetric dark-red wings + light product canvas
    ctx.fillStyle = palette.surfaceMuted;
    ctx.fillRect(0, 0, W, H);

    const bannerH = topSafe + headerH;
    ctx.fillStyle = palette.primary;
    ctx.fillRect(0, 0, W, bannerH);

    // Symmetric dark-red side ribbon wings framing centered promo headline + bottom anchor stripe
    ctx.save();
    ctx.fillStyle = palette.primaryDark;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(150, 0);
    ctx.lineTo(95, bannerH - 6);
    ctx.lineTo(0, bannerH - 6);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(W - 150, 0);
    ctx.lineTo(W, 0);
    ctx.lineTo(W, bannerH - 6);
    ctx.lineTo(W - 95, bannerH - 6);
    ctx.closePath();
    ctx.fill();

    ctx.fillRect(0, bannerH - 6, W, 6);
    ctx.restore();

    const headerTop = topSafe + (isStory ? 14 : 16);
    drawHeaderBar(
      ctx,
      {
        x: marginX,
        y: headerTop,
        w: innerW,
        h: bannerH - 6 - headerTop - 6,
      },
      {
        village,
        headline: cleanHeadline,
        headlineFontId,
        subtitle: cleanSubtitle,
        darkMode: true,
        palette,
      }
    );

    const bodyTop = bannerH + 18;
    const footerTop = H - bottomSafe - 22 - footerH;
    const bodyH = Math.max(240, footerTop - bodyGap - bodyTop);

    drawPosterProductBody(
      ctx,
      { x: marginX, y: bodyTop, w: innerW, h: bodyH },
      safeProducts,
      productImages,
      {
        formatId: format.id,
        styleId: style,
        layoutMode: resolvedLayoutMode,
        palette,
        singleBoxRadius: 28,
        singleBoxBorder: palette.border,
      }
    );

    fillRoundedRect(ctx, marginX, footerTop, innerW, footerH, 24, {
      fill: palette.surface,
      stroke: palette.border,
      lineWidth: 2,
    });
    drawFooterBar(
      ctx,
      { x: marginX, y: footerTop, w: innerW, h: footerH },
      {
        village,
        logoImage: activeLogoImage,
        qrImage,
        showQr,
        footerNote,
        catalogUrl: resolvedCatalogUrl,
        darkMode: false,
        palette,
      }
    );

    // Bottom red anchor bar
    ctx.fillStyle = palette.primary;
    ctx.fillRect(0, H - 10, W, 10);
    return;
  }

  if (style === 'festive-gold') {
    const isCompactFestive =
      safeProducts.length > MAX_CARD_PROMO_PRODUCTS ||
      (isCatalog && safeProducts.length > 5);
    const festiveHeaderH = isCompactFestive
      ? format.id === 'square'
        ? 204
        : isStory
          ? 236
          : 216
      : format.id === 'square'
        ? cleanSubtitle
          ? 276
          : 252
        : isStory
          ? cleanSubtitle
            ? 356
            : 324
          : cleanSubtitle
            ? 336
            : 306;

    // 1. Solid red background + sunburst rays emanating from headline focal center
    ctx.fillStyle = palette.primary;
    ctx.fillRect(0, 0, W, H);
    drawFestiveSunburst(
      ctx,
      W,
      H,
      topSafe + Math.round(festiveHeaderH * 0.52),
      palette
    );

    // 2. Festive top bunting, sparkles, confetti, curved KDKMP ribbon, 3D headline, gold tagline ribbon
    drawFestiveHeader(ctx, {
      W,
      topSafe,
      headerH: festiveHeaderH,
      isCompact: isCompactFestive,
      village,
      headline: cleanHeadline,
      headlineFontId,
      subtitle: cleanSubtitle,
      palette,
    });

    const bodyTop = topSafe + festiveHeaderH + 8;
    const footerTop = H - bottomSafe - 20 - footerH;
    const bodyH = Math.max(240, footerTop - bodyGap - bodyTop);

    drawPosterProductBody(
      ctx,
      { x: marginX, y: bodyTop, w: innerW, h: bodyH },
      safeProducts,
      productImages,
      {
        formatId: format.id,
        styleId: 'red-spotlight',
        layoutMode: resolvedLayoutMode,
        palette,
        singleBoxRadius: 32,
      }
    );

    // Crisp white rounded footer card (KDKMP logo left, info center, QR right)
    fillRoundedRect(ctx, marginX, footerTop, innerW, footerH, 24, {
      fill: palette.surface,
    });
    drawFooterBar(
      ctx,
      { x: marginX, y: footerTop, w: innerW, h: footerH },
      {
        village,
        logoImage: activeLogoImage,
        qrImage,
        showQr,
        footerNote,
        catalogUrl: resolvedCatalogUrl,
        darkMode: false,
        palette,
      }
    );
    return;
  }

  // Style 3: price-burst ("Kupon Hemat")
  ctx.fillStyle = palette.surfaceMuted;
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = palette.primary;
  ctx.fillRect(0, 0, W, 14);
  ctx.fillRect(0, H - 14, W, 14);

  const cardX = 36;
  const cardY = Math.max(32, topSafe + 16);
  const cardW = W - 72;
  const cardH = H - cardY - Math.max(32, bottomSafe + 16);

  fillRoundedRect(ctx, cardX, cardY, cardW, cardH, 32, {
    fill: palette.surface,
    stroke: palette.border,
    lineWidth: 2,
  });

  // Inner dashed coupon border
  fillRoundedRect(ctx, cardX + 16, cardY + 16, cardW - 32, cardH - 32, 22, {
    stroke: palette.primary,
    lineWidth: 3,
    dash: [14, 10],
  });

  // Top coupon header band
  const couponHeaderY = cardY + 32;
  const couponHeaderH = format.id === 'square' ? 154 : 172;
  const contentX = cardX + 36;
  const contentW = cardW - 72;

  fillRoundedRect(ctx, contentX, couponHeaderY, contentW, couponHeaderH, 20, {
    fill: palette.primary,
  });

  drawHeaderBar(
    ctx,
    { x: contentX, y: couponHeaderY, w: contentW, h: couponHeaderH },
    {
      village,
      headline: cleanHeadline,
      headlineFontId,
      subtitle: cleanSubtitle,
      darkMode: true,
      palette,
      padX: 22,
    }
  );

  const stubH = isStory ? 134 : format.id === 'square' ? 120 : 130;
  const stubTop = cardY + cardH - 22 - stubH;
  const bodyTop = couponHeaderY + couponHeaderH + 18;
  const bodyH = Math.max(220, stubTop - 18 - bodyTop);

  drawPosterProductBody(
    ctx,
    { x: contentX, y: bodyTop, w: contentW, h: bodyH },
    safeProducts,
    productImages,
    {
      formatId: format.id,
      styleId: style,
      layoutMode: resolvedLayoutMode,
      palette,
    }
  );

  // Perforation dashed line + ticket notches
  ctx.save();
  if (typeof ctx.setLineDash === 'function') {
    ctx.setLineDash([12, 10]);
  }
  ctx.strokeStyle = palette.border;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(cardX + 28, stubTop);
  ctx.lineTo(cardX + cardW - 28, stubTop);
  ctx.stroke();

  ctx.fillStyle = palette.surfaceMuted;
  ctx.beginPath();
  ctx.arc(cardX, stubTop, 18, -Math.PI / 2, Math.PI / 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(cardX + cardW, stubTop, 18, Math.PI / 2, (Math.PI * 3) / 2);
  ctx.fill();
  ctx.restore();

  drawFooterBar(
    ctx,
    { x: contentX - 10, y: stubTop + 6, w: contentW + 20, h: stubH - 6 },
    {
      village,
      logoImage: activeLogoImage,
      qrImage,
      showQr,
      footerNote,
      catalogUrl: resolvedCatalogUrl,
      darkMode: false,
      palette,
    }
  );
}

/**
 * Loads fonts, emblem, QR code, and product images, then renders the full poster to canvas.
 * Returns { corsBlockedProductIds: string[], catalogUrl: string }.
 */
export async function renderPromoPoster(
  canvas,
  {
    village = null,
    products = [],
    formatId = 'feed',
    styleId = 'red-spotlight',
    posterMode = 'promo',
    layoutMode = 'brochure',
    pageNumber = 1,
    totalPages = 1,
    headline = 'PROMO SPESIAL',
    headlineFontId = 'standard',
    subtitle = '',
    footerNote = '',
    showQr = true,
    showLogo = true,
    localPhotoOverrides = {},
    imageCache = null,
  } = {}
) {
  await ensurePromoHeadlineFontsLoaded(headlineFontId);
  if (typeof document !== 'undefined' && document.fonts?.ready) {
    await Promise.race([
      document.fonts.ready.catch(() => {}),
      new Promise((resolve) => setTimeout(resolve, 600)),
    ]);
  }

  const cache = imageCache instanceof Map ? imageCache : null;
  const getCachedOrLoad = async (key, loader) => {
    if (cache && cache.has(key)) {
      return cache.get(key);
    }
    const result = await loader();
    if (cache && result && !result.corsError) {
      cache.set(key, result);
    }
    return result;
  };

  const catalogUrl = buildVillageCatalogUrl(village);
  const resolvedPosterMode = getPosterModeSpec(posterMode).id;
  const isCatalog = resolvedPosterMode === 'catalog';
  const resolvedLayoutMode = isCatalog
    ? 'catalog'
    : getPromoLayoutModeSpec(layoutMode).id;
  const maxProducts = isCatalog
    ? getCatalogMaxProductsPerPage(formatId)
    : getPromoMaxProducts(resolvedLayoutMode);
  const selectedProducts = (Array.isArray(products) ? products : []).slice(
    0,
    maxProducts
  );

  const [logoResult, qrResult, ...productImgResults] = await Promise.all([
    showLogo
      ? getCachedOrLoad(`logo:${DEFAULT_COOPERATIVE_LOGO_SRC}`, async () => {
          try {
            const img = await loadImageElement(DEFAULT_COOPERATIVE_LOGO_SRC);
            return { image: img, objectUrl: '', corsError: false };
          } catch {
            return { image: null, objectUrl: '', corsError: false };
          }
        })
      : Promise.resolve({ image: null, objectUrl: '', corsError: false }),
    showQr && catalogUrl
      ? getCachedOrLoad(`qr:${catalogUrl}`, async () => {
          try {
            const dataUrl = await generateCatalogQrDataUrl(catalogUrl, {
              width: 320,
              margin: 1,
              errorCorrectionLevel: catalogUrl.length > 45 ? 'L' : 'M',
            });
            const img = dataUrl ? await loadImageElement(dataUrl) : null;
            return { image: img, objectUrl: '', corsError: false };
          } catch {
            return { image: null, objectUrl: '', corsError: false };
          }
        })
      : Promise.resolve({ image: null, objectUrl: '', corsError: false }),
    ...selectedProducts.map((product) => {
      const override = localPhotoOverrides?.[product.id] || '';
      const rawUrl = String(product?.image_url ?? '').trim();
      const cacheKey = override
        ? `override:${product.id}:${override}`
        : `prod:${rawUrl}`;
      if (!override && !rawUrl) {
        return Promise.resolve({ image: null, objectUrl: '', corsError: false });
      }
      return getCachedOrLoad(cacheKey, () =>
        loadCanvasProductImage(rawUrl, override)
      );
    }),
  ]);

  const corsBlockedProductIds = [];
  const productImages = selectedProducts.map((product, idx) => {
    const res = productImgResults[idx];
    if (res?.corsError) {
      corsBlockedProductIds.push(product.id);
    }
    return res?.image || null;
  });

  drawPromoPosterToCanvas(canvas, {
    village,
    products: selectedProducts,
    formatId,
    styleId,
    posterMode: resolvedPosterMode,
    layoutMode: resolvedLayoutMode,
    pageNumber,
    totalPages,
    headline,
    headlineFontId,
    subtitle,
    footerNote,
    showQr,
    showLogo,
    catalogUrl,
    logoImage: logoResult?.image || null,
    qrImage: qrResult?.image || null,
    productImages,
  });

  if (!cache) {
    for (const res of productImgResults) {
      if (res?.objectUrl && typeof URL?.revokeObjectURL === 'function') {
        try {
          URL.revokeObjectURL(res.objectUrl);
        } catch {
          // ignore
        }
      }
    }
  }

  return {
    corsBlockedProductIds,
    catalogUrl,
  };
}

/**
 * Exports a canvas to PNG or JPG and triggers an immediate client-side browser download.
 */
export function downloadCanvasAsImage(
  canvas,
  { filename = 'poster-kdkmp.png', mimeType = 'image/png', quality = 0.92 } = {}
) {
  return new Promise((resolve, reject) => {
    if (!canvas) {
      reject(new Error('Pratinjau poster belum siap.'));
      return;
    }

    const triggerDownload = (href) => {
      const link = document.createElement('a');
      link.href = href;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    };

    if (typeof canvas.toBlob === 'function') {
      canvas.toBlob(
        (blob) => {
          if (!blob) {
            reject(new Error('Gagal mengekspor gambar poster.'));
            return;
          }
          const objectUrl = URL.createObjectURL(blob);
          triggerDownload(objectUrl);
          setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);
          resolve();
        },
        mimeType,
        mimeType === 'image/jpeg' ? quality : undefined
      );
      return;
    }

    const dataUrl = canvas.toDataURL(mimeType, quality);
    triggerDownload(dataUrl);
    resolve();
  });
}
