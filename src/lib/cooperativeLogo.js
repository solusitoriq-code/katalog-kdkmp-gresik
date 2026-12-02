export const DEFAULT_COOPERATIVE_LOGO_SRC = '/logo-kdkmp.jpg';
export const COOPERATIVE_LOGO_WIDTH = 800;
export const COOPERATIVE_LOGO_HEIGHT = 607;

const TEXT_CENTER_X = 428;
const TEXT_CENTER_Y = 544;
const TEXT_MAX_WIDTH = 520;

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

function fitFontSize(ctx, lines, { startSize, minSize, maxWidth }) {
  for (let size = startSize; size >= minSize; size -= 2) {
    ctx.font = `800 ${size}px "Plus Jakarta Sans", ui-sans-serif, system-ui, sans-serif`;
    const widest = Math.max(...lines.map((line) => ctx.measureText(line).width));
    if (widest <= maxWidth) {
      return size;
    }
  }
  return minSize;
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
      startSize: 42,
      minSize: 22,
      maxWidth: TEXT_MAX_WIDTH,
    });
    ctx.font = `800 ${fontSize}px "Plus Jakarta Sans", ui-sans-serif, system-ui, sans-serif`;
    ctx.fillText(lines[0], TEXT_CENTER_X, TEXT_CENTER_Y, TEXT_MAX_WIDTH);
    return;
  }

  const fontSize = fitFontSize(ctx, lines, {
    startSize: 32,
    minSize: 18,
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
