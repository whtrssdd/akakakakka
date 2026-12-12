const config = require('../config');
const client = require('./moodleClient');
const {
  flattenAssignments,
  normalizeGradeItems,
  normalizeQuizzes,
  normalizeSubmissionStatus,
  sortAssignments
} = require('./moodleUtils');

const submissionStatusCache = new Map();
const SUBMISSION_CACHE_TTL_MS = 5 * 60 * 1000;

async function mapConcurrent(items, limit, mapper) {
  const results = new Array(items.length);
  let nextIndex = 0;

  async function worker() {
    while (nextIndex < items.length) {
      const currentIndex = nextIndex;
      nextIndex += 1;
      results[currentIndex] = await mapper(items[currentIndex], currentIndex);
    }
  }

  const workers = Array.from(
    { length: Math.min(limit, items.length) },
    () => worker()
  );
  await Promise.all(workers);
  return results;
}

async function getCourses(token, userId) {
  const data = await client.callMoodle(token, 'core_enrol_get_users_courses', { userid: userId });
  return (Array.isArray(data) ? data : []).map((course) => ({
    id: course.id,
    name: course.fullname || course.shortname || 'Mata kuliah tanpa nama',
    shortName: course.shortname || '',
    url: `${config.moodleBaseUrl}/course/view.php?id=${course.id}`
  }));
}

async function getSubmissionStatus(token, userId, assignment) {
  const cacheKey = `${userId}:${assignment.id}`;
  const cached = submissionStatusCache.get(cacheKey);
  if (cached && Date.now() - cached.createdAt < SUBMISSION_CACHE_TTL_MS) {
    return cached.value;
  }

  const data = await client.callMoodle(token, 'mod_assign_get_submission_status', {
    assignid: assignment.id,
    userid: userId
  });
  const value = normalizeSubmissionStatus(data, assignment);

  if (submissionStatusCache.size >= 500) {
    submissionStatusCache.delete(submissionStatusCache.keys().next().value);
  }
  submissionStatusCache.set(cacheKey, { createdAt: Date.now(), value });
  return value;
}

async function enrichAssignmentsWithStatus(token, userId, assignments) {
  let failedStatusCount = 0;
  const items = await mapConcurrent(assignments, 4, async (assignment) => {
    try {
      const status = await getSubmissionStatus(token, userId, assignment);
      return { ...assignment, ...status };
    } catch (error) {
      failedStatusCount += 1;
      return {
        ...assignment,
        submissionStatus: 'unknown',
        submittedAt: null,
        gradedAt: null,
        gradeDisplay: ''
      };
    }
  });

  return { items, failedStatusCount };
}

async function fetchCourseAssignmentsFromContents(token, course) {
  const sections = await client.callMoodle(token, 'core_course_get_contents', {
    courseid: course.id
  });

  const rawAssignments = [];
  for (const section of Array.isArray(sections) ? sections : []) {
    for (const mod of section.modules || []) {
      if (mod.modname !== 'assign') continue;

      const dates = Array.isArray(mod.dates) ? mod.dates : [];
      const dueDate = dates.find((d) => d.dataid === 'duedate')?.timestamp || 0;
      const openDate = dates.find((d) => d.dataid === 'allowsubmissionsfromdate')?.timestamp || 0;
      const cutoffDate = dates.find((d) => d.dataid === 'cutoffdate')?.timestamp || 0;

      rawAssignments.push({
        id: mod.instance || mod.id,
        cmid: mod.id,
        course: course.id,
        name: mod.name || 'Tugas tanpa judul',
        intro: mod.description || '',
        duedate: dueDate,
        allowsubmissionsfromdate: openDate,
        cutoffdate: cutoffDate,
        nosubmissions: 0
      });
    }
  }

  return flattenAssignments(
    {
      courses: [
        {
          id: course.id,
          fullname: course.name,
          shortname: course.shortName || '',
          assignments: rawAssignments
        }
      ]
    },
    config.moodleBaseUrl
  );
}

async function getAssignments(token, courses, userId) {
  if (!courses.length) {
    return { items: [], failedCourses: [], failedStatusCount: 0 };
  }

  const uniqueAssignments = new Map();
  const failedCourses = [];

  try {
    const data = await client.callMoodle(token, 'mod_assign_get_assignments', {
      courseids: courses.map((course) => course.id)
    });

    flattenAssignments(data, config.moodleBaseUrl).forEach((assignment) => {
      uniqueAssignments.set(assignment.id, assignment);
    });

    const warnedCourseIds = new Set(
      (Array.isArray(data.warnings) ? data.warnings : [])
        .map((warning) => Number(warning.itemid))
        .filter((id) => Number.isFinite(id) && id > 0)
    );

    if (warnedCourseIds.size > 0) {
      const warnedCourses = courses.filter((course) => warnedCourseIds.has(Number(course.id)));
      await mapConcurrent(warnedCourses, 3, async (course) => {
        try {
          const fallbackItems = await fetchCourseAssignmentsFromContents(token, course);
          fallbackItems.forEach((assignment) => {
            uniqueAssignments.set(assignment.id, assignment);
          });
        } catch (fallbackError) {
          failedCourses.push({
            id: course.id,
            name: course.name,
            message: fallbackError.message
          });
        }
      });
    }
  } catch (batchError) {
    const results = await mapConcurrent(courses, 3, async (course) => {
      try {
        const data = await client.callMoodle(token, 'mod_assign_get_assignments', {
          courseids: [course.id]
        });
        return { items: flattenAssignments(data, config.moodleBaseUrl), failedCourse: null };
      } catch (error) {
        try {
          const fallbackItems = await fetchCourseAssignmentsFromContents(token, course);
          return { items: fallbackItems, failedCourse: null };
        } catch (fallbackError) {
          return {
            items: [],
            failedCourse: { id: course.id, name: course.name, message: fallbackError.message }
          };
        }
      }
    });

    results.flatMap((result) => result.items).forEach((assignment) => {
      uniqueAssignments.set(assignment.id, assignment);
    });
    results
      .map((result) => result.failedCourse)
      .filter(Boolean)
      .forEach((course) => failedCourses.push(course));
  }

  const items = sortAssignments([...uniqueAssignments.values()]);
  if (userId === undefined || userId === null) {
    return { items, failedCourses, failedStatusCount: 0 };
  }

  const withStatus = await enrichAssignmentsWithStatus(token, userId, items);
  return { ...withStatus, failedCourses };
}

async function getQuizzes(token, courses) {
  if (!courses.length) return [];
  const data = await client.callMoodle(token, 'mod_quiz_get_quizzes_by_courses', {
    courseids: courses.map((course) => course.id)
  });
  return normalizeQuizzes(data, courses, config.moodleBaseUrl);
}

async function getGrades(token, userId, courses) {
  const gradesPerCourse = await mapConcurrent(courses, 4, async (course) => {
    try {
      const data = await client.callMoodle(token, 'gradereport_user_get_grade_items', {
        courseid: course.id,
        userid: userId
      });
      const userGrade = (data.usergrades || []).find((entry) => entry.userid === userId)
        || data.usergrades?.[0];
      return normalizeGradeItems(course, userGrade?.gradeitems);
    } catch (error) {
      return [];
    }
  });

  return gradesPerCourse.flat();
}

async function getDashboard(token, user) {
  const courses = await getCourses(token, user.id);
  const [assignments, quizzes, grades] = await Promise.allSettled([
    getAssignments(token, courses, user.id),
    getQuizzes(token, courses),
    getGrades(token, user.id, courses)
  ]);
  const errors = {};

  if (assignments.status === 'rejected') {
    errors.assignments = assignments.reason.message;
  } else {
    const messages = [];
    const failed = assignments.value.failedCourses;
    if (failed.length) {
      const names = failed.slice(0, 2).map((course) => course.name).join(', ');
      messages.push(`${failed.length} course tidak dapat diperiksa: ${names}${failed.length > 2 ? '…' : ''}`);
    }
    if (assignments.value.failedStatusCount) {
      messages.push(`${assignments.value.failedStatusCount} status pengumpulan tidak dapat diperiksa.`);
    }
    if (messages.length) errors.assignments = messages.join(' ');
  }
  if (quizzes.status === 'rejected') errors.quizzes = quizzes.reason.message;
  if (grades.status === 'rejected') errors.grades = grades.reason.message;

  return {
    courses,
    assignments: assignments.status === 'fulfilled' ? assignments.value.items : [],
    quizzes: quizzes.status === 'fulfilled' ? quizzes.value : [],
    grades: grades.status === 'fulfilled' ? grades.value : [],
    errors
  };
}

module.exports = {
  MoodleError: client.MoodleError,
  completeSso: client.completeSso,
  completeSsoWithCookie: client.completeSsoWithCookie,
  createMicrosoftLoginUrl: client.createMicrosoftLoginUrl,
  createSsoLaunchUrl: client.createSsoLaunchUrl,
  decodeSsoToken: client.decodeSsoToken,
  extractSsoToken: client.extractSsoToken,
  getAssignments,
  getDashboard,
  login: client.login,
  normalizeMoodleCookie: client.normalizeMoodleCookie
};
