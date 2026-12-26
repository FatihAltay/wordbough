// Arayüzün kullanabileceği tek kapı: window.masa
const { contextBridge, ipcRenderer } = require("electron");

const cagir = async (kanal, ...a) => {
	const r = await ipcRenderer.invoke(kanal, ...a);
	if (!r.ok) throw new Error(r.hata);
	return r.deger;
};

const kanallar = [
	"kurulum-durumu", "kurulumu-bitir", "klasor-sec", "klasoru-ac", "depo-durumu",
	"listele", "oku", "yaz", "sil", "yeniden-adlandir", "eski-surumler", "eski-surumu-oku", "yeni-ad", "kapat",
	"word-kaydet", "pdf-kaydet", "dosyayi-goster", "word-ac",
	"farkli-kaydet", "dis-yaz", "dis-durum", "dis-bilindi", "dis-izle", "hikaye-ac", "baslangic-dosyasi", "portre-oku", "ayar-dosyasi-ac", "dil-ayarla", "guncelleme-durumu", "guncelleme-denetle", "guncelleme-otomatik", "guncelleme-kur",
	"baglanti-dosyasi-sec", "baglanti-dosyasi-ac", "baglanti-oku", "baglanti-yaz", "baglanti-izle",
	"metin-kaydet", "metin-ac", "tablo-ac", "tablo-yaz", "oyun-html", "oyun-klasoru-sec", "yol-birlestir", "klasor-var", "proje-yolu", "seslendirme-word", "geri-bildirim", "sistem-bilgisi",
];

const masa = {};
for (const k of kanallar) masa[k.replace(/-(.)/g, (_, h) => h.toUpperCase())] = (...a) => cagir(k, ...a);
masa.dil = ipcRenderer.sendSync("dil");
masa.baglantiDegisince = (fn) => ipcRenderer.on("baglanti-degisti", (_e, d, m) => fn(d, m));
masa.disDegisince = (fn) => ipcRenderer.on("dis-degisti", (_e, d) => fn(d));
masa.dosyaAcIstendi = (fn) => ipcRenderer.on("dosya-ac", (_e, d) => fn(d));
masa.guncellemeDegisince = (fn) => ipcRenderer.on("guncelleme", (_e, d) => fn(d));
masa.baglantiSilinince = (fn) => ipcRenderer.on("baglanti-silindi", (_e, d) => fn(d));
masa.kapanmadanOnce = (fn) => ipcRenderer.on("kapanmadan-once", () => fn());

contextBridge.exposeInMainWorld("masa", masa);
