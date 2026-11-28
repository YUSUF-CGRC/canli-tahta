# Canlı Tahta

**Claude ile sesli konuşurken yanında açık duran bir tahta.** Claude bir konuyu anlatırken şema çizer, formül yazar, animasyon ve simülasyonla gösterir. Sen konuşursun, o hem anlatır hem çizer.

Öğrenirken sadece konuşmak her zaman yetmiyor. Canlı Tahta, Claude'un sesli moduna bir görsel alan ekler. Her şey kendi bilgisayarında, kendi Claude hesabınla çalışır.

*A live whiteboard that sits next to Claude's voice mode: while you talk, Claude draws diagrams, animations and simulations on it. Runs entirely on your own PC with your own Claude account. (Windows, Turkish UI.)*

## Örnekler

| | |
|---|---|
| ![Devre elemanları: pil, anahtar, lamba; seri ve paralel bağlama](docs/ornekler/devre.png) | ![Güneş sistemi: Dünya Güneş'in, Ay Dünya'nın etrafında döner](docs/ornekler/gunes-sistemi.png) |
| **Devre elemanları**: arka planda yaklaşık 20 saniyede çizildi | **Güneş sistemi**: yörüngeler canlı döner |
| ![Basit sarkaç simülasyonu](docs/ornekler/sarkac.png) | ![Fikirden ürüne akış şeması](docs/ornekler/akis-semasi.png) |
| **Sarkaç**: gerçek fizikle anlık hesaplanan simülasyon | **Akış şeması**: anlatırken kendiliğinden çizilen şema |

## Nasıl çalışır?

```
Sen (Claude'un sesli modu / Chat)
        │  konuşursun
        ▼
Claude masaüstü uygulaması ──► "tahta" bağlayıcısı (bilgisayarında, MCP)
                                      │
                                      ├─► yerel tahta sunucusu  127.0.0.1:4747
                                      │          │
                                      │          ▼
                                      │   Canlı Tahta penceresi (ekranın sağ yarısı)
                                      │
                                      └─► çizim yardımcısı: bilgisayarındaki Claude Code
                                          (senin hesabın, Sonnet, ~20 sn, arka planda)
```

- **Tahta hemen açılır.** "Tahtayı aç" dediğinde ya da sesli bir öğrenme sohbeti başladığında Claude tahtayı ekranın sağ yarısında açar ve açık bırakır.
- **Basit şemaları sormadan çizer.** Akış şeması, kısa karşılaştırma, formül, birkaç kutu ve ok.
- **Büyük animasyon ve simülasyonları önce teklif eder.** Önemli anlarda "Bunu senin için animasyonla göstermemi ister misin?" diye sorar, onaylarsan çizer.
- **Seni bekletmez.** Uzun çizimleri arka planda bir yardımcıya hazırlatır. Claude anlatmaya devam ederken tahtada "hazırlanıyor" göstergesi döner, çizim hazır olunca kendiliğinden gelir.
- **Tahtalar kaydedilir.** Sağ üstteki **📂 Kayıtlar** ile eski tahtaları geri açabilirsin. **⛶ Tam ekran** ile büyütebilirsin.
- **Ses Claude'un kendisinden gelir.** Tahta ayrıca konuşmaz.

## Gerekenler

- Windows 10 / 11
- [Claude masaüstü uygulaması](https://claude.ai/download), hesabına giriş yapılmış
- [Node.js](https://nodejs.org) 18 ya da üstü
- Microsoft Edge (Windows'ta zaten var)
- Arka plan çizimleri için Claude Code. Claude masaüstü uygulamasının **Code** sekmesini bir kez açman yeterli; ayrı kurulu `claude` komutu da olur. Yoksa Claude çizimleri kendisi doğrudan yapar, sadece daha yavaş olur.

## Kurulum

```bash
git clone https://github.com/YUSUF-CGRC/canli-tahta.git
cd canli-tahta
node kur.js
```

Sonra Claude masaüstü uygulamasını **tamamen kapatıp yeniden aç**. Chat'te yeni bir sohbet başlat, bağlayıcılar listesinde **tahta** görünmeli. Sesli modu açıp "tahtayı açalım, bana … anlat" demen yeterli.

`kur.js`, Claude'un ayar dosyasına sadece `tahta` bağlayıcısını ekler. Önce eski dosyanın `.yedek` kopyasını alır, diğer ayarlara dokunmaz.

### Kaldırma

```bash
node kur.js --kaldir
```

## Araçlar (Claude'un kullandığı)

| Araç | Ne yapar |
|---|---|
| `tahta_ac` | Tahtayı hemen açar (ekranın sağ yarısı) ya da öne getirir |
| `tahta_ciz_iste` | Çizimi arka planda hazırlatır, hemen döner; çizim ~20 sn içinde tahtaya gelir |
| `tahta_durum` | Arka plandaki çizim hazır mı? |
| `tahta_ciz` | Kısa, basit bir SVG'yi doğrudan tahtaya koyar |

## Ayarlar (isteğe bağlı)

| Ortam değişkeni | Varsayılan | Açıklama |
|---|---|---|
| `TAHTA_CIZIM_MODELI` | `sonnet` | Arka plan çizimlerinin modeli. `haiku` daha hızlı ama daha sade çizer |
| `TAHTA_CLAUDE` | otomatik | Claude Code'un yolu, otomatik bulunamazsa |
| `TAHTA_PORT` | `4747` | Tahta sunucusunun portu |

## Gizlilik ve kullanım

- Her şey senin bilgisayarında çalışır. Tahta sunucusu sadece `127.0.0.1` adresini dinler, dışarıdan erişilemez.
- Arka plan çizimleri senin Claude hesabınla yapılır ve kullanım limitinden düşer. Her çizim kısa bir Claude Code çağrısıdır.
- Kayıtlı tahtalar `tahta/kayitlar/` klasöründe durur, hiçbir yere gönderilmez.

## Klasörler

```
tahta/        tahta sunucusu (Node, bağımlılık yok) + tahta sayfası
baglayici/    Claude masaüstü için MCP bağlayıcısı (bağımlılık yok)
kur.js        bağlayıcıyı Claude'a ekler / kaldırır
docs/         örnek görseller
```

## Sınırlar

- Şimdilik yalnızca Windows'ta çalışıyor; pencere Microsoft Edge ile açılıyor.
- Telefondaki Claude uygulaması bilgisayardaki bağlayıcıları göremiyor, bu yüzden mobilde çalışmıyor.
- Sesli modun bağlayıcıları kullanabilmesi Claude uygulamasının sürümüne bağlı.

## Lisans

[MIT](LICENSE)
