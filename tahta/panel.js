// Sağ panel (şablona göre): üstte limit halkası + piksel yüz + ayarlar, Claude'un ses dalgası, konuşma metni,
// senin ses dalgan, en altta yazı kutusu + mikrofon + durdur/devam (+ el kaldırma).
// board.html bunu tahta script'inden ÖNCE yükler; tahta komutları window.PANEL üzerinden buraya gelir.
(() => {
'use strict';
const $ = id => document.getElementById(id);
const post = (url, d) => fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(d) }).catch(() => {});
const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} },
};

// ───────── ayarlar ─────────
const S = Object.assign({ cWave: true, mWave: true, faceAnim: true, boardAnim: true, saveChat: true, stopMode: 'cevap', barge: 'kes', voice: '', rate: 1.25 }, store.get('tahta.ayar', {}));
const serverSettings = () => ({ boardAnim: S.boardAnim, saveChat: S.saveChat, stopMode: S.stopMode, barge: S.barge });
function saveSettings() { store.set('tahta.ayar', S); post('/settings', serverSettings()); applySettings(); }

// ───────── DOM ─────────
const rz = document.createElement('div'); rz.id = 'resizer'; rz.title = 'Sürükle: paneli büyüt / küçült';
const side = document.createElement('aside'); side.id = 'side';
side.innerHTML = `
<div class="sec" id="hero">
  <div id="limit" title="5 saatlik kullanım limiti"><div id="ring"></div><div id="reset">—</div><div id="clock">--:--</div></div>
  <canvas id="face"></canvas>
  <div id="heroR"><button id="gear" title="Ayarlar">⚙</button><div id="mode">hazır</div></div>
</div>
<div class="sec strip" id="cStrip" title="Claude'un sesi"><canvas id="cWave" class="wave"></canvas></div>
<div id="log"></div>
<div class="sec strip" id="mStrip" title="Senin sesin"><canvas id="mWave" class="wave"></canvas></div>
<div id="bottom">
  <div id="compose"><textarea id="txt" rows="1" placeholder="Yaz, Enter'a bas…"></textarea></div>
  <button id="hand" class="round hidden" title="El kaldır: Claude cümlesini bitirip seni dinler">✋</button>
  <button id="mic" class="round" title="Mikrofonu aç / kapat">🎤</button>
  <button id="stop" class="round" title="Durdur / devam ettir">⏸</button>
</div>
<div id="settings">
  <h3>Ayarlar</h3>
  <div class="row"><div>Claude'un ses dalgası</div><label class="sw"><input type="checkbox" data-k="cWave"><span></span></label></div>
  <div class="row"><div>Benim ses dalgam</div><label class="sw"><input type="checkbox" data-k="mWave"><span></span></label></div>
  <div class="row"><div>Logo animasyonu</div><label class="sw"><input type="checkbox" data-k="faceAnim"><span></span></label></div>
  <div class="row"><div>Tahta animasyonları<small>Kapalıyken Claude hareketli anlatım yapmaz, gerekirse sorar</small></div><label class="sw"><input type="checkbox" data-k="boardAnim"><span></span></label></div>
  <div class="row"><div>Konuşma metnini tahtayla kaydet<small>Kayıtlı tahtayı açınca konuşulanlar da geri gelir (📂)</small></div><label class="sw"><input type="checkbox" data-k="saveChat"><span></span></label></div>
  <div class="row"><div>Durdur düğmesi</div><select data-k="stopMode">
    <option value="cevap">Cevabı kes (devamda sorar)</option><option value="sohbet">Tüm sohbeti durdur</option><option value="animasyon">Tahta animasyonunu durdur</option></select></div>
  <div class="row"><div>Claude konuşurken konuşursam<small>Hoparlörde Claude kendi sesini duyabilir; kulaklık önerilir</small></div><select data-k="barge">
    <option value="kes">Hemen sussun, beni dinlesin</option><option value="bitir">Cümlesini bitirsin, sonra dinlesin</option><option value="el">El kaldırma düğmesi</option></select></div>
  <div class="row"><div>Claude'un sesi</div><select data-k="voice" id="voiceSel"><option value="">Otomatik (en doğal Türkçe)</option></select></div>
  <div class="row"><div>Konuşma hızı <small id="rateVal"></small></div><input type="range" min="0.8" max="1.8" step="0.05" data-k="rate"></div>
  <button class="close" id="setClose">Tamam</button>
</div>`;
document.body.append(rz, side);

// panel genişliği
let sw = store.get('tahta.sw', 420); side.style.width = sw + 'px';
// ?mod=chat: Claude masaüstü Chat'inden (bağlayıcı) açıldı. Konuşma Chat'te olduğu için panel gizli, sadece tahta.
const chatMode = true;   // yayın sürümü: konuşma Claude'un sesli modunda, panel gizli
let open = !chatMode;
function setOpen(v) { open = v == null ? !open : !!v; document.body.classList.toggle('noside', !open); }
setOpen(open);
if (chatMode) { document.body.classList.add('chatmode'); window.addEventListener('DOMContentLoaded', () => { const b = $('bSide'); if (b) b.style.display = 'none'; }); }
rz.addEventListener('pointerdown', e => {
  e.preventDefault(); rz.setPointerCapture(e.pointerId); rz.classList.add('drag');
  const move = ev => { sw = Math.round(Math.max(280, Math.min(innerWidth - 300, innerWidth - ev.clientX - 3))); side.style.width = sw + 'px'; };
  const up = () => { rz.classList.remove('drag'); rz.removeEventListener('pointermove', move); rz.removeEventListener('pointerup', up); store.set('tahta.sw', sw); };
  rz.addEventListener('pointermove', move); rz.addEventListener('pointerup', up);
});

// ayarlar menüsü
const setBox = $('settings');
$('gear').onclick = () => { setBox.classList.toggle('open'); $('gear').classList.toggle('on', setBox.classList.contains('open')); };
$('setClose').onclick = () => { setBox.classList.remove('open'); $('gear').classList.remove('on'); };
setBox.querySelectorAll('[data-k]').forEach(el => {
  const k = el.dataset.k;
  if (el.type === 'checkbox') { el.checked = !!S[k]; el.onchange = () => { S[k] = el.checked; saveSettings(); }; }
  else { el.value = S[k]; el.onchange = () => { S[k] = el.type === 'range' ? +el.value : el.value; saveSettings(); }; }
  if (el.type === 'range') el.oninput = () => { $('rateVal').textContent = (+el.value).toFixed(2) + 'x'; };
});
function applySettings() {
  $('cStrip').classList.toggle('off', !S.cWave);
  $('mStrip').classList.toggle('off', !S.mWave);
  $('hand').classList.toggle('hidden', S.barge !== 'el');
  $('rateVal').textContent = (+S.rate).toFixed(2) + 'x';
  if (window.TAHTA_PAUSE) window.TAHTA_PAUSE(!S.boardAnim || boardHeld);
  stopUI();
}

function fit(c) {
  const d = window.devicePixelRatio || 1, w = Math.round(c.clientWidth * d), h = Math.round(c.clientHeight * d);
  if (w && h && (c.width !== w || c.height !== h)) { c.width = w; c.height = h; }
  return d;
}

// ───────── durum ─────────
let mode = 'idle', claudeHere = false, thinkT = null, onBreak = false, boardHeld = false;
const MODE_TXT = { idle: 'hazır', thinking: 'düşünüyor…', speaking: 'konuşuyor', listening: 'seni dinliyor', mola: 'mola' };
function setMode(m) {
  mode = m; refreshMode();
  // Sessizlik "dondu mu?" hissi vermesin: düşünme 2,5 sn'yi geçerse tahtada kendiliğinden gösterge çıkar.
  clearTimeout(autoT);
  if (m === 'thinking') autoT = setTimeout(() => { if (mode === 'thinking' && !prepEl.classList.contains('show')) showPrep('Claude düşünüyor', true); }, 2500);
  else if (prepAuto) showPrep('');
}

// ───────── "hazırlanıyor" göstergesi (tahtanın altında) ─────────
const prepEl = document.createElement('div'); prepEl.id = 'prep';
prepEl.innerHTML = '<div class="sp"></div><span class="tx"></span>';
($('stage') || document.body).appendChild(prepEl);
let prepT = null, autoT = null, prepAuto = false;
function showPrep(text, auto) {
  clearTimeout(prepT); prepAuto = !!(text && auto);
  if (!text) { prepEl.classList.remove('show'); return; }
  prepEl.querySelector('.tx').textContent = text + '…'; prepEl.classList.add('show');
  prepT = setTimeout(() => prepEl.classList.remove('show'), 90000);
}
function refreshMode() { $('mode').textContent = claudeHere ? (MODE_TXT[mode] || mode) : 'Claude bağlı değil'; }
refreshMode();

// ───────── konuşma metni ─────────
const log = $('log'); let interimEl = null, nowEl = null;
function addMsg(role, text, source) {
  const el = document.createElement('div'); el.className = 'msg ' + role;
  if (role !== 'sys') { const s = document.createElement('span'); s.className = 'src'; s.textContent = role === 'user' ? (source === 'ses' ? 'Sen · 🎤' : 'Sen · ⌨️') : 'Claude'; el.appendChild(s); }
  el.appendChild(document.createTextNode(text));
  const atBottom = log.scrollHeight - log.scrollTop - log.clientHeight < 60;
  log.insertBefore(el, interimEl && interimEl.parentNode === log ? interimEl : null);
  if (atBottom || role !== 'claude') log.scrollTop = log.scrollHeight;   // yukarıda okuyorsan yerinden oynatma
  return el;
}
function showInterim(t) {
  if (!t) return clearInterim();
  if (!interimEl) { interimEl = document.createElement('div'); interimEl.className = 'msg user interim'; }
  interimEl.textContent = t + ' …'; log.appendChild(interimEl); log.scrollTop = log.scrollHeight;
}
function clearInterim() { if (interimEl) interimEl.remove(); interimEl = null; }

// ───────── yazı kutusu ─────────
let lastSent = { text: '', at: 0 };
function send(text, source) {
  text = String(text || '').trim(); if (!text) return;
  if (text === lastSent.text && Date.now() - lastSent.at < 15000) return;   // art arda aynı mesajı bir kez say
  lastSent = { text, at: Date.now() };
  post('/inbox', { text, source });
}
const txt = $('txt');
function autoGrow() { txt.style.height = 'auto'; txt.style.height = Math.min(120, txt.scrollHeight) + 'px'; }
txt.addEventListener('input', autoGrow);
txt.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); send(txt.value, 'yazı'); txt.value = ''; autoGrow(); } });

// ───────── Claude'un sesi ─────────
let gen = 0, parts = [], cur = -1, curChar = 0, bargeAt = 0, speaking = false, bargeKind = null, amp = 0, safety = null, isPrimary = true;
function voices() { return 'speechSynthesis' in window ? speechSynthesis.getVoices().filter(v => /^tr/i.test(v.lang)) : []; }
function pickVoice() {
  const vs = voices();
  return vs.find(v => v.name === S.voice) || vs.find(v => /natural/i.test(v.name)) || vs.find(v => /online|neural/i.test(v.name)) || vs.find(v => /google/i.test(v.name)) || vs[0] || null;
}
function fillVoices() {
  const sel = $('voiceSel'), vs = voices(); if (!vs.length) return;
  sel.innerHTML = '<option value="">Otomatik (en doğal Türkçe)</option>' + vs.map(v => `<option>${v.name.replace(/</g, '')}</option>`).join('');
  sel.value = S.voice;
}
if ('speechSynthesis' in window) { speechSynthesis.getVoices(); speechSynthesis.onvoiceschanged = fillVoices; setTimeout(fillVoices, 500); }
const sentencesOf = t => (t.replace(/\s+/g, ' ').match(/[^.!?…]+[.!?…]*/g) || [t]).map(x => x.trim()).filter(Boolean);
// Doğal (çevrimiçi) ses her parçayı ayrı ister: cümle cümle gönderince araya duraklama girer.
// Cümleleri ~260 karakterlik parçalarda birleştir; kesme yeri yine kelime sınırından bulunur.
function chunksOf(t) {
  const out = []; let c = '';
  for (const s of sentencesOf(t)) { if (c && c.length + s.length > 260) { out.push(c); c = s; } else c = c ? c + ' ' + s : s; }
  if (c) out.push(c);
  return out;
}
function sentenceEnd(str, from) { const m = str.slice(from).search(/[.!?…]/); return m < 0 ? str.length : from + m; }

function say(text) {
  text = String(text || '').trim(); if (!text || chatMode) return;   // Chat modunda Claude kendi sesiyle konuşur
  clearTimeout(thinkT);
  if (nowEl) nowEl.classList.remove('now');
  nowEl = addMsg('claude', text); nowEl.classList.add('now');
  if (onBreak || !isPrimary || !('speechSynthesis' in window)) { setMode(onBreak ? 'mola' : 'idle'); return; }   // başka pencere konuşuyor
  const my = ++gen; speechSynthesis.cancel();
  parts = chunksOf(text); cur = -1; curChar = 0; speaking = true; bargeKind = null;
  if (S.barge === 'el') pauseRec();
  const v = pickVoice();
  if (!v) info('Doğal Türkçe ses bulunamadı. Tahtayı Microsoft Edge ile açınca Emel / Ahmet sesleri gelir.');
  let started = false;
  parts.forEach((p, i) => {
    const u = new SpeechSynthesisUtterance(p); u.lang = 'tr-TR'; u.rate = +S.rate || 1.25; if (v) u.voice = v;
    u.onstart = () => { if (my !== gen) return; started = true; cur = i; curChar = 0; clearTimeout(safety); setMode('speaking'); };
    u.onboundary = ev => {
      if (my !== gen) return;
      amp = Math.min(1.3, amp + .45);
      if (ev.charIndex != null) curChar = ev.charIndex;
      if (bargeKind) { const end = sentenceEnd(p, bargeAt); if (curChar > end) yieldAfter(i, end + 1); }   // o cümle bitti: sus
    };
    u.onend = () => {
      if (my !== gen) return;
      if (bargeKind) return yieldAfter(i + 1);          // "cümlesini bitirsin" ya da el kaldırma
      if (i === parts.length - 1) endSpeech();
    };
    u.onerror = ev => {
      if (my !== gen || ev.error === 'interrupted' || ev.error === 'canceled') return;
      info(ev.error === 'not-allowed' ? 'Tarayıcı sesi engelledi: pencereye bir kez tıkla.' : 'Ses hatası: ' + ev.error);
      endSpeech();
    };
    speechSynthesis.speak(u);
  });
  safety = setTimeout(() => { if (my === gen && !started) { info('Ses başlamadı: pencereye bir kez tıklayıp tekrar dene.'); endSpeech(); } }, 4000);
}
function endSpeech() {
  gen++; clearTimeout(safety); speaking = false; cur = -1; bargeKind = null;
  if (nowEl) nowEl.classList.remove('now');
  if (mode === 'speaking') setMode(onBreak ? 'mola' : 'idle');
  resumeRec(); stopUI();
}
// Konuşmayı keser; söylenmeyen kısmı döndürür.
// pos verilirse fromIndex parçasının o karakterinden; o an konuşulan parçaysa son okunan kelimeden.
function cut(fromIndex, pos) {
  if (pos == null && fromIndex === cur && cur >= 0) pos = curChar;
  const rest = pos != null && fromIndex >= 0
    ? [(parts[fromIndex] || '').slice(pos), ...parts.slice(fromIndex + 1)].join(' ').trim()
    : parts.slice(Math.max(0, fromIndex)).join(' ').trim();
  gen++; speechSynthesis.cancel(); endSpeech();
  return rest;
}
function yieldAfter(next, pos) {     // cümle bitti: kalanını bırak, söz kullanıcıda
  const kind = bargeKind, rest = cut(next, pos);
  if (kind === 'el') {
    addMsg('sys', '✋ El kaldırdın — Claude seni dinliyor');
    pauseRec();   // kendi "buyur"unu duymasın
    const u = new SpeechSynthesisUtterance('Buyur, seni dinliyorum.'); u.lang = 'tr-TR'; const v = pickVoice(); if (v) u.voice = v;
    u.onend = u.onerror = () => resumeRec();
    speechSynthesis.speak(u);
    if (rest) post('/note', { text: `Kullanıcı el kaldırdı; cümleni bitirip ona söz verdin. Söylemediğin kısım: "${rest}". Önce onun söylediğine cevap ver, sonra bu kısalttığın kısmı kısaca hatırlat.` });
    if (!micOn) startMic();
  } else if (rest) {
    post('/note', { text: `Kullanıcı konuşmaya başlayınca cümleni bitirip sustun. Söylemediğin kısım: "${rest}". Önce onun söylediğine cevap ver, gerekiyorsa sonra bu kısmı kısaca hatırlat.` });
  }
}
function bargeIn() {            // Claude konuşurken kullanıcı konuştu
  if (!speaking) return;
  if (S.barge === 'kes') {
    const rest = cut(cur);
    addMsg('sys', '↩ Sözünü kestin');
    if (rest) post('/note', { text: `Kullanıcı konuşarak sözünü kesti. Söylemediğin kısım: "${rest}". Önce onun söylediğine cevap ver, gerekiyorsa sonra bu kısmı kısaca hatırlat.` });
  } else if (S.barge === 'bitir' && !bargeKind) { bargeKind = 'bitir'; bargeAt = curChar; }
}
$('hand').onclick = () => { if (speaking) { bargeKind = 'el'; bargeAt = curChar; } else if (!micOn) startMic(); };

// ───────── durdur / devam ─────────
let stopShown = 'pause';   // 'pause' (⏸) ya da 'play' (▶)
function stopUI() {
  const b = $('stop');
  const playing = S.stopMode === 'cevap' ? stopShown === 'play' : S.stopMode === 'sohbet' ? onBreak : boardHeld;
  b.textContent = playing ? '▶' : '⏸'; b.classList.toggle('on', playing);
  b.title = { cevap: 'Cevabı kes / devam ettir', sohbet: 'Sohbete mola / devam', animasyon: 'Tahta animasyonunu durdur / devam' }[S.stopMode];
}
$('stop').onclick = () => {
  if (S.stopMode === 'cevap') {
    if (stopShown === 'play') { stopShown = 'pause'; send('▶ Devam et', 'buton'); }
    else if (speaking) {
      const rest = cut(cur); stopShown = 'play'; addMsg('sys', '⏸ Cevabı kestin');
      if (rest) post('/note', { text: `Kullanıcı Durdur'a basıp cevabını kesti. Söylemediğin kısım: "${rest}". Tekrar konuştuğunda önce "baştan mı alayım, kaldığım yerden mi devam edeyim?" diye sor ve cevabına göre sürdür.` });
    }
  } else if (S.stopMode === 'sohbet') {
    onBreak = !onBreak;
    if (onBreak) {
      const rest = speaking ? cut(cur) : ''; wasMic = micOn; if (micOn) stopMic();
      setMode('mola'); addMsg('sys', '⏸ Mola — Claude susuyor ve dinlemiyor');
      if (rest) post('/note', { text: `Kullanıcı sohbete mola verdi; söylemediğin kısım: "${rest}". Döndüğünde baştan mı devam mı istediğini sor.` });
    } else { setMode('idle'); addMsg('sys', '▶ Moladan dönüldü'); if (wasMic) startMic(); }
  } else {
    boardHeld = !boardHeld; if (window.TAHTA_PAUSE) window.TAHTA_PAUSE(!S.boardAnim || boardHeld);
  }
  stopUI();
};
let wasMic = false;

// ───────── mikrofon: seviye + Whisper ile yazıya çevirme ─────────
// Konuşmayı ses seviyesinden algılar; cümle bitince kaydı WAV olarak bu bilgisayardaki Whisper'a yollar.
let micOn = false, recPaused = false;
let stream = null, actx = null, analyser = null, tbuf = null, micLvl = 0, proc = null;
let pre = [], utter = null, utterN = 0, floorLvl = 0.008, loudMs = 0, quietMs = 0, sttChain = Promise.resolve(), pending = 0;
const infoSeen = {};
function info(t) { const n = Date.now(); if (infoSeen[t] && n - infoSeen[t] < 30000) return; infoSeen[t] = n; addMsg('sys', t); }
function micUI() { $('mic').classList.toggle('on', micOn); $('mic').textContent = micOn ? '🎙️' : '🎤'; }
async function startMic() {
  if (onBreak) return;
  micOn = true; micUI();
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
    if (!micOn) { stream.getTracks().forEach(t => t.stop()); stream = null; return; }
    actx = new AudioContext();
    const src = actx.createMediaStreamSource(stream);
    analyser = actx.createAnalyser(); analyser.fftSize = 1024; tbuf = new Float32Array(analyser.fftSize); src.connect(analyser);
    proc = actx.createScriptProcessor(2048, 1, 1); src.connect(proc); proc.connect(actx.destination);
    proc.onaudioprocess = e => capture(e.inputBuffer.getChannelData(0));
  } catch (e) { info('Mikrofona erişilemedi: ' + e.message); micOn = false; micUI(); }
}
function stopMic() {
  micOn = false; if (utter) endUtter();
  if (proc) { proc.onaudioprocess = null; try { proc.disconnect(); } catch (e) {} } proc = null;
  if (stream) stream.getTracks().forEach(t => t.stop()); stream = null;
  if (actx) actx.close().catch(() => {}); actx = analyser = null; micLvl = 0; micUI();
}
$('mic').onclick = () => micOn ? stopMic() : startMic();

function capture(x) {
  if (!micOn || onBreak || !actx) return;
  const buf = new Float32Array(x), ms = buf.length / actx.sampleRate * 1000;
  let s = 0; for (let i = 0; i < buf.length; i++) s += buf[i] * buf[i];
  const rms = Math.sqrt(s / buf.length), th = Math.max(0.012, floorLvl * 3.2);
  if (recPaused) { utter = null; loudMs = 0; return; }
  if (!utter) {
    pre.push(buf); while (pre.length > Math.ceil(actx.sampleRate * 0.45 / buf.length)) pre.shift();   // konuşmanın başı kaybolmasın
    if (rms > th) {
      loudMs += ms;
      if (loudMs >= (speaking ? 300 : 130)) { utter = pre; pre = []; utterN = 0; quietMs = 0; showInterim('🎙️ dinliyorum'); if (speaking) bargeIn(); }
    } else { loudMs = 0; floorLvl = floorLvl * 0.97 + rms * 0.03; }
  } else {
    utter.push(buf); utterN += buf.length;
    if (rms < th * 0.75) { quietMs += ms; if (quietMs >= 900) endUtter(); } else quietMs = 0;   // 0,9 sn sessizlik = cümle bitti
    if (utterN > actx.sampleRate * 30) endUtter();
  }
}
function endUtter() {
  const parts = utter; utter = null; loudMs = 0; quietMs = 0;
  if (!parts || !actx) return clearInterim();
  const rate = actx.sampleRate, len = parts.reduce((a, b) => a + b.length, 0);
  if (len < rate * 0.4) return clearInterim();      // çok kısa: öksürük, tık
  const all = new Float32Array(len); let o = 0; for (const p of parts) { all.set(p, o); o += p.length; }
  const wav = toWav16k(all, rate);
  pending++; showInterim('✍️ yazıya çeviriyorum');
  sttChain = sttChain.then(async () => {
    try {
      const r = await fetch('/stt', { method: 'POST', headers: { 'content-type': 'audio/wav', 'x-tahta': '1' }, body: wav });
      const j = await r.json();
      if (!j.ok) info('Ses tanıma: ' + (j.error || r.status));
      else if (j.text) send(j.text, 'ses');
    } catch (e) { info('Ses tanıma sunucusuna ulaşılamadı.'); }
    finally { if (--pending === 0 && !utter) clearInterim(); }
  });
}
function toWav16k(x, rate) {
  const out = 16000, n = Math.floor(x.length * out / rate), pcm = new Int16Array(n), k = rate / out;
  for (let i = 0; i < n; i++) { const p = i * k, j = Math.floor(p), f = p - j; const v = (x[j] || 0) * (1 - f) + (x[j + 1] || 0) * f; pcm[i] = Math.max(-1, Math.min(1, v)) * 32767; }
  const b = new ArrayBuffer(44 + n * 2), d = new DataView(b), w = (o, s) => { for (let i = 0; i < s.length; i++) d.setUint8(o + i, s.charCodeAt(i)); };
  w(0, 'RIFF'); d.setUint32(4, 36 + n * 2, true); w(8, 'WAVE'); w(12, 'fmt '); d.setUint32(16, 16, true); d.setUint16(20, 1, true); d.setUint16(22, 1, true);
  d.setUint32(24, out, true); d.setUint32(28, out * 2, true); d.setUint16(32, 2, true); d.setUint16(34, 16, true); w(36, 'data'); d.setUint32(40, n * 2, true);
  new Int16Array(b, 44).set(pcm);
  return new Blob([b], { type: 'audio/wav' });
}
function flushNow() { if (utter) endUtter(); }
function pauseRec() { recPaused = true; utter = null; clearInterim(); }
function resumeRec() { recPaused = false; }

// ───────── saat + limit ─────────
function tickClock() { $('clock').textContent = new Date().toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' }); }
setInterval(tickClock, 1000); tickClock();
function ring(p) {
  const r = 30, c = 2 * Math.PI * r, col = p >= 80 ? '#ff6b6b' : p >= 60 ? '#ffd43b' : '#69db7c';
  return `<svg id="ringSvg" viewBox="0 0 76 76" width="76" height="76"><circle cx="38" cy="38" r="${r}" fill="none" stroke="rgba(255,255,255,.1)" stroke-width="7"/>` +
    `<circle cx="38" cy="38" r="${r}" fill="none" stroke="${col}" stroke-width="7" stroke-linecap="round" stroke-dasharray="${(c * Math.min(100, p) / 100).toFixed(1)} ${c.toFixed(1)}" transform="rotate(-90 38 38)"/>` +
    `<text x="38" y="43" text-anchor="middle" font-size="16" font-weight="600" fill="#e9e6df" font-family="Segoe UI, sans-serif">%${Math.round(p)}</text></svg>`;
}
$('ring').innerHTML = ring(0);
function status(s) {
  if (s.usage != null) $('ring').innerHTML = ring(+s.usage);
  if (s.reset) $('reset').textContent = s.reset + ' sonra yenilenir';
  $('limit').title = `5 saatlik limit: %${s.usage ?? '?'}` + (s.weekly != null ? ` · haftalık: %${s.weekly}` : '');
}

// ───────── piksel Claude yüzü ─────────
const face = $('face'), fx = face.getContext('2d');
const N = 25, C = 12, ORANGE = '#d97757', TIP = '#e8906c', HOT = '#f6b394', INK = '#2a1810';
const RAYS = []; for (let i = 0; i < 11; i++) RAYS.push({ a: i / 11 * Math.PI * 2 + .22 * Math.sin(i * 2.7), len: 9.6 + 1.9 * Math.sin(i * 1.9 + .7) });
let rot = 0, bt = 0, nextBlink = 3;
function drawFace(t, dt, em) {
  fit(face); const Wd = face.width, px = Wd / N, gap = Math.max(1, px * .14);
  const P = (i, j, c) => { fx.fillStyle = c; fx.fillRect(i * px + gap / 2, j * px + gap / 2, px - gap, px - gap); };
  fx.clearRect(0, 0, Wd, face.height);
  const anim = S.faceAnim;
  if (anim && em === 'thinking') rot += dt * .9;
  const breathe = anim ? .55 * Math.sin(t * 1.7) : 0, hot = anim && em === 'thinking' ? Math.floor(t * 9) % RAYS.length : -1;
  const ext = !anim ? 0 : em === 'speaking' ? amp * 1.8 : em === 'listening' ? micLvl * 3 : 0;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const dx = i - C, dy = j - C, r = Math.hypot(dx, dy);
    if (r <= 4.7) { P(i, j, ORANGE); continue; }
    if (r > 12.5) continue;
    const th = Math.atan2(dy, dx);
    for (let k = 0; k < RAYS.length; k++) {
      const R = RAYS[k], da = Math.abs((((th - R.a - rot) % (2 * Math.PI)) + 3 * Math.PI) % (2 * Math.PI) - Math.PI);
      const L = R.len + breathe + ext * (.6 + .4 * Math.sin(t * 11 + k * 1.7));
      if (r <= L && da * r < 1.05 - .45 * (r / L)) { P(i, j, k === hot ? HOT : r > L - 1.3 ? TIP : ORANGE); break; }
    }
  }
  if (anim) { bt += dt; if (bt > nextBlink + .14) { bt = 0; nextBlink = 2 + Math.random() * 3.5; } }
  const closed = anim && bt > nextBlink;
  const lx = anim && em === 'thinking' ? Math.round(Math.sin(t * 2.2)) : 0, ly = em === 'thinking' ? -1 : 0;
  for (const ex of [C - 2, C + 2]) { if (closed) P(ex + lx, C - 1, INK); else { P(ex + lx, C - 2 + ly, INK); P(ex + lx, C - 1 + ly, INK); } }
  if (em === 'speaking') { const h = anim ? Math.max(1, Math.min(3, Math.round(amp * 3))) : 2; for (let x = C - 1; x <= C + 1; x++) for (let y = 0; y < h; y++) P(x, C + 1 + y, INK); }
  else if (em === 'thinking') { P(C - 1 + lx, C + 2, INK); P(C + lx, C + 2, INK); }
  else if (em === 'listening') { P(C, C + 2, INK); P(C, C + 1, INK); }
  else { P(C - 2, C + 1, INK); P(C - 1, C + 2, INK); P(C, C + 2, INK); P(C + 1, C + 2, INK); P(C + 2, C + 1, INK); }
}

// ───────── dalgalar ─────────
function drawWave(c, level, t, cols) {
  const d = fit(c), w = c.width, h = c.height, g = c.getContext('2d'), mid = h / 2;
  g.clearRect(0, 0, w, h); g.lineCap = 'round';
  for (let k = 0; k < cols.length; k++) {
    g.beginPath(); g.strokeStyle = cols[k]; g.globalAlpha = 1 - k * .28; g.lineWidth = (2.4 - k * .6) * d;
    const f = 3 + k * 1.6, sp = (4 + k * 1.9) * (k % 2 ? -1 : 1), A = level * h * .44 * (1 - k * .22);
    for (let x = 0; x <= w; x += 2 * d) { const u = x / w, env = Math.sin(Math.PI * u) ** 2, y = mid + Math.sin(u * Math.PI * f + t * sp) * env * A; x ? g.lineTo(x, y) : g.moveTo(x, y); }
    g.stroke();
  }
  g.globalAlpha = 1;
}
function drawMic() {
  const c = $('mWave'), d = fit(c), w = c.width, h = c.height, g = c.getContext('2d'), mid = h / 2;
  g.clearRect(0, 0, w, h); g.lineCap = 'round'; g.lineJoin = 'round';
  if (analyser && micOn) {
    const n = tbuf.length, col = recPaused ? '#868e96' : '#38d9a9';
    for (const [gain, a, lw] of [[5, .35, 4], [3, 1, 2]]) {
      g.beginPath(); g.strokeStyle = col; g.globalAlpha = a; g.lineWidth = lw * d;
      for (let i = 0; i < n; i += 4) { const x = i / (n - 1) * w, y = mid + Math.max(-1, Math.min(1, tbuf[i] * gain)) * mid * .9; i ? g.lineTo(x, y) : g.moveTo(x, y); }
      g.stroke();
    }
    g.globalAlpha = 1;
  } else {
    g.setLineDash([4 * d, 6 * d]); g.strokeStyle = 'rgba(255,255,255,.22)'; g.lineWidth = 2 * d;
    g.beginPath(); g.moveTo(0, mid); g.lineTo(w, mid); g.stroke(); g.setLineDash([]);
  }
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(.05, (now - last) / 1000); last = now; const t = now / 1000;
  if (analyser) { analyser.getFloatTimeDomainData(tbuf); let s = 0; for (let i = 0; i < tbuf.length; i++) s += tbuf[i] * tbuf[i]; micLvl += (Math.min(1, Math.sqrt(s / tbuf.length) * 6) - micLvl) * .3; }
  else micLvl *= .9;
  const target = mode === 'speaking' ? .5 + .3 * ((Math.sin(t * 13.1) + Math.sin(t * 7.3 + 1) + Math.sin(t * 21.7 + 2)) / 3) : 0;
  amp += (target - amp) * Math.min(1, dt * (mode === 'speaking' ? 8 : 4));
  if (open) {
    const em = mode === 'idle' && micOn && !recPaused && micLvl > .07 ? 'listening' : mode;
    drawFace(t, dt, em);
    if (S.cWave) drawWave($('cWave'), mode === 'thinking' ? .12 : Math.max(.03, amp), t, ['#d97757', '#f0a07e', '#b4553a']);
    if (S.mWave) drawMic();
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// ───────── kayıtlı tahtalar (📂) ─────────
const hist = document.createElement('div'); hist.id = 'hist';
hist.innerHTML = '<div class="hh"><b>Kayıtlı tahtalar</b><span><button id="hNew">＋ Yeni tahta</button><button id="hClose">✕</button></span></div><div id="hList"></div>';
($('stage') || document.body).appendChild(hist);
const fmtDate = ms => new Date(ms).toLocaleString('tr-TR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
async function showHistory() {
  hist.classList.add('open'); const list = $('hList'); list.textContent = 'Yükleniyor…';
  try {
    const r = await (await fetch('/boards')).json();
    list.innerHTML = '';
    if (!r.boards.length) { list.textContent = 'Henüz kayıtlı tahta yok. Claude bir şey çizince otomatik kaydedilir.'; return; }
    for (const b of r.boards) {
      const it = document.createElement('button'); it.className = 'hi' + (b.id === r.current ? ' cur' : '');
      const t = document.createElement('div'); t.className = 'ht'; t.textContent = b.title;
      const s = document.createElement('div'); s.className = 'hs'; s.textContent = fmtDate(b.updated) + (b.messages ? ` · ${b.messages} mesaj` : '') + (b.id === r.current ? ' · şu an açık' : '');
      it.append(t, s);
      it.onclick = async () => { hist.classList.remove('open'); await post('/boards/open', { id: b.id }); };
      list.appendChild(it);
    }
  } catch (e) { list.textContent = 'Liste alınamadı.'; }
}
$('hClose').onclick = () => hist.classList.remove('open');
$('hNew').onclick = () => { hist.classList.remove('open'); post('/boards/new', {}); };
if ($('bHist')) $('bHist').onclick = () => hist.classList.contains('open') ? hist.classList.remove('open') : showHistory();

// ───────── tahtanın kullandığı arayüz ─────────
window.PANEL = {
  say, status,
  primary: v => { isPrimary = v; if (!v && speaking) cut(cur); },
  prep: text => showPrep(text || '', false),
  state: m => setMode(m || 'idle'),
  open: v => setOpen(v),
  listener: on => { claudeHere = !!on; refreshMode(); },
  chat(role, text, source) {
    addMsg(role, text, source);
    if (role !== 'user') return;
    if (claudeHere) { setMode('thinking'); clearTimeout(thinkT); thinkT = setTimeout(() => { if (mode === 'thinking') setMode('idle'); }, 180000); }
    else addMsg('sys', 'Claude şu an bağlı değil. Claude Code\'da /tahta yaz.');
  },
  chatlog(items) { log.innerHTML = ''; interimEl = null; nowEl = null; for (const m of items) addMsg(m.role, m.text, m.source); },
};
applySettings();
post('/settings', serverSettings());
})();
