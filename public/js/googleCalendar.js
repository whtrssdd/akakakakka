import { LMS_BASE_URL } from './constants.js';
import { escapeHtml, formatDateTime, icon, resolveActivityUrl } from './utils.js';

function toGoogleCalendarTimestamp(dateObj) {
  return dateObj.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
}

export function buildGoogleCalendarUrl(item, kind = 'Tugas') {
  const titlePrefix = kind === 'Kuis' ? '[Kuis]' : '[Tugas]';
  const text = `${titlePrefix} ${item.title} — ${item.course}`;
  const targetRaw = kind === 'Kuis' ? (item.closeDate || item.openDate) : item.dueDate;

  let endDate;
  if (targetRaw && Number.isFinite(new Date(targetRaw).getTime())) {
    endDate = new Date(targetRaw);
  } else {
    endDate = new Date(Date.now() + 24 * 60 * 60 * 1000);
    endDate.setHours(19, 0, 0, 0);
  }
  const startDate = new Date(endDate.getTime() - 60 * 60 * 1000);

  const lmsUrl = resolveActivityUrl(item, kind === 'Kuis' ? 'quiz' : 'assign') || LMS_BASE_URL;
  const cleanDesc = String(item.description || '').trim();
  const details = [
    `Mata Kuliah: ${item.course}`,
    `Jenis: ${kind}`,
    targetRaw ? `Batas Waktu: ${formatDateTime(targetRaw)}` : 'Catatan: Tugas tanpa tenggat di LMS (jadwal pengingat mandiri)',
    `Link LMS: ${lmsUrl}`,
    cleanDesc ? `\nDeskripsi:\n${cleanDesc}` : ''
  ].filter(Boolean).join('\n');

  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text,
    dates: `${toGoogleCalendarTimestamp(startDate)}/${toGoogleCalendarTimestamp(endDate)}`,
    details,
    location: lmsUrl
  });

  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

export function googleCalendarLink(item, kind = 'Tugas') {
  const gcalUrl = buildGoogleCalendarUrl(item, kind);
  return `<a class="button button--gcal button--small" href="${escapeHtml(gcalUrl)}" target="_blank" rel="noopener noreferrer" title="Tambahkan jadwal ke Google Calendar">${icon('calendar')} Google Calendar</a>`;
}
