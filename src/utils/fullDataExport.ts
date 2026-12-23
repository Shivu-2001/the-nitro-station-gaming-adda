import { jsPDF } from 'jspdf';
import {
  ExportTableSection,
  exportToCSV,
  exportToExcel,
  formatDateIN,
  formatDateTimeIN,
  formatINR,
  formatTime12hIN,
  getTodayIST,
  normalizeDatesInText,
} from './financeExport';

export type FullExportPreset =
  | 'today'
  | 'yesterday'
  | 'this_week'
  | 'last_7_days'
  | 'last_week'
  | 'this_month'
  | 'last_month'
  | 'this_quarter'
  | 'this_year'
  | 'all_time'
  | 'custom';

export type FullExportFormat = 'excel' | 'pdf' | 'csv' | 'json';

export const FULL_EXPORT_PRESETS: Array<{
  id: Exclude<FullExportPreset, 'custom'>;
  label: string;
  hint: string;
}> = [
  { id: 'today', label: 'Today', hint: 'Current day (IST)' },
  { id: 'yesterday', label: 'Yesterday', hint: 'Previous day' },
  { id: 'this_week', label: 'This week', hint: 'Mon to today' },
  { id: 'last_7_days', label: 'Last 7 days', hint: 'Rolling 7 days' },
  { id: 'last_week', label: 'Last week', hint: 'Prev Mon–Sun' },
  { id: 'this_month', label: 'This month', hint: '1st to today' },
  { id: 'last_month', label: 'Last month', hint: 'Full prev month' },
  { id: 'this_quarter', label: 'This quarter', hint: 'Quarter to date' },
  { id: 'this_year', label: 'This year', hint: 'FY Apr to today' },
  { id: 'all_time', label: 'All time', hint: 'Complete history' },
];

function formatUTCDate(dt: Date): string {
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

export function resolveFullExportRange(
  preset: FullExportPreset,
  customStart?: string,
  customEnd?: string
): { startDate: string; endDate: string; label: string; slug: string } {
  const today = getTodayIST();
  const [yStr, mStr, dStr] = today.split('-');
  const y = Number(yStr);
  const m = Number(mStr);
  const d = Number(dStr);
  const base = new Date(Date.UTC(y, m - 1, d));

  if (preset === 'today') {
    return { startDate: today, endDate: today, label: `Today (${formatDateIN(today)})`, slug: 'today' };
  }
  if (preset === 'yesterday') {
    const prev = new Date(base);
    prev.setUTCDate(prev.getUTCDate() - 1);
    const s = formatUTCDate(prev);
    return { startDate: s, endDate: s, label: `Yesterday (${formatDateIN(s)})`, slug: 'yesterday' };
  }
  if (preset === 'this_week') {
    // ISO week starting Monday
    const dayOfWeek = base.getUTCDay(); // 0=Sun..6=Sat
    const diffToMon = dayOfWeek === 0 ? 6 : dayOfWeek - 1;
    const start = new Date(base);
    start.setUTCDate(start.getUTCDate() - diffToMon);
    const s = formatUTCDate(start);
    return {
      startDate: s,
      endDate: today,
      label: `This Week (${formatDateIN(s)} to ${formatDateIN(today)})`,
      slug: 'this_week',
    };
  }
  if (preset === 'last_7_days') {
    const start = new Date(base);
    start.setUTCDate(start.getUTCDate() - 6);
    const s = formatUTCDate(start);
    return {
      startDate: s,
      endDate: today,
      label: `Last 7 Days (${formatDateIN(s)} to ${formatDateIN(today)})`,
      slug: 'last_7_days',
    };
  }
  if (preset === 'last_week') {
    const dayOfWeek = base.getUTCDay();
    const diffToMon = dayOfWeek === 0 ? 6 : dayOfWeek - 1;
    const prevSun = new Date(base);
    prevSun.setUTCDate(prevSun.getUTCDate() - diffToMon - 1);
    const prevMon = new Date(prevSun);
    prevMon.setUTCDate(prevMon.getUTCDate() - 6);
    const s = formatUTCDate(prevMon);
    const e = formatUTCDate(prevSun);
    return {
      startDate: s,
      endDate: e,
      label: `Last Week (${formatDateIN(s)} to ${formatDateIN(e)})`,
      slug: 'last_week',
    };
  }
  if (preset === 'this_month') {
    const s = `${yStr}-${mStr}-01`;
    return {
      startDate: s,
      endDate: today,
      label: `This Month (${formatDateIN(s)} to ${formatDateIN(today)})`,
      slug: 'this_month',
    };
  }
  if (preset === 'last_month') {
    const prevStart = new Date(Date.UTC(y, m - 2, 1));
    const prevEnd = new Date(Date.UTC(y, m - 1, 0));
    const s = formatUTCDate(prevStart);
    const e = formatUTCDate(prevEnd);
    return {
      startDate: s,
      endDate: e,
      label: `Last Month (${formatDateIN(s)} to ${formatDateIN(e)})`,
      slug: 'last_month',
    };
  }
  if (preset === 'this_quarter') {
    const qStartMonth = Math.floor((m - 1) / 3) * 3;
    const qStart = new Date(Date.UTC(y, qStartMonth, 1));
    const s = formatUTCDate(qStart);
    return {
      startDate: s,
      endDate: today,
      label: `This Quarter (${formatDateIN(s)} to ${formatDateIN(today)})`,
      slug: 'this_quarter',
    };
  }
  if (preset === 'this_year') {
    const fyStartYear = m >= 4 ? y : y - 1;
    const s = `${fyStartYear}-04-01`;
    return {
      startDate: s,
      endDate: today,
      label: `This Year FY (${formatDateIN(s)} to ${formatDateIN(today)})`,
      slug: 'this_year',
    };
  }
  if (preset === 'all_time') {
    return {
      startDate: '2000-01-01',
      endDate: today,
      label: `All Time (up to ${formatDateIN(today)})`,
      slug: 'all_time',
    };
  }

  const s = customStart || today;
  const e = customEnd || today;
  const startDate = s <= e ? s : e;
  const endDate = s <= e ? e : s;
  return {
    startDate,
    endDate,
    label: `Custom (${formatDateIN(startDate)} to ${formatDateIN(endDate)})`,
    slug: 'custom',
  };
}

function buildFullExportSections(payload: any): ExportTableSection[] {
  const s = payload?.summary || {};
  const bookings: any[] = Array.isArray(payload?.bookings) ? payload.bookings : [];
  const payments: any[] = Array.isArray(payload?.payments) ? payload.payments : [];
  const offlineRevenues: any[] = Array.isArray(payload?.offlineRevenues) ? payload.offlineRevenues : [];
  const expenses: any[] = Array.isArray(payload?.expenses) ? payload.expenses : [];
  const recurringExpenses: any[] = Array.isArray(payload?.recurringExpenses) ? payload.recurringExpenses : [];
  const dailyClosings: any[] = Array.isArray(payload?.dailyClosings) ? payload.dailyClosings : [];
  const customers: any[] = Array.isArray(payload?.customers) ? payload.customers : [];
  const cancellations: any[] = Array.isArray(payload?.cancellations) ? payload.cancellations : [];
  const waitlist: any[] = Array.isArray(payload?.waitlist) ? payload.waitlist : [];
  const stockMovements: any[] = Array.isArray(payload?.stockMovements) ? payload.stockMovements : [];
  const inventory: any[] = Array.isArray(payload?.inventory) ? payload.inventory : [];
  const referrals: any[] = Array.isArray(payload?.referrals) ? payload.referrals : [];
  const maintenanceTickets: any[] = Array.isArray(payload?.maintenanceTickets) ? payload.maintenanceTickets : [];
  const auditLogs: any[] = Array.isArray(payload?.auditLogs) ? payload.auditLogs : [];

  const stringifyDetails = (val: any): string => {
    if (!val) return '';
    if (typeof val === 'string') return val;
    try {
      return JSON.stringify(val);
    } catch {
      return String(val);
    }
  };

  return [
    {
      title: '1. Executive Summary',
      headers: ['Metric', 'Value'],
      rows: [
        ['Reporting Period', s.periodLabel || ''],
        ['Date Range (IST)', `${formatDateIN(s.startDate)} to ${formatDateIN(s.endDate)}`],
        ['Total Bookings', s.totalBookings ?? bookings.length],
        ['Completed Bookings', s.completedBookings ?? 0],
        ['Cancelled / Rejected', s.cancelledBookings ?? 0],
        ['No-show Bookings', s.noShowBookings ?? 0],
        ['Gaming Revenue', formatINR(s.gamingRevenue)],
        ['Snacks & Drinks Revenue', formatINR(s.snacksRevenue)],
        ['Offline Store Revenue', formatINR(s.offlineRevenueTotal)],
        ['Gross Revenue', formatINR(s.grossRevenue)],
        ['Discounts Given', formatINR(s.discountsTotal)],
        ['Refunds Issued', formatINR(s.refundsTotal)],
        ['Net Revenue', formatINR(s.netRevenue)],
        ['Payments Collected (Gross)', formatINR(s.grossPaymentsCollected)],
        ['Total Active Expenses', formatINR(s.expensesTotal)],
        ['Net Profit / (Loss)', formatINR(s.netProfitLoss)],
        ['Total Customers (Directory)', s.totalCustomers ?? customers.length],
        ['New Customers in Range', s.newCustomersInRange ?? 0],
        ['Payments Records', payments.length],
        ['Offline Revenue Entries', offlineRevenues.length],
        ['Expense Entries', expenses.length],
        ['Recurring Expense Templates', recurringExpenses.length],
        ['Daily Closings', dailyClosings.length],
        ['Waitlist Entries', waitlist.length],
        ['Stock Movements', stockMovements.length],
        ['Inventory Items', inventory.length],
        ['Referrals', referrals.length],
        ['Maintenance Tickets', maintenanceTickets.length],
        ['Audit Log Entries', auditLogs.length],
      ],
    },
    {
      title: `2. Bookings (${bookings.length})`,
      headers: [
        'Booking Code', 'Date', 'Start', 'End', 'Duration (min)', 'Customer', 'Phone', 'Email',
        'Experience', 'Game', 'Station', 'Players', 'Source', 'Status', 'Payment Status',
        'Payment Method', 'Gaming (INR)', 'Snacks (INR)', 'Discount (INR)', 'Grand Total (INR)',
        'Paid (INR)', 'Balance (INR)', 'Notes', 'Created At'
      ],
      rows: bookings.map((b) => [
        b.bookingCode, formatDateIN(b.date), formatTime12hIN(b.startTime), formatTime12hIN(b.endTime),
        b.durationMinutes, b.customerName, b.customerPhone, b.customerEmail,
        b.experienceName, b.gameName, b.stationName, b.playersCount, b.bookingSource,
        b.status, b.paymentStatus, b.paymentMethod,
        formatINR(b.gamingTotal), formatINR(b.snacksTotal), formatINR(b.discountAmount),
        formatINR(b.grandTotal), formatINR(b.amountPaid), formatINR(b.balanceDue),
        b.notes, formatDateTimeIN(b.createdAt)
      ]),
    },
    {
      title: `3. Payments & Refunds (${payments.length})`,
      headers: [
        'Payment ID', 'Booking Code', 'Type', 'Category', 'Customer', 'Phone', 'Source',
        'Amount (INR)', 'Gaming (INR)', 'Snacks (INR)', 'Method', 'Status',
        'Reference', 'Recorded By', 'Recorded At', 'Notes'
      ],
      rows: payments.map((p) => [
        p.id, p.bookingCode, p.entryType, p.category, p.customerName, p.customerPhone, p.bookingSource,
        formatINR(p.amount), formatINR(p.gamingAmount), formatINR(p.snacksAmount),
        p.paymentMethod, p.paymentStatus, p.referenceNumber, p.recordedBy,
        formatDateTimeIN(p.recordedAt), p.notes
      ]),
    },
    {
      title: `4. Offline Store Revenue (${offlineRevenues.length})`,
      headers: ['Entry ID', 'Date', 'Amount (INR)', 'Method', 'Note', 'Recorded By', 'Created At'],
      rows: offlineRevenues.map((e) => [
        e.id, formatDateIN(e.date), formatINR(e.amount), e.paymentMethod, e.note, e.recordedBy,
        formatDateTimeIN(e.createdAt)
      ]),
    },
    {
      title: `5. Expenses (${expenses.length})`,
      headers: [
        'Code', 'Date', 'Time', 'Category', 'Title', 'Description', 'Vendor', 'Invoice #',
        'Amount (INR)', 'Method', 'Payment Status', 'Reference', 'Status', 'Added By', 'Notes'
      ],
      rows: expenses.map((e) => [
        e.expenseCode || e.id, formatDateIN(e.date), formatTime12hIN(e.time), e.category,
        e.title, e.description, e.vendorName, e.invoiceNumber, formatINR(e.amount),
        e.paymentMethod, e.paymentStatus, e.referenceNumber, e.status, e.addedBy, e.notes
      ]),
    },
    {
      title: `6. Recurring Expense Bills (${recurringExpenses.length})`,
      headers: [
        'Title', 'Category', 'Vendor', 'Expected Amount (INR)', 'Due Day',
        'Method', 'Active', 'Last Paid Month', 'Last Paid Amount (INR)', 'Notes'
      ],
      rows: recurringExpenses.map((r) => [
        r.title, r.category, r.vendorName, formatINR(r.expectedAmount), r.dueDayOfMonth,
        r.paymentMethod, r.isActive ? 'Yes' : 'No', r.lastPaidMonth, formatINR(r.lastPaidAmount), r.notes
      ]),
    },
    {
      title: `7. Daily Closing Reconciliation (${dailyClosings.length})`,
      headers: [
        'Date', 'Status', 'Bookings', 'Completed', 'Cancelled', 'Gaming (INR)', 'Snacks (INR)',
        'Offline (INR)', 'Gross (INR)', 'Refunds (INR)', 'Net (INR)', 'Cash Collected',
        'UPI Collected', 'Expenses', 'Expected Cash', 'Actual Cash', 'Cash Diff',
        'Expected UPI', 'Recorded UPI', 'UPI Diff', 'Closed By', 'Closed At'
      ],
      rows: dailyClosings.map((c) => [
        formatDateIN(c.closingDate), c.status, c.totalBookings, c.completedBookings, c.cancelledBookings,
        formatINR(c.gamingRevenue), formatINR(c.snackRevenue), formatINR(c.offlineRevenue),
        formatINR(c.grossRevenue), formatINR(c.refunds), formatINR(c.netRevenue),
        formatINR(c.cashCollected), formatINR(c.upiCollected), formatINR(c.totalExpenses),
        formatINR(c.expectedCash), formatINR(c.actualCash), formatINR(c.cashDifference),
        formatINR(c.expectedUpi), formatINR(c.recordedUpi), formatINR(c.upiDifference),
        c.closedBy, formatDateTimeIN(c.closedAt)
      ]),
    },
    {
      title: `8. Customers Directory (${customers.length})`,
      headers: [
        'Name', 'Phone', 'Email', 'Membership', 'Expiry', 'Nitro Credits', 'Lifetime Credits',
        'Total Bookings', 'Completed', 'Cancelled', 'Total Spent (INR)', 'Referral Code',
        'First Visit', 'Last Visit', 'Joined'
      ],
      rows: customers.map((c) => [
        c.name, c.phone, c.email, c.membershipPlanName, formatDateIN(c.membershipExpiryDate),
        c.nitroCredits, c.lifetimeCredits, c.totalBookings, c.completedBookings, c.cancelledBookings,
        formatINR(c.totalSpent), c.referralCode, formatDateIN(c.firstVisit), formatDateIN(c.lastVisit),
        formatDateTimeIN(c.createdAt)
      ]),
    },
    {
      title: `9. Cancellations, Rejections & No-Shows (${cancellations.length})`,
      headers: ['Booking Code', 'Date', 'Time', 'Customer', 'Phone', 'Experience', 'Status', 'Total (INR)', 'Paid (INR)', 'Reason', 'Updated At'],
      rows: cancellations.map((c) => [
        c.bookingCode, formatDateIN(c.date), formatTime12hIN(c.startTime), c.customerName,
        c.customerPhone, c.experienceName, c.status, formatINR(c.grandTotal), formatINR(c.amountPaid),
        c.reason, formatDateTimeIN(c.updatedAt)
      ]),
    },
    {
      title: `10. Waitlist (${waitlist.length})`,
      headers: ['Date', 'Preferred Time', 'Duration (min)', 'Players', 'Customer', 'Phone', 'Experience', 'Game', 'Status', 'Notes', 'Created At'],
      rows: waitlist.map((w) => [
        formatDateIN(w.date), formatTime12hIN(w.preferredTime), w.durationMinutes, w.playersCount,
        w.customerName, w.customerPhone, w.experienceName, w.gameName, w.status, w.notes,
        formatDateTimeIN(w.createdAt)
      ]),
    },
    {
      title: `11. Inventory Stock Movements (${stockMovements.length})`,
      headers: ['Timestamp', 'Product', 'Type', 'Qty', 'Prev Stock', 'New Stock', 'Booking Code', 'Reason', 'Recorded By'],
      rows: stockMovements.map((m) => [
        formatDateTimeIN(m.timestamp), m.productName, m.movementType, m.quantity,
        m.previousStock, m.newStock, m.bookingCode, m.reason, m.recordedBy
      ]),
    },
    {
      title: `12. Current Snacks & Inventory Snapshot (${inventory.length})`,
      headers: ['Item', 'Category', 'Price (INR)', 'Stock Qty', 'Low Stock Threshold', 'Available'],
      rows: inventory.map((i) => [
        i.name, i.category, formatINR(i.price), i.stockQuantity, i.lowStockThreshold, i.isAvailable ? 'Yes' : 'No'
      ]),
    },
    {
      title: `13. Referrals (${referrals.length})`,
      headers: ['Registered', 'Referrer', 'Referrer Phone', 'Code', 'Referred', 'Referred Phone', 'Status', 'Referrer Credits', 'Referred Credits', 'Rewarded At'],
      rows: referrals.map((r) => [
        formatDateTimeIN(r.registeredAt), r.referrerName, r.referrerPhone, r.referrerCode,
        r.referredName, r.referredPhone, r.status, r.referrerCreditsEarned, r.referredCreditsEarned,
        formatDateTimeIN(r.rewardedAt)
      ]),
    },
    {
      title: `14. Maintenance Tickets (${maintenanceTickets.length})`,
      headers: ['Station', 'Experience', 'Problem', 'Priority', 'Status', 'Reported By', 'Reported At', 'Resolved By', 'Resolved At', 'Notes'],
      rows: maintenanceTickets.map((t) => [
        t.stationName, t.experienceName, t.problem, t.priority, t.status,
        t.reportedBy, formatDateTimeIN(t.reportedAt), t.resolvedBy, formatDateTimeIN(t.resolvedAt),
        t.resolutionNotes
      ]),
    },
    {
      title: `15. Audit Logs (${auditLogs.length})`,
      headers: ['Timestamp', 'User', 'Action', 'Type', 'Record ID', 'Reason', 'Details'],
      rows: auditLogs.map((l) => [
        formatDateTimeIN(l.timestamp), l.userName, l.action, l.recordType, l.recordId,
        l.reason, stringifyDetails(l.details)
      ]),
    },
  ];
}

function exportAllDataToPDF(
  filenameBase: string,
  title: string,
  subtitle: string,
  sections: ExportTableSection[],
  generatedBy: string
): void {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 10;
  const usableWidth = pageWidth - margin * 2;
  const footerReserve = 12;
  let y = 12;

  const pdfSafe = (val: string | number | null | undefined): string =>
    normalizeDatesInText(String(val ?? ''))
      .replace(/₹/g, 'INR ')
      .replace(/–|—/g, '-')
      .replace(/[^\x20-\x7E]/g, ' ');

  const drawBanner = () => {
    doc.setFillColor(15, 23, 42);
    doc.rect(margin, y, usableWidth, 20, 'F');
    doc.setTextColor(250, 204, 21);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.text('THE NITRO STATION - GAMING ADDA', margin + 4, y + 6.5);
    doc.setTextColor(248, 250, 252);
    doc.setFontSize(9.5);
    doc.text(pdfSafe(title).slice(0, 120), margin + 4, y + 12);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(203, 213, 225);
    doc.text(
      `${pdfSafe(subtitle)}  |  Generated: ${pdfSafe(formatDateTimeIN(new Date().toISOString()))}  |  By: ${pdfSafe(generatedBy)}`,
      margin + 4,
      y + 17
    );
    y += 25;
  };

  const ensureSpace = (needed: number, onNewPage?: () => void) => {
    if (y + needed > pageHeight - footerReserve) {
      doc.addPage();
      y = 12;
      if (onNewPage) onNewPage();
    }
  };

  const drawSectionHeading = (heading: string) => {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(15, 23, 42);
    doc.text(pdfSafe(heading), margin, y + 3.5);
    doc.setDrawColor(234, 179, 8);
    doc.setLineWidth(0.5);
    doc.line(margin, y + 4.8, margin + usableWidth, y + 4.8);
    doc.setLineWidth(0.2);
    y += 7;
  };

  drawBanner();

  sections.forEach((sec) => {
    const colCount = Math.max(1, sec.headers.length);
    // Split wide tables (> 12 columns) into readable column groups? No: compute proportional widths + small font in landscape (277mm wide!)
    const fontSize = colCount > 16 ? 5.3 : colCount > 11 ? 6 : colCount > 7 ? 6.8 : 7.5;
    const rowHeight = colCount > 16 ? 5.2 : 6;

    // Weight columns based on header + sample data length
    const weights = sec.headers.map((h, idx) => {
      let maxLen = String(h).length;
      for (let r = 0; r < Math.min(sec.rows.length, 25); r++) {
        const len = pdfSafe(sec.rows[r]?.[idx]).length;
        if (len > maxLen) maxLen = len;
      }
      return Math.min(34, Math.max(7, maxLen));
    });
    const totalWeight = weights.reduce((a, b) => a + b, 0) || colCount;
    const colWidths = weights.map((w) => (w / totalWeight) * usableWidth);

    const drawHeaderRow = () => {
      doc.setFillColor(15, 23, 42);
      doc.rect(margin, y, usableWidth, rowHeight + 0.8, 'F');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(fontSize);
      doc.setTextColor(255, 255, 255);
      let x = margin;
      sec.headers.forEach((h, idx) => {
        const cw = colWidths[idx];
        const maxChars = Math.max(4, Math.floor((cw - 1.5) / (fontSize * 0.21)));
        const txt = pdfSafe(h);
        doc.text(txt.length > maxChars ? `${txt.slice(0, maxChars - 1)}..` : txt, x + 0.9, y + rowHeight * 0.72);
        x += cw;
      });
      y += rowHeight + 0.8;
    };

    ensureSpace(20);
    drawSectionHeading(sec.title);

    if (sec.rows.length === 0) {
      doc.setFont('helvetica', 'italic');
      doc.setFontSize(7.5);
      doc.setTextColor(100, 116, 139);
      doc.text('No records in this period.', margin + 1, y + 3.5);
      y += 9;
      return;
    }

    drawHeaderRow();

    sec.rows.forEach((row, rIdx) => {
      ensureSpace(rowHeight, () => {
        drawSectionHeading(`${sec.title} (continued)`);
        drawHeaderRow();
      });

      if (rIdx % 2 === 1) {
        doc.setFillColor(248, 250, 252);
        doc.rect(margin, y, usableWidth, rowHeight, 'F');
      }

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(fontSize);
      doc.setTextColor(15, 23, 42);
      let x = margin;
      sec.headers.forEach((_, idx) => {
        const cw = colWidths[idx];
        const maxChars = Math.max(4, Math.floor((cw - 1.5) / (fontSize * 0.21)));
        const raw = pdfSafe(row?.[idx]);
        const clipped = raw.length > maxChars ? `${raw.slice(0, maxChars - 1)}..` : raw;
        doc.text(clipped, x + 0.9, y + rowHeight * 0.68);
        x += cw;
      });

      doc.setDrawColor(226, 232, 240);
      doc.line(margin, y + rowHeight, margin + usableWidth, y + rowHeight);
      y += rowHeight;
    });

    y += 5;
  });

  // Page numbers & footer on every page
  const pageCount = doc.getNumberOfPages();
  for (let p = 1; p <= pageCount; p++) {
    doc.setPage(p);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(100, 116, 139);
    doc.text(
      'The Nitro Station - Gaming Adda | Complete Data Export (Amounts in INR, IST)',
      margin,
      pageHeight - 5
    );
    doc.text(`Page ${p} of ${pageCount}`, pageWidth - margin, pageHeight - 5, { align: 'right' });
  }

  doc.save(`${filenameBase}.pdf`);
}

export function downloadFullDataPayload(
  payload: any,
  format: FullExportFormat,
  slug: string,
  startDate: string,
  endDate: string,
  label: string,
  generatedBy = 'Administrator'
): void {
  const filenameBase = `NitroStation_AllData_${slug}_${startDate}_to_${endDate}`;
  if (format === 'json') {
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${filenameBase}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return;
  }

  const sections = buildFullExportSections(payload);
  const title = `Complete Business Data Export — ${label}`;
  const subtitle = `Period: ${formatDateIN(startDate)} to ${formatDateIN(endDate)} (IST)`;

  if (format === 'pdf') {
    exportAllDataToPDF(filenameBase, title, subtitle, sections, generatedBy);
    return;
  }

  if (format === 'csv') {
    exportToCSV(filenameBase, title, subtitle, sections, generatedBy);
    return;
  }

  exportToExcel(filenameBase, title, subtitle, sections, generatedBy);
}
