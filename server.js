const path = require('path');
const express = require('express');
const session = require('express-session');
const morgan = require('morgan');
const config = require('./config');
const moodleRoutes = require('./routes/moodleRoutes');

const app = express();

app.disable('x-powered-by');
if (config.cookieSecure) {
  app.set('trust proxy', 1);
}

app.use(morgan(process.env.NODE_ENV === 'production' ? 'combined' : 'dev'));
app.use(express.json({ limit: '10kb' }));
app.use(express.urlencoded({ extended: false, limit: '10kb' }));
app.use(session({
  secret: config.sessionSecret,
  resave: false,
  saveUninitialized: false,
  cookie: {
    httpOnly: true,
    sameSite: 'lax',
    secure: config.cookieSecure,
    maxAge: 24 * 60 * 60 * 1000
  }
}));

app.use('/api', moodleRoutes);
app.use('/api', (req, res) => {
  res.status(404).json({ message: 'Endpoint API tidak ditemukan.' });
});

app.use(express.static(path.join(__dirname, 'public')));
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.use((error, req, res, next) => {
  console.error(`[${new Date().toISOString()}] ${error.message}`);
  const status = Number(error.status) || 500;
  const message = status >= 500 && !error.status
    ? 'Terjadi kesalahan pada server.'
    : error.message;
  res.status(status).json({ message });
});

if (require.main === module) {
  app.listen(config.port, () => {
    console.log(`Buff LMS berjalan di http://localhost:${config.port}`);
  });
}

module.exports = app;
