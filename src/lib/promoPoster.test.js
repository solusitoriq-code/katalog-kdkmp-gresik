import { describe, it, expect, vi, afterEach } from 'vitest';
import { formatDisplayWhatsapp } from './catalogShare';
import {
  PROMO_FORMATS,
  PROMO_STYLES,
  buildPromoCaption,
  buildPromoPosterFilename,
  computeProductCardRects,
  drawPromoPosterToCanvas,
  loadCanvasProductImage,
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

  it('computes non-overlapping product card geometry for 1 to 4 products across formats', () => {
    const body = { x: 44, y: 200, w: 992, h: 780 };
    for (const formatId of ['feed', 'square', 'story']) {
      for (const count of [1, 2, 3, 4]) {
        const rects = computeProductCardRects(body, count, formatId);
        expect(rects).toHaveLength(count);
        for (const r of rects) {
          expect(r.w).toBeGreaterThan(200);
          expect(r.h).toBeGreaterThan(180);
          expect(r.x).toBeGreaterThanOrEqual(body.x);
          expect(r.x + r.w).toBeLessThanOrEqual(body.x + body.w + 1);
          expect(r.y).toBeGreaterThanOrEqual(body.y);
          expect(r.y + r.h).toBeLessThanOrEqual(body.y + body.h + 1);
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
});
