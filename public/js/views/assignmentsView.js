import { state } from '../state.js';
import { $, $$, courseLmsUrl, escapeHtml, externalLink, formatDateTime, icon, resolveActivityUrl } from '../utils.js';
import {
  academicTermSelectHtml,
  assignmentStatus,
  detectTaskCategory,
  emptyState,
  getTermScopedData,
  isAssignmentComplete,
  isOverdueAssignment,
  selectedTermShortLabel,
  statusBadge,
  uniqueCoursesFrom
} from '../academic.js';
import { googleCalendarLink } from '../googleCalendar.js';

function matchesAssignmentFilter(assignment) {
  if (state.assignmentFilter === 'pending') return !isAssignmentComplete(assignment);
  if (state.assignmentFilter === 'completed') return isAssignmentComplete(assignment);
  if (state.assignmentFilter === 'graded') return assignment.submissionStatus === 'graded';
  if (state.assignmentFilter === 'overdue') return isOverdueAssignment(assignment);
  if (state.assignmentFilter === 'nodate') return !assignment.dueDate;
  return true;
}

function filteredAssignments() {
  const scoped = getTermScopedData();
  const search = state.assignmentSearch.toLowerCase();
  return scoped.assignments.filter((item) => {
    const courseId = String(item.courseId ?? item.course);
    const cat = detectTaskCategory(item);
    const matchesCourse = state.assignmentCourse === 'all' || courseId === state.assignmentCourse;
    const matchesCategory = state.assignmentCategory === 'all' || cat.id === state.assignmentCategory;
    const matchesFilter = matchesAssignmentFilter(item);
    const matchesSearch = `${item.title} ${item.course} ${cat.name}`.toLowerCase().includes(search);
    return matchesCourse && matchesCategory && matchesFilter && matchesSearch;
  });
}

export function assignmentResultsHtml() {
  const assignments = filteredAssignments();
  if (!assignments.length) {
    return emptyState('Tugas tidak ditemukan', state.assignmentSearch || state.assignmentFilter !== 'all' || state.assignmentCourse !== 'all' || state.assignmentCategory !== 'all'
      ? 'Coba ubah kata pencarian, tahun ajaran, kategori alarm, atau filter yang digunakan.'
      : 'Belum ada tugas pada tahun ajaran ini.');
  }

  return `<div class="item-list">${assignments.map((item) => {
    const status = assignmentStatus(item);
    const url = resolveActivityUrl(item, 'assign');
    const category = detectTaskCategory(item);
    const alarmStateText = category.enabled
      ? `Alarm: ${category.leadHours.map((h) => (h >= 24 ? `H-${Math.round(h / 24)}` : `${h}j`)).join(', ')}`
      : 'Alarm Nonaktif';

    const demoAlarmButton = state.mode === 'demo' && !isAssignmentComplete(item)
      ? `<button class="button button--secondary button--small" type="button" data-alarm-assignment="${escapeHtml(item.id)}">Uji Alarm</button>`
      : '';

    return `<article class="item-card">
      <div class="item-card-top">
        <div>
          <div class="item-badges-inline">
            <span class="category-pill category-pill--${escapeHtml(category.id)}">${escapeHtml(category.name)}</span>
            <span class="alarm-pill${category.enabled ? '' : ' is-off'}">${escapeHtml(alarmStateText)}</span>
          </div>
          <h2 class="item-title">${escapeHtml(item.title)}</h2>
          <p class="item-course">${escapeHtml(item.course)}</p>
        </div>
        ${statusBadge(status)}
      </div>
      ${item.description ? `<p class="item-description">${escapeHtml(item.description)}</p>` : ''}
      <div class="item-footer">
        <div class="item-meta">
          <span>${icon('clock')}${escapeHtml(formatDateTime(item.dueDate))}</span>
          ${item.submissionStatus === 'graded' && item.gradeDisplay ? `<span>Nilai: ${escapeHtml(item.gradeDisplay)}</span>` : ''}
          ${['submitted', 'graded'].includes(item.submissionStatus) && item.submittedAt ? `<span>Dikumpulkan: ${escapeHtml(formatDateTime(item.submittedAt))}</span>` : ''}
        </div>
        <div class="item-actions">
          <select class="category-override-select" data-category-override="${escapeHtml(item.id)}" aria-label="Kategori alarm tugas">
            ${state.alarmSettings.map((cat) => `<option value="${cat.id}"${cat.id === category.id ? ' selected' : ''}>${escapeHtml(cat.name)}</option>`).join('')}
          </select>
          ${googleCalendarLink(item, 'Tugas')}
          ${demoAlarmButton}
          ${externalLink(url, 'Buka Tugas')}
        </div>
      </div>
    </article>`;
  }).join('')}</div>`;
}

function assignmentSummaryText() {
  const scoped = getTermScopedData();
  const pending = scoped.assignments.filter((item) => !isAssignmentComplete(item)).length;
  const hiddenOld = state.data.assignments.length - scoped.assignments.length;
  const courseLink = courseLmsUrl(state.assignmentCourse);
  const lmsAnchor = courseLink
    ? ` · <a href="${escapeHtml(courseLink)}" target="_blank" rel="noopener noreferrer">Buka Course di LMS ↗</a>`
    : '';
  const hiddenNote = hiddenOld > 0 && state.academicTerm !== 'all'
    ? ` (${hiddenOld} tugas tahun ajaran lain disembunyikan)`
    : '';
  return `Menampilkan ${filteredAssignments().length} dari ${scoped.assignments.length} tugas (${escapeHtml(selectedTermShortLabel())}) · ${pending} belum selesai${hiddenNote}.${lmsAnchor}`;
}

export function renderAssignmentsView(container, { onTermChange }) {
  const filters = [
    ['all', 'Semua'], ['pending', 'Belum selesai'], ['completed', 'Sudah selesai'],
    ['graded', 'Dinilai'], ['overdue', 'Lewat tenggat'], ['nodate', 'Tanpa tenggat']
  ];
  const scoped = getTermScopedData();
  const courses = uniqueCoursesFrom(scoped.courses, scoped.assignments);
  if (state.assignmentCourse !== 'all' && !courses.some((course) => course.id === state.assignmentCourse)) {
    state.assignmentCourse = 'all';
  }

  container.innerHTML = `
    <div class="toolbar buff-toolbar">
      <div class="buff-toolbar__top">
        <div class="buff-search">
          <input id="assignment-search" type="search" placeholder="Cari tugas, kategori, atau mata kuliah..." value="${escapeHtml(state.assignmentSearch)}" aria-label="Cari tugas">
        </div>
        <div class="buff-dropdowns">
          ${academicTermSelectHtml('assignment-term')}
          <select id="assignment-category" class="course-filter" aria-label="Filter kategori alarm">
            <option value="all">Semua kategori alarm</option>
            ${state.alarmSettings.map((cat) => `<option value="${cat.id}"${state.assignmentCategory === cat.id ? ' selected' : ''}>${escapeHtml(cat.name)}</option>`).join('')}
          </select>
          <select id="assignment-course" class="course-filter" aria-label="Filter mata kuliah">
            <option value="all">Semua mata kuliah</option>
            ${courses.map((course) => `<option value="${escapeHtml(course.id)}"${state.assignmentCourse === course.id ? ' selected' : ''}>${escapeHtml(course.name)}</option>`).join('')}
          </select>
        </div>
      </div>
      <div class="filter-group" aria-label="Filter tugas">${filters.map(([value, label]) => `<button class="filter-button${state.assignmentFilter === value ? ' active' : ''}" type="button" data-assignment-filter="${value}">${label}</button>`).join('')}</div>
    </div>
    <p id="assignment-summary" class="result-summary">${assignmentSummaryText()}</p>
    <div id="assignment-results">${assignmentResultsHtml()}</div>`;

  const updateResults = () => {
    $('#assignment-results').innerHTML = assignmentResultsHtml();
    $('#assignment-summary').innerHTML = assignmentSummaryText();
  };
  $('#assignment-term').addEventListener('change', (event) => onTermChange(event.target.value));
  $('#assignment-category').addEventListener('change', (event) => {
    state.assignmentCategory = event.target.value;
    updateResults();
  });
  $('#assignment-search').addEventListener('input', (event) => {
    state.assignmentSearch = event.target.value;
    updateResults();
  });
  $('#assignment-course').addEventListener('change', (event) => {
    state.assignmentCourse = event.target.value;
    updateResults();
  });
  $$('[data-assignment-filter]').forEach((button) => button.addEventListener('click', () => {
    state.assignmentFilter = button.dataset.assignmentFilter;
    $$('[data-assignment-filter]').forEach((item) => item.classList.toggle('active', item === button));
    updateResults();
  }));
}
