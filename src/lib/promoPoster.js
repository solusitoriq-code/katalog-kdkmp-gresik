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

export const MAX_PROMO_PRODUCTS = 4;

export const PROMO_FORMATS = [
  { id: 'feed', label: 'Feed IG 4:5', width: 1080, height: 1350 },
  { id: 'square', label: 'Persegi 1:1', width: 1080, height: 1080 },
  { id: 'story', label: 'Story / WA 9:16', width: 1080, height: 1920 },
];

export const PROMO_STYLES = [
  { id: 'red-spotlight', label: 'Sorotan Merah' },
  { id: 'white-editorial', label: 'Katalog Bersih' },
  { id: 'price-burst', label: 'Kupon Hemat' },
];

export const PROMO_BADGE_PRESETS = [
  'PROMO SPESIAL',
  'HARGA HEMAT',
  'PRODUK UNGGULAN',
  'TEBUS MURAH',
  'STOK TERBATAS',
];

const FONT_STACK =
  '"Plus Jakarta Sans", ui-sans-serif, system-ui, -apple-system, sans-serif';

export function getPromoFormatSpec(formatId) {
  return (
    PROMO_FORMATS.find((item) => item.id === formatId) || PROMO_FORMATS[0]
  );
}

export function getPromoStyleSpec(styleId) {
  return PROMO_STYLES.find((item) => item.id === styleId) || PROMO_STYLES[0];
}

export function resolvePromoPalette() {
  const fallback = {
    primary: 'rgb(215, 38, 47)',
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
  };

  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return fallback;
  }

  const styles = window.getComputedStyle(document.documentElement);
  const pick = (cssVar, fb) => styles.getPropertyValue(cssVar).trim() || fb;

  return {
    primary: pick('--color-primary-700', fallback.primary),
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
  };
}

export function resolvePromoProductInfo(product) {
  const price = Math.max(0, Math.round(Number(product?.price ?? 0) || 0));
  const rawOriginal = Number(product?.original_price ?? 0) || 0;
  const originalPrice =
    rawOriginal > price ? Math.round(rawOriginal) : 0;
  const discountPercent = calcDiscountPercent(originalPrice, price);
  const savingsAmount = originalPrice > price ? originalPrice - price : 0;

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
    imageUrl: String(product?.image_url ?? '').trim(),
  };
}

export function buildPromoPosterFilename({
  village,
  formatId = 'feed',
  ext = 'png',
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
  return `poster-kdkmp-${rawSlug || 'koperasi'}-${formatTag}.${safeExt}`;
}

export function buildPromoCaption({
  village,
  products = [],
  headline = 'PROMO SPESIAL',
  subtitle = '',
  footerNote = '',
  catalogUrl = '',
  showWhatsapp = true,
} = {}) {
  const list = Array.isArray(products) ? products.slice(0, MAX_PROMO_PRODUCTS) : [];
  const coopName =
    String(village?.business_name ?? '').trim() ||
    (formatCooperativeLogoLabel(village)
      ? `KDKMP ${formatCooperativeLogoLabel(village)}`
      : 'KDKMP');
  const cleanHeadline = String(headline ?? '').trim() || 'PROMO SPESIAL';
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

async function fetchCorsImageBitmap(url) {
  if (typeof fetch !== 'function' || typeof URL?.createObjectURL !== 'function') {
    const img = await loadImageElement(url, { crossOrigin: 'anonymous' });
    return { image: img, objectUrl: '' };
  }
  const response = await fetch(url, {
    mode: 'cors',
    credentials: 'omit',
    cache: 'no-store',
  });
  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`);
  }
  const blob = await response.blob();
  const objectUrl = URL.createObjectURL(blob);
  try {
    const img = await loadImageElement(objectUrl);
    return { image: img, objectUrl };
  } catch (err) {
    URL.revokeObjectURL(objectUrl);
    throw err;
  }
}

/**
 * Releases object URLs retained in a poster image cache.
 */
export function releasePosterImageCache(cache) {
  if (!(cache instanceof Map)) return;
  for (const entry of cache.values()) {
    if (entry?.objectUrl && typeof URL?.revokeObjectURL === 'function') {
      try {
        URL.revokeObjectURL(entry.objectUrl);
      } catch {
        // ignore
      }
    }
  }
  cache.clear();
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
  { weight = 800, startSize = 44, minSize = 24, maxWidth = 600 }
) {
  for (let size = startSize; size >= minSize; size -= 2) {
    ctx.font = `${weight} ${size}px ${FONT_STACK}`;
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

function drawBadgePill(
  ctx,
  text,
  centerX,
  centerY,
  {
    bg,
    color,
    border = null,
    fontSize = 22,
    weight = 800,
    padX = 24,
    height = 46,
    maxWidth = 600,
    align = 'center',
  }
) {
  const label = String(text ?? '').trim();
  if (!label) return { width: 0, height: 0 };

  ctx.save();
  const fittedSize = fitTextSize(ctx, label, {
    weight,
    startSize: fontSize,
    minSize: 14,
    maxWidth: maxWidth - padX * 2,
  });
  ctx.font = `${weight} ${fittedSize}px ${FONT_STACK}`;
  const textWidth = Math.min(ctx.measureText(label).width, maxWidth - padX * 2);
  const pillWidth = Math.min(maxWidth, textWidth + padX * 2);

  let leftX = centerX - pillWidth / 2;
  if (align === 'left') leftX = centerX;
  if (align === 'right') leftX = centerX - pillWidth;

  const topY = centerY - height / 2;
  fillRoundedRect(ctx, leftX, topY, pillWidth, height, height / 2, {
    fill: bg,
    stroke: border,
    lineWidth: border ? 2 : 0,
  });

  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, leftX + pillWidth / 2, centerY + 1, pillWidth - padX * 1.4);
  ctx.restore();

  return { width: pillWidth, height };
}

function drawContainImage(ctx, img, x, y, w, h, padding = 16) {
  if (!img || !img.width || !img.height) return;
  const availW = Math.max(10, w - padding * 2);
  const availH = Math.max(10, h - padding * 2);
  const scale = Math.min(availW / img.width, availH / img.height);
  const drawW = img.width * scale;
  const drawH = img.height * scale;
  const drawX = x + (w - drawW) / 2;
  const drawY = y + (h - drawH) / 2;
  ctx.drawImage(img, drawX, drawY, drawW, drawH);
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

function drawDiscountCircleBadge(ctx, discountPercent, cx, cy, radius, palette) {
  if (!discountPercent || discountPercent <= 0) return;
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.fillStyle = palette.primary;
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

export function computeProductCardRects(bodyRect, count, formatId) {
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

  const colW = (w - gap) / 2;
  const rowH = (h - gap) / 2;
  return [
    { x, y, w: colW, h: rowH, variant: 'vertical' },
    { x: x + colW + gap, y, w: colW, h: rowH, variant: 'vertical' },
    { x, y: y + rowH + gap, w: colW, h: rowH, variant: 'vertical' },
    { x: x + colW + gap, y: y + rowH + gap, w: colW, h: rowH, variant: 'vertical' },
  ];
}

function drawHeroProduct(ctx, rect, item, image, palette) {
  const { x, y, w, h } = rect;
  const isCompact = h < 740;
  const stageRatio = isCompact ? 0.47 : 0.53;
  const stageH = Math.round(h * stageRatio);
  const stagePad = 24;
  const stageX = x + stagePad;
  const stageY = y + stagePad;
  const stageW = w - stagePad * 2;
  const stageInnerH = stageH - stagePad;

  fillRoundedRect(ctx, stageX, stageY, stageW, stageInnerH, 24, {
    fill: palette.surface,
  });

  if (image) {
    drawContainImage(ctx, image, stageX, stageY, stageW, stageInnerH, 20);
  } else {
    drawProductPlaceholder(ctx, stageX, stageY, stageW, stageInnerH, palette);
  }

  // Subtle horizontal divider separating white photo stage from details
  ctx.save();
  ctx.strokeStyle = palette.border;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x + 36, stageY + stageInnerH);
  ctx.lineTo(x + w - 36, stageY + stageInnerH);
  ctx.stroke();
  ctx.restore();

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
  } else if (item.isFeatured) {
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
      palette
    );
  }

  // Details zone
  const infoY = stageY + stageInnerH + (isCompact ? 16 : 22);
  const infoH = y + h - infoY - 16;
  const centerX = x + w / 2;
  let cursorY = infoY + 4;

  const metaParts = [item.categoryName, item.unit ? `Satuan ${item.unit}` : ''].filter(
    Boolean
  );
  if (metaParts.length > 0) {
    drawBadgePill(ctx, metaParts.join(' · '), centerX, cursorY + 17, {
      bg: palette.surfaceMuted,
      color: palette.text2,
      fontSize: 20,
      weight: 700,
      height: 34,
      padX: 20,
      maxWidth: w - 64,
    });
    cursorY += isCompact ? 44 : 50;
  }

  const nameLayout = fitWrappedText(ctx, item.name, {
    weight: 800,
    startSize: infoH > 350 ? 50 : isCompact ? 40 : 44,
    minSize: 28,
    maxWidth: w - 72,
    maxLines: 2,
  });
  ctx.save();
  ctx.fillStyle = palette.text;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `800 ${nameLayout.fontSize}px ${FONT_STACK}`;
  const lineH = Math.round(nameLayout.fontSize * 1.14);
  for (let i = 0; i < nameLayout.lines.length; i += 1) {
    ctx.fillText(
      nameLayout.lines[i],
      centerX,
      cursorY + nameLayout.fontSize * 0.52 + i * lineH
    );
  }
  ctx.restore();

  cursorY += nameLayout.lines.length * lineH + (isCompact ? 14 : 20);

  if (item.originalPrice > item.price) {
    const origText = formatRupiah(item.originalPrice);
    drawStrikethroughText(ctx, origText, centerX, cursorY + 12, {
      font: `700 ${isCompact ? 26 : 30}px ${FONT_STACK}`,
      color: palette.text3,
      align: 'center',
    });
    cursorY += isCompact ? 34 : 40;
  }

  // Big primary price pill
  const priceText = formatRupiah(item.price);
  const unitLabel = item.unit ? ` / ${item.unit}` : '';
  const priceSize = infoH > 350 ? 64 : isCompact ? 50 : 56;
  ctx.save();
  ctx.font = `800 ${priceSize}px ${FONT_STACK}`;
  const priceWidth = ctx.measureText(priceText).width;
  ctx.font = `700 26px ${FONT_STACK}`;
  const unitWidth = unitLabel ? ctx.measureText(unitLabel).width : 0;
  const pillW = Math.min(w - 64, priceWidth + unitWidth + 68);
  const pillH = priceSize + (isCompact ? 24 : 30);
  const pillX = centerX - pillW / 2;
  const pillY = cursorY;

  fillRoundedRect(ctx, pillX, pillY, pillW, pillH, 20, {
    fill: palette.primary,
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

  cursorY += pillH + 12;

  if (item.savingsAmount > 0 && cursorY + 34 <= y + h) {
    drawBadgePill(ctx, `Hemat ${formatRupiah(item.savingsAmount)}`, centerX, cursorY + 18, {
      bg: palette.okSoft,
      color: palette.ok,
      border: palette.ok,
      fontSize: 20,
      weight: 800,
      height: 36,
      padX: 20,
      maxWidth: w - 80,
    });
  }
}

function drawGridProductCard(ctx, rect, item, image, palette, styleId) {
  const { x, y, w, h, variant } = rect;
  const isHorizontal = variant === 'horizontal' || w > h * 1.3;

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
    const imgBoxW = Math.round(w * 0.42);
    const pad = 18;
    const imgX = x + pad;
    const imgY = y + pad;
    const imgW = imgBoxW - pad;
    const imgH = h - pad * 2;

    fillRoundedRect(ctx, imgX, imgY, imgW, imgH, 18, {
      fill: palette.surface,
    });
    if (image) {
      drawContainImage(ctx, image, imgX, imgY, imgW, imgH, 12);
    } else {
      drawProductPlaceholder(ctx, imgX, imgY, imgW, imgH, palette);
    }

    ctx.save();
    ctx.strokeStyle = palette.border;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(imgX + imgW + 8, y + 20);
    ctx.lineTo(imgX + imgW + 8, y + h - 20);
    ctx.stroke();
    ctx.restore();

    if (item.discountPercent > 0) {
      drawDiscountCircleBadge(
        ctx,
        item.discountPercent,
        imgX + imgW - 34,
        imgY + 34,
        34,
        palette
      );
    }

    const textX = imgX + imgW + 24;
    const textW = x + w - textX - 24;
    let curY = y + 30;

    if (item.unit || item.categoryName) {
      const tag = [item.categoryName, item.unit].filter(Boolean).join(' · ');
      ctx.save();
      ctx.font = `700 20px ${FONT_STACK}`;
      ctx.fillStyle = palette.text3;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText(tag, textX, curY, textW);
      ctx.restore();
      curY += 30;
    }

    const nameLayout = fitWrappedText(ctx, item.name, {
      weight: 800,
      startSize: 34,
      minSize: 22,
      maxWidth: textW,
      maxLines: 2,
    });
    ctx.save();
    ctx.fillStyle = palette.text;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.font = `800 ${nameLayout.fontSize}px ${FONT_STACK}`;
    const lineH = Math.round(nameLayout.fontSize * 1.16);
    for (let i = 0; i < nameLayout.lines.length; i += 1) {
      ctx.fillText(nameLayout.lines[i], textX, curY + i * lineH, textW);
    }
    ctx.restore();
    curY += nameLayout.lines.length * lineH + 14;

    if (item.originalPrice > item.price) {
      drawStrikethroughText(ctx, formatRupiah(item.originalPrice), textX, curY + 12, {
        font: `700 24px ${FONT_STACK}`,
        color: palette.text3,
        align: 'left',
      });
      curY += 32;
    }

    const priceSize = fitTextSize(ctx, formatRupiah(item.price), {
      weight: 800,
      startSize: 44,
      minSize: 26,
      maxWidth: textW,
    });
    ctx.save();
    ctx.fillStyle = palette.primary;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.font = `800 ${priceSize}px ${FONT_STACK}`;
    ctx.fillText(formatRupiah(item.price), textX, curY, textW);
    ctx.restore();

    if (item.unit) {
      ctx.save();
      ctx.fillStyle = palette.text2;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.font = `600 22px ${FONT_STACK}`;
      ctx.fillText(`per ${item.unit}`, textX, curY + priceSize + 8, textW);
      ctx.restore();
    }
    return;
  }

  // Vertical card
  const pad = 16;
  const isCompactCard = h < 360;
  const imgH = Math.round(h * (isCompactCard ? 0.46 : 0.53));
  const imgX = x + pad;
  const imgY = y + pad;
  const imgW = w - pad * 2;
  const imgInnerH = imgH - pad;

  fillRoundedRect(ctx, imgX, imgY, imgW, imgInnerH, 18, {
    fill: palette.surface,
  });
  if (image) {
    drawContainImage(ctx, image, imgX, imgY, imgW, imgInnerH, 10);
  } else {
    drawProductPlaceholder(ctx, imgX, imgY, imgW, imgInnerH, palette);
  }

  ctx.save();
  ctx.strokeStyle = palette.border;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(x + 20, imgY + imgInnerH);
  ctx.lineTo(x + w - 20, imgY + imgInnerH);
  ctx.stroke();
  ctx.restore();

  if (item.discountPercent > 0) {
    drawDiscountCircleBadge(
      ctx,
      item.discountPercent,
      imgX + imgW - 34,
      imgY + 34,
      32,
      palette
    );
  }

  const infoW = w - 40;
  const centerX = x + w / 2;
  const curY = imgY + imgInnerH + 14;

  const nameLayout = fitWrappedText(ctx, item.name, {
    weight: 800,
    startSize: h > 420 ? 30 : isCompactCard ? 24 : 26,
    minSize: 18,
    maxWidth: infoW,
    maxLines: 2,
  });
  ctx.save();
  ctx.fillStyle = palette.text;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.font = `800 ${nameLayout.fontSize}px ${FONT_STACK}`;
  const lineH = Math.round(nameLayout.fontSize * 1.14);
  for (let i = 0; i < nameLayout.lines.length; i += 1) {
    ctx.fillText(nameLayout.lines[i], centerX, curY + i * lineH, infoW);
  }
  ctx.restore();

  const priceBlockBottom = y + h - 18;
  const priceText = formatRupiah(item.price);
  const priceSize = fitTextSize(ctx, priceText, {
    weight: 800,
    startSize: h > 420 ? 38 : isCompactCard ? 32 : 34,
    minSize: 22,
    maxWidth: infoW,
  });
  const unitGap = item.unit ? 24 : 0;
  const priceY = priceBlockBottom - priceSize - unitGap;

  if (item.originalPrice > item.price) {
    drawStrikethroughText(
      ctx,
      formatRupiah(item.originalPrice),
      centerX,
      priceY - 14,
      {
        font: `700 ${isCompactCard ? 18 : 20}px ${FONT_STACK}`,
        color: palette.text3,
        align: 'center',
      }
    );
  }

  ctx.save();
  ctx.fillStyle = palette.primary;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.font = `800 ${priceSize}px ${FONT_STACK}`;
  ctx.fillText(priceText, centerX, priceY, infoW);

  if (item.unit) {
    ctx.fillStyle = palette.text2;
    ctx.font = `600 19px ${FONT_STACK}`;
    ctx.fillText(`per ${item.unit}`, centerX, priceY + priceSize + 4, infoW);
  }
  ctx.restore();
}

function drawFooterBar(
  ctx,
  footerRect,
  {
    village,
    logoImage,
    qrImage,
    showQr,
    showWhatsapp,
    footerNote,
    catalogUrl,
    darkMode,
    palette,
  }
) {
  const { x, y, w, h } = footerRect;
  const padX = 28;

  const hasQr = Boolean(showQr && qrImage);
  const qrSize = hasQr ? Math.min(136, h - 46) : 0;
  const qrBoxW = hasQr ? qrSize + 20 : 0;
  const qrBoxH = hasQr ? qrSize + 40 : 0;
  const qrX = x + w - padX - qrBoxW;
  const qrY = y + (h - qrBoxH) / 2;

  const hasLogo = Boolean(logoImage);
  const logoH = hasLogo ? Math.min(176, h - 16) : 0;
  const logoW = hasLogo ? Math.round(logoH * 1.22) : 0;
  const logoX = x + padX;
  const logoY = y + (h - logoH) / 2;

  if (hasLogo) {
    fillRoundedRect(ctx, logoX, logoY, logoW, logoH, 16, {
      fill: palette.surface,
      stroke: darkMode ? null : palette.border,
      lineWidth: 2,
    });
    drawCompactCooperativeLogoToCanvas(
      ctx,
      { x: logoX, y: logoY, w: logoW, h: logoH },
      logoImage,
      village,
      { textColor: palette.text }
    );
  }

  const infoX = hasLogo ? logoX + logoW + 24 : x + padX;
  const infoRight = hasQr ? qrX - 24 : x + w - padX;
  const infoW = Math.max(120, infoRight - infoX);

  const coopName =
    String(village?.business_name ?? '').trim() ||
    (formatCooperativeLogoLabel(village)
      ? `KDKMP ${formatCooperativeLogoLabel(village)}`
      : 'KDKMP Gresik');

  const subdistrictName = String(village?.subdistrict_name ?? '').trim();
  const locationLine = subdistrictName ? `Kec. ${subdistrictName} · Kab. Gresik` : '';
  const displayWa = showWhatsapp
    ? formatDisplayWhatsapp(village?.whatsapp_number)
    : '';
  const cleanNote = String(footerNote ?? '').trim();
  const shortUrl = catalogUrl
    ? catalogUrl.replace(/^https?:\/\//i, '')
    : '';

  const textPrimary = darkMode ? palette.surface : palette.text;
  const textSecondary = darkMode ? palette.primarySoft : palette.text2;

  const detailLines = [];
  if (locationLine) detailLines.push({ text: locationLine, bold: false });
  if (displayWa) detailLines.push({ text: `WA: ${displayWa}`, bold: true });
  if (cleanNote) {
    detailLines.push({ text: cleanNote, bold: false });
  } else if (shortUrl) {
    detailLines.push({ text: shortUrl, bold: false });
  }

  const titleSize = fitTextSize(ctx, coopName, {
    weight: 800,
    startSize: h >= 190 ? 34 : 30,
    minSize: 20,
    maxWidth: infoW,
  });
  const totalBlockH = titleSize + 10 + detailLines.slice(0, 3).length * 30;
  let curY = y + Math.max(20, (h - totalBlockH) / 2);

  ctx.save();
  ctx.fillStyle = textPrimary;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.font = `800 ${titleSize}px ${FONT_STACK}`;
  ctx.fillText(coopName, infoX, curY, infoW);
  curY += titleSize + 10;

  for (const item of detailLines.slice(0, 3)) {
    ctx.fillStyle = item.bold ? textPrimary : textSecondary;
    ctx.font = `${item.bold ? 700 : 600} 22px ${FONT_STACK}`;
    ctx.fillText(item.text, infoX, curY, infoW);
    curY += 30;
  }
  ctx.restore();

  if (hasQr) {
    fillRoundedRect(ctx, qrX, qrY, qrBoxW, qrBoxH, 16, {
      fill: palette.surface,
      stroke: darkMode ? null : palette.border,
      lineWidth: 2,
    });
    ctx.drawImage(qrImage, qrX + 10, qrY + 8, qrSize, qrSize);
    ctx.save();
    ctx.fillStyle = palette.text;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `800 15px ${FONT_STACK}`;
    ctx.fillText('SCAN KATALOG', qrX + qrBoxW / 2, qrY + qrSize + 24);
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
    headline = 'PROMO SPESIAL',
    subtitle = '',
    footerNote = '',
    showQr = true,
    showWhatsapp = true,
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
  const W = format.width;
  const H = format.height;

  canvas.width = W;
  canvas.height = H;

  const isStory = format.id === 'story';
  const topSafe = isStory ? 84 : 0;
  const bottomSafe = isStory ? 68 : 0;
  const marginX = 44;
  const innerW = W - marginX * 2;

  const safeProducts = (Array.isArray(products) ? products : [])
    .slice(0, MAX_PROMO_PRODUCTS)
    .map(resolvePromoProductInfo);

  const cleanHeadline = String(headline ?? '').trim() || 'PROMO SPESIAL';
  const cleanSubtitle = String(subtitle ?? '').trim();
  const resolvedCatalogUrl =
    String(catalogUrl ?? '').trim() || buildVillageCatalogUrl(village);

  const headerH = isStory ? 228 : format.id === 'square' ? 164 : 186;
  const footerH = isStory ? 216 : format.id === 'square' ? 176 : 196;
  const bodyGap = 22;

  if (style === 'red-spotlight') {
    // Solid red background with crisp geometric blocks
    ctx.fillStyle = palette.primary;
    ctx.fillRect(0, 0, W, H);

    ctx.save();
    ctx.fillStyle = palette.primaryDark;
    ctx.beginPath();
    ctx.moveTo(W - 340, 0);
    ctx.lineTo(W, 0);
    ctx.lineTo(W, 290);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.arc(90, H - 90, 220, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Header
    const headerTop = topSafe + 26;
    const headerCenterY = headerTop + (headerH - 26) / 2;

    const pillY = cleanSubtitle ? headerCenterY - 34 : headerCenterY;
    drawBadgePill(ctx, cleanHeadline, W / 2, pillY, {
      bg: palette.surface,
      color: palette.primary,
      fontSize: 34,
      weight: 800,
      height: 64,
      padX: 36,
      maxWidth: innerW,
    });

    if (cleanSubtitle) {
      const subSize = fitTextSize(ctx, cleanSubtitle, {
        weight: 800,
        startSize: 38,
        minSize: 22,
        maxWidth: innerW,
      });
      ctx.save();
      ctx.fillStyle = palette.surface;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `800 ${subSize}px ${FONT_STACK}`;
      ctx.fillText(cleanSubtitle, W / 2, pillY + 62, innerW);
      ctx.restore();
    }

    const bodyTop = topSafe + headerH;
    const footerTop = H - bottomSafe - 28 - footerH;
    const bodyH = Math.max(240, footerTop - bodyGap - bodyTop);

    if (safeProducts.length <= 1) {
      fillRoundedRect(ctx, marginX, bodyTop, innerW, bodyH, 32, {
        fill: palette.surface,
      });
      if (safeProducts.length === 1) {
        drawHeroProduct(
          ctx,
          { x: marginX, y: bodyTop, w: innerW, h: bodyH },
          safeProducts[0],
          productImages[0] || null,
          palette
        );
      }
    } else {
      const rects = computeProductCardRects(
        { x: marginX, y: bodyTop, w: innerW, h: bodyH },
        safeProducts.length,
        format.id
      );
      for (let i = 0; i < rects.length; i += 1) {
        drawGridProductCard(
          ctx,
          rects[i],
          safeProducts[i],
          productImages[i] || null,
          palette,
          style
        );
      }
    }

    // Crisp white footer card
    fillRoundedRect(ctx, marginX, footerTop, innerW, footerH, 28, {
      fill: palette.surface,
    });
    drawFooterBar(
      ctx,
      { x: marginX, y: footerTop, w: innerW, h: footerH },
      {
        village,
        logoImage,
        qrImage,
        showQr,
        showWhatsapp,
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
    ctx.fillRect(0, 0, W, 18);

    const headerTop = topSafe + 34;
    const labelText =
      formatCooperativeLogoLabel(village)
        ? `KDKMP ${formatCooperativeLogoLabel(village)}`
        : village?.business_name || 'KDKMP Gresik';

    drawBadgePill(ctx, cleanHeadline, marginX, headerTop + 28, {
      bg: palette.primary,
      color: palette.surface,
      fontSize: 28,
      weight: 800,
      height: 54,
      padX: 28,
      maxWidth: innerW * 0.65,
      align: 'left',
    });

    const headlineText = cleanSubtitle || labelText;
    const headerRightReserve = logoImage ? 186 : 0;
    const subSize = fitTextSize(ctx, headlineText, {
      weight: 800,
      startSize: 42,
      minSize: 24,
      maxWidth: innerW - headerRightReserve,
    });
    ctx.save();
    ctx.fillStyle = palette.text;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.font = `800 ${subSize}px ${FONT_STACK}`;
    ctx.fillText(headlineText, marginX, headerTop + 72, innerW - headerRightReserve);
    ctx.restore();

    const dividerY = topSafe + headerH - 12;
    if (logoImage) {
      const miniH = Math.min(126, dividerY - headerTop - 8);
      const miniW = Math.round(miniH * 1.22);
      const miniX = W - marginX - miniW;
      const miniY =
        headerTop + Math.max(0, (dividerY - headerTop - miniH) / 2 - 4);
      fillRoundedRect(ctx, miniX, miniY, miniW, miniH, 14, {
        fill: palette.surface,
        stroke: palette.border,
        lineWidth: 1.5,
      });
      drawCompactCooperativeLogoToCanvas(
        ctx,
        { x: miniX, y: miniY, w: miniW, h: miniH },
        logoImage,
        village,
        { textColor: palette.text }
      );
    }

    ctx.fillStyle = palette.border;
    ctx.fillRect(marginX, dividerY, innerW, 2);

    const bodyTop = dividerY + 20;
    const footerTop = H - bottomSafe - footerH;
    const bodyH = Math.max(240, footerTop - bodyGap - bodyTop);

    if (safeProducts.length <= 1) {
      fillRoundedRect(ctx, marginX, bodyTop, innerW, bodyH, 28, {
        fill: palette.surface,
        stroke: palette.border,
        lineWidth: 2,
      });
      if (safeProducts.length === 1) {
        drawHeroProduct(
          ctx,
          { x: marginX, y: bodyTop, w: innerW, h: bodyH },
          safeProducts[0],
          productImages[0] || null,
          palette
        );
      }
    } else {
      const rects = computeProductCardRects(
        { x: marginX, y: bodyTop, w: innerW, h: bodyH },
        safeProducts.length,
        format.id
      );
      for (let i = 0; i < rects.length; i += 1) {
        drawGridProductCard(
          ctx,
          rects[i],
          safeProducts[i],
          productImages[i] || null,
          palette,
          style
        );
      }
    }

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
        logoImage,
        qrImage,
        showQr,
        showWhatsapp,
        footerNote,
        catalogUrl: resolvedCatalogUrl,
        darkMode: true,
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
  const couponHeaderY = cardY + 34;
  const couponHeaderH = cleanSubtitle ? 132 : 96;
  const contentX = cardX + 36;
  const contentW = cardW - 72;

  fillRoundedRect(ctx, contentX, couponHeaderY, contentW, couponHeaderH, 20, {
    fill: palette.primary,
  });

  const headCenterY = cleanSubtitle
    ? couponHeaderY + 44
    : couponHeaderY + couponHeaderH / 2;
  const titleFontSize = fitTextSize(ctx, cleanHeadline, {
    weight: 800,
    startSize: 40,
    minSize: 24,
    maxWidth: contentW - 48,
  });
  ctx.save();
  ctx.fillStyle = palette.surface;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `800 ${titleFontSize}px ${FONT_STACK}`;
  ctx.fillText(cleanHeadline, cardX + cardW / 2, headCenterY, contentW - 48);

  if (cleanSubtitle) {
    const subSize = fitTextSize(ctx, cleanSubtitle, {
      weight: 700,
      startSize: 28,
      minSize: 18,
      maxWidth: contentW - 48,
    });
    ctx.fillStyle = palette.primarySoft;
    ctx.font = `700 ${subSize}px ${FONT_STACK}`;
    ctx.fillText(cleanSubtitle, cardX + cardW / 2, couponHeaderY + 96, contentW - 48);
  }
  ctx.restore();

  const stubH = isStory ? 210 : format.id === 'square' ? 172 : 190;
  const stubTop = cardY + cardH - 28 - stubH;
  const bodyTop = couponHeaderY + couponHeaderH + 20;
  const bodyH = Math.max(220, stubTop - 24 - bodyTop);

  if (safeProducts.length <= 1) {
    if (safeProducts.length === 1) {
      drawHeroProduct(
        ctx,
        { x: contentX, y: bodyTop, w: contentW, h: bodyH },
        safeProducts[0],
        productImages[0] || null,
        palette
      );
    }
  } else {
    const rects = computeProductCardRects(
      { x: contentX, y: bodyTop, w: contentW, h: bodyH },
      safeProducts.length,
      format.id
    );
    for (let i = 0; i < rects.length; i += 1) {
      drawGridProductCard(
        ctx,
        rects[i],
        safeProducts[i],
        productImages[i] || null,
        palette,
        style
      );
    }
  }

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
      logoImage,
      qrImage,
      showQr,
      showWhatsapp,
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
    headline = 'PROMO SPESIAL',
    subtitle = '',
    footerNote = '',
    showQr = true,
    showWhatsapp = true,
    localPhotoOverrides = {},
    imageCache = null,
  } = {}
) {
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
  const selectedProducts = (Array.isArray(products) ? products : []).slice(
    0,
    MAX_PROMO_PRODUCTS
  );

  const [logoResult, qrResult, ...productImgResults] = await Promise.all([
    getCachedOrLoad(`logo:${DEFAULT_COOPERATIVE_LOGO_SRC}`, async () => {
      try {
        const img = await loadImageElement(DEFAULT_COOPERATIVE_LOGO_SRC);
        return { image: img, objectUrl: '', corsError: false };
      } catch {
        return { image: null, objectUrl: '', corsError: false };
      }
    }),
    showQr && catalogUrl
      ? getCachedOrLoad(`qr:${catalogUrl}`, async () => {
          try {
            const dataUrl = await generateCatalogQrDataUrl(catalogUrl, {
              width: 320,
              margin: 1,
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
    headline,
    subtitle,
    footerNote,
    showQr,
    showWhatsapp,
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
