/**
 * Ekspor CSV UTF-8 BOM murni browser tanpa library eksternal.
 */

export const UTF8_BOM = '\uFEFF';

/**
 * Escape satu sel CSV sesuai RFC 4180.
 */
export function escapeCsvCell(value, delimiter = ',') {
  if (value === null || value === undefined) {
    return '';
  }

  const raw =
    value instanceof Date
      ? Number.isNaN(value.getTime())
        ? ''
        : value.toISOString()
      : String(value);

  const needsQuote =
    raw.includes(delimiter) ||
    raw.includes('"') ||
    raw.includes('\n') ||
    raw.includes('\r');

  if (!needsQuote) {
    return raw;
  }

  return `"${raw.replace(/"/g, '""')}"`;
}

function normalizeColumn(col, idx) {
  if (typeof col === 'string') {
    return { key: col, label: col, getValue: null };
  }
  const key = col?.key !== undefined && col?.key !== null ? String(col.key) : String(idx);
  const label = col?.label !== undefined && col?.label !== null ? String(col.label) : key;
  const getValue = typeof col?.getValue === 'function' ? col.getValue : null;
  return { key, label, getValue };
}

/**
 * Susun string CSV lengkap (opsional UTF-8 BOM di awal agar Excel membaca karakter UTF-8 dengan benar).
 */
export function buildCsvContent({
  columns = [],
  rows = [],
  includeBom = true,
  delimiter = ',',
} = {}) {
  const safeColumns = Array.isArray(columns) ? columns.map(normalizeColumn) : [];
  const safeRows = Array.isArray(rows) ? rows : [];

  const headerLine = safeColumns
    .map((col) => escapeCsvCell(col.label, delimiter))
    .join(delimiter);

  const dataLines = safeRows.map((row, rowIndex) =>
    safeColumns
      .map((col, colIndex) => {
        let cellValue;
        if (col.getValue) {
          cellValue = col.getValue(row, rowIndex);
        } else if (Array.isArray(row)) {
          cellValue = row[colIndex];
        } else if (row && typeof row === 'object') {
          cellValue = row[col.key];
        } else {
          cellValue = '';
        }
        return escapeCsvCell(cellValue, delimiter);
      })
      .join(delimiter)
  );

  const body = safeColumns.length > 0 ? [headerLine, ...dataLines].join('\r\n') : '';
  return includeBom ? `${UTF8_BOM}${body}` : body;
}

/**
 * Bersihkan nama file agar aman diunduh di browser Windows/macOS/Linux dan selalu berakhiran .csv.
 */
export function sanitizeCsvFilename(filename, fallback = 'laporan.csv') {
  const raw = String(filename ?? '')
    .trim()
    .replace(/[\\/:*?"<>|]+/g, '-')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '');

  const base = raw || fallback;
  return base.toLowerCase().endsWith('.csv') ? base : `${base}.csv`;
}

/**
 * Unduh data sebagai file CSV UTF-8 BOM di browser.
 */
export function downloadCsv({
  filename = 'laporan.csv',
  columns = [],
  rows = [],
  includeBom = true,
  delimiter = ',',
  doc = null,
  urlApi = null,
} = {}) {
  const safeName = sanitizeCsvFilename(filename);
  const content = buildCsvContent({ columns, rows, includeBom, delimiter });

  const targetDoc = doc || (typeof document !== 'undefined' ? document : null);
  const targetUrl = urlApi || (typeof URL !== 'undefined' ? URL : null);

  if (
    targetDoc &&
    typeof Blob !== 'undefined' &&
    targetUrl &&
    typeof targetUrl.createObjectURL === 'function'
  ) {
    const blob = new Blob([content], { type: 'text/csv;charset=utf-8;' });
    const objectUrl = targetUrl.createObjectURL(blob);
    const link = targetDoc.createElement('a');
    link.setAttribute('href', objectUrl);
    link.setAttribute('download', safeName);
    if (link.style) {
      link.style.display = 'none';
    }
    targetDoc.body?.appendChild(link);
    link.click();
    targetDoc.body?.removeChild(link);
    if (typeof targetUrl.revokeObjectURL === 'function') {
      targetUrl.revokeObjectURL(objectUrl);
    }
    return { filename: safeName, content, downloaded: true };
  }

  return { filename: safeName, content, downloaded: false };
}
