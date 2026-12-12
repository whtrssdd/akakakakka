import { APP_NAME, BASE_DOCUMENT_TITLE, LMS_BASE_URL, VIEW_META } from './constants.js';
import { saveCategoryOverrides } from './storage.js';
import { emptyData, getInitialAcademicTermId, state } from './state.js';
import { $, $$, escapeHtml, getInitials } from './utils.js';
import { emptyState, getTermScopedData, isAssignmentComplete } from './academic.js';
import {
  bindGlobalAlarmGuards,
  dismissDemoAlarmBlocker,
  primeAlarmAudio,
  requestNotificationPermission,
  resetDemoAlarm,
  startDemoAlarmCountdown,
  triggerDemoAlarmBlocker
} from './alarmEngine.js';
import { renderOverviewView, stopDemoFocusTimer } from './views/overviewView.js';
import { assignmentResultsHtml, renderAssignmentsView } from './views/assignmentsView.js';
import { renderQuizzesView } from './views/quizzesView.js';
import { renderGradesView } from './views/gradesView.js';
import { renderSettingsView } from './views/settingsView.js';

let toastTimer = null;

function showToast(message) {
  const toast = $('#toast');
  if (!toast || !message) return;
  toast.textContent = message;
  toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toast.hidden = true;
  }, 3400);
}

function showLoginAlert(message, type = 'error') {
  const box = $('#login-alert');
  if (!box) return;
  if (!message) {
    box.hidden = true;
    box.textContent = '';
    return;
  }
  box.className = `alert alert--${type}`;
  box.textContent = message;
  box.hidden = false;
}

async function apiRequest(url, options = {}) {
  const response = await fetch(url, {
    credentials: 'same-origin',
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {})
    },
    ...options
  });

  let payload = {};
  try {
    payload = await response.json();
  } catch (error) {
    payload = {};
  }

  if (!response.ok) {
    const err = new Error(payload.error || payload.message || `Permintaan gagal (${response.status})`);
    err.status = response.status;
    err.payload = payload;
    throw err;
  }

  return payload;
}

function setSidebarOpen(open) {
  const sidebar = $('#sidebar');
  const overlay = $('#sidebar-overlay');
  if (!sidebar || !overlay) return;
  sidebar.classList.toggle('open', open);
  overlay.hidden = !open;
}

function updatePendingBadge() {
  const badge = $('#pending-count');
  if (!badge) return;
  const scoped = getTermScopedData();
  const pending = scoped.assignments.filter((item) => !isAssignmentComplete(item)).length;
  badge.textContent = String(pending);
  badge.hidden = pending === 0;
}

function updateUserShell() {
  const user = state.user || {};
  const name = user.name || user.fullname || 'Mahasiswa Tel-U';
  const subtitle = user.username || user.department || (state.mode === 'demo' ? 'Mode Simulasi Demo' : 'LMS Telkom University');

  if ($('#user-avatar')) $('#user-avatar').textContent = getInitials(name);
  if ($('#user-name')) $('#user-name').textContent = name;
  if ($('#user-subtitle')) $('#user-subtitle').textContent = subtitle;

  const modeBadge = $('#mode-badge');
  if (modeBadge) {
    modeBadge.textContent = state.mode === 'demo' ? 'Mode Demo' : 'Live LMS';
  }

  const demoBanner = $('#demo-banner');
  if (demoBanner) {
    demoBanner.hidden = state.mode !== 'demo';
  }
}

function setActiveScreen(screen) {
  const loading = $('#loading-screen');
  const login = $('#login-view');
  const shell = $('#app-shell');

  if (loading) loading.hidden = screen !== 'loading';
  if (login) login.hidden = screen !== 'login';
  if (shell) shell.hidden = screen !== 'app';
}

function handleTermChange(nextTermId) {
  state.academicTerm = nextTermId;
  state.assignmentCourse = 'all';
  state.quizCourse = 'all';
  state.gradeCourse = 'all';
  updatePendingBadge();
  renderCurrentView();
}

function renderLoadingSkeleton(container) {
  container.innerHTML = `
    <div class="loading-state" aria-busy="true" aria-label="Memuat data akademik">
      <div class="skeleton"></div>
      <div class="skeleton"></div>
      <div class="skeleton"></div>
    </div>
  `;
}

function renderCurrentView() {
  const container = $('#view-container');
  if (!container) return;

  const [title, subtitle] = VIEW_META[state.view] || VIEW_META.overview;
  if ($('#page-title')) $('#page-title').textContent = title;
  if ($('#page-subtitle')) $('#page-subtitle').textContent = subtitle;
  document.title = `${title} · ${APP_NAME}`;

  $$('[data-view]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.view === state.view);
  });

  updatePendingBadge();

  if (state.view === 'overview') {
    renderOverviewView(container, {
      onTermChange: handleTermChange,
      onNotify: showToast
    });
    return;
  }

  if (state.view === 'assignments') {
    renderAssignmentsView(container, {
      onTermChange: handleTermChange
    });
    return;
  }

  if (state.view === 'quizzes') {
    renderQuizzesView(container, {
      onTermChange: handleTermChange
    });
    return;
  }

  if (state.view === 'grades') {
    renderGradesView(container, {
      onTermChange: handleTermChange
    });
    return;
  }

  if (state.view === 'settings') {
    renderSettingsView(container, {
      onNotify: showToast,
      onTestAlarm: () => {
        primeAlarmAudio();
        const scoped = getTermScopedData();
        const sample = scoped.assignments.find((item) => !isAssignmentComplete(item))
          || state.data.assignments[0]
          || {
            id: 'test-alarm-sample',
            title: 'Simulasi Tugas Besar Pemrograman',
            course: 'Struktur Data & Algoritma',
            courseId: 'demo-course',
            dueDate: new Date(Date.now() + 3600 * 1000).toISOString(),
            url: LMS_BASE_URL
          };
        triggerDemoAlarmBlocker(sample, showToast);
      }
    });
  }
}

function switchView(nextView) {
  if (!VIEW_META[nextView]) return;
  state.view = nextView;
  setSidebarOpen(false);
  renderCurrentView();
}

async function fetchDashboardData({ silent = false } = {}) {
  const refreshBtn = $('#refresh-btn');
  const container = $('#view-container');

  if (refreshBtn) {
    refreshBtn.disabled = true;
    refreshBtn.classList.add('loading');
  }
  if (!silent && container) {
    renderLoadingSkeleton(container);
  }

  try {
    const payload = await apiRequest('/api/dashboard');
    state.data = {
      courses: Array.isArray(payload.courses) ? payload.courses : [],
      assignments: Array.isArray(payload.assignments) ? payload.assignments : [],
      quizzes: Array.isArray(payload.quizzes) ? payload.quizzes : [],
      grades: Array.isArray(payload.grades) ? payload.grades : [],
      errors: payload.errors || {}
    };

    if (state.mode === 'demo') {
      state.academicTerm = getInitialAcademicTermId();
    }

    updatePendingBadge();
    renderCurrentView();

    if (silent) {
      showToast('Data LMS berhasil diperbarui.');
    }
  } catch (error) {
    if (error.status === 401) {
      handleSignedOut('Sesi login Anda telah berakhir. Silakan masuk kembali.');
      return;
    }
    if (container) {
      container.innerHTML = emptyState(
        'Gagal memuat data LMS',
        error.message || 'Terjadi gangguan saat mengambil data dari server Moodle.',
        true
      );
    }
  } finally {
    if (refreshBtn) {
      refreshBtn.disabled = false;
      refreshBtn.classList.remove('loading');
    }
  }
}

async function enterAuthenticatedShell(sessionPayload) {
  state.mode = sessionPayload.mode || 'live';
  state.user = sessionPayload.user || null;
  state.academicTerm = getInitialAcademicTermId();
  state.view = 'overview';

  updateUserShell();
  setActiveScreen('app');
  requestNotificationPermission();

  await fetchDashboardData({ silent: false });

  if (state.mode === 'demo') {
    startDemoAlarmCountdown(showToast);
  } else {
    resetDemoAlarm();
  }
}

function handleSignedOut(message = '') {
  resetDemoAlarm();
  stopDemoFocusTimer();
  state.mode = null;
  state.user = null;
  state.data = emptyData();
  state.view = 'overview';
  document.title = BASE_DOCUMENT_TITLE;
  setSidebarOpen(false);
  setActiveScreen('login');
  if (message) {
    showLoginAlert(message, 'info');
  }
}

function bindLoginEvents() {
  const loginForm = $('#login-form');
  const togglePwdBtn = $('#toggle-password');
  const passwordInput = $('#password-input');
  const demoBtn = $('#demo-login-btn');
  const ssoLaunchBtn = $('#sso-launch-btn');
  const ssoHelp = $('#sso-help');
  const ssoCancelBtn = $('#sso-cancel-btn');
  const ssoTokenForm = $('#sso-token-form');

  togglePwdBtn?.addEventListener('click', () => {
    if (!passwordInput) return;
    const isPassword = passwordInput.type === 'password';
    passwordInput.type = isPassword ? 'text' : 'password';
    togglePwdBtn.textContent = isPassword ? 'Sembunyikan' : 'Tampilkan';
  });

  ssoLaunchBtn?.addEventListener('click', () => {
    if (ssoHelp) ssoHelp.hidden = false;
    showLoginAlert(
      'Login melalui tab SSO Tel-U yang baru dibuka, lalu tempel tautan redirect / token mobile di bawah ini.',
      'info'
    );
  });

  ssoCancelBtn?.addEventListener('click', () => {
    if (ssoHelp) ssoHelp.hidden = true;
    showLoginAlert('');
  });

  ssoTokenForm?.addEventListener('submit', async (event) => {
    event.preventDefault();
    const rawValue = $('#sso-token-input')?.value.trim();
    if (!rawValue) {
      showLoginAlert('Tempel URL callback moodlemobile:// atau token SSO terlebih dahulu.');
      return;
    }

    const submitBtn = ssoTokenForm.querySelector('button[type="submit"]');
    if (submitBtn) submitBtn.disabled = true;
    showLoginAlert('');

    try {
      primeAlarmAudio();
      const session = await apiRequest('/api/login', {
        method: 'POST',
        body: JSON.stringify({ ssoUrl: rawValue })
      });
      await enterAuthenticatedShell(session);
    } catch (error) {
      showLoginAlert(error.message || 'Token SSO tidak valid atau sudah kedaluwarsa.');
    } finally {
      if (submitBtn) submitBtn.disabled = false;
    }
  });

  loginForm?.addEventListener('submit', async (event) => {
    event.preventDefault();
    const username = $('#username-input')?.value.trim();
    const password = passwordInput?.value || '';

    if (!username || !password) {
      showLoginAlert('Masukkan username/NIM dan kata sandi LMS Anda.');
      return;
    }

    const submitBtn = loginForm.querySelector('button[type="submit"]');
    if (submitBtn) submitBtn.disabled = true;
    showLoginAlert('');

    try {
      primeAlarmAudio();
      const session = await apiRequest('/api/login', {
        method: 'POST',
        body: JSON.stringify({ username, password })
      });
      await enterAuthenticatedShell(session);
    } catch (error) {
      showLoginAlert(error.message || 'Gagal masuk ke LMS. Periksa kembali kredensial Anda.');
    } finally {
      if (submitBtn) submitBtn.disabled = false;
    }
  });

  demoBtn?.addEventListener('click', async () => {
    demoBtn.disabled = true;
    showLoginAlert('');
    try {
      primeAlarmAudio();
      const session = await apiRequest('/api/demo', { method: 'POST' });
      await enterAuthenticatedShell(session);
    } catch (error) {
      showLoginAlert(error.message || 'Gagal memulai mode demo.');
    } finally {
      demoBtn.disabled = false;
    }
  });
}

function bindShellEvents() {
  $$('[data-view]').forEach((btn) => {
    btn.addEventListener('click', () => switchView(btn.dataset.view));
  });

  $('#menu-button')?.addEventListener('click', () => {
    const isOpen = $('#sidebar')?.classList.contains('open');
    setSidebarOpen(!isOpen);
  });

  $('#sidebar-overlay')?.addEventListener('click', () => setSidebarOpen(false));

  $('#refresh-btn')?.addEventListener('click', () => {
    fetchDashboardData({ silent: true });
  });

  $('#trigger-demo-alarm')?.addEventListener('click', () => {
    primeAlarmAudio();
    const scoped = getTermScopedData();
    const target = scoped.assignments.find((item) => !isAssignmentComplete(item)) || state.data.assignments[0];
    if (target) {
      triggerDemoAlarmBlocker(target, showToast);
    } else {
      showToast('Tidak ada tugas aktif untuk disimulasikan.');
    }
  });

  $('#logout-btn')?.addEventListener('click', async () => {
    try {
      await apiRequest('/api/logout', { method: 'POST' });
    } catch (error) {
      // Tetap bersihkan sesi client meskipun server merespons error.
    }
    handleSignedOut('Anda telah keluar dari Buff LMS.');
  });

  $('#view-container')?.addEventListener('click', (event) => {
    const retryBtn = event.target.closest('[data-retry]');
    if (retryBtn) {
      fetchDashboardData({ silent: false });
      return;
    }

    const openViewBtn = event.target.closest('[data-open-view]');
    if (openViewBtn) {
      switchView(openViewBtn.dataset.openView);
      return;
    }

    const openCourseBtn = event.target.closest('[data-open-course]');
    if (openCourseBtn) {
      const courseId = openCourseBtn.dataset.openCourse;
      state.assignmentCourse = courseId;
      state.quizCourse = courseId;
      state.gradeCourse = courseId;
      switchView('assignments');
      return;
    }

    const alarmBtn = event.target.closest('[data-alarm-assignment]');
    if (alarmBtn) {
      primeAlarmAudio();
      const targetId = String(alarmBtn.dataset.alarmAssignment);
      const target = state.data.assignments.find((item) => String(item.id) === targetId);
      if (target) {
        triggerDemoAlarmBlocker(target, showToast);
      }
    }
  });

  $('#view-container')?.addEventListener('change', (event) => {
    const overrideSelect = event.target.closest('[data-category-override]');
    if (!overrideSelect) return;

    const assignmentId = String(overrideSelect.dataset.categoryOverride);
    const nextCategoryId = overrideSelect.value;
    state.categoryOverrides[assignmentId] = nextCategoryId;
    saveCategoryOverrides(state.categoryOverrides);

    const resultsContainer = $('#assignment-results');
    if (resultsContainer && state.view === 'assignments') {
      resultsContainer.innerHTML = assignmentResultsHtml();
    }
    showToast('Kategori alarm tugas berhasil diperbarui.');
  });
}

async function bootstrap() {
  bindGlobalAlarmGuards(() => {
    if ($('#sidebar')?.classList.contains('open')) {
      setSidebarOpen(false);
    }
  });
  bindLoginEvents();
  bindShellEvents();

  try {
    const session = await apiRequest('/api/session');
    if (session.authenticated) {
      await enterAuthenticatedShell(session);
      return;
    }
  } catch (error) {
    // Arahkan ke halaman login jika belum terautentikasi.
  }

  dismissDemoAlarmBlocker(false);
  setActiveScreen('login');
}

bootstrap();
