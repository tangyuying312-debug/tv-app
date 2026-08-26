// =============================================
//  随机电视剧挑选器 - 共享后端服务
//  纯 Node 内置模块，无需安装任何依赖
//  启动：node server.js   （或双击 start.bat）
//  前台/后台访问：http://localhost:3000
//  局域网其他设备：http://<本机IP>:3000
//  数据统一存储在服务器上的 db.json，所有端共享
// =============================================
const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = process.env.PORT || 3000;
const HOST = '0.0.0.0'; // 监听所有网卡，局域网/其他设备也能访问
const DIR = __dirname;
const DB_FILE = path.join(DIR, 'db.json');

// 默认片库（db.json 不存在时自动创建，与页面内置默认一致）
const defaultDb = [
  {name:"漫长的季节",year:2023,area:"国产",tags:["悬疑","家庭"],desc:"东北小城跨越多年的谜案故事。",poster:""},
  {name:"请回答1988",year:2015,area:"韩剧",tags:["爱情","家庭","喜剧"],desc:"双门洞五个家庭温暖的青春回忆。",poster:""},
  {name:"绝命毒师",year:2008,area:"美剧",tags:["犯罪","剧情"],desc:"普通化学老师走向毒枭的蜕变。",poster:""},
  {name:"非自然死亡",year:2018,area:"日剧",tags:["悬疑","医疗"],desc:"法医解剖揭开非正常死亡背后真相。",poster:""},
  {name:"狂飙",year:2023,area:"国产",tags:["犯罪","扫黑"],desc:"扫黑背景下二十年正邪较量。",poster:""},
  {name:"老友记",year:1994,area:"美剧",tags:["喜剧","爱情"],desc:"六个好友在纽约的生活日常。",poster:""},
  {name:"隐秘的角落",year:2020,area:"国产",tags:["悬疑","犯罪"],desc:"少年宫拍摄无意拍到一桩谋杀。",poster:""},
  {name:"黑暗荣耀",year:2022,area:"韩剧",tags:["复仇","剧情"],desc:"遭受校园暴力的女主多年后展开复仇。",poster:""}
];

function readDb() {
  try {
    return JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
  } catch (e) {
    // 文件不存在或损坏时，重建默认库
    fs.writeFileSync(DB_FILE, JSON.stringify(defaultDb, null, 2), 'utf8');
    return JSON.parse(JSON.stringify(defaultDb));
  }
}

function writeDb(arr) {
  fs.writeFileSync(DB_FILE, JSON.stringify(arr, null, 2), 'utf8');
}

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

const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost');
  const p = url.pathname;

  // ---- CORS 头（前后端分离/跨端口调试时用）----
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') { res.writeHead(204); res.end(); return; }

  // ---- 健康检查（云平台保活/探活用）----
  if (p === '/healthz') { res.writeHead(200, { 'Content-Type': 'text/plain' }); res.end('ok'); return; }

  // ---- API：读取片库 ----
  if (p === '/api/movies' && req.method === 'GET') {
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify(readDb()));
    return;
  }

  // ---- API：保存片库（整库覆盖，最简单可靠）----
  if (p === '/api/movies' && req.method === 'POST') {
    let body = '';
    req.on('data', c => { body += c; if (body.length > 5 * 1024 * 1024) req.destroy(); });
    req.on('end', () => {
      try {
        const arr = JSON.parse(body);
        if (!Array.isArray(arr)) throw new Error('not array');
        writeDb(arr);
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
});

server.listen(PORT, HOST, () => {
  console.log('============================================');
  console.log('  随机电视剧挑选器 · 服务已启动');
  console.log('  本机访问   : http://localhost:' + PORT);
  console.log('  局域网访问 : http://<本机IP>:' + PORT);
  console.log('  数据文件   : ' + DB_FILE);
  console.log('  按 Ctrl+C 停止服务');
  console.log('============================================');
});
