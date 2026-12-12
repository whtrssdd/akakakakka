function stripHtml(value) {
  const entities = {
    amp: '&',
    apos: "'",
    gt: '>',
    hellip: '…',
    lt: '<',
    nbsp: ' ',
    quot: '"'
  };

  return String(value || '')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&(#x[\da-f]+|#\d+|\w+);/gi, (match, entity) => {
      if (entity[0] === '#') {
        const hexadecimal = entity[1].toLowerCase() === 'x';
        const code = Number.parseInt(entity.slice(hexadecimal ? 2 : 1), hexadecimal ? 16 : 10);
        return Number.isInteger(code) && code >= 0 && code <= 0x10ffff
          ? String.fromCodePoint(code)
          : match;
      }
      return entities[entity.toLowerCase()] || match;
    })
    .replace(/\s+/g, ' ')
    .trim();
}

function toIso(seconds) {
  const value = Number(seconds);
  if (!Number.isFinite(value) || value <= 0) return null;
  return new Date(value * 1000).toISOString();
}

function moduleUrl(baseUrl, module, courseModuleId) {
  const id = Number(courseModuleId);
  return Number.isInteger(id) && id > 0
    ? `${baseUrl}/mod/${module}/view.php?id=${id}`
    : null;
}

function sortAssignments(assignments) {
  return assignments.sort((a, b) => {
    if (!a.dueDate && !b.dueDate) return 0;
    if (!a.dueDate) return 1;
    if (!b.dueDate) return -1;
    return new Date(a.dueDate) - new Date(b.dueDate);
  });
}

function flattenAssignments(data, baseUrl) {
  const assignments = (data.courses || []).flatMap((course) =>
    (course.assignments || []).map((assignment) => ({
      id: assignment.id,
      title: assignment.name || 'Tugas tanpa judul',
      description: stripHtml(assignment.intro),
      course: course.fullname || 'Mata kuliah tidak diketahui',
      courseId: course.id,
      dueDate: toIso(assignment.duedate),
      noSubmissions: Boolean(assignment.nosubmissions),
      url: moduleUrl(baseUrl, 'assign', assignment.cmid)
    }))
  );

  return sortAssignments(assignments);
}

function normalizeSubmissionStatus(data, assignment = {}) {
  if (assignment.noSubmissions) {
    return {
      submissionStatus: 'not_required',
      submittedAt: null,
      gradedAt: null,
      gradeDisplay: ''
    };
  }

  const attempt = data.lastattempt || data.status || {};
  const submission = attempt.submission || {};
  const feedback = data.feedback || {};
  const rawGrade = feedback.gradefordisplay;
  const gradeDisplay = rawGrade === undefined || rawGrade === null
    ? ''
    : stripHtml(String(rawGrade));
  const isGraded = attempt.graded === true
    || attempt.graded === 1
    || attempt.gradingstatus === 'graded'
    || (attempt.graded === undefined && Boolean(gradeDisplay));

  let submissionStatus = 'not_submitted';
  if (isGraded) submissionStatus = 'graded';
  else if (submission.status === 'submitted') submissionStatus = 'submitted';
  else if (submission.status === 'draft') submissionStatus = 'draft';

  return {
    submissionStatus,
    submittedAt: toIso(submission.timemodified),
    gradedAt: toIso(feedback.gradeddate),
    gradeDisplay
  };
}

function normalizeQuizzes(data, courses, baseUrl) {
  const courseNames = new Map(courses.map((course) => [course.id, course.name]));

  return (data.quizzes || []).map((quiz) => ({
    id: quiz.id,
    title: quiz.name || 'Kuis tanpa judul',
    description: stripHtml(quiz.intro),
    course: courseNames.get(quiz.course) || `Mata kuliah ${quiz.course || ''}`.trim(),
    courseId: quiz.course,
    openDate: toIso(quiz.timeopen),
    closeDate: toIso(quiz.timeclose),
    timeLimit: Number(quiz.timelimit) || 0,
    attempts: Number(quiz.attempts) || 0,
    url: moduleUrl(baseUrl, 'quiz', quiz.coursemodule)
  }));
}

function normalizeGradeItems(course, items) {
  return (items || [])
    .filter((item) => item.itemname)
    .map((item) => {
      const grade = item.graderaw === null || item.graderaw === undefined
        ? null
        : Number(item.graderaw);
      const maxGrade = Number(item.grademax) || null;
      const percentage = Number.isFinite(grade) && maxGrade > 0
        ? (grade / maxGrade) * 100
        : null;

      return {
        id: `${course.id}-${item.id}`,
        title: item.itemname,
        course: course.name,
        courseId: course.id,
        grade: Number.isFinite(grade) ? grade : null,
        maxGrade,
        percentage,
        displayGrade: Number.isFinite(grade)
          ? `${grade.toLocaleString('id-ID')} / ${maxGrade || '?'}`
          : 'Belum dinilai'
      };
    });
}

module.exports = {
  flattenAssignments,
  moduleUrl,
  normalizeGradeItems,
  normalizeQuizzes,
  normalizeSubmissionStatus,
  sortAssignments,
  stripHtml,
  toIso
};
