const express = require('express');
const multer = require('multer');
const cors = require('cors');
const fs = require('fs');
const path = require('path');
const axios = require('axios');
const cheerio = require('cheerio');
const cron = require('node-cron');
const WebSocket = require('ws');
const http = require('http');
let sharp;
try { sharp = require('sharp'); } catch(e) { sharp = null; console.log('sharp not installed, skipping compression'); }

const app = express();
const server = http.createServer(app);
const wss = new WebSocket.Server({ server });

app.use(cors());
app.use(express.json());
app.use('/media/audio', express.static(path.join(__dirname, '../media/audio')));
app.use('/media', express.static(path.join(__dirname, '../media')));
app.use('/admin', express.static(path.join(__dirname, '../admin')));
app.use('/display', express.static(path.join(__dirname, '../display')));

// ─── Data store (JSON file-based, no DB needed) ──────────────────────────────
const DATA_FILE = path.join(__dirname, 'data.json');
const MEDIA_DIR = path.join(__dirname, '../media');

function loadData() {
  if (!fs.existsSync(DATA_FILE)) {
    const defaults = {
      playlist: [],
      settings: {
        location_code: 'WLY01',
        location_name: 'Kuala Lumpur',
        display_duration: 10,
        masjid_name: 'Surau An-Najah',
        show_solat: true
      },
      waktu_solat: {},
      last_solat_update: null
    };
    fs.writeFileSync(DATA_FILE, JSON.stringify(defaults, null, 2));
    return defaults;
  }
  return JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
}

function saveData(data) {
  fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2));
}

// ─── WebSocket broadcast ──────────────────────────────────────────────────────
function broadcast(msg) {
  wss.clients.forEach(client => {
    if (client.readyState === WebSocket.OPEN) {
      client.send(JSON.stringify(msg));
    }
  });
}

wss.on('connection', (ws) => {
  console.log('Display client connected');
  const data = loadData();
  ws.send(JSON.stringify({ type: 'full_update', data }));
});

// ─── Multer for file uploads ──────────────────────────────────────────────────
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const type = file.mimetype.startsWith('video') ? 'videos' : 'images';
    const dir = path.join(MEDIA_DIR, type);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    cb(null, dir);
  },
  filename: (req, file, cb) => {
    const safe = Date.now() + '_' + file.originalname.replace(/[^a-zA-Z0-9._-]/g, '_');
    cb(null, safe);
  }
});
const upload = multer({ storage, limits: { fileSize: 500 * 1024 * 1024 } });

// ─── JAKIM Waktu Solat Scraper ────────────────────────────────────────────────
async function scrapeSolat(locationCode) {
  try {
    const url = `https://www.e-solat.gov.my/index.php?r=esolatApi/takwimsolat&period=today&zone=${locationCode}`;
    const res = await axios.get(url, { timeout: 10000 });
    const d = res.data;

    if (d && d.prayerTime && d.prayerTime.length > 0) {
      const pt = d.prayerTime[0];
      return {
        date: pt.date,
        imsak: pt.imsak,
        subuh: pt.fajr,
        syuruk: pt.syuruk,
        zohor: pt.dhuhr,
        asar: pt.asr,
        maghrib: pt.maghrib,
        isyak: pt.isha,
        source: 'jakim_api'
      };
    }
  } catch (e) {
    console.log('JAKIM API failed, trying HTML scrape...', e.message);
  }

  // Fallback: scrape HTML page
  try {
    const url = `https://www.e-solat.gov.my/index.php?r=esolatApi/takwimsolat&period=today&zone=${locationCode}`;
    const res = await axios.get(`https://www.e-solat.gov.my/`, { timeout: 10000 });
    const $ = cheerio.load(res.data);
    // Parse from HTML table if API fails
    const times = {};
    $('table tr').each((i, row) => {
      const cells = $(row).find('td');
      if (cells.length >= 2) {
        const label = $(cells[0]).text().trim().toLowerCase();
        const time = $(cells[1]).text().trim();
        if (label.includes('subuh') || label.includes('fajr')) times.subuh = time;
        if (label.includes('zohor') || label.includes('dhuhr')) times.zohor = time;
        if (label.includes('asar')) times.asar = time;
        if (label.includes('maghrib')) times.maghrib = time;
        if (label.includes('isyak') || label.includes('isha')) times.isyak = time;
        if (label.includes('syuruk')) times.syuruk = time;
        if (label.includes('imsak')) times.imsak = time;
      }
    });
    return { ...times, source: 'html_scrape', date: new Date().toISOString().slice(0, 10) };
  } catch (e2) {
    console.log('HTML scrape also failed:', e2.message);
    return null;
  }
}

async function updateSolat() {
  const data = loadData();
  const code = data.settings.location_code || 'WLY01';
  console.log(`Fetching waktu solat for zone: ${code}`);
  const solat = await scrapeSolat(code);
  if (solat) {
    data.waktu_solat = solat;
    data.last_solat_update = new Date().toISOString();
    saveData(data);
    broadcast({ type: 'solat_update', waktu_solat: solat });
    console.log('Waktu solat updated:', solat);
  }
}

// Update solat at midnight and every morning
cron.schedule('0 0 * * *', updateSolat);  // midnight
cron.schedule('0 5 * * *', updateSolat);  // 5am safety refresh

// ─── API Routes ───────────────────────────────────────────────────────────────

// Get all data for display
app.get('/api/display', (req, res) => {
  res.json(loadData());
});

// Get settings
app.get('/api/settings', (req, res) => {
  res.json(loadData().settings);
});

// Update settings
app.post('/api/settings', (req, res) => {
  const data = loadData();
  data.settings = { ...data.settings, ...req.body };
  saveData(data);
  broadcast({ type: 'settings_update', settings: data.settings });
  // Re-fetch solat if location changed
  if (req.body.location_code) updateSolat();
  res.json({ success: true, settings: data.settings });
});

// Get playlist
app.get('/api/playlist', (req, res) => {
  res.json(loadData().playlist);
});

// Upload media
app.post('/api/upload', upload.single('file'), async (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'No file' });
  const data = loadData();
  const type = req.file.mimetype.startsWith('video') ? 'video' : 'image';

  let finalFilename = req.file.filename;
  let finalSize = req.file.size;

  // Compress images using sharp if available
  if (type === 'image' && sharp) {
    try {
      const inputPath = req.file.path;
      const outputFilename = req.file.filename.replace(/\.[^.]+$/, '') + '_compressed.jpg';
      const outputPath = path.join(path.dirname(inputPath), outputFilename);
      await sharp(inputPath)
        .resize(1920, 1080, { fit: 'inside', withoutEnlargement: true })
        .jpeg({ quality: 82, progressive: true })
        .toFile(outputPath);
      const stat = fs.statSync(outputPath);
      finalSize = stat.size;
      fs.unlinkSync(inputPath); // remove original
      finalFilename = outputFilename;
      console.log(`Compressed: ${req.file.originalname} → ${Math.round(finalSize/1024)}KB`);
    } catch(e) {
      console.log('Compression failed, using original:', e.message);
    }
  }

  const item = {
    id: Date.now().toString(),
    name: req.file.originalname,
    type,
    path: `/media/${type === 'video' ? 'videos' : 'images'}/${finalFilename}`,
    size: finalSize,
    duration: req.body.duration ? parseInt(req.body.duration) : (type === 'video' ? 0 : 10),
    uploaded: new Date().toISOString(),
    enabled: true
  };
  data.playlist.push(item);
  saveData(data);
  broadcast({ type: 'playlist_update', playlist: data.playlist });
  res.json({ success: true, item });
});

// Update playlist item
app.put('/api/playlist/:id', (req, res) => {
  const data = loadData();
  const idx = data.playlist.findIndex(i => i.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'Not found' });
  data.playlist[idx] = { ...data.playlist[idx], ...req.body };
  saveData(data);
  broadcast({ type: 'playlist_update', playlist: data.playlist });
  res.json({ success: true });
});

// Delete media
app.delete('/api/playlist/:id', (req, res) => {
  const data = loadData();
  const idx = data.playlist.findIndex(i => i.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'Not found' });
  const item = data.playlist[idx];
  // Delete file
  const filePath = path.join(__dirname, '..', item.path);
  if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
  data.playlist.splice(idx, 1);
  saveData(data);
  broadcast({ type: 'playlist_update', playlist: data.playlist });
  res.json({ success: true });
});

// Reorder playlist
app.post('/api/playlist/reorder', (req, res) => {
  const data = loadData();
  const { order } = req.body; // array of ids
  data.playlist = order.map(id => data.playlist.find(i => i.id === id)).filter(Boolean);
  saveData(data);
  broadcast({ type: 'playlist_update', playlist: data.playlist });
  res.json({ success: true });
});

// Manual solat refresh
app.post('/api/solat/refresh', async (req, res) => {
  await updateSolat();
  const data = loadData();
  res.json({ success: true, waktu_solat: data.waktu_solat });
});

// Get solat zones list
app.get('/api/solat/zones', (req, res) => {
  res.json(JAKIM_ZONES);
});

// Force display refresh
app.post('/api/display/refresh', (req, res) => {
  broadcast({ type: 'force_refresh' });
  res.json({ success: true });
});

// ─── JAKIM Zone list ──────────────────────────────────────────────────────────
const JAKIM_ZONES = [
  { code: 'WLY01', name: 'Kuala Lumpur & Putrajaya' },
  { code: 'WLY02', name: 'Labuan' },
  { code: 'JHR01', name: 'Johor - Mersing' },
  { code: 'JHR02', name: 'Johor - Kota Tinggi, Johor Bahru, Kluang, Pontian' },
  { code: 'JHR03', name: 'Johor - Batu Pahat, Muar, Segamat, Gemas, Johor' },
  { code: 'JHR04', name: 'Johor - Kluang (sebahagian), Ledang' },
  { code: 'KDH01', name: 'Kedah - Kota Setar, Kubang Pasu, Pokok Sena' },
  { code: 'KDH02', name: 'Kedah - Kuala Muda, Yan, Sik' },
  { code: 'KDH03', name: 'Kedah - Padang Terap, Sik' },
  { code: 'KDH04', name: 'Kedah - Baling' },
  { code: 'KDH05', name: 'Kedah - Bandar Baharu, Kulim' },
  { code: 'KDH06', name: 'Kedah - Langkawi' },
  { code: 'KDH07', name: 'Kedah - Puncak Gunung Jerai' },
  { code: 'KTN01', name: 'Kelantan - Bachok, Kota Bharu, Machang, Pasir Mas' },
  { code: 'KTN03', name: 'Kelantan - Gua Musang, Kuala Krai, Jeli' },
  { code: 'MLK01', name: 'Melaka - Seluruh Melaka' },
  { code: 'NGS01', name: 'Negeri Sembilan - Jempol, Tampin' },
  { code: 'NGS02', name: 'Negeri Sembilan - Port Dickson, Seremban, Rembau' },
  { code: 'PHG01', name: 'Pahang - Pulau Tioman' },
  { code: 'PHG02', name: 'Pahang - Kuantan, Pekan, Rompin, Muadzam Shah' },
  { code: 'PHG03', name: 'Pahang - Jerantut, Temerloh, Maran, Bera, Chenor' },
  { code: 'PHG04', name: 'Pahang - Bentong, Lipis, Raub' },
  { code: 'PHG05', name: 'Pahang - Genting Highlands, Cameron Highlands' },
  { code: 'PNG01', name: 'Pulau Pinang - Seluruh Pulau Pinang' },
  { code: 'PRK01', name: 'Perak - Tapah, Slim River, Tanjung Malim' },
  { code: 'PRK02', name: 'Perak - Kuala Kangsar, Sungai Siput, Ipoh' },
  { code: 'PRK03', name: 'Perak - Teluk Intan, Bagan Datuk, Seri Iskandar' },
  { code: 'PRK04', name: 'Perak - Pangkor' },
  { code: 'PRK05', name: 'Perak - Lenggong, Pengkalan Hulu, Grik' },
  { code: 'PRK06', name: 'Perak - Temengor, Belum' },
  { code: 'PRK07', name: 'Perak - Manjung, Lumut, Sitiawan' },
  { code: 'PRK08', name: 'Perak - Hilir Perak' },
  { code: 'PLS01', name: 'Perlis - Seluruh Perlis' },
  { code: 'SBH01', name: 'Sabah - Bahagian Sandakan' },
  { code: 'SBH02', name: 'Sabah - Bahagian Kudat' },
  { code: 'SBH03', name: 'Sabah - Bahagian Pantai Barat' },
  { code: 'SBH04', name: 'Sabah - Bahagian Tawau' },
  { code: 'SBH05', name: 'Sabah - Bahagian Lahad Datu' },
  { code: 'SGR01', name: 'Selangor - Gombak, Hulu Langat, Petaling, Sepang' },
  { code: 'SGR02', name: 'Selangor - Kuala Selangor, Sabak Bernam' },
  { code: 'SGR03', name: 'Selangor - Klang, Kuala Langat' },
  { code: 'SWK01', name: 'Sarawak - Bahagian Kuching, Samarahan, Serian' },
  { code: 'SWK02', name: 'Sarawak - Bahagian Sri Aman' },
  { code: 'SWK03', name: 'Sarawak - Bahagian Sibu' },
  { code: 'SWK04', name: 'Sarawak - Bahagian Miri, Limbang' },
  { code: 'SWK05', name: 'Sarawak - Bahagian Kapit' },
  { code: 'TRG01', name: 'Terengganu - Kuala Terengganu, Marang, Kuala Nerus' },
  { code: 'TRG02', name: 'Terengganu - Besut' },
  { code: 'TRG03', name: 'Terengganu - Dungun, Kemaman' },
  { code: 'TRG04', name: 'Terengganu - Hulu Terengganu' }
];

// ─── Start server ─────────────────────────────────────────────────────────────
const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log(`\n🕌 Signage Server running on port ${PORT}`);
  console.log(`   Admin:   http://localhost:${PORT}/admin`);
  console.log(`   Display: http://localhost:${PORT}/display\n`);
  // Initial solat fetch
  updateSolat();
});

// ─── YouTube Routes ───────────────────────────────────────────────────────────
const { execSync, exec } = require('child_process');

// Check yt-dlp available
function ytdlpAvailable() {
  try { execSync('which yt-dlp'); return true; } catch(e) { return false; }
}

// Get YouTube stream URL
async function getYoutubeStreamUrl(youtubeUrl) {
  return new Promise((resolve, reject) => {
    // Get 720p or best available stream URL
    const cmd = `yt-dlp -f "bestvideo[height<=720][ext=mp4]+bestaudio[ext=m4a]/best[height<=720][ext=mp4]/best[height<=720]" --get-url "${youtubeUrl}" 2>/dev/null | head -1`;
    exec(cmd, { timeout: 30000 }, (err, stdout) => {
      if (err || !stdout.trim()) {
        // Fallback: just get best url
        exec(`yt-dlp --get-url "${youtubeUrl}" 2>/dev/null | head -1`, { timeout: 30000 }, (err2, stdout2) => {
          if (err2 || !stdout2.trim()) return reject(new Error('Cannot get stream URL'));
          resolve(stdout2.trim());
        });
      } else {
        resolve(stdout.trim());
      }
    });
  });
}

// Get YouTube video info
async function getYoutubeInfo(youtubeUrl) {
  return new Promise((resolve, reject) => {
    exec(`yt-dlp --dump-json "${youtubeUrl}" 2>/dev/null`, { timeout: 30000 }, (err, stdout) => {
      if (err || !stdout.trim()) return reject(new Error('Cannot get video info'));
      try {
        const info = JSON.parse(stdout.trim());
        resolve({ title: info.title, duration: info.duration, thumbnail: info.thumbnail });
      } catch(e) { reject(e); }
    });
  });
}

// Add YouTube to playlist
app.post('/api/youtube/add', async (req, res) => {
  const { url, duration } = req.body;
  if (!url) return res.status(400).json({ error: 'URL diperlukan' });

  if (!ytdlpAvailable()) {
    return res.status(500).json({ error: 'yt-dlp tidak dipasang. Jalankan: sudo curl -L https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp-linux-armv7l -o /usr/local/bin/yt-dlp && sudo chmod +x /usr/local/bin/yt-dlp' });
  }

  try {
    res.json({ success: true, status: 'processing' });
  } catch(e) {}

  // Process in background
  try {
    const info = await getYoutubeInfo(url).catch(() => ({ title: 'YouTube Video', duration: duration || 60 }));
    const data = loadData();
    const item = {
      id: Date.now().toString(),
      name: info.title || 'YouTube Video',
      type: 'youtube',
      youtube_url: url,
      thumbnail: info.thumbnail || '',
      duration: duration || Math.min(info.duration || 60, 300),
      uploaded: new Date().toISOString(),
      enabled: true
    };
    data.playlist.push(item);
    saveData(data);
    broadcast({ type: 'playlist_update', playlist: data.playlist });
    console.log('YouTube added:', item.name);
  } catch(e) {
    console.log('YouTube add error:', e.message);
    broadcast({ type: 'toast', message: 'Gagal tambah YouTube: ' + e.message });
  }
});

// Get stream URL for display (called by display page)
app.get('/api/youtube/stream', async (req, res) => {
  const { url } = req.query;
  if (!url) return res.status(400).json({ error: 'URL diperlukan' });
  try {
    const streamUrl = await getYoutubeStreamUrl(url);
    res.json({ success: true, streamUrl });
  } catch(e) {
    res.status(500).json({ error: e.message });
  }
});

// Check yt-dlp status
app.get('/api/youtube/status', (req, res) => {
  res.json({ available: ytdlpAvailable() });
});

// ─── Azan player (server-side) ────────────────────────────────────────────────
const { execSync: execS } = require('child_process');
let azanProcess = null;

app.post('/api/azan/play', (req, res) => {
  const { waktu } = req.body;
  const data = loadData();
  const settings = data.settings || {};

  // Check azan enabled
  if (settings.azan_enabled === false) {
    console.log('Azan disabled');
    return res.json({ success: false, reason: 'disabled' });
  }

  const useSubuh = settings.azan_subuh_different !== false;
  const file = (waktu === 'subuh' && useSubuh)
    ? '/home/dev/signage/media/audio/azan_subuh.wav'
    : '/home/dev/signage/media/audio/azan.wav';

  if (azanProcess) { try { azanProcess.kill(); } catch(e) {} }

  azanProcess = exec(`aplay "${file}"`, (err) => {
    if (err) console.log('Azan play error:', err.message);
    azanProcess = null;
  });

  console.log('Playing azan:', waktu, file);
  res.json({ success: true });
});
