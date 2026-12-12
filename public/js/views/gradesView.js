import { state } from '../state.js';
import { $, courseLmsUrl, escapeHtml, externalLink, formatDateTime, resolveActivityUrl } from '../utils.js';
import {
  academicTermSelectHtml,
  averageGrade,
  emptyState,
  getTermScopedData,
  selectedTermShortLabel,
  statusBadge,
  uniqueCoursesFrom
} from '../academic.js';

function filteredGrades() {
  const scoped = getTermScopedData();
  const search = state.gradeSearch.toLowerCase();
  return scoped.grades.filter((item) => {
    const courseId = String(item.courseId ?? item.course);
    const matchesCourse = state.gradeCourse === 'all' || courseId === state.gradeCourse;
    const matchesSearch = `${item.title} ${item.course} ${item.feedback || ''}`.toLowerCase().includes(search);
    return matchesCourse && matchesSearch;
  });
}

function formatScoreCell(item) {
  const hasGrade = item.grade !== null && item.grade !== undefined && item.gradeDisplay;
  if (!hasGrade) return '<span class="muted">Belum dinilai</span>';
  const pct = Number.isFinite(item.percentage) ? ` <span class="muted">(${Math.round(item.percentage)}%)</span>` : '';
  return `<span class="grade-score">${escapeHtml(item.gradeDisplay)}</span>${pct}`;
}

function gradeSummaryCardHtml(grades) {
  const avg = averageGrade(grades);
  const gradedCount = grades.filter((item) => item.grade !== null && item.grade !== undefined).length;
  const totalCount = grades.length;
  const progressPct = totalCount > 0 ? Math.round((gradedCount / totalCount) * 100) : 0;

  return `<section class="grade-summary" aria-label="Ringkasan nilai">
    <div class="grade-average">
      <strong>${avg === null ? '—' : `${avg.toFixed(1)}%`}</strong>
      <span>Rata-rata persentase nilai</span>
    </div>
    <div class="grade-progress">
      <div>
        <span>Progres penilaian aktivitas</span>
        <strong>${gradedCount} dari ${totalCount} aktivitas dinilai (${progressPct}%)</strong>
      </div>
      <div class="progress-track">
        <div class="progress-bar" style="width: ${progressPct}%"></div>
      </div>
    </div>
  </section>`;
}

function gradeResultsHtml() {
  const grades = filteredGrades();
  if (!grades.length) {
    return emptyState(
      'Data nilai tidak ditemukan',
      state.gradeSearch || state.gradeCourse !== 'all'
        ? 'Coba ubah kata pencarian, tahun ajaran, atau filter mata kuliah.'
        : 'Belum ada rekaman nilai pada tahun ajaran ini.'
    );
  }

  return `${gradeSummaryCardHtml(grades)}
    <div class="table-wrap">
      <table class="grade-table">
        <thead>
          <tr>
            <th>Aktivitas</th>
            <th>Mata Kuliah</th>
            <th>Nilai</th>
            <th>Status</th>
            <th>Diperbarui</th>
            <th>Aksi</th>
          </tr>
        </thead>
        <tbody>
          ${grades.map((item) => {
            const isGraded = item.grade !== null && item.grade !== undefined;
            const url = resolveActivityUrl(item, item.type === 'Kuis' ? 'quiz' : 'assign');
            return `<tr>
              <td>
                <div class="grade-title">${escapeHtml(item.title)}</div>
                ${item.feedback ? `<div class="muted" style="margin-top:4px;font-size:11px;">Catatan: ${escapeHtml(item.feedback)}</div>` : ''}
              </td>
              <td>${escapeHtml(item.course)}</td>
              <td>${formatScoreCell(item)}</td>
              <td>${statusBadge(isGraded ? 'graded' : 'not_submitted')}</td>
              <td class="muted">${escapeHtml(item.gradedAt ? formatDateTime(item.gradedAt) : '—')}</td>
              <td>${externalLink(url, 'Lihat') || '<span class="muted">—</span>'}</td>
            </tr>`;
          }).join('')}
        </tbody>
      </table>
    </div>`;
}

function gradeSummaryText() {
  const scoped = getTermScopedData();
  const gradedCount = scoped.grades.filter((item) => item.grade !== null && item.grade !== undefined).length;
  const hiddenOld = state.data.grades.length - scoped.grades.length;
  const courseLink = courseLmsUrl(state.gradeCourse);
  const lmsAnchor = courseLink
    ? ` · <a href="${escapeHtml(courseLink)}" target="_blank" rel="noopener noreferrer">Buka Course di LMS ↗</a>`
    : '';
  const hiddenNote = hiddenOld > 0 && state.academicTerm !== 'all'
    ? ` (${hiddenOld} nilai tahun ajaran lain disembunyikan)`
    : '';
  return `Menampilkan ${filteredGrades().length} dari ${scoped.grades.length} item nilai (${escapeHtml(selectedTermShortLabel())}) · ${gradedCount} sudah dinilai${hiddenNote}.${lmsAnchor}`;
}

export function renderGradesView(container, { onTermChange }) {
  const scoped = getTermScopedData();
  const courses = uniqueCoursesFrom(scoped.courses, scoped.grades);
  if (state.gradeCourse !== 'all' && !courses.some((course) => course.id === state.gradeCourse)) {
    state.gradeCourse = 'all';
  }

  container.innerHTML = `
    <div class="toolbar buff-toolbar">
      <div class="buff-toolbar__top">
        <div class="buff-search">
          <input id="grade-search" type="search" placeholder="Cari aktivitas penilaian atau mata kuliah..." value="${escapeHtml(state.gradeSearch)}" aria-label="Cari nilai">
        </div>
        <div class="buff-dropdowns">
          ${academicTermSelectHtml('grade-term')}
          <select id="grade-course" class="course-filter" aria-label="Filter mata kuliah">
            <option value="all">Semua mata kuliah</option>
            ${courses.map((course) => `<option value="${escapeHtml(course.id)}"${state.gradeCourse === course.id ? ' selected' : ''}>${escapeHtml(course.name)}</option>`).join('')}
          </select>
        </div>
      </div>
    </div>
    <p id="grade-summary" class="result-summary">${gradeSummaryText()}</p>
    <div id="grade-results">${gradeResultsHtml()}</div>`;

  const updateResults = () => {
    $('#grade-results').innerHTML = gradeResultsHtml();
    $('#grade-summary').innerHTML = gradeSummaryText();
  };

  $('#grade-term').addEventListener('change', (event) => onTermChange(event.target.value));
  $('#grade-search').addEventListener('input', (event) => {
    state.gradeSearch = event.target.value;
    updateResults();
  });
  $('#grade-course').addEventListener('change', (event) => {
    state.gradeCourse = event.target.value;
    updateResults();
  });
}
