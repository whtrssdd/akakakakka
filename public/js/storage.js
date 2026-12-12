import {
  ALARM_SETTINGS_KEY,
  DEFAULT_ALARM_CATEGORIES,
  TASK_CATEGORY_OVERRIDE_KEY
} from './constants.js';

export function loadAlarmSettings() {
  try {
    const raw = localStorage.getItem(ALARM_SETTINGS_KEY);
    if (!raw) return structuredClone(DEFAULT_ALARM_CATEGORIES);
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || !parsed.length) return structuredClone(DEFAULT_ALARM_CATEGORIES);
    return DEFAULT_ALARM_CATEGORIES.map((def) => {
      const saved = parsed.find((item) => item.id === def.id);
      return saved ? { ...def, ...saved } : { ...def };
    });
  } catch (error) {
    return structuredClone(DEFAULT_ALARM_CATEGORIES);
  }
}

export function saveAlarmSettings(settings) {
  try {
    localStorage.setItem(ALARM_SETTINGS_KEY, JSON.stringify(settings));
  } catch (error) {
    // Abaikan jika penyimpanan browser penuh.
  }
}

export function loadCategoryOverrides() {
  try {
    return JSON.parse(localStorage.getItem(TASK_CATEGORY_OVERRIDE_KEY) || '{}');
  } catch (error) {
    return {};
  }
}

export function saveCategoryOverrides(overrides) {
  try {
    localStorage.setItem(TASK_CATEGORY_OVERRIDE_KEY, JSON.stringify(overrides));
  } catch (error) {
    // Abaikan.
  }
}
