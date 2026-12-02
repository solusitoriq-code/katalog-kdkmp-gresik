import { isReservedSlug } from '../config/reservedSlugs.js';

export const DEFAULT_SITE_URL = 'https://kdkmpgresik.my.id';
export const DEFAULT_DOCUMENT_TITLE = 'Katalog KDKMP Gresik';
export const DEFAULT_OG_IMAGE_PATH = '/logo-kdkmp.jpg';
export const DEFAULT_DESCRIPTION =
  'Katalog online Koperasi Desa/Kelurahan Merah Putih (KDKMP) Kabupaten Gresik.';

const SAFE_SLUG_PATTERN = /^[a-z0-9-]+$/;

/**
 * Escapes HTML special characters for safe embedding inside title and meta attributes.
 */
export function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Escapes XML special characters for safe embedding inside sitemap elements.
 */
export function escapeXml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function stripTrailingSlashes(url) {
  return String(url ?? '').trim().replace(/\/+$/, '');
}

/**
 * Resolves the canonical origin used for absolute Open Graph image URLs.
 */
export function resolveSiteUrl(env = {}) {
  const explicit = stripTrailingSlashes(env?.VITE_SITE_URL ?? env?.SITE_URL ?? '');
  if (explicit) return explicit;

  const isCfPages = String(env?.CF_PAGES ?? '') === '1';
  const cfBranch = String(env?.CF_PAGES_BRANCH ?? '').trim().toLowerCase();
  const cfPagesUrl = stripTrailingSlashes(env?.CF_PAGES_URL ?? '');
  if (
    isCfPages &&
    cfPagesUrl &&
    cfBranch &&
    !['main', 'master', 'production'].includes(cfBranch)
  ) {
    return cfPagesUrl;
  }

  return DEFAULT_SITE_URL;
}

export function hasExplicitSiteUrl(env = {}) {
  return Boolean(stripTrailingSlashes(env?.VITE_SITE_URL ?? env?.SITE_URL ?? ''));
}

export function normalizeRouteSlug(value) {
  const slug = String(value ?? '').trim().toLowerCase();
  if (!slug || !SAFE_SLUG_PATTERN.test(slug) || isReservedSlug(slug)) {
    return '';
  }
  return slug;
}

function resolveImageUrl(siteUrl) {
  return `${stripTrailingSlashes(siteUrl || DEFAULT_SITE_URL)}${DEFAULT_OG_IMAGE_PATH}`;
}

/**
 * Builds Open Graph & document metadata for the root directory route (`/`).
 */
export function buildRootMeta({ siteUrl = DEFAULT_SITE_URL, includeOgUrl = false } = {}) {
  const resolvedSiteUrl = stripTrailingSlashes(siteUrl || DEFAULT_SITE_URL);
  return {
    routePath: '/',
    outputRelativePath: 'index.html',
    title: DEFAULT_DOCUMENT_TITLE,
    ogTitle: DEFAULT_DOCUMENT_TITLE,
    description: DEFAULT_DESCRIPTION,
    image: resolveImageUrl(resolvedSiteUrl),
    imageAlt: 'Logo KDKMP Kabupaten Gresik',
    url: includeOgUrl ? `${resolvedSiteUrl}/` : '',
  };
}

/**
 * Builds Open Graph & document metadata for a subdistrict route (`/{kecamatan}`).
 */
export function buildSubdistrictMeta(
  subdistrict,
  { siteUrl = DEFAULT_SITE_URL, includeOgUrl = false } = {}
) {
  const slug = normalizeRouteSlug(subdistrict?.slug);
  const subName = String(subdistrict?.name ?? '').trim();
  if (!slug || !subName) return null;

  const resolvedSiteUrl = stripTrailingSlashes(siteUrl || DEFAULT_SITE_URL);
  const routePath = `/${slug}`;
  return {
    routePath,
    outputRelativePath: `${slug}.html`,
    title: `KDKMP Kec. ${subName} – ${DEFAULT_DOCUMENT_TITLE}`,
    ogTitle: `Katalog KDKMP Kec. ${subName}`,
    description: `Daftar Koperasi Desa/Kelurahan Merah Putih (KDKMP) Kecamatan ${subName}, Kabupaten Gresik.`,
    image: resolveImageUrl(resolvedSiteUrl),
    imageAlt: `Logo KDKMP Kec. ${subName}`,
    url: includeOgUrl ? `${resolvedSiteUrl}${routePath}` : '',
  };
}

/**
 * Builds Open Graph & document metadata for a village/kelurahan catalog route (`/{kecamatan}/{desa}`).
 */
export function buildVillageMeta(
  village,
  subdistrict,
  { siteUrl = DEFAULT_SITE_URL, includeOgUrl = false } = {}
) {
  const kecSlug = normalizeRouteSlug(village?.subdistrict_slug || subdistrict?.slug);
  const desaSlug = normalizeRouteSlug(village?.slug);
  const subName = String(subdistrict?.name ?? village?.subdistrict_name ?? '').trim();
  const cleanVillageName = String(village?.name ?? '')
    .trim()
    .replace(/^(desa|kelurahan|kel\.?)\s+/i, '')
    .trim();

  if (!kecSlug || !desaSlug || !subName || !cleanVillageName) {
    return null;
  }

  const isKelurahan = String(village?.type ?? '').trim().toLowerCase() === 'kelurahan';
  const areaLabel = isKelurahan ? 'Kelurahan' : 'Desa';
  const koperasiLabel = isKelurahan
    ? 'Koperasi Kelurahan Merah Putih'
    : 'Koperasi Desa Merah Putih';
  const cooperativeName =
    String(village?.default_business_name ?? '').trim() ||
    `KDKMP ${areaLabel} ${cleanVillageName}`;

  const resolvedSiteUrl = stripTrailingSlashes(siteUrl || DEFAULT_SITE_URL);
  const routePath = `/${kecSlug}/${desaSlug}`;
  return {
    routePath,
    outputRelativePath: `${kecSlug}/${desaSlug}.html`,
    title: `${cooperativeName}, Kec. ${subName} – ${DEFAULT_DOCUMENT_TITLE}`,
    ogTitle: `${cooperativeName} · Kec. ${subName}`,
    description: `Katalog online ${koperasiLabel} (KDKMP) ${areaLabel} ${cleanVillageName}, Kec. ${subName}, Kabupaten Gresik.`,
    image: resolveImageUrl(resolvedSiteUrl),
    imageAlt: `Logo ${cooperativeName}`,
    url: includeOgUrl ? `${resolvedSiteUrl}${routePath}` : '',
  };
}

/**
 * Builds static route metadata entries for every valid subdistrict and village/kelurahan.
 */
export function buildWilayahRouteMetas(wilayahData, options = {}) {
  const subdistricts = Array.isArray(wilayahData?.subdistricts)
    ? wilayahData.subdistricts
    : [];
  const villages = Array.isArray(wilayahData?.villages)
    ? wilayahData.villages
    : [];

  const subBySlug = new Map();
  const subByCode = new Map();
  for (const subdistrict of subdistricts) {
    const slug = normalizeRouteSlug(subdistrict?.slug);
    if (slug) subBySlug.set(slug, subdistrict);
    const code = String(subdistrict?.code ?? '').trim();
    if (code) subByCode.set(code, subdistrict);
  }

  const entries = [];
  const seenPaths = new Set();

  for (const subdistrict of subdistricts) {
    const meta = buildSubdistrictMeta(subdistrict, options);
    if (meta && !seenPaths.has(meta.outputRelativePath)) {
      seenPaths.add(meta.outputRelativePath);
      entries.push(meta);
    }
  }

  for (const village of villages) {
    const kecSlug = normalizeRouteSlug(village?.subdistrict_slug);
    const subCode = String(village?.subdistrict_code ?? '').trim();
    const subdistrict =
      (kecSlug ? subBySlug.get(kecSlug) : null) ||
      (subCode ? subByCode.get(subCode) : null) ||
      null;

    const meta = buildVillageMeta(village, subdistrict, options);
    if (meta && !seenPaths.has(meta.outputRelativePath)) {
      seenPaths.add(meta.outputRelativePath);
      entries.push(meta);
    }
  }

  return entries;
}

function escapeRegExp(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function buildMetaSelectorRegex(attrName, attrValue) {
  const attr = escapeRegExp(attrName);
  const val = escapeRegExp(attrValue);
  return new RegExp(
    `<meta\\b[^>]*\\b${attr}\\s*=\\s*(?:"${val}"|'${val}'|${val}(?=[\\s/>]))[^>]*>`,
    'gi'
  );
}

function upsertMetaTag(html, attrName, attrValue, content) {
  const tag = `<meta ${attrName}="${attrValue}" content="${escapeHtml(content)}" />`;
  const regex = buildMetaSelectorRegex(attrName, attrValue);
  let replaced = false;
  const nextHtml = html.replace(regex, () => {
    if (replaced) return '';
    replaced = true;
    return tag;
  });
  if (replaced) return nextHtml;

  return nextHtml.replace(/<\/head>/i, () => `    ${tag}\n  </head>`);
}

function removeMetaTag(html, attrName, attrValue) {
  const attr = escapeRegExp(attrName);
  const val = escapeRegExp(attrValue);
  const regex = new RegExp(
    `[ \\t]*<meta\\b[^>]*\\b${attr}\\s*=\\s*(?:"${val}"|'${val}'|${val}(?=[\\s/>]))[^>]*>\\r?\\n?`,
    'gi'
  );
  return html.replace(regex, '');
}

/**
 * Applies title, description, Open Graph, and Twitter card tags onto a built HTML document.
 */
export function applyRouteMetaToHtml(html, meta) {
  if (!html || !meta) return String(html ?? '');

  const safeTitle = escapeHtml(meta.title || DEFAULT_DOCUMENT_TITLE);
  const ogTitle = meta.ogTitle || meta.title || DEFAULT_DOCUMENT_TITLE;
  const description = meta.description || DEFAULT_DESCRIPTION;
  const image = meta.image || resolveImageUrl(DEFAULT_SITE_URL);

  let output = String(html);
  if (/<title>[\s\S]*?<\/title>/i.test(output)) {
    output = output.replace(/<title>[\s\S]*?<\/title>/i, () => `<title>${safeTitle}</title>`);
  } else {
    output = output.replace(/<\/head>/i, () => `    <title>${safeTitle}</title>\n  </head>`);
  }

  output = upsertMetaTag(output, 'name', 'description', description);
  output = upsertMetaTag(output, 'property', 'og:site_name', DEFAULT_DOCUMENT_TITLE);
  output = upsertMetaTag(output, 'property', 'og:locale', 'id_ID');
  output = upsertMetaTag(output, 'property', 'og:type', 'website');
  output = upsertMetaTag(output, 'property', 'og:title', ogTitle);
  output = upsertMetaTag(output, 'property', 'og:description', description);
  output = upsertMetaTag(output, 'property', 'og:image', image);

  if (meta.imageAlt) {
    output = upsertMetaTag(output, 'property', 'og:image:alt', meta.imageAlt);
  }

  if (meta.url) {
    output = upsertMetaTag(output, 'property', 'og:url', meta.url);
  } else {
    output = removeMetaTag(output, 'property', 'og:url');
  }

  output = upsertMetaTag(output, 'name', 'twitter:card', 'summary');
  output = upsertMetaTag(output, 'name', 'twitter:title', ogTitle);
  output = upsertMetaTag(output, 'name', 'twitter:description', description);
  output = upsertMetaTag(output, 'name', 'twitter:image', image);

  return output;
}

/**
 * Builds an XML sitemap containing the root directory and all valid subdistrict and village/kelurahan routes.
 */
export function buildSitemapXml(wilayahData, { siteUrl, env } = {}) {
  const resolvedSiteUrl =
    stripTrailingSlashes(siteUrl || resolveSiteUrl(env)) || DEFAULT_SITE_URL;
  const rootMeta = buildRootMeta({
    siteUrl: resolvedSiteUrl,
    includeOgUrl: true,
  });
  const routeMetas = buildWilayahRouteMetas(wilayahData, {
    siteUrl: resolvedSiteUrl,
    includeOgUrl: true,
  });

  const urlBlocks = [];
  const seenUrls = new Set();

  for (const meta of [rootMeta, ...routeMetas]) {
    const loc = String(meta?.url ?? '').trim();
    if (!loc || seenUrls.has(loc)) continue;
    seenUrls.add(loc);
    urlBlocks.push(`  <url>\n    <loc>${escapeXml(loc)}</loc>\n  </url>`);
  }

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...urlBlocks,
    '</urlset>',
    '',
  ].join('\n');
}
