export const APP_NAME = 'Buff LMS';
export const BASE_DOCUMENT_TITLE = `${APP_NAME} · Anti-Procrastination LMS`;
export const LMS_BASE_URL = 'https://lms.telkomuniversity.ac.id';
export const FEEDBACK_FORM_URL = 'https://forms.gle/yngwZtesiFit3Bti8';
export const ALARM_SETTINGS_KEY = 'buff_lms_alarm_settings_v1';
export const TASK_CATEGORY_OVERRIDE_KEY = 'buff_lms_task_category_overrides_v1';

// Kalender Pendidikan Universitas Telkom (SK WR1 No. KWR1.014/AKD19/AKD-SLA/2026)
export const ACADEMIC_TERMS = [
  {
    id: '2026-1',
    label: 'Ganjil 2026/2027 (2026-1)',
    shortLabel: 'TA 2026/2027 Ganjil',
    start: Date.UTC(2026, 7, 24, 0, 0, 0),
    end: Date.UTC(2027, 0, 31, 23, 59, 59)
  },
  {
    id: '2025-2',
    label: 'Genap 2025/2026 (2025-2)',
    shortLabel: 'TA 2025/2026 Genap',
    start: Date.UTC(2026, 1, 1, 0, 0, 0),
    end: Date.UTC(2026, 7, 23, 23, 59, 59)
  },
  {
    id: '2025-1',
    label: 'Ganjil 2025/2026 (2025-1)',
    shortLabel: 'TA 2025/2026 Ganjil',
    start: Date.UTC(2025, 8, 1, 0, 0, 0),
    end: Date.UTC(2026, 0, 31, 23, 59, 59)
  },
  {
    id: 'older',
    label: 'Tahun Ajaran Lama (≤ 2024/2025)',
    shortLabel: '≤ TA 2024/2025',
    start: Number.NEGATIVE_INFINITY,
    end: Date.UTC(2025, 7, 31, 23, 59, 59)
  }
];

export const DEFAULT_ALARM_CATEGORIES = [
  {
    id: 'tubes',
    name: 'Tugas Besar (Tubes)',
    description: 'Proyek akhir, tugas kelompok besar, milestone, dan laporan fase.',
    keywords: 'tubes, tugas besar, proyek, project, milestone, fase, capstone, final',
    enabled: true,
    leadHours: [168, 72, 24, 3],
    mode: 'fullscreen_lock'
  },
  {
    id: 'quiz',
    name: 'Tugas Quiz & Ujian',
    description: 'Kuis mingguan, pre-test, post-test, try out, UTS, dan UAS.',
    keywords: 'quiz, kuis, pretest, pre-test, posttest, post-test, try out, uts, uas, asesmen',
    enabled: true,
    leadHours: [24, 3, 1],
    mode: 'fullscreen_lock'
  },
  {
    id: 'written',
    name: 'Tugas Tulis & Makalah',
    description: 'Resume materi, esai, paper, jurnal tertulis, dan analisis studi kasus.',
    keywords: 'tulis, makalah, essay, esai, resume, rangkuman, paper, review, artikel, laporan',
    enabled: true,
    leadHours: [48, 24, 2],
    mode: 'sound_alert'
  },
  {
    id: 'practicum',
    name: 'Praktikum & Coding',
    description: 'Tugas pendahuluan, jurnal praktikum, modul lab, dan implementasi kode.',
    keywords: 'praktikum, modul, lab, coding, program, github, implementasi, tp ',
    enabled: true,
    leadHours: [24, 6, 1],
    mode: 'sound_alert'
  },
  {
    id: 'universal',
    name: 'Tugas Universal',
    description: 'Pengaturan bawaan untuk semua tugas umum yang tidak masuk kategori khusus.',
    keywords: '',
    enabled: true,
    leadHours: [24, 3],
    mode: 'standard_notification'
  }
];

export const LEAD_TIME_OPTIONS = [
  { hours: 168, label: 'H-7' },
  { hours: 72, label: 'H-3' },
  { hours: 48, label: 'H-2' },
  { hours: 24, label: 'H-1' },
  { hours: 6, label: '6 Jam' },
  { hours: 3, label: '3 Jam' },
  { hours: 1, label: '1 Jam' }
];

export const ALARM_MODES = [
  { value: 'fullscreen_lock', label: 'Kunci Layar Penuh + Sirine' },
  { value: 'sound_alert', label: 'Alarm Suara + Popup' },
  { value: 'standard_notification', label: 'Notifikasi Pengingat' }
];

export const VIEW_META = {
  overview: ['Ringkasan', 'Pantau aktivitas belajar Anda hari ini sesuai tahun ajaran aktif.'],
  assignments: ['Tugas', 'Semua tugas sesuai tahun ajaran, lengkap dengan kategori alarm & Google Calendar.'],
  quizzes: ['Kuis', 'Pantau jadwal dan durasi kuis mata kuliah Anda.'],
  grades: ['Nilai', 'Lihat rekap hasil penilaian dari setiap mata kuliah.'],
  settings: ['Pengaturan Alarm', 'Atur intensitas alarm terpisah untuk Tugas Universal, Quiz, Tulis, Tubes, dan lainnya.']
};
