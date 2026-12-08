export const DEFAULT_COOPERATIVE_LOGO_SRC = '/logo-kdkmp.jpg';
export const COOPERATIVE_LOGO_WIDTH = 800;
export const COOPERATIVE_LOGO_HEIGHT = 607;

export const COOPERATIVE_LOGO_ARTWORK_CROP = {
  x: 100 / COOPERATIVE_LOGO_WIDTH,
  y: 54 / COOPERATIVE_LOGO_HEIGHT,
  w: 610 / COOPERATIVE_LOGO_WIDTH,
  h: 446 / COOPERATIVE_LOGO_HEIGHT,
};

const TEXT_CENTER_X = 428;
const TEXT_CENTER_Y = 544;
const TEXT_MAX_WIDTH = 420;

/**
 * Formats the territorial label rendered inside the KDKMP emblem
 * (e.g. "Desa Golokan", "Kelurahan Gulomantung").
 */
export function formatCooperativeLogoLabel(village) {
  if (!village || typeof village !== 'object') return '';

  const cleanName = String(village.name ?? '')
    .trim()
    .replace(/\s+/g, ' ');
  if (cleanName) {
    if (/^(desa|kelurahan|kel\.?)\s+/i.test(cleanName)) {
      return cleanName;
    }
    const prefix = village.type === 'kelurahan' ? 'Kelurahan' : 'Desa';
    return `${prefix} ${cleanName}`;
  }

  return String(village.business_name ?? '')
    .trim()
    .replace(/^(kdkmp|koperasi)\s+/i, '')
    .replace(/\s+/g, ' ');
}

/**
 * Splits a cooperative label into 1 or 2 balanced uppercase lines so long
 * village names stay legible without clipping.
 */
export function splitCooperativeLogoLines(label, maxCharsSingleLine = 16) {
  const upper = String(label ?? '')
    .trim()
    .replace(/\s+/g, ' ')
    .toUpperCase();
  if (!upper) return [];
  if (upper.length <= maxCharsSingleLine) return [upper];

  const words = upper.split(' ').filter(Boolean);
  if (words.length <= 1) return [upper];
  if (words.length === 2) return [words[0], words[1]];

  let bestSplit = 1;
  let bestScore = Infinity;
  for (let i = 1; i < words.length; i += 1) {
    const firstLen = words.slice(0, i).join(' ').length;
    const secondLen = words.slice(i).join(' ').length;
    const score = Math.max(firstLen, secondLen);
    if (score < bestScore) {
      bestScore = score;
      bestSplit = i;
    }
  }

  return [
    words.slice(0, bestSplit).join(' '),
    words.slice(bestSplit).join(' '),
  ];
}

export function buildCooperativeLogoFilename(village) {
  const rawSlug = String(village?.slug ?? 'koperasi')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return `logo-kdkmp-${rawSlug || 'koperasi'}.png`;
}

function resolveLogoColors() {
  const fallbackBg = 'rgb(255, 255, 255)';
  const fallbackText = 'rgb(28, 25, 23)';
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return { bgColor: fallbackBg, textColor: fallbackText };
  }

  const styles = window.getComputedStyle(document.documentElement);
  const bg = styles.getPropertyValue('--color-surface').trim();
  const text = styles.getPropertyValue('--color-text').trim();
  return {
    bgColor: bg || fallbackBg,
    textColor: text || fallbackText,
  };
}

function loadLogoImage(src) {
  return new Promise((resolve, reject) => {
    if (typeof Image === 'undefined') {
      reject(new Error('Browser API gambar tidak tersedia.'));
      return;
    }
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Gagal memuat logo default KDKMP.'));
    img.src = src;
  });
}

function fitFontSize(ctx, lines, { startSize, minSize, maxWidth, step = 2 }) {
  for (let size = startSize; size >= minSize; size -= step) {
    ctx.font = `800 ${size}px "Plus Jakarta Sans", ui-sans-serif, system-ui, sans-serif`;
    const widest = Math.max(...lines.map((line) => ctx.measureText(line).width));
    if (widest <= maxWidth) {
      return size;
    }
  }
  return minSize;
}

/**
 * Draws a compact, poster-ready KDKMP emblem (trimming excess whitespace around
 * /logo-kdkmp.jpg) with a scaled, legible village/kelurahan label underneath.
 */
export function drawCompactCooperativeLogoToCanvas(
  ctx,
  rect,
  image,
  village,
  {
    textColor = resolveLogoColors().textColor,
    singleLineMaxChars = 16,
    maxLines = 2,
  } = {}
) {
  if (!ctx || !rect) return;
  const { x, y, w, h } = rect;
  if (!(w > 0 && h > 0)) return;

  const padX = Math.max(6, Math.round(w * 0.045));
  const padTop = Math.max(4, Math.round(h * 0.035));
  const padBottom = Math.max(6, Math.round(h * 0.055));
  const textMaxW = Math.max(20, w - padX * 2);

  const label = formatCooperativeLogoLabel(village);
  const lines = splitCooperativeLogoLines(label, singleLineMaxChars).slice(
    0,
    maxLines
  );

  let textBlockH = 0;
  let fontSize = 0;
  let lineGap = 0;
  const labelGap = lines.length > 0 ? Math.max(4, Math.round(h * 0.025)) : 0;

  if (lines.length === 1) {
    fontSize = fitFontSize(ctx, lines, {
      startSize: Math.max(14, Math.round(h * 0.145)),
      minSize: 11,
      maxWidth: textMaxW,
      step: 1,
    });
    textBlockH = fontSize + labelGap;
  } else if (lines.length >= 2) {
    fontSize = fitFontSize(ctx, lines, {
      startSize: Math.max(12, Math.round(h * 0.115)),
      minSize: 10,
      maxWidth: textMaxW,
      step: 1,
    });
    lineGap = Math.round(fontSize * 1.15);
    textBlockH = fontSize + lineGap + labelGap;
  }

  const emblemAreaX = x + padX;
  const emblemAreaY = y + padTop;
  const emblemAreaW = textMaxW;
  const emblemAreaH = Math.max(24, h - padTop - padBottom - textBlockH);

  if (image) {
    const imgW = Number(image.naturalWidth || image.width || 0);
    const imgH = Number(image.naturalHeight || image.height || 0);
    if (imgW > 0 && imgH > 0) {
      const sx = Math.round(imgW * COOPERATIVE_LOGO_ARTWORK_CROP.x);
      const sy = Math.round(imgH * COOPERATIVE_LOGO_ARTWORK_CROP.y);
      const sw = Math.max(1, Math.round(imgW * COOPERATIVE_LOGO_ARTWORK_CROP.w));
      const sh = Math.max(1, Math.round(imgH * COOPERATIVE_LOGO_ARTWORK_CROP.h));
      const scale = Math.min(emblemAreaW / sw, emblemAreaH / sh);
      const drawW = sw * scale;
      const drawH = sh * scale;
      const drawX = emblemAreaX + (emblemAreaW - drawW) / 2;
      const drawY = emblemAreaY + (emblemAreaH - drawH) / 2;
      ctx.drawImage(image, sx, sy, sw, sh, drawX, drawY, drawW, drawH);
    } else {
      ctx.drawImage(image, emblemAreaX, emblemAreaY, emblemAreaW, emblemAreaH);
    }
  }

  if (lines.length === 0) return;

  ctx.save();
  ctx.fillStyle = textColor;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `800 ${fontSize}px "Plus Jakarta Sans", ui-sans-serif, system-ui, sans-serif`;
  const centerX = x + w / 2;

  if (lines.length === 1) {
    const textCenterY = y + h - padBottom - fontSize / 2;
    ctx.fillText(lines[0], centerX, textCenterY, textMaxW);
  } else {
    const line2CenterY = y + h - padBottom - fontSize / 2;
    const line1CenterY = line2CenterY - lineGap;
    ctx.fillText(lines[0], centerX, line1CenterY, textMaxW);
    ctx.fillText(lines[1], centerX, line2CenterY, textMaxW);
  }
  ctx.restore();
}

/**
 * Draws the default KDKMP emblem and village label onto a 2D canvas.
 */
export function drawCooperativeLogoToCanvas(
  canvas,
  image,
  village,
  colors = resolveLogoColors()
) {
  if (!canvas || typeof canvas.getContext !== 'function') {
    throw new Error('Canvas tidak tersedia.');
  }
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D tidak didukung pada perangkat ini.');
  }

  canvas.width = COOPERATIVE_LOGO_WIDTH;
  canvas.height = COOPERATIVE_LOGO_HEIGHT;

  ctx.fillStyle = colors.bgColor;
  ctx.fillRect(0, 0, COOPERATIVE_LOGO_WIDTH, COOPERATIVE_LOGO_HEIGHT);
  if (image) {
    ctx.drawImage(image, 0, 0, COOPERATIVE_LOGO_WIDTH, COOPERATIVE_LOGO_HEIGHT);
  }

  const label = formatCooperativeLogoLabel(village);
  const lines = splitCooperativeLogoLines(label, 18);
  if (lines.length === 0) return;

  ctx.fillStyle = colors.textColor;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  if (lines.length === 1) {
    const fontSize = fitFontSize(ctx, lines, {
      startSize: 30,
      minSize: 16,
      maxWidth: TEXT_MAX_WIDTH,
    });
    ctx.font = `800 ${fontSize}px "Plus Jakarta Sans", ui-sans-serif, system-ui, sans-serif`;
    ctx.fillText(lines[0], TEXT_CENTER_X, TEXT_CENTER_Y, TEXT_MAX_WIDTH);
    return;
  }

  const fontSize = fitFontSize(ctx, lines, {
    startSize: 24,
    minSize: 14,
    maxWidth: TEXT_MAX_WIDTH,
  });
  ctx.font = `800 ${fontSize}px "Plus Jakarta Sans", ui-sans-serif, system-ui, sans-serif`;
  const lineGap = Math.round(fontSize * 1.18);
  const startY = TEXT_CENTER_Y - lineGap / 2;
  ctx.fillText(lines[0], TEXT_CENTER_X, startY, TEXT_MAX_WIDTH);
  ctx.fillText(lines[1], TEXT_CENTER_X, startY + lineGap, TEXT_MAX_WIDTH);
}

/**
 * Generates a PNG data URL combining /logo-kdkmp.jpg and the cooperative's
 * village/kelurahan name for download in Admin Settings.
 */
export async function generateCooperativeLogoPngDataUrl(
  village,
  { logoSrc = DEFAULT_COOPERATIVE_LOGO_SRC } = {}
) {
  if (typeof document === 'undefined') {
    throw new Error('Lingkungan browser diperlukan untuk mengunduh logo.');
  }

  if (document.fonts?.ready) {
    await Promise.race([
      document.fonts.ready.catch(() => {}),
      new Promise((resolve) => setTimeout(resolve, 600)),
    ]);
  }

  const image = await loadLogoImage(logoSrc);
  const canvas = document.createElement('canvas');
  drawCooperativeLogoToCanvas(canvas, image, village);
  return canvas.toDataURL('image/png');
}
