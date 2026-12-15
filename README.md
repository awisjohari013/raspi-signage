# 🕌 Papan Tanda Digital — Islamic Digital Signage

Sistem papan tanda digital untuk **surau & masjid** di atas Raspberry Pi.
Papar poster, video dan siaran langsung YouTube, lengkap dengan **waktu solat
automatik dari JAKIM** dan panel admin yang boleh diakses dari jauh.

![Platform](https://img.shields.io/badge/platform-Raspberry%20Pi-c51a4a)
![Node](https://img.shields.io/badge/Node.js-20.x-339933)
![License](https://img.shields.io/badge/license-MIT-blue)

---

## 📸 Paparan

**Skrin Display (di TV):**

![Display](docs/screenshots/display.png)

**Panel Admin (urus dari telefon/komputer):**

![Admin](docs/screenshots/admin.png)

---

## ✨ Ciri-ciri

| Ciri | Keterangan |
|------|------------|
| 🎬 Media Player | Putar video MP4 dan imej (JPG/PNG/WEBP) bergilir |
| 📺 YouTube | Tambah video atau siaran langsung (contoh: Makkah Live) |
| 🌙 Waktu Solat | Auto dari JAKIM (e-solat.gov.my), kemaskini tengah malam & 5 pagi |
| 🔔 Alert Azan | Overlay + audio azan automatik bila masuk waktu solat |
| ⚙️ Admin Panel | Urus dari mana-mana peranti dalam rangkaian |
| 📡 Live Update | WebSocket — perubahan admin terus papar di skrin |
| 🔁 Autostart | Server & kiosk auto-jalan bila Pi dihidupkan |
| 🌐 Remote Access | Sokongan Tailscale / ngrok untuk akses dari internet |

---

## 🧱 Senibina

```
┌──────────────┐   WebSocket    ┌─────────────────┐
│  Admin Panel │ ◄───────────► │  Express Server │
│   /admin     │   REST API     │   (port 3000)   │
└──────────────┘                │  + JAKIM scraper│
                                │  + node-cron    │
┌──────────────┐   WebSocket    │  + WebSocket    │
│  Display     │ ◄───────────► │                 │
│  /display    │                └───────┬─────────┘
│ (Chromium    │                        │
│  kiosk)      │                   data.json + media/
└──────────────┘
```

---

## 🗂️ Struktur Projek

```
signage/
├── server/
│   ├── server.js            # Express + WebSocket + JAKIM + cron
│   └── data.example.json    # Templat data (salin ke data.json)
├── admin/index.html         # Panel pentadbiran
├── display/index.html       # Skrin paparan (kiosk)
├── media/
│   ├── images/              # Imej dimuat naik (gitignored)
│   ├── videos/              # Video dimuat naik (gitignored)
│   └── audio/               # Fail azan (letak sendiri)
├── scripts/
│   ├── setup-pi.sh          # Pemasangan automatik Pi
│   └── fix-autostart.sh     # Betulkan autostart kiosk (semua DE)
├── docs/
│   ├── API.md               # Rujukan API penuh
│   └── screenshots/
├── pm2.config.js
├── package.json
└── README.md
```

---

## 🚀 Pemasangan di Raspberry Pi

### Keperluan
- Raspberry Pi **3B+ / 4 / 5**
- Raspberry Pi OS **(Bookworm)** dengan Desktop
- Sambungan internet semasa setup
- TV/Monitor via HDMI

### Langkah

```bash
# 1. Clone projek ke Pi
git clone https://github.com/<akaun-anda>/raspi-signage.git ~/signage
cd ~/signage

# 2. Sediakan data awal
cp server/data.example.json server/data.json

# 3. Jalankan skrip setup (pasang Node, PM2, autostart)
chmod +x scripts/setup-pi.sh
./scripts/setup-pi.sh

# 4. Reboot
sudo reboot
```

Selepas reboot, Pi akan:
- Buka skrin paparan automatik dalam mod kiosk (Chromium)
- Jalankan server di latar belakang (PM2)
- Kemaskini waktu solat setiap tengah malam & 5 pagi

> Kalau kiosk tak buka automatik selepas reboot, jalankan:
> `bash ~/signage/scripts/fix-autostart.sh` (sokong LXDE, Wayfire, Labwc, systemd)

---

## 📱 Akses Admin Panel

**Dari rangkaian sama (WiFi/LAN):**
```
http://<IP-PI>:3000/admin
```
Cari IP: `hostname -I` di terminal Pi.

**Dari internet — Tailscale (disyorkan):**
```bash
curl -fsSL https://tailscale.com/install.sh | sh
sudo tailscale up
# Akses: http://<tailscale-ip>:3000/admin
```

**Atau ngrok (sementara/percuma):**
```bash
ngrok http 3000
```

---

## 📺 Mengurus Media

1. Admin Panel → **Media & Playlist**
2. Seret fail video/imej ke zon muat naik (maks 500MB)
3. Set tempoh tayangan untuk imej
4. Togol aktif/nyahaktif, seret untuk susun semula
5. Perubahan **terus papar** di skrin (tiada reboot)

**Tambah YouTube:** Media & Playlist → tampal URL YouTube (video atau live).

---

## 🌙 Waktu Solat

- Auto dari **e-solat.gov.my (JAKIM)**
- Pilih zon di Admin → **Waktu Solat**
- "Ambil Dari JAKIM" untuk kemaskini manual
- Overlay azan automatik bila masuk waktu (letak fail di `media/audio/`)

---

## ⚙️ Tetapan

| Tetapan | Keterangan |
|---------|------------|
| Nama Surau/Masjid | Papar di atas skrin |
| Tempoh Imej | Saat setiap imej (lalai: 10s) |
| Papar Waktu Solat | Tunjuk/sembunyi bar waktu solat |
| Zon JAKIM | Pilih mengikut lokasi |

---

## 🛠️ Penyelesaian Masalah

| Masalah | Penyelesaian |
|---------|--------------|
| Server tak jalan | `pm2 logs signage` → `pm2 restart signage` |
| Kiosk tak buka | `bash ~/signage/scripts/fix-autostart.sh` |
| Skrin blank | Playlist kosong — tambah media di admin |
| Waktu solat tak kemaskini | Semak internet; klik "Ambil Dari JAKIM" |
| Reset status PM2 | `pm2 resurrect` atau `pm2 start pm2.config.js` |

Semak status: `pm2 status` · Log: `pm2 logs signage`

---

## 📖 Dokumentasi Lanjut

- [API Reference](docs/API.md) — endpoint REST & WebSocket
- [Changelog](CHANGELOG.md) — sejarah versi

---

## 📄 Lesen

[MIT](LICENSE) — bebas digunakan untuk surau, masjid & komuniti.
