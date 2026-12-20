import { describe, it, expect } from 'vitest';
import {
  createDefaultOperatingHours,
  formatOperatingScheduleSummary,
  getStoreClosedNoticeInfo,
  getStoreStatus,
  getVillageStoreStatus,
} from './storeHours';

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

  it('forces Tutup with note when isTempClosed is true even inside opening hours', () => {
    const closedWithNote = getStoreStatus(
      '07:00',
      '20:00',
      '2026-11-09T09:30:00+07:00',
      { isTempClosed: true, tempCloseNote: '  Stok opname pagi  ' }
    );
    expect(closedWithNote.isOpen).toBe(false);
    expect(closedWithNote.isTempClosed).toBe(true);
    expect(closedWithNote.label).toBe('Tutup');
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
    expect(closedWithoutNote.label).toBe('Tutup');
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

  it('supports per-day operating_hours, closed days, overnight carry-over, and manual Tutup override', () => {
    const operatingHours = {
      ...createDefaultOperatingHours('08:00', '17:00'),
      sat: { is_open: true, open: '16:00', close: '01:00' },
      sun: { is_open: false, open: '08:00', close: '17:00' },
      mon: { is_open: true, open: '07:30', close: '19:00' },
    };

    // Senin 08:00 WIB -> Buka jadwal Senin 07.30-19.00
    const mondayOpen = getStoreStatus('07:00', '20:00', '2026-12-21T08:00:00+07:00', {
      operatingHours,
    });
    expect(mondayOpen.isOpen).toBe(true);
    expect(mondayOpen.todayKey).toBe('mon');
    expect(mondayOpen.label).toBe('Buka · 07.30–19.00');

    // Minggu 00:30 WIB -> masih buka dari limpahan jadwal Sabtu 16:00-01:00
    const sundayOvernight = getStoreStatus('07:00', '20:00', '2026-12-20T00:30:00+07:00', {
      operatingHours,
    });
    expect(sundayOvernight.isOpen).toBe(true);
    expect(sundayOvernight.label).toBe('Buka · 16.00–01.00');

    // Minggu 10:00 WIB -> libur (sun.is_open = false), buka berikutnya Senin 07.30
    const sundayHoliday = getStoreStatus('07:00', '20:00', '2026-12-20T10:00:00+07:00', {
      operatingHours,
    });
    expect(sundayHoliday.isOpen).toBe(false);
    expect(sundayHoliday.isClosedToday).toBe(true);
    expect(sundayHoliday.nextOpenDayLabel).toBe('Senin');
    expect(sundayHoliday.nextOpenTime).toBe('07.30');
    expect(sundayHoliday.label).toBe('Tutup · Buka Senin 07.30');

    // Sabtu 17:00 WIB saat is_temp_closed = true -> tetap dianggap Tutup
    const forcedClosed = getVillageStoreStatus(
      {
        opening_hour: '07:00',
        closing_hour: '20:00',
        operating_hours: operatingHours,
        is_temp_closed: true,
        temp_close_note: 'Sedang rapat pengurus',
      },
      '2026-12-19T17:00:00+07:00'
    );
    expect(forcedClosed.isOpen).toBe(false);
    expect(forcedClosed.label).toBe('Tutup');

    const closedNotice = getStoreClosedNoticeInfo(
      {
        opening_hour: '07:00',
        closing_hour: '20:00',
        operating_hours: operatingHours,
        is_temp_closed: false,
      },
      '2026-12-20T10:00:00+07:00'
    );
    expect(closedNotice.isClosed).toBe(true);
    expect(closedNotice.message).toBe('Koperasi tutup. Buka kembali Senin 07.30 WIB.');

    const uniformSummary = formatOperatingScheduleSummary(
      createDefaultOperatingHours('06:30', '21:30'),
      '06:30',
      '21:30'
    );
    expect(uniformSummary).toBe('Jam Buka: 06.30–21.30 WIB');

    const monSatSummary = formatOperatingScheduleSummary({
      ...createDefaultOperatingHours('08:00', '17:00'),
      sun: { is_open: false, open: '08:00', close: '17:00' },
    });
    expect(monSatSummary).toBe('Jam Buka: Sen–Sab 08.00–17.00 WIB');
  });
});
