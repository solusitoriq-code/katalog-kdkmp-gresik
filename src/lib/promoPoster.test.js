import { describe, it, expect, vi, afterEach } from 'vitest';
import { formatDisplayWhatsapp } from './catalogShare';
import { formatRupiah } from './format';
import {
  CATALOG_MAX_PRODUCTS_PER_PAGE,
  CATALOG_ORDER_PRESETS,
  MAX_CARD_PROMO_PRODUCTS,
  MAX_DISK_CACHED_POSTER_IMAGES,
  MAX_PROMO_PRODUCTS,
  POSTER_IMAGE_DISK_CACHE_NAME,
  POSTER_MODES,
  PROMO_EXTRA_GOOGLE_FONTS_URL,
  PROMO_FORMATS,
  PROMO_HEADLINE_FONTS,
  PROMO_LAYOUT_MODES,
  PROMO_STYLES,
  buildPromoCaption,
  buildPromoPosterFilename,
  computeCatalogCardRects,
  computeProductCardRects,
  downscaleLocalPhotoForPoster,
  drawPromoPosterToCanvas,
  ensurePromoHeadlineFontsLoaded,
  getCatalogMaxProductsPerPage,
  getPromoHeadlineFontSpec,
  getPromoMaxProducts,
  isImmutableStorageImageUrl,
  loadCanvasProductImage,
  mergeCatalogOrderIds,
  moveCatalogOrderItem,
  orderCatalogProducts,
  paginateCatalogProducts,
  prunePosterImageCache,
  resolvePromoPalette,
  resolvePromoProductInfo,
  sortCatalogOrderIds,
  wrapCanvasTextLines,
} from './promoPoster';

function createMockCanvas() {
  const ctx = {
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    font: '',
    textAlign: 'left',
    textBaseline: 'alphabetic',
    fillRect: vi.fn(),
    strokeRect: vi.fn(),
    fillText: vi.fn(),
    drawImage: vi.fn(),
    beginPath: vi.fn(),
    closePath: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    quadraticCurveTo: vi.fn(),
    arc: vi.fn(),
    fill: vi.fn(),
    stroke: vi.fn(),
    save: vi.fn(),
    restore: vi.fn(),
    setLineDash: vi.fn(),
    measureText: vi.fn((text) => {
      const match = /\b(\d+)px\b/.exec(ctx.font);
      const size = match ? Number(match[1]) : 24;
      return { width: String(text || '').length * size * 0.56 };
    }),
  };
  return {
    width: 0,
    height: 0,
    getContext: vi.fn(() => ctx),
    ctx,
  };
}

const SAMPLE_VILLAGE = {
  id: 'v-golokan',
  name: 'Golokan',
  type: 'desa',
  slug: 'golokan',
  subdistrict_slug: 'sidayu',
  subdistrict_name: 'Sidayu',
  business_name: 'KDKMP Desa Golokan',
  whatsapp_number: '6281234567890',
};

const SAMPLE_PRODUCTS = [
  {
    id: 'p1',
    name: 'Beras Pandan Wangi Premium 5kg',
    price: 72000,
    original_price: 80000,
    unit: 'sak',
    category_name: 'Sembako',
    stock_status: 'ready',
    is_featured: true,
    image_url: 'data:image/png;base64,iVBORw0KGgo=',
  },
  {
    id: 'p2',
    name: 'Minyak Goreng Sawit 2L',
    price: 34000,
    original_price: 38000,
    unit: 'botol',
    category_name: 'Sembako',
    stock_status: 'ready',
    is_featured: false,
  },
  {
    id: 'p3',
    name: 'Gula Pasir Kristal Putih 1kg',
    price: 16500,
    original_price: null,
    unit: 'kg',
    category_name: 'Sembako',
    stock_status: 'ready',
    is_featured: false,
  },
  {
    id: 'p4',
    name: 'Telur Ayam Negeri Segar',
    price: 27000,
    original_price: 30000,
    unit: 'kg',
    category_name: 'Protein',
    stock_status: 'pre-order',
    is_featured: false,
  },
];

function createManyProducts(count = 12) {
  return Array.from({ length: count }, (_, idx) => {
    const base = SAMPLE_PRODUCTS[idx % SAMPLE_PRODUCTS.length];
    return {
      ...base,
      id: `p-${idx + 1}`,
      name: `${base.name} #${idx + 1}`,
      price: 15000 + idx * 5000,
      original_price: idx % 2 === 0 ? 20000 + idx * 5000 : null,
    };
  });
}

function assertRectsNonOverlapping(rects, body) {
  for (let i = 0; i < rects.length; i += 1) {
    const a = rects[i];
    expect(a.x).toBeGreaterThanOrEqual(body.x - 0.5);
    expect(a.x + a.w).toBeLessThanOrEqual(body.x + body.w + 1);
    expect(a.y).toBeGreaterThanOrEqual(body.y - 0.5);
    expect(a.y + a.h).toBeLessThanOrEqual(body.y + body.h + 1);
    for (let j = i + 1; j < rects.length; j += 1) {
      const b = rects[j];
      const overlapX = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
      const overlapY = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
      expect(overlapX <= 0 || overlapY <= 0).toBe(true);
    }
  }
}

describe('promoPoster engine & helpers', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('formats WhatsApp display number cleanly', () => {
    expect(formatDisplayWhatsapp('6281234567890')).toBe('0812-3456-7890');
    expect(formatDisplayWhatsapp('08123456789')).toBe('0812-3456-789');
    expect(formatDisplayWhatsapp('')).toBe('');
  });

  it('resolves product promo metrics, discount percentage, and savings', () => {
    const discounted = resolvePromoProductInfo(SAMPLE_PRODUCTS[0]);
    expect(discounted.price).toBe(72000);
    expect(discounted.originalPrice).toBe(80000);
    expect(discounted.discountPercent).toBe(10);
    expect(discounted.savingsAmount).toBe(8000);

    const regular = resolvePromoProductInfo(SAMPLE_PRODUCTS[2]);
    expect(regular.originalPrice).toBe(0);
    expect(regular.discountPercent).toBe(0);
    expect(regular.savingsAmount).toBe(0);
  });

  it('builds safe download filenames and ready-to-share captions', () => {
    expect(
      buildPromoPosterFilename({
        village: SAMPLE_VILLAGE,
        formatId: 'feed',
        ext: 'png',
      })
    ).toBe('poster-kdkmp-golokan-feed-4x5.png');

    expect(
      buildPromoPosterFilename({
        village: SAMPLE_VILLAGE,
        formatId: 'story',
        ext: 'jpg',
      })
    ).toBe('poster-kdkmp-golokan-story-9x16.jpg');

    const caption = buildPromoCaption({
      village: SAMPLE_VILLAGE,
      products: SAMPLE_PRODUCTS.slice(0, 2),
      headline: 'PROMO AKHIR PEKAN',
      subtitle: 'Berlaku 2 - 8 Desember',
      footerNote: 'Stok tersedia di koperasi.',
      catalogUrl: 'https://katalog-kdkmp-gresik.pages.dev/sidayu/golokan',
      showWhatsapp: true,
    });
    expect(caption).toContain('PROMO AKHIR PEKAN - KDKMP Desa Golokan');
    expect(caption).toContain('Beras Pandan Wangi Premium 5kg: Rp 72.000 / sak (dari Rp 80.000, Hemat 10%)');
    expect(caption).toContain('https://katalog-kdkmp-gresik.pages.dev/sidayu/golokan');
    expect(caption).toContain('WhatsApp: 0812-3456-7890');
  });

  it('computes non-overlapping product card geometry for 1-12 brochure and 1-6 cards across formats', () => {
    expect(MAX_PROMO_PRODUCTS).toBe(12);
    expect(MAX_CARD_PROMO_PRODUCTS).toBe(6);
    expect(PROMO_LAYOUT_MODES.map((m) => m.id)).toEqual(['brochure', 'cards']);
    expect(getPromoMaxProducts('brochure')).toBe(12);
    expect(getPromoMaxProducts('cards')).toBe(6);

    const bodyByFormat = {
      square: { x: 72, y: 218, w: 936, h: 606 },
      feed: { x: 44, y: 186, w: 992, h: 918 },
      story: { x: 44, y: 312, w: 992, h: 1274 },
    };

    for (const formatId of ['feed', 'square', 'story']) {
      const body = bodyByFormat[formatId];
      for (let count = 1; count <= 12; count += 1) {
        const rects = computeProductCardRects(body, count, formatId, 'brochure');
        expect(rects).toHaveLength(count);
        assertRectsNonOverlapping(rects, body);
        for (const r of rects) {
          expect(r.w).toBeGreaterThanOrEqual(290);
          expect(r.h).toBeGreaterThanOrEqual(90);
        }
      }

      for (let count = 1; count <= 6; count += 1) {
        const rects = computeProductCardRects(body, count, formatId, 'cards');
        expect(rects).toHaveLength(count);
        assertRectsNonOverlapping(rects, body);
        for (const r of rects) {
          expect(r.w).toBeGreaterThanOrEqual(290);
          expect(r.h).toBeGreaterThanOrEqual(250);
          expect(['hero', 'horizontal', 'vertical']).toContain(r.variant);
        }
      }
    }
  });

  it('caps captions and poster rendering based on selected layoutMode (12 brochure vs 6 cards)', () => {
    const palette = resolvePromoPalette();
    const twelveProducts = createManyProducts(12);

    const brochureCaption = buildPromoCaption({
      village: SAMPLE_VILLAGE,
      products: twelveProducts,
      layoutMode: 'brochure',
    });
    expect(brochureCaption).toContain('#12');

    const cardsCaption = buildPromoCaption({
      village: SAMPLE_VILLAGE,
      products: twelveProducts,
      layoutMode: 'cards',
    });
    expect(cardsCaption).toContain('#6');
    expect(cardsCaption).not.toContain('#7');

    for (const style of PROMO_STYLES) {
      for (const format of PROMO_FORMATS) {
        for (const count of [5, 6, 9, 11, 12]) {
          const canvas = createMockCanvas();
          const subset = twelveProducts.slice(0, count);
          drawPromoPosterToCanvas(canvas, {
            village: SAMPLE_VILLAGE,
            products: subset,
            formatId: format.id,
            styleId: style.id,
            layoutMode: 'brochure',
            subtitle: 'Promo Mingguan',
            productImages: subset.map(() => ({ width: 400, height: 400 })),
            palette,
          });
          const drawnTexts = canvas.ctx.fillText.mock.calls.map((c) => c[0]);
          expect(
            drawnTexts.some((t) => String(t).includes(`#${count}`))
          ).toBe(true);
        }

        for (const count of [5, 6]) {
          const canvas = createMockCanvas();
          drawPromoPosterToCanvas(canvas, {
            village: SAMPLE_VILLAGE,
            products: twelveProducts,
            formatId: format.id,
            styleId: style.id,
            layoutMode: 'cards',
            subtitle: 'Promo Kartu Besar',
            productImages: twelveProducts.slice(0, count).map(() => ({
              width: 400,
              height: 400,
            })),
            palette,
          });
          const drawnTexts = canvas.ctx.fillText.mock.calls.map((c) => c[0]);
          expect(drawnTexts.some((t) => String(t).includes('#6'))).toBe(true);
          expect(drawnTexts.some((t) => String(t).includes('#7'))).toBe(false);
        }
      }
    }

    // Verify zero vertical text collision inside tightest 1:1 Kupon Hemat cards
    for (const [mode, count] of [
      ['brochure', 12],
      ['cards', 6],
    ]) {
      const checkCanvas = createMockCanvas();
      const textDraws = [];
      const origFillText = checkCanvas.ctx.fillText;
      checkCanvas.ctx.fillText = vi.fn((text, x, y) => {
        const match = /\b(\d+)px\b/.exec(checkCanvas.ctx.font);
        const fontSize = match ? Number(match[1]) : 20;
        const baseline = checkCanvas.ctx.textBaseline;
        const top = baseline === 'middle' ? y - fontSize / 2 : y;
        const bottom = top + fontSize;
        textDraws.push({ text: String(text), x, y, top, bottom, fontSize });
        return origFillText(text, x, y);
      });

      const longProducts = Array.from({ length: count }, (_, idx) => ({
        id: `long-${idx + 1}`,
        name: `Beras Pandan Wangi Super Pulen Kemasan Keluarga #${idx + 1}`,
        price: 72000 + idx * 1000,
        original_price: 85000 + idx * 1000,
        unit: 'sak',
        category_name: 'Sembako',
        stock_status: 'ready',
      }));

      drawPromoPosterToCanvas(checkCanvas, {
        village: SAMPLE_VILLAGE,
        products: longProducts,
        formatId: 'square',
        styleId: 'price-burst',
        layoutMode: mode,
        subtitle: 'Berlaku Minggu Ini',
        productImages: longProducts.map(() => ({ width: 400, height: 400 })),
        palette,
      });

      const rects = computeProductCardRects(
        { x: 72, y: 236, w: 936, h: 652 },
        count,
        'square',
        mode
      );
      for (const rect of rects) {
        const inside = textDraws.filter(
          (d) =>
            d.x >= rect.x &&
            d.x <= rect.x + rect.w &&
            d.y >= rect.y &&
            d.y <= rect.y + rect.h
        );
        expect(inside.length).toBeGreaterThanOrEqual(2);
        for (const draw of inside) {
          expect(draw.top).toBeGreaterThanOrEqual(rect.y);
          expect(draw.bottom).toBeLessThanOrEqual(rect.y + rect.h);
        }
      }
    }
  });

  it('wraps text lines cleanly with ellipsis when maxLines is exceeded', () => {
    const { ctx } = createMockCanvas();
    ctx.font = '800 32px sans-serif';
    const lines = wrapCanvasTextLines(
      ctx,
      'Beras Pandan Wangi Super Pulen Kemasan Hemat Keluarga Besar',
      320,
      2
    );
    expect(lines.length).toBe(2);
    expect(lines[1].endsWith('…')).toBe(true);
  });

  it('renders posters for every style, format, and product count (1-4) onto canvas without gradients', () => {
    const palette = resolvePromoPalette();

    for (const style of PROMO_STYLES) {
      for (const format of PROMO_FORMATS) {
        for (const count of [1, 2, 3, 4]) {
          const canvas = createMockCanvas();
          const subset = SAMPLE_PRODUCTS.slice(0, count);

          drawPromoPosterToCanvas(canvas, {
            village: SAMPLE_VILLAGE,
            products: subset,
            formatId: format.id,
            styleId: style.id,
            headline: 'PROMO SPESIAL',
            subtitle: 'Khusus Warga Golokan',
            footerNote: 'Pesan cepat lewat Katalog Online',
            showQr: true,
            showWhatsapp: true,
            catalogUrl: 'https://katalog-kdkmp-gresik.pages.dev/sidayu/golokan',
            logoImage: { width: 800, height: 607 },
            qrImage: { width: 320, height: 320 },
            productImages: subset.map(() => ({ width: 500, height: 500 })),
            palette,
          });

          expect(canvas.width).toBe(format.width);
          expect(canvas.height).toBe(format.height);

          const drawnTexts = canvas.ctx.fillText.mock.calls.map((c) => c[0]);
          if (style.id === 'festive-gold') {
            expect(drawnTexts).toContain('PROMO');
            expect(drawnTexts).toContain('SPESIAL');
            expect(drawnTexts).toContain('KDKMP DESA GOLOKAN');
          } else {
            expect(drawnTexts).toContain('PROMO SPESIAL');
            expect(drawnTexts).toContain('KDKMP Desa Golokan');
          }
          expect(drawnTexts).toContain('DESA GOLOKAN');
          expect(drawnTexts).toContain('Jam Buka: 07.00–20.00 WIB');
          expect(drawnTexts).toContain('Katalog: katalog-kdkmp-gresik.pages.dev/sidayu/golokan');
          expect(drawnTexts).toContain('Pesan cepat lewat Katalog Online');
          expect(drawnTexts).toContain('SCAN KATALOG');
          expect(drawnTexts.some((t) => String(t).startsWith('WA:'))).toBe(false);
          expect(drawnTexts.some((t) => String(t).includes('Rp 72.000'))).toBe(true);
        }
      }
    }

    // Verify header holds centered KDKMP identity + large centered promo label + subtitle,
    // and footer holds Logo KDKMP on the left, schedule/link/note in middle, and compact QR on right
    const logoCheckCanvas = createMockCanvas();
    const fontSnapshots = [];
    const origFillText = logoCheckCanvas.ctx.fillText;
    logoCheckCanvas.ctx.fillText = vi.fn((text, x, y, ...rest) => {
      fontSnapshots.push({
        text,
        x,
        y,
        font: logoCheckCanvas.ctx.font,
        align: logoCheckCanvas.ctx.textAlign,
        baseline: logoCheckCanvas.ctx.textBaseline,
      });
      return origFillText(text, x, y, ...rest);
    });
    const qrImageMock = { width: 320, height: 320 };
    let qrSmoothing = true;
    const origDrawImg = logoCheckCanvas.ctx.drawImage;
    logoCheckCanvas.ctx.imageSmoothingEnabled = true;
    logoCheckCanvas.ctx.drawImage = vi.fn((...args) => {
      if (args[0] === qrImageMock) {
        qrSmoothing = logoCheckCanvas.ctx.imageSmoothingEnabled;
      }
      return origDrawImg(...args);
    });
    drawPromoPosterToCanvas(logoCheckCanvas, {
      village: { ...SAMPLE_VILLAGE, opening_hour: '06:30', closing_hour: '21:30' },
      products: [SAMPLE_PRODUCTS[0]],
      formatId: 'feed',
      styleId: 'red-spotlight',
      subtitle: 'Berlaku 2 - 8 Desember',
      footerNote: 'Gratis antar sekitar desa',
      logoImage: { width: 800, height: 607 },
      qrImage: qrImageMock,
      palette,
    });
    const logoDrawCall = logoCheckCanvas.ctx.drawImage.mock.calls.find(
      (call) => call.length === 9 && call[0]?.width === 800
    );
    expect(logoDrawCall).toBeTruthy();
    expect(logoDrawCall[5]).toBeLessThan(100); // Footer left X
    expect(logoDrawCall[6]).toBeGreaterThan(1180); // Footer Y
    expect(logoDrawCall[8]).toBeGreaterThan(65);
    expect(logoDrawCall[8]).toBeLessThanOrEqual(120);

    const qrDrawCall = logoCheckCanvas.ctx.drawImage.mock.calls.find(
      (call) => call[0] === qrImageMock
    );
    expect(qrDrawCall).toBeTruthy();
    expect(qrSmoothing).toBe(false);
    expect(qrDrawCall[1]).toBeGreaterThan(890); // Footer right X
    expect(qrDrawCall[2]).toBeGreaterThan(1180); // Footer Y
    expect(qrDrawCall[3]).toBeGreaterThanOrEqual(96);
    expect(qrDrawCall[3]).toBeLessThanOrEqual(104);
    expect(qrDrawCall[4]).toBeGreaterThanOrEqual(96);
    expect(qrDrawCall[4]).toBeLessThanOrEqual(104);

    const villageTextSnap = fontSnapshots.find(
      (entry) => entry.text === 'DESA GOLOKAN'
    );
    expect(villageTextSnap).toBeTruthy();
    expect(villageTextSnap.y).toBeGreaterThan(1180); // Inside footer left logo
    expect(villageTextSnap.x).toBeLessThan(200);
    const villageFontPx = Number(/\b(\d+)px\b/.exec(villageTextSnap.font)?.[1]);
    expect(villageFontPx).toBeGreaterThanOrEqual(13);

    const coopTitleSnap = fontSnapshots.find(
      (entry) => entry.text === 'KDKMP Desa Golokan'
    );
    expect(coopTitleSnap).toBeTruthy();
    expect(coopTitleSnap.y).toBeLessThan(140);
    const coopFontPx = Number(/\b(\d+)px\b/.exec(coopTitleSnap.font)?.[1]);
    expect(coopFontPx).toBeGreaterThanOrEqual(28);
    expect(fontSnapshots.some((e) => String(e.text).includes('Kec.'))).toBe(false);

    const promoBadgeSnap = fontSnapshots.find(
      (entry) => entry.text === 'PROMO SPESIAL'
    );
    expect(promoBadgeSnap).toBeTruthy();
    expect(promoBadgeSnap.y).toBeLessThan(194);
    expect(promoBadgeSnap.y).toBeGreaterThan(coopTitleSnap.y + coopFontPx * 0.8);
    expect(promoBadgeSnap.x).toBe(540);
    expect(promoBadgeSnap.align).toBe('center');
    const promoBadgePx = Number(/\b(\d+)px\b/.exec(promoBadgeSnap.font)?.[1]);
    expect(promoBadgePx).toBeGreaterThanOrEqual(48);

    const subtitleSnap = fontSnapshots.find(
      (entry) => entry.text === 'Berlaku 2 - 8 Desember'
    );
    expect(subtitleSnap).toBeTruthy();
    expect(subtitleSnap.x).toBe(540);
    expect(subtitleSnap.align).toBe('center');
    expect(subtitleSnap.y).toBeGreaterThan(promoBadgeSnap.y + promoBadgePx * 0.7);
    expect(subtitleSnap.y).toBeLessThan(194);
    const subtitlePx = Number(/\b(\d+)px\b/.exec(subtitleSnap.font)?.[1]);
    expect(subtitlePx).toBeGreaterThanOrEqual(18);

    const scheduleSnap = fontSnapshots.find(
      (entry) => entry.text === 'Jam Buka: 06.30–21.30 WIB'
    );
    expect(scheduleSnap).toBeTruthy();
    expect(scheduleSnap.y).toBeGreaterThan(1180);
    expect(scheduleSnap.x).toBeGreaterThan(180); // Shifted right after footer left logo
    const noteSnap = fontSnapshots.find(
      (entry) => entry.text === 'Gratis antar sekitar desa'
    );
    expect(noteSnap).toBeTruthy();
    expect(noteSnap.y).toBeGreaterThan(1180);

    expect(PROMO_STYLES.map((s) => s.id)).toEqual([
      'red-spotlight',
      'white-editorial',
      'price-burst',
      'red-banner',
      'festive-gold',
    ]);

    // Verify showLogo: false omits KOPDES emblem & label in footer across all styles and shifts footer text left
    for (const style of PROMO_STYLES) {
      const noLogoCanvas = createMockCanvas();
      const noLogoTextDraws = [];
      const origNoLogoFill = noLogoCanvas.ctx.fillText;
      noLogoCanvas.ctx.fillText = vi.fn((text, x, y, ...rest) => {
        noLogoTextDraws.push({ text, x, y });
        return origNoLogoFill(text, x, y, ...rest);
      });
      const logoImg = { width: 800, height: 607 };
      drawPromoPosterToCanvas(noLogoCanvas, {
        village: SAMPLE_VILLAGE,
        products: [SAMPLE_PRODUCTS[0]],
        formatId: 'feed',
        styleId: style.id,
        showLogo: false,
        logoImage: logoImg,
        qrImage: { width: 320, height: 320 },
        palette,
      });
      const logoDraw = noLogoCanvas.ctx.drawImage.mock.calls.find(
        (call) => call[0] === logoImg
      );
      expect(logoDraw).toBeUndefined();
      const noLogoTexts = noLogoTextDraws.map((c) => c.text);
      expect(noLogoTexts).not.toContain('DESA GOLOKAN');
      expect(noLogoTexts).toContain(
        style.id === 'festive-gold'
          ? 'KDKMP DESA GOLOKAN'
          : 'KDKMP Desa Golokan'
      );
      const noLogoSchedule = noLogoTextDraws.find(
        (c) => c.text === 'Jam Buka: 07.00–20.00 WIB'
      );
      expect(noLogoSchedule.x).toBeLessThan(100);
    }

    // Ensure product image stage fills directly preceding drawImage(product) use white (palette.surface)
    for (const subset of [[SAMPLE_PRODUCTS[0]], SAMPLE_PRODUCTS.slice(0, 2)]) {
      const checkCanvas = createMockCanvas();
      const events = [];
      checkCanvas.ctx.fill = vi.fn(() => {
        events.push({ op: 'fill', style: checkCanvas.ctx.fillStyle });
      });
      checkCanvas.ctx.drawImage = vi.fn((img) => {
        events.push({ op: 'drawImage', img });
      });

      const fakeImgs = subset.map((p) => ({
        width: 400,
        height: 400,
        id: p.id,
      }));
      drawPromoPosterToCanvas(checkCanvas, {
        village: SAMPLE_VILLAGE,
        products: subset,
        formatId: 'feed',
        styleId: 'price-burst',
        productImages: fakeImgs,
        palette,
      });

      for (const fakeImg of fakeImgs) {
        const drawIdx = events.findIndex(
          (ev) => ev.op === 'drawImage' && ev.img === fakeImg
        );
        expect(drawIdx).toBeGreaterThan(0);
        const prevFill = events
          .slice(0, drawIdx)
          .reverse()
          .find((ev) => ev.op === 'fill');
        expect(prevFill?.style).toBe(palette.surface);
      }
    }
  });

  it('loads data URLs cleanly and flags CORS failure safely without throwing', async () => {
    const emptyResult = await loadCanvasProductImage('');
    expect(emptyResult).toEqual({ image: null, objectUrl: '', corsError: false });

    const originalImage = globalThis.Image;
    globalThis.Image = class MockImage {
      set src(val) {
        this._src = val;
        if (val.startsWith('data:') || val.startsWith('blob:')) {
          setTimeout(() => this.onload?.(), 0);
        } else {
          setTimeout(() => this.onerror?.(new Error('CORS')), 0);
        }
      }
      get src() {
        return this._src;
      }
    };

    try {
      const okInline = await loadCanvasProductImage('data:image/png;base64,ABC');
      expect(okInline.corsError).toBe(false);
      expect(okInline.image).toBeTruthy();

      vi.spyOn(globalThis, 'fetch').mockRejectedValueOnce(new Error('TypeError: Failed to fetch'));
      const blocked = await loadCanvasProductImage('https://blocked.example.com/photo.webp');
      expect(blocked.corsError).toBe(true);
      expect(blocked.image).toBeNull();
    } finally {
      globalThis.Image = originalImage;
    }
  });

  it('prunes stale image cache entries and downscales large local photos safely', async () => {
    const revokeSpy = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
    const createSpy = vi
      .spyOn(URL, 'createObjectURL')
      .mockImplementation((blob) => `blob:mock/${blob?.size || 0}`);

    const cache = new Map([
      ['logo:/logo-kdkmp.jpg', { image: {}, objectUrl: '' }],
      ['override:p1:old', { image: {}, objectUrl: 'blob:override-old' }],
      ['prod:unused-1', { image: {}, objectUrl: 'blob:unused-1' }],
      ['prod:active-1', { image: {}, objectUrl: 'blob:active-1' }],
    ]);

    prunePosterImageCache(
      cache,
      ['logo:/logo-kdkmp.jpg', 'prod:active-1'],
      2
    );

    expect(cache.has('override:p1:old')).toBe(false);
    expect(cache.has('prod:unused-1')).toBe(false);
    expect(cache.has('logo:/logo-kdkmp.jpg')).toBe(true);
    expect(cache.has('prod:active-1')).toBe(true);
    expect(revokeSpy).toHaveBeenCalledWith('blob:override-old');
    expect(revokeSpy).toHaveBeenCalledWith('blob:unused-1');

    // Downscaling path in browser-like environment
    const origDocument = globalThis.document;
    const origCreateBitmap = globalThis.createImageBitmap;
    const closedMock = vi.fn();
    const resizedCanvas = createMockCanvas();
    resizedCanvas.toBlob = vi.fn((cb) => cb(new Blob(['webp'], { type: 'image/webp' })));

    globalThis.createImageBitmap = vi.fn(async () => ({
      width: 4000,
      height: 3000,
      close: closedMock,
    }));
    globalThis.document = {
      createElement: vi.fn(() => resizedCanvas),
    };

    try {
      const url = await downscaleLocalPhotoForPoster(
        new Blob(['big-photo'], { type: 'image/jpeg' }),
        { maxSide: 800 }
      );
      expect(url).toMatch(/^blob:mock\//);
      expect(resizedCanvas.ctx.drawImage).toHaveBeenCalledWith(
        expect.anything(),
        0,
        0,
        800,
        600
      );
      // Temp canvas backing buffer must be released immediately after blob export
      expect(resizedCanvas.width).toBe(0);
      expect(resizedCanvas.height).toBe(0);
      expect(closedMock).toHaveBeenCalledTimes(1);
      expect(createSpy).toHaveBeenCalledTimes(1);
    } finally {
      globalThis.document = origDocument;
      globalThis.createImageBitmap = origCreateBitmap;
    }
  });

  it('displays purchase limit requirements across hero, grid, brochure cards and caption without text collision', () => {
    const palette = resolvePromoPalette();

    const limitedLpg = {
      id: 'p-lpg',
      name: 'Gas Elpiji Subsidi Tabung Melon 3kg',
      price: 18000,
      original_price: 20000,
      unit: 'tabung',
      category_name: 'Energi',
      stock_status: 'ready',
      is_featured: true,
      purchase_limit_enabled: true,
      purchase_limit_identity: 'kk',
      purchase_limit_max_qty: 1,
      purchase_limit_period: 'weekly',
    };
    const limitedSphp = {
      id: 'p-sphp',
      name: 'Beras SPHP Bulog Stabilisasi Harga 5kg',
      price: 57500,
      original_price: null,
      unit: 'karung',
      category_name: 'Sembako',
      stock_status: 'ready',
      is_featured: false,
      purchase_limit_enabled: true,
      purchase_limit_identity: 'ktp',
      purchase_limit_max_qty: 2,
      purchase_limit_period: 'daily',
    };

    expect(resolvePromoProductInfo(limitedLpg).purchaseLimitLabel).toBe(
      'Maks. 1 / KK / 7 hari'
    );
    expect(resolvePromoProductInfo(limitedSphp).purchaseLimitLabel).toBe(
      'Maks. 2 / KTP / hari'
    );
    expect(resolvePromoProductInfo(SAMPLE_PRODUCTS[2]).purchaseLimitLabel).toBe(
      ''
    );

    const caption = buildPromoCaption({
      village: SAMPLE_VILLAGE,
      products: [limitedLpg, limitedSphp, SAMPLE_PRODUCTS[2]],
      headline: 'INFO SUBSIDI',
    });
    expect(caption).toContain(
      '- Gas Elpiji Subsidi Tabung Melon 3kg: Rp 18.000 / tabung (dari Rp 20.000, Hemat 10%) · Syarat: Maks. 1 / KK / 7 hari'
    );
    expect(caption).toContain(
      '- Beras SPHP Bulog Stabilisasi Harga 5kg: Rp 57.500 / karung · Syarat: Maks. 2 / KTP / hari'
    );
    expect(caption).toContain(
      '- Gula Pasir Kristal Putih 1kg: Rp 16.500 / kg\n'
    );

    // 1. Hero (with & without discount) across all styles and formats
    for (const style of PROMO_STYLES) {
      for (const format of PROMO_FORMATS) {
        for (const heroProd of [limitedLpg, limitedSphp]) {
          const canvas = createMockCanvas();
          const expectedLabel =
            heroProd.id === 'p-lpg'
              ? 'Maks. 1 / KK / 7 hari'
              : 'Maks. 2 / KTP / hari';
          drawPromoPosterToCanvas(canvas, {
            village: SAMPLE_VILLAGE,
            products: [heroProd],
            formatId: format.id,
            styleId: style.id,
            subtitle: 'Khusus Warga',
            palette,
          });
          const texts = canvas.ctx.fillText.mock.calls.map((c) => c[0]);
          expect(texts).toContain(expectedLabel);
        }
      }
    }

    // 2. Collision & bounds checks on tightest 1:1 Kupon Hemat layouts (1 hero, 5 cards, 6 cards, 8 brochure, 12 brochure)
    const testConfigs = [
      { mode: 'cards', count: 1 },
      { mode: 'cards', count: 5 },
      { mode: 'cards', count: 6 },
      { mode: 'brochure', count: 8 },
      { mode: 'brochure', count: 12 },
    ];
    const bodySquareCoupon = { x: 72, y: 236, w: 936, h: 652 };

    for (const { mode, count } of testConfigs) {
      const checkCanvas = createMockCanvas();
      const textDraws = [];
      const origFillText = checkCanvas.ctx.fillText;
      checkCanvas.ctx.fillText = vi.fn((text, x, y) => {
        const match = /\b(\d+)px\b/.exec(checkCanvas.ctx.font);
        const fontSize = match ? Number(match[1]) : 20;
        const baseline = checkCanvas.ctx.textBaseline;
        const top =
          baseline === 'middle'
            ? y - fontSize / 2
            : baseline === 'bottom'
              ? y - fontSize
              : y;
        const bottom = top + fontSize;
        textDraws.push({ text: String(text), x, y, top, bottom, fontSize });
        return origFillText(text, x, y);
      });

      const items = Array.from({ length: count }, (_, idx) => ({
        ...(idx % 2 === 0 ? limitedLpg : limitedSphp),
        id: `lim-${idx + 1}`,
        name: `${idx % 2 === 0 ? limitedLpg.name : limitedSphp.name} #${idx + 1}`,
        original_price: idx % 2 === 0 ? 22000 : 65000,
      }));

      drawPromoPosterToCanvas(checkCanvas, {
        village: SAMPLE_VILLAGE,
        products: items,
        formatId: 'square',
        styleId: 'price-burst',
        layoutMode: mode,
        subtitle: 'Berlaku Minggu Ini',
        productImages: items.map(() => ({ width: 400, height: 400 })),
        palette,
      });

      const rects = computeProductCardRects(
        bodySquareCoupon,
        count,
        'square',
        mode
      );
      for (let i = 0; i < rects.length; i += 1) {
        const rect = rects[i];
        const expectedLabel =
          i % 2 === 0 ? 'Maks. 1 / KK / 7 hari' : 'Maks. 2 / KTP / hari';
        const inside = textDraws.filter(
          (d) =>
            d.x >= rect.x &&
            d.x <= rect.x + rect.w &&
            d.y >= rect.y &&
            d.y <= rect.y + rect.h
        );
        expect(inside.some((d) => d.text === expectedLabel)).toBe(true);
        for (const draw of inside) {
          expect(draw.top).toBeGreaterThanOrEqual(rect.y);
          expect(draw.bottom).toBeLessThanOrEqual(rect.y + rect.h);
        }

        // Verify limit pill text does not vertically collide with adjacent rows in the same column
        const limitDraw = inside.find((d) => d.text === expectedLabel);
        expect(limitDraw).toBeTruthy();
        for (const other of inside) {
          if (other === limitDraw) continue;
          const sameRow = Math.abs((other.top + other.bottom) / 2 - (limitDraw.top + limitDraw.bottom) / 2) < 6;
          if (!sameRow) {
            const overlapsVertically =
              limitDraw.top < other.bottom - 0.5 &&
              limitDraw.bottom > other.top + 0.5;
            expect(overlapsVertically).toBe(false);
          }
        }
      }
    }
  });

  it('keeps brochure product title, limit badge, and price cohesively grouped without large vertical gaps across 5-12 items', () => {
    const palette = resolvePromoPalette();
    const redBodyByFormat = {
      feed: { x: 44, y: 194, w: 992, h: 984 },
      square: { x: 44, y: 178, w: 992, h: 740 },
      story: { x: 44, y: 270, w: 992, h: 1424 },
    };

    const brochureItems = Array.from({ length: 12 }, (_, idx) => ({
      id: `b-${idx + 1}`,
      name:
        idx === 0
          ? 'LPG 3 KG'
          : idx % 3 === 0
            ? `Beras SPHP ${idx + 1} KG`
            : `CLEO AIR MINERAL KEMASAN ${idx + 1} LT`,
      price: 1000 + idx * 5000,
      original_price: idx % 4 === 3 ? 25000 + idx * 5000 : null,
      unit: 'pcs',
      category_name: idx === 0 ? 'Gas LPG & Air Galon' : 'Minuman & Kopi',
      stock_status: 'ready',
      purchase_limit_enabled: idx === 0 || idx === 4,
      purchase_limit_identity: idx === 0 ? 'kk' : 'ktp',
      purchase_limit_max_qty: idx === 0 ? 1 : 5,
      purchase_limit_period: idx === 0 ? 'weekly' : 'daily',
    }));

    for (const formatId of ['feed', 'square', 'story']) {
      for (const count of [5, 6, 7, 8, 9, 10, 11, 12]) {
        const checkCanvas = createMockCanvas();
        const textDraws = [];
        const origFillText = checkCanvas.ctx.fillText;
        checkCanvas.ctx.fillText = vi.fn((text, x, y) => {
          const match = /\b(\d+)px\b/.exec(checkCanvas.ctx.font);
          const fontSize = match ? Number(match[1]) : 20;
          const baseline = checkCanvas.ctx.textBaseline;
          const top =
            baseline === 'middle'
              ? y - fontSize / 2
              : baseline === 'bottom'
                ? y - fontSize
                : y;
          const bottom = top + fontSize;
          textDraws.push({ text: String(text), x, y, top, bottom, fontSize });
          return origFillText(text, x, y);
        });

        const subset = brochureItems.slice(0, count);
        drawPromoPosterToCanvas(checkCanvas, {
          village: SAMPLE_VILLAGE,
          products: subset,
          formatId,
          styleId: 'red-spotlight',
          layoutMode: 'brochure',
          productImages: subset.map(() => ({ width: 400, height: 400 })),
          palette,
        });

        const rects = computeProductCardRects(
          redBodyByFormat[formatId],
          count,
          formatId,
          'brochure'
        );

        for (let i = 0; i < rects.length; i += 1) {
          const rect = rects[i];
          const item = resolvePromoProductInfo(subset[i]);
          const priceStr = formatRupiah(item.price);
          const inside = textDraws.filter(
            (d) =>
              d.x >= rect.x &&
              d.x <= rect.x + rect.w &&
              d.y >= rect.y &&
              d.y <= rect.y + rect.h
          );

          const priceDraw = inside.find((d) => d.text === priceStr);
          expect(priceDraw).toBeTruthy();

          const abovePrice = inside.filter((d) => d.bottom <= priceDraw.top + 1);
          expect(abovePrice.length).toBeGreaterThanOrEqual(1);
          const lowestAboveBottom = Math.max(...abovePrice.map((d) => d.bottom));
          const verticalGap = priceDraw.top - lowestAboveBottom;

          expect(verticalGap).toBeGreaterThanOrEqual(0);
          expect(verticalGap).toBeLessThanOrEqual(24);

          for (const draw of inside) {
            expect(draw.top).toBeGreaterThanOrEqual(rect.y);
            expect(draw.bottom).toBeLessThanOrEqual(rect.y + rect.h);
          }
        }
      }
    }
  });

  it('positions Story 9:16 safe-zone header (enlarged KDKMP + promo & period) and footer left logo across styles', () => {
    const palette = resolvePromoPalette();
    const logoMock = { width: 800, height: 607 };
    for (const style of PROMO_STYLES) {
      const canvas = createMockCanvas();
      let coopY = null;
      let headlineY = null;
      let headlineX = null;
      let headlineAlign = '';
      let headlineSize = 0;
      let subtitleY = null;
      let subtitleX = null;
      const origFillText = canvas.ctx.fillText;
      const expectedCoop =
        style.id === 'festive-gold'
          ? 'KDKMP DESA GOLOKAN'
          : 'KDKMP Desa Golokan';
      const expectedHeadline =
        style.id === 'festive-gold' ? 'PROMO' : 'PROMO SPESIAL';
      canvas.ctx.fillText = vi.fn((text, x, y, ...rest) => {
        if (text === expectedCoop && coopY === null) {
          coopY = y;
        }
        if (
          text === expectedHeadline &&
          (style.id !== 'festive-gold' ||
            canvas.ctx.fillStyle === palette.surface) &&
          headlineY === null
        ) {
          headlineY = y;
          headlineX = x;
          headlineAlign = canvas.ctx.textAlign;
          headlineSize = Number(/\b(\d+)px\b/.exec(canvas.ctx.font)?.[1]) || 0;
        }
        if (text === 'Berlaku 2 - 8 Desember' && subtitleY === null) {
          subtitleY = y;
          subtitleX = x;
        }
        return origFillText(text, x, y, ...rest);
      });

      drawPromoPosterToCanvas(canvas, {
        village: SAMPLE_VILLAGE,
        products: SAMPLE_PRODUCTS.slice(0, 4),
        formatId: 'story',
        styleId: style.id,
        headline: 'PROMO SPESIAL',
        subtitle: 'Berlaku 2 - 8 Desember',
        logoImage: logoMock,
        productImages: SAMPLE_PRODUCTS.slice(0, 4).map(() => ({
          width: 400,
          height: 400,
        })),
        palette,
      });

      expect(coopY).not.toBeNull();
      expect(headlineY).not.toBeNull();
      expect(subtitleY).not.toBeNull();
      expect(headlineX).toBe(540);
      expect(headlineAlign).toBe('center');
      expect(subtitleX).toBe(540);
      expect(headlineSize).toBeGreaterThanOrEqual(48);
      expect(coopY).toBeGreaterThanOrEqual(80);
      expect(coopY).toBeLessThanOrEqual(155);
      expect(headlineY).toBeGreaterThan(coopY + 24);
      if (style.id === 'festive-gold') {
        expect(headlineY).toBeLessThanOrEqual(240);
        expect(subtitleY).toBeGreaterThan(headlineY + 100);
        expect(subtitleY).toBeLessThan(430);
      } else {
        expect(headlineY).toBeLessThanOrEqual(210);
        expect(subtitleY).toBeGreaterThan(headlineY + 42);
        expect(subtitleY).toBeLessThan(292);
      }

      const logoDrawCall = canvas.ctx.drawImage.mock.calls.find(
        (call) => call.length === 9 && call[0] === logoMock
      );
      expect(logoDrawCall).toBeTruthy();
      expect(logoDrawCall[5]).toBeLessThan(100);
      expect(logoDrawCall[6]).toBeGreaterThan(1700);
      expect(logoDrawCall[6] + logoDrawCall[8]).toBeLessThanOrEqual(1868);
    }

    // Long cooperative name + 28-char promo headline + subtitle stays cleanly inside tightest 1:1 white-editorial header
    const longCanvas = createMockCanvas();
    const headerDraws = [];
    const origLongFill = longCanvas.ctx.fillText;
    longCanvas.ctx.fillText = vi.fn((text, x, y, ...rest) => {
      const sizeMatch = /\b(\d+)px\b/.exec(longCanvas.ctx.font);
      const fontSize = sizeMatch ? Number(sizeMatch[1]) : 20;
      const baseline = longCanvas.ctx.textBaseline;
      const top = baseline === 'middle' ? y - fontSize / 2 : y;
      headerDraws.push({ text, x, y, top, bottom: top + fontSize, fontSize });
      return origLongFill(text, x, y, ...rest);
    });
    drawPromoPosterToCanvas(longCanvas, {
      village: {
        ...SAMPLE_VILLAGE,
        name: 'Ambeng-ambeng Watangrejo',
        business_name: 'KDKMP Desa Ambeng-ambeng Watangrejo',
        subdistrict_name: 'Duduksampeyan',
      },
      products: [SAMPLE_PRODUCTS[0]],
      formatId: 'square',
      styleId: 'white-editorial',
      headline: 'DISKON BESAR AKHIR BULAN INI',
      subtitle: 'Berlaku s.d. 31 Desember · Hal. 12/12',
      palette,
    });
    const inHeader = headerDraws.filter((d) => d.y < 168);
    expect(inHeader.length).toBeGreaterThanOrEqual(3);
    for (const d of inHeader) {
      expect(d.top).toBeGreaterThanOrEqual(20);
      expect(d.bottom).toBeLessThanOrEqual(168);
    }
  });

  it('draws product images and details without borderlines or divider lines across hero, grid, and brochure cards', () => {
    const palette = resolvePromoPalette();
    const cleanProducts = Array.from({ length: 6 }, (_, idx) => ({
      id: `clean-${idx + 1}`,
      name: `Produk Bersih ${idx + 1}`,
      price: 15000 + idx * 1000,
      original_price: null,
      unit: 'pcs',
      category_name: 'Sembako',
      stock_status: 'ready',
    }));

    for (const count of [1, 3, 6]) {
      const canvas = createMockCanvas();
      const borderStrokes = [];
      canvas.ctx.stroke = vi.fn(() => {
        if (canvas.ctx.strokeStyle === palette.border) {
          borderStrokes.push(canvas.ctx.lineWidth);
        }
      });

      const subset = cleanProducts.slice(0, count);
      drawPromoPosterToCanvas(canvas, {
        village: SAMPLE_VILLAGE,
        products: subset,
        formatId: 'feed',
        styleId: 'red-spotlight',
        layoutMode: 'brochure',
        showLogo: false,
        showQr: false,
        productImages: subset.map(() => ({ width: 400, height: 400 })),
        palette,
      });

      expect(borderStrokes).toEqual([]);
    }
  });

  it('paginates all products into balanced catalog posters and generates full catalog captions & page filenames', () => {
    expect(POSTER_MODES.map((m) => m.id)).toEqual(['promo', 'catalog']);
    expect(CATALOG_MAX_PRODUCTS_PER_PAGE).toEqual({
      square: 10,
      feed: 12,
      story: 18,
    });
    expect(getCatalogMaxProductsPerPage('square')).toBe(10);
    expect(getCatalogMaxProductsPerPage('feed')).toBe(12);
    expect(getCatalogMaxProductsPerPage('story')).toBe(18);

    expect(paginateCatalogProducts([], 'feed')).toEqual([]);

    const products13 = createManyProducts(13);
    const pages13Feed = paginateCatalogProducts(products13, 'feed');
    expect(pages13Feed.map((p) => p.length)).toEqual([7, 6]);

    const products25 = createManyProducts(25);
    expect(paginateCatalogProducts(products25, 'feed').map((p) => p.length)).toEqual([9, 8, 8]);
    expect(paginateCatalogProducts(products25, 'square').map((p) => p.length)).toEqual([9, 8, 8]);
    expect(paginateCatalogProducts(products25, 'story').map((p) => p.length)).toEqual([13, 12]);

    const products18 = createManyProducts(18);
    expect(paginateCatalogProducts(products18, 'story').map((p) => p.length)).toEqual([18]);

    expect(
      buildPromoPosterFilename({
        village: SAMPLE_VILLAGE,
        formatId: 'feed',
        ext: 'png',
        posterMode: 'catalog',
        pageNumber: 1,
        totalPages: 1,
      })
    ).toBe('katalog-kdkmp-golokan-feed-4x5.png');

    expect(
      buildPromoPosterFilename({
        village: SAMPLE_VILLAGE,
        formatId: 'story',
        ext: 'jpg',
        posterMode: 'catalog',
        pageNumber: 2,
        totalPages: 3,
      })
    ).toBe('katalog-kdkmp-golokan-story-9x16-hal-2.jpg');

    const withHabis = [
      ...products25.slice(0, 24),
      { ...products25[24], stock_status: 'habis' },
    ];
    const catalogCaption = buildPromoCaption({
      village: SAMPLE_VILLAGE,
      products: withHabis,
      posterMode: 'catalog',
      headline: '',
      catalogUrl: 'https://katalog-kdkmp-gresik.pages.dev/sidayu/golokan',
    });
    expect(catalogCaption).toContain('KATALOG PRODUK - KDKMP Desa Golokan');
    expect(catalogCaption).toContain('#1');
    expect(catalogCaption).toContain('#25');
    expect(catalogCaption).toContain('Stok Habis');
  });

  it('computes non-overlapping adaptive catalog grids across 1-10 (square), 1-12 (feed), and 1-18 (story)', () => {
    const bodyByFormat = {
      square: { x: 72, y: 236, w: 936, h: 652 },
      feed: { x: 72, y: 254, w: 936, h: 894 },
      story: { x: 72, y: 314, w: 936, h: 1364 },
    };

    for (const formatId of ['square', 'feed', 'story']) {
      const body = bodyByFormat[formatId];
      const maxCap = getCatalogMaxProductsPerPage(formatId);
      for (let count = 1; count <= maxCap; count += 1) {
        const rects = computeCatalogCardRects(body, count, formatId);
        expect(rects).toHaveLength(count);
        assertRectsNonOverlapping(rects, body);
        for (const r of rects) {
          expect(r.w).toBeGreaterThanOrEqual(300);
          expect(r.h).toBeGreaterThanOrEqual(120);
        }
      }
    }
  });

  it('renders multi-page catalog posters and keeps photo-to-text & name-to-price gaps tight without collisions', () => {
    const palette = resolvePromoPalette();

    // Multi-page header indicator across all 4 styles and 3 formats
    for (const style of PROMO_STYLES) {
      for (const format of PROMO_FORMATS) {
        const canvas = createMockCanvas();
        const subset = createManyProducts(8);
        drawPromoPosterToCanvas(canvas, {
          village: SAMPLE_VILLAGE,
          products: subset,
          formatId: format.id,
          styleId: style.id,
          posterMode: 'catalog',
          pageNumber: 2,
          totalPages: 3,
          headline: 'KATALOG PRODUK',
          subtitle: 'Edisi Desember',
          productImages: subset.map(() => ({ width: 500, height: 500 })),
          palette,
        });
        const drawnTexts = canvas.ctx.fillText.mock.calls.map((c) => c[0]);
        expect(drawnTexts).toContain('KATALOG PRODUK');
        expect(drawnTexts).toContain('Edisi Desember · Hal. 2/3');
        expect(drawnTexts).toContain(
          style.id === 'festive-gold'
            ? 'KDKMP DESA GOLOKAN'
            : 'KDKMP Desa Golokan'
        );
      }
    }

    // Regression check for excessive gaps inside hero, vertical, and horizontal cards
    // (short 1-line names + wide 16:9 photos as well as long 2-line names + purchase limits)
    const testCases = [
      { formatId: 'story', count: 1, img: { width: 800, height: 450 } },
      { formatId: 'feed', count: 2, img: { width: 800, height: 450 } },
      { formatId: 'square', count: 3, img: { width: 800, height: 450 } },
      { formatId: 'feed', count: 4, img: { width: 800, height: 450 } },
      { formatId: 'feed', count: 6, img: { width: 500, height: 500 } },
      { formatId: 'feed', count: 9, img: { width: 800, height: 450 } },
      { formatId: 'feed', count: 12, img: { width: 500, height: 500 } },
      { formatId: 'story', count: 15, img: { width: 500, height: 500 } },
      { formatId: 'story', count: 18, img: { width: 500, height: 500 } },
      { formatId: 'square', count: 10, img: { width: 500, height: 500 } },
    ];

    const bodyByFormat = {
      square: { x: 72, y: 236, w: 936, h: 652 },
      feed: { x: 72, y: 254, w: 936, h: 894 },
      story: { x: 72, y: 314, w: 936, h: 1364 },
    };

    for (const { formatId, count, img } of testCases) {
      const checkCanvas = createMockCanvas();
      const textDraws = [];
      const imgDraws = [];
      const origFillText = checkCanvas.ctx.fillText;
      checkCanvas.ctx.fillText = vi.fn((text, x, y) => {
        const match = /\b(\d+)px\b/.exec(checkCanvas.ctx.font);
        const fontSize = match ? Number(match[1]) : 20;
        const baseline = checkCanvas.ctx.textBaseline;
        const top =
          baseline === 'middle'
            ? y - fontSize / 2
            : baseline === 'bottom'
              ? y - fontSize
              : y;
        const bottom = top + fontSize;
        textDraws.push({ text: String(text), x, y, top, bottom, fontSize });
        return origFillText(text, x, y);
      });
      checkCanvas.ctx.drawImage = vi.fn((imageArg, dx, dy, dw, dh) => {
        if (imageArg === img) {
          imgDraws.push({ dx, dy, dw, dh });
        }
      });

      const items = Array.from({ length: count }, (_, idx) => ({
        id: `gap-${idx + 1}`,
        name:
          idx % 2 === 0
            ? `Gula ${idx + 1}`
            : `Beras Pandan Wangi Premium Kemasan Hemat #${idx + 1}`,
        price: 15000 + idx * 3000,
        original_price: idx % 3 === 0 ? 22000 + idx * 3000 : null,
        unit: 'kg',
        category_name: 'Sembako',
        stock_status: idx === count - 1 ? 'habis' : 'ready',
        purchase_limit_enabled: idx % 4 === 1,
        purchase_limit_identity: 'kk',
        purchase_limit_max_qty: 1,
        purchase_limit_period: 'weekly',
      }));

      drawPromoPosterToCanvas(checkCanvas, {
        village: SAMPLE_VILLAGE,
        products: items,
        formatId,
        styleId: 'price-burst',
        posterMode: 'catalog',
        showLogo: false,
        showQr: false,
        productImages: items.map(() => img),
        palette,
      });

      const rects = computeCatalogCardRects(
        bodyByFormat[formatId],
        count,
        formatId
      );
      expect(imgDraws).toHaveLength(count);

      for (let i = 0; i < rects.length; i += 1) {
        const rect = rects[i];
        const photo = imgDraws[i];
        const priceStr = formatRupiah(items[i].price);
        const inside = textDraws.filter(
          (d) =>
            d.x >= rect.x &&
            d.x <= rect.x + rect.w &&
            d.y >= rect.y &&
            d.y <= rect.y + rect.h
        );

        const priceDraw = inside.find((d) => d.text === priceStr);
        expect(priceDraw).toBeTruthy();

        for (const draw of inside) {
          expect(draw.top).toBeGreaterThanOrEqual(rect.y);
          expect(draw.bottom).toBeLessThanOrEqual(rect.y + rect.h);
        }

        // 1. Name / limit / original price must sit tightly above price (no giant gap)
        const abovePrice = inside.filter((d) => d.bottom <= priceDraw.top + 1);
        expect(abovePrice.length).toBeGreaterThanOrEqual(1);
        const lowestAboveBottom = Math.max(...abovePrice.map((d) => d.bottom));
        const nameToPriceGap = priceDraw.top - lowestAboveBottom;
        const maxNameToPriceGap = rect.variant === 'hero' ? 32 : 24;
        expect(nameToPriceGap).toBeGreaterThanOrEqual(0);
        expect(nameToPriceGap).toBeLessThanOrEqual(maxNameToPriceGap);

        // 2. Photo must sit tightly next to or above the text stack
        if (rect.variant === 'vertical' || rect.variant === 'hero') {
          const textBelowPhoto = inside.filter(
            (d) => d.top >= photo.dy + photo.dh - 2
          );
          expect(textBelowPhoto.length).toBeGreaterThanOrEqual(2);
          const firstTextTop = Math.min(...textBelowPhoto.map((d) => d.top));
          const photoToTextGap = firstTextTop - (photo.dy + photo.dh);
          expect(photoToTextGap).toBeGreaterThanOrEqual(0);
          expect(photoToTextGap).toBeLessThanOrEqual(38);
        } else {
          const textRightOfPhoto = inside.filter(
            (d) => d.x >= photo.dx + photo.dw - 2
          );
          expect(textRightOfPhoto.length).toBeGreaterThanOrEqual(2);
          const firstTextX = Math.min(...textRightOfPhoto.map((d) => d.x));
          const photoToTextGapX = firstTextX - (photo.dx + photo.dw);
          expect(photoToTextGapX).toBeGreaterThanOrEqual(0);
          expect(photoToTextGapX).toBeLessThanOrEqual(90);
        }
      }
    }
  });

  it('renders out-of-stock product photos in grayscale with centered HABIS watermark and muted accents across all card layouts', () => {
    const palette = resolvePromoPalette();

    const runSpyRender = ({
      products,
      formatId,
      layoutMode,
      productImages,
    }) => {
      const canvas = createMockCanvas();
      const origDrawImage = canvas.ctx.drawImage;
      const origFillText = canvas.ctx.fillText;
      const origArc = canvas.ctx.arc;
      const origFill = canvas.ctx.fill;
      const drawnImages = [];
      const drawnTexts = [];
      const arcFills = [];
      let pendingArc = false;

      canvas.ctx.drawImage = (...args) => {
        drawnImages.push({
          image: args[0],
          x: args[1],
          y: args[2],
          w: args[3],
          h: args[4],
          filter: canvas.ctx.filter,
          globalAlpha: canvas.ctx.globalAlpha,
        });
        return origDrawImage(...args);
      };
      canvas.ctx.fillText = (...args) => {
        drawnTexts.push({
          text: String(args[0]),
          x: args[1],
          y: args[2],
          fillStyle: canvas.ctx.fillStyle,
          globalAlpha: canvas.ctx.globalAlpha,
        });
        return origFillText(...args);
      };
      canvas.ctx.arc = (...args) => {
        pendingArc = true;
        return origArc(...args);
      };
      canvas.ctx.fill = (...args) => {
        if (pendingArc) {
          arcFills.push(canvas.ctx.fillStyle);
          pendingArc = false;
        }
        return origFill(...args);
      };

      drawPromoPosterToCanvas(canvas, {
        village: SAMPLE_VILLAGE,
        products,
        formatId,
        styleId: 'clean-white',
        layoutMode,
        subtitle: 'Cek Stok Habis',
        productImages,
        palette,
      });

      return { canvas, drawnImages, drawnTexts, arcFills };
    };

    // 1. Hero (1 item, 'habis' + discount + is_featured + image)
    const heroImg = { width: 400, height: 400, id: 'hero-habis' };
    const heroRes = runSpyRender({
      products: [
        {
          ...createManyProducts(1)[0],
          name: 'Beras Hero Habis',
          price: 55000,
          original_price: 70000,
          stock_status: 'habis',
          is_featured: true,
        },
      ],
      formatId: 'square',
      layoutMode: 'cards',
      productImages: [heroImg],
    });
    const heroPhotoDraw = heroRes.drawnImages.find((d) => d.image === heroImg);
    expect(heroPhotoDraw).toBeDefined();
    expect(heroPhotoDraw.filter).toBe('grayscale(100%)');
    expect(heroPhotoDraw.globalAlpha).toBeCloseTo(0.7, 2);
    expect(heroRes.canvas.ctx.filter).toBe('none');
    expect(heroRes.canvas.ctx.globalAlpha).toBe(1);
    const heroHabisStamps = heroRes.drawnTexts.filter(
      (t) => t.text === 'HABIS' && t.fillStyle === palette.surface
    );
    expect(heroHabisStamps).toHaveLength(1);
    expect(heroHabisStamps[0].x).toBeGreaterThanOrEqual(heroPhotoDraw.x);
    expect(heroHabisStamps[0].x).toBeLessThanOrEqual(heroPhotoDraw.x + heroPhotoDraw.w);
    expect(heroHabisStamps[0].y).toBeGreaterThanOrEqual(heroPhotoDraw.y);
    expect(heroHabisStamps[0].y).toBeLessThanOrEqual(heroPhotoDraw.y + heroPhotoDraw.h);
    expect(heroRes.drawnTexts.some((t) => t.text === 'UNGGULAN')).toBe(false);
    expect(heroRes.arcFills).toContain(palette.text3);
    expect(heroRes.arcFills).not.toContain(palette.primary);

    // 1b. Hero without photo still draws HABIS watermark
    const heroNoImgRes = runSpyRender({
      products: [
        {
          ...createManyProducts(1)[0],
          name: 'Minyak Hero Kosong',
          stock_status: 'habis',
        },
      ],
      formatId: 'square',
      layoutMode: 'cards',
      productImages: [null],
    });
    expect(
      heroNoImgRes.drawnTexts.some(
        (t) => t.text === 'HABIS' && t.fillStyle === palette.surface
      )
    ).toBe(true);

    // 2. Grid Horizontal (2 items on story: index 0 'habis', index 1 'ready')
    const horizHabisImg = { width: 400, height: 400, id: 'horiz-habis' };
    const horizReadyImg = { width: 400, height: 400, id: 'horiz-ready' };
    const horizRes = runSpyRender({
      products: [
        {
          ...createManyProducts(2)[0],
          price: 25000,
          original_price: 30000,
          stock_status: 'habis',
        },
        {
          ...createManyProducts(2)[1],
          price: 40000,
          original_price: 48000,
          stock_status: 'ready',
        },
      ],
      formatId: 'story',
      layoutMode: 'cards',
      productImages: [horizHabisImg, horizReadyImg],
    });
    const horizHabisDraw = horizRes.drawnImages.find((d) => d.image === horizHabisImg);
    const horizReadyDraw = horizRes.drawnImages.find((d) => d.image === horizReadyImg);
    expect(horizHabisDraw.filter).toBe('grayscale(100%)');
    expect(horizHabisDraw.globalAlpha).toBeCloseTo(0.7, 2);
    expect(horizReadyDraw.filter).not.toBe('grayscale(100%)');
    expect(horizReadyDraw.globalAlpha).toBe(1);
    const horizWatermark = horizRes.drawnTexts.find(
      (t) => t.text === 'HABIS' && t.fillStyle === palette.surface
    );
    expect(horizWatermark).toBeDefined();
    expect(
      Math.abs(horizWatermark.x - (horizHabisDraw.x + horizHabisDraw.w / 2))
    ).toBeLessThanOrEqual(20);
    expect(
      horizRes.drawnTexts.some(
        (t) => t.text.includes('25.000') && t.fillStyle === palette.text3
      )
    ).toBe(true);
    expect(
      horizRes.drawnTexts.some(
        (t) => t.text.includes('40.000') && t.fillStyle === palette.primary
      )
    ).toBe(true);
    expect(horizRes.arcFills).toEqual(
      expect.arrayContaining([palette.text3, palette.primary])
    );

    // 3. Grid Vertical (4 items on feed: index 0 'habis', index 1-3 'ready')
    const vertImages = Array.from({ length: 4 }, (_, idx) => ({
      width: 400,
      height: 400,
      id: `vert-${idx}`,
    }));
    const vertProducts = createManyProducts(4).map((p, idx) => ({
      ...p,
      price: idx === 0 ? 18000 : 14000 + idx * 1000,
      original_price: idx <= 1 ? 24000 : null,
      stock_status: idx === 0 ? 'habis' : 'ready',
    }));
    const vertRes = runSpyRender({
      products: vertProducts,
      formatId: 'feed',
      layoutMode: 'cards',
      productImages: vertImages,
    });
    const vertHabisDraw = vertRes.drawnImages.find((d) => d.image === vertImages[0]);
    const vertReadyDraw = vertRes.drawnImages.find((d) => d.image === vertImages[1]);
    expect(vertHabisDraw.filter).toBe('grayscale(100%)');
    expect(vertReadyDraw.filter).not.toBe('grayscale(100%)');
    const vertStamps = vertRes.drawnTexts.filter(
      (t) => t.text === 'HABIS' && t.fillStyle === palette.surface
    );
    expect(vertStamps).toHaveLength(1);
    expect(
      Math.abs(vertStamps[0].x - (vertHabisDraw.x + vertHabisDraw.w / 2))
    ).toBeLessThanOrEqual(20);
    expect(
      vertRes.drawnTexts.some(
        (t) => t.text.includes('18.000') && t.fillStyle === palette.text3
      )
    ).toBe(true);
    expect(
      vertRes.drawnTexts.some(
        (t) => t.text.includes('15.000') && t.fillStyle === palette.primary
      )
    ).toBe(true);

    // 4. Brochure (both ultra-compact 12 items Square & spacious 8 items Story)
    for (const [count, formatId] of [
      [12, 'square'],
      [8, 'story'],
    ]) {
      const brochureImgs = Array.from({ length: count }, (_, idx) => ({
        width: 400,
        height: 400,
        id: `broch-${count}-${idx}`,
      }));
      const brochureProducts = createManyProducts(count).map((p, idx) => ({
        ...p,
        price: idx === 0 ? 11000 : 19000 + idx * 1000,
        original_price: idx <= 1 ? 30000 : null,
        stock_status: idx === 0 ? 'habis' : 'ready',
      }));
      const brochRes = runSpyRender({
        products: brochureProducts,
        formatId,
        layoutMode: 'brochure',
        productImages: brochureImgs,
      });
      const brochHabisDraw = brochRes.drawnImages.find(
        (d) => d.image === brochureImgs[0]
      );
      const brochReadyDraw = brochRes.drawnImages.find(
        (d) => d.image === brochureImgs[1]
      );
      expect(brochHabisDraw.filter).toBe('grayscale(100%)');
      expect(brochReadyDraw.filter).not.toBe('grayscale(100%)');
      const brochStamp = brochRes.drawnTexts.find(
        (t) => t.text === 'HABIS' && t.fillStyle === palette.surface
      );
      expect(brochStamp).toBeDefined();
      expect(
        Math.abs(brochStamp.x - (brochHabisDraw.x + brochHabisDraw.w / 2))
      ).toBeLessThanOrEqual(20);
      expect(
        brochRes.drawnTexts.some(
          (t) => t.text.includes('11.000') && t.fillStyle === palette.text3
        )
      ).toBe(true);
      expect(
        brochRes.drawnTexts.some(
          (t) => t.text.includes('20.000') && t.fillStyle === palette.primary
        )
      ).toBe(true);
    }
  });

  it('persists immutable Supabase Storage product photos in Cache Storage, deduplicates concurrent fetches, and caps disk entries', async () => {
    const supabaseUrl =
      'https://demo.supabase.co/storage/v1/object/public/product-images/00000000-0000-4000-8000-352509200800/a1b2c3d4.webp';
    const masterUrl =
      'https://demo.supabase.co/storage/v1/object/public/product-images/master/f1e2d3c4.webp';
    const externalUrl = 'https://cdn.example.com/photo.webp';

    expect(isImmutableStorageImageUrl(supabaseUrl)).toBe(true);
    expect(isImmutableStorageImageUrl(masterUrl)).toBe(true);
    expect(isImmutableStorageImageUrl(externalUrl)).toBe(false);
    expect(isImmutableStorageImageUrl('data:image/png;base64,ABC')).toBe(false);

    const store = new Map();
    const mockDiskCache = {
      match: vi.fn(async (key) => store.get(key) || undefined),
      put: vi.fn(async (key, response) => {
        store.set(key, response);
      }),
      delete: vi.fn(async (key) => store.delete(key)),
      keys: vi.fn(async () => Array.from(store.keys())),
    };

    const originalCaches = globalThis.caches;
    const originalImage = globalThis.Image;
    let objCounter = 0;

    globalThis.caches = {
      open: vi.fn(async (name) => {
        expect(name).toBe(POSTER_IMAGE_DISK_CACHE_NAME);
        return mockDiskCache;
      }),
    };
    globalThis.Image = class MockImage {
      set src(val) {
        this._src = val;
        if (String(val).includes('corrupt')) {
          setTimeout(() => this.onerror?.(new Error('Invalid image')), 0);
        } else {
          setTimeout(() => this.onload?.(), 0);
        }
      }
      get src() {
        return this._src;
      }
    };

    vi.spyOn(URL, 'createObjectURL').mockImplementation(() => {
      objCounter += 1;
      return `blob:disk-mock/${objCounter}`;
    });
    const revokeSpy = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});

    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) => {
      const bytes = new Blob([`webp:${url}`], { type: 'image/webp' });
      const makeResp = () => ({
        ok: true,
        status: 200,
        type: 'cors',
        blob: async () => bytes,
        clone: () => makeResp(),
      });
      return makeResp();
    });

    try {
      // 1. Concurrent uncached fetches for the same Supabase Storage URL trigger only 1 network fetch
      const [first, second] = await Promise.all([
        loadCanvasProductImage(supabaseUrl),
        loadCanvasProductImage(supabaseUrl),
      ]);
      expect(first.corsError).toBe(false);
      expect(second.corsError).toBe(false);
      expect(first.objectUrl).not.toBe(second.objectUrl);
      expect(fetchSpy).toHaveBeenCalledTimes(1);
      expect(fetchSpy).toHaveBeenCalledWith(supabaseUrl, {
        mode: 'cors',
        credentials: 'omit',
        cache: 'no-store',
      });
      expect(store.has(supabaseUrl)).toBe(true);

      // 2. Subsequent load (after page refresh or back-and-forth pagination) hits Cache Storage with 0 network fetch
      const fromDisk = await loadCanvasProductImage(supabaseUrl);
      expect(fromDisk.corsError).toBe(false);
      expect(fromDisk.image).toBeTruthy();
      expect(fetchSpy).toHaveBeenCalledTimes(1);

      // 3. Non-Supabase external URL is NOT persisted into immutable Storage disk cache
      const extRes = await loadCanvasProductImage(externalUrl);
      expect(extRes.corsError).toBe(false);
      expect(fetchSpy).toHaveBeenCalledTimes(2);
      expect(store.has(externalUrl)).toBe(false);

      // 4. Evicts oldest disk cache entries when exceeding MAX_DISK_CACHED_POSTER_IMAGES
      for (let i = 0; i < MAX_DISK_CACHED_POSTER_IMAGES; i += 1) {
        store.set(`https://demo.supabase.co/storage/v1/object/public/product-images/v1/old-${i}.webp`, {
          ok: true,
          blob: async () => new Blob(['old'], { type: 'image/webp' }),
        });
      }
      await loadCanvasProductImage(masterUrl);
      expect(store.size).toBeLessThanOrEqual(MAX_DISK_CACHED_POSTER_IMAGES);
      expect(store.has(masterUrl)).toBe(true);

      // 5. Corrupted cached image cleans up disk entry and revokes objectUrl
      const corruptUrl =
        'https://demo.supabase.co/storage/v1/object/public/product-images/v1/corrupt.webp';
      store.set(corruptUrl, {
        ok: true,
        blob: async () => new Blob(['bad'], { type: 'image/webp' }),
      });
      vi.spyOn(URL, 'createObjectURL').mockReturnValueOnce('blob:corrupt-obj');
      const corruptRes = await loadCanvasProductImage(corruptUrl);
      expect(corruptRes.corsError).toBe(true);
      expect(corruptRes.image).toBeNull();
      expect(revokeSpy).toHaveBeenCalledWith('blob:corrupt-obj');
      expect(store.has(corruptUrl)).toBe(false);
    } finally {
      globalThis.caches = originalCaches;
      globalThis.Image = originalImage;
    }
  });

  it('supports 4 curated headline font styles, applies selected font to canvas header, and loads Google Fonts once', async () => {
    expect(PROMO_HEADLINE_FONTS.map((f) => f.id)).toEqual([
      'standard',
      'impact',
      'pop',
      'classic',
    ]);
    expect(getPromoHeadlineFontSpec('unknown').id).toBe('standard');
    expect(getPromoHeadlineFontSpec('impact').fontName).toBe('Anton');
    expect(getPromoHeadlineFontSpec('pop').fontName).toBe('Fredoka');
    expect(getPromoHeadlineFontSpec('classic').fontName).toBe('Playfair Display');

    const palette = resolvePromoPalette();
    for (const fontSpec of PROMO_HEADLINE_FONTS) {
      const canvas = createMockCanvas();
      let headlineFontUsed = '';
      let headlineTop = 0;
      let headlineBottom = 0;
      const origFill = canvas.ctx.fillText;
      canvas.ctx.fillText = vi.fn((text, x, y, ...rest) => {
        if (text === 'TEBUS MURAH') {
          headlineFontUsed = canvas.ctx.font;
          const sizeMatch = /\b(\d+)px\b/.exec(canvas.ctx.font);
          const fontSize = sizeMatch ? Number(sizeMatch[1]) : 24;
          headlineTop = y;
          headlineBottom = y + fontSize;
        }
        return origFill(text, x, y, ...rest);
      });

      drawPromoPosterToCanvas(canvas, {
        village: SAMPLE_VILLAGE,
        products: [SAMPLE_PRODUCTS[0]],
        formatId: 'square',
        styleId: 'white-editorial',
        headline: 'TEBUS MURAH',
        headlineFontId: fontSpec.id,
        subtitle: 'Akhir Pekan',
        palette,
      });

      expect(headlineFontUsed).toContain(fontSpec.fontName);
      expect(headlineFontUsed.startsWith(`${fontSpec.fontWeight} `)).toBe(true);
      expect(headlineTop).toBeGreaterThanOrEqual(20);
      expect(headlineBottom).toBeLessThanOrEqual(156);
    }

    const origDocument = globalThis.document;
    const appended = [];
    const loadSpy = vi.fn(async () => []);
    globalThis.document = {
      head: {
        appendChild: vi.fn((el) => appended.push(el)),
      },
      querySelector: vi.fn(() => (appended.length > 0 ? appended[0] : null)),
      createElement: vi.fn(() => ({
        attrs: {},
        setAttribute(k, v) {
          this.attrs[k] = v;
        },
      })),
      fonts: {
        load: loadSpy,
      },
    };

    try {
      await ensurePromoHeadlineFontsLoaded('impact');
      await ensurePromoHeadlineFontsLoaded();
      expect(appended).toHaveLength(1);
      expect(appended[0].rel).toBe('stylesheet');
      expect(appended[0].href).toBe(PROMO_EXTRA_GOOGLE_FONTS_URL);
      expect(appended[0].attrs['data-kdkmp-promo-fonts']).toBe('true');
      expect(loadSpy).toHaveBeenCalledWith('400 48px "Anton"');
      expect(loadSpy).toHaveBeenCalledWith('700 48px "Fredoka"');
      expect(loadSpy).toHaveBeenCalledWith('800 48px "Playfair Display"');
    } finally {
      globalThis.document = origDocument;
    }
  });

  it('aligns vertical card photo baselines & titles per row, scales horizontal hero cards without unit duplication, and enlarges subtitle-free Anton headlines', () => {
    const palette = resolvePromoPalette();
    const checkCanvas = createMockCanvas();
    const textDraws = [];
    const imgDraws = [];
    const origFill = checkCanvas.ctx.fillText;
    checkCanvas.ctx.fillText = vi.fn((text, x, y) => {
      const match = /\b(\d+)px\b/.exec(checkCanvas.ctx.font);
      const fontSize = match ? Number(match[1]) : 20;
      textDraws.push({ text: String(text), x, y, fontSize });
      return origFill(text, x, y);
    });
    checkCanvas.ctx.drawImage = vi.fn((img, dx, dy, dw, dh) => {
      imgDraws.push({ img, dx, dy, dw, dh });
    });

    const fiveProducts = [
      {
        id: 'f1',
        name: 'Beras SPHP 5 KG',
        price: 59000,
        unit: 'pcs',
        category_name: 'Sembako & Kebutuhan Pokok',
        stock_status: 'ready',
        purchase_limit_enabled: true,
        purchase_limit_identity: 'ktp',
        purchase_limit_max_qty: 5,
        purchase_limit_period: 'daily',
      },
      {
        id: 'f2',
        name: 'LPG 3 KG',
        price: 16000,
        unit: 'pcs',
        category_name: 'Gas',
        stock_status: 'ready',
        purchase_limit_enabled: true,
        purchase_limit_identity: 'kk',
        purchase_limit_max_qty: 1,
        purchase_limit_period: 'weekly',
      },
      {
        id: 'f3',
        name: 'CLEO AIR MINERAL 1 LT',
        price: 3700,
        unit: 'pcs',
        category_name: 'Minuman',
        stock_status: 'ready',
      },
      {
        id: 'f4',
        name: 'CLEO AIR MINERAL ECOLITE 500 ML',
        price: 1700,
        unit: 'pcs',
        category_name: 'Minuman',
        stock_status: 'ready',
      },
      {
        id: 'f5',
        name: 'CLEO 220 ML',
        price: 1000,
        unit: 'pcs',
        category_name: 'Minuman',
        stock_status: 'ready',
      },
    ];
    const imgs = [
      { width: 500, height: 650 },
      { width: 650, height: 500 },
      { width: 250, height: 700 },
      { width: 250, height: 700 },
      { width: 250, height: 700 },
    ];

    drawPromoPosterToCanvas(checkCanvas, {
      village: SAMPLE_VILLAGE,
      products: fiveProducts,
      formatId: 'story',
      styleId: 'red-spotlight',
      layoutMode: 'cards',
      headline: 'SOFT LAUNCHING',
      headlineFontId: 'impact',
      subtitle: '',
      showLogo: false,
      showQr: false,
      productImages: imgs,
      palette,
    });

    // Header: enlarged KDKMP name + super-large Anton headline without Kec./Kab.
    const coopDraw = textDraws.find((d) => d.text === 'KDKMP Desa Golokan');
    const headlineDraw = textDraws.find((d) => d.text === 'SOFT LAUNCHING');
    expect(coopDraw.fontSize).toBeGreaterThanOrEqual(28);
    expect(coopDraw.y).toBeGreaterThanOrEqual(90);
    expect(headlineDraw.fontSize).toBeGreaterThanOrEqual(68);
    expect(headlineDraw.y - (coopDraw.y + coopDraw.fontSize)).toBeGreaterThanOrEqual(12);
    expect(textDraws.some((d) => d.text.includes('Kec.'))).toBe(false);

    // Top horizontal hero card: larger title/price and no duplicate unit in tag
    const berasName = textDraws.find((d) => d.text === 'Beras SPHP 5 KG');
    const berasPrice = textDraws.find((d) => d.text === 'Rp 59.000');
    expect(berasName.fontSize).toBeGreaterThanOrEqual(42);
    expect(berasPrice.fontSize).toBeGreaterThanOrEqual(52);
    expect(textDraws.some((d) => d.text.includes('Sembako & Kebutuhan Pokok · pcs'))).toBe(false);

    // Row 2 alignment (LPG 3 KG with limit pill & wide photo vs CLEO 1 LT tall bottle without pill)
    const lpgPhoto = imgDraws[1];
    const cleo1LPhoto = imgDraws[2];
    const lpgTitle = textDraws.find((d) => d.text === 'LPG 3 KG');
    const cleo1LTitle = textDraws.find((d) => d.text === 'CLEO AIR MINERAL 1 LT');
    expect(Math.abs((lpgPhoto.dy + lpgPhoto.dh) - (cleo1LPhoto.dy + cleo1LPhoto.dh))).toBeLessThanOrEqual(1);
    expect(Math.abs(lpgTitle.y - cleo1LTitle.y)).toBeLessThanOrEqual(1);

    // Row 3 alignment (CLEO 500 ML 2-line title vs CLEO 220 ML 1-line title)
    const cleo500Photo = imgDraws[3];
    const cleo220Photo = imgDraws[4];
    const cleo500Title = textDraws.find((d) => d.text.startsWith('CLEO AIR MINERAL ECOLITE'));
    const cleo220Title = textDraws.find((d) => d.text === 'CLEO 220 ML');
    expect(cleo500Title).toBeTruthy();
    expect(cleo220Title).toBeTruthy();
    expect(Math.abs((cleo500Photo.dy + cleo500Photo.dh) - (cleo220Photo.dy + cleo220Photo.dh))).toBeLessThanOrEqual(1);
    expect(Math.abs(cleo500Title.y - cleo220Title.y)).toBeLessThanOrEqual(1);
  });

  it('supports manual ordering, slot-preserving filtered moves, and sort presets for Katalog Produk posters', () => {
    const items = [
      {
        id: 'p-1',
        name: 'Gula Pasir',
        price: 18000,
        original_price: 20000, // 10%
        stock_status: 'habis',
        is_featured: false,
        category_id: 'sembako',
      },
      {
        id: 'p-2',
        name: 'Beras SPHP',
        price: 59000,
        original_price: null,
        stock_status: 'ready',
        is_featured: true,
        category_id: 'sembako',
      },
      {
        id: 'p-3',
        name: 'Air Mineral',
        price: 3500,
        original_price: 5000, // 30%
        stock_status: 'ready',
        is_featured: false,
        category_id: 'minuman',
      },
      {
        id: 'p-4',
        name: 'Minyak Kita',
        price: 16500,
        original_price: 22000, // 25%
        stock_status: 'pre-order',
        is_featured: true,
        category_id: 'sembako',
      },
      {
        id: 'p-5',
        name: 'Tepung Terigu',
        price: 12000,
        original_price: null,
        stock_status: 'ready',
        is_featured: false,
        category_id: 'sembako',
      },
    ];

    expect(CATALOG_ORDER_PRESETS.map((p) => p.id)).toContain('default');
    expect(sortCatalogOrderIds(items, 'default')).toEqual([
      'p-1',
      'p-2',
      'p-3',
      'p-4',
      'p-5',
    ]);
    expect(sortCatalogOrderIds(items, 'price-asc')).toEqual([
      'p-3',
      'p-5',
      'p-4',
      'p-1',
      'p-2',
    ]);
    expect(sortCatalogOrderIds(items, 'price-desc')).toEqual([
      'p-2',
      'p-1',
      'p-4',
      'p-5',
      'p-3',
    ]);
    expect(sortCatalogOrderIds(items, 'discount-desc')).toEqual([
      'p-3',
      'p-4',
      'p-1',
      'p-2',
      'p-5',
    ]);
    expect(sortCatalogOrderIds(items, 'featured-first')).toEqual([
      'p-2',
      'p-4',
      'p-3',
      'p-5',
      'p-1',
    ]);
    expect(sortCatalogOrderIds(items, 'ready-first')).toEqual([
      'p-2',
      'p-3',
      'p-5',
      'p-4',
      'p-1',
    ]);
    expect(sortCatalogOrderIds(items, 'name-asc')).toEqual([
      'p-3',
      'p-2',
      'p-1',
      'p-4',
      'p-5',
    ]);

    // Merge ignores deleted IDs and appends newly loaded products
    expect(
      mergeCatalogOrderIds(items, ['p-5', 'deleted-id', 'p-2', 'p-5'])
    ).toEqual(['p-5', 'p-2', 'p-1', 'p-3', 'p-4']);

    // Unfiltered move: put p-5 in slot 0 (#1)
    const fullIds = items.map((p) => p.id);
    const movedFirst = moveCatalogOrderItem(fullIds, fullIds, 'p-5', 0);
    expect(movedFirst).toEqual(['p-5', 'p-1', 'p-2', 'p-3', 'p-4']);

    // Filtered slot-preserving move:
    // Visible Sembako ready/pre-order items: [p-2, p-4, p-5]; move p-5 -> filtered index 0
    // Must leave p-1 (habis) at slot 0 and p-3 (minuman) at slot 2 untouched!
    const filteredVisible = ['p-2', 'p-4', 'p-5'];
    const slotPreserved = moveCatalogOrderItem(
      fullIds,
      filteredVisible,
      'p-5',
      0
    );
    expect(slotPreserved).toEqual(['p-1', 'p-5', 'p-3', 'p-2', 'p-4']);
    expect(orderCatalogProducts(items, slotPreserved).map((p) => p.id)).toEqual([
      'p-1',
      'p-5',
      'p-3',
      'p-2',
      'p-4',
    ]);

    // Moving across catalog pages puts moved item on Page 1 first slot
    const catalog16 = Array.from({ length: 16 }, (_, idx) => ({
      id: `k-${idx + 1}`,
      name: `Produk ${idx + 1}`,
      price: 10000 + idx * 1000,
    }));
    const reordered16Ids = moveCatalogOrderItem(
      catalog16.map((p) => p.id),
      catalog16.map((p) => p.id),
      'k-15',
      0
    );
    const reorderedPages = paginateCatalogProducts(
      orderCatalogProducts(catalog16, reordered16Ids),
      'feed'
    );
    expect(reorderedPages[0][0].id).toBe('k-15');
    expect(reorderedPages[0][1].id).toBe('k-1');
  });

  it('uses per-day operating_hours summary in poster footer when days differ', () => {
    const canvas = createMockCanvas();
    drawPromoPosterToCanvas(canvas, {
      village: {
        ...SAMPLE_VILLAGE,
        operating_hours: {
          mon: { is_open: true, open: '08:00', close: '17:00' },
          tue: { is_open: true, open: '08:00', close: '17:00' },
          wed: { is_open: true, open: '08:00', close: '17:00' },
          thu: { is_open: true, open: '08:00', close: '17:00' },
          fri: { is_open: true, open: '08:00', close: '17:00' },
          sat: { is_open: true, open: '08:00', close: '17:00' },
          sun: { is_open: false, open: '08:00', close: '17:00' },
        },
      },
      products: [SAMPLE_PRODUCTS[0]],
      formatId: 'feed',
      styleId: 'red-spotlight',
    });
    expect(
      canvas.ctx.fillText.mock.calls.some(
        (call) => call[0] === 'Jam Buka: Sen–Sab 08.00–17.00 WIB'
      )
    ).toBe(true);
  });

  it('uses 2 horizontal top + 3 vertical bottom layout for 5 products on Feed 4:5 and Square 1:1 across all styles', () => {
    const palette = resolvePromoPalette();

    const feedBody = { x: 44, y: 194, w: 992, h: 984 };
    const squareBody = { x: 44, y: 178, w: 992, h: 740 };
    const storyBody = { x: 44, y: 270, w: 992, h: 1424 };

    for (const body of [feedBody, squareBody]) {
      const formatId = body === feedBody ? 'feed' : 'square';
      const cardsRects = computeProductCardRects(body, 5, formatId, 'cards');
      expect(cardsRects).toHaveLength(5);
      assertRectsNonOverlapping(cardsRects, body);
      expect(cardsRects[0].variant).toBe('horizontal');
      expect(cardsRects[1].variant).toBe('horizontal');
      expect(cardsRects[2].variant).toBe('vertical');
      expect(cardsRects[3].variant).toBe('vertical');
      expect(cardsRects[4].variant).toBe('vertical');

      const catalogRects = computeCatalogCardRects(body, 5, formatId);
      expect(catalogRects).toHaveLength(5);
      assertRectsNonOverlapping(catalogRects, body);
      expect(catalogRects[0].variant).toBe('horizontal');
      expect(catalogRects[1].variant).toBe('horizontal');
      expect(catalogRects[2].variant).toBe('vertical');
      expect(catalogRects[3].variant).toBe('vertical');
      expect(catalogRects[4].variant).toBe('vertical');
    }

    // Story 9:16 keeps 1 horizontal hero + 2x2 vertical cards
    const storyRects = computeProductCardRects(storyBody, 5, 'story', 'cards');
    expect(storyRects.map((r) => r.variant)).toEqual([
      'horizontal',
      'vertical',
      'vertical',
      'vertical',
      'vertical',
    ]);

    const openingFive = [
      {
        id: 'op-1',
        name: 'BERAS SPHP 5 KG',
        price: 59000,
        unit: 'pcs',
        category_name: 'Sembako',
        stock_status: 'ready',
        purchase_limit_enabled: true,
        purchase_limit_identity: 'ktp',
        purchase_limit_max_qty: 2,
        purchase_limit_period: 'daily',
      },
      {
        id: 'op-2',
        name: 'LPG 3 KG',
        price: 16000,
        unit: 'pcs',
        category_name: 'Gas',
        stock_status: 'ready',
        purchase_limit_enabled: true,
        purchase_limit_identity: 'kk',
        purchase_limit_max_qty: 1,
        purchase_limit_period: 'weekly',
      },
      {
        id: 'op-3',
        name: 'CLEO AIR MINERAL 1 LT',
        price: 3700,
        unit: 'pcs',
        category_name: 'Minuman',
        stock_status: 'ready',
      },
      {
        id: 'op-4',
        name: 'CLEO AIR MINERAL ECOLITE 500 ML',
        price: 1700,
        unit: 'pcs',
        category_name: 'Minuman',
        stock_status: 'ready',
      },
      {
        id: 'op-5',
        name: 'CLEO AIR MINERAL MINI 220 ML',
        price: 1000,
        unit: 'pcs',
        category_name: 'Minuman',
        stock_status: 'ready',
      },
    ];

    for (const style of PROMO_STYLES) {
      for (const formatId of ['feed', 'square']) {
        const canvas = createMockCanvas();
        const fillRectCalls = [];
        const textDraws = [];
        const origFill = canvas.ctx.fillText;
        canvas.ctx.fillText = vi.fn((text, x, y, ...rest) => {
          textDraws.push({
            text: String(text),
            x,
            y,
            fillStyle: canvas.ctx.fillStyle,
          });
          return origFill(text, x, y, ...rest);
        });
        canvas.ctx.fill = vi.fn(() => {
          fillRectCalls.push(canvas.ctx.fillStyle);
        });

        drawPromoPosterToCanvas(canvas, {
          village: SAMPLE_VILLAGE,
          products: openingFive,
          formatId,
          styleId: style.id,
          layoutMode: 'cards',
          headline: 'SOFT OPENING',
          subtitle: 'PROMO SPESIAL BELANJA HEMAT',
          productImages: openingFive.map(() => ({ width: 400, height: 600 })),
          palette,
        });

        expect(textDraws.some((d) => d.text === 'BERAS SPHP 5 KG')).toBe(true);
        expect(textDraws.some((d) => d.text === 'LPG 3 KG')).toBe(true);
        expect(textDraws.some((d) => d.text === 'Rp 59.000')).toBe(true);
        expect(textDraws.some((d) => d.text === 'Rp 16.000')).toBe(true);
        const lpgBadge = textDraws.find(
          (d) => d.text === 'Maks. 1 / KK / 7 hari'
        );
        expect(lpgBadge).toBeTruthy();
        expect(lpgBadge.fillStyle).toBe(palette.text);
        expect(fillRectCalls).toContain(palette.gold);
      }
    }
  });

  it('renders 5th festive-gold (Promo Meriah) style with sunburst, bunting, curved KDKMP ribbon, 3D gold-outlined headline, gold tagline ribbon, and solid fills', () => {
    const palette = resolvePromoPalette();
    const canvas = createMockCanvas();
    canvas.ctx.translate = vi.fn();
    canvas.ctx.rotate = vi.fn();
    canvas.ctx.strokeText = vi.fn();

    const strokeTexts = [];
    const fillTexts = [];
    const fillColors = [];
    const origFillText = canvas.ctx.fillText;
    const origFill = canvas.ctx.fill;
    canvas.ctx.strokeText = vi.fn((text, x, y) => {
      strokeTexts.push({
        text: String(text),
        x,
        y,
        strokeStyle: canvas.ctx.strokeStyle,
        lineWidth: canvas.ctx.lineWidth,
      });
    });
    canvas.ctx.fillText = vi.fn((text, x, y, ...rest) => {
      fillTexts.push({
        text: String(text),
        x,
        y,
        fillStyle: canvas.ctx.fillStyle,
        font: canvas.ctx.font,
      });
      return origFillText(text, x, y, ...rest);
    });
    canvas.ctx.fill = vi.fn(() => {
      fillColors.push(canvas.ctx.fillStyle);
      return origFill();
    });

    const fiveItems = createManyProducts(5);
    drawPromoPosterToCanvas(canvas, {
      village: SAMPLE_VILLAGE,
      products: fiveItems,
      formatId: 'feed',
      styleId: 'festive-gold',
      layoutMode: 'cards',
      headline: 'SOFT OPENING',
      subtitle: 'PROMO SPESIAL BELANJA HEMAT',
      footerNote: 'Yuk, Belanja Hemat di Koperasi Desa Kita!',
      logoImage: { width: 800, height: 607 },
      qrImage: { width: 320, height: 320 },
      productImages: fiveItems.map(() => ({ width: 500, height: 500 })),
      palette,
    });

    // 1. Curved top KDKMP ribbon rendered character-by-character along arch
    expect(canvas.ctx.translate).toHaveBeenCalled();
    expect(canvas.ctx.rotate).toHaveBeenCalled();
    const singleCharRibbon = fillTexts
      .filter(
        (t) =>
          t.text.length === 1 &&
          t.x === 0 &&
          t.y === 1 &&
          t.fillStyle === palette.surface
      )
      .map((t) => t.text)
      .join('');
    expect(singleCharRibbon).toBe('KDKMP DESA GOLOKAN');

    // 2. Two-line 3D gold-outlined headline ('SOFT' / 'OPENING')
    const softStroke = strokeTexts.filter((s) => s.text === 'SOFT');
    const openingStroke = strokeTexts.filter((s) => s.text === 'OPENING');
    expect(softStroke.length).toBeGreaterThanOrEqual(3);
    expect(openingStroke.length).toBeGreaterThanOrEqual(3);
    expect(softStroke.map((s) => s.strokeStyle)).toEqual(
      expect.arrayContaining([palette.goldDark, palette.goldRich, palette.gold])
    );
    const softWhite = fillTexts.find(
      (t) => t.text === 'SOFT' && t.fillStyle === palette.surface
    );
    const openingWhite = fillTexts.find(
      (t) => t.text === 'OPENING' && t.fillStyle === palette.surface
    );
    expect(softWhite).toBeTruthy();
    expect(openingWhite).toBeTruthy();
    const softFontPx = Number(/\b(\d+)px\b/.exec(softWhite.font)?.[1]);
    expect(softFontPx).toBeGreaterThanOrEqual(68);
    expect(openingWhite.y).toBeGreaterThan(softWhite.y + 40);

    // 3. Gold bottom tagline ribbon
    const subDraw = fillTexts.find(
      (t) => t.text === 'PROMO SPESIAL BELANJA HEMAT'
    );
    expect(subDraw).toBeTruthy();
    expect(subDraw.fillStyle).toBe(palette.primaryDeep);
    expect(subDraw.y).toBeGreaterThan(openingWhite.y + 40);
    expect(subDraw.y).toBeLessThan(350);

    // 4. Solid sunburst & gold bunting flags
    expect(fillColors).toContain(palette.primarySubtle);
    expect(fillColors).toContain(palette.gold);
    expect(fillColors).toContain(palette.goldRich);

    // 5. Dense 12-item brochure & 18-item catalog modes switch cleanly to compact festive header
    for (const [mode, formatId, count] of [
      ['brochure', 'square', 12],
      ['catalog', 'story', 18],
    ]) {
      const denseCanvas = createMockCanvas();
      denseCanvas.ctx.translate = vi.fn();
      denseCanvas.ctx.rotate = vi.fn();
      denseCanvas.ctx.strokeText = vi.fn();
      const many = createManyProducts(count);
      drawPromoPosterToCanvas(denseCanvas, {
        village: SAMPLE_VILLAGE,
        products: many,
        formatId,
        styleId: 'festive-gold',
        posterMode: mode === 'catalog' ? 'catalog' : 'promo',
        layoutMode: mode === 'catalog' ? 'catalog' : 'brochure',
        headline: 'KATALOG PRODUK',
        subtitle: 'Edisi Desember',
        productImages: many.map(() => ({ width: 400, height: 400 })),
        palette,
      });
      const denseTexts = denseCanvas.ctx.fillText.mock.calls.map((c) => c[0]);
      expect(denseTexts).toContain('KATALOG PRODUK');
      expect(denseTexts).toContain('Edisi Desember');
      expect(denseTexts.some((t) => String(t).includes(`#${count}`))).toBe(true);
    }
  });
});
