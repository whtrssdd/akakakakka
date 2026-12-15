import { ACADEMIC_TERMS } from './constants.js';
import { getInitialAcademicTermId, state } from './state.js';
import { escapeHtml, icon } from './utils.js';

export function classifyTimestampToTerm(value) {
  if (!value) return null;
  const ms = new Date(value).getTime();
  if (!Number.isFinite(ms)) return null;
  const matched = ACADEMIC_TERMS.find((term) => ms >= term.start && ms <= term.end);
  return matched ? matched.id : null;
}

export function inferCourseTermFromName(courseName = '') {
  const text = String(courseName).toUpperCase();
  if (/(2026\s*\/\s*2027|2627|\b2026-1\b|GANJIL\s*2026)/.test(text)) return '2026-1';
  if (/(2025\s*\/\s*2026.*GENAP|2526-2|\b2025-2\b|GENAP\s*2026)/.test(text)) return '2025-2';
  if (/(2025\s*\/\s*2026|2526|\b2025-1\b|GANJIL\s*2025)/.test(text)) return '2025-1';
  if (/(2024\s*\/\s*2025|2023\s*\/\s*2024|2425|2324|\b2024-[12]\b|\b2023-[12]\b)/.test(text)) return 'older';
  return null;
}

function getCourseMap() {
  const map = new Map();
  state.data.courses.forEach((course) => map.set(String(course.id), course));
  return map;
}

export function detectCourseTerm(course) {
  if (!course) return getInitialAcademicTermId();
  return inferCourseTermFromName(course.name || course.shortName)
    || classifyTimestampToTerm(course.startDate)
    || getInitialAcademicTermId();
}

export function detectItemTerm(item, courseMap = getCourseMap()) {
  if (state.mode === 'demo') return getInitialAcademicTermId();

  const directTerm = classifyTimestampToTerm(item.dueDate)
    || classifyTimestampToTerm(item.closeDate)
    || classifyTimestampToTerm(item.openDate)
    || classifyTimestampToTerm(item.submittedAt)
    || classifyTimestampToTerm(item.gradedAt);
  if (directTerm) return directTerm;

  const parentCourse = courseMap.get(String(item.courseId));
  if (parentCourse) return detectCourseTerm(parentCourse);

  return inferCourseTermFromName(item.course) || getInitialAcademicTermId();
}

function matchesSelectedTerm(termId) {
  return state.academicTerm === 'all' || termId === state.academicTerm;
}

export function getTermScopedData() {
  const courseMap = getCourseMap();
  const assignments = state.data.assignments.filter((item) => matchesSelectedTerm(detectItemTerm(item, courseMap)));
  const quizzes = state.data.quizzes.filter((item) => matchesSelectedTerm(detectItemTerm(item, courseMap)));

  const activeCourseIdsFromItems = new Set([
    ...assignments.map((a) => String(a.courseId)),
    ...quizzes.map((q) => String(q.courseId))
  ]);

  const courses = state.data.courses.filter((course) => {
    if (state.academicTerm === 'all' || state.mode === 'demo') return true;
    if (activeCourseIdsFromItems.has(String(course.id))) return true;
    return detectCourseTerm(course) === state.academicTerm;
  });

  const allowedCourseIds = new Set(courses.map((c) => String(c.id)));
  const grades = state.data.grades.filter((item) => {
    if (state.academicTerm === 'all' || state.mode === 'demo') return true;
    const itemTerm = classifyTimestampToTerm(item.gradedAt);
    if (itemTerm) return itemTerm === state.academicTerm;
    return allowedCourseIds.has(String(item.courseId));
  });

  return { courses, assignments, quizzes, grades };
}

export function detectTaskCategory(item, forceKind = null) {
  if (forceKind === 'quiz' || item.type === 'Kuis') {
    return state.alarmSettings.find((c) => c.id === 'quiz') || state.alarmSettings[state.alarmSettings.length - 1];
  }

  const overrideId = state.categoryOverrides[String(item.id)];
  if (overrideId) {
    const manual = state.alarmSettings.find((c) => c.id === overrideId);
    if (manual) return manual;
  }

  const haystack = `${item.title || ''} ${item.description || ''}`.toLowerCase();
  const orderedIds = ['tubes', 'quiz', 'written', 'practicum'];

  for (const catId of orderedIds) {
    const cat = state.alarmSettings.find((c) => c.id === catId);
    if (!cat || !cat.keywords) continue;
    const tokens = cat.keywords.split(',').map((k) => k.trim().toLowerCase()).filter(Boolean);
    if (tokens.some((kw) => haystack.includes(kw))) return cat;
  }

  return state.alarmSettings.find((c) => c.id === 'universal') || state.alarmSettings[0];
}

export function academicTermSelectHtml(id = 'academic-term-filter') {
  const activeId = getInitialAcademicTermId();
  const options = ACADEMIC_TERMS.map((term) => {
    const suffix = term.id === activeId ? ' · Aktif' : '';
    const selected = state.academicTerm === term.id ? ' selected' : '';
    return `<option value="${term.id}"${selected}>${escapeHtml(term.label + suffix)}</option>`;
  }).join('');

  return `<select id="${id}" class="course-filter term-filter" aria-label="Filter tahun ajaran">
    ${options}
    <option value="all"${state.academicTerm === 'all' ? ' selected' : ''}>Semua Tahun Ajaran</option>
  </select>`;
}

export function selectedTermShortLabel() {
  if (state.academicTerm === 'all') return 'Semua Tahun Ajaran';
  const found = ACADEMIC_TERMS.find((t) => t.id === state.academicTerm);
  return found ? found.shortLabel : 'Semester Aktif';
}

export function uniqueCoursesFrom(scopedCourses = [], items = []) {
  const courses = new Map();
  scopedCourses.forEach((course) => courses.set(String(course.id), course.name));
  items.forEach((item) => {
    const id = String(item.courseId ?? item.course);
    if (id && !courses.has(id)) courses.set(id, item.course);
  });
  return [...courses.entries()]
    .map(([id, name]) => ({ id, name }))
    .sort((a, b) => a.name.localeCompare(b.name, 'id'));
}

export function averageGrade(items) {
  const grades = items.filter((grade) => Number.isFinite(grade.percentage));
  if (!grades.length) return null;
  return grades.reduce((total, grade) => total + grade.percentage, 0) / grades.length;
}

export function isAssignmentComplete(assignment) {
  return ['submitted', 'graded', 'not_required'].includes(assignment.submissionStatus);
}

export function isUpcomingAssignment(assignment) {
  return !isAssignmentComplete(assignment)
    && assignment.dueDate
    && new Date(assignment.dueDate).getTime() >= Date.now();
}

export function isOverdueAssignment(assignment) {
  return !isAssignmentComplete(assignment)
    && assignment.dueDate
    && new Date(assignment.dueDate).getTime() < Date.now();
}

export function assignmentStatus(assignment) {
  if (['graded', 'submitted', 'draft', 'not_required'].includes(assignment.submissionStatus)) {
    return assignment.submissionStatus;
  }
  if (isOverdueAssignment(assignment)) return 'overdue';
  if (assignment.submissionStatus === 'not_submitted') return 'not_submitted';
  if (!assignment.dueDate) return 'nodate';
  return 'upcoming';
}

export function quizStatus(quiz) {
  const now = Date.now();
  if (quiz.closeDate && new Date(quiz.closeDate).getTime() < now) return 'closed';
  if (quiz.openDate && new Date(quiz.openDate).getTime() > now) return 'scheduled';
  return 'open';
}

function parseNumericPercentage(value) {
  if (Number.isFinite(value)) return value;
  if (typeof value === 'string') {
    const cleaned = value.replace('%', '').replace(',', '.').trim();
    const parsed = Number.parseFloat(cleaned);
    if (Number.isFinite(parsed)) return parsed;
  }
  return null;
}

function normalizeQuizTitle(title = '') {
  return String(title)
    .toLowerCase()
    .replace(/^(kuis|quiz)\s*[:\-]\s*/i, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function enrichQuizWithGrade(
  quiz,
  grades = state.data.grades,
  threshold = state.quizRetakeThreshold ?? 75
) {
  const status = quizStatus(quiz);
  let percentage = parseNumericPercentage(quiz.percentage);
  let gradeDisplay = quiz.gradeDisplay || null;

  if (percentage === null && Array.isArray(grades)) {
    const quizTitleNorm = normalizeQuizTitle(quiz.title);
    const matched = grades.find((gradeItem) => {
      if (quiz.cmid && gradeItem.cmid && String(gradeItem.cmid) === String(quiz.cmid)) return true;
      if (gradeItem.quizId && String(gradeItem.quizId) === String(quiz.id)) return true;
      if (gradeItem.iteminstance && String(gradeItem.iteminstance) === String(quiz.id)) return true;
      if (String(gradeItem.courseId) === String(quiz.courseId)) {
        const gradeTitleNorm = normalizeQuizTitle(gradeItem.title);
        if (
          gradeTitleNorm
          && quizTitleNorm
          && (gradeTitleNorm === quizTitleNorm
            || gradeTitleNorm.includes(quizTitleNorm)
            || quizTitleNorm.includes(gradeTitleNorm))
        ) {
          return true;
        }
      }
      return false;
    });

    if (matched) {
      percentage = parseNumericPercentage(matched.percentage);
      if (percentage === null && Number.isFinite(Number(matched.grade)) && Number.isFinite(Number(matched.gradeMax)) && Number(matched.gradeMax) > 0) {
        percentage = (Number(matched.grade) / Number(matched.gradeMax)) * 100;
      }
      gradeDisplay = matched.gradeDisplay || (Number.isFinite(percentage) ? `${Math.round(percentage)}%` : null);
    }
  }

  const hasGrade = Number.isFinite(percentage);
  const maxAttempts = Number(quiz.attempts);
  const isUnlimitedAttempts = !Number.isFinite(maxAttempts) || maxAttempts <= 0;
  const attemptsUsed = Number.isFinite(Number(quiz.attemptsUsed))
    ? Number(quiz.attemptsUsed)
    : (hasGrade ? 1 : 0);
  const remainingAttempts = isUnlimitedAttempts
    ? Number.POSITIVE_INFINITY
    : Math.max(0, maxAttempts - attemptsUsed);

  const canRetake = status === 'open'
    && hasGrade
    && percentage < threshold
    && (isUnlimitedAttempts || remainingAttempts > 0);

  return {
    ...quiz,
    status,
    percentage,
    gradeDisplay,
    hasGrade,
    attemptsUsed,
    remainingAttempts,
    isUnlimitedAttempts,
    canRetake
  };
}

export function getRetakeableQuizzes(
  scoped = getTermScopedData(),
  threshold = state.quizRetakeThreshold ?? 75
) {
  const gradePool = scoped.grades.length ? scoped.grades : state.data.grades;
  return scoped.quizzes
    .map((quiz) => enrichQuizWithGrade(quiz, gradePool, threshold))
    .filter((quiz) => quiz.canRetake)
    .sort((a, b) => {
      const aClose = a.closeDate ? new Date(a.closeDate).getTime() : Number.POSITIVE_INFINITY;
      const bClose = b.closeDate ? new Date(b.closeDate).getTime() : Number.POSITIVE_INFINITY;
      if (aClose !== bClose) return aClose - bClose;
      return a.percentage - b.percentage;
    });
}

export function statusBadge(status) {
  const labels = {
    upcoming: 'Mendatang', overdue: 'Lewat tenggat', nodate: 'Tanpa tenggat',
    submitted: 'Sudah dikumpulkan', draft: 'Draft', not_submitted: 'Belum dikumpulkan',
    not_required: 'Tanpa pengumpulan', open: 'Dibuka', scheduled: 'Terjadwal',
    closed: 'Ditutup', graded: 'Sudah dinilai', retake: 'Bisa Attempt Ulang'
  };
  return `<span class="badge badge--${status}">${labels[status] || status}</span>`;
}

export function emptyState(title, description, retry = false) {
  return `<div class="empty-state${retry ? ' error-state' : ''}">
    ${icon(retry ? 'alert' : 'empty')}
    <h3>${escapeHtml(title)}</h3>
    <p>${escapeHtml(description)}</p>
    ${retry ? '<button class="button button--primary" type="button" data-retry>Coba Lagi</button>' : ''}
  </div>`;
} 
