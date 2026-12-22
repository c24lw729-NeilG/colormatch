// Optional zero-dependency Node.js server (same API as server.ps1) for cloud/Linux deployment
const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');

const PORT = Number(process.env.PORT || 3080);
const PUBLIC_DIR = path.join(__dirname, 'public');
const DATA_DIR = path.join(__dirname, 'data');
const DB_PATH = path.join(DATA_DIR, 'db.json');

if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
};

function defaultDb() {
  return {
    settings: { shareBaseUrl: '', studioName: 'ColorMatch Studio 調色挑戰' },
    challenges: [],
    attempts: [],
  };
}

function readDb() {
  if (!fs.existsSync(DB_PATH)) {
    const db = defaultDb();
    writeDb(db);
    return db;
  }
  try {
    const parsed = JSON.parse(fs.readFileSync(DB_PATH, 'utf8'));
    return {
      settings: { ...defaultDb().settings, ...(parsed.settings || {}) },
      challenges: Array.isArray(parsed.challenges) ? parsed.challenges : [],
      attempts: Array.isArray(parsed.attempts) ? parsed.attempts : [],
    };
  } catch {
    return defaultDb();
  }
}

function writeDb(db) {
  const tmp = DB_PATH + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(db, null, 2), 'utf8');
  fs.renameSync(tmp, DB_PATH);
}

function getLanIps() {
  const nets = os.networkInterfaces();
  const ips = [];
  for (const list of Object.values(nets)) {
    for (const net of list || []) {
      if (net.family === 'IPv4' && !net.internal && !net.address.startsWith('169.254.')) {
        ips.push(net.address);
      }
    }
  }
  return ips;
}

function shortId() {
  const chars = 'abcdefghjkmnpqrstuvwxyz23456789';
  let out = '';
  for (let i = 0; i < 6; i++) out += chars[Math.floor(Math.random() * chars.length)];
  return out;
}

function normalizeHex(hex) {
  if (!hex || typeof hex !== 'string') return null;
  let h = hex.trim().toUpperCase();
  if (!h.startsWith('#')) h = '#' + h;
  if (/^#[0-9A-F]{3}$/.test(h)) return '#' + h[1] + h[1] + h[2] + h[2] + h[3] + h[3];
  return /^#[0-9A-F]{6}$/.test(h) ? h : null;
}

function enrich(ch, attempts) {
  const list = attempts.filter((a) => a.challengeId === ch.id);
  const scores = list.map((a) => Number(a.accuracy) || 0);
  return {
    ...ch,
    attemptCount: list.length,
    bestScore: scores.length ? Math.round(Math.max(...scores) * 10) / 10 : 0,
    avgScore: scores.length ? Math.round((scores.reduce((a, b) => a + b, 0) / scores.length) * 10) / 10 : 0,
  };
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > 2e6) req.destroy();
    });
    req.on('end', () => {
      if (!raw.trim()) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch (e) {
        reject(e);
      }
    });
    req.on('error', reject);
  });
}

function sendJson(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
  });
  res.end(body);
}

const server = http.createServer(async (req, res) => {
  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
    });
    return res.end();
  }

  const urlObj = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const pathname = urlObj.pathname;
  const method = req.method.toUpperCase();

  try {
    if (pathname === '/api/info' && method === 'GET') {
      const db = readDb();
      return sendJson(res, 200, { ok: true, port: PORT, lanBound: true, lanIps: getLanIps(), settings: db.settings });
    }

    if (pathname === '/api/settings' && method === 'PUT') {
      const body = await readBody(req);
      const db = readDb();
      if (typeof body.shareBaseUrl === 'string') db.settings.shareBaseUrl = body.shareBaseUrl.trim().replace(/\/+$/, '');
      if (typeof body.studioName === 'string' && body.studioName.trim()) db.settings.studioName = body.studioName.trim();
      writeDb(db);
      return sendJson(res, 200, { ok: true, settings: db.settings });
    }

    if (pathname === '/api/challenges' && method === 'GET') {
      const db = readDb();
      const onlyActive = urlObj.searchParams.get('active') === '1';
      const list = db.challenges.filter((c) => !onlyActive || c.active).map((c) => enrich(c, db.attempts));
      return sendJson(res, 200, { ok: true, challenges: list });
    }

    if (pathname === '/api/challenges' && method === 'POST') {
      const body = await readBody(req);
      const hex = normalizeHex(body.hex);
      if (!hex) return sendJson(res, 400, { ok: false, error: '請輸入正確的 6 碼 HEX 色號（例如 #889BC9）' });
      const db = readDb();
      let id = shortId();
      while (db.challenges.some((c) => c.id === id)) id = shortId();
      const now = new Date().toISOString();
      const item = {
        id,
        hex,
        name: (body.name || '').trim() || `挑戰色 ${hex}`,
        description: (body.description || '').trim(),
        showHexToPlayer: Boolean(body.showHexToPlayer),
        palettePreset: (body.palettePreset || 'standard').trim(),
        customPalette: Array.isArray(body.customPalette) ? body.customPalette.map(normalizeHex).filter(Boolean) : [],
        maxUnits: Math.min(20, Math.max(4, Number(body.maxUnits) || 10)),
        active: body.active !== undefined ? Boolean(body.active) : true,
        createdAt: now,
        updatedAt: now,
      };
      db.challenges.unshift(item);
      writeDb(db);
      return sendJson(res, 201, { ok: true, challenge: enrich(item, db.attempts) });
    }

    const attMatch = pathname.match(/^\/api\/challenges\/([a-zA-Z0-9_-]+)\/attempts$/);
    if (attMatch) {
      const cid = attMatch[1];
      const db = readDb();
      if (!db.challenges.some((c) => c.id === cid)) return sendJson(res, 404, { ok: false, error: '找不到此挑戰色票' });
      if (method === 'GET') {
        const list = db.attempts
          .filter((a) => a.challengeId === cid)
          .sort((a, b) => b.accuracy - a.accuracy || (b.createdAt > a.createdAt ? 1 : -1));
        return sendJson(res, 200, { ok: true, attempts: list });
      }
      if (method === 'POST') {
        const body = await readBody(req);
        const mixedHex = normalizeHex(body.mixedHex);
        if (!mixedHex) return sendJson(res, 400, { ok: false, error: '無效的調色色號' });
        const att = {
          id: shortId(),
          challengeId: cid,
          playerName: ((body.playerName || '').trim() || '匿名調色師').slice(0, 24),
          mixedHex,
          accuracy: Math.round(Math.max(0, Math.min(100, Number(body.accuracy) || 0)) * 10) / 10,
          deltaE: Math.round((Number(body.deltaE) || 0) * 100) / 100,
          recipe: Array.isArray(body.recipe) ? body.recipe : [],
          createdAt: new Date().toISOString(),
        };
        db.attempts.unshift(att);
        writeDb(db);
        const leaderboard = db.attempts
          .filter((a) => a.challengeId === cid)
          .sort((a, b) => b.accuracy - a.accuracy)
          .slice(0, 15);
        return sendJson(res, 201, { ok: true, attempt: att, leaderboard });
      }
    }

    const chMatch = pathname.match(/^\/api\/challenges\/([a-zA-Z0-9_-]+)$/);
    if (chMatch) {
      const cid = chMatch[1];
      const db = readDb();
      const idx = db.challenges.findIndex((c) => c.id === cid);
      if (idx < 0) return sendJson(res, 404, { ok: false, error: '找不到此挑戰色票' });
      if (method === 'GET') {
        const leaderboard = db.attempts
          .filter((a) => a.challengeId === cid)
          .sort((a, b) => b.accuracy - a.accuracy)
          .slice(0, 20);
        return sendJson(res, 200, { ok: true, challenge: enrich(db.challenges[idx], db.attempts), leaderboard });
      }
      if (method === 'PUT') {
        const body = await readBody(req);
        const cur = db.challenges[idx];
        const hex = body.hex !== undefined ? normalizeHex(body.hex) : cur.hex;
        if (!hex) return sendJson(res, 400, { ok: false, error: '請輸入正確的 6 碼 HEX 色號' });
        const updated = {
          ...cur,
          hex,
          name: body.name !== undefined && String(body.name).trim() ? String(body.name).trim() : cur.name,
          description: body.description !== undefined ? String(body.description).trim() : cur.description,
          showHexToPlayer: body.showHexToPlayer !== undefined ? Boolean(body.showHexToPlayer) : cur.showHexToPlayer,
          palettePreset: body.palettePreset !== undefined ? String(body.palettePreset).trim() : cur.palettePreset,
          customPalette: Array.isArray(body.customPalette) ? body.customPalette.map(normalizeHex).filter(Boolean) : cur.customPalette,
          maxUnits: body.maxUnits !== undefined ? Math.min(20, Math.max(4, Number(body.maxUnits) || 10)) : cur.maxUnits,
          active: body.active !== undefined ? Boolean(body.active) : cur.active,
          updatedAt: new Date().toISOString(),
        };
        db.challenges[idx] = updated;
        writeDb(db);
        return sendJson(res, 200, { ok: true, challenge: enrich(updated, db.attempts) });
      }
      if (method === 'DELETE') {
        db.challenges.splice(idx, 1);
        db.attempts = db.attempts.filter((a) => a.challengeId !== cid);
        writeDb(db);
        return sendJson(res, 200, { ok: true });
      }
    }

    let rel = pathname.replace(/^\/+/, '');
    if (!rel || rel === 'play' || rel === 'play/') rel = 'index.html';
    else if (rel === 'admin' || rel === 'admin/') rel = 'admin.html';
    const full = path.join(PUBLIC_DIR, path.normalize(rel).replace(/^(\.\.[/\\])+/, ''));
    if (!full.startsWith(PUBLIC_DIR) || !fs.existsSync(full) || fs.statSync(full).isDirectory()) {
      res.writeHead(404);
      return res.end('Not Found');
    }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(full)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    fs.createReadStream(full).pipe(res);
  } catch (err) {
    sendJson(res, 500, { ok: false, error: err.message });
  }
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`ColorMatch Studio listening on http://localhost:${PORT}`);
});
