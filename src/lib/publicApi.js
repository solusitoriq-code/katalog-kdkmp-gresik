import { supabase, isDemoMode } from './supabase';
import {
  withCache,
  DEFAULT_TTL_MS,
  invalidateCache,
  getCacheEntry,
  setCache,
  CACHE_BUST_PREFIX,
} from './cache';
import { matchesTextFields } from './search';
import { ORDER_STATUSES, readDemoSession } from './demoConstants';
import { isValidKk, isValidNik, sanitizeDigitId } from './purchaseLimit';

let demoDataPromise = null;

async function loadDemoData() {
  if (!demoDataPromise) {
    demoDataPromise = import('./demoData');
  }
  return demoDataPromise;
}

export function isDemoActive(explicitDemo = false) {
  if (explicitDemo) return true;
  if (isDemoMode() || !supabase) return true;
  if (typeof window !== 'undefined' && readDemoSession()?.is_demo) return true;
  return false;
}

export function invalidateVillageCatalogCache() {
  invalidateCache('catalog:');
  invalidateCache('directory:');
}

export function invalidateSubdistrictCache() {
  invalidateCache('subdistricts:');
}

export function invalidatePublicCache() {
  invalidateCache('subdistricts:');
  invalidateCache('directory:');
  invalidateCache('catalog:');
}

export { CACHE_BUST_PREFIX };

const LIVE_VILLAGE_SYNC_FIELDS = [
  'business_name',
  'whatsapp_number',
  'address',
  'gmaps_url',
  'logo_url',
  'opening_hour',
  'closing_hour',
  'operating_hours',
  'delivery_enabled',
  'payment_methods',
  'free_delivery_min',
  'delivery_note',
  'is_temp_closed',
  'temp_close_note',
  'delivery_fee',
  'is_active',
  'updated_at',
];

function areLiveFieldValuesEqual(a, b) {
  if (a === b) return true;
  if (a == null && b == null) return true;
  if (a == null || b == null) return false;
  if (typeof a === 'object' || typeof b === 'object') {
    try {
      return JSON.stringify(a) === JSON.stringify(b);
    } catch {
      return false;
    }
  }
  return false;
}

export function hasVillageLiveChanges(currentVillage, liveVillage) {
  if (!currentVillage && !liveVillage) return false;
  if (!currentVillage || !liveVillage) return true;
  return LIVE_VILLAGE_SYNC_FIELDS.some((field) => {
    if (liveVillage[field] === undefined) return false;
    return !areLiveFieldValuesEqual(currentVillage[field], liveVillage[field]);
  });
}

export function mergeVillageLivePatch(currentVillage, liveVillage) {
  if (!liveVillage) return currentVillage ?? null;
  if (!currentVillage) return { ...liveVillage };
  const merged = { ...currentVillage };
  for (const field of LIVE_VILLAGE_SYNC_FIELDS) {
    if (liveVillage[field] !== undefined) {
      merged[field] = liveVillage[field];
    }
  }
  return merged;
}

export async function getVillageLiveStatus(
  kecamatan,
  desa,
  { demo = false } = {}
) {
  const kecSlug = String(kecamatan ?? '').trim().toLowerCase();
  const desaSlug = String(desa ?? '').trim().toLowerCase();
  if (!kecSlug || !desaSlug) return null;

  if (isDemoActive(demo)) {
    const { getDemoVillageCatalog } = await loadDemoData();
    const catalog = getDemoVillageCatalog(kecSlug, desaSlug);
    return catalog?.village ?? null;
  }

  const { data, error } = await supabase
    .from('v_village_directory')
    .select('*')
    .eq('subdistrict_slug', kecSlug)
    .eq('slug', desaSlug)
    .maybeSingle();

  if (error) throw error;
  return data ?? null;
}

export function patchCachedVillage(
  kecamatan,
  desa,
  liveVillage,
  now = Date.now()
) {
  const kecSlug = String(kecamatan ?? '').trim().toLowerCase();
  const desaSlug = String(desa ?? '').trim().toLowerCase();
  if (!kecSlug || !desaSlug) return;

  const catalogKey = `catalog:${kecSlug}:${desaSlug}`;
  if (!liveVillage || liveVillage.is_active === false) {
    invalidateCache(catalogKey);
    invalidateCache('directory:');
    return;
  }

  const catalogEntry = getCacheEntry(catalogKey, now);
  if (catalogEntry?.data?.village) {
    const remainingTtl = Math.max(1000, catalogEntry.expiresAt - now);
    setCache(
      catalogKey,
      {
        ...catalogEntry.data,
        village: mergeVillageLivePatch(catalogEntry.data.village, liveVillage),
      },
      remainingTtl,
      now
    );
  }

  for (const dirKey of ['directory:all', `directory:${kecSlug}`]) {
    const dirEntry = getCacheEntry(dirKey, now);
    if (Array.isArray(dirEntry?.data)) {
      const remainingTtl = Math.max(1000, dirEntry.expiresAt - now);
      let updatedAny = false;
      const nextRows = dirEntry.data.map((row) => {
        const sameId =
          liveVillage.id && row.id && String(row.id) === String(liveVillage.id);
        const sameSlug =
          String(row.subdistrict_slug ?? '').toLowerCase() === kecSlug &&
          String(row.slug ?? '').toLowerCase() === desaSlug;
        if (!sameId && !sameSlug) return row;
        updatedAny = true;
        return mergeVillageLivePatch(row, liveVillage);
      });
      if (updatedAny) {
        setCache(dirKey, nextRows, remainingTtl, now);
      }
    }
  }
}

export async function getSubdistricts({
  force = false,
  ttlMs = DEFAULT_TTL_MS,
  demo = false,
} = {}) {
  return withCache(
    'subdistricts:active',
    async () => {
      if (isDemoActive(demo)) {
        const { getDemoSubdistricts } = await loadDemoData();
        return getDemoSubdistricts();
      }

      const { data, error } = await supabase
        .from('subdistricts')
        .select('id, code, name, slug, is_active, sort_order, created_at')
        .eq('is_active', true)
        .order('sort_order', { ascending: true })
        .order('name', { ascending: true });

      if (error) throw error;
      return data ?? [];
    },
    { force, ttlMs }
  );
}

export async function getVillageDirectory({
  kecamatan = '',
  q = '',
  force = false,
  ttlMs = DEFAULT_TTL_MS,
  demo = false,
} = {}) {
  const kecSlug = String(kecamatan ?? '').trim().toLowerCase();
  const cacheKey = `directory:${kecSlug || 'all'}`;

  const rows = await withCache(
    cacheKey,
    async () => {
      if (isDemoActive(demo)) {
        const { getDemoSubdistricts, getDemoVillageDirectory } =
          await loadDemoData();
        const activeSubIds = new Set(
          getDemoSubdistricts({ all: false }).map((s) => s.id)
        );
        const allDemo = getDemoVillageDirectory().filter(
          (v) => v.is_active && activeSubIds.has(v.subdistrict_id)
        );
        if (!kecSlug) return allDemo;
        return allDemo.filter((v) => v.subdistrict_slug === kecSlug);
      }

      let query = supabase
        .from('v_village_directory')
        .select('*')
        .order('subdistrict_sort_order', { ascending: true })
        .order('name', { ascending: true });

      if (kecSlug) {
        query = query.eq('subdistrict_slug', kecSlug);
      }

      const { data, error } = await query;
      if (error) throw error;
      return data ?? [];
    },
    { force, ttlMs }
  );

  const searchQuery = String(q ?? '').trim();
  if (!searchQuery) {
    return rows;
  }

  return rows.filter((row) =>
    matchesTextFields(
      [
        row.business_name,
        row.name,
        row.type,
        row.subdistrict_name,
        row.address,
      ],
      searchQuery
    )
  );
}

export async function getVillageCatalog(
  kecamatan,
  desa,
  { force = false, ttlMs = DEFAULT_TTL_MS, demo = false } = {}
) {
  const kecSlug = String(kecamatan ?? '').trim().toLowerCase();
  const desaSlug = String(desa ?? '').trim().toLowerCase();
  if (!kecSlug || !desaSlug) return null;

  const cacheKey = `catalog:${kecSlug}:${desaSlug}`;

  return withCache(
    cacheKey,
    async () => {
      if (isDemoActive(demo)) {
        const { getDemoVillageCatalog } = await loadDemoData();
        return getDemoVillageCatalog(kecSlug, desaSlug);
      }

      const { data, error } = await supabase.rpc('get_village_catalog', {
        p_kecamatan: kecSlug,
        p_desa: desaSlug,
      });

      if (error) throw error;
      return data ?? null;
    },
    { force, ttlMs }
  );
}

export async function recordOrderLog(
  {
    villageId,
    items,
    itemsCount,
    total,
    deliveryMethod,
    paymentMethod,
  },
  options = {}
) {
  const isDemo =
    options.isDemo !== undefined
      ? Boolean(options.isDemo)
      : isDemoActive(Boolean(options.demo));
  if (!villageId) return null;

  const safeItems = Array.isArray(items)
    ? items.map((it) => ({
        product_id: String(it.product_id ?? it.productId ?? it.id ?? '').trim(),
        qty: Math.max(1, Math.round(Number(it.qty) || 1)),
        price: Math.max(0, Math.round(Number(it.price) || 0)),
      }))
    : [];

  const safeCount = Math.min(
    100,
    Math.max(1, Number(itemsCount) || safeItems.length || 1)
  );
  const safeTotal = Math.max(0, Math.round(Number(total) || 0));
  const safeDelivery = String(deliveryMethod || 'Diantar').trim();
  const safePayment = String(paymentMethod || 'COD').trim();

  if (isDemo) {
    const { recordDemoOrderLog } = await loadDemoData();
    return recordDemoOrderLog({
      villageId,
      items: safeItems,
      itemsCount: safeCount,
      total: safeTotal,
      deliveryMethod: safeDelivery,
      paymentMethod: safePayment,
    });
  }

  try {
    const { data, error } = await supabase
      .from('order_logs')
      .insert({
        village_id: villageId,
        items: safeItems,
        items_count: safeCount,
        total: safeTotal,
        delivery_method: safeDelivery,
        payment_method: safePayment,
      })
      .select('id')
      .single();

    if (error) {
      console.warn('Gagal mencatat statistik checkout:', error.message);
      return null;
    }
    return data;
  } catch (err) {
    console.warn('Gagal mencatat statistik checkout:', err?.message || err);
    return null;
  }
}

export async function createOrder(
  {
    villageId,
    customerName,
    customerPhone = '',
    customerAddress = '',
    deliveryMethod = 'Diantar',
    paymentMethod = 'COD',
    items = [],
    itemsCount,
    total,
    note = '',
    status = 'pending',
  },
  options = {}
) {
  const isDemo =
    options.isDemo !== undefined
      ? Boolean(options.isDemo)
      : isDemoActive(Boolean(options.demo));
  if (!villageId) return null;

  const safeItems = Array.isArray(items)
    ? items.map((it) => {
        const qty = Math.max(1, Math.round(Number(it.qty) || 1));
        const factor = Math.max(
          1,
          Math.round(Number(it.conversion_factor ?? it.conversionFactor ?? 1) || 1)
        );
        const baseUnit = String(it.base_unit ?? it.baseUnit ?? '').trim();
        return {
          product_id: String(it.product_id ?? it.productId ?? it.id ?? '').trim(),
          name: String(it.name || 'Produk').trim(),
          qty,
          price: Math.max(0, Math.round(Number(it.price) || 0)),
          unit: String(it.unit || 'pcs').trim(),
          ...(factor > 1
            ? {
                conversion_factor: factor,
                base_qty: qty * factor,
                ...(baseUnit ? { base_unit: baseUnit } : {}),
              }
            : {}),
        };
      })
    : [];

  const safeTotal =
    total !== undefined
      ? Math.max(0, Math.round(Number(total) || 0))
      : safeItems.reduce((sum, it) => sum + it.qty * it.price, 0);

  const totalQty = safeItems.reduce((sum, it) => sum + it.qty, 0);
  const safeCount = Math.max(
    1,
    Math.round(Number(itemsCount) || totalQty || 1)
  );
  const safeDelivery = String(deliveryMethod || 'Diantar').trim();
  const safePayment = String(paymentMethod || 'COD').trim();
  const safeName = String(customerName || '').trim();
  const safePhone = String(customerPhone || '').trim();
  const safeAddress = String(customerAddress || '').trim();
  const safeNote = String(note || '').trim();

  if (isDemo) {
    const { createDemoOrder } = await loadDemoData();
    const created = createDemoOrder({
      villageId,
      customerName: safeName,
      customerPhone: safePhone,
      customerAddress: safeAddress,
      deliveryMethod: safeDelivery,
      paymentMethod: safePayment,
      items: safeItems,
      itemsCount: safeCount,
      total: safeTotal,
      note: safeNote,
      status,
    });
    invalidateCache();
    return created;
  }

  try {
    const { data, error } = await supabase
      .from('orders')
      .insert({
        village_id: villageId,
        customer_name: safeName,
        customer_phone: safePhone || null,
        customer_address: safeAddress || null,
        delivery_method: safeDelivery,
        payment_method: safePayment,
        items: safeItems,
        items_count: safeCount,
        total: safeTotal,
        note: safeNote || null,
        status: ORDER_STATUSES.includes(status) ? status : 'pending',
      })
      .select()
      .single();

    if (error) {
      console.warn('Gagal menyimpan pesanan:', error.message);
      return null;
    }
    invalidateCache();
  return data;
  } catch (err) {
    console.warn('Gagal menyimpan pesanan:', err?.message || err);
    return null;
  }
}

export async function checkPublicPurchaseLimit(
  {
    villageId,
    nik = '',
    kkNumber = '',
    items = [],
    now,
  } = {},
  options = {}
) {
  const vid = String(villageId ?? '').trim();
  if (!vid) {
    throw new Error('KDKMP wajib dipilih.');
  }

  const isDemo =
    options.isDemo !== undefined
      ? Boolean(options.isDemo)
      : isDemoActive(Boolean(options.demo));

  const cleanNik = sanitizeDigitId(nik, 16);
  const cleanKk = sanitizeDigitId(kkNumber, 16);
  const safeItems = Array.isArray(items)
    ? items
        .map((it) => {
          const factor = Math.max(
            1,
            Math.round(Number(it.conversion_factor ?? it.conversionFactor ?? 1) || 1)
          );
          const unit = String(it.unit || '').trim();
          return {
            product_id: String(it.product_id ?? it.productId ?? it.id ?? '').trim(),
            qty: Math.max(1, Math.round(Number(it.qty) || 1)),
            ...(factor > 1 ? { conversion_factor: factor } : {}),
            ...(unit ? { unit } : {}),
          };
        })
        .filter((it) => it.product_id)
    : [];

  if (isDemo) {
    const { checkDemoPublicPurchaseLimit } = await loadDemoData();
    return checkDemoPublicPurchaseLimit({
      villageId: vid,
      nik: cleanNik,
      kkNumber: cleanKk,
      items: safeItems,
      now: now || new Date(),
    });
  }

  const { data, error } = await supabase.rpc('check_public_purchase_limit', {
    p_village_id: vid,
    p_nik: cleanNik || null,
    p_kk_number: cleanKk || null,
    p_items: safeItems,
  });

  if (error) {
    throw new Error(error.message || 'Gagal memeriksa batas pembelian produk.');
  }

  return data;
}

export async function submitPublicOrder(
  {
    villageId,
    customerName,
    customerPhone = '',
    customerAddress = '',
    customerNik = '',
    customerKk = '',
    deliveryMethod = 'Diantar',
    paymentMethod = 'COD',
    items = [],
    itemsCount,
    total,
    note = '',
    now,
  } = {},
  options = {}
) {
  const vid = String(villageId ?? '').trim();
  if (!vid) {
    throw new Error('KDKMP wajib dipilih.');
  }

  const isDemo =
    options.isDemo !== undefined
      ? Boolean(options.isDemo)
      : isDemoActive(Boolean(options.demo));

  const safeItems = Array.isArray(items)
    ? items.map((it) => {
        const qty = Math.max(1, Math.round(Number(it.qty) || 1));
        const factor = Math.max(
          1,
          Math.round(Number(it.conversion_factor ?? it.conversionFactor ?? 1) || 1)
        );
        const baseUnit = String(it.base_unit ?? it.baseUnit ?? '').trim();
        return {
          product_id: String(it.product_id ?? it.productId ?? it.id ?? '').trim(),
          name: String(it.name || 'Produk').trim(),
          qty,
          price: Math.max(0, Math.round(Number(it.price) || 0)),
          unit: String(it.unit || 'pcs').trim(),
          ...(factor > 1
            ? {
                conversion_factor: factor,
                base_qty: qty * factor,
                ...(baseUnit ? { base_unit: baseUnit } : {}),
              }
            : {}),
        };
      })
    : [];

  const safeTotal =
    total !== undefined
      ? Math.max(0, Math.round(Number(total) || 0))
      : safeItems.reduce((sum, it) => sum + it.qty * it.price, 0);

  const totalQty = safeItems.reduce((sum, it) => sum + it.qty, 0);
  const safeCount = Math.max(1, Math.round(Number(itemsCount) || totalQty || 1));
  const safeDelivery = String(deliveryMethod || 'Diantar').trim();
  const safePayment = String(paymentMethod || 'COD').trim();
  const safeName = String(customerName || '').trim();
  const safePhone = String(customerPhone || '').trim();
  const safeAddress = String(customerAddress || '').trim();
  const safeNote = String(note || '').trim();
  const rawNik = String(customerNik || '').trim();
  const rawKk = String(customerKk || '').trim();
  const cleanNik = sanitizeDigitId(rawNik, 16);
  const cleanKk = sanitizeDigitId(rawKk, 16);

  if (!safeName) {
    throw new Error('Nama penerima wajib diisi.');
  }
  if (rawNik && !isValidNik(cleanNik)) {
    throw new Error('NIK harus 16 digit angka.');
  }
  if (rawKk && !isValidKk(cleanKk)) {
    throw new Error('No. KK harus 16 digit angka.');
  }

  if (isDemo) {
    const { submitDemoPublicOrder } = await loadDemoData();
    const created = submitDemoPublicOrder({
      villageId: vid,
      customerName: safeName,
      customerPhone: safePhone,
      customerAddress: safeAddress,
      customerNik: cleanNik,
      customerKk: cleanKk,
      deliveryMethod: safeDelivery,
      paymentMethod: safePayment,
      items: safeItems,
      itemsCount: safeCount,
      total: safeTotal,
      note: safeNote,
      now,
    });
    invalidateCache();
    return created;
  }

  const { data, error } = await supabase.rpc('submit_public_order', {
    p_village_id: vid,
    p_customer_name: safeName,
    p_customer_phone: safePhone || null,
    p_customer_address: safeAddress || null,
    p_delivery_method: safeDelivery,
    p_payment_method: safePayment,
    p_items: safeItems,
    p_items_count: safeCount,
    p_total: safeTotal,
    p_note: safeNote || null,
    p_customer_nik: cleanNik || null,
    p_customer_kk: cleanKk || null,
  });

  if (error) {
    throw new Error(error.message || 'Gagal menyimpan pesanan.');
  }

  invalidateCache();
  return data;
}

export { invalidateCache, ORDER_STATUSES };
