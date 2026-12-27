import { isReservedSlug } from '../config/reservedSlugs';
import { isValidPhone, normalizePhone } from './whatsapp';
import { SUPER_ADMIN_USER_ID, ORDER_STATUSES } from './demoConstants';
import {
  computeOrderItemBaseQty,
  getJakartaTodayDateString,
  resolveProductSaleUnit,
  shiftIsoDate,
} from './inventory';
import {
  evaluatePurchaseLimits,
  isValidKk,
  isValidNik,
  normalizePurchaseLimitConfig,
  sanitizeDigitId,
} from './purchaseLimit';
import {
  createDefaultOperatingHours,
  getVillageStoreStatus,
  normalizeOperatingHours,
} from './storeHours';
import {
  DEFAULT_PAYMENT_METHODS,
  isDeliveryEnabled,
  normalizePaymentMethods,
} from './villageOptions';

export { SUPER_ADMIN_USER_ID, ORDER_STATUSES };

// Struktur data demo sama persis dengan output view v_village_directory dan RPC get_village_catalog di 0003_api.sql

export const INITIAL_SUBDISTRICTS = [
  { id: '00000000-0000-4000-8000-000035250100', code: '35.25.01', name: 'Dukun', slug: 'dukun', is_active: false, sort_order: 1, created_at: '2026-11-09T00:00:00Z' },
  { id: '00000000-0000-4000-8000-000035250200', code: '35.25.02', name: 'Balongpanggang', slug: 'balongpanggang', is_active: false, sort_order: 2, created_at: '2026-11-09T00:00:00Z' },
  { id: '00000000-0000-4000-8000-000035250300', code: '35.25.03', name: 'Panceng', slug: 'panceng', is_active: false, sort_order: 3, created_at: '2026-11-09T00:00:00Z' },
  { id: '00000000-0000-4000-8000-000035250400', code: '35.25.04', name: 'Benjeng', slug: 'benjeng', is_active: false, sort_order: 4, created_at: '2026-11-09T00:00:00Z' },
  { id: '00000000-0000-4000-8000-000035250500', code: '35.25.05', name: 'Duduksampeyan', slug: 'duduksampeyan', is_active: false, sort_order: 5, created_at: '2026-11-09T00:00:00Z' },
  { id: '00000000-0000-4000-8000-000035250600', code: '35.25.06', name: 'Wringinanom', slug: 'wringinanom', is_active: false, sort_order: 6, created_at: '2026-11-09T00:00:00Z' },
  { id: '00000000-0000-4000-8000-000035250700', code: '35.25.07', name: 'Ujungpangkah', slug: 'ujungpangkah', is_active: false, sort_order: 7, created_at: '2026-11-09T00:00:00Z' },
  { id: '00000000-0000-4000-8000-000035250800', code: '35.25.08', name: 'Kedamean', slug: 'kedamean', is_active: false, sort_order: 8, created_at: '2026-11-09T00:00:00Z' },
  { id: '00000000-0000-4000-8000-000035250900', code: '35.25.09', name: 'Sidayu', slug: 'sidayu', is_active: true, sort_order: 9, created_at: '2026-11-09T00:00:00Z' },
  { id: '00000000-0000-4000-8000-000035251000', code: '35.25.10', name: 'Manyar', slug: 'manyar', is_active: false, sort_order: 10, created_at: '2026-11-09T00:00:00Z' },
  { id: '00000000-0000-4000-8000-000035251100', code: '35.25.11', name: 'Cerme', slug: 'cerme', is_active: false, sort_order: 11, created_at: '2026-11-09T00:00:00Z' },
  { id: '00000000-0000-4000-8000-000035251200', code: '35.25.12', name: 'Bungah', slug: 'bungah', is_active: false, sort_order: 12, created_at: '2026-11-09T00:00:00Z' },
  { id: '00000000-0000-4000-8000-000035251300', code: '35.25.13', name: 'Menganti', slug: 'menganti', is_active: false, sort_order: 13, created_at: '2026-11-09T00:00:00Z' },
  { id: '00000000-0000-4000-8000-000035251400', code: '35.25.14', name: 'Kebomas', slug: 'kebomas', is_active: false, sort_order: 14, created_at: '2026-11-09T00:00:00Z' },
  { id: '00000000-0000-4000-8000-000035251500', code: '35.25.15', name: 'Driyorejo', slug: 'driyorejo', is_active: false, sort_order: 15, created_at: '2026-11-09T00:00:00Z' },
  { id: '00000000-0000-4000-8000-000035251600', code: '35.25.16', name: 'Gresik', slug: 'gresik', is_active: false, sort_order: 16, created_at: '2026-11-09T00:00:00Z' },
  { id: '00000000-0000-4000-8000-000035251700', code: '35.25.17', name: 'Sangkapura', slug: 'sangkapura', is_active: false, sort_order: 17, created_at: '2026-11-09T00:00:00Z' },
  { id: '00000000-0000-4000-8000-000035251800', code: '35.25.18', name: 'Tambak', slug: 'tambak', is_active: false, sort_order: 18, created_at: '2026-11-09T00:00:00Z' },
];

export const SIDAYU_SUBDISTRICT = INITIAL_SUBDISTRICTS[8];
export const BUNGAH_SUBDISTRICT = INITIAL_SUBDISTRICTS[11];

export const INITIAL_DEMO_PRODUCT_UNITS = [
  { id: 'unit-1', name: 'kg', sort_order: 1, created_at: '2026-11-09T00:00:00Z' },
  { id: 'unit-2', name: 'liter', sort_order: 2, created_at: '2026-11-09T00:00:00Z' },
  { id: 'unit-3', name: 'pcs', sort_order: 3, created_at: '2026-11-09T00:00:00Z' },
  { id: 'unit-4', name: 'karung', sort_order: 4, created_at: '2026-11-09T00:00:00Z' },
  { id: 'unit-5', name: 'botol', sort_order: 5, created_at: '2026-11-09T00:00:00Z' },
  { id: 'unit-6', name: 'ikat', sort_order: 6, created_at: '2026-11-09T00:00:00Z' },
  { id: 'unit-7', name: 'pack', sort_order: 7, created_at: '2026-11-09T00:00:00Z' },
  { id: 'unit-8', name: 'dus', sort_order: 8, created_at: '2026-11-09T00:00:00Z' },
  { id: 'unit-9', name: 'gram', sort_order: 9, created_at: '2026-11-09T00:00:00Z' },
  { id: 'unit-10', name: 'lusin', sort_order: 10, created_at: '2026-11-09T00:00:00Z' },
  { id: 'unit-11', name: 'karton', sort_order: 11, created_at: '2026-11-09T00:00:00Z' },
  { id: 'unit-12', name: 'ctn', sort_order: 12, created_at: '2026-11-09T00:00:00Z' },
];

const GOLOKAN_VILLAGE_ID = '00000000-0000-4000-8000-352509200800';
const SUKOREJO_VILLAGE_ID = '00000000-0000-4000-8000-352509200100';
const BUNGAH_SUKOREJO_VILLAGE_ID = '00000000-0000-4000-8000-352512201600';

const GOLOKAN_CATEGORIES = [
  {
    id: '00000000-0000-4000-8001-352509200801',
    village_id: GOLOKAN_VILLAGE_ID,
    name: 'Beras & Pangan Pokok',
    sort_order: 1,
  },
  {
    id: '00000000-0000-4000-8001-352509200802',
    village_id: GOLOKAN_VILLAGE_ID,
    name: 'Minyak & Gula',
    sort_order: 2,
  },
  {
    id: '00000000-0000-4000-8001-352509200803',
    village_id: GOLOKAN_VILLAGE_ID,
    name: 'Bumbu & Dapur',
    sort_order: 3,
  },
  {
    id: '00000000-0000-4000-8001-352509200804',
    village_id: GOLOKAN_VILLAGE_ID,
    name: 'Minuman & Harian',
    sort_order: 4,
  },
];

const SUKOREJO_CATEGORIES = [
  {
    id: '00000000-0000-4000-8001-352509200101',
    village_id: SUKOREJO_VILLAGE_ID,
    name: 'Beras & Pangan Pokok',
    sort_order: 1,
  },
  {
    id: '00000000-0000-4000-8001-352509200102',
    village_id: SUKOREJO_VILLAGE_ID,
    name: 'Minyak & Gula',
    sort_order: 2,
  },
  {
    id: '00000000-0000-4000-8001-352509200103',
    village_id: SUKOREJO_VILLAGE_ID,
    name: 'Bumbu & Dapur',
    sort_order: 3,
  },
  {
    id: '00000000-0000-4000-8001-352509200104',
    village_id: SUKOREJO_VILLAGE_ID,
    name: 'Minuman & Harian',
    sort_order: 4,
  },
];

const GOLOKAN_PRODUCTS = [
  {
    id: '00000000-0000-4000-8002-352509200801',
    village_id: GOLOKAN_VILLAGE_ID,
    category_id: GOLOKAN_CATEGORIES[0].id,
    category_name: 'Beras & Pangan Pokok',
    name: 'Beras Pandan Wangi 5kg',
    barcode: '899100100001',
    description: 'Beras pulen wangi kualitas super hasil panen lokal.',
    price: 72000,
    original_price: 78000,
    cost_price: 64000,
    unit: 'karung',
    stock_status: 'ready',
    stock_qty: 20,
    min_stock: 5,
    track_stock: true,
    image_url: null,
    is_featured: true,
    sort_order: 1,
    updated_at: '2026-11-09T00:00:00Z',
  },
  {
    id: '00000000-0000-4000-8002-352509200802',
    village_id: GOLOKAN_VILLAGE_ID,
    category_id: GOLOKAN_CATEGORIES[0].id,
    category_name: 'Beras & Pangan Pokok',
    name: 'Beras IR64 Medium 5kg',
    barcode: '899100100002',
    description: 'Beras harian bersih tanpa pemutih.',
    price: 62000,
    original_price: null,
    cost_price: 55000,
    unit: 'karung',
    stock_status: 'ready',
    stock_qty: 15,
    min_stock: 5,
    track_stock: true,
    image_url: null,
    is_featured: false,
    sort_order: 2,
    updated_at: '2026-11-09T00:00:00Z',
  },
  {
    id: '00000000-0000-4000-8002-352509200803',
    village_id: GOLOKAN_VILLAGE_ID,
    category_id: GOLOKAN_CATEGORIES[0].id,
    category_name: 'Beras & Pangan Pokok',
    name: 'Telur Ayam Negeri 1kg',
    barcode: '899100100003',
    description: 'Telur ayam segar langsung dari peternak lokal.',
    price: 28000,
    original_price: 31000,
    cost_price: 24500,
    unit: 'kg',
    stock_status: 'ready',
    stock_qty: 4,
    min_stock: 5,
    track_stock: true,
    image_url: null,
    is_featured: true,
    sort_order: 3,
    updated_at: '2026-11-09T00:00:00Z',
  },
  {
    id: '00000000-0000-4000-8002-352509200804',
    village_id: GOLOKAN_VILLAGE_ID,
    category_id: GOLOKAN_CATEGORIES[1].id,
    category_name: 'Minyak & Gula',
    name: 'Minyak Goreng Kemasan 2L',
    barcode: '899100100004',
    description: 'Minyak goreng kelapa sawit jernih kemasan pouch 2 liter.',
    price: 35000,
    original_price: 38000,
    cost_price: 31000,
    unit: 'pouch',
    stock_status: 'ready',
    stock_qty: 24,
    min_stock: 5,
    track_stock: true,
    image_url: null,
    is_featured: true,
    sort_order: 4,
    updated_at: '2026-11-09T00:00:00Z',
  },
  {
    id: '00000000-0000-4000-8002-352509200805',
    village_id: GOLOKAN_VILLAGE_ID,
    category_id: GOLOKAN_CATEGORIES[1].id,
    category_name: 'Minyak & Gula',
    name: 'Gula Pasir Kristal 1kg',
    barcode: '899100100005',
    description: 'Gula pasir putih bersih manis alami.',
    price: 17500,
    original_price: null,
    cost_price: 15000,
    unit: 'kg',
    stock_status: 'ready',
    stock_qty: 18,
    min_stock: 5,
    track_stock: true,
    image_url: null,
    is_featured: false,
    sort_order: 5,
    updated_at: '2026-11-09T00:00:00Z',
  },
  {
    id: '00000000-0000-4000-8002-352509200806',
    village_id: GOLOKAN_VILLAGE_ID,
    category_id: GOLOKAN_CATEGORIES[2].id,
    category_name: 'Bumbu & Dapur',
    name: 'Tepung Terigu Serbaguna 1kg',
    barcode: '899100100006',
    description: 'Tepung terigu protein sedang untuk aneka olahan.',
    price: 12500,
    original_price: null,
    cost_price: 10500,
    unit: 'bungkus',
    stock_status: 'ready',
    stock_qty: 12,
    min_stock: 5,
    track_stock: true,
    image_url: null,
    is_featured: false,
    sort_order: 6,
    updated_at: '2026-11-09T00:00:00Z',
  },
  {
    id: '00000000-0000-4000-8002-352509200807',
    village_id: GOLOKAN_VILLAGE_ID,
    category_id: GOLOKAN_CATEGORIES[2].id,
    category_name: 'Bumbu & Dapur',
    name: 'Kecap Manis Botol 600ml',
    barcode: '899100100007',
    description: 'Kecap manis kedelai hitam pilihan.',
    price: 21500,
    original_price: 24000,
    cost_price: 18500,
    unit: 'botol',
    stock_status: 'ready',
    stock_qty: 10,
    min_stock: 5,
    track_stock: true,
    image_url: null,
    is_featured: false,
    sort_order: 7,
    updated_at: '2026-11-09T00:00:00Z',
  },
  {
    id: '00000000-0000-4000-8002-352509200808',
    village_id: GOLOKAN_VILLAGE_ID,
    category_id: GOLOKAN_CATEGORIES[2].id,
    category_name: 'Bumbu & Dapur',
    name: 'Bawang Merah Pilihan 500g',
    barcode: '899100100008',
    description: 'Bawang merah kering ukuran sedang siap olah.',
    price: 19500,
    original_price: null,
    cost_price: 16000,
    unit: 'pack',
    stock_status: 'pre-order',
    stock_qty: 0,
    min_stock: 5,
    track_stock: false,
    image_url: null,
    is_featured: false,
    sort_order: 8,
    updated_at: '2026-11-09T00:00:00Z',
  },
  {
    id: '00000000-0000-4000-8002-352509200809',
    village_id: GOLOKAN_VILLAGE_ID,
    category_id: GOLOKAN_CATEGORIES[3].id,
    category_name: 'Minuman & Harian',
    name: 'Kopi Bubuk Spesial 165g',
    barcode: '899100100009',
    description: 'Kopi hitam bubuk aroma mantap.',
    price: 16500,
    original_price: null,
    cost_price: 13500,
    unit: 'bungkus',
    stock_status: 'ready',
    stock_qty: 14,
    min_stock: 5,
    track_stock: true,
    image_url: null,
    is_featured: false,
    sort_order: 9,
    updated_at: '2026-11-09T00:00:00Z',
  },
  {
    id: '00000000-0000-4000-8002-352509200810',
    village_id: GOLOKAN_VILLAGE_ID,
    category_id: GOLOKAN_CATEGORIES[3].id,
    category_name: 'Minuman & Harian',
    name: 'Mi Instan Goreng Paket 5 pcs',
    barcode: '899100100010',
    description: 'Paket hemat 5 bungkus mi instan goreng.',
    price: 14500,
    original_price: 16000,
    cost_price: 12000,
    unit: 'pack',
    stock_status: 'habis',
    stock_qty: 0,
    min_stock: 5,
    track_stock: true,
    image_url: null,
    is_featured: false,
    sort_order: 10,
    updated_at: '2026-11-09T00:00:00Z',
  },
];

const SUKOREJO_PRODUCTS = [
  {
    id: '00000000-0000-4000-8002-352509200101',
    village_id: SUKOREJO_VILLAGE_ID,
    category_id: SUKOREJO_CATEGORIES[0].id,
    category_name: 'Beras & Pangan Pokok',
    name: 'Beras Rojolele Super 5kg',
    description: 'Beras pilihan pulen dan bersih kemasan 5 kg.',
    price: 71000,
    original_price: 75000,
    cost_price: 63000,
    unit: 'karung',
    stock_status: 'ready',
    stock_qty: 18,
    min_stock: 5,
    track_stock: true,
    image_url: null,
    is_featured: true,
    sort_order: 1,
    updated_at: '2026-11-09T00:00:00Z',
  },
  {
    id: '00000000-0000-4000-8002-352509200102',
    village_id: SUKOREJO_VILLAGE_ID,
    category_id: SUKOREJO_CATEGORIES[0].id,
    category_name: 'Beras & Pangan Pokok',
    name: 'Beras SPHP Bulog 5kg',
    description: 'Beras stabilisasi pasokan dan harga pangan.',
    price: 57500,
    original_price: null,
    cost_price: 52000,
    unit: 'karung',
    stock_status: 'ready',
    stock_qty: 25,
    min_stock: 5,
    track_stock: true,
    image_url: null,
    is_featured: true,
    sort_order: 2,
    updated_at: '2026-11-09T00:00:00Z',
  },
  {
    id: '00000000-0000-4000-8002-352509200103',
    village_id: SUKOREJO_VILLAGE_ID,
    category_id: SUKOREJO_CATEGORIES[0].id,
    category_name: 'Beras & Pangan Pokok',
    name: 'Telur Ayam Kampung 10 Butir',
    description: 'Telur ayam kampung asli segar.',
    price: 25000,
    original_price: null,
    cost_price: 21000,
    unit: 'pack',
    stock_status: 'pre-order',
    stock_qty: 0,
    min_stock: 5,
    track_stock: false,
    image_url: null,
    is_featured: false,
    sort_order: 3,
    updated_at: '2026-11-09T00:00:00Z',
  },
  {
    id: '00000000-0000-4000-8002-352509200104',
    village_id: SUKOREJO_VILLAGE_ID,
    category_id: SUKOREJO_CATEGORIES[1].id,
    category_name: 'Minyak & Gula',
    name: 'Minyak Goreng Kita 1L',
    description: 'Minyak goreng kemasan bantal 1 liter.',
    price: 16000,
    original_price: 17500,
    cost_price: 14000,
    unit: 'liter',
    stock_status: 'ready',
    stock_qty: 30,
    min_stock: 5,
    track_stock: true,
    image_url: null,
    is_featured: true,
    sort_order: 4,
    updated_at: '2026-11-09T00:00:00Z',
  },
  {
    id: '00000000-0000-4000-8002-352509200105',
    village_id: SUKOREJO_VILLAGE_ID,
    category_id: SUKOREJO_CATEGORIES[1].id,
    category_name: 'Minyak & Gula',
    name: 'Gula Pasir Lokal 1kg',
    description: 'Gula tebu murni produksi Jawa Timur.',
    price: 17000,
    original_price: null,
    cost_price: 14500,
    unit: 'kg',
    stock_status: 'ready',
    stock_qty: 16,
    min_stock: 5,
    track_stock: true,
    image_url: null,
    is_featured: false,
    sort_order: 5,
    updated_at: '2026-11-09T00:00:00Z',
  },
  {
    id: '00000000-0000-4000-8002-352509200106',
    village_id: SUKOREJO_VILLAGE_ID,
    category_id: SUKOREJO_CATEGORIES[2].id,
    category_name: 'Bumbu & Dapur',
    name: 'Garam Dapur Beryodium 500g',
    description: 'Garam halus beryodium untuk masakan harian.',
    price: 6000,
    original_price: null,
    cost_price: 4500,
    unit: 'pack',
    stock_status: 'ready',
    stock_qty: 12,
    min_stock: 5,
    track_stock: true,
    image_url: null,
    is_featured: false,
    sort_order: 6,
    updated_at: '2026-11-09T00:00:00Z',
  },
  {
    id: '00000000-0000-4000-8002-352509200107',
    village_id: SUKOREJO_VILLAGE_ID,
    category_id: SUKOREJO_CATEGORIES[2].id,
    category_name: 'Bumbu & Dapur',
    name: 'Saus Sambal Botol 335ml',
    description: 'Saus sambal pedas segar dari cabai pilihan.',
    price: 12500,
    original_price: 14000,
    cost_price: 10000,
    unit: 'botol',
    stock_status: 'ready',
    stock_qty: 9,
    min_stock: 5,
    track_stock: true,
    image_url: null,
    is_featured: false,
    sort_order: 7,
    updated_at: '2026-11-09T00:00:00Z',
  },
  {
    id: '00000000-0000-4000-8002-352509200108',
    village_id: SUKOREJO_VILLAGE_ID,
    category_id: SUKOREJO_CATEGORIES[2].id,
    category_name: 'Bumbu & Dapur',
    name: 'Bawang Putih Kating 250g',
    description: 'Bawang putih kating siung besar.',
    price: 11000,
    original_price: null,
    cost_price: 9000,
    unit: 'pack',
    stock_status: 'habis',
    stock_qty: 0,
    min_stock: 5,
    track_stock: true,
    image_url: null,
    is_featured: false,
    sort_order: 8,
    updated_at: '2026-11-09T00:00:00Z',
  },
  {
    id: '00000000-0000-4000-8002-352509200109',
    village_id: SUKOREJO_VILLAGE_ID,
    category_id: SUKOREJO_CATEGORIES[3].id,
    category_name: 'Minuman & Harian',
    name: 'Teh Celup Isi 25 Kantong',
    description: 'Teh hitam celup harum dan pekat.',
    price: 7500,
    original_price: null,
    cost_price: 5500,
    unit: 'kotak',
    stock_status: 'ready',
    stock_qty: 14,
    min_stock: 5,
    track_stock: true,
    image_url: null,
    is_featured: false,
    sort_order: 9,
    updated_at: '2026-11-09T00:00:00Z',
  },
  {
    id: '00000000-0000-4000-8002-352509200110',
    village_id: SUKOREJO_VILLAGE_ID,
    category_id: SUKOREJO_CATEGORIES[3].id,
    category_name: 'Minuman & Harian',
    name: 'Sabun Cuci Piring Jeruk Nipis 750ml',
    description: 'Pembersih lemak membandel peralatan dapur.',
    price: 13500,
    original_price: 15500,
    cost_price: 11000,
    unit: 'pouch',
    stock_status: 'ready',
    stock_qty: 11,
    min_stock: 5,
    track_stock: true,
    image_url: null,
    is_featured: false,
    sort_order: 10,
    updated_at: '2026-11-09T00:00:00Z',
  },
];

export const DEMO_SUBDISTRICTS = INITIAL_SUBDISTRICTS;

export const DEMO_VILLAGE_DIRECTORY = [
  {
    id: GOLOKAN_VILLAGE_ID,
    code: '35.25.09.2008',
    name: 'Golokan',
    slug: 'golokan',
    type: 'desa',
    business_name: 'KDKMP Desa Golokan',
    whatsapp_number: '6281234567801',
    address: 'Jl. Raya Golokan No. 12, Desa Golokan, Kec. Sidayu, Kab. Gresik',
    gmaps_url: 'https://maps.google.com/?q=-6.9925,112.5644',
    logo_url: null,
    opening_hour: '07:00',
    closing_hour: '20:00',
    operating_hours: createDefaultOperatingHours('07:00', '20:00'),
    delivery_enabled: true,
    payment_methods: [...DEFAULT_PAYMENT_METHODS],
    free_delivery_min: 50000,
    delivery_note: 'Gratis ongkir area Desa Golokan min. belanja Rp 50.000',
    is_temp_closed: false,
    temp_close_note: null,
    delivery_fee: 0,
    is_active: true,
    subdistrict_id: SIDAYU_SUBDISTRICT.id,
    subdistrict_code: SIDAYU_SUBDISTRICT.code,
    subdistrict_name: SIDAYU_SUBDISTRICT.name,
    subdistrict_slug: SIDAYU_SUBDISTRICT.slug,
    subdistrict_sort_order: SIDAYU_SUBDISTRICT.sort_order,
    product_count: GOLOKAN_PRODUCTS.length,
    ready_product_count: GOLOKAN_PRODUCTS.filter((p) => p.stock_status !== 'habis').length,
    created_at: '2026-11-09T00:00:00Z',
    updated_at: '2026-11-09T00:00:00Z',
  },
  {
    id: SUKOREJO_VILLAGE_ID,
    code: '35.25.09.2001',
    name: 'Sukorejo',
    slug: 'sukorejo',
    type: 'desa',
    business_name: 'KDKMP Desa Sukorejo',
    whatsapp_number: '6281234567802',
    address: 'Jl. Poros Desa Sukorejo RT 02 RW 01, Kec. Sidayu, Kab. Gresik',
    gmaps_url: 'https://maps.google.com/?q=-6.9880,112.5580',
    logo_url: null,
    opening_hour: '16:00',
    closing_hour: '01:00',
    operating_hours: createDefaultOperatingHours('16:00', '01:00'),
    delivery_enabled: true,
    payment_methods: [...DEFAULT_PAYMENT_METHODS],
    free_delivery_min: 40000,
    delivery_note: 'Gratis ongkir area Desa Sukorejo min. belanja Rp 40.000',
    is_temp_closed: false,
    temp_close_note: null,
    delivery_fee: 0,
    is_active: true,
    subdistrict_id: SIDAYU_SUBDISTRICT.id,
    subdistrict_code: SIDAYU_SUBDISTRICT.code,
    subdistrict_name: SIDAYU_SUBDISTRICT.name,
    subdistrict_slug: SIDAYU_SUBDISTRICT.slug,
    subdistrict_sort_order: SIDAYU_SUBDISTRICT.sort_order,
    product_count: SUKOREJO_PRODUCTS.length,
    ready_product_count: SUKOREJO_PRODUCTS.filter((p) => p.stock_status !== 'habis').length,
    created_at: '2026-11-09T00:00:00Z',
    updated_at: '2026-11-09T00:00:00Z',
  },
  {
    id: BUNGAH_SUKOREJO_VILLAGE_ID,
    code: '35.25.12.2016',
    name: 'Sukorejo',
    slug: 'sukorejo',
    type: 'desa',
    business_name: 'KDKMP Desa Sukorejo',
    whatsapp_number: '6281234567899',
    address: 'Jl. Raya Sukorejo, Kec. Bungah, Kab. Gresik',
    gmaps_url: 'https://maps.google.com/?q=-7.0345,112.5689',
    logo_url: null,
    opening_hour: '07:00',
    closing_hour: '20:00',
    operating_hours: createDefaultOperatingHours('07:00', '20:00'),
    delivery_enabled: true,
    payment_methods: [...DEFAULT_PAYMENT_METHODS],
    free_delivery_min: 50000,
    delivery_note: 'Gratis ongkir area Desa Sukorejo Kec. Bungah',
    is_temp_closed: false,
    temp_close_note: null,
    delivery_fee: 0,
    is_active: false,
    subdistrict_id: BUNGAH_SUBDISTRICT.id,
    subdistrict_code: BUNGAH_SUBDISTRICT.code,
    subdistrict_name: BUNGAH_SUBDISTRICT.name,
    subdistrict_slug: BUNGAH_SUBDISTRICT.slug,
    subdistrict_sort_order: BUNGAH_SUBDISTRICT.sort_order,
    product_count: 2,
    ready_product_count: 2,
    created_at: '2026-11-09T00:00:00Z',
    updated_at: '2026-11-09T00:00:00Z',
  },
];

function toCatalogVillageShape(dirRow) {
  return {
    id: dirRow.id,
    code: dirRow.code,
    subdistrict_id: dirRow.subdistrict_id,
    subdistrict_code: dirRow.subdistrict_code,
    subdistrict_name: dirRow.subdistrict_name,
    subdistrict_slug: dirRow.subdistrict_slug,
    name: dirRow.name,
    slug: dirRow.slug,
    type: dirRow.type,
    business_name: dirRow.business_name,
    whatsapp_number: dirRow.whatsapp_number,
    address: dirRow.address,
    gmaps_url: dirRow.gmaps_url,
    logo_url: dirRow.logo_url,
    opening_hour: dirRow.opening_hour,
    closing_hour: dirRow.closing_hour,
    operating_hours: normalizeOperatingHours(
      dirRow.operating_hours,
      dirRow.opening_hour,
      dirRow.closing_hour
    ),
    delivery_enabled: dirRow.delivery_enabled !== false,
    payment_methods: normalizePaymentMethods(dirRow.payment_methods),
    free_delivery_min: dirRow.free_delivery_min,
    delivery_note: dirRow.delivery_note,
    is_temp_closed: Boolean(dirRow.is_temp_closed),
    temp_close_note: dirRow.temp_close_note ?? null,
    delivery_fee: Math.max(0, Math.round(Number(dirRow.delivery_fee ?? 0) || 0)),
    is_active: dirRow.is_active,
    updated_at: dirRow.updated_at ?? null,
  };
}

function toCatalogProductShape(p, categoryName = p.category_name ?? null) {
  const limitCfg = normalizePurchaseLimitConfig(p);
  const hasPack = Boolean(
    p.pack_unit &&
      String(p.pack_unit).trim() &&
      p.pack_qty !== null &&
      p.pack_qty !== undefined &&
      Number(p.pack_qty) >= 2
  );
  const isRetailOnly =
    limitCfg.enabled ||
    !hasPack ||
    (p.retail_only !== undefined
      ? Boolean(p.retail_only)
      : Boolean(p.master_product_id));
  return {
    id: p.id,
    village_id: p.village_id,
    master_product_id: p.master_product_id ?? null,
    category_id: p.category_id ?? null,
    category_name: categoryName,
    name: p.name,
    barcode: p.barcode ?? null,
    description: p.description ?? null,
    price: Number(p.price ?? 0),
    original_price:
      p.original_price !== null && p.original_price !== undefined
        ? Number(p.original_price)
        : null,
    unit: p.unit || 'pcs',
    pack_unit: isRetailOnly ? null : String(p.pack_unit).trim(),
    pack_qty: isRetailOnly ? null : Math.round(Number(p.pack_qty)),
    retail_only: isRetailOnly,
    stock_status: p.stock_status || 'ready',
    stock_qty: Math.max(0, Math.floor(Number(p.stock_qty ?? 0) || 0)),
    track_stock: p.track_stock !== false,
    image_url: p.image_url ?? null,
    is_featured: Boolean(p.is_featured),
    sort_order: Number(p.sort_order ?? 0),
    purchase_limit_enabled: limitCfg.enabled,
    purchase_limit_identity: limitCfg.identity,
    purchase_limit_max_qty: limitCfg.maxQty,
    purchase_limit_period: limitCfg.period,
    purchase_limit_require_kk: limitCfg.requireKk,
    updated_at: p.updated_at || '2026-11-09T00:00:00Z',
  };
}

export function syncDemoProductStockStatus(product) {
  if (!product || typeof product !== 'object') return product;
  const trackStock = product.track_stock !== false;
  const stockQty = Math.max(0, Math.floor(Number(product.stock_qty ?? 0) || 0));
  const minStock = Math.max(0, Math.floor(Number(product.min_stock ?? 5) || 0));
  const costPrice = Math.max(0, Math.round(Number(product.cost_price ?? 0) || 0));
  const limitCfg = normalizePurchaseLimitConfig(product);
  let stockStatus = product.stock_status || 'ready';

  if (trackStock && stockStatus !== 'pre-order') {
    if (stockQty <= 0) {
      stockStatus = 'habis';
    } else if (stockStatus === 'habis') {
      stockStatus = 'ready';
    }
  }

  return {
    ...product,
    stock_qty: stockQty,
    min_stock: minStock,
    cost_price: costPrice,
    track_stock: trackStock,
    stock_status: stockStatus,
    purchase_limit_enabled: limitCfg.enabled,
    purchase_limit_identity: limitCfg.identity,
    purchase_limit_max_qty: limitCfg.maxQty,
    purchase_limit_period: limitCfg.period,
    purchase_limit_require_kk: limitCfg.requireKk,
  };
}

const INITIAL_VILLAGE_DIRECTORY = DEMO_VILLAGE_DIRECTORY.map((v) => ({ ...v }));

const INITIAL_CATEGORIES_BY_VILLAGE = {
  [GOLOKAN_VILLAGE_ID]: GOLOKAN_CATEGORIES.map((c) => ({ ...c })),
  [SUKOREJO_VILLAGE_ID]: SUKOREJO_CATEGORIES.map((c) => ({ ...c })),
  [BUNGAH_SUKOREJO_VILLAGE_ID]: [],
};

const INITIAL_PRODUCTS_BY_VILLAGE = {
  [GOLOKAN_VILLAGE_ID]: GOLOKAN_PRODUCTS.map((p) => ({ ...p })),
  [SUKOREJO_VILLAGE_ID]: SUKOREJO_PRODUCTS.map((p) => ({ ...p })),
  [BUNGAH_SUKOREJO_VILLAGE_ID]: [
    {
      id: '00000000-0000-4000-8002-352512201601',
      village_id: BUNGAH_SUKOREJO_VILLAGE_ID,
      category_id: null,
      category_name: null,
      name: 'Beras Bungah Spesial 5kg',
      description: 'Produk uji isolasi RLS di kecamatan nonaktif.',
      price: 70000,
      original_price: 74000,
      cost_price: 62000,
      unit: 'karung',
      stock_status: 'ready',
      stock_qty: 12,
      min_stock: 5,
      track_stock: true,
      image_url: null,
      is_featured: true,
      sort_order: 1,
      updated_at: '2026-11-09T00:00:00Z',
    },
    {
      id: '00000000-0000-4000-8002-352512201602',
      village_id: BUNGAH_SUKOREJO_VILLAGE_ID,
      category_id: null,
      category_name: null,
      name: 'Minyak Goreng Bungah 2L',
      description: 'Produk uji isolasi RLS di kecamatan nonaktif.',
      price: 34000,
      original_price: null,
      cost_price: 29500,
      unit: 'pouch',
      stock_status: 'ready',
      stock_qty: 18,
      min_stock: 5,
      track_stock: true,
      image_url: null,
      is_featured: false,
      sort_order: 2,
      updated_at: '2026-11-09T00:00:00Z',
    },
  ],
};

const DEMO_VILLAGES_STORAGE_KEY = 'kdkmp:demo_villages';
const DEMO_SUBDISTRICTS_STORAGE_KEY = 'kdkmp:demo_subdistricts';
const DEMO_ADMIN_USERS_STORAGE_KEY = 'kdkmp:demo_admin_users';

function readPersistedDemoSubdistricts() {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const raw = window.localStorage.getItem(DEMO_SUBDISTRICTS_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed;
        }
      }
    }
  } catch {
    // ignore storage errors
  }
  return INITIAL_SUBDISTRICTS.map((s) => ({ ...s }));
}

function writePersistedDemoSubdistricts(subdistricts) {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      if (subdistricts) {
        window.localStorage.setItem(
          DEMO_SUBDISTRICTS_STORAGE_KEY,
          JSON.stringify(subdistricts)
        );
      } else {
        window.localStorage.removeItem(DEMO_SUBDISTRICTS_STORAGE_KEY);
      }
    }
  } catch {
    // ignore storage errors
  }
}

let lastSyncedVillagesRaw = null;

function normalizeDemoVillagesList(parsed) {
  return parsed.map((v) => ({
    ...v,
    operating_hours: normalizeOperatingHours(
      v.operating_hours,
      v.opening_hour,
      v.closing_hour
    ),
    delivery_enabled: v.delivery_enabled !== false,
    payment_methods: normalizePaymentMethods(v.payment_methods),
    is_temp_closed: Boolean(v.is_temp_closed),
    temp_close_note: v.temp_close_note ?? null,
    delivery_fee: Math.max(0, Math.round(Number(v.delivery_fee ?? 0) || 0)),
  }));
}

function readPersistedDemoVillages() {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const raw = window.localStorage.getItem(DEMO_VILLAGES_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) {
          lastSyncedVillagesRaw = raw;
          return normalizeDemoVillagesList(parsed);
        }
      }
    }
  } catch {
    // ignore storage errors
  }
  lastSyncedVillagesRaw = null;
  return INITIAL_VILLAGE_DIRECTORY.map((v) => ({ ...v }));
}

function syncDemoVillagesFromStorage() {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    const raw = window.localStorage.getItem(DEMO_VILLAGES_STORAGE_KEY);
    if (raw === lastSyncedVillagesRaw) return;
    if (!raw) {
      demoVillages = INITIAL_VILLAGE_DIRECTORY.map((v) => ({ ...v }));
      lastSyncedVillagesRaw = null;
      return;
    }
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) {
      demoVillages = normalizeDemoVillagesList(parsed);
      lastSyncedVillagesRaw = raw;
    }
  } catch {
    // ignore storage errors
  }
}

function writePersistedDemoVillages(villages) {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      if (villages) {
        const serialized = JSON.stringify(villages);
        window.localStorage.setItem(DEMO_VILLAGES_STORAGE_KEY, serialized);
        lastSyncedVillagesRaw = serialized;
      } else {
        window.localStorage.removeItem(DEMO_VILLAGES_STORAGE_KEY);
        lastSyncedVillagesRaw = null;
      }
    }
  } catch {
    // ignore storage errors
  }
}

export const INITIAL_DEMO_ADMIN_USERS = [
  {
    id: '00000000-0000-4000-9000-352509200800',
    email: 'golokan@kdkmp-gresik.id',
    role: 'village_admin',
    village_id: GOLOKAN_VILLAGE_ID,
    created_at: '2026-11-09T00:00:00Z',
  },
  {
    id: '00000000-0000-4000-9000-352509200100',
    email: 'sukorejo@kdkmp-gresik.id',
    role: 'village_admin',
    village_id: SUKOREJO_VILLAGE_ID,
    created_at: '2026-11-09T00:00:00Z',
  },
  {
    id: '00000000-0000-4000-9000-000000000001',
    email: 'superadmin@kdkmp-gresik.id',
    role: 'super_admin',
    village_id: null,
    created_at: '2026-11-09T00:00:00Z',
  },
  {
    id: '00000000-0000-4000-9000-000000000002',
    email: 'calonmanager@kdkmp-gresik.id',
    role: null,
    village_id: null,
    created_at: '2026-11-10T00:00:00Z',
  },
  {
    id: '00000000-0000-4000-9000-000000000099',
    email: 'belumterdaftar@kdkmp-gresik.id',
    role: null,
    village_id: null,
    created_at: '2026-11-09T00:00:00Z',
  },
];

function readPersistedDemoAdminUsers() {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const raw = window.localStorage.getItem(DEMO_ADMIN_USERS_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed;
        }
      }
    }
  } catch {
    // ignore storage errors
  }
  return INITIAL_DEMO_ADMIN_USERS.map((u) => ({ ...u }));
}

function writePersistedDemoAdminUsers(users) {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      if (users) {
        window.localStorage.setItem(
          DEMO_ADMIN_USERS_STORAGE_KEY,
          JSON.stringify(users)
        );
      } else {
        window.localStorage.removeItem(DEMO_ADMIN_USERS_STORAGE_KEY);
      }
    }
  } catch {
    // ignore storage errors
  }
}

const DEMO_PRODUCT_UNITS_STORAGE_KEY = 'kdkmp:demo:product_units';

function readPersistedDemoProductUnits() {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const raw = window.localStorage.getItem(DEMO_PRODUCT_UNITS_STORAGE_KEY);
      if (raw) return JSON.parse(raw);
    }
  } catch {
    // ignore
  }
  return INITIAL_DEMO_PRODUCT_UNITS.map((u) => ({ ...u }));
}

function writePersistedDemoProductUnits(units) {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      if (units) {
        window.localStorage.setItem(DEMO_PRODUCT_UNITS_STORAGE_KEY, JSON.stringify(units));
      } else {
        window.localStorage.removeItem(DEMO_PRODUCT_UNITS_STORAGE_KEY);
      }
    }
  } catch {
    // ignore
  }
}

let demoSubdistricts = readPersistedDemoSubdistricts();
let demoVillages = readPersistedDemoVillages();
let demoAdminUsers = readPersistedDemoAdminUsers();
let demoProductUnits = readPersistedDemoProductUnits();

let demoGlobalCategories = [];

let demoCategoriesByVillage = {
  [GOLOKAN_VILLAGE_ID]: INITIAL_CATEGORIES_BY_VILLAGE[GOLOKAN_VILLAGE_ID].map((c) => ({ ...c })),
  [SUKOREJO_VILLAGE_ID]: INITIAL_CATEGORIES_BY_VILLAGE[SUKOREJO_VILLAGE_ID].map((c) => ({ ...c })),
  [BUNGAH_SUKOREJO_VILLAGE_ID]: [],
};

const INITIAL_DEMO_MASTER_PRODUCTS = [
  {
    id: '00000000-0000-4000-8500-000000000001',
    category_id: GOLOKAN_CATEGORIES[0].id,
    category_name: GOLOKAN_CATEGORIES[0].name,
    name: 'Beras SPHP Bulog 5kg',
    barcode: '899000100001',
    description: 'Beras Stabilisasi Pasokan dan Harga Pangan kemasan 5 kg.',
    price: 62500,
    original_price: 65000,
    cost_price: 57500,
    unit: 'karung',
    image_url: null,
    is_active: true,
    sort_order: 1,
    created_by: SUPER_ADMIN_USER_ID,
    created_at: '2026-11-09T00:00:00Z',
    updated_at: '2026-11-09T00:00:00Z',
  },
  {
    id: '00000000-0000-4000-8500-000000000002',
    category_id: GOLOKAN_CATEGORIES[1].id,
    category_name: GOLOKAN_CATEGORIES[1].name,
    name: 'Minyakita Pouch 1 Liter',
    barcode: '899000100002',
    description: 'Minyak goreng rakyat kemasan pouch 1 liter sesuai HET.',
    price: 15700,
    original_price: 17000,
    cost_price: 14200,
    unit: 'liter',
    image_url: null,
    is_active: true,
    sort_order: 2,
    created_by: SUPER_ADMIN_USER_ID,
    created_at: '2026-11-09T00:00:00Z',
    updated_at: '2026-11-09T00:00:00Z',
  },
  {
    id: '00000000-0000-4000-8500-000000000003',
    category_id: GOLOKAN_CATEGORIES[1].id,
    category_name: GOLOKAN_CATEGORIES[1].name,
    name: 'Gula Konsumsi Agrinas 1kg',
    barcode: '899000100003',
    description: 'Gula pasir putih kristal bersih kemasan 1 kg.',
    price: 17500,
    original_price: null,
    cost_price: 15800,
    unit: 'kg',
    image_url: null,
    is_active: true,
    sort_order: 3,
    created_by: SUPER_ADMIN_USER_ID,
    created_at: '2026-11-09T00:00:00Z',
    updated_at: '2026-11-09T00:00:00Z',
  },
  {
    id: '00000000-0000-4000-8500-000000000004',
    category_id: GOLOKAN_CATEGORIES[2].id,
    category_name: GOLOKAN_CATEGORIES[2].name,
    name: 'Tepung Terigu Protein Sedang 1kg',
    barcode: '899000100004',
    description: 'Tepung terigu serbaguna kemasan 1 kg.',
    price: 12000,
    original_price: 13500,
    cost_price: 10500,
    unit: 'kg',
    image_url: null,
    is_active: true,
    sort_order: 4,
    created_by: SUPER_ADMIN_USER_ID,
    created_at: '2026-11-09T00:00:00Z',
    updated_at: '2026-11-09T00:00:00Z',
  },
];

let demoMasterProducts = INITIAL_DEMO_MASTER_PRODUCTS.map((m) => ({ ...m }));
let demoMasterProductSeq = 10;

let demoProductsByVillage = {
  [GOLOKAN_VILLAGE_ID]: INITIAL_PRODUCTS_BY_VILLAGE[GOLOKAN_VILLAGE_ID].map((p) => ({ ...p })),
  [SUKOREJO_VILLAGE_ID]: INITIAL_PRODUCTS_BY_VILLAGE[SUKOREJO_VILLAGE_ID].map((p) => ({ ...p })),
  [BUNGAH_SUKOREJO_VILLAGE_ID]: INITIAL_PRODUCTS_BY_VILLAGE[BUNGAH_SUKOREJO_VILLAGE_ID].map((p) => ({ ...p })),
};

const INITIAL_DEMO_STOCK_MOVEMENTS = [
  {
    id: '00000000-0000-4000-8300-352509200801',
    village_id: GOLOKAN_VILLAGE_ID,
    product_id: '00000000-0000-4000-8002-352509200801',
    movement_type: 'manual_adjust',
    qty_before: 0,
    qty_delta: 20,
    qty_after: 20,
    unit_cost: 64000,
    ref_table: 'products',
    ref_id: '00000000-0000-4000-8002-352509200801',
    note: 'Stok awal demo KDKMP Golokan',
    created_by: '00000000-0000-4000-9000-352509200800',
    created_at: '2026-11-09T01:00:00Z',
  },
];

let demoStockMovements = INITIAL_DEMO_STOCK_MOVEMENTS.map((m) => ({ ...m }));
let demoStockMovementSeq = 1;

export function resetDemoStockMovements() {
  demoStockMovements = INITIAL_DEMO_STOCK_MOVEMENTS.map((m) => ({ ...m }));
  demoStockMovementSeq = 1;
}

let demoStorageObjects = new Map();

export function resetDemoAdminData() {
  demoSubdistricts = INITIAL_SUBDISTRICTS.map((s) => ({ ...s }));
  writePersistedDemoSubdistricts(null);
  demoVillages = INITIAL_VILLAGE_DIRECTORY.map((v) => ({ ...v }));
  writePersistedDemoVillages(null);
  demoAdminUsers = INITIAL_DEMO_ADMIN_USERS.map((u) => ({ ...u }));
  writePersistedDemoAdminUsers(null);
  demoProductUnits = INITIAL_DEMO_PRODUCT_UNITS.map((u) => ({ ...u }));
  writePersistedDemoProductUnits(null);
  demoGlobalCategories = [];
  demoCategoriesByVillage = {
    [GOLOKAN_VILLAGE_ID]: INITIAL_CATEGORIES_BY_VILLAGE[GOLOKAN_VILLAGE_ID].map((c) => ({ ...c })),
    [SUKOREJO_VILLAGE_ID]: INITIAL_CATEGORIES_BY_VILLAGE[SUKOREJO_VILLAGE_ID].map((c) => ({ ...c })),
    [BUNGAH_SUKOREJO_VILLAGE_ID]: [],
  };
  demoProductsByVillage = {
    [GOLOKAN_VILLAGE_ID]: INITIAL_PRODUCTS_BY_VILLAGE[GOLOKAN_VILLAGE_ID].map((p) => ({ ...p })),
    [SUKOREJO_VILLAGE_ID]: INITIAL_PRODUCTS_BY_VILLAGE[SUKOREJO_VILLAGE_ID].map((p) => ({ ...p })),
    [BUNGAH_SUKOREJO_VILLAGE_ID]: INITIAL_PRODUCTS_BY_VILLAGE[BUNGAH_SUKOREJO_VILLAGE_ID].map((p) => ({ ...p })),
  };
  demoMasterProducts = INITIAL_DEMO_MASTER_PRODUCTS.map((m) => ({ ...m }));
  demoMasterProductSeq = 10;
  demoStorageObjects = new Map();
  resetDemoStockMovements();
  resetDemoOrderLogs();
  resetDemoOrders();
  resetDemoCustomers();
  resetDemoSuppliersAndPOs();
}

export const DEMO_CATALOGS = {
  'sidayu/golokan': {
    subdistrict: {
      id: SIDAYU_SUBDISTRICT.id,
      code: SIDAYU_SUBDISTRICT.code,
      name: SIDAYU_SUBDISTRICT.name,
      slug: SIDAYU_SUBDISTRICT.slug,
      sort_order: SIDAYU_SUBDISTRICT.sort_order,
    },
    village: toCatalogVillageShape(DEMO_VILLAGE_DIRECTORY[0]),
    categories: GOLOKAN_CATEGORIES,
    products: GOLOKAN_PRODUCTS.map((p) => toCatalogProductShape(p)),
  },
  'sidayu/sukorejo': {
    subdistrict: {
      id: SIDAYU_SUBDISTRICT.id,
      code: SIDAYU_SUBDISTRICT.code,
      name: SIDAYU_SUBDISTRICT.name,
      slug: SIDAYU_SUBDISTRICT.slug,
      sort_order: SIDAYU_SUBDISTRICT.sort_order,
    },
    village: toCatalogVillageShape(DEMO_VILLAGE_DIRECTORY[1]),
    categories: SUKOREJO_CATEGORIES,
    products: SUKOREJO_PRODUCTS.map((p) => toCatalogProductShape(p)),
  },
};

export function getDemoSubdistricts({ all = false } = {}) {
  syncDemoVillagesFromStorage();
  const list = demoSubdistricts.map((s) => {
    const vCount = demoVillages.filter((v) => v.subdistrict_id === s.id).length;
    return {
      ...s,
      village_count: vCount,
    };
  });
  if (all) {
    return list.sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0) || a.name.localeCompare(b.name, 'id'));
  }
  return list
    .filter((s) => s.is_active)
    .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0) || a.name.localeCompare(b.name, 'id'));
}

export function createDemoSubdistrict(payload = {}) {
  const name = String(payload.name ?? '').trim();
  const code = String(payload.code ?? '').trim();
  const rawSlug = String(payload.slug ?? '').trim().toLowerCase();
  const slug = rawSlug || name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

  if (!name) throw new Error('Nama kecamatan wajib diisi.');
  if (!code) throw new Error('Kode kecamatan wajib diisi.');
  if (!slug) throw new Error('Slug kecamatan wajib diisi.');

  if (isReservedSlug(slug)) {
    throw new Error('Slug tidak boleh menggunakan kata terlarang (admin, login, api, assets, dev).');
  }

  if (demoSubdistricts.some((s) => s.slug.toLowerCase() === slug)) {
    throw new Error('Slug kecamatan sudah digunakan.');
  }

  if (demoSubdistricts.some((s) => s.code === code)) {
    throw new Error('Kode kecamatan sudah digunakan.');
  }

  const newSub = {
    id: `00000000-0000-4000-8000-${Date.now().toString(16).padStart(12, '0').slice(-12)}`,
    code,
    name,
    slug,
    sort_order: Number(payload.sort_order) || demoSubdistricts.length + 1,
    is_active: Boolean(payload.is_active),
    created_at: new Date().toISOString(),
  };

  demoSubdistricts = [...demoSubdistricts, newSub];
  writePersistedDemoSubdistricts(demoSubdistricts);
  return { ...newSub, village_count: 0 };
}

export function updateDemoSubdistrict(id, patch = {}) {
  const sid = String(id ?? '').trim();
  const idx = demoSubdistricts.findIndex((s) => s.id === sid);
  if (idx === -1) throw new Error('Kecamatan tidak ditemukan.');

  const current = demoSubdistricts[idx];
  const nextSlug = patch.slug !== undefined ? String(patch.slug).trim().toLowerCase() : current.slug;
  const nextCode = patch.code !== undefined ? String(patch.code).trim() : current.code;

  if (nextSlug && isReservedSlug(nextSlug)) {
    throw new Error('Slug tidak boleh menggunakan kata terlarang (admin, login, api, assets, dev).');
  }

  if (nextSlug && demoSubdistricts.some((s) => s.id !== sid && s.slug.toLowerCase() === nextSlug)) {
    throw new Error('Slug kecamatan sudah digunakan.');
  }

  if (nextCode && demoSubdistricts.some((s) => s.id !== sid && s.code === nextCode)) {
    throw new Error('Kode kecamatan sudah digunakan.');
  }

  const updated = {
    ...current,
    ...patch,
    slug: nextSlug,
    code: nextCode,
    is_active: patch.is_active !== undefined ? Boolean(patch.is_active) : current.is_active,
  };

  demoSubdistricts = demoSubdistricts.map((s, i) => (i === idx ? updated : s));
  writePersistedDemoSubdistricts(demoSubdistricts);

  const vCount = demoVillages.filter((v) => v.subdistrict_id === sid).length;
  return { ...updated, village_count: vCount };
}

export function toggleDemoSubdistrictActive(id, isActive) {
  return updateDemoSubdistrict(id, { is_active: Boolean(isActive) });
}

export function getDemoVillages({ all = true, subdistrictId = '' } = {}) {
  syncDemoVillagesFromStorage();
  let list = demoVillages.map((v) => {
    const prods = demoProductsByVillage[v.id] || [];
    const sub = demoSubdistricts.find((s) => s.id === v.subdistrict_id);
    return {
      ...v,
      subdistrict_name: sub?.name || v.subdistrict_name || '',
      subdistrict_slug: sub?.slug || v.subdistrict_slug || '',
      subdistrict_code: sub?.code || v.subdistrict_code || '',
      product_count: prods.length,
      ready_product_count: prods.filter((p) => p.stock_status !== 'habis').length,
    };
  });

  if (subdistrictId) {
    list = list.filter((v) => v.subdistrict_id === subdistrictId);
  }

  if (!all) {
    list = list.filter((v) => v.is_active);
  }

  return list.sort((a, b) => (a.name || '').localeCompare(b.name || '', 'id'));
}

export function createDemoVillage(payload = {}) {
  const name = String(payload.name ?? '').trim();
  const subdistrictId = String(payload.subdistrict_id ?? '').trim();
  const type = payload.type === 'kelurahan' ? 'kelurahan' : 'desa';
  const businessName = String(payload.business_name ?? '').trim() || `KDKMP ${type === 'kelurahan' ? 'Kelurahan' : 'Desa'} ${name}`;
  const rawSlug = String(payload.slug ?? '').trim().toLowerCase();
  const slug = rawSlug || name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

  if (!subdistrictId) throw new Error('Kecamatan wajib dipilih.');
  if (!name) throw new Error('Nama desa/kelurahan wajib diisi.');
  if (!slug) throw new Error('Slug koperasi wajib diisi.');

  if (isReservedSlug(slug)) {
    throw new Error('Slug tidak boleh menggunakan kata terlarang (admin, login, api, assets, dev).');
  }

  const subdistrict = demoSubdistricts.find((s) => s.id === subdistrictId);
  if (!subdistrict) throw new Error('Kecamatan tidak ditemukan.');

  const duplicateInSubdistrict = demoVillages.find(
    (v) => v.subdistrict_id === subdistrictId && v.slug.toLowerCase() === slug
  );
  if (duplicateInSubdistrict) {
    throw new Error('Slug sudah digunakan di kecamatan ini.');
  }

  const rawPhone = payload.whatsapp_number ? normalizePhone(payload.whatsapp_number) : null;
  const isActive = Boolean(payload.is_active);

  if (isActive && (!rawPhone || !isValidPhone(rawPhone))) {
    throw new Error('Nomor WhatsApp wajib dan harus valid (format 628...) untuk mengaktifkan koperasi.');
  }

  const newVillageId = `00000000-0000-4000-8000-${Date.now().toString(16).padStart(12, '0').slice(-12)}`;
  const code = String(payload.code ?? '').trim() || `${subdistrict.code}.${Date.now().toString().slice(-4)}`;

  const newVillage = {
    id: newVillageId,
    code,
    name,
    slug,
    type,
    business_name: businessName,
    whatsapp_number: rawPhone,
    address: String(payload.address ?? '').trim() || null,
    gmaps_url: String(payload.gmaps_url ?? '').trim() || null,
    logo_url: null,
    opening_hour: payload.opening_hour || '07:00',
    closing_hour: payload.closing_hour || '20:00',
    operating_hours: normalizeOperatingHours(
      payload.operating_hours,
      payload.opening_hour || '07:00',
      payload.closing_hour || '20:00'
    ),
    delivery_enabled: payload.delivery_enabled !== false,
    payment_methods: normalizePaymentMethods(payload.payment_methods),
    free_delivery_min: Number(payload.free_delivery_min) || 0,
    delivery_note: String(payload.delivery_note ?? '').trim() || null,
    is_temp_closed: Boolean(payload.is_temp_closed),
    temp_close_note: String(payload.temp_close_note ?? '').trim() || null,
    delivery_fee: Math.max(0, Math.round(Number(payload.delivery_fee ?? 0) || 0)),
    is_active: isActive,
    subdistrict_id: subdistrict.id,
    subdistrict_code: subdistrict.code,
    subdistrict_name: subdistrict.name,
    subdistrict_slug: subdistrict.slug,
    subdistrict_sort_order: subdistrict.sort_order,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };

  demoVillages = [...demoVillages, newVillage];
  writePersistedDemoVillages(demoVillages);
  return { ...newVillage, product_count: 0, ready_product_count: 0 };
}

export function updateDemoVillage(id, patch = {}) {
  const vid = String(id ?? '').trim();
  const idx = demoVillages.findIndex((v) => v.id === vid);
  if (idx === -1) throw new Error('Koperasi tidak ditemukan.');

  const current = demoVillages[idx];
  const targetSubId = patch.subdistrict_id ? String(patch.subdistrict_id).trim() : current.subdistrict_id;
  const nextSlug = patch.slug !== undefined ? String(patch.slug).trim().toLowerCase() : current.slug;

  if (nextSlug && isReservedSlug(nextSlug)) {
    throw new Error('Slug tidak boleh menggunakan kata terlarang (admin, login, api, assets, dev).');
  }

  if (nextSlug) {
    const duplicateInSubdistrict = demoVillages.find(
      (v) => v.id !== vid && v.subdistrict_id === targetSubId && v.slug.toLowerCase() === nextSlug
    );
    if (duplicateInSubdistrict) {
      throw new Error('Slug sudah digunakan di kecamatan ini.');
    }
  }

  const isActive = patch.is_active !== undefined ? Boolean(patch.is_active) : current.is_active;
  let rawPhone = patch.whatsapp_number !== undefined
    ? (patch.whatsapp_number ? normalizePhone(patch.whatsapp_number) : null)
    : current.whatsapp_number;

  if (isActive && (!rawPhone || !isValidPhone(rawPhone))) {
    throw new Error('Nomor WhatsApp wajib dan harus valid (format 628...) untuk mengaktifkan koperasi.');
  }

  const sub = demoSubdistricts.find((s) => s.id === targetSubId) || current;

  const updated = {
    ...current,
    ...patch,
    subdistrict_id: targetSubId,
    subdistrict_code: sub.code || current.subdistrict_code,
    subdistrict_name: sub.name || current.subdistrict_name,
    subdistrict_slug: sub.slug || current.subdistrict_slug,
    subdistrict_sort_order: sub.sort_order ?? current.subdistrict_sort_order,
    slug: nextSlug,
    whatsapp_number: rawPhone,
    is_active: isActive,
    updated_at: new Date().toISOString(),
  };

  demoVillages = demoVillages.map((v, i) => (i === idx ? updated : v));
  writePersistedDemoVillages(demoVillages);

  const prods = demoProductsByVillage[vid] || [];
  return {
    ...updated,
    product_count: prods.length,
    ready_product_count: prods.filter((p) => p.stock_status !== 'habis').length,
  };
}

export function toggleDemoVillageActive(id, isActive) {
  const vid = String(id ?? '').trim();
  const v = demoVillages.find((x) => x.id === vid);
  if (!v) throw new Error('Koperasi tidak ditemukan.');
  if (isActive && (!v.whatsapp_number || !isValidPhone(v.whatsapp_number))) {
    throw new Error('Nomor WhatsApp wajib diisi dengan format valid sebelum mengaktifkan koperasi.');
  }
  return updateDemoVillage(id, { is_active: Boolean(isActive) });
}

export function getDemoVillageDirectory() {
  syncDemoVillagesFromStorage();
  return demoVillages.map((v) => {
    const prods = demoProductsByVillage[v.id] || [];
    return {
      ...v,
      product_count: prods.length,
      ready_product_count: prods.filter((p) => p.stock_status !== 'habis').length,
    };
  });
}

export function getDemoVillageById(villageId) {
  syncDemoVillagesFromStorage();
  const vid = String(villageId ?? '').trim();
  if (!vid) return null;
  const found = demoVillages.find((v) => v.id === vid);
  if (!found) return null;
  const prods = demoProductsByVillage[found.id] || [];
  return {
    ...found,
    product_count: prods.length,
    ready_product_count: prods.filter((p) => p.stock_status !== 'habis').length,
  };
}

export function updateDemoVillageById(villageId, patch = {}) {
  syncDemoVillagesFromStorage();
  const vid = String(villageId ?? '').trim();
  if (!vid) return null;
  const idx = demoVillages.findIndex((v) => v.id === vid);
  if (idx === -1) return null;
  const updated = {
    ...demoVillages[idx],
    ...patch,
    updated_at: new Date().toISOString(),
  };
  demoVillages = demoVillages.map((v, i) => (i === idx ? updated : v));
  writePersistedDemoVillages(demoVillages);
  return getDemoVillageById(vid);
}

export function getDemoVillageCatalog(kecamatan, desa) {
  syncDemoVillagesFromStorage();
  const kecSlug = String(kecamatan ?? '').trim().toLowerCase();
  const desaSlug = String(desa ?? '').trim().toLowerCase();
  const key = `${kecSlug}/${desaSlug}`;
  const catalog = DEMO_CATALOGS[key];
  const currentVillage = demoVillages.find(
    (v) => v.subdistrict_slug === kecSlug && v.slug === desaSlug && v.is_active
  );
  if (!catalog && !currentVillage) return null;
  const vid = currentVillage?.id || catalog.village.id;
  const villageObj = currentVillage
    ? toCatalogVillageShape(currentVillage)
    : { ...catalog.village };
  const subdistrictObj = catalog?.subdistrict
    ? { ...catalog.subdistrict }
    : {
        id: currentVillage.subdistrict_id,
        code: currentVillage.subdistrict_code,
        name: currentVillage.subdistrict_name,
        slug: currentVillage.subdistrict_slug,
        sort_order: currentVillage.subdistrict_sort_order,
      };
  const cats = mergeUniqueDemoCategories([
    ...(demoCategoriesByVillage[vid] || catalog?.categories || []),
    ...demoGlobalCategories,
  ]);
  const catMap = new Map(
    [...getAllDemoCategories(), ...cats].map((c) => [c.id, c.name])
  );
  const allCatObjects = [...getAllDemoCategories(), ...cats];
  const rawProds = demoProductsByVillage[vid] || catalog?.products || [];
  const usedExtraCats = [];
  for (const p of rawProds) {
    if (p?.category_id) {
      const catObj = allCatObjects.find((c) => c.id === p.category_id);
      if (catObj) usedExtraCats.push(catObj);
    }
  }
  const finalCats = mergeUniqueDemoCategories([...cats, ...usedExtraCats]);
  const prods = rawProds.map((p) =>
    toCatalogProductShape(p, p.category_id ? (catMap.get(p.category_id) ?? null) : null)
  );
  return {
    subdistrict: subdistrictObj,
    village: villageObj,
    categories: finalCats,
    products: prods,
  };
}

export const DEMO_ADMIN_USERS = INITIAL_DEMO_ADMIN_USERS;

export function getDemoVillageAdmins() {
  return demoAdminUsers
    .filter((u) => u.role === 'village_admin' && u.village_id)
    .map((u) => {
      const village = demoVillages.find((v) => v.id === u.village_id);
      const subdistrict = demoSubdistricts.find((s) => s.id === village?.subdistrict_id);
      return {
        user_id: u.id,
        email: u.email,
        role: u.role,
        village_id: u.village_id,
        village_code: village?.code || '',
        village_name: village?.name || '',
        business_name: village?.business_name || '',
        whatsapp_number: village?.whatsapp_number || '',
        subdistrict_name: subdistrict?.name || village?.subdistrict_name || '',
        created_at: u.created_at || '2026-11-09T00:00:00Z',
      };
    });
}

export function findDemoAdminUserById(userId) {
  const uid = String(userId ?? '').trim();
  return demoAdminUsers.find((u) => u.id === uid) ?? null;
}

export function assignDemoVillageAdmin(
  email,
  villageId,
  { autoCreate = false, initialPassword = null } = {}
) {
  const normEmail = String(email ?? '').trim().toLowerCase();
  const vid = String(villageId ?? '').trim();

  if (!normEmail) {
    const err = new Error('Email wajib diisi.');
    err.code = '22023';
    throw err;
  }

  const village = demoVillages.find((v) => v.id === vid);
  if (!village) {
    const err = new Error('Koperasi tidak ditemukan.');
    err.code = 'P0002';
    throw err;
  }

  let user = demoAdminUsers.find((u) => u.email === normEmail);
  let isNew = false;
  if (!user) {
    if (!autoCreate) {
      const err = new Error('Email belum terdaftar. Undang via Supabase Dashboard.');
      err.code = 'P0002';
      throw err;
    }
    isNew = true;
    user = {
      id: `00000000-0000-4000-9000-${Date.now().toString(16).padStart(12, '0')}`,
      email: normEmail,
      role: 'village_admin',
      village_id: vid,
      created_at: new Date().toISOString(),
    };
    demoAdminUsers.push(user);
  }

  if (user.role === 'super_admin') {
    const err = new Error('Akun super admin tidak dapat ditetapkan sebagai manager KDKMP.');
    err.code = '23505';
    throw err;
  }

  if (user.village_id && user.village_id !== vid) {
    const err = new Error('Akun ini sudah menjadi manager di KDKMP lain (1 manager = 1 KDKMP).');
    err.code = '23505';
    throw err;
  }

  const existingManager = demoAdminUsers.find(
    (u) => u.village_id === vid && u.id !== user.id && u.role === 'village_admin'
  );
  if (existingManager) {
    const err = new Error('KDKMP ini sudah memiliki manager aktif (1 KDKMP = 1 manager).');
    err.code = '23505';
    throw err;
  }

  user.role = 'village_admin';
  user.village_id = vid;
  user.created_at = new Date().toISOString();
  writePersistedDemoAdminUsers(demoAdminUsers);

  return {
    user_id: user.id,
    email: user.email,
    role: 'village_admin',
    village_id: vid,
    is_new: isNew,
    initial_password: isNew ? initialPassword : null,
  };
}

export function revokeDemoVillageAdmin(userId) {
  const uid = String(userId ?? '').trim();
  const user = demoAdminUsers.find((u) => u.id === uid && u.role === 'village_admin');
  if (!user) {
    const err = new Error('Manager KDKMP tidak ditemukan.');
    err.code = 'P0002';
    throw err;
  }

  user.role = null;
  user.village_id = null;
  writePersistedDemoAdminUsers(demoAdminUsers);
  return true;
}

export function findDemoAuthUserByEmail(email) {
  const normalized = String(email ?? '').trim().toLowerCase();
  if (!normalized) return null;
  const found = demoAdminUsers.find((u) => u.email === normalized);
  return found ? { ...found } : null;
}

export function getDemoAdminByUserId(userId) {
  const id = String(userId ?? '').trim();
  if (!id) return null;
  const found = demoAdminUsers.find((u) => u.id === id && u.role !== null);
  if (!found) return null;
  return {
    user_id: found.id,
    role: found.role,
    village_id: found.village_id,
    created_at: '2026-11-09T00:00:00Z',
  };
}

function mergeUniqueDemoCategories(list = []) {
  const map = new Map();
  for (const c of list) {
    if (!c) continue;
    const norm = String(c.name || '').trim().toLowerCase();
    if (!map.has(norm)) {
      map.set(norm, { ...c });
    }
  }
  return Array.from(map.values()).sort(
    (a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0) || a.name.localeCompare(b.name, 'id')
  );
}

export function getDemoGlobalCategories() {
  return demoGlobalCategories
    .map((c) => ({ ...c }))
    .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0) || a.name.localeCompare(b.name, 'id'));
}

export function addDemoGlobalCategory(category) {
  if (!category) return null;
  const saved = { ...category, village_id: null };
  demoGlobalCategories = [...demoGlobalCategories, saved];
  return { ...saved };
}

export function getDemoAdminCategoriesByVillageId(villageId) {
  const vid = String(villageId ?? '').trim();
  if (!vid) {
    return getAllDemoCategories();
  }
  return mergeUniqueDemoCategories([
    ...(demoCategoriesByVillage[vid] || []),
    ...demoGlobalCategories,
  ]);
}

export function setDemoAdminCategoriesByVillageId(villageId, categories) {
  const vid = String(villageId ?? '').trim();
  if (!vid) {
    demoGlobalCategories = categories.map((c) => ({ ...c, village_id: null }));
    return;
  }
  demoCategoriesByVillage[vid] = categories
    .filter((c) => c.village_id !== null && c.village_id !== undefined)
    .map((c) => ({ ...c }));
}

export function findDemoCategoryById(categoryId) {
  const cid = String(categoryId ?? '').trim();
  if (!cid) return null;
  const globalMatch = demoGlobalCategories.find((c) => c.id === cid);
  if (globalMatch) return { ...globalMatch };
  for (const vid of Object.keys(demoCategoriesByVillage)) {
    const found = (demoCategoriesByVillage[vid] || []).find((c) => c.id === cid);
    if (found) return { ...found };
  }
  return null;
}

export function updateDemoCategoryInStore(categoryId, { name, sort_order } = {}) {
  const cid = String(categoryId ?? '').trim();
  let updated = null;
  let prevNameLower = null;

  const applyPatch = (c) => {
    prevNameLower = String(c.name || '').trim().toLowerCase();
    updated = {
      ...c,
      ...(name !== undefined ? { name } : {}),
      ...(sort_order !== undefined && Number.isFinite(Number(sort_order))
        ? { sort_order: Number(sort_order) }
        : {}),
    };
    return updated;
  };

  if (demoGlobalCategories.some((c) => c.id === cid)) {
    demoGlobalCategories = demoGlobalCategories.map((c) =>
      c.id === cid ? applyPatch(c) : c
    );
  } else {
    for (const vid of Object.keys(demoCategoriesByVillage)) {
      const list = demoCategoriesByVillage[vid] || [];
      if (list.some((c) => c.id === cid)) {
        demoCategoriesByVillage[vid] = list.map((c) =>
          c.id === cid ? applyPatch(c) : c
        );
        break;
      }
    }
  }

  if (!updated) return null;

  if (name !== undefined) {
    if (prevNameLower && prevNameLower !== name.trim().toLowerCase()) {
      for (const vid of Object.keys(demoCategoriesByVillage)) {
        demoCategoriesByVillage[vid] = (demoCategoriesByVillage[vid] || []).map((c) =>
          String(c.name || '').trim().toLowerCase() === prevNameLower
            ? { ...c, name }
            : c
        );
      }
    }
    for (const vid of Object.keys(demoProductsByVillage)) {
      demoProductsByVillage[vid] = (demoProductsByVillage[vid] || []).map((p) =>
        p.category_id === cid ? { ...p, category_name: name } : p
      );
    }
    demoMasterProducts = demoMasterProducts.map((m) =>
      m.category_id === cid ? { ...m, category_name: name } : m
    );
  }

  return { ...updated };
}

export function reorderDemoCategories(orderedCategoryIds = []) {
  const orderById = new Map();
  orderedCategoryIds.forEach((id, idx) => {
    orderById.set(String(id), idx + 1);
  });

  const orderByName = new Map();
  for (const id of orderedCategoryIds) {
    const found = findDemoCategoryById(id);
    if (found) {
      orderByName.set(String(found.name || '').trim().toLowerCase(), orderById.get(id));
    }
  }

  let nextTail = orderedCategoryIds.length + 1;
  const assignOrder = (c) => {
    if (orderById.has(c.id)) {
      return { ...c, sort_order: orderById.get(c.id) };
    }
    const nameKey = String(c.name || '').trim().toLowerCase();
    if (orderByName.has(nameKey)) {
      return { ...c, sort_order: orderByName.get(nameKey) };
    }
    const assigned = { ...c, sort_order: nextTail };
    nextTail += 1;
    return assigned;
  };

  demoGlobalCategories = demoGlobalCategories.map(assignOrder);
  for (const vid of Object.keys(demoCategoriesByVillage)) {
    demoCategoriesByVillage[vid] = (demoCategoriesByVillage[vid] || []).map(assignOrder);
  }

  return getAllDemoCategories();
}

export function deleteDemoCategoryInStore(categoryId) {
  const cid = String(categoryId ?? '').trim();
  const target = findDemoCategoryById(cid);
  if (!target) return false;
  const targetNameLower = String(target.name || '').trim().toLowerCase();
  const deletedIds = new Set([cid]);

  demoGlobalCategories = demoGlobalCategories.filter((c) => c.id !== cid);
  for (const vid of Object.keys(demoCategoriesByVillage)) {
    const list = demoCategoriesByVillage[vid] || [];
    for (const c of list) {
      if (String(c.name || '').trim().toLowerCase() === targetNameLower) {
        deletedIds.add(c.id);
      }
    }
    demoCategoriesByVillage[vid] = list.filter((c) => !deletedIds.has(c.id));
  }

  // Re-number sort_order cleanly across remaining categories
  const ordered = getAllDemoCategories();
  const sortMap = new Map(ordered.map((c, idx) => [String(c.name || '').trim().toLowerCase(), idx + 1]));
  demoGlobalCategories = demoGlobalCategories.map((c) => ({
    ...c,
    sort_order: sortMap.get(String(c.name || '').trim().toLowerCase()) ?? c.sort_order,
  }));
  for (const vid of Object.keys(demoCategoriesByVillage)) {
    demoCategoriesByVillage[vid] = (demoCategoriesByVillage[vid] || []).map((c) => ({
      ...c,
      sort_order: sortMap.get(String(c.name || '').trim().toLowerCase()) ?? c.sort_order,
    }));
  }

  // ON DELETE SET NULL across all village products & master products referencing deleted category
  for (const vid of Object.keys(demoProductsByVillage)) {
    demoProductsByVillage[vid] = (demoProductsByVillage[vid] || []).map((p) =>
      deletedIds.has(p.category_id)
        ? { ...p, category_id: null, category_name: null }
        : p
    );
  }
  demoMasterProducts = demoMasterProducts.map((m) =>
    deletedIds.has(m.category_id)
      ? { ...m, category_id: null, category_name: null }
      : m
  );
  return true;
}

export function getDemoAdminProductsByVillageId(villageId) {
  const vid = String(villageId ?? '').trim();
  const catMap = new Map(
    [
      ...(demoCategoriesByVillage[vid] || []),
      ...demoGlobalCategories,
      ...getAllDemoCategories(),
    ].map((c) => [c.id, c.name])
  );
  const village = demoVillages.find((v) => v.id === vid);
  const kdkmpName = village ? (village.business_name || `KDKMP Desa ${village.name}`) : null;
  const villageName = village ? village.name : null;
  const list = demoProductsByVillage[vid] || [];
  return list
    .map((p) => {
      const limitCfg = normalizePurchaseLimitConfig(p);
      const hasPack = Boolean(p.pack_unit && Number(p.pack_qty) >= 2);
      const retailOnly =
        limitCfg.enabled || !hasPack
          ? true
          : p.retail_only !== undefined
            ? Boolean(p.retail_only)
            : Boolean(p.master_product_id);
      return {
        ...p,
        master_product_id: p.master_product_id ?? null,
        category_name: p.category_id ? (catMap.get(p.category_id) ?? null) : null,
        kdkmp_name: kdkmpName,
        village_name: villageName,
        pack_unit: !limitCfg.enabled && p.pack_unit ? String(p.pack_unit).trim() : null,
        pack_qty: !limitCfg.enabled && p.pack_unit && Number(p.pack_qty) >= 2 ? Math.round(Number(p.pack_qty)) : null,
        retail_only: retailOnly,
        purchase_limit_enabled: limitCfg.enabled,
        purchase_limit_identity: limitCfg.identity,
        purchase_limit_max_qty: limitCfg.maxQty,
        purchase_limit_period: limitCfg.period,
        purchase_limit_require_kk: limitCfg.requireKk,
      };
    })
    .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0) || a.name.localeCompare(b.name, 'id'));
}

export function getAllDemoAdminProducts() {
  const villageMap = new Map(demoVillages.map((v) => [v.id, v]));
  const allCategories = getAllDemoCategories();
  const catMap = new Map(allCategories.map((c) => [c.id, c.name]));

  const allProducts = [];
  for (const [vid, products] of Object.entries(demoProductsByVillage)) {
    const v = villageMap.get(vid);
    const kdkmpName = v ? (v.business_name || `KDKMP Desa ${v.name}`) : 'KDKMP';
    const villageName = v ? v.name : '';
    for (const p of products) {
      const limitCfg = normalizePurchaseLimitConfig(p);
      const hasPack = Boolean(p.pack_unit && Number(p.pack_qty) >= 2);
      const retailOnly =
        limitCfg.enabled || !hasPack
          ? true
          : p.retail_only !== undefined
            ? Boolean(p.retail_only)
            : Boolean(p.master_product_id);
      allProducts.push({
        ...p,
        master_product_id: p.master_product_id ?? null,
        category_name: p.category_id ? (catMap.get(p.category_id) ?? p.category_name ?? null) : null,
        kdkmp_name: kdkmpName,
        village_name: villageName,
        pack_unit: !limitCfg.enabled && p.pack_unit ? String(p.pack_unit).trim() : null,
        pack_qty: !limitCfg.enabled && p.pack_unit && Number(p.pack_qty) >= 2 ? Math.round(Number(p.pack_qty)) : null,
        retail_only: retailOnly,
        purchase_limit_enabled: limitCfg.enabled,
        purchase_limit_identity: limitCfg.identity,
        purchase_limit_max_qty: limitCfg.maxQty,
        purchase_limit_period: limitCfg.period,
        purchase_limit_require_kk: limitCfg.requireKk,
      });
    }
  }

  return allProducts.sort(
    (a, b) =>
      (a.kdkmp_name || '').localeCompare(b.kdkmp_name || '', 'id') ||
      (a.sort_order ?? 0) - (b.sort_order ?? 0) ||
      a.name.localeCompare(b.name, 'id')
  );
}

export function getDemoMasterProducts({ activeOnly = false } = {}) {
  const catMap = new Map(getAllDemoCategories().map((c) => [c.id, c.name]));
  const adoptedCounts = new Map();
  for (const prods of Object.values(demoProductsByVillage)) {
    for (const p of prods || []) {
      if (p?.master_product_id) {
        adoptedCounts.set(p.master_product_id, (adoptedCounts.get(p.master_product_id) || 0) + 1);
      }
    }
  }

  let list = demoMasterProducts;
  if (activeOnly) {
    list = list.filter((m) => m.is_active !== false);
  }

  return list
    .map((m) => ({
      ...m,
      category_name: m.category_id ? (catMap.get(m.category_id) ?? m.category_name ?? null) : null,
      adopted_count: adoptedCounts.get(m.id) || 0,
    }))
    .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0) || a.name.localeCompare(b.name, 'id'));
}

export function findDemoMasterProductById(masterProductId) {
  const mid = String(masterProductId ?? '').trim();
  if (!mid) return null;
  const found = demoMasterProducts.find((m) => m.id === mid);
  if (!found) return null;
  const catMap = new Map(getAllDemoCategories().map((c) => [c.id, c.name]));
  return {
    ...found,
    category_name: found.category_id ? (catMap.get(found.category_id) ?? found.category_name ?? null) : null,
  };
}

function normalizeDemoPackUnit({
  unit = 'pcs',
  pack_unit = null,
  pack_qty = null,
  purchase_limit_enabled = false,
} = {}) {
  const cleanUnit = String(unit || 'pcs').trim() || 'pcs';
  const rawPackUnit = pack_unit === undefined || pack_unit === null ? '' : String(pack_unit).trim();
  const hasPackQty = pack_qty !== undefined && pack_qty !== null && String(pack_qty).trim() !== '';

  if (purchase_limit_enabled) {
    if (rawPackUnit || hasPackQty) {
      throw new Error('Produk dengan batas pembelian KTP/KK hanya dapat dijual eceran.');
    }
    return { pack_unit: null, pack_qty: null };
  }

  if (!rawPackUnit && !hasPackQty) {
    return { pack_unit: null, pack_qty: null };
  }
  if (!rawPackUnit || !hasPackQty) {
    throw new Error('Satuan kemasan dan isi per kemasan harus diisi bersamaan.');
  }
  const parsedQty = Number(pack_qty);
  if (!Number.isFinite(parsedQty) || !Number.isInteger(parsedQty) || parsedQty < 2) {
    throw new Error('Isi per kemasan minimal 2.');
  }
  if (rawPackUnit.toLowerCase() === cleanUnit.toLowerCase()) {
    throw new Error('Satuan kemasan harus berbeda dari satuan eceran.');
  }
  return { pack_unit: rawPackUnit, pack_qty: parsedQty };
}

export function createDemoMasterProduct(payload = {}, { actorUserId = null } = {}) {
  const cleanBarcode = payload.barcode ? String(payload.barcode).trim() : null;
  if (cleanBarcode) {
    const dupBarcode = demoMasterProducts.some(
      (m) => m.barcode && m.barcode.trim().toLowerCase() === cleanBarcode.toLowerCase()
    );
    if (dupBarcode) {
      const err = new Error('Barcode sudah terdaftar pada Master Produk lain.');
      err.code = '23505';
      throw err;
    }
  }

  const cat = payload.category_id ? findDemoCategoryById(payload.category_id) : null;
  if (payload.category_id && !cat) {
    const err = new Error('Kategori tidak ditemukan.');
    err.code = '22023';
    throw err;
  }

  demoMasterProductSeq += 1;
  const maxSort = demoMasterProducts.reduce(
    (max, m) => Math.max(max, Number(m.sort_order ?? 0)),
    0
  );
  const nowIso = new Date().toISOString();
  const created = {
    id: `00000000-0000-4000-8500-${String(demoMasterProductSeq).padStart(12, '0')}`,
    category_id: payload.category_id || null,
    category_name: cat ? cat.name : null,
    name: String(payload.name ?? '').trim(),
    barcode: cleanBarcode,
    description: payload.description ? String(payload.description).trim() : null,
    price: Math.max(0, Math.round(Number(payload.price ?? 0))),
    original_price:
      payload.original_price !== null && payload.original_price !== undefined
        ? Math.round(Number(payload.original_price))
        : null,
    cost_price: Math.max(0, Math.round(Number(payload.cost_price ?? 0))),
    unit: String(payload.unit ?? 'pcs').trim() || 'pcs',
    ...normalizeDemoPackUnit({
      unit: payload.unit ?? 'pcs',
      pack_unit: payload.pack_unit,
      pack_qty: payload.pack_qty,
      purchase_limit_enabled: false,
    }),
    image_url: payload.image_url ? String(payload.image_url).trim() : null,
    is_active: payload.is_active === undefined ? true : Boolean(payload.is_active),
    sort_order: Number.isFinite(Number(payload.sort_order))
      ? Number(payload.sort_order)
      : maxSort + 1,
    created_by: actorUserId ? String(actorUserId) : SUPER_ADMIN_USER_ID,
    created_at: nowIso,
    updated_at: nowIso,
  };

  demoMasterProducts = [...demoMasterProducts, created];
  return findDemoMasterProductById(created.id);
}

export function updateDemoMasterProduct(masterProductId, patch = {}) {
  const mid = String(masterProductId ?? '').trim();
  const idx = demoMasterProducts.findIndex((m) => m.id === mid);
  if (idx === -1) {
    const err = new Error('Master Produk tidak ditemukan.');
    err.code = 'P0002';
    throw err;
  }

  const current = demoMasterProducts[idx];
  const nextBarcode =
    patch.barcode !== undefined
      ? (patch.barcode ? String(patch.barcode).trim() : null)
      : current.barcode;

  if (nextBarcode) {
    const dupBarcode = demoMasterProducts.some(
      (m) =>
        m.id !== mid &&
        m.barcode &&
        m.barcode.trim().toLowerCase() === nextBarcode.toLowerCase()
    );
    if (dupBarcode) {
      const err = new Error('Barcode sudah terdaftar pada Master Produk lain.');
      err.code = '23505';
      throw err;
    }
  }

  const nextCategoryId =
    patch.category_id !== undefined ? (patch.category_id || null) : current.category_id;
  let nextCategoryName = current.category_name;
  if (patch.category_id !== undefined) {
    if (!nextCategoryId) {
      nextCategoryName = null;
    } else {
      const cat = findDemoCategoryById(nextCategoryId);
      if (!cat) {
        const err = new Error('Kategori tidak ditemukan.');
        err.code = '22023';
        throw err;
      }
      nextCategoryName = cat.name;
    }
  }

  const nextPrice =
    patch.price !== undefined ? Math.max(0, Math.round(Number(patch.price))) : current.price;
  let nextOriginalPrice =
    patch.original_price !== undefined
      ? (patch.original_price !== null && patch.original_price !== ''
          ? Math.round(Number(patch.original_price))
          : null)
      : current.original_price;

  if (
    patch.original_price !== undefined &&
    nextOriginalPrice !== null &&
    nextOriginalPrice <= nextPrice
  ) {
    throw new Error('Harga coret harus lebih besar dari harga jual.');
  }
  if (
    patch.original_price === undefined &&
    nextOriginalPrice !== null &&
    nextOriginalPrice <= nextPrice
  ) {
    nextOriginalPrice = null;
  }

  const nextUnit =
    patch.unit !== undefined ? String(patch.unit || 'pcs').trim() || 'pcs' : current.unit;
  const normalizedPack =
    patch.pack_unit !== undefined || patch.pack_qty !== undefined || patch.unit !== undefined
      ? normalizeDemoPackUnit({
          unit: nextUnit,
          pack_unit: patch.pack_unit !== undefined ? patch.pack_unit : current.pack_unit,
          pack_qty: patch.pack_qty !== undefined ? patch.pack_qty : current.pack_qty,
          purchase_limit_enabled: false,
        })
      : {
          pack_unit: current.pack_unit ?? null,
          pack_qty: current.pack_qty ?? null,
        };

  const nowIso = new Date().toISOString();
  const updated = {
    ...current,
    ...(patch.name !== undefined ? { name: String(patch.name).trim() } : {}),
    ...(patch.description !== undefined
      ? { description: patch.description ? String(patch.description).trim() : null }
      : {}),
    unit: nextUnit,
    pack_unit: normalizedPack.pack_unit,
    pack_qty: normalizedPack.pack_qty,
    ...(patch.cost_price !== undefined
      ? { cost_price: Math.max(0, Math.round(Number(patch.cost_price))) }
      : {}),
    ...(patch.image_url !== undefined
      ? { image_url: patch.image_url ? String(patch.image_url).trim() : null }
      : {}),
    ...(patch.is_active !== undefined ? { is_active: Boolean(patch.is_active) } : {}),
    ...(patch.sort_order !== undefined && Number.isFinite(Number(patch.sort_order))
      ? { sort_order: Number(patch.sort_order) }
      : {}),
    category_id: nextCategoryId,
    category_name: nextCategoryName,
    barcode: nextBarcode,
    price: nextPrice,
    original_price: nextOriginalPrice,
    updated_at: nowIso,
  };

  demoMasterProducts = demoMasterProducts.map((m, i) => (i === idx ? updated : m));

  // Sinkronisasi ke seluruh produk KDKMP yang menautkan master_product_id ini
  for (const vid of Object.keys(demoProductsByVillage)) {
    const list = demoProductsByVillage[vid] || [];
    let changed = false;
    const nextList = list.map((p) => {
      if (p.master_product_id !== mid) return p;
      changed = true;
      return syncDemoProductStockStatus({
        ...p,
        name: updated.name,
        image_url: updated.image_url,
        category_id: updated.category_id,
        category_name: updated.category_name,
        unit: updated.unit,
        pack_unit: updated.pack_unit ?? null,
        pack_qty: updated.pack_qty ?? null,
        barcode: updated.barcode,
        description: updated.description,
        price: updated.price,
        original_price: updated.original_price,
        cost_price: updated.cost_price,
        updated_at: nowIso,
      });
    });
    if (changed) {
      demoProductsByVillage[vid] = nextList;
    }
  }

  return getDemoMasterProducts().find((m) => m.id === mid) || { ...updated };
}

export function adoptDemoMasterProduct({
  villageId,
  masterProductId,
  stock_qty = 0,
  min_stock = 0,
  track_stock = true,
  stock_status = 'ready',
  is_featured = false,
  retail_only = true,
  purchase_limit_enabled = false,
  purchase_limit_identity = 'ktp',
  purchase_limit_max_qty = 1,
  purchase_limit_period = 'daily',
  purchase_limit_require_kk = false,
  actorUserId = null,
} = {}) {
  const vid = String(villageId ?? '').trim();
  const mid = String(masterProductId ?? '').trim();
  if (!vid || !mid) {
    throw new Error('KDKMP dan Master Produk wajib diisi.');
  }

  const master = findDemoMasterProductById(mid);
  if (!master) {
    const err = new Error('Master Produk tidak ditemukan.');
    err.code = 'P0002';
    throw err;
  }
  if (master.is_active === false) {
    throw new Error('Master Produk sudah tidak aktif.');
  }

  const existingList = demoProductsByVillage[vid] || [];
  if (existingList.some((p) => p.master_product_id === mid)) {
    const err = new Error('Produk master ini sudah digunakan di KDKMP Anda.');
    err.code = '23505';
    throw err;
  }

  const parsedStockQty = Math.max(0, Math.floor(Number(stock_qty ?? 0) || 0));
  const parsedMinStock = Math.max(0, Math.floor(Number(min_stock ?? 0) || 0));
  const parsedTrackStock = track_stock === undefined ? true : Boolean(track_stock);
  const resolvedStatus = ['ready', 'pre-order', 'habis'].includes(String(stock_status || 'ready'))
    ? String(stock_status || 'ready')
    : 'ready';

  const maxSort = existingList.reduce(
    (max, p) => Math.max(max, Number(p.sort_order ?? 0)),
    0
  );
  const nowIso = new Date().toISOString();
  const suffix = `${Date.now().toString(16)}${Math.floor(Math.random() * 65536)
    .toString(16)
    .padStart(4, '0')}`.slice(-12);

  const limitCfg = normalizePurchaseLimitConfig({
    purchase_limit_enabled,
    purchase_limit_identity,
    purchase_limit_max_qty,
    purchase_limit_period,
    purchase_limit_require_kk,
  });
  const hasMasterPack = Boolean(
    master.pack_unit &&
      String(master.pack_unit).trim() &&
      master.pack_qty !== null &&
      master.pack_qty !== undefined &&
      Number(master.pack_qty) >= 2
  );
  const resolvedRetailOnly =
    limitCfg.enabled || !hasMasterPack
      ? true
      : retail_only !== undefined
        ? Boolean(retail_only)
        : true;

  const created = syncDemoProductStockStatus({
    id: `00000000-0000-4000-8600-${suffix}`,
    village_id: vid,
    master_product_id: master.id,
    category_id: master.category_id,
    category_name: master.category_name,
    name: master.name,
    barcode: master.barcode,
    description: master.description,
    price: master.price,
    original_price: master.original_price,
    cost_price: master.cost_price,
    unit: master.unit,
    pack_unit: master.pack_unit ?? null,
    pack_qty: master.pack_qty ?? null,
    retail_only: resolvedRetailOnly,
    stock_status: resolvedStatus,
    stock_qty: parsedStockQty,
    min_stock: parsedMinStock,
    track_stock: parsedTrackStock,
    image_url: master.image_url,
    is_featured: Boolean(is_featured),
    purchase_limit_enabled: limitCfg.enabled,
    purchase_limit_identity: limitCfg.identity,
    purchase_limit_max_qty: limitCfg.maxQty,
    purchase_limit_period: limitCfg.period,
    purchase_limit_require_kk: limitCfg.requireKk,
    sort_order: maxSort + 1,
    updated_at: nowIso,
  });

  demoProductsByVillage[vid] = [...existingList, created];

  if (created.track_stock && created.stock_qty > 0) {
    demoStockMovementSeq += 1;
    demoStockMovements = [
      {
        id: `00000000-0000-4000-8300-${String(demoStockMovementSeq).padStart(12, '0')}`,
        village_id: vid,
        product_id: created.id,
        movement_type: 'manual_adjust',
        qty_before: 0,
        qty_delta: created.stock_qty,
        qty_after: created.stock_qty,
        unit_cost: Number(created.cost_price ?? 0),
        ref_table: 'products',
        ref_id: created.id,
        note: 'Stok awal produk master',
        created_by: actorUserId ? String(actorUserId) : null,
        created_at: nowIso,
      },
      ...demoStockMovements,
    ];
  }

  return getDemoAdminProductsByVillageId(vid).find((p) => p.id === created.id) || { ...created };
}

export function setDemoAdminProductsByVillageId(villageId, products) {
  const vid = String(villageId ?? '').trim();
  if (!vid) return;
  demoProductsByVillage[vid] = products.map((p) => syncDemoProductStockStatus({ ...p }));
}

export function findDemoProductById(productId) {
  const pid = String(productId ?? '').trim();
  if (!pid) return null;
  for (const vid of Object.keys(demoProductsByVillage)) {
    const found = (demoProductsByVillage[vid] || []).find((p) => p.id === pid);
    if (found) return syncDemoProductStockStatus({ ...found });
  }
  return null;
}

export function adjustDemoProductStock(productId, newQty, note = '', { actorUserId = null } = {}) {
  const pid = String(productId ?? '').trim();
  if (!pid) {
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

  let existing = null;
  for (const vid of Object.keys(demoProductsByVillage)) {
    const found = (demoProductsByVillage[vid] || []).find((p) => p.id === pid);
    if (found) {
      existing = found;
      break;
    }
  }

  if (!existing) {
    throw new Error('Produk tidak ditemukan.');
  }

  const qtyBefore = Math.max(0, Math.floor(Number(existing.stock_qty ?? 0) || 0));
  const qtyDelta = parsedQty - qtyBefore;
  const cleanNote = String(note ?? '').trim() || null;

  const updated = syncDemoProductStockStatus({
    ...existing,
    stock_qty: parsedQty,
    updated_at: new Date().toISOString(),
  });

  demoProductsByVillage[existing.village_id] = (demoProductsByVillage[existing.village_id] || []).map(
    (p) => (p.id === pid ? updated : p)
  );

  demoStockMovementSeq += 1;
  const movement = {
    id: `00000000-0000-4000-8300-${String(demoStockMovementSeq).padStart(12, '0')}`,
    village_id: updated.village_id,
    product_id: updated.id,
    movement_type: 'manual_adjust',
    qty_before: qtyBefore,
    qty_delta: qtyDelta,
    qty_after: updated.stock_qty,
    unit_cost: Number(updated.cost_price ?? 0),
    ref_table: 'products',
    ref_id: updated.id,
    note: cleanNote,
    created_by: actorUserId ? String(actorUserId) : null,
    created_at: new Date().toISOString(),
  };

  demoStockMovements = [movement, ...demoStockMovements];

  return {
    product: { ...updated },
    movement: { ...movement },
  };
}

export function getDemoProductStockMovements(productId, limit = 50) {
  const pid = String(productId ?? '').trim();
  if (!pid) {
    throw new Error('ID produk wajib diisi.');
  }
  const safeLimit = Math.min(Math.max(Math.floor(Number(limit) || 50), 1), 200);
  return demoStockMovements
    .filter((m) => m.product_id === pid)
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
    .slice(0, safeLimit)
    .map((m) => ({ ...m }));
}

export function putDemoStorageObject(objectPath, meta) {
  const path = String(objectPath ?? '').trim();
  if (!path) return;
  demoStorageObjects.set(path, { ...meta, objectPath: path, createdAt: new Date().toISOString() });
}

export function getDemoStorageObject(objectPath) {
  const path = String(objectPath ?? '').trim();
  if (!path) return null;
  return demoStorageObjects.get(path) ?? null;
}

export function deleteDemoStorageObject(objectPath) {
  const path = String(objectPath ?? '').trim();
  if (!path) return false;
  return demoStorageObjects.delete(path);
}

export function listDemoStorageObjects(prefix = '') {
  const cleanPrefix = String(prefix ?? '').trim();
  const out = [];
  for (const [k, v] of demoStorageObjects.entries()) {
    if (!cleanPrefix || k.startsWith(cleanPrefix)) {
      out.push({ ...v });
    }
  }
  return out;
}

export function getAllDemoCategories() {
  return mergeUniqueDemoCategories([
    ...demoGlobalCategories,
    ...Object.values(demoCategoriesByVillage).flat(),
  ]);
}

export function getDemoProductUnits() {
  return [...demoProductUnits]
    .map((u) => ({ ...u }))
    .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0) || a.name.localeCompare(b.name, 'id'));
}

export function setDemoProductUnits(units) {
  demoProductUnits = Array.isArray(units) ? units.map((u) => ({ ...u })) : [];
  writePersistedDemoProductUnits(demoProductUnits);
}

export function findDemoProductUnitById(unitId) {
  const uid = String(unitId ?? '').trim();
  if (!uid) return null;
  const found = demoProductUnits.find((u) => u.id === uid);
  return found ? { ...found } : null;
}

export function createDemoProductUnit({ name, sort_order }) {
  const clean = String(name ?? '').trim();
  if (!clean) {
    throw new Error('Nama satuan wajib diisi.');
  }
  if (clean.length > 30) {
    throw new Error('Nama satuan maksimal 30 karakter.');
  }

  const duplicate = demoProductUnits.some(
    (u) => u.name.trim().toLowerCase() === clean.toLowerCase()
  );
  if (duplicate) {
    throw new Error('Satuan sudah terdaftar.');
  }

  const maxSort = demoProductUnits.reduce(
    (max, u) => Math.max(max, Number(u.sort_order ?? 0)),
    0
  );
  const nextSort = Number.isFinite(Number(sort_order)) ? Number(sort_order) : maxSort + 1;

  const created = {
    id: `unit-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    name: clean,
    sort_order: nextSort,
    created_at: new Date().toISOString(),
  };

  demoProductUnits = [...demoProductUnits, created];
  writePersistedDemoProductUnits(demoProductUnits);
  return { ...created };
}

export function updateDemoProductUnit(unitId, { name, sort_order }) {
  const uid = String(unitId ?? '').trim();
  const found = findDemoProductUnitById(uid);
  if (!found) {
    throw new Error('Satuan tidak ditemukan.');
  }

  const nextName = name !== undefined ? String(name).trim() : found.name;
  if (!nextName) {
    throw new Error('Nama satuan wajib diisi.');
  }
  if (nextName.length > 30) {
    throw new Error('Nama satuan maksimal 30 karakter.');
  }

  const duplicate = demoProductUnits.some(
    (u) => u.id !== uid && u.name.trim().toLowerCase() === nextName.toLowerCase()
  );
  if (duplicate) {
    throw new Error('Satuan sudah terdaftar.');
  }

  const nextSort = sort_order !== undefined ? Number(sort_order) : found.sort_order;

  const updated = {
    ...found,
    name: nextName,
    sort_order: Number.isFinite(nextSort) ? nextSort : found.sort_order,
  };

  demoProductUnits = demoProductUnits.map((u) => (u.id === uid ? updated : u));
  writePersistedDemoProductUnits(demoProductUnits);
  return { ...updated };
}

export function deleteDemoProductUnit(unitId) {
  const uid = String(unitId ?? '').trim();
  const found = findDemoProductUnitById(uid);
  if (!found) {
    throw new Error('Satuan tidak ditemukan.');
  }

  demoProductUnits = demoProductUnits
    .filter((u) => u.id !== uid)
    .map((u, idx) => ({ ...u, sort_order: idx + 1 }));
  writePersistedDemoProductUnits(demoProductUnits);
  return true;
}

export function moveDemoProductUnit(unitId, direction) {
  const uid = String(unitId ?? '').trim();
  const dir = String(direction ?? '').trim().toLowerCase();
  if (!uid || (dir !== 'up' && dir !== 'down')) {
    throw new Error('Parameter urutan tidak valid.');
  }

  const current = getDemoProductUnits();
  const idx = current.findIndex((u) => u.id === uid);
  if (idx === -1) {
    throw new Error('Satuan tidak ditemukan.');
  }

  const swapIdx = dir === 'up' ? idx - 1 : idx + 1;
  if (swapIdx < 0 || swapIdx >= current.length) {
    return current;
  }

  const next = [...current];
  const temp = next[idx];
  next[idx] = next[swapIdx];
  next[swapIdx] = temp;

  const reordered = next.map((u, i) => ({ ...u, sort_order: i + 1 }));
  demoProductUnits = reordered;
  writePersistedDemoProductUnits(demoProductUnits);
  return reordered;
}

// -------------------------------------------------------------
// S12: STATISTIK CHECKOUT WA & ORDER LOGS (DEMO DATA)
// -------------------------------------------------------------

export const DEMO_ORDER_LOGS_KEY = 'kdkmp:demo_order_logs';

export function getJakartaDateParts(dateInput = new Date()) {
  const d = dateInput instanceof Date ? dateInput : new Date(dateInput);
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(d);
  const year = parts.find((p) => p.type === 'year')?.value || '2026';
  const month = parts.find((p) => p.type === 'month')?.value || '11';
  const day = parts.find((p) => p.type === 'day')?.value || '09';
  return {
    dateString: `${year}-${month}-${day}`,
    dayLabel: `${day}/${month}`,
  };
}

export function generateInitialDemoOrderLogs(baseDate = new Date()) {
  const nowMs = baseDate.getTime();
  const dayMs = 24 * 60 * 60 * 1000;

  // Golokan products
  const pBerasPandan = GOLOKAN_PRODUCTS[0]; // 72000
  const pBerasIR64 = GOLOKAN_PRODUCTS[1];   // 62000
  const pTelurAyam = GOLOKAN_PRODUCTS[2];   // 28000
  const pMinyak2L = GOLOKAN_PRODUCTS[3];    // 35000
  const pGula1kg = GOLOKAN_PRODUCTS[4];     // 17500
  const pTepung = GOLOKAN_PRODUCTS[5];      // 12500

  // Sukorejo products
  const pRojolele = SUKOREJO_PRODUCTS[0];   // 71000
  const pMinyakKita = SUKOREJO_PRODUCTS[3]; // 16000

  const templates = [
    // Hari ini (0 days ago)
    { daysAgo: 0, hoursAgo: 2, villageId: GOLOKAN_VILLAGE_ID, items: [{ product_id: pBerasPandan.id, qty: 1, price: 72000 }, { product_id: pMinyak2L.id, qty: 1, price: 35000 }], delivery: 'Diantar', payment: 'COD' },
    { daysAgo: 0, hoursAgo: 4, villageId: GOLOKAN_VILLAGE_ID, items: [{ product_id: pTelurAyam.id, qty: 2, price: 28000 }, { product_id: pGula1kg.id, qty: 1, price: 17500 }], delivery: 'Ambil di Koperasi', payment: 'Transfer-QRIS' },
    { daysAgo: 0, hoursAgo: 6, villageId: GOLOKAN_VILLAGE_ID, items: [{ product_id: pBerasPandan.id, qty: 1, price: 72000 }], delivery: 'Diantar', payment: 'COD' },
    { daysAgo: 0, hoursAgo: 5, villageId: SUKOREJO_VILLAGE_ID, items: [{ product_id: pRojolele.id, qty: 1, price: 71000 }, { product_id: pMinyakKita.id, qty: 2, price: 16000 }], delivery: 'Diantar', payment: 'COD' },

    // 1 hari lalu
    { daysAgo: 1, hoursAgo: 3, villageId: GOLOKAN_VILLAGE_ID, items: [{ product_id: pBerasPandan.id, qty: 2, price: 72000 }], delivery: 'Diantar', payment: 'Transfer-QRIS' },
    { daysAgo: 1, hoursAgo: 7, villageId: GOLOKAN_VILLAGE_ID, items: [{ product_id: pMinyak2L.id, qty: 2, price: 35000 }, { product_id: pGula1kg.id, qty: 2, price: 17500 }], delivery: 'Diantar', payment: 'COD' },
    { daysAgo: 1, hoursAgo: 9, villageId: SUKOREJO_VILLAGE_ID, items: [{ product_id: pRojolele.id, qty: 1, price: 71000 }], delivery: 'Ambil di Koperasi', payment: 'COD' },

    // 2 hari lalu
    { daysAgo: 2, hoursAgo: 2, villageId: GOLOKAN_VILLAGE_ID, items: [{ product_id: pBerasIR64.id, qty: 1, price: 62000 }, { product_id: pTelurAyam.id, qty: 1, price: 28000 }], delivery: 'Diantar', payment: 'COD' },
    { daysAgo: 2, hoursAgo: 6, villageId: GOLOKAN_VILLAGE_ID, items: [{ product_id: pTepung.id, qty: 4, price: 12500 }], delivery: 'Ambil di Koperasi', payment: 'Transfer-QRIS' },
    { daysAgo: 2, hoursAgo: 8, villageId: SUKOREJO_VILLAGE_ID, items: [{ product_id: pMinyakKita.id, qty: 3, price: 16000 }], delivery: 'Diantar', payment: 'COD' },

    // 3 hari lalu
    { daysAgo: 3, hoursAgo: 4, villageId: GOLOKAN_VILLAGE_ID, items: [{ product_id: pBerasPandan.id, qty: 1, price: 72000 }, { product_id: pTelurAyam.id, qty: 2, price: 28000 }], delivery: 'Diantar', payment: 'COD' },
    { daysAgo: 3, hoursAgo: 8, villageId: GOLOKAN_VILLAGE_ID, items: [{ product_id: pMinyak2L.id, qty: 3, price: 35000 }], delivery: 'Diantar', payment: 'Transfer-QRIS' },

    // 4 hari lalu
    { daysAgo: 4, hoursAgo: 1, villageId: GOLOKAN_VILLAGE_ID, items: [{ product_id: pBerasPandan.id, qty: 1, price: 72000 }, { product_id: pGula1kg.id, qty: 2, price: 17500 }], delivery: 'Diantar', payment: 'COD' },
    { daysAgo: 4, hoursAgo: 5, villageId: GOLOKAN_VILLAGE_ID, items: [{ product_id: pBerasIR64.id, qty: 2, price: 62000 }], delivery: 'Diantar', payment: 'Transfer-QRIS' },
    { daysAgo: 4, hoursAgo: 9, villageId: SUKOREJO_VILLAGE_ID, items: [{ product_id: pRojolele.id, qty: 2, price: 71000 }], delivery: 'Diantar', payment: 'COD' },

    // 5 hari lalu
    { daysAgo: 5, hoursAgo: 3, villageId: GOLOKAN_VILLAGE_ID, items: [{ product_id: pTelurAyam.id, qty: 3, price: 28000 }], delivery: 'Ambil di Koperasi', payment: 'COD' },
    { daysAgo: 5, hoursAgo: 7, villageId: GOLOKAN_VILLAGE_ID, items: [{ product_id: pMinyak2L.id, qty: 1, price: 35000 }, { product_id: pTepung.id, qty: 2, price: 12500 }], delivery: 'Diantar', payment: 'COD' },

    // 6 hari lalu
    { daysAgo: 6, hoursAgo: 2, villageId: GOLOKAN_VILLAGE_ID, items: [{ product_id: pBerasPandan.id, qty: 1, price: 72000 }, { product_id: pMinyak2L.id, qty: 2, price: 35000 }], delivery: 'Diantar', payment: 'Transfer-QRIS' },
    { daysAgo: 6, hoursAgo: 6, villageId: GOLOKAN_VILLAGE_ID, items: [{ product_id: pGula1kg.id, qty: 3, price: 17500 }], delivery: 'Ambil di Koperasi', payment: 'COD' },
    { daysAgo: 6, hoursAgo: 8, villageId: SUKOREJO_VILLAGE_ID, items: [{ product_id: pRojolele.id, qty: 1, price: 71000 }, { product_id: pMinyakKita.id, qty: 1, price: 16000 }], delivery: 'Diantar', payment: 'COD' },

    // 8 - 28 hari lalu
    { daysAgo: 8, hoursAgo: 3, villageId: GOLOKAN_VILLAGE_ID, items: [{ product_id: pBerasPandan.id, qty: 2, price: 72000 }], delivery: 'Diantar', payment: 'COD' },
    { daysAgo: 10, hoursAgo: 5, villageId: GOLOKAN_VILLAGE_ID, items: [{ product_id: pMinyak2L.id, qty: 2, price: 35000 }, { product_id: pTelurAyam.id, qty: 2, price: 28000 }], delivery: 'Diantar', payment: 'Transfer-QRIS' },
    { daysAgo: 12, hoursAgo: 4, villageId: GOLOKAN_VILLAGE_ID, items: [{ product_id: pBerasIR64.id, qty: 1, price: 62000 }], delivery: 'Ambil di Koperasi', payment: 'COD' },
    { daysAgo: 14, hoursAgo: 6, villageId: SUKOREJO_VILLAGE_ID, items: [{ product_id: pRojolele.id, qty: 2, price: 71000 }], delivery: 'Diantar', payment: 'COD' },
    { daysAgo: 16, hoursAgo: 2, villageId: GOLOKAN_VILLAGE_ID, items: [{ product_id: pBerasPandan.id, qty: 1, price: 72000 }, { product_id: pGula1kg.id, qty: 1, price: 17500 }], delivery: 'Diantar', payment: 'COD' },
    { daysAgo: 18, hoursAgo: 7, villageId: GOLOKAN_VILLAGE_ID, items: [{ product_id: pTelurAyam.id, qty: 4, price: 28000 }], delivery: 'Diantar', payment: 'Transfer-QRIS' },
    { daysAgo: 20, hoursAgo: 3, villageId: GOLOKAN_VILLAGE_ID, items: [{ product_id: pMinyak2L.id, qty: 3, price: 35000 }], delivery: 'Diantar', payment: 'COD' },
    { daysAgo: 22, hoursAgo: 5, villageId: SUKOREJO_VILLAGE_ID, items: [{ product_id: pRojolele.id, qty: 1, price: 71000 }, { product_id: pMinyakKita.id, qty: 2, price: 16000 }], delivery: 'Diantar', payment: 'Transfer-QRIS' },
    { daysAgo: 25, hoursAgo: 4, villageId: GOLOKAN_VILLAGE_ID, items: [{ product_id: pBerasPandan.id, qty: 2, price: 72000 }], delivery: 'Diantar', payment: 'COD' },
    { daysAgo: 27, hoursAgo: 6, villageId: GOLOKAN_VILLAGE_ID, items: [{ product_id: pTepung.id, qty: 5, price: 12500 }], delivery: 'Ambil di Koperasi', payment: 'COD' },
    { daysAgo: 28, hoursAgo: 8, villageId: SUKOREJO_VILLAGE_ID, items: [{ product_id: pRojolele.id, qty: 1, price: 71000 }], delivery: 'Diantar', payment: 'COD' },
  ];

  return templates.map((t, idx) => {
    const timestamp = new Date(nowMs - t.daysAgo * dayMs - t.hoursAgo * 3600 * 1000).toISOString();
    const total = t.items.reduce((sum, it) => sum + it.qty * it.price, 0);
    return {
      id: `order-demo-${idx + 1}`,
      village_id: t.villageId,
      items: t.items,
      items_count: t.items.length,
      total,
      delivery_method: t.delivery,
      payment_method: t.payment,
      created_at: timestamp,
    };
  });
}

let demoOrderLogs = null;

function readPersistedDemoOrderLogs() {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const raw = window.localStorage.getItem(DEMO_ORDER_LOGS_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // ignore
  }
  return null;
}

function writePersistedDemoOrderLogs(logs) {
  demoOrderLogs = logs;
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      if (logs) {
        window.localStorage.setItem(DEMO_ORDER_LOGS_KEY, JSON.stringify(logs));
      } else {
        window.localStorage.removeItem(DEMO_ORDER_LOGS_KEY);
      }
    }
  } catch {
    // ignore
  }
}

export function getDemoOrderLogs() {
  if (demoOrderLogs) return demoOrderLogs;
  const persisted = readPersistedDemoOrderLogs();
  if (persisted) {
    demoOrderLogs = persisted;
    return demoOrderLogs;
  }
  demoOrderLogs = generateInitialDemoOrderLogs();
  return demoOrderLogs;
}

export function resetDemoOrderLogs() {
  writePersistedDemoOrderLogs(null);
  demoOrderLogs = generateInitialDemoOrderLogs();
  return demoOrderLogs;
}

export function recordDemoOrderLog({
  villageId,
  items,
  itemsCount,
  total,
  deliveryMethod,
  paymentMethod,
}) {
  const safeItems = Array.isArray(items)
    ? items.map((it) => ({
        product_id: String(it.product_id ?? it.productId ?? it.id ?? '').trim(),
        qty: Math.max(1, Math.round(Number(it.qty) || 1)),
        price: Math.max(0, Math.round(Number(it.price) || 0)),
      }))
    : [];

  const newLog = {
    id: `orderlog-demo-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    village_id: String(villageId).trim(),
    items: safeItems,
    items_count: Math.min(100, Math.max(1, Number(itemsCount) || safeItems.length || 1)),
    total: Math.max(0, Math.round(Number(total) || 0)),
    delivery_method: String(deliveryMethod || 'Diantar').trim(),
    payment_method: String(paymentMethod || 'COD').trim(),
    created_at: new Date().toISOString(),
  };

  const current = getDemoOrderLogs();
  const next = [newLog, ...current];
  writePersistedDemoOrderLogs(next);
  return newLog;
}

export function getDemoVillageStats(
  villageId,
  days = 7,
  { isSuperAdmin = false, now = new Date() } = {}
) {
  const vDays = Math.max(1, Number(days) || 7);
  const nowMs = now.getTime();
  const dayMs = 24 * 60 * 60 * 1000;

  const todayParts = getJakartaDateParts(now);
  const startParts = getJakartaDateParts(new Date(nowMs - (vDays - 1) * dayMs));
  const startDateStr = startParts.dateString;

  const allOrders = getDemoOrders({ isSuperAdmin: true });
  const matchingOrders = allOrders.filter((order) => {
    if (!isSuperAdmin && villageId && order.village_id !== villageId) {
      return false;
    }
    const orderChannel = String(order.channel || 'catalog_wa').trim().toLowerCase();
    if (orderChannel !== 'catalog_wa') {
      return false;
    }
    if (order.status === 'cancelled') {
      return false;
    }
    const orderDateParts = getJakartaDateParts(new Date(order.created_at));
    return (
      orderDateParts.dateString >= startDateStr &&
      orderDateParts.dateString <= todayParts.dateString
    );
  });

  const checkoutCount = matchingOrders.length;
  const totalValue = matchingOrders.reduce((sum, order) => sum + Number(order.total || 0), 0);
  const averageValue = checkoutCount > 0 ? Math.round(totalValue / checkoutCount) : 0;

  // Top 5 Produk
  const productTotals = new Map();
  const allProducts = getAllDemoAdminProducts();
  for (const order of matchingOrders) {
    if (Array.isArray(order.items)) {
      for (const it of order.items) {
        const pid = String(it.product_id ?? it.productId ?? '');
        const qty = Number(it.qty) || 0;
        const price = Number(it.price) || 0;
        const cur = productTotals.get(pid) || {
          product_id: pid,
          qty: 0,
          total_value: 0,
        };
        cur.qty += qty;
        cur.total_value += qty * price;
        productTotals.set(pid, cur);
      }
    }
  }

  const topProducts = Array.from(productTotals.values())
    .map((item) => {
      const found = allProducts.find((p) => p.id === item.product_id);
      return {
        ...item,
        name: found ? found.name : 'Produk Tidak Diketahui',
      };
    })
    .sort((a, b) => b.qty - a.qty || b.total_value - a.total_value)
    .slice(0, 5);

  // Daily stats untuk grafik batang solid primary
  const dailyMap = new Map();
  for (let i = vDays - 1; i >= 0; i--) {
    const d = new Date(nowMs - i * dayMs);
    const parts = getJakartaDateParts(d);
    dailyMap.set(parts.dateString, {
      date: parts.dateString,
      day_label: parts.dayLabel,
      checkout_count: 0,
      total_value: 0,
    });
  }

  for (const order of matchingOrders) {
    const parts = getJakartaDateParts(new Date(order.created_at));
    const entry = dailyMap.get(parts.dateString);
    if (entry) {
      entry.checkout_count += 1;
      entry.total_value += Number(order.total || 0);
    }
  }

  const dailyStats = Array.from(dailyMap.values());

  // Agregat per Koperasi & per Kecamatan (super admin)
  const byVillageMap = new Map();
  const villages = getDemoVillages();
  const subdistricts = getDemoSubdistricts();

  for (const order of matchingOrders) {
    const vid = order.village_id;
    const cur = byVillageMap.get(vid) || { checkout_count: 0, total_value: 0 };
    cur.checkout_count += 1;
    cur.total_value += Number(order.total || 0);
    byVillageMap.set(vid, cur);
  }

  const byVillage = villages
    .filter((v) => (isSuperAdmin ? v.is_active || byVillageMap.has(v.id) : v.id === villageId))
    .map((v) => {
      const stats = byVillageMap.get(v.id) || { checkout_count: 0, total_value: 0 };
      const sub = subdistricts.find((s) => s.id === v.subdistrict_id);
      return {
        village_id: v.id,
        village_name: v.business_name || v.name,
        village_type: v.type,
        village_slug: v.slug,
        subdistrict_name: sub ? sub.name : '',
        subdistrict_slug: sub ? sub.slug : '',
        checkout_count: stats.checkout_count,
        total_value: stats.total_value,
      };
    })
    .sort(
      (a, b) =>
        b.total_value - a.total_value ||
        b.checkout_count - a.checkout_count ||
        a.village_name.localeCompare(b.village_name)
    );

  const bySubdistrictMap = new Map();
  for (const item of byVillage) {
    const subName = item.subdistrict_name;
    if (!subName) continue;
    const cur = bySubdistrictMap.get(subName) || {
      subdistrict_id: item.subdistrict_slug,
      subdistrict_name: subName,
      subdistrict_slug: item.subdistrict_slug,
      checkout_count: 0,
      total_value: 0,
    };
    cur.checkout_count += item.checkout_count;
    cur.total_value += item.total_value;
    bySubdistrictMap.set(subName, cur);
  }

  const bySubdistrict = Array.from(bySubdistrictMap.values()).sort(
    (a, b) =>
      b.total_value - a.total_value ||
      b.checkout_count - a.checkout_count ||
      a.subdistrict_name.localeCompare(b.subdistrict_name)
  );

  return {
    period_days: vDays,
    summary: {
      checkout_count: checkoutCount,
      total_value: totalValue,
      average_value: averageValue,
    },
    top_products: topProducts,
    daily_stats: dailyStats,
    by_village: byVillage,
    by_subdistrict: bySubdistrict,
  };
}

// -------------------------------------------------------------
// S14: CRUD TRANSAKSI / ORDERS (DEMO DATA)
// -------------------------------------------------------------

export const DEMO_ORDERS_KEY = 'kdkmp:demo_orders';

export function generateInitialDemoOrders(baseDate = new Date()) {
  const nowMs = baseDate.getTime();
  const dayMs = 24 * 60 * 60 * 1000;

  const pBerasPandan = GOLOKAN_PRODUCTS[0];
  const pBerasIR64 = GOLOKAN_PRODUCTS[1];
  const pTelurAyam = GOLOKAN_PRODUCTS[2];
  const pMinyak2L = GOLOKAN_PRODUCTS[3];
  const pGula1kg = GOLOKAN_PRODUCTS[4];

  const pRojolele = SUKOREJO_PRODUCTS[0];
  const pMinyakKita = SUKOREJO_PRODUCTS[3];

  const rawOrders = [
    {
      id: 'order-demo-1',
      order_number: 'ORD-20261111-001',
      village_id: GOLOKAN_VILLAGE_ID,
      customer_name: 'Ibu Siti Aminah',
      customer_phone: '081234567890',
      customer_address: 'RT 03 RW 02 No. 15, Dusun Krajan',
      delivery_method: 'Diantar',
      payment_method: 'COD',
      items: [
        { product_id: pBerasPandan.id, name: pBerasPandan.name, qty: 1, price: pBerasPandan.price, unit: pBerasPandan.unit },
        { product_id: pMinyak2L.id, name: pMinyak2L.name, qty: 1, price: pMinyak2L.price, unit: pMinyak2L.unit },
      ],
      note: 'Tolong diantar sebelum jam 12 siang',
      status: 'pending',
      daysAgo: 0,
      hoursAgo: 0,
    },
    {
      id: 'order-demo-2',
      order_number: 'ORD-20261111-002',
      village_id: GOLOKAN_VILLAGE_ID,
      customer_name: 'Pak Budi Santoso',
      customer_phone: '081398765432',
      customer_address: 'RT 01 RW 01 Depan Masjid Jami',
      delivery_method: 'Ambil di Koperasi',
      payment_method: 'Transfer-QRIS',
      items: [
        { product_id: pTelurAyam.id, name: pTelurAyam.name, qty: 2, price: pTelurAyam.price, unit: pTelurAyam.unit },
        { product_id: pGula1kg.id, name: pGula1kg.name, qty: 1, price: pGula1kg.price, unit: pGula1kg.unit },
      ],
      note: '',
      status: 'processing',
      daysAgo: 0,
      hoursAgo: 3,
    },
    {
      id: 'order-demo-3',
      order_number: 'ORD-20261110-003',
      village_id: GOLOKAN_VILLAGE_ID,
      customer_name: 'Ibu Rahmawati',
      customer_phone: '082155554321',
      customer_address: 'Dusun Golokan Krajan Gang 2 No. 8',
      delivery_method: 'Diantar',
      payment_method: 'COD',
      items: [
        { product_id: pMinyak2L.id, name: pMinyak2L.name, qty: 2, price: pMinyak2L.price, unit: pMinyak2L.unit },
      ],
      note: 'Titip di teras jika belum ada orang',
      status: 'completed',
      daysAgo: 1,
      hoursAgo: 4,
    },
    {
      id: 'order-demo-4',
      order_number: 'ORD-20261109-004',
      village_id: GOLOKAN_VILLAGE_ID,
      customer_name: 'Pak Joko Susilo',
      customer_phone: '085611223344',
      customer_address: 'RT 04 RW 02 Gang Mawar',
      delivery_method: 'Diantar',
      payment_method: 'COD',
      items: [
        { product_id: pBerasIR64.id, name: pBerasIR64.name, qty: 1, price: pBerasIR64.price, unit: pBerasIR64.unit },
      ],
      note: 'Dibatalkan pembeli via konfirmasi WhatsApp',
      status: 'cancelled',
      daysAgo: 2,
      hoursAgo: 6,
    },
    {
      id: 'order-demo-5',
      order_number: 'ORD-20261111-005',
      village_id: SUKOREJO_VILLAGE_ID,
      customer_name: 'Ibu Dewi Sartika',
      customer_phone: '081288997766',
      customer_address: 'Dusun Sukorejo Timur RT 02 RW 01',
      delivery_method: 'Diantar',
      payment_method: 'COD',
      items: [
        { product_id: pRojolele.id, name: pRojolele.name, qty: 1, price: pRojolele.price, unit: pRojolele.unit },
      ],
      note: '',
      status: 'pending',
      daysAgo: 0,
      hoursAgo: 2,
    },
    {
      id: 'order-demo-6',
      order_number: 'ORD-20261110-006',
      village_id: SUKOREJO_VILLAGE_ID,
      customer_name: 'Pak Agus Setiawan',
      customer_phone: '081344556677',
      customer_address: 'RT 05 RW 01 Barat Lapangan',
      delivery_method: 'Ambil di Koperasi',
      payment_method: 'Transfer-QRIS',
      items: [
        { product_id: pMinyakKita.id, name: pMinyakKita.name, qty: 3, price: pMinyakKita.price, unit: pMinyakKita.unit },
      ],
      note: 'Diambil sore hari jam 5',
      status: 'completed',
      daysAgo: 1,
      hoursAgo: 5,
    },
    {
      id: 'order-demo-7',
      order_number: 'ORD-20261108-007',
      village_id: GOLOKAN_VILLAGE_ID,
      customer_name: 'Ibu Nurul Hidayah',
      customer_phone: '085799881122',
      customer_address: 'RT 02 RW 03 Dekat Balai Desa',
      delivery_method: 'Diantar',
      payment_method: 'COD',
      items: [
        { product_id: pBerasPandan.id, name: pBerasPandan.name, qty: 2, price: pBerasPandan.price, unit: pBerasPandan.unit },
      ],
      note: '',
      status: 'completed',
      daysAgo: 3,
      hoursAgo: 7,
    },
    {
      id: 'order-demo-8',
      order_number: 'ORD-20261107-008',
      village_id: GOLOKAN_VILLAGE_ID,
      customer_name: 'Pak Slamet Riyadi',
      customer_phone: '082233445566',
      customer_address: 'RT 01 RW 02 Depan Kantor Pos',
      delivery_method: 'Diantar',
      payment_method: 'Transfer-QRIS',
      items: [
        { product_id: pTelurAyam.id, name: pTelurAyam.name, qty: 3, price: pTelurAyam.price, unit: pTelurAyam.unit },
      ],
      note: '',
      status: 'completed',
      daysAgo: 4,
      hoursAgo: 2,
    },
    {
      id: 'order-demo-9',
      order_number: 'ORD-20261111-009',
      village_id: GOLOKAN_VILLAGE_ID,
      channel: 'kopdes',
      customer_name: 'Ibu Sulastri',
      customer_phone: '081234500009',
      customer_address: 'RT 02 RW 01 Desa Golokan',
      delivery_method: 'Ambil di Koperasi',
      payment_method: 'Tunai',
      items: [
        { product_id: pBerasPandan.id, name: pBerasPandan.name, qty: 1, price: pBerasPandan.price, unit: pBerasPandan.unit },
        { product_id: pGula1kg.id, name: pGula1kg.name, qty: 2, price: pGula1kg.price, unit: pGula1kg.unit },
      ],
      note: 'Diambil di koperasi',
      status: 'completed',
      daysAgo: 0,
      hoursAgo: 2,
    },
    {
      id: 'order-demo-10',
      order_number: 'ORD-20261110-010',
      village_id: SUKOREJO_VILLAGE_ID,
      channel: 'kopdes',
      customer_name: 'Pak Hendro',
      customer_phone: '081234500010',
      customer_address: 'RT 03 RW 02 Desa Sukorejo',
      delivery_method: 'Ambil di Koperasi',
      payment_method: 'Transfer-QRIS',
      items: [
        { product_id: pRojolele.id, name: pRojolele.name, qty: 2, price: pRojolele.price, unit: pRojolele.unit },
      ],
      note: 'Pembayaran QRIS KDKMP',
      status: 'completed',
      daysAgo: 1,
      hoursAgo: 3,
    },
  ];

  const productCostLookup = new Map(
    [...GOLOKAN_PRODUCTS, ...SUKOREJO_PRODUCTS].map((p) => [
      p.id,
      Math.max(0, Math.round(Number(p.cost_price ?? 0) || 0)),
    ])
  );

  return rawOrders.map((o) => {
    const timestamp = new Date(nowMs - o.daysAgo * dayMs - o.hoursAgo * 3600 * 1000).toISOString();
    const channel = o.channel || 'catalog_wa';
    const isCompletedOrPos = o.status === 'completed' || channel === 'pos';
    const enrichedItems = (o.items || []).map((it) => {
      const unitCost = productCostLookup.get(it.product_id) ?? 0;
      return {
        ...it,
        cost_price: isCompletedOrPos ? unitCost : (it.cost_price ?? 0),
      };
    });
    const subtotal = enrichedItems.reduce((sum, it) => sum + it.qty * it.price, 0);
    const deliveryFee = Math.max(0, Math.round(Number(o.delivery_fee ?? 0) || 0));
    const discountAmount = Math.max(0, Math.round(Number(o.discount_amount ?? 0) || 0));
    const total = Math.max(0, subtotal - discountAmount + deliveryFee);
    const costTotal = isCompletedOrPos
      ? enrichedItems.reduce((sum, it) => sum + it.qty * (Number(it.cost_price) || 0), 0)
      : 0;
    const isCashPos = channel === 'pos' && o.payment_method === 'Tunai';

    return {
      id: o.id,
      order_number: o.order_number,
      village_id: o.village_id,
      channel,
      shift_id: null,
      customer_name: o.customer_name,
      customer_phone: o.customer_phone,
      customer_address: o.customer_address,
      delivery_method: o.delivery_method,
      payment_method: o.payment_method,
      items: enrichedItems,
      items_count: enrichedItems.length,
      subtotal,
      discount_amount: discountAmount,
      delivery_fee: deliveryFee,
      total,
      cash_tendered: isCashPos ? total : null,
      change_amount: 0,
      payment_status: o.status === 'completed' ? 'paid' : 'unpaid',
      cost_total: costTotal,
      stock_deducted: o.status === 'completed' || channel === 'pos',
      note: o.note,
      status: o.status,
      created_at: timestamp,
      updated_at: timestamp,
    };
  });
}

let demoOrders = null;

function readPersistedDemoOrders() {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const raw = window.localStorage.getItem(DEMO_ORDERS_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // ignore
  }
  return null;
}

function writePersistedDemoOrders(orders) {
  demoOrders = orders;
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      if (orders) {
        window.localStorage.setItem(DEMO_ORDERS_KEY, JSON.stringify(orders));
      } else {
        window.localStorage.removeItem(DEMO_ORDERS_KEY);
      }
    }
  } catch {
    // ignore
  }
}

export function getDemoOrders({
  villageId = null,
  status = 'all',
  channel = 'all',
  search = '',
  isSuperAdmin = false,
} = {}) {
  if (!demoOrders) {
    const persisted = readPersistedDemoOrders();
    demoOrders = persisted || generateInitialDemoOrders();

    // Sinkronisasi data awal transaksi terdahulu dari order_logs seed (bukan runtime orderlog-demo-*)
    const logs = getDemoOrderLogs();
    const existingOrderIds = new Set(demoOrders.map((o) => o.id));
    let hasNew = false;
    for (const log of logs) {
      if (/^order-demo-\d+$/.test(String(log.id || '')) && !existingOrderIds.has(log.id)) {
        const dt = log.created_at ? new Date(log.created_at) : new Date();
        const dateStr = dt.toISOString().slice(0, 10).replace(/-/g, '');
        const code = String(log.id).slice(-4).toUpperCase();
        demoOrders.push({
          id: log.id,
          order_number: `ORD-${dateStr}-${code}`,
          village_id: log.village_id,
          channel: 'catalog_wa',
          shift_id: null,
          customer_name: 'Pelanggan WA',
          customer_phone: '',
          customer_address: log.delivery_method === 'Diantar' ? 'Alamat via WhatsApp' : '',
          delivery_method: log.delivery_method || 'Diantar',
          payment_method: log.payment_method || 'COD',
          items: log.items || [],
          items_count: log.items_count || 1,
          subtotal: log.total || 0,
          discount_amount: 0,
          delivery_fee: 0,
          total: log.total || 0,
          cash_tendered: null,
          change_amount: 0,
          payment_status: 'unpaid',
          cost_total: 0,
          stock_deducted: false,
          note: 'Riwayat checkout WhatsApp',
          status: 'pending',
          created_at: log.created_at,
          updated_at: log.created_at,
        });
        existingOrderIds.add(log.id);
        hasNew = true;
      }
    }
    if (hasNew) {
      writePersistedDemoOrders(demoOrders);
    }
  }

  let list = [...demoOrders];

  // Isolasi Koperasi: Jika bukan Super Admin atau jika villageId ditentukan
  if (!isSuperAdmin) {
    if (!villageId) return [];
    list = list.filter((o) => o.village_id === villageId);
  } else if (villageId) {
    list = list.filter((o) => o.village_id === villageId);
  }

  // Filter status
  if (status && status !== 'all') {
    list = list.filter((o) => o.status === status);
  }

  // Filter sumber order (channel)
  if (channel && channel !== 'all') {
    list = list.filter(
      (o) => String(o.channel || 'catalog_wa').trim().toLowerCase() === channel
    );
  }

  // Filter search
  if (search && String(search).trim()) {
    const q = String(search).trim().toLowerCase();
    list = list.filter(
      (o) =>
        o.customer_name.toLowerCase().includes(q) ||
        o.order_number.toLowerCase().includes(q) ||
        (o.customer_phone && o.customer_phone.includes(q)) ||
        (o.customer_nik && o.customer_nik.includes(q)) ||
        (o.customer_kk && o.customer_kk.includes(q))
    );
  }

  // Urutkan tanggal terbaru
  return list.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
}

function normalizeDemoOrderItemsWithPacks(villageId, rawItems = []) {
  const vid = String(villageId || '').trim();
  const prods = demoProductsByVillage[vid] || [];
  const prodById = new Map(prods.map((p) => [p.id, p]));
  if (!Array.isArray(rawItems)) return [];

  return rawItems.map((it) => {
    const pid = String(it.product_id ?? it.productId ?? it.id ?? '').trim();
    const qty = Math.max(1, Math.round(Number(it.qty) || 1));
    const prod = prodById.get(pid) || null;
    if (!prod) {
      const factor = Math.max(1, Math.round(Number(it.conversion_factor ?? 1) || 1));
      const cleanUnit = String(it.unit || 'pcs').trim() || 'pcs';
      const baseUnit = String(it.base_unit || cleanUnit).trim() || cleanUnit;
      const item = {
        product_id: pid,
        name: String(it.name || 'Produk').trim(),
        qty,
        price: Math.max(0, Math.round(Number(it.price) || 0)),
        unit: cleanUnit,
      };
      if (factor > 1) {
        item.conversion_factor = factor;
        item.base_qty = qty * factor;
        item.base_unit = baseUnit;
      }
      return item;
    }

    const limitCfg = normalizePurchaseLimitConfig(prod);
    const reqUnit = String(it.unit || '').trim();
    const prodPackUnit = String(prod.pack_unit || '').trim();
    const hasPack = Boolean(
      prodPackUnit &&
        prod.pack_qty !== null &&
        prod.pack_qty !== undefined &&
        Number(prod.pack_qty) >= 2
    );
    const reqFactor = Math.max(1, Math.round(Number(it.conversion_factor ?? 1) || 1));
    const wantsPack =
      (hasPack && reqUnit && reqUnit.toLowerCase() === prodPackUnit.toLowerCase()) ||
      (reqFactor > 1 &&
        (!hasPack || !reqUnit || reqUnit.toLowerCase() === prodPackUnit.toLowerCase()));
    if (
      limitCfg.enabled &&
      ((prodPackUnit && reqUnit && reqUnit.toLowerCase() === prodPackUnit.toLowerCase()) ||
        reqFactor > 1)
    ) {
      throw new Error(
        `Produk bersubsidi ${prod.name} hanya dapat dibeli secara eceran (${prod.unit || 'pcs'}).`
      );
    }

    const isRetailOnly =
      prod.retail_only !== undefined
        ? Boolean(prod.retail_only)
        : Boolean(prod.master_product_id);
    if (isRetailOnly && (wantsPack || reqFactor > 1)) {
      throw new Error(
        `Produk ${prod.name} hanya dijual eceran (${prod.unit || 'pcs'}) oleh KDKMP ini.`
      );
    }

    const sale = resolveProductSaleUnit(prod, reqUnit, {
    allowWhenLimited: false,
    allowWhenRetailOnly: true,
  });
    const baseItem = {
      product_id: pid,
      name: String(it.name || prod.name || 'Produk').trim(),
      qty,
      price: sale.isPack
        ? sale.price
        : it.price !== undefined && it.price !== null && Number.isFinite(Number(it.price))
          ? Math.max(0, Math.round(Number(it.price)))
          : sale.price,
      unit: sale.isPack ? sale.unit : (reqUnit || sale.baseUnit),
    };
    if (sale.conversionFactor > 1) {
      baseItem.conversion_factor = sale.conversionFactor;
      baseItem.base_qty = qty * sale.conversionFactor;
      baseItem.base_unit = sale.baseUnit;
    }
    return baseItem;
  });
}

export function createDemoOrder({
  villageId,
  channel = 'catalog_wa',
  customerName,
  customerPhone = '',
  customerAddress = '',
  customerNik = '',
  customerKk = '',
  deliveryMethod,
  paymentMethod = 'COD',
  items = [],
  itemsCount,
  total,
  note = '',
  status = 'pending',
  orderNumber,
  createdAt = null,
}) {
  if (!villageId) {
    throw new Error('ID Koperasi wajib diisi.');
  }

  const cleanNik = sanitizeDigitId(customerNik, 16);
  const cleanKk = sanitizeDigitId(customerKk, 16);
  const resolvedCreatedAt = createdAt ? new Date(createdAt).toISOString() : new Date().toISOString();

  const safeItems = normalizeDemoOrderItemsWithPacks(villageId, items);

  const computedTotal = total !== undefined
    ? Math.max(0, Math.round(Number(total) || 0))
    : safeItems.reduce((sum, it) => sum + it.qty * it.price, 0);

  const totalQty = safeItems.reduce((sum, it) => sum + it.qty, 0);
  const safeCount = Math.max(1, Math.round(Number(itemsCount) || totalQty || 1));
  const now = new Date();
  const dateStr = now.toISOString().slice(0, 10).replace(/-/g, '');
  const randCode = Math.random().toString(36).substring(2, 6).toUpperCase();
  const num = orderNumber || `ORD-${dateStr}-${randCode}`;

  const safeChannel = ['catalog_wa', 'kopdes', 'pos'].includes(
    String(channel || '').trim().toLowerCase()
  )
    ? String(channel).trim().toLowerCase()
    : 'catalog_wa';

  const safeCustomerName = String(customerName || '').trim() || 'Pelanggan Umum';
  const safeDeliveryMethod =
    String(deliveryMethod || '').trim() ||
    (safeChannel === 'kopdes' ? 'Ambil di Koperasi' : 'Diantar');

  const newOrder = {
    id: `order-demo-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    order_number: num,
    village_id: String(villageId).trim(),
    channel: safeChannel,
    shift_id: null,
    customer_name: safeCustomerName,
    customer_phone: String(customerPhone || '').trim(),
    customer_address: String(customerAddress || '').trim(),
    customer_nik: isValidNik(cleanNik) ? cleanNik : null,
    customer_kk: isValidKk(cleanKk) ? cleanKk : null,
    delivery_method: safeDeliveryMethod,
    payment_method: String(paymentMethod || 'COD').trim(),
    items: safeItems,
    items_count: safeCount,
    subtotal: computedTotal,
    discount_amount: 0,
    delivery_fee: 0,
    total: computedTotal,
    cash_tendered: null,
    change_amount: 0,
    payment_status: status === 'completed' ? 'paid' : 'unpaid',
    cost_total: 0,
    stock_deducted: false,
    note: String(note || '').trim(),
    status: ORDER_STATUSES.includes(status) ? status : 'pending',
    created_at: resolvedCreatedAt,
    updated_at: resolvedCreatedAt,
  };

  const current = getDemoOrders({ isSuperAdmin: true });
  const next = [newOrder, ...current];
  writePersistedDemoOrders(next);
  return newOrder;
}

export function getDemoOrderById(
  orderId,
  { isSuperAdmin = false, villageId = null } = {}
) {
  if (!orderId) return null;
  const all = getDemoOrders({ isSuperAdmin: true });
  const found = all.find((o) => o.id === orderId);
  if (!found) return null;
  if (!isSuperAdmin && villageId && found.village_id !== villageId) {
    return null;
  }
  return found;
}

function assertDemoOrderMutable(
  existing,
  { isSuperAdmin = false, villageId = null } = {},
  actionLabel = 'mengelola',
  { allowCompletedEdit = false } = {}
) {
  if (isSuperAdmin) {
    throw new Error('Akses ditolak. Super Admin hanya memiliki akses baca untuk transaksi.');
  }
  if (villageId && existing.village_id !== villageId) {
    throw new Error(`Akses ditolak. Manager hanya dapat ${actionLabel} transaksi koperasinya.`);
  }
  if (allowCompletedEdit) {
    if (existing.status === 'cancelled') {
      throw new Error('Transaksi yang sudah dibatalkan tidak dapat diubah.');
    }
    return;
  }
  if (existing.status === 'completed' || existing.status === 'cancelled') {
    throw new Error('Transaksi yang sudah selesai atau dibatalkan tidak dapat diubah atau dihapus.');
  }
}

function appendDemoStockMovement({
  villageId,
  product,
  movementType,
  qtyBefore,
  qtyDelta,
  qtyAfter,
  unitCost = null,
  refTable,
  refId,
  note = null,
  actorUserId = null,
}) {
  demoStockMovementSeq += 1;
  const resolvedUnitCost =
    unitCost !== null && unitCost !== undefined
      ? Math.max(0, Math.round(Number(unitCost) || 0))
      : Number(product.cost_price ?? 0);
  const movement = {
    id: `00000000-0000-4000-8300-${String(demoStockMovementSeq).padStart(12, '0')}`,
    village_id: villageId,
    product_id: product.id,
    movement_type: movementType,
    qty_before: qtyBefore,
    qty_delta: qtyDelta,
    qty_after: qtyAfter,
    unit_cost: resolvedUnitCost,
    ref_table: refTable,
    ref_id: refId,
    note,
    created_by: actorUserId ? String(actorUserId) : null,
    created_at: new Date().toISOString(),
  };
  demoStockMovements = [movement, ...demoStockMovements];
  return movement;
}

export function updateDemoOrderStatus(
  orderId,
  status,
  { isSuperAdmin = false, villageId = null, actorUserId = null } = {}
) {
  if (!ORDER_STATUSES.includes(status)) {
    throw new Error(`Status transaksi tidak valid: ${status}`);
  }

  const all = getDemoOrders({ isSuperAdmin: true });
  const index = all.findIndex((o) => o.id === orderId);
  if (index === -1) {
    throw new Error('Transaksi tidak ditemukan.');
  }

  const existing = all[index];
  assertDemoOrderMutable(existing, { isSuperAdmin, villageId }, 'mengelola');

  if (existing.status === status) {
    return { ...existing };
  }

  const productsList = demoProductsByVillage[existing.village_id] || [];
  let nextStockDeducted = Boolean(existing.stock_deducted);
  let computedCostTotal = Number(existing.cost_total ?? 0);

  if ((status === 'processing' || status === 'completed') && !nextStockDeducted) {
    const qtyByProd = new Map();
    for (const item of existing.items || []) {
      const pid = String(item.product_id ?? item.productId ?? item.id ?? '').trim();
      const qty = computeOrderItemBaseQty(item);
      if (!pid || qty <= 0) continue;
      qtyByProd.set(pid, (qtyByProd.get(pid) || 0) + qty);
    }

    const sortedEntries = Array.from(qtyByProd.entries()).sort((a, b) => a[0].localeCompare(b[0]));
    const deductions = [];
    let calcCost = 0;

    for (const [pid, reqQty] of sortedEntries) {
      const prod = productsList.find((p) => p.id === pid);
      if (!prod) continue;
      calcCost += Math.max(0, Math.round(Number(prod.cost_price ?? 0))) * reqQty;
      if (prod.track_stock && prod.stock_status !== 'pre-order') {
        const available = Math.max(0, Math.floor(Number(prod.stock_qty ?? 0) || 0));
        if (available < reqQty) {
          throw new Error(
            `Stok "${prod.name}" tidak mencukupi untuk memproses transaksi (tersedia ${available}, diminta ${reqQty}).`
          );
        }
        deductions.push({ prod, reqQty, available });
      }
    }

    for (const { prod, reqQty, available } of deductions) {
      const qtyAfter = available - reqQty;
      const updatedProd = syncDemoProductStockStatus({
        ...prod,
        stock_qty: qtyAfter,
        updated_at: new Date().toISOString(),
      });
      demoProductsByVillage[existing.village_id] = (demoProductsByVillage[existing.village_id] || []).map((p) =>
        p.id === prod.id ? updatedProd : p
      );
      appendDemoStockMovement({
        villageId: existing.village_id,
        product: updatedProd,
        movementType: 'sale_pos',
        qtyBefore: available,
        qtyDelta: -reqQty,
        qtyAfter,
        refTable: 'orders',
        refId: existing.id,
        note: `Proses transaksi #${existing.order_number}`,
        actorUserId,
      });
    }

    if (computedCostTotal === 0 && calcCost > 0) {
      computedCostTotal = calcCost;
    }
    nextStockDeducted = true;
  } else if (status === 'cancelled' && nextStockDeducted) {
    const restoreByProd = new Map();
    for (const mv of demoStockMovements) {
      if (mv.ref_table === 'orders' && mv.ref_id === existing.id && mv.movement_type === 'sale_pos') {
        const qtyToRestore = Math.max(0, -Number(mv.qty_delta || 0));
        if (qtyToRestore > 0) {
          restoreByProd.set(mv.product_id, (restoreByProd.get(mv.product_id) || 0) + qtyToRestore);
        }
      }
    }

    const sortedRestores = Array.from(restoreByProd.entries()).sort((a, b) => a[0].localeCompare(b[0]));
    for (const [pid, restoreQty] of sortedRestores) {
      const prod = (demoProductsByVillage[existing.village_id] || []).find((p) => p.id === pid);
      if (!prod) continue;
      const qtyBefore = Math.max(0, Math.floor(Number(prod.stock_qty ?? 0) || 0));
      const qtyAfter = qtyBefore + restoreQty;
      const updatedProd = syncDemoProductStockStatus({
        ...prod,
        stock_qty: qtyAfter,
        updated_at: new Date().toISOString(),
      });
      demoProductsByVillage[existing.village_id] = (demoProductsByVillage[existing.village_id] || []).map((p) =>
        p.id === prod.id ? updatedProd : p
      );
      appendDemoStockMovement({
        villageId: existing.village_id,
        product: updatedProd,
        movementType: 'sale_cancel',
        qtyBefore,
        qtyDelta: restoreQty,
        qtyAfter,
        refTable: 'orders',
        refId: existing.id,
        note: `Pembatalan transaksi #${existing.order_number}`,
        actorUserId,
      });
    }
    nextStockDeducted = false;
  }

  const updated = {
    ...existing,
    status,
    stock_deducted: nextStockDeducted,
    payment_status: status === 'completed' ? 'paid' : existing.payment_status || 'unpaid',
    cost_total: computedCostTotal,
    updated_at: new Date().toISOString(),
  };

  const next = [...all];
  next[index] = updated;
  writePersistedDemoOrders(next);
  return updated;
}

export const transitionDemoOrderStatus = updateDemoOrderStatus;

export function updateDemoOrder(
  orderId,
  patch = {},
  { isSuperAdmin = false, villageId = null } = {}
) {
  const all = getDemoOrders({ isSuperAdmin: true });
  const index = all.findIndex((o) => o.id === orderId);
  if (index === -1) {
    throw new Error('Transaksi tidak ditemukan.');
  }

  const existing = all[index];
  assertDemoOrderMutable(existing, { isSuperAdmin, villageId }, 'mengelola', {
    allowCompletedEdit: true,
  });

  if (existing.status === 'completed') {
    if (patch.status !== undefined && patch.status !== 'completed') {
      throw new Error('Status transaksi yang sudah selesai tidak dapat diubah.');
    }
    if (
      patch.items !== undefined ||
      patch.items_count !== undefined ||
      patch.total !== undefined ||
      patch.subtotal !== undefined ||
      patch.village_id !== undefined ||
      patch.stock_deducted !== undefined
    ) {
      throw new Error('Daftar produk dan nominal transaksi yang sudah selesai tidak dapat diubah.');
    }
  }

  if (existing.stock_deducted && patch.items !== undefined) {
    throw new Error('Daftar produk tidak dapat diubah setelah stok dipotong.');
  }

  const nextPatch = { ...patch };
  if (nextPatch.customer_name !== undefined) {
    nextPatch.customer_name = String(nextPatch.customer_name || '').trim() || 'Pelanggan Umum';
  }
  if (nextPatch.created_at !== undefined) {
    if (nextPatch.created_at === null || nextPatch.created_at === '') {
      delete nextPatch.created_at;
    } else {
      const parsed =
        nextPatch.created_at instanceof Date
          ? nextPatch.created_at
          : new Date(nextPatch.created_at);
      if (Number.isNaN(parsed.getTime())) {
        throw new Error('Tanggal pembelian tidak valid.');
      }
      nextPatch.created_at = parsed.toISOString();
    }
  }

  const updated = {
    ...existing,
    ...nextPatch,
    updated_at: new Date().toISOString(),
  };

  const next = [...all];
  next[index] = updated;
  writePersistedDemoOrders(next);
  return updated;
}

export function deleteDemoOrder(
  orderId,
  { isSuperAdmin = false, villageId = null } = {}
) {
  const all = getDemoOrders({ isSuperAdmin: true });
  const existing = all.find((o) => o.id === orderId);
  if (!existing) {
    throw new Error('Transaksi tidak ditemukan.');
  }

  assertDemoOrderMutable(existing, { isSuperAdmin, villageId }, 'menghapus');

  const next = all.filter((o) => o.id !== orderId);
  writePersistedDemoOrders(next);

  // Jika order berasal dari order_logs, hapus juga dari demoOrderLogs agar tidak ter-resinkronisasi
  const allLogs = getDemoOrderLogs();
  if (allLogs.some((l) => l.id === orderId)) {
    const nextLogs = allLogs.filter((l) => l.id !== orderId);
    writePersistedDemoOrderLogs(nextLogs);
  }

  return { success: true };
}

export function resetDemoOrders() {
  writePersistedDemoOrders(null);
  demoOrders = generateInitialDemoOrders();
  return demoOrders;
}

export const DEMO_CUSTOMERS_KEY = 'kdkmp:demo_customers';
let demoCustomers = null;
let demoCustomerSeq = 1;

function ensureDemoCustomers() {
  if (!demoCustomers) {
    demoCustomers = readPersistedDemoList(DEMO_CUSTOMERS_KEY) || [];
  }
  return demoCustomers;
}

function writeDemoCustomers(nextList) {
  demoCustomers = nextList;
  writePersistedDemoList(DEMO_CUSTOMERS_KEY, nextList);
}

export function resetDemoCustomers() {
  writeDemoCustomers(null);
  demoCustomers = [];
  demoCustomerSeq = 1;
}

export function getDemoCustomersByVillage(villageId) {
  const vid = String(villageId ?? '').trim();
  return ensureDemoCustomers()
    .filter((c) => !vid || c.village_id === vid)
    .map((c) => ({ ...c }));
}

function enrichDemoCustomer(c) {
  if (!c) return null;
  const village = demoVillages.find((v) => v.id === c.village_id);
  return {
    ...c,
    village_name: village?.business_name || village?.name || '',
  };
}

export function getDemoAdminCustomers({
  villageId = null,
  search = '',
  kkStatus = 'all',
  isSuperAdmin = false,
} = {}) {
  const vid = String(villageId ?? '').trim();
  let list = ensureDemoCustomers().map(enrichDemoCustomer);

  if (!isSuperAdmin) {
    if (!vid) return [];
    list = list.filter((c) => c.village_id === vid);
  } else if (vid) {
    list = list.filter((c) => c.village_id === vid);
  }

  if (kkStatus === 'with_kk') {
    list = list.filter((c) => Boolean(c.kk_number));
  } else if (kkStatus === 'without_kk') {
    list = list.filter((c) => !c.kk_number);
  }

  if (search && String(search).trim()) {
    const q = String(search).trim().toLowerCase();
    list = list.filter(
      (c) =>
        (c.full_name && c.full_name.toLowerCase().includes(q)) ||
        (c.nik && c.nik.includes(q)) ||
        (c.kk_number && c.kk_number.includes(q)) ||
        (c.phone && c.phone.toLowerCase().includes(q)) ||
        (c.address && c.address.toLowerCase().includes(q))
    );
  }

  return list.sort(
    (a, b) => new Date(b.updated_at || b.created_at) - new Date(a.updated_at || a.created_at)
  );
}

export function createDemoCustomer(
  payload = {},
  { isSuperAdmin = false, villageId = null } = {}
) {
  if (isSuperAdmin) {
    throw new Error('Akses ditolak. Super Admin hanya memiliki akses baca untuk data pelanggan.');
  }
  const vid = String(payload.villageId ?? payload.village_id ?? villageId ?? '').trim();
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

  const current = ensureDemoCustomers();
  const duplicate = current.find(
    (c) => c.village_id === vid && sanitizeDigitId(c.nik, 16) === cleanNik
  );
  if (duplicate) {
    throw new Error('NIK ini sudah terdaftar di KDKMP ini.');
  }

  const nowIso = new Date().toISOString();
  demoCustomerSeq += 1;
  const created = {
    id: `00000000-0000-4000-8700-${String(demoCustomerSeq).padStart(12, '0')}`,
    village_id: vid,
    nik: cleanNik,
    kk_number: cleanKk || null,
    full_name: cleanName,
    phone: String(payload.phone ?? '').trim() || null,
    address: String(payload.address ?? '').trim() || null,
    created_at: nowIso,
    updated_at: nowIso,
  };
  writeDemoCustomers([created, ...current]);
  return enrichDemoCustomer(created);
}

export function updateDemoCustomer(
  customerId,
  patch = {},
  { isSuperAdmin = false, villageId = null } = {}
) {
  if (isSuperAdmin) {
    throw new Error('Akses ditolak. Super Admin hanya memiliki akses baca untuk data pelanggan.');
  }
  const current = ensureDemoCustomers();
  const idx = current.findIndex((c) => c.id === customerId);
  if (idx < 0) {
    throw new Error('Data pelanggan tidak ditemukan.');
  }
  const existing = current[idx];
  if (villageId && existing.village_id !== villageId) {
    throw new Error('Akses ditolak. Anda hanya dapat mengubah data pelanggan KDKMP Anda sendiri.');
  }

  const nextNik =
    patch.nik !== undefined ? sanitizeDigitId(patch.nik, 16) : existing.nik;
  if (!isValidNik(nextNik)) {
    throw new Error('NIK wajib 16 digit angka.');
  }

  const duplicate = current.find(
    (c) =>
      c.id !== customerId &&
      c.village_id === existing.village_id &&
      sanitizeDigitId(c.nik, 16) === nextNik
  );
  if (duplicate) {
    throw new Error('NIK ini sudah terdaftar di KDKMP ini.');
  }

  let nextKk = existing.kk_number;
  if (patch.kk_number !== undefined || patch.kkNumber !== undefined) {
    const rawKk = String(patch.kk_number ?? patch.kkNumber ?? '').trim();
    const cleanKk = sanitizeDigitId(rawKk, 16);
    if (rawKk && !isValidKk(cleanKk)) {
      throw new Error('No. KK harus 16 digit angka.');
    }
    nextKk = cleanKk || null;
  }

  const nextName =
    patch.full_name !== undefined || patch.fullName !== undefined
      ? String(patch.full_name ?? patch.fullName ?? '').trim()
      : existing.full_name;
  if (!nextName) {
    throw new Error('Nama pelanggan wajib diisi.');
  }

  const nextPhone =
    patch.phone !== undefined ? String(patch.phone ?? '').trim() || null : existing.phone;
  const nextAddress =
    patch.address !== undefined ? String(patch.address ?? '').trim() || null : existing.address;

  const updated = {
    ...existing,
    nik: nextNik,
    kk_number: nextKk,
    full_name: nextName,
    phone: nextPhone,
    address: nextAddress,
    updated_at: new Date().toISOString(),
  };
  writeDemoCustomers(current.map((c, i) => (i === idx ? updated : c)));
  return enrichDemoCustomer(updated);
}

export function deleteDemoCustomer(
  customerId,
  { isSuperAdmin = false, villageId = null } = {}
) {
  if (isSuperAdmin) {
    throw new Error('Akses ditolak. Super Admin hanya memiliki akses baca untuk data pelanggan.');
  }
  const current = ensureDemoCustomers();
  const existing = current.find((c) => c.id === customerId);
  if (!existing) {
    throw new Error('Data pelanggan tidak ditemukan.');
  }
  if (villageId && existing.village_id !== villageId) {
    throw new Error('Akses ditolak. Anda hanya dapat menghapus data pelanggan KDKMP Anda sendiri.');
  }
  writeDemoCustomers(current.filter((c) => c.id !== customerId));
  return { success: true };
}

function upsertDemoCustomer({
  villageId,
  nik,
  kkNumber = '',
  fullName = '',
  phone = '',
  address = '',
  allowOverrideKk = false,
  allowOverrideProfile = false,
}) {
  const vid = String(villageId ?? '').trim();
  const cleanNik = sanitizeDigitId(nik, 16);
  if (!vid || !isValidNik(cleanNik)) return null;

  const cleanKk = sanitizeDigitId(kkNumber, 16);
  const validKk = isValidKk(cleanKk) ? cleanKk : null;
  const cleanName = String(fullName ?? '').trim();
  const cleanPhone = String(phone ?? '').trim() || null;
  const cleanAddress = String(address ?? '').trim() || null;
  const nowIso = new Date().toISOString();

  const current = ensureDemoCustomers();
  const idx = current.findIndex(
    (c) => c.village_id === vid && sanitizeDigitId(c.nik, 16) === cleanNik
  );

  if (idx >= 0) {
    const prev = current[idx];
    const nextKk =
      allowOverrideKk && validKk
        ? validKk
        : prev.kk_number || validKk || null;
    const updated = {
      ...prev,
      kk_number: nextKk,
      full_name: allowOverrideProfile
        ? cleanName || prev.full_name || 'Pelanggan Umum'
        : prev.full_name || cleanName || 'Pelanggan Umum',
      phone: allowOverrideProfile ? cleanPhone ?? prev.phone : prev.phone || cleanPhone,
      address: allowOverrideProfile
        ? cleanAddress ?? prev.address
        : prev.address || cleanAddress,
      updated_at: nowIso,
    };
    writeDemoCustomers(current.map((c, i) => (i === idx ? updated : c)));
    return { ...updated };
  }

  demoCustomerSeq += 1;
  const created = {
    id: `00000000-0000-4000-8700-${String(demoCustomerSeq).padStart(12, '0')}`,
    village_id: vid,
    nik: cleanNik,
    kk_number: validKk,
    full_name: cleanName || 'Pelanggan Umum',
    phone: cleanPhone,
    address: cleanAddress,
    created_at: nowIso,
    updated_at: nowIso,
  };
  writeDemoCustomers([created, ...current]);
  return { ...created };
}

export function checkDemoPublicPurchaseLimit({
  villageId,
  nik = '',
  kkNumber = '',
  items = [],
  now = new Date(),
} = {}) {
  const vid = String(villageId ?? '').trim();
  const village = demoVillages.find((v) => v.id === vid);
  const sub = village ? demoSubdistricts.find((s) => s.id === village.subdistrict_id) : null;
  if (!village || !village.is_active || !sub || !sub.is_active) {
    throw new Error('KDKMP tidak aktif atau tidak ditemukan.');
  }

  return evaluatePurchaseLimits({
    villageId: vid,
    nik,
    kkNumber,
    items,
    products: demoProductsByVillage[vid] || [],
    orders: getDemoOrders({ isSuperAdmin: true }),
    customers: ensureDemoCustomers(),
    allowOverrideKk: false,
    includeCustomer: false,
    referenceDate: now,
  });
}

export function checkDemoAdminPurchaseLimit({
  villageId,
  nik = '',
  kkNumber = '',
  items = [],
  excludeOrderId = null,
  allowOverrideKk = false,
  now = new Date(),
} = {}) {
  const vid = String(villageId ?? '').trim();
  return evaluatePurchaseLimits({
    villageId: vid,
    nik,
    kkNumber,
    items,
    products: demoProductsByVillage[vid] || [],
    orders: getDemoOrders({ isSuperAdmin: true }),
    customers: ensureDemoCustomers(),
    excludeOrderId,
    allowOverrideKk,
    includeCustomer: true,
    referenceDate: now,
  });
}

export function submitDemoPublicOrder(payload = {}) {
  syncDemoVillagesFromStorage();
  const vid = String(payload.villageId ?? payload.village_id ?? '').trim();
  const village = demoVillages.find((v) => v.id === vid);
  const sub = village ? demoSubdistricts.find((s) => s.id === village.subdistrict_id) : null;
  if (!village || !village.is_active || !sub || !sub.is_active) {
    throw new Error('KDKMP tidak aktif atau tidak ditemukan.');
  }

  const storeStatus = getVillageStoreStatus(village, payload.now || new Date());
  if (!storeStatus.isOpen) {
    throw new Error('Koperasi sedang tutup. Checkout tidak dapat diproses.');
  }

  const rawDelivery = String(payload.deliveryMethod ?? payload.delivery_method ?? 'Diantar').trim() || 'Diantar';
  if (!isDeliveryEnabled(village) && rawDelivery !== 'Ambil di Koperasi') {
    throw new Error('Koperasi ini tidak melayani pengiriman.');
  }

  const rawPayment = String(payload.paymentMethod ?? payload.payment_method ?? DEFAULT_PAYMENT_METHODS[0]).trim() || DEFAULT_PAYMENT_METHODS[0];
  const allowedMethods = normalizePaymentMethods(village.payment_methods);
  const paymentMatched = allowedMethods.some(
    (m) => m.toLowerCase() === rawPayment.toLowerCase()
  ) || (rawPayment.toLowerCase() === 'cod' && allowedMethods.some((m) => m.toLowerCase() === 'cash'));
  if (!paymentMatched) {
    throw new Error('Pilihan pembayaran tidak tersedia untuk koperasi ini.');
  }

  const cleanName = String(payload.customerName ?? payload.customer_name ?? '').trim();
  if (!cleanName) {
    throw new Error('Nama penerima wajib diisi.');
  }

  const rawItems = Array.isArray(payload.items) ? payload.items : [];
  if (rawItems.length === 0) {
    throw new Error('Keranjang belanja masih kosong.');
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

  const evalRes = evaluatePurchaseLimits({
    villageId: vid,
    nik: cleanNik,
    kkNumber: cleanKk,
    items: rawItems,
    products: demoProductsByVillage[vid] || [],
    orders: getDemoOrders({ isSuperAdmin: true }),
    customers: ensureDemoCustomers(),
    allowOverrideKk: false,
    includeCustomer: true,
    referenceDate: payload.now || new Date(),
  });

  if (evalRes.has_limited_items) {
    if (!isValidNik(cleanNik)) {
      throw new Error('NIK (16 digit) wajib diisi untuk produk dengan pembatasan pembelian.');
    }
    if (!evalRes.allowed) {
      throw new Error(evalRes.reason || 'Melebihi batas pembelian produk.');
    }
  }

  const effectiveKk = evalRes.customer?.kk_number || (isValidKk(cleanKk) ? cleanKk : '');
  if (isValidNik(cleanNik)) {
    upsertDemoCustomer({
      villageId: vid,
      nik: cleanNik,
      kkNumber: effectiveKk,
      fullName: cleanName,
      phone: payload.customerPhone ?? payload.customer_phone ?? '',
      address: payload.customerAddress ?? payload.customer_address ?? '',
      allowOverrideKk: false,
      allowOverrideProfile: false,
    });
  }

  return createDemoOrder({
    villageId: vid,
    channel: 'kopdes',
    customerName: cleanName,
    customerPhone: payload.customerPhone ?? payload.customer_phone ?? '',
    customerAddress: payload.customerAddress ?? payload.customer_address ?? '',
    customerNik: cleanNik,
    customerKk: effectiveKk,
    deliveryMethod: payload.deliveryMethod ?? payload.delivery_method ?? 'Diantar',
    paymentMethod: payload.paymentMethod ?? payload.payment_method ?? 'COD',
    items: rawItems,
    itemsCount: payload.itemsCount ?? payload.items_count,
    total: payload.total,
    note: payload.note ?? '',
    status: 'pending',
    createdAt: payload.now || null,
  });
}

export function saveDemoAdminOrderWithLimits(
  payload = {},
  { isSuperAdmin = false, villageId = null } = {}
) {
  if (isSuperAdmin) {
    throw new Error('Akses ditolak. Super Admin hanya memiliki akses baca untuk transaksi.');
  }
  const vid = String(payload.villageId ?? payload.village_id ?? villageId ?? '').trim();
  if (!vid) {
    throw new Error('Koperasi desa tidak ditemukan.');
  }
  const orderId = payload.orderId || payload.id || null;
  let existing = null;
  if (orderId) {
    existing = getDemoOrderById(orderId, { isSuperAdmin: false, villageId: vid });
    if (!existing) {
      throw new Error('Transaksi tidak ditemukan.');
    }
    assertDemoOrderMutable(existing, { isSuperAdmin, villageId: vid }, 'mengelola', {
      allowCompletedEdit: true,
    });
  }

  const rawName = String(payload.customerName ?? payload.customer_name ?? '').trim();
  const cleanName = rawName || 'Pelanggan Umum';
  const deliveryMethod =
    String(payload.deliveryMethod ?? payload.delivery_method ?? '').trim() ||
    'Ambil di Koperasi';

  const itemsLocked = Boolean(
    existing && (existing.stock_deducted || existing.status === 'completed')
  );
  const itemsToCheck = itemsLocked
    ? existing.items
    : Array.isArray(payload.items)
      ? payload.items
      : [];
  if (itemsToCheck.length === 0) {
    throw new Error('Daftar produk tidak boleh kosong.');
  }

  const rawCreatedAt = payload.createdAt ?? payload.created_at ?? null;
  let targetCreatedAt;
  if (rawCreatedAt !== null && rawCreatedAt !== undefined && rawCreatedAt !== '') {
    const parsedCreatedAt = rawCreatedAt instanceof Date ? rawCreatedAt : new Date(rawCreatedAt);
    if (Number.isNaN(parsedCreatedAt.getTime())) {
      throw new Error('Tanggal pembelian tidak valid.');
    }
    targetCreatedAt = parsedCreatedAt.toISOString();
  } else if (existing) {
    targetCreatedAt = existing.created_at;
  } else if (payload.now) {
    targetCreatedAt = new Date(payload.now).toISOString();
  } else {
    targetCreatedAt = new Date().toISOString();
  }

  const rawNik = String(payload.customerNik ?? payload.customer_nik ?? '').trim();
  const rawKk = String(payload.customerKk ?? payload.customer_kk ?? '').trim();
  const cleanNik = sanitizeDigitId(rawNik, 16);
  const cleanKk = sanitizeDigitId(rawKk, 16);
  const allowOverrideKk = Boolean(payload.allowOverrideKk ?? payload.allow_override_kk);

  if (rawNik && !isValidNik(cleanNik)) {
    throw new Error('NIK harus 16 digit angka.');
  }
  if (rawKk && !isValidKk(cleanKk)) {
    throw new Error('No. KK harus 16 digit angka.');
  }

  const evalRes = evaluatePurchaseLimits({
    villageId: vid,
    nik: cleanNik,
    kkNumber: cleanKk,
    items: itemsToCheck,
    products: demoProductsByVillage[vid] || [],
    orders: getDemoOrders({ isSuperAdmin: true }),
    customers: ensureDemoCustomers(),
    excludeOrderId: orderId,
    allowOverrideKk,
    includeCustomer: true,
    referenceDate: new Date(targetCreatedAt),
  });

  if (evalRes.has_limited_items) {
    if (!isValidNik(cleanNik)) {
      throw new Error('NIK (16 digit) wajib diisi untuk produk dengan pembatasan pembelian.');
    }
    if (!evalRes.allowed) {
      throw new Error(evalRes.reason || 'Melebihi batas pembelian produk.');
    }
  }

  let effectiveKk = evalRes.customer?.kk_number || '';
  if (allowOverrideKk && isValidKk(cleanKk)) {
    effectiveKk = cleanKk;
  } else if (!effectiveKk && isValidKk(cleanKk)) {
    effectiveKk = cleanKk;
  }

  if (isValidNik(cleanNik)) {
    upsertDemoCustomer({
      villageId: vid,
      nik: cleanNik,
      kkNumber: effectiveKk,
      fullName: rawName,
      phone: payload.customerPhone ?? payload.customer_phone ?? '',
      address: payload.customerAddress ?? payload.customer_address ?? '',
      allowOverrideKk,
      allowOverrideProfile: true,
    });
  }

  if (orderId) {
    const patch = {
      customer_name: cleanName,
      customer_phone: String(payload.customerPhone ?? payload.customer_phone ?? '').trim(),
      customer_address: String(payload.customerAddress ?? payload.customer_address ?? '').trim(),
      customer_nik: isValidNik(cleanNik) ? cleanNik : null,
      customer_kk: isValidKk(effectiveKk) ? effectiveKk : null,
      delivery_method: deliveryMethod,
      payment_method: String(payload.paymentMethod ?? payload.payment_method ?? 'COD').trim(),
      note: String(payload.note ?? '').trim(),
      created_at: targetCreatedAt,
    };
    if (!itemsLocked) {
      const safeItems = normalizeDemoOrderItemsWithPacks(vid, itemsToCheck);
      const totalQty = safeItems.reduce((sum, it) => sum + it.qty, 0);
      patch.items = safeItems;
      patch.items_count = Math.max(1, Math.round(Number(payload.itemsCount ?? payload.items_count) || totalQty || 1));
      patch.total =
        payload.total !== undefined
          ? Math.max(0, Math.round(Number(payload.total) || 0))
          : safeItems.reduce((sum, it) => sum + it.qty * it.price, 0);
      patch.subtotal = patch.total;
    }
    return updateDemoOrder(orderId, patch, { isSuperAdmin: false, villageId: vid });
  }

  return createDemoOrder({
    villageId: vid,
    channel: 'kopdes',
    customerName: cleanName,
    customerPhone: payload.customerPhone ?? payload.customer_phone ?? '',
    customerAddress: payload.customerAddress ?? payload.customer_address ?? '',
    customerNik: cleanNik,
    customerKk: effectiveKk,
    deliveryMethod,
    paymentMethod: payload.paymentMethod ?? payload.payment_method ?? 'COD',
    items: itemsToCheck,
    itemsCount: payload.itemsCount ?? payload.items_count,
    total: payload.total,
    note: payload.note ?? '',
    status: 'pending',
    createdAt: targetCreatedAt,
  });
}

function readPersistedDemoList(storageKey) {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const raw = window.localStorage.getItem(storageKey);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // ignore
  }
  return null;
}

function writePersistedDemoList(storageKey, list) {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      if (list === null) {
        window.localStorage.removeItem(storageKey);
      } else {
        window.localStorage.setItem(storageKey, JSON.stringify(list));
      }
    }
  } catch {
    // ignore
  }
}

// -------------------------------------------------------------
// F2-05: SUPPLIERS & PURCHASE ORDERS (DEMO DATA)
// -------------------------------------------------------------

export const DEMO_SUPPLIERS_KEY = 'kdkmp:demo_suppliers';
export const DEMO_PURCHASE_ORDERS_KEY = 'kdkmp:demo_purchase_orders';

let demoSuppliers = null;
let demoPurchaseOrders = null;
let demoSupplierSeq = 10;
let demoPoSeq = 10;

function resolveIsPoAgrinas(source, fallback = false) {
  if (!source || typeof source !== 'object') return Boolean(fallback);
  if (source.is_po_agrinas !== undefined) return Boolean(source.is_po_agrinas);
  if (source.isPOAgrinas !== undefined) return Boolean(source.isPOAgrinas);
  return Boolean(fallback);
}

function generateInitialDemoSuppliers() {
  return [
    {
      id: '00000000-0000-4000-8500-352509200801',
      village_id: GOLOKAN_VILLAGE_ID,
      name: 'UD Berkah Pangan Sidayu',
      phone: '081234567890',
      address: 'Jl. Raya Sidayu No. 45, Gresik',
      payment_term_days: 7,
      note: 'Pemasok utama beras dan minyak goreng',
      is_po_agrinas: false,
      is_active: true,
      created_at: '2026-11-01T02:00:00Z',
      updated_at: '2026-11-01T02:00:00Z',
    },
    {
      id: '00000000-0000-4000-8500-352509200802',
      village_id: GOLOKAN_VILLAGE_ID,
      name: 'CV Ternak Maju Gresik',
      phone: '085231009988',
      address: 'Dusun Krajan RT 03 RW 01 Bungah',
      payment_term_days: 14,
      note: 'Pemasok telur ayam dan bahan dapur',
      is_po_agrinas: true,
      is_active: true,
      created_at: '2026-11-02T03:00:00Z',
      updated_at: '2026-11-02T03:00:00Z',
    },
    {
      id: '00000000-0000-4000-8500-352509200101',
      village_id: SUKOREJO_VILLAGE_ID,
      name: 'PT Sembako Nusantara',
      phone: '081998877665',
      address: 'Kawasan Pergudangan Manyar, Gresik',
      payment_term_days: 14,
      note: '',
      is_po_agrinas: false,
      is_active: true,
      created_at: '2026-11-02T04:00:00Z',
      updated_at: '2026-11-02T04:00:00Z',
    },
  ];
}

function generateInitialDemoPurchaseOrders() {
  const today = getJakartaTodayDateString();
  const earlierDate = shiftIsoDate(today, -3) || '2026-11-10';
  const recentDate = shiftIsoDate(today, -1) || '2026-11-14';

  const pBeras = GOLOKAN_PRODUCTS[0];
  const pTelur = GOLOKAN_PRODUCTS[2];
  const pRojolele = SUKOREJO_PRODUCTS[0];

  return [
    {
      id: '00000000-0000-4000-8600-352509200801',
      po_number: 'PO-20261106-DEMO01',
      village_id: GOLOKAN_VILLAGE_ID,
      supplier_id: '00000000-0000-4000-8500-352509200801',
      purchase_date: earlierDate,
      status: 'received',
      payment_status: 'paid',
      due_date: earlierDate,
      total_amount: 0,
      paid_amount: 0,
      note: 'Pengadaan stok beras bulanan',
      created_by: '00000000-0000-4000-9000-352509200800',
      ordered_at: `${earlierDate}T02:00:00Z`,
      received_at: `${earlierDate}T08:00:00Z`,
      created_at: `${earlierDate}T02:00:00Z`,
      updated_at: `${earlierDate}T08:00:00Z`,
      items: [
        {
          id: '00000000-0000-4000-8610-352509200801',
          po_id: '00000000-0000-4000-8600-352509200801',
          product_id: pBeras.id,
          qty_ordered: 5,
          qty_received: 5,
          qty_returned: 0,
          unit_cost: 0,
          subtotal: 0,
        },
      ],
    },
    {
      id: '00000000-0000-4000-8600-352509200802',
      po_number: 'PO-20261114-DEMO02',
      village_id: GOLOKAN_VILLAGE_ID,
      supplier_id: '00000000-0000-4000-8500-352509200802',
      purchase_date: recentDate,
      status: 'draft',
      payment_status: 'unpaid',
      due_date: recentDate,
      total_amount: 0,
      paid_amount: 0,
      note: 'Restok telur ayam mingguan (menunggu POS asli)',
      created_by: '00000000-0000-4000-9000-352509200800',
      ordered_at: null,
      received_at: null,
      created_at: `${recentDate}T03:00:00Z`,
      updated_at: `${recentDate}T03:00:00Z`,
      items: [
        {
          id: '00000000-0000-4000-8610-352509200802',
          po_id: '00000000-0000-4000-8600-352509200802',
          product_id: pTelur.id,
          qty_ordered: 10,
          qty_received: 0,
          qty_returned: 0,
          unit_cost: 0,
          subtotal: 0,
        },
      ],
    },
    {
      id: '00000000-0000-4000-8600-352509200101',
      po_number: 'PO-20261112-DEMO03',
      village_id: SUKOREJO_VILLAGE_ID,
      supplier_id: '00000000-0000-4000-8500-352509200101',
      purchase_date: recentDate,
      status: 'received',
      payment_status: 'paid',
      due_date: recentDate,
      total_amount: 0,
      paid_amount: 0,
      note: 'Catatan PO beras Rojolele',
      created_by: '00000000-0000-4000-9000-352509200100',
      ordered_at: `${recentDate}T04:00:00Z`,
      received_at: `${recentDate}T04:00:00Z`,
      created_at: `${recentDate}T04:00:00Z`,
      updated_at: `${recentDate}T04:00:00Z`,
      items: [
        {
          id: '00000000-0000-4000-8610-352509200101',
          po_id: '00000000-0000-4000-8600-352509200101',
          product_id: pRojolele.id,
          qty_ordered: 10,
          qty_received: 10,
          qty_returned: 0,
          unit_cost: 0,
          subtotal: 0,
        },
      ],
    },
  ];
}

function ensureDemoSuppliers() {
  if (!demoSuppliers) {
    demoSuppliers = readPersistedDemoList(DEMO_SUPPLIERS_KEY) || generateInitialDemoSuppliers();
  }
  return demoSuppliers;
}

function writeDemoSuppliers(nextList) {
  demoSuppliers = nextList;
  writePersistedDemoList(DEMO_SUPPLIERS_KEY, nextList);
}

function ensureDemoPurchaseOrders() {
  if (!demoPurchaseOrders) {
    demoPurchaseOrders = readPersistedDemoList(DEMO_PURCHASE_ORDERS_KEY) || generateInitialDemoPurchaseOrders();
  }
  return demoPurchaseOrders;
}

function writeDemoPurchaseOrders(nextList) {
  demoPurchaseOrders = nextList;
  writePersistedDemoList(DEMO_PURCHASE_ORDERS_KEY, nextList);
}

export function resetDemoSuppliersAndPOs() {
  writePersistedDemoList(DEMO_SUPPLIERS_KEY, null);
  writePersistedDemoList(DEMO_PURCHASE_ORDERS_KEY, null);
  demoSuppliers = generateInitialDemoSuppliers();
  demoPurchaseOrders = generateInitialDemoPurchaseOrders();
  demoSupplierSeq = 10;
  demoPoSeq = 10;
}

function findDemoProductRef(villageId, productId) {
  const list = demoProductsByVillage[villageId] || [];
  return list.find((p) => p.id === productId) || null;
}

function resolveDemoPoItemUnit(prod, raw = {}) {
  const reqUnit = String(raw?.unit || '').trim();
  const limitCfg = normalizePurchaseLimitConfig(prod || {});
  if (
    limitCfg.enabled &&
    ((prod?.pack_unit && reqUnit && reqUnit.toLowerCase() === String(prod.pack_unit).trim().toLowerCase()) ||
      Number(raw?.conversion_factor) > 1)
  ) {
    throw new Error(
      `Produk bersubsidi ${prod.name} hanya dapat dibeli secara eceran (${prod.unit || 'pcs'}).`
    );
  }
  const sale = resolveProductSaleUnit(prod, reqUnit, {
    allowWhenLimited: false,
    allowWhenRetailOnly: true,
  });
  const factor = sale.conversionFactor;
  const unit = reqUnit ? sale.unit : (prod?.unit || 'pcs');
  return { unit, conversionFactor: factor };
}

function enrichDemoPo(po) {
  if (!po) return null;
  const suppliersList = ensureDemoSuppliers();
  const sup = po.supplier_id ? suppliersList.find((s) => s.id === po.supplier_id) || null : null;
  const villageObj = demoVillages.find((v) => v.id === po.village_id) || null;
  const enrichedItems = (po.items || []).map((it) => {
    const prod = findDemoProductRef(po.village_id, it.product_id);
    const factor = Math.max(1, Math.round(Number(it.conversion_factor ?? 1) || 1));
    const limitCfg = normalizePurchaseLimitConfig(prod || {});
    return {
      ...it,
      product_name: prod?.name || it.product_name || 'Produk',
      product_unit: prod?.unit || it.product_unit || 'pcs',
      product_pack_unit:
        !limitCfg.enabled && prod?.pack_unit ? String(prod.pack_unit).trim() : null,
      product_pack_qty:
        !limitCfg.enabled && prod?.pack_unit && Number(prod.pack_qty) >= 2
          ? Math.round(Number(prod.pack_qty))
          : null,
      product_barcode: prod?.barcode || it.product_barcode || null,
      unit: String(it.unit || prod?.unit || it.product_unit || 'pcs').trim(),
      conversion_factor: factor,
      base_qty: Math.max(0, Math.round(Number(it.qty_ordered ?? 0))) * factor,
      current_stock_qty: prod ? Number(prod.stock_qty ?? 0) : Number(it.current_stock_qty ?? 0),
      current_cost_price: prod ? Number(prod.cost_price ?? 0) : Number(it.current_cost_price ?? 0),
    };
  });

  return {
    ...po,
    kdkmp_name: villageObj?.business_name || villageObj?.name || 'KDKMP',
    supplier: sup
      ? {
          id: sup.id,
          village_id: sup.village_id,
          name: sup.name,
          phone: sup.phone,
          address: sup.address,
          payment_term_days: sup.payment_term_days,
          is_po_agrinas: resolveIsPoAgrinas(sup, false),
          is_active: sup.is_active,
        }
      : null,
    items: enrichedItems,
  };
}

function nextDemoPoNumber(purchaseDate) {
  demoPoSeq += 1;
  const cleanDate = String(purchaseDate || getJakartaTodayDateString()).replace(/-/g, '');
  return `PO-${cleanDate}-${String(demoPoSeq).padStart(6, '0')}`;
}

export function listDemoSuppliers({
  villageId = null,
  isSuperAdmin = false,
  activeOnly = false,
} = {}) {
  const all = ensureDemoSuppliers();
  return all
    .filter((s) => {
      if (!isSuperAdmin && villageId && s.village_id !== villageId) {
        return false;
      }
      if (isSuperAdmin && villageId && villageId !== 'all' && s.village_id !== villageId) {
        return false;
      }
      if (activeOnly && !s.is_active) {
        return false;
      }
      return true;
    })
    .map((s) => ({
      ...s,
      is_po_agrinas: resolveIsPoAgrinas(s, false),
    }))
    .sort((a, b) => a.name.localeCompare(b.name, 'id'));
}

export function createDemoSupplier(villageId, payload = {}, { isSuperAdmin = false } = {}) {
  if (isSuperAdmin) {
    throw new Error('Akses ditolak. Super Admin hanya memiliki akses baca.');
  }
  const vid = String(villageId || '').trim();
  if (!vid) {
    throw new Error('KDKMP belum dipilih.');
  }
  const name = String(payload.name || '').trim();
  if (!name) {
    throw new Error('Nama supplier wajib diisi.');
  }
  const phone = String(payload.phone || '').trim();
  if (phone && !isValidPhone(phone)) {
    throw new Error('Format nomor WhatsApp supplier tidak valid (contoh: 08123456789).');
  }
  const paymentTermDays = Math.max(0, Math.round(Number(payload.payment_term_days ?? 0) || 0));

  demoSupplierSeq += 1;
  const nowIso = new Date().toISOString();
  const created = {
    id: `00000000-0000-4000-8500-${String(demoSupplierSeq).padStart(12, '0')}`,
    village_id: vid,
    name,
    phone: phone || null,
    address: String(payload.address || '').trim() || null,
    payment_term_days: paymentTermDays,
    note: String(payload.note || '').trim() || null,
    is_po_agrinas: resolveIsPoAgrinas(payload, false),
    is_active: payload.is_active !== false,
    created_at: nowIso,
    updated_at: nowIso,
  };

  writeDemoSuppliers([created, ...ensureDemoSuppliers()]);
  return { ...created };
}

export function updateDemoSupplier(
  supplierId,
  patch = {},
  { isSuperAdmin = false, villageId = null } = {}
) {
  if (isSuperAdmin) {
    throw new Error('Akses ditolak. Super Admin hanya memiliki akses baca.');
  }
  const all = ensureDemoSuppliers();
  const idx = all.findIndex((s) => s.id === supplierId);
  if (idx === -1) {
    throw new Error('Supplier tidak ditemukan.');
  }
  const existing = all[idx];
  if (villageId && existing.village_id !== villageId) {
    throw new Error('Akses ditolak. Manager hanya dapat mengelola supplier koperasinya.');
  }

  const nextName = patch.name !== undefined ? String(patch.name || '').trim() : existing.name;
  if (!nextName) {
    throw new Error('Nama supplier wajib diisi.');
  }
  const nextPhone = patch.phone !== undefined ? String(patch.phone || '').trim() : (existing.phone || '');
  if (nextPhone && !isValidPhone(nextPhone)) {
    throw new Error('Format nomor WhatsApp supplier tidak valid (contoh: 08123456789).');
  }
  const nextTerm =
    patch.payment_term_days !== undefined
      ? Math.max(0, Math.round(Number(patch.payment_term_days ?? 0) || 0))
      : existing.payment_term_days;

  const updated = {
    ...existing,
    name: nextName,
    phone: nextPhone || null,
    address: patch.address !== undefined ? String(patch.address || '').trim() || null : existing.address,
    payment_term_days: nextTerm,
    note: patch.note !== undefined ? String(patch.note || '').trim() || null : existing.note,
    is_po_agrinas: resolveIsPoAgrinas(patch, resolveIsPoAgrinas(existing, false)),
    is_active: patch.is_active !== undefined ? Boolean(patch.is_active) : existing.is_active,
    updated_at: new Date().toISOString(),
  };

  const next = [...all];
  next[idx] = updated;
  writeDemoSuppliers(next);
  return { ...updated };
}

export function deleteDemoSupplier(
  supplierId,
  { isSuperAdmin = false, villageId = null } = {}
) {
  if (isSuperAdmin) {
    throw new Error('Akses ditolak. Super Admin hanya memiliki akses baca.');
  }
  const all = ensureDemoSuppliers();
  const existing = all.find((s) => s.id === supplierId);
  if (!existing) {
    throw new Error('Supplier tidak ditemukan.');
  }
  if (villageId && existing.village_id !== villageId) {
    throw new Error('Akses ditolak. Manager hanya dapat menghapus supplier koperasinya.');
  }

  writeDemoSuppliers(all.filter((s) => s.id !== supplierId));
  return { success: true };
}

export function listDemoPurchaseOrders({
  villageId = null,
  isSuperAdmin = false,
  status = 'all',
  supplierId = 'all',
  search = '',
} = {}) {
  const all = ensureDemoPurchaseOrders();
  const q = String(search || '').trim().toLowerCase();

  return all
    .map((po) => enrichDemoPo(po))
    .filter((po) => {
      if (!isSuperAdmin && villageId && po.village_id !== villageId) {
        return false;
      }
      if (isSuperAdmin && villageId && villageId !== 'all' && po.village_id !== villageId) {
        return false;
      }
      if (status && status !== 'all') {
        if (status === 'pending_pos') {
          if (!['draft', 'ordered', 'partial'].includes(po.status)) return false;
        } else if (po.status !== status) {
          return false;
        }
      }
      if (supplierId && supplierId !== 'all') {
        if (supplierId === 'none') {
          if (po.supplier_id) return false;
        } else if (po.supplier_id !== supplierId) {
          return false;
        }
      }
      if (q) {
        const numMatch = (po.po_number || '').toLowerCase().includes(q);
        const supMatch = (po.supplier?.name || '').toLowerCase().includes(q);
        const noteMatch = (po.note || '').toLowerCase().includes(q);
        const itemMatch = (po.items || []).some((it) =>
          (it.product_name || '').toLowerCase().includes(q)
        );
        if (!numMatch && !supMatch && !noteMatch && !itemMatch) {
          return false;
        }
      }
      return true;
    })
    .sort((a, b) => {
      const dateCmp = String(b.purchase_date || '').localeCompare(String(a.purchase_date || ''));
      if (dateCmp !== 0) return dateCmp;
      return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
    });
}

export function getDemoPurchaseOrderById(
  poId,
  { isSuperAdmin = false, villageId = null } = {}
) {
  const all = ensureDemoPurchaseOrders();
  const found = all.find((po) => po.id === poId);
  if (!found) return null;
  if (!isSuperAdmin && villageId && found.village_id !== villageId) {
    return null;
  }
  return enrichDemoPo(found);
}

export function createDemoPurchaseOrder(
  villageId,
  payload = {},
  { isSuperAdmin = false, actorUserId = null } = {}
) {
  if (isSuperAdmin) {
    throw new Error('Akses ditolak. Super Admin hanya memiliki akses baca.');
  }
  const vid = String(villageId || '').trim();
  if (!vid) {
    throw new Error('KDKMP belum dipilih.');
  }
  const status = payload.status === 'ordered' ? 'ordered' : 'draft';
  const purchaseDate = String(payload.purchase_date || getJakartaTodayDateString()).trim();
  const supplierId = payload.supplier_id ? String(payload.supplier_id).trim() : null;
  if (supplierId) {
    const supplierObj =
      ensureDemoSuppliers().find((s) => s.id === supplierId && s.village_id === vid) || null;
    if (!supplierObj) {
      throw new Error('Supplier tidak valid untuk KDKMP ini.');
    }
  }

  const rawItems = Array.isArray(payload.items) ? payload.items : [];
  if (rawItems.length === 0) {
    throw new Error('Daftar produk PO tidak boleh kosong.');
  }

  const seenProducts = new Set();
  const items = [];
  let totalAmount = 0;

  for (const raw of rawItems) {
    const pid = String(raw.product_id || '').trim();
    const qtyOrdered = Math.round(Number(raw.qty_ordered ?? raw.qty ?? 0));
    const unitCost = Math.round(Number(raw.unit_cost ?? 0));
    if (!pid) {
      throw new Error('Produk wajib dipilih.');
    }
    if (seenProducts.has(pid)) {
      throw new Error('Setiap produk hanya dapat muncul satu baris dalam PO.');
    }
    seenProducts.add(pid);
    const prod = findDemoProductRef(vid, pid);
    if (!prod) {
      throw new Error('Produk tidak ditemukan di KDKMP ini.');
    }
    if (!Number.isFinite(qtyOrdered) || qtyOrdered <= 0) {
      throw new Error(`Jumlah pesanan ${prod.name} harus lebih dari 0.`);
    }
    if (!Number.isFinite(unitCost) || unitCost < 0) {
      throw new Error(`Harga beli ${prod.name} tidak valid.`);
    }
    const sale = resolveProductSaleUnit(prod, raw.unit, {
      allowWhenLimited: false,
      allowWhenRetailOnly: true,
    });
    const reqUnit = String(raw.unit || '').trim();
    const limitCfg = normalizePurchaseLimitConfig(prod);
    if (
      limitCfg.enabled &&
      ((prod.pack_unit && reqUnit && reqUnit.toLowerCase() === String(prod.pack_unit).trim().toLowerCase()) ||
        Number(raw.conversion_factor) > 1)
    ) {
      throw new Error(
        `Produk bersubsidi ${prod.name} hanya dapat dibeli secara eceran (${prod.unit || 'pcs'}).`
      );
    }
    const factor = sale.conversionFactor;
    const unit = reqUnit ? sale.unit : (prod.unit || 'pcs');
    const subtotal = qtyOrdered * unitCost;
    totalAmount += subtotal;
    items.push({
      id: `00000000-0000-4000-8610-${String(++demoPoSeq).padStart(12, '0')}`,
      po_id: null,
      product_id: pid,
      qty_ordered: qtyOrdered,
      qty_received: 0,
      qty_returned: 0,
      unit_cost: unitCost,
      unit,
      conversion_factor: factor,
      base_qty: qtyOrdered * factor,
      subtotal,
    });
  }

  demoPoSeq += 1;
  const poId = `00000000-0000-4000-8600-${String(demoPoSeq).padStart(12, '0')}`;
  const dueDate = payload.due_date || purchaseDate;
  const nowIso = new Date().toISOString();

  const created = {
    id: poId,
    po_number: payload.po_number || nextDemoPoNumber(purchaseDate),
    village_id: vid,
    supplier_id: supplierId,
    purchase_date: purchaseDate,
    status,
    payment_status: 'unpaid',
    due_date: dueDate,
    total_amount: totalAmount,
    paid_amount: 0,
    note: String(payload.note || '').trim() || null,
    created_by: actorUserId ? String(actorUserId) : null,
    ordered_at: status === 'ordered' ? nowIso : null,
    received_at: null,
    created_at: nowIso,
    updated_at: nowIso,
    items: items.map((it) => ({ ...it, po_id: poId })),
  };

  writeDemoPurchaseOrders([created, ...ensureDemoPurchaseOrders()]);
  return enrichDemoPo(created);
}

export function updateDemoPurchaseOrder(
  poId,
  payload = {},
  { isSuperAdmin = false, villageId = null } = {}
) {
  if (isSuperAdmin) {
    throw new Error('Akses ditolak. Super Admin hanya memiliki akses baca.');
  }
  const all = ensureDemoPurchaseOrders();
  const idx = all.findIndex((p) => p.id === poId);
  if (idx === -1) {
    throw new Error('PO tidak ditemukan.');
  }
  const existing = all[idx];
  if (villageId && existing.village_id !== villageId) {
    throw new Error('Akses ditolak. Manager hanya dapat mengubah PO koperasinya.');
  }
  if (!['draft', 'ordered'].includes(existing.status)) {
    throw new Error('PO yang sudah diproses atau dibatalkan tidak dapat diedit.');
  }

  const nextStatus = payload.status
    ? (['draft', 'ordered', 'cancelled'].includes(payload.status) ? payload.status : existing.status)
    : existing.status;
  const purchaseDate = payload.purchase_date || existing.purchase_date;
  const supplierId = payload.supplier_id !== undefined ? (payload.supplier_id || null) : existing.supplier_id;
  if (supplierId) {
    const supplierObj =
      ensureDemoSuppliers().find((s) => s.id === supplierId && s.village_id === existing.village_id) ||
      null;
    if (!supplierObj) {
      throw new Error('Supplier tidak valid untuk KDKMP ini.');
    }
  }

  let nextItems = existing.items;
  let totalAmount = existing.total_amount;

  if (Array.isArray(payload.items)) {
    if (payload.items.length === 0) {
      throw new Error('Daftar produk PO tidak boleh kosong.');
    }
    const seenProducts = new Set();
    nextItems = [];
    totalAmount = 0;
    for (const raw of payload.items) {
      const pid = String(raw.product_id || '').trim();
      const qtyOrdered = Math.round(Number(raw.qty_ordered ?? raw.qty ?? 0));
      const unitCost = Math.round(Number(raw.unit_cost ?? 0));
      if (!pid || seenProducts.has(pid)) {
        throw new Error('Item PO tidak valid atau duplikat produk.');
      }
      seenProducts.add(pid);
      const prod = findDemoProductRef(existing.village_id, pid);
      if (!prod) {
        throw new Error('Produk tidak ditemukan di KDKMP ini.');
      }
      if (!Number.isFinite(qtyOrdered) || qtyOrdered <= 0) {
        throw new Error(`Jumlah pesanan ${prod.name} harus lebih dari 0.`);
      }
      if (!Number.isFinite(unitCost) || unitCost < 0) {
        throw new Error(`Harga beli ${prod.name} tidak valid.`);
      }
      const { unit, conversionFactor } = resolveDemoPoItemUnit(prod, raw);
      const subtotal = qtyOrdered * unitCost;
      totalAmount += subtotal;
      nextItems.push({
        id: raw.id || `00000000-0000-4000-8610-${String(++demoPoSeq).padStart(12, '0')}`,
        po_id: existing.id,
        product_id: pid,
        qty_ordered: qtyOrdered,
        qty_received: 0,
        qty_returned: 0,
        unit_cost: unitCost,
        unit,
        conversion_factor: conversionFactor,
        base_qty: qtyOrdered * conversionFactor,
        subtotal,
      });
    }
  }

  const nowIso = new Date().toISOString();
  const dueDate =
    payload.due_date !== undefined
      ? payload.due_date
      : existing.due_date || purchaseDate;

  const updated = {
    ...existing,
    supplier_id: supplierId,
    purchase_date: purchaseDate,
    due_date: dueDate,
    status: nextStatus,
    total_amount: totalAmount,
    note: payload.note !== undefined ? (String(payload.note || '').trim() || null) : existing.note,
    ordered_at: nextStatus === 'ordered' ? existing.ordered_at || nowIso : existing.ordered_at,
    updated_at: nowIso,
    items: nextItems,
  };

  const next = [...all];
  next[idx] = updated;
  writeDemoPurchaseOrders(next);
  return enrichDemoPo(updated);
}

export function cancelDemoPurchaseOrder(
  poId,
  { isSuperAdmin = false, villageId = null } = {}
) {
  return updateDemoPurchaseOrder(poId, { status: 'cancelled' }, { isSuperAdmin, villageId });
}

export function deleteDemoPurchaseOrder(
  poId,
  { isSuperAdmin = false, villageId = null } = {}
) {
  if (isSuperAdmin) {
    throw new Error('Akses ditolak. Super Admin hanya memiliki akses baca.');
  }
  const all = ensureDemoPurchaseOrders();
  const existing = all.find((p) => p.id === poId);
  if (!existing) {
    throw new Error('PO tidak ditemukan.');
  }
  if (villageId && existing.village_id !== villageId) {
    throw new Error('Akses ditolak. Manager hanya dapat menghapus PO koperasinya.');
  }
  const hasReceived = (existing.items || []).some((it) => Number(it.qty_received || 0) > 0);
  if (!['draft', 'cancelled'].includes(existing.status) || existing.paid_amount > 0 || hasReceived) {
    throw new Error('Hanya PO berstatus draft atau dibatalkan tanpa penerimaan/pembayaran yang dapat dihapus.');
  }
  writeDemoPurchaseOrders(all.filter((p) => p.id !== poId));
  return { success: true };
}

export function createDemoPoNote(
  villageId,
  { supplierId = null, purchaseDate = null, items = [], note = null, approve = false } = {},
  { isSuperAdmin = false, actorUserId = null } = {}
) {
  if (isSuperAdmin) {
    throw new Error('Akses ditolak. Super Admin hanya memiliki akses baca.');
  }
  const vid = String(villageId || '').trim();
  if (!vid) {
    throw new Error('KDKMP belum dipilih.');
  }
  if (!Array.isArray(items) || items.length === 0) {
    throw new Error('Daftar produk Catatan PO tidak boleh kosong.');
  }

  let sup = null;
  if (supplierId) {
    sup = ensureDemoSuppliers().find((s) => s.id === supplierId && s.village_id === vid) || null;
    if (!sup) {
      throw new Error('Supplier tidak valid untuk KDKMP ini.');
    }
  }

  const effectiveDate = String(purchaseDate || getJakartaTodayDateString()).trim();
  const cleanNote = String(note || '').trim() || null;
  const shouldApprove = Boolean(approve);
  const nowIso = new Date().toISOString();
  demoPoSeq += 1;
  const poId = `00000000-0000-4000-8600-${String(demoPoSeq).padStart(12, '0')}`;
  const poNumber = nextDemoPoNumber(effectiveDate);

  const seenProducts = new Set();
  const poItems = [];

  for (const raw of items) {
    const pid = String(raw.product_id || '').trim();
    const qty = Math.round(Number(raw.qty ?? raw.qty_ordered ?? 0));
    if (!pid) {
      throw new Error('Produk wajib dipilih.');
    }
    if (seenProducts.has(pid)) {
      throw new Error('Setiap produk hanya dapat muncul satu baris dalam Catatan PO.');
    }
    seenProducts.add(pid);
    const prod = findDemoProductRef(vid, pid);
    if (!prod) {
      throw new Error('Produk tidak ditemukan di KDKMP ini.');
    }
    if (!Number.isFinite(qty) || qty <= 0) {
      throw new Error(`Jumlah ${prod.name} harus lebih dari 0.`);
    }

    const { unit, conversionFactor } = resolveDemoPoItemUnit(prod, raw);
    const baseQty = qty * conversionFactor;

    poItems.push({
      id: `00000000-0000-4000-8610-${String(++demoPoSeq).padStart(12, '0')}`,
      po_id: poId,
      product_id: pid,
      qty_ordered: qty,
      qty_received: shouldApprove ? qty : 0,
      qty_returned: 0,
      unit_cost: 0,
      unit,
      conversion_factor: conversionFactor,
      base_qty: baseQty,
      subtotal: 0,
    });

    if (shouldApprove) {
      const oldQty = Math.max(0, Math.floor(Number(prod.stock_qty ?? 0) || 0));
      const newQty = oldQty + baseQty;
      const updatedProd = syncDemoProductStockStatus({
        ...prod,
        stock_qty: newQty,
        updated_at: nowIso,
      });
      demoProductsByVillage[vid] = (demoProductsByVillage[vid] || []).map((p) =>
        p.id === updatedProd.id ? updatedProd : p
      );

      appendDemoStockMovement({
        villageId: vid,
        product: updatedProd,
        movementType: 'po_receive',
        qtyBefore: oldQty,
        qtyDelta: baseQty,
        qtyAfter: newQty,
        unitCost: Number(prod.cost_price ?? 0),
        refTable: 'purchase_orders',
        refId: poId,
        note: cleanNote || `Disetujui POS Asli · ${poNumber} (${effectiveDate})`,
        actorUserId,
      });
    }
  }

  const created = {
    id: poId,
    po_number: poNumber,
    village_id: vid,
    supplier_id: sup ? sup.id : null,
    purchase_date: effectiveDate,
    status: shouldApprove ? 'received' : 'draft',
    payment_status: shouldApprove ? 'paid' : 'unpaid',
    due_date: effectiveDate,
    total_amount: 0,
    paid_amount: 0,
    note: cleanNote,
    created_by: actorUserId ? String(actorUserId) : null,
    ordered_at: shouldApprove ? nowIso : null,
    received_at: shouldApprove ? nowIso : null,
    created_at: nowIso,
    updated_at: nowIso,
    items: poItems,
  };

  writeDemoPurchaseOrders([created, ...ensureDemoPurchaseOrders()]);
  return enrichDemoPo(created);
}

export function approveDemoPoNote(
  poId,
  { note = null, isSuperAdmin = false, villageId = null, actorUserId = null } = {}
) {
  if (isSuperAdmin) {
    throw new Error('Akses ditolak. Super Admin hanya memiliki akses baca.');
  }
  const all = ensureDemoPurchaseOrders();
  const idx = all.findIndex((p) => p.id === poId);
  if (idx === -1) {
    throw new Error('Catatan PO tidak ditemukan.');
  }
  const existing = all[idx];
  if (villageId && existing.village_id !== villageId) {
    throw new Error('Akses ditolak.');
  }
  if (!['draft', 'ordered', 'partial'].includes(existing.status)) {
    throw new Error(`Catatan PO berstatus ${existing.status} tidak dapat disetujui lagi.`);
  }

  const cleanNote = String(note || '').trim() || null;
  const nowIso = new Date().toISOString();
  const nextPoItems = existing.items.map((it) => ({ ...it }));

  for (let i = 0; i < nextPoItems.length; i += 1) {
    const poi = nextPoItems[i];
    const remaining = Math.max(0, Number(poi.qty_ordered || 0) - Number(poi.qty_received || 0));
    if (remaining > 0) {
      const prod = findDemoProductRef(existing.village_id, poi.product_id);
      if (!prod) {
        throw new Error('Produk tidak ditemukan.');
      }
      const factor = Math.max(1, Math.round(Number(poi.conversion_factor ?? 1) || 1));
      const baseDelta = remaining * factor;
      const oldQty = Math.max(0, Math.floor(Number(prod.stock_qty ?? 0) || 0));
      const newQty = oldQty + baseDelta;

      const updatedProd = syncDemoProductStockStatus({
        ...prod,
        stock_qty: newQty,
        updated_at: nowIso,
      });
      demoProductsByVillage[existing.village_id] = (demoProductsByVillage[existing.village_id] || []).map((p) =>
        p.id === updatedProd.id ? updatedProd : p
      );

      appendDemoStockMovement({
        villageId: existing.village_id,
        product: updatedProd,
        movementType: 'po_receive',
        qtyBefore: oldQty,
        qtyDelta: baseDelta,
        qtyAfter: newQty,
        unitCost: Number(prod.cost_price ?? 0),
        refTable: 'purchase_orders',
        refId: existing.id,
        note: cleanNote || `Disetujui POS Asli · ${existing.po_number} (${existing.purchase_date})`,
        actorUserId,
      });
    }

    nextPoItems[i] = {
      ...poi,
      qty_received: poi.qty_ordered,
    };
  }

  const updated = {
    ...existing,
    status: 'received',
    ordered_at: existing.ordered_at || nowIso,
    received_at: existing.received_at || nowIso,
    note: cleanNote ? (existing.note ? `${existing.note}\n${cleanNote}` : cleanNote) : existing.note,
    updated_at: nowIso,
    items: nextPoItems,
  };

  const next = [...all];
  next[idx] = updated;
  writeDemoPurchaseOrders(next);
  return enrichDemoPo(updated);
}

// -------------------------------------------------------------
// F2-07: LAPORAN OPERASIONAL TERPADU (DEMO DATA)
// -------------------------------------------------------------

const REPORT_SECTIONS = new Set(['sales', 'inventory']);

function formatDemoKdkmpName(v) {
  if (!v) return 'KDKMP';
  const biz = String(v.business_name || '').trim();
  if (biz) return biz;
  const typeLabel = String(v.type || '').toLowerCase() === 'kelurahan' ? 'Kelurahan' : 'Desa';
  return `KDKMP ${typeLabel} ${v.name}`;
}

function getDemoVillageScopeList() {
  const subMap = new Map(demoSubdistricts.map((s) => [s.id, s]));
  return demoVillages.map((v) => {
    const sub = subMap.get(v.subdistrict_id) || null;
    return {
      ...v,
      subdistrict_name: v.subdistrict_name || sub?.name || '-',
      subdistrict_is_active: Boolean(sub?.is_active),
      display_name: formatDemoKdkmpName(v),
    };
  });
}

function resolveReportDateRange({ from, to, now = new Date() }) {
  const todayStr = getJakartaDateParts(now).dateString;
  const cleanTo = to ? String(to).trim() : todayStr;
  const cleanFrom = from ? String(from).trim() : shiftIsoDate(cleanTo, -6);

  if (!/^\d{4}-\d{2}-\d{2}$/.test(cleanFrom) || !/^\d{4}-\d{2}-\d{2}$/.test(cleanTo)) {
    const err = new Error('Format tanggal laporan harus YYYY-MM-DD.');
    err.code = '22023';
    throw err;
  }
  if (cleanFrom > cleanTo) {
    const err = new Error('Tanggal awal tidak boleh melebihi tanggal akhir.');
    err.code = '22023';
    throw err;
  }
  const diffDays = Math.round(
    (new Date(`${cleanTo}T00:00:00Z`).getTime() - new Date(`${cleanFrom}T00:00:00Z`).getTime()) /
      86400000
  );
  if (diffDays > 366) {
    const err = new Error('Rentang laporan maksimal 366 hari.');
    err.code = '22023';
    throw err;
  }
  return { fromDate: cleanFrom, toDate: cleanTo, diffDays };
}

export function getDemoOperationalReport({
  villageId = null,
  from = null,
  to = null,
  section = 'sales',
  isSuperAdmin = false,
  now = new Date(),
} = {}) {
  const cleanVillageId = villageId ? String(villageId).trim() : null;
  if (!cleanVillageId && !isSuperAdmin) {
    const err = new Error('Akses ditolak. Rekap seluruh koperasi hanya untuk super admin.');
    err.code = '42501';
    throw err;
  }

  const cleanSection = String(section || 'sales').trim().toLowerCase();
  if (!REPORT_SECTIONS.has(cleanSection)) {
    const err = new Error(`Jenis laporan tidak valid: ${section}`);
    err.code = '22023';
    throw err;
  }

  const { fromDate, toDate, diffDays } = resolveReportDateRange({ from, to, now });
  const scopedVillages = getDemoVillageScopeList();
  const villageById = new Map(scopedVillages.map((v) => [v.id, v]));

  const basePayload = {
    section: cleanSection,
    from_date: fromDate,
    to_date: toDate,
    village_id: cleanVillageId,
    by_village: [],
    by_subdistrict: [],
  };

  if (cleanSection === 'sales') {
    const allCompleted = getDemoOrders({
      villageId: cleanVillageId,
      status: 'completed',
      isSuperAdmin,
    }).filter((o) => {
      if (String(o.channel || '').trim() === 'pos') return false;
      const d = getJakartaDateParts(o.created_at).dateString;
      return d >= fromDate && d <= toDate;
    });

    const summary = {
      order_count: allCompleted.length,
      items_count: 0,
      subtotal_sales: 0,
      discount_total: 0,
      delivery_fee_total: 0,
      product_sales: 0,
      net_sales: 0,
      average_order_value: 0,
    };

    const pmMap = new Map();
    const dmMap = new Map();
    const dailyMap = new Map();
    const villageSalesMap = new Map();

    for (const o of allCompleted) {
      const total = Math.max(0, Number(o.total || 0));
      const deliveryFee = Math.max(0, Number(o.delivery_fee || 0));
      const discount = Math.max(0, Number(o.discount_amount || 0));
      const productSales = Math.max(0, total - deliveryFee);
      const subtotal =
        Number(o.subtotal || 0) > 0
          ? Number(o.subtotal)
          : Math.max(0, productSales + discount);

      summary.items_count += Number(o.items_count || 0);
      summary.subtotal_sales += subtotal;
      summary.discount_total += discount;
      summary.delivery_fee_total += deliveryFee;
      summary.product_sales += productSales;
      summary.net_sales += total;

      const pmKey = String(o.payment_method || '').trim() || 'Lainnya';
      const pmCur = pmMap.get(pmKey) || { payment_method: pmKey, order_count: 0, net_sales: 0 };
      pmCur.order_count += 1;
      pmCur.net_sales += total;
      pmMap.set(pmKey, pmCur);

      const dmKey = String(o.delivery_method || '').trim() || 'Lainnya';
      const dmCur = dmMap.get(dmKey) || { delivery_method: dmKey, order_count: 0, net_sales: 0 };
      dmCur.order_count += 1;
      dmCur.net_sales += total;
      dmMap.set(dmKey, dmCur);

      const dStr = getJakartaDateParts(o.created_at).dateString;
      const dayCur = dailyMap.get(dStr) || { order_count: 0, net_sales: 0 };
      dayCur.order_count += 1;
      dayCur.net_sales += total;
      dailyMap.set(dStr, dayCur);

      if (!cleanVillageId) {
        const vs = villageSalesMap.get(o.village_id) || {
          order_count: 0,
          net_sales: 0,
          product_sales: 0,
          discount_total: 0,
          delivery_fee_total: 0,
        };
        vs.order_count += 1;
        vs.net_sales += total;
        vs.product_sales += productSales;
        vs.discount_total += discount;
        vs.delivery_fee_total += deliveryFee;
        villageSalesMap.set(o.village_id, vs);
      }
    }

    summary.average_order_value =
      summary.order_count > 0 ? Math.round(summary.net_sales / summary.order_count) : 0;

    const daily = [];
    for (let i = 0; i <= diffDays; i += 1) {
      const dateStr = shiftIsoDate(fromDate, i);
      const cur = dailyMap.get(dateStr) || { order_count: 0, net_sales: 0 };
      daily.push({
        date: dateStr,
        day_label: `${dateStr.slice(8, 10)}/${dateStr.slice(5, 7)}`,
        order_count: cur.order_count,
        net_sales: cur.net_sales,
      });
    }

    let by_village = [];
    let by_subdistrict = [];
    if (!cleanVillageId) {
      by_village = scopedVillages
        .filter((v) => (v.is_active && v.subdistrict_is_active) || villageSalesMap.has(v.id))
        .map((v) => {
          const vs = villageSalesMap.get(v.id) || {};
          return {
            village_id: v.id,
            village_name: v.display_name,
            subdistrict_name: v.subdistrict_name,
            order_count: vs.order_count || 0,
            net_sales: vs.net_sales || 0,
            product_sales: vs.product_sales || 0,
            discount_total: vs.discount_total || 0,
            delivery_fee_total: vs.delivery_fee_total || 0,
          };
        })
        .sort(
          (a, b) =>
            b.net_sales - a.net_sales ||
            b.order_count - a.order_count ||
            a.village_name.localeCompare(b.village_name, 'id')
        );

      const subSalesMap = new Map();
      for (const [vid, vs] of villageSalesMap.entries()) {
        const subId = villageById.get(vid)?.subdistrict_id;
        if (!subId) continue;
        const cur = subSalesMap.get(subId) || { order_count: 0, net_sales: 0, product_sales: 0 };
        cur.order_count += vs.order_count;
        cur.net_sales += vs.net_sales;
        cur.product_sales += vs.product_sales;
        subSalesMap.set(subId, cur);
      }

      by_subdistrict = demoSubdistricts
        .filter((s) => s.is_active || subSalesMap.has(s.id))
        .map((s) => {
          const ss = subSalesMap.get(s.id) || {};
          return {
            subdistrict_id: s.id,
            subdistrict_name: s.name,
            order_count: ss.order_count || 0,
            net_sales: ss.net_sales || 0,
            product_sales: ss.product_sales || 0,
          };
        })
        .sort(
          (a, b) =>
            b.net_sales - a.net_sales ||
            b.order_count - a.order_count ||
            a.subdistrict_name.localeCompare(b.subdistrict_name, 'id')
        );
    }

    return {
      ...basePayload,
      summary,
      by_payment_method: Array.from(pmMap.values()).sort(
        (a, b) =>
          b.net_sales - a.net_sales ||
          b.order_count - a.order_count ||
          a.payment_method.localeCompare(b.payment_method, 'id')
      ),
      by_delivery_method: Array.from(dmMap.values()).sort(
        (a, b) =>
          b.net_sales - a.net_sales ||
          b.order_count - a.order_count ||
          a.delivery_method.localeCompare(b.delivery_method, 'id')
      ),
      daily,
      by_village,
      by_subdistrict,
    };
  }

  // SECTION: INVENTORY
  const products = cleanVillageId
    ? getDemoAdminProductsByVillageId(cleanVillageId)
    : getAllDemoAdminProducts();
  const productMap = new Map(products.map((p) => [p.id, p]));

  const invSummary = {
    total_sku: products.length,
    tracked_sku: 0,
    total_units: 0,
    low_stock_count: 0,
    out_of_stock_count: 0,
  };

  const lowStockList = [];
  const villageInvMap = new Map();

  for (const p of products) {
    const qty = Math.max(0, Number(p.stock_qty || 0));
    const minStock = Number(p.min_stock || 0);
    const tracked = Boolean(p.track_stock);
    const isLow = tracked && qty <= minStock;

    if (tracked) invSummary.tracked_sku += 1;
    invSummary.total_units += qty;
    if (isLow) {
      invSummary.low_stock_count += 1;
      lowStockList.push({
        product_id: p.id,
        name: p.name,
        category_name: p.category_name || null,
        unit: p.unit || 'pcs',
        stock_qty: qty,
        min_stock: minStock,
        price: Number(p.price || 0),
        stock_status: p.stock_status || 'tersedia',
        village_id: p.village_id,
        kdkmp_name: p.kdkmp_name || formatDemoKdkmpName(villageById.get(p.village_id)),
      });
    }
    if (p.stock_status === 'habis' || (tracked && qty <= 0)) {
      invSummary.out_of_stock_count += 1;
    }

    if (!cleanVillageId) {
      const vi = villageInvMap.get(p.village_id) || {
        total_sku: 0,
        total_units: 0,
        low_stock_count: 0,
      };
      vi.total_sku += 1;
      vi.total_units += qty;
      if (isLow) vi.low_stock_count += 1;
      villageInvMap.set(p.village_id, vi);
    }
  }

  lowStockList.sort(
    (a, b) =>
      a.stock_qty - a.min_stock - (b.stock_qty - b.min_stock) ||
      a.stock_qty - b.stock_qty ||
      a.name.localeCompare(b.name, 'id')
  );

  const mvTypes = [
    { movement_type: 'sale_pos', label: 'Penjualan Aplikasi', core: true },
    { movement_type: 'sale_cancel', label: 'Batal Transaksi', core: true },
    { movement_type: 'po_receive', label: 'Catatan PO (POS Asli)', core: true },
    { movement_type: 'manual_adjust', label: 'Edit Manual Stok (POS/Koreksi)', core: true },
    { movement_type: 'po_return', label: 'Retur Supplier', core: false },
    { movement_type: 'opname', label: 'Stock Opname', core: false },
  ];
  const mvMap = new Map(
    mvTypes.map((mt) => [
      mt.movement_type,
      {
        movement_type: mt.movement_type,
        label: mt.label,
        movement_count: 0,
        total_in: 0,
        total_out: 0,
        net_qty: 0,
      },
    ])
  );

  const scopedMovementsInRange = demoStockMovements.filter((m) => {
    if (cleanVillageId && m.village_id !== cleanVillageId) return false;
    const d = getJakartaDateParts(m.created_at).dateString;
    return d >= fromDate && d <= toDate;
  });

  for (const m of scopedMovementsInRange) {
    const entry = mvMap.get(m.movement_type);
    if (!entry) continue;
    const delta = Number(m.qty_delta || 0);
    entry.movement_count += 1;
    if (delta > 0) entry.total_in += delta;
    if (delta < 0) entry.total_out += -delta;
    entry.net_qty += delta;
  }

  const movements_summary = mvTypes
    .map((mt) => ({ meta: mt, row: mvMap.get(mt.movement_type) }))
    .filter(({ meta, row }) => meta.core || row.movement_count > 0)
    .map(({ row }) => row);

  const manual_adjustments = scopedMovementsInRange
    .filter((m) => m.movement_type === 'manual_adjust')
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
    .slice(0, 100)
    .map((m) => {
      const prod = productMap.get(m.product_id);
      return {
        id: m.id,
        product_id: m.product_id,
        product_name: prod?.name || 'Produk',
        unit: prod?.unit || 'pcs',
        village_id: m.village_id,
        kdkmp_name: formatDemoKdkmpName(villageById.get(m.village_id)),
        qty_before: Number(m.qty_before || 0),
        qty_delta: Number(m.qty_delta || 0),
        qty_after: Number(m.qty_after || 0),
        note: m.note || null,
        created_at: m.created_at,
      };
    });

  let by_village = [];
  let by_subdistrict = [];
  if (!cleanVillageId) {
    by_village = scopedVillages
      .filter((v) => (v.is_active && v.subdistrict_is_active) || villageInvMap.has(v.id))
      .map((v) => {
        const vi = villageInvMap.get(v.id) || {};
        return {
          village_id: v.id,
          village_name: v.display_name,
          subdistrict_name: v.subdistrict_name,
          total_sku: vi.total_sku || 0,
          total_units: vi.total_units || 0,
          low_stock_count: vi.low_stock_count || 0,
        };
      })
      .sort(
        (a, b) =>
          b.low_stock_count - a.low_stock_count ||
          b.total_units - a.total_units ||
          a.village_name.localeCompare(b.village_name, 'id')
      );

    const subInvMap = new Map();
    for (const [vid, vi] of villageInvMap.entries()) {
      const subId = villageById.get(vid)?.subdistrict_id;
      if (!subId) continue;
      const cur = subInvMap.get(subId) || {
        total_sku: 0,
        total_units: 0,
        low_stock_count: 0,
      };
      cur.total_sku += vi.total_sku;
      cur.total_units += vi.total_units;
      cur.low_stock_count += vi.low_stock_count;
      subInvMap.set(subId, cur);
    }

    by_subdistrict = demoSubdistricts
      .filter((s) => s.is_active || subInvMap.has(s.id))
      .map((s) => {
        const si = subInvMap.get(s.id) || {};
        return {
          subdistrict_id: s.id,
          subdistrict_name: s.name,
          total_sku: si.total_sku || 0,
          total_units: si.total_units || 0,
          low_stock_count: si.low_stock_count || 0,
        };
      })
      .sort(
        (a, b) =>
          b.low_stock_count - a.low_stock_count ||
          b.total_units - a.total_units ||
          a.subdistrict_name.localeCompare(b.subdistrict_name, 'id')
      );
  }

  return {
    ...basePayload,
    summary: invSummary,
    low_stock_products: lowStockList.slice(0, 200),
    movements_summary,
    manual_adjustments,
    by_village,
    by_subdistrict,
  };
}

const VALID_SALES_EXPORT_CHANNELS = new Set(['all', 'catalog_wa', 'kopdes']);
const VALID_INVENTORY_EXPORT_DATASETS = new Set([
  'all_products',
  'low_stock',
  'stock_movements',
  'manual_adjustments',
]);

function assertDemoReportScope(villageId, isSuperAdmin) {
  const cleanVillageId = villageId ? String(villageId).trim() : null;
  if (!cleanVillageId && !isSuperAdmin) {
    const err = new Error('Akses ditolak. Ekspor seluruh koperasi hanya untuk super admin.');
    err.code = '42501';
    throw err;
  }
  return cleanVillageId;
}

/**
 * Ambil data transaksi selesai non-POS untuk ekspor CSV Laporan Penjualan (mode demo).
 */
export function getDemoSalesExportData({
  villageId = null,
  from = null,
  to = null,
  channel = 'all',
  isSuperAdmin = false,
  now = new Date(),
} = {}) {
  const cleanVillageId = assertDemoReportScope(villageId, isSuperAdmin);
  const cleanChannel = String(channel || 'all').trim().toLowerCase() || 'all';
  if (!VALID_SALES_EXPORT_CHANNELS.has(cleanChannel)) {
    const err = new Error(`Filter sumber transaksi tidak valid: ${channel}`);
    err.code = '22023';
    throw err;
  }

  const { fromDate, toDate } = resolveReportDateRange({ from, to, now });
  const scopedVillages = getDemoVillageScopeList();
  const villageById = new Map(scopedVillages.map((v) => [v.id, v]));
  const allProducts = cleanVillageId
    ? getDemoAdminProductsByVillageId(cleanVillageId)
    : getAllDemoAdminProducts();
  const productMap = new Map(allProducts.map((p) => [p.id, p]));

  const matchingOrders = getDemoOrders({
    villageId: cleanVillageId,
    status: 'completed',
    isSuperAdmin,
  })
    .filter((o) => {
      const ch = String(o.channel || 'catalog_wa').trim().toLowerCase() || 'catalog_wa';
      if (ch === 'pos') return false;
      if (cleanChannel !== 'all' && ch !== cleanChannel) return false;
      const d = getJakartaDateParts(o.created_at).dateString;
      return d >= fromDate && d <= toDate;
    })
    .sort((a, b) => {
      const tDiff = new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
      if (tDiff !== 0) return tDiff;
      return String(a.order_number || '').localeCompare(String(b.order_number || ''), 'id');
    });

  const productCategories = {};
  const transactions = matchingOrders.map((o) => {
    const vInfo = villageById.get(o.village_id) || null;
    const deliveryFee = Math.max(0, Number(o.delivery_fee || 0));
    const discountAmount = Math.max(0, Number(o.discount_amount || 0));
    const total = Math.max(0, Number(o.total || 0));
    const subtotal =
      Number(o.subtotal || 0) > 0
        ? Number(o.subtotal)
        : Math.max(0, total - deliveryFee + discountAmount);
    const items = Array.isArray(o.items) ? o.items : [];

    for (const it of items) {
      const pid = String(it?.product_id || it?.id || '').trim();
      if (!pid || Object.prototype.hasOwnProperty.call(productCategories, pid)) continue;
      const prod = productMap.get(pid);
      if (prod?.category_name) {
        productCategories[pid] = prod.category_name;
      }
    }

    return {
      id: o.id,
      order_number: o.order_number,
      village_id: o.village_id,
      kdkmp_name: vInfo?.display_name || formatDemoKdkmpName(vInfo),
      subdistrict_name: vInfo?.subdistrict_name || '-',
      channel: String(o.channel || 'catalog_wa').trim() || 'catalog_wa',
      status: o.status,
      customer_name: String(o.customer_name || '').trim() || 'Pelanggan Umum',
      customer_phone: o.customer_phone || '',
      customer_address: o.customer_address || '',
      customer_nik: o.customer_nik || null,
      customer_kk: o.customer_kk || null,
      delivery_method: String(o.delivery_method || '').trim() || 'Diantar',
      payment_method: String(o.payment_method || '').trim() || 'COD',
      items,
      items_count: Number(o.items_count || 0),
      subtotal,
      discount_amount: discountAmount,
      delivery_fee: deliveryFee,
      total,
      note: o.note || '',
      created_at: o.created_at,
    };
  });

  return {
    from_date: fromDate,
    to_date: toDate,
    village_id: cleanVillageId,
    channel: cleanChannel,
    transactions,
    product_categories: productCategories,
  };
}

/**
 * Ambil data persediaan utuh (tanpa batas 100/200 & tanpa cost_price) untuk ekspor CSV (mode demo).
 */
export function getDemoInventoryExportData({
  villageId = null,
  from = null,
  to = null,
  dataset = 'all_products',
  isSuperAdmin = false,
  now = new Date(),
} = {}) {
  const cleanVillageId = assertDemoReportScope(villageId, isSuperAdmin);
  const cleanDataset = String(dataset || 'all_products').trim().toLowerCase() || 'all_products';
  if (!VALID_INVENTORY_EXPORT_DATASETS.has(cleanDataset)) {
    const err = new Error(`Jenis ekspor persediaan tidak valid: ${dataset}`);
    err.code = '22023';
    throw err;
  }

  const { fromDate, toDate } = resolveReportDateRange({ from, to, now });
  const scopedVillages = getDemoVillageScopeList();
  const villageById = new Map(scopedVillages.map((v) => [v.id, v]));
  const products = cleanVillageId
    ? getDemoAdminProductsByVillageId(cleanVillageId)
    : getAllDemoAdminProducts();

  if (cleanDataset === 'all_products' || cleanDataset === 'low_stock') {
    const rows = products
      .filter((p) => {
        if (cleanDataset !== 'low_stock') return true;
        return Boolean(p.track_stock) && Number(p.stock_qty || 0) <= Number(p.min_stock ?? 5);
      })
      .map((p) => {
        const vInfo = villageById.get(p.village_id) || null;
        return {
          product_id: p.id,
          name: p.name,
          category_name: p.category_name || '',
          barcode: p.barcode || '',
          unit: p.unit || 'pcs',
          pack_unit: p.pack_unit || null,
          pack_qty: p.pack_qty ?? null,
          retail_only: p.retail_only !== false,
          track_stock: Boolean(p.track_stock),
          stock_qty: Math.max(0, Number(p.stock_qty || 0)),
          min_stock: Math.max(0, Number(p.min_stock ?? 0)),
          stock_status: p.stock_status || 'ready',
          price: Math.max(0, Number(p.price || 0)),
          purchase_limit_enabled: Boolean(p.purchase_limit_enabled),
          village_id: p.village_id,
          kdkmp_name: p.kdkmp_name || vInfo?.display_name || formatDemoKdkmpName(vInfo),
          subdistrict_name: vInfo?.subdistrict_name || '-',
          updated_at: p.updated_at || null,
        };
      })
      .sort((a, b) => {
        if (cleanDataset === 'low_stock') {
          return (
            a.stock_qty - a.min_stock - (b.stock_qty - b.min_stock) ||
            a.stock_qty - b.stock_qty ||
            a.name.localeCompare(b.name, 'id')
          );
        }
        return (
          a.kdkmp_name.localeCompare(b.kdkmp_name, 'id') ||
          a.category_name.localeCompare(b.category_name, 'id') ||
          a.name.localeCompare(b.name, 'id')
        );
      });

    return {
      dataset: cleanDataset,
      from_date: fromDate,
      to_date: toDate,
      village_id: cleanVillageId,
      rows,
    };
  }

  const productMap = new Map(products.map((p) => [p.id, p]));
  const rows = demoStockMovements
    .filter((m) => {
      if (cleanVillageId && m.village_id !== cleanVillageId) return false;
      if (cleanDataset === 'manual_adjustments' && m.movement_type !== 'manual_adjust') {
        return false;
      }
      const d = getJakartaDateParts(m.created_at).dateString;
      return d >= fromDate && d <= toDate;
    })
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
    .map((m) => {
      const prod = productMap.get(m.product_id);
      const vInfo = villageById.get(m.village_id) || null;
      return {
        id: m.id,
        created_at: m.created_at,
        village_id: m.village_id,
        kdkmp_name: vInfo?.display_name || formatDemoKdkmpName(vInfo),
        subdistrict_name: vInfo?.subdistrict_name || '-',
        product_id: m.product_id,
        product_name: prod?.name || 'Produk',
        barcode: prod?.barcode || '',
        unit: prod?.unit || 'pcs',
        movement_type: m.movement_type,
        qty_before: Number(m.qty_before || 0),
        qty_delta: Number(m.qty_delta || 0),
        qty_after: Number(m.qty_after || 0),
        ref_table: m.ref_table || null,
        note: m.note || '',
      };
    });

  return {
    dataset: cleanDataset,
    from_date: fromDate,
    to_date: toDate,
    village_id: cleanVillageId,
    rows,
  };
}
