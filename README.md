<img src="ortak/logo.svg" width="64" alt="">

# Wordbough

**Dallanan diyaloglu hikâye ve oyun senaryosu yazmak için ücretsiz, açık kaynak masaüstü uygulaması.**
*Free, open-source desktop app for writing stories and game scripts with branching dialogue.* ([English below](#english))

**[⬇ İndir / Download (Windows)](../../releases)** · Hesap yok · İnternetsiz çalışır · Telemetri yok · Türkçe / English

![Wordbough: sayfa, dallar paneli ve düğümler](docs/ekran-ana.png)

Wordbough, Word gibi ama çok daha sade bir yazı alanıdır. Bir konuşmanın dallanmasını istediğin yerde
**+ Diyalog**'a basarsın: "o bunu derse şu olur, öbürünü derse bu olur" diye ilerleyen dalları sağdaki panelde
**düğümlerle** kurarsın, kâğıtta da iç içe görünürler. Her şey senin bilgisayarında çalışır.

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

1. [Releases](../../releases) sayfasından `Wordbough-Setup-….exe` dosyasını indir ve çalıştır. Kurulacağı klasörü seçebilirsin.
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
- Biçim kısayolları: **Ctrl+B / I / U**, **Ctrl+Z** geri al. Diğer kısayollar aşağıda.

## Dallanan diyaloglar

1. Kâğıtta diyaloğun olacağı yere tıkla, **+ Diyalog**'a bas. Sağda **Dallar** paneli açılır.
2. Her kutu bir **düğüm**dür. Alttaki alanda seçili düğümün cümlelerini yazarsın: **kim** konuşuyor (boş = anlatıcı), **ne** diyor, hangi **ifade**yle.
3. **+ Seçenek** oyuncunun seçeceği cevapları, **+ Koşul** "Eğer … ise / Değilse" dallarını ekler. Her biri düğümün altında bir **çıkış** olur.
4. **Bağlamak:** çıkışın altındaki **● noktayı** sürükle: bir düğüme bırak → bağlanır; boşluğa bırak → yeni düğüm açılır. Birden fazla çıkışı aynı düğüme bağlarsan yollar orada buluşur.
5. Çıkışın üstüne gelince **■** konuşmayı orada bitirir, **×** çıkışı siler.
6. **▶ Dene** konuşmayı **Oyun** (koyu kutu, isim, portre) ya da **Sohbet** olarak oynatır.
7. **Uyarılar** (en altta): olmayan bir düğüme bağlantı, bilinmeyen karakter, anlatıcı satırında `: ` gibi sorunlar; tıklayınca satıra gider.

## Kısayollar

Hepsi **⚙ Ayarlar → Kısayollar**'dan değiştirilebilir: atamaya tıkla, yeni tuşa bas ya da fareyle aynı düğmenin üstünde yap. Aynı atama başka bir eylemdeyse oradan kaldırılır.

| Eylem | Varsayılan |
|---|---|
| Kaydet | Ctrl + S |
| Dallar panelini aç/kapat | Ctrl + D |
| Diyalog ekle | Ctrl + Shift + D |
| Yeni düğüm | Ctrl + Shift + N |
| Seçili düğümü sil | Delete |
| Seçili düğümden dene | F5 |
| Hepsini sığdır | Ctrl + 0 |
| Temayı değiştir | Ctrl + Shift + L |
| Düğümden sürükle: bağlı yeni düğüm (bir düğüme bırakırsan ona bağlar) | Sağ tık + sürükle |
| Düğümü çoğalt | Ctrl + sol tık |
| Düğümden dene | Ctrl + sağ tık |
| Boşlukta yeni düğüm | Çift tık |

Düz sol tık seçmek, taşımak ve kaydırmak için ayrılmıştır.

## Güncellemeler

Wordbough yeni sürümleri kendiliğinden denetler ve arka planda indirir; hazır olunca üst çubukta **Güncelle** düğmesi çıkar. Basınca belge kaydedilir ve uygulama yeniden başlayıp güncellenir (basmazsan bir sonraki kapanışta kurulur). **⚙ Ayarlar → Güncellemeler**'den kapatabilir ya da **Şimdi denetle** diyebilirsin. Uygulamanın internete çıktığı tek yer burasıdır ([PRIVACY.md](PRIVACY.md)).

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
npm run paketle                # dist/ içine Windows kurulum programı ve latest.yml
node test/guncelleme_testi.js  # paketlenmiş uygulamada otomatik güncellemeyi yerel bir sunucuyla dener
```

Yeni sürüm yayımlarken Releases'e üç dosya birden yüklenir: `.exe`, `.exe.blockmap`, `latest.yml`.

Lisans: [GPL-3.0](LICENSE). Kullanılan açık kaynak paketler: Electron, docx, mammoth, electron-builder, electron-updater.

---

<a id="english"></a>

## English

**A free, open-source desktop app for writing stories and game scripts with branching dialogue.**

**[⬇ Download (Windows)](../../releases)** · No account · Works offline · No telemetry · Turkish / English

Wordbough is a writing space like Word, only much simpler. Wherever you want a conversation to branch, press
**+ Dialogue**: you build the branches that go "if they say this, that happens; if they say the other, this happens"
as **nodes** in the panel on the right, and they appear nested on the page. Everything runs on your computer.

### Highlights

- **Node editor:** drag the dot under an output and drop it on a node to connect, or on empty space to create a new node. Paths split; if you like they meet again in one place, or end separately.
- **Nested view on the page:** each choice sits under the previous one, with thin colored lines. Word and PDF exports look the same.
- **Backups in three places:** every document is saved to the app folder and to two backup folders you choose at the same time; if one is deleted or damaged, it comes back from another automatically. Each document is a single plain file.
- **Word and PDF** export, opening documents **from Word**, **Save as…** anywhere you like.
- **Game dialogue:** characters, facial expressions, story variables, game commands (walk, look, wait… from your game's own settings file), conditions.
- **Play:** run the conversation in a game-style dark box with a name tag and a 96×96 pixel portrait, or as a chat.
- **Game project link:** link a dialogue to a `.dialogue` file (Dialogue Manager format); changes sync both ways. Files you open and save stay byte-for-byte identical.
- **All fonts on your computer**, Times New Roman 12 by default; dark and light themes.

| Game-style preview | Nested branches on the page |
|---|---|
| ![Game box preview](docs/ekran-oyun.png) | ![Branches on the page](docs/ekran-kagit.png) |

### Installation

1. Download `Wordbough-Setup-….exe` from the [Releases](../../releases) page and run it. You can choose the install folder.
   If Windows shows an "Unknown publisher" warning, choose **More info → Run anyway** (the app is not code-signed yet).
2. On first launch you choose the language and **where your documents live**:
   - **App**: the main place for documents (Windows' app data folder).
   - **Backup 1**: suggested `Documents\Wordbough Backups`.
   - **Backup 2**: suggested `Desktop\Wordbough Backup`.
   - Use **Change** to pick another place, e.g. a USB stick. You can change the backup folders and the language later in **⚙ Settings**.

### How backups work

- Documents save themselves while you write. The top bar shows *"Saved 21:30 · 3 places"*.
- Each document is a single file: **`Document name.wordbough`** (readable JSON). The file is identical in all three folders.
- If the main copy is deleted or damaged, opening the document brings it back **from the newest intact backup automatically**.
- Even if you uninstall and reinstall the app, the first launch finds the old backups and brings your documents back.
- **Restoring by hand:** copy the `.wordbough` file from a backup folder and paste it into the app folder or another backup folder. Or just double-click it.
- The `eski` (earlier) folder inside each backup folder keeps the **last 10 saves** of every document with their dates (⚙ **Settings → Earlier versions**). Deleted documents are moved to the `cop` (trash) folder.

### Writing

- Format bar: **Normal**, **Heading 1–3**, **Quote**, font, size, bold, italic, underline, strikethrough, color, alignment, lists, scene break (✱).
- **Contents** on the left lists the headings and dialogues.
- Formatting shortcuts: **Ctrl+B / I / U**, **Ctrl+Z** undo. Other shortcuts are listed below.

### Branching dialogue

1. Click where the dialogue should go on the page and press **+ Dialogue**. The **Branches** panel opens on the right.
2. Each box is a **node**. In the area below you write the selected node's lines: **who** speaks (empty = narrator), **what** they say, and with which **expression**.
3. **+ Choice** adds answers the player can pick, **+ Condition** adds "If … / Else" branches. Each one becomes an **output** under the node.
4. **Connecting:** drag the **● dot** under an output: drop it on a node → connected; drop it on empty space → a new node opens. If you connect several outputs to the same node, the paths meet there.
5. Hovering an output shows **■**, which ends the conversation there, and **×**, which deletes the output.
6. **▶ Play** runs the conversation as **Game** (dark box, name, portrait) or **Chat**.
7. **Warnings** (at the bottom): a connection to a node that does not exist, an unknown character, a `: ` in a narrator line and similar problems; click one to jump to the line.

### Shortcuts

All of them can be changed in **⚙ Settings → Shortcuts**: click a shortcut, then press the new key or perform the mouse action on the same button. If another action already uses it, it is removed from that action.

| Action | Default |
|---|---|
| Save | Ctrl + S |
| Show/hide the Branches panel | Ctrl + D |
| Add dialogue | Ctrl + Shift + D |
| New node | Ctrl + Shift + N |
| Delete the selected node | Delete |
| Play from the selected node | F5 |
| Fit everything | Ctrl + 0 |
| Switch theme | Ctrl + Shift + L |
| Drag from a node: new connected node (drop on a node to connect to it) | Right click + drag |
| Duplicate node | Ctrl + left click |
| Play from node | Ctrl + right click |
| New node on empty space | Double click |

A plain left click is reserved for selecting, moving and panning.

### Updates

Wordbough checks for new versions on its own and downloads them in the background; when one is ready, an **Update** button appears in the top bar. Pressing it saves your document and restarts the app to update (if you don't, it installs the next time you close the app). You can turn this off or press **Check now** in **⚙ Settings → Updates**. This is the only time the app goes online ([PRIVACY.md](PRIVACY.md)).

### Game dialogue: settings, commands, portraits

**Settings** in the panel belong to each document:

- **Characters**, **Expressions**, **Variable prefix** (`hikaye` → `hikaye.gate_opened`).
- **Portraits**: the portrait folder. File names are `character_expression.png`, **96×96 pixels**, transparent background (e.g. `raven_happy.png`; lowercase, without accented letters). If there is no image for the expression, `character_normal.png` is used, and if that is missing too, a colored placeholder.
- **Import from settings file…**: takes the characters, expressions, portrait folder and **commands** from your game's settings file. See [`ornekler/ornek-ayar.json`](ornekler/ornek-ayar.json) for the format.

Lines also offer **+ Variable** (the game remembers something) and **+ Command** (the commands from the settings file; each value gets a suitable field).

### Using it with a game project

- **Link → Link to a .dialogue file…**: choose a `.dialogue` file in your project or type a new name. Everything you change here is written to that file; if the file changes in another program, the new version comes back here.
- **Link → Import a .dialogue file…**: adds a `.dialogue` file to the document as a dialogue and links it.
- Each node is a heading in the file (`~ node_name`); the name of the start node goes into your game character's dialogue title.

| Supported format | Extension |
|---|---|
| Dialogue Manager | `.dialogue` |

### For developers

```
ana/ana.js              Electron main process: window, files, Word/PDF, file links
ana/depo.js             documents and backups (independent of Electron)
ana/disa-aktar.js       Word (.docx) generation
ana/onyukle.js          the only gateway the interface can use (window.masa)
ana/paketle.js          Windows installer (name and identity from ortak/kimlik.js)
arayuz/                 page, styles, Branches panel
ortak/kimlik.js         the app's name and document extension (the name lives only here)
ortak/dil.js            interface language; dictionaries in ortak/diller/<code>.js
ortak/cekirdek.js       format-independent dialogue model, editing, node graph
ortak/bicimler/         dialogue file formats (dialogue.js); each registers itself with C.bicimKaydet()
ortak/dal-agaci.js      turns nodes into the nested view on the page
```

- **New language:** copy `ortak/diller/en.js`, translate it, register it with `Dil.sozlukEkle("code", "Name", …)`, and add one line each to `arayuz/index.html` and `ana/ana.js`. `npm test` lists missing translations.
- **New dialogue format** (Ink, Yarn, JSON…): use `ortak/bicimler/dialogue.js` as the example; provide `kimlik`, `ad`, `uzantilar`, `satirCozumle`, `satirUret`, `yeniDosya` (optionally `incele`, `belgeOku`/`belgeYaz`).

```
npm install                    # once
npm run baslat                 # start the app
npm test                       # backups, branch tree, .dialogue round trip, formats, languages
node test/arayuz_testi.js      # opens the app and uses it like a person would (Turkish and English)
node test/ekran_goruntusu.js   # the screenshots in docs/
npm run paketle                # Windows installer and latest.yml into dist/
node test/guncelleme_testi.js  # tests auto-update in the packaged app against a local server
```

Source code identifiers and comments are in Turkish; all interface text lives in `ortak/diller/`.

When publishing a new version, upload three files to the release: the `.exe`, the `.exe.blockmap` and `latest.yml`.

License: [GPL-3.0](LICENSE). Open-source packages used: Electron, docx, mammoth, electron-builder, electron-updater.
