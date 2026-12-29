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
- Yedek klasörlerindeki `eski` klasöründe her belgenin eski sürümleri tarihleriyle durur: **son 10 kayıt**, son bir gün için saatte bir, son bir ay için günde bir (⚙ **Ayarlar → Eski sürümler**). Silinen belgeler `cop` klasörüne taşınır.
- Eski bir sürüme tıklayınca **şimdiki hâliyle yan yana** gösterilir; değişen paragraflar, diyalog satırları ve sözcükler işaretlidir. Oradan **Ayrı belge olarak aç** ya da **Bu sürüme dön** (şimdiki hâl önce *"… (dönmeden önce)"* adıyla ayrı bir belge olarak saklanır).

## Yazmak

- **Açılış ekranı**: uygulama açılınca boş belge, örnek belge, dosya ya da Word belgesi açma ve son belgeler (küçük sayfa önizlemeleriyle) görünür. Logoya tıklayınca yeniden açılır; **Açılışta bu ekranı göster** kapatılırsa uygulama son belgeyle açılır.
- Biçim çubuğu: **Normal**, **Başlık 1–3**, **Alıntı**, yazı tipi, punto, kalın, italik, altı çizili, üstü çizili, renk, hizalama, listeler, sahne ayracı (✱).
- Soldaki **İçindekiler** başlıkları ve diyalogları listeler.
- Biçim kısayolları: **Ctrl+B / I / U**, **Ctrl+Z** geri al. Diğer kısayollar aşağıda.
- **Bul ve değiştir** (**Ctrl+F** / **Ctrl+H**): kâğıtta ve bütün diyaloglardaki cümlelerde, seçeneklerde birlikte arar. Karakter adları, koşullar ve bağlantılar aranmaz; I/ı/İ/i aynı harf sayılır. Kalın ya da eğik yazıyla bölünmüş kelimeler de bulunur. **Tümü**'nden sonra çubuktaki **Geri al** kâğıttaki ve diyaloglardaki bütün değişiklikleri birden geri alır. Kâğıttaki değişiklikler tek **Ctrl+Z** ile de geri gelir. Bir diyalogdaki değişiklik, o diyalog panelde açılınca **↶** düğmesiyle de geri alınır. Diyalog cümlelerinde yeni yazı `=>`, `[` ya da `]` içeremez (oyunda atlama ve etiket demektir); öyle bir değiştirme yalnız kâğıtta yapılır.
- **Sekmeler**: açtığın belgeler üstte sekme olarak durur. Tıklayınca o belgeye geçilir. **+** ya da **Ctrl+T** yeni belge açar. **×**, orta tık ya da **Ctrl+W** sekmeyi kapatır; belge silinmez. **Ctrl+Tab** / **Ctrl+Shift+Tab** sekmeler arasında gezer. Sekmeler sürüklenerek sıralanır ve uygulama yeniden açılınca geri gelir.
- **Tarifle ara** (**Ctrl+Shift+F** ya da soldaki **Tarifle ara…**): tam kelimeleri hatırlamadığın bir olayı anlatırsın, örneğin "anahtarı paspasın altında bulduğu yer". Bütün belgelerdeki paragraflar ve diyalog düğümleri benzerliğe göre sıralanır; tıklayınca ya da Enter'a basınca oraya gidilir. Ekler, kelime sırası, yazım hataları ve Türkçe harf kullanılıp kullanılmaması önemli değildir. İnternet gerekmez.
- **Konuşanı seç** (cümle yazarken **Tab**): konuşanların listesi açılır, son zamanlarda en çok kullanılan en üstte. **↑↓** ve **Enter**, sıra numarası ya da fareyle seçilir. Harf yazmak listeyi süzer, listede olmayan bir ad yazılırsa yeni karakter olarak eklenir. Tuş, Ayarlar > Kısayollar'dan değiştirilebilir.
- **Senaryo**: paragraf türü listesinin **Senaryo** bölümünde sinema senaryosu öğeleri var: **Sahne**, **Eylem**, **Karakter**, **Parantez**, **Diyalog**, **Geçiş**. Kısayolları **Ctrl+1 … Ctrl+6**, normal yazıya dönmek **Ctrl+7**. Senaryo öğeleri Courier ile, senaryo girintileriyle yazılır; sahne, karakter ve geçiş büyük harfle görünür. Sahneler İçindekiler'de listelenir.
  - **Enter** satır sonunda sıradaki öğeye geçer: sahneden eyleme, karakterden diyaloğa, diyalogdan yeni karaktere. Boş öğede Enter eylem yapar, boş eylemde Enter normal yazıya döner.
  - **Tab** öğenin türünü sırayla değiştirir (**Shift+Tab** geri). Boş bir normal paragrafta Tab senaryoya eylemle başlar.
  - Boş diyalog satırında **(** yazmak parantez açar.
  - Karakter yazarken bilinen adlar tamamlanır; **Enter** ya da **Tab** kabul eder.
  - **Diyaloğa çevir**: imleç bir senaryo parçasındayken (ya da senaryo paragrafları seçiliyken) üst çubukta çıkar. O parçayı seçenek ve koşul eklenebilen bir diyaloğa çevirir. Karakter ve diyalog konuşma satırı, eylem anlatıcı satırı olur. Sahne, geçiş ve parantez oyunda görünmeyen not satırları olur.
  - **Senaryoya çevir** (Dallar panelinin üstünde): seçeneksiz, koşulsuz bir diyaloğu kâğıtta yeniden senaryo paragraflarına çevirir. **Ctrl+Z** ile geri alınır.
  - Word ve PDF çıktısında senaryo öğeleri aynı düzende yazılır.
- **Cutscene**: **+ Cutscene** (**Ctrl+Shift+E**) imlecin olduğu yere bir ara sahne açar. Adını yaz, **Enter**'a bas, satırları sırayla yaz. Senaryo öğelerine ek olarak **Kamera**, **Hareket**, **Efekt**, **Ses** ve **Bekle** satırları vardır. İmleç cutscene'deyken altta satır türleri ve tuşları görünür; birine tıklamak ya da **Tab** satırın türünü değiştirir. Boş eylem satırında **Enter** cutscene'den çıkar.
  - **2D şablonlar**: **+ Cutscene** menüsünde hazır sahneler var: karşılaşma, yeni yere giriş, eşya bulma, büyük düşman girişi, geçmişe dönüş, ayrılık. Satırlar senin karakterlerinle gelir, istediğini değiştirirsin.
  - Boş bir satırda alttaki çubuk 2D için hazır ifadeler önerir (kamera takibi ve kaydırma, adım adım yürüme, ekran kararması, baş üstünde ünlem gibi). Tıklayınca satıra yazılır.
  - **Not olarak yaz** (+ Cutscene menüsünde ilk sırada): satır türü seçmeden düz yazılır, **Enter** yeni satır açar, boş satırda **Enter** nottan çıkar. Yazılmış paragraflar seçiliyken basılırsa onlar nota döner. Alttaki **Satırlara ayır** notu kamera, hareket, ses, bekleme ve konuşma satırlarına kendiliğinden böler; **Ctrl+Z** geri alır.
  - Cutscene'ler İçindekiler'de listelenir, Word ve PDF'e etiketleriyle gider.
  - **Diyaloğa çevir** cutscene'i kendi adıyla bir diyalog yapar. Oyunun ayarlarında `yuru`, `bak`, `goster`, `gizle` ve `bekle` komutları [örnek ayar dosyasındaki](ornekler/ornek-ayar.json) gibi tanımlıysa "Ada sağa 3 adım yürür", "Ada Kuzgun'a döner", "Ada görünür", "Ada kaybolur" ve süre satırları doğrudan komut olur, örneğin `$> yuru("ada", "sag", 3)`. Kalan kamera, hareket, efekt ve ses satırları oyunda görünmeyen not satırları olur.

## Dallanan diyaloglar

1. Kâğıtta diyaloğun olacağı yere tıkla, **+ Diyalog**'a bas. Sağda **Dallar** paneli açılır. Diyalog kutusunu kâğıtta başka bir yere almak için tutup sürükle; bırakılacağı yer çizgiyle görünür. **Esc** vazgeçer, hemen ardından **Ctrl+Z** eski yerine koyar.
2. Her kutu bir **düğüm**dür. Alttaki alanda seçili düğümün cümlelerini yazarsın: **kim** konuşuyor (boş = anlatıcı), **ne** diyor, hangi **ifade**yle.
3. **+ Seçenek** oyuncunun seçeceği cevapları, **+ Koşul** "Eğer … ise / Değilse" dallarını ekler. Her biri düğümün altında bir **çıkış** olur.
4. **Bağlamak:** çıkışın altındaki **● noktayı** sürükle: bir düğüme bırak → bağlanır; boşluğa bırak → yeni düğüm açılır. Birden fazla çıkışı aynı düğüme bağlarsan yollar orada buluşur.
5. Çıkışın üstüne gelince **■** konuşmayı orada bitirir, **×** çıkışı siler.
6. **▶ Dene** konuşmayı **Oyun** (koyu kutu, isim, portre) ya da **Sohbet** olarak oynatır. Altındaki **Değişkenler** kutusu hikâye değişkenlerinin o anki değerini gösterir; değeri elle değiştirip öbür dalı deneyebilirsin. Tutmayan koşullar ve seçenekler soluk görünür.
7. **Uyarılar** (en altta): olmayan bir düğüme bağlantı, yanlış yazılmış gibi duran karakter adı, uzun cümle, tekrar eden çeviri kimliği, anlatıcı satırında `: ` gibi sorunlar; tıklayınca satıra gider.
8. **Etiket ve not:** her düğüme *taslak*, *gözden geçir*, *bitti*, *sorun* gibi renkli bir etiket ve bir not eklenebilir. Panelde ve kâğıtta görünür; dosyada başlığın altında yorum satırı olarak durur (`# @etiket: taslak`), oyun bunları okumaz.
9. **Giriş:** oyun bir konuşmayı aynı dosyanın farklı başlıklarından başlatabilir (bir karakterle konuşunca, bir kapıdan girince). Düğümün altındaki **Giriş** kutusuna ne olunca başladığını yaz, örneğin "Kuzgunla konuşunca". Düğümde mavi bir rozet çıkar, dal ağacı girişlerden başlar, giriş düğümleri "ulaşılamıyor" uyarısı vermez. Dosyada `# @giris: Kuzgunla konuşunca` olarak durur.
10. **Olay:** oyunun hatırladığı bir şey. **+ Olay** ile düz Türkçe yazılır ("Kuzgun sırrı anlattı") ve *oldu / olmadı* seçilir. Dosyada oyunun okuyabildiği bir değişken olur (`$> hikaye.kuzgun_sirri_anlatti = true`); düz adı dosyanın başında bir yorum satırında durur.
11. **Koşul:** **Eğer** satırında olay listeden seçilir, *olduysa / olmadıysa* denir; **+** ile başka bir olay *ve / veya* ile eklenir. Elle yazmak için **Yazıyla**. Böylece "konuşma biter, oyuncu dünyada bir şey yapar, sonraki konuşma başka yerden başlar" kurulur: giriş düğümünün başına "Eğer … olduysa → şuraya" koyulur.
12. **Düz cümleyle yazılmış koşul** (örneğin `if kuzgunla konuşmaya giderse`) oyunda diyalog dosyasının açılmamasına yol açar; uyarılarda hata olarak çıkar ve **Olaya çevir** ile cümle bir olayın adı olur. Türkçe harfli değişken adları (oyun bunları okuyamaz) **Adları düzelt** ile çevrilir.
13. **Dene**'de üstten hangi girişten başlanacağı seçilir; konuşma bitince **Sonra: ▶ …** düğmeleri olaylar hatırlanarak başka bir girişten devam eder. **Değişkenler** kutusunda olaylar düz adlarıyla görünür.
14. **Hızlı yazma:** cümlede **Enter** alta yeni cümle açar. Cevabın yanındaki **Devamını yaz** (ya da altındaki noktaya tıklamak) bağlı yeni düğümü açar.
15. **Bölmek:** satırın üstüne gelince çıkan **Böl**, oradan sonrasını yeni bir diyalog kutusuna taşır. İlk kutunun sonunda "Devamı: Diyalog 2" yazar; araya yazı ya da cutscene yazılır, yeni kutu istenen yere sürüklenir. **Sonra** satırındaki **Birleştir** iki kutuyu yeniden bir yapar. **↶** bölmeyi tek adımda geri alır. **Sonra** listesinden başka bir diyaloğa da geçilebilir.
16. **1×** (seçenekte): oyuncu seçince o cevap bir daha çıkmaz. **Rastgele** (cümlede): altına başka cümleler de yazılır, oyun her seferinde bunlardan birini rastgele söyler. Aynı kişiyle ikinci kez konuşunca aynı sözü duymamak için kullanılır. **+ Ortak parça**: birçok yerden çağrılan bir parçaya gider, bitince kaldığı yere döner.
17. **Dene**'de **↶ Geri** son seçimi geri alır.

## Okumak ve kontrol etmek

- **▶ Baştan oku** (üst çubuk): yazıyı, cutscene'leri ve diyalogları oyuncu gibi sırayla gösterir. **Boşluk** ilerletir, **1–9** seçenek seçer, **Geri** son seçime döner, **Esc** kapatır. **Shift** ile tıklanırsa imlecin olduğu yerden başlar.
- **Kontrol** (İçindekiler'in yanında): bütün diyaloglardaki sorunları tek listede gösterir, eksik yüz resimlerini bulur ve diyalogları rastgele seçimlerle binlerce kez oynayıp hiç görülmeyen ya da takılan yerleri listeler. Tıklayınca oraya gider.
- **İstatistik**: tahmini süre, kelime sayıları, karakter başına cümleler.
- Sol üstteki **Ara** belge adlarıyla birlikte bütün belgelerdeki cümleleri de bulur.
- **İçindekiler**'de bir başlık, sahne ya da cutscene sürüklenince altındakilerle birlikte taşınır. Hemen ardından **Ctrl+Z** geri koyar.

## Birlikte yazmak

- İki bilgisayarda da eşitlenen bir klasör (Google Drive, OneDrive…) kullanılır. Biri **Kaydet…** ile belgeyi o klasöre bırakır, öteki **Aç** ile o dosyayı açar.
- Dosya başka bilgisayarda değişince açık belge kendiliğinden güncellenir. Aynı dosyayı yeniden açmak yeni bir kopya oluşturmaz.
- Belge iki yerde birden değişmişse hangisinin kalacağı sorulur; öteki hâl ayrı bir belge olarak saklanır. Aynı anda yazmak yerine sırayla yazmak en iyisidir.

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
| Bul | Ctrl + F |
| Bul ve değiştir | Ctrl + H |
| Düğümden sürükle: bağlı yeni düğüm (bir düğüme bırakırsan ona bağlar) | Sağ tık + sürükle |
| Düğümü çoğalt | Ctrl + sol tık |
| Seçili düğümü kopyala / devamıyla kopyala | Ctrl + C / Ctrl + Shift + C |
| Düğüm yapıştır (boş bir düğüm seçiliyse onun içine, değilse yanına) | Ctrl + V |
| Düğümden dene | Ctrl + sağ tık |
| Boşlukta yeni düğüm | Çift tık |
| Boşlukta türünü seçerek yeni düğüm (konuşma, seçenekli, koşullu, olay, rastgele cümle, giriş…) | Sağ çift tık |
| Senaryo: Sahne, Eylem, Karakter, Parantez, Diyalog, Geçiş | Ctrl + 1 … Ctrl + 6 |
| Normal yazıya dön | Ctrl + 7 |
| Cutscene ekle | Ctrl + Shift + E |
| Cutscene: Kamera, Hareket, Efekt | Ctrl + 8, Ctrl + Shift + H, Ctrl + Shift + U |
| Cutscene: Ses, Bekle | Ctrl + 9, Ctrl + Shift + B |

Düz sol tık seçmek ve kaydırmak için ayrılmıştır; düğümü taşımak için Shift basılı tutup sürükle.

## Güncellemeler

Wordbough yeni sürümleri kendiliğinden denetler ve arka planda indirir; hazır olunca sağ altta bir bildirim çıkar. **Güncelle**'ye basınca belge kaydedilir, yeni sürüm kurulur ve uygulama yeniden açılır. Uygulama Program Files'a kuruluysa Windows bunun için izin sorar. **Şimdi değil** dersen bildirim uygulamayı yeniden açana kadar gelmez; **Güncelle** düğmesi üst çubukta durur. Uygulama yalnız senin kullanıcın için kuruluysa güncelleme kapanışta da kurulur. **⚙ Ayarlar → Güncellemeler**'den kapatabilir ya da **Şimdi denetle** diyebilirsin. Uygulamanın internete çıktığı tek yer burasıdır ([PRIVACY.md](PRIVACY.md)).

## Oyun diyalogları: ayarlar, komutlar, portreler

Paneldeki **Ayarlar** her belgenin kendi ayarıdır:

- **Karakterler**, **İfadeler**, **Değişken öneki** (`hikaye` → `hikaye.kapi_acildi`).
- **Portreler**: portre klasörü. Dosya adları `karakter_ifade.png`, **96×96 piksel**, şeffaf arka plan (ör. `kuzgun_mutlu.png`; Türkçe harfsiz, küçük harfle). İfadenin resmi yoksa `karakter_normal.png`, o da yoksa renkli bir yer tutucu.
- **Ayar dosyasından al…**: oyununun ayar dosyasından karakterleri, ifadeleri, portre klasörünü ve **komutları** alır. Biçimi için [`ornekler/ornek-ayar.json`](ornekler/ornek-ayar.json)'a bak.
- **Cutscene komutları**: "efekt: Ekran titrer = titre()" ya da "kamera: Yakın: {kim} = kamera_yakin({kim})" gibi satırlar cutscene cümlelerini oyunun komutlarına bağlar; **Diyaloğa çevir** bunları komut olarak yazar.
- **En uzun cümle**: konuşma balonuna sığan harf sayısı; daha uzun cümleler uyarı verir.

Satırlarda **+ Değişken** (oyun bir şeyi hatırlasın) ve **+ Komut** (ayar dosyasındaki komutlar; her bilgi için uygun kutu çıkar) vardır.

## Oyun projesiyle birlikte kullanmak

- **Bağla → .dialogue dosyasına bağla…**: projede bir `.dialogue` dosyası seç ya da yeni bir ad yaz. Burada değiştirdiğin her şey o dosyaya yazılır; dosya başka bir programda değişirse yeni hâli buraya gelir.
- **Bağla → .dialogue dosyası al…**: bir `.dialogue` dosyasını belgeye diyalog olarak ekler ve bağlar.
- **Oyuna aktar → Bütün diyalogları klasöre bağla…**: her diyalog seçilen klasörde kendi dosyasına bağlanır, yeni diyaloglar da kendiliğinden eklenir. Diyaloglar birbirine geçiyorsa gereken `import` satırları yazılır.
- Bağlı dosya uygulama kapalıyken değişmişse belge açılınca yeni hâli alınır; iki taraf da değiştiyse hangisinin kalacağı sorulur.
- Her düğüm dosyada bir başlıktır (`~ dugum_adi`); oyundaki karakterin konuşma başlığına başlangıç düğümünün adı yazılır.

| Desteklenen biçim | Uzantı |
|---|---|
| Dialogue Manager | `.dialogue` |

## Oyuna aktar: çeviri, seslendirme, Ink, Yarn

Üst çubuktaki **Oyuna aktar** belgedeki bütün diyaloglar için çalışır:

- **Satırlara çeviri kimliği ver**: her cümleye ve seçeneğe Dialogue Manager'ın `[ID:…]` anahtarını ekler. Kimlik sonradan değişmez; yazı değişse de çevirisi kaybolmaz. Kâğıtta ve önizlemede görünmez.
- **Çeviri tablosu (CSV)**: Godot'nun doğrudan içe aktardığı `keys,tr,en,…` tablosu (BOM'suz UTF-8). `_karakter`, `_diyalog`, `_dugum` sütunları çevirmene yardım eder (Godot `_` ile başlayan sütunları atlar).
  Godot'da **Proje Ayarları → Yerelleştirme → Locale → Fallback**'i yazıldığı dile ayarla; yoksa henüz çevrilmemiş satırlarda oyuncu yazı yerine kimliği görür.
- **Tabloyu güncelle (CSV)**: var olan tablodaki çeviriler kalır; yeni satırlar eklenir, `_durum` sütununda yeni ve yazısı değişen satırlar yazar.
- **Çeviriyi geri al (CSV)**: tablodaki bir dilin sütununu belgeye yazar; kimlikler, koşullar ve bağlantılar korunur.
- **Seslendirme senaryosu (Word)** ve **listesi (CSV)**: her karakterin replikleri ayrı, numaralı, ifadesi ve ses dosyasının adıyla (`karakter_kimlik.ogg`).
- **Ink (.ink)** ve **Yarn Spinner (.yarn)**: seçenekler, koşullar, değişkenler ve komutlar çevrilir; çevrilemeyen satırlar dosyada yorum olarak kalır.
- **Geliştirici özeti (TXT)**: konuşmaların başladığı yerler, oyunun ayarlaması gereken olaylar, kullanılan komutlar, karakterler ve ifadeleri.
- **Oynanabilir hikâye (HTML)**: bütün belge tarayıcıda açılan tek dosya olur; kurulum ve internet gerekmez.
- **Neler değişti?**: son aktarımdan beri yeni, değişen ve silinen cümleler.

Uyarılar listesi ayrıca başlangıçtan **hiçbir yolla varılamayan düğümleri** ve okunup **hiç atanmayan değişkenleri** gösterir.

## Geri bildirim

Üst çubuktaki konuşma balonu simgesi: konu (hata, öneri, genel), mesajın ve istersen e-posta adresin.
**Gönder** e-posta programında hazır bir ileti açar; uygulama kendisi hiçbir şey göndermez.
Doğrudan da yazabilirsin: **fatihealtay@gmail.com**

## Geliştirenler için

```
ana/ana.js              Electron ana süreci: pencere, dosyalar, Word/PDF, dosya bağlantıları
ana/depo.js             belgeler ve yedekler (Electron'dan bağımsız)
ana/ortak-dosya.js      ortak dosyalardaki değişiklikleri tanır (Electron'dan bağımsız)
ana/disa-aktar.js       Word (.docx) üretimi
ana/onyukle.js          arayüzün kullanabildiği tek kapı (window.masa)
ana/paketle.js          Windows kurulum programı (ad ve kimlik ortak/kimlik.js'ten)
arayuz/                 sayfa, görünüş, Dallar paneli
ortak/kimlik.js         uygulamanın adı, belge uzantısı (ad yalnız burada)
ortak/dil.js            arayüz dili; ortak/diller/<kod>.js sözlükleri
ortak/cekirdek.js       biçimden bağımsız diyalog modeli, düzenleme, düğüm grafiği
ortak/bicimler/         diyalog dosya biçimleri (dialogue.js); her biri C.bicimKaydet() ile kaydolur
ortak/dal-agaci.js      düğümleri kâğıttaki iç içe görünüme çevirir
ortak/aktarim.js        çeviri kimlikleri ve tablosu, seslendirme listesi, Ink ve Yarn çıktısı
```

- **Yeni dil:** `ortak/diller/en.js`'i kopyala, çevir, `Dil.sozlukEkle("kod", "Ad", …)` ile kaydet; `arayuz/index.html`'e ve `ana/ana.js`'e birer satır ekle. `npm test` eksik çevirileri gösterir.
- **Yeni diyalog biçimi** (Ink, Yarn, JSON…): `ortak/bicimler/dialogue.js`'i örnek al; `kimlik`, `ad`, `uzantilar`, `satirCozumle`, `satirUret`, `yeniDosya` (isteğe bağlı `incele`, `belgeOku`/`belgeYaz`) ver.

```
npm install                    # bir kez
npm run baslat                 # uygulamayı aç
npm test                       # yedekler, dal ağacı, .dialogue gidiş-dönüş, biçimler, diller
node test/arayuz_testi.js      # uygulamayı açıp kullanıcı gibi dener (Türkçe ve İngilizce)
node test/aktarim_arayuz_testi.js  # Oyuna aktar ve Geri bildirim pencerelerini dener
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
- The `eski` (earlier) folder inside each backup folder keeps earlier versions of every document with their dates: the **last 10 saves**, one per hour for the last day and one per day for the last month (⚙ **Settings → Earlier versions**). Deleted documents are moved to the `cop` (trash) folder.
- Clicking an earlier version shows it **side by side with the current state**, with changed paragraphs, dialogue lines and words marked. From there: **Open as a separate document** or **Go back to this version** (the current state is first kept as a separate document named *"… (before going back)"*).

### Writing

- **Start screen**: when the app opens you can start a blank document, an example, a file or a Word document, or pick a recent document (with small page previews). Click the logo to open it again; turn off **Show this screen at startup** to open the last document directly.
- Format bar: **Normal**, **Heading 1–3**, **Quote**, font, size, bold, italic, underline, strikethrough, color, alignment, lists, scene break (✱).
- **Contents** on the left lists the headings and dialogues.
- Formatting shortcuts: **Ctrl+B / I / U**, **Ctrl+Z** undo. Other shortcuts are listed below.
- **Find and replace** (**Ctrl+F** / **Ctrl+H**): searches the page and the lines and choices of every dialogue together. Character names, conditions and links are not searched; I/ı/İ/i count as the same letter. Words split by bold or italic text are found too. After **All**, the **Undo** button in the bar undoes every change on the page and in the dialogues at once. The changes on the page also come back with a single **Ctrl+Z**. A change in a dialogue can also be undone with the panel's **↶** button once that dialogue is open. In dialogue lines the new text cannot contain `=>`, `[` or `]` (in the game they mean a jump or a tag); such a replacement is made on the page only.
- **Tabs**: documents you open stay as tabs at the top. Click one to switch; **+** or **Ctrl+T** opens a new document, **×**, middle click or **Ctrl+W** closes a tab (the document is not deleted), **Ctrl+Tab** / **Ctrl+Shift+Tab** move between tabs. Drag tabs to reorder them. Tabs come back when the app is reopened.
- **Search by description** (**Ctrl+Shift+F** or **Search by description…** on the left): describe a scene whose exact words you don't remember, for example "where she finds the key under the doormat". Paragraphs and dialogue nodes in every document are ranked by similarity; click a result or press Enter to go there. Word endings, word order, typos and missing Turkish letters don't matter. No internet needed.
- **Pick the speaker** (**Tab** while writing a line): a list of speakers opens, with the ones you used most recently on top. Choose with **↑↓** and **Enter**, its number, or the mouse. Typing letters filters the list; a name that isn't listed is added as a new character. The key can be changed in Settings > Shortcuts.
- **Screenplay**: the **Screenplay** part of the paragraph type list has screenplay elements: **Scene**, **Action**, **Character**, **Parenthetical**, **Dialogue**, **Transition**. Their shortcuts are **Ctrl+1 … Ctrl+6**; **Ctrl+7** goes back to normal text. Screenplay elements are set in Courier with screenplay indents; scene headings, characters and transitions show in capitals. Scenes are listed in Contents.
  - **Enter** at the end of an element moves to the next one: scene to action, character to dialogue, dialogue to a new character. Enter on an empty element makes it an action; Enter on an empty action goes back to normal text.
  - **Tab** cycles the element type (**Shift+Tab** goes back). In an empty normal paragraph, Tab starts the screenplay with an action.
  - Typing **(** on an empty dialogue line opens a parenthetical.
  - Known names are completed while you type a character; **Enter** or **Tab** accepts.
  - **Make dialogue** appears in the top bar when the cursor is in a screenplay part (or screenplay paragraphs are selected). It turns that part into a dialogue that can have choices and conditions. Character and dialogue become speaker lines, actions become narrator lines; scenes, transitions and parentheticals become note lines that the game does not show.
  - **Make screenplay** (top of the Branches panel) turns a dialogue without choices or conditions back into screenplay paragraphs on the page. Press **Ctrl+Z** to undo.
  - Word and PDF exports keep the screenplay layout.
- **Cutscene**: **+ Cutscene** (**Ctrl+Shift+E**) starts a cutscene where the cursor is. Type its name, press **Enter** and write the lines in order. Besides the screenplay elements there are **Camera**, **Movement**, **Effect**, **Sound** and **Wait** lines. While the cursor is in a cutscene, the line types and their keys are shown at the bottom; clicking one or pressing **Tab** changes the type of the line. **Enter** on an empty action line leaves the cutscene.
  - **2D templates**: the **+ Cutscene** menu has ready-made scenes: encounter, entering a new place, finding an item, boss entrance, flashback, farewell. The lines come with your characters and you can change anything.
  - On an empty line the bar at the bottom suggests ready phrases for 2D (camera follow and pan, walking by steps, fades, an exclamation mark above a character). Clicking one writes it on the line.
  - **Write as a note** (first in the + Cutscene menu): write freely without choosing line types; **Enter** opens a new line and **Enter** on an empty line leaves the note. If paragraphs are selected when you press it, they become the note. **Split into lines** at the bottom turns the note into camera, movement, sound, wait and speech lines automatically; **Ctrl+Z** undoes it.
  - Cutscenes are listed in Contents and go to Word and PDF with their labels.
  - **Make dialogue** turns the cutscene into a dialogue with the same name. If the game's settings define the `yuru`, `bak`, `goster`, `gizle` and `bekle` commands as in the [example settings file](ornekler/ornek-ayar.json), lines such as "Ada walks 3 steps right", "Ada faces Kuzgun", "Ada appears", "Ada disappears" and durations become commands, for example `$> yuru("ada", "sag", 3)`. The remaining camera, movement, effect and sound lines become note lines that the game does not show.

### Branching dialogue

1. Click where the dialogue should go on the page and press **+ Dialogue**. The **Branches** panel opens on the right. To move the dialogue box elsewhere on the page, drag it; a line shows where it will go. **Esc** cancels, and **Ctrl+Z** right after puts it back.
2. Each box is a **node**. In the area below you write the selected node's lines: **who** speaks (empty = narrator), **what** they say, and with which **expression**.
3. **+ Choice** adds answers the player can pick, **+ Condition** adds "If … / Else" branches. Each one becomes an **output** under the node.
4. **Connecting:** drag the **● dot** under an output: drop it on a node → connected; drop it on empty space → a new node opens. If you connect several outputs to the same node, the paths meet there.
5. Hovering an output shows **■**, which ends the conversation there, and **×**, which deletes the output.
6. **▶ Play** runs the conversation as **Game** (dark box, name, portrait) or **Chat**. The **Variables** box below shows the current value of each story variable; change a value by hand to try the other branch. Conditions and choices that do not hold are faded.
7. **Warnings** (at the bottom): a connection to a node that does not exist, a character name that looks misspelt, a long line, a repeated translation ID, a `: ` in a narrator line and similar problems; click one to jump to the line.
8. **Tags and notes:** every node can get a colored tag such as *draft*, *review*, *done* or *problem*, and a note. They show in the panel and on the page, and are stored in the file as comment lines under the heading (`# @etiket: taslak`), which the game ignores.
9. **Entry:** the game can start a conversation at different headings of the same file (talking to a character, walking through a door). Type what starts it in the node's **Entry** box, for example "When talking to the raven". The node gets a blue badge, the branch tree starts from entries, and entry nodes are not reported as unreachable. In the file: `# @giris: …`.
10. **Event:** something the game remembers. **+ Event** takes a plain-language name ("The raven told the secret") and *happened / did not happen*. In the file it becomes a variable the game can read (`$> hikaye.kuzgun_sirri_anlatti = true`); its plain name is kept in a comment line at the top of the file.
11. **Condition:** in an **If** row, pick an event and *happened / did not happen*; **+** adds another event with *and / or*. **As text** lets you type it by hand. This is how "the conversation ends, the player does something in the world, the next conversation starts elsewhere" is built: put "If … happened → go there" at the start of the entry node.
12. **A condition written as a plain sentence** (e.g. `if goes to talk to the raven`) stops the game from opening the dialogue file; it is listed as an error and **Make an event** turns the sentence into an event name. Variable names with non-English letters (which the game cannot read) are fixed with **Fix names**.
13. In **Play**, choose the entry to start from at the top; when a conversation ends, **Then: ▶ …** continues from another entry, keeping the events. The **Variables** box shows events by their plain names.
14. **Fast writing:** **Enter** in a line opens a new line below. **Continue** next to an answer (or clicking the dot under it) opens a new linked node.
15. **Splitting:** hover a line and press **Split** to move everything from there on into a new dialogue box. The first box ends with "Continues in: Dialogue 2"; you can write text or a cutscene in between and drag the new box elsewhere. **Merge** in the **Then** row puts the two boxes back together. **↶** undoes the split in one step. The **Then** list can also jump to another dialogue.
16. **1×** (on a choice): the answer does not appear again after it is picked. **Random** (on a line): write other lines below it, and the game says one of them at random each time, so talking to someone again does not repeat the same words. **+ Shared part**: goes to a part used from many places and comes back when it ends.
17. In **Play**, **↶ Back** undoes the last choice.

### Reading and checking

- **▶ Read through** (top bar) shows the text, cutscenes and dialogues in order like a player. **Space** moves on, **1–9** picks a choice, **Back** returns to the last choice, **Esc** closes. **Shift**+click starts from the cursor.
- **Check** (next to Contents) lists the problems of all dialogues in one place, finds missing face pictures, and plays the dialogues thousands of times with random choices to list lines never seen and places where the player gets stuck. Click to go there.
- **Statistics**: estimated time, word counts, lines per character.
- **Search** at the top left finds lines in all documents as well as document names.
- Drag a heading, scene or cutscene in **Contents** to move it with everything under it. **Ctrl+Z** right after puts it back.

### Writing together

- Use a folder that is synced on both computers (Google Drive, OneDrive…). One person puts the document there with **Save as…**, the other opens that file with **Open**.
- When the file changes on the other computer, the open document updates by itself. Opening the same file again does not create another copy.
- If the document changed in both places, the app asks which version to keep; the other one is kept as a separate document. Taking turns works better than writing at the same time.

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
| Find | Ctrl + F |
| Find and replace | Ctrl + H |
| Drag from a node: new connected node (drop on a node to connect to it) | Right click + drag |
| Duplicate node | Ctrl + left click |
| Copy selected node / copy it with what follows | Ctrl + C / Ctrl + Shift + C |
| Paste node (into the selected node if it is empty, otherwise beside it) | Ctrl + V |
| Play from node | Ctrl + right click |
| New node on empty space | Double click |
| New node on empty space, choosing its type (speech, choices, condition, event, random line, entry…) | Double right-click |
| Screenplay: Scene, Action, Character, Parenthetical, Dialogue, Transition | Ctrl + 1 … Ctrl + 6 |
| Back to normal text | Ctrl + 7 |
| Add cutscene | Ctrl + Shift + E |
| Cutscene: Camera, Movement, Effect | Ctrl + 8, Ctrl + Shift + H, Ctrl + Shift + U |
| Cutscene: Sound, Wait | Ctrl + 9, Ctrl + Shift + B |

A plain left click is reserved for selecting and panning; hold Shift and drag to move a node.

### Updates

Wordbough checks for new versions on its own and downloads them in the background; when one is ready, a notification appears at the bottom right. Pressing **Update** saves your document, installs the new version and reopens the app. If the app is installed in Program Files, Windows asks for permission. **Not now** hides the notification until you reopen the app; the **Update** button stays in the top bar. If the app is installed only for your user, the update is also installed when you close it. You can turn this off or press **Check now** in **⚙ Settings → Updates**. This is the only time the app goes online ([PRIVACY.md](PRIVACY.md)).

### Game dialogue: settings, commands, portraits

**Settings** in the panel belong to each document:

- **Characters**, **Expressions**, **Variable prefix** (`hikaye` → `hikaye.gate_opened`).
- **Portraits**: the portrait folder. File names are `character_expression.png`, **96×96 pixels**, transparent background (e.g. `raven_happy.png`; lowercase, without accented letters). If there is no image for the expression, `character_normal.png` is used, and if that is missing too, a colored placeholder.
- **Import from settings file…**: takes the characters, expressions, portrait folder and **commands** from your game's settings file. See [`ornekler/ornek-ayar.json`](ornekler/ornek-ayar.json) for the format.
- **Cutscene commands**: lines such as "effect: Screen shakes = shake()" or "camera: Close: {kim} = camera_close({kim})" tie cutscene sentences to game commands; converting to a dialogue writes them as commands ({kim} is a character, {n} a number).
- **Longest line**: how many characters fit the dialogue box; longer lines give a warning.

Lines also offer **+ Variable** (the game remembers something) and **+ Command** (the commands from the settings file; each value gets a suitable field).

### Using it with a game project

- **Link → Link to a .dialogue file…**: choose a `.dialogue` file in your project or type a new name. Everything you change here is written to that file; if the file changes in another program, the new version comes back here.
- **Link → Import a .dialogue file…**: adds a `.dialogue` file to the document as a dialogue and links it.
- **Export for games → Link all dialogues to a folder…**: every dialogue is linked to its own file in the chosen folder and new dialogues are added automatically. If dialogues jump to each other, the needed `import` lines are written.
- If a linked file changed while the app was closed, the new version is taken when the document opens; if both sides changed, you are asked which one stays.
- Each node is a heading in the file (`~ node_name`); the name of the start node goes into your game character's dialogue title.

| Supported format | Extension |
|---|---|
| Dialogue Manager | `.dialogue` |

### Export for games: translation, voice-over, Ink, Yarn

**Export for games** in the top bar works on every dialogue in the document:

- **Add translation IDs to lines**: gives every line and choice a Dialogue Manager `[ID:…]` key that never changes, so translations survive later edits. IDs are hidden on the page and in the preview.
- **Translation table (CSV)**: a `keys,en,de,…` table that Godot imports directly. The `_karakter`, `_diyalog`, `_dugum` columns help translators (Godot skips columns starting with `_`).
  In Godot, set **Project Settings → Localization → Locale → Fallback** to the source language; otherwise the player sees the ID instead of the text on lines that are not translated yet.
- **Update table (CSV)**: translations already in the table stay; new lines are added, and the `_durum` column marks new and changed lines.
- **Import a translation (CSV)**: writes one language column back into the document; IDs, conditions and links are kept.
- **Voice-over script (Word)** and **list (CSV)**: each character's lines, numbered, with the expression and audio file name (`character_id.ogg`).
- **Ink (.ink)** and **Yarn Spinner (.yarn)**: choices, conditions, variables and commands are converted; lines that cannot be converted stay in the file as comments.
- **Developer summary (TXT)**: where conversations start, the events the game must set, the commands used, characters and their expressions.
- **Playable story (HTML)**: the whole document becomes a single file that opens in a browser; no installation or internet needed.
- **What changed?**: lines added, changed and deleted since the last export.

The warnings list also shows **nodes no path leads to** and **variables that are read but never set**.

### Feedback

The speech-bubble icon in the top bar: topic (bug, suggestion, general), your message and, if you like, your email.
**Send** opens your email app with the message ready; the app itself sends nothing.
You can also write directly to **fatihealtay@gmail.com**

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
node test/aktarim_arayuz_testi.js  # tries the Export for games and Feedback windows
node test/ekran_goruntusu.js   # the screenshots in docs/
npm run paketle                # Windows installer and latest.yml into dist/
node test/guncelleme_testi.js  # tests auto-update in the packaged app against a local server
```

Source code identifiers and comments are in Turkish; all interface text lives in `ortak/diller/`.

When publishing a new version, upload three files to the release: the `.exe`, the `.exe.blockmap` and `latest.yml`.

License: [GPL-3.0](LICENSE). Open-source packages used: Electron, docx, mammoth, electron-builder, electron-updater.
