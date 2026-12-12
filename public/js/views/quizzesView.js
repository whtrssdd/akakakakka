import { state } from '../state.js';
import { $, $$, courseLmsUrl, escapeHtml, externalLink, formatDateTime, resolveActivityUrl } from '../utils.js';
import {
  academicTermSelectHtml,
  detectTaskCategory,
  emptyState,
  getTermScopedData,
  quizStatus,
  selectedTermShortLabel,
  statusBadge,
  uniqueCoursesFrom
} from '../academic.js';
import { googleCalendarLink } from '../googleCalendar.js';

function formatDuration(quiz) {
  if (Number.isFinite(quiz.timeLimitMinutes) && quiz.timeLimitMinutes > 0) {
    return `${quiz.timeLimitMinutes} menit`;
  }
  if (Number.isFinite(quiz.timeLimit) && quiz.timeLimit > 0) {
    const mins = Math.round(quiz.timeLimit / 60);
    return mins > 0 ? `${mins} menit` : `${quiz.timeLimit} detik`;
  }
  return 'Tidak dibatasi';
}

function formatAttempts(quiz) {
  if (Number.isFinite(quiz.attempts) && quiz.attempts > 0) {
    return `${quiz.attempts} kali`;
  }
  return 'Tidak dibatasi';
}

function filteredQuizzes() {
  const scoped = getTermScopedData();
  const search = state.quizSearch.toLowerCase();
  return scoped.quizzes.filter((item) => {
    const courseId = String(item.courseId ?? item.course);
    const status = quizStatus(item);
    const matchesCourse = state.quizCourse === 'all' || courseId === state.quizCourse;
    const matchesFilter = state.quizFilter === 'all' || status === state.quizFilter;
    const matchesSearch = `${item.title} ${item.course} ${item.description || ''}`.toLowerCase().includes(search);
    return matchesCourse && matchesFilter && matchesSearch;
  });
}

function quizResultsHtml() {
  const quizzes = filteredQuizzes();
  if (!quizzes.length) {
    return emptyState(
      'Kuis tidak ditemukan',
      state.quizSearch || state.quizFilter !== 'all' || state.quizCourse !== 'all'
        ? 'Coba ubah kata pencarian, tahun ajaran, atau filter status kuis.'
        : 'Belum ada jadwal kuis pada tahun ajaran ini.'
    );
  }

  return `<div class="quiz-grid">${quizzes.map((item) => {
    const status = quizStatus(item);
    const url = resolveActivityUrl(item, 'quiz');
    const category = detectTaskCategory(item, 'quiz');
    const alarmStateText = category.enabled
      ? `Alarm: ${category.leadHours.map((h) => (h >= 24 ? `H-${Math.round(h / 24)}` : `${h}j`)).join(', ')}`
      : 'Alarm Nonaktif';

    return `<article class="quiz-card">
      <div class="item-card-top">
        <div>
          <div class="item-badges-inline">
            <span class="category-pill category-pill--quiz">${escapeHtml(category.name)}</span>
            <span class="alarm-pill${category.enabled ? '' : ' is-off'}">${escapeHtml(alarmStateText)}</span>
          </div>
          <h2 class="item-title">${escapeHtml(item.title)}</h2>
          <p class="item-course">${escapeHtml(item.course)}</p>
        </div>
        ${statusBadge(status)}
      </div>
      ${item.description ? `<p class="item-description">${escapeHtml(item.description)}</p>` : ''}
      <div class="quiz-details">
        <div class="quiz-detail">
          <span>Mulai Dibuka</span>
          <strong>${escapeHtml(item.openDate ? formatDateTime(item.openDate) : 'Langsung tersedia')}</strong>
        </div>
        <div class="quiz-detail">
          <span>Batas Ditutup</span>
          <strong>${escapeHtml(item.closeDate ? formatDateTime(item.closeDate) : 'Tanpa batas')}</strong>
        </div>
        <div class="quiz-detail">
          <span>Durasi Pengerjaan</span>
          <strong>${escapeHtml(formatDuration(item))}</strong>
        </div>
        <div class="quiz-detail">
          <span>Kesempatan</span>
          <strong>${escapeHtml(formatAttempts(item))}</strong>
        </div>
      </div>
      <div class="item-actions">
        ${googleCalendarLink(item, 'Kuis')}
        ${externalLink(url, 'Buka Kuis')}
      </div>
    </article>`;
  }).join('')}</div>`;
}

function quizSummaryText() {
  const scoped = getTermScopedData();
  const openCount = scoped.quizzes.filter((item) => quizStatus(item) === 'open').length;
  const hiddenOld = state.data.quizzes.length - scoped.quizzes.length;
  const courseLink = courseLmsUrl(state.quizCourse);
  const lmsAnchor = courseLink
    ? ` · <a href="${escapeHtml(courseLink)}" target="_blank" rel="noopener noreferrer">Buka Course di LMS ↗</a>`
    : '';
  const hiddenNote = hiddenOld > 0 && state.academicTerm !== 'all'
    ? ` (${hiddenOld} kuis tahun ajaran lain disembunyikan)`
    : '';
  return `Menampilkan ${filteredQuizzes().length} dari ${scoped.quizzes.length} kuis (${escapeHtml(selectedTermShortLabel())}) · ${openCount} sedang dibuka${hiddenNote}.${lmsAnchor}`;
}

export function renderQuizzesView(container, { onTermChange }) {
  const filters = [
    ['all', 'Semua'],
    ['open', 'Dibuka'],
    ['scheduled', 'Terjadwal'],
    ['closed', 'Ditutup']
  ];
  const scoped = getTermScopedData();
  const courses = uniqueCoursesFrom(scoped.courses, scoped.quizzes);
  if (state.quizCourse !== 'all' && !courses.some((course) => course.id === state.quizCourse)) {
    state.quizCourse = 'all';
  }

  container.innerHTML = `
    <div class="toolbar buff-toolbar">
      <div class="buff-toolbar__top">
        <div class="buff-search">
          <input id="quiz-search" type="search" placeholder="Cari judul kuis atau mata kuliah..." value="${escapeHtml(state.quizSearch)}" aria-label="Cari kuis">
        </div>
        <div class="buff-dropdowns">
          ${academicTermSelectHtml('quiz-term')}
          <select id="quiz-course" class="course-filter" aria-label="Filter mata kuliah">
            <option value="all">Semua mata kuliah</option>
            ${courses.map((course) => `<option value="${escapeHtml(course.id)}"${state.quizCourse === course.id ? ' selected' : ''}>${escapeHtml(course.name)}</option>`).join('')}
          </select>
        </div>
      </div>
      <div class="filter-group" aria-label="Filter status kuis">
        ${filters.map(([value, label]) => `<button class="filter-button${state.quizFilter === value ? ' active' : ''}" type="button" data-quiz-filter="${value}">${label}</button>`).join('')}
      </div>
    </div>
    <p id="quiz-summary" class="result-summary">${quizSummaryText()}</p>
    <div id="quiz-results">${quizResultsHtml()}</div>`;

  const updateResults = () => {
    $('#quiz-results').innerHTML = quizResultsHtml();
    $('#quiz-summary').innerHTML = quizSummaryText();
  };

  $('#quiz-term').addEventListener('change', (event) => onTermChange(event.target.value));
  $('#quiz-search').addEventListener('input', (event) => {
    state.quizSearch = event.target.value;
    updateResults();
  });
  $('#quiz-course').addEventListener('change', (event) => {
    state.quizCourse = event.target.value;
    updateResults();
  });
  $$('[data-quiz-filter]').forEach((button) => button.addEventListener('click', () => {
    state.quizFilter = button.dataset.quizFilter;
    $$('[data-quiz-filter]').forEach((item) => item.classList.toggle('active', item === button));
    updateResults();
  }));
}
