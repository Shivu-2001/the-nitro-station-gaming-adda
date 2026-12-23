import { jsPDF } from 'jspdf';
import QRCode from 'qrcode';
import { Booking, BusinessSettings } from '../../shared/types';
import { ANY_GAME_FLEX_NOTE, getDisplayGameTitle, getDisplayGameWithNote, isAnyGameBooking } from '../../shared/gameChoice';
import { formatDateIN, formatDateTimeIN } from './financeExport';

/**
 * Computes the booking QR expiry Date from server-issued qrExpiresAt (or date + endTime in IST).
 */
export function getBookingQrExpiryDate(booking: Booking): Date | null {
  if (booking.qrExpiresAt) {
    const parsed = new Date(booking.qrExpiresAt);
    if (!Number.isNaN(parsed.getTime())) return parsed;
  }
  if (booking.date && booking.endTime) {
    const [hRaw, mRaw] = booking.endTime.split(':').map((n) => parseInt(n, 10));
    if (Number.isFinite(hRaw)) {
      if (hRaw >= 24) {
        const base = new Date(`${booking.date}T00:00:00+05:30`);
        return new Date(base.getTime() + 24 * 60 * 60 * 1000 + Math.max(0, mRaw || 0) * 60 * 1000);
      }
      const hh = String(Math.max(0, Math.min(23, hRaw))).padStart(2, '0');
      const mm = String(Math.max(0, Math.min(59, mRaw || 0))).padStart(2, '0');
      const dt = new Date(`${booking.date}T${hh}:${mm}:00+05:30`);
      if (!Number.isNaN(dt.getTime())) return dt;
    }
  }
  return null;
}

export function isBookingQrExpiredClient(booking: Booking): boolean {
  const exp = getBookingQrExpiryDate(booking);
  if (!exp) return false;
  return Date.now() > exp.getTime();
}

export function formatBookingQrExpiryLabel(booking: Booking): string {
  const endDisplay = booking.displayTimeRange?.split('–')[1]?.trim() || booking.endTime || '';
  if (booking.date && endDisplay) {
    return `${formatDateIN(booking.date)} • ${endDisplay}`;
  }
  const exp = getBookingQrExpiryDate(booking);
  if (!exp) return 'End of booked slot';
  return formatDateTimeIN(exp.toISOString());
}

/**
 * Builds the opaque server-issued check-in QR URL payload for a booking.
 * Never falls back to predictable client-generated bookingCode links.
 */
export function buildBookingQrPayload(booking: Booking): string {
  if (!booking.qrToken || !booking.qrToken.includes('.')) {
    throw new Error('Official server-issued QR pass is required for this booking.');
  }
  const origin =
    typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : 'https://thenitrostation.in';
  const params = new URLSearchParams({ pass: booking.qrToken });
  return `${origin}/#admin/checkin?${params.toString()}`;
}

/**
 * Generates a crisp PNG Data URL for the booking's unique server-issued QR code.
 */
export async function generateBookingQrDataUrl(booking: Booking, width: number = 320): Promise<string> {
  const payload = buildBookingQrPayload(booking);
  return QRCode.toDataURL(payload, {
    width,
    margin: 2,
    errorCorrectionLevel: 'M',
    color: {
      dark: '#0F172A',
      light: '#FFFFFF'
    }
  });
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = (err) => reject(err);
    img.src = src;
  });
}

/**
 * Creates an ultra-clean, high-resolution standalone HTML5 Canvas
 * representing the official Nitro Station booking voucher with a unique scannable QR code.
 * Guaranteed to render with zero CSS/DOM dependencies and zero CORS issues.
 */
export async function generateBookingCardCanvas(booking: Booking): Promise<HTMLCanvasElement> {
  const canvas = document.createElement('canvas');
  const width = 1200;

  const hasSnacks = booking.pricing.snacksTotal > 0 || (booking.snacks && booking.snacks.length > 0);
  const qrDataUrl = await generateBookingQrDataUrl(booking, 360);
  const qrImg = await loadImageElement(qrDataUrl);

  // 3. Main Voucher Card (Crisp White with rounded corners)
  const cardX = 80;
  const cardY = 195;
  const cardW = width - 160;
  const cardH = hasSnacks ? 1095 : 1025;
  const height = cardY + cardH + 75; // Snug, beautifully proportioned voucher canvas

  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Could not get 2D canvas context');

  // Helper for rounded rectangles (compatible with all browsers)
  const drawRoundedRect = (x: number, y: number, w: number, h: number, r: number) => {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  };

  // 1. Outer Luxury Dark Gradient Canvas Background
  const bgGrad = ctx.createLinearGradient(0, 0, width, height);
  bgGrad.addColorStop(0, '#090d16');
  bgGrad.addColorStop(0.4, '#131b2e');
  bgGrad.addColorStop(1, '#1e1b4b');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, width, height);

  // Subtle electric violet ambient aura in top right
  const radialAura = ctx.createRadialGradient(width - 150, 150, 20, width - 150, 150, 450);
  radialAura.addColorStop(0, 'rgba(99, 102, 241, 0.35)');
  radialAura.addColorStop(1, 'rgba(99, 102, 241, 0)');
  ctx.fillStyle = radialAura;
  ctx.fillRect(0, 0, width, height);

  // 2. Header Banner
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 44px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.fillText('THE NITRO STATION', 80, 85);

  ctx.fillStyle = '#a5b4fc';
  ctx.font = 'bold 22px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.fillText('GAMING ADDA • HUBLI', 80, 122);

  ctx.fillStyle = '#e0e7ff';
  ctx.font = 'italic 18px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.fillText('ENTER THE GAME. EXIT THE REALITY.', 80, 155);

  // Card Shadow
  ctx.shadowColor = 'rgba(0, 0, 0, 0.4)';
  ctx.shadowBlur = 35;
  ctx.shadowOffsetY = 15;

  ctx.fillStyle = '#ffffff';
  drawRoundedRect(cardX, cardY, cardW, cardH, 28);
  ctx.fill();

  // Reset shadow
  ctx.shadowColor = 'transparent';
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;

  // Card Top Accent Stripe
  ctx.fillStyle = '#7A1224'; // deep crimson
  drawRoundedRect(cardX, cardY, cardW, 12, 6);
  ctx.fill();

  // Card Header: Title & Booking ID Badge
  let cy = cardY + 55;
  ctx.fillStyle = '#181312';
  ctx.font = 'bold 30px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.fillText('BOOKING RESERVATION VOUCHER', cardX + 45, cy);

  // Status Badge (Top Right)
  const statusX = cardX + cardW - 275;
  ctx.fillStyle = '#F7ECEE'; // soft crimson tint
  drawRoundedRect(statusX, cy - 28, 230, 42, 10);
  ctx.fill();
  ctx.fillStyle = '#7A1224'; // deep crimson
  ctx.font = 'bold 16px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`STATUS: ${booking.status.toUpperCase()}`, statusX + 115, cy - 1);
  ctx.textAlign = 'left';

  // Booking ID Box
  cy += 40;
  ctx.fillStyle = '#FAF7F2'; // pearl white
  drawRoundedRect(cardX + 45, cy, cardW - 90, 54, 12);
  ctx.fill();

  ctx.fillStyle = '#6B5F58';
  ctx.font = 'bold 17px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.fillText('BOOKING ID:', cardX + 70, cy + 34);

  ctx.fillStyle = '#7A1224'; // deep crimson
  ctx.font = 'bold 22px monospace';
  ctx.fillText(booking.bookingCode, cardX + 205, cy + 35);

  // Horizontal Divider
  cy += 75;
  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(cardX + 45, cy);
  ctx.lineTo(cardX + cardW - 45, cy);
  ctx.stroke();

  // Grid Section 1: Customer & Session Information
  cy += 30;
  const col1X = cardX + 50;
  const col2X = cardX + (cardW / 2) + 20;

  // Customer Name
  ctx.fillStyle = '#64748b';
  ctx.font = '15px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.fillText('Customer Name', col1X, cy);
  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 20px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.fillText(booking.customerName, col1X, cy + 26);

  // Mobile Number
  ctx.fillStyle = '#64748b';
  ctx.font = '15px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.fillText('Mobile Number', col2X, cy);
  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 20px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.fillText(`+91 ${booking.customerPhone}`, col2X, cy + 26);

  // Experience & Game
  cy += 72;
  ctx.fillStyle = '#64748b';
  ctx.font = '15px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.fillText('Gaming Experience', col1X, cy);
  ctx.fillStyle = '#4338ca';
  ctx.font = 'bold 20px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.fillText(booking.experienceName, col1X, cy + 26);

  ctx.fillStyle = '#64748b';
  ctx.font = '15px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.fillText('Selected Game Title', col2X, cy);
  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 20px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.fillText(getDisplayGameTitle(booking.gameName), col2X, cy + 26);
  if (isAnyGameBooking(booking.gameName)) {
    ctx.fillStyle = '#64748b';
    ctx.font = '13px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
    ctx.fillText(ANY_GAME_FLEX_NOTE, col2X, cy + 44);
  }

  // Date & Time
  cy += 72;
  ctx.fillStyle = '#64748b';
  ctx.font = '15px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.fillText('Reservation Date', col1X, cy);
  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 20px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.fillText(formatDateIN(booking.date), col1X, cy + 26);

  ctx.fillStyle = '#64748b';
  ctx.font = '15px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.fillText('Time & Duration', col2X, cy);
  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 20px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.fillText(`${booking.displayTimeRange} (${booking.durationLabel})`, col2X, cy + 26);

  // Players & Station
  cy += 72;
  ctx.fillStyle = '#64748b';
  ctx.font = '15px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.fillText('Player Count', col1X, cy);
  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 20px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.fillText(`${booking.playersCount} Player(s)`, col1X, cy + 26);

  ctx.fillStyle = '#64748b';
  ctx.font = '15px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.fillText('Allocated Station', col2X, cy);
  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 20px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.fillText(booking.stationName, col2X, cy + 26);

  // Section 2: Snacks & Pricing Breakdown
  cy += 65;
  const pricingBoxH = hasSnacks ? 140 : 100;
  ctx.fillStyle = '#f8fafc';
  drawRoundedRect(cardX + 45, cy, cardW - 90, pricingBoxH, 14);
  ctx.fill();
  ctx.strokeStyle = '#e2e8f0';
  ctx.stroke();

  let py = cy + 32;
  ctx.fillStyle = '#475569';
  ctx.font = '17px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('Gaming Session Fee:', cardX + 70, py);
  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 19px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(`₹${booking.pricing.gamingTotal}`, cardX + cardW - 70, py);

  if (booking.pricing.snacksTotal > 0) {
    py += 32;
    ctx.fillStyle = '#475569';
    ctx.font = '17px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('Snacks & Beverages:', cardX + 70, py);
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 19px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(`₹${booking.pricing.snacksTotal}`, cardX + cardW - 70, py);
  }

  // Grand Total Line
  py += 36;
  ctx.fillStyle = '#7A1224'; // deep crimson
  ctx.font = 'bold 21px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('GRAND TOTAL PAYABLE:', cardX + 70, py);
  ctx.font = 'bold 28px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(`₹${booking.pricing.grandTotal}`, cardX + cardW - 70, py);
  ctx.textAlign = 'left';

  // Section 2.5: Unique Counter Check-In QR Pass Box
  cy += pricingBoxH + 20;
  const qrBoxH = 205;
  ctx.fillStyle = '#0F172A';
  drawRoundedRect(cardX + 45, cy, cardW - 90, qrBoxH, 16);
  ctx.fill();

  // Crisp White Frame for QR Code (high contrast for reliable scanning)
  const qrFrameX = cardX + 68;
  const qrFrameY = cy + 16;
  const qrFrameSize = 173;
  ctx.fillStyle = '#FFFFFF';
  drawRoundedRect(qrFrameX, qrFrameY, qrFrameSize, qrFrameSize, 12);
  ctx.fill();
  ctx.drawImage(qrImg, qrFrameX + 8, qrFrameY + 8, qrFrameSize - 16, qrFrameSize - 16);

  // QR Pass Instructions & Metadata
  const qrTextX = qrFrameX + qrFrameSize + 30;
  ctx.fillStyle = '#FACC15';
  ctx.font = 'bold 15px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.fillText('UNIQUE SERVER-VERIFIED QR PASS', qrTextX, cy + 40);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 28px monospace';
  ctx.fillText(booking.bookingCode, qrTextX, cy + 78);

  ctx.fillStyle = '#FCA5A5';
  ctx.font = 'bold 15px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.fillText(`Valid until: ${formatBookingQrExpiryLabel(booking)} (Auto-Expires)`, qrTextX, cy + 108);

  ctx.fillStyle = '#CBD5E1';
  ctx.font = '15px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.fillText('Present at The Nitro Station desk before slot end for instant', qrTextX, cy + 136);
  ctx.fillText('check-in approval and automated gaming & snacks billing sync.', qrTextX, cy + 157);

  ctx.fillStyle = '#FDE047';
  ctx.font = 'bold 16px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  const splitLine = `Gaming: ₹${booking.pricing.gamingTotal}   •   Snacks: ₹${booking.pricing.snacksTotal}   •   Total: ₹${booking.pricing.grandTotal}`;
  ctx.fillText(splitLine, qrTextX, cy + 186);

  // Section 3: Store & Directions Location Box
  cy += qrBoxH + 20;
  ctx.fillStyle = '#f1f5f9';
  drawRoundedRect(cardX + 45, cy, cardW - 90, 135, 14);
  ctx.fill();

  let ly = cy + 28;
  ctx.fillStyle = '#1e293b';
  ctx.font = 'bold 18px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.fillText('The Nitro Station – Gaming Adda', cardX + 70, ly);

  ly += 25;
  ctx.fillStyle = '#475569';
  ctx.font = '15px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.fillText('Shop No. 6, Channamma Arcade, Prashant Layout, Vidyanagar, Hubli – 580031', cardX + 70, ly);

  ly += 24;
  ctx.fillText('Store Phone / WhatsApp: +91 8088147099 • Operating Hours: 11:00 AM – 11:00 PM', cardX + 70, ly);

  ly += 26;
  ctx.fillStyle = '#4f46e5';
  ctx.font = 'bold 15px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.fillText('Google Maps Directions: https://maps.app.goo.gl/oNoAPxpcmVDkoER57', cardX + 70, ly);

  // Footer Notice (Below Card)
  ctx.fillStyle = '#94a3b8';
  ctx.font = 'italic 15px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('Show this QR pass at The Nitro Station desk for instant check-in and payment confirmation.', width / 2, cardY + cardH + 42);
  ctx.textAlign = 'left';

  return canvas;
}

/**
 * Formats a clean, readable text representation of the booking voucher for sharing.
 */
export function getBookingShareText(booking: Booking): string {
  const snackText = booking.snacks && booking.snacks.length > 0
    ? `\n🍿 Snacks: ${booking.snacks.map((s) => `${s.quantity}x ${s.name}`).join(', ')}`
    : '';

  return `🎮 *THE NITRO STATION – GAMING ADDA*
📋 Booking ID: *${booking.bookingCode}*
📌 Status: PENDING CONFIRMATION

🕹️ Experience: ${booking.experienceName}
🎯 Game Title: ${getDisplayGameWithNote(booking.gameName)}
📅 Date: ${formatDateIN(booking.date)}
⏰ Time: ${booking.displayTimeRange} (${booking.durationLabel})
👥 Players: ${booking.playersCount} Player(s)
🖥️ Station: ${booking.stationName}${snackText}

💰 Grand Total: ₹${booking.pricing.grandTotal}

👤 Customer: ${booking.customerName}
📞 Mobile: +91 ${booking.customerPhone}

📍 Location: Shop No. 6, Channamma Arcade, Prashant Layout, Vidyanagar, Hubli – 580031
🗺️ Google Maps Directions: https://maps.app.goo.gl/oNoAPxpcmVDkoER57

⚡ ENTER THE GAME. EXIT THE REALITY.`;
}

/**
 * Copies formatted booking text to the clipboard with fallback support.
 */
export async function copyBookingToClipboard(booking: Booking): Promise<boolean> {
  const text = getBookingShareText(booking);
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
    // Fallback for non-secure contexts or older browsers
    const textArea = document.createElement('textarea');
    textArea.value = text;
    textArea.style.position = 'fixed';
    textArea.style.left = '-999999px';
    textArea.style.top = '-999999px';
    document.body.appendChild(textArea);
    textArea.focus();
    textArea.select();
    const successful = document.execCommand('copy');
    document.body.removeChild(textArea);
    return successful;
  } catch (err) {
    console.warn('Failed to copy booking to clipboard:', err);
    return false;
  }
}

/**
 * Downloads high-resolution PNG image directly from the pure Canvas 2D engine.
 * Supports Blob Object URL for iframe/mobile environments, and returns the image data URL
 * so UI can also display an immediate preview/lightbox for tap-and-hold saving on phones.
 */
export async function downloadBookingImage(booking: Booking): Promise<string> {
  const canvas = await generateBookingCardCanvas(booking);
  const fileName = `TheNitroStation_Booking_${booking.bookingCode}.png`;
  let dataUrl = '';

  try {
    dataUrl = canvas.toDataURL('image/png');
  } catch (e) {
    console.warn('canvas.toDataURL failed, attempting toBlob:', e);
  }

  // 1. Try Blob download (most reliable across modern browser security models)
  if (canvas.toBlob) {
    try {
      const blob = await new Promise<Blob | null>((resolve) => {
        canvas.toBlob((b) => resolve(b), 'image/png', 1.0);
      });

      if (blob) {
        const blobUrl = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = blobUrl;
        link.download = fileName;
        link.style.display = 'none';
        document.body.appendChild(link);
        link.click();
        setTimeout(() => {
          if (document.body.contains(link)) document.body.removeChild(link);
          URL.revokeObjectURL(blobUrl);
        }, 15000);
        return dataUrl || blobUrl;
      }
    } catch (blobErr) {
      console.warn('Blob download attempt failed:', blobErr);
    }
  }

  // 2. Direct dataUrl anchor fallback
  if (dataUrl) {
    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = fileName;
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    setTimeout(() => {
      if (document.body.contains(link)) document.body.removeChild(link);
    }, 5000);
    return dataUrl;
  }

  throw new Error('Unable to generate image from canvas.');
}

/**
 * Shares the booking voucher card. Uses Web Share API if available and permitted,
 * or copies details and triggers download with WhatsApp share options.
 */
export async function shareBooking(booking: Booking): Promise<{ method: 'native' | 'clipboard' | 'whatsapp'; success: boolean }> {
  const shareText = getBookingShareText(booking);

  // Try Native Web Share API if supported and not blocked by iframe policy
  if (typeof navigator !== 'undefined' && navigator.share) {
    try {
      const canvas = await generateBookingCardCanvas(booking);
      let file: File | null = null;

      if (canvas.toBlob && typeof File !== 'undefined') {
        const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
        if (blob) {
          file = new File([blob], `TheNitroStation_${booking.bookingCode}.png`, { type: 'image/png' });
        }
      }

      if (file && navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({
          title: `The Nitro Station Booking ${booking.bookingCode}`,
          text: shareText,
          files: [file]
        });
        return { method: 'native', success: true };
      } else {
        await navigator.share({
          title: `The Nitro Station Booking ${booking.bookingCode}`,
          text: shareText,
          url: 'https://maps.app.goo.gl/oNoAPxpcmVDkoER57'
        });
        return { method: 'native', success: true };
      }
    } catch (err: any) {
      if (err.name === 'AbortError') {
        return { method: 'native', success: true }; // User cancelled share
      }
      console.warn('Native share failed or blocked by iframe permissions, falling back to clipboard & download:', err);
    }
  }

  // Bulletproof fallback: Copy text to clipboard and trigger image download
  const copied = await copyBookingToClipboard(booking);
  try {
    await downloadBookingImage(booking);
  } catch (_) {
    // If auto-download is restricted, copied text still works
  }

  return { method: 'clipboard', success: copied };
}

/**
 * Generates and downloads a clean, professional, high-resolution A4 printable PDF
 * for a customer booking at The Nitro Station.
 */
export async function downloadBookingPdf(booking: Booking, _settings: BusinessSettings | null): Promise<void> {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4'
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 18;
  const contentWidth = pageWidth - margin * 2;

  // Header Banner Background (Obsidian Dark)
  doc.setFillColor(17, 13, 14); // #110D0E
  doc.rect(0, 0, pageWidth, 45, 'F');

  // Accent Line (Champagne Gold)
  doc.setFillColor(201, 169, 110); // #C9A96E
  doc.rect(0, 44, pageWidth, 1.5, 'F');

  // Brand Header
  doc.setTextColor(250, 247, 242); // #FAF7F2
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(20);
  doc.text('THE NITRO STATION', margin, 20);

  doc.setFontSize(10);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(201, 169, 110); // champagne gold
  doc.text('GAMING ADDA • HUBLI', margin, 27);

  doc.setFontSize(8.5);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(216, 207, 196); // warm pearl
  doc.text('ENTER THE GAME. EXIT THE REALITY.', margin, 34);

  // Booking ID & Status on the top right
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(250, 247, 242);
  doc.text(booking.bookingCode, pageWidth - margin, 20, { align: 'right' });

  doc.setFillColor(122, 18, 36); // deep crimson #7A1224
  doc.roundedRect(pageWidth - margin - 46, 25, 46, 7, 2, 2, 'F');
  doc.setTextColor(250, 247, 242);
  doc.setFontSize(8);
  doc.text(`STATUS: ${booking.status.toUpperCase()}`, pageWidth - margin - 23, 29.5, { align: 'center' });

  // Main Content Area
  let currentY = 56;

  // Title: Booking Reservation Summary
  doc.setTextColor(24, 19, 18); // #181312
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text('OFFICIAL BOOKING RESERVATION VOUCHER', margin, currentY);
  currentY += 8;

  // Customer Information Card (Left Box)
  const colWidth = (contentWidth - 6) / 2;
  const boxHeight = 44;

  // Box 1: Customer Details
  doc.setFillColor(250, 247, 242); // pearl white #FAF7F2
  doc.setDrawColor(229, 220, 203); // champagne hairline #E5DCCB
  doc.roundedRect(margin, currentY, colWidth, boxHeight, 3, 3, 'FD');

  doc.setTextColor(122, 18, 36); // deep crimson #7A1224
  doc.setFontSize(9);
  doc.setFont('helvetica', 'bold');
  doc.text('CUSTOMER DETAILS', margin + 5, currentY + 7);

  doc.setFontSize(8.5);
  doc.setTextColor(100, 116, 139); // slate-500
  doc.text('Customer Name:', margin + 5, currentY + 15);
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.text(booking.customerName, margin + 5, currentY + 20);

  doc.setTextColor(100, 116, 139);
  doc.setFont('helvetica', 'normal');
  doc.text('Mobile Number:', margin + 5, currentY + 27);
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.text(`+91 ${booking.customerPhone}`, margin + 5, currentY + 32);

  if (booking.customerEmail) {
    doc.setTextColor(100, 116, 139);
    doc.setFont('helvetica', 'normal');
    doc.text(`Email: ${booking.customerEmail}`, margin + 5, currentY + 39);
  }

  // Box 2: Reservation Summary
  const col2X = margin + colWidth + 6;
  doc.setFillColor(248, 250, 252);
  doc.roundedRect(col2X, currentY, colWidth, boxHeight, 3, 3, 'FD');

  doc.setTextColor(79, 70, 229);
  doc.setFontSize(9);
  doc.setFont('helvetica', 'bold');
  doc.text('RESERVATION DETAILS', col2X + 5, currentY + 7);

  doc.setFontSize(8.5);
  doc.setTextColor(100, 116, 139);
  doc.setFont('helvetica', 'normal');
  doc.text('Booking Date:', col2X + 5, currentY + 15);
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.text(formatDateIN(booking.date), col2X + 5, currentY + 20);

  doc.setTextColor(100, 116, 139);
  doc.setFont('helvetica', 'normal');
  doc.text('Time Slot & Duration:', col2X + 5, currentY + 27);
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.text(`${booking.displayTimeRange} (${booking.durationLabel})`, col2X + 5, currentY + 32);

  doc.setTextColor(100, 116, 139);
  doc.setFont('helvetica', 'normal');
  doc.text('Players & Channel:', col2X + 5, currentY + 39);
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.text(`${booking.playersCount} Player(s) • ${booking.bookingMethod === 'whatsapp' ? 'WhatsApp Request' : 'Website Booking'}`, col2X + 5, currentY + 44);

  currentY += boxHeight + 10;

  // Session & Pricing Table
  doc.setFillColor(241, 245, 249); // slate-100
  doc.roundedRect(margin, currentY, contentWidth, 8, 2, 2, 'F');

  doc.setTextColor(71, 85, 105);
  doc.setFontSize(8.5);
  doc.setFont('helvetica', 'bold');
  doc.text('ITEM DESCRIPTION', margin + 5, currentY + 5.5);
  doc.text('DETAILS', margin + 70, currentY + 5.5);
  doc.text('AMOUNT', pageWidth - margin - 5, currentY + 5.5, { align: 'right' });

  currentY += 12;

  // Row 1: Gaming Session
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.text(booking.experienceName, margin + 5, currentY);

  doc.setFont('helvetica', 'normal');
  doc.setTextColor(100, 116, 139);
  doc.setFontSize(8);
  const gameDetail = `Game: ${getDisplayGameWithNote(booking.gameName)}`;
  doc.text(`${gameDetail} • ${booking.durationLabel} • ${booking.playersCount} Player(s)`, margin + 70, currentY);

  doc.setFont('helvetica', 'bold');
  doc.setTextColor(15, 23, 42);
  doc.text(`INR ${booking.pricing.gamingTotal}`, pageWidth - margin - 5, currentY, { align: 'right' });

  currentY += 8;

  // Rows for Snacks if any
  if (booking.snacks && booking.snacks.length > 0) {
    booking.snacks.forEach((snack) => {
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(51, 65, 85);
      doc.setFontSize(8.5);
      doc.text(snack.name, margin + 5, currentY);
      doc.setTextColor(100, 116, 139);
      doc.text(`Quantity: ${snack.quantity} @ INR ${snack.price}`, margin + 70, currentY);
      doc.setTextColor(15, 23, 42);
      doc.setFont('helvetica', 'bold');
      doc.text(`INR ${snack.price * snack.quantity}`, pageWidth - margin - 5, currentY, { align: 'right' });
      currentY += 7;
    });
  }

  // Divider
  doc.setDrawColor(226, 232, 240);
  doc.line(margin, currentY, pageWidth - margin, currentY);
  currentY += 6;

  // Financial Breakdown
  const sumX = pageWidth - margin - 75;
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(100, 116, 139);
  doc.setFontSize(8.5);
  doc.text('Gaming Subtotal:', sumX, currentY);
  doc.text(`INR ${booking.pricing.gamingTotal}`, pageWidth - margin - 5, currentY, { align: 'right' });
  currentY += 6;

  if (booking.pricing.snacksTotal > 0) {
    doc.text('Snacks & Beverages:', sumX, currentY);
    doc.text(`INR ${booking.pricing.snacksTotal}`, pageWidth - margin - 5, currentY, { align: 'right' });
    currentY += 6;
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(79, 70, 229);
  doc.text('Grand Total Payable:', sumX, currentY + 2);
  doc.text(`INR ${booking.pricing.grandTotal}`, pageWidth - margin - 5, currentY + 2, { align: 'right' });

  currentY += 12;

  // Unique Counter Check-In QR Pass Card
  const qrDataUrl = await generateBookingQrDataUrl(booking, 360);
  const qrCardH = 42;
  doc.setFillColor(15, 23, 42); // slate-900
  doc.roundedRect(margin, currentY, contentWidth, qrCardH, 3, 3, 'F');

  // Crisp white QR frame
  doc.setFillColor(255, 255, 255);
  doc.roundedRect(margin + 4, currentY + 4, 34, 34, 2, 2, 'F');
  doc.addImage(qrDataUrl, 'PNG', margin + 5.5, currentY + 5.5, 31, 31);

  const qrTextStartX = margin + 44;
  doc.setTextColor(250, 204, 21); // Nitro yellow #FACC15
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.text('UNIQUE SERVER-VERIFIED QR PASS', qrTextStartX, currentY + 10);

  doc.setTextColor(255, 255, 255);
  doc.setFont('courier', 'bold');
  doc.setFontSize(13);
  doc.text(booking.bookingCode, qrTextStartX, currentY + 17.5);

  doc.setTextColor(252, 165, 165);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.8);
  doc.text(`Valid until: ${formatBookingQrExpiryLabel(booking)} (Expires after slot ends)`, qrTextStartX, currentY + 23.5);

  doc.setTextColor(203, 213, 225);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.8);
  doc.text('Scan at The Nitro Station desk for instant approval & revenue sync.', qrTextStartX, currentY + 29);

  doc.setTextColor(253, 224, 71);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.text(
    `Gaming: INR ${booking.pricing.gamingTotal}  |  Snacks: INR ${booking.pricing.snacksTotal}  |  Total: INR ${booking.pricing.grandTotal}`,
    qrTextStartX,
    currentY + 36
  );

  currentY += qrCardH + 8;

  // Store & Directions Information Card (Footer Area)
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(margin, currentY, contentWidth, 35, 3, 3, 'FD');

  doc.setTextColor(15, 23, 42);
  doc.setFontSize(9);
  doc.setFont('helvetica', 'bold');
  doc.text('STORE LOCATION & OPERATOR CONTACT', margin + 5, currentY + 7);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(71, 85, 105);
  doc.text('The Nitro Station – Gaming Adda', margin + 5, currentY + 13);
  doc.text('Shop No. 6, Channamma Arcade, Prashant Layout, Vidyanagar, Hubli – 580031, Karnataka, India', margin + 5, currentY + 18);
  doc.text('Contact / WhatsApp: +91 8088147099 • Store Operating Hours: 11:00 AM – 11:00 PM', margin + 5, currentY + 23);
  doc.setTextColor(79, 70, 229);
  doc.setFont('helvetica', 'bold');
  doc.text('Google Maps & Directions: https://maps.app.goo.gl/oNoAPxpcmVDkoER57', margin + 5, currentY + 29.5);

  // Bottom Notice
  doc.setFontSize(7.5);
  doc.setFont('helvetica', 'italic');
  doc.setTextColor(148, 163, 184); // slate-400
  doc.text(
    'Present this unique QR voucher at the store counter for instant check-in verification and payment settlement.',
    pageWidth / 2,
    pageHeight - 10,
    { align: 'center' }
  );

  // Save PDF
  doc.save(`TheNitroStation_Booking_${booking.bookingCode}.pdf`);
}

/**
 * Generates an iCalendar (.ics) format file and initiates customer download.
 */
export function downloadBookingIcs(booking: Booking): void {
  try {
    const [startH, startM] = booking.startTime.split(':').map((v) => parseInt(v, 10));
    const [endH, endM] = booking.endTime.split(':').map((v) => parseInt(v, 10));

    // format: YYYYMMDDTHHmm00
    const cleanDate = booking.date.replace(/-/g, '');
    const pad = (n: number) => String(n).padStart(2, '0');
    const dtStart = `${cleanDate}T${pad(startH)}${pad(startM)}00`;
    const dtEnd = `${cleanDate}T${pad(endH)}${pad(endM)}00`;

    const summary = `The Nitro Station – ${booking.experienceName} (${booking.bookingCode})`;
    const description = [
      `Booking ID: ${booking.bookingCode}`,
      `Experience: ${booking.experienceName}`,
      `Game: ${getDisplayGameWithNote(booking.gameName)}`,
      `Players: ${booking.playersCount}`,
      `Total: INR ${booking.pricing?.grandTotal || 0}`,
      `Payment: ${(booking.paymentStatus || 'unpaid').toUpperCase()}`,
      `Store: The Nitro Station – Gaming Adda`,
      `Address: Shop No. 6, Channamma Arcade, Prashant Layout, Vidyanagar, Hubli - 580031`,
      `Directions: https://maps.app.goo.gl/oNoAPxpcmVDkoER57`,
      `Helpline: +91 8088147099`
    ].join('\\n');

    const location = 'The Nitro Station – Gaming Adda, Shop No. 6, Channamma Arcade, Prashant Layout, Vidyanagar, Hubli, Karnataka 580031';

    const icsContent = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//The Nitro Station//Gaming Booking//EN',
      'CALSCALE:GREGORIAN',
      'METHOD:PUBLISH',
      'BEGIN:VEVENT',
      `UID:${booking.id || booking.bookingCode}@thenitrostation.com`,
      `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, '').split('.')[0]}Z`,
      `DTSTART:${dtStart}`,
      `DTEND:${dtEnd}`,
      `SUMMARY:${summary}`,
      `DESCRIPTION:${description}`,
      `LOCATION:${location}`,
      'STATUS:CONFIRMED',
      'END:VEVENT',
      'END:VCALENDAR'
    ].join('\r\n');

    const blob = new Blob([icsContent], { type: 'text/calendar;charset=utf-8' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `TheNitroStation_${booking.bookingCode}.ics`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(link.href);
  } catch (err) {
    console.error('Failed to generate ICS file:', err);
  }
}

/**
 * Builds Google Calendar web URL for 1-click addition.
 */
export function getGoogleCalendarUrl(booking: Booking): string {
  try {
    const [startH, startM] = booking.startTime.split(':').map((v) => parseInt(v, 10));
    const [endH, endM] = booking.endTime.split(':').map((v) => parseInt(v, 10));

    const cleanDate = booking.date.replace(/-/g, '');
    const pad = (n: number) => String(n).padStart(2, '0');
    const dtStart = `${cleanDate}T${pad(startH)}${pad(startM)}00`;
    const dtEnd = `${cleanDate}T${pad(endH)}${pad(endM)}00`;

    const text = encodeURIComponent(`The Nitro Station Gaming: ${booking.experienceName} (${booking.bookingCode})`);
    const details = encodeURIComponent(
      `Booking ID: ${booking.bookingCode}\nExperience: ${booking.experienceName}\nGame: ${getDisplayGameWithNote(booking.gameName)}\nPlayers: ${booking.playersCount}\nTotal: INR ${booking.pricing?.grandTotal || 0}\nDirections: https://maps.app.goo.gl/oNoAPxpcmVDkoER57`
    );
    const location = encodeURIComponent('The Nitro Station – Gaming Adda, Shop No. 6, Channamma Arcade, Prashant Layout, Vidyanagar, Hubli – 580031');

    return `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${text}&dates=${dtStart}/${dtEnd}&details=${details}&location=${location}`;
  } catch {
    return 'https://calendar.google.com';
  }
}

function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Opens a clean printable document window containing only official booking information.
 */
export function printBooking(booking: Booking): void {
  const printWindow = window.open('', '_blank', 'width=800,height=900');
  if (!printWindow) {
    window.print();
    return;
  }

  const snacksRows = booking.snacks && booking.snacks.length > 0
    ? booking.snacks
        .map(
          (s) =>
            `<tr><td>${escapeHtml(s.name)} (x${Number(s.quantity) || 0})</td><td style="text-align:right">₹${(Number(s.price) || 0) * (Number(s.quantity) || 0)}</td></tr>`
        )
        .join('')
    : '';

  const html = `
    <!DOCTYPE html>
    <html>
      <head>
        <meta charset="utf-8" />
        <title>The Nitro Station - Booking ${escapeHtml(booking.bookingCode)}</title>
        <style>
          body {
            font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif;
            margin: 0;
            padding: 30px;
            color: #0f172a;
            background: #ffffff;
          }
          .voucher {
            max-width: 680px;
            margin: 0 auto;
            border: 2px solid #4f46e5;
            border-radius: 12px;
            padding: 28px;
          }
          .header {
            display: flex;
            justify-content: space-between;
            align-items: flex-start;
            border-bottom: 2px solid #e2e8f0;
            padding-bottom: 16px;
            margin-bottom: 20px;
          }
          .title {
            font-size: 22px;
            font-weight: 800;
            color: #1e1b4b;
            margin: 0 0 4px 0;
          }
          .subtitle {
            font-size: 13px;
            color: #4f46e5;
            font-weight: 700;
            margin: 0;
          }
          .status-badge {
            background: #eef2ff;
            color: #4338ca;
            padding: 6px 14px;
            border-radius: 20px;
            font-size: 12px;
            font-weight: 800;
            text-transform: uppercase;
            border: 1px solid #c7d2fe;
          }
          .grid {
            display: grid;
            grid-template-columns: 1fr 1fr;
            gap: 16px;
            margin-bottom: 20px;
          }
          .box {
            background: #f8fafc;
            border-radius: 8px;
            padding: 12px 14px;
          }
          .label {
            font-size: 11px;
            text-transform: uppercase;
            color: #64748b;
            font-weight: 700;
            margin-bottom: 4px;
          }
          .val {
            font-size: 14px;
            font-weight: 700;
            color: #0f172a;
          }
          table {
            width: 100%;
            border-collapse: collapse;
            margin: 20px 0;
            font-size: 13px;
          }
          th {
            background: #f1f5f9;
            text-align: left;
            padding: 8px 10px;
            color: #475569;
            font-weight: 700;
          }
          td {
            padding: 8px 10px;
            border-bottom: 1px solid #e2e8f0;
          }
          .total-box {
            background: #eef2ff;
            border: 1px solid #c7d2fe;
            border-radius: 8px;
            padding: 14px;
            display: flex;
            justify-content: space-between;
            align-items: center;
            margin: 20px 0;
          }
          .total-title {
            font-size: 14px;
            font-weight: 700;
            color: #312e81;
          }
          .total-val {
            font-size: 20px;
            font-weight: 900;
            color: #4338ca;
          }
          .footer-box {
            background: #f8fafc;
            border-radius: 8px;
            padding: 14px;
            font-size: 12px;
            color: #475569;
            margin-top: 20px;
            line-height: 1.5;
          }
          @media print {
            body { padding: 0; }
            .voucher { border: none; padding: 0; }
          }
        </style>
      </head>
      <body>
        <div class="voucher">
          <div class="header">
            <div>
              <h1 class="title">THE NITRO STATION</h1>
              <p class="subtitle">GAMING ADDA • HUBLI</p>
            </div>
            <div class="status-badge">${escapeHtml(booking.status)}</div>
          </div>

          <div class="grid">
            <div class="box">
              <div class="label">Booking ID</div>
              <div class="val" style="font-family:monospace; color:#4338ca">${escapeHtml(booking.bookingCode)}</div>
            </div>
            <div class="box">
              <div class="label">Customer</div>
              <div class="val">${escapeHtml(booking.customerName)} (+91 ${escapeHtml(booking.customerPhone)})</div>
            </div>
            <div class="box">
              <div class="label">Experience & Game</div>
              <div class="val">${escapeHtml(booking.experienceName)} – ${escapeHtml(getDisplayGameWithNote(booking.gameName))}</div>
            </div>
            <div class="box">
              <div class="label">Schedule</div>
              <div class="val">${escapeHtml(formatDateIN(booking.date))} | ${escapeHtml(booking.displayTimeRange)} (${escapeHtml(booking.durationLabel)})</div>
            </div>
            <div class="box">
              <div class="label">Players</div>
              <div class="val">${Number(booking.playersCount) || 1} Player(s)</div>
            </div>
            <div class="box">
              <div class="label">Assigned Station</div>
              <div class="val">${escapeHtml(booking.stationName || 'Assigned by Store Manager')}</div>
            </div>
          </div>

          <table>
            <thead>
              <tr>
                <th>Item / Description</th>
                <th style="text-align:right">Amount</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>Gaming Session: ${escapeHtml(booking.experienceName)} (${escapeHtml(booking.durationLabel)})</td>
                <td style="text-align:right">₹${Number(booking.pricing?.gamingTotal) || 0}</td>
              </tr>
              ${snacksRows}
            </tbody>
          </table>

          <div class="total-box">
            <div>
              <div class="total-title">Total Payable at Store Counter</div>
              <div style="font-size:11px; color:#475569">Payment Status: <strong>${escapeHtml((booking.paymentStatus || 'unpaid').toUpperCase())}</strong> (${escapeHtml((booking.paymentMethod || 'cash').toUpperCase())})</div>
            </div>
            <div class="total-val">₹${Number(booking.pricing?.grandTotal) || 0}</div>
          </div>

          <div class="footer-box">
            <strong>Store Location:</strong><br />
            Shop No. 6, Channamma Arcade, Prashant Layout, Vidyanagar, Hubli – 580031, Karnataka, India<br />
            <strong>Helpline / WhatsApp:</strong> +91 8088147099<br />
            <strong>Get Directions:</strong> https://maps.app.goo.gl/oNoAPxpcmVDkoER57
          </div>
        </div>
        <script>
          window.onload = function() {
            window.print();
          };
        </script>
      </body>
    </html>
  `;

  printWindow.document.write(html);
  printWindow.document.close();
}
