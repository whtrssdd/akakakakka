import { LMS_BASE_URL } from './constants.js';
import { state } from './state.js';

export const $ = (selector) => document.querySelector(selector);
export const $$ = (selector) => [...document.querySelectorAll(selector)];

export function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>'"]/g, (character) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;'
  })[character]);
}

export function icon(name) {
  return `<svg aria-hidden="true"><use href="#icon-${name}"></use></svg>`;
}

export function safeUrl(value) {
  if (!value) return null;
  try {
    const url = new URL(value);
    return ['http:', 'https:'].includes(url.protocol) ? url.href : null;
  } catch (error) {
    return null;
  }
}

export function courseLmsUrl(courseId) {
  if (!courseId || courseId === 'all') return null;
  const raw = String(courseId).trim();
  if (/^\d+$/.test(raw)) {
    return `${LMS_BASE_URL}/course/view.php?id=${raw}`;
  }
  const matched = state.data.courses.find((c) => String(c.id) === raw || c.name === raw);
  if (matched && /^\d+$/.test(String(matched.id))) {
    return `${LMS_BASE_URL}/course/view.php?id=${matched.id}`;
  }
  return safeUrl(matched?.url);
}

export function resolveActivityUrl(item, fallbackMod = 'assign') {
  const direct = safeUrl(item.url);
  if (direct) return direct;
  const cmid = item.cmid || item.courseModuleId;
  if (cmid && /^\d+$/.test(String(cmid))) {
    const mod = item.type === 'Kuis' || fallbackMod === 'quiz' ? 'quiz' : 'assign';
    return `${LMS_BASE_URL}/mod/${mod}/view.php?id=${cmid}`;
  }
  return courseLmsUrl(item.courseId);
}

export function formatDate(value, options = {}) {
  if (!value) return 'Tanpa tenggat';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Tanggal tidak tersedia';
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric', month: 'short', year: 'numeric', ...options
  }).format(date);
}

export function formatDateTime(value) {
  if (!value) return 'Tanpa tenggat';
  return formatDate(value, { hour: '2-digit', minute: '2-digit' });
}

export function getInitials(name) {
  return String(name || 'M').trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toUpperCase();
}

export function externalLink(url, label) {
  const href = safeUrl(url);
  return href
    ? `<a class="button button--secondary button--small" href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer">${label} ↗</a>`
    : '';
}
