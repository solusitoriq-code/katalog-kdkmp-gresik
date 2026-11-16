import { describe, it, expect } from 'vitest';
import { getStoreStatus } from './storeHours';

describe('storeHours.js', () => {
  it('handles normal same-day store hours (07:00 - 20:00 WIB)', () => {
    const openStatus = getStoreStatus(
      '07:00',
      '20:00',
      '2026-11-09T08:30:00+07:00'
    );
    expect(openStatus.isOpen).toBe(true);
    expect(openStatus.label).toBe('Buka · 07.00–20.00');

    const atOpenBoundary = getStoreStatus(
      '07:00',
      '20:00',
      '2026-11-09T07:00:00+07:00'
    );
    expect(atOpenBoundary.isOpen).toBe(true);

    const atCloseBoundary = getStoreStatus(
      '07:00',
      '20:00',
      '2026-11-09T20:00:00+07:00'
    );
    expect(atCloseBoundary.isOpen).toBe(false);
    expect(atCloseBoundary.label).toBe('Tutup · Buka 07.00');

    const beforeOpen = getStoreStatus(
      '07:00',
      '20:00',
      '2026-11-09T06:59:00+07:00'
    );
    expect(beforeOpen.isOpen).toBe(false);
    expect(beforeOpen.label).toBe('Tutup · Buka 07.00');
  });

  it('supports overnight store hours crossing midnight (16:00 - 01:00 WIB)', () => {
    const eveningOpen = getStoreStatus(
      '16:00',
      '01:00',
      '2026-11-09T22:15:00+07:00'
    );
    expect(eveningOpen.isOpen).toBe(true);
    expect(eveningOpen.label).toBe('Buka · 16.00–01.00');

    const afterMidnightOpen = getStoreStatus(
      '16:00',
      '01:00',
      '2026-11-10T00:30:00+07:00'
    );
    expect(afterMidnightOpen.isOpen).toBe(true);
    expect(afterMidnightOpen.label).toBe('Buka · 16.00–01.00');

    const atClosingMidnight = getStoreStatus(
      '16:00',
      '01:00',
      '2026-11-10T01:00:00+07:00'
    );
    expect(atClosingMidnight.isOpen).toBe(false);
    expect(atClosingMidnight.label).toBe('Tutup · Buka 16.00');

    const middayClosed = getStoreStatus(
      '16:00',
      '01:00',
      '2026-11-09T12:00:00+07:00'
    );
    expect(middayClosed.isOpen).toBe(false);
    expect(middayClosed.label).toBe('Tutup · Buka 16.00');
  });

  it('converts UTC timestamps to Asia/Jakarta before checking hours', () => {
    // 01:00 UTC = 08:00 WIB -> Open for 07:00-20:00
    const status = getStoreStatus('07:00', '20:00', '2026-11-09T01:00:00Z');
    expect(status.isOpen).toBe(true);
  });

  it('forces Tutup Sementara with note when isTempClosed is true', () => {
    const closedWithNote = getStoreStatus(
      '07:00',
      '20:00',
      '2026-11-09T09:30:00+07:00',
      { isTempClosed: true, tempCloseNote: '  Stok opname pagi  ' }
    );
    expect(closedWithNote.isOpen).toBe(false);
    expect(closedWithNote.isTempClosed).toBe(true);
    expect(closedWithNote.label).toBe('Tutup Sementara');
    expect(closedWithNote.tempCloseNote).toBe('Stok opname pagi');
    expect(closedWithNote.openingTime).toBe('07.00');
    expect(closedWithNote.closingTime).toBe('20.00');

    const closedWithoutNote = getStoreStatus(
      '07:00',
      '20:00',
      '2026-11-09T09:30:00+07:00',
      { isTempClosed: true }
    );
    expect(closedWithoutNote.isOpen).toBe(false);
    expect(closedWithoutNote.isTempClosed).toBe(true);
    expect(closedWithoutNote.label).toBe('Tutup Sementara');
    expect(closedWithoutNote.tempCloseNote).toBeNull();

    const normalOpen = getStoreStatus(
      '07:00',
      '20:00',
      '2026-11-09T09:30:00+07:00',
      { isTempClosed: false, tempCloseNote: 'Catatan lama tidak aktif' }
    );
    expect(normalOpen.isOpen).toBe(true);
    expect(normalOpen.isTempClosed).toBe(false);
    expect(normalOpen.tempCloseNote).toBeNull();
    expect(normalOpen.label).toBe('Buka · 07.00–20.00');
  });
});

