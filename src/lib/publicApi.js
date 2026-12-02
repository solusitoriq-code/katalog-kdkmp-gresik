import { supabase, isDemoMode } from './supabase';
import { withCache, DEFAULT_TTL_MS, invalidateCache } from './cache';
import { matchesTextFields } from './search';
import { ORDER_STATUSES, readDemoSession } from './demoConstants';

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
    ? items.map((it) => ({
        product_id: String(it.product_id ?? it.productId ?? it.id ?? '').trim(),
        name: String(it.name || 'Produk').trim(),
        qty: Math.max(1, Math.round(Number(it.qty) || 1)),
        price: Math.max(0, Math.round(Number(it.price) || 0)),
        unit: String(it.unit || 'pcs').trim(),
      }))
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

export { invalidateCache, ORDER_STATUSES };
