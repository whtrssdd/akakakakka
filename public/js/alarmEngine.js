import { APP_NAME, BASE_DOCUMENT_TITLE, LMS_BASE_URL } from './constants.js';
import { state } from './state.js';
import { $, courseLmsUrl, escapeHtml, formatDateTime, icon, safeUrl } from './utils.js';
import { detectTaskCategory } from './academic.js';

const alarmState = {
  countdownTimer: null,
  soundTimer: null,
  titleTimer: null,
  audioCtx: null,
  compressor: null,
  autoTriggered: false,
  secondsLeft: 0,
  activeAssignment: null
};

export function isAlarmActive() {
  return Boolean(alarmState.activeAssignment);
}

export function requestNotificationPermission() {
  if (!('Notification' in window)) return;
  if (Notification.permission === 'default') {
    Notification.requestPermission().catch(() => {});
  }
}

function sendSystemAlarmNotification(assignment, urgentWarning = false) {
  if (!('Notification' in window) || Notification.permission !== 'granted') return;
  try {
    const title = urgentWarning
      ? '⚠️ LAYAR TERKUNCI! KEMBALI KE TUGAS!'
      : `🚨 ${APP_NAME}: ${assignment.course}`;
    const notification = new Notification(title, {
      body: `${assignment.title} — Segera buka course tugas ini untuk membuka kunci layar.`,
      tag: 'buff-lms-course-alarm-lock',
      renotify: true,
      requireInteraction: true
    });
    notification.onclick = () => {
      window.focus();
      enterFullscreenLock();
      notification.close();
    };
  } catch (error) {
    // Abaikan pembatasan notifikasi desktop.
  }
}

async function lockKeyboard() {
  try {
    if (navigator.keyboard?.lock) {
      await navigator.keyboard.lock([
        'Escape', 'Tab', 'F5', 'F11',
        'AltLeft', 'AltRight',
        'ControlLeft', 'ControlRight',
        'MetaLeft', 'MetaRight'
      ]);
    }
  } catch (error) {
    // Tidak semua browser mendukung Keyboard Lock API.
  }
}

function unlockKeyboard() {
  try {
    if (navigator.keyboard?.unlock) navigator.keyboard.unlock();
  } catch (error) {
    // Abaikan.
  }
}

async function enterFullscreenLock() {
  if (!isAlarmActive()) return;
  try {
    if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
      await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
    }
    await lockKeyboard();
  } catch (error) {
    // Terkunci otomatis pada interaksi pertama.
  }
}

function exitFullscreenLock() {
  unlockKeyboard();
  try {
    if (document.fullscreenElement && document.exitFullscreen) {
      document.exitFullscreen().catch(() => {});
    }
  } catch (error) {
    // Abaikan.
  }
}

export function primeAlarmAudio() {
  const AudioContextClass = window.AudioContext || window.webkitAudioContext;
  if (!AudioContextClass) return;
  if (!alarmState.audioCtx) {
    const ctx = new AudioContextClass();
    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.setValueAtTime(-10, ctx.currentTime);
    compressor.knee.setValueAtTime(8, ctx.currentTime);
    compressor.ratio.setValueAtTime(12, ctx.currentTime);
    compressor.attack.setValueAtTime(0.002, ctx.currentTime);
    compressor.release.setValueAtTime(0.12, ctx.currentTime);
    compressor.connect(ctx.destination);
    alarmState.audioCtx = ctx;
    alarmState.compressor = compressor;
  }
  if (alarmState.audioCtx.state === 'suspended') {
    alarmState.audioCtx.resume().catch(() => {});
  }
}

function playAlarmPulse() {
  if (!isAlarmActive()) return;
  primeAlarmAudio();
  const ctx = alarmState.audioCtx;
  const output = alarmState.compressor || ctx?.destination;
  if (!ctx || !output) return;

  const now = ctx.currentTime;
  const siren = ctx.createOscillator();
  const sirenGain = ctx.createGain();
  siren.type = 'sawtooth';
  siren.frequency.setValueAtTime(1450, now);
  siren.frequency.linearRampToValueAtTime(2650, now + 0.24);
  siren.frequency.linearRampToValueAtTime(1450, now + 0.48);

  sirenGain.gain.setValueAtTime(0.01, now);
  sirenGain.gain.linearRampToValueAtTime(0.9, now + 0.02);
  sirenGain.gain.setValueAtTime(0.9, now + 0.45);
  sirenGain.gain.exponentialRampToValueAtTime(0.01, now + 0.5);

  siren.connect(sirenGain);
  sirenGain.connect(output);
  siren.start(now);
  siren.stop(now + 0.51);

  [2350, 2950, 2350].forEach((freq, idx) => {
    const start = now + idx * 0.16;
    const stop = start + 0.13;
    const beep = ctx.createOscillator();
    const beepGain = ctx.createGain();
    beep.type = 'square';
    beep.frequency.setValueAtTime(freq, start);

    beepGain.gain.setValueAtTime(0.01, start);
    beepGain.gain.linearRampToValueAtTime(0.85, start + 0.01);
    beepGain.gain.exponentialRampToValueAtTime(0.01, stop);

    beep.connect(beepGain);
    beepGain.connect(output);
    beep.start(start);
    beep.stop(stop + 0.01);
  });
}

function startAlarmSound() {
  stopAlarmSound();
  playAlarmPulse();
  alarmState.soundTimer = setInterval(playAlarmPulse, 520);
}

function stopAlarmSound() {
  clearInterval(alarmState.soundTimer);
  alarmState.soundTimer = null;
}

function startTitleFlash(assignment) {
  stopTitleFlash();
  let toggle = false;
  alarmState.titleTimer = setInterval(() => {
    toggle = !toggle;
    document.title = toggle
      ? `🚨 ${APP_NAME}! BUKA COURSE SEKARANG!`
      : `⚠️ ${assignment.course} — ${assignment.title}`;
  }, 450);
}

function stopTitleFlash() {
  clearInterval(alarmState.titleTimer);
  alarmState.titleTimer = null;
  document.title = BASE_DOCUMENT_TITLE;
}

export function updateDemoAlarmBanner() {
  const statusEl = $('#demo-alarm-status');
  if (!statusEl) return;
  if (state.mode !== 'demo') {
    statusEl.textContent = '';
    return;
  }
  statusEl.textContent = alarmState.secondsLeft > 0 && !alarmState.autoTriggered
    ? `· Alarm otomatis dalam ${alarmState.secondsLeft} detik`
    : '· Mode kunci course siap diuji';
}

export function dismissDemoAlarmBlocker(openedCourse = false, onNotify = null) {
  const assignment = alarmState.activeAssignment;
  stopAlarmSound();
  stopTitleFlash();
  alarmState.activeAssignment = null;
  $('#app-shell').inert = false;
  $('#login-view').inert = false;
  document.body.classList.remove('alarm-locked');
  const blocker = $('#alarm-blocker');
  blocker.hidden = true;
  blocker.innerHTML = '';
  exitFullscreenLock();
  updateDemoAlarmBanner();
  if (openedCourse && assignment && onNotify) {
    onNotify(`Membuka course ${assignment.course}. Kunci layar dilepas.`);
  }
}

export function resetDemoAlarm() {
  clearInterval(alarmState.countdownTimer);
  alarmState.countdownTimer = null;
  alarmState.autoTriggered = false;
  alarmState.secondsLeft = 0;
  dismissDemoAlarmBlocker(false);
}

export function triggerDemoAlarmBlocker(assignment, onNotify = null) {
  if (!assignment) return;
  clearInterval(alarmState.countdownTimer);
  alarmState.countdownTimer = null;
  alarmState.secondsLeft = 0;
  alarmState.autoTriggered = true;
  alarmState.activeAssignment = assignment;
  updateDemoAlarmBanner();

  const category = detectTaskCategory(assignment);
  const courseHref = safeUrl(assignment.courseUrl || assignment.url) || courseLmsUrl(assignment.courseId) || LMS_BASE_URL;
  $('#app-shell').inert = true;
  $('#login-view').inert = true;
  document.body.classList.add('alarm-locked');

  const blocker = $('#alarm-blocker');
  blocker.hidden = false;
  blocker.innerHTML = `
    <div class="alarm-blocker__top">
      <span class="alarm-blocker__mode">🚨 ${APP_NAME} · ${escapeHtml(category.name.toUpperCase())}</span>
      <span class="alarm-blocker__lock-pill">AKSES TERBATAS HANYA KE COURSE TUGAS</span>
    </div>
    <div class="alarm-blocker__card">
      <div class="alarm-blocker__icon-wrap">
        <div class="alarm-blocker__ring"></div>
        <div class="alarm-blocker__icon">${icon('bell')}</div>
      </div>
      <span class="alarm-blocker__eyebrow">ALARM TENGGAT TUGAS AKTIF</span>
      <h2 id="alarm-title" class="alarm-blocker__title">${escapeHtml(assignment.title)}</h2>
      <div class="alarm-blocker__course-box">
        <span>SATU-SATUNYA COURSE YANG DIIZINKAN</span>
        <strong>${escapeHtml(assignment.course)}</strong>
      </div>
      <p class="alarm-blocker__deadline">Batas Waktu: <strong>${escapeHtml(formatDateTime(assignment.dueDate))}</strong></p>
      <p class="alarm-blocker__notice">
        Seluruh tampilan dashboard dan navigasi diblokir. Alarm tidak dapat dimatikan sampai Anda membuka course tugas tersebut.
      </p>
      <a id="alarm-open-course-btn" class="button alarm-blocker__cta" href="${escapeHtml(courseHref)}" target="_blank" rel="noopener noreferrer">
        Buka Course: ${escapeHtml(assignment.course)} ↗
      </a>
    </div>
  `;

  const openBtn = $('#alarm-open-course-btn');
  openBtn.addEventListener('click', () => dismissDemoAlarmBlocker(true, onNotify));

  enterFullscreenLock();
  startAlarmSound();
  startTitleFlash(assignment);
  sendSystemAlarmNotification(assignment, false);
  openBtn.focus();
}

export function startDemoAlarmCountdown(onNotify = null) {
  resetDemoAlarm();
  alarmState.secondsLeft = 8;
  updateDemoAlarmBanner();

  alarmState.countdownTimer = setInterval(() => {
    if (state.mode !== 'demo') {
      resetDemoAlarm();
      return;
    }
    alarmState.secondsLeft -= 1;
    updateDemoAlarmBanner();

    if (alarmState.secondsLeft <= 0) {
      clearInterval(alarmState.countdownTimer);
      alarmState.countdownTimer = null;
      const target = state.data.assignments[0];
      if (target) triggerDemoAlarmBlocker(target, onNotify);
    }
  }, 1000);
}

export function bindGlobalAlarmGuards(onEscapeWhenIdle) {
  ['pointerdown', 'keydown', 'touchstart'].forEach((eventName) => {
    document.addEventListener(eventName, () => {
      if (isAlarmActive()) {
        primeAlarmAudio();
        enterFullscreenLock();
      }
    }, true);
  });

  document.addEventListener('contextmenu', (event) => {
    if (isAlarmActive()) event.preventDefault();
  }, true);

  document.addEventListener('keydown', (event) => {
    if (isAlarmActive()) {
      const openBtn = $('#alarm-open-course-btn');
      if (event.key === 'Enter' && document.activeElement === openBtn) return;
      event.preventDefault();
      event.stopPropagation();
      if (openBtn) openBtn.focus();
      return;
    }
    if (event.key === 'Escape' && onEscapeWhenIdle) onEscapeWhenIdle();
  }, true);

  window.addEventListener('beforeunload', (event) => {
    if (isAlarmActive()) {
      event.preventDefault();
      event.returnValue = '';
    }
  });

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && isAlarmActive()) {
      sendSystemAlarmNotification(alarmState.activeAssignment, true);
    } else if (!document.hidden && isAlarmActive()) {
      enterFullscreenLock();
    }
  });

  document.addEventListener('fullscreenchange', () => {
    if (isAlarmActive() && document.fullscreenElement) lockKeyboard();
  });
}
