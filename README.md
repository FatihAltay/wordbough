<img src="ortak/logo.svg" width="64" alt="">

# Wordbough

**Dallanan diyaloglu hikâye ve oyun senaryosu yazmak için ücretsiz, açık kaynak masaüstü uygulaması.**
*Free, open-source desktop app for writing stories and game scripts with branching dialogue.* ([English below](#english))

**[⬇ İndir / Download (Windows)](../../releases/latest)** · Hesap yok · İnternet gerekmez · Telemetri yok · Türkçe / English

![Wordbough: sayfa, dallar paneli ve düğümler](docs/ekran-ana.png)

Wordbough, Word gibi ama çok daha sade bir yazı alanıdır. Bir konuşmanın dallanmasını istediğin yerde
**+ Diyalog**'a basarsın: "o bunu derse şu olur, öbürünü derse bu olur" diye ilerleyen dalları sağdaki panelde
**düğümlerle** kurarsın (DaVinci Resolve'un Color düğümleri ya da Unreal Blueprint gibi), kâğıtta da yorum
zincirleri gibi iç içe görünürler. Her şey senin bilgisayarında çalışır.

## Öne çıkanlar

- **Düğüm editörü:** çıkıştaki noktayı sürükle, bir düğüme bırak = bağla; boşluğa bırak = yeni düğüm. Yollar ayrılır, istersen tek yerde buluşur, istersen ayrı sonlarla biter.
- **Kâğıtta iç içe görünüm:** her seçenek bir öncekinin altında, renkli ince çizgilerle. Word ve PDF çıktısında da öyle.
- **Üç yerde yedek:** her belge uygulamanın klasörüne ve seçtiğin iki yedek klasörüne birden kaydedilir; biri silinse ya da bozulsa öbüründen kendiliğinden geri gelir. Her belge tek, düz bir dosyadır.
- **Word ve PDF** çıktısı, **Word'den** belge açma, istediğin yere **Kaydet…**
- **Oyun diyalogları:** karakterler, yüz ifadeleri, hikâye değişkenleri, oyun komutları (yürü, bak, bekle… kendi oyununun ayar dosyasından), koşullar.
- **Dene:** konuşmayı oyundaki gibi koyu kutu, isim etiketi ve 96×96 piksel portreyle ya da sohbet gibi oynat.
- **Oyun projesine bağlantı:** bir diyaloğu `.dialogue` dosyasına bağla (Dialogue Manager biçimi); değişiklikler iki yönlü aktarılır. Açıp kaydedilen dosyalar bayt bayt aynı kalır.
- **Bilgisayardaki bütün yazı tipleri**, varsayılan Times New Roman 12; karanlık ve aydınlık tema.

| Oyundaki gibi önizleme | Kâğıtta iç içe dallar |
|---|---|
| ![Oyun kutusu önizlemesi](docs/ekran-oyun.png) | ![Kâğıttaki dallar](docs/ekran-kagit.png) |

## Kurulum

1. [Releases](../../releases/latest) sayfasından `Wordbough Setup ….exe` dosyasını indir ve çalıştır. Kurulacağı klasörü seçebilirsin.
   Windows "Bilinmeyen yayımcı" uyarısı verirse **Ek bilgi → Yine de çalıştır** de (uygulama henüz imzalı değil).
2. İlk açılışta dili ve **belgelerin nerede duracağını** seçersin:
   - **Uygulama**: belgelerin asıl yeri (Windows'un uygulama verisi klasörü).
   - **1. yedek**: önerilen yer `Belgeler\Wordbough Yedekleri`.
   - **2. yedek**: önerilen yer `Masaüstü\Wordbough Yedek`.
   - **Değiştir** ile başka bir yer seçebilirsin, ör. bir USB bellek. Yedek yerlerini ve dili sonradan **⚙ Ayarlar**'dan değiştirebilirsin.

## Yedekler nasıl çalışır?

- Yazarken belge kendiliğinden kaydedilir. Üst çubukta *"Kaydedildi 21:30 · 3 yerde"* yazar.
- Her belge tek bir dosyadır: **`Belgenin adı.wordbough`** (okunaklı JSON). Bu dosya üç klasörde de aynıdır.
- Asıl kopya silinir ya da bozulursa, belge açılınca **en yeni sağlam yedekten kendiliğinden** geri gelir.
- Uygulamayı silip yeniden kursan bile ilk açılışta eski yedekleri bulur ve belgeleri geri getirir.
- **Elle geri getirmek:** yedek klasöründeki `.wordbough` dosyasını kopyalayıp uygulamanın klasörüne ya da başka bir yedek klasörüne yapıştır. Ya da çift tıkla.
- Yedek klasörlerindeki `eski` klasöründe her belgenin **son 10 kaydı** tarihleriyle durur (⚙ **Ayarlar → Eski sürümler**). Silinen belgeler `cop` klasörüne taşınır.

## Yazmak

- Biçim çubuğu: **Normal**, **Başlık 1–3**, **Alıntı**, yazı tipi, punto, kalın, italik, altı çizili, üstü çizili, renk, hizalama, listeler, sahne ayracı (✱).
- Soldaki **İçindekiler** başlıkları ve diyalogları listeler.
- Kısayollar: **Ctrl+S** kaydet, **Ctrl+D** Dallar panelini aç/kapat, **Ctrl+B / I / U**, **Ctrl+Z** geri al.

## Dallanan diyaloglar

1. Kâğıtta diyaloğun olacağı yere tıkla, **+ Diyalog**'a bas. Sağda **Dallar** paneli açılır.
2. Her kutu bir **düğüm**dür. Alttaki alanda seçili düğümün cümlelerini yazarsın: **kim** konuşuyor (boş = anlatıcı), **ne** diyor, hangi **ifade**yle.
3. **+ Seçenek** oyuncunun seçeceği cevapları, **+ Koşul** "Eğer … ise / Değilse" dallarını ekler. Her biri düğümün altında bir **çıkış** olur.
4. **Bağlamak:** çıkışın altındaki **● noktayı** sürükle: bir düğüme bırak → bağlanır; boşluğa bırak → yeni düğüm açılır. Birden fazla çıkışı aynı düğüme bağlarsan yollar orada buluşur.
5. Çıkışın üstüne gelince **■** konuşmayı orada bitirir, **×** çıkışı siler.
6. **▶ Dene** konuşmayı **Oyun** (koyu kutu, isim, portre) ya da **Sohbet** olarak oynatır.
7. **Uyarılar** (en altta): olmayan bir düğüme bağlantı, bilinmeyen karakter, anlatıcı satırında `: ` gibi sorunlar; tıklayınca satıra gider.

## Oyun diyalogları: ayarlar, komutlar, portreler

Paneldeki **Ayarlar** her belgenin kendi ayarıdır:

- **Karakterler**, **İfadeler**, **Değişken öneki** (`hikaye` → `hikaye.kapi_acildi`).
- **Portreler**: portre klasörü. Dosya adları `karakter_ifade.png`, **96×96 piksel**, şeffaf arka plan (ör. `kuzgun_mutlu.png`; Türkçe harfsiz, küçük harfle). İfadenin resmi yoksa `karakter_normal.png`, o da yoksa renkli bir yer tutucu.
- **Ayar dosyasından al…**: oyununun ayar dosyasından karakterleri, ifadeleri, portre klasörünü ve **komutları** alır. Biçimi için [`ornekler/ornek-ayar.json`](ornekler/ornek-ayar.json)'a bak.

Satırlarda **+ Değişken** (oyun bir şeyi hatırlasın) ve **+ Komut** (ayar dosyasındaki komutlar; her bilgi için uygun kutu çıkar) vardır.

## Oyun projesiyle birlikte kullanmak

- **Bağla → .dialogue dosyasına bağla…**: projede bir `.dialogue` dosyası seç ya da yeni bir ad yaz. Burada değiştirdiğin her şey o dosyaya yazılır; dosya başka bir programda değişirse yeni hâli buraya gelir.
- **Bağla → .dialogue dosyası al…**: bir `.dialogue` dosyasını belgeye diyalog olarak ekler ve bağlar.
- Her düğüm dosyada bir başlıktır (`~ dugum_adi`); oyundaki karakterin konuşma başlığına başlangıç düğümünün adı yazılır.

| Desteklenen biçim | Uzantı |
|---|---|
| Dialogue Manager | `.dialogue` |

## Geliştirenler için

```
ana/ana.js              Electron ana süreci: pencere, dosyalar, Word/PDF, dosya bağlantıları
ana/depo.js             belgeler ve yedekler (Electron'dan bağımsız)
ana/disa-aktar.js       Word (.docx) üretimi
ana/onyukle.js          arayüzün kullanabildiği tek kapı (window.masa)
ana/paketle.js          Windows kurulum programı (ad ve kimlik ortak/kimlik.js'ten)
arayuz/                 sayfa, görünüş, Dallar paneli
ortak/kimlik.js         uygulamanın adı, belge uzantısı (ad yalnız burada)
ortak/dil.js            arayüz dili; ortak/diller/<kod>.js sözlükleri
ortak/cekirdek.js       biçimden bağımsız diyalog modeli, düzenleme, düğüm grafiği
ortak/bicimler/         diyalog dosya biçimleri (dialogue.js); her biri C.bicimKaydet() ile kaydolur
ortak/dal-agaci.js      düğümleri kâğıttaki iç içe görünüme çevirir
```

- **Yeni dil:** `ortak/diller/en.js`'i kopyala, çevir, `Dil.sozlukEkle("kod", "Ad", …)` ile kaydet; `arayuz/index.html`'e ve `ana/ana.js`'e birer satır ekle. `npm test` eksik çevirileri gösterir.
- **Yeni diyalog biçimi** (Ink, Yarn, JSON…): `ortak/bicimler/dialogue.js`'i örnek al; `kimlik`, `ad`, `uzantilar`, `satirCozumle`, `satirUret`, `yeniDosya` (isteğe bağlı `incele`, `belgeOku`/`belgeYaz`) ver.

```
npm install                    # bir kez
npm run baslat                 # uygulamayı aç
npm test                       # yedekler, dal ağacı, .dialogue gidiş-dönüş, biçimler, diller
node test/arayuz_testi.js      # uygulamayı açıp kullanıcı gibi dener (Türkçe ve İngilizce)
node test/ekran_goruntusu.js   # docs/ içindeki ekran görüntüleri
npm run paketle                # dist/ içine Windows kurulum programı
```

Lisans: [GPL-3.0](LICENSE). Kullanılan açık kaynak paketler: Electron, docx, mammoth, electron-builder.

---

<a id="english"></a>

## English

Wordbough is a simple, Word-like writing app for stories and game scripts whose conversations **branch**.
Where a conversation should branch, press **+ Dialogue**: you build the branches as **nodes** in the panel on the right
(think DaVinci Resolve's color nodes or Unreal Blueprints), and on the page they appear nested, like a comment thread.
Everything runs on your computer: no account, no internet, no telemetry.

**Highlights**

- **Node editor:** drag an output dot onto a node to connect it, or onto empty space to create a new node. Paths can split, meet again, or end separately.
- **Nested view on the page**, also in Word and PDF exports.
- **Three copies of every document:** the app folder plus two backup folders you choose. If one copy is deleted or damaged, it is restored from another automatically. Each document is a single plain file (`.wordbough`, readable JSON); the last 10 saves are kept.
- **Word and PDF export**, **Word import**, **Save as…** anywhere.
- **Game dialogue:** characters, facial expressions, story variables, conditions and your game's own commands (walk, look, wait…) loaded from a settings file — see [`ornekler/ornek-ayar.json`](ornekler/ornek-ayar.json).
- **Play** the conversation in a game-style dialogue box with name tag and 96×96 px portraits, or as a chat.
- **Game project link:** link a dialogue to a `.dialogue` file (Dialogue Manager format); changes sync both ways, and files you open and save stay byte-for-byte identical.
- **All installed fonts** (default Times New Roman 12), dark and light themes, **Turkish and English** interface.

**Install:** download `Wordbough Setup ….exe` from [Releases](../../releases/latest) and run it. Windows may warn about an unknown publisher because the app is not code-signed yet: choose **More info → Run anyway**. On first launch you pick the language and the two backup folders (defaults: `Documents\Wordbough Backups` and `Desktop\Wordbough Backup`).

**Develop:** `npm install`, `npm run baslat` (start), `npm test`, `npm run paketle` (build the Windows installer). Source code identifiers and comments are in Turkish; the interface text lives in `ortak/diller/`.

![Light theme](docs/ekran-aydinlik.png)

License: [GPL-3.0](LICENSE).
