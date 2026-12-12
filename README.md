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
   ```
3. Pasang dependensi:
   ```bash
   npm install
   ```
4. Jalankan server pengembangan:
   ```bash
   npm run dev
   ```
5. Buka `http://localhost:3000` di browser.

## Variabel Lingkungan (`.env`)

| Variabel | Default | Keterangan |
| :--- | :--- | :--- |
| `PORT` | `3000` | Port HTTP server Express |
| `NODE_ENV` | `development` | Mode lingkungan (`development` / `production`) |
| `SESSION_SECRET` | *random hex* | Kunci enkripsi cookie sesi server |
| `COOKIE_SECURE` | `false` | Set `true` jika dijalankan di balik HTTPS / reverse proxy |
| `MOODLE_BASE_URL` | `https://lms.telkomuniversity.ac.id` | URL dasar instance Moodle |
| `MOODLE_SERVICE` | `moodle_mobile_app` | Nama layanan web service Moodle |
| `MOODLE_URL_SCHEME` | `moodlemobile` | Skema tautan token SSO mobile |
| `MOODLE_TIMEOUT_MS` | `15000` | Batas waktu permintaan HTTP ke Moodle (ms) |
