# Gizlilik / Privacy

Wordbough bir masaüstü uygulamasıdır. Hesap, telemetri, reklam veya analiz yoktur.
Belgelerin bilgisayarından çıkmaz.

Uygulamanın kendiliğinden yaptığı tek ağ bağlantısı:

| Ne zaman | Nereye | Ne gönderilir |
|---|---|---|
| Açılıştan kısa süre sonra ve 6 saatte bir; ya da "Şimdi denetle" | `github.com` / `api.github.com` (bu projenin Releases sayfası) ve yeni sürüm varsa indirme sunucusu | Hiçbir kişisel bilgi; yalnız en yeni sürümün bilgisi ve kurulum dosyası istenir |

Bunu **⚙ Ayarlar → Güncellemeler**'den kapatabilirsin; kapalıyken uygulama hiç internete çıkmaz.

**Geri bildirim** penceresi hiçbir şey göndermez: **Gönder**'e basınca bilgisayarındaki e-posta programı
`fatihealtay@gmail.com` adresine hazır bir iletiyle açılır; iletiyi gönderip göndermemek sana kalır.
"Sürüm ve sistem bilgisini ekle" işaretliyse iletiye uygulamanın sürümü, Windows sürümü ve arayüz dili eklenir; başka hiçbir şey eklenmez.

Belgelerin durduğu yerler (hepsi senin bilgisayarında):

| Ne | Nerede |
|---|---|
| Belgeler (asıl kopya) | Windows'un uygulama verisi klasörü (⚙ Ayarlar → Uygulama → **Aç** gösterir) |
| 1. ve 2. yedek | İlk açılışta seçtiğin klasörler (önerilen: Belgeler ve Masaüstü) |
| Kaydet… ile bıraktığın kopyalar | Seçtiğin yer |
| Bağlı `.dialogue` dosyaları | Seçtiğin oyun projesi |
| Ayarlar (dil, yedek yerleri) | Uygulama verisi klasöründe `ayar.json`; bir kopyası yedek klasörlerinde |

Uygulama yalnız senin seçtiğin dosya ve klasörlere yazar. Portre klasöründen yalnız `ad_ifade.png` biçimindeki resimleri okur.

*English: no accounts, telemetry, ads or analytics. Documents stay on your computer: in the app data folder,
in the two backup folders you choose, and wherever you save copies or link `.dialogue` files. The only
network access is the update check: shortly after start, every 6 hours or when you press "Check now", the app
asks this project's GitHub Releases for the latest version and downloads the installer if there is a newer one.
No personal data is sent. You can turn it off in **⚙ Settings → Updates**; then the app never goes online.
The **Feedback** window sends nothing itself: **Send** opens your email app with a ready message to
fatihealtay@gmail.com, and you decide whether to send it. If "Include version and system information" is ticked, the
app version, Windows version and interface language are added, nothing else.*
