import { isReservedSlug } from '../config/reservedSlugs';
import { isValidPhone, normalizePhone } from './whatsapp';
import {
  computeMovingAverageCost,
  computePoDueDate,
  computePoPaymentStatus,
  getJakartaTodayDateString,
  isLowStock,
  shiftIsoDate,
} from './inventory';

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

export const SUPER_ADMIN_USER_ID = '00000000-0000-4000-9000-000000000001';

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
    free_delivery_min: dirRow.free_delivery_min,
    delivery_note: dirRow.delivery_note,
    is_temp_closed: Boolean(dirRow.is_temp_closed),
    temp_close_note: dirRow.temp_close_note ?? null,
    delivery_fee: Math.max(0, Math.round(Number(dirRow.delivery_fee ?? 0) || 0)),
    is_active: dirRow.is_active,
  };
}

function toCatalogProductShape(p, categoryName = p.category_name ?? null) {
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
    stock_status: p.stock_status || 'ready',
    stock_qty: Math.max(0, Math.floor(Number(p.stock_qty ?? 0) || 0)),
    track_stock: p.track_stock !== false,
    image_url: p.image_url ?? null,
    is_featured: Boolean(p.is_featured),
    sort_order: Number(p.sort_order ?? 0),
    updated_at: p.updated_at || '2026-11-09T00:00:00Z',
  };
}

export function syncDemoProductStockStatus(product) {
  if (!product || typeof product !== 'object') return product;
  const trackStock = product.track_stock !== false;
  const stockQty = Math.max(0, Math.floor(Number(product.stock_qty ?? 0) || 0));
  const minStock = Math.max(0, Math.floor(Number(product.min_stock ?? 5) || 0));
  const costPrice = Math.max(0, Math.round(Number(product.cost_price ?? 0) || 0));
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

function readPersistedDemoVillages() {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const raw = window.localStorage.getItem(DEMO_VILLAGES_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed.map((v) => ({
            ...v,
            is_temp_closed: Boolean(v.is_temp_closed),
            temp_close_note: v.temp_close_note ?? null,
            delivery_fee: Math.max(0, Math.round(Number(v.delivery_fee ?? 0) || 0)),
          }));
        }
      }
    }
  } catch {
    // ignore storage errors
  }
  return INITIAL_VILLAGE_DIRECTORY.map((v) => ({ ...v }));
}

function writePersistedDemoVillages(villages) {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      if (villages) {
        window.localStorage.setItem(
          DEMO_VILLAGES_STORAGE_KEY,
          JSON.stringify(villages)
        );
      } else {
        window.localStorage.removeItem(DEMO_VILLAGES_STORAGE_KEY);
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
  resetDemoCashShifts();
  resetDemoOrderLogs();
  resetDemoOrders();
  resetDemoSuppliersAndPOs();
  resetDemoStockOpnames();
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
    .map((p) => ({
      ...p,
      master_product_id: p.master_product_id ?? null,
      category_name: p.category_id ? (catMap.get(p.category_id) ?? null) : null,
      kdkmp_name: kdkmpName,
      village_name: villageName,
    }))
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
      allProducts.push({
        ...p,
        master_product_id: p.master_product_id ?? null,
        category_name: p.category_id ? (catMap.get(p.category_id) ?? p.category_name ?? null) : null,
        kdkmp_name: kdkmpName,
        village_name: villageName,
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

  const nowIso = new Date().toISOString();
  const updated = {
    ...current,
    ...(patch.name !== undefined ? { name: String(patch.name).trim() } : {}),
    ...(patch.description !== undefined
      ? { description: patch.description ? String(patch.description).trim() : null }
      : {}),
    ...(patch.unit !== undefined ? { unit: String(patch.unit || 'pcs').trim() || 'pcs' } : {}),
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
  min_stock = 5,
  track_stock = true,
  stock_status = 'ready',
  is_featured = false,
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
  const parsedMinStock = Math.max(0, Math.floor(Number(min_stock ?? 5) || 0));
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
    stock_status: resolvedStatus,
    stock_qty: parsedStockQty,
    min_stock: parsedMinStock,
    track_stock: parsedTrackStock,
    image_url: master.image_url,
    is_featured: Boolean(is_featured),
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

  const allLogs = getDemoOrderLogs();
  const matchingLogs = allLogs.filter((log) => {
    if (!isSuperAdmin && villageId && log.village_id !== villageId) {
      return false;
    }
    const logDateParts = getJakartaDateParts(new Date(log.created_at));
    return logDateParts.dateString >= startDateStr && logDateParts.dateString <= todayParts.dateString;
  });

  const checkoutCount = matchingLogs.length;
  const totalValue = matchingLogs.reduce((sum, log) => sum + Number(log.total || 0), 0);
  const averageValue = checkoutCount > 0 ? Math.round(totalValue / checkoutCount) : 0;

  // Top 5 Produk
  const productTotals = new Map();
  const allProducts = getAllDemoAdminProducts();
  for (const log of matchingLogs) {
    if (Array.isArray(log.items)) {
      for (const it of log.items) {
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

  for (const log of matchingLogs) {
    const parts = getJakartaDateParts(new Date(log.created_at));
    const entry = dailyMap.get(parts.dateString);
    if (entry) {
      entry.checkout_count += 1;
      entry.total_value += Number(log.total || 0);
    }
  }

  const dailyStats = Array.from(dailyMap.values());

  // Agregat per Koperasi & per Kecamatan (super admin)
  const byVillageMap = new Map();
  const villages = getDemoVillages();
  const subdistricts = getDemoSubdistricts();

  for (const log of matchingLogs) {
    const vid = log.village_id;
    const cur = byVillageMap.get(vid) || { checkout_count: 0, total_value: 0 };
    cur.checkout_count += 1;
    cur.total_value += Number(log.total || 0);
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
export const ORDER_STATUSES = ['pending', 'processing', 'completed', 'cancelled'];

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
      hoursAgo: 1,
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
      order_number: 'POS-20261111-009',
      village_id: GOLOKAN_VILLAGE_ID,
      channel: 'pos',
      customer_name: 'Ibu Sulastri (Kasir)',
      customer_phone: '',
      customer_address: '',
      delivery_method: 'Ambil di Koperasi',
      payment_method: 'Tunai',
      items: [
        { product_id: pBerasPandan.id, name: pBerasPandan.name, qty: 1, price: pBerasPandan.price, unit: pBerasPandan.unit },
        { product_id: pGula1kg.id, name: pGula1kg.name, qty: 2, price: pGula1kg.price, unit: pGula1kg.unit },
      ],
      note: 'Pembelian langsung di loket KDKMP',
      status: 'completed',
      daysAgo: 0,
      hoursAgo: 2,
    },
    {
      id: 'order-demo-10',
      order_number: 'POS-20261110-010',
      village_id: SUKOREJO_VILLAGE_ID,
      channel: 'pos',
      customer_name: 'Pak Hendro (Kasir)',
      customer_phone: '',
      customer_address: '',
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

  // Filter search
  if (search && String(search).trim()) {
    const q = String(search).trim().toLowerCase();
    list = list.filter(
      (o) =>
        o.customer_name.toLowerCase().includes(q) ||
        o.order_number.toLowerCase().includes(q) ||
        (o.customer_phone && o.customer_phone.includes(q))
    );
  }

  // Urutkan tanggal terbaru
  return list.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
}

export function createDemoOrder({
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
  orderNumber,
}) {
  if (!villageId) {
    throw new Error('ID Koperasi wajib diisi.');
  }
  if (!customerName || !String(customerName).trim()) {
    throw new Error('Nama pemesan wajib diisi.');
  }

  const safeItems = Array.isArray(items)
    ? items.map((it) => ({
        product_id: String(it.product_id ?? it.productId ?? it.id ?? '').trim(),
        name: String(it.name || 'Produk').trim(),
        qty: Math.max(1, Math.round(Number(it.qty) || 1)),
        price: Math.max(0, Math.round(Number(it.price) || 0)),
        unit: String(it.unit || 'pcs').trim(),
      }))
    : [];

  const computedTotal = total !== undefined
    ? Math.max(0, Math.round(Number(total) || 0))
    : safeItems.reduce((sum, it) => sum + it.qty * it.price, 0);

  const totalQty = safeItems.reduce((sum, it) => sum + it.qty, 0);
  const safeCount = Math.max(1, Math.round(Number(itemsCount) || totalQty || 1));
  const now = new Date();
  const dateStr = now.toISOString().slice(0, 10).replace(/-/g, '');
  const randCode = Math.random().toString(36).substring(2, 6).toUpperCase();
  const num = orderNumber || `ORD-${dateStr}-${randCode}`;

  const newOrder = {
    id: `order-demo-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    order_number: num,
    village_id: String(villageId).trim(),
    channel: 'catalog_wa',
    shift_id: null,
    customer_name: String(customerName).trim(),
    customer_phone: String(customerPhone || '').trim(),
    customer_address: String(customerAddress || '').trim(),
    delivery_method: String(deliveryMethod || 'Diantar').trim(),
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
    created_at: now.toISOString(),
    updated_at: now.toISOString(),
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

function assertDemoOrderMutable(existing, { isSuperAdmin = false, villageId = null } = {}, actionLabel = 'mengelola') {
  if (isSuperAdmin) {
    throw new Error('Akses ditolak. Super Admin hanya memiliki akses baca untuk transaksi.');
  }
  if (villageId && existing.village_id !== villageId) {
    throw new Error(`Akses ditolak. Manager hanya dapat ${actionLabel} transaksi koperasinya.`);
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
      const qty = Math.max(0, Math.round(Number(item.qty) || 0));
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
  assertDemoOrderMutable(existing, { isSuperAdmin, villageId }, 'mengelola');

  if (existing.stock_deducted && patch.items !== undefined) {
    throw new Error('Daftar produk tidak dapat diubah setelah stok dipotong.');
  }

  const updated = {
    ...existing,
    ...patch,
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

export const DEMO_CASH_SHIFTS_KEY = 'kdkmp:demo_cash_shifts';
export const DEMO_CASH_DRAWER_LOGS_KEY = 'kdkmp:demo_cash_drawer_logs';

let demoCashShifts = null;
let demoCashDrawerLogs = null;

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

function ensureDemoCashShifts() {
  if (!demoCashShifts) {
    demoCashShifts = readPersistedDemoList(DEMO_CASH_SHIFTS_KEY) || [];
  }
  return demoCashShifts;
}

function ensureDemoCashDrawerLogs() {
  if (!demoCashDrawerLogs) {
    demoCashDrawerLogs = readPersistedDemoList(DEMO_CASH_DRAWER_LOGS_KEY) || [];
  }
  return demoCashDrawerLogs;
}

export function resetDemoCashShifts() {
  demoCashShifts = [];
  demoCashDrawerLogs = [];
  writePersistedDemoList(DEMO_CASH_SHIFTS_KEY, null);
  writePersistedDemoList(DEMO_CASH_DRAWER_LOGS_KEY, null);
}

export function getDemoActiveCashShift(villageId) {
  if (!villageId) return null;
  const shifts = ensureDemoCashShifts();
  const found = shifts
    .filter((s) => s.village_id === villageId && s.status === 'open')
    .sort((a, b) => new Date(b.opened_at) - new Date(a.opened_at))[0];
  return found ? { ...found } : null;
}

export function listDemoCashShifts({ villageId = null, isSuperAdmin = false, limit = 20 } = {}) {
  let list = [...ensureDemoCashShifts()];
  if (!isSuperAdmin) {
    if (!villageId) return [];
    list = list.filter((s) => s.village_id === villageId);
  } else if (villageId) {
    list = list.filter((s) => s.village_id === villageId);
  }
  const safeLimit = Math.min(Math.max(Number(limit) || 20, 1), 100);
  return list
    .sort((a, b) => new Date(b.opened_at) - new Date(a.opened_at))
    .slice(0, safeLimit)
    .map((s) => ({ ...s }));
}

export function openDemoCashShift({
  villageId,
  openingCash = 0,
  note = '',
  isSuperAdmin = false,
  actorUserId = null,
} = {}) {
  if (isSuperAdmin) {
    throw new Error('Akses ditolak.');
  }
  if (!villageId) {
    throw new Error('ID KDKMP wajib diisi.');
  }
  const parsedOpening = Math.round(Number(openingCash ?? 0));
  if (!Number.isFinite(parsedOpening) || parsedOpening < 0) {
    throw new Error('Modal awal shift tidak boleh negatif.');
  }
  if (getDemoActiveCashShift(villageId)) {
    throw new Error('Masih ada shift kasir yang sedang aktif di KDKMP ini.');
  }

  const nowIso = new Date().toISOString();
  const shift = {
    id: `shift-demo-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    village_id: String(villageId).trim(),
    opened_by: actorUserId ? String(actorUserId) : null,
    opened_at: nowIso,
    opening_cash: parsedOpening,
    closed_by: null,
    closed_at: null,
    expected_cash: null,
    actual_cash: null,
    diff_cash: null,
    status: 'open',
    note: String(note || '').trim(),
    created_at: nowIso,
    updated_at: nowIso,
  };

  const next = [shift, ...ensureDemoCashShifts()];
  demoCashShifts = next;
  writePersistedDemoList(DEMO_CASH_SHIFTS_KEY, next);
  return { ...shift };
}

export function getDemoCashDrawerLogs({ shiftId = null, villageId = null, isSuperAdmin = false } = {}) {
  let list = [...ensureDemoCashDrawerLogs()];
  if (!isSuperAdmin && !villageId) return [];
  if (villageId) {
    list = list.filter((l) => l.village_id === villageId);
  }
  if (shiftId) {
    list = list.filter((l) => l.shift_id === shiftId);
  }
  return list
    .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
    .map((l) => ({ ...l }));
}

export function addDemoCashDrawerLog({
  shiftId,
  type,
  amount,
  category = 'lainnya',
  note = '',
  villageId = null,
  isSuperAdmin = false,
  actorUserId = null,
} = {}) {
  if (isSuperAdmin) {
    throw new Error('Akses ditolak.');
  }
  const shift = ensureDemoCashShifts().find((s) => s.id === shiftId);
  if (!shift) {
    throw new Error('Shift kasir tidak ditemukan.');
  }
  if (villageId && shift.village_id !== villageId) {
    throw new Error('Akses ditolak.');
  }
  if (shift.status !== 'open') {
    throw new Error('Shift kasir sudah ditutup.');
  }
  const cleanType = String(type || '').trim().toLowerCase();
  if (cleanType !== 'in' && cleanType !== 'out') {
    throw new Error('Jenis mutasi kas harus in atau out.');
  }
  const parsedAmount = Math.round(Number(amount));
  if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
    throw new Error('Nominal kas harus lebih besar dari nol.');
  }

  const log = {
    id: `drawer-demo-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    shift_id: shift.id,
    village_id: shift.village_id,
    type: cleanType,
    amount: parsedAmount,
    category: String(category || 'lainnya').trim() || 'lainnya',
    note: String(note || '').trim(),
    created_by: actorUserId ? String(actorUserId) : null,
    created_at: new Date().toISOString(),
  };

  const next = [log, ...ensureDemoCashDrawerLogs()];
  demoCashDrawerLogs = next;
  writePersistedDemoList(DEMO_CASH_DRAWER_LOGS_KEY, next);
  return { ...log };
}

export function closeDemoCashShift({
  shiftId,
  actualCash,
  note = '',
  villageId = null,
  isSuperAdmin = false,
  actorUserId = null,
} = {}) {
  if (isSuperAdmin) {
    throw new Error('Akses ditolak.');
  }
  const list = ensureDemoCashShifts();
  const idx = list.findIndex((s) => s.id === shiftId);
  if (idx === -1) {
    throw new Error('Shift kasir tidak ditemukan.');
  }
  const shift = list[idx];
  if (villageId && shift.village_id !== villageId) {
    throw new Error('Akses ditolak.');
  }
  if (shift.status !== 'open') {
    throw new Error('Shift kasir sudah ditutup sebelumnya.');
  }
  const parsedActual = Math.round(Number(actualCash));
  if (actualCash === null || actualCash === undefined || actualCash === '' || !Number.isFinite(parsedActual) || parsedActual < 0) {
    throw new Error('Nominal kas fisik tidak boleh negatif.');
  }

  const orders = getDemoOrders({ isSuperAdmin: true }).filter(
    (o) =>
      o.shift_id === shift.id &&
      o.status !== 'cancelled' &&
      o.payment_status === 'paid' &&
      String(o.payment_method || '').toLowerCase() === 'tunai'
  );
  const cashSales = orders.reduce((sum, o) => sum + Math.max(0, Math.round(Number(o.total || 0))), 0);

  const logs = getDemoCashDrawerLogs({ shiftId: shift.id, isSuperAdmin: true });
  const cashIn = logs.filter((l) => l.type === 'in').reduce((s, l) => s + l.amount, 0);
  const cashOut = logs.filter((l) => l.type === 'out').reduce((s, l) => s + l.amount, 0);

  const expectedCash = shift.opening_cash + cashSales + cashIn - cashOut;
  const diffCash = parsedActual - expectedCash;
  const nowIso = new Date().toISOString();

  const updated = {
    ...shift,
    closed_by: actorUserId ? String(actorUserId) : null,
    closed_at: nowIso,
    expected_cash: expectedCash,
    actual_cash: parsedActual,
    diff_cash: diffCash,
    status: 'closed',
    note: String(note || '').trim() || shift.note || '',
    updated_at: nowIso,
  };

  const next = [...list];
  next[idx] = updated;
  demoCashShifts = next;
  writePersistedDemoList(DEMO_CASH_SHIFTS_KEY, next);
  return { ...updated };
}

export function createDemoPosOrder({
  villageId,
  items = [],
  discountAmount = 0,
  deliveryFee = 0,
  customer = {},
  paymentMethod = 'Tunai',
  cashTendered = null,
  status = 'completed',
  note = '',
  isSuperAdmin = false,
  actorUserId = null,
} = {}) {
  if (isSuperAdmin) {
    throw new Error('Akses ditolak.');
  }
  if (!villageId) {
    throw new Error('ID KDKMP wajib diisi.');
  }
  if (!Array.isArray(items) || items.length === 0) {
    throw new Error('Keranjang POS tidak boleh kosong.');
  }
  const cleanDiscount = Math.round(Number(discountAmount ?? 0));
  const cleanDelivery = Math.round(Number(deliveryFee ?? 0));
  if (!Number.isFinite(cleanDiscount) || cleanDiscount < 0 || !Number.isFinite(cleanDelivery) || cleanDelivery < 0) {
    throw new Error('Diskon dan ongkir tidak boleh negatif.');
  }
  const cleanStatus = String(status || 'completed').trim();
  if (cleanStatus !== 'completed' && cleanStatus !== 'processing') {
    throw new Error('Status awal transaksi POS harus completed atau processing.');
  }
  const cleanPayment = String(paymentMethod || 'Tunai').trim();
  if (cleanPayment !== 'Tunai' && cleanPayment !== 'Transfer / QRIS') {
    throw new Error('Metode pembayaran POS harus Tunai atau Transfer / QRIS.');
  }

  const villageProducts = demoProductsByVillage[villageId] || [];
  const aggQty = new Map();
  for (const raw of items) {
    const pid = String(raw?.product_id ?? raw?.id ?? '').trim();
    const qty = Math.round(Number(raw?.qty));
    if (!pid || !Number.isFinite(qty) || qty <= 0) {
      throw new Error('Item transaksi POS tidak valid.');
    }
    aggQty.set(pid, (aggQty.get(pid) || 0) + qty);
  }

  const lockedMap = new Map();
  for (const [pid, reqQty] of Array.from(aggQty.entries()).sort((a, b) => a[0].localeCompare(b[0]))) {
    const prod = villageProducts.find((p) => p.id === pid);
    if (!prod) {
      throw new Error('Produk pada keranjang tidak ditemukan di KDKMP ini.');
    }
    if (prod.stock_status === 'habis') {
      throw new Error(`Stok "${prod.name}" habis.`);
    }
    if (prod.track_stock && prod.stock_status !== 'pre-order') {
      const available = Math.max(0, Math.floor(Number(prod.stock_qty ?? 0) || 0));
      if (available < reqQty) {
        throw new Error(`Stok "${prod.name}" tidak mencukupi (tersedia ${available}, diminta ${reqQty}).`);
      }
    }
    lockedMap.set(pid, prod);
  }

  let itemsCount = 0;
  let subtotal = 0;
  let itemsDiscount = 0;
  let costTotal = 0;
  const itemsOut = [];

  for (const raw of items) {
    const pid = String(raw?.product_id ?? raw?.id ?? '').trim();
    const qty = Math.round(Number(raw?.qty));
    const prod = lockedMap.get(pid);
    const price = Math.max(0, Math.round(Number(prod.price ?? 0)));
    const gross = price * qty;
    const itemDisc = Math.max(0, Math.round(Number(raw?.discount_amount ?? 0)));
    if (itemDisc > gross) {
      throw new Error(`Diskon item "${prod.name}" melebihi subtotal item.`);
    }
    const lineNet = gross - itemDisc;
    const unitCost = Math.max(0, Math.round(Number(prod.cost_price ?? 0)));
    itemsCount += qty;
    subtotal += gross;
    itemsDiscount += itemDisc;
    costTotal += unitCost * qty;
    itemsOut.push({
      product_id: prod.id,
      name: prod.name,
      price,
      qty,
      discount_amount: itemDisc,
      line_total: lineNet,
      unit: prod.unit || 'pcs',
      cost_price: unitCost,
    });
  }

  if (cleanDiscount > Math.max(0, subtotal - itemsDiscount)) {
    throw new Error('Diskon nota melebihi total belanja.');
  }

  const totalDiscount = itemsDiscount + cleanDiscount;
  const total = Math.max(0, subtotal - totalDiscount) + cleanDelivery;

  let resolvedCashTendered = null;
  let changeAmount = 0;
  if (cleanPayment === 'Tunai') {
    const parsedCash =
      cashTendered === null || cashTendered === undefined || cashTendered === ''
        ? NaN
        : Math.round(Number(cashTendered));
    if (!Number.isFinite(parsedCash) || parsedCash < total) {
      throw new Error('Nominal tunai kurang dari total pembayaran.');
    }
    resolvedCashTendered = parsedCash;
    changeAmount = parsedCash - total;
  }

  const activeShift = getDemoActiveCashShift(villageId);
  const now = new Date();
  const dateStr = now.toISOString().slice(0, 10).replace(/-/g, '');
  const randCode = Math.random().toString(36).substring(2, 6).toUpperCase();
  const orderNumber = `POS-${dateStr}-${randCode}`;

  const orderId = `order-demo-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
  const newOrder = {
    id: orderId,
    order_number: orderNumber,
    village_id: String(villageId).trim(),
    channel: 'pos',
    shift_id: activeShift ? activeShift.id : null,
    customer_name: String(customer?.name || '').trim() || 'Pelanggan Umum',
    customer_phone: String(customer?.phone || '').trim(),
    customer_address: String(customer?.address || '').trim(),
    delivery_method:
      String(customer?.delivery_method || '').trim() ||
      (cleanDelivery > 0 ? 'Diantar' : 'Ambil di Koperasi'),
    payment_method: cleanPayment,
    items: itemsOut,
    items_count: itemsCount,
    subtotal,
    discount_amount: totalDiscount,
    delivery_fee: cleanDelivery,
    total,
    cash_tendered: resolvedCashTendered,
    change_amount: changeAmount,
    payment_status: 'paid',
    cost_total: costTotal,
    stock_deducted: true,
    note: String(note || '').trim(),
    status: cleanStatus,
    created_at: now.toISOString(),
    updated_at: now.toISOString(),
  };

  const nextOrders = [newOrder, ...getDemoOrders({ isSuperAdmin: true })];
  writePersistedDemoOrders(nextOrders);

  for (const [pid, reqQty] of Array.from(aggQty.entries()).sort((a, b) => a[0].localeCompare(b[0]))) {
    const prod = lockedMap.get(pid);
    if (prod.track_stock && prod.stock_status !== 'pre-order') {
      const qtyBefore = Math.max(0, Math.floor(Number(prod.stock_qty ?? 0) || 0));
      const qtyAfter = qtyBefore - reqQty;
      const updatedProd = syncDemoProductStockStatus({
        ...prod,
        stock_qty: qtyAfter,
        updated_at: now.toISOString(),
      });
      demoProductsByVillage[villageId] = (demoProductsByVillage[villageId] || []).map((p) =>
        p.id === prod.id ? updatedProd : p
      );
      appendDemoStockMovement({
        villageId,
        product: updatedProd,
        movementType: 'sale_pos',
        qtyBefore,
        qtyDelta: -reqQty,
        qtyAfter,
        refTable: 'orders',
        refId: newOrder.id,
        note: `Penjualan POS #${newOrder.order_number}`,
        actorUserId,
      });
    }
  }

  return { ...newOrder };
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
  const overduePurchaseDate = computePoDueDate(today, 0)
    ? (() => {
        const d = new Date(`${today}T00:00:00Z`);
        d.setUTCDate(d.getUTCDate() - 9);
        return d.toISOString().slice(0, 10);
      })()
    : '2026-11-01';
  const overdueDueDate = computePoDueDate(overduePurchaseDate, 7);

  const recentDate = (() => {
    const d = new Date(`${today}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() - 1);
    return d.toISOString().slice(0, 10);
  })();
  const upcomingDueDate = computePoDueDate(recentDate, 14);

  const pBeras = GOLOKAN_PRODUCTS[0];
  const pTelur = GOLOKAN_PRODUCTS[2];
  const pRojolele = SUKOREJO_PRODUCTS[0];

  return [
    {
      id: '00000000-0000-4000-8600-352509200801',
      po_number: 'PO-20261106-DEMO01',
      village_id: GOLOKAN_VILLAGE_ID,
      supplier_id: '00000000-0000-4000-8500-352509200801',
      purchase_date: overduePurchaseDate,
      status: 'received',
      payment_status: 'unpaid',
      due_date: overdueDueDate,
      total_amount: 320000,
      paid_amount: 0,
      note: 'Pengadaan stok beras bulanan',
      created_by: '00000000-0000-4000-9000-352509200800',
      ordered_at: `${overduePurchaseDate}T02:00:00Z`,
      received_at: `${overduePurchaseDate}T08:00:00Z`,
      created_at: `${overduePurchaseDate}T02:00:00Z`,
      updated_at: `${overduePurchaseDate}T08:00:00Z`,
      items: [
        {
          id: '00000000-0000-4000-8610-352509200801',
          po_id: '00000000-0000-4000-8600-352509200801',
          product_id: pBeras.id,
          qty_ordered: 5,
          qty_received: 5,
          qty_returned: 0,
          unit_cost: 64000,
          subtotal: 320000,
        },
      ],
    },
    {
      id: '00000000-0000-4000-8600-352509200802',
      po_number: 'PO-20261114-DEMO02',
      village_id: GOLOKAN_VILLAGE_ID,
      supplier_id: '00000000-0000-4000-8500-352509200802',
      purchase_date: recentDate,
      status: 'ordered',
      payment_status: 'unpaid',
      due_date: upcomingDueDate,
      total_amount: 245000,
      paid_amount: 0,
      note: 'Restok telur ayam mingguan',
      created_by: '00000000-0000-4000-9000-352509200800',
      ordered_at: `${recentDate}T03:00:00Z`,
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
          unit_cost: 24500,
          subtotal: 245000,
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
      total_amount: 630000,
      paid_amount: 630000,
      note: 'Pembelian tunai langsung',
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
          unit_cost: 63000,
          subtotal: 630000,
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

function enrichDemoPo(po) {
  if (!po) return null;
  const suppliersList = ensureDemoSuppliers();
  const sup = po.supplier_id ? suppliersList.find((s) => s.id === po.supplier_id) || null : null;
  const villageObj = demoVillages.find((v) => v.id === po.village_id) || null;
  const enrichedItems = (po.items || []).map((it) => {
    const prod = findDemoProductRef(po.village_id, it.product_id);
    return {
      ...it,
      product_name: prod?.name || it.product_name || 'Produk',
      product_unit: prod?.unit || it.product_unit || 'pcs',
      product_barcode: prod?.barcode || it.product_barcode || null,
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
      if (status && status !== 'all' && po.status !== status) {
        return false;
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
  let supplierObj = null;
  if (supplierId) {
    supplierObj = ensureDemoSuppliers().find((s) => s.id === supplierId && s.village_id === vid) || null;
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
      subtotal,
    });
  }

  demoPoSeq += 1;
  const poId = `00000000-0000-4000-8600-${String(demoPoSeq).padStart(12, '0')}`;
  const dueDate =
    payload.due_date ||
    computePoDueDate(purchaseDate, supplierObj?.payment_term_days ?? 0);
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
  let supplierObj = null;
  if (supplierId) {
    supplierObj = ensureDemoSuppliers().find((s) => s.id === supplierId && s.village_id === existing.village_id) || null;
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
        subtotal,
      });
    }
  }

  const nowIso = new Date().toISOString();
  const dueDate =
    payload.due_date !== undefined
      ? payload.due_date
      : existing.due_date || computePoDueDate(purchaseDate, supplierObj?.payment_term_days ?? 0);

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

export function receiveDemoPurchaseOrder(
  poId,
  items = [],
  { purchaseDate = null, note = null, isSuperAdmin = false, villageId = null, actorUserId = null } = {}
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
    throw new Error('Akses ditolak.');
  }
  if (!['draft', 'ordered', 'partial'].includes(existing.status)) {
    throw new Error(`PO berstatus ${existing.status} tidak dapat menerima barang lagi.`);
  }
  if (!Array.isArray(items) || items.length === 0) {
    throw new Error('Daftar barang yang diterima tidak boleh kosong.');
  }

  const cleanNote = String(note || '').trim() || null;
  const effectiveDate = String(purchaseDate || existing.purchase_date || getJakartaTodayDateString()).trim();
  const nextPoItems = existing.items.map((it) => ({ ...it }));
  let receivedAny = false;

  for (const req of items) {
    const qtyNow = Math.round(Number(req.qty_now ?? req.qty_received ?? req.qty ?? 0));
    if (!Number.isFinite(qtyNow) || qtyNow <= 0) continue;

    const itemIdx = nextPoItems.findIndex(
      (it) => (req.item_id && it.id === req.item_id) || (req.product_id && it.product_id === req.product_id)
    );
    if (itemIdx === -1) {
      throw new Error('Item PO tidak ditemukan.');
    }

    const poi = nextPoItems[itemIdx];
    if (poi.qty_received + qtyNow > poi.qty_ordered) {
      throw new Error(
        `Jumlah diterima melebihi jumlah dipesan (maksimal ${poi.qty_ordered - poi.qty_received} sisa).`
      );
    }

    const unitCost =
      req.unit_cost !== undefined && req.unit_cost !== null && req.unit_cost !== ''
        ? Math.round(Number(req.unit_cost))
        : poi.unit_cost;
    if (!Number.isFinite(unitCost) || unitCost < 0) {
      throw new Error('Harga beli satuan tidak boleh negatif.');
    }

    const prod = findDemoProductRef(existing.village_id, poi.product_id);
    if (!prod) {
      throw new Error('Produk tidak ditemukan.');
    }

    const oldQty = Math.max(0, Math.floor(Number(prod.stock_qty ?? 0) || 0));
    const oldCost = Math.max(0, Math.round(Number(prod.cost_price ?? 0) || 0));
    const newQty = oldQty + qtyNow;
    const newCost = computeMovingAverageCost({
      currentStock: oldQty,
      currentCost: oldCost,
      incomingQty: qtyNow,
      incomingCost: unitCost,
    });

    const nowIso = new Date().toISOString();
    const updatedProd = syncDemoProductStockStatus({
      ...prod,
      stock_qty: newQty,
      cost_price: newCost,
      updated_at: nowIso,
    });
    demoProductsByVillage[existing.village_id] = (demoProductsByVillage[existing.village_id] || []).map((p) =>
      p.id === updatedProd.id ? updatedProd : p
    );

    const prevReceived = poi.qty_received;
    const newReceived = prevReceived + qtyNow;
    const remaining = Math.max(0, poi.qty_ordered - newReceived);
    let newSubtotal = Math.max(0, (poi.qty_ordered - poi.qty_returned) * poi.unit_cost);
    let newItemUnitCost = poi.unit_cost;
    if (unitCost !== poi.unit_cost) {
      newSubtotal = Math.max(
        0,
        prevReceived * poi.unit_cost +
          qtyNow * unitCost +
          remaining * unitCost -
          poi.qty_returned * unitCost
      );
      newItemUnitCost = Math.round(
        (prevReceived * poi.unit_cost + (qtyNow + remaining) * unitCost) / poi.qty_ordered
      );
    }

    nextPoItems[itemIdx] = {
      ...poi,
      qty_received: newReceived,
      unit_cost: newItemUnitCost,
      subtotal: newSubtotal,
    };

    appendDemoStockMovement({
      villageId: existing.village_id,
      product: updatedProd,
      movementType: 'po_receive',
      qtyBefore: oldQty,
      qtyDelta: qtyNow,
      qtyAfter: newQty,
      unitCost,
      refTable: 'purchase_orders',
      refId: existing.id,
      note: cleanNote || `Penerimaan ${existing.po_number} (${effectiveDate})`,
      actorUserId,
    });

    receivedAny = true;
  }

  if (!receivedAny) {
    throw new Error('Minimal satu produk harus memiliki jumlah terima lebih dari 0.');
  }

  const sup = existing.supplier_id
    ? ensureDemoSuppliers().find((s) => s.id === existing.supplier_id) || null
    : null;
  const termDays = sup ? Number(sup.payment_term_days ?? 0) : 0;
  let newDueDate = existing.due_date;
  if (!newDueDate || (purchaseDate && existing.due_date === computePoDueDate(existing.purchase_date, termDays))) {
    newDueDate = computePoDueDate(effectiveDate, termDays);
  }

  const newTotal = nextPoItems.reduce((sum, it) => sum + Number(it.subtotal || 0), 0);
  const allReceived = nextPoItems.every((it) => it.qty_received >= it.qty_ordered);
  const newPaid = Math.min(existing.paid_amount, newTotal);
  const nextPayStatus = computePoPaymentStatus(newTotal, newPaid);
  const nowIso = new Date().toISOString();

  const updated = {
    ...existing,
    purchase_date: effectiveDate,
    due_date: newDueDate,
    status: allReceived ? 'received' : 'partial',
    total_amount: newTotal,
    paid_amount: newPaid,
    payment_status: nextPayStatus,
    ordered_at: existing.ordered_at || nowIso,
    received_at: allReceived ? nowIso : existing.received_at,
    note: cleanNote ? (existing.note ? `${existing.note}\n${cleanNote}` : cleanNote) : existing.note,
    updated_at: nowIso,
    items: nextPoItems,
  };

  const next = [...all];
  next[idx] = updated;
  writeDemoPurchaseOrders(next);
  return enrichDemoPo(updated);
}

export function createDemoDirectPurchase(
  villageId,
  { supplierId = null, purchaseDate = null, items = [], note = null } = {},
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
    throw new Error('Daftar barang pembelian langsung tidak boleh kosong.');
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
  const nowIso = new Date().toISOString();
  demoPoSeq += 1;
  const poId = `00000000-0000-4000-8600-${String(demoPoSeq).padStart(12, '0')}`;
  const poNumber = nextDemoPoNumber(effectiveDate);

  const seenProducts = new Set();
  const poItems = [];
  let totalAmount = 0;

  for (const raw of items) {
    const pid = String(raw.product_id || '').trim();
    const qty = Math.round(Number(raw.qty ?? raw.qty_ordered ?? raw.qty_received ?? 0));
    const unitCost = Math.round(Number(raw.unit_cost ?? -1));
    if (!pid || seenProducts.has(pid)) {
      throw new Error('Item pembelian tidak valid atau duplikat produk.');
    }
    seenProducts.add(pid);
    const prod = findDemoProductRef(vid, pid);
    if (!prod) {
      throw new Error('Produk tidak ditemukan di KDKMP ini.');
    }
    if (!Number.isFinite(qty) || qty <= 0) {
      throw new Error(`Jumlah beli ${prod.name} harus lebih dari 0.`);
    }
    if (!Number.isFinite(unitCost) || unitCost < 0) {
      throw new Error(`Harga beli ${prod.name} tidak valid.`);
    }

    const subtotal = qty * unitCost;
    totalAmount += subtotal;
    poItems.push({
      id: `00000000-0000-4000-8610-${String(++demoPoSeq).padStart(12, '0')}`,
      po_id: poId,
      product_id: pid,
      qty_ordered: qty,
      qty_received: qty,
      qty_returned: 0,
      unit_cost: unitCost,
      subtotal,
    });

    const oldQty = Math.max(0, Math.floor(Number(prod.stock_qty ?? 0) || 0));
    const oldCost = Math.max(0, Math.round(Number(prod.cost_price ?? 0) || 0));
    const newQty = oldQty + qty;
    const newCost = computeMovingAverageCost({
      currentStock: oldQty,
      currentCost: oldCost,
      incomingQty: qty,
      incomingCost: unitCost,
    });

    const updatedProd = syncDemoProductStockStatus({
      ...prod,
      stock_qty: newQty,
      cost_price: newCost,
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
      qtyDelta: qty,
      qtyAfter: newQty,
      unitCost,
      refTable: 'purchase_orders',
      refId: poId,
      note: cleanNote || `Pembelian langsung ${poNumber} (${effectiveDate})`,
      actorUserId,
    });
  }

  const created = {
    id: poId,
    po_number: poNumber,
    village_id: vid,
    supplier_id: sup ? sup.id : null,
    purchase_date: effectiveDate,
    status: 'received',
    payment_status: 'paid',
    due_date: effectiveDate,
    total_amount: totalAmount,
    paid_amount: totalAmount,
    note: cleanNote,
    created_by: actorUserId ? String(actorUserId) : null,
    ordered_at: nowIso,
    received_at: nowIso,
    created_at: nowIso,
    updated_at: nowIso,
    items: poItems,
  };

  writeDemoPurchaseOrders([created, ...ensureDemoPurchaseOrders()]);
  return enrichDemoPo(created);
}

export function returnDemoPurchaseOrderItems(
  poId,
  items = [],
  reason = '',
  { isSuperAdmin = false, villageId = null, actorUserId = null } = {}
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
    throw new Error('Akses ditolak.');
  }
  if (!['partial', 'received'].includes(existing.status)) {
    throw new Error('Retur hanya dapat dilakukan pada PO yang sudah pernah menerima barang.');
  }
  if (!Array.isArray(items) || items.length === 0) {
    throw new Error('Daftar barang retur tidak boleh kosong.');
  }

  const cleanReason = String(reason || '').trim() || null;
  const nextPoItems = existing.items.map((it) => ({ ...it }));
  let returnedAny = false;
  const nowIso = new Date().toISOString();

  for (const req of items) {
    const qtyReturn = Math.round(Number(req.qty_return ?? req.qty_returned ?? req.qty ?? 0));
    if (!Number.isFinite(qtyReturn) || qtyReturn <= 0) continue;

    const itemIdx = nextPoItems.findIndex(
      (it) => (req.item_id && it.id === req.item_id) || (req.product_id && it.product_id === req.product_id)
    );
    if (itemIdx === -1) {
      throw new Error('Item PO tidak ditemukan.');
    }

    const poi = nextPoItems[itemIdx];
    const maxReturnable = poi.qty_received - poi.qty_returned;
    if (qtyReturn > maxReturnable) {
      throw new Error(`Jumlah retur melebihi barang diterima yang tersisa (${maxReturnable} unit).`);
    }

    const prod = findDemoProductRef(existing.village_id, poi.product_id);
    if (!prod) {
      throw new Error('Produk tidak ditemukan.');
    }

    const oldQty = Math.max(0, Math.floor(Number(prod.stock_qty ?? 0) || 0));
    if (oldQty < qtyReturn) {
      throw new Error(
        `Stok produk ${prod.name} tersisa ${oldQty} unit, tidak cukup untuk retur ${qtyReturn} unit.`
      );
    }

    const newQty = oldQty - qtyReturn;
    const updatedProd = syncDemoProductStockStatus({
      ...prod,
      stock_qty: newQty,
      updated_at: nowIso,
    });
    demoProductsByVillage[existing.village_id] = (demoProductsByVillage[existing.village_id] || []).map((p) =>
      p.id === updatedProd.id ? updatedProd : p
    );

    const newReturned = poi.qty_returned + qtyReturn;
    const newSubtotal = Math.max(0, (poi.qty_ordered - newReturned) * poi.unit_cost);
    nextPoItems[itemIdx] = {
      ...poi,
      qty_returned: newReturned,
      subtotal: newSubtotal,
    };

    appendDemoStockMovement({
      villageId: existing.village_id,
      product: updatedProd,
      movementType: 'po_return',
      qtyBefore: oldQty,
      qtyDelta: -qtyReturn,
      qtyAfter: newQty,
      unitCost: poi.unit_cost,
      refTable: 'purchase_orders',
      refId: existing.id,
      note: cleanReason || `Retur ke supplier ${existing.po_number}`,
      actorUserId,
    });

    returnedAny = true;
  }

  if (!returnedAny) {
    throw new Error('Minimal satu produk harus memiliki jumlah retur lebih dari 0.');
  }

  const newTotal = nextPoItems.reduce((sum, it) => sum + Number(it.subtotal || 0), 0);
  const newPaid = Math.min(existing.paid_amount, newTotal);
  const nextPayStatus = computePoPaymentStatus(newTotal, newPaid, { allowZeroPaid: true });

  const updated = {
    ...existing,
    total_amount: newTotal,
    paid_amount: newPaid,
    payment_status: nextPayStatus,
    note: cleanReason
      ? existing.note
        ? `${existing.note}\nRetur: ${cleanReason}`
        : `Retur: ${cleanReason}`
      : existing.note,
    updated_at: nowIso,
    items: nextPoItems,
  };

  const next = [...all];
  next[idx] = updated;
  writeDemoPurchaseOrders(next);
  return enrichDemoPo(updated);
}

export function recordDemoPoPayment(
  poId,
  amount,
  note = '',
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
    throw new Error('Akses ditolak.');
  }
  if (['draft', 'cancelled'].includes(existing.status)) {
    throw new Error(`Pembayaran tidak dapat dicatat pada PO berstatus ${existing.status}.`);
  }

  const parsedAmount = Math.round(Number(amount));
  if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
    throw new Error('Nominal pembayaran harus lebih dari 0.');
  }
  if (existing.paid_amount + parsedAmount > existing.total_amount) {
    const remaining = Math.max(0, existing.total_amount - existing.paid_amount);
    throw new Error(`Nominal pembayaran melebihi sisa tagihan PO (sisa Rp ${remaining}).`);
  }

  const newPaid = existing.paid_amount + parsedAmount;
  const nextPayStatus = computePoPaymentStatus(existing.total_amount, newPaid, {
    allowZeroPaid: true,
  });
  const cleanNote = String(note || '').trim();

  const updated = {
    ...existing,
    paid_amount: newPaid,
    payment_status: nextPayStatus,
    note: cleanNote
      ? existing.note
        ? `${existing.note}\nBayar: ${cleanNote}`
        : `Bayar: ${cleanNote}`
      : existing.note,
    updated_at: new Date().toISOString(),
  };

  const next = [...all];
  next[idx] = updated;
  writeDemoPurchaseOrders(next);
  return enrichDemoPo(updated);
}

// -------------------------------------------------------------
// F2-06: STOCK OPNAME (DEMO DATA)
// -------------------------------------------------------------

export const DEMO_STOCK_OPNAMES_KEY = 'kdkmp:demo_stock_opnames';
const VALID_OPNAME_SCOPES = ['all', 'category', 'low_stock', 'selected'];
const VALID_OPNAME_REASONS = [
  'none',
  'rusak',
  'kedaluwarsa',
  'susut',
  'hilang',
  'salah_input',
  'lainnya',
];

let demoStockOpnames = null;
let demoOpnameSeq = 10;

function generateInitialDemoStockOpnames() {
  const today = getJakartaTodayDateString();
  const prevDate = (() => {
    const d = new Date(`${today}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() - 3);
    return d.toISOString().slice(0, 10);
  })();

  const pTelur = GOLOKAN_PRODUCTS[2]; // stock_qty=4, cost_price=24500
  const pGula = GOLOKAN_PRODUCTS[4]; // stock_qty=18, cost_price=15000
  const pKecap = GOLOKAN_PRODUCTS[6]; // stock_qty=10, cost_price=18500
  const pRojolele = SUKOREJO_PRODUCTS[0]; // stock_qty=18, cost_price=63000

  return [
    {
      id: '00000000-0000-4000-8700-352509200801',
      opname_number: 'OPN-20261112-DEMO01',
      village_id: GOLOKAN_VILLAGE_ID,
      scope_type: 'selected',
      category_id: null,
      status: 'finalized',
      total_items: 2,
      total_diff_qty: -1,
      total_diff_value: -15000,
      note: 'Opname mingguan rak gula & kecap',
      created_by: '00000000-0000-4000-9000-352509200800',
      finalized_by: '00000000-0000-4000-9000-352509200800',
      finalized_at: `${prevDate}T09:30:00Z`,
      created_at: `${prevDate}T08:00:00Z`,
      updated_at: `${prevDate}T09:30:00Z`,
      items: [
        {
          id: '00000000-0000-4000-8710-352509200801',
          opname_id: '00000000-0000-4000-8700-352509200801',
          product_id: pGula.id,
          system_qty: 19,
          physical_qty: 18,
          diff_qty: -1,
          unit_cost: Number(pGula.cost_price ?? 15000),
          diff_value: -1 * Number(pGula.cost_price ?? 15000),
          reason: 'rusak',
          note: '1 bungkus bocor',
        },
        {
          id: '00000000-0000-4000-8710-352509200802',
          opname_id: '00000000-0000-4000-8700-352509200801',
          product_id: pKecap.id,
          system_qty: Number(pKecap.stock_qty ?? 10),
          physical_qty: Number(pKecap.stock_qty ?? 10),
          diff_qty: 0,
          unit_cost: Number(pKecap.cost_price ?? 18500),
          diff_value: 0,
          reason: 'none',
          note: null,
        },
      ],
    },
    {
      id: '00000000-0000-4000-8700-352509200802',
      opname_number: 'OPN-20261115-DEMO02',
      village_id: GOLOKAN_VILLAGE_ID,
      scope_type: 'low_stock',
      category_id: null,
      status: 'draft',
      total_items: 2,
      total_diff_qty: 0,
      total_diff_value: 0,
      note: 'Cek rutin produk stok menipis',
      created_by: '00000000-0000-4000-9000-352509200800',
      finalized_by: null,
      finalized_at: null,
      created_at: `${today}T02:00:00Z`,
      updated_at: `${today}T02:00:00Z`,
      items: [
        {
          id: '00000000-0000-4000-8710-352509200803',
          opname_id: '00000000-0000-4000-8700-352509200802',
          product_id: pTelur.id,
          system_qty: Number(pTelur.stock_qty ?? 4),
          physical_qty: null,
          diff_qty: 0,
          unit_cost: Number(pTelur.cost_price ?? 24500),
          diff_value: 0,
          reason: 'none',
          note: null,
        },
        {
          id: '00000000-0000-4000-8710-352509200804',
          opname_id: '00000000-0000-4000-8700-352509200802',
          product_id: GOLOKAN_PRODUCTS[9].id,
          system_qty: Number(GOLOKAN_PRODUCTS[9].stock_qty ?? 0),
          physical_qty: null,
          diff_qty: 0,
          unit_cost: Number(GOLOKAN_PRODUCTS[9].cost_price ?? 12000),
          diff_value: 0,
          reason: 'none',
          note: null,
        },
      ],
    },
    {
      id: '00000000-0000-4000-8700-352509200101',
      opname_number: 'OPN-20261113-DEMO03',
      village_id: SUKOREJO_VILLAGE_ID,
      scope_type: 'selected',
      category_id: null,
      status: 'finalized',
      total_items: 1,
      total_diff_qty: 0,
      total_diff_value: 0,
      note: 'Verifikasi stok beras',
      created_by: '00000000-0000-4000-9000-352509200100',
      finalized_by: '00000000-0000-4000-9000-352509200100',
      finalized_at: `${prevDate}T10:00:00Z`,
      created_at: `${prevDate}T09:00:00Z`,
      updated_at: `${prevDate}T10:00:00Z`,
      items: [
        {
          id: '00000000-0000-4000-8710-352509200101',
          opname_id: '00000000-0000-4000-8700-352509200101',
          product_id: pRojolele.id,
          system_qty: Number(pRojolele.stock_qty ?? 18),
          physical_qty: Number(pRojolele.stock_qty ?? 18),
          diff_qty: 0,
          unit_cost: Number(pRojolele.cost_price ?? 63000),
          diff_value: 0,
          reason: 'none',
          note: null,
        },
      ],
    },
  ];
}

function ensureDemoStockOpnames() {
  if (!demoStockOpnames) {
    demoStockOpnames = readPersistedDemoList(DEMO_STOCK_OPNAMES_KEY) || generateInitialDemoStockOpnames();
  }
  return demoStockOpnames;
}

function writeDemoStockOpnames(nextList) {
  demoStockOpnames = nextList;
  writePersistedDemoList(DEMO_STOCK_OPNAMES_KEY, nextList);
}

export function resetDemoStockOpnames() {
  writePersistedDemoList(DEMO_STOCK_OPNAMES_KEY, null);
  demoStockOpnames = generateInitialDemoStockOpnames();
  demoOpnameSeq = 10;
}

function nextDemoOpnameNumber() {
  demoOpnameSeq += 1;
  const cleanDate = getJakartaTodayDateString().replace(/-/g, '');
  return `OPN-${cleanDate}-${String(demoOpnameSeq).padStart(6, '0')}`;
}

function enrichDemoStockOpname(opname) {
  if (!opname) return null;
  const villageObj = demoVillages.find((v) => v.id === opname.village_id) || null;
  const catObj = opname.category_id ? findDemoCategoryById(opname.category_id) : null;
  const items = (opname.items || [])
    .map((it) => {
      const prod = findDemoProductRef(opname.village_id, it.product_id);
      return {
        ...it,
        product_name: prod?.name || it.product_name || 'Produk',
        product_unit: prod?.unit || it.product_unit || 'pcs',
        product_barcode: prod?.barcode ?? it.product_barcode ?? null,
        category_id: prod?.category_id ?? it.category_id ?? null,
        category_name: prod?.category_name ?? it.category_name ?? null,
        track_stock: prod ? prod.track_stock !== false : it.track_stock !== false,
      };
    })
    .sort((a, b) => (a.product_name || '').localeCompare(b.product_name || '', 'id'));

  return {
    ...opname,
    kdkmp_name: villageObj?.business_name || villageObj?.name || 'KDKMP',
    category_name: catObj?.name || opname.category_name || null,
    items,
  };
}

export function listDemoStockOpnames({
  villageId = null,
  isSuperAdmin = false,
  status = 'all',
  scopeType = 'all',
  search = '',
} = {}) {
  const all = ensureDemoStockOpnames().map(enrichDemoStockOpname);
  const q = String(search || '').trim().toLowerCase();

  return all
    .filter((so) => {
      if (!isSuperAdmin && villageId && so.village_id !== villageId) return false;
      if (isSuperAdmin && villageId && villageId !== 'all' && so.village_id !== villageId) return false;
      if (status && status !== 'all' && so.status !== status) return false;
      if (scopeType && scopeType !== 'all' && so.scope_type !== scopeType) return false;
      if (q) {
        const hay = `${so.opname_number || ''} ${so.note || ''} ${so.category_name || ''} ${so.kdkmp_name || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    })
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
}

export function getDemoStockOpnameById(
  opnameId,
  { isSuperAdmin = false, villageId = null } = {}
) {
  const all = ensureDemoStockOpnames();
  const found = all.find((so) => so.id === opnameId);
  if (!found) return null;
  if (!isSuperAdmin && villageId && found.village_id !== villageId) {
    return null;
  }
  return enrichDemoStockOpname(found);
}

export function createDemoStockOpnameSession(
  { villageId, scopeType, categoryId = null, productIds = null, note = null } = {},
  { isSuperAdmin = false, actorUserId = null } = {}
) {
  if (isSuperAdmin) {
    throw new Error('Akses ditolak. Super Admin hanya memiliki akses baca.');
  }
  const vid = String(villageId || '').trim();
  if (!vid) {
    throw new Error('KDKMP belum dipilih.');
  }
  const scope = String(scopeType || '').trim().toLowerCase();
  if (!VALID_OPNAME_SCOPES.includes(scope)) {
    throw new Error(`Cakupan stock opname tidak valid: ${scopeType}`);
  }

  let effectiveCategoryId = null;
  if (scope === 'category') {
    effectiveCategoryId = String(categoryId || '').trim() || null;
    if (!effectiveCategoryId) {
      throw new Error('Kategori wajib dipilih untuk cakupan Per Kategori.');
    }
    const cat = findDemoCategoryById(effectiveCategoryId);
    if (!cat || (cat.village_id && cat.village_id !== vid)) {
      throw new Error('Kategori tidak ditemukan untuk KDKMP ini.');
    }
  }

  let selectedIds = null;
  if (scope === 'selected') {
    selectedIds = Array.isArray(productIds)
      ? Array.from(new Set(productIds.map((id) => String(id || '').trim()).filter(Boolean)))
      : [];
    if (selectedIds.length === 0) {
      throw new Error('Pilih minimal 1 produk untuk cakupan Pilih Manual.');
    }
  }

  const villageProducts = demoProductsByVillage[vid] || [];
  const matching = villageProducts.filter((p) => {
    if (scope === 'all') return true;
    if (scope === 'category') return p.category_id === effectiveCategoryId;
    if (scope === 'low_stock') return isLowStock(p);
    if (scope === 'selected') return selectedIds.includes(p.id);
    return false;
  });

  if (matching.length === 0) {
    throw new Error('Tidak ada produk yang sesuai dengan cakupan opname.');
  }

  demoOpnameSeq += 1;
  const opnameId = `00000000-0000-4000-8700-${String(demoOpnameSeq).padStart(12, '0')}`;
  const nowIso = new Date().toISOString();

  const items = matching.map((p) => ({
    id: `00000000-0000-4000-8710-${String(++demoOpnameSeq).padStart(12, '0')}`,
    opname_id: opnameId,
    product_id: p.id,
    system_qty: Math.max(0, Math.floor(Number(p.stock_qty ?? 0) || 0)),
    physical_qty: null,
    diff_qty: 0,
    unit_cost: Math.max(0, Math.round(Number(p.cost_price ?? 0) || 0)),
    diff_value: 0,
    reason: 'none',
    note: null,
  }));

  const created = {
    id: opnameId,
    opname_number: nextDemoOpnameNumber(),
    village_id: vid,
    scope_type: scope,
    category_id: effectiveCategoryId,
    status: 'draft',
    total_items: items.length,
    total_diff_qty: 0,
    total_diff_value: 0,
    note: String(note || '').trim() || null,
    created_by: actorUserId ? String(actorUserId) : null,
    finalized_by: null,
    finalized_at: null,
    created_at: nowIso,
    updated_at: nowIso,
    items,
  };

  writeDemoStockOpnames([created, ...ensureDemoStockOpnames()]);
  return enrichDemoStockOpname(created);
}

export function saveDemoOpnameCounts(
  opnameId,
  items = [],
  { isSuperAdmin = false, villageId = null } = {}
) {
  if (isSuperAdmin) {
    throw new Error('Akses ditolak. Super Admin hanya memiliki akses baca.');
  }
  const all = ensureDemoStockOpnames();
  const idx = all.findIndex((so) => so.id === opnameId);
  if (idx === -1) {
    throw new Error('Sesi stock opname tidak ditemukan.');
  }
  const existing = all[idx];
  if (villageId && existing.village_id !== villageId) {
    throw new Error('Akses ditolak.');
  }
  if (existing.status !== 'draft') {
    throw new Error(`Sesi stock opname berstatus ${existing.status} terkunci dan tidak dapat diubah.`);
  }
  if (!Array.isArray(items) || items.length === 0) {
    throw new Error('Daftar item hitungan opname tidak boleh kosong.');
  }

  const nextItems = existing.items.map((it) => ({ ...it }));

  for (const req of items) {
    const itemIdx = nextItems.findIndex(
      (it) =>
        (req.item_id && it.id === req.item_id) ||
        (req.id && it.id === req.id) ||
        (req.product_id && it.product_id === req.product_id)
    );
    if (itemIdx === -1) {
      throw new Error('Item stock opname tidak ditemukan pada sesi ini.');
    }

    const current = nextItems[itemIdx];
    const hasPhysical =
      req.physical_qty !== null &&
      req.physical_qty !== undefined &&
      req.physical_qty !== '';

    let physicalQty = null;
    let diffQty = 0;
    let diffValue = 0;
    let reason = 'none';

    if (hasPhysical) {
      const parsed = Number(req.physical_qty);
      if (!Number.isFinite(parsed) || !Number.isInteger(parsed)) {
        throw new Error('Jumlah fisik harus berupa bilangan bulat.');
      }
      if (parsed < 0) {
        throw new Error('Jumlah fisik tidak boleh negatif.');
      }
      physicalQty = parsed;
      diffQty = physicalQty - current.system_qty;
      diffValue = diffQty * current.unit_cost;

      if (diffQty === 0) {
        reason = 'none';
      } else {
        const rawReason =
          req.reason !== undefined && req.reason !== null && req.reason !== ''
            ? String(req.reason).trim().toLowerCase()
            : current.reason || 'none';
        if (!VALID_OPNAME_REASONS.includes(rawReason)) {
          throw new Error(`Alasan selisih tidak valid: ${rawReason}`);
        }
        reason = rawReason;
      }
    }

    const nextNote =
      req.note !== undefined ? String(req.note || '').trim() || null : current.note;

    nextItems[itemIdx] = {
      ...current,
      physical_qty: physicalQty,
      diff_qty: diffQty,
      diff_value: diffValue,
      reason,
      note: nextNote,
    };
  }

  const totalItems = nextItems.length;
  const totalDiffQty = nextItems.reduce(
    (sum, it) => sum + (it.physical_qty !== null ? it.diff_qty : 0),
    0
  );
  const totalDiffValue = nextItems.reduce(
    (sum, it) => sum + (it.physical_qty !== null ? it.diff_value : 0),
    0
  );

  const updated = {
    ...existing,
    total_items: totalItems,
    total_diff_qty: totalDiffQty,
    total_diff_value: totalDiffValue,
    updated_at: new Date().toISOString(),
    items: nextItems,
  };

  const next = [...all];
  next[idx] = updated;
  writeDemoStockOpnames(next);
  return enrichDemoStockOpname(updated);
}

export function finalizeDemoStockOpname(
  opnameId,
  { isSuperAdmin = false, villageId = null, actorUserId = null } = {}
) {
  if (isSuperAdmin) {
    throw new Error('Akses ditolak. Super Admin hanya memiliki akses baca.');
  }
  const all = ensureDemoStockOpnames();
  const idx = all.findIndex((so) => so.id === opnameId);
  if (idx === -1) {
    throw new Error('Sesi stock opname tidak ditemukan.');
  }
  const existing = all[idx];
  if (villageId && existing.village_id !== villageId) {
    throw new Error('Akses ditolak.');
  }
  if (existing.status !== 'draft') {
    throw new Error(`Sesi stock opname berstatus ${existing.status} sudah terkunci.`);
  }
  if (!Array.isArray(existing.items) || existing.items.length === 0) {
    throw new Error('Sesi stock opname tidak memiliki item produk.');
  }

  const uncounted = existing.items.filter((it) => it.physical_qty === null || it.physical_qty === undefined);
  if (uncounted.length > 0) {
    throw new Error(`Masih ada ${uncounted.length} produk yang belum diisi jumlah fisiknya.`);
  }

  const missingReasons = existing.items.filter(
    (it) => Number(it.diff_qty || 0) !== 0 && (!it.reason || it.reason === 'none')
  );
  if (missingReasons.length > 0) {
    throw new Error(`Alasan selisih wajib dipilih untuk ${missingReasons.length} produk yang memiliki selisih.`);
  }

  const nowIso = new Date().toISOString();

  for (const item of existing.items) {
    const prod = findDemoProductRef(existing.village_id, item.product_id);
    if (!prod) continue;
    const qtyBefore = Math.max(0, Math.floor(Number(prod.stock_qty ?? 0) || 0));
    const qtyAfter = Math.max(0, Math.floor(Number(item.physical_qty ?? 0)));
    const qtyDelta = qtyAfter - qtyBefore;

    if (qtyDelta !== 0) {
      const updatedProd = syncDemoProductStockStatus({
        ...prod,
        stock_qty: qtyAfter,
        updated_at: nowIso,
      });
      demoProductsByVillage[existing.village_id] = (demoProductsByVillage[existing.village_id] || []).map(
        (p) => (p.id === updatedProd.id ? updatedProd : p)
      );

      const moveNote = `Stock Opname ${existing.opname_number} (${item.reason})${
        item.note ? `: ${item.note}` : ''
      }`;
      appendDemoStockMovement({
        villageId: existing.village_id,
        product: updatedProd,
        movementType: 'opname',
        qtyBefore,
        qtyDelta,
        qtyAfter,
        unitCost: item.unit_cost,
        refTable: 'stock_opnames',
        refId: existing.id,
        note: moveNote,
        actorUserId,
      });
    }
  }

  const totalItems = existing.items.length;
  const totalDiffQty = existing.items.reduce((sum, it) => sum + Number(it.diff_qty || 0), 0);
  const totalDiffValue = existing.items.reduce((sum, it) => sum + Number(it.diff_value || 0), 0);

  const finalized = {
    ...existing,
    status: 'finalized',
    total_items: totalItems,
    total_diff_qty: totalDiffQty,
    total_diff_value: totalDiffValue,
    finalized_by: actorUserId ? String(actorUserId) : null,
    finalized_at: nowIso,
    updated_at: nowIso,
  };

  const next = [...all];
  next[idx] = finalized;
  writeDemoStockOpnames(next);
  return enrichDemoStockOpname(finalized);
}

export function cancelDemoStockOpnameSession(
  opnameId,
  { isSuperAdmin = false, villageId = null } = {}
) {
  if (isSuperAdmin) {
    throw new Error('Akses ditolak. Super Admin hanya memiliki akses baca.');
  }
  const all = ensureDemoStockOpnames();
  const idx = all.findIndex((so) => so.id === opnameId);
  if (idx === -1) {
    throw new Error('Sesi stock opname tidak ditemukan.');
  }
  const existing = all[idx];
  if (villageId && existing.village_id !== villageId) {
    throw new Error('Akses ditolak.');
  }
  if (existing.status !== 'draft') {
    throw new Error(`Sesi stock opname berstatus ${existing.status} terkunci dan tidak dapat dibatalkan.`);
  }

  const updated = {
    ...existing,
    status: 'cancelled',
    updated_at: new Date().toISOString(),
  };

  const next = [...all];
  next[idx] = updated;
  writeDemoStockOpnames(next);
  return enrichDemoStockOpname(updated);
}

export function deleteDemoStockOpnameSession(
  opnameId,
  { isSuperAdmin = false, villageId = null } = {}
) {
  if (isSuperAdmin) {
    throw new Error('Akses ditolak. Super Admin hanya memiliki akses baca.');
  }
  const all = ensureDemoStockOpnames();
  const existing = all.find((so) => so.id === opnameId);
  if (!existing) {
    throw new Error('Sesi stock opname tidak ditemukan.');
  }
  if (villageId && existing.village_id !== villageId) {
    throw new Error('Akses ditolak.');
  }
  if (existing.status !== 'draft') {
    throw new Error('Hanya sesi stock opname berstatus draft yang dapat dihapus.');
  }

  writeDemoStockOpnames(all.filter((so) => so.id !== opnameId));
  return { success: true };
}

// -------------------------------------------------------------
// F2-07: LAPORAN OPERASIONAL TERPADU (DEMO DATA)
// -------------------------------------------------------------

const REPORT_SECTIONS = new Set([
  'sales',
  'profit',
  'inventory',
  'purchasing',
  'opname_and_shifts',
]);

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
  return { todayStr, fromDate: cleanFrom, toDate: cleanTo, diffDays };
}

function roundMarginPercent(revenue, cost) {
  const rev = Number(revenue || 0);
  if (rev <= 0) return 0;
  return Math.round((((rev - Number(cost || 0)) / rev) * 100) * 10) / 10;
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

  const { todayStr, fromDate, toDate, diffDays } = resolveReportDateRange({ from, to, now });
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

    const channelAcc = {
      pos: { channel: 'pos', label: 'Kasir (POS)', order_count: 0, net_sales: 0, product_sales: 0, discount_total: 0, delivery_fee_total: 0 },
      catalog_wa: { channel: 'catalog_wa', label: 'Katalog WA', order_count: 0, net_sales: 0, product_sales: 0, discount_total: 0, delivery_fee_total: 0 },
    };
    const paymentAcc = new Map();
    const deliveryAcc = new Map();
    const dailyAcc = new Map();
    const villageAcc = new Map();
    const subdistrictAcc = new Map();

    for (const o of allCompleted) {
      const total = Math.max(0, Math.round(Number(o.total || 0)));
      const deliveryFee = Math.max(0, Math.round(Number(o.delivery_fee || 0)));
      const discountAmt = Math.max(0, Math.round(Number(o.discount_amount || 0)));
      const subtotalVal =
        Number(o.subtotal || 0) > 0
          ? Math.round(Number(o.subtotal))
          : Math.max(0, total - deliveryFee + discountAmt);
      const productSales = Math.max(0, total - deliveryFee);
      const itemsCount = Math.max(
        0,
        Math.round(Number(o.items_count ?? (Array.isArray(o.items) ? o.items.length : 0)))
      );

      summary.items_count += itemsCount;
      summary.subtotal_sales += subtotalVal;
      summary.discount_total += discountAmt;
      summary.delivery_fee_total += deliveryFee;
      summary.product_sales += productSales;
      summary.net_sales += total;

      const chKey = String(o.channel || '').trim() === 'pos' ? 'pos' : 'catalog_wa';
      const ch = channelAcc[chKey];
      ch.order_count += 1;
      ch.net_sales += total;
      ch.product_sales += productSales;
      ch.discount_total += discountAmt;
      ch.delivery_fee_total += deliveryFee;

      const pmKey = String(o.payment_method || '').trim() || 'Lainnya';
      const pmPrev = paymentAcc.get(pmKey) || { payment_method: pmKey, order_count: 0, net_sales: 0 };
      pmPrev.order_count += 1;
      pmPrev.net_sales += total;
      paymentAcc.set(pmKey, pmPrev);

      const dmKey = String(o.delivery_method || '').trim() || 'Lainnya';
      const dmPrev = deliveryAcc.get(dmKey) || { delivery_method: dmKey, order_count: 0, net_sales: 0 };
      dmPrev.order_count += 1;
      dmPrev.net_sales += total;
      deliveryAcc.set(dmKey, dmPrev);

      const dateStr = getJakartaDateParts(o.created_at).dateString;
      const dPrev = dailyAcc.get(dateStr) || { order_count: 0, net_sales: 0, pos_sales: 0, catalog_wa_sales: 0 };
      dPrev.order_count += 1;
      dPrev.net_sales += total;
      if (chKey === 'pos') dPrev.pos_sales += total;
      else dPrev.catalog_wa_sales += total;
      dailyAcc.set(dateStr, dPrev);

      if (!cleanVillageId) {
        const va = villageAcc.get(o.village_id) || {
          order_count: 0,
          net_sales: 0,
          product_sales: 0,
          discount_total: 0,
          delivery_fee_total: 0,
        };
        va.order_count += 1;
        va.net_sales += total;
        va.product_sales += productSales;
        va.discount_total += discountAmt;
        va.delivery_fee_total += deliveryFee;
        villageAcc.set(o.village_id, va);

        const vObj = villageById.get(o.village_id);
        if (vObj?.subdistrict_id) {
          const sa = subdistrictAcc.get(vObj.subdistrict_id) || {
            order_count: 0,
            net_sales: 0,
            product_sales: 0,
          };
          sa.order_count += 1;
          sa.net_sales += total;
          sa.product_sales += productSales;
          subdistrictAcc.set(vObj.subdistrict_id, sa);
        }
      }
    }

    if (summary.order_count > 0) {
      summary.average_order_value = Math.round(summary.net_sales / summary.order_count);
    }

    const daily = [];
    for (let i = 0; i <= diffDays; i += 1) {
      const dStr = shiftIsoDate(fromDate, i);
      const agg = dailyAcc.get(dStr) || { order_count: 0, net_sales: 0, pos_sales: 0, catalog_wa_sales: 0 };
      daily.push({
        date: dStr,
        day_label: `${dStr.slice(8, 10)}/${dStr.slice(5, 7)}`,
        order_count: agg.order_count,
        net_sales: agg.net_sales,
        pos_sales: agg.pos_sales,
        catalog_wa_sales: agg.catalog_wa_sales,
      });
    }

    const by_village = cleanVillageId
      ? []
      : scopedVillages
          .filter((v) => (v.is_active && v.subdistrict_is_active) || (villageAcc.get(v.id)?.order_count || 0) > 0)
          .map((v) => {
            const va = villageAcc.get(v.id) || {};
            return {
              village_id: v.id,
              village_name: v.display_name,
              subdistrict_name: v.subdistrict_name,
              order_count: va.order_count || 0,
              net_sales: va.net_sales || 0,
              product_sales: va.product_sales || 0,
              discount_total: va.discount_total || 0,
              delivery_fee_total: va.delivery_fee_total || 0,
            };
          })
          .sort(
            (a, b) =>
              b.net_sales - a.net_sales ||
              b.order_count - a.order_count ||
              a.village_name.localeCompare(b.village_name, 'id')
          );

    const by_subdistrict = cleanVillageId
      ? []
      : demoSubdistricts
          .filter((s) => s.is_active || (subdistrictAcc.get(s.id)?.order_count || 0) > 0)
          .map((s) => {
            const sa = subdistrictAcc.get(s.id) || {};
            return {
              subdistrict_id: s.id,
              subdistrict_name: s.name,
              order_count: sa.order_count || 0,
              net_sales: sa.net_sales || 0,
              product_sales: sa.product_sales || 0,
            };
          })
          .sort(
            (a, b) =>
              b.net_sales - a.net_sales ||
              b.order_count - a.order_count ||
              a.subdistrict_name.localeCompare(b.subdistrict_name, 'id')
          );

    return {
      ...basePayload,
      summary,
      by_channel: [channelAcc.pos, channelAcc.catalog_wa],
      by_payment_method: Array.from(paymentAcc.values()).sort(
        (a, b) =>
          b.net_sales - a.net_sales ||
          b.order_count - a.order_count ||
          a.payment_method.localeCompare(b.payment_method, 'id')
      ),
      by_delivery_method: Array.from(deliveryAcc.values()).sort(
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

  if (cleanSection === 'profit') {
    const scopedProducts = cleanVillageId
      ? getDemoAdminProductsByVillageId(cleanVillageId)
      : getAllDemoAdminProducts();
    const productById = new Map(scopedProducts.map((p) => [p.id, p]));

    const allCompleted = getDemoOrders({
      villageId: cleanVillageId,
      status: 'completed',
      isSuperAdmin,
    }).filter((o) => {
      const d = getJakartaDateParts(o.created_at).dateString;
      return d >= fromDate && d <= toDate;
    });

    let productRevenueTotal = 0;
    let costTotalSum = 0;
    const productAgg = new Map();
    const soldIds = new Set();
    const villageAcc = new Map();
    const subdistrictAcc = new Map();

    for (const o of allCompleted) {
      const prodRev = Math.max(0, Math.round(Number(o.total || 0)) - Math.round(Number(o.delivery_fee || 0)));
      const ordCost = Math.max(0, Math.round(Number(o.cost_total || 0)));
      productRevenueTotal += prodRev;
      costTotalSum += ordCost;

      if (!cleanVillageId) {
        const va = villageAcc.get(o.village_id) || { order_count: 0, product_revenue: 0, cost_total: 0 };
        va.order_count += 1;
        va.product_revenue += prodRev;
        va.cost_total += ordCost;
        villageAcc.set(o.village_id, va);

        const vObj = villageById.get(o.village_id);
        if (vObj?.subdistrict_id) {
          const sa = subdistrictAcc.get(vObj.subdistrict_id) || { order_count: 0, product_revenue: 0, cost_total: 0 };
          sa.order_count += 1;
          sa.product_revenue += prodRev;
          sa.cost_total += ordCost;
          subdistrictAcc.set(vObj.subdistrict_id, sa);
        }
      }

      for (const it of o.items || []) {
        const qty = Math.max(0, Math.round(Number(it.qty || 0)));
        if (qty <= 0) continue;
        const pid = String(it.product_id || it.id || '').trim() || null;
        if (pid) soldIds.add(pid);
        const prodRef = pid ? productById.get(pid) : null;
        const unitCost =
          it.cost_price !== undefined && it.cost_price !== null
            ? Math.max(0, Math.round(Number(it.cost_price)))
            : Math.max(0, Math.round(Number(prodRef?.cost_price || 0)));
        const lineRev =
          it.line_total !== undefined && it.line_total !== null
            ? Math.max(0, Math.round(Number(it.line_total)))
            : Math.max(
                0,
                Math.round(Number(it.price || 0)) * qty - Math.round(Number(it.discount_amount || 0))
              );
        const key = pid || `${it.name || 'Produk'}|${o.village_id}`;
        const vObj = villageById.get(o.village_id);
        const prev = productAgg.get(key) || {
          product_id: pid,
          name: prodRef?.name || String(it.name || 'Produk'),
          unit: prodRef?.unit || String(it.unit || 'pcs'),
          village_id: o.village_id,
          kdkmp_name: formatDemoKdkmpName(vObj),
          qty_sold: 0,
          revenue: 0,
          cost_total: 0,
        };
        prev.qty_sold += qty;
        prev.revenue += lineRev;
        prev.cost_total += unitCost * qty;
        productAgg.set(key, prev);
      }
    }

    const top_products = Array.from(productAgg.values())
      .map((p) => ({
        ...p,
        gross_profit: p.revenue - p.cost_total,
        margin_percent: roundMarginPercent(p.revenue, p.cost_total),
      }))
      .sort((a, b) => b.qty_sold - a.qty_sold || b.revenue - a.revenue || a.name.localeCompare(b.name, 'id'))
      .slice(0, 10);

    const allSlowMoving = scopedProducts
      .filter((p) => !soldIds.has(p.id))
      .map((p) => {
        const stockQty = Math.max(0, Math.round(Number(p.stock_qty ?? 0)));
        const costPrice = Math.max(0, Math.round(Number(p.cost_price ?? 0)));
        const vObj = villageById.get(p.village_id);
        return {
          product_id: p.id,
          name: p.name,
          category_name: p.category_name || null,
          unit: p.unit || 'pcs',
          price: Math.max(0, Math.round(Number(p.price ?? 0))),
          cost_price: costPrice,
          stock_qty: stockQty,
          stock_status: p.stock_status,
          track_stock: p.track_stock !== false,
          stock_value: stockQty * costPrice,
          village_id: p.village_id,
          kdkmp_name: formatDemoKdkmpName(vObj),
        };
      })
      .sort(
        (a, b) =>
          b.stock_value - a.stock_value ||
          b.stock_qty - a.stock_qty ||
          a.name.localeCompare(b.name, 'id')
      );

    const summary = {
      order_count: allCompleted.length,
      product_revenue: productRevenueTotal,
      cost_total: costTotalSum,
      gross_profit: productRevenueTotal - costTotalSum,
      margin_percent: roundMarginPercent(productRevenueTotal, costTotalSum),
      slow_moving_count: allSlowMoving.length,
    };

    const by_village = cleanVillageId
      ? []
      : scopedVillages
          .filter((v) => (v.is_active && v.subdistrict_is_active) || (villageAcc.get(v.id)?.order_count || 0) > 0)
          .map((v) => {
            const va = villageAcc.get(v.id) || {};
            const rev = va.product_revenue || 0;
            const cost = va.cost_total || 0;
            return {
              village_id: v.id,
              village_name: v.display_name,
              subdistrict_name: v.subdistrict_name,
              order_count: va.order_count || 0,
              product_revenue: rev,
              cost_total: cost,
              gross_profit: rev - cost,
              margin_percent: roundMarginPercent(rev, cost),
            };
          })
          .sort(
            (a, b) =>
              b.gross_profit - a.gross_profit ||
              b.product_revenue - a.product_revenue ||
              a.village_name.localeCompare(b.village_name, 'id')
          );

    const by_subdistrict = cleanVillageId
      ? []
      : demoSubdistricts
          .filter((s) => s.is_active || (subdistrictAcc.get(s.id)?.order_count || 0) > 0)
          .map((s) => {
            const sa = subdistrictAcc.get(s.id) || {};
            const rev = sa.product_revenue || 0;
            const cost = sa.cost_total || 0;
            return {
              subdistrict_id: s.id,
              subdistrict_name: s.name,
              order_count: sa.order_count || 0,
              product_revenue: rev,
              cost_total: cost,
              gross_profit: rev - cost,
              margin_percent: roundMarginPercent(rev, cost),
            };
          })
          .sort(
            (a, b) =>
              b.gross_profit - a.gross_profit ||
              b.product_revenue - a.product_revenue ||
              a.subdistrict_name.localeCompare(b.subdistrict_name, 'id')
          );

    return {
      ...basePayload,
      summary,
      top_products,
      slow_moving_products: allSlowMoving.slice(0, 100),
      by_village,
      by_subdistrict,
    };
  }

  if (cleanSection === 'inventory') {
    const scopedProducts = cleanVillageId
      ? getDemoAdminProductsByVillageId(cleanVillageId)
      : getAllDemoAdminProducts();

    const summary = {
      total_sku: scopedProducts.length,
      tracked_sku: 0,
      total_units: 0,
      inventory_valuation: 0,
      low_stock_count: 0,
      out_of_stock_count: 0,
    };

    const lowStockList = [];
    const villageAcc = new Map();
    const subdistrictAcc = new Map();

    for (const p of scopedProducts) {
      const tracked = p.track_stock === true;
      const qty = Math.max(0, Math.round(Number(p.stock_qty ?? 0)));
      const minStock = Math.max(0, Math.round(Number(p.min_stock ?? 0)));
      const costPrice = Math.max(0, Math.round(Number(p.cost_price ?? 0)));
      const valuation = qty * costPrice;
      const lowFlag = isLowStock(p);
      const outFlag = p.stock_status === 'habis' || (tracked && qty <= 0);

      if (tracked) summary.tracked_sku += 1;
      summary.total_units += qty;
      summary.inventory_valuation += valuation;
      if (lowFlag) {
        summary.low_stock_count += 1;
        const vObj = villageById.get(p.village_id);
        lowStockList.push({
          product_id: p.id,
          name: p.name,
          category_name: p.category_name || null,
          unit: p.unit || 'pcs',
          stock_qty: qty,
          min_stock: minStock,
          cost_price: costPrice,
          price: Math.max(0, Math.round(Number(p.price ?? 0))),
          valuation,
          stock_status: p.stock_status,
          village_id: p.village_id,
          kdkmp_name: formatDemoKdkmpName(vObj),
        });
      }
      if (outFlag) summary.out_of_stock_count += 1;

      if (!cleanVillageId) {
        const va = villageAcc.get(p.village_id) || {
          total_sku: 0,
          total_units: 0,
          inventory_valuation: 0,
          low_stock_count: 0,
        };
        va.total_sku += 1;
        va.total_units += qty;
        va.inventory_valuation += valuation;
        if (lowFlag) va.low_stock_count += 1;
        villageAcc.set(p.village_id, va);

        const vObj = villageById.get(p.village_id);
        if (vObj?.subdistrict_id) {
          const sa = subdistrictAcc.get(vObj.subdistrict_id) || {
            total_sku: 0,
            total_units: 0,
            inventory_valuation: 0,
            low_stock_count: 0,
          };
          sa.total_sku += 1;
          sa.total_units += qty;
          sa.inventory_valuation += valuation;
          if (lowFlag) sa.low_stock_count += 1;
          subdistrictAcc.set(vObj.subdistrict_id, sa);
        }
      }
    }

    lowStockList.sort(
      (a, b) =>
        a.stock_qty - a.min_stock - (b.stock_qty - b.min_stock) ||
        a.stock_qty - b.stock_qty ||
        a.name.localeCompare(b.name, 'id')
    );

    const mvDefs = [
      { movement_type: 'sale_pos', label: 'Penjualan' },
      { movement_type: 'sale_cancel', label: 'Pembatalan Jual' },
      { movement_type: 'po_receive', label: 'Terima PO' },
      { movement_type: 'po_return', label: 'Retur Supplier' },
      { movement_type: 'opname', label: 'Stock Opname' },
      { movement_type: 'manual_adjust', label: 'Penyesuaian Manual' },
    ];
    const mvAcc = new Map(
      mvDefs.map((d) => [
        d.movement_type,
        {
          movement_type: d.movement_type,
          label: d.label,
          movement_count: 0,
          total_in: 0,
          total_out: 0,
          net_qty: 0,
          total_value: 0,
        },
      ])
    );

    for (const m of demoStockMovements) {
      if (cleanVillageId && m.village_id !== cleanVillageId) continue;
      const mDate = getJakartaDateParts(m.created_at).dateString;
      if (mDate < fromDate || mDate > toDate) continue;
      const bucket = mvAcc.get(m.movement_type);
      if (!bucket) continue;
      const delta = Math.round(Number(m.qty_delta || 0));
      const unitCost = Math.max(0, Math.round(Number(m.unit_cost || 0)));
      bucket.movement_count += 1;
      if (delta > 0) bucket.total_in += delta;
      else if (delta < 0) bucket.total_out += -delta;
      bucket.net_qty += delta;
      bucket.total_value += delta * unitCost;
    }

    const by_village = cleanVillageId
      ? []
      : scopedVillages
          .filter((v) => (v.is_active && v.subdistrict_is_active) || (villageAcc.get(v.id)?.total_sku || 0) > 0)
          .map((v) => {
            const va = villageAcc.get(v.id) || {};
            return {
              village_id: v.id,
              village_name: v.display_name,
              subdistrict_name: v.subdistrict_name,
              total_sku: va.total_sku || 0,
              total_units: va.total_units || 0,
              inventory_valuation: va.inventory_valuation || 0,
              low_stock_count: va.low_stock_count || 0,
            };
          })
          .sort(
            (a, b) =>
              b.inventory_valuation - a.inventory_valuation ||
              a.village_name.localeCompare(b.village_name, 'id')
          );

    const by_subdistrict = cleanVillageId
      ? []
      : demoSubdistricts
          .filter((s) => s.is_active || (subdistrictAcc.get(s.id)?.total_sku || 0) > 0)
          .map((s) => {
            const sa = subdistrictAcc.get(s.id) || {};
            return {
              subdistrict_id: s.id,
              subdistrict_name: s.name,
              total_sku: sa.total_sku || 0,
              total_units: sa.total_units || 0,
              inventory_valuation: sa.inventory_valuation || 0,
              low_stock_count: sa.low_stock_count || 0,
            };
          })
          .sort(
            (a, b) =>
              b.inventory_valuation - a.inventory_valuation ||
              a.subdistrict_name.localeCompare(b.subdistrict_name, 'id')
          );

    return {
      ...basePayload,
      summary,
      low_stock_products: lowStockList.slice(0, 200),
      movements_summary: mvDefs.map((d) => mvAcc.get(d.movement_type)),
      by_village,
      by_subdistrict,
    };
  }

  if (cleanSection === 'purchasing') {
    const allPos = listDemoPurchaseOrders({
      villageId: cleanVillageId,
      isSuperAdmin,
    });

    const getPoReceivedSpend = (po) => {
      if (po.status === 'received') return Math.max(0, Math.round(Number(po.total_amount || 0)));
      return (po.items || []).reduce((sum, it) => {
        const netQty = Math.max(0, Math.round(Number(it.qty_received || 0)) - Math.round(Number(it.qty_returned || 0)));
        return sum + netQty * Math.max(0, Math.round(Number(it.unit_cost || 0)));
      }, 0);
    };

    const receivedInPeriod = allPos.filter(
      (po) =>
        ['partial', 'received'].includes(po.status) &&
        po.purchase_date >= fromDate &&
        po.purchase_date <= toDate
    );

    const unpaidActive = allPos.filter(
      (po) =>
        ['ordered', 'partial', 'received'].includes(po.status) &&
        ['unpaid', 'partial'].includes(po.payment_status) &&
        Number(po.total_amount || 0) - Number(po.paid_amount || 0) > 0
    );

    const summary = {
      po_count: receivedInPeriod.length,
      received_po_count: receivedInPeriod.filter((po) => po.status === 'received').length,
      partial_po_count: receivedInPeriod.filter((po) => po.status === 'partial').length,
      total_spend: receivedInPeriod.reduce((s, po) => s + getPoReceivedSpend(po), 0),
      paid_in_period: receivedInPeriod.reduce((s, po) => s + Math.max(0, Math.round(Number(po.paid_amount || 0))), 0),
      unpaid_po_count: unpaidActive.length,
      total_outstanding_debt: unpaidActive.reduce(
        (s, po) => s + Math.max(0, Math.round(Number(po.total_amount || 0)) - Math.round(Number(po.paid_amount || 0))),
        0
      ),
      overdue_count: unpaidActive.filter((po) => po.due_date && po.due_date < todayStr).length,
      overdue_debt: unpaidActive
        .filter((po) => po.due_date && po.due_date < todayStr)
        .reduce(
          (s, po) => s + Math.max(0, Math.round(Number(po.total_amount || 0)) - Math.round(Number(po.paid_amount || 0))),
          0
        ),
    };

    const supplierAcc = new Map();
    for (const po of receivedInPeriod) {
      const supKey = po.supplier_id || '__cash__';
      const supName = po.supplier?.name || 'Pembelian Langsung (Tunai)';
      const isAgrinas = Boolean(po.supplier?.is_po_agrinas);
      const spend = getPoReceivedSpend(po);
      const paid = Math.max(0, Math.round(Number(po.paid_amount || 0)));
      const rem = Math.max(0, Math.round(Number(po.total_amount || 0)) - paid);
      const prev = supplierAcc.get(supKey) || {
        supplier_id: po.supplier_id || null,
        supplier_name: supName,
        is_po_agrinas: isAgrinas,
        po_count: 0,
        total_spend: 0,
        paid_amount: 0,
        remaining_debt: 0,
      };
      prev.po_count += 1;
      prev.total_spend += spend;
      prev.paid_amount += paid;
      prev.remaining_debt += rem;
      supplierAcc.set(supKey, prev);
    }

    const by_supplier = Array.from(supplierAcc.values()).sort(
      (a, b) =>
        b.total_spend - a.total_spend ||
        b.po_count - a.po_count ||
        a.supplier_name.localeCompare(b.supplier_name, 'id')
    );

    const unpaid_pos = unpaidActive
      .map((po) => {
        const vObj = villageById.get(po.village_id);
        const daysOverdue =
          po.due_date && po.due_date < todayStr
            ? Math.round(
                (new Date(`${todayStr}T00:00:00Z`).getTime() - new Date(`${po.due_date}T00:00:00Z`).getTime()) /
                  86400000
              )
            : 0;
        const totalAmt = Math.max(0, Math.round(Number(po.total_amount || 0)));
        const paidAmt = Math.max(0, Math.round(Number(po.paid_amount || 0)));
        return {
          po_id: po.id,
          po_number: po.po_number,
          village_id: po.village_id,
          kdkmp_name: formatDemoKdkmpName(vObj),
          supplier_id: po.supplier_id || null,
          supplier_name: po.supplier?.name || 'Pembelian Langsung (Tunai)',
          is_po_agrinas: Boolean(po.supplier?.is_po_agrinas),
          purchase_date: po.purchase_date,
          due_date: po.due_date || null,
          days_overdue: daysOverdue,
          status: po.status,
          payment_status: po.payment_status,
          total_amount: totalAmt,
          paid_amount: paidAmt,
          remaining_debt: Math.max(0, totalAmt - paidAmt),
        };
      })
      .sort((a, b) => {
        if (a.due_date && b.due_date) {
          const cmp = a.due_date.localeCompare(b.due_date);
          if (cmp !== 0) return cmp;
        } else if (a.due_date) return -1;
        else if (b.due_date) return 1;
        return String(a.purchase_date || '').localeCompare(String(b.purchase_date || ''));
      })
      .slice(0, 200);

    const villageAcc = new Map();
    const subdistrictAcc = new Map();
    if (!cleanVillageId) {
      for (const po of allPos) {
        const va = villageAcc.get(po.village_id) || {
          po_count: 0,
          total_spend: 0,
          paid_amount: 0,
          outstanding_debt: 0,
        };
        const vObj = villageById.get(po.village_id);
        const sa =
          vObj?.subdistrict_id
            ? subdistrictAcc.get(vObj.subdistrict_id) || {
                po_count: 0,
                total_spend: 0,
                paid_amount: 0,
                outstanding_debt: 0,
              }
            : null;
        if (
          ['partial', 'received'].includes(po.status) &&
          po.purchase_date >= fromDate &&
          po.purchase_date <= toDate
        ) {
          const sp = getPoReceivedSpend(po);
          const pd = Math.max(0, Math.round(Number(po.paid_amount || 0)));
          va.po_count += 1;
          va.total_spend += sp;
          va.paid_amount += pd;
          if (sa) {
            sa.po_count += 1;
            sa.total_spend += sp;
            sa.paid_amount += pd;
          }
        }
        if (
          ['ordered', 'partial', 'received'].includes(po.status) &&
          ['unpaid', 'partial'].includes(po.payment_status)
        ) {
          const debt = Math.max(0, Math.round(Number(po.total_amount || 0)) - Math.round(Number(po.paid_amount || 0)));
          va.outstanding_debt += debt;
          if (sa) sa.outstanding_debt += debt;
        }
        villageAcc.set(po.village_id, va);
        if (sa && vObj?.subdistrict_id) subdistrictAcc.set(vObj.subdistrict_id, sa);
      }
    }

    const by_village = cleanVillageId
      ? []
      : scopedVillages
          .filter(
            (v) =>
              (v.is_active && v.subdistrict_is_active) ||
              (villageAcc.get(v.id)?.po_count || 0) > 0 ||
              (villageAcc.get(v.id)?.outstanding_debt || 0) > 0
          )
          .map((v) => {
            const va = villageAcc.get(v.id) || {};
            return {
              village_id: v.id,
              village_name: v.display_name,
              subdistrict_name: v.subdistrict_name,
              po_count: va.po_count || 0,
              total_spend: va.total_spend || 0,
              paid_amount: va.paid_amount || 0,
              outstanding_debt: va.outstanding_debt || 0,
            };
          })
          .sort(
            (a, b) =>
              b.total_spend - a.total_spend ||
              b.outstanding_debt - a.outstanding_debt ||
              a.village_name.localeCompare(b.village_name, 'id')
          );

    const by_subdistrict = cleanVillageId
      ? []
      : demoSubdistricts
          .filter(
            (s) =>
              s.is_active ||
              (subdistrictAcc.get(s.id)?.po_count || 0) > 0 ||
              (subdistrictAcc.get(s.id)?.outstanding_debt || 0) > 0
          )
          .map((s) => {
            const sa = subdistrictAcc.get(s.id) || {};
            return {
              subdistrict_id: s.id,
              subdistrict_name: s.name,
              po_count: sa.po_count || 0,
              total_spend: sa.total_spend || 0,
              paid_amount: sa.paid_amount || 0,
              outstanding_debt: sa.outstanding_debt || 0,
            };
          })
          .sort(
            (a, b) =>
              b.total_spend - a.total_spend ||
              b.outstanding_debt - a.outstanding_debt ||
              a.subdistrict_name.localeCompare(b.subdistrict_name, 'id')
          );

    return {
      ...basePayload,
      summary,
      by_supplier,
      unpaid_pos,
      by_village,
      by_subdistrict,
    };
  }

  // SECTION: OPNAME_AND_SHIFTS
  const finalizedOpnames = listDemoStockOpnames({
    villageId: cleanVillageId,
    isSuperAdmin,
    status: 'finalized',
  })
    .map((so) => ({
      ...so,
      effective_finalized_at: so.finalized_at || so.updated_at || so.created_at,
    }))
    .filter((so) => {
      const d = getJakartaDateParts(so.effective_finalized_at).dateString;
      return d >= fromDate && d <= toDate;
    })
    .sort((a, b) => new Date(b.effective_finalized_at) - new Date(a.effective_finalized_at));

  const opnameSummary = {
    session_count: finalizedOpnames.length,
    total_items_checked: 0,
    surplus_qty: 0,
    surplus_value: 0,
    shrinkage_qty: 0,
    shrinkage_value: 0,
    net_diff_qty: 0,
    net_diff_value: 0,
  };
  const reasonAcc = new Map();
  const villageOpAcc = new Map();
  const subOpAcc = new Map();

  for (const so of finalizedOpnames) {
    opnameSummary.total_items_checked += Math.max(0, Math.round(Number(so.total_items || 0)));
    opnameSummary.net_diff_qty += Math.round(Number(so.total_diff_qty || 0));
    opnameSummary.net_diff_value += Math.round(Number(so.total_diff_value || 0));

    for (const it of so.items || []) {
      const dq = Math.round(Number(it.diff_qty || 0));
      const dv = Math.round(Number(it.diff_value || 0));
      if (dq > 0) {
        opnameSummary.surplus_qty += dq;
        opnameSummary.surplus_value += dv;
      } else if (dq < 0) {
        opnameSummary.shrinkage_qty += -dq;
        opnameSummary.shrinkage_value += -dv;
      }
      if (dq !== 0) {
        const reason = String(it.reason || 'none');
        const prev = reasonAcc.get(reason) || {
          reason,
          item_count: 0,
          net_diff_qty: 0,
          net_diff_value: 0,
        };
        prev.item_count += 1;
        prev.net_diff_qty += dq;
        prev.net_diff_value += dv;
        reasonAcc.set(reason, prev);
      }
    }

    if (!cleanVillageId) {
      const vo = villageOpAcc.get(so.village_id) || { opname_count: 0, net_diff_value: 0 };
      vo.opname_count += 1;
      vo.net_diff_value += Math.round(Number(so.total_diff_value || 0));
      villageOpAcc.set(so.village_id, vo);

      const vObj = villageById.get(so.village_id);
      if (vObj?.subdistrict_id) {
        const sop = subOpAcc.get(vObj.subdistrict_id) || { opname_count: 0, net_diff_value: 0 };
        sop.opname_count += 1;
        sop.net_diff_value += Math.round(Number(so.total_diff_value || 0));
        subOpAcc.set(vObj.subdistrict_id, sop);
      }
    }
  }

  const opname_sessions = finalizedOpnames.slice(0, 100).map((so) => ({
    id: so.id,
    opname_number: so.opname_number,
    village_id: so.village_id,
    kdkmp_name: so.kdkmp_name || formatDemoKdkmpName(villageById.get(so.village_id)),
    scope_type: so.scope_type,
    total_items: so.total_items,
    total_diff_qty: so.total_diff_qty,
    total_diff_value: so.total_diff_value,
    note: so.note || null,
    finalized_at: so.effective_finalized_at,
  }));

  const closedShifts = ensureDemoCashShifts()
    .filter((cs) => {
      if (cs.status !== 'closed' || !cs.closed_at) return false;
      if (cleanVillageId && cs.village_id !== cleanVillageId) return false;
      const d = getJakartaDateParts(cs.closed_at).dateString;
      return d >= fromDate && d <= toDate;
    })
    .sort((a, b) => new Date(b.closed_at) - new Date(a.closed_at));

  const shiftSummary = {
    closed_shift_count: closedShifts.length,
    matched_shift_count: 0,
    shortage_shift_count: 0,
    surplus_shift_count: 0,
    total_opening_cash: 0,
    total_expected_cash: 0,
    total_actual_cash: 0,
    total_diff_cash: 0,
  };
  const villageShAcc = new Map();
  const subShAcc = new Map();

  for (const cs of closedShifts) {
    const diff = Math.round(Number(cs.diff_cash ?? 0));
    if (diff === 0) shiftSummary.matched_shift_count += 1;
    else if (diff < 0) shiftSummary.shortage_shift_count += 1;
    else shiftSummary.surplus_shift_count += 1;

    shiftSummary.total_opening_cash += Math.round(Number(cs.opening_cash || 0));
    shiftSummary.total_expected_cash += Math.round(Number(cs.expected_cash ?? 0));
    shiftSummary.total_actual_cash += Math.round(Number(cs.actual_cash ?? 0));
    shiftSummary.total_diff_cash += diff;

    if (!cleanVillageId) {
      const vs = villageShAcc.get(cs.village_id) || { closed_shift_count: 0, total_diff_cash: 0 };
      vs.closed_shift_count += 1;
      vs.total_diff_cash += diff;
      villageShAcc.set(cs.village_id, vs);

      const vObj = villageById.get(cs.village_id);
      if (vObj?.subdistrict_id) {
        const ssh = subShAcc.get(vObj.subdistrict_id) || { closed_shift_count: 0, total_diff_cash: 0 };
        ssh.closed_shift_count += 1;
        ssh.total_diff_cash += diff;
        subShAcc.set(vObj.subdistrict_id, ssh);
      }
    }
  }

  const shifts = closedShifts.slice(0, 100).map((cs) => ({
    id: cs.id,
    village_id: cs.village_id,
    kdkmp_name: formatDemoKdkmpName(villageById.get(cs.village_id)),
    opened_at: cs.opened_at,
    closed_at: cs.closed_at,
    opening_cash: Math.round(Number(cs.opening_cash || 0)),
    expected_cash: Math.round(Number(cs.expected_cash ?? 0)),
    actual_cash: Math.round(Number(cs.actual_cash ?? 0)),
    diff_cash: Math.round(Number(cs.diff_cash ?? 0)),
    note: cs.note || null,
  }));

  const by_village = cleanVillageId
    ? []
    : scopedVillages
        .filter(
          (v) =>
            (v.is_active && v.subdistrict_is_active) ||
            (villageOpAcc.get(v.id)?.opname_count || 0) > 0 ||
            (villageShAcc.get(v.id)?.closed_shift_count || 0) > 0
        )
        .map((v) => {
          const vo = villageOpAcc.get(v.id) || {};
          const vs = villageShAcc.get(v.id) || {};
          return {
            village_id: v.id,
            village_name: v.display_name,
            subdistrict_name: v.subdistrict_name,
            opname_count: vo.opname_count || 0,
            net_diff_value: vo.net_diff_value || 0,
            closed_shift_count: vs.closed_shift_count || 0,
            total_diff_cash: vs.total_diff_cash || 0,
          };
        })
        .sort(
          (a, b) =>
            b.opname_count - a.opname_count ||
            b.closed_shift_count - a.closed_shift_count ||
            a.village_name.localeCompare(b.village_name, 'id')
        );

  const by_subdistrict = cleanVillageId
    ? []
    : demoSubdistricts
        .filter(
          (s) =>
            s.is_active ||
            (subOpAcc.get(s.id)?.opname_count || 0) > 0 ||
            (subShAcc.get(s.id)?.closed_shift_count || 0) > 0
        )
        .map((s) => {
          const sop = subOpAcc.get(s.id) || {};
          const ssh = subShAcc.get(s.id) || {};
          return {
            subdistrict_id: s.id,
            subdistrict_name: s.name,
            opname_count: sop.opname_count || 0,
            net_diff_value: sop.net_diff_value || 0,
            closed_shift_count: ssh.closed_shift_count || 0,
            total_diff_cash: ssh.total_diff_cash || 0,
          };
        })
        .sort(
          (a, b) =>
            b.opname_count - a.opname_count ||
            b.closed_shift_count - a.closed_shift_count ||
            a.subdistrict_name.localeCompare(b.subdistrict_name, 'id')
        );

  return {
    ...basePayload,
    opname_summary: opnameSummary,
    opname_by_reason: Array.from(reasonAcc.values()).sort(
      (a, b) =>
        Math.abs(b.net_diff_value) - Math.abs(a.net_diff_value) ||
        b.item_count - a.item_count ||
        a.reason.localeCompare(b.reason, 'id')
    ),
    opname_sessions,
    shift_summary: shiftSummary,
    shifts,
    by_village,
    by_subdistrict,
  };
}
