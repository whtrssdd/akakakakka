const crypto = require('crypto');
const moodleService = require('../services/moodleService');

const SSO_TTL_MS = 15 * 60 * 1000;

function regenerateSession(req) {
  return new Promise((resolve, reject) => {
    req.session.regenerate((error) => (error ? reject(error) : resolve()));
  });
}

async function saveMoodleSession(req, { token, user }) {
  await regenerateSession(req);
  req.session.moodle = { token, user };
}

function validateSsoSession(req, res) {
  const sso = req.session.sso;
  if (!sso?.passport) {
    res.status(400).json({ message: 'Mulai dari tombol Masuk dengan Microsoft terlebih dahulu.' });
    return null;
  }

  if (Date.now() - sso.createdAt > SSO_TTL_MS) {
    delete req.session.sso;
    res.status(400).json({ message: 'Sesi login Microsoft kedaluwarsa. Silakan ulangi login.' });
    return null;
  }

  return sso.passport;
}

function beginSso(req, res, next, createRedirectUrl) {
  const passport = crypto.randomBytes(32).toString('hex');
  req.session.sso = { passport, createdAt: Date.now() };
  req.session.save((error) => {
    if (error) return next(error);
    return res.redirect(createRedirectUrl(passport));
  });
}

function startMicrosoftLogin(req, res, next) {
  beginSso(req, res, next, moodleService.createMicrosoftLoginUrl);
}

function startSso(req, res, next) {
  beginSso(req, res, next, moodleService.createSsoLaunchUrl);
}

async function completeSso(req, res, next) {
  try {
    const passport = validateSsoSession(req, res);
    if (!passport) return undefined;

    const launchValue = String(req.body.launchToken || '').trim();
    if (!launchValue) {
      return res.status(400).json({ message: 'Tautan token Moodle wajib diisi.' });
    }

    const auth = await moodleService.completeSso(launchValue, passport);
    await saveMoodleSession(req, auth);
    return res.json({ authenticated: true, user: auth.user });
  } catch (error) {
    return next(error);
  }
}

async function completeSsoWithCookie(req, res, next) {
  try {
    const passport = validateSsoSession(req, res);
    if (!passport) return undefined;

    const cookie = String(req.body.moodleCookie || '').trim();
    if (!cookie) {
      return res.status(400).json({ message: 'Cookie MoodleSession wajib diisi.' });
    }

    const auth = await moodleService.completeSsoWithCookie(cookie, passport);
    await saveMoodleSession(req, auth);
    return res.json({ authenticated: true, user: auth.user });
  } catch (error) {
    return next(error);
  }
}

function cancelSso(req, res) {
  delete req.session.sso;
  res.json({ ssoPending: false });
}

async function login(req, res, next) {
  try {
    const username = String(req.body.username || '').trim();
    const password = String(req.body.password || '');

    if (!username || !password) {
      return res.status(400).json({ message: 'Username dan password wajib diisi.' });
    }

    const auth = await moodleService.login(username, password);
    await saveMoodleSession(req, auth);
    return res.json({ authenticated: true, user: auth.user });
  } catch (error) {
    return next(error);
  }
}

function session(req, res) {
  const user = req.session.moodle?.user;
  const ssoPending = Boolean(req.session.sso?.passport)
    && Date.now() - req.session.sso.createdAt <= SSO_TTL_MS;
  res.json({ authenticated: Boolean(user), user: user || null, ssoPending });
}

function logout(req, res, next) {
  req.session.destroy((error) => {
    if (error) return next(error);
    res.clearCookie('connect.sid');
    return res.json({ authenticated: false });
  });
}

async function dashboard(req, res, next) {
  try {
    const { token, user } = req.session.moodle;
    const data = await moodleService.getDashboard(token, user);
    res.json(data);
  } catch (error) {
    next(error);
  }
}

module.exports = {
  cancelSso,
  completeSso,
  completeSsoWithCookie,
  dashboard,
  login,
  logout,
  session,
  startMicrosoftLogin,
  startSso
};
