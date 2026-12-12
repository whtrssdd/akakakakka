# Buff LMS — Anti-Procrastination Academic Dashboard

**Buff LMS** adalah aplikasi pendamping Learning Management System (Moodle) Telkom University yang dirancang untuk mengatasi kebiasaan prokrastinasi mahasiswa melalui agregasi tugas mendalam (*deep-course scraping*), sinkronisasi Google Calendar, dan sistem intervensi alarm bertingkat.

## Fitur Utama

- **Deep-Course Assignment Scraping**: Memindai tugas menggunakan batch API Moodle dan melakukan *fallback* ke `core_course_get_contents` agar tugas yang belum diatur tenggatnya tetap terdeteksi.
- **Filter Kalender Akademik Tel-U**: Memisahkan data mata kuliah, tugas, kuis, dan nilai berdasarkan tahun ajaran aktif maupun arsip semester sebelumnya.
- **Kategori & Alarm Bertingkat**: Pengaturan mode alarm (*Kunci Layar Penuh + Sirine*, *Alarm Suara + Popup*, *Notifikasi Pengingat*) dan jadwal pengingat (`H-7` hingga `1 Jam`) secara terpisah untuk **Tugas Besar (Tubes)**, **Quiz & Ujian**, **Tugas Tulis**, **Praktikum & Coding**, dan **Tugas Universal**.
- **Integrasi Google Calendar**: Pembuatan tautan jadwal kegiatan lengkap dengan deskripsi dan link langsung ke halaman aktivitas Moodle dalam satu klik.
- **Mode Demo & Gamifikasi**: Simulasi alarm pengunci layar penuh (*fullscreen lock*), *Daily Study Streak*, *Focus Timer (Pomodoro)*, dan *Leaderboard* kelas.

## Prasyarat & Instalasi

1. Pastikan **Node.js >= 18** sudah terpasang.
2. Salin berkas konfigurasi lingkungan:
   ```bash
   cp .env.example .env
