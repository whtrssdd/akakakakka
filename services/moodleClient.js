const crypto = require('crypto');
const config = require('../config');

class MoodleError extends Error {
  constructor(message, status = 502) {
    super(message);
    this.name = 'MoodleError';
    this.status = status;
  }
}

function appendArguments(params, args) {
  Object.entries(args).forEach(([key, value]) => {
    if (value === undefined || value === null) return;

    if (Array.isArray(value)) {
      value.forEach((item, index) => params.append(`${key}[${index}]`, String(item)));
      return;
    }

    params.append(key, String(value));
  });
}

async function postForm(url, params) {
  let response;

  try {
    response = await fetch(url, {
      method: 'POST',
      body: params,
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      signal: AbortSignal.timeout(config.requestTimeoutMs)
    });
  } catch (error) {
    const isTimeout = error.name === 'TimeoutError' || error.name === 'AbortError';
    const message = isTimeout
      ? 'Moodle tidak merespons. Silakan coba lagi.'
      : 'Tidak dapat terhubung ke server Moodle.';
    throw new MoodleError(message);
  }

  if (!response.ok) {
    throw new MoodleError(`Moodle merespons dengan status HTTP ${response.status}.`);
  }

  let data;
  try {
    data = await response.json();
  } catch (error) {
    throw new MoodleError('Moodle mengembalikan respons yang tidak valid.');
  }

  if (data && (data.exception || data.error)) {
    throw new MoodleError(data.message || data.error || 'Permintaan Moodle gagal.', 400);
  }

  return data;
}

async function callMoodle(token, wsfunction, args = {}) {
  const params = new URLSearchParams({
    wstoken: token,
    wsfunction,
    moodlewsrestformat: 'json'
  });
  appendArguments(params, args);

  return postForm(`${config.moodleBaseUrl}/webservice/rest/server.php`, params);
}

async function getSiteInfo(token) {
  const data = await callMoodle(token, 'core_webservice_get_site_info');
  return {
    id: data.userid,
    name: data.fullname || data.username || 'Pengguna Moodle',
    username: data.username || ''
  };
}

function createMicrosoftLoginUrl() {
  return `${config.moodleBaseUrl}/login/index.php?loginredirect=1`;
}

function createSsoLaunchUrl(passport) {
  const params = new URLSearchParams({
    service: config.moodleService,
    passport,
    urlscheme: config.moodleUrlScheme,
    confirmed: '1'
  });
  return `${config.moodleBaseUrl}/admin/tool/mobile/launch.php?${params}`;
}

function normalizeMoodleCookie(value) {
  const input = String(value || '').trim().replace(/^cookie:\s*/i, '');
  if (!input || /[\r\n]/.test(input)) {
    throw new MoodleError('Cookie MoodleSession tidak valid.', 400);
  }

  let cookiePair = input.includes('=') ? input : `MoodleSession=${input}`;
  if (cookiePair.includes(';')) {
    cookiePair = cookiePair.split(';').map((part) => part.trim())
      .find((part) => /^MoodleSession[a-z\d_-]*=/i.test(part)) || '';
  }

  const separator = cookiePair.indexOf('=');
  const name = cookiePair.slice(0, separator).trim();
  const cookieValue = cookiePair.slice(separator + 1).trim();
  if (!/^MoodleSession[a-z\d_-]*$/i.test(name) || !cookieValue || cookieValue.length > 4096) {
    throw new MoodleError('Salin nilai cookie MoodleSession dari situs LMS Telkom.', 400);
  }

  return `${name}=${cookieValue}`;
}

function extractSsoToken(location, html = '') {
  const locationMatch = String(location || '').match(/(?:[?&/]|^)token=([^\s&#]+)/i);
  if (locationMatch) return locationMatch[1];

  const htmlMatch = String(html || '').match(/moodlemobile:\/\/token=([a-z\d+/=]+)/i);
  return htmlMatch ? htmlMatch[1] : null;
}

function decodeSsoToken(launchValue, passport) {
  let encoded = String(launchValue || '').trim();
  const tokenMatch = encoded.match(/(?:[?&/]|^)token=([^\s&#]+)/i);
  if (tokenMatch) encoded = tokenMatch[1];

  try {
    encoded = decodeURIComponent(encoded);
  } catch (error) {
    throw new MoodleError('Format tautan token Moodle tidak valid.', 400);
  }

  if (!/^[a-z\d+/]+={0,2}$/i.test(encoded) || encoded.length % 4 === 1) {
    throw new MoodleError('Tempel tautan lengkap moodlemobile://token=... atau token Base64.', 400);
  }

  const parts = Buffer.from(encoded, 'base64').toString('utf8').split(':::');
  if (parts.length < 2 || !parts[1]) {
    throw new MoodleError('Isi token Moodle tidak dapat dibaca.', 400);
  }

  const expectedSiteId = crypto.createHash('md5')
    .update(`${config.moodleBaseUrl}${passport}`)
    .digest('hex');
  const actualSiteId = Buffer.from(parts[0]);
  const expectedSiteIdBuffer = Buffer.from(expectedSiteId);
  const validPassport = actualSiteId.length === expectedSiteIdBuffer.length
    && crypto.timingSafeEqual(actualSiteId, expectedSiteIdBuffer);

  if (!validPassport) {
    throw new MoodleError('Token tidak cocok dengan sesi login. Ulangi Masuk dengan Microsoft.', 400);
  }

  if (!/^[a-z\d]{16,128}$/i.test(parts[1])) {
    throw new MoodleError('Token web service Moodle tidak valid.', 400);
  }

  return parts[1];
}

async function getTokenFromCookie(cookieInput, passport) {
  const cookie = normalizeMoodleCookie(cookieInput);
  let response;

  try {
    response = await fetch(createSsoLaunchUrl(passport), {
      headers: {
        Cookie: cookie,
        Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124.0 Safari/537.36'
      },
      redirect: 'manual',
      signal: AbortSignal.timeout(config.requestTimeoutMs)
    });
  } catch (error) {
    const isTimeout = error.name === 'TimeoutError' || error.name === 'AbortError';
    throw new MoodleError(
      isTimeout
        ? 'Permintaan penukaran sesi Moodle habis waktu. Silakan coba lagi.'
        : 'Tidak dapat menghubungi Moodle untuk menukar sesi menjadi token.'
    );
  }

  let encoded = extractSsoToken(response.headers.get('location'));
  if (!encoded && response.status === 200) {
    const html = await response.text();
    encoded = extractSsoToken('', html);
  }

  if (!encoded) {
    throw new MoodleError(
      'Moodle tidak menerbitkan token. Cookie mungkin kedaluwarsa; ambil ulang MoodleSession setelah login.',
      401
    );
  }

  return decodeSsoToken(encoded, passport);
}

async function completeSso(launchValue, passport) {
  const token = decodeSsoToken(launchValue, passport);
  const user = await getSiteInfo(token);
  return { token, user };
}

async function completeSsoWithCookie(cookieInput, passport) {
  const token = await getTokenFromCookie(cookieInput, passport);
  const user = await getSiteInfo(token);
  return { token, user };
}

async function login(username, password) {
  let tokenData;
  try {
    tokenData = await postForm(`${config.moodleBaseUrl}/login/token.php`, new URLSearchParams({
      username,
      password,
      service: config.moodleService
    }));
  } catch (error) {
    if (error instanceof MoodleError && error.status === 400) {
      throw new MoodleError(error.message, 401);
    }
    throw error;
  }

  if (!tokenData.token) {
    throw new MoodleError('Token Moodle tidak ditemukan. Periksa konfigurasi web service.', 401);
  }

  const user = await getSiteInfo(tokenData.token);
  return { token: tokenData.token, user };
}

module.exports = {
  MoodleError,
  callMoodle,
  completeSso,
  completeSsoWithCookie,
  createMicrosoftLoginUrl,
  createSsoLaunchUrl,
  decodeSsoToken,
  extractSsoToken,
  login,
  normalizeMoodleCookie
};
