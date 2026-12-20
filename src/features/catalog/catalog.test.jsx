import { describe, it, expect } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter, Routes, Route } from 'react-router';
import {
  StoreHeader,
  OperatingHoursSheet,
  ProductCard,
  ProductDetailSheet,
  CatalogToolbar,
  CategorySidebar,
  FeaturedSection,
  CatalogSkeleton,
  calculateDiscountPercent,
  resolveStockStatus,
  slugifyCategory,
  buildCategoryFilterItems,
  isCategoryItemSelected,
  getProductDisplayState,
} from './index';
import { PublicLayout } from '../../components/PublicLayout';
import { VillageCatalogPage } from '../../pages/VillageCatalogPage';

describe('Catalog components (S05)', () => {
  it('renders StoreHeader with KDKMP emblem + village label (ignoring custom logo_url), store hours (including overnight), free delivery Money, truncated delivery_note, and WA + Maps links', () => {
    const golokan = {
      id: 'v-golokan',
      name: 'Golokan',
      slug: 'golokan',
      type: 'desa',
      business_name: 'KDKMP Desa Golokan',
      subdistrict_name: 'Sidayu',
      subdistrict_slug: 'sidayu',
      whatsapp_number: '6281234567801',
      gmaps_url: 'https://maps.google.com/?q=-6.9925,112.5644',
      logo_url: 'https://example.com/legacy-custom-logo.webp',
      opening_hour: '07:00',
      closing_hour: '20:00',
      free_delivery_min: 50000,
      delivery_note: 'Gratis ongkir area Desa Golokan min. belanja Rp 50.000',
    };

    const htmlOpen = renderToStaticMarkup(
      <StoreHeader village={golokan} now="10:00" />
    );

    expect(htmlOpen).toContain('/logo-kdkmp.jpg');
    expect(htmlOpen).toContain('DESA GOLOKAN');
    expect(htmlOpen).not.toContain('legacy-custom-logo.webp');
    expect(htmlOpen).toContain('KDKMP Desa Golokan');
    expect(htmlOpen).toContain('Desa Golokan · Kec. Sidayu');
    expect(htmlOpen).toContain('Buka · 07.00–20.00');
    expect(htmlOpen).toContain('Gratis ongkir min.');
    expect(htmlOpen).toContain('Rp 50.000');
    expect(htmlOpen).toContain(
      'Gratis ongkir area Desa Golokan min. belanja Rp 50.000'
    );
    expect(htmlOpen).toContain('truncate');
    expect(htmlOpen).toContain('https://wa.me/6281234567801');
    expect(htmlOpen).toContain('https://maps.google.com/?q=-6.9925,112.5644');

    const sukorejoOvernight = {
      ...golokan,
      id: 'v-sukorejo',
      name: 'Sukorejo',
      slug: 'sukorejo',
      business_name: 'KDKMP Desa Sukorejo',
      opening_hour: '16:00',
      closing_hour: '01:00',
    };

    const htmlAfterMidnight = renderToStaticMarkup(
      <StoreHeader village={sukorejoOvernight} now="00:30" />
    );
    expect(htmlAfterMidnight).toContain('Buka · 16.00–01.00');
    expect(htmlAfterMidnight).toContain('bg-ok-50');

    const htmlMiddayClosed = renderToStaticMarkup(
      <StoreHeader village={sukorejoOvernight} now="14:00" />
    );
    expect(htmlMiddayClosed).toContain('Tutup · Buka 16.00');
    expect(htmlMiddayClosed).toContain('bg-mute-50');
    expect(htmlOpen).toContain('Lihat detail');

    // Popup detail seluruh hari saat diklik (initialScheduleOpen) + hari libur
    const weeklyVillage = {
      ...golokan,
      is_temp_closed: true,
      temp_close_note: 'Inventarisasi barang',
      operating_hours: {
        mon: { is_open: true, open: '07:00', close: '20:00' },
        tue: { is_open: true, open: '07:00', close: '20:00' },
        wed: { is_open: true, open: '07:00', close: '20:00' },
        thu: { is_open: true, open: '07:00', close: '20:00' },
        fri: { is_open: true, open: '07:00', close: '16:30' },
        sat: { is_open: true, open: '08:00', close: '15:00' },
        sun: { is_open: false, open: '08:00', close: '15:00' },
      },
    };
    const popupHtml = renderToStaticMarkup(
      <StoreHeader
        village={weeklyVillage}
        now="2026-12-20T10:00:00+07:00"
        initialScheduleOpen
      />
    );
    expect(popupHtml).toContain('Jam Operasional');
    expect(popupHtml).toContain('Jadwal operasional mingguan');
    expect(popupHtml).toContain('Senin');
    expect(popupHtml).toContain('Minggu');
    expect(popupHtml).toContain('Hari ini');
    expect(popupHtml).toContain('07.00');
    expect(popupHtml).toContain('16.30');
    expect(popupHtml).toContain('Tutup: Inventarisasi barang');
    expect(typeof OperatingHoursSheet).toBe('function');

    const noDeliveryHeaderHtml = renderToStaticMarkup(
      <StoreHeader
        village={{
          ...golokan,
          delivery_enabled: false,
          delivery_fee: 5000,
          free_delivery_min: 50000,
          delivery_note: 'Gratis ongkir min. Rp 50.000',
        }}
        now="10:00"
      />
    );
    expect(noDeliveryHeaderHtml).not.toContain('Ongkir');
    expect(noDeliveryHeaderHtml).not.toContain('Gratis ongkir min.');
    expect(noDeliveryHeaderHtml).not.toContain('Rp 50.000');
  });

  it('renders ProductCard with aspect-[4/3] bg-white object-contain, stock badges (ok/warn/mute), opacity-60 when habis, Money price, strikethrough Money + discount Num%, and Tambah button', () => {
    expect(calculateDiscountPercent(72000, 78000)).toBe(8);
    expect(calculateDiscountPercent(62000, null)).toBe(0);
    expect(resolveStockStatus('ready')).toBe('ready');
    expect(resolveStockStatus('pre-order')).toBe('pre-order');
    expect(resolveStockStatus('habis')).toBe('habis');

    const discountedProduct = {
      id: 'p1',
      name: 'Beras Pandan Wangi 5kg',
      category_name: 'Beras & Pangan Pokok',
      price: 72000,
      original_price: 78000,
      unit: 'karung',
      stock_status: 'ready',
      image_url: 'https://example.com/beras.webp',
    };

    const htmlReady = renderToStaticMarkup(
      <ProductCard product={discountedProduct} />
    );

    expect(htmlReady).toContain('aspect-[4/3]');
    expect(htmlReady).toContain('bg-white');
    expect(htmlReady).toContain('object-contain');
    expect(htmlReady).toContain('loading="lazy"');
    expect(htmlReady).toContain('referrerPolicy="no-referrer"');
    expect(htmlReady).toContain('width="400"');
    expect(htmlReady).toContain('height="300"');

    const gdriveHtml = renderToStaticMarkup(
      <ProductCard
        product={{
          ...discountedProduct,
          image_url: 'https://lh3.googleusercontent.com/d/1ABC123xyz',
        }}
      />
    );
    expect(gdriveHtml).toContain(
      'https://lh3.googleusercontent.com/d/1ABC123xyz=w600'
    );
    expect(gdriveHtml).toContain('referrerPolicy="no-referrer"');
    expect(htmlReady).toContain('Tersedia');
    expect(htmlReady).toContain('bg-ok-50');
    expect(htmlReady).toContain('line-clamp-2');
    expect(htmlReady).toContain('Rp 72.000');
    expect(htmlReady).toContain('/ karung');
    expect(htmlReady).toContain('Rp 78.000');
    expect(htmlReady).toContain('line-through');
    expect(htmlReady).toContain('-');
    expect(htmlReady).toContain('8%');
    expect(htmlReady).toContain('Tambah');
    expect(htmlReady).not.toContain('opacity-60');

    const preOrderProduct = {
      ...discountedProduct,
      id: 'p2',
      stock_status: 'pre-order',
      original_price: null,
    };
    const htmlWarn = renderToStaticMarkup(
      <ProductCard product={preOrderProduct} />
    );
    expect(htmlWarn).toContain('Pre-Order');
    expect(htmlWarn).toContain('bg-warn-50');

    const soldOutProduct = {
      ...discountedProduct,
      id: 'p3',
      stock_status: 'habis',
    };
    const htmlHabis = renderToStaticMarkup(
      <ProductCard product={soldOutProduct} />
    );
    expect(htmlHabis).toContain('Habis');
    expect(htmlHabis).toContain('bg-mute-50');
    expect(htmlHabis).toContain('opacity-60');
    expect(htmlHabis).toContain('disabled=""');
  });

  it('hides FeaturedSection when empty and renders horizontal scroll + lg grid when populated', () => {
    expect(renderToStaticMarkup(<FeaturedSection products={[]} />)).toBe('');

    const htmlFeatured = renderToStaticMarkup(
      <FeaturedSection
        products={[
          {
            id: 'f1',
            name: 'Minyak Goreng Kemasan 2L',
            price: 35000,
            original_price: 38000,
            unit: 'pouch',
            stock_status: 'ready',
            is_featured: true,
          },
        ]}
      />
    );
    expect(htmlFeatured).toContain('Unggulan');
    expect(htmlFeatured).toContain('overflow-x-auto');
    expect(htmlFeatured).toContain('lg:grid-cols-3');
    expect(htmlFeatured).toContain('xl:grid-cols-4');
  });

  it('renders CatalogToolbar with sticky mobile search, category chips, 4 sort options, and CategorySidebar with Num counts', () => {
    const categories = [
      { id: 'c1', name: 'Beras & Pangan Pokok' },
      { id: 'c2', name: 'Minyak & Gula' },
    ];

    const toolbarHtml = renderToStaticMarkup(
      <CatalogToolbar
        searchValue="beras"
        categories={categories}
        selectedCategory="Beras & Pangan Pokok"
        sortBy="termurah"
      />
    );
    expect(toolbarHtml).toContain('sticky');
    expect(toolbarHtml).toContain('value="beras"');
    expect(toolbarHtml).toContain('Tersedia Dahulu');
    expect(toolbarHtml).toContain('Harga Termurah');
    expect(toolbarHtml).toContain('Harga Termahal');
    expect(toolbarHtml).toContain('Nama (A-Z)');
    expect(toolbarHtml).toContain('Beras &amp; Pangan Pokok');

    const sidebarHtml = renderToStaticMarkup(
      <CategorySidebar
        categories={categories}
        countsByCategory={{ 'Beras & Pangan Pokok': 3, 'Minyak & Gula': 2 }}
        totalCount={5}
        selectedCategory="Beras & Pangan Pokok"
      />
    );
    expect(sidebarHtml).toContain('Semua Kategori');
    expect(sidebarHtml).toContain('tabular-nums');
    expect(sidebarHtml).toContain('5');
    expect(sidebarHtml).toContain('3');
  });

  it('renders VillageCatalogPage 404 on reserved slug and initial CatalogSkeleton on valid slug', () => {
    const reservedHtml = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/sidayu/admin']}>
        <Routes>
          <Route path="/:kecamatan/:desa" element={<VillageCatalogPage />} />
        </Routes>
      </MemoryRouter>
    );
    expect(reservedHtml).toContain('Halaman tidak ditemukan.');

    const validHtml = renderToStaticMarkup(
      <MemoryRouter
        initialEntries={['/sidayu/golokan?q=beras&kat=Minyak&sort=termurah']}
      >
        <Routes>
          <Route path="/:kecamatan/:desa" element={<VillageCatalogPage />} />
        </Routes>
      </MemoryRouter>
    );
    expect(validHtml).toContain('aria-busy="true"');

    const skelHtml = renderToStaticMarkup(<CatalogSkeleton count={4} />);
    expect(skelHtml).toContain('xl:grid-cols-4');
  });

  it('optimizes StoreHeader mobile layout, CatalogToolbar search & scalable category navigation, ProductDetailSheet, and PublicLayout', () => {
    // 1. StoreHeader compact horizontal mobile layout + heading hierarchy
    const headerHtml = renderToStaticMarkup(
      <StoreHeader
        village={{
          id: 'v-golokan',
          name: 'Golokan',
          slug: 'golokan',
          type: 'desa',
          business_name: 'KDKMP Desa Golokan',
          subdistrict_name: 'Sidayu',
          subdistrict_slug: 'sidayu',
        }}
        now="10:00"
      />
    );
    expect(headerHtml).toContain('flex-row items-start');
    expect(headerHtml).toContain('line-clamp-2');
    expect(headerHtml).toContain('text-base font-bold');
    expect(headerHtml).toContain('md:text-xl');

    // 2. Category helpers: slugify, buildCategoryFilterItems, isCategoryItemSelected
    expect(slugifyCategory('Beras & Pangan Pokok')).toBe('beras-pangan-pokok');
    const manyCategories = Array.from({ length: 12 }, (_, idx) => ({
      id: `c-${idx + 1}`,
      name: `Kategori ${idx + 1}`,
    }));
    const builtItems = buildCategoryFilterItems(
      manyCategories,
      { 'Kategori 1': 4 },
      20
    );
    expect(builtItems[0].label).toBe('Semua Kategori');
    expect(builtItems[1].key).toBe('kategori-1');
    expect(builtItems[1].count).toBe(4);
    expect(isCategoryItemSelected('kategori-1', builtItems[1])).toBe(true);
    expect(isCategoryItemSelected('Kategori 1', builtItems[1])).toBe(true);
    expect(isCategoryItemSelected('', builtItems[0])).toBe(true);

    // 3. CatalogToolbar mobile search (16px anti-zoom), compact w-11 sort, & Kategori trigger (>= 4)
    const manyToolbarHtml = renderToStaticMarkup(
      <CatalogToolbar
        searchValue=""
        categories={manyCategories}
        selectedCategory="kategori-1"
        sortBy="termurah"
      />
    );
    expect(manyToolbarHtml).toContain('enterKeyHint="search"');
    expect(manyToolbarHtml).toContain('text-base');
    expect(manyToolbarHtml).toContain('md:text-sm');
    expect(manyToolbarHtml).toContain('h-11 w-11 shrink-0 md:h-auto md:w-52');
    expect(manyToolbarHtml).toContain('Pilih kategori produk');
    expect(manyToolbarHtml).toContain('Kategori');

    // 4. CategorySidebar scrollable + searchable when > 10 categories
    const manySidebarHtml = renderToStaticMarkup(
      <CategorySidebar
        categories={manyCategories}
        countsByCategory={{ 'Kategori 1': 4 }}
        totalCount={20}
        selectedCategory="kategori-1"
      />
    );
    expect(manySidebarHtml).toContain('lg:max-h-[calc(100dvh-6rem)]');
    expect(manySidebarHtml).toContain('overflow-y-auto');
    expect(manySidebarHtml).toContain('Cari kategori...');

    // 5. ProductCard quick-view trigger, stock limit hint, & ProductDetailSheet
    const trackedProduct = {
      id: 'p-track',
      name: 'Minyak Goreng 2L',
      category_name: 'Sembako',
      description: 'Minyak goreng kemasan pouch 2 liter kualitas premium.',
      price: 34000,
      original_price: 38000,
      unit: 'pouch',
      stock_status: 'ready',
      track_stock: true,
      stock_qty: 3,
    };

    const cardState = getProductDisplayState(trackedProduct, 3);
    expect(cardState.atStockLimit).toBe(true);
    expect(cardState.hasTrackedStock).toBe(true);

    const cardHtml = renderToStaticMarkup(
      <ProductCard
        product={trackedProduct}
        qty={3}
        onSelectProduct={() => {}}
      />
    );
    expect(cardHtml).toContain('Lihat detail Minyak Goreng 2L');
    expect(cardHtml).toContain('border-b border-border/60');
    expect(cardHtml).toContain('Maks. stok tersedia');

    const detailHtml = renderToStaticMarkup(
      <ProductDetailSheet
        product={trackedProduct}
        open
        onClose={() => {}}
        qty={1}
      />
    );
    expect(detailHtml).toContain('Detail Produk');
    expect(detailHtml).toContain('Minyak goreng kemasan pouch 2 liter kualitas premium.');
    expect(detailHtml).toContain('Stok tersedia:');
    expect(detailHtml).toContain('3 pouch');
    expect(detailHtml).toContain('Rp 34.000');

    // 6. PublicLayout non-sticky header on /:kecamatan/:desa mobile vs sticky on / + login button
    const homeLayoutHtml = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/']}>
        <Routes>
          <Route element={<PublicLayout />}>
            <Route index element={<div>Home</div>} />
          </Route>
        </Routes>
      </MemoryRouter>
    );
    expect(homeLayoutHtml).toContain('sticky top-0 z-40');
    expect(homeLayoutHtml).toContain('href="/admin/login"');
    expect(homeLayoutHtml).toContain('Masuk');
    expect(homeLayoutHtml).toContain('min-h-11');

    const catalogLayoutHtml = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/sidayu/golokan']}>
        <Routes>
          <Route element={<PublicLayout />}>
            <Route path="/:kecamatan/:desa" element={<div>Katalog</div>} />
          </Route>
        </Routes>
      </MemoryRouter>
    );
    expect(catalogLayoutHtml).toContain('md:sticky md:top-0 md:z-40');
    expect(catalogLayoutHtml).not.toContain('class="border-b border-border bg-surface sticky top-0');
    expect(catalogLayoutHtml).toContain('href="/admin/login"');
    expect(catalogLayoutHtml).toContain('Masuk');

    // 7. Purchase limit badge & order cap in ProductCard and ProductDetailSheet
    const limitedLpg = {
      id: 'p-lpg-3kg',
      name: 'Gas LPG 3 Kg',
      price: 18000,
      unit: 'tabung',
      stock_status: 'ready',
      track_stock: true,
      stock_qty: 10,
      purchase_limit_enabled: true,
      purchase_limit_identity: 'kk',
      purchase_limit_max_qty: 1,
      purchase_limit_period: 'weekly',
    };
    const lpgDisplayState = getProductDisplayState(limitedLpg, 1);
    expect(lpgDisplayState.purchaseLimitLabel).toBe('Maks. 1 / KK / 7 hari');
    expect(lpgDisplayState.maxOrderQty).toBe(1);
    expect(lpgDisplayState.atPurchaseLimit).toBe(true);
    expect(lpgDisplayState.atOrderLimit).toBe(true);

    const lpgCardHtml = renderToStaticMarkup(
      <ProductCard product={limitedLpg} qty={1} onSelectProduct={() => {}} />
    );
    expect(lpgCardHtml).toContain('Maks. 1 / KK / 7 hari');
    expect(lpgCardHtml).toMatch(/disabled=""[^>]*aria-label="Tambah Gas LPG 3 Kg"/);

    const lpgDetailHtml = renderToStaticMarkup(
      <ProductDetailSheet product={limitedLpg} open onClose={() => {}} qty={1} />
    );
    expect(lpgDetailHtml).toContain('Batas pembelian:');
    expect(lpgDetailHtml).toContain('Maks. 1 / KK / 7 hari');
    expect(lpgDetailHtml).toMatch(/disabled=""[^>]*aria-label="Tambah Gas LPG 3 Kg"/);
  });

  it('supports Cleo multi-unit pack display, shared stock clamping, and hides pack selector on subsidized products', () => {
    const cleo = {
      id: 'cleo-220',
      name: 'Cleo 220ml',
      price: 2500,
      unit: 'botol',
      pack_unit: 'ctn',
      pack_qty: 24,
      stock_status: 'ready',
      track_stock: true,
      stock_qty: 30,
      purchase_limit_enabled: false,
    };

    const ctnState = getProductDisplayState(cleo, 0, {
      selectedUnit: 'ctn',
      usedOtherBaseQty: 0,
    });
    expect(ctnState).toMatchObject({
      price: 60000,
      unit: 'ctn',
      conversionFactor: 24,
      maxStockLimit: 1,
      packUnavailableDueToStock: false,
    });

    const partialUsedState = getProductDisplayState(cleo, 0, {
      selectedUnit: 'ctn',
      usedOtherBaseQty: 10,
    });
    expect(partialUsedState).toMatchObject({
      remainingBaseForUnit: 20,
      maxStockLimit: 0,
      packUnavailableDueToStock: true,
    });

    const limitedCleo = {
      ...cleo,
      purchase_limit_enabled: true,
      purchase_limit_identity: 'ktp',
      purchase_limit_max_qty: 2,
      purchase_limit_period: 'daily',
    };
    const forcedRetailState = getProductDisplayState(limitedCleo, 0, {
      selectedUnit: 'ctn',
    });
    expect(forcedRetailState.packOption).toBeNull();
    expect(forcedRetailState.unit).toBe('botol');
    expect(forcedRetailState.price).toBe(2500);
    expect(forcedRetailState.conversionFactor).toBe(1);

    const cardHtml = renderToStaticMarkup(
      <ProductCard product={cleo} onSelectProduct={() => {}} />
    );
    expect(cardHtml).toContain('aria-label="Pilih satuan pembelian"');
    expect(cardHtml).toContain('>botol<');
    expect(cardHtml).toContain('>ctn<');
    expect(cardHtml).toContain('24');

    const limitedCardHtml = renderToStaticMarkup(
      <ProductCard product={limitedCleo} onSelectProduct={() => {}} />
    );
    expect(limitedCardHtml).not.toContain('aria-label="Pilih satuan pembelian"');

    const detailHtml = renderToStaticMarkup(
      <ProductDetailSheet product={cleo} open onClose={() => {}} />
    );
    expect(detailHtml).toContain('aria-label="Pilih satuan pembelian"');

    // retail_only: true hides pack selector and forces retail base unit
    const retailOnlyCleo = {
      ...cleo,
      master_product_id: 'master-cleo-1',
      retail_only: true,
    };
    const retailOnlyState = getProductDisplayState(retailOnlyCleo, 0, {
      selectedUnit: 'ctn',
    });
    expect(retailOnlyState.packOption).toBeNull();
    expect(retailOnlyState.unit).toBe('botol');
    expect(retailOnlyState.price).toBe(2500);
    expect(retailOnlyState.conversionFactor).toBe(1);

    const retailOnlyCardHtml = renderToStaticMarkup(
      <ProductCard product={retailOnlyCleo} onSelectProduct={() => {}} />
    );
    expect(retailOnlyCardHtml).not.toContain('aria-label="Pilih satuan pembelian"');

    const retailOnlyDetailHtml = renderToStaticMarkup(
      <ProductDetailSheet product={retailOnlyCleo} open onClose={() => {}} />
    );
    expect(retailOnlyDetailHtml).not.toContain('aria-label="Pilih satuan pembelian"');

    // Saat koperasi tutup, tombol + Keranjang di ProductCard & ProductDetailSheet tetap aktif
    const closedStoreCardHtml = renderToStaticMarkup(
      <ProductCard
        product={{
          id: 'p-open-stock',
          name: 'Gula Pasir 1kg',
          price: 17500,
          unit: 'kg',
          stock_status: 'ready',
        }}
        onAdd={() => {}}
      />
    );
    expect(closedStoreCardHtml).toContain('Tambah');
    expect(closedStoreCardHtml).not.toContain('disabled=""');
  });
});

