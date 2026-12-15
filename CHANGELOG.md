# Changelog

Semua perubahan penting pada projek ini direkodkan di sini.

Format berdasarkan [Keep a Changelog](https://keepachangelog.com/),
dan projek ini menggunakan [Semantic Versioning](https://semver.org/).

## [1.0.0] - 2026-12-15

### Ditambah (Added)
- Pelayan Express + WebSocket (port 3000) dengan kemas kini langsung ke semua skrin.
- Panel admin (`/admin`) — urus media, playlist, tetapan, dan waktu solat.
- Skrin paparan kiosk (`/display`) — Chromium kiosk penuh skrin.
- Waktu solat automatik dari **JAKIM (e-solat.gov.my)**, kemas kini melalui cron (00:00 & 05:00).
- Sokongan media: imej (JPG/PNG/WEBP), video (MP4), dan **YouTube** (video & siaran langsung).
- Alert azan — overlay + audio automatik ketika masuk waktu solat.
- Muat naik fail sehingga 500MB melalui panel admin.
- Susun semula playlist (drag & drop), togol aktif/nyahaktif, set tempoh tayangan imej.
- Skrip pemasangan Pi automatik (`scripts/setup-pi.sh`): Node.js 20, PM2, autostart.
- Skrip `fix-autostart.sh` — sokong LXDE, Wayfire, Labwc, dan systemd user service.
- Dokumentasi: `README.md`, `docs/API.md` (REST + WebSocket), tangkap skrin.
- Lesen MIT.

### Nota
- Diuji pada Raspberry Pi 3 Model B, Raspberry Pi OS (Debian 13 / Bookworm), Node.js 20.
- `server/data.json` disertakan sebagai contoh konfigurasi sebenar (tiada maklumat sulit).
  Salin `data.example.json` untuk pemasangan baharu.

---

## [1.1.0] - 2026-12-16

### Ditambah (Added)
- Tarikh **Hijri** (kalendar Umm al-Qura) pada paparan, dengan tarikh **Masihi** di bawahnya.

### Diubah (Changed)
- Paparan kini fokus main media sahaja: bar waktu solat boleh disembunyikan penuh (`show_solat: false`), sesuai untuk papar gambar/video tanpa waktu solat.
- Header kiri atas (nama papan tanda / masjid) dialih keluar untuk paparan lebih bersih.
- Saiz jam dan tarikh diselaraskan supaya seragam dan kemas.

### Dibaiki (Fixed)
- `applySettings` kini null-safe terhadap elemen header yang dialih keluar — sebelum ini ia menyebabkan bar waktu solat gagal disembunyikan dan media tidak dimainkan.

---

## Akan Datang (Unreleased)

Idea untuk versi akan datang:
- Panduan versi Bahasa Inggeris.
- Sokongan berbilang zon waktu solat pada satu skrin.
- Jadual kandungan ikut masa (contoh: poster berbeza waktu pagi/petang).
- Mod gelap/terang untuk skrin paparan.
