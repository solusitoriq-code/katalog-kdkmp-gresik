import { supabase, isDemoMode } from './supabase';
import { withCache, DEFAULT_TTL_MS, invalidateCache, getCache, setCache } from './cache';
import {
  SUPER_ADMIN_USER_ID,
  ORDER_STATUSES,
  DEMO_SESSION_KEY,
  readDemoSession,
} from './demoConstants';
import {
  isDemoActive,
  getSubdistricts,
  getVillageDirectory,
  getVillageCatalog,
  recordOrderLog,
  createOrder,
  checkPublicPurchaseLimit,
  submitPublicOrder,
  invalidateVillageCatalogCache,
  invalidateSubdistrictCache,
  invalidatePublicCache,
  getVillageLiveStatus,
  patchCachedVillage,
  hasVillageLiveChanges,
  mergeVillageLivePatch,
} from './publicApi';
import {
  PURCHASE_LIMIT_IDENTITY_OPTIONS,
  PURCHASE_LIMIT_PERIOD_OPTIONS,
  isValidKk,
  isValidNik,
  normalizePurchaseLimitConfig,
  sanitizeDigitId,
} from './purchaseLimit';
import { isReservedSlug } from '../config/reservedSlugs';
import { normalizePhone, isValidPhone } from './whatsapp';
import {
  deriveSummaryHoursFromOperatingHours,
  normalizeOperatingHours,
  validateOperatingHours,
} from './storeHours';
import {
  DEFAULT_PAYMENT_METHODS,
  normalizePaymentMethods,
  validatePaymentMethods,
} from './villageOptions';
import { getJakartaTodayDateString, shiftIsoDate } from './inventory';
import {
  PRODUCT_IMAGES_BUCKET,
  IMAGE_CACHE_CONTROL,
  MAX_IMAGE_BYTES,
  MAX_IMAGE_SIDE_PX,
  MAX_LOGO_SIDE_PX,
  generateUuid,
  buildProductImagePath,
  buildMasterProductImagePath,
  isMasterStorageObjectPath,
  extractStorageObjectPath,
  compressImageToWebp,
  driveImageUrl,
} from './image';

let demoDataPromise = null;

async function loadDemoData() {
  if (!demoDataPromise) {
    demoDataPromise = import('./demoData');
  }
  return demoDataPromise;
}

function resolveOptionsDemo(options = {}) {
  if (options.isDemo !== undefined) return Boolean(options.isDemo);
  return isDemoActive(Boolean(options.demo));
}

export {
  SUPER_ADMIN_USER_ID,
  PURCHASE_LIMIT_IDENTITY_OPTIONS,
  PURCHASE_LIMIT_PERIOD_OPTIONS,
};

export const PRODUCT_UNITS = [
  'kg',
  'liter',
  'pcs',
  'karung',
  'botol',
  'ikat',
  'pack',
  'lainnya',
];

export const PRODUCT_STOCK_OPTIONS = [
  { value: 'ready', label: 'Tersedia' },
  { value: 'pre-order', label: 'Pre-Order' },
  { value: 'habis', label: 'Habis' },
];

const DEMO_PASSWORDS_KEY = 'kdkmp:demo_passwords';
const DEMO_AUTH_EVENT = 'kdkmp:auth-change';
const DEFAULT_DEMO_PASSWORDS = ['password123', 'admin123', 'kdkmp123'];

function getStorage() {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    // ignore storage errors
  }
  return null;
}

function writeDemoSession(session) {
  const storage = getStorage();
  if (!storage) return;
  try {
    if (session) {
      storage.setItem(DEMO_SESSION_KEY, JSON.stringify(session));
    } else {
      storage.removeItem(DEMO_SESSION_KEY);
    }
  } catch {
    // ignore
  }
  if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
    window.dispatchEvent(
      new CustomEvent(DEMO_AUTH_EVENT, { detail: { session: session ?? null } })
    );
  }
}

const inMemoryDemoPasswords = {};

function isValidDemoPassword(email, password) {
  const pwd = String(password ?? '');
  if (pwd.length < 6) return false;
  const storage = getStorage();
  if (storage) {
    try {
      const map = JSON.parse(storage.getItem(DEMO_PASSWORDS_KEY) || '{}');
      if (map[email]) {
        return pwd === map[email];
      }
    } catch {
      // ignore
    }
  } else if (inMemoryDemoPasswords[email]) {
    return pwd === inMemoryDemoPasswords[email];
  }
  return DEFAULT_DEMO_PASSWORDS.includes(pwd);
}

function saveDemoPassword(email, newPassword) {
  if (!email) return;
  inMemoryDemoPasswords[email] = newPassword;
  const storage = getStorage();
  if (!storage) return;
  try {
    const map = JSON.parse(storage.getItem(DEMO_PASSWORDS_KEY) || '{}');
    map[email] = newPassword;
    storage.setItem(DEMO_PASSWORDS_KEY, JSON.stringify(map));
  } catch {
    // ignore
  }
}

function normalizeAdminVillage(row) {
  if (!row) return null;
  const sub = Array.isArray(row.subdistricts)
    ? row.subdistricts[0]
    : row.subdistricts;
  const openingHour = String(row.opening_hour ?? '07:00').slice(0, 5);
  const closingHour = String(row.closing_hour ?? '20:00').slice(0, 5);
  return {
    id: row.id,
    code: row.code,
    subdistrict_id: row.subdistrict_id,
    subdistrict_code: row.subdistrict_code ?? sub?.code ?? '',
    subdistrict_name: row.subdistrict_name ?? sub?.name ?? '',
    subdistrict_slug: row.subdistrict_slug ?? sub?.slug ?? '',
    subdistrict_sort_order: row.subdistrict_sort_order ?? sub?.sort_order ?? 0,
    name: row.name,
    slug: row.slug,
    type: row.type,
    business_name: row.business_name,
    whatsapp_number: row.whatsapp_number,
    address: row.address,
    gmaps_url: row.gmaps_url,
    logo_url: row.logo_url,
    opening_hour: openingHour,
    closing_hour: closingHour,
    operating_hours: normalizeOperatingHours(
      row.operating_hours,
      openingHour,
      closingHour
    ),
    delivery_enabled: row.delivery_enabled !== false,
    payment_methods: normalizePaymentMethods(row.payment_methods),
    free_delivery_min: Number(row.free_delivery_min ?? 0),
    delivery_note: row.delivery_note,
    is_temp_closed: Boolean(row.is_temp_closed),
    temp_close_note: row.temp_close_note ?? null,
    delivery_fee: Number(row.delivery_fee ?? 0),
    is_active: Boolean(row.is_active),
  };
}

export function summarizeProductsByStock(products = []) {
  let total = 0;
  let ready = 0;
  let habis = 0;
  let preOrder = 0;

  for (const item of products) {
    if (!item) continue;
    total += 1;
    if (item.stock_status === 'ready') {
      ready += 1;
    } else if (item.stock_status === 'habis') {
      habis += 1;
    } else if (item.stock_status === 'pre-order') {
      preOrder += 1;
    }
  }

  return { total, ready, habis, preOrder };
}

export async function getAdminSession({ demo = false } = {}) {
  const demoSession = readDemoSession();
  if (demo || isDemoMode() || !supabase) {
    return demoSession;
  }

  const { data, error } = await supabase.auth.getSession();
  if (error) {
    if (import.meta.env?.DEV && demoSession) return demoSession;
    throw error;
  }
  if (data?.session) {
    return data.session;
  }
  if (import.meta.env?.DEV && demoSession) {
    return demoSession;
  }
  return null;
}

export function onAdminAuthStateChange(callback) {
  const handleDemoEvent = (event) => {
    callback(event?.detail?.session ?? readDemoSession(), 'DEMO_AUTH_CHANGE');
  };

  if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
    window.addEventListener(DEMO_AUTH_EVENT, handleDemoEvent);
  }

  let authSubscription = null;
  if (!isDemoMode() && supabase) {
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (session) {
        callback(session, event);
      } else {
        callback(readDemoSession(), event);
      }
    });
    authSubscription = data?.subscription ?? null;
  }

  return () => {
    if (typeof window !== 'undefined' && typeof window.removeEventListener === 'function') {
      window.removeEventListener(DEMO_AUTH_EVENT, handleDemoEvent);
    }
    if (authSubscription && typeof authSubscription.unsubscribe === 'function') {
      authSubscription.unsubscribe();
    }
  };
}

export async function signInAdmin({ email, password, demo = false } = {}) {
  const normalizedEmail = String(email ?? '').trim().toLowerCase();
  const rawPassword = String(password ?? '');

  if (!normalizedEmail || !rawPassword) {
    throw new Error('Email dan kata sandi wajib diisi.');
  }

  if (!demo && !isDemoMode() && supabase) {
    const { data, error } = await supabase.auth.signInWithPassword({
      email: normalizedEmail,
      password: rawPassword,
    });

    if (!error && data?.session) {
      writeDemoSession(null);
      invalidateAdminProfileCache();
      return { session: data.session, user: data.user };
    }

    if (import.meta.env?.DEV) {
      const { findDemoAuthUserByEmail } = await loadDemoData();
      const demoUser = findDemoAuthUserByEmail(normalizedEmail);
      if (demoUser && isValidDemoPassword(normalizedEmail, rawPassword)) {
        const session = {
          access_token: `demo-token-${demoUser.id}`,
          is_demo: true,
          user: {
            id: demoUser.id,
            email: demoUser.email,
          },
        };
        writeDemoSession(session);
        invalidateAdminProfileCache();
        return { session, user: session.user };
      }
    }

    throw new Error('Email atau kata sandi salah.');
  }

  const { findDemoAuthUserByEmail } = await loadDemoData();
  const demoUser = findDemoAuthUserByEmail(normalizedEmail);
  if (!demoUser || !isValidDemoPassword(normalizedEmail, rawPassword)) {
    throw new Error('Email atau kata sandi salah.');
  }

  const session = {
    access_token: `demo-token-${demoUser.id}`,
    is_demo: true,
    user: {
      id: demoUser.id,
      email: demoUser.email,
    },
  };
  writeDemoSession(session);
  invalidateAdminProfileCache();
  return { session, user: session.user };
}

export async function signOutAdmin({ demo = false } = {}) {
  invalidateAdminProfileCache();
  writeDemoSession(null);
  const storage = getStorage();
  if (storage) {
    try {
      storage.removeItem('kdkmp:admin:selected_village_id');
    } catch {
      // ignore
    }
  }
  if (!demo && !isDemoMode() && supabase) {
    await supabase.auth.signOut();
  }
}

export async function resetAdminPassword(
  email,
  { redirectTo, demo = false } = {}
) {
  const normalizedEmail = String(email ?? '').trim().toLowerCase();
  if (!normalizedEmail || !normalizedEmail.includes('@')) {
    throw new Error('Masukkan alamat email yang valid.');
  }

  const targetRedirect =
    redirectTo ||
    (typeof window !== 'undefined' && window.location?.origin
      ? `${window.location.origin}/admin/reset`
      : '/admin/reset');

  if (!demo && !isDemoMode() && supabase) {
    const { error } = await supabase.auth.resetPasswordForEmail(
      normalizedEmail,
      {
        redirectTo: targetRedirect,
      }
    );
    if (error) {
      let hasDevDemoUser = false;
      if (import.meta.env?.DEV) {
        const { findDemoAuthUserByEmail } = await loadDemoData();
        hasDevDemoUser = Boolean(findDemoAuthUserByEmail(normalizedEmail));
      }
      if (!hasDevDemoUser) {
        throw new Error(error.message || 'Gagal mengirim tautan reset kata sandi.');
      }
    }
  }

  return {
    ok: true,
    email: normalizedEmail,
    redirectTo: targetRedirect,
  };
}

export async function updateAdminPassword(
  newPassword,
  { demo = false } = {}
) {
  const pwd = String(newPassword ?? '');
  if (pwd.length < 6) {
    throw new Error('Kata sandi minimal 6 karakter.');
  }

  const demoSession = readDemoSession();
  if (demo || isDemoMode() || !supabase || demoSession?.is_demo) {
    const targetEmail = demoSession?.user?.email || 'golokan@kdkmp-gresik.id';
    saveDemoPassword(targetEmail, pwd);
    return { ok: true };
  }

  const { data, error } = await supabase.auth.updateUser({
    password: pwd,
  });

  if (error) {
    if (import.meta.env?.DEV) {
      saveDemoPassword('golokan@kdkmp-gresik.id', pwd);
      return { ok: true };
    }
    throw new Error(error.message || 'Gagal memperbarui kata sandi.');
  }

  return { ok: true, user: data?.user ?? null };
}

const ADMIN_PROFILE_CACHE_PREFIX = 'admin:profile:';
const inFlightAdminProfiles = new Map();
let adminProfileCacheEpoch = 0;

export function invalidateAdminProfileCache(userId = null) {
  adminProfileCacheEpoch += 1;
  if (userId) {
    const uid = String(userId).trim();
    if (!uid) return;
    invalidateCache(`${ADMIN_PROFILE_CACHE_PREFIX}live:${uid}`);
    invalidateCache(`${ADMIN_PROFILE_CACHE_PREFIX}demo:${uid}`);
    inFlightAdminProfiles.delete(`live:${uid}`);
    inFlightAdminProfiles.delete(`demo:${uid}`);
    return;
  }
  invalidateCache(ADMIN_PROFILE_CACHE_PREFIX);
  inFlightAdminProfiles.clear();
}

async function fetchAdminProfileUncached(uid, useDemo) {
  if (useDemo) {
    const { getDemoAdminByUserId, getDemoVillageDirectory } = await loadDemoData();
    const admin = getDemoAdminByUserId(uid);
    if (!admin) {
      return { admin: null, villages: [] };
    }
    const allDemoVillages = getDemoVillageDirectory().map(normalizeAdminVillage);
    if (admin.role === 'village_admin') {
      const ownVillage = allDemoVillages.find((v) => v.id === admin.village_id);
      return {
        admin,
        villages: ownVillage ? [ownVillage] : [],
      };
    }
    return {
      admin,
      villages: allDemoVillages,
    };
  }

  const { data: adminRow, error: adminErr } = await supabase
    .from('admins')
    .select('user_id, role, village_id, created_at')
    .eq('user_id', uid)
    .maybeSingle();

  if (adminErr) throw adminErr;
  if (!adminRow) {
    return { admin: null, villages: [] };
  }

  if (adminRow.role === 'village_admin') {
    const { data: villageRow, error: villageErr } = await supabase
      .from('villages')
      .select(
        'id, code, subdistrict_id, name, slug, type, business_name, whatsapp_number, address, gmaps_url, logo_url, opening_hour, closing_hour, operating_hours, delivery_enabled, payment_methods, free_delivery_min, delivery_note, is_temp_closed, temp_close_note, delivery_fee, is_active, subdistricts(id, code, name, slug, is_active, sort_order)'
      )
      .eq('id', adminRow.village_id)
      .maybeSingle();

    if (villageErr) throw villageErr;
    const normalized = normalizeAdminVillage(villageRow);
    return {
      admin: adminRow,
      villages: normalized ? [normalized] : [],
    };
  }

  const { data: activeVillages, error: villagesErr } = await supabase
    .from('villages')
    .select(
      'id, code, subdistrict_id, name, slug, type, business_name, whatsapp_number, address, gmaps_url, logo_url, opening_hour, closing_hour, operating_hours, delivery_enabled, payment_methods, free_delivery_min, delivery_note, is_temp_closed, temp_close_note, delivery_fee, is_active, subdistricts(id, code, name, slug, is_active, sort_order)'
    )
    .eq('is_active', true)
    .order('name', { ascending: true });

  if (villagesErr) throw villagesErr;

  const list = (activeVillages ?? [])
    .map(normalizeAdminVillage)
    .filter(Boolean)
    .sort((a, b) => {
      if (a.subdistrict_sort_order !== b.subdistrict_sort_order) {
        return a.subdistrict_sort_order - b.subdistrict_sort_order;
      }
      return a.name.localeCompare(b.name, 'id');
    });

  return {
    admin: adminRow,
    villages: list,
  };
}

export async function getAdminProfile(
  userId,
  { isDemo = false, demo = false, force = false } = {}
) {
  const uid = String(userId ?? '').trim();
  if (!uid) {
    return { admin: null, villages: [] };
  }

  const useDemo = Boolean(demo || isDemo || isDemoMode() || !supabase);
  const modeKey = useDemo ? 'demo' : 'live';
  const flightKey = `${modeKey}:${uid}`;
  const cacheKey = `${ADMIN_PROFILE_CACHE_PREFIX}${flightKey}`;

  if (force) {
    invalidateAdminProfileCache(uid);
  } else {
    const cached = getCache(cacheKey);
    if (cached !== undefined) {
      return cached;
    }

    const existingFlight = inFlightAdminProfiles.get(flightKey);
    if (existingFlight) {
      return existingFlight;
    }
  }

  const fetchEpoch = adminProfileCacheEpoch;
  const fetchPromise = (async () => {
    const result = await fetchAdminProfileUncached(uid, useDemo);
    if (fetchEpoch === adminProfileCacheEpoch && result?.admin) {
      setCache(cacheKey, result, DEFAULT_TTL_MS);
    }
    return result;
  })().finally(() => {
    if (inFlightAdminProfiles.get(flightKey) === fetchPromise) {
      inFlightAdminProfiles.delete(flightKey);
    }
  });

  inFlightAdminProfiles.set(flightKey, fetchPromise);
  return fetchPromise;
}

export async function getAdminProductSummary(
  villageId,
  { isDemo = false, demo = false, isSuperAdmin = false, actorUserId } = {}
) {
  const vid = String(villageId ?? '').trim();
  const useDemo = isDemoActive(demo || isDemo);
  const resolvedUserId =
    actorUserId !== undefined
      ? String(actorUserId ?? '').trim()
      : String(readDemoSession()?.user?.id ?? '').trim();

  if (useDemo) {
    const {
      getDemoAdminByUserId,
      getAllDemoAdminProducts,
      getDemoAdminProductsByVillageId,
    } = await loadDemoData();
    const admin = resolvedUserId ? getDemoAdminByUserId(resolvedUserId) : null;
    const effectiveSuperAdmin = Boolean(
      isSuperAdmin ||
        admin?.role === 'super_admin' ||
        (resolvedUserId && resolvedUserId === SUPER_ADMIN_USER_ID)
    );

    if (!vid && !effectiveSuperAdmin) {
      return { total: 0, ready: 0, habis: 0, preOrder: 0 };
    }

    if (effectiveSuperAdmin && !vid) {
      const products = getAllDemoAdminProducts();
      return summarizeProductsByStock(products);
    }
    const products = getDemoAdminProductsByVillageId(vid);
    return summarizeProductsByStock(products);
  }

  const effectiveSuperAdmin = Boolean(
    isSuperAdmin || (resolvedUserId && resolvedUserId === SUPER_ADMIN_USER_ID)
  );
  if (!vid && !effectiveSuperAdmin) {
    return { total: 0, ready: 0, habis: 0, preOrder: 0 };
  }

  let query = supabase.from('products').select('id, stock_status');
  if (vid) {
    query = query.eq('village_id', vid);
  }

  const { data, error } = await query;
  if (error) throw error;
  return summarizeProductsByStock(data ?? []);
}

function createRlsError(message) {
  const err = new Error(message);
  err.code = '42501';
  return err;
}

async function assertDemoVillageAccess(targetVillageId, actorUserId) {
  const vid = String(targetVillageId ?? '').trim();
  if (!vid) {
    throw new Error('village_id wajib diisi.');
  }

  const resolvedUserId =
    actorUserId !== undefined
      ? String(actorUserId ?? '').trim()
      : String(readDemoSession()?.user?.id ?? '').trim();

  if (!resolvedUserId) return;

  const { getDemoAdminByUserId } = await loadDemoData();
  const admin = getDemoAdminByUserId(resolvedUserId);
  if (!admin) {
    throw createRlsError('Akun belum terdaftar sebagai admin.');
  }
  if (admin.role === 'super_admin') {
    return;
  }
  if (admin.role === 'village_admin' && admin.village_id === vid) {
    return;
  }
  throw createRlsError(
    'Akses ditolak: Anda hanya dapat mengelola data KDKMP milik sendiri.'
  );
}

async function assertDemoProductMutationAccess(targetVillageId, actorUserId) {
  const resolvedUserId =
    actorUserId !== undefined
      ? String(actorUserId ?? '').trim()
      : String(readDemoSession()?.user?.id ?? '').trim();

  if (resolvedUserId) {
    const { getDemoAdminByUserId } = await loadDemoData();
    const admin = getDemoAdminByUserId(resolvedUserId);
    if (admin?.role === 'super_admin') {
      throw createRlsError(
        'Akses ditolak: Tambah, ubah, dan hapus produk hanya dapat dilakukan oleh manager KDKMP (owner).'
      );
    }
  }
  await assertDemoVillageAccess(targetVillageId, actorUserId);
}

async function assertDemoStorageAccess(objectPath, actorUserId) {
  const cleanPath = String(objectPath ?? '').trim();
  const [folder, file] = cleanPath.split('/');
  if (!folder || !file) {
    throw createRlsError('Format path storage tidak valid.');
  }
  if (isMasterStorageObjectPath(cleanPath)) {
    const resolvedUserId =
      actorUserId !== undefined
        ? String(actorUserId ?? '').trim()
        : String(readDemoSession()?.user?.id ?? '').trim();
    const { getDemoAdminByUserId } = await loadDemoData();
    const admin = resolvedUserId ? getDemoAdminByUserId(resolvedUserId) : null;
    if (admin?.role !== 'super_admin') {
      throw createRlsError(
        'Akses ditolak: hanya Super Admin yang dapat mengelola foto Master Produk.'
      );
    }
    return;
  }
  if (
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      folder
    )
  ) {
    throw createRlsError('Format path storage tidak valid.');
  }
  await assertDemoVillageAccess(folder, actorUserId);
}

export const MASTER_LOCKED_PRODUCT_FIELDS = [
  'name',
  'image_url',
  'category_id',
  'unit',
  'pack_unit',
  'pack_qty',
  'barcode',
  'description',
  'price',
  'original_price',
  'cost_price',
];

function parsePackUnitFields(
  payload,
  { isPartial = false, baseUnit = '', purchaseLimitEnabled = false } = {}
) {
  const hasPackUnit = payload.pack_unit !== undefined;
  const hasPackQty = payload.pack_qty !== undefined;
  if (isPartial && !hasPackUnit && !hasPackQty) {
    return {};
  }

  const rawPackUnit = String(payload.pack_unit ?? '').trim();
  const rawPackQty = payload.pack_qty;
  const isQtyBlank =
    rawPackQty === null || rawPackQty === undefined || rawPackQty === '';

  if (!rawPackUnit && isQtyBlank) {
    return { pack_unit: null, pack_qty: null };
  }

  if (isPartial && !hasPackUnit && hasPackQty) {
    const qtyNum = Number(rawPackQty);
    if (!Number.isFinite(qtyNum) || !Number.isInteger(qtyNum) || qtyNum < 2) {
      throw new Error('Isi per kemasan harus bilangan bulat minimal 2.');
    }
    if (purchaseLimitEnabled) {
      throw new Error(
        'Produk dengan batas pembelian KTP/KK hanya dapat dijual eceran.'
      );
    }
    return { pack_qty: qtyNum };
  }

  if (isPartial && hasPackUnit && !hasPackQty) {
    if (!rawPackUnit) {
      return { pack_unit: null, pack_qty: null };
    }
    if (rawPackUnit.length > 30) {
      throw new Error('Satuan kemasan maksimal 30 karakter.');
    }
    const cleanBase = String(baseUnit ?? '').trim().toLowerCase();
    if (cleanBase && rawPackUnit.toLowerCase() === cleanBase) {
      throw new Error('Satuan kemasan harus berbeda dari satuan eceran.');
    }
    if (purchaseLimitEnabled) {
      throw new Error(
        'Produk dengan batas pembelian KTP/KK hanya dapat dijual eceran.'
      );
    }
    return { pack_unit: rawPackUnit };
  }

  if (!rawPackUnit) {
    throw new Error('Satuan kemasan wajib dipilih.');
  }
  if (rawPackUnit.length > 30) {
    throw new Error('Satuan kemasan maksimal 30 karakter.');
  }

  const cleanBase = String(baseUnit ?? '').trim().toLowerCase();
  if (cleanBase && rawPackUnit.toLowerCase() === cleanBase) {
    throw new Error('Satuan kemasan harus berbeda dari satuan eceran.');
  }

  const qtyNum = Number(rawPackQty);
  if (!Number.isFinite(qtyNum) || !Number.isInteger(qtyNum) || qtyNum < 2) {
    throw new Error('Isi per kemasan harus bilangan bulat minimal 2.');
  }

  if (purchaseLimitEnabled) {
    throw new Error(
      'Produk dengan batas pembelian KTP/KK hanya dapat dijual eceran.'
    );
  }

  return {
    pack_unit: rawPackUnit,
    pack_qty: qtyNum,
  };
}

function normalizeProductRow(row) {
  if (!row) return null;
  const catObj = Array.isArray(row.categories)
    ? row.categories[0]
    : row.categories;
  const villageObj = Array.isArray(row.villages)
    ? row.villages[0]
    : row.villages;
  const limitCfg = normalizePurchaseLimitConfig(row);
  const hasPack = Boolean(
    row.pack_unit && String(row.pack_unit).trim() && Number(row.pack_qty) >= 2
  );
  const retailOnly =
    limitCfg.enabled || !hasPack
      ? true
      : row.retail_only !== undefined
        ? Boolean(row.retail_only)
        : row.master_product_id
          ? true
          : false;
  return {
    id: row.id,
    village_id: row.village_id,
    master_product_id: row.master_product_id ?? null,
    category_id: row.category_id ?? null,
    category_name: row.category_name ?? catObj?.name ?? null,
    kdkmp_name:
      row.kdkmp_name ??
      villageObj?.business_name ??
      (villageObj?.name ? `KDKMP Desa ${villageObj.name}` : null),
    village_name: row.village_name ?? villageObj?.name ?? null,
    name: row.name,
    barcode: row.barcode ?? null,
    description: row.description ?? null,
    price: Number(row.price ?? 0),
    original_price:
      row.original_price !== null && row.original_price !== undefined
        ? Number(row.original_price)
        : null,
    unit: row.unit || 'pcs',
    pack_unit: row.pack_unit ? String(row.pack_unit).trim() : null,
    pack_qty:
      row.pack_qty !== null && row.pack_qty !== undefined && row.pack_qty !== ''
        ? Number(row.pack_qty)
        : null,
    retail_only: retailOnly,
    stock_status: row.stock_status || 'ready',
    stock_qty: Number(row.stock_qty ?? 0),
    min_stock: Number(row.min_stock ?? 5),
    cost_price: Number(row.cost_price ?? 0),
    track_stock: row.track_stock === undefined ? true : Boolean(row.track_stock),
    image_url: row.image_url ?? null,
    is_featured: Boolean(row.is_featured),
    sort_order: Number(row.sort_order ?? 0),
    purchase_limit_enabled: limitCfg.enabled,
    purchase_limit_identity: limitCfg.identity,
    purchase_limit_max_qty: limitCfg.maxQty,
    purchase_limit_period: limitCfg.period,
    purchase_limit_require_kk: limitCfg.requireKk,
    updated_at: row.updated_at || new Date().toISOString(),
  };
}

async function resolveCategoryActor({
  actorUserId,
  isSuperAdmin = false,
  useDemo = false,
} = {}) {
  const resolvedUserId =
    actorUserId !== undefined
      ? String(actorUserId ?? '').trim()
      : String(readDemoSession()?.user?.id ?? '').trim();
  let admin = null;
  if (useDemo && resolvedUserId) {
    const { getDemoAdminByUserId } = await loadDemoData();
    admin = getDemoAdminByUserId(resolvedUserId);
  }
  return {
    resolvedUserId,
    admin,
    effectiveSuperAdmin: Boolean(
      isSuperAdmin ||
        admin?.role === 'super_admin' ||
        (resolvedUserId && resolvedUserId === SUPER_ADMIN_USER_ID)
    ),
  };
}

export async function getAdminCategories(
  villageId,
  { isDemo = false, demo = false, actorUserId, isSuperAdmin = false } = {}
) {
  const vid = String(villageId ?? '').trim();
  const useDemo = isDemoActive(demo || isDemo);
  const { effectiveSuperAdmin } = await resolveCategoryActor({
    actorUserId,
    isSuperAdmin,
    useDemo,
  });

  if (!vid && !effectiveSuperAdmin) return [];

  if (useDemo) {
    if (vid) {
      await assertDemoVillageAccess(vid, actorUserId);
    }
    const { getAllDemoCategories } = await loadDemoData();
    return getAllDemoCategories();
  }

  const { data, error } = await supabase
    .from('categories')
    .select('id, village_id, name, sort_order, created_at')
    .order('sort_order', { ascending: true })
    .order('name', { ascending: true });

  if (error) throw error;
  return data ?? [];
}

export async function createAdminCategory(
  { villageId, name },
  { isDemo = false, demo = false, actorUserId, isSuperAdmin = false } = {}
) {
  const vid = String(villageId ?? '').trim();
  const cleanName = String(name ?? '').trim();
  const useDemo = isDemoActive(demo || isDemo);
  const { effectiveSuperAdmin } = await resolveCategoryActor({
    actorUserId,
    isSuperAdmin,
    useDemo,
  });

  if (!vid && !effectiveSuperAdmin) {
    throw new Error('Koperasi belum dipilih.');
  }
  if (!cleanName) {
    throw new Error('Nama kategori wajib diisi.');
  }
  if (cleanName.length > 50) {
    throw new Error('Nama kategori maksimal 50 karakter.');
  }

  if (useDemo) {
    if (vid) {
      await assertDemoVillageAccess(vid, actorUserId);
    }
    const { getAllDemoCategories, addDemoGlobalCategory } = await loadDemoData();
    const allExisting = getAllDemoCategories();
    const duplicate = allExisting.some(
      (c) => c.name.trim().toLowerCase() === cleanName.toLowerCase()
    );
    if (duplicate) {
      throw new Error('Kategori sudah terdaftar.');
    }

    const maxSort = allExisting.reduce(
      (max, c) => Math.max(max, Number(c.sort_order ?? 0)),
      0
    );
    const created = {
      id: generateUuid(),
      village_id: null,
      name: cleanName,
      sort_order: maxSort + 1,
      created_at: new Date().toISOString(),
    };
    addDemoGlobalCategory(created);
    invalidateVillageCatalogCache();
    return { ...created };
  }

  const current = await getAdminCategories(vid || null, {
    isDemo,
    demo,
    actorUserId,
    isSuperAdmin: effectiveSuperAdmin,
  });
  const duplicate = current.some(
    (c) => c.name.trim().toLowerCase() === cleanName.toLowerCase()
  );
  if (duplicate) {
    throw new Error('Kategori sudah terdaftar.');
  }

  const maxSort = current.reduce(
    (max, c) => Math.max(max, Number(c.sort_order ?? 0)),
    0
  );

  const { data, error } = await supabase
    .from('categories')
    .insert({
      village_id: effectiveSuperAdmin ? null : (vid || null),
      name: cleanName,
      sort_order: maxSort + 1,
    })
    .select('id, village_id, name, sort_order, created_at')
    .single();

  if (error) {
    if (error.code === '23505') {
      throw new Error('Kategori sudah terdaftar.');
    }
    throw error;
  }

  invalidateVillageCatalogCache();
  return data;
}

export async function updateAdminCategory(
  categoryId,
  patch,
  { villageId, isDemo = false, demo = false, actorUserId, isSuperAdmin = false } = {}
) {
  const cid = String(categoryId ?? '').trim();
  if (!cid) {
    throw new Error('ID kategori wajib diisi.');
  }

  const useDemo = isDemoActive(demo || isDemo);
  const { admin, effectiveSuperAdmin } = await resolveCategoryActor({
    actorUserId,
    isSuperAdmin,
    useDemo,
  });
  if (admin && admin.role !== 'super_admin') {
    throw createRlsError(
      'Hanya Super Admin yang dapat mengubah atau menghapus kategori master.'
    );
  }

  if (useDemo) {
    const {
      findDemoCategoryById,
      getAllDemoCategories,
      updateDemoCategoryInStore,
    } = await loadDemoData();
    const found = findDemoCategoryById(cid);
    if (!found) {
      throw createRlsError('Kategori tidak ditemukan atau akses ditolak.');
    }
    if (villageId && found.village_id && String(villageId).trim() !== found.village_id) {
      throw createRlsError(
        'Akses ditolak: Anda hanya dapat mengelola data KDKMP milik sendiri.'
      );
    }
    const checkVid = found.village_id || String(villageId ?? '').trim();
    if (checkVid) {
      await assertDemoVillageAccess(checkVid, actorUserId);
    }

    const nextName =
      patch?.name !== undefined ? String(patch.name).trim() : found.name;

    if (!nextName) {
      throw new Error('Nama kategori wajib diisi.');
    }
    if (nextName.length > 50) {
      throw new Error('Nama kategori maksimal 50 karakter.');
    }

    const allExisting = getAllDemoCategories();
    const duplicate = allExisting.some(
      (c) =>
        c.id !== cid && c.name.trim().toLowerCase() === nextName.toLowerCase()
    );
    if (duplicate) {
      throw new Error('Kategori sudah terdaftar.');
    }

    const nextSortOrder =
      patch?.sort_order !== undefined
        ? Number(patch.sort_order)
        : found.sort_order;

    const updated = updateDemoCategoryInStore(cid, {
      name: nextName,
      sort_order: Number.isFinite(nextSortOrder) ? nextSortOrder : found.sort_order,
    });

    invalidateVillageCatalogCache();
    return updated;
  }

  const updateFields = {};
  if (patch?.name !== undefined) {
    const cleanName = String(patch.name).trim();
    if (!cleanName) {
      throw new Error('Nama kategori wajib diisi.');
    }
    if (cleanName.length > 50) {
      throw new Error('Nama kategori maksimal 50 karakter.');
    }
    updateFields.name = cleanName;
  }
  if (patch?.sort_order !== undefined) {
    updateFields.sort_order = Number(patch.sort_order);
  }

  let query = supabase
    .from('categories')
    .update(updateFields)
    .eq('id', cid);

  if (villageId && !effectiveSuperAdmin) {
    query = query.eq('village_id', String(villageId).trim());
  }

  const { data, error } = await query
    .select('id, village_id, name, sort_order, created_at')
    .single();

  if (error) {
    if (error.code === '23505') {
      throw new Error('Kategori sudah terdaftar.');
    }
    throw error;
  }

  invalidateVillageCatalogCache();
  return data;
}

export async function reorderAdminCategories(
  villageId,
  orderedCategoryIds,
  { isDemo = false, demo = false, actorUserId, isSuperAdmin = false } = {}
) {
  const vid = String(villageId ?? '').trim();
  const useDemo = isDemoActive(demo || isDemo);
  const { admin, effectiveSuperAdmin } = await resolveCategoryActor({
    actorUserId,
    isSuperAdmin,
    useDemo,
  });

  if (!vid && !effectiveSuperAdmin) {
    throw new Error('village_id wajib diisi.');
  }
  const idList = Array.isArray(orderedCategoryIds)
    ? orderedCategoryIds.map((id) => String(id).trim()).filter(Boolean)
    : [];

  if (admin && admin.role !== 'super_admin') {
    throw createRlsError(
      'Hanya Super Admin yang dapat mengubah urutan kategori master.'
    );
  }

  if (useDemo) {
    if (vid) {
      await assertDemoVillageAccess(vid, actorUserId);
    }
    const { findDemoCategoryById, reorderDemoCategories } = await loadDemoData();

    for (const id of idList) {
      const cat = findDemoCategoryById(id);
      if (
        !cat ||
        (vid && !effectiveSuperAdmin && cat.village_id && cat.village_id !== vid)
      ) {
        throw createRlsError('Kategori tidak ditemukan pada koperasi ini.');
      }
    }

    reorderDemoCategories(idList);
    invalidateVillageCatalogCache();
    return getAdminCategories(vid || null, {
      isDemo: true,
      actorUserId,
      isSuperAdmin: effectiveSuperAdmin,
    });
  }

  for (let i = 0; i < idList.length; i += 1) {
    const { error } = await supabase
      .from('categories')
      .update({ sort_order: i + 1 })
      .eq('id', idList[i]);
    if (error) throw error;
  }

  invalidateVillageCatalogCache();
  return getAdminCategories(vid || null, {
    isDemo,
    demo,
    actorUserId,
    isSuperAdmin: effectiveSuperAdmin,
  });
}

export async function moveAdminCategory(
  categoryId,
  direction,
  { villageId, isDemo = false, demo = false, actorUserId, isSuperAdmin = false } = {}
) {
  const cid = String(categoryId ?? '').trim();
  const dir = String(direction ?? '').trim().toLowerCase();
  if (!cid || (dir !== 'up' && dir !== 'down')) {
    throw new Error('Parameter urutan kategori tidak valid.');
  }

  const useDemo = isDemoActive(demo || isDemo);
  const { admin, effectiveSuperAdmin } = await resolveCategoryActor({
    actorUserId,
    isSuperAdmin,
    useDemo,
  });
  if (admin && admin.role !== 'super_admin') {
    throw createRlsError(
      'Hanya Super Admin yang dapat mengubah urutan kategori master.'
    );
  }

  let targetVid = String(villageId ?? '').trim();
  if (!targetVid && useDemo) {
    const { findDemoCategoryById } = await loadDemoData();
    targetVid = findDemoCategoryById(cid)?.village_id || '';
  }

  const current = await getAdminCategories(targetVid || null, {
    isDemo,
    demo,
    actorUserId,
    isSuperAdmin: effectiveSuperAdmin,
  });

  const idx = current.findIndex((c) => c.id === cid);
  if (idx === -1) {
    throw createRlsError('Kategori tidak ditemukan atau akses ditolak.');
  }

  const swapIdx = dir === 'up' ? idx - 1 : idx + 1;
  if (swapIdx < 0 || swapIdx >= current.length) {
    return current;
  }

  const nextOrder = current.map((c) => c.id);
  const temp = nextOrder[idx];
  nextOrder[idx] = nextOrder[swapIdx];
  nextOrder[swapIdx] = temp;

  return reorderAdminCategories(targetVid || null, nextOrder, {
    isDemo,
    demo,
    actorUserId,
    isSuperAdmin: effectiveSuperAdmin,
  });
}

export async function deleteAdminCategory(
  categoryId,
  { villageId, isDemo = false, demo = false, actorUserId, isSuperAdmin = false } = {}
) {
  const cid = String(categoryId ?? '').trim();
  if (!cid) {
    throw new Error('ID kategori wajib diisi.');
  }

  const useDemo = isDemoActive(demo || isDemo);
  const { admin, effectiveSuperAdmin } = await resolveCategoryActor({
    actorUserId,
    isSuperAdmin,
    useDemo,
  });
  if (admin && admin.role !== 'super_admin') {
    throw createRlsError(
      'Hanya Super Admin yang dapat mengubah atau menghapus kategori master.'
    );
  }

  if (useDemo) {
    const { findDemoCategoryById, deleteDemoCategoryInStore } = await loadDemoData();
    const found = findDemoCategoryById(cid);
    if (!found) {
      throw createRlsError('Kategori tidak ditemukan atau akses ditolak.');
    }
    if (villageId && found.village_id && String(villageId).trim() !== found.village_id) {
      throw createRlsError(
        'Akses ditolak: Anda hanya dapat mengelola data KDKMP milik sendiri.'
      );
    }
    const checkVid = found.village_id || String(villageId ?? '').trim();
    if (checkVid) {
      await assertDemoVillageAccess(checkVid, actorUserId);
    }

    deleteDemoCategoryInStore(cid);
    invalidateVillageCatalogCache();
    return { deleted: true, id: cid };
  }

  let query = supabase.from('categories').delete().eq('id', cid);
  if (villageId && !effectiveSuperAdmin) {
    query = query.eq('village_id', String(villageId).trim());
  }

  const { error } = await query;
  if (error) throw error;

  invalidateVillageCatalogCache();
  return { deleted: true, id: cid };
}

export async function getAdminProducts(
  villageId,
  { isDemo = false, demo = false, actorUserId, isSuperAdmin = false } = {}
) {
  const vid = String(villageId ?? '').trim();
  const useDemo = isDemoActive(demo || isDemo);
  const { effectiveSuperAdmin } = await resolveCategoryActor({
    actorUserId,
    isSuperAdmin,
    useDemo,
  });

  if (!vid && !effectiveSuperAdmin) return [];

  if (useDemo) {
    const { getAllDemoAdminProducts, getDemoAdminProductsByVillageId } =
      await loadDemoData();
    if (effectiveSuperAdmin && !vid) {
      return getAllDemoAdminProducts();
    }
    await assertDemoVillageAccess(vid, actorUserId);
    return getDemoAdminProductsByVillageId(vid);
  }

  let query = supabase
    .from('products')
    .select(
      'id, village_id, master_product_id, category_id, name, barcode, description, price, original_price, unit, pack_unit, pack_qty, retail_only, stock_status, stock_qty, min_stock, cost_price, track_stock, image_url, is_featured, sort_order, purchase_limit_enabled, purchase_limit_identity, purchase_limit_max_qty, purchase_limit_period, purchase_limit_require_kk, updated_at, categories(id, name), villages(id, name, business_name)'
    );

  if (vid) {
    query = query.eq('village_id', vid);
  }

  const { data, error } = await query
    .order('sort_order', { ascending: true })
    .order('name', { ascending: true });

  if (error) throw error;
  return (data ?? []).map(normalizeProductRow);
}

export async function uploadProductImage(
  { villageId, scope = 'village', file, previousImageUrl = null },
  { isDemo = false, demo = false, actorUserId, isSuperAdmin = false } = {}
) {
  const isMasterScope = scope === 'master';
  const vid = String(villageId ?? '').trim();
  if (!isMasterScope && !vid) {
    throw new Error('village_id wajib diisi untuk mengunggah foto.');
  }

  const useDemo = isDemoActive(demo || isDemo);
  if (isMasterScope) {
    const { admin, effectiveSuperAdmin } = await resolveCategoryActor({
      actorUserId,
      isSuperAdmin,
      useDemo,
    });
    if ((admin && admin.role !== 'super_admin') || (useDemo && !effectiveSuperAdmin)) {
      throw createRlsError(
        'Akses ditolak: hanya Super Admin yang dapat mengunggah foto Master Produk.'
      );
    }
  }

  const compressed = await compressImageToWebp(file, {
    maxSide: MAX_IMAGE_SIDE_PX,
    maxBytes: MAX_IMAGE_BYTES,
  });

  const objectPath = isMasterScope
    ? buildMasterProductImagePath()
    : buildProductImagePath(vid);

  if (useDemo) {
    if (!isMasterScope) {
      await assertDemoProductMutationAccess(vid, actorUserId);
    }
    await assertDemoStorageAccess(objectPath, actorUserId);
    const { putDemoStorageObject } = await loadDemoData();
    putDemoStorageObject(objectPath, {
      bucket: PRODUCT_IMAGES_BUCKET,
      villageId: isMasterScope ? null : vid,
      scope: isMasterScope ? 'master' : 'village',
      mimeType: compressed.mimeType,
      size: compressed.compressedSize,
      width: compressed.width,
      height: compressed.height,
      cacheControl: IMAGE_CACHE_CONTROL,
    });

    if (previousImageUrl) {
      await deleteProductImage(previousImageUrl, {
        villageId: isMasterScope ? null : vid,
        scope: isMasterScope ? 'master' : 'village',
        isDemo: true,
        demo: true,
        actorUserId,
        isSuperAdmin,
      }).catch(() => {});
    }

    const basePreview =
      compressed.dataUrl || `demo://${PRODUCT_IMAGES_BUCKET}/${objectPath}`;
    const publicUrl = basePreview.includes('#storage=')
      ? basePreview
      : `${basePreview}#storage=${PRODUCT_IMAGES_BUCKET}/${objectPath}`;

    return {
      publicUrl,
      objectPath,
      width: compressed.width,
      height: compressed.height,
      originalWidth: compressed.originalWidth,
      originalHeight: compressed.originalHeight,
      originalSize: compressed.originalSize,
      compressedSize: compressed.compressedSize,
      mimeType: compressed.mimeType,
      cacheControl: IMAGE_CACHE_CONTROL,
    };
  }

  const { error: uploadError } = await supabase.storage
    .from(PRODUCT_IMAGES_BUCKET)
    .upload(objectPath, compressed.blob, {
      contentType: 'image/webp',
      cacheControl: IMAGE_CACHE_CONTROL,
      upsert: false,
    });

  if (uploadError) throw uploadError;

  const { data: urlData } = supabase.storage
    .from(PRODUCT_IMAGES_BUCKET)
    .getPublicUrl(objectPath);

  if (previousImageUrl) {
    await deleteProductImage(previousImageUrl, {
      villageId: isMasterScope ? null : vid,
      scope: isMasterScope ? 'master' : 'village',
      isDemo,
      demo,
      actorUserId,
      isSuperAdmin,
    }).catch(() => {});
  }

  return {
    publicUrl: urlData?.publicUrl || '',
    objectPath,
    width: compressed.width,
    height: compressed.height,
    originalWidth: compressed.originalWidth,
    originalHeight: compressed.originalHeight,
    originalSize: compressed.originalSize,
    compressedSize: compressed.compressedSize,
    mimeType: compressed.mimeType,
    cacheControl: IMAGE_CACHE_CONTROL,
  };
}

export async function deleteProductImage(
  imageUrlOrPath,
  { villageId, scope = 'village', isDemo = false, demo = false, actorUserId, isSuperAdmin = false } = {}
) {
  const raw = String(imageUrlOrPath ?? '').trim();
  if (!raw) {
    return { deleted: false, objectPath: null };
  }

  const extracted =
    extractStorageObjectPath(raw, PRODUCT_IMAGES_BUCKET) ||
    (/^(?:master|[0-9a-f-]{36})\/[^/]+$/i.test(raw) ? raw : null);

  if (!extracted) {
    return { deleted: false, objectPath: null, reason: 'external' };
  }

  const useDemo = isDemoActive(demo || isDemo);
  if (isMasterStorageObjectPath(extracted)) {
    if (scope !== 'master') {
      // Foto master dipakai bersama oleh banyak KDKMP — village_admin tidak boleh menghapusnya
      return { deleted: false, objectPath: extracted, reason: 'master_shared' };
    }
    const { admin, effectiveSuperAdmin } = await resolveCategoryActor({
      actorUserId,
      isSuperAdmin,
      useDemo,
    });
    if ((admin && admin.role !== 'super_admin') || (useDemo && !effectiveSuperAdmin)) {
      throw createRlsError(
        'Akses ditolak: hanya Super Admin yang dapat menghapus foto Master Produk.'
      );
    }
  } else {
    const [folder] = extracted.split('/');
    if (villageId && String(villageId).trim() !== folder) {
      throw createRlsError(
        'Akses ditolak: Anda tidak dapat menghapus file storage KDKMP lain.'
      );
    }
  }

  if (useDemo) {
    await assertDemoStorageAccess(extracted, actorUserId);
    const { deleteDemoStorageObject } = await loadDemoData();
    const removed = deleteDemoStorageObject(extracted);
    return { deleted: removed, objectPath: extracted };
  }

  const { error } = await supabase.storage
    .from(PRODUCT_IMAGES_BUCKET)
    .remove([extracted]);

  if (error) throw error;
  return { deleted: true, objectPath: extracted };
}

function validateAndSanitizeProductInput(payload, { isPartial = false } = {}) {
  const out = {};

  if (!isPartial || payload.name !== undefined) {
    const cleanName = String(payload.name ?? '').trim();
    if (!cleanName) {
      throw new Error('Nama produk wajib diisi.');
    }
    if (cleanName.length > 150) {
      throw new Error('Nama produk maksimal 150 karakter.');
    }
    out.name = cleanName;
  }

  if (!isPartial || payload.price !== undefined) {
    const priceNum = Number(payload.price);
    if (!Number.isFinite(priceNum) || priceNum < 0) {
      throw new Error('Harga harus berupa angka minimal Rp 0.');
    }
    out.price = Math.round(priceNum);
  }

  if (!isPartial || payload.original_price !== undefined) {
    const rawOrig = payload.original_price;
    if (rawOrig === null || rawOrig === undefined || rawOrig === '') {
      out.original_price = null;
    } else {
      const origNum = Number(rawOrig);
      if (!Number.isFinite(origNum) || origNum <= 0) {
        throw new Error('Harga coret harus lebih besar dari harga jual.');
      }
      out.original_price = Math.round(origNum);
    }
  }

  if (!isPartial || payload.unit !== undefined) {
    const cleanUnit = String(payload.unit ?? 'pcs').trim();
    if (!cleanUnit) {
      throw new Error('Satuan wajib diisi.');
    }
    if (cleanUnit.length > 30) {
      throw new Error('Satuan maksimal 30 karakter.');
    }
    out.unit = cleanUnit;
  }

  if (!isPartial || payload.stock_status !== undefined) {
    const status = String(payload.stock_status ?? 'ready').trim();
    if (!['ready', 'pre-order', 'habis'].includes(status)) {
      throw new Error('Status stok tidak valid.');
    }
    out.stock_status = status;
  }

  if (payload.stock_qty !== undefined) {
    const rawQty =
      payload.stock_qty === '' || payload.stock_qty === null
        ? 0
        : Number(payload.stock_qty);
    if (!Number.isFinite(rawQty) || !Number.isInteger(rawQty) || rawQty < 0) {
      throw new Error('Jumlah stok harus berupa bilangan bulat minimal 0.');
    }
    out.stock_qty = rawQty;
  } else if (!isPartial) {
    out.stock_qty = 0;
  }

  if (payload.min_stock !== undefined) {
    const rawMin =
      payload.min_stock === '' || payload.min_stock === null
        ? 0
        : Number(payload.min_stock);
    if (!Number.isFinite(rawMin) || !Number.isInteger(rawMin) || rawMin < 0) {
      throw new Error('Stok minimum harus berupa bilangan bulat minimal 0.');
    }
    out.min_stock = rawMin;
  } else if (!isPartial) {
    out.min_stock = 0;
  }

  if (payload.cost_price !== undefined) {
    const rawCost =
      payload.cost_price === '' || payload.cost_price === null
        ? 0
        : Number(payload.cost_price);
    if (!Number.isFinite(rawCost) || rawCost < 0) {
      throw new Error('Harga modal (HPP) harus berupa angka minimal Rp 0.');
    }
    out.cost_price = Math.round(rawCost);
  } else if (!isPartial) {
    out.cost_price = 0;
  }

  if (payload.track_stock !== undefined) {
    out.track_stock = Boolean(payload.track_stock);
  } else if (!isPartial) {
    out.track_stock = payload.stock_qty !== undefined;
  }

  if (!isPartial || payload.is_featured !== undefined) {
    out.is_featured = Boolean(payload.is_featured);
  }

  if (!isPartial || payload.category_id !== undefined) {
    const cid = String(payload.category_id ?? '').trim();
    out.category_id = cid || null;
  }

  if (!isPartial || payload.barcode !== undefined) {
    const rawBarcode = String(payload.barcode ?? '').trim();
    out.barcode = rawBarcode || null;
  }

  if (!isPartial || payload.description !== undefined) {
    const desc = String(payload.description ?? '').trim();
    out.description = desc || null;
  }

  if (!isPartial || payload.image_url !== undefined) {
    const rawImg = String(payload.image_url ?? '').trim();
    out.image_url = rawImg ? driveImageUrl(rawImg) : null;
  }

  if (payload.purchase_limit_enabled !== undefined) {
    out.purchase_limit_enabled = Boolean(payload.purchase_limit_enabled);
  } else if (!isPartial) {
    out.purchase_limit_enabled = false;
  }

  if (payload.purchase_limit_identity !== undefined) {
    const idType = String(payload.purchase_limit_identity ?? 'ktp')
      .trim()
      .toLowerCase();
    if (!['ktp', 'kk'].includes(idType)) {
      throw new Error('Jenis identitas pembatasan tidak valid.');
    }
    out.purchase_limit_identity = idType;
  } else if (!isPartial) {
    out.purchase_limit_identity = 'ktp';
  }

  if (payload.purchase_limit_max_qty !== undefined) {
    const maxQtyNum = Number(payload.purchase_limit_max_qty);
    if (!Number.isFinite(maxQtyNum) || !Number.isInteger(maxQtyNum) || maxQtyNum < 1) {
      throw new Error('Maksimal pembelian harus berupa bilangan bulat minimal 1.');
    }
    out.purchase_limit_max_qty = maxQtyNum;
  } else if (!isPartial) {
    out.purchase_limit_max_qty = 1;
  }

  if (payload.purchase_limit_period !== undefined) {
    const periodType = String(payload.purchase_limit_period ?? 'daily')
      .trim()
      .toLowerCase();
    if (!['daily', 'weekly'].includes(periodType)) {
      throw new Error('Periode pembatasan tidak valid.');
    }
    out.purchase_limit_period = periodType;
  } else if (!isPartial) {
    out.purchase_limit_period = 'daily';
  }

  if (payload.purchase_limit_require_kk !== undefined) {
    out.purchase_limit_require_kk = Boolean(payload.purchase_limit_require_kk);
  } else if (!isPartial) {
    out.purchase_limit_require_kk = false;
  }

  if (out.purchase_limit_enabled === false) {
    out.purchase_limit_require_kk = false;
  } else if (out.purchase_limit_identity === 'kk') {
    out.purchase_limit_require_kk = true;
  }

  Object.assign(
    out,
    parsePackUnitFields(payload, {
      isPartial,
      baseUnit: out.unit,
      purchaseLimitEnabled: Boolean(out.purchase_limit_enabled),
    })
  );

  if (payload.retail_only !== undefined) {
    out.retail_only = Boolean(payload.retail_only);
  }
  if (out.purchase_limit_enabled === true || out.pack_unit === null) {
    out.retail_only = true;
  }

  return out;
}

export async function createAdminProduct(
  payload,
  { isDemo = false, demo = false, actorUserId } = {}
) {
  const vid = String(payload?.village_id ?? payload?.villageId ?? '').trim();
  if (!vid) {
    throw new Error('Koperasi belum dipilih.');
  }

  const sanitized = validateAndSanitizeProductInput(payload, {
    isPartial: false,
  });
  const resolvedRetailOnly =
    sanitized.purchase_limit_enabled || !sanitized.pack_unit
      ? true
      : sanitized.retail_only !== undefined
        ? Boolean(sanitized.retail_only)
        : false;

  if (
    sanitized.original_price !== null &&
    sanitized.original_price <= sanitized.price
  ) {
    throw new Error('Harga coret harus lebih besar dari harga jual.');
  }

  if (isDemoActive(demo || isDemo)) {
    await assertDemoProductMutationAccess(vid, actorUserId);
    const {
      findDemoCategoryById,
      getDemoAdminProductsByVillageId,
      syncDemoProductStockStatus,
      setDemoAdminProductsByVillageId,
    } = await loadDemoData();

    let categoryName = null;
    if (sanitized.category_id) {
      const cat = findDemoCategoryById(sanitized.category_id);
      if (!cat) {
        throw createRlsError('Kategori tidak valid untuk koperasi ini.');
      }
      categoryName = cat.name;
    }

    const existing = getDemoAdminProductsByVillageId(vid);
    const maxSort = existing.reduce(
      (max, p) => Math.max(max, Number(p.sort_order ?? 0)),
      0
    );

    const created = syncDemoProductStockStatus({
      id: generateUuid(),
      village_id: vid,
      category_id: sanitized.category_id,
      category_name: categoryName,
      name: sanitized.name,
      barcode: sanitized.barcode,
      description: sanitized.description,
      price: sanitized.price,
      original_price: sanitized.original_price,
      cost_price: sanitized.cost_price,
      unit: sanitized.unit,
      pack_unit: sanitized.pack_unit ?? null,
      pack_qty: sanitized.pack_qty ?? null,
      retail_only: resolvedRetailOnly,
      stock_status: sanitized.stock_status,
      stock_qty: sanitized.stock_qty,
      min_stock: sanitized.min_stock,
      track_stock: sanitized.track_stock,
      image_url: sanitized.image_url,
      is_featured: sanitized.is_featured,
      purchase_limit_enabled: sanitized.purchase_limit_enabled,
      purchase_limit_identity: sanitized.purchase_limit_identity,
      purchase_limit_max_qty: sanitized.purchase_limit_max_qty,
      purchase_limit_period: sanitized.purchase_limit_period,
      purchase_limit_require_kk: sanitized.purchase_limit_require_kk,
      sort_order: maxSort + 1,
      updated_at: new Date().toISOString(),
    });

    setDemoAdminProductsByVillageId(vid, [...existing, created]);
    invalidateVillageCatalogCache();
    return { ...created };
  }

  const insertPayload = {
    village_id: vid,
    category_id: sanitized.category_id,
    name: sanitized.name,
    description: sanitized.description,
    price: sanitized.price,
    original_price: sanitized.original_price,
    cost_price: sanitized.cost_price,
    unit: sanitized.unit,
    pack_unit: sanitized.pack_unit ?? null,
    pack_qty: sanitized.pack_qty ?? null,
    retail_only: resolvedRetailOnly,
    stock_status: sanitized.stock_status,
    stock_qty: sanitized.stock_qty,
    min_stock: sanitized.min_stock,
    track_stock: sanitized.track_stock,
    image_url: sanitized.image_url,
    is_featured: sanitized.is_featured,
    purchase_limit_enabled: sanitized.purchase_limit_enabled,
    purchase_limit_identity: sanitized.purchase_limit_identity,
    purchase_limit_max_qty: sanitized.purchase_limit_max_qty,
    purchase_limit_period: sanitized.purchase_limit_period,
    purchase_limit_require_kk: sanitized.purchase_limit_require_kk,
  };
  if (sanitized.barcode !== undefined) {
    insertPayload.barcode = sanitized.barcode;
  }

  const { data, error } = await supabase
    .from('products')
    .insert(insertPayload)
    .select(
      'id, village_id, master_product_id, category_id, name, barcode, description, price, original_price, unit, pack_unit, pack_qty, retail_only, stock_status, stock_qty, min_stock, cost_price, track_stock, image_url, is_featured, sort_order, purchase_limit_enabled, purchase_limit_identity, purchase_limit_max_qty, purchase_limit_period, purchase_limit_require_kk, updated_at, categories(id, name), villages(id, name, business_name)'
    )
    .single();

  if (error) throw error;
  invalidateVillageCatalogCache();
  return normalizeProductRow(data);
}

export async function updateAdminProduct(
  productId,
  patch,
  { villageId, isDemo = false, demo = false, actorUserId } = {}
) {
  const pid = String(productId ?? '').trim();
  if (!pid) {
    throw new Error('ID produk wajib diisi.');
  }

  const sanitized = validateAndSanitizeProductInput(patch, { isPartial: true });

  if (isDemoActive(demo || isDemo)) {
    const {
      findDemoProductById,
      findDemoCategoryById,
      syncDemoProductStockStatus,
      getDemoAdminProductsByVillageId,
      setDemoAdminProductsByVillageId,
    } = await loadDemoData();
    const existing = findDemoProductById(pid);
    if (!existing) {
      throw createRlsError('Produk tidak ditemukan atau akses ditolak.');
    }
    if (villageId && String(villageId).trim() !== existing.village_id) {
      throw createRlsError(
        'Akses ditolak: Anda hanya dapat mengelola data KDKMP milik sendiri.'
      );
    }
    await assertDemoProductMutationAccess(existing.village_id, actorUserId);

    if (existing.master_product_id) {
      if (
        patch?.master_product_id !== undefined &&
        (patch.master_product_id || null) !== existing.master_product_id
      ) {
        throw createRlsError('Referensi Master Produk tidak dapat diubah.');
      }
      const touchesLocked = MASTER_LOCKED_PRODUCT_FIELDS.some((field) => {
        if (patch?.[field] === undefined && sanitized[field] === undefined) {
          return false;
        }
        return (sanitized[field] ?? null) !== (existing[field] ?? null);
      });
      if (touchesLocked) {
        throw createRlsError(
          'Produk dari Master Produk tidak dapat diubah oleh admin KDKMP.'
        );
      }
    }

    const nextPrice =
      sanitized.price !== undefined ? sanitized.price : existing.price;
    let nextOrig =
      sanitized.original_price !== undefined
        ? sanitized.original_price
        : existing.original_price;

    if (
      sanitized.original_price !== undefined &&
      nextOrig !== null &&
      nextOrig <= nextPrice
    ) {
      throw new Error('Harga coret harus lebih besar dari harga jual.');
    }
    if (
      sanitized.original_price === undefined &&
      nextOrig !== null &&
      nextOrig <= nextPrice
    ) {
      nextOrig = null;
    }

    let nextCategoryId =
      sanitized.category_id !== undefined
        ? sanitized.category_id
        : existing.category_id;
    let nextCategoryName = existing.category_name;

    if (sanitized.category_id !== undefined) {
      if (!nextCategoryId) {
        nextCategoryName = null;
      } else {
        const cat = findDemoCategoryById(nextCategoryId);
        if (!cat) {
          throw createRlsError('Kategori tidak valid untuk koperasi ini.');
        }
        nextCategoryName = cat.name;
      }
    }

    const oldImageUrl = existing.image_url;
    const nextImageUrl =
      sanitized.image_url !== undefined ? sanitized.image_url : oldImageUrl;

    const nextLimitEnabled =
      sanitized.purchase_limit_enabled !== undefined
        ? sanitized.purchase_limit_enabled
        : Boolean(existing.purchase_limit_enabled);
    const nextUnit = sanitized.unit !== undefined ? sanitized.unit : existing.unit;
    const resolvedPackUnit =
      !existing.master_product_id && nextLimitEnabled
        ? null
        : sanitized.pack_unit !== undefined
          ? sanitized.pack_unit
          : existing.pack_unit ?? null;
    const resolvedPackQty =
      !existing.master_product_id && nextLimitEnabled
        ? null
        : sanitized.pack_qty !== undefined
          ? sanitized.pack_qty
          : existing.pack_qty ?? null;

    if ((resolvedPackUnit && !resolvedPackQty) || (!resolvedPackUnit && resolvedPackQty)) {
      throw new Error('Satuan kemasan dan isi per kemasan harus diisi bersamaan.');
    }

    if (
      resolvedPackUnit &&
      nextUnit &&
      resolvedPackUnit.toLowerCase() === String(nextUnit).trim().toLowerCase()
    ) {
      throw new Error('Satuan kemasan harus berbeda dari satuan eceran.');
    }

    const hasPackAfter = Boolean(
      resolvedPackUnit && resolvedPackQty && Number(resolvedPackQty) >= 2
    );
    let nextRetailOnly;
    if (nextLimitEnabled || !hasPackAfter) {
      nextRetailOnly = true;
    } else if (sanitized.retail_only !== undefined) {
      nextRetailOnly = Boolean(sanitized.retail_only);
    } else if (!existing.master_product_id && sanitized.pack_unit !== undefined) {
      nextRetailOnly = false;
    } else {
      nextRetailOnly =
        existing.retail_only !== undefined
          ? Boolean(existing.retail_only)
          : Boolean(existing.master_product_id);
    }

    const updated = syncDemoProductStockStatus({
      ...existing,
      ...sanitized,
      pack_unit: resolvedPackUnit,
      pack_qty: resolvedPackQty,
      retail_only: nextRetailOnly,
      price: nextPrice,
      original_price: nextOrig,
      category_id: nextCategoryId,
      category_name: nextCategoryName,
      image_url: nextImageUrl,
      updated_at: new Date().toISOString(),
    });

    const allInVillage = getDemoAdminProductsByVillageId(existing.village_id);
    setDemoAdminProductsByVillageId(
      existing.village_id,
      allInVillage.map((p) => (p.id === pid ? updated : p))
    );

    if (
      sanitized.image_url !== undefined &&
      oldImageUrl &&
      oldImageUrl !== nextImageUrl
    ) {
      await deleteProductImage(oldImageUrl, {
        villageId: existing.village_id,
        isDemo: true,
        demo: true,
        actorUserId,
      }).catch(() => {});
    }

    invalidateVillageCatalogCache();
    return { ...updated };
  }

  // Only pre-read existing image metadata when image_url changes (for cleanup & lock guard);
  // other master-locked fields are guarded atomically by DB trigger trg_products_protect_master_fields.
  let previousImageUrl = null;
  if (sanitized.image_url !== undefined) {
    const { data: prevRow } = await supabase
      .from('products')
      .select('id, village_id, master_product_id, image_url')
      .eq('id', pid)
      .maybeSingle();

    previousImageUrl = prevRow?.image_url ?? null;
    if (
      prevRow?.master_product_id &&
      (sanitized.image_url ?? null) !== (prevRow.image_url ?? null)
    ) {
      throw createRlsError(
        'Produk dari Master Produk tidak dapat diubah oleh admin KDKMP.'
      );
    }
  }

  if (
    sanitized.price !== undefined &&
    sanitized.original_price !== undefined &&
    sanitized.original_price !== null &&
    sanitized.original_price <= sanitized.price
  ) {
    throw new Error('Harga coret harus lebih besar dari harga jual.');
  }

  let query = supabase.from('products').update(sanitized).eq('id', pid);
  if (villageId) {
    query = query.eq('village_id', String(villageId).trim());
  }

  const { data, error } = await query
    .select(
      'id, village_id, master_product_id, category_id, name, barcode, description, price, original_price, unit, pack_unit, pack_qty, retail_only, stock_status, stock_qty, min_stock, cost_price, track_stock, image_url, is_featured, sort_order, purchase_limit_enabled, purchase_limit_identity, purchase_limit_max_qty, purchase_limit_period, purchase_limit_require_kk, updated_at, categories(id, name), villages(id, name, business_name)'
    )
    .single();

  if (error) throw error;

  if (
    sanitized.image_url !== undefined &&
    previousImageUrl &&
    previousImageUrl !== sanitized.image_url
  ) {
    await deleteProductImage(previousImageUrl, {
      villageId: data.village_id,
      isDemo,
      demo,
      actorUserId,
    }).catch(() => {});
  }

  invalidateVillageCatalogCache();
  return normalizeProductRow(data);
}

export async function adjustProductStock(
  productIdOrPayload,
  newQtyOrOptions,
  noteOrOptions = '',
  maybeOptions = {}
) {
  let productId;
  let newQty;
  let note;
  let opts;

  if (productIdOrPayload && typeof productIdOrPayload === 'object') {
    productId = String(
      productIdOrPayload.productId ?? productIdOrPayload.product_id ?? ''
    ).trim();
    newQty = productIdOrPayload.newQty ?? productIdOrPayload.new_qty;
    note = String(productIdOrPayload.note ?? '').trim();
    opts =
      newQtyOrOptions && typeof newQtyOrOptions === 'object'
        ? newQtyOrOptions
        : {};
  } else {
    productId = String(productIdOrPayload ?? '').trim();
    newQty = newQtyOrOptions;
    if (noteOrOptions && typeof noteOrOptions === 'object') {
      opts = noteOrOptions;
      note = String(noteOrOptions.note ?? '').trim();
    } else {
      note = String(noteOrOptions ?? '').trim();
      opts =
        maybeOptions && typeof maybeOptions === 'object' ? maybeOptions : {};
    }
  }

  if (!productId) {
    throw new Error('ID produk wajib diisi.');
  }

  const parsedQty = Number(newQty);
  if (
    newQty === null ||
    newQty === undefined ||
    newQty === '' ||
    !Number.isFinite(parsedQty) ||
    !Number.isInteger(parsedQty)
  ) {
    throw new Error('Jumlah stok baru harus berupa bilangan bulat.');
  }
  if (parsedQty < 0) {
    throw new Error('Jumlah stok baru tidak boleh negatif.');
  }

  const { villageId, isDemo = false, demo = false, actorUserId } = opts;

  if (isDemoActive(demo || isDemo)) {
    const { findDemoProductById, adjustDemoProductStock } = await loadDemoData();
    const existing = findDemoProductById(productId);
    if (!existing) {
      throw createRlsError('Produk tidak ditemukan atau akses ditolak.');
    }
    if (villageId && String(villageId).trim() !== existing.village_id) {
      throw createRlsError(
        'Akses ditolak: Anda hanya dapat mengelola data KDKMP milik sendiri.'
      );
    }
    await assertDemoProductMutationAccess(existing.village_id, actorUserId);

    const res = adjustDemoProductStock(productId, parsedQty, note, {
      actorUserId,
    });
    invalidateVillageCatalogCache();
    return {
      product: normalizeProductRow(res.product),
      movement: res.movement,
    };
  }

  const { data, error } = await supabase.rpc('adjust_product_stock', {
    p_product_id: productId,
    p_new_qty: parsedQty,
    p_note: note || null,
  });

  if (error) throw error;
  invalidateVillageCatalogCache();
  return {
    product: data?.product ? normalizeProductRow(data.product) : null,
    movement: data?.movement ?? null,
  };
}

export async function getProductStockMovements(
  productId,
  limitOrOptions = 50,
  maybeOptions = {}
) {
  const pid = String(productId ?? '').trim();
  if (!pid) {
    throw new Error('ID produk wajib diisi.');
  }

  const opts =
    limitOrOptions && typeof limitOrOptions === 'object'
      ? limitOrOptions
      : maybeOptions && typeof maybeOptions === 'object'
      ? maybeOptions
      : {};
  const rawLimit =
    limitOrOptions && typeof limitOrOptions === 'object'
      ? limitOrOptions.limit ?? 50
      : limitOrOptions ?? 50;
  const parsedLimit = Math.min(Math.max(Math.floor(Number(rawLimit) || 50), 1), 200);

  const {
    villageId,
    isDemo = false,
    demo = false,
    actorUserId,
    isSuperAdmin = false,
  } = opts;

  if (isDemoActive(demo || isDemo)) {
    const {
      findDemoProductById,
      getDemoAdminByUserId,
      getDemoProductStockMovements,
    } = await loadDemoData();
    const existing = findDemoProductById(pid);
    if (!existing) {
      throw createRlsError('Produk tidak ditemukan atau akses ditolak.');
    }
    const resolvedUserId =
      actorUserId !== undefined
        ? String(actorUserId ?? '').trim()
        : String(readDemoSession()?.user?.id ?? '').trim();
    const admin = resolvedUserId ? getDemoAdminByUserId(resolvedUserId) : null;
    const effectiveSuperAdmin =
      Boolean(isSuperAdmin) || admin?.role === 'super_admin';

    if (!effectiveSuperAdmin) {
      if (villageId && String(villageId).trim() !== existing.village_id) {
        throw createRlsError(
          'Akses ditolak: Anda hanya dapat melihat riwayat stok KDKMP milik sendiri.'
        );
      }
      await assertDemoVillageAccess(existing.village_id, actorUserId);
    }

    return getDemoProductStockMovements(pid, parsedLimit);
  }

  const { data, error } = await supabase.rpc('get_product_stock_movements', {
    p_product_id: pid,
    p_limit: parsedLimit,
  });

  if (error) throw error;
  return Array.isArray(data) ? data : [];
}

export async function batchUpdateAdminProductPrices(
  changes,
  { villageId, isDemo = false, demo = false, actorUserId } = {}
) {
  const vid = String(villageId ?? '').trim();
  if (!vid) {
    throw new Error('Koperasi belum dipilih.');
  }
  const items = Array.isArray(changes) ? changes : [];
  if (items.length === 0) {
    return { updatedCount: 0, products: await getAdminProducts(vid, { isDemo, demo, actorUserId }) };
  }

  for (const item of items) {
    const priceNum = Number(item?.price);
    if (!item?.id || !Number.isFinite(priceNum) || priceNum < 0) {
      throw new Error('Semua harga harus berupa angka minimal Rp 0.');
    }
  }

  if (isDemoActive(demo || isDemo)) {
    await assertDemoProductMutationAccess(vid, actorUserId);
    const {
      getDemoAdminProductsByVillageId,
      setDemoAdminProductsByVillageId,
    } = await loadDemoData();
    const existing = getDemoAdminProductsByVillageId(vid);
    const byId = new Map(existing.map((p) => [p.id, p]));

    for (const item of items) {
      const targetProd = byId.get(String(item.id).trim());
      if (!targetProd) {
        throw createRlsError(
          'Akses ditolak: Produk tidak ditemukan pada koperasi ini.'
        );
      }
      if (targetProd.master_product_id && Number(item.price) !== Number(targetProd.price)) {
        throw createRlsError(
          'Produk dari Master Produk tidak dapat diubah harganya oleh admin KDKMP.'
        );
      }
    }

    const changeMap = new Map(
      items.map((item) => [String(item.id).trim(), Math.round(Number(item.price))])
    );

    let updatedCount = 0;
    const nowIso = new Date().toISOString();
    const nextProducts = existing.map((p) => {
      if (!changeMap.has(p.id)) return p;
      const nextPrice = changeMap.get(p.id);
      if (nextPrice === p.price) return p;
      updatedCount += 1;
      const nextOrig =
        p.original_price !== null && p.original_price > nextPrice
          ? p.original_price
          : null;
      return {
        ...p,
        price: nextPrice,
        original_price: nextOrig,
        updated_at: nowIso,
      };
    });

    setDemoAdminProductsByVillageId(vid, nextProducts);
    invalidateVillageCatalogCache();
    return {
      updatedCount,
      products: getDemoAdminProductsByVillageId(vid),
    };
  }

  const currentProducts = await getAdminProducts(vid);
  const currentMap = new Map(currentProducts.map((p) => [p.id, p]));
  let updatedCount = 0;

  for (const item of items) {
    const pid = String(item.id).trim();
    const nextPrice = Math.round(Number(item.price));
    const current = currentMap.get(pid);
    if (current && current.price === nextPrice) continue;
    if (current?.master_product_id) {
      throw createRlsError(
        'Produk dari Master Produk tidak dapat diubah harganya oleh admin KDKMP.'
      );
    }

    const patch = { price: nextPrice };
    if (
      current &&
      current.original_price !== null &&
      current.original_price <= nextPrice
    ) {
      patch.original_price = null;
    }

    const { error } = await supabase
      .from('products')
      .update(patch)
      .eq('id', pid)
      .eq('village_id', vid);

    if (error) throw error;
    updatedCount += 1;
  }

  invalidateVillageCatalogCache();
  return {
    updatedCount,
    products: await getAdminProducts(vid),
  };
}

export async function deleteAdminProduct(
  productId,
  { villageId, isDemo = false, demo = false, actorUserId } = {}
) {
  const pid = String(productId ?? '').trim();
  if (!pid) {
    throw new Error('ID produk wajib diisi.');
  }

  if (isDemoActive(demo || isDemo)) {
    const {
      findDemoProductById,
      getDemoAdminProductsByVillageId,
      setDemoAdminProductsByVillageId,
    } = await loadDemoData();
    const existing = findDemoProductById(pid);
    if (!existing) {
      throw createRlsError('Produk tidak ditemukan atau akses ditolak.');
    }
    if (villageId && String(villageId).trim() !== existing.village_id) {
      throw createRlsError(
        'Akses ditolak: Anda hanya dapat mengelola data KDKMP milik sendiri.'
      );
    }
    await assertDemoProductMutationAccess(existing.village_id, actorUserId);

    const allInVillage = getDemoAdminProductsByVillageId(existing.village_id);
    setDemoAdminProductsByVillageId(
      existing.village_id,
      allInVillage.filter((p) => p.id !== pid)
    );

    let removedStorageObject = null;
    if (existing.image_url) {
      const delRes = await deleteProductImage(existing.image_url, {
        villageId: existing.village_id,
        isDemo: true,
        demo: true,
        actorUserId,
      }).catch(() => ({ deleted: false }));
      if (delRes?.deleted) {
        removedStorageObject = delRes.objectPath;
      }
    }

    invalidateVillageCatalogCache();
    return {
      deleted: true,
      id: pid,
      removedStorageObject,
    };
  }

  const { data: existingRow } = await supabase
    .from('products')
    .select('id, village_id, image_url')
    .eq('id', pid)
    .maybeSingle();

  let query = supabase.from('products').delete().eq('id', pid);
  if (villageId) {
    query = query.eq('village_id', String(villageId).trim());
  }

  const { error } = await query;
  if (error) throw error;

  let removedStorageObject = null;
  if (existingRow?.image_url) {
    const delRes = await deleteProductImage(existingRow.image_url, {
      villageId: existingRow.village_id,
      isDemo,
      demo,
      actorUserId,
    }).catch(() => ({ deleted: false }));
    if (delRes?.deleted) {
      removedStorageObject = delRes.objectPath;
    }
  }

  invalidateVillageCatalogCache();
  return {
    deleted: true,
    id: pid,
    removedStorageObject,
  };
}

// -------------------------------------------------------------
// MASTER PRODUK PUSAT (KHUSUS SUPER ADMIN TAMBAH/UBAH + ADOPSI KDKMP)
// -------------------------------------------------------------

function normalizeMasterProductRow(row) {
  if (!row) return null;
  const catObj = Array.isArray(row.categories)
    ? row.categories[0]
    : row.categories;
  return {
    id: row.id,
    category_id: row.category_id ?? null,
    category_name: row.category_name ?? catObj?.name ?? null,
    name: row.name,
    barcode: row.barcode ?? null,
    description: row.description ?? null,
    price: Number(row.price ?? 0),
    original_price:
      row.original_price !== null && row.original_price !== undefined
        ? Number(row.original_price)
        : null,
    cost_price: Number(row.cost_price ?? 0),
    unit: row.unit || 'pcs',
    pack_unit: row.pack_unit ? String(row.pack_unit).trim() : null,
    pack_qty:
      row.pack_qty !== null && row.pack_qty !== undefined && row.pack_qty !== ''
        ? Number(row.pack_qty)
        : null,
    image_url: row.image_url ?? null,
    is_active: row.is_active === undefined ? true : Boolean(row.is_active),
    sort_order: Number(row.sort_order ?? 0),
    adopted_count:
      row.adopted_count !== undefined ? Number(row.adopted_count ?? 0) : undefined,
    created_by: row.created_by ?? null,
    created_at: row.created_at || null,
    updated_at: row.updated_at || new Date().toISOString(),
  };
}

function validateAndSanitizeMasterProductInput(payload, { isPartial = false } = {}) {
  const out = {};

  if (!isPartial || payload.name !== undefined) {
    const cleanName = String(payload.name ?? '').trim();
    if (!cleanName) {
      throw new Error('Nama produk wajib diisi.');
    }
    if (cleanName.length > 150) {
      throw new Error('Nama produk maksimal 150 karakter.');
    }
    out.name = cleanName;
  }

  if (!isPartial || payload.price !== undefined) {
    const priceNum = Number(payload.price);
    if (!Number.isFinite(priceNum) || priceNum < 0) {
      throw new Error('Harga jual harus berupa angka minimal Rp 0.');
    }
    out.price = Math.round(priceNum);
  }

  if (!isPartial || payload.original_price !== undefined) {
    const rawOrig = payload.original_price;
    if (rawOrig === null || rawOrig === undefined || rawOrig === '') {
      out.original_price = null;
    } else {
      const origNum = Number(rawOrig);
      if (!Number.isFinite(origNum) || origNum <= 0) {
        throw new Error('Harga coret harus lebih besar dari harga jual.');
      }
      out.original_price = Math.round(origNum);
    }
  }

  if (payload.cost_price !== undefined) {
    const rawCost =
      payload.cost_price === '' || payload.cost_price === null
        ? 0
        : Number(payload.cost_price);
    if (!Number.isFinite(rawCost) || rawCost < 0) {
      throw new Error('Harga modal (HPP) harus berupa angka minimal Rp 0.');
    }
    out.cost_price = Math.round(rawCost);
  } else if (!isPartial) {
    out.cost_price = 0;
  }

  if (!isPartial || payload.unit !== undefined) {
    const cleanUnit = String(payload.unit ?? 'pcs').trim();
    if (!cleanUnit) {
      throw new Error('Satuan wajib diisi.');
    }
    if (cleanUnit.length > 30) {
      throw new Error('Satuan maksimal 30 karakter.');
    }
    out.unit = cleanUnit;
  }

  if (!isPartial || payload.category_id !== undefined) {
    const cid = String(payload.category_id ?? '').trim();
    out.category_id = cid || null;
  }

  if (!isPartial || payload.barcode !== undefined) {
    const rawBarcode = String(payload.barcode ?? '').trim();
    out.barcode = rawBarcode || null;
  }

  if (!isPartial || payload.description !== undefined) {
    const desc = String(payload.description ?? '').trim();
    out.description = desc || null;
  }

  if (!isPartial || payload.image_url !== undefined) {
    const rawImg = String(payload.image_url ?? '').trim();
    out.image_url = rawImg ? driveImageUrl(rawImg) : null;
  }

  if (payload.is_active !== undefined) {
    out.is_active = Boolean(payload.is_active);
  } else if (!isPartial) {
    out.is_active = true;
  }

  if (payload.sort_order !== undefined && Number.isFinite(Number(payload.sort_order))) {
    out.sort_order = Math.round(Number(payload.sort_order));
  }

  Object.assign(
    out,
    parsePackUnitFields(payload, {
      isPartial,
      baseUnit: out.unit,
      purchaseLimitEnabled: false,
    })
  );

  return out;
}

export async function getMasterProducts({
  activeOnly = false,
  force = false,
  ttlMs = DEFAULT_TTL_MS,
  isDemo = false,
  demo = false,
} = {}) {
  const onlyActive = Boolean(activeOnly);
  if (isDemoActive(demo || isDemo)) {
    const { getDemoMasterProducts } = await loadDemoData();
    return getDemoMasterProducts({ activeOnly: onlyActive });
  }

  return withCache(
    `master_products:${onlyActive ? 'active' : 'all'}`,
    async () => {
      let query = supabase
        .from('master_products')
        .select(
          'id, category_id, name, barcode, description, price, original_price, cost_price, unit, pack_unit, pack_qty, image_url, is_active, sort_order, created_by, created_at, updated_at, categories(id, name)'
        )
        .order('sort_order', { ascending: true })
        .order('name', { ascending: true });

      if (onlyActive) {
        query = query.eq('is_active', true);
      }

      const { data, error } = await query;
      if (error) throw error;
      return (data ?? []).map(normalizeMasterProductRow);
    },
    { force, ttlMs }
  );
}

export async function createMasterProduct(
  payload,
  { isDemo = false, demo = false, actorUserId, isSuperAdmin = false } = {}
) {
  const useDemo = isDemoActive(demo || isDemo);
  const { admin, effectiveSuperAdmin } = await resolveCategoryActor({
    actorUserId,
    isSuperAdmin,
    useDemo,
  });
  if ((admin && admin.role !== 'super_admin') || (useDemo && !effectiveSuperAdmin)) {
    throw createRlsError(
      'Akses ditolak: Hanya Super Admin yang dapat menambahkan Master Produk.'
    );
  }

  const sanitized = validateAndSanitizeMasterProductInput(payload, {
    isPartial: false,
  });

  if (
    sanitized.original_price !== null &&
    sanitized.original_price <= sanitized.price
  ) {
    throw new Error('Harga coret harus lebih besar dari harga jual.');
  }

  if (useDemo) {
    const { createDemoMasterProduct } = await loadDemoData();
    const created = createDemoMasterProduct(sanitized, {
      actorUserId: actorUserId || SUPER_ADMIN_USER_ID,
    });
    invalidateCache('master_products:');
    return created;
  }

  const { data, error } = await supabase
    .from('master_products')
    .insert({
      category_id: sanitized.category_id,
      name: sanitized.name,
      barcode: sanitized.barcode,
      description: sanitized.description,
      price: sanitized.price,
      original_price: sanitized.original_price,
      cost_price: sanitized.cost_price,
      unit: sanitized.unit,
      pack_unit: sanitized.pack_unit ?? null,
      pack_qty: sanitized.pack_qty ?? null,
      image_url: sanitized.image_url,
      is_active: sanitized.is_active,
      ...(sanitized.sort_order !== undefined ? { sort_order: sanitized.sort_order } : {}),
    })
    .select(
      'id, category_id, name, barcode, description, price, original_price, cost_price, unit, pack_unit, pack_qty, image_url, is_active, sort_order, created_by, created_at, updated_at, categories(id, name)'
    )
    .single();

  if (error) {
    if (error.code === '23505') {
      throw new Error('Barcode sudah terdaftar pada Master Produk lain.');
    }
    throw error;
  }

  invalidateCache('master_products:');
  return normalizeMasterProductRow(data);
}

export async function updateMasterProduct(
  masterProductId,
  patch,
  { isDemo = false, demo = false, actorUserId, isSuperAdmin = false } = {}
) {
  const mid = String(masterProductId ?? '').trim();
  if (!mid) {
    throw new Error('ID Master Produk wajib diisi.');
  }

  const useDemo = isDemoActive(demo || isDemo);
  const { admin, effectiveSuperAdmin } = await resolveCategoryActor({
    actorUserId,
    isSuperAdmin,
    useDemo,
  });
  if ((admin && admin.role !== 'super_admin') || (useDemo && !effectiveSuperAdmin)) {
    throw createRlsError(
      'Akses ditolak: Hanya Super Admin yang dapat mengubah Master Produk.'
    );
  }

  const sanitized = validateAndSanitizeMasterProductInput(patch, {
    isPartial: true,
  });

  if (useDemo) {
    const { findDemoMasterProductById, updateDemoMasterProduct } =
      await loadDemoData();
    const existing = findDemoMasterProductById(mid);
    if (!existing) {
      throw createRlsError('Master Produk tidak ditemukan.');
    }
    const oldImageUrl = existing.image_url;
    const updated = updateDemoMasterProduct(mid, sanitized);

    if (
      sanitized.image_url !== undefined &&
      oldImageUrl &&
      oldImageUrl !== updated.image_url
    ) {
      await deleteProductImage(oldImageUrl, {
        scope: 'master',
        isDemo: true,
        demo: true,
        actorUserId: actorUserId || SUPER_ADMIN_USER_ID,
        isSuperAdmin: true,
      }).catch(() => {});
    }

    invalidateCache('master_products:');
    invalidateVillageCatalogCache();
    return updated;
  }

  let previousImageUrl = null;
  if (sanitized.image_url !== undefined || (sanitized.price !== undefined && sanitized.original_price === undefined)) {
    const { data: prevRow } = await supabase
      .from('master_products')
      .select('id, image_url, price, original_price')
      .eq('id', mid)
      .maybeSingle();
    previousImageUrl = prevRow?.image_url ?? null;
    if (
      sanitized.price !== undefined &&
      sanitized.original_price === undefined &&
      prevRow?.original_price !== null &&
      prevRow?.original_price !== undefined &&
      prevRow.original_price <= sanitized.price
    ) {
      sanitized.original_price = null;
    }
  }

  if (
    sanitized.price !== undefined &&
    sanitized.original_price !== undefined &&
    sanitized.original_price !== null &&
    sanitized.original_price <= sanitized.price
  ) {
    throw new Error('Harga coret harus lebih besar dari harga jual.');
  }

  const { data, error } = await supabase
    .from('master_products')
    .update(sanitized)
    .eq('id', mid)
    .select(
      'id, category_id, name, barcode, description, price, original_price, cost_price, unit, pack_unit, pack_qty, image_url, is_active, sort_order, created_by, created_at, updated_at, categories(id, name)'
    )
    .single();

  if (error) {
    if (error.code === '23505') {
      throw new Error('Barcode sudah terdaftar pada Master Produk lain.');
    }
    throw error;
  }

  if (
    sanitized.image_url !== undefined &&
    previousImageUrl &&
    previousImageUrl !== sanitized.image_url
  ) {
    await deleteProductImage(previousImageUrl, {
      scope: 'master',
      isDemo,
      demo,
      actorUserId,
      isSuperAdmin: true,
    }).catch(() => {});
  }

  invalidateCache('master_products:');
  invalidateVillageCatalogCache();
  return normalizeMasterProductRow(data);
}

export async function adoptMasterProduct(
  payload = {},
  { isDemo = false, demo = false, actorUserId } = {}
) {
  const vid = String(payload?.villageId ?? payload?.village_id ?? '').trim();
  const mid = String(payload?.masterProductId ?? payload?.master_product_id ?? '').trim();
  if (!vid) {
    throw new Error('Koperasi belum dipilih.');
  }
  if (!mid) {
    throw new Error('Master Produk wajib dipilih.');
  }

  const rawStockQty =
    payload.stock_qty === '' || payload.stock_qty === null || payload.stock_qty === undefined
      ? 0
      : Number(payload.stock_qty);
  if (!Number.isFinite(rawStockQty) || !Number.isInteger(rawStockQty) || rawStockQty < 0) {
    throw new Error('Stok awal harus berupa bilangan bulat minimal 0.');
  }

  const rawMinStock =
    payload.min_stock === '' || payload.min_stock === null || payload.min_stock === undefined
      ? 0
      : Number(payload.min_stock);
  if (!Number.isFinite(rawMinStock) || !Number.isInteger(rawMinStock) || rawMinStock < 0) {
    throw new Error('Stok minimum harus berupa bilangan bulat minimal 0.');
  }

  const trackStock = payload.track_stock === undefined ? true : Boolean(payload.track_stock);
  const stockStatus = String(payload.stock_status ?? 'ready').trim();
  if (!['ready', 'pre-order', 'habis'].includes(stockStatus)) {
    throw new Error('Status stok tidak valid.');
  }
  const isFeatured = Boolean(payload.is_featured);
  const hasLimitPayload = payload.purchase_limit_enabled !== undefined;
  const limitEnabled = Boolean(payload.purchase_limit_enabled);
  const limitIdentity = String(payload.purchase_limit_identity ?? 'ktp').trim().toLowerCase();
  if (!['ktp', 'kk'].includes(limitIdentity)) {
    throw new Error('Jenis identitas pembatasan tidak valid.');
  }
  const rawLimitMax =
    payload.purchase_limit_max_qty === '' ||
    payload.purchase_limit_max_qty === null ||
    payload.purchase_limit_max_qty === undefined
      ? 1
      : Number(payload.purchase_limit_max_qty);
  if (!Number.isFinite(rawLimitMax) || !Number.isInteger(rawLimitMax) || rawLimitMax < 1) {
    throw new Error('Maksimal pembelian harus berupa bilangan bulat minimal 1.');
  }
  const limitPeriod = String(payload.purchase_limit_period ?? 'daily').trim().toLowerCase();
  if (!['daily', 'weekly'].includes(limitPeriod)) {
    throw new Error('Periode pembatasan tidak valid.');
  }
  const limitRequireKk = !limitEnabled
    ? false
    : limitIdentity === 'kk'
      ? true
      : Boolean(payload.purchase_limit_require_kk);
  const hasRetailOnlyPayload = payload.retail_only !== undefined;
  const retailOnly = limitEnabled
    ? true
    : hasRetailOnlyPayload
      ? Boolean(payload.retail_only)
      : true;

  if (isDemoActive(demo || isDemo)) {
    await assertDemoProductMutationAccess(vid, actorUserId);
    const { adoptDemoMasterProduct } = await loadDemoData();
    const adopted = adoptDemoMasterProduct({
      villageId: vid,
      masterProductId: mid,
      stock_qty: rawStockQty,
      min_stock: rawMinStock,
      track_stock: trackStock,
      stock_status: stockStatus,
      is_featured: isFeatured,
      retail_only: retailOnly,
      ...(hasLimitPayload
        ? {
            purchase_limit_enabled: limitEnabled,
            purchase_limit_identity: limitIdentity,
            purchase_limit_max_qty: rawLimitMax,
            purchase_limit_period: limitPeriod,
            purchase_limit_require_kk: limitRequireKk,
          }
        : {}),
      actorUserId,
    });
    invalidateCache('master_products:');
    invalidateVillageCatalogCache();
    return adopted;
  }

  const rpcParams = {
    p_village_id: vid,
    p_master_product_id: mid,
    p_stock_qty: rawStockQty,
    p_min_stock: rawMinStock,
    p_track_stock: trackStock,
    p_stock_status: stockStatus,
    p_is_featured: isFeatured,
  };
  if (hasLimitPayload) {
    rpcParams.p_purchase_limit_enabled = limitEnabled;
    rpcParams.p_purchase_limit_identity = limitIdentity;
    rpcParams.p_purchase_limit_max_qty = rawLimitMax;
    rpcParams.p_purchase_limit_period = limitPeriod;
    rpcParams.p_purchase_limit_require_kk = limitRequireKk;
  }
  if (hasRetailOnlyPayload) {
    rpcParams.p_retail_only = retailOnly;
  }

  const { data, error } = await supabase.rpc('adopt_master_product', rpcParams);

  if (error) {
    if (error.code === '23505') {
      throw new Error('Produk master ini sudah digunakan di KDKMP Anda.');
    }
    throw error;
  }

  invalidateCache('master_products:');
  invalidateVillageCatalogCache();
  return normalizeProductRow(data);
}

function normalizeTimeString(rawTime, fallback = '07:00') {
  const str = String(rawTime ?? '').trim();
  if (!str) return fallback;
  const normalized = str.replace('.', ':');
  const match = normalized.match(/^(\d{1,2}):(\d{2})(?::\d{2})?$/);
  if (!match) return normalized;
  const hh = Number(match[1]);
  const mm = Number(match[2]);
  if (hh < 0 || hh > 23 || mm < 0 || mm > 59) return normalized;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

export function validateAndSanitizeVillageSettings(payload = {}) {
  const cleanBusinessName = String(payload.business_name ?? '').trim();
  if (!cleanBusinessName) {
    throw new Error('Nama koperasi wajib diisi.');
  }
  if (cleanBusinessName.length > 150) {
    throw new Error('Nama koperasi maksimal 150 karakter.');
  }

  const normalizedPhone = normalizePhone(payload.whatsapp_number);
  if (!normalizedPhone) {
    throw new Error('Nomor WhatsApp wajib diisi.');
  }
  if (!isValidPhone(normalizedPhone)) {
    throw new Error('Nomor WhatsApp tidak valid (contoh: 6281234567890).');
  }

  const cleanAddress = String(payload.address ?? '').trim() || null;

  const rawMaps = String(payload.gmaps_url ?? '').trim();
  if (rawMaps && !/^https?:\/\/.+/i.test(rawMaps)) {
    throw new Error('URL Maps harus diawali http:// atau https://.');
  }
  const cleanMapsUrl = rawMaps || null;

  const rawLogo = String(payload.logo_url ?? '').trim();
  const cleanLogoUrl = rawLogo ? driveImageUrl(rawLogo) : null;

  let openingHour = normalizeTimeString(payload.opening_hour, '07:00');
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(openingHour)) {
    throw new Error('Format jam buka tidak valid (gunakan HH:MM).');
  }

  let closingHour = normalizeTimeString(payload.closing_hour, '20:00');
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(closingHour)) {
    throw new Error('Format jam tutup tidak valid (gunakan HH:MM).');
  }

  let sanitizedOperatingHours;
  if (payload.operating_hours !== undefined) {
    const checkHours = validateOperatingHours(payload.operating_hours);
    if (!checkHours.isValid) {
      throw new Error(checkHours.error);
    }
    sanitizedOperatingHours = normalizeOperatingHours(
      payload.operating_hours,
      openingHour,
      closingHour
    );
    const derived = deriveSummaryHoursFromOperatingHours(
      sanitizedOperatingHours,
      openingHour,
      closingHour
    );
    openingHour = derived.opening_hour;
    closingHour = derived.closing_hour;
  }

  const rawFreeDelivery =
    payload.free_delivery_min === '' ||
    payload.free_delivery_min === null ||
    payload.free_delivery_min === undefined
      ? 0
      : Number(payload.free_delivery_min);
  if (!Number.isFinite(rawFreeDelivery) || rawFreeDelivery < 0) {
    throw new Error('Minimal gratis ongkir harus berupa angka minimal Rp 0.');
  }
  const freeDeliveryMin = Math.round(rawFreeDelivery);

  const cleanDeliveryNote = String(payload.delivery_note ?? '').trim() || null;

  const out = {
    business_name: cleanBusinessName,
    whatsapp_number: normalizedPhone,
    address: cleanAddress,
    gmaps_url: cleanMapsUrl,
    logo_url: cleanLogoUrl,
    opening_hour: openingHour,
    closing_hour: closingHour,
    free_delivery_min: freeDeliveryMin,
    delivery_note: cleanDeliveryNote,
  };

  if (sanitizedOperatingHours !== undefined) {
    out.operating_hours = sanitizedOperatingHours;
  }

  if (payload.is_temp_closed !== undefined) {
    out.is_temp_closed = Boolean(payload.is_temp_closed);
  }

  if (payload.temp_close_note !== undefined) {
    const rawTempNote = String(payload.temp_close_note ?? '').trim();
    if (rawTempNote.length > 120) {
      throw new Error('Catatan tutup maksimal 120 karakter.');
    }
    out.temp_close_note = rawTempNote || null;
  }

  if (payload.delivery_fee !== undefined) {
    const rawDeliveryFee =
      payload.delivery_fee === '' || payload.delivery_fee === null
        ? 0
        : Number(payload.delivery_fee);
    if (!Number.isFinite(rawDeliveryFee) || rawDeliveryFee < 0) {
      throw new Error('Ongkos kirim harus berupa angka minimal Rp 0.');
    }
    out.delivery_fee = Math.round(rawDeliveryFee);
  }

  if (payload.delivery_enabled !== undefined) {
    out.delivery_enabled = Boolean(payload.delivery_enabled);
  }

  if (payload.payment_methods !== undefined) {
    const checkPayments = validatePaymentMethods(payload.payment_methods);
    if (!checkPayments.isValid) {
      throw new Error(checkPayments.error);
    }
    out.payment_methods = checkPayments.methods;
  }

  return out;
}

export async function getAdminVillageSettings(
  villageId,
  { isDemo = false, demo = false, actorUserId } = {}
) {
  const vid = String(villageId ?? '').trim();
  if (!vid) return null;

  if (isDemoActive(demo || isDemo)) {
    await assertDemoVillageAccess(vid, actorUserId);
    const { getDemoVillageById } = await loadDemoData();
    const found = getDemoVillageById(vid);
    return normalizeAdminVillage(found);
  }

  const { data, error } = await supabase
    .from('villages')
    .select(
      'id, code, subdistrict_id, name, slug, type, business_name, whatsapp_number, address, gmaps_url, logo_url, opening_hour, closing_hour, operating_hours, delivery_enabled, payment_methods, free_delivery_min, delivery_note, is_temp_closed, temp_close_note, delivery_fee, is_active, subdistricts(id, code, name, slug, is_active, sort_order)'
    )
    .eq('id', vid)
    .maybeSingle();

  if (error) throw error;
  return normalizeAdminVillage(data);
}

export async function uploadVillageLogo(
  { villageId, file, previousLogoUrl = null },
  { isDemo = false, demo = false, actorUserId } = {}
) {
  const vid = String(villageId ?? '').trim();
  if (!vid) {
    throw new Error('village_id wajib diisi untuk mengunggah logo.');
  }

  const compressed = await compressImageToWebp(file, {
    maxSide: MAX_LOGO_SIDE_PX,
    maxBytes: MAX_IMAGE_BYTES,
    square: true,
  });

  const objectPath = buildProductImagePath(vid);

  if (isDemoActive(demo || isDemo)) {
    await assertDemoStorageAccess(objectPath, actorUserId);
    const { putDemoStorageObject } = await loadDemoData();
    putDemoStorageObject(objectPath, {
      bucket: PRODUCT_IMAGES_BUCKET,
      villageId: vid,
      mimeType: compressed.mimeType,
      size: compressed.compressedSize,
      width: compressed.width,
      height: compressed.height,
      cacheControl: IMAGE_CACHE_CONTROL,
    });

    if (previousLogoUrl) {
      await deleteProductImage(previousLogoUrl, {
        villageId: vid,
        isDemo: true,
        demo: true,
        actorUserId,
      }).catch(() => {});
    }

    const basePreview =
      compressed.dataUrl || `demo://${PRODUCT_IMAGES_BUCKET}/${objectPath}`;
    const publicUrl = basePreview.includes('#storage=')
      ? basePreview
      : `${basePreview}#storage=${PRODUCT_IMAGES_BUCKET}/${objectPath}`;

    return {
      publicUrl,
      objectPath,
      width: compressed.width,
      height: compressed.height,
      originalWidth: compressed.originalWidth,
      originalHeight: compressed.originalHeight,
      originalSize: compressed.originalSize,
      compressedSize: compressed.compressedSize,
      mimeType: compressed.mimeType,
      cacheControl: IMAGE_CACHE_CONTROL,
    };
  }

  const { error: uploadError } = await supabase.storage
    .from(PRODUCT_IMAGES_BUCKET)
    .upload(objectPath, compressed.blob, {
      contentType: 'image/webp',
      cacheControl: IMAGE_CACHE_CONTROL,
      upsert: false,
    });

  if (uploadError) throw uploadError;

  const { data: urlData } = supabase.storage
    .from(PRODUCT_IMAGES_BUCKET)
    .getPublicUrl(objectPath);

  if (previousLogoUrl) {
    await deleteProductImage(previousLogoUrl, {
      villageId: vid,
      isDemo,
      demo,
      actorUserId,
    }).catch(() => {});
  }

  return {
    publicUrl: urlData?.publicUrl || '',
    objectPath,
    width: compressed.width,
    height: compressed.height,
    originalWidth: compressed.originalWidth,
    originalHeight: compressed.originalHeight,
    originalSize: compressed.originalSize,
    compressedSize: compressed.compressedSize,
    mimeType: compressed.mimeType,
    cacheControl: IMAGE_CACHE_CONTROL,
  };
}

export async function updateAdminVillageSettings(
  villageId,
  payload,
  { isDemo = false, demo = false, actorUserId } = {}
) {
  const vid = String(villageId ?? '').trim();
  if (!vid) {
    throw new Error('Koperasi belum dipilih.');
  }

  const sanitized = validateAndSanitizeVillageSettings(payload);

  if (isDemoActive(demo || isDemo)) {
    await assertDemoVillageAccess(vid, actorUserId);
    const {
      getDemoVillageById,
      getDemoAdminByUserId,
      updateDemoVillageById,
    } = await loadDemoData();
    const existing = getDemoVillageById(vid);
    if (!existing) {
      throw createRlsError('Koperasi tidak ditemukan atau akses ditolak.');
    }

    const resolvedUserId =
      actorUserId !== undefined
        ? String(actorUserId ?? '').trim()
        : String(readDemoSession()?.user?.id ?? '').trim();
    const admin = resolvedUserId ? getDemoAdminByUserId(resolvedUserId) : null;

    if (admin && admin.role !== 'super_admin') {
      const immutableKeys = ['code', 'slug', 'type', 'subdistrict_id', 'is_active'];
      for (const key of immutableKeys) {
        if (payload?.[key] !== undefined && payload[key] !== existing[key]) {
          throw createRlsError(
            'Manager KDKMP tidak diizinkan mengubah code, slug, type, subdistrict_id, atau is_active.'
          );
        }
      }
    }

    const oldLogoUrl = existing.logo_url;
    const updatedRow = updateDemoVillageById(vid, sanitized);

    if (oldLogoUrl && oldLogoUrl !== sanitized.logo_url) {
      await deleteProductImage(oldLogoUrl, {
        villageId: vid,
        isDemo: true,
        demo: true,
        actorUserId,
      }).catch(() => {});
    }

    invalidateVillageCatalogCache();
    invalidateAdminProfileCache();
    return normalizeAdminVillage(updatedRow);
  }

  const { data: prevRow } = await supabase
    .from('villages')
    .select('id, logo_url')
    .eq('id', vid)
    .maybeSingle();

  const previousLogoUrl = prevRow?.logo_url ?? null;

  const { data, error } = await supabase
    .from('villages')
    .update(sanitized)
    .eq('id', vid)
    .select(
      'id, code, subdistrict_id, name, slug, type, business_name, whatsapp_number, address, gmaps_url, logo_url, opening_hour, closing_hour, operating_hours, delivery_enabled, payment_methods, free_delivery_min, delivery_note, is_temp_closed, temp_close_note, delivery_fee, is_active, subdistricts(id, code, name, slug, is_active, sort_order)'
    )
    .single();

  if (error) throw error;

  if (previousLogoUrl && previousLogoUrl !== sanitized.logo_url) {
    await deleteProductImage(previousLogoUrl, {
      villageId: vid,
      isDemo,
      demo,
      actorUserId,
    }).catch(() => {});
  }

  invalidateVillageCatalogCache();
  invalidateAdminProfileCache();
  return normalizeAdminVillage(data);
}

// -------------------------------------------------------------
// SUPER ADMIN: WILAYAH (SUBDISTRICTS) & KOPERASI (VILLAGES)
// -------------------------------------------------------------

export function slugify(text) {
  return String(text ?? '')
    .toLowerCase()
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export async function getAdminSubdistricts({ force = false, demo = false } = {}) {
  const cacheKey = 'admin:subdistricts:all';
  return withCache(
    cacheKey,
    async () => {
      if (isDemoActive(demo)) {
        const { getDemoSubdistricts } = await loadDemoData();
        return getDemoSubdistricts({ all: true });
      }

      const { data, error } = await supabase
        .from('subdistricts')
        .select('id, code, name, slug, is_active, sort_order, created_at, villages(count)')
        .order('sort_order', { ascending: true })
        .order('name', { ascending: true });

      if (error) throw error;

      return (data ?? []).map((s) => {
        const vCount =
          Array.isArray(s.villages) && s.villages[0] && typeof s.villages[0].count === 'number'
            ? s.villages[0].count
            : Array.isArray(s.villages)
            ? s.villages.length
            : 0;

        return {
          id: s.id,
          code: s.code,
          name: s.name,
          slug: s.slug,
          is_active: Boolean(s.is_active),
          sort_order: s.sort_order ?? 0,
          created_at: s.created_at,
          village_count: vCount,
        };
      });
    },
    { force, ttlMs: DEFAULT_TTL_MS }
  );
}

export async function createAdminSubdistrict(payload, { demo = false } = {}) {
  const isDemo = isDemoActive(demo);
  const name = String(payload.name ?? '').trim();
  const code = String(payload.code ?? '').trim();
  const rawSlug = String(payload.slug ?? '').trim().toLowerCase();
  const slug = rawSlug || slugify(name);

  if (!name) throw new Error('Nama kecamatan wajib diisi.');
  if (!code) throw new Error('Kode kecamatan wajib diisi.');
  if (!slug) throw new Error('Slug kecamatan wajib diisi.');

  if (isReservedSlug(slug)) {
    throw new Error('Slug tidak boleh menggunakan kata terlarang (admin, login, api, assets, dev).');
  }

  if (isDemo) {
    const { createDemoSubdistrict } = await loadDemoData();
    const res = createDemoSubdistrict({ ...payload, name, code, slug });
    invalidateSubdistrictCache();
    invalidateCache('admin:subdistricts:all');
    invalidateAdminProfileCache();
    return res;
  }

  const { data, error } = await supabase
    .from('subdistricts')
    .insert([
      {
        name,
        code,
        slug,
        sort_order: Number(payload.sort_order) || 0,
        is_active: Boolean(payload.is_active),
      },
    ])
    .select('id, code, name, slug, is_active, sort_order, created_at')
    .single();

  if (error) {
    if (error.code === '23505') {
      if (error.message?.includes('slug')) throw new Error('Slug kecamatan sudah digunakan.');
      if (error.message?.includes('code')) throw new Error('Kode kecamatan sudah digunakan.');
    }
    throw error;
  }

  invalidateCache('subdistricts:');
  invalidateCache('admin:subdistricts:all');
  invalidateAdminProfileCache();
  return { ...data, village_count: 0 };
}

export async function updateAdminSubdistrict(id, payload, { demo = false } = {}) {
  const isDemo = isDemoActive(demo);
  const sid = String(id ?? '').trim();
  if (!sid) throw new Error('ID kecamatan wajib.');

  if (payload.slug && isReservedSlug(payload.slug)) {
    throw new Error('Slug tidak boleh menggunakan kata terlarang (admin, login, api, assets, dev).');
  }

  if (isDemo) {
    const { updateDemoSubdistrict } = await loadDemoData();
    const res = updateDemoSubdistrict(sid, payload);
    invalidateSubdistrictCache();
    invalidateCache('admin:subdistricts:all');
    invalidateAdminProfileCache();
    return res;
  }

  const updateBody = {};
  if (payload.name !== undefined) updateBody.name = String(payload.name).trim();
  if (payload.code !== undefined) updateBody.code = String(payload.code).trim();
  if (payload.slug !== undefined) updateBody.slug = String(payload.slug).trim().toLowerCase();
  if (payload.sort_order !== undefined) updateBody.sort_order = Number(payload.sort_order) || 0;
  if (payload.is_active !== undefined) updateBody.is_active = Boolean(payload.is_active);

  const { data, error } = await supabase
    .from('subdistricts')
    .update(updateBody)
    .eq('id', sid)
    .select('id, code, name, slug, is_active, sort_order, created_at')
    .single();

  if (error) {
    if (error.code === '23505') {
      if (error.message?.includes('slug')) throw new Error('Slug kecamatan sudah digunakan.');
      if (error.message?.includes('code')) throw new Error('Kode kecamatan sudah digunakan.');
    }
    throw error;
  }

  invalidateCache('subdistricts:');
  invalidateCache('admin:subdistricts:all');
  invalidateAdminProfileCache();
  return data;
}

export async function toggleAdminSubdistrictActive(id, isActive, { demo = false } = {}) {
  return updateAdminSubdistrict(id, { is_active: Boolean(isActive) }, { demo });
}

export function validateVillagePayload(payload = {}, existingVillages = [], currentId = null) {
  const name = String(payload.name ?? '').trim();
  const subdistrictId = String(payload.subdistrict_id ?? '').trim();
  const type = payload.type === 'kelurahan' ? 'kelurahan' : 'desa';
  const rawSlug = String(payload.slug ?? '').trim().toLowerCase();
  const slug = rawSlug || slugify(name);
  const businessName = String(payload.business_name ?? '').trim();

  if (!subdistrictId) {
    return { isValid: false, error: 'Kecamatan wajib dipilih.' };
  }
  if (!name) {
    return { isValid: false, error: 'Nama desa/kelurahan wajib diisi.' };
  }
  if (!slug) {
    return { isValid: false, error: 'Slug koperasi wajib diisi.' };
  }
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
    return { isValid: false, error: 'Format slug tidak valid. Gunakan huruf kecil, angka, dan tanda hubung.' };
  }
  if (isReservedSlug(slug)) {
    return { isValid: false, error: 'Slug tidak boleh menggunakan kata terlarang (admin, login, api, assets, dev).' };
  }

  // Check unique slug within the same subdistrict
  const isDuplicate = existingVillages.some(
    (v) =>
      v.id !== currentId &&
      v.subdistrict_id === subdistrictId &&
      v.slug.toLowerCase() === slug
  );
  if (isDuplicate) {
    return { isValid: false, error: 'Slug sudah digunakan di kecamatan ini.' };
  }

  const rawPhone = payload.whatsapp_number ? normalizePhone(payload.whatsapp_number) : '';
  const isActive = Boolean(payload.is_active);

  if (isActive && (!rawPhone || !isValidPhone(rawPhone))) {
    return { isValid: false, error: 'Nomor WhatsApp wajib dan harus valid (format 628...) untuk mengaktifkan koperasi.' };
  }

  const sanitized = {
    name,
    subdistrict_id: subdistrictId,
    type,
    slug,
    business_name: businessName || `KDKMP ${type === 'kelurahan' ? 'Kelurahan' : 'Desa'} ${name}`,
    code: String(payload.code ?? '').trim(),
    whatsapp_number: rawPhone || null,
    is_active: isActive,
    address: String(payload.address ?? '').trim() || null,
    gmaps_url: String(payload.gmaps_url ?? '').trim() || null,
    free_delivery_min: Number(payload.free_delivery_min) || 0,
    delivery_note: String(payload.delivery_note ?? '').trim() || null,
    opening_hour: payload.opening_hour || '07:00',
    closing_hour: payload.closing_hour || '20:00',
  };

  if (payload.is_temp_closed !== undefined) {
    sanitized.is_temp_closed = Boolean(payload.is_temp_closed);
  }

  if (payload.temp_close_note !== undefined) {
    const rawTempNote = String(payload.temp_close_note ?? '').trim();
    if (rawTempNote.length > 120) {
      return { isValid: false, error: 'Catatan tutup maksimal 120 karakter.' };
    }
    sanitized.temp_close_note = rawTempNote || null;
  }

  if (payload.operating_hours !== undefined) {
    const checkHours = validateOperatingHours(payload.operating_hours);
    if (!checkHours.isValid) {
      return { isValid: false, error: checkHours.error };
    }
    sanitized.operating_hours = normalizeOperatingHours(
      payload.operating_hours,
      sanitized.opening_hour,
      sanitized.closing_hour
    );
  }

  if (payload.delivery_fee !== undefined) {
    const rawDeliveryFee =
      payload.delivery_fee === '' || payload.delivery_fee === null
        ? 0
        : Number(payload.delivery_fee);
    if (!Number.isFinite(rawDeliveryFee) || rawDeliveryFee < 0) {
      return { isValid: false, error: 'Ongkos kirim harus berupa angka minimal Rp 0.' };
    }
    sanitized.delivery_fee = Math.round(rawDeliveryFee);
  }

  if (payload.delivery_enabled !== undefined) {
    sanitized.delivery_enabled = Boolean(payload.delivery_enabled);
  }

  if (payload.payment_methods !== undefined) {
    const checkPayments = validatePaymentMethods(payload.payment_methods);
    if (!checkPayments.isValid) {
      return { isValid: false, error: checkPayments.error };
    }
    sanitized.payment_methods = checkPayments.methods;
  }

  return {
    isValid: true,
    error: null,
    sanitized,
  };
}

export async function getAdminVillages({ subdistrictId = '', force = false, demo = false } = {}) {
  const cacheKey = `admin:villages:${subdistrictId || 'all'}`;
  return withCache(
    cacheKey,
    async () => {
      if (isDemoActive(demo)) {
        const { getDemoVillages } = await loadDemoData();
        return getDemoVillages({ all: true, subdistrictId });
      }

      let query = supabase
        .from('villages')
        .select(`
          id,
          code,
          subdistrict_id,
          name,
          slug,
          type,
          business_name,
          whatsapp_number,
          address,
          gmaps_url,
          logo_url,
          opening_hour,
          closing_hour,
          operating_hours,
          delivery_enabled,
          payment_methods,
          free_delivery_min,
          delivery_note,
          is_temp_closed,
          temp_close_note,
          delivery_fee,
          is_active,
          created_at,
          updated_at,
          subdistricts:subdistrict_id (
            id,
            code,
            name,
            slug
          ),
          products (count)
        `)
        .order('name', { ascending: true });

      if (subdistrictId) {
        query = query.eq('subdistrict_id', subdistrictId);
      }

      const { data, error } = await query;
      if (error) throw error;

      return (data ?? []).map((v) => {
        const pCount =
          Array.isArray(v.products) && v.products[0] && typeof v.products[0].count === 'number'
            ? v.products[0].count
            : Array.isArray(v.products)
            ? v.products.length
            : 0;

        return {
          id: v.id,
          code: v.code,
          subdistrict_id: v.subdistrict_id,
          subdistrict_code: v.subdistricts?.code || '',
          subdistrict_name: v.subdistricts?.name || '',
          subdistrict_slug: v.subdistricts?.slug || '',
          name: v.name,
          slug: v.slug,
          type: v.type,
          business_name: v.business_name,
          whatsapp_number: v.whatsapp_number,
          address: v.address,
          gmaps_url: v.gmaps_url,
          logo_url: v.logo_url,
          opening_hour: v.opening_hour,
          closing_hour: v.closing_hour,
          operating_hours: normalizeOperatingHours(
            v.operating_hours,
            v.opening_hour,
            v.closing_hour
          ),
          delivery_enabled: v.delivery_enabled !== false,
          payment_methods: normalizePaymentMethods(v.payment_methods, DEFAULT_PAYMENT_METHODS),
          free_delivery_min: v.free_delivery_min,
          delivery_note: v.delivery_note,
          is_temp_closed: Boolean(v.is_temp_closed),
          temp_close_note: v.temp_close_note ?? null,
          delivery_fee: Number(v.delivery_fee ?? 0),
          is_active: Boolean(v.is_active),
          created_at: v.created_at,
          updated_at: v.updated_at,
          product_count: pCount,
        };
      });
    },
    { force, ttlMs: DEFAULT_TTL_MS }
  );
}

export async function createAdminVillage(payload, { demo = false } = {}) {
  const isDemo = isDemoActive(demo);
  if (isDemo) {
    const { createDemoVillage } = await loadDemoData();
    const res = createDemoVillage(payload);
    invalidateVillageCatalogCache();
    invalidateCache('admin:villages:');
    invalidateAdminProfileCache();
    return res;
  }

  const { data, error } = await supabase
    .from('villages')
    .insert([payload])
    .select(`
      id,
      code,
      subdistrict_id,
      name,
      slug,
      type,
      business_name,
      whatsapp_number,
      address,
      gmaps_url,
      logo_url,
      opening_hour,
      closing_hour,
      operating_hours,
      delivery_enabled,
      payment_methods,
      free_delivery_min,
      delivery_note,
      is_temp_closed,
      temp_close_note,
      delivery_fee,
      is_active,
      created_at,
      updated_at,
      subdistricts:subdistrict_id (id, code, name, slug)
    `)
    .single();

  if (error) {
    if (error.code === '23505') {
      if (error.message?.includes('villages_subdistrict_slug_unique')) {
        throw new Error('Slug sudah digunakan di kecamatan ini.');
      }
      if (error.message?.includes('code')) {
        throw new Error('Kode Kemendagri desa sudah digunakan.');
      }
    }
    throw error;
  }

  invalidateCache('directory:');
  invalidateCache('admin:villages:');
  invalidateCache('catalog:');
  invalidateAdminProfileCache();
  return {
    ...data,
    operating_hours: normalizeOperatingHours(
      data.operating_hours,
      data.opening_hour,
      data.closing_hour
    ),
    delivery_enabled: data.delivery_enabled !== false,
    payment_methods: normalizePaymentMethods(data.payment_methods),
    is_temp_closed: Boolean(data.is_temp_closed),
    temp_close_note: data.temp_close_note ?? null,
    delivery_fee: Number(data.delivery_fee ?? 0),
    subdistrict_code: data.subdistricts?.code || '',
    subdistrict_name: data.subdistricts?.name || '',
    subdistrict_slug: data.subdistricts?.slug || '',
    product_count: 0,
  };
}

export async function updateAdminVillage(id, payload, { demo = false } = {}) {
  const isDemo = isDemoActive(demo);
  const vid = String(id ?? '').trim();
  if (!vid) throw new Error('ID koperasi wajib.');

  if (isDemo) {
    const { updateDemoVillage } = await loadDemoData();
    const res = updateDemoVillage(vid, payload);
    invalidateVillageCatalogCache();
    invalidateCache('admin:villages:');
    invalidateAdminProfileCache();
    return res;
  }

  const { data, error } = await supabase
    .from('villages')
    .update(payload)
    .eq('id', vid)
    .select(`
      id,
      code,
      subdistrict_id,
      name,
      slug,
      type,
      business_name,
      whatsapp_number,
      address,
      gmaps_url,
      logo_url,
      opening_hour,
      closing_hour,
      operating_hours,
      delivery_enabled,
      payment_methods,
      free_delivery_min,
      delivery_note,
      is_temp_closed,
      temp_close_note,
      delivery_fee,
      is_active,
      created_at,
      updated_at,
      subdistricts:subdistrict_id (id, code, name, slug)
    `)
    .single();

  if (error) {
    if (error.code === '23505') {
      if (error.message?.includes('villages_subdistrict_slug_unique')) {
        throw new Error('Slug sudah digunakan di kecamatan ini.');
      }
      if (error.message?.includes('code')) {
        throw new Error('Kode Kemendagri desa sudah digunakan.');
      }
    }
    throw error;
  }

  invalidateCache('directory:');
  invalidateCache('admin:villages:');
  invalidateCache('catalog:');
  invalidateAdminProfileCache();
  return {
    ...data,
    operating_hours: normalizeOperatingHours(
      data.operating_hours,
      data.opening_hour,
      data.closing_hour
    ),
    delivery_enabled: data.delivery_enabled !== false,
    payment_methods: normalizePaymentMethods(data.payment_methods),
    is_temp_closed: Boolean(data.is_temp_closed),
    temp_close_note: data.temp_close_note ?? null,
    delivery_fee: Number(data.delivery_fee ?? 0),
    subdistrict_code: data.subdistricts?.code || '',
    subdistrict_name: data.subdistricts?.name || '',
    subdistrict_slug: data.subdistricts?.slug || '',
  };
}

export async function toggleAdminVillageActive(id, isActive, { demo = false } = {}) {
  const isDemo = isDemoActive(demo);
  if (isDemo) {
    const { toggleDemoVillageActive } = await loadDemoData();
    const res = toggleDemoVillageActive(id, isActive);
    invalidateVillageCatalogCache();
    invalidateCache('admin:villages:');
    invalidateAdminProfileCache();
    return res;
  }

  return updateAdminVillage(id, { is_active: Boolean(isActive) }, { demo });
}

export async function getAdminVillageAdmins({ force = false, demo = false } = {}) {
  const cacheKey = 'admin:village_admins:all';
  return withCache(
    cacheKey,
    async () => {
      if (isDemoActive(demo)) {
        const { getDemoVillageAdmins } = await loadDemoData();
        return getDemoVillageAdmins();
      }

      const { data, error } = await supabase.rpc('list_village_admins');
      if (error) throw error;
      return data ?? [];
    },
    { force, ttlMs: DEFAULT_TTL_MS }
  );
}

export async function assignVillageAdmin({
  email,
  villageId,
  autoCreate = false,
  initialPassword = null,
  demo = false,
} = {}) {
  const isDemo = isDemoActive(demo);
  const normEmail = String(email ?? '').trim().toLowerCase();
  const vid = String(villageId ?? '').trim();

  if (!normEmail) {
    throw new Error('Email wajib diisi.');
  }
  if (!vid) {
    throw new Error('Koperasi tujuan wajib dipilih.');
  }

  if (isDemo) {
    const { assignDemoVillageAdmin } = await loadDemoData();
    const res = assignDemoVillageAdmin(normEmail, vid, {
      autoCreate,
      initialPassword,
    });
    if (res.is_new && initialPassword) {
      saveDemoPassword(normEmail, initialPassword);
    }
    invalidateCache('admin:village_admins:');
    invalidateAdminProfileCache();
    return res;
  }

  let data;
  let error;

  if (autoCreate || initialPassword) {
    const rpcRes = await supabase.rpc('assign_village_admin', {
      p_email: normEmail,
      p_village: vid,
      p_auto_create: Boolean(autoCreate),
      p_initial_password: initialPassword ? String(initialPassword) : null,
    });
    data = rpcRes.data;
    error = rpcRes.error;
  }

  // Fallback to 2-arg RPC if not auto-creating or if 4-arg RPC is unavailable
  if (!data && (error || !autoCreate)) {
    const fallbackRes = await supabase.rpc('assign_village_admin', {
      p_email: normEmail,
      p_village: vid,
    });
    data = fallbackRes.data;
    error = fallbackRes.error;
  }

  if (error) {
    throw new Error(error.message || 'Gagal menetapkan manager KDKMP.');
  }

  invalidateCache('admin:village_admins:');
  invalidateAdminProfileCache();
  return data;
}

export async function superAdminResetUserPassword({
  userId,
  newPassword,
  demo = false,
} = {}) {
  const isDemo = isDemoActive(demo);
  const uid = String(userId ?? '').trim();
  const pwd = String(newPassword ?? '').trim();

  if (!uid) {
    throw new Error('User ID wajib diisi.');
  }
  if (pwd.length < 6) {
    throw new Error('Kata sandi minimal 6 karakter.');
  }

  if (isDemo) {
    const { findDemoAdminUserById } = await loadDemoData();
    const user = findDemoAdminUserById(uid);
    if (!user) {
      const err = new Error('Pengguna tidak ditemukan.');
      err.code = 'P0002';
      throw err;
    }
    saveDemoPassword(user.email, pwd);
    return {
      success: true,
      user_id: uid,
      email: user.email,
      new_password: pwd,
    };
  }

  const { data, error } = await supabase.rpc('super_admin_reset_password', {
    p_target_user_id: uid,
    p_new_password: pwd,
  });

  if (error) {
    throw new Error(error.message || 'Gagal mereset kata sandi pengguna.');
  }

  return data;
}

export async function revokeVillageAdmin(userId, { demo = false } = {}) {
  const isDemo = isDemoActive(demo);
  const uid = String(userId ?? '').trim();
  if (!uid) throw new Error('User ID wajib diisi.');

  if (isDemo) {
    const { revokeDemoVillageAdmin } = await loadDemoData();
    const res = revokeDemoVillageAdmin(uid);
    invalidateCache('admin:village_admins:');
    invalidateAdminProfileCache(uid);
    return res;
  }

  const { data, error } = await supabase.rpc('revoke_village_admin', {
    p_user: uid,
  });

  if (error) {
    throw new Error(error.message || 'Gagal mencabut manager KDKMP.');
  }

  invalidateCache('admin:village_admins:');
  invalidateAdminProfileCache(uid);
  return data;
}

// -------------------------------------------------------------
// MASTER SATUAN PRODUK (PRODUCT_UNITS)
// -------------------------------------------------------------

export async function getAdminProductUnits({
  isDemo = false,
  demo = false,
} = {}) {
  if (isDemoActive(demo || isDemo)) {
    const { getDemoProductUnits } = await loadDemoData();
    return getDemoProductUnits();
  }

  const { data, error } = await supabase
    .from('product_units')
    .select('id, name, sort_order, created_at')
    .order('sort_order', { ascending: true })
    .order('name', { ascending: true });

  if (error) {
    const { getDemoProductUnits } = await loadDemoData();
    return getDemoProductUnits();
  }
  return data ?? [];
}

export async function createAdminProductUnit(
  { name, sort_order },
  { isDemo = false, demo = false, actorUserId } = {}
) {
  const cleanName = String(name ?? '').trim();
  if (!cleanName) {
    throw new Error('Nama satuan wajib diisi.');
  }
  if (cleanName.length > 30) {
    throw new Error('Nama satuan maksimal 30 karakter.');
  }

  const useDemo = isDemoActive(demo || isDemo);
  const { admin } = await resolveCategoryActor({ actorUserId, useDemo });
  if (admin && admin.role !== 'super_admin') {
    throw createRlsError(
      'Hanya Super Admin yang dapat menambah satuan produk.'
    );
  }

  if (useDemo) {
    const { createDemoProductUnit } = await loadDemoData();
    return createDemoProductUnit({ name: cleanName, sort_order });
  }

  const existing = await getAdminProductUnits({ isDemo, demo });
  if (existing.some((u) => u.name.trim().toLowerCase() === cleanName.toLowerCase())) {
    throw new Error('Satuan sudah terdaftar.');
  }

  const maxSort = existing.reduce((max, u) => Math.max(max, Number(u.sort_order ?? 0)), 0);
  const nextSort = Number.isFinite(Number(sort_order)) ? Number(sort_order) : maxSort + 1;

  const { data, error } = await supabase
    .from('product_units')
    .insert({ name: cleanName, sort_order: nextSort })
    .select('id, name, sort_order, created_at')
    .single();

  if (error) {
    if (error.code === '23505') {
      throw new Error('Satuan sudah terdaftar.');
    }
    throw error;
  }
  return data;
}

export async function updateAdminProductUnit(
  unitId,
  { name, sort_order },
  { isDemo = false, demo = false, actorUserId } = {}
) {
  const uid = String(unitId ?? '').trim();
  if (!uid) {
    throw new Error('ID satuan wajib diisi.');
  }

  const useDemo = isDemoActive(demo || isDemo);
  const { admin } = await resolveCategoryActor({ actorUserId, useDemo });
  if (admin && admin.role !== 'super_admin') {
    throw createRlsError(
      'Hanya Super Admin yang dapat mengubah satuan produk.'
    );
  }

  if (useDemo) {
    const { updateDemoProductUnit } = await loadDemoData();
    return updateDemoProductUnit(uid, { name, sort_order });
  }

  const cleanName = name !== undefined ? String(name).trim() : undefined;
  if (cleanName !== undefined && !cleanName) {
    throw new Error('Nama satuan wajib diisi.');
  }
  if (cleanName !== undefined && cleanName.length > 30) {
    throw new Error('Nama satuan maksimal 30 karakter.');
  }

  const patch = {};
  if (cleanName !== undefined) patch.name = cleanName;
  if (sort_order !== undefined) patch.sort_order = Number(sort_order);

  const { data, error } = await supabase
    .from('product_units')
    .update(patch)
    .eq('id', uid)
    .select('id, name, sort_order, created_at')
    .single();

  if (error) {
    if (error.code === '23505') {
      throw new Error('Satuan sudah terdaftar.');
    }
    throw error;
  }
  return data;
}

export async function deleteAdminProductUnit(
  unitId,
  { isDemo = false, demo = false, actorUserId } = {}
) {
  const uid = String(unitId ?? '').trim();
  if (!uid) {
    throw new Error('ID satuan wajib diisi.');
  }

  const useDemo = isDemoActive(demo || isDemo);
  const { admin } = await resolveCategoryActor({ actorUserId, useDemo });
  if (admin && admin.role !== 'super_admin') {
    throw createRlsError(
      'Hanya Super Admin yang dapat menghapus satuan produk.'
    );
  }

  if (useDemo) {
    const { deleteDemoProductUnit } = await loadDemoData();
    return deleteDemoProductUnit(uid);
  }

  const { error } = await supabase.from('product_units').delete().eq('id', uid);
  if (error) throw error;
  return true;
}

export async function moveAdminProductUnit(
  unitId,
  direction,
  { isDemo = false, demo = false, actorUserId } = {}
) {
  const uid = String(unitId ?? '').trim();
  const dir = String(direction ?? '').trim().toLowerCase();
  if (!uid || (dir !== 'up' && dir !== 'down')) {
    throw new Error('Parameter urutan tidak valid.');
  }

  const useDemo = isDemoActive(demo || isDemo);
  const { admin } = await resolveCategoryActor({ actorUserId, useDemo });
  if (admin && admin.role !== 'super_admin') {
    throw createRlsError(
      'Hanya Super Admin yang dapat mengubah urutan satuan produk.'
    );
  }

  if (useDemo) {
    const { moveDemoProductUnit } = await loadDemoData();
    return moveDemoProductUnit(uid, dir);
  }

  const current = await getAdminProductUnits({ isDemo, demo });
  const idx = current.findIndex((u) => u.id === uid);
  if (idx === -1) {
    throw new Error('Satuan tidak ditemukan.');
  }

  const swapIdx = dir === 'up' ? idx - 1 : idx + 1;
  if (swapIdx < 0 || swapIdx >= current.length) {
    return current;
  }

  const nextList = [...current];
  const temp = nextList[idx];
  nextList[idx] = nextList[swapIdx];
  nextList[swapIdx] = temp;

  for (let i = 0; i < nextList.length; i += 1) {
    const { error } = await supabase
      .from('product_units')
      .update({ sort_order: i + 1 })
      .eq('id', nextList[i].id);
    if (error) throw error;
  }

  return getAdminProductUnits({ isDemo, demo });
}

export async function getVillageStats(villageId, days = 7, options = {}) {
  const isDemo = resolveOptionsDemo(options);
  const isSuperAdmin = Boolean(options.isSuperAdmin);

  if (isDemo) {
    const { getDemoVillageStats } = await loadDemoData();
    return getDemoVillageStats(villageId, days, { isSuperAdmin });
  }

  const { data, error } = await supabase.rpc('get_village_stats', {
    p_village: villageId || null,
    p_days: Number(days) || 7,
  });

  if (error) {
    throw new Error(error.message || 'Gagal memuat statistik checkout.');
  }

  return data;
}

// -------------------------------------------------------------
// S14: CRUD TRANSAKSI / ORDERS API
// -------------------------------------------------------------

export async function getAdminOrders(
  {
    villageId = null,
    status = 'all',
    channel = 'all',
    search = '',
    page = 1,
    pageSize = 10,
    isSuperAdmin = false,
  } = {},
  options = {}
) {
  const isDemo = resolveOptionsDemo(options);
  const safePage = Math.max(1, Number(page) || 1);
  const safePageSize = Math.max(1, Math.min(100, Number(pageSize) || 10));

  if (isDemo) {
    const { getDemoOrders } = await loadDemoData();
    const all = getDemoOrders({
      villageId,
      status,
      channel,
      search,
      isSuperAdmin,
    });
    const total = all.length;
    const totalPages = Math.max(1, Math.ceil(total / safePageSize));
    const start = (safePage - 1) * safePageSize;
    const paginated = all.slice(start, start + safePageSize);

    return {
      orders: paginated,
      total,
      page: safePage,
      totalPages,
    };
  }

  let query = supabase
    .from('orders')
    .select('*, villages(id, name, business_name)', { count: 'exact' });

  if (!isSuperAdmin && villageId) {
    query = query.eq('village_id', villageId);
  } else if (villageId) {
    query = query.eq('village_id', villageId);
  }

  if (status && status !== 'all') {
    query = query.eq('status', status);
  }

  if (channel && channel !== 'all') {
    query = query.eq('channel', channel);
  }

  if (search && String(search).trim()) {
    const term = `%${String(search).trim()}%`;
    query = query.or(`customer_name.ilike.${term},order_number.ilike.${term},customer_phone.ilike.${term},customer_nik.ilike.${term},customer_kk.ilike.${term}`);
  }

  const start = (safePage - 1) * safePageSize;
  const end = start + safePageSize - 1;

  query = query.order('created_at', { ascending: false }).range(start, end);

  const { data, count, error } = await query;
  if (error) {
    throw new Error(error.message || 'Gagal memuat daftar transaksi.');
  }

  let total = count || 0;
  let finalOrders = data || [];

  // Sinkronisasi otomatis data transaksi terdahulu dari order_logs jika tabel orders masih kosong
  if (total === 0 && !search && status === 'all' && (!channel || channel === 'all')) {
    try {
      let logQuery = supabase.from('order_logs').select('*');
      if (!isSuperAdmin && villageId) {
        logQuery = logQuery.eq('village_id', villageId);
      }
      const { data: oldLogs } = await logQuery;
      if (oldLogs && oldLogs.length > 0) {
        const backfillRows = oldLogs.map((ol) => ({
          id: ol.id,
          order_number: `ORD-${(ol.created_at || new Date().toISOString()).slice(0, 10).replace(/-/g, '')}-${String(ol.id).slice(-4).toUpperCase()}`,
          village_id: ol.village_id,
          customer_name: 'Pelanggan WA',
          customer_phone: null,
          customer_address: ol.delivery_method === 'Diantar' ? 'Alamat via WhatsApp' : null,
          delivery_method: ol.delivery_method || 'Diantar',
          payment_method: ol.payment_method || 'COD',
          items: ol.items || [],
          items_count: ol.items_count || 1,
          total: ol.total || 0,
          note: 'Riwayat checkout WhatsApp',
          status: 'pending',
          created_at: ol.created_at,
          updated_at: ol.created_at,
        }));

        await supabase.from('orders').upsert(backfillRows, { onConflict: 'id', ignoreDuplicates: true });

        const recheck = await query;
        if (recheck.data && recheck.data.length > 0) {
          finalOrders = recheck.data;
          total = recheck.count || recheck.data.length;
        }
      }
    } catch {
      // Abaikan jika order_logs tidak dapat diakses atau gagal sinkronisasi otomatis
    }
  }

  const totalPages = Math.max(1, Math.ceil(total / safePageSize));

  return {
    orders: finalOrders,
    total,
    page: safePage,
    totalPages,
  };
}

export async function getAdminOrderById(orderId, options = {}) {
  const isDemo = resolveOptionsDemo(options);
  const isSuperAdmin = Boolean(options.isSuperAdmin);
  const villageId = options.villageId || null;

  if (!orderId) return null;

  if (isDemo) {
    const { getDemoOrderById } = await loadDemoData();
    return getDemoOrderById(orderId, { isSuperAdmin, villageId });
  }

  let query = supabase
    .from('orders')
    .select('*, villages(id, name, business_name)')
    .eq('id', orderId);

  if (!isSuperAdmin && villageId) {
    query = query.eq('village_id', villageId);
  }

  const { data, error } = await query.single();
  if (error || !data) return null;

  return {
    ...data,
    village_name: data.villages?.business_name || data.villages?.name || '',
  };
}

export async function updateAdminOrderStatus(
  orderId,
  status,
  options = {}
) {
  const isDemo = resolveOptionsDemo(options);
  const { effectiveSuperAdmin: isSuperAdmin } = await resolveCategoryActor({
    actorUserId: options.actorUserId,
    isSuperAdmin: Boolean(options.isSuperAdmin),
    useDemo: isDemo,
  });
  const villageId = options.villageId || null;

  if (!orderId) {
    throw new Error('ID transaksi wajib diisi.');
  }

  if (isDemo) {
    const { transitionDemoOrderStatus } = await loadDemoData();
    const updated = transitionDemoOrderStatus(orderId, status, {
      isSuperAdmin,
      villageId,
      actorUserId: options.actorUserId,
    });
    invalidateCache();
    return updated;
  }

  const { data, error } = await supabase.rpc('transition_order_status', {
    p_order_id: orderId,
    p_next_status: status,
  });

  if (error) {
    throw new Error(error.message || 'Gagal memperbarui status transaksi.');
  }

  invalidateCache();
  return Array.isArray(data) ? data[0] : data;
}

export const transitionOrderStatus = updateAdminOrderStatus;

export async function updateAdminOrder(
  orderId,
  patch = {},
  options = {}
) {
  const isDemo = resolveOptionsDemo(options);
  const { effectiveSuperAdmin: isSuperAdmin } = await resolveCategoryActor({
    actorUserId: options.actorUserId,
    isSuperAdmin: Boolean(options.isSuperAdmin),
    useDemo: isDemo,
  });
  const villageId = options.villageId || null;

  if (!orderId) {
    throw new Error('ID transaksi wajib diisi.');
  }

  const safePatch = { ...patch };
  if (safePatch.customer_name !== undefined) {
    safePatch.customer_name = String(safePatch.customer_name || '').trim() || 'Pelanggan Umum';
  }
  if (safePatch.created_at !== undefined) {
    if (safePatch.created_at === null || safePatch.created_at === '') {
      delete safePatch.created_at;
    } else {
      const parsedDate =
        safePatch.created_at instanceof Date
          ? safePatch.created_at
          : new Date(safePatch.created_at);
      if (Number.isNaN(parsedDate.getTime())) {
        throw new Error('Tanggal pembelian tidak valid.');
      }
      safePatch.created_at = parsedDate.toISOString();
    }
  }

  if (isDemo) {
    const { updateDemoOrder } = await loadDemoData();
    const updated = updateDemoOrder(orderId, safePatch, {
      isSuperAdmin,
      villageId,
    });
    invalidateCache();
    return updated;
  }

  const { data, error } = await supabase
    .from('orders')
    .update(safePatch)
    .eq('id', orderId)
    .select()
    .single();

  if (error) {
    throw new Error(error.message || 'Gagal memperbarui transaksi.');
  }

  invalidateCache();
  return data;
}

export async function deleteAdminOrder(
  orderId,
  options = {}
) {
  const isDemo = resolveOptionsDemo(options);
  const { effectiveSuperAdmin: isSuperAdmin } = await resolveCategoryActor({
    actorUserId: options.actorUserId,
    isSuperAdmin: Boolean(options.isSuperAdmin),
    useDemo: isDemo,
  });
  const villageId = options.villageId || null;

  if (!orderId) {
    throw new Error('ID transaksi wajib diisi.');
  }

  if (isDemo) {
    const { deleteDemoOrder } = await loadDemoData();
    const res = deleteDemoOrder(orderId, {
      isSuperAdmin,
      villageId,
    });
    invalidateCache();
    return res;
  }

  const { error } = await supabase
    .from('orders')
    .delete()
    .eq('id', orderId);

  if (error) {
    throw new Error(error.message || 'Gagal menghapus transaksi.');
  }

  invalidateCache();
  return { success: true };
}

export async function checkAdminPurchaseLimit(
  {
    villageId,
    nik = '',
    kkNumber = '',
    items = [],
    excludeOrderId = null,
    allowOverrideKk = false,
    referenceDate = '',
    purchaseDate = '',
    now,
  } = {},
  options = {}
) {
  const isDemo = resolveOptionsDemo(options);
  const vid = String(villageId ?? options.villageId ?? '').trim();
  if (!vid) {
    throw new Error('KDKMP belum dipilih.');
  }

  const cleanNik = sanitizeDigitId(nik, 16);
  const cleanKk = sanitizeDigitId(kkNumber, 16);
  const rawRefDate = String(referenceDate || purchaseDate || '').trim();
  const validRefDate = /^\d{4}-\d{2}-\d{2}$/.test(rawRefDate) ? rawRefDate : '';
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
    await assertDemoVillageAccess(vid, options.actorUserId);
    const { checkDemoAdminPurchaseLimit } = await loadDemoData();
    return checkDemoAdminPurchaseLimit({
      villageId: vid,
      nik: cleanNik,
      kkNumber: cleanKk,
      items: safeItems,
      excludeOrderId,
      allowOverrideKk: Boolean(allowOverrideKk),
      now: validRefDate ? `${validRefDate}T12:00:00+07:00` : (now || new Date()),
    });
  }

  const { data, error } = await supabase.rpc('check_admin_purchase_limit', {
    p_village_id: vid,
    p_nik: cleanNik || null,
    p_kk_number: cleanKk || null,
    p_items: safeItems,
    p_exclude_order_id: excludeOrderId || null,
    p_allow_override_kk: Boolean(allowOverrideKk),
    ...(validRefDate ? { p_reference_date: validRefDate } : {}),
  });

  if (error) {
    throw new Error(error.message || 'Gagal memeriksa batas pembelian pembeli.');
  }

  return data;
}

export async function saveAdminOrderWithLimits(
  payload = {},
  options = {}
) {
  const isDemo = resolveOptionsDemo(options);
  const { effectiveSuperAdmin: isSuperAdmin } = await resolveCategoryActor({
    actorUserId: options.actorUserId,
    isSuperAdmin: Boolean(options.isSuperAdmin),
    useDemo: isDemo,
  });

  if (isSuperAdmin) {
    throw new Error('Akses ditolak. Super Admin hanya memiliki akses baca untuk transaksi.');
  }

  const vid = String(payload.villageId ?? payload.village_id ?? options.villageId ?? '').trim();
  if (!vid) {
    throw new Error('Koperasi desa tidak ditemukan.');
  }

  const orderId = payload.orderId || payload.id || null;
  const rawName = String(payload.customerName ?? payload.customer_name ?? '').trim();
  const deliveryMethod =
    String(payload.deliveryMethod ?? payload.delivery_method ?? '').trim() ||
    'Ambil di Koperasi';

  const rawCreatedAt = payload.createdAt ?? payload.created_at ?? null;
  let cleanCreatedAt = null;
  if (rawCreatedAt !== null && rawCreatedAt !== undefined && rawCreatedAt !== '') {
    const parsedCreatedAt = rawCreatedAt instanceof Date ? rawCreatedAt : new Date(rawCreatedAt);
    if (Number.isNaN(parsedCreatedAt.getTime())) {
      throw new Error('Tanggal pembelian tidak valid.');
    }
    cleanCreatedAt = parsedCreatedAt.toISOString();
  }

  const rawNik = String(payload.customerNik ?? payload.customer_nik ?? '').trim();
  const rawKk = String(payload.customerKk ?? payload.customer_kk ?? '').trim();
  const cleanNik = sanitizeDigitId(rawNik, 16);
  const cleanKk = sanitizeDigitId(rawKk, 16);
  if (rawNik && !isValidNik(cleanNik)) {
    throw new Error('NIK harus 16 digit angka.');
  }
  if (rawKk && !isValidKk(cleanKk)) {
    throw new Error('No. KK harus 16 digit angka.');
  }

  const safeItems = Array.isArray(payload.items)
    ? payload.items.map((it) => {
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

  const totalQty = safeItems.reduce((sum, it) => sum + it.qty, 0);
  const safeCount = Math.max(
    1,
    Math.round(Number(payload.itemsCount ?? payload.items_count) || totalQty || 1)
  );
  const safeTotal =
    payload.total !== undefined
      ? Math.max(0, Math.round(Number(payload.total) || 0))
      : safeItems.reduce((sum, it) => sum + it.qty * it.price, 0);

  if (isDemo) {
    await assertDemoVillageAccess(vid, options.actorUserId);
    const { saveDemoAdminOrderWithLimits } = await loadDemoData();
    const saved = saveDemoAdminOrderWithLimits(
      {
        ...payload,
        villageId: vid,
        orderId,
        customerName: rawName,
        deliveryMethod,
        customerNik: cleanNik,
        customerKk: cleanKk,
        items: safeItems,
        itemsCount: safeCount,
        total: safeTotal,
        ...(cleanCreatedAt ? { createdAt: cleanCreatedAt } : {}),
      },
      { isSuperAdmin: false, villageId: vid }
    );
    invalidateCache();
    return saved;
  }

  const { data, error } = await supabase.rpc('save_admin_order_with_limits', {
    p_village_id: vid,
    p_order_id: orderId,
    p_customer_name: rawName,
    p_customer_phone: String(payload.customerPhone ?? payload.customer_phone ?? '').trim() || null,
    p_customer_address: String(payload.customerAddress ?? payload.customer_address ?? '').trim() || null,
    p_delivery_method: deliveryMethod,
    p_payment_method: String(payload.paymentMethod ?? payload.payment_method ?? 'COD').trim(),
    p_items: safeItems,
    p_items_count: safeCount,
    p_total: safeTotal,
    p_note: String(payload.note ?? '').trim() || null,
    p_customer_nik: cleanNik || null,
    p_customer_kk: cleanKk || null,
    p_allow_override_kk: Boolean(payload.allowOverrideKk ?? payload.allow_override_kk),
    ...(cleanCreatedAt ? { p_created_at: cleanCreatedAt } : {}),
  });

  if (error) {
    throw new Error(error.message || 'Gagal menyimpan transaksi.');
  }

  invalidateCache();
  return Array.isArray(data) ? data[0] : data;
}

// -------------------------------------------------------------
// F2-05: SUPPLIERS & PURCHASE ORDERS (PO)
// -------------------------------------------------------------

export const PO_STATUSES = ['draft', 'ordered', 'partial', 'received', 'cancelled'];

function resolveIsPoAgrinas(source, fallback = false) {
  if (!source || typeof source !== 'object') return Boolean(fallback);
  if (source.is_po_agrinas !== undefined) return Boolean(source.is_po_agrinas);
  if (source.isPOAgrinas !== undefined) return Boolean(source.isPOAgrinas);
  return Boolean(fallback);
}

const PO_LIVE_SELECT = `
  *,
  villages(id, name, business_name),
  supplier:suppliers(id, village_id, name, phone, address, payment_term_days, is_po_agrinas, is_active),
  items:purchase_order_items(
    id, po_id, product_id, unit, conversion_factor, qty_ordered, qty_received, qty_returned, unit_cost, subtotal,
    product:products(id, name, unit, pack_unit, pack_qty, barcode, stock_qty, cost_price)
  )
`;

function normalizePurchaseOrderRow(row) {
  if (!row) return null;
  const villageObj = row.villages || null;
  const items = Array.isArray(row.items)
    ? row.items.map((it) => {
        const prod = it.product || null;
        const baseUnit = prod?.unit || it.product_unit || 'pcs';
        const factor = Math.max(
          1,
          Math.round(Number(it.conversion_factor ?? 1) || 1)
        );
        const qtyOrdered = Number(it.qty_ordered ?? 0);
        return {
          id: it.id,
          po_id: it.po_id || row.id,
          product_id: it.product_id,
          product_name: prod?.name || it.product_name || 'Produk',
          product_unit: baseUnit,
          product_pack_unit: prod?.pack_unit ?? it.product_pack_unit ?? null,
          product_pack_qty:
            prod?.pack_qty !== null && prod?.pack_qty !== undefined
              ? Number(prod.pack_qty)
              : it.product_pack_qty !== null && it.product_pack_qty !== undefined
                ? Number(it.product_pack_qty)
                : null,
          unit: String(it.unit || '').trim() || baseUnit,
          conversion_factor: factor,
          base_qty: Number(it.base_qty ?? qtyOrdered * factor),
          product_barcode: prod?.barcode ?? it.product_barcode ?? null,
          current_stock_qty: Number(prod?.stock_qty ?? it.current_stock_qty ?? 0),
          current_cost_price: Number(prod?.cost_price ?? it.current_cost_price ?? 0),
          qty_ordered: qtyOrdered,
          qty_received: Number(it.qty_received ?? 0),
          qty_returned: Number(it.qty_returned ?? 0),
          unit_cost: Number(it.unit_cost ?? 0),
          subtotal: Number(it.subtotal ?? 0),
        };
      })
    : [];

  return {
    id: row.id,
    po_number: row.po_number,
    village_id: row.village_id,
    kdkmp_name:
      row.kdkmp_name ??
      villageObj?.business_name ??
      (villageObj?.name ? `KDKMP Desa ${villageObj.name}` : 'KDKMP'),
    supplier_id: row.supplier_id ?? null,
    supplier: row.supplier
      ? {
          id: row.supplier.id,
          village_id: row.supplier.village_id ?? row.village_id,
          name: row.supplier.name,
          phone: row.supplier.phone ?? null,
          address: row.supplier.address ?? null,
          payment_term_days: Number(row.supplier.payment_term_days ?? 0),
          is_po_agrinas: resolveIsPoAgrinas(row.supplier, false),
          is_active: row.supplier.is_active !== false,
        }
      : null,
    purchase_date: row.purchase_date || getJakartaTodayDateString(),
    status: row.status || 'draft',
    payment_status: row.payment_status || 'unpaid',
    due_date: row.due_date ?? null,
    total_amount: Number(row.total_amount ?? 0),
    paid_amount: Number(row.paid_amount ?? 0),
    note: row.note ?? null,
    created_by: row.created_by ?? null,
    ordered_at: row.ordered_at ?? null,
    received_at: row.received_at ?? null,
    created_at: row.created_at,
    updated_at: row.updated_at,
    items: items.sort((a, b) => (a.product_name || '').localeCompare(b.product_name || '', 'id')),
  };
}

export async function getAdminSuppliers(
  { villageId = null, isSuperAdmin = false, activeOnly = false } = {},
  options = {}
) {
  const isDemo = resolveOptionsDemo(options);
  const { effectiveSuperAdmin } = await resolveCategoryActor({
    actorUserId: options.actorUserId,
    isSuperAdmin: Boolean(isSuperAdmin),
    useDemo: isDemo,
  });

  if (isDemo) {
    const { listDemoSuppliers } = await loadDemoData();
    return listDemoSuppliers({
      villageId,
      isSuperAdmin: effectiveSuperAdmin,
      activeOnly,
    });
  }

  let query = supabase
    .from('suppliers')
    .select(
      'id, village_id, name, phone, address, payment_term_days, note, is_po_agrinas, is_active, created_at, updated_at'
    )
    .order('name', { ascending: true });

  if (!effectiveSuperAdmin && villageId) {
    query = query.eq('village_id', villageId);
  } else if (villageId && villageId !== 'all') {
    query = query.eq('village_id', villageId);
  }
  if (activeOnly) {
    query = query.eq('is_active', true);
  }

  const { data, error } = await query;
  if (error) {
    throw new Error(error.message || 'Gagal memuat daftar supplier.');
  }
  return (data || []).map((row) => ({
    ...row,
    is_po_agrinas: resolveIsPoAgrinas(row, false),
  }));
}

export async function createAdminSupplier(villageId, payload = {}, options = {}) {
  const isDemo = resolveOptionsDemo(options);
  const { effectiveSuperAdmin } = await resolveCategoryActor({
    actorUserId: options.actorUserId,
    isSuperAdmin: Boolean(options.isSuperAdmin),
    useDemo: isDemo,
  });

  if (effectiveSuperAdmin) {
    throw new Error('Akses ditolak. Super Admin hanya memiliki akses baca.');
  }
  if (!villageId) {
    throw new Error('KDKMP belum dipilih.');
  }

  const cleanName = String(payload.name || '').trim();
  if (!cleanName) {
    throw new Error('Nama supplier wajib diisi.');
  }
  const cleanPhone = String(payload.phone || '').trim();
  if (cleanPhone && !isValidPhone(cleanPhone)) {
    throw new Error('Format nomor WhatsApp supplier tidak valid (contoh: 08123456789).');
  }
  const cleanTerm = Math.max(0, Math.round(Number(payload.payment_term_days ?? 0) || 0));

  const isPoAgrinas = resolveIsPoAgrinas(payload, false);

  if (isDemo) {
    if (options.actorUserId) {
      await assertDemoVillageAccess(villageId, options.actorUserId);
    }
    const { createDemoSupplier } = await loadDemoData();
    const created = createDemoSupplier(villageId, {
      ...payload,
      name: cleanName,
      phone: cleanPhone || null,
      payment_term_days: cleanTerm,
      is_po_agrinas: isPoAgrinas,
    }, { isSuperAdmin: effectiveSuperAdmin });
    invalidateCache();
    return created;
  }

  const { data, error } = await supabase
    .from('suppliers')
    .insert({
      village_id: villageId,
      name: cleanName,
      phone: cleanPhone || null,
      address: String(payload.address || '').trim() || null,
      payment_term_days: cleanTerm,
      note: String(payload.note || '').trim() || null,
      is_po_agrinas: isPoAgrinas,
      is_active: payload.is_active !== false,
    })
    .select()
    .single();

  if (error) {
    throw new Error(error.message || 'Gagal menambahkan supplier.');
  }

  invalidateCache();
  return data;
}

export async function updateAdminSupplier(supplierId, patch = {}, options = {}) {
  const isDemo = resolveOptionsDemo(options);
  const { effectiveSuperAdmin } = await resolveCategoryActor({
    actorUserId: options.actorUserId,
    isSuperAdmin: Boolean(options.isSuperAdmin),
    useDemo: isDemo,
  });

  if (effectiveSuperAdmin) {
    throw new Error('Akses ditolak. Super Admin hanya memiliki akses baca.');
  }
  if (!supplierId) {
    throw new Error('ID supplier wajib diisi.');
  }

  if (patch.phone !== undefined) {
    const cleanPhone = String(patch.phone || '').trim();
    if (cleanPhone && !isValidPhone(cleanPhone)) {
      throw new Error('Format nomor WhatsApp supplier tidak valid (contoh: 08123456789).');
    }
  }

  if (isDemo) {
    const { updateDemoSupplier } = await loadDemoData();
    const updated = updateDemoSupplier(supplierId, patch, {
      isSuperAdmin: effectiveSuperAdmin,
      villageId: options.villageId || null,
    });
    invalidateCache();
    return updated;
  }

  const dbPatch = {};
  if (patch.name !== undefined) {
    const cleanName = String(patch.name || '').trim();
    if (!cleanName) throw new Error('Nama supplier wajib diisi.');
    dbPatch.name = cleanName;
  }
  if (patch.phone !== undefined) dbPatch.phone = String(patch.phone || '').trim() || null;
  if (patch.address !== undefined) dbPatch.address = String(patch.address || '').trim() || null;
  if (patch.payment_term_days !== undefined) {
    dbPatch.payment_term_days = Math.max(0, Math.round(Number(patch.payment_term_days ?? 0) || 0));
  }
  if (patch.note !== undefined) dbPatch.note = String(patch.note || '').trim() || null;
  if (patch.is_po_agrinas !== undefined || patch.isPOAgrinas !== undefined) {
    dbPatch.is_po_agrinas = resolveIsPoAgrinas(patch, false);
  }
  if (patch.is_active !== undefined) dbPatch.is_active = Boolean(patch.is_active);

  const { data, error } = await supabase
    .from('suppliers')
    .update(dbPatch)
    .eq('id', supplierId)
    .select()
    .single();

  if (error) {
    throw new Error(error.message || 'Gagal memperbarui supplier.');
  }

  invalidateCache();
  return data;
}

export async function deleteAdminSupplier(supplierId, options = {}) {
  const isDemo = resolveOptionsDemo(options);
  const { effectiveSuperAdmin } = await resolveCategoryActor({
    actorUserId: options.actorUserId,
    isSuperAdmin: Boolean(options.isSuperAdmin),
    useDemo: isDemo,
  });

  if (effectiveSuperAdmin) {
    throw new Error('Akses ditolak. Super Admin hanya memiliki akses baca.');
  }
  if (!supplierId) {
    throw new Error('ID supplier wajib diisi.');
  }

  if (isDemo) {
    const { deleteDemoSupplier } = await loadDemoData();
    const res = deleteDemoSupplier(supplierId, {
      isSuperAdmin: effectiveSuperAdmin,
      villageId: options.villageId || null,
    });
    invalidateCache();
    return res;
  }

  const { error } = await supabase
    .from('suppliers')
    .delete()
    .eq('id', supplierId);

  if (error) {
    throw new Error(error.message || 'Gagal menghapus supplier.');
  }

  invalidateCache();
  return { success: true };
}

export async function getAdminPurchaseOrders(
  {
    villageId = null,
    status = 'all',
    supplierId = 'all',
    search = '',
    page = 1,
    pageSize = 20,
    isSuperAdmin = false,
  } = {},
  options = {}
) {
  const isDemo = resolveOptionsDemo(options);
  const safePage = Math.max(1, Number(page) || 1);
  const safePageSize = Math.max(1, Math.min(100, Number(pageSize) || 20));
  const { effectiveSuperAdmin } = await resolveCategoryActor({
    actorUserId: options.actorUserId,
    isSuperAdmin: Boolean(isSuperAdmin),
    useDemo: isDemo,
  });

  if (isDemo) {
    const { listDemoPurchaseOrders } = await loadDemoData();
    const all = listDemoPurchaseOrders({
      villageId,
      isSuperAdmin: effectiveSuperAdmin,
      status,
      supplierId,
      search,
    });
    const total = all.length;
    const totalPages = Math.max(1, Math.ceil(total / safePageSize));
    const start = (safePage - 1) * safePageSize;
    return {
      purchaseOrders: all.slice(start, start + safePageSize),
      total,
      page: safePage,
      totalPages,
    };
  }

  let query = supabase
    .from('purchase_orders')
    .select(PO_LIVE_SELECT, { count: 'exact' });

  if (!effectiveSuperAdmin && villageId) {
    query = query.eq('village_id', villageId);
  } else if (villageId && villageId !== 'all') {
    query = query.eq('village_id', villageId);
  }

  if (status && status !== 'all') {
    if (status === 'pending_pos') {
      query = query.in('status', ['draft', 'ordered', 'partial']);
    } else {
      query = query.eq('status', status);
    }
  }

  if (supplierId && supplierId !== 'all') {
    if (supplierId === 'none') {
      query = query.is('supplier_id', null);
    } else {
      query = query.eq('supplier_id', supplierId);
    }
  }

  if (search && String(search).trim()) {
    const term = `%${String(search).trim()}%`;
    query = query.or(`po_number.ilike.${term},note.ilike.${term}`);
  }

  const start = (safePage - 1) * safePageSize;
  const end = start + safePageSize - 1;
  query = query
    .order('purchase_date', { ascending: false })
    .order('created_at', { ascending: false })
    .range(start, end);

  const { data, count, error } = await query;
  if (error) {
    throw new Error(error.message || 'Gagal memuat daftar Purchase Order.');
  }

  const total = count || 0;
  return {
    purchaseOrders: (data || []).map(normalizePurchaseOrderRow),
    total,
    page: safePage,
    totalPages: Math.max(1, Math.ceil(total / safePageSize)),
  };
}

export async function getAdminPurchaseOrderById(poId, options = {}) {
  const isDemo = resolveOptionsDemo(options);
  const { effectiveSuperAdmin } = await resolveCategoryActor({
    actorUserId: options.actorUserId,
    isSuperAdmin: Boolean(options.isSuperAdmin),
    useDemo: isDemo,
  });

  if (!poId) return null;

  if (isDemo) {
    const { getDemoPurchaseOrderById } = await loadDemoData();
    return getDemoPurchaseOrderById(poId, {
      isSuperAdmin: effectiveSuperAdmin,
      villageId: options.villageId || null,
    });
  }

  let query = supabase
    .from('purchase_orders')
    .select(PO_LIVE_SELECT)
    .eq('id', poId);

  if (!effectiveSuperAdmin && options.villageId) {
    query = query.eq('village_id', options.villageId);
  }

  const { data, error } = await query.maybeSingle();
  if (error) {
    throw new Error(error.message || 'Gagal memuat detail Purchase Order.');
  }
  return data ? normalizePurchaseOrderRow(data) : null;
}

export async function createAdminPurchaseOrder(villageId, payload = {}, options = {}) {
  const isDemo = resolveOptionsDemo(options);
  const { effectiveSuperAdmin, resolvedUserId } = await resolveCategoryActor({
    actorUserId: options.actorUserId,
    isSuperAdmin: Boolean(options.isSuperAdmin),
    useDemo: isDemo,
  });

  if (effectiveSuperAdmin) {
    throw new Error('Akses ditolak. Super Admin hanya memiliki akses baca.');
  }
  if (!villageId) {
    throw new Error('KDKMP belum dipilih.');
  }

  if (isDemo) {
    const { createDemoPurchaseOrder } = await loadDemoData();
    const created = createDemoPurchaseOrder(villageId, payload, {
      isSuperAdmin: effectiveSuperAdmin,
      actorUserId: resolvedUserId || options.actorUserId || null,
    });
    invalidateCache();
    return created;
  }

  const rawItems = Array.isArray(payload.items) ? payload.items : [];
  if (rawItems.length === 0) {
    throw new Error('Daftar produk PO tidak boleh kosong.');
  }

  const normalizedItems = rawItems.map((it) => {
    const qty = Math.round(Number(it.qty_ordered ?? it.qty ?? 0));
    const unitCost = Math.round(Number(it.unit_cost ?? 0));
    if (!it.product_id || !Number.isFinite(qty) || qty <= 0 || !Number.isFinite(unitCost) || unitCost < 0) {
      throw new Error('Item PO harus memiliki produk, jumlah > 0, dan harga beli >= 0.');
    }
    return {
      product_id: it.product_id,
      qty_ordered: qty,
      unit_cost: unitCost,
      subtotal: qty * unitCost,
    };
  });

  const totalAmount = normalizedItems.reduce((sum, it) => sum + it.subtotal, 0);
  const purchaseDate = payload.purchase_date || getJakartaTodayDateString();
  const status = payload.status === 'ordered' ? 'ordered' : 'draft';

  const headerPayload = {
    village_id: villageId,
    supplier_id: payload.supplier_id || null,
    purchase_date: purchaseDate,
    due_date: payload.due_date || null,
    status,
    total_amount: totalAmount,
    note: String(payload.note || '').trim() || null,
    ...(status === 'ordered' ? { ordered_at: new Date().toISOString() } : {}),
  };

  if (payload.po_number) {
    headerPayload.po_number = String(payload.po_number).trim();
  }

  const { data: createdHeader, error: headerErr } = await supabase
    .from('purchase_orders')
    .insert(headerPayload)
    .select('id')
    .single();

  if (headerErr) {
    throw new Error(headerErr.message || 'Gagal membuat Purchase Order.');
  }

  const { error: itemsErr } = await supabase
    .from('purchase_order_items')
    .insert(
      normalizedItems.map((it) => ({
        po_id: createdHeader.id,
        ...it,
      }))
    );

  if (itemsErr) {
    await supabase.from('purchase_orders').delete().eq('id', createdHeader.id).catch(() => {});
    throw new Error(itemsErr.message || 'Gagal menyimpan item Purchase Order.');
  }

  invalidateCache();
  return getAdminPurchaseOrderById(createdHeader.id, { ...options, villageId });
}

export async function updateAdminPurchaseOrder(poId, payload = {}, options = {}) {
  const isDemo = resolveOptionsDemo(options);
  const { effectiveSuperAdmin } = await resolveCategoryActor({
    actorUserId: options.actorUserId,
    isSuperAdmin: Boolean(options.isSuperAdmin),
    useDemo: isDemo,
  });

  if (effectiveSuperAdmin) {
    throw new Error('Akses ditolak. Super Admin hanya memiliki akses baca.');
  }
  if (!poId) {
    throw new Error('ID PO wajib diisi.');
  }

  if (isDemo) {
    const { updateDemoPurchaseOrder } = await loadDemoData();
    const updated = updateDemoPurchaseOrder(poId, payload, {
      isSuperAdmin: effectiveSuperAdmin,
      villageId: options.villageId || null,
    });
    invalidateCache();
    return updated;
  }

  const headerPatch = {};
  if (payload.supplier_id !== undefined) headerPatch.supplier_id = payload.supplier_id || null;
  if (payload.purchase_date !== undefined) headerPatch.purchase_date = payload.purchase_date;
  if (payload.due_date !== undefined) headerPatch.due_date = payload.due_date;
  if (payload.note !== undefined) headerPatch.note = String(payload.note || '').trim() || null;
  if (payload.status !== undefined) {
    headerPatch.status = payload.status;
    if (payload.status === 'ordered') {
      headerPatch.ordered_at = new Date().toISOString();
    }
  }

  if (Array.isArray(payload.items)) {
    if (payload.items.length === 0) {
      throw new Error('Daftar produk PO tidak boleh kosong.');
    }
    const normalizedItems = payload.items.map((it) => {
      const qty = Math.round(Number(it.qty_ordered ?? it.qty ?? 0));
      const unitCost = Math.round(Number(it.unit_cost ?? 0));
      const factor = Math.max(1, Math.round(Number(it.conversion_factor ?? 1) || 1));
      const unit = String(it.unit || '').trim();
      if (!it.product_id || !Number.isFinite(qty) || qty <= 0 || !Number.isFinite(unitCost) || unitCost < 0) {
        throw new Error('Item PO harus memiliki produk, jumlah > 0, dan harga beli >= 0.');
      }
      return {
        po_id: poId,
        product_id: it.product_id,
        ...(unit ? { unit } : {}),
        ...(factor > 1 ? { conversion_factor: factor } : {}),
        qty_ordered: qty,
        unit_cost: unitCost,
        subtotal: qty * unitCost,
      };
    });

    headerPatch.total_amount = normalizedItems.reduce((sum, it) => sum + it.subtotal, 0);

    const { error: delErr } = await supabase
      .from('purchase_order_items')
      .delete()
      .eq('po_id', poId);
    if (delErr) {
      throw new Error(delErr.message || 'Gagal memperbarui item PO.');
    }

    const { error: insErr } = await supabase
      .from('purchase_order_items')
      .insert(normalizedItems);
    if (insErr) {
      throw new Error(insErr.message || 'Gagal menyimpan item PO.');
    }
  }

  if (Object.keys(headerPatch).length > 0) {
    const { error: updErr } = await supabase
      .from('purchase_orders')
      .update(headerPatch)
      .eq('id', poId);
    if (updErr) {
      throw new Error(updErr.message || 'Gagal memperbarui Purchase Order.');
    }
  }

  invalidateCache();
  return getAdminPurchaseOrderById(poId, options);
}

export async function cancelAdminPurchaseOrder(poId, options = {}) {
  const isDemo = resolveOptionsDemo(options);
  const { effectiveSuperAdmin } = await resolveCategoryActor({
    actorUserId: options.actorUserId,
    isSuperAdmin: Boolean(options.isSuperAdmin),
    useDemo: isDemo,
  });

  if (effectiveSuperAdmin) {
    throw new Error('Akses ditolak. Super Admin hanya memiliki akses baca.');
  }
  if (!poId) {
    throw new Error('ID PO wajib diisi.');
  }

  if (isDemo) {
    const { cancelDemoPurchaseOrder } = await loadDemoData();
    const cancelled = cancelDemoPurchaseOrder(poId, {
      isSuperAdmin: effectiveSuperAdmin,
      villageId: options.villageId || null,
    });
    invalidateCache();
    return cancelled;
  }

  return updateAdminPurchaseOrder(poId, { status: 'cancelled' }, options);
}

export async function deleteAdminPurchaseOrder(poId, options = {}) {
  const isDemo = resolveOptionsDemo(options);
  const { effectiveSuperAdmin } = await resolveCategoryActor({
    actorUserId: options.actorUserId,
    isSuperAdmin: Boolean(options.isSuperAdmin),
    useDemo: isDemo,
  });

  if (effectiveSuperAdmin) {
    throw new Error('Akses ditolak. Super Admin hanya memiliki akses baca.');
  }
  if (!poId) {
    throw new Error('ID PO wajib diisi.');
  }

  if (isDemo) {
    const { deleteDemoPurchaseOrder } = await loadDemoData();
    const res = deleteDemoPurchaseOrder(poId, {
      isSuperAdmin: effectiveSuperAdmin,
      villageId: options.villageId || null,
    });
    invalidateCache();
    return res;
  }

  const { error } = await supabase
    .from('purchase_orders')
    .delete()
    .eq('id', poId);

  if (error) {
    throw new Error(error.message || 'Gagal menghapus Purchase Order.');
  }

  invalidateCache();
  return { success: true };
}

export async function createPoNote(
  villageId,
  { supplierId = null, purchaseDate = null, items = [], note = null, approve = false } = {},
  options = {}
) {
  const isDemo = resolveOptionsDemo(options);
  const { effectiveSuperAdmin, resolvedUserId } = await resolveCategoryActor({
    actorUserId: options.actorUserId,
    isSuperAdmin: Boolean(options.isSuperAdmin),
    useDemo: isDemo,
  });

  if (effectiveSuperAdmin) {
    throw new Error('Akses ditolak. Super Admin hanya memiliki akses baca.');
  }
  if (!villageId) {
    throw new Error('KDKMP belum dipilih.');
  }

  const rawItems = Array.isArray(items) ? items : [];
  if (rawItems.length === 0) {
    throw new Error('Daftar item Catatan PO tidak boleh kosong.');
  }

  const cleanItems = rawItems.map((it) => {
    const qty = Math.round(Number(it.qty ?? it.qty_ordered ?? 0));
    const factor = Math.max(1, Math.round(Number(it.conversion_factor ?? 1) || 1));
    const unit = String(it.unit || '').trim();
    if (!it.product_id || !Number.isFinite(qty) || qty <= 0) {
      throw new Error('Setiap item wajib memilih produk dari katalog dengan jumlah > 0.');
    }
    return {
      product_id: it.product_id,
      qty,
      ...(unit ? { unit } : {}),
      ...(factor > 1 ? { conversion_factor: factor } : {}),
    };
  });

  if (isDemo) {
    const { createDemoPoNote } = await loadDemoData();
    const created = createDemoPoNote(
      villageId,
      {
        supplierId: supplierId || null,
        purchaseDate: purchaseDate || getJakartaTodayDateString(),
        items: cleanItems,
        note: note ? String(note).trim() : null,
        approve: Boolean(approve),
      },
      {
        isSuperAdmin: effectiveSuperAdmin,
        actorUserId: resolvedUserId || options.actorUserId || null,
      }
    );
    invalidateVillageCatalogCache();
    invalidateCache();
    return created;
  }

  const { data, error } = await supabase.rpc('create_po_note', {
    p_village_id: villageId,
    p_supplier_id: supplierId || null,
    p_purchase_date: purchaseDate || getJakartaTodayDateString(),
    p_items: cleanItems,
    p_note: note ? String(note).trim() : null,
    p_approve: Boolean(approve),
  });

  if (error) {
    throw new Error(error.message || 'Gagal menyimpan Catatan PO.');
  }

  invalidateVillageCatalogCache();
  invalidateCache();
  return normalizePurchaseOrderRow(data);
}

export async function approvePoNote(poId, { note = null } = {}, options = {}) {
  const isDemo = resolveOptionsDemo(options);
  const { effectiveSuperAdmin, resolvedUserId } = await resolveCategoryActor({
    actorUserId: options.actorUserId,
    isSuperAdmin: Boolean(options.isSuperAdmin),
    useDemo: isDemo,
  });

  if (effectiveSuperAdmin) {
    throw new Error('Akses ditolak. Super Admin hanya memiliki akses baca.');
  }
  if (!poId) {
    throw new Error('ID Catatan PO wajib diisi.');
  }

  if (isDemo) {
    const { approveDemoPoNote } = await loadDemoData();
    const approved = approveDemoPoNote(poId, {
      note: note ? String(note).trim() : null,
      isSuperAdmin: effectiveSuperAdmin,
      villageId: options.villageId || null,
      actorUserId: resolvedUserId || options.actorUserId || null,
    });
    invalidateVillageCatalogCache();
    invalidateCache();
    return approved;
  }

  const { data, error } = await supabase.rpc('approve_po_note', {
    p_po_id: poId,
    p_note: note ? String(note).trim() : null,
  });

  if (error) {
    throw new Error(error.message || 'Gagal menyetujui Catatan PO.');
  }

  invalidateVillageCatalogCache();
  invalidateCache();
  return normalizePurchaseOrderRow(data);
}

// -------------------------------------------------------------
// F2-07: LAPORAN OPERASIONAL TERPADU
// -------------------------------------------------------------

const VALID_REPORT_SECTIONS = new Set([
  'sales',
  'inventory',
]);

const VALID_SALES_EXPORT_CHANNELS = new Set([
  'all',
  'catalog_wa',
  'kopdes',
]);

const VALID_INVENTORY_EXPORT_DATASETS = new Set([
  'all_products',
  'low_stock',
  'stock_movements',
  'manual_adjustments',
]);

async function resolveReportRequestContext(
  {
    villageId = null,
    from = null,
    to = null,
    isSuperAdmin = false,
  } = {},
  options = {}
) {
  const isDemo = resolveOptionsDemo(options);
  const rawVillage = villageId ? String(villageId).trim() : '';
  const targetVillage = rawVillage && rawVillage !== 'all' ? rawVillage : null;

  const todayStr = getJakartaTodayDateString(options.now || new Date());
  const resolvedTo = to ? String(to).trim() : todayStr;
  const resolvedFrom = from ? String(from).trim() : shiftIsoDate(resolvedTo, -6);

  if (!/^\d{4}-\d{2}-\d{2}$/.test(resolvedFrom) || !/^\d{4}-\d{2}-\d{2}$/.test(resolvedTo)) {
    throw new Error('Format tanggal laporan harus YYYY-MM-DD.');
  }
  if (resolvedFrom > resolvedTo) {
    throw new Error('Tanggal awal tidak boleh melebihi tanggal akhir.');
  }

  const { effectiveSuperAdmin } = await resolveCategoryActor({
    actorUserId: options.actorUserId,
    isSuperAdmin: Boolean(isSuperAdmin || options.isSuperAdmin),
    useDemo: isDemo,
  });

  if (isDemo) {
    if (targetVillage) {
      await assertDemoVillageAccess(targetVillage, options.actorUserId);
    } else if (!effectiveSuperAdmin) {
      throw createRlsError('Akses ditolak. Rekap seluruh koperasi hanya untuk super admin.');
    }
  }

  return {
    isDemo,
    targetVillage,
    resolvedFrom,
    resolvedTo,
    effectiveSuperAdmin,
  };
}

export async function getOperationalReport(
  {
    villageId = null,
    from = null,
    to = null,
    section = 'sales',
    isSuperAdmin = false,
  } = {},
  options = {}
) {
  const cleanSection = String(section || 'sales').trim().toLowerCase();
  if (!VALID_REPORT_SECTIONS.has(cleanSection)) {
    throw new Error(`Jenis laporan tidak valid: ${section}`);
  }

  const {
    isDemo,
    targetVillage,
    resolvedFrom,
    resolvedTo,
    effectiveSuperAdmin,
  } = await resolveReportRequestContext(
    { villageId, from, to, isSuperAdmin },
    options
  );

  if (isDemo) {
    const { getDemoOperationalReport } = await loadDemoData();
    return getDemoOperationalReport({
      villageId: targetVillage,
      from: resolvedFrom,
      to: resolvedTo,
      section: cleanSection,
      isSuperAdmin: effectiveSuperAdmin,
      now: options.now || new Date(),
    });
  }

  const { data, error } = await supabase.rpc('get_operational_report', {
    p_village: targetVillage,
    p_from: resolvedFrom,
    p_to: resolvedTo,
    p_section: cleanSection,
  });

  if (error) {
    throw new Error(error.message || 'Gagal memuat laporan operasional.');
  }

  return data;
}

/**
 * Ambil daftar transaksi selesai (non-POS) dan peta kategori produk untuk ekspor CSV penjualan.
 */
export async function getSalesExportData(
  {
    villageId = null,
    from = null,
    to = null,
    channel = 'all',
    isSuperAdmin = false,
  } = {},
  options = {}
) {
  const cleanChannel = String(channel || 'all').trim().toLowerCase() || 'all';
  if (!VALID_SALES_EXPORT_CHANNELS.has(cleanChannel)) {
    throw new Error(`Filter sumber transaksi tidak valid: ${channel}`);
  }

  const {
    isDemo,
    targetVillage,
    resolvedFrom,
    resolvedTo,
    effectiveSuperAdmin,
  } = await resolveReportRequestContext(
    { villageId, from, to, isSuperAdmin },
    options
  );

  if (isDemo) {
    const { getDemoSalesExportData } = await loadDemoData();
    return getDemoSalesExportData({
      villageId: targetVillage,
      from: resolvedFrom,
      to: resolvedTo,
      channel: cleanChannel,
      isSuperAdmin: effectiveSuperAdmin,
      now: options.now || new Date(),
    });
  }

  const { data, error } = await supabase.rpc('get_sales_export_data', {
    p_village: targetVillage,
    p_from: resolvedFrom,
    p_to: resolvedTo,
    p_channel: cleanChannel,
  });

  if (error) {
    throw new Error(error.message || 'Gagal memuat data ekspor penjualan.');
  }

  return data;
}

/**
 * Ambil dataset persediaan utuh (tanpa batas preview 100/200) untuk ekspor CSV.
 */
export async function getInventoryExportData(
  {
    villageId = null,
    from = null,
    to = null,
    dataset = 'all_products',
    isSuperAdmin = false,
  } = {},
  options = {}
) {
  const cleanDataset = String(dataset || 'all_products').trim().toLowerCase() || 'all_products';
  if (!VALID_INVENTORY_EXPORT_DATASETS.has(cleanDataset)) {
    throw new Error(`Jenis ekspor persediaan tidak valid: ${dataset}`);
  }

  const {
    isDemo,
    targetVillage,
    resolvedFrom,
    resolvedTo,
    effectiveSuperAdmin,
  } = await resolveReportRequestContext(
    { villageId, from, to, isSuperAdmin },
    options
  );

  if (isDemo) {
    const { getDemoInventoryExportData } = await loadDemoData();
    return getDemoInventoryExportData({
      villageId: targetVillage,
      from: resolvedFrom,
      to: resolvedTo,
      dataset: cleanDataset,
      isSuperAdmin: effectiveSuperAdmin,
      now: options.now || new Date(),
    });
  }

  const { data, error } = await supabase.rpc('get_inventory_export_data', {
    p_village: targetVillage,
    p_from: resolvedFrom,
    p_to: resolvedTo,
    p_dataset: cleanDataset,
  });

  if (error) {
    throw new Error(error.message || 'Gagal memuat data ekspor persediaan.');
  }

  return data;
}

// -------------------------------------------------------------
// DAFTAR PELANGGAN (KTP & KK) PER KDKMP
// -------------------------------------------------------------

function normalizeCustomerRow(row) {
  if (!row) return null;
  return {
    ...row,
    village_name: row.villages?.business_name || row.villages?.name || row.village_name || '',
  };
}

export async function getAdminCustomers(
  {
    villageId = null,
    search = '',
    kkStatus = 'all',
    page = 1,
    pageSize = 20,
    isSuperAdmin = false,
  } = {},
  options = {}
) {
  const isDemo = resolveOptionsDemo(options);
  const safePage = Math.max(1, Number(page) || 1);
  const safePageSize = Math.max(1, Math.min(100, Number(pageSize) || 20));
  const rawVillage = villageId ? String(villageId).trim() : '';
  const targetVillage = rawVillage && rawVillage !== 'all' ? rawVillage : null;

  const { effectiveSuperAdmin } = await resolveCategoryActor({
    actorUserId: options.actorUserId,
    isSuperAdmin: Boolean(isSuperAdmin || options.isSuperAdmin),
    useDemo: isDemo,
  });

  if (isDemo) {
    if (!effectiveSuperAdmin) {
      if (!targetVillage) {
        return { customers: [], total: 0, page: safePage, totalPages: 1 };
      }
      await assertDemoVillageAccess(targetVillage, options.actorUserId);
    }

    const { getDemoAdminCustomers } = await loadDemoData();
    const all = getDemoAdminCustomers({
      villageId: targetVillage,
      search,
      kkStatus,
      isSuperAdmin: effectiveSuperAdmin,
    });
    const total = all.length;
    const totalPages = Math.max(1, Math.ceil(total / safePageSize));
    const start = (safePage - 1) * safePageSize;
    return {
      customers: all.slice(start, start + safePageSize),
      total,
      page: safePage,
      totalPages,
    };
  }

  let query = supabase
    .from('village_customers')
    .select('*, villages(id, name, business_name)', { count: 'exact' });

  if (!effectiveSuperAdmin || targetVillage) {
    if (!targetVillage && !effectiveSuperAdmin) {
      return { customers: [], total: 0, page: safePage, totalPages: 1 };
    }
    if (targetVillage) {
      query = query.eq('village_id', targetVillage);
    }
  }

  if (kkStatus === 'with_kk') {
    query = query.not('kk_number', 'is', null);
  } else if (kkStatus === 'without_kk') {
    query = query.is('kk_number', null);
  }

  if (search && String(search).trim()) {
    const term = `%${String(search).trim()}%`;
    query = query.or(
      `full_name.ilike.${term},nik.ilike.${term},kk_number.ilike.${term},phone.ilike.${term},address.ilike.${term}`
    );
  }

  const start = (safePage - 1) * safePageSize;
  const end = start + safePageSize - 1;
  query = query.order('updated_at', { ascending: false }).range(start, end);

  const { data, count, error } = await query;
  if (error) {
    throw new Error(error.message || 'Gagal memuat daftar pelanggan.');
  }

  const total = count || 0;
  return {
    customers: (data || []).map(normalizeCustomerRow),
    total,
    page: safePage,
    totalPages: Math.max(1, Math.ceil(total / safePageSize)),
  };
}

export async function createAdminCustomer(payload = {}, options = {}) {
  const isDemo = resolveOptionsDemo(options);
  const { effectiveSuperAdmin } = await resolveCategoryActor({
    actorUserId: options.actorUserId,
    isSuperAdmin: Boolean(options.isSuperAdmin),
    useDemo: isDemo,
  });

  if (effectiveSuperAdmin) {
    throw new Error('Akses ditolak. Super Admin hanya memiliki akses baca untuk data pelanggan.');
  }

  const vid = String(payload.villageId ?? payload.village_id ?? options.villageId ?? '').trim();
  if (!vid) {
    throw new Error('KDKMP belum dipilih.');
  }

  const cleanNik = sanitizeDigitId(payload.nik, 16);
  if (!isValidNik(cleanNik)) {
    throw new Error('NIK wajib 16 digit angka.');
  }

  const rawKk = String(payload.kk_number ?? payload.kkNumber ?? '').trim();
  const cleanKk = sanitizeDigitId(rawKk, 16);
  if (rawKk && !isValidKk(cleanKk)) {
    throw new Error('No. KK harus 16 digit angka.');
  }

  const cleanName = String(payload.full_name ?? payload.fullName ?? '').trim();
  if (!cleanName) {
    throw new Error('Nama pelanggan wajib diisi.');
  }

  if (isDemo) {
    await assertDemoVillageAccess(vid, options.actorUserId);
    const { createDemoCustomer } = await loadDemoData();
    const created = createDemoCustomer(
      {
        villageId: vid,
        nik: cleanNik,
        kk_number: cleanKk || null,
        full_name: cleanName,
        phone: payload.phone,
        address: payload.address,
      },
      { isSuperAdmin: false, villageId: vid }
    );
    invalidateCache();
    return created;
  }

  const { data, error } = await supabase
    .from('village_customers')
    .insert({
      village_id: vid,
      nik: cleanNik,
      kk_number: cleanKk || null,
      full_name: cleanName,
      phone: String(payload.phone ?? '').trim() || null,
      address: String(payload.address ?? '').trim() || null,
    })
    .select('*, villages(id, name, business_name)')
    .single();

  if (error) {
    if (error.code === '23505') {
      throw new Error('NIK ini sudah terdaftar di KDKMP ini.');
    }
    throw new Error(error.message || 'Gagal menyimpan data pelanggan.');
  }

  invalidateCache();
  return normalizeCustomerRow(data);
}

export async function updateAdminCustomer(customerId, patch = {}, options = {}) {
  const isDemo = resolveOptionsDemo(options);
  const { effectiveSuperAdmin } = await resolveCategoryActor({
    actorUserId: options.actorUserId,
    isSuperAdmin: Boolean(options.isSuperAdmin),
    useDemo: isDemo,
  });

  if (effectiveSuperAdmin) {
    throw new Error('Akses ditolak. Super Admin hanya memiliki akses baca untuk data pelanggan.');
  }
  if (!customerId) {
    throw new Error('ID pelanggan tidak valid.');
  }

  const vid = options.villageId ? String(options.villageId).trim() : null;

  if (isDemo) {
    if (vid) {
      await assertDemoVillageAccess(vid, options.actorUserId);
    }
    const { updateDemoCustomer } = await loadDemoData();
    const updated = updateDemoCustomer(customerId, patch, {
      isSuperAdmin: false,
      villageId: vid,
    });
    invalidateCache();
    return updated;
  }

  const dbPatch = {};
  if (patch.nik !== undefined) {
    const cleanNik = sanitizeDigitId(patch.nik, 16);
    if (!isValidNik(cleanNik)) {
      throw new Error('NIK wajib 16 digit angka.');
    }
    dbPatch.nik = cleanNik;
  }
  if (patch.kk_number !== undefined || patch.kkNumber !== undefined) {
    const rawKk = String(patch.kk_number ?? patch.kkNumber ?? '').trim();
    const cleanKk = sanitizeDigitId(rawKk, 16);
    if (rawKk && !isValidKk(cleanKk)) {
      throw new Error('No. KK harus 16 digit angka.');
    }
    dbPatch.kk_number = cleanKk || null;
  }
  if (patch.full_name !== undefined || patch.fullName !== undefined) {
    const cleanName = String(patch.full_name ?? patch.fullName ?? '').trim();
    if (!cleanName) {
      throw new Error('Nama pelanggan wajib diisi.');
    }
    dbPatch.full_name = cleanName;
  }
  if (patch.phone !== undefined) {
    dbPatch.phone = String(patch.phone ?? '').trim() || null;
  }
  if (patch.address !== undefined) {
    dbPatch.address = String(patch.address ?? '').trim() || null;
  }

  let query = supabase
    .from('village_customers')
    .update(dbPatch)
    .eq('id', customerId);

  if (vid) {
    query = query.eq('village_id', vid);
  }

  const { data, error } = await query
    .select('*, villages(id, name, business_name)')
    .single();

  if (error) {
    if (error.code === '23505') {
      throw new Error('NIK ini sudah terdaftar di KDKMP ini.');
    }
    throw new Error(error.message || 'Gagal memperbarui data pelanggan.');
  }

  invalidateCache();
  return normalizeCustomerRow(data);
}

export async function deleteAdminCustomer(customerId, options = {}) {
  const isDemo = resolveOptionsDemo(options);
  const { effectiveSuperAdmin } = await resolveCategoryActor({
    actorUserId: options.actorUserId,
    isSuperAdmin: Boolean(options.isSuperAdmin),
    useDemo: isDemo,
  });

  if (effectiveSuperAdmin) {
    throw new Error('Akses ditolak. Super Admin hanya memiliki akses baca untuk data pelanggan.');
  }
  if (!customerId) {
    throw new Error('ID pelanggan tidak valid.');
  }

  const vid = options.villageId ? String(options.villageId).trim() : null;

  if (isDemo) {
    if (vid) {
      await assertDemoVillageAccess(vid, options.actorUserId);
    }
    const { deleteDemoCustomer } = await loadDemoData();
    const res = deleteDemoCustomer(customerId, {
      isSuperAdmin: false,
      villageId: vid,
    });
    invalidateCache();
    return res;
  }

  let query = supabase
    .from('village_customers')
    .delete()
    .eq('id', customerId);

  if (vid) {
    query = query.eq('village_id', vid);
  }

  const { error } = await query;
  if (error) {
    throw new Error(error.message || 'Gagal menghapus data pelanggan.');
  }

  invalidateCache();
  return { success: true };
}

export {
  invalidateCache,
  isDemoActive,
  getSubdistricts,
  getVillageDirectory,
  getVillageCatalog,
  recordOrderLog,
  createOrder,
  checkPublicPurchaseLimit,
  submitPublicOrder,
  invalidateVillageCatalogCache,
  invalidateSubdistrictCache,
  invalidatePublicCache,
  getVillageLiveStatus,
  patchCachedVillage,
  hasVillageLiveChanges,
  mergeVillageLivePatch,
  ORDER_STATUSES,
};

