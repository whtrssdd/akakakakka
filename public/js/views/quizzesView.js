import { state } from '../state.js';
import { $, $$, courseLmsUrl, escapeHtml, externalLink, formatDateTime, resolveActivityUrl } from '../utils.js';
import {
  academicTermSelectHtml,
  detectTaskCategory,
  emptyState,
  enrichQuizWithGrade,
  getRetakeableQuizzes,
  getTermScopedData,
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

function formatAttempts(enrichedQuiz) {
  if (enrichedQuiz.isUnlimitedAttempts) {
    return 'Tidak dibatasi';
  }
  if (enrichedQuiz.hasGrade && enrichedQuiz.status === 'open') {
    return `${enrichedQuiz.attempts} kali (sisa ${enrichedQuiz.remainingAttempts}x)`;
  }
  return `${enrichedQuiz.attempts} kali`;
}

function formatPercentageValue(pct) {
  return Number.isInteger(pct) ? `${pct}%` : `${Number(pct.toFixed(1))}%`;
}

function formatCurrentQuizScore(enrichedQuiz) {
  if (!enrichedQuiz.hasGrade) {
    return 'Belum ada nilai';
  }
  const pctText = formatPercentageValue(enrichedQuiz.percentage);
  const label = enrichedQuiz.gradeDisplay ? `${enrichedQuiz.gradeDisplay} (${pctText})` : pctText;
  const isLow = enrichedQuiz.percentage < state.quizRetakeThreshold;
  return isLow
    ? `<span class="score-low">${escapeHtml(label)}</span>`
    : escapeHtml(label);
}

function getEnrichedScopedQuizzes() {
  const scoped = getTermScopedData();
  const gradePool = scoped.grades.length ? scoped.grades : state.data.grades;
  return scoped.quizzes.map((item) => enrichQuizWithGrade(item, gradePool, state.quizRetakeThreshold));
}

function filteredQuizzes() {
  const quizzes = getEnrichedScopedQuizzes();
  const search = state.quizSearch.toLowerCase();
  return quizzes.filter((item) => {
    const courseId = String(item.courseId ?? item.course);
    const matchesCourse = state.quizCourse === 'all' || courseId === state.quizCourse;
    const matchesFilter = state.quizFilter === 'all'
      ? true
      : state.quizFilter === 'retake'
        ? item.canRetake
        : item.status === state.quizFilter;
    const matchesSearch = `${item.title} ${item.course} ${item.description || ''}`.toLowerCase().includes(search);
    return matchesCourse && matchesFilter && matchesSearch;
  });
}

function quizResultsHtml() {
  const quizzes = filteredQuizzes();
  if (!quizzes.length) {
    const thresholdLabel = state.quizRetakeThreshold === 100
      ? 'di bawah 100% (tidak 100%)'
      : `di bawah ${state.quizRetakeThreshold}%`;
    const emptyMsg = state.quizFilter === 'retake'
      ? `Tidak ada kuis terbuka dengan nilai ${thresholdLabel} yang masih memiliki sisa kesempatan attempt.`
      : state.quizSearch || state.quizFilter !== 'all' || state.quizCourse !== 'all'
        ? 'Coba ubah kata pencarian, tahun ajaran, atau filter status kuis.'
        : 'Belum ada jadwal kuis pada tahun ajaran ini.';
    return emptyState('Kuis tidak ditemukan', emptyMsg);
  }

  return `<div class="quiz-grid">${quizzes.map((item) => {
    const url = resolveActivityUrl(item, 'quiz');
    const category = detectTaskCategory(item, 'quiz');
    const alarmStateText = category.enabled
      ? `Alarm: ${category.leadHours.map((h) => (h >= 24 ? `H-${Math.round(h / 24)}` : `${h}j`)).join(', ')}`
      : 'Alarm Nonaktif';

    return `<article class="quiz-card${item.canRetake ? ' quiz-card--retake' : ''}">
      <div class="item-card-top">
        <div>
          <div class="item-badges-inline">
            <span class="category-pill category-pill--quiz">${escapeHtml(category.name)}</span>
            <span class="alarm-pill${category.enabled ? '' : ' is-off'}">${escapeHtml(alarmStateText)}</span>
          </div>
          <h2 class="item-title">${escapeHtml(item.title)}</h2>
          <p class="item-course">${escapeHtml(item.course)}</p>
        </div>
        <div class="quiz-card__statuses">
          ${item.canRetake ? statusBadge('retake') : ''}
          ${statusBadge(item.status)}
        </div>
      </div>
      ${item.description ? `<p class="item-description">${escapeHtml(item.description)}</p>` : ''}
      <div class="quiz-details">
        <div class="quiz-detail">
          <span>Nilai Saat Ini</span>
          <strong>${formatCurrentQuizScore(item)}</strong>
        </div>
        <div class="quiz-detail">
          <span>Kesempatan</span>
          <strong>${escapeHtml(formatAttempts(item))}</strong>
        </div>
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
      </div>
      <div class="item-actions">
        ${googleCalendarLink(item, 'Kuis')}
        ${externalLink(url, item.canRetake ? 'Attempt Ulang' : 'Buka Kuis')}
      </div>
    </article>`;
  }).join('')}</div>`;
}

function retakeBannerHtml() {
  const scoped = getTermScopedData();
  const retakeList = getRetakeableQuizzes(scoped, state.quizRetakeThreshold);
  const thresholdOptions = [60, 70, 75, 80, 85, 90, 100].map((val) => {
    const label = val === 100 ? '&lt; 100% (Tidak 100%)' : `&lt; ${val}%`;
    return `<option value="${val}"${state.quizRetakeThreshold === val ? ' selected' : ''}>${label}</option>`;
  }).join('');

  const thresholdLabel = state.quizRetakeThreshold === 100
    ? '< 100% (Tidak 100%)'
    : `< ${state.quizRetakeThreshold}%`;

  return `<div class="retake-toolbar-banner${retakeList.length ? ' has-retake' : ''}">
    <div class="retake-toolbar-banner__text">
      <strong>${retakeList.length
        ? `${retakeList.length} kuis bernilai ${escapeHtml(thresholdLabel)} masih bisa di-attempt ulang`
        : `Tidak ada kuis terbuka dengan nilai ${escapeHtml(thresholdLabel)} yang memiliki sisa attempt`}</strong>
      <span>Pengecekan otomatis berdasarkan nilai kuis di LMS, status kuis aktif, dan sisa kuota percobaan.</span>
    </div>
    <div class="retake-toolbar-banner__controls">
      <label for="quiz-retake-threshold">Batas Nilai:</label>
      <select id="quiz-retake-threshold" class="course-filter" aria-label="Batas nilai rendah kuis">
        ${thresholdOptions}
      </select>
    </div>
  </div>`;
}

function quizSummaryText() {
  const quizzes = getEnrichedScopedQuizzes();
  const openCount = quizzes.filter((item) => item.status === 'open').length;
  const retakeCount = quizzes.filter((item) => item.canRetake).length;
  const hiddenOld = state.data.quizzes.length - quizzes.length;
  const courseLink = courseLmsUrl(state.quizCourse);
  const lmsAnchor = courseLink
    ? ` · <a href="${escapeHtml(courseLink)}" target="_blank" rel="noopener noreferrer">Buka Course di LMS ↗</a>`
    : '';
  const hiddenNote = hiddenOld > 0 && state.academicTerm !== 'all'
    ? ` (${hiddenOld} kuis tahun ajaran lain disembunyikan)`
    : '';
  return `Menampilkan ${filteredQuizzes().length} dari ${quizzes.length} kuis (${escapeHtml(selectedTermShortLabel())}) · ${openCount} dibuka · ${retakeCount} bisa perbaikan nilai${hiddenNote}.${lmsAnchor}`;
}

export function renderQuizzesView(container, { onTermChange }) {
  const scoped = getTermScopedData();
  const retakeCount = getRetakeableQuizzes(scoped, state.quizRetakeThreshold).length;
  const filters = [
    ['all', 'Semua'],
    ['retake', `Perbaikan Nilai (${retakeCount})`],
    ['open', 'Dibuka'],
    ['scheduled', 'Terjadwal'],
    ['closed', 'Ditutup']
  ];
  const courses = uniqueCoursesFrom(scoped.courses, scoped.quizzes);
  if (state.quizCourse !== 'all' && !courses.some((course) => course.id === state.quizCourse)) {
    state.quizCourse = 'all';
  }

  container.innerHTML = `
    <div id="quiz-retake-banner">${retakeBannerHtml()}</div>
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
    const updatedCount = getRetakeableQuizzes(getTermScopedData(), state.quizRetakeThreshold).length;
    const retakeBtn = container.querySelector('[data-quiz-filter="retake"]');
    if (retakeBtn) retakeBtn.textContent = `Perbaikan Nilai (${updatedCount})`;
  };

  $('#quiz-retake-threshold').addEventListener('change', (event) => {
    state.quizRetakeThreshold = Number(event.target.value) || 75;
    renderQuizzesView(container, { onTermChange });
  });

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
