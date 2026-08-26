// =============================================
//  随机电视剧挑选器 - 共享后端服务
//  存储方案（自动选择）：
//   1) 设置环境变量 DATABASE_URL（如 Supabase/Postgres）→ 数据写入数据库，重启不丢
//   2) 未设置 DATABASE_URL → 数据存本地 db.json（本地/局域网使用）
//  启动：node server.js   （或双击 start.bat）
//  前台/后台访问：http://localhost:3000
// =============================================
const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = process.env.PORT || 3000;
const HOST = '0.0.0.0'; // 监听所有网卡，局域网/其他设备也能访问
const DIR = __dirname;
const DB_FILE = path.join(DIR, 'db.json');
const DATABASE_URL = process.env.DATABASE_URL || ''; // 例如 postgres://user:pass@host:5432/db

// 默认片库（首次初始化时使用，含 8 部默认剧 + 66 部补全电影，共 74 部）
function loadFileDb() {
  try {
    return JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
  } catch (e) {
    return null; // 文件不存在或损坏
  }
}
function defaultDb() {
  const f = loadFileDb();
  if (Array.isArray(f) && f.length) return JSON.parse(JSON.stringify(f));
  return []; // 全新环境且无 db.json 时从空开始（或可自行改为内置默认）
}

// ========== 数据库（Postgres/Supabase）适配层 ==========
let pgPool = null;

async function getPool() {
  if (pgPool) return pgPool;
  if (!DATABASE_URL) return null;
  try {
    const { Pool } = require('pg');
    pgPool = new Pool({ connectionString: DATABASE_URL, ssl: { rejectUnauthorized: false }, max: 5 });
    // 建表并保证只有一行（id=1 存整份片库 JSON）
    await pgPool.query(`CREATE TABLE IF NOT EXISTS movies (id INT PRIMARY KEY, payload JSONB NOT NULL)`);
    const r = await pgPool.query(`SELECT payload FROM movies WHERE id = 1`);
    if (r.rows.length === 0) {
      const seed = defaultDb(); // 首次连接数据库：把现有数据/默认库写进去
      await pgPool.query(
        `INSERT INTO movies (id, payload) VALUES (1, $1) ON CONFLICT (id) DO NOTHING`,
        [JSON.stringify(seed)]
      );
    }
    console.log('  [存储] 已连接数据库 (DATABASE_URL)，数据持久化');
    return pgPool;
  } catch (e) {
    console.error('  [存储] 数据库连接失败，自动回退本地 db.json:', e.message);
    pgPool = null;
    return null;
  }
}

async function readDb() {
  const pool = await getPool();
  if (pool) {
    try {
      const r = await pool.query(`SELECT payload FROM movies WHERE id = 1`);
      if (r.rows.length) return r.rows[0].payload;
      return defaultDb();
    } catch (e) {
      console.error('  [存储] 数据库读取失败，回退本地:', e.message);
    }
  }
  const f = loadFileDb();
  if (Array.isArray(f)) return f;
  return [];
}

async function writeDb(arr) {
  const pool = await getPool();
  if (pool) {
    try {
      await pool.query(
        `INSERT INTO movies (id, payload) VALUES (1, $1)
         ON CONFLICT (id) DO UPDATE SET payload = EXCLUDED.payload`,
        [JSON.stringify(arr)]
      );
      return;
    } catch (e) {
      console.error('  [存储] 数据库写入失败，回退本地:', e.message);
    }
  }
  fs.writeFileSync(DB_FILE, JSON.stringify(arr, null, 2), 'utf8');
}

// ========== HTTP 服务 ==========
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js':   'text/javascript; charset=utf-8',
  '.css':  'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png':  'image/png',
  '.jpg':  'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif':  'image/gif',
  '.svg':  'image/svg+xml',
  '.webp': 'image/webp',
  '.ico':  'image/x-icon',
  '.txt':  'text/plain; charset=utf-8'
};

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://localhost');
    const p = url.pathname;

    // ---- CORS 头 ----
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    if (req.method === 'OPTIONS') { res.writeHead(204); res.end(); return; }

    // ---- 健康检查 ----
    if (p === '/healthz') { res.writeHead(200, { 'Content-Type': 'text/plain' }); res.end('ok'); return; }

    // ---- API：读取片库 ----
    if (p === '/api/movies' && req.method === 'GET') {
      const data = await readDb();
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify(data));
      return;
    }

    // ---- API：保存片库（整库覆盖）----
    if (p === '/api/movies' && req.method === 'POST') {
      let body = '';
      req.on('data', c => { body += c; if (body.length > 5 * 1024 * 1024) req.destroy(); });
      req.on('end', async () => {
        try {
          const arr = JSON.parse(body);
          if (!Array.isArray(arr)) throw new Error('not array');
          await writeDb(arr);
          res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ ok: true, count: arr.length }));
        } catch (e) {
          res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ ok: false, error: 'bad json body' }));
        }
      });
      return;
    }

    // ---- 静态文件 ----
    let filePath = p === '/' ? 'tv.html' : decodeURIComponent(p.slice(1));
    filePath = path.normalize(filePath).replace(/^(\.\.[/\\])+/, '');
    const full = path.join(DIR, filePath);
    if (!full.startsWith(DIR)) { res.writeHead(403); res.end('Forbidden'); return; }
    fs.readFile(full, (err, data) => {
      if (err) {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('404 Not Found');
        return;
      }
      const ext = path.extname(full).toLowerCase();
      res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
      res.end(data);
    });
  } catch (e) {
    res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Server Error: ' + e.message);
  }
});

server.listen(PORT, HOST, () => {
  console.log('============================================');
  console.log('  随机电视剧挑选器 · 服务已启动');
  console.log('  本机访问   : http://localhost:' + PORT);
  console.log('  存储模式   : ' + (DATABASE_URL ? '数据库(持久化)' : '本地 db.json'));
  if (!DATABASE_URL) {
    console.log('  提示: 设置环境变量 DATABASE_URL 可启用数据库持久化');
  }
  console.log('  按 Ctrl+C 停止服务');
  console.log('============================================');
});
