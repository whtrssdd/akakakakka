import { APP_NAME, BASE_DOCUMENT_TITLE, LMS_BASE_URL, VIEW_META } from './constants.js';
import { saveCategoryOverrides } from './storage.js';
import { emptyData, getInitialAcademicTermId, state } from './state.js';
import { $, $$, getInitials } from './utils.js';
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
import { api } from './api.js';
import { createDemoData, demoUser } from './demo-data.js';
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
  const box = $('#login-error');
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

function renderPartialErrors(errors = {}) {
  const banner = $('#partial-errors');
  if (!banner) return;
  const messages = Object.values(errors || {}).filter(Boolean);
  if (!messages.length) {
    banner.hidden = true;
    banner.textContent = '';
    return;
  }
  banner.textContent = `Sebagian data LMS tidak termuat sempurna: ${messages.join(' · ')}`;
  banner.hidden = false;
}

function setSidebarOpen(open) {
  const sidebar = $('#sidebar');
  const overlay = $('#sidebar-overlay');
  if (!sidebar || !overlay) return;
  sidebar.classList.toggle('open', open);
  overlay.hidden = !open;
}

function updatePendingBadge() {
  const badge = $('#assignment-count');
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
  if ($('#sidebar-user-name')) $('#sidebar-user-name').textContent = name;
  if ($('#sidebar-user-username')) $('#sidebar-user-username').textContent = subtitle;

  const modeBadge = $('#mode-badge');
  if (modeBadge) {
    modeBadge.textContent = state.mode === 'demo' ? 'Mode Demo' : 'Live LMS';
    modeBadge.hidden = false;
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
  const container = $('#view-content');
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
  const refreshBtn = $('#refresh-button');
  const container = $('#view-content');

  if (state.mode === 'demo') {
    state.data = createDemoData();
    state.academicTerm = getInitialAcademicTermId();
    renderPartialErrors({});
    updatePendingBadge();
    renderCurrentView();
    if (silent) {
      showToast('Data simulasi demo diperbarui.');
    }
    return;
  }

  if (refreshBtn) {
    refreshBtn.disabled = true;
    refreshBtn.classList.add('loading');
  }
  if (!silent && container) {
    renderLoadingSkeleton(container);
  }

  try {
    const payload = await api.getDashboard();
    state.data = {
      courses: Array.isArray(payload.courses) ? payload.courses : [],
      assignments: Array.isArray(payload.assignments) ? payload.assignments : [],
      quizzes: Array.isArray(payload.quizzes) ? payload.quizzes : [],
      grades: Array.isArray(payload.grades) ? payload.grades : [],
      errors: payload.errors || {}
    };

    renderPartialErrors(state.data.errors);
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

async function enterLiveSession(sessionPayload) {
  resetDemoAlarm();
  state.mode = 'live';
  state.user = sessionPayload?.user || (sessionPayload?.name || sessionPayload?.username ? sessionPayload : null);
  state.academicTerm = getInitialAcademicTermId();
  state.view = 'overview';

  if ($('#sso-help')) $('#sso-help').hidden = true;
  updateUserShell();
  setActiveScreen('app');
  requestNotificationPermission();

  await fetchDashboardData({ silent: false });
}

function enterDemoSession() {
  state.mode = 'demo';
  state.user = demoUser;
  state.data = createDemoData();
  state.academicTerm = getInitialAcademicTermId();
  state.view = 'overview';

  renderPartialErrors({});
  updateUserShell();
  setActiveScreen('app');
  requestNotificationPermission();
  updatePendingBadge();
  renderCurrentView();
  startDemoAlarmCountdown(showToast);
}

function handleSignedOut(message = '') {
  resetDemoAlarm();
  stopDemoFocusTimer();
  state.mode = null;
  state.user = null;
  state.data = emptyData();
  state.view = 'overview';
  document.title = BASE_DOCUMENT_TITLE;
  renderPartialErrors({});
  setSidebarOpen(false);
  setActiveScreen('login');
  if (message) {
    showLoginAlert(message, 'info');
  }
}

function bindLoginEvents() {
  const loginForm = $('#login-form');
  const togglePwdBtn = $('#toggle-password');
  const passwordInput = $('#password');
  const demoBtn = $('#demo-button');
  const ssoStartBtn = $('#sso-start-button');
  const ssoHelp = $('#sso-help');
  const ssoCancelBtn = $('#sso-cancel-button');
  const cookieForm = $('#cookie-complete-form');
  const tokenForm = $('#sso-complete-form');

  togglePwdBtn?.addEventListener('click', () => {
    if (!passwordInput) return;
    const isPassword = passwordInput.type === 'password';
    passwordInput.type = isPassword ? 'text' : 'password';
    togglePwdBtn.textContent = isPassword ? 'Sembunyikan' : 'Tampilkan';
  });

  ssoStartBtn?.addEventListener('click', () => {
    if (ssoHelp) ssoHelp.hidden = false;
    showLoginAlert('');
    setTimeout(() => $('#moodle-cookie')?.focus(), 100);
  });

  ssoCancelBtn?.addEventListener('click', async () => {
    if (ssoHelp) ssoHelp.hidden = true;
    if ($('#moodle-cookie')) $('#moodle-cookie').value = '';
    if ($('#sso-token')) $('#sso-token').value = '';
    showLoginAlert('');
    try {
      await api.cancelSso();
    } catch (error) {
      // Abaikan jika sesi SSO belum dimulai.
    }
  });

  cookieForm?.addEventListener('submit', async (event) => {
    event.preventDefault();
    const cookieValue = $('#moodle-cookie')?.value.trim();
    if (!cookieValue) {
      showLoginAlert('Tempel nilai cookie MoodleSession terlebih dahulu.');
      return;
    }

    const submitBtn = $('#cookie-complete-button');
    if (submitBtn) submitBtn.disabled = true;
    showLoginAlert('');

    try {
      primeAlarmAudio();
      const session = await api.completeSsoWithCookie(cookieValue);
      $('#moodle-cookie').value = '';
      await enterLiveSession(session);
    } catch (error) {
      showLoginAlert(error.message || 'Cookie MoodleSession tidak valid atau sesi Microsoft sudah kedaluwarsa.');
    } finally {
      if (submitBtn) submitBtn.disabled = false;
    }
  });

  tokenForm?.addEventListener('submit', async (event) => {
    event.preventDefault();
    const launchValue = $('#sso-token')?.value.trim();
    if (!launchValue) {
      showLoginAlert('Tempel tautan token moodlemobile:// terlebih dahulu.');
      return;
    }

    const submitBtn = $('#sso-complete-button');
    if (submitBtn) submitBtn.disabled = true;
    showLoginAlert('');

    try {
      primeAlarmAudio();
      const session = await api.completeSso(launchValue);
      $('#sso-token').value = '';
      await enterLiveSession(session);
    } catch (error) {
      showLoginAlert(error.message || 'Tautan token Moodle tidak valid atau sudah kedaluwarsa.');
    } finally {
      if (submitBtn) submitBtn.disabled = false;
    }
  });

  loginForm?.addEventListener('submit', async (event) => {
    event.preventDefault();
    const username = $('#username')?.value.trim();
    const password = passwordInput?.value || '';

    if (!username || !password) {
      showLoginAlert('Masukkan username dan password Moodle Anda.');
      return;
    }

    const submitBtn = $('#login-button');
    if (submitBtn) submitBtn.disabled = true;
    showLoginAlert('');

    try {
      primeAlarmAudio();
      const session = await api.login(username, password);
      await enterLiveSession(session);
    } catch (error) {
      showLoginAlert(error.message || 'Gagal masuk ke LMS. Periksa kembali kredensial Anda.');
    } finally {
      if (submitBtn) submitBtn.disabled = false;
    }
  });

  demoBtn?.addEventListener('click', () => {
    showLoginAlert('');
    primeAlarmAudio();
    enterDemoSession();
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

  $('#refresh-button')?.addEventListener('click', () => {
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

  $('#logout-button')?.addEventListener('click', async () => {
    if (state.mode !== 'demo') {
      try {
        await api.logout();
      } catch (error) {
        // Tetap bersihkan sesi client meskipun server merespons error.
      }
    }
    handleSignedOut('Anda telah keluar dari Buff LMS.');
  });

  $('#view-content')?.addEventListener('click', (event) => {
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

  $('#view-content')?.addEventListener('change', (event) => {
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
    const session = await api.getSession();
    if (session && (session.authenticated || session.user)) {
      await enterLiveSession(session);
      return;
    }
    if (session?.ssoPending && $('#sso-help')) {
      $('#sso-help').hidden = false;
    }
  } catch (error) {
    // Arahkan ke halaman login jika belum terautentikasi.
  }

  dismissDemoAlarmBlocker(false);
  setActiveScreen('login');
}

bootstrap();
