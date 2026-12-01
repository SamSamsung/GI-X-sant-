/**
 * Flux ICS (RFC 5545) : synchronisation avec le calendrier du téléphone (Google, Apple, Outlook)
 * par abonnement à une URL privée. Les intitulés restent « sport » : Check-up, Séance staff…
 */
import type { CalendarItem } from './types';

const fmt = (iso: string) => iso.replace(/[-:]/g, '').replace(/\.\d{3}/, '');
const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');

export function toICS(items: CalendarItem[], calName = 'Performance'): string {
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//GIX//Performance//FR', 'CALSCALE:GREGORIAN', `X-WR-CALNAME:${esc(calName)}`];
  const stamp = fmt(new Date().toISOString());
  for (const i of items) {
    lines.push(
      'BEGIN:VEVENT',
      `UID:${i.id}@gix.app`,
      `DTSTAMP:${stamp}`,
      `DTSTART:${fmt(i.start)}`,
      `DTEND:${fmt(i.end)}`,
      `SUMMARY:${esc(i.title)}`,
      ...(i.location ? [`LOCATION:${esc(i.location)}`] : []),
      ...(i.kind === 'checkup' || i.kind === 'staff'
        ? ['BEGIN:VALARM', 'ACTION:DISPLAY', 'TRIGGER:-PT1H', `DESCRIPTION:${esc(i.title)}`, 'END:VALARM', 'BEGIN:VALARM', 'ACTION:DISPLAY', 'TRIGGER:-P1D', `DESCRIPTION:${esc(i.title)}`, 'END:VALARM']
        : []),
      'END:VEVENT',
    );
  }
  lines.push('END:VCALENDAR');
  return lines.join('\r\n');
}
