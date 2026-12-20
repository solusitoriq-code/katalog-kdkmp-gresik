import { formatTime } from './format';

export const WEEK_DAYS = [
  { key: 'mon', label: 'Senin', shortLabel: 'Sen' },
  { key: 'tue', label: 'Selasa', shortLabel: 'Sel' },
  { key: 'wed', label: 'Rabu', shortLabel: 'Rab' },
  { key: 'thu', label: 'Kamis', shortLabel: 'Kam' },
  { key: 'fri', label: 'Jumat', shortLabel: 'Jum' },
  { key: 'sat', label: 'Sabtu', shortLabel: 'Sab' },
  { key: 'sun', label: 'Minggu', shortLabel: 'Min' },
];

const WEEKDAY_SHORT_MAP = {
  Mon: 'mon',
  Tue: 'tue',
  Wed: 'wed',
  Thu: 'thu',
  Fri: 'fri',
  Sat: 'sat',
  Sun: 'sun',
};

const JAKARTA_HOUR_MINUTE_FORMATTER = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Jakarta',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

const JAKARTA_WEEKDAY_FORMATTER = new Intl.DateTimeFormat('en-US', {
  timeZone: 'Asia/Jakarta',
  weekday: 'short',
});

export function normalizeClockTime(timeStr, fallback = '07:00') {
  if (typeof timeStr !== 'string') return fallback;
  const trimmed = timeStr.trim();
  const match = trimmed.match(/^(\d{1,2})[:.](\d{1,2})(?::\d{1,2})?$/);
  if (!match) return fallback;

  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (
    !Number.isInteger(hours) ||
    !Number.isInteger(minutes) ||
    hours < 0 ||
    hours > 23 ||
    minutes < 0 ||
    minutes > 59
  ) {
    return fallback;
  }

  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}

export function isValidClockTime(timeStr) {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(String(timeStr ?? '').trim());
}

export function parseTimeToMinutes(timeStr, fallbackMinutes = 0) {
  if (typeof timeStr !== 'string') return fallbackMinutes;
  const trimmed = timeStr.trim();
  const match = trimmed.match(/^(\d{1,2})[:.](\d{1,2})(?::\d{1,2})?$/);
  if (!match) return fallbackMinutes;

  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (
    !Number.isInteger(hours) ||
    !Number.isInteger(minutes) ||
    hours < 0 ||
    hours > 23 ||
    minutes < 0 ||
    minutes > 59
  ) {
    return fallbackMinutes;
  }

  return hours * 60 + minutes;
}

export function getJakartaMinutes(now = new Date()) {
  if (typeof now === 'string') {
    const trimmed = now.trim();
    if (/^\d{1,2}[:.]\d{1,2}(?::\d{1,2})?$/.test(trimmed)) {
      return parseTimeToMinutes(trimmed, 0);
    }
  }

  const dateObj = now instanceof Date ? now : new Date(now);
  if (Number.isNaN(dateObj.getTime())) {
    return getJakartaMinutes(new Date());
  }

  const parts = JAKARTA_HOUR_MINUTE_FORMATTER.formatToParts(dateObj);
  const rawHour = parts.find((p) => p.type === 'hour')?.value || '00';
  const hour = rawHour === '24' ? 0 : Number(rawHour);
  const minute = Number(parts.find((p) => p.type === 'minute')?.value || '00');
  return hour * 60 + minute;
}

export function getJakartaDayKey(now = new Date()) {
  if (typeof now === 'string') {
    const trimmed = now.trim();
    if (/^\d{1,2}[:.]\d{1,2}(?::\d{1,2})?$/.test(trimmed)) {
      return getJakartaDayKey(new Date());
    }
  }

  const dateObj = now instanceof Date ? now : new Date(now);
  if (Number.isNaN(dateObj.getTime())) {
    return getJakartaDayKey(new Date());
  }

  const weekday = JAKARTA_WEEKDAY_FORMATTER.format(dateObj);
  return WEEKDAY_SHORT_MAP[weekday] || 'mon';
}

export function createDefaultOperatingHours(
  fallbackOpening = '07:00',
  fallbackClosing = '20:00'
) {
  const safeOpen = normalizeClockTime(String(fallbackOpening ?? ''), '07:00');
  const safeClose = normalizeClockTime(String(fallbackClosing ?? ''), '20:00');
  const schedule = {};
  for (const day of WEEK_DAYS) {
    schedule[day.key] = {
      is_open: true,
      open: safeOpen,
      close: safeClose,
    };
  }
  return schedule;
}

export function normalizeOperatingHours(
  rawOperatingHours,
  fallbackOpening = '07:00',
  fallbackClosing = '20:00'
) {
  const safeOpen = normalizeClockTime(String(fallbackOpening ?? ''), '07:00');
  const safeClose = normalizeClockTime(String(fallbackClosing ?? ''), '20:00');

  let source = rawOperatingHours;
  if (typeof source === 'string') {
    try {
      source = JSON.parse(source);
    } catch {
      source = null;
    }
  }
  const hasSource = Boolean(source && typeof source === 'object' && !Array.isArray(source));

  const out = {};
  WEEK_DAYS.forEach((day, idx) => {
    const rawDay = hasSource
      ? source[day.key] ?? source[String(idx + 1)] ?? null
      : null;
    const hasDayObj = Boolean(rawDay && typeof rawDay === 'object' && !Array.isArray(rawDay));
    const isOpen =
      hasDayObj && rawDay.is_open !== undefined ? Boolean(rawDay.is_open) : true;
    const open = hasDayObj
      ? normalizeClockTime(String(rawDay.open ?? ''), safeOpen)
      : safeOpen;
    const close = hasDayObj
      ? normalizeClockTime(String(rawDay.close ?? ''), safeClose)
      : safeClose;

    out[day.key] = {
      is_open: isOpen,
      open,
      close,
    };
  });

  return out;
}

export function deriveSummaryHoursFromOperatingHours(
  rawOperatingHours,
  fallbackOpening = '07:00',
  fallbackClosing = '20:00'
) {
  const schedule = normalizeOperatingHours(
    rawOperatingHours,
    fallbackOpening,
    fallbackClosing
  );
  const firstOpenDay = WEEK_DAYS.find((day) => schedule[day.key]?.is_open);
  if (firstOpenDay) {
    return {
      opening_hour: schedule[firstOpenDay.key].open,
      closing_hour: schedule[firstOpenDay.key].close,
    };
  }
  return {
    opening_hour: schedule.mon?.open || normalizeClockTime(String(fallbackOpening ?? ''), '07:00'),
    closing_hour: schedule.mon?.close || normalizeClockTime(String(fallbackClosing ?? ''), '20:00'),
  };
}

export function validateOperatingHours(rawOperatingHours) {
  if (!rawOperatingHours || typeof rawOperatingHours !== 'object' || Array.isArray(rawOperatingHours)) {
    return { isValid: false, error: 'Jadwal operasional per hari tidak valid.' };
  }

  for (const day of WEEK_DAYS) {
    const entry = rawOperatingHours[day.key];
    if (!entry || typeof entry !== 'object') {
      return { isValid: false, error: `Jadwal hari ${day.label} belum lengkap.` };
    }
    if (!isValidClockTime(entry.open)) {
      return { isValid: false, error: `Format jam buka hari ${day.label} tidak valid.` };
    }
    if (!isValidClockTime(entry.close)) {
      return { isValid: false, error: `Format jam tutup hari ${day.label} tidak valid.` };
    }
  }

  return { isValid: true, error: null };
}

export function hasVillageScheduleConfig(village) {
  if (!village || typeof village !== 'object') return false;
  return Boolean(
    village.is_temp_closed !== undefined ||
      village.operating_hours != null ||
      village.opening_hour ||
      village.closing_hour
  );
}

export function formatOperatingScheduleSummary(
  rawOperatingHours,
  fallbackOpening = '07:00',
  fallbackClosing = '20:00'
) {
  const schedule = normalizeOperatingHours(
    rawOperatingHours,
    fallbackOpening,
    fallbackClosing
  );
  const openDays = WEEK_DAYS.filter((day) => schedule[day.key]?.is_open);
  if (openDays.length === 0) {
    return 'Jam Buka: Tutup';
  }

  const firstHours = `${schedule[openDays[0].key].open}-${schedule[openDays[0].key].close}`;
  const allOpenShareHours = openDays.every(
    (day) => `${schedule[day.key].open}-${schedule[day.key].close}` === firstHours
  );

  if (openDays.length === 7 && allOpenShareHours) {
    const openStr = formatTime(schedule.mon.open);
    const closeStr = formatTime(schedule.mon.close);
    return `Jam Buka: ${openStr}–${closeStr} WIB`;
  }

  if (allOpenShareHours) {
    const openStr = formatTime(schedule[openDays[0].key].open);
    const closeStr = formatTime(schedule[openDays[0].key].close);
    const openIndices = openDays.map((d) => WEEK_DAYS.findIndex((w) => w.key === d.key));
    const isContiguous = openIndices.every(
      (idx, pos) => pos === 0 || idx === openIndices[pos - 1] + 1
    );
    const dayRange =
      isContiguous && openDays.length > 1
        ? `${openDays[0].shortLabel}–${openDays[openDays.length - 1].shortLabel}`
        : openDays.map((d) => d.shortLabel).join(', ');
    return `Jam Buka: ${dayRange} ${openStr}–${closeStr} WIB`;
  }

  const firstOpen = openDays[0];
  return `Jam Buka: ${firstOpen.shortLabel} ${formatTime(schedule[firstOpen.key].open)}–${formatTime(schedule[firstOpen.key].close)} WIB`;
}

export function getStoreStatus(
  opening = '07:00',
  closing = '20:00',
  now = new Date(),
  options = {}
) {
  const {
    isTempClosed = false,
    tempCloseNote = null,
    operatingHours = null,
    dayKey: overrideDayKey = null,
  } = options || {};

  const safeOpening = normalizeClockTime(String(opening || '07:00'), '07:00');
  const safeClosing = normalizeClockTime(String(closing || '20:00'), '20:00');
  const schedule = normalizeOperatingHours(
    operatingHours,
    safeOpening,
    safeClosing
  );

  const resolvedDayKey =
    overrideDayKey && WEEK_DAYS.some((d) => d.key === overrideDayKey)
      ? overrideDayKey
      : getJakartaDayKey(now);
  const todayIndex = Math.max(
    0,
    WEEK_DAYS.findIndex((d) => d.key === resolvedDayKey)
  );
  const todayMeta = WEEK_DAYS[todayIndex];
  const prevMeta = WEEK_DAYS[(todayIndex + 6) % 7];

  const todayEntry = schedule[todayMeta.key];
  const prevEntry = schedule[prevMeta.key];
  const todayOpeningTime = formatTime(todayEntry.open);
  const todayClosingTime = formatTime(todayEntry.close);

  if (isTempClosed) {
    const cleanNote = String(tempCloseNote ?? '').trim() || null;
    return {
      isOpen: false,
      isTempClosed: true,
      isClosedToday: !todayEntry.is_open,
      todayKey: todayMeta.key,
      todayDayLabel: todayMeta.label,
      todayEntry,
      schedule,
      label: 'Tutup',
      tempCloseNote: cleanNote,
      openingTime: todayOpeningTime,
      closingTime: todayClosingTime,
      nextOpenTime: null,
      nextOpenDayLabel: null,
    };
  }

  const currentMinutes = getJakartaMinutes(now);

  // Cek apakah masih masuk jam operasional hari sebelumnya yang melewati tengah malam
  if (prevEntry.is_open) {
    const prevOpenMin = parseTimeToMinutes(prevEntry.open, 7 * 60);
    const prevCloseMin = parseTimeToMinutes(prevEntry.close, 20 * 60);
    if (prevOpenMin > prevCloseMin && currentMinutes < prevCloseMin) {
      const prevOpenTime = formatTime(prevEntry.open);
      const prevCloseTime = formatTime(prevEntry.close);
      return {
        isOpen: true,
        isTempClosed: false,
        isClosedToday: false,
        todayKey: todayMeta.key,
        todayDayLabel: todayMeta.label,
        todayEntry: prevEntry,
        schedule,
        label: `Buka · ${prevOpenTime}–${prevCloseTime}`,
        tempCloseNote: null,
        openingTime: prevOpenTime,
        closingTime: prevCloseTime,
        nextOpenTime: null,
        nextOpenDayLabel: null,
      };
    }
  }

  const openMinutes = parseTimeToMinutes(todayEntry.open, 7 * 60);
  const closeMinutes = parseTimeToMinutes(todayEntry.close, 20 * 60);

  let isOpen = false;
  if (todayEntry.is_open) {
    if (openMinutes === closeMinutes) {
      isOpen = true;
    } else if (openMinutes < closeMinutes) {
      isOpen = currentMinutes >= openMinutes && currentMinutes < closeMinutes;
    } else {
      isOpen = currentMinutes >= openMinutes;
    }
  }

  if (isOpen) {
    return {
      isOpen: true,
      isTempClosed: false,
      isClosedToday: false,
      todayKey: todayMeta.key,
      todayDayLabel: todayMeta.label,
      todayEntry,
      schedule,
      label: `Buka · ${todayOpeningTime}–${todayClosingTime}`,
      tempCloseNote: null,
      openingTime: todayOpeningTime,
      closingTime: todayClosingTime,
      nextOpenTime: null,
      nextOpenDayLabel: null,
    };
  }

  // Hitung jadwal buka berikutnya
  let nextOpenTime = null;
  let nextOpenDayLabel = null;
  let label = 'Tutup';

  if (todayEntry.is_open && currentMinutes < openMinutes) {
    nextOpenTime = todayOpeningTime;
    nextOpenDayLabel = null;
    label = `Tutup · Buka ${nextOpenTime}`;
  } else {
    for (let offset = 1; offset <= 7; offset += 1) {
      const candidateMeta = WEEK_DAYS[(todayIndex + offset) % 7];
      const candidateEntry = schedule[candidateMeta.key];
      if (candidateEntry?.is_open) {
        nextOpenTime = formatTime(candidateEntry.open);
        if (offset === 1 && todayEntry.is_open) {
          nextOpenDayLabel = null;
          label = `Tutup · Buka ${nextOpenTime}`;
        } else {
          nextOpenDayLabel = candidateMeta.label;
          label = `Tutup · Buka ${nextOpenDayLabel} ${nextOpenTime}`;
        }
        break;
      }
    }
  }

  return {
    isOpen: false,
    isTempClosed: false,
    isClosedToday: !todayEntry.is_open,
    todayKey: todayMeta.key,
    todayDayLabel: todayMeta.label,
    todayEntry,
    schedule,
    label,
    tempCloseNote: null,
    openingTime: todayOpeningTime,
    closingTime: todayClosingTime,
    nextOpenTime,
    nextOpenDayLabel,
  };
}

export function getVillageStoreStatus(village, now = new Date(), options = {}) {
  return getStoreStatus(
    village?.opening_hour,
    village?.closing_hour,
    now,
    {
      isTempClosed: Boolean(village?.is_temp_closed),
      tempCloseNote: village?.temp_close_note ?? null,
      operatingHours: village?.operating_hours ?? null,
      ...options,
    }
  );
}

export function getStoreClosedNoticeInfo(village, now = new Date()) {
  if (!hasVillageScheduleConfig(village)) {
    return {
      isClosed: false,
      isTempClosed: false,
      tempCloseNote: null,
      nextOpenTime: null,
      nextOpenDayLabel: null,
      message: '',
      storeStatus: null,
    };
  }

  const storeStatus = getVillageStoreStatus(village, now);
  if (storeStatus.isOpen) {
    return {
      isClosed: false,
      isTempClosed: false,
      tempCloseNote: null,
      nextOpenTime: null,
      nextOpenDayLabel: null,
      message: '',
      storeStatus,
    };
  }

  let message = 'Koperasi sedang tutup.';
  if (storeStatus.isTempClosed) {
    message = storeStatus.tempCloseNote
      ? `Tutup: ${storeStatus.tempCloseNote}`
      : 'Koperasi sedang tutup.';
  } else if (storeStatus.nextOpenTime) {
    const nextLabel = storeStatus.nextOpenDayLabel
      ? `${storeStatus.nextOpenDayLabel} ${storeStatus.nextOpenTime}`
      : storeStatus.nextOpenTime;
    message = `Koperasi tutup. Buka kembali ${nextLabel} WIB.`;
  }

  return {
    isClosed: true,
    isTempClosed: storeStatus.isTempClosed,
    tempCloseNote: storeStatus.tempCloseNote,
    nextOpenTime: storeStatus.nextOpenTime,
    nextOpenDayLabel: storeStatus.nextOpenDayLabel,
    message,
    storeStatus,
  };
}
