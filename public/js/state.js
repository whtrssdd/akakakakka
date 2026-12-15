import { ACADEMIC_TERMS } from './constants.js';
import { loadAlarmSettings, loadCategoryOverrides } from './storage.js';

export function getInitialAcademicTermId(nowMs = Date.now()) {
  const active = ACADEMIC_TERMS.find((term) => nowMs >= term.start && nowMs <= term.end);
  return active ? active.id : '2026-1';
}

export const emptyData = () => ({ courses: [], assignments: [], quizzes: [], grades: [], errors: {} });

export const state = {
  mode: null,
  user: null,
  data: emptyData(),
  view: 'overview',
  academicTerm: getInitialAcademicTermId(),
  alarmSettings: loadAlarmSettings(),
  categoryOverrides: loadCategoryOverrides(),
  assignmentFilter: 'all',
  assignmentCourse: 'all',
  assignmentCategory: 'all',
  assignmentSearch: '',
  quizFilter: 'all',
  quizCourse: 'all',
  quizSearch: '',
  quizRetakeThreshold: 75,
  gradeCourse: 'all',
  gradeSearch: '',
  demoGamification: {
    streakDays: 5,
    checkedInToday: false,
    xp: 420,
    focusSecondsLeft: 25 * 60,
    focusRunning: false,
    focusInterval: null
  }
};
