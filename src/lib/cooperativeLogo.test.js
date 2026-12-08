import { describe, it, expect, vi } from 'vitest';
import {
  COOPERATIVE_LOGO_ARTWORK_CROP,
  COOPERATIVE_LOGO_HEIGHT,
  COOPERATIVE_LOGO_WIDTH,
  buildCooperativeLogoFilename,
  drawCompactCooperativeLogoToCanvas,
  drawCooperativeLogoToCanvas,
  formatCooperativeLogoLabel,
  splitCooperativeLogoLines,
} from './cooperativeLogo';

describe('cooperativeLogo helpers', () => {
  it('formats desa and kelurahan labels cleanly', () => {
    expect(
      formatCooperativeLogoLabel({ type: 'desa', name: 'Golokan' })
    ).toBe('Desa Golokan');

    expect(
      formatCooperativeLogoLabel({ type: 'kelurahan', name: 'Gulomantung' })
    ).toBe('Kelurahan Gulomantung');

    expect(
      formatCooperativeLogoLabel({ type: 'desa', name: 'Desa Sukorejo' })
    ).toBe('Desa Sukorejo');

    expect(
      formatCooperativeLogoLabel({
        type: 'desa',
        name: '',
        business_name: 'KDKMP Desa Karangrejo',
      })
    ).toBe('Desa Karangrejo');

    expect(formatCooperativeLogoLabel(null)).toBe('');
  });

  it('splits short and long labels into balanced uppercase lines', () => {
    expect(splitCooperativeLogoLines('Desa Golokan')).toEqual(['DESA GOLOKAN']);

    expect(splitCooperativeLogoLines('Kelurahan Gulomantung')).toEqual([
      'KELURAHAN',
      'GULOMANTUNG',
    ]);

    expect(
      splitCooperativeLogoLines('Desa Ambeng-ambeng Watangrejo')
    ).toEqual(['DESA AMBENG-AMBENG', 'WATANGREJO']);

    expect(splitCooperativeLogoLines('')).toEqual([]);
  });

  it('builds safe PNG download filenames', () => {
    expect(buildCooperativeLogoFilename({ slug: 'golokan' })).toBe(
      'logo-kdkmp-golokan.png'
    );
    expect(buildCooperativeLogoFilename({ slug: '  ' })).toBe(
      'logo-kdkmp-koperasi.png'
    );
    expect(buildCooperativeLogoFilename(null)).toBe('logo-kdkmp-koperasi.png');
  });

  it('draws base emblem and 1-line or 2-line village text onto 800x607 canvas', () => {
    const fillRect = vi.fn();
    const drawImage = vi.fn();
    const fillText = vi.fn();
    const measureText = vi.fn((text) => {
      const match = /\b(\d+)px\b/.exec(ctx.font);
      const size = match ? Number(match[1]) : 24;
      return { width: text.length * size * 0.68 };
    });
    const ctx = {
      fillStyle: '',
      font: '',
      textAlign: '',
      textBaseline: '',
      fillRect,
      drawImage,
      fillText,
      measureText,
    };
    const canvas = {
      width: 0,
      height: 0,
      getContext: vi.fn(() => ctx),
    };
    const mockImage = { src: '/logo-kdkmp.jpg' };

    drawCooperativeLogoToCanvas(
      canvas,
      mockImage,
      { type: 'desa', name: 'Golokan' },
      { bgColor: 'rgb(255, 255, 255)', textColor: 'rgb(28, 25, 23)' }
    );

    expect(canvas.width).toBe(COOPERATIVE_LOGO_WIDTH);
    expect(canvas.height).toBe(COOPERATIVE_LOGO_HEIGHT);
    expect(fillRect).toHaveBeenCalledWith(0, 0, 800, 607);
    expect(drawImage).toHaveBeenCalledWith(mockImage, 0, 0, 800, 607);
    expect(fillText).toHaveBeenCalledTimes(1);
    expect(fillText.mock.calls[0][0]).toBe('DESA GOLOKAN');
    expect(fillText.mock.calls[0][3]).toBe(420);
    expect(ctx.font).toContain('30px');

    fillText.mockClear();
    drawCooperativeLogoToCanvas(
      canvas,
      mockImage,
      { type: 'desa', name: 'Abar-abir' },
      { bgColor: 'rgb(255, 255, 255)', textColor: 'rgb(28, 25, 23)' }
    );
    expect(fillText).toHaveBeenCalledTimes(1);
    expect(fillText.mock.calls[0][0]).toBe('DESA ABAR-ABIR');
    expect(ctx.font).toContain('30px');

    fillText.mockClear();
    drawCooperativeLogoToCanvas(
      canvas,
      mockImage,
      { type: 'kelurahan', name: 'Gending' },
      { bgColor: 'rgb(255, 255, 255)', textColor: 'rgb(28, 25, 23)' }
    );
    expect(fillText).toHaveBeenCalledTimes(1);
    expect(fillText.mock.calls[0][0]).toBe('KELURAHAN GENDING');
    expect(ctx.font).toContain('30px');

    fillText.mockClear();
    drawCooperativeLogoToCanvas(
      canvas,
      mockImage,
      { type: 'desa', name: 'Ambeng-ambeng Watangrejo' },
      { bgColor: 'rgb(255, 255, 255)', textColor: 'rgb(28, 25, 23)' }
    );

    expect(fillText).toHaveBeenCalledTimes(2);
    expect(fillText.mock.calls[0][0]).toBe('DESA AMBENG-AMBENG');
    expect(fillText.mock.calls[1][0]).toBe('WATANGREJO');
    expect(fillText.mock.calls[0][3]).toBe(420);
    expect(ctx.font).toContain('24px');
  });

  it('draws cropped KDKMP emblem and scaled legible 1-line and 2-line labels in compact poster mode', () => {
    const drawImage = vi.fn();
    const fillText = vi.fn();
    const save = vi.fn();
    const restore = vi.fn();
    const measureText = vi.fn((text) => {
      const match = /\b(\d+)px\b/.exec(ctx.font);
      const size = match ? Number(match[1]) : 20;
      return { width: text.length * size * 0.65 };
    });
    const ctx = {
      fillStyle: '',
      font: '',
      textAlign: '',
      textBaseline: '',
      drawImage,
      fillText,
      save,
      restore,
      measureText,
    };
    const mockImage = { width: 800, height: 607 };

    drawCompactCooperativeLogoToCanvas(
      ctx,
      { x: 28, y: 10, w: 215, h: 176 },
      mockImage,
      { type: 'desa', name: 'Golokan' },
      { textColor: 'rgb(28, 25, 23)' }
    );

    expect(drawImage).toHaveBeenCalledTimes(1);
    const drawCall = drawImage.mock.calls[0];
    expect(drawCall).toHaveLength(9);
    expect(drawCall[0]).toBe(mockImage);
    // Crops excess whitespace around /logo-kdkmp.jpg
    expect(drawCall[1]).toBe(Math.round(800 * COOPERATIVE_LOGO_ARTWORK_CROP.x));
    expect(drawCall[2]).toBe(Math.round(607 * COOPERATIVE_LOGO_ARTWORK_CROP.y));
    expect(drawCall[3]).toBe(Math.round(800 * COOPERATIVE_LOGO_ARTWORK_CROP.w));
    expect(drawCall[4]).toBe(Math.round(607 * COOPERATIVE_LOGO_ARTWORK_CROP.h));
    // Scaled emblem occupies substantial height (>115px in 176px card)
    expect(drawCall[8]).toBeGreaterThan(115);

    expect(fillText).toHaveBeenCalledTimes(1);
    expect(fillText.mock.calls[0][0]).toBe('DESA GOLOKAN');
    const singleFontMatch = /\b(\d+)px\b/.exec(ctx.font);
    expect(Number(singleFontMatch?.[1])).toBeGreaterThanOrEqual(22);

    drawImage.mockClear();
    fillText.mockClear();
    drawCompactCooperativeLogoToCanvas(
      ctx,
      { x: 28, y: 10, w: 215, h: 176 },
      mockImage,
      { type: 'kelurahan', name: 'Gulomantung' },
      { textColor: 'rgb(28, 25, 23)' }
    );

    expect(fillText).toHaveBeenCalledTimes(2);
    expect(fillText.mock.calls[0][0]).toBe('KELURAHAN');
    expect(fillText.mock.calls[1][0]).toBe('GULOMANTUNG');
    const multiFontMatch = /\b(\d+)px\b/.exec(ctx.font);
    expect(Number(multiFontMatch?.[1])).toBeGreaterThanOrEqual(18);
  });
});
