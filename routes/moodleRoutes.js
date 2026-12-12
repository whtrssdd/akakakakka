const express = require('express');
const controller = require('../controllers/moodleController');

const router = express.Router();

function requireAuth(req, res, next) {
  if (!req.session.moodle?.token) {
    return res.status(401).json({ message: 'Sesi berakhir. Silakan login kembali.' });
  }
  return next();
}

router.get('/health', (req, res) => {
  res.json({ status: 'ok', message: 'Server Buff LMS berjalan.' });
});

router.get('/auth/sso/login', controller.startMicrosoftLogin);
router.get('/auth/sso/start', controller.startSso);
router.post('/auth/sso/complete', controller.completeSso);
router.post('/auth/sso/cookie', controller.completeSsoWithCookie);
router.post('/auth/sso/cancel', controller.cancelSso);
router.post('/auth/login', controller.login);
router.post('/auth/logout', controller.logout);
router.get('/auth/session', controller.session);
router.get('/dashboard', requireAuth, controller.dashboard);

module.exports = router;
