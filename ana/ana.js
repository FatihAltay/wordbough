// Electron ana süreci (uygulamanın adı ortak/kimlik.js'te).
// Pencere, dosyalar, yedekler, Word/PDF çıktısı, Word'den aktarım ve .dialogue dosya bağlantısı burada.
// İnternete hiçbir şey göndermez.

const { app, BrowserWindow, ipcMain, dialog, shell, session, Menu } = require("electron");
const path = require("node:path");
const fs = require("node:fs");
const { Depo, dosyaAdiTemizle, belgeOku, guvenliYaz } = require("./depo.js");
const { OrtakDosyalar, disaridanGelen } = require("./ortak-dosya.js");
const { docxYap, seslendirmeDocx } = require("./disa-aktar.js");
const KIMLIK = require("../ortak/kimlik.js");
const Dil = require("../ortak/dil.js");
require("../ortak/diller/en.js");
const t = Dil.t;
const CEKIRDEK = require("../ortak/cekirdek.js");
// Dosya pencerelerindeki süzgeçler kayıtlı diyalog biçimlerinden gelir (ortak/bicimler/)
const BICIM_SUZGECLERI = CEKIRDEK.bicimler().map((b) => ({ name: b.ad, extensions: b.uzantilar.map((u) => u.slice(1)) }));

app.setName(KIMLIK.ad);

// Testler kendi geçici klasörünü kullanabilsin
if (process.env.WORDBOUGH_VERI) app.setPath("userData", process.env.WORDBOUGH_VERI);

const AYAR_DOSYASI = () => path.join(app.getPath("userData"), "ayar.json");
const YEDEK_AYAR_ADI = KIMLIK.kimlik + "-ayar.json";

function varsayilanYedekler() {
	if (process.env.WORDBOUGH_YEDEKLER) return process.env.WORDBOUGH_YEDEKLER.split(path.delimiter);
	return [
		path.join(app.getPath("documents"), t("{ad} Yedekleri", { ad: KIMLIK.ad })),
		path.join(app.getPath("desktop"), t("{ad} Yedek", { ad: KIMLIK.ad })),
	];
}

function ayarOku() {
	try { return JSON.parse(fs.readFileSync(AYAR_DOSYASI(), "utf8")); } catch (_) { return null; }
}

function ayarYaz(a) {
	const metin = JSON.stringify(a, null, "\t");
	guvenliYaz(AYAR_DOSYASI(), metin);
	// Ayarın bir kopyası yedeklerde de dursun: uygulama silinip yeniden kurulursa yedekler bulunur
	for (const y of a.yedekler || []) {
		try { guvenliYaz(path.join(y, YEDEK_AYAR_ADI), metin); } catch (_) { /* yazılamayan yedek */ }
	}
}

let ayar = null;
let depo = null;
let ortak = null;
let pencere = null;

function depoKur() {
	const ana = path.join(app.getPath("userData"), "Belgeler");
	ortak = new OrtakDosyalar(path.join(app.getPath("userData"), "ortak-dosyalar.json"));
	depo = new Depo(ana, ayar && ayar.kurulumTamam && ayar.yedekler ? ayar.yedekler : varsayilanYedekler());
}

/** İlk açılışta: önceki bir kurulumdan kalan yedek var mı? */
function eskiYedekleriBul() {
	const bulunan = [];
	for (const y of varsayilanYedekler()) {
		try {
			const a = JSON.parse(fs.readFileSync(path.join(y, YEDEK_AYAR_ADI), "utf8"));
			if (a && Array.isArray(a.yedekler)) bulunan.push(...a.yedekler);
		} catch (_) { /* yok */ }
		try { if (fs.readdirSync(y).some((x) => x.endsWith(KIMLIK.belgeUzantisi))) bulunan.push(y); } catch (_) { /* yok */ }
	}
	return [...new Set(bulunan)];
}

/** WORDBOUGH_GIZLI=1: pencere hiç gösterilmez. Testler bunu verir ki bilgisayarı kullananın önüne geçmesin.
 *  Ekran dışında çizilir (offscreen); yoksa hareketsiz gizli pencere kare üretmez, ekran görüntüsü takılır. */
const GIZLI = process.env.WORDBOUGH_GIZLI === "1";

/** WORDBOUGH_EKRAN (ekranın adından bir parça, ör. "M70F"): pencere o ekranda, tam boy açılır. Testler için. */
function ekranaYerlestir(p) {
	const ad = process.env.WORDBOUGH_EKRAN;
	if (!ad || GIZLI) return;
	const { screen } = require("electron");
	const ekran = screen.getAllDisplays().find((d) => String(d.label || "").toLowerCase().includes(ad.toLowerCase()));
	if (!ekran) return;
	p.setBounds(ekran.workArea);
	p.maximize();
}

function pencereAc() {
	pencere = new BrowserWindow({
		width: 1440, height: 900, minWidth: 900, minHeight: 600, show: !GIZLI,
		title: KIMLIK.ad,
		icon: path.join(__dirname, "simge.png"),
		backgroundColor: "#dde2ea",
		autoHideMenuBar: true,
		webPreferences: { preload: path.join(__dirname, "onyukle.js"), contextIsolation: true, nodeIntegration: false, sandbox: true, spellcheck: true, backgroundThrottling: !GIZLI, offscreen: GIZLI },
	});
	ekranaYerlestir(pencere);
	pencere.loadFile(path.join(__dirname, "..", "arayuz", "index.html"));
	// Bağlantılar uygulamanın içinde değil, tarayıcıda açılsın
	pencere.webContents.setWindowOpenHandler(({ url }) => { if (/^https?:/.test(url)) shell.openExternal(url); return { action: "deny" }; });
	pencere.webContents.on("will-navigate", (e) => e.preventDefault());
	pencere.on("close", (e) => {
		if (pencere.kapatilabilir) return;
		e.preventDefault();
		pencere.webContents.send("kapanmadan-once");
	});
}

// Tek pencere: belge dosyasına çift tıklanınca açık uygulamada açılsın
const uzantiliMi = (x) => typeof x === "string" && x.toLowerCase().endsWith(KIMLIK.belgeUzantisi);
let acilacakDosya = process.argv.find(uzantiliMi) || null;
if (!process.env.WORDBOUGH_VERI && !app.requestSingleInstanceLock()) { app.quit(); process.exit(0); }
app.on("second-instance", (_e, argv) => {
	const d = argv.find(uzantiliMi);
	if (pencere) { if (pencere.isMinimized()) pencere.restore(); pencere.focus(); if (d) pencere.webContents.send("dosya-ac", d); }
});

const guncelleme = require("./guncelleme.js");

app.whenReady().then(() => {
	Menu.setApplicationMenu(null);
	// Bilgisayardaki yazı tiplerini listeleyebilmek için izin (yalnız kendi sayfamıza)
	session.defaultSession.setPermissionRequestHandler((wc, izin, cb) => cb(izin === "local-fonts"));
	session.defaultSession.setPermissionCheckHandler((wc, izin) => izin === "local-fonts");
	// Yazım denetimi Türkçe
	try { session.defaultSession.setSpellCheckerLanguages(["tr"]); } catch (_) { /* dil yoksa önemli değil */ }
	ayar = ayarOku();
	Dil.ayarla(dilKodu());
	depoKur();
	pencereAc();
	guncelleme.kur({
		pencere: () => pencere,
		ayarOku: () => ayar || {},
		ayarKaydet: (alanlar) => { ayar = Object.assign(ayar || {}, alanlar); ayarYaz(ayar); },
		kapatmayaIzinVer: () => { if (pencere) pencere.kapatilabilir = true; },
	});
});

app.on("window-all-closed", () => app.quit());

// Otomatik testlerde dosya pencereleri açılmasın: WORDBOUGH_TEST_KLASORU verilirse yollar oradan
function testYolu(ad) {
	return process.env.WORDBOUGH_TEST_KLASORU ? path.join(process.env.WORDBOUGH_TEST_KLASORU, ad) : null;
}
async function kaydetPenceresi(secenek, ad) {
	const testDosyasi = testYolu(ad);
	if (testDosyasi) return { canceled: false, filePath: testDosyasi };
	return dialog.showSaveDialog(pencere, secenek);
}
async function acPenceresi(secenek, ad) {
	const testDosyasi = testYolu(ad);
	if (testDosyasi) return { canceled: false, filePaths: [testDosyasi] };
	return dialog.showOpenDialog(pencere, secenek);
}

// --- Dil ------------------------------------------------------------------------------
// Seçilen dil ayar.json'da durur; seçilmemişse bilgisayarın dili (Türkçe değilse İngilizce).
function dilKodu() {
	return (ayar && ayar.dil) || process.env.WORDBOUGH_DIL || Dil.oner(app.getPreferredSystemLanguages()[0] || app.getLocale());
}
ipcMain.on("dil", (e) => { e.returnValue = { kod: dilKodu(), diller: Dil.diller() }; });

// --- Arayüzle konuşma ---------------------------------------------------------------

const ele = (kanal, fn) => ipcMain.handle(kanal, async (_e, ...a) => {
	try { return { ok: true, deger: await fn(...a) }; } catch (e) { return { ok: false, hata: e.message }; }
});

ele("dil-ayarla", (kod) => {
	ayar = Object.assign(ayar || {}, { dil: kod });
	ayarYaz(ayar);
	Dil.ayarla(kod);
	setTimeout(() => pencere && pencere.webContents.reload(), 50);
	return true;
});

ele("kurulum-durumu", () => {
	const tamam = !!(ayar && ayar.kurulumTamam);
	return {
		tamam,
		anaKlasor: depo.ana,
		yedekler: tamam && ayar.yedekler ? ayar.yedekler : varsayilanYedekler(),
		eskiYedekler: tamam ? [] : eskiYedekleriBul(),
	};
});

ele("kurulumu-bitir", (yedekler) => {
	yedekler = (yedekler || []).filter(Boolean);
	ayar = Object.assign(ayar || {}, { kurulumTamam: true, yedekler });
	ayarYaz(ayar);
	depoKur();
	// Eski yedeklerdeki belgeler ana klasöre gelsin
	for (const b of depo.listele()) depo.oku(b.ad);
	return depo.durum();
});

ele("klasor-sec", async (baslangic, baslik) => {
	baslik = baslik && t(baslik);
	const testKlasoru = process.env.WORDBOUGH_TEST_KLASORU && baslik && path.join(process.env.WORDBOUGH_TEST_KLASORU, "portreler");
	if (testKlasoru) return testKlasoru;
	const r = await dialog.showOpenDialog(pencere, { title: baslik || t("Yedek klasörünü seç"), defaultPath: baslangic, properties: ["openDirectory", "createDirectory"] });
	return r.canceled ? null : r.filePaths[0];
});

ele("klasoru-ac", (k) => {
	const izinli = depo.tumKlasorler().map((x) => path.resolve(x));
	const hedef = path.resolve(k || depo.ana);
	if (!izinli.includes(hedef)) throw new Error(t("İzin verilmeyen klasör."));
	return shell.openPath(hedef);
});
ele("depo-durumu", () => depo.durum());
ele("listele", () => depo.listele());
ele("oku", (ad) => depo.oku(ad));
ele("yaz", (ad, veri) => depo.yaz(ad, veri));
ele("sil", (ad) => { depo.sil(ad); ortak.silindi(ad); });
ele("yeniden-adlandir", (eski, yeni) => { const ad = depo.yenidenAdlandir(eski, yeni); ortak.adDegisti(eski, ad); return ad; });
ele("eski-surumler", (ad) => depo.eskiSurumler(ad));
ele("eski-surumu-oku", (dosya) => JSON.parse(fs.readFileSync(dosya, "utf8")));
ele("yeni-ad", (taban) => {
	const var_ = new Set(depo.listele().map((x) => x.ad));
	let ad = dosyaAdiTemizle(taban || t("Adsız belge")), n = 2;
	while (var_.has(ad)) ad = `${dosyaAdiTemizle(taban || t("Adsız belge"))} ${n++}`;
	return ad;
});
ele("kapat", () => { pencere.kapatilabilir = true; pencere.close(); });

// --- Dışa aktarma -------------------------------------------------------------------

ele("word-kaydet", async (ad, bloklar, ayarlar) => {
	const r = await kaydetPenceresi({
		title: t("Word olarak kaydet"), defaultPath: path.join(app.getPath("documents"), dosyaAdiTemizle(ad) + ".docx"),
		filters: [{ name: t("Word belgesi"), extensions: ["docx"] }],
	}, dosyaAdiTemizle(ad) + ".docx");
	if (r.canceled) return null;
	fs.writeFileSync(r.filePath, await docxYap(bloklar, ayarlar));
	return r.filePath;
});

ele("pdf-kaydet", async (ad, html) => {
	const r = await kaydetPenceresi({
		title: t("PDF olarak kaydet"), defaultPath: path.join(app.getPath("documents"), dosyaAdiTemizle(ad) + ".pdf"),
		filters: [{ name: "PDF", extensions: ["pdf"] }],
	}, dosyaAdiTemizle(ad) + ".pdf");
	if (r.canceled) return null;
	const gizli = new BrowserWindow({ show: false, webPreferences: { javascript: false, sandbox: true } });
	const CSP = '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; img-src data:; style-src \'unsafe-inline\'; font-src data:">';
	html = html.replace(/<head>/i, "<head>" + CSP);
	gizli.webContents.session.webRequest.onBeforeRequest({ urls: ["http://*/*", "https://*/*"] }, (_d, cb) => cb({ cancel: true }));
	await gizli.loadURL("data:text/html;charset=utf-8," + encodeURIComponent(html));
	const pdf = await gizli.webContents.printToPDF({ pageSize: "A4", printBackground: true, margins: { marginType: "none" } });
	gizli.destroy();
	fs.writeFileSync(r.filePath, pdf);
	return r.filePath;
});

// Oyun araçları için metin dosyaları: çeviri tablosu, seslendirme listesi, Ink, Yarn
const METIN_TURLERI = {
	csv: { ad: "CSV", uzantilar: ["csv"] },
	ink: { ad: "Ink", uzantilar: ["ink"] },
	yarn: { ad: "Yarn Spinner", uzantilar: ["yarn"] },
	txt: { ad: "TXT", uzantilar: ["txt"] },
	html: { ad: "HTML", uzantilar: ["html"] },
};
const metinCoz = (bayt) => {
	// Türkçe Excel CSV'yi çoğu zaman Windows-1254 ile kaydeder
	try { return new TextDecoder("utf-8", { fatal: true }).decode(bayt); } catch (_) { return new TextDecoder("windows-1254").decode(bayt); }
};
ele("metin-kaydet", async (onerilenAd, metin, tur) => {
	const tr = METIN_TURLERI[tur];
	if (!tr || typeof metin !== "string") throw new Error(t("Bu dosya türü desteklenmiyor."));
	const ad = dosyaAdiTemizle(onerilenAd) + "." + tr.uzantilar[0];
	const r = await kaydetPenceresi({ title: t("Dışa aktar"), defaultPath: path.join(app.getPath("documents"), ad), filters: [{ name: tr.ad, extensions: tr.uzantilar }] }, ad);
	if (r.canceled) return null;
	guvenliYaz(r.filePath, metin);
	return r.filePath;
});
ele("metin-ac", async (tur) => {
	const tr = METIN_TURLERI[tur];
	if (!tr) throw new Error(t("Bu dosya türü desteklenmiyor."));
	const r = await acPenceresi({ title: t("Aç"), filters: [{ name: tr.ad, extensions: tr.uzantilar }], properties: ["openFile"] }, "ceviri." + tr.uzantilar[0]);
	if (r.canceled) return null;
	return metinCoz(fs.readFileSync(r.filePaths[0]));
});
// Var olan çeviri tablosunu yerinde güncelleme: yalnız az önce seçilen dosyaya geri yazılabilir
let guncellenenTablo = null;
ele("tablo-ac", async () => {
	const r = await acPenceresi({ title: t("Güncellenecek çeviri tablosunu seç"), filters: [{ name: "CSV", extensions: ["csv"] }], properties: ["openFile"] }, "ceviri.csv");
	if (r.canceled) return null;
	guncellenenTablo = r.filePaths[0];
	return metinCoz(fs.readFileSync(guncellenenTablo));
});
ele("tablo-yaz", (metin) => {
	if (!guncellenenTablo || typeof metin !== "string") throw new Error(t("Önce bir tablo seç."));
	guvenliYaz(guncellenenTablo, metin);
	return guncellenenTablo;
});
// Tek dosyalık oynanabilir hikâye: motor, okuyucu ve veri tek HTML'de
ele("oyun-html", (veri) => {
	const kok = path.join(__dirname, "..");
	const oku = (d) => fs.readFileSync(path.join(kok, d), "utf8").replace(/<\/(script|style)/gi, "<\\/$1");
	const betikler = ["ortak/cekirdek.js", "ortak/bicimler/dialogue.js", "ortak/oynatici.js", "arayuz/ses.js", "arayuz/okuyucu.js"].map((d) => "<script>\n" + oku(d) + "\n</script>").join("\n");
	const json = JSON.stringify(veri).replace(/</g, "\\u003c").replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");
	const kac = (m) => String(m).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;" }[c]));
	return `<!DOCTYPE html>
<html lang="${kac(veri.dil)}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${kac(veri.baslik)}</title>
<style>html, body { margin: 0; height: 100%; } #hikaye { height: 100dvh; }\n${oku("arayuz/okuyucu.css")}</style></head>
<body><main id="hikaye"></main>
${betikler}
<script>
const V = ${json};
const t = (m, d) => String(V.yazilar[m] || m).replace(/\\{(\\w+)\\}/g, (x, k) => (d && k in d ? d[k] : x));
Seslendir.dil = V.dil; Seslendir.t = t;
Okuyucu.kur(document.querySelector("#hikaye"), { t, motor: Oynatici.kur({ bolumler: V.bolumler, ayar: V.ayar, akis: V.akis }),
	portre: async (k, i) => V.portreler[DiyalogCekirdek.dosyaAdi(k) + "_" + (i || "normal")] || V.portreler[DiyalogCekirdek.dosyaAdi(k) + "_normal"] || null });
</script></body></html>
`;
});
ele("seslendirme-word", async (ad, gruplar, yazilar) => {
	const dosya = dosyaAdiTemizle(ad) + " - " + t("Seslendirme") + ".docx";
	const r = await kaydetPenceresi({ title: t("Word olarak kaydet"), defaultPath: path.join(app.getPath("documents"), dosya), filters: [{ name: t("Word belgesi"), extensions: ["docx"] }] }, dosya);
	if (r.canceled) return null;
	fs.writeFileSync(r.filePath, await seslendirmeDocx(ad + " - " + t("Seslendirme senaryosu"), gruplar, yazilar));
	return r.filePath;
});

// Geri bildirim: uygulama kendisi bir şey göndermez; e-posta programında hazır bir ileti açar.
// Alıcı adresi sabittir (ortak/kimlik.js); arayüzden yalnız konu ve metin gelir.
ele("geri-bildirim", async (konu, govde) => {
	konu = String(konu || "").replace(/[\r\n]+/g, " ").slice(0, 200);
	govde = String(govde || "").slice(0, 6000);
	const adres = "mailto:" + KIMLIK.eposta + "?subject=" + encodeURIComponent(konu) + "&body=" + encodeURIComponent(govde);
	if (process.env.WORDBOUGH_TEST_KLASORU) { fs.writeFileSync(path.join(process.env.WORDBOUGH_TEST_KLASORU, "geri-bildirim.txt"), adres); return true; }
	await shell.openExternal(adres);
	return true;
});
ele("sistem-bilgisi", () => ({ surum: app.getVersion(), sistem: process.platform + " " + require("node:os").release(), electron: process.versions.electron, dil: dilKodu() }));

// Word'deki "Farklı kaydet" gibi: belgeyi istenen yere bir belge dosyası olarak bırak
ele("farkli-kaydet", async (ad, veri) => {
	const r = await kaydetPenceresi({
		title: t("Kaydet"), defaultPath: path.join(app.getPath("documents"), dosyaAdiTemizle(ad) + KIMLIK.belgeUzantisi),
		filters: [{ name: t(KIMLIK.belgeTuru), extensions: [KIMLIK.belgeUzantisi.slice(1)] }],
	}, dosyaAdiTemizle(ad) + KIMLIK.belgeUzantisi);
	if (r.canceled) return null;
	ortak.yaz(ad, r.filePath, veri, true);
	return r.filePath;
});
ele("dis-yaz", (ad, dosya, veri, zorla) => ortak.yaz(ad, dosya, veri, zorla));
ele("dis-durum", (ad, dosya, veri) => ortak.durum(ad, dosya, veri));
ele("dis-bilindi", (ad, dosya, veri) => ortak.bilindi(ad, dosya, veri));
// Açık belgenin ortak dosyaları izlenir; değişince arayüz karşılaştırır
const izlenenOrtak = new Map();
ele("dis-izle", (dosyalar) => {
	for (const [d, fn] of izlenenOrtak) if (!dosyalar.includes(d)) { fs.unwatchFile(d, fn); izlenenOrtak.delete(d); }
	for (const d of dosyalar) {
		if (izlenenOrtak.has(d)) continue;
		const fn = () => { if (pencere) pencere.webContents.send("dis-degisti", d); };
		izlenenOrtak.set(d, fn);
		fs.watchFile(d, { interval: 1500 }, fn);
	}
	return true;
});
ele("hikaye-ac", async (dosya) => {
	if (!dosya) {
		const r = await acPenceresi({ title: t("Aç"), filters: [{ name: t(KIMLIK.belgeTuru), extensions: [KIMLIK.belgeUzantisi.slice(1)] }], properties: ["openFile"] }, "disaridan" + KIMLIK.belgeUzantisi);
		if (r.canceled) return null;
		dosya = r.filePaths[0];
	}
	const b = belgeOku(dosya);
	if (!b) throw new Error(t("Bu dosya bir {tur} değil ya da bozuk.", { tur: t(KIMLIK.belgeTuru) }));
	// Uygulamanın kendi klasöründeki ya da yedekteki bir dosya zaten kitaplıktaki belgedir
	const kitaplikta = depo.tumKlasorler().some((k) => path.resolve(k).toLowerCase() === path.dirname(path.resolve(dosya)).toLowerCase());
	return { dosya, kitaplikta, veri: disaridanGelen(b.veri), ad: path.basename(dosya).slice(0, -KIMLIK.belgeUzantisi.length) };
});
ele("baslangic-dosyasi", () => { const d = acilacakDosya; acilacakDosya = null; return d; });

// Portreler: seçilen portre klasöründen yalnız <ad>_<ifade>.png dosyaları okunur
ele("portre-oku", (klasor, dosya) => {
	if (!klasor || !/^[a-z0-9_]+\.png$/.test(dosya)) return null;
	const yol = path.join(klasor, dosya);
	if (!fs.existsSync(yol)) return null;
	return "data:image/png;base64," + fs.readFileSync(yol).toString("base64");
});

// Diyalog ayar dosyası (karakterler, ifadeler, komutlar...) içe al
ele("ayar-dosyasi-ac", async () => {
	const r = await acPenceresi({ title: t("Ayar dosyası aç"), filters: [{ name: t("Ayar dosyası"), extensions: ["json"] }], properties: ["openFile"] }, "ayar.json");
	if (r.canceled) return null;
	const j = JSON.parse(fs.readFileSync(r.filePaths[0], "utf8").replace(/^\ufeff/, ""));
	// Portre klasörü ayar dosyasının bulunduğu yere göre yazılır (ör. "portreler")
	if (typeof j.portre_klasoru === "string" && j.portre_klasoru) j.portre_klasoru_tam = path.resolve(path.dirname(r.filePaths[0]), j.portre_klasoru);
	return j;
});

ele("dosyayi-goster", (d) => { if (!process.env.WORDBOUGH_TEST_KLASORU) shell.showItemInFolder(d); });

// Word'den aktarım: .docx → HTML (mammoth, internetsiz)
ele("word-ac", async () => {
	const r = await acPenceresi({ title: t("Word belgesi aç"), filters: [{ name: t("Word belgesi"), extensions: ["docx"] }], properties: ["openFile"] }, "ice-aktar.docx");
	if (r.canceled) return null;
	const mammoth = require("mammoth");
	const sonuc = await mammoth.convertToHtml({ path: r.filePaths[0] }, {
		styleMap: ["p[style-name='Title'] => h1:fresh", "p[style-name='Subtitle'] => h2:fresh", "p[style-name='Quote'] => blockquote:fresh"],
	});
	return { ad: path.basename(r.filePaths[0], ".docx"), html: sonuc.value, uyarilar: sonuc.messages.length };
});

// --- Dış dosya bağlantısı ---------------------------------------------------------------
// Bir diyalog bölümü bir diyalog dosyasına (ör. .dialogue) bağlanır. Belgede değişince dosyaya yazılır;
// dosya başka bir programda değişirse uygulamaya haber verilir.

const sonMetin = new Map(); // dosya → bildiğimiz son içerik (kendi yazdığımızı geri bildirmemek için)
const izlenen = new Set();

ele("baglanti-dosyasi-sec", async (onerilenAd) => {
	const r = await kaydetPenceresi({
		title: t(".dialogue dosyası seç ya da oluştur"), defaultPath: dosyaAdiTemizle(onerilenAd || "diyalog") + ".dialogue",
		filters: BICIM_SUZGECLERI,
	}, "bagli.dialogue");
	return r.canceled ? null : r.filePath;
});

ele("baglanti-dosyasi-ac", async () => {
	const r = await acPenceresi({ title: t(".dialogue dosyası aç"), filters: BICIM_SUZGECLERI, properties: ["openFile"] }, "disaridan.dialogue");
	if (r.canceled) return null;
	return { dosya: r.filePaths[0], metin: fs.readFileSync(r.filePaths[0], "utf8") };
});

// Bütün diyalogları bağlamak için oyun klasörü
ele("oyun-klasoru-sec", async () => {
	const testKlasoru = testYolu("oyun-diyaloglari");
	if (testKlasoru) { fs.mkdirSync(testKlasoru, { recursive: true }); return testKlasoru; }
	const r = await dialog.showOpenDialog(pencere, { title: t("Diyalogların duracağı oyun klasörünü seç"), properties: ["openDirectory", "createDirectory"] });
	return r.canceled ? null : r.filePaths[0];
});
ele("yol-birlestir", (klasor, ad) => path.join(klasor, dosyaAdiTemizle(ad)));
ele("klasor-var", (k) => !!k && fs.existsSync(k));
ele("proje-yolu", (dosya) => require("./oyun-projesi.js").projeYolu(dosya));

ele("baglanti-oku", (dosya) => (fs.existsSync(dosya) ? fs.readFileSync(dosya, "utf8") : null));

// Sonuç: { yazildi } | { cakisma, disaridaki } (dosya biz görmeden değişmiş) | { silindi } (dosya silinmiş)
ele("baglanti-yaz", (dosya, metin, zorla) => {
	const var_ = fs.existsSync(dosya);
	const disk = var_ ? fs.readFileSync(dosya, "utf8") : null;
	if (disk === metin) { sonMetin.set(dosya, metin); return { yazildi: false }; }
	if (!zorla && sonMetin.has(dosya)) {
		const bilinen = sonMetin.get(dosya);
		if (!var_ && bilinen !== null) return { silindi: true };
		if (var_ && disk !== bilinen) return { cakisma: true, disaridaki: disk };
	}
	guvenliYaz(dosya, metin);
	sonMetin.set(dosya, metin);
	return { yazildi: true };
});

ele("baglanti-izle", (dosyalar) => {
	for (const d of [...izlenen]) if (!dosyalar.includes(d)) { fs.unwatchFile(d); izlenen.delete(d); }
	for (const d of dosyalar) {
		if (izlenen.has(d)) continue;
		izlenen.add(d);
		if (!sonMetin.has(d)) sonMetin.set(d, fs.existsSync(d) ? fs.readFileSync(d, "utf8") : null);
		fs.watchFile(d, { interval: 1000 }, () => {
			let metin = null;
			try { metin = fs.readFileSync(d, "utf8"); } catch (_) {
				// Dosya silindi: bir kez haber ver
				if (sonMetin.get(d) !== null && !fs.existsSync(d)) { sonMetin.set(d, null); if (pencere) pencere.webContents.send("baglanti-silindi", d); }
				return;
			}
			if (metin === sonMetin.get(d)) return;
			sonMetin.set(d, metin);
			if (pencere) pencere.webContents.send("baglanti-degisti", d, metin);
		});
	}
	return true;
});
