# 📡 API Reference

Server Express berjalan di port `3000` (boleh ubah via env `PORT`).
Semua endpoint JSON melainkan dinyatakan. Perubahan data disiarkan ke semua
skrin melalui **WebSocket** (tiada polling diperlukan).

Base URL: `http://<ip-pi>:3000`

---

## Halaman (Static)

| Path       | Keterangan                          |
| ---------- | ----------------------------------- |
| `/display` | Skrin paparan (dibuka oleh kiosk)   |
| `/admin`   | Panel pentadbiran                   |
| `/media`   | Fail media statik (imej/video)      |

---

## Display & Settings

| Method | Endpoint          | Keterangan                                   |
| ------ | ----------------- | -------------------------------------------- |
| GET    | `/api/display`    | Data penuh: playlist + settings + waktu solat |
| GET    | `/api/settings`   | Dapatkan tetapan sahaja                      |
| POST   | `/api/settings`   | Kemaskini tetapan (nama masjid, zon, dll)    |
| POST   | `/api/display/refresh` | Paksa semua skrin muat semula           |

Contoh `POST /api/settings`:

```json
{
  "masjid_name": "Surau An-Najah",
  "location_code": "WLY01",
  "display_duration": 10,
  "show_solat": true
}
```

---

## Playlist & Media

| Method | Endpoint                  | Keterangan                              |
| ------ | ------------------------- | --------------------------------------- |
| GET    | `/api/playlist`           | Senarai item playlist                   |
| POST   | `/api/upload`             | Muat naik fail (multipart, field `file`). Maks 500MB |
| PUT    | `/api/playlist/:id`       | Kemaskini item (enable/disable, duration) |
| DELETE | `/api/playlist/:id`       | Padam item (fail media turut dipadam)   |
| POST   | `/api/playlist/reorder`   | Susun semula; body `{ "order": ["id1","id2"] }` |

Item playlist:

```json
{
  "id": "1776302224566",
  "name": "poster.jpg",
  "type": "image",              // image | video | youtube
  "path": "/media/images/xxx.jpg",
  "duration": 10,                // saat (imej). Video ikut panjang video
  "enabled": true
}
```

---

## Waktu Solat (JAKIM / e-solat)

| Method | Endpoint             | Keterangan                                 |
| ------ | -------------------- | ------------------------------------------ |
| POST   | `/api/solat/refresh` | Ambil waktu solat terkini dari JAKIM       |
| GET    | `/api/solat/zones`   | Senarai zon JAKIM (kod + nama)             |

- Auto-kemaskini: **cron 00:00** dan **05:00** setiap hari.
- Sumber: `e-solat.gov.my`.

---

## YouTube

| Method | Endpoint              | Keterangan                                  |
| ------ | --------------------- | ------------------------------------------- |
| POST   | `/api/youtube/add`    | Tambah video/live YouTube ke playlist       |
| GET    | `/api/youtube/stream` | Dapatkan URL stream untuk dimainkan         |
| GET    | `/api/youtube/status` | Status sokongan YouTube                     |

---

## Azan

| Method | Endpoint          | Keterangan                                      |
| ------ | ----------------- | ----------------------------------------------- |
| POST   | `/api/azan/play`  | Main audio azan (fail dalam `media/audio/`)     |

Fail azan yang dijangka (letak sendiri, tidak disertakan dalam repo):
`media/audio/azan.wav` dan `media/audio/azan_subuh.wav`.

---

## WebSocket

Sambung ke `ws://<ip-pi>:3000`. Server menyiarkan mesej:

| type              | Bila                                  |
| ----------------- | ------------------------------------- |
| `full_update`     | Semasa sambungan baru (data penuh)    |
| `settings_update` | Tetapan berubah                       |
| `playlist_update` | Playlist berubah (upload/edit/padam)  |
| `solat_update`    | Waktu solat dikemaskini               |
