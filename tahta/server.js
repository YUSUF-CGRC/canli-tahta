// Canlı Tahta sunucusu — bağımlılık yok, sadece Node.
// Çalıştır:  node server.js [port]      (varsayılan port 4747)
// Tahta:     http://127.0.0.1:4747
// Claude → tahta:  POST /cmd  (content-type: application/json)  gövde: komut nesnesi veya dizisi
// Kullanıcı → Claude:  panel POST /inbox {text, source}  ·  Claude GET /inbox/wait (mesaj gelene kadar bekler)
// Diğer:     GET /health   GET /log[?clear]   GET /chat   POST /chat/clear   POST /quit
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = +(process.argv[2] || process.env.TAHTA_PORT || 4747);
const ALLOWED_HOSTS = new Set([`127.0.0.1:${PORT}`, `localhost:${PORT}`]);
const STATIC = {
  '/': ['board.html', 'text/html'], '/index.html': ['board.html', 'text/html'],
  '/panel.js': ['panel.js', 'text/javascript'], '/panel.css': ['panel.css', 'text/css'],
  '/manifest.webmanifest': ['manifest.webmanifest', 'application/manifest+json'], '/icon-512.png': ['icon-512.png', 'image/png'],
};
const NOT_IN_HISTORY = new Set(['say', 'status', 'panel', 'state', 'reload']);   // yeniden bağlanınca tekrar oynatılmaz

const clients = new Set();
let history = [];      // son "clear"dan beri gönderilen çizim komutları
let lastBg = null;     // tema ayarı clear'dan sonra da korunur
let lastStatus = null; // kullanım / saat paneli bilgisi
let logs = [];         // tahtadan gelen hata / log kayıtları
let chat = [];         // konuşma geçmişi {role:'user'|'claude', text, source, time}
let inbox = [];        // Claude'un henüz almadığı kullanıcı mesajları
let waiter = null;     // bekleyen GET /inbox/wait yanıtı (en fazla bir tane)
let notes = [];        // Claude'a bir sonraki mesajla gidecek notlar (durdurma, el kaldırma)
let settings = {};     // uygulamanın ayarları (tahta animasyonu kapalı mı vb.)
let lastDelivery = 0, listenTimer = null;

const clock = () => new Date().toTimeString().slice(0, 8);
function json(res, code, obj) {
  res.writeHead(code, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
  res.end(JSON.stringify(obj));
}
function sse(res, cmds) { res.write('data: ' + JSON.stringify(cmds) + '\n\n'); }
function broadcast(cmds) { for (const c of clients) sse(c, cmds); }
const listening = () => !!waiter || Date.now() - lastDelivery < 180000;
function announce() { broadcast([{ op: '__listener', on: listening() }]); }
// Birden fazla pencere açıksa sadece en son açılan konuşsun (çift ses olmasın).
function announcePrimary() { const all = [...clients], last = all[all.length - 1]; for (const c of all) sse(c, [{ op: '__primary', on: c === last }]); }

// ───── tahta kayıtları: her "clear" yeni bir tahta başlatır; tahtalar kayitlar/*.json olarak saklanır ─────
const KAYIT = path.join(__dirname, 'kayitlar');
let board = { id: null, title: '', created: 0, since: 0 };   // since: bu tahtanın konuşması hangi andan beri
const pad = n => String(n).padStart(2, '0');
function newBoardId() { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}_${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`; }
const hasContent = () => history.some(c => c.op !== 'bg');
function boardChat() { return chat.filter(m => (m.ts || 0) >= board.since); }
function saveBoard() {
  if (!board.id || !hasContent()) return;
  const talk = boardChat();
  const firstUser = talk.find(m => m.role === 'user');
  const data = { id: board.id, title: board.title || (firstUser ? firstUser.text.slice(0, 60) : 'Adsız tahta'), created: board.created,
    updated: Date.now(), history, chat: settings.saveChat === false ? [] : talk };
  try { fs.mkdirSync(KAYIT, { recursive: true }); fs.writeFileSync(path.join(KAYIT, board.id + '.json'), JSON.stringify(data)); }
  catch (e) { logs.push({ level: 'error', where: 'kayıt', msg: e.message, time: clock() }); }
}
let saveT = null;
function saveSoon() { clearTimeout(saveT); saveT = setTimeout(saveBoard, 1500); }
function startBoard() {
  // Bu tahtanın konuşması: onu başlatan son kullanıcı mesajından itibaren
  let since = Date.now();
  for (let i = chat.length - 1; i >= 0; i--) { if (chat[i].role === 'user') { since = chat[i].ts || since; break; } if (Date.now() - (chat[i].ts || 0) > 120000) break; }
  board = { id: newBoardId(), title: '', created: Date.now(), since };
}
function listBoards() {
  let files = [];
  try { files = fs.readdirSync(KAYIT).filter(f => f.endsWith('.json')); } catch (e) { return []; }
  const out = [];
  for (const f of files) {
    try { const d = JSON.parse(fs.readFileSync(path.join(KAYIT, f), 'utf8')); out.push({ id: d.id, title: d.title, created: d.created, updated: d.updated, messages: (d.chat || []).length }); }
    catch (e) { /* bozuk dosyayı atla */ }
  }
  return out.sort((a, b) => b.updated - a.updated).slice(0, 300);
}
function openBoard(id) {
  if (!/^[\w-]+$/.test(String(id))) return { ok: false, error: 'geçersiz kimlik' };
  let d;
  try { d = JSON.parse(fs.readFileSync(path.join(KAYIT, id + '.json'), 'utf8')); } catch (e) { return { ok: false, error: 'kayıt bulunamadı' }; }
  saveBoard();
  history = Array.isArray(d.history) ? d.history : [];
  const old = Array.isArray(d.chat) ? d.chat : [];
  const opened = { role: 'sys', text: `📂 Kayıtlı tahta açıldı: ${d.title}`, time: clock(), ts: Date.now() };
  chat = old.concat([opened]);
  board = { id: d.id, title: d.title, created: d.created, since: old.length ? (old[0].ts || 0) : Date.now() };
  broadcast([{ op: '__reset' }, ...history, { op: '__chatlog', items: chat }]);
  const tail = old.slice(-6).map(m => `${m.role === 'user' ? 'Kullanıcı' : m.role === 'claude' ? 'Sen' : '·'}: ${m.text.slice(0, 300)}`).join(' | ');
  notes.push(`Kullanıcı kayıtlı tahtayı açtı: "${d.title}" (${new Date(d.updated).toLocaleString('tr-TR')}). Tahta ekranda eski haliyle duruyor; üzerine çizmeye devam edebilirsin.` + (tail ? ` O konuşmanın sonu: ${tail}` : ''));
  return { ok: true, title: d.title };
}
function newBoard() {
  saveBoard();
  board = { id: null, title: '', created: 0, since: Date.now() };
  history = lastBg ? [lastBg] : [];
  broadcast([{ op: 'clear' }, { op: 'prep' }]);
}

function pushChat(m) {
  m.ts = Date.now(); m.time = clock(); chat.push(m);
  if (chat.length > 500) chat = chat.slice(-500);
  if (board.id) saveSoon();
}

function record(cmds) {
  for (const c of cmds) {
    if (!c || typeof c !== 'object') continue;
    if (c.op === 'say' && c.text) pushChat({ role: 'claude', text: String(c.text) });
    if (c.op === 'status') { c.time = clock().slice(0, 5); lastStatus = Object.assign({}, lastStatus || {}, c); }
    if (NOT_IN_HISTORY.has(c.op) || c.op === 'prep') continue;
    if (c.op === 'clear' && !c.at) { saveBoard(); board = { id: null, title: '', created: 0, since: Date.now() }; history = lastBg ? [lastBg] : []; continue; }
    if (c.op === 'bg') lastBg = Object.assign({}, lastBg || {}, c);
    else if (!board.id) startBoard();
    if (c.op === 'title' && c.text) board.title = String(c.text).slice(0, 80);
    history.push(c);
  }
  if (history.length > 5000) history = history.slice(-5000);
  if (board.id) saveSoon();
}

function deliver() {
  if (!waiter || !inbox.length) return;
  const w = waiter; waiter = null;
  json(w, 200, { messages: inbox, notes, settings }); inbox = []; notes = [];
  lastDelivery = Date.now();
  clearTimeout(listenTimer); listenTimer = setTimeout(announce, 181000);
}

function readBody(req, res, cb) {
  const chunks = []; let size = 0;
  req.on('data', d => {
    size += d.length;
    if (size > 8 * 1024 * 1024) { json(res, 413, { ok: false, error: 'gövde çok büyük' }); req.destroy(); }
    else chunks.push(d);
  });
  req.on('end', () => cb(Buffer.concat(chunks).toString('utf8')));
}

const server = http.createServer((req, res) => {
  // DNS rebinding / dış site koruması
  if (!ALLOWED_HOSTS.has(req.headers.host || '')) return json(res, 403, { ok: false, error: 'host izinli değil' });
  const u = new URL(req.url, 'http://127.0.0.1');

  if (req.method === 'GET' && STATIC[u.pathname]) {
    const [file, type] = STATIC[u.pathname];
    return fs.readFile(path.join(__dirname, file), (e, buf) => {
      if (e) { res.writeHead(500); return res.end(String(e)); }
      res.writeHead(200, { 'content-type': type + '; charset=utf-8', 'cache-control': 'no-store' });
      res.end(buf);
    });
  }

  if (req.method === 'GET' && u.pathname === '/events') {
    res.writeHead(200, { 'content-type': 'text/event-stream; charset=utf-8', 'cache-control': 'no-store', connection: 'keep-alive' });
    res.write('retry: 1000\n\n');
    const init = [{ op: '__reset' }, ...history, { op: '__chatlog', items: chat.slice(-200) }, { op: '__listener', on: listening() }];
    if (lastStatus) init.push(lastStatus);
    sse(res, init);
    clients.add(res);
    announcePrimary();
    res.on('close', () => { clients.delete(res); announcePrimary(); });
    return;
  }

  if (req.method === 'GET' && u.pathname === '/inbox/wait') {
    if (inbox.length) {
      const m = inbox, n = notes; inbox = []; notes = []; lastDelivery = Date.now();
      return json(res, 200, { messages: m, notes: n, settings });
    }
    const wasListening = !!waiter;
    if (waiter) json(waiter, 200, { messages: [], replaced: true });   // eski bekleyeni yenisiyle değiştir
    waiter = res; if (!wasListening) announce();
    // 25 sn'de boş dön: bekleyen taraf hemen yeniden sorar (bağlantı zaman aşımına düşmesin)
    const tm = setTimeout(() => { if (waiter === res) { waiter = null; json(res, 200, { messages: [], timeout: true }); } }, 25000);
    res.on('close', () => {
      clearTimeout(tm);
      if (waiter === res) { waiter = null; setTimeout(() => { if (!waiter) announce(); }, 1500); }
    });
    return;
  }

  if (req.method === 'GET' && u.pathname === '/health') {
    return json(res, 200, { ok: true, clients: clients.size, history: history.length, listening: !!waiter, inbox: inbox.length,
      errors: logs.filter(l => l.level === 'error').length });
  }
  if (req.method === 'GET' && u.pathname === '/chat') return json(res, 200, chat);
  if (req.method === 'GET' && u.pathname === '/state') return json(res, 200, history);   // tahtanın o anki içeriği
  if (req.method === 'GET' && u.pathname === '/boards') return json(res, 200, { current: board.id, boards: listBoards() });
  if (req.method === 'GET' && u.pathname === '/log') {
    json(res, 200, logs);
    if (u.searchParams.has('clear')) logs = [];
    return;
  }

  if (req.method === 'POST') {
    // application/json zorunlu: tarayıcıdaki yabancı siteler bunu ön-kontrolsüz gönderemez
    if (!(req.headers['content-type'] || '').includes('application/json')) {
      return json(res, 415, { ok: false, error: 'content-type: application/json başlığı gerekli' });
    }
    if (u.pathname === '/cmd') {
      return readBody(req, res, body => {
        let cmds;
        try { cmds = JSON.parse(body); } catch (e) { return json(res, 400, { ok: false, error: 'JSON hatası: ' + e.message }); }
        if (!Array.isArray(cmds)) cmds = [cmds];
        // Kayıt komutları sunucuda işlenir: {op:'board.open', id} · {op:'board.new'}
        const results = [];
        cmds = cmds.filter(c => {
          if (c && c.op === 'board.open') { results.push(openBoard(c.id)); return false; }
          if (c && c.op === 'board.new') { newBoard(); results.push({ ok: true }); return false; }
          return true;
        });
        record(cmds);
        if (cmds.length) broadcast(cmds);
        json(res, 200, { ok: true, sent: cmds.length, clients: clients.size, ...(results.length ? { boards: results } : {}) });
      });
    }
    if (u.pathname === '/inbox') {
      return readBody(req, res, body => {
        let m; try { m = JSON.parse(body); } catch (e) { return json(res, 400, { ok: false }); }
        const text = String(m.text || '').trim().slice(0, 5000);
        if (!text) return json(res, 400, { ok: false, error: 'boş mesaj' });
        const msg = { text, source: m.source === 'ses' ? 'ses' : 'yazı', time: clock() };
        pushChat(Object.assign({ role: 'user' }, msg)); inbox.push(msg);
        broadcast([{ op: '__chat', role: 'user', text, source: msg.source }]);
        const was = listening(); deliver();
        json(res, 200, { ok: true, listening: was });
      });
    }
    if (u.pathname === '/note' || u.pathname === '/settings') {
      return readBody(req, res, body => {
        let m; try { m = JSON.parse(body); } catch (e) { return json(res, 400, { ok: false }); }
        if (u.pathname === '/note' && m.text) notes.push(String(m.text).slice(0, 4000));
        if (u.pathname === '/settings' && m && typeof m === 'object') settings = m;
        json(res, 200, { ok: true });
      });
    }
    if (u.pathname === '/boards/open' || u.pathname === '/boards/new') {
      return readBody(req, res, body => {
        let m = {}; try { m = JSON.parse(body || '{}'); } catch (e) { /* boş */ }
        if (u.pathname === '/boards/new') { newBoard(); return json(res, 200, { ok: true }); }
        json(res, 200, openBoard(m.id));
      });
    }
    if (u.pathname === '/chat/clear') { chat = []; broadcast([{ op: '__chatlog', items: [] }]); return json(res, 200, { ok: true }); }
    if (u.pathname === '/log') {
      return readBody(req, res, body => {
        try { const e = JSON.parse(body); e.time = clock(); logs.push(e); } catch (_) {}
        if (logs.length > 100) logs = logs.slice(-100);
        json(res, 200, { ok: true });
      });
    }
    if (u.pathname === '/quit') {
      saveBoard();
      json(res, 200, { ok: true, msg: 'kapanıyor' });
      if (waiter) json(waiter, 200, { messages: [], closed: true });
      return setTimeout(() => process.exit(0), 100);
    }
  }
  json(res, 404, { ok: false, error: 'bilinmeyen yol' });
});

server.on('error', e => {
  if (e.code === 'EADDRINUSE') {
    console.error(`Port ${PORT} dolu — tahta muhtemelen zaten çalışıyor: http://127.0.0.1:${PORT}`);
    process.exit(1);
  }
  throw e;
});
server.listen(PORT, '127.0.0.1', () => { console.log(`Canlı Tahta hazır: http://127.0.0.1:${PORT}`); });
setInterval(() => { for (const c of clients) c.write(': ping\n\n'); }, 15000);
