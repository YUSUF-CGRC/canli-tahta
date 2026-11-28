# Canlı Tahta · Live Board for Claude

> A live whiteboard designed specifically for Claude's voice mode: it enhances the quality of your presentation by drawing diagrams, animations, and simulations as you speak. (Computer only)

**[Türkçe](#türkçe) · [English](#english)**

![Devre elemanları / Circuit elements](docs/ornekler/devre.png)

| | |
|---|---|
| ![Güneş sistemi / Solar system](docs/ornekler/gunes-sistemi.png) | ![Sarkaç / Pendulum](docs/ornekler/sarkac.png) |
| ![Akış şeması / Flowchart](docs/ornekler/akis-semasi.png) | **Tahta konuşurken yanında açık durur. Claude anlatırken şema, animasyon ve simülasyon çizer.**<br><br>*The board stays open beside you while you talk; Claude draws diagrams, animations and simulations as it explains.* |

---

## Türkçe

### Ne işe yarar?

Öğrenirken sadece konuşmak her zaman yetmiyor. **Canlı Tahta**, Claude'un sesli moduna bir görsel alan ekler: Claude'la sesli konuşurken ekranın sağ yarısında bir tahta açık durur. Claude bir konuyu anlatırken şemayı çizer, formülü yazar, gerekiyorsa animasyonla ya da canlı bir simülasyonla gösterir.

- Her şey **kendi bilgisayarında**, **kendi Claude hesabınla** çalışır. Ek bir sunucu, API anahtarı ya da ücret yoktur.
- **Ses doğrudan Claude'dan gelir.** Claude uygulamasının kendi sesli modunu kullanırsın, tahta ayrıca konuşmaz.

### Hızlı kurulum

Gerekenler: Windows 10/11, [Claude masaüstü uygulaması](https://claude.ai/download) (hesabına giriş yapılmış), [Node.js 18+](https://nodejs.org), Microsoft Edge (Windows'ta zaten var).

```bash
git clone https://github.com/YUSUF-CGRC/canli-tahta.git
cd canli-tahta
node kur.js
```

Claude uygulamasını **tamamen kapatıp yeniden aç** (sistem tepsisinden de çık). Chat'te yeni bir sohbet başlat, sesli modu aç ve "tahtayı açalım" de.

Kaldırmak için: `node kur.js --kaldir`

### Nasıl çalışıyor?

```
 Sen ──(sesli mod)──► Claude masaüstü uygulaması
                            │  araç çağrısı (MCP)
                            ▼
                  baglayici/server.js  ── "tahta" bağlayıcısı, bilgisayarında
                     │            │
     tahta komutları │            │ uzun çizim isteği
                     ▼            ▼
      tahta/server.js         Claude Code (arka planda, senin hesabın)
      127.0.0.1:4747            "şu konuyu anlatan SVG çiz" → ~20 sn
            │                     │
            │◄────── SVG ─────────┘
            ▼ (canlı bağlantı, SSE)
   Canlı Tahta penceresi (Edge uygulama penceresi, ekranın sağ yarısı)
```

1. **Bağlayıcı (MCP sunucusu).** `kur.js`, Claude masaüstü uygulamasının ayar dosyasına `tahta` adında bir bağlayıcı ekler. Claude uygulaması açılınca bu küçük Node programını başlatır ve onun araçlarını görür. Bağlayıcı aynı zamanda Claude'a nasıl davranacağını anlatan talimatlar verir: ne zaman tahtayı açacağı, neyi sormadan çizeceği, neyi önce teklif edeceği.
2. **Tahta sunucusu.** `tahta/server.js` sadece `127.0.0.1` adresini dinleyen, bağımlılığı olmayan bir Node sunucusudur. Çizim komutlarını alır ve açık tahta penceresine canlı bir bağlantıyla (Server-Sent Events) anında iletir. Pencere yeniden açılırsa o tahtadaki her şeyi tekrar oynatır.
3. **Tahta penceresi.** Microsoft Edge'in "uygulama" modunda, adres çubuğu olmadan açılır. İki tür içerik gösterir:
   - **Hazır SVG çizimleri:** CSS ve SMIL animasyonlu şemalar ve çizimler.
   - **Canlı tuval komutları:** Şekiller, oklar, grafikler, yörüngeler ve her karede gerçekten hesaplanan simülasyonlar (sarkaç, sürtünme, çarpışma…).
4. **Arka plan çizim yardımcısı.** Uzun bir çizimi Claude'un kendisi yazarsa konuşma o sırada durur. Bunun yerine Claude `tahta_ciz_iste` aracına kısa bir tarif verir, araç hemen döner ve Claude anlatmaya devam eder. Bağlayıcı arka planda bilgisayarındaki **Claude Code**'u çalıştırır: Sonnet modeli, araçsız, düşünme kapalı, düşük çaba. Claude Code SVG'yi yazar ve çizim yaklaşık 20 saniyede tahtaya kendiliğinden gelir. Bu sırada tahtada "hazırlanıyor" göstergesi döner.
5. **Kayıtlar.** Her yeni tahta (bir "temizle"den diğerine) `tahta/kayitlar/` klasörüne otomatik kaydedilir. **📂 Kayıtlar** düğmesiyle eskileri geri açabilirsin.

### Claude'un davranışı

| Durum | Ne yapar |
|---|---|
| "Tahtayı aç" dersen, tahtadan bahsedersen ya da sesli bir öğrenme sohbeti başlarsa | Çizim beklemeden tahtayı hemen sağ yarıda açar, açık bırakır |
| Anlatırken basit bir şema, liste, formül, birkaç kutu ve ok gerekirse | **Sormadan** çizer |
| Büyük bir animasyon ya da simülasyon konuyu gerçekten iyi anlatacaksa | Önce **teklif eder**: "Bunu senin için animasyonla göstermemi ister misin?" Onaylarsan çizer |
| Sen kendin çizim ya da animasyon istersen | Sormadan çizer |
| Uzun çizimlerde | Seni sessiz bekletmez: anlatmaya devam eder, çizim hazır olunca gelir |

### Araçlar

| Araç | Ne yapar |
|---|---|
| `tahta_ac` | Tahtayı hemen açar (ekranın sağ yarısı) ya da öne getirir |
| `tahta_ciz_iste` | Çizimi arka planda hazırlatır, hemen döner; ~20 sn içinde tahtaya gelir |
| `tahta_durum` | Arka plandaki çizim hazır mı? |
| `tahta_ciz` | Kısa, basit bir SVG'yi ya da canlı tuval komutlarını doğrudan tahtaya koyar |

### Püf noktaları

- **Başlangıç cümlesi:** "Tahtayı açalım, bana elektrik devrelerini anlat" gibi bir cümle hem tahtayı açtırır hem de görsel anlatımı başlatır.
- **Animasyon iste:** "Bunu animasyonla göster", "simülasyonunu yap", "hareket ederken görmek istiyorum" gibi ifadeler Claude'u doğrudan hareketli anlatıma yönlendirir.
- **Simülasyonla oyna:** "Sürtünme katsayısını 0,8 yap", "ipi iki katına çıkar", "üç gezegen ekle" gibi değişiklikleri sesli iste. Claude tahtayı güncelleyip farkı anlatır.
- **Eski tahtaya dön:** 📂 Kayıtlar'dan aç ve "kaldığımız yerden devam edelim" de.
- **Tam ekran:** ⛶ ile tahtayı büyüt. Ders çalışırken ikinci bir ekranda tam ekran açık bırakmak çok rahat.
- **Daha hızlı çizim:** `TAHTA_CIZIM_MODELI=haiku` ile arka plan çizimleri yaklaşık 12 saniyeye iner, ama daha sade olur. Varsayılan `sonnet` yaklaşık 20 saniye sürer ve daha detaylı çizer.
- **Çizim gelmedi mi?** Claude'a "tahta hazır mı?" de, `tahta_durum`'a bakar. Hata varsa nedenini söyler.
- **Ekran görüntüsü:** `http://127.0.0.1:4747/?mod=chat&durgun` adresi tahtanın o anki hâlini animasyonları bitmiş olarak gösterir. Paylaşmak için idealdir.
- **Kullanım limiti:** Her arka plan çizimi kısa bir Claude Code çağrısıdır ve hesabının limitinden düşer. Basit şeyleri Claude zaten doğrudan çizer.

### Ayarlar (isteğe bağlı ortam değişkenleri)

| Değişken | Varsayılan | Açıklama |
|---|---|---|
| `TAHTA_CIZIM_MODELI` | `sonnet` | Arka plan çizim modeli (`haiku` daha hızlı) |
| `TAHTA_CLAUDE` | otomatik | Claude Code'un yolu, otomatik bulunamazsa |
| `TAHTA_PORT` | `4747` | Tahta sunucusunun portu |

### Sorun giderme

| Sorun | Çözüm |
|---|---|
| Chat'te `tahta` bağlayıcısı görünmüyor | Claude'u sistem tepsisinden de çıkarak tamamen kapat ve aç. `node kur.js` çıktısındaki ayar dosyasını kontrol et |
| Tahta penceresi açılmıyor | Microsoft Edge kurulu mu? `node tahta/server.js` ile sunucuyu elle başlatıp `http://127.0.0.1:4747/?mod=chat` adresini aç |
| Arka plan çizimi hiç gelmiyor | Claude masaüstü uygulamasının **Code** sekmesini bir kez aç (Claude Code kurulsun) ya da `TAHTA_CLAUDE` ile yolu ver |
| Port 4747 dolu | `TAHTA_PORT` ile başka bir port seç |
| Sesli mod araç kullanmıyor | Sesli modun bağlayıcı desteği Claude sürümüne bağlı. Önce yazılı Chat'te dene |

### Gizlilik

- Tahta sunucusu sadece `127.0.0.1` adresini dinler, dışarıdan erişilemez. Çizim komutu göndermek özel bir istek türü gerektirir, bu yüzden başka web siteleri tahtana yazamaz.
- Kayıtlı tahtalar ve konuşmalar sadece `tahta/kayitlar/` içinde durur, hiçbir yere gönderilmez.

### Sınırlar

- Şimdilik yalnızca Windows'ta çalışıyor, pencere Edge ile açılıyor.
- Telefondaki Claude uygulaması bilgisayardaki bağlayıcıları göremediği için mobilde çalışmıyor.

---

## English

### What is it?

Talking alone isn't always enough when you're learning. **Canlı Tahta** ("Live Board") adds a visual space to Claude's voice mode: while you talk to Claude, a board stays open on the right half of your screen. As Claude explains, it sketches diagrams, writes formulas and, when it helps, shows animations or live simulations.

- Everything runs **on your own PC with your own Claude account**. No extra server, API key or cost.
- **The voice is Claude's own:** you use the Claude app's voice mode; the board itself stays silent.

### Quick install

Requirements: Windows 10/11, the [Claude desktop app](https://claude.ai/download) (signed in), [Node.js 18+](https://nodejs.org), Microsoft Edge (built into Windows).

```bash
git clone https://github.com/YUSUF-CGRC/canli-tahta.git
cd canli-tahta
node kur.js
```

**Fully quit** the Claude app (also from the system tray) and reopen it. Start a new chat, turn on voice mode and say *"let's open the board"*.

Uninstall: `node kur.js --kaldir`

> The UI and Claude's built-in instructions are in Turkish, but Claude will happily talk and label drawings in your language. Just speak to it in English.

### How it works

```
 You ──(voice mode)──► Claude desktop app
                            │  tool call (MCP)
                            ▼
                  baglayici/server.js  ── "tahta" connector, on your PC
                     │            │
      board commands │            │ long drawing request
                     ▼            ▼
      tahta/server.js         Claude Code (background, your account)
      127.0.0.1:4747            "draw an SVG explaining X" → ~20 s
            │                     │
            │◄────── SVG ─────────┘
            ▼ (live stream, SSE)
   Live Board window (Edge app window, right half of the screen)
```

1. **Connector (MCP server).** `kur.js` registers a connector called `tahta` in the Claude desktop app's config. When Claude starts, it launches this small Node program and sees its tools. The connector also gives Claude instructions: when to open the board, what to draw without asking, and what to offer first.
2. **Board server.** `tahta/server.js` is a dependency-free Node server that listens on `127.0.0.1` only. It receives drawing commands and pushes them instantly to the open board window over Server-Sent Events. If the window is reopened, it replays everything on the current board.
3. **Board window.** It opens as a Microsoft Edge "app" window with no address bar. It renders two kinds of content:
   - **Ready-made SVG drawings:** diagrams and drawings animated with CSS and SMIL.
   - **Live canvas commands:** shapes, arrows, plots, orbits and frame-by-frame simulations (pendulum, friction, collisions…).
4. **Background drawing helper.** If Claude wrote a long drawing itself, the conversation would pause. Instead, Claude gives `tahta_ciz_iste` a short description, the tool returns immediately and Claude keeps talking. In the background the connector runs **Claude Code** on your PC: Sonnet, no tools, thinking off, low effort. Claude Code writes the SVG, and the drawing appears on the board by itself in about 20 seconds. A "preparing" indicator spins on the board meanwhile.
5. **Saved boards.** Every board (from one "clear" to the next) is saved automatically in `tahta/kayitlar/`. Reopen old ones with **📂 Kayıtlar** ("Saved").

### How Claude behaves

| Situation | What it does |
|---|---|
| You say "open the board", mention the board, or a spoken learning conversation starts | Opens the board on the right half immediately, without waiting for a drawing, and keeps it open |
| A simple diagram, list, formula or a few boxes and arrows would help | Draws it **without asking** |
| A big animation or simulation would really explain the topic | **Offers first**: "Shall I show this as an animation?" Draws only if you agree |
| You ask for a drawing or animation yourself | Draws without asking |
| Long drawings | Doesn't leave you waiting in silence: keeps explaining, and the drawing arrives when it's ready |

### Tools

| Tool | What it does |
|---|---|
| `tahta_ac` | Opens the board right away (right half of the screen) or brings it to the front |
| `tahta_ciz_iste` | Prepares a drawing in the background and returns at once; it lands on the board in ~20 s |
| `tahta_durum` | Is the background drawing ready yet? |
| `tahta_ciz` | Puts a short SVG or live canvas commands on the board directly |

### Tips & tricks

- **Kick-off line:** *"Let's open the board and explain electric circuits to me"* both opens the board and starts a visual explanation.
- **Ask for motion:** *"Show this as an animation"*, *"run a simulation"*, *"I want to see it moving"* push Claude straight to an animated explanation.
- **Play with simulations:** Ask out loud: *"set the friction coefficient to 0.8"*, *"double the string length"*, *"add three planets"*. Claude updates the board and explains the difference.
- **Go back to an old board:** Open it from 📂 and say *"let's continue where we left off"*.
- **Full screen:** Use ⛶. Leaving the board full screen on a second monitor while studying works great.
- **Faster drawings:** With `TAHTA_CIZIM_MODELI=haiku`, background drawings take about 12 s instead of about 20 s, but they're simpler. The default `sonnet` is more detailed.
- **Drawing didn't arrive?** Ask *"is the board ready?"*. Claude checks `tahta_durum` and tells you the reason if something failed.
- **Screenshots:** `http://127.0.0.1:4747/?mod=chat&durgun` shows the current board with all animations finished. Perfect for sharing.
- **Usage:** Each background drawing is one short Claude Code call and counts toward your plan's usage. Simple things are drawn directly anyway.

### Settings (optional environment variables)

| Variable | Default | Meaning |
|---|---|---|
| `TAHTA_CIZIM_MODELI` | `sonnet` | Model for background drawings (`haiku` is faster) |
| `TAHTA_CLAUDE` | auto | Path to Claude Code if it isn't found automatically |
| `TAHTA_PORT` | `4747` | Board server port |

### Troubleshooting

| Problem | Fix |
|---|---|
| The `tahta` connector doesn't show up | Fully quit Claude (system tray too) and reopen. Check the config file printed by `node kur.js` |
| The board window doesn't open | Is Microsoft Edge installed? Start `node tahta/server.js` manually and open `http://127.0.0.1:4747/?mod=chat` |
| Background drawings never arrive | Open the Claude desktop app's **Code** tab once (installs Claude Code), or set `TAHTA_CLAUDE` |
| Port 4747 is busy | Pick another port with `TAHTA_PORT` |
| Voice mode doesn't use tools | Connector support in voice mode depends on your Claude version. Try typed Chat first |

### Privacy

- The board server listens on `127.0.0.1` only and is unreachable from outside. Sending drawing commands requires a special request type, so other websites can't write to your board.
- Saved boards and conversations stay in `tahta/kayitlar/` and are never sent anywhere.

### Limitations

- Windows only for now (the window opens with Edge).
- The Claude mobile app can't see connectors on your PC, so it doesn't work on phones.

---

## Klasörler · Folders

```
tahta/        board server (Node, no dependencies) + board page
baglayici/    MCP connector for the Claude desktop app (no dependencies)
kur.js        adds / removes the connector in Claude's config
docs/         example images
```

## Lisans · License

[MIT](LICENSE)
