import { state } from '../state.js';
import { $, escapeHtml, externalLink, formatDateTime, icon, resolveActivityUrl } from '../utils.js';
import {
  academicTermSelectHtml,
  averageGrade,
  detectTaskCategory,
  getRetakeableQuizzes,
  getTermScopedData,
  isAssignmentComplete,
  isOverdueAssignment,
  isUpcomingAssignment,
  quizStatus,
  selectedTermShortLabel
} from '../academic.js';
import { buildGoogleCalendarUrl } from '../googleCalendar.js';

export function stopDemoFocusTimer() {
  if (state.demoGamification.focusInterval) {
    clearInterval(state.demoGamification.focusInterval);
    state.demoGamification.focusInterval = null;
  }
  state.demoGamification.focusRunning = false;
}

function getDeadlines(scoped) {
  const assignments = scoped.assignments
    .filter((item) => item.dueDate && !isAssignmentComplete(item))
    .map((item) => ({
      ...item,
      date: item.dueDate,
      type: 'Tugas',
      view: 'assignments',
      href: resolveActivityUrl(item, 'assign')
    }));
  const quizzes = scoped.quizzes
    .filter((item) => item.closeDate)
    .map((item) => ({
      ...item,
      date: item.closeDate,
      type: 'Kuis',
      view: 'quizzes',
      href: resolveActivityUrl(item, 'quiz')
    }));

  return [...assignments, ...quizzes]
    .filter((item) => {
      const deadline = new Date(item.date).getTime();
      return Number.isFinite(deadline) && deadline >= Date.now();
    })
    .sort((a, b) => new Date(a.date) - new Date(b.date))
    .slice(0, 6);
}

function deadlineHtml(item) {
  const date = new Date(item.date);
  const day = new Intl.DateTimeFormat('id-ID', { day: '2-digit' }).format(date);
  const month = new Intl.DateTimeFormat('id-ID', { month: 'short' }).format(date);
  const time = new Intl.DateTimeFormat('id-ID', { hour: '2-digit', minute: '2-digit' }).format(date);
  const gcalUrl = buildGoogleCalendarUrl(item, item.type);
  const cat = detectTaskCategory(item, item.type === 'Kuis' ? 'quiz' : 'assign');

  return `<div class="timeline-row">
    ${item.href
      ? `<a class="timeline-item timeline-item--link" href="${escapeHtml(item.href)}" target="_blank" rel="noopener noreferrer" title="Buka ${escapeHtml(item.title)} di LMS">
          <div class="timeline-date"><span class="timeline-day">${day}</span><span class="timeline-month">${month}</span></div>
          <div class="timeline-info"><strong>${escapeHtml(item.title)}</strong><p>${escapeHtml(item.course)} · ${escapeHtml(cat.name)}</p></div>
          <span class="timeline-meta">${escapeHtml(time)} ↗</span>
        </a>`
      : `<button class="timeline-item timeline-item--link" type="button" data-open-view="${item.view}">
          <div class="timeline-date"><span class="timeline-day">${day}</span><span class="timeline-month">${month}</span></div>
          <div class="timeline-info"><strong>${escapeHtml(item.title)}</strong><p>${escapeHtml(item.course)} · ${escapeHtml(cat.name)}</p></div>
          <span class="timeline-meta">${escapeHtml(time)}</span>
        </button>`}
    <a class="timeline-gcal-btn" href="${escapeHtml(gcalUrl)}" target="_blank" rel="noopener noreferrer" title="Simpan ke Google Calendar">${icon('calendar')}</a>
  </div>`;
}

function renderRetakeQuizSection(retakeQuizzes) {
  if (!retakeQuizzes.length) return '';

  return `
    <section class="panel retake-panel" aria-label="Peluang perbaikan nilai kuis">
      <div class="panel-header">
        <div>
          <span class="retake-panel__eyebrow">DETEKSI NILAI KUIS (&lt; ${state.quizRetakeThreshold}%) · MASIH BISA DI-ATTEMPT ULANG</span>
          <h2>Peluang Perbaikan Nilai Kuis (${retakeQuizzes.length})</h2>
          <p>Kuis berikut memiliki nilai yang masih rendah namun jadwal masih dibuka dan kuota percobaan tersedia.</p>
        </div>
        <button class="panel-link" type="button" data-open-view="quizzes" data-preset-quiz-retake>Lihat di tab Kuis →</button>
      </div>
      <div class="retake-list">
        ${retakeQuizzes.map((quiz) => {
          const url = resolveActivityUrl(quiz, 'quiz');
          const remainingLabel = quiz.isUnlimitedAttempts
            ? 'Attempt tidak dibatasi'
            : `Sisa ${quiz.remainingAttempts}x attempt (dari ${quiz.attempts}x)`;
          const scoreLabel = quiz.gradeDisplay
            ? `${quiz.gradeDisplay} (${Math.round(quiz.percentage)}%)`
            : `${Math.round(quiz.percentage)}%`;

          return `<article class="retake-item">
            <div class="retake-item__main">
              <div class="item-badges-inline">
                <span class="badge badge--retake">Nilai: ${escapeHtml(scoreLabel)}</span>
                <span class="alarm-pill">${escapeHtml(remainingLabel)}</span>
              </div>
              <strong>${escapeHtml(quiz.title)}</strong>
              <p>${escapeHtml(quiz.course)} · Ditutup: ${escapeHtml(quiz.closeDate ? formatDateTime(quiz.closeDate) : 'Tanpa batas waktu')}</p>
            </div>
            <div class="retake-item__actions">
              ${externalLink(url, 'Attempt Ulang')}
            </div>
          </article>`;
        }).join('')}
      </div>
    </section>
  `;
}

function formatFocusClock(totalSeconds) {
  const mins = String(Math.floor(totalSeconds / 60)).padStart(2, '0');
  const secs = String(totalSeconds % 60).padStart(2, '0');
  return `${mins}:${secs}`;
}

function renderDemoGamificationSection() {
  if (state.mode !== 'demo') return '';
  const g = state.demoGamification;

  return `
    <section class="panel gamification-demo-panel" aria-label="Fitur Gamifikasi Demo">
      <div class="panel-header">
        <div>
          <span class="gamification-badge">PREVIEW KHUSUS MODE DEMO · BUFF LMS</span>
          <h2>Gamifikasi Intervensi Prokrastinasi</h2>
          <p>Simulasi Streak, Focus Timer, dan Academic Leaderboard untuk mendorong pengerjaan tugas lebih awal.</p>
        </div>
      </div>
      <div class="gamification-grid">
        <div class="gamification-card">
          <span class="gamification-card__label">Daily Study Streak</span>
          <strong class="gamification-card__value">🔥 ${g.streakDays} Hari Beruntun</strong>
          <p class="gamification-card__desc">Total poin disiplin: <strong>${g.xp} XP</strong></p>
          <button id="demo-checkin-btn" class="button button--primary button--small" type="button"${g.checkedInToday ? ' disabled' : ''}>
            ${g.checkedInToday ? 'Check-in Hari Ini Selesai ✓' : 'Check-in Disiplin (+50 XP)'}
          </button>
        </div>
        <div class="gamification-card">
          <span class="gamification-card__label">Focus Timer (Pomodoro)</span>
          <strong id="demo-focus-clock" class="gamification-card__value">${formatFocusClock(g.focusSecondsLeft)}</strong>
          <p class="gamification-card__desc">Sesi fokus bebas distraksi untuk menyelesaikan tugas.</p>
          <div class="gamification-card__actions">
            <button id="demo-focus-toggle" class="button button--primary button--small" type="button">
              ${g.focusRunning ? 'Jeda Timer' : 'Mulai Fokus'}
            </button>
            <button id="demo-focus-reset" class="button button--secondary button--small" type="button">Reset</button>
          </div>
        </div>
        <div class="gamification-card">
          <span class="gamification-card__label">Academic Leaderboard (Kelas IT-49-01)</span>
          <ol class="leaderboard-list">
            <li class="leaderboard-item is-me"><span>1. ${escapeHtml(state.user?.name || 'Anda')}</span><strong>${g.xp} XP</strong></li>
            <li class="leaderboard-item"><span>2. Indah Wulansari</span><strong>390 XP</strong></li>
            <li class="leaderboard-item"><span>3. Azreal Hoth E. P.</span><strong>360 XP</strong></li>
          </ol>
        </div>
      </div>
    </section>
  `;
}

export function renderOverviewView(container, { onTermChange, onNotify }) {
  const scoped = getTermScopedData();
  const upcomingAssignments = scoped.assignments.filter(isUpcomingAssignment).length;
  const overdueAssignments = scoped.assignments.filter(isOverdueAssignment).length;
  const openQuizzes = scoped.quizzes.filter((item) => quizStatus(item) === 'open').length;
  const average = averageGrade(scoped.grades);
  const deadlines = getDeadlines(scoped);
  const retakeQuizzes = getRetakeableQuizzes(scoped);
  const hiddenOldCount = state.data.assignments.length - scoped.assignments.length;
  const firstName = (state.user?.name || 'Mahasiswa').split(' ')[0];
  const today = new Intl.DateTimeFormat('id-ID', {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'
  }).format(new Date());

  const allDeadlinesTarget = upcomingAssignments === 0 && deadlines.some((item) => item.view === 'quizzes')
    ? 'quizzes'
    : 'assignments';

  container.innerHTML = `
    <div class="term-bar">
      <div class="term-bar__info">
        <span class="term-bar__badge">Kalender Akademik Tel-U</span>
        <span class="term-bar__hint">${hiddenOldCount > 0 && state.academicTerm !== 'all'
          ? `${hiddenOldCount} tugas tahun ajaran lain disembunyikan`
          : `Menampilkan data ${escapeHtml(selectedTermShortLabel())}`}</span>
      </div>
      <div class="term-bar__actions">
        ${academicTermSelectHtml('overview-term-filter')}
        <button class="button button--secondary button--small" type="button" data-open-view="settings">${icon('settings')} Setting Alarm</button>
      </div>
    </div>
    <section class="welcome-banner">
      <div class="welcome-content"><h2>Halo, ${escapeHtml(firstName)}! 👋</h2><p>${upcomingAssignments || overdueAssignments
        ? `Pada ${escapeHtml(selectedTermShortLabel())}, ada ${upcomingAssignments} tugas mendatang dan ${overdueAssignments} tugas melewati tenggat.`
        : openQuizzes
          ? `Tidak ada tugas mendesak, namun ada ${openQuizzes} kuis yang sedang dibuka.`
          : `Belum ada tugas mendesak pada ${escapeHtml(selectedTermShortLabel())}. Nikmati waktu belajar Anda!`}</p></div>
      <div class="welcome-date">${escapeHtml(today)}</div>
    </section>
    ${renderRetakeQuizSection(retakeQuizzes)}
    ${renderDemoGamificationSection()}
    <section class="stats-grid" aria-label="Statistik akademik">
      <article class="stat-card"><div class="stat-icon stat-icon--red">${icon('task')}</div><div class="stat-info"><strong class="stat-value">${upcomingAssignments}</strong><span class="stat-label">Tugas mendatang</span></div></article>
      <article class="stat-card"><div class="stat-icon stat-icon--amber">${icon('alert')}</div><div class="stat-info"><strong class="stat-value">${overdueAssignments}</strong><span class="stat-label">Melewati tenggat</span></div></article>
      <article class="stat-card"><div class="stat-icon stat-icon--blue">${icon('quiz')}</div><div class="stat-info"><strong class="stat-value">${openQuizzes}</strong><span class="stat-label">Kuis sedang dibuka</span></div></article>
      <article class="stat-card"><div class="stat-icon stat-icon--green">${icon('grade')}</div><div class="stat-info"><strong class="stat-value">${average === null ? '—' : `${Math.round(average)}%`}</strong><span class="stat-label">Rata-rata nilai</span></div></article>
    </section>
    <div class="overview-grid">
      <section class="panel">
        <div class="panel-header"><div><h2>Aktivitas Terdekat</h2><p>Klik judul untuk ke LMS, atau ikon kalender untuk simpan ke Google Calendar.</p></div><button class="panel-link" type="button" data-open-view="${allDeadlinesTarget}">Lihat semua →</button></div>
        ${deadlines.length
          ? `<div class="timeline-list">${deadlines.map(deadlineHtml).join('')}</div>`
          : '<p class="muted">Tidak ada tenggat dalam waktu dekat.</p>'}
      </section>
      <section class="panel">
        <div class="panel-header"><div><h2>Mata Kuliah</h2><p>${scoped.courses.length} mata kuliah pada periode ini · klik untuk filter aktivitas.</p></div></div>
        ${scoped.courses.length
          ? `<div class="course-cloud">${scoped.courses.map((course) => `<button type="button" class="course-chip course-chip--button" data-open-course="${escapeHtml(course.id)}" title="Lihat tugas, kuis & nilai: ${escapeHtml(course.name)}">${escapeHtml(course.shortName || course.name)}</button>`).join('')}</div>`
          : '<p class="muted">Data mata kuliah untuk periode ini belum tersedia.</p>'}
        <div class="panel-divider"></div>
        <div class="mini-summary">
          <div class="mini-summary-row"><span>Total tugas periode ini</span><strong>${scoped.assignments.length}</strong></div>
          <div class="mini-summary-row"><span>Total kuis periode ini</span><strong>${scoped.quizzes.length}</strong></div>
          <div class="mini-summary-row"><span>Aktivitas sudah dinilai</span><strong>${scoped.grades.filter((grade) => grade.grade !== null).length}</strong></div>
        </div>
      </section>
    </div>`;

  $('#overview-term-filter').addEventListener('change', (event) => onTermChange(event.target.value));

  container.querySelector('[data-preset-quiz-retake]')?.addEventListener('click', () => {
    state.quizFilter = 'retake';
  });

  if (state.mode === 'demo') {
    const rerender = () => renderOverviewView(container, { onTermChange, onNotify });
    $('#demo-checkin-btn')?.addEventListener('click', () => {
      if (state.demoGamification.checkedInToday) return;
      state.demoGamification.checkedInToday = true;
      state.demoGamification.streakDays += 1;
      state.demoGamification.xp += 50;
      rerender();
      onNotify?.('Streak bertambah! +50 XP ditambahkan.');
    });

    $('#demo-focus-toggle')?.addEventListener('click', () => {
      const g = state.demoGamification;
      if (g.focusRunning) {
        stopDemoFocusTimer();
        rerender();
      } else {
        g.focusRunning = true;
        g.focusInterval = setInterval(() => {
          if (state.mode !== 'demo') {
            stopDemoFocusTimer();
            return;
          }
          g.focusSecondsLeft = Math.max(0, g.focusSecondsLeft - 1);
          const clockEl = $('#demo-focus-clock');
          if (clockEl) clockEl.textContent = formatFocusClock(g.focusSecondsLeft);
          if (g.focusSecondsLeft === 0) {
            stopDemoFocusTimer();
            g.xp += 100;
            onNotify?.('Sesi fokus selesai! +100 XP.');
            rerender();
          }
        }, 1000);
        rerender();
      }
    });

    $('#demo-focus-reset')?.addEventListener('click', () => {
      stopDemoFocusTimer();
      state.demoGamification.focusSecondsLeft = 25 * 60;
      rerender();
    });
  }
}
