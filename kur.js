// Canlı Tahta kurulumu: tahta bağlayıcısını Claude masaüstü uygulamasının ayarlarına ekler.
// Kullanım:  node kur.js            (ekler)
//            node kur.js --kaldir   (kaldırır)
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');

const NAME = 'tahta';
const remove = process.argv.includes('--kaldir');
const connector = path.join(__dirname, 'baglayici', 'server.js');

// Claude masaüstü uygulamasının ayar dosyası: normal kurulumda %APPDATA%\Claude,
// Microsoft Store kurulumunda %LOCALAPPDATA%\Claude-Data\<paket>\ altında.
function candidates() {
  const out = [];
  const store = path.join(process.env.LOCALAPPDATA || '', 'Claude-Data');
  try { for (const d of fs.readdirSync(store)) out.push(path.join(store, d, 'claude_desktop_config.json')); } catch (e) { /* yok */ }
  if (process.env.APPDATA) out.push(path.join(process.env.APPDATA, 'Claude', 'claude_desktop_config.json'));
  if (process.platform === 'darwin') out.push(path.join(os.homedir(), 'Library', 'Application Support', 'Claude', 'claude_desktop_config.json'));
  return out;
}

const all = candidates();
let file = all.find(f => fs.existsSync(f));
if (!file) {
  const dirs = all.map(f => path.dirname(f)).filter(d => fs.existsSync(d));
  if (!dirs.length) { console.error('Claude masaüstü uygulaması bulunamadı. Önce https://claude.ai/download adresinden kur ve bir kez aç.'); process.exit(1); }
  file = path.join(dirs[0], 'claude_desktop_config.json');
}

let cfg = {};
if (fs.existsSync(file)) {
  try { cfg = JSON.parse(fs.readFileSync(file, 'utf8')); }
  catch (e) { console.error('Ayar dosyası okunamadı (bozuk JSON): ' + file); process.exit(1); }
  fs.copyFileSync(file, file + '.yedek');
}

cfg.mcpServers = cfg.mcpServers || {};
if (remove) {
  delete cfg.mcpServers[NAME];
} else {
  cfg.mcpServers[NAME] = { command: process.execPath, args: [connector] };
}
fs.writeFileSync(file, JSON.stringify(cfg, null, 2));

console.log(remove ? 'Canlı Tahta bağlayıcısı kaldırıldı.' : 'Canlı Tahta bağlayıcısı eklendi.');
console.log('Ayar dosyası: ' + file + (fs.existsSync(file + '.yedek') ? '  (eski hali: .yedek)' : ''));
console.log('Şimdi Claude masaüstü uygulamasını tamamen kapatıp yeniden aç.');
