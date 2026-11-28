// Tahta bağlayıcısı — Claude masaüstü uygulamasının Chat kısmı için küçük bir MCP sunucusu (bağımlılık yok).
// Claude bunu kendisi başlatır (stdio). Canli-tahta'yı açar ve çizim koyar. Ses yok: konuşmayı Claude'un sesli modu yapar.
// Uzun çizimler beklemesin diye: tahta_ciz_iste kısa bir tarifi alır, hemen döner; çizimi arka planda
// bu bilgisayardaki Claude Code (hafif model, araçsız) hazırlar ve tahtaya kendisi koyar.
'use strict';
const http = require('http');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn, spawnSync } = require('child_process');

const BASE = { host: '127.0.0.1', port: 4747 };
const TAHTA_SERVER = path.join(__dirname, '..', 'tahta', 'server.js');
const DRAW_MODEL = process.env.TAHTA_CIZIM_MODELI || 'sonnet';
const DRAW_TIMEOUT = 150000;

// ── tahta sunucusuyla konuşma ──
function request(method, p, body) {
  return new Promise((resolve, reject) => {
    const data = body == null ? null : Buffer.from(JSON.stringify(body), 'utf8');
    const req = http.request({ ...BASE, method, path: p, timeout: 4000,
      headers: data ? { 'content-type': 'application/json', 'content-length': data.length } : {} }, res => {
      const chunks = []; res.on('data', c => chunks.push(c));
      res.on('end', () => { try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8'))); } catch (e) { resolve({}); } });
    });
    req.on('error', reject); req.on('timeout', () => req.destroy(new Error('zaman aşımı')));
    if (data) req.write(data); req.end();
  });
}
const sleep = ms => new Promise(r => setTimeout(r, ms));
const health = () => request('GET', '/health').catch(() => null);
const send = cmds => request('POST', '/cmd', cmds).catch(e => ({ ok: false, error: e.message }));

function ps(cmd) {
  const r = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', cmd], { encoding: 'utf8', windowsHide: true, timeout: 8000 });
  return (r.stdout || '').trim();
}
// Ekranın sağ yarısı: tahta konuşurken yanda dursun.
let area = null;
function rightHalf() {
  if (!area) {
    const s = ps('Add-Type -AssemblyName System.Windows.Forms; $a = [System.Windows.Forms.Screen]::PrimaryScreen.WorkingArea; "$($a.X) $($a.Y) $($a.Width) $($a.Height)"');
    const n = s.split(/\s+/).map(Number);
    area = n.length === 4 && n.every(Number.isFinite) && n[2] > 0 ? n : [0, 0, 1920, 1040];
  }
  const [x, y, w, h] = area, half = Math.round(w / 2);
  return { x: x + w - half, y, w: half, h };
}
// Pencere başlığı "Canlı Tahta" olanı öne getir (Türkçe harf için kod noktası kullanılıyor).
const focusBoard = () => ps("$w = New-Object -ComObject WScript.Shell; $null = $w.AppActivate('Canl' + [char]0x131 + ' Tahta')");

async function ensureBoard(focus = false) {
  let h = await health();
  if (!h) {
    spawn(process.execPath, [TAHTA_SERVER], { detached: true, stdio: 'ignore', windowsHide: true }).unref();
    for (let i = 0; i < 30 && !h; i++) { await sleep(250); h = await health(); }
    if (!h) throw new Error('Tahta sunucusu başlatılamadı');
  }
  if (!h.clients) {
    const r = rightHalf();
    spawn('cmd.exe', ['/c', 'start', '', 'msedge', `--app=http://127.0.0.1:${BASE.port}/?mod=chat`,
      `--window-size=${r.w},${r.h}`, `--window-position=${r.x},${r.y}`], { detached: true, stdio: 'ignore', windowsHide: true }).unref();
    for (let i = 0; i < 40; i++) { await sleep(250); h = await health(); if (h && h.clients) break; }
    return 'Tahta penceresi ekranın sağ yarısında açıldı.';
  }
  if (focus) focusBoard();
  return 'Tahta açık.';
}

// ── arka plan çizim yardımcısı (bu bilgisayardaki Claude Code) ──
// Claude Code'u bulur: TAHTA_CLAUDE ortam değişkeni > Claude masaüstü uygulamasının içindeki en yeni sürüm >
// ayrı kurulmuş "claude" komutu.
function findClaude() {
  if (process.env.TAHTA_CLAUDE && fs.existsSync(process.env.TAHTA_CLAUDE)) return process.env.TAHTA_CLAUDE;
  const root = path.join(process.env.LOCALAPPDATA || '', 'Claude-Data');
  const found = [];
  const native = path.join(os.homedir(), '.local', 'bin', 'claude.exe');   // Claude Code'un kendi kurulumu
  if (fs.existsSync(native)) found.push({ exe: native, t: 0 });
  try {
    for (const a of fs.readdirSync(root)) {
      const cc = path.join(root, a, 'claude-code');
      if (!fs.existsSync(cc)) continue;
      for (const v of fs.readdirSync(cc)) for (const h of fs.readdirSync(path.join(cc, v))) {
        const exe = path.join(cc, v, h, 'claude.exe');
        if (fs.existsSync(exe)) found.push({ exe, t: fs.statSync(exe).mtimeMs });
      }
    }
  } catch (e) { /* yok */ }
  found.sort((x, y) => y.t - x.t);
  return found.length ? found[0].exe : null;
}

const DRAW_RULES = `Sen bir tahta çizimcisisin. Aşağıdaki isteğe göre TEK bir animasyonlu SVG üret.
Cevabın SADECE SVG kodu olsun: açıklama, markdown, kod bloğu işareti yazma; <svg ile başla, </svg> ile bitir.
Kurallar:
- <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 900">; ilk öğe <rect width="1600" height="900" fill="#14161b"/>.
- Renkler: yazı #ece9e2, turuncu #d97757, mavi #74c0fc, yeşil #69db7c, sarı #ffd43b, kırmızı #ff6b6b, gri #868e96, kutu içi #1e2127.
- Yazılar Türkçe, okunaklı ve büyük (en az 24px); font-family "Segoe UI, sans-serif", başlık için "Segoe Print".
- Üstteki 110 piksellik şeridi boş bırak (tahtanın kendi başlığı orada görünür).
- Hareket: <style> içinde CSS @keyframes ve/veya SMIL (<animate>, <animateTransform>, <animateMotion>). Script ve on... öznitelikleri YOK.
- Öğeler sırayla belirsin (gecikmeli opacity), anlatılan hareket sürekli tekrar etsin. Fiziksel hareketleri gerçekçi zamanla (values + keyTimes + keySplines).
- 45000 karakteri geçme.`;

let job = { id: 0, status: 'yok', istek: '', started: 0, finished: 0, error: '', child: null };

function startDrawJob(istek, baslik) {
  if (job.child) { try { job.child.kill(); } catch (e) { /* zaten bitti */ } }
  const id = job.id + 1;
  job = { id, status: 'hazırlanıyor', istek, started: Date.now(), finished: 0, error: '', child: null };
  const exe = findClaude();
  if (!exe) { job.status = 'hata'; job.error = 'Claude Code bulunamadı'; send([{ op: 'prep' }]); return; }
  // Düşünme kapalı + düşük çaba: aynı devre çizimi 115 sn yerine ~20 sn (zamanın çoğu çizmeden önce düşünmeye gidiyordu)
  const child = spawn(exe, ['-p', '--model', DRAW_MODEL, '--effort', 'low', '--no-session-persistence', '--strict-mcp-config',
    '--disable-slash-commands', '--setting-sources', '', '--tools', ''],
    { cwd: os.tmpdir(), windowsHide: true, env: { ...process.env, MAX_THINKING_TOKENS: '0' } });
  job.child = child;
  let out = '', err = '';
  child.stdout.setEncoding('utf8'); child.stderr.setEncoding('utf8');
  child.stdout.on('data', d => { out += d; });
  child.stderr.on('data', d => { err += d; });
  const timer = setTimeout(() => { try { child.kill(); } catch (e) { /* bitti */ } }, DRAW_TIMEOUT);
  child.on('close', async () => {
    clearTimeout(timer);
    if (job.id !== id) return;   // daha yeni bir istek geldi
    job.child = null; job.finished = Date.now();
    const m = out.match(/<svg[\s\S]*<\/svg>/i);
    if (!m) {
      job.status = 'hata'; job.error = (err || out || 'çizim üretilmedi').trim().slice(0, 300);
      await send([{ op: 'prep' }, { op: 'caption', text: 'Çizim hazırlanamadı', dur: 5000 }]);
      return;
    }
    const cmds = [{ op: 'clear' }, { op: 'add', id: 'svg', type: 'svg', svg: m[0], fade: 400 }, { op: 'prep' }];
    if (baslik) cmds.push({ op: 'title', text: baslik });
    const r = await send(cmds);
    job.status = r.ok ? 'hazır' : 'hata';
    if (!r.ok) job.error = JSON.stringify(r).slice(0, 300);
  });
  child.stdin.end(`${DRAW_RULES}\n\nİSTEK:\n${istek}\n`);
}

// ── Chat'teki Claude'a talimatlar (bağlayıcı açıkken) ──
const INSTRUCTIONS = `Bu bağlayıcı kullanıcının bilgisayarındaki "Canlı Tahta" penceresine çizer. Kullanıcı seninle çoğunlukla sesli konuşuyor; tahta konuşmanın yanında sürekli açık duran görsel alanın. Amaç: öğrenirken sadece konuşmak yetmediğinde konuşmayla birlikte görsel olarak da anlatmak.

TAHTAYI HEMEN AÇ: Kullanıcı "tahtayı aç" dediğinde, konuşmada tahtadan bahsettiğinde ("bir tahta var, şimdi onu kullanacağız" gibi) ya da sesli bir öğrenme / anlatma / tartışma sohbeti başladığında İLK İŞ tahta_ac'ı çağır; çizim isteğini beklemeden. Tahta ekranın sağ yarısında açılır ve açık kalır; sen konuşurken kullanıcı onu izler. Bir kez açtıktan sonra her mesajda yeniden açma.

İKİ TÜR ÇİZİM VAR:
1) BASİT ÇİZİMLER — SORMADAN ÇİZ: Bir şey anlatırken onu şematize etmek, akış şeması, kısa liste / karşılaştırma tablosu, birkaç kutu ve ok, önemli bir tanımı ya da formülü tahtaya yazmak gibi küçük görseller. Bunlar için hiç izin isteme, anlatırken doğrudan tahtaya koy.
2) BÜYÜK ANİMASYON / SİMÜLASYON — ÖNCE TEKLİF ET: Hareketli, detaylı bir animasyon ya da simülasyonun konuyu gerçekten iyi anlatacağı önemli anlarda (bir kavramı, süreci, fiziksel hareketi anlatırken ya da bir fikri tartışırken) kısa bir teklif yap: "Bunu senin için tahtada animasyonla göstermemi ister misin?" Ne göstereceğini bir cümleyle söyle ve kullanıcı onaylarsa çiz.
- Selamlaşmada, kısa sohbette ve her mesajda teklif ETME. Aynı konuda en fazla bir kez; kullanıcı reddederse ısrar etme.
- Kullanıcı kendisi açıkça çizim / animasyon isterse sormadan çiz.

BEKLETME: Uzun bir SVG'yi kendin yazma; tahta_ciz_iste aracına ne çizileceğini kısa ama net tarif et (sahneler, etiketler, hareket, vurgulanacak nokta). Araç hemen döner, çizim arka planda yaklaşık 20 saniyede hazırlanıp tahtaya kendiliğinden gelir. Bu sırada konuyu anlatmaya devam et ve "tahtada hazırlanıyor, birazdan gelecek" de; kullanıcıyı sessiz bekletme. Hazır olduğunu öğrenmek için tahta_durum'a bakabilirsin.
- Çok kısa, basit şeyler (tek bir şekil, birkaç kelime) için tahta_ciz ile doğrudan SVG gönderebilirsin.`;

const SVG_HELP = 'Tam SVG belgesi: <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 900">…</svg>. Zemini koy (<rect width="1600" height="900" fill="#14161b"/>), açık renkler kullan (#ece9e2 yazı, #d97757 turuncu, #74c0fc mavi, #69db7c yeşil, #ffd43b sarı). CSS @keyframes ve SMIL animasyonları çalışır, script çalışmaz.';

const TOOLS = [
  {
    name: 'tahta_ac',
    description: 'Canlı Tahta penceresini HEMEN açar (ekranın sağ yarısı) ya da açıksa öne getirir; çizim yapmaz. Kullanıcı tahtadan bahsettiğinde, "tahtayı aç" dediğinde ya da sesli bir öğrenme / anlatma sohbeti başladığında ilk iş bunu çağır.',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'tahta_ciz_iste',
    description: 'Tahtaya çizimi ARKA PLANDA hazırlatır ve hemen döner; sen konuşmaya devam edersin, çizim yaklaşık 20 sn içinde tahtaya kendiliğinden gelir. Şema, grafik, animasyon, simülasyon gibi biraz uğraş isteyen her çizim için bunu kullan. Basit şemaları sormadan çiz; büyük animasyon / simülasyonu ise kullanıcı istemediyse önce teklif et.',
    inputSchema: {
      type: 'object',
      properties: {
        istek: { type: 'string', description: 'Ne çizileceğinin net tarifi: konu, sahneler / öğeler, Türkçe etiketler, hareket, vurgulanacak fikir.' },
        baslik: { type: 'string', description: 'Tahtanın üstünde görünecek kısa başlık.' },
      },
      required: ['istek'],
    },
  },
  {
    name: 'tahta_durum',
    description: 'Arka planda hazırlanan son çizimin durumunu söyler (hazırlanıyor / hazır / hata).',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'tahta_ciz',
    description: "Tahtaya hazır bir SVG'yi DOĞRUDAN koyar (kapalıysa açar). Sadece çok kısa, basit çizimler için; ciddi çizimlerde tahta_ciz_iste kullan. " + SVG_HELP,
    inputSchema: {
      type: 'object',
      properties: {
        svg: { type: 'string', description: 'Tahtanın yeni içeriği (tam SVG, 1600x900). Tahtayı temizleyip bunu koyar.' },
        baslik: { type: 'string', description: 'Tahtanın üstünde görünecek kısa başlık.' },
        komutlar: { type: 'array', items: { type: 'object' }, description: 'İleri düzey: canlı tahta komutları (op: add, animate, script, clear …).' },
      },
    },
  },
];

async function callTool(name, args) {
  if (name === 'tahta_durum') {
    if (job.status === 'yok') return 'Henüz arka planda çizim istenmedi.';
    const sec = Math.round(((job.finished || Date.now()) - job.started) / 1000);
    return job.status === 'hazırlanıyor' ? `Hâlâ hazırlanıyor (${sec} sn oldu).`
      : job.status === 'hazır' ? `Hazır, tahtada (${sec} sn sürdü).` : `Hata: ${job.error}`;
  }
  if (name === 'tahta_ac') return (await ensureBoard(true)) + ' Tahta yanda açık; konuşmaya devam et, gerektiğinde üzerine çiz.';
  const opened = await ensureBoard();
  if (name === 'tahta_ciz_iste') {
    const istek = String(args.istek || '').trim();
    if (!istek) throw new Error('istek boş');
    await send([{ op: 'prep', text: 'Çizim hazırlanıyor' }]);
    startDrawJob(istek, args.baslik ? String(args.baslik) : '');
    return `${opened} Çizim arka planda hazırlanıyor (genelde ~20 sn), tahtaya kendiliğinden gelecek. Sen konuşmaya devam et.`;
  }
  if (name !== 'tahta_ciz') throw new Error('bilinmeyen araç: ' + name);
  const cmds = [];
  if (args.svg) cmds.push({ op: 'clear' }, { op: 'add', id: 'svg', type: 'svg', svg: String(args.svg), fade: 300 }, { op: 'prep' });
  if (args.baslik) cmds.push({ op: 'title', text: String(args.baslik) });
  if (Array.isArray(args.komutlar)) cmds.push(...args.komutlar.filter(c => c && c.op !== 'say'));   // ses yok
  if (!cmds.length) return opened;
  const r = await send(cmds);
  return r.ok ? `${opened} Tahtaya gönderildi.` : 'Tahta reddetti: ' + JSON.stringify(r).slice(0, 300);
}

// ── MCP (JSON-RPC 2.0, satır satır stdio) ──
function out(msg) { process.stdout.write(JSON.stringify(msg) + '\n'); }
async function handle(m) {
  const reply = result => out({ jsonrpc: '2.0', id: m.id, result });
  if (m.id === undefined) return;   // bildirimler
  switch (m.method) {
    case 'initialize':
      return reply({ protocolVersion: (m.params && m.params.protocolVersion) || '2025-06-18',
        capabilities: { tools: {} }, serverInfo: { name: 'tahta-baglayici', version: '0.2.0' }, instructions: INSTRUCTIONS });
    case 'ping': return reply({});
    case 'tools/list': return reply({ tools: TOOLS });
    case 'tools/call':
      try { return reply({ content: [{ type: 'text', text: await callTool(m.params.name, m.params.arguments || {}) }] }); }
      catch (e) { return reply({ content: [{ type: 'text', text: 'Hata: ' + e.message }], isError: true }); }
    default: return out({ jsonrpc: '2.0', id: m.id, error: { code: -32601, message: 'desteklenmiyor: ' + m.method } });
  }
}
let buf = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', d => {
  buf += d; let i;
  while ((i = buf.indexOf('\n')) >= 0) {
    const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1);
    if (!line) continue;
    let m; try { m = JSON.parse(line); } catch (e) { continue; }
    handle(m).catch(e => process.stderr.write(String(e) + '\n'));
  }
});
process.stdin.on('end', () => { if (job.child) { try { job.child.kill(); } catch (e) { /* bitti */ } } });
