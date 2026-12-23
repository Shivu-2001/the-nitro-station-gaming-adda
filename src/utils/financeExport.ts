import { jsPDF } from 'jspdf';
import { FinanceDatePreset } from '../../shared/types';
import { IST_TIMEZONE, formatDateIN } from './dateFormat';
import { buildXlsxBlob, XlsxSheetInput } from './xlsxWriter';

export { IST_TIMEZONE, formatDateIN };

/**
 * Current YYYY-MM-DD date in Asia/Kolkata timezone
 */
export function getTodayIST(): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: IST_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).formatToParts(new Date());
  const y = parts.find((p) => p.type === 'year')?.value || '2026';
  const m = parts.find((p) => p.type === 'month')?.value || '01';
  const d = parts.find((p) => p.type === 'day')?.value || '01';
  return `${y}-${m}-${d}`;
}

/**
 * Current HH:mm (24h) time in Asia/Kolkata timezone (for time input defaults)
 */
export function getCurrentTimeIST24(): string {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: IST_TIMEZONE,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false
  }).formatToParts(new Date());
  const h = parts.find((p) => p.type === 'hour')?.value || '12';
  const m = parts.find((p) => p.type === 'minute')?.value || '00';
  return `${h}:${m}`;
}

/**
 * Indian Rupee formatter with en-IN lakh/crore grouping (e.g. ₹1,00,000)
 */
export function formatINR(value: number | undefined | null, showSign = false): string {
  const num = Number(value || 0);
  const absFormatted = Math.abs(num).toLocaleString('en-IN', {
    maximumFractionDigits: 2
  });
  if (num < 0) return `-₹${absFormatted}`;
  if (showSign && num > 0) return `+₹${absFormatted}`;
  return `₹${absFormatted}`;
}

/**
 * PDF-safe INR formatter (jsPDF default Helvetica lacks the ₹ glyph, so use "INR " cleanly)
 */
export function formatINRPdf(value: number | undefined | null, showSign = false): string {
  const num = Number(value || 0);
  const absFormatted = Math.abs(num).toLocaleString('en-IN', {
    maximumFractionDigits: 2
  });
  if (num < 0) return `-INR ${absFormatted}`;
  if (showSign && num > 0) return `+INR ${absFormatted}`;
  return `INR ${absFormatted}`;
}

/**
 * 12-hour time display in Asia/Kolkata timezone (e.g. 11:30 AM)
 */
export function formatTime12hIN(timeOrIso?: string): string {
  if (!timeOrIso) return '—';
  const hhmmMatch = /^(\d{1,2}):(\d{2})/.exec(timeOrIso.trim());
  if (hhmmMatch && timeOrIso.length <= 8) {
    const h24 = parseInt(hhmmMatch[1], 10);
    const min = hhmmMatch[2];
    const suffix = h24 >= 12 ? 'PM' : 'AM';
    const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
    return `${String(h12).padStart(2, '0')}:${min} ${suffix}`;
  }
  const d = new Date(timeOrIso);
  if (Number.isNaN(d.getTime())) return timeOrIso;
  return d
    .toLocaleTimeString('en-IN', {
      timeZone: IST_TIMEZONE,
      hour: '2-digit',
      minute: '2-digit',
      hour12: true
    })
    .toUpperCase();
}

/**
 * Replaces any embedded YYYY-MM-DD ISO dates in user-facing text or report cells with DD-MM-YYYY
 */
export function normalizeDatesInText(value: string): string {
  if (!value) return value;
  return value.replace(/\b(\d{4})-(\d{2})-(\d{2})\b/g, '$3-$2-$1');
}

/**
 * Indian DD-MM-YYYY, hh:mm AM/PM date+time display in Asia/Kolkata timezone
 */
export function formatDateTimeIN(isoStr?: string): string {
  if (!isoStr) return '—';
  const d = new Date(isoStr);
  if (Number.isNaN(d.getTime())) return normalizeDatesInText(isoStr);
  return `${formatDateIN(isoStr)}, ${formatTime12hIN(isoStr)}`;
}

/**
 * Universal 9-preset date range resolver (Asia/Kolkata)
 */
export function resolveFinanceDatePreset(
  preset: FinanceDatePreset,
  customStart?: string,
  customEnd?: string
): { startDate: string; endDate: string; label: string } {
  const today = getTodayIST();
  const [yStr, mStr, dStr] = today.split('-');
  const y = Number(yStr);
  const m = Number(mStr);
  const d = Number(dStr);

  const fmt = (dt: Date) => {
    const yy = dt.getUTCFullYear();
    const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
    const dd = String(dt.getUTCDate()).padStart(2, '0');
    return `${yy}-${mm}-${dd}`;
  };
  const base = new Date(Date.UTC(y, m - 1, d));

  if (preset === 'today') {
    return { startDate: today, endDate: today, label: `Today (${formatDateIN(today)})` };
  }
  if (preset === 'yesterday') {
    const prev = new Date(base);
    prev.setUTCDate(prev.getUTCDate() - 1);
    const s = fmt(prev);
    return { startDate: s, endDate: s, label: `Yesterday (${formatDateIN(s)})` };
  }
  if (preset === 'last_7_days') {
    const start = new Date(base);
    start.setUTCDate(start.getUTCDate() - 6);
    const s = fmt(start);
    return { startDate: s, endDate: today, label: `Last 7 Days (${formatDateIN(s)} to ${formatDateIN(today)})` };
  }
  if (preset === 'last_30_days') {
    const start = new Date(base);
    start.setUTCDate(start.getUTCDate() - 29);
    const s = fmt(start);
    return { startDate: s, endDate: today, label: `Last 30 Days (${formatDateIN(s)} to ${formatDateIN(today)})` };
  }
  if (preset === 'this_month') {
    const s = `${yStr}-${mStr}-01`;
    return { startDate: s, endDate: today, label: `This Month (${formatDateIN(s)} to ${formatDateIN(today)})` };
  }
  if (preset === 'previous_month') {
    const prevStart = new Date(Date.UTC(y, m - 2, 1));
    const prevEnd = new Date(Date.UTC(y, m - 1, 0));
    const s = fmt(prevStart);
    const e = fmt(prevEnd);
    return { startDate: s, endDate: e, label: `Previous Month (${formatDateIN(s)} to ${formatDateIN(e)})` };
  }
  if (preset === 'this_quarter') {
    const qStartMonth = Math.floor((m - 1) / 3) * 3;
    const qStart = new Date(Date.UTC(y, qStartMonth, 1));
    const s = fmt(qStart);
    return { startDate: s, endDate: today, label: `This Quarter (Q${Math.floor((m - 1) / 3) + 1}: ${formatDateIN(s)} to ${formatDateIN(today)})` };
  }
  if (preset === 'this_year') {
    const fyStartYear = m >= 4 ? y : y - 1;
    const s = `${fyStartYear}-04-01`;
    return { startDate: s, endDate: today, label: `This Year (${formatDateIN(s)} to ${formatDateIN(today)})` };
  }

  const s = customStart || today;
  const e = customEnd || today;
  return {
    startDate: s <= e ? s : e,
    endDate: s <= e ? e : s,
    label: `Custom (${formatDateIN(s <= e ? s : e)} to ${formatDateIN(s <= e ? e : s)})`
  };
}

function sanitizeSpreadsheetFormula(str: string): string {
  if (!str) return str;
  const first = str[0];
  if (first === '=' || first === '+' || first === '@' || first === '\t' || first === '\r') {
    return `'${str}`;
  }
  // Allow plain negative numbers / negative currency (e.g. "-500", "-₹1,200.50", "-INR 500"), neutralize formulas like "-2+3" or "-cmd|..."
  if (first === '-' && str.length > 1 && !/^-(?:₹|INR\s)?\d[\d,]*(?:\.\d+)?%?$/.test(str)) {
    return `'${str}`;
  }
  return str;
}

function escapeCsvCell(val: string | number | null | undefined): string {
  const normalized = typeof val === 'string' ? normalizeDatesInText(val) : String(val ?? '');
  const str = typeof val === 'string' ? sanitizeSpreadsheetFormula(normalized) : normalized;
  if (str.includes(',') || str.includes('"') || str.includes('\n') || str.includes('\r')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function escapeHtml(val: string | number | null | undefined): string {
  const raw = typeof val === 'string' ? normalizeDatesInText(val) : String(val ?? '');
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export interface ExportTableSection {
  title: string;
  headers: string[];
  rows: Array<Array<string | number>>;
}

export interface ExportReportMeta {
  title: string;
  subtitle?: string;
  dateRangeLabel?: string;
  generatedBy?: string;
  summaryKPIs?: Array<{ label: string; value: string }>;
}

export interface ExportColumn<T = any> {
  key: string;
  label: string;
  format?: (val: any, row: T) => string | number;
}

function buildSectionsFromMetaAndRows<T>(
  meta: ExportReportMeta,
  columns: ExportColumn<T>[],
  rows: T[]
): ExportTableSection[] {
  const sections: ExportTableSection[] = [];
  if (meta.summaryKPIs && meta.summaryKPIs.length > 0) {
    sections.push({
      title: 'Executive Summary',
      headers: ['Metric', 'Value'],
      rows: meta.summaryKPIs.map((k) => [k.label, k.value])
    });
  }
  sections.push({
    title: meta.title,
    headers: columns.map((c) => c.label),
    rows: rows.map((row: any) =>
      columns.map((col) => {
        const raw = row?.[col.key];
        const formatted = col.format ? col.format(raw, row) : raw ?? '';
        return typeof formatted === 'number' || typeof formatted === 'string' ? formatted : String(formatted ?? '');
      })
    )
  });
  return sections;
}

/**
 * Download RFC-4180 UTF-8 CSV (with BOM for Excel INR ₹ compatibility)
 */
export function exportToCSV(
  filenameBase: string,
  documentTitle: string,
  subtitle: string,
  sections: ExportTableSection[],
  generatedBy?: string
): void;
export function exportToCSV<T>(
  filenameBase: string,
  meta: ExportReportMeta,
  columns: ExportColumn<T>[],
  rows: T[]
): void;
export function exportToCSV(
  filenameBase: string,
  titleOrMeta: string | ExportReportMeta,
  subtitleOrColumns: string | ExportColumn[],
  sectionsOrRows: ExportTableSection[] | any[],
  generatedBy = 'Administrator'
): void {
  let documentTitle: string;
  let subtitle: string;
  let sections: ExportTableSection[];
  let author = generatedBy;

  if (typeof titleOrMeta === 'object') {
    documentTitle = titleOrMeta.title;
    subtitle = [titleOrMeta.dateRangeLabel, titleOrMeta.subtitle].filter(Boolean).join(' · ');
    sections = buildSectionsFromMetaAndRows(titleOrMeta, subtitleOrColumns as ExportColumn[], sectionsOrRows as any[]);
    author = titleOrMeta.generatedBy || 'Administrator';
  } else {
    documentTitle = titleOrMeta;
    subtitle = subtitleOrColumns as string;
    sections = sectionsOrRows as ExportTableSection[];
  }

  const lines: string[] = [
    [escapeCsvCell('THE NITRO STATION – GAMING ADDA'), escapeCsvCell(documentTitle)].join(','),
    [escapeCsvCell('Date Range / Context'), escapeCsvCell(subtitle)].join(','),
    [escapeCsvCell('Generated At (IST)'), escapeCsvCell(formatDateTimeIN(new Date().toISOString()))].join(','),
    [escapeCsvCell('Generated By'), escapeCsvCell(author)].join(','),
    ''
  ];

  sections.forEach((sec) => {
    lines.push(escapeCsvCell(sec.title));
    lines.push(sec.headers.map(escapeCsvCell).join(','));
    sec.rows.forEach((row) => {
      lines.push(row.map(escapeCsvCell).join(','));
    });
    lines.push('');
  });

  const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  triggerBlobDownload(blob, `${filenameBase}.csv`);
}

/**
 * Download formatted Excel workbook (.xls SpreadsheetML/HTML table supported natively by Excel, Numbers & Sheets)
 */
export function exportToExcel(
  filenameBase: string,
  documentTitle: string,
  subtitle: string,
  sections: ExportTableSection[],
  generatedBy?: string
): void;
export function exportToExcel<T>(
  filenameBase: string,
  meta: ExportReportMeta,
  columns: ExportColumn<T>[],
  rows: T[]
): void;
export function exportToExcel(
  filenameBase: string,
  titleOrMeta: string | ExportReportMeta,
  subtitleOrColumns: string | ExportColumn[],
  sectionsOrRows: ExportTableSection[] | any[],
  generatedBy = 'Administrator'
): void {
  let documentTitle: string;
  let subtitle: string;
  let sections: ExportTableSection[];
  let author = generatedBy;

  if (typeof titleOrMeta === 'object') {
    documentTitle = titleOrMeta.title;
    subtitle = [titleOrMeta.dateRangeLabel, titleOrMeta.subtitle].filter(Boolean).join(' · ');
    sections = buildSectionsFromMetaAndRows(titleOrMeta, subtitleOrColumns as ExportColumn[], sectionsOrRows as any[]);
    author = titleOrMeta.generatedBy || 'Administrator';
  } else {
    documentTitle = titleOrMeta;
    subtitle = subtitleOrColumns as string;
    sections = sectionsOrRows as ExportTableSection[];
  }

  const contextLine = `THE NITRO STATION – GAMING ADDA | ${documentTitle} | ${subtitle} | Generated: ${formatDateTimeIN(
    new Date().toISOString()
  )} | By: ${author}`;

  const sheets: XlsxSheetInput[] = sections.map((sec) => ({
    name: sec.title,
    title: sec.title,
    subtitle: contextLine,
    headers: sec.headers.map((h) => normalizeDatesInText(String(h ?? ''))),
    rows: sec.rows.map((row) =>
      row.map((cell) => (typeof cell === 'string' ? normalizeDatesInText(cell) : cell))
    )
  }));

  const blob = buildXlsxBlob(sheets);
  triggerBlobDownload(blob, `${filenameBase}.xlsx`);
}

/**
 * Download formatted PDF statement via jsPDF
 */
export function exportToPDF(
  filenameBase: string,
  documentTitle: string,
  subtitle: string,
  sections: ExportTableSection[],
  generatedBy?: string,
  footerNote?: string
): void;
export function exportToPDF<T>(
  meta: ExportReportMeta,
  columns: ExportColumn<T>[],
  rows: T[]
): void;
export function exportToPDF(
  arg1: string | ExportReportMeta,
  arg2: string | ExportColumn[],
  arg3: string | any[],
  arg4?: ExportTableSection[],
  arg5 = 'Administrator',
  arg6 = 'Operational financial report — The Nitro Station, Vidyanagar, Hubli (Amounts in INR)'
): void {
  let filenameBase: string;
  let documentTitle: string;
  let subtitle: string;
  let sections: ExportTableSection[];
  let author = arg5;
  const footerNote = arg6;

  if (typeof arg1 === 'object') {
    documentTitle = arg1.title;
    filenameBase = arg1.title.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') || 'nitro_report';
    subtitle = [arg1.dateRangeLabel, arg1.subtitle].filter(Boolean).join(' | ');
    sections = buildSectionsFromMetaAndRows(arg1, arg2 as ExportColumn[], arg3 as any[]);
    author = arg1.generatedBy || 'Administrator';
  } else {
    filenameBase = arg1;
    documentTitle = arg2 as string;
    subtitle = arg3 as string;
    sections = arg4 || [];
  }

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 14;
  const usableWidth = pageWidth - margin * 2;
  let y = 16;

  const ensureSpace = (needed: number) => {
    if (y + needed > pageHeight - 16) {
      doc.addPage();
      y = 16;
    }
  };

  // Header band
  doc.setFillColor(15, 23, 42);
  doc.rect(margin, y - 5, usableWidth, 24, 'F');
  doc.setTextColor(250, 204, 21);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text('THE NITRO STATION - GAMING ADDA', margin + 4, y + 2);
  doc.setTextColor(248, 250, 252);
  doc.setFontSize(10);
  doc.text(normalizeDatesInText(documentTitle).replace(/₹/g, 'INR '), margin + 4, y + 8);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(203, 213, 225);
  doc.text(
    `${normalizeDatesInText(subtitle).replace(/₹/g, 'INR ').slice(0, 82)}  |  ${formatDateTimeIN(new Date().toISOString())}  |  By: ${author}`,
    margin + 4,
    y + 14
  );
  y += 26;

  sections.forEach((sec) => {
    ensureSpace(16);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(15, 23, 42);
    doc.text(normalizeDatesInText(sec.title).replace(/₹/g, 'INR '), margin, y);
    y += 4;

    const colCount = Math.max(1, sec.headers.length);
    const colWidth = usableWidth / colCount;
    const maxChars = Math.max(10, Math.floor(colWidth * 1.9));

    // Header row
    doc.setFillColor(241, 245, 249);
    doc.rect(margin, y, usableWidth, 7, 'F');
    doc.setFontSize(7.5);
    doc.setTextColor(51, 65, 85);
    sec.headers.forEach((h, idx) => {
      const txt = normalizeDatesInText(String(h)).replace(/₹/g, 'INR ').slice(0, maxChars);
      doc.text(txt, margin + idx * colWidth + 1.5, y + 4.8);
    });
    y += 7;

    // Data rows
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(15, 23, 42);
    sec.rows.forEach((row, rIdx) => {
      ensureSpace(7);
      if (rIdx % 2 === 1) {
        doc.setFillColor(248, 250, 252);
        doc.rect(margin, y, usableWidth, 6.5, 'F');
      }
      row.forEach((cell, idx) => {
        const clean = normalizeDatesInText(String(cell ?? '')).replace(/₹/g, 'INR ');
        const clipped = clean.length > maxChars ? `${clean.slice(0, maxChars - 2)}..` : clean;
        doc.text(clipped, margin + idx * colWidth + 1.5, y + 4.4);
      });
      doc.setDrawColor(226, 232, 240);
      doc.line(margin, y + 6.5, margin + usableWidth, y + 6.5);
      y += 6.5;
    });

    y += 6;
  });

  // Footer
  ensureSpace(10);
  doc.setFont('helvetica', 'italic');
  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  doc.text(footerNote, margin, pageHeight - 9);

  doc.save(`${filenameBase}.pdf`);
}
