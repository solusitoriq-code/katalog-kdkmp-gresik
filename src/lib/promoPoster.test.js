import { describe, it, expect, vi, afterEach } from 'vitest';
import { formatDisplayWhatsapp } from './catalogShare';
import {
  MAX_CARD_PROMO_PRODUCTS,
  MAX_PROMO_PRODUCTS,
  PROMO_FORMATS,
  PROMO_LAYOUT_MODES,
  PROMO_STYLES,
  buildPromoCaption,
  buildPromoPosterFilename,
  computeProductCardRects,
  downscaleLocalPhotoForPoster,
  drawPromoPosterToCanvas,
  getPromoMaxProducts,
  loadCanvasProductImage,
  prunePosterImageCache,
  resolvePromoPalette,
  resolvePromoProductInfo,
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
        { x: 72, y: 218, w: 936, h: 606 },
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
          expect(drawnTexts).toContain('PROMO SPESIAL');
          expect(drawnTexts).toContain('KDKMP Desa Golokan');
          expect(drawnTexts).toContain('DESA GOLOKAN');
          expect(drawnTexts).toContain('SCAN KATALOG');
          expect(drawnTexts.some((t) => String(t).includes('Rp 72.000'))).toBe(true);
        }
      }
    }

    // Verify footer logo uses cropped KDKMP emblem and legible village text (>= 20px on 1080x1350 feed poster)
    const logoCheckCanvas = createMockCanvas();
    const fontSnapshots = [];
    const origFillText = logoCheckCanvas.ctx.fillText;
    logoCheckCanvas.ctx.fillText = vi.fn((text, ...rest) => {
      fontSnapshots.push({ text, font: logoCheckCanvas.ctx.font });
      return origFillText(text, ...rest);
    });
    drawPromoPosterToCanvas(logoCheckCanvas, {
      village: SAMPLE_VILLAGE,
      products: [SAMPLE_PRODUCTS[0]],
      formatId: 'feed',
      styleId: 'red-spotlight',
      logoImage: { width: 800, height: 607 },
      qrImage: { width: 320, height: 320 },
      palette,
    });
    const logoDrawCall = logoCheckCanvas.ctx.drawImage.mock.calls.find(
      (call) => call.length === 9 && call[0]?.width === 800
    );
    expect(logoDrawCall).toBeTruthy();
    expect(logoDrawCall[8]).toBeGreaterThan(115);
    const villageTextSnap = fontSnapshots.find(
      (entry) => entry.text === 'DESA GOLOKAN'
    );
    expect(villageTextSnap).toBeTruthy();
    const villageFontPx = Number(/\b(\d+)px\b/.exec(villageTextSnap.font)?.[1]);
    expect(villageFontPx).toBeGreaterThanOrEqual(20);

    // Verify showLogo: false omits KOPDES emblem & label in both footer and header across styles
    for (const styleId of ['red-spotlight', 'white-editorial']) {
      const noLogoCanvas = createMockCanvas();
      const logoImg = { width: 800, height: 607 };
      drawPromoPosterToCanvas(noLogoCanvas, {
        village: SAMPLE_VILLAGE,
        products: [SAMPLE_PRODUCTS[0]],
        formatId: 'feed',
        styleId,
        showLogo: false,
        logoImage: logoImg,
        qrImage: { width: 320, height: 320 },
        palette,
      });
      const logoDraw = noLogoCanvas.ctx.drawImage.mock.calls.find(
        (call) => call[0] === logoImg
      );
      expect(logoDraw).toBeUndefined();
      const noLogoTexts = noLogoCanvas.ctx.fillText.mock.calls.map((c) => c[0]);
      expect(noLogoTexts).not.toContain('DESA GOLOKAN');
      expect(noLogoTexts).toContain('KDKMP Desa Golokan');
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
    const bodySquareCoupon = { x: 72, y: 218, w: 936, h: 606 };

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
});
