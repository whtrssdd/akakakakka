const crypto = require('crypto');

function normalizeMoodleUrl(value) {
  const normalized = String(value || '').trim().replace(/\/+$/, '').replace(/\/my$/i, '');
  const url = new URL(normalized);

  if (!['http:', 'https:'].includes(url.protocol)) {
    throw new Error('MOODLE_BASE_URL harus menggunakan HTTP atau HTTPS.');
  }

  return normalized;
}

module.exports = {
  port: Number(process.env.PORT) || 3000,
  moodleBaseUrl: normalizeMoodleUrl(
    process.env.MOODLE_BASE_URL || 'https://lms.telkomuniversity.ac.id'
  ),
  moodleService: process.env.MOODLE_SERVICE || 'moodle_mobile_app',
  moodleUrlScheme: process.env.MOODLE_URL_SCHEME || 'moodlemobile',
  requestTimeoutMs: Number(process.env.MOODLE_TIMEOUT_MS) || 15000,
  sessionSecret: process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex'),
  cookieSecure: process.env.COOKIE_SECURE === 'true'
};
