import { Booking } from '../../shared/types';

/**
 * Generates and downloads an iCalendar (.ics) file for a confirmed/upcoming booking
 */
export function downloadBookingIcs(booking: Booking): void {
  if (booking.status === 'Cancelled' || booking.status === 'Rejected') {
    alert('Cannot add cancelled or rejected bookings to your calendar.');
    return;
  }

  // Booking date: "YYYY-MM-DD", StartTime: "HH:MM", EndTime: "HH:MM"
  const [year, month, day] = booking.date.split('-').map(Number);
  const [startH, startM] = booking.startTime.split(':').map(Number);
  const [endH, endM] = booking.endTime.split(':').map(Number);

  // Format as UTC/Local string: YYYYMMDDTHHmmss
  const pad = (n: number) => String(n).padStart(2, '0');
  const dtStart = `${year}${pad(month)}${pad(day)}T${pad(startH)}${pad(startM)}00`;
  const dtEnd = `${year}${pad(month)}${pad(day)}T${pad(endH)}${pad(endM)}00`;
  const now = new Date().toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';

  const title = `The Nitro Station – ${booking.experienceName}${booking.gameName ? ` (${booking.gameName})` : ''}`;
  const location = 'Shop No. 6, Channamma Arcade, Prashant Layout, Vidyanagar, Hubli – 580031, Karnataka, India';
  const description = `Booking ID: ${booking.bookingCode}\\nExperience: ${booking.experienceName}\\nPlayers: ${booking.playersCount}\\nTotal Payable: INR ${booking.pricing.grandTotal}\\nDirections: https://maps.app.goo.gl/oNoAPxpcmVDkoER57`;

  const icsContent = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//The Nitro Station//Gaming Adda Hubli//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:tns-${booking.id}@thenitrostation.com`,
    `DTSTAMP:${now}`,
    `DTSTART;TZID=Asia/Kolkata:${dtStart}`,
    `DTEND;TZID=Asia/Kolkata:${dtEnd}`,
    `SUMMARY:${title}`,
    `DESCRIPTION:${description}`,
    `LOCATION:${location}`,
    'STATUS:CONFIRMED',
    'BEGIN:VALARM',
    'TRIGGER:-PT2H',
    'ACTION:DISPLAY',
    'DESCRIPTION:Reminder: Gaming session at The Nitro Station starts in 2 hours!',
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR'
  ].join('\r\n');

  const blob = new Blob([icsContent], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `TheNitroStation_${booking.bookingCode}.ics`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/**
 * Generates a Google Calendar Web URL for quick addition
 */
export function getGoogleCalendarUrl(booking: Booking): string {
  const [year, month, day] = booking.date.split('-').map(Number);
  const [startH, startM] = booking.startTime.split(':').map(Number);
  const [endH, endM] = booking.endTime.split(':').map(Number);

  const pad = (n: number) => String(n).padStart(2, '0');
  const dtStart = `${year}${pad(month)}${pad(day)}T${pad(startH)}${pad(startM)}00`;
  const dtEnd = `${year}${pad(month)}${pad(day)}T${pad(endH)}${pad(endM)}00`;

  const title = `The Nitro Station – ${booking.experienceName}`;
  const details = `Booking ID: ${booking.bookingCode}\nTotal: ₹${booking.pricing.grandTotal}\nDirections: https://maps.app.goo.gl/oNoAPxpcmVDkoER57`;
  const location = 'Shop No. 6, Channamma Arcade, Vidyanagar, Hubli – 580031';

  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: title,
    dates: `${dtStart}/${dtEnd}`,
    details,
    location,
    ctz: 'Asia/Kolkata'
  });

  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}
