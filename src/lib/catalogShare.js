export const DEFAULT_CATALOG_ORIGIN = 'https://katalog-kdkmp-gresik.pages.dev';

/**
 * Builds the public catalog URL for a KDKMP village or kelurahan.
 */
export function buildVillageCatalogUrl(village, customOrigin) {
  if (!village?.subdistrict_slug || !village?.slug) return '';
  const base =
    customOrigin ||
    (typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : DEFAULT_CATALOG_ORIGIN);
  return `${base.replace(/\/+$/, '')}/${village.subdistrict_slug}/${village.slug}`;
}

/**
 * Generates a square PNG data URL containing the catalog QR code.
 */
export async function generateCatalogQrDataUrl(
  url,
  { width = 512, margin = 2, errorCorrectionLevel = 'M' } = {}
) {
  const cleanUrl = String(url ?? '').trim();
  if (!cleanUrl) return '';
  const { default: QRCode } = await import('qrcode');
  return QRCode.toDataURL(cleanUrl, {
    width,
    margin,
    errorCorrectionLevel,
  });
}

/**
 * Formats a WhatsApp number (e.g. 6281234567890) into a readable local display string (0812-3456-7890).
 */
export function formatDisplayWhatsapp(rawPhone) {
  const digits = String(rawPhone ?? '').replace(/\D/g, '');
  if (!digits) return '';
  let local = digits;
  if (local.startsWith('620')) {
    local = `0${local.slice(3)}`;
  } else if (local.startsWith('62')) {
    local = `0${local.slice(2)}`;
  } else if (local.startsWith('8')) {
    local = `0${local}`;
  }
  const chunks = local.match(/.{1,4}/g);
  return chunks ? chunks.join('-') : local;
}
