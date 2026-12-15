// Uygulama testi (yeni özellikler): Dene'de değişkenler, bul ve değiştir, düğüm etiketleri, eski sürümü karşılaştırma.
// Uygulamayı gerçekten açar (Electron); her şey geçici bir klasörde olur.
//
// Çalıştırmak:  node test/yeni_ozellikler_testi.js

const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawn } = require("node:child_process");
const { UZANTI } = require("../ana/depo.js");

const KOK = path.join(__dirname, "..");
const CIKTI = path.join(__dirname, "cikti");
const GECICI = fs.mkdtempSync(path.join(os.tmpdir(), require("../ortak/kimlik.js").kimlik + "-yeni-"));
const VERI = path.join(GECICI, "veri"), Y1 = path.join(GECICI, "Yedek1"), Y2 = path.join(GECICI, "Yedek2"), DIS = path.join(GECICI, "disari");
fs.mkdirSync(DIS, { recursive: true });
fs.mkdirSync(CIKTI, { recursive: true });

const DIYALOG = [
	"~ baslangic",
	"# @etiket: taslak",
	"Ada: Ada burada. Kapıyı açayım mı?",
	"- Aç [if hikaye.anahtar] => acik",
	"- Bekle => bekle",
	"~ bekle",
	"Ada: Anahtarı buldum.",
	"$> hikaye.anahtar = true",
	"$> hikaye.sayac = hikaye.sayac + 1",
	"=> baslangic",
	"~ acik",
	"if hikaye.sayac > 1",
	"\t=> cok",
	"else",
	"\t=> END",
	"~ cok",
	"Ada: Çok bekledim.",
	"=> END",
	"",
].join("\n");

async function cdp(port) {
	let hedef;
	for (let i = 0; i < 150 && !hedef; i++) {
		try { hedef = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((x) => x.type === "page" && x.url.includes("index.html")); } catch (_) { /* açılıyor */ }
		if (!hedef) await new Promise((r) => setTimeout(r, 200));
	}
	if (!hedef) throw new Error("uygulamaya bağlanılamadı");
	const ws = new WebSocket(hedef.webSocketDebuggerUrl);
	await new Promise((ok, red) => { ws.onopen = ok; ws.onerror = red; });
	let n = 0;
	const bekleyen = new Map();
	ws.onmessage = (m) => { const v = JSON.parse(m.data); if (v.id && bekleyen.has(v.id)) { bekleyen.get(v.id)(v); bekleyen.delete(v.id); } };
	const gonder = (method, params = {}) => new Promise((ok, red) => {
		const id = ++n;
		bekleyen.set(id, (v) => (v.error ? red(new Error(v.error.message)) : ok(v.result)));
		ws.send(JSON.stringify({ id, method, params }));
	});
	return { gonder, kapat: () => ws.close() };
}

async function main() {
	const electron = require("electron");
	const port = 9800 + Math.floor(Math.random() * 150);
	const uyg = spawn(electron, [KOK, `--remote-debugging-port=${port}`], {
		env: Object.assign({}, process.env, { WORDBOUGH_VERI: VERI, WORDBOUGH_YEDEKLER: [Y1, Y2].join(path.delimiter), WORDBOUGH_TEST_KLASORU: DIS, WORDBOUGH_DIL: "tr" }),
		stdio: "ignore",
	});
	let c, hata = 0;
	const kontrol = (k, m) => { console.log((k ? "✔ " : "✖ ") + m); if (!k) hata++; };
	const bekle = (ms = 250) => new Promise((r) => setTimeout(r, ms));
	try {
		c = await cdp(port);
		const { gonder } = c;
		await gonder("Runtime.enable");
		await gonder("Emulation.setDeviceMetricsOverride", { width: 1600, height: 960, deviceScaleFactor: 1, mobile: false });
		const js = async (ifade) => {
			const r = await gonder("Runtime.evaluate", { expression: ifade, awaitPromise: true, returnByValue: true });
			if (r.exceptionDetails) throw new Error("Sayfada hata: " + (r.exceptionDetails.exception?.description || r.exceptionDetails.text));
			return r.result.value;
		};
		const foto = async (ad) => {
			await bekle(400);
			const r = await gonder("Page.captureScreenshot", { format: "png" });
			fs.writeFileSync(path.join(CIKTI, ad), Buffer.from(r.data, "base64"));
			console.log("  📷 test/cikti/" + ad);
		};
		const tikla = (s) => js(`(() => { const e = document.querySelector(${JSON.stringify(s)}); if (!e) throw new Error("yok: " + ${JSON.stringify(s)}); e.click(); return true; })()`);
		const tus = async (key, code, kod, degistirici = 0) => { await gonder("Input.dispatchKeyEvent", { type: "keyDown", key, code, windowsVirtualKeyCode: kod, modifiers: degistirici }); await gonder("Input.dispatchKeyEvent", { type: "keyUp", key, code, windowsVirtualKeyCode: kod, modifiers: degistirici }); await bekle(300); };
		const CTRL = 2;
		const hazirla = async () => {
			for (let i = 0; i < 60 && !(await js("!!document.querySelector('#kurulum[open]') || !!(window.Masa && window.Masa.D.ad)").catch(() => false)); i++) await bekle(200);
			await js(`window.__hatalar = window.__hatalar || []; addEventListener("error", e => __hatalar.push(e.message)); addEventListener("unhandledrejection", e => __hatalar.push(String(e.reason && e.reason.stack || e.reason))); window.confirm = () => true; true`);
		};
		await hazirla();
		if (await js("!!document.querySelector('#kurulum[open]')")) await tikla("#btn-kurulum-tamam");
		for (let i = 0; i < 40 && !(await js("!!(window.Masa && window.Masa.D.ad)")); i++) await bekle(200);

		// Kâğıt + bir diyalog
		await js(`(() => {
			const k = document.querySelector("#kagit");
			k.innerHTML = "<h1>Kapı</h1><p>Ada kapıyı açtı. Ada güldü.</p><p><br></p>";
			const r = document.createRange(); r.selectNodeContents(k.querySelector("p")); r.collapse(false);
			getSelection().removeAllRanges(); getSelection().addRange(r);
			k.dispatchEvent(new Event("input", { bubbles: true }));
			Masa.panelAc(true); Masa.diyalogEkle();
			const id = Masa.D.bolum;
			Masa.D.belge.diyaloglar[id].metin = ${JSON.stringify(DIYALOG)};
			Masa.bolumAc(id);
			return true;
		})()`);
		await bekle(500);
		await js("Masa.kaydet(true)");

		// 1) Düğüm etiketleri
		kontrol(await js(`document.querySelector('.dugum[data-ad="baslangic"] .etiket-rozet')?.textContent`) === "taslak", "panelde düğümün etiketi görünüyor");
		kontrol(await js(`document.querySelector('#kagit figure.dal-blok .etiket-rozet')?.textContent`) === "taslak", "kâğıttaki diyalogda düğümün etiketi görünüyor");
		await js(`Masa.panel.sec("baslangic")`); await bekle(200);
		kontrol(await js(`[...document.querySelectorAll("#panel .satir-duzen.t-yorum")].length === 0`), "etiket satırı cümle listesinde ayrı satır olarak çıkmıyor");
		await js(`[...document.querySelectorAll(".etiket-hizli button")].find(b => b.textContent === "bitti").click()`); await bekle(300);
		await js(`(() => { const g = document.querySelector(".not-girdi"); g.value = "Ada daha kararsız olsun"; g.dispatchEvent(new Event("change")); })()`); await bekle(300);
		const metinEt = await js(`Masa.D.belge.diyaloglar[Masa.D.bolum].metin`);
		kontrol(metinEt.startsWith("~ baslangic\n# @etiket: bitti\n# @not: Ada daha kararsız olsun\nAda: Ada burada."), "etiket değişti ve not eklendi, dosyaya yorum satırı olarak yazıldı");
		kontrol(metinEt.split("\n").slice(4).join("\n") === DIYALOG.split("\n").slice(3).join("\n"), "dosyanın geri kalanı aynen kaldı");
		kontrol(await js(`!!document.querySelector('.dugum[data-ad="baslangic"] .not-rozet')`), "notlu düğümde not işareti var");
		kontrol(await js(`document.querySelector("#panel .satirlar .satir-duzen .satir-dugme button").disabled`), "etiketli düğümün ilk satırı yukarı taşınamıyor (etiket satırı yerinde kalır)");
		await foto("yeni_1_etiketler.png");

		// Çeviri kimliği ([ID:…]) kutuda görünmez, yazı değişince korunur
		await js(`(() => { const id = Masa.D.bolum; Masa.D.belge.diyaloglar[id].metin = Masa.D.belge.diyaloglar[id].metin.replace("Ada: Ada burada. Kapıyı açayım mı?", "Ada: Ada burada. Kapıyı açayım mı? [ID:kapi_1]").replace("- Bekle => bekle", "- Bekle [ID:kapi_2] => bekle"); Masa.bolumAc(id); Masa.panel.sec("baslangic"); return true; })()`); await bekle(300);
		const kutular = await js(`[...document.querySelectorAll("#panel .satir-duzen input.metin")].map(g => g.value)`);
		kontrol(!kutular.some((x) => x.includes("[ID:")) && (await js(`document.querySelectorAll("#panel .kimlik-rozet").length`)) === 2, "kutularda [ID:…] görünmüyor, yerine rozet var: " + kutular.join(" | "));
		await js(`(() => { for (const g of document.querySelectorAll("#panel .satir-duzen input.metin")) { if (g.value.startsWith("Ada burada")) { g.value = "Ada burada. Kapıyı açayım mı acaba?"; g.dispatchEvent(new Event("input")); } if (g.value === "Bekle") { g.value = "Biraz bekle"; g.dispatchEvent(new Event("input")); } } })()`); await bekle(300);
		const kimlikli = await js(`Masa.D.belge.diyaloglar[Masa.D.bolum].metin`);
		kontrol(kimlikli.includes("Ada: Ada burada. Kapıyı açayım mı acaba? [ID:kapi_1]") && kimlikli.includes("- Biraz bekle [ID:kapi_2] => bekle"), "yazı değişince kimlik ve hedef korundu");
		await js(`(() => { const id = Masa.D.bolum; Masa.D.belge.diyaloglar[id].metin = Masa.D.belge.diyaloglar[id].metin.replace(" acaba? [ID:kapi_1]", "?").replace("- Biraz bekle [ID:kapi_2] => bekle", "- Bekle => bekle"); Masa.bolumAc(id); Masa.panel.sec("baslangic"); return true; })()`); await bekle(300);

		// 2) Dene: değişkenler
		await js(`Masa.panel._kip = "sohbet"; Masa.panel.oynatBaslat("baslangic")`); await bekle(300);
		const secimler = () => js(`[...document.querySelectorAll("#panel .secimler button")].map(b => b.textContent + (b.classList.contains("kapali") ? " [kapalı]" : ""))`);
		let s = await secimler();
		kontrol(s[0] === "Aç (tutmuyor) [kapalı]" && s[1] === "Bekle", "anahtar yokken 'Aç' tutmuyor gösteriliyor: " + s.join(" | "));
		kontrol(await js(`[...document.querySelectorAll(".deg-satir .deg-ad")].map(e => e.textContent).join(",")`) === "anahtar,sayac", "değişken panelinde belgedeki değişkenler var");
		await js(`[...document.querySelectorAll("#panel .secimler button")][1].click()`); await bekle(200);
		const deg = await js(`({ ...Masa.panel.oynat.deg })`);
		kontrol(deg.anahtar === true && deg.sayac === 1, "Bekle düğümüne girince atamalar uygulandı: " + JSON.stringify(deg));
		kontrol(await js(`document.querySelectorAll(".deg-satir.degisti").length`) === 2, "değişen değişkenler işaretli");
		await js(`document.querySelector("#panel .secimler button").click()`); await bekle(200);
		s = await secimler();
		kontrol(s[0] === "Aç", "anahtar alınınca 'Aç' seçilebiliyor: " + s.join(" | "));
		await js(`document.querySelector("#panel .secimler button").click()`); await bekle(200);
		s = await secimler();
		kontrol(/tutmuyor/.test(s[0]) && s[1].startsWith("✓"), "sayaç 1'ken koşul tutmuyor, Değilse seçili: " + s.join(" | "));
		await js(`(() => { const g = [...document.querySelectorAll(".deg-satir")].find(x => x.textContent.startsWith("sayac")).querySelector("input"); g.value = "5"; g.dispatchEvent(new Event("change")); })()`); await bekle(200);
		s = await secimler();
		kontrol(s[0].startsWith("✓") && /tutmuyor/.test(s[1]), "sayaç elle 5 yapılınca öbür dal tutuyor: " + s.join(" | "));
		await js(`Masa.panel.oynat.kip = Masa.panel._kip = "oyun"; Masa.panel.oynatCiz()`); await bekle(300);
		kontrol(await js(`!!document.querySelector(".deg-paneli") && document.querySelectorAll(".oyun-secenekler div.kapali").length === 1`), "oyun görünümünde de değişken paneli ve kapalı seçenek görünüyor");
		await foto("yeni_2_dene_degiskenler.png");
		await js(`(() => { const g = [...document.querySelectorAll(".deg-satir")].find(x => x.textContent.startsWith("anahtar")).querySelector("input"); g.click(); })()`); await bekle(200);
		kontrol(await js(`Masa.panel.oynat.deg.anahtar`) === false, "onay kutusuyla değişken elle değiştirildi");
		await js(`[...document.querySelectorAll(".deg-paneli button")].find(b => b.textContent === "Sıfırla").click()`); await bekle(200);
		kontrol(await js(`Masa.panel.oynat.deg.sayac === false && Masa.panel.oynat.deg.anahtar === false`), "Sıfırla başlangıç değerlerine döndürdü");
		await js(`Masa.panel.oynat = null; Masa.panel.duzenCiz()`);
		// Düğüm gövdesindeki if bloğu ve sonda eğik çizgili [if x /] yazımı
		const IC_ICE = ["~ a", "$> hikaye.p = 1", "$> hikaye.p += 2", "$> hikaye.p -= 2", "$> hikaye.sayi += 4", "$> hikaye.sayi *= 3", "if hikaye.p > 0", "\t$> hikaye.q = true", "else", "\t$> hikaye.r = true", "- Git [if hikaye.q /] => b", "- Kal [if hikaye.r /] => END", "~ b", "=> END", ""].join("\n");
		const asilMetin = await js(`Masa.D.belge.diyaloglar[Masa.D.bolum].metin`);
		await js(`(() => { const id = Masa.D.bolum; Masa.D.belge.diyaloglar[id].metin = ${JSON.stringify(IC_ICE)}; Masa.bolumAc(id); Masa.panel._kip = "sohbet"; Masa.panel.oynatBaslat("a"); return true; })()`); await bekle(300);
		const icDeg = await js(`({ ...Masa.panel.oynat.deg })`);
		s = await secimler();
		kontrol(icDeg.sayi === 12, "+= ve *= eski değerle hesaplandı (eski yoksa 0): " + icDeg.sayi);
		const islemler = await js(`(() => { Masa.panel.oynat = null; Masa.panel.duzenCiz(); return [...document.querySelectorAll("#panel .t-degisken .islem-sec")].map(x => x.value); })()`);
		kontrol(islemler.join(",") === "=,+=,-=,+=,*=,=,=", "düzenleyicide işlem görünüyor: " + islemler.join(","));
		await js(`(() => { const x = document.querySelectorAll("#panel .t-degisken .islem-sec")[1]; x.value = "*="; x.dispatchEvent(new Event("change")); })()`); await bekle(300);
		const islemMetni = await js(`Masa.D.belge.diyaloglar[Masa.D.bolum].metin`);
		kontrol(islemMetni.includes("$> hikaye.p *= 2\n$> hikaye.p -= 2") && islemMetni.includes("$> hikaye.p = 1\n"), "işlem değiştirilince dosyaya doğru yazıldı");
		await js(`Masa.panel._kip = "sohbet"; Masa.panel.oynatBaslat("a")`); await bekle(300);
		kontrol(icDeg.p === 1 && icDeg.q === true && icDeg.r === false, "düğüm içindeki if bloğunda yalnız tutan dalın ataması uygulandı: " + JSON.stringify(icDeg));
		kontrol(s[0] === "Git" && s[1] === "Kal (biter) (tutmuyor) [kapalı]", "[if x /] yazımı doğru hesaplandı: " + s.join(" | "));
		await js(`(() => { const id = Masa.D.bolum; Masa.D.belge.diyaloglar[id].metin = ${JSON.stringify(asilMetin)}; Masa.bolumAc(id); Masa.panel.oynat = null; Masa.panel.sec("baslangic"); return true; })()`); await bekle(300);

		// Eski sürüm için: şimdiki kaydı eski bir tarihle "eski" klasörüne koy
		await js("Masa.kaydet(true)");
		const dosya = fs.readdirSync(Y1).find((x) => x.endsWith(UZANTI));
		fs.mkdirSync(path.join(Y1, "eski"), { recursive: true });
		const eskiAd = dosya.slice(0, -UZANTI.length) + " (2026-01-01 10.00)";
		fs.copyFileSync(path.join(Y1, dosya), path.join(Y1, "eski", eskiAd + UZANTI));
		fs.mkdirSync(path.join(Y2, "eski"), { recursive: true });
		fs.copyFileSync(path.join(Y1, dosya), path.join(Y2, "eski", eskiAd + UZANTI));

		// 3) Bul ve değiştir
		await js(`document.querySelector("#kagit").focus()`);
		await tus("f", "KeyF", 70, CTRL);
		kontrol(await js(`!document.querySelector("#bul-cubugu").hidden`), "Ctrl+F bul çubuğunu açtı");
		await js(`(() => { const g = document.querySelector("#bul-cubugu .bul-girdi"); g.value = "Ada"; g.dispatchEvent(new Event("input")); })()`); await bekle(300);
		kontrol(await js(`document.querySelector(".bul-sayac").textContent`) === "1/4 · 2 diyalogda", "harfe dikkat etmeden: kâğıtta 2, diyalogda 2 (\"burada\" içindeki dahil; karakter adı sayılmadı): " + await js(`document.querySelector(".bul-sayac").textContent`));
		await js(`(() => { const h = document.querySelector(".bul-harf input"); h.checked = true; h.dispatchEvent(new Event("change")); })()`); await bekle(200);
		kontrol(await js(`document.querySelector(".bul-sayac").textContent`) === "1/3 · 1 diyalogda", "Aa açıkken yalnız büyük harfli Ada: " + await js(`document.querySelector(".bul-sayac").textContent`));
		kontrol(await js(`CSS.highlights.get("bul")?.size`) === 2, "kâğıttaki eşleşmeler boyandı");
		await js(`(() => { const g = document.querySelector("#bul-cubugu .bul-girdi"); g.value = "acik"; g.dispatchEvent(new Event("input")); })()`); await bekle(200);
		kontrol(await js(`document.querySelector(".bul-sayac").textContent`) === "Yok", "seçenekteki => hedef ve [if …] aranmıyor");
		await tus("h", "KeyH", 72, CTRL);
		kontrol(await js(`document.querySelector("#bul-cubugu").classList.contains("degistir")`), "Ctrl+H değiştir satırını açtı");
		await js(`(() => { const g = document.querySelector("#bul-cubugu .bul-girdi"); g.value = "Ada"; g.dispatchEvent(new Event("input")); const y = document.querySelectorAll("#bul-cubugu .bul-girdi")[1]; y.value = "Ece"; })()`); await bekle(200);
		await js(`[...document.querySelectorAll("#bul-cubugu button")].find(b => b.textContent === "Tümü").click()`); await bekle(500);
		const kagitYazi = await js(`document.querySelector("#kagit p").textContent`);
		const dMetin = await js(`Masa.D.belge.diyaloglar[Masa.D.bolum].metin`);
		kontrol(kagitYazi === "Ece kapıyı açtı. Ece güldü.", "kâğıtta hepsi değişti: " + kagitYazi);
		kontrol(dMetin.includes("Ada: Ece burada. Kapıyı açayım mı?") && dMetin.includes("# @not: Ada daha kararsız olsun"), "diyalogda cümle değişti; karakter adı ve not değişmedi");
		await foto("yeni_3_bul_degistir.png");
		// Diyalog cümlesine "=>" ya da "[" giden değiştirme yapılmaz
		const onceki = await js(`Masa.D.belge.diyaloglar[Masa.D.bolum].metin`);
		await js(`(() => { const g = document.querySelector("#bul-cubugu .bul-girdi"); g.value = "Bekle"; g.dispatchEvent(new Event("input")); const y = document.querySelectorAll("#bul-cubugu .bul-girdi")[1]; y.value = "Kaç => son"; })()`); await bekle(200);
		await js(`[...document.querySelectorAll("#bul-cubugu button")].find(b => b.textContent === "Tümü").click()`); await bekle(400);
		kontrol((await js(`Masa.D.belge.diyaloglar[Masa.D.bolum].metin`)) === onceki, "yeni yazıda => varken diyalog satırı değiştirilmedi (uyarı verildi)");
		await js(`(() => { const y = document.querySelectorAll("#bul-cubugu .bul-girdi")[1]; y.value = "Ece"; const g = document.querySelector("#bul-cubugu .bul-girdi"); g.value = "Ada"; g.dispatchEvent(new Event("input")); })()`); await bekle(200);
		await js(`document.execCommand("undo")`); await bekle(200);
		kontrol(/Ada/.test(await js(`document.querySelector("#kagit p").textContent`)), "kâğıttaki değiştirme Ctrl+Z ile geri alınabiliyor");
		await js(`Masa.panel.geriAl()`); await bekle(200);
		kontrol((await js(`Masa.D.belge.diyaloglar[Masa.D.bolum].metin`)).includes("Ada: Ada burada."), "açık diyalogdaki değiştirme panelin geri al'ıyla geri alınabiliyor");
		await js(`(() => { const g = document.querySelector("#bul-cubugu .bul-girdi"); g.focus(); g.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })); })()`); await bekle(200);
		kontrol(await js(`document.querySelector("#bul-cubugu").hidden && !CSS.highlights.has("bul")`), "Esc bul çubuğunu kapattı ve boyayı kaldırdı");
		// Bir değişiklik daha (karşılaştırmada görünsün)
		await js(`(() => { const k = document.querySelector("#kagit"); k.querySelector("p").textContent = "Ece kapıyı açtı. Ece güldü."; k.dispatchEvent(new Event("input", { bubbles: true })); })()`);
		await js("Masa.kaydet(true)");

		// Tek tek Değiştir: yeni yazı aranan yazıyı içeriyorsa sıradaki eşleşmeye geçer
		await js(`(() => { const k = document.querySelector("#kagit"); k.querySelector("p").textContent = "ada x ada"; k.dispatchEvent(new Event("input", { bubbles: true })); k.focus(); })()`); await bekle(300);
		await tus("h", "KeyH", 72, CTRL);
		await js(`(() => { const h = document.querySelector(".bul-harf input"); h.checked = true; h.dispatchEvent(new Event("change")); const g = document.querySelector("#bul-cubugu .bul-girdi"); g.value = "ada"; g.dispatchEvent(new Event("input")); document.querySelectorAll("#bul-cubugu .bul-girdi")[1].value = "adam"; })()`); await bekle(300);
		for (let n = 0; n < 2; n++) { await js(`[...document.querySelectorAll("#bul-cubugu button")].find(b => b.textContent === "Değiştir").click()`); await bekle(300); }
		kontrol(await js(`document.querySelector("#kagit p").textContent`) === "adam x adam", "tek tek değiştirme sıradakine geçti: " + await js(`document.querySelector("#kagit p").textContent`));
		await js(`(() => { const g = document.querySelector("#bul-cubugu .bul-girdi"); g.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })); const k = document.querySelector("#kagit"); k.querySelector("p").textContent = "Ece kapıyı açtı. Ece güldü."; k.dispatchEvent(new Event("input", { bubbles: true })); })()`);
		await js("Masa.kaydet(true)");
		kontrol(JSON.stringify(await js(`Karsilastir.kagitParcalari("Line one<b>!</b><div>Line two</div>tail")`)) === JSON.stringify(["Line one!", "Line two", "tail"]), "karşılaştırma kökteki yazıyı da paragraf sayıyor");
		// Bağlantılı belge: kopyalar oyun dosyasına ve Kaydet… yerlerine bağlı kalmamalı
		const BAG = path.join(DIS, "bag.dialogue");
		await js(`(() => { Masa.D.belge.diyaloglar[Masa.D.bolum].disDosya = ${JSON.stringify(BAG)}; Masa.D.belge.disKopyalar = [${JSON.stringify(DIS)}]; return true; })()`);
		await js("Masa.kaydet(true)");

		// 4) Eski sürümü karşılaştırma
		await tikla("#btn-ayarlar"); await bekle(500);
		const surumler = await js(`[...document.querySelectorAll("#eski-surumler button")].map(b => b.textContent)`);
		kontrol(surumler.filter((x) => x === eskiAd).length === 1, "aynı eski sürüm iki yedekte olsa da listede bir kez: " + surumler.join(" | "));
		await js(`[...document.querySelectorAll("#eski-surumler button")].find(b => b.textContent === ${JSON.stringify(eskiAd)}).click()`); await bekle(600);
		kontrol(await js(`!!document.querySelector("dialog.karsilastir-pencere[open]")`), "karşılaştırma penceresi açıldı");
		const fark = await js(`({ del: [...document.querySelectorAll(".karsilastirma del")].map(e => e.textContent), ins: [...document.querySelectorAll(".karsilastirma ins")].map(e => e.textContent), basliklar: [...document.querySelectorAll(".karsilastirma h3")].map(e => e.textContent) })`);
		kontrol(fark.del.includes("Ada") && fark.ins.includes("Ece") && fark.basliklar[0] === "Yazı", "değişen sözcükler yan yana: " + JSON.stringify(fark));
		await foto("yeni_4_karsilastirma.png");
		await js(`[...document.querySelectorAll("dialog.karsilastir-pencere button")].find(b => b.textContent === "Bu sürüme dön").click()`); await bekle(1200);
		kontrol(await js(`document.querySelector("#kagit p").textContent`) === "Ada kapıyı açtı. Ada güldü.", "belge eski sürüme döndü");
		const belgeler = await js(`[...document.querySelectorAll(".belge-oge .ad")].map(e => e.textContent)`);
		kontrol(belgeler.some((x) => x.includes("(dönmeden önce)")), "şimdiki hâli ayrı belge olarak saklandı: " + belgeler.join(" | "));
		const kopya = await js(`(async () => { const ad = [...document.querySelectorAll(".belge-oge .ad")].map(e => e.textContent).find(x => x.includes("(dönmeden önce)")); const r = await masa.oku(ad); return { bag: Object.values(r.veri.diyaloglar).map(d => d.disDosya), dis: r.veri.disKopyalar }; })()`);
		kontrol(kopya.bag.every((x) => !x) && kopya.dis.length === 0, "kopya oyun dosyasına ve Kaydet… yerlerine bağlı değil: " + JSON.stringify(kopya));
		kontrol(await js(`Object.values(Masa.D.belge.diyaloglar).some(d => d.disDosya === ${JSON.stringify(BAG)}) && Masa.D.belge.disKopyalar.length === 1`), "geri dönen belge bağlantılarını korudu");
		kontrol(await js(`!document.querySelector("dialog[open]")`), "pencereler kapandı");

		// 5) İngilizce: yeni ekranlarda Türkçe kalmamalı
		await tikla("#btn-ayarlar"); await bekle(300);
		await js(`(() => { const s = document.querySelector("#ayar-dil"); s.value = "en"; s.dispatchEvent(new Event("change")); })()`);
		await bekle(2500);
		await hazirla();
		for (let i = 0; i < 40 && !(await js("!!(window.Masa && window.Masa.D.ad)").catch(() => false)); i++) await bekle(200);
		await js(`(() => { Masa.panelAc(true); const id = Object.keys(Masa.D.belge.diyaloglar)[0]; if (id) Masa.bolumAc(id); Masa.panel.sec("baslangic"); Masa.panel._kip = "sohbet"; Masa.panel.oynatBaslat("bekle"); return true; })()`); await bekle(500);
		await js(`document.querySelector("#kagit").focus()`);
		await tus("h", "KeyH", 72, CTRL);
		await js(`(() => { const g = document.querySelector("#bul-cubugu .bul-girdi"); g.value = "Ada"; g.dispatchEvent(new Event("input")); })()`); await bekle(300);
		const KULLANICI = "#kagit, #belge-adi, .belge-oge, #bolum-sec, #anahat a, .d-satir, .p-yazi, .dugum .ad, .dugum-adi, .balon, .secim-yapildi, .secimler, .oyun-kutu, .oyun-isim, .oyun-secenekler, .yer-tutucu, datalist, #boyut, .komut-sec, .uyarilar, option, #kayit-durumu, #ayar-yerler code, #kurulum code, #da-komutlar, .etiket-rozet, .not-rozet, .fark-sol, .fark-sag, .karsilastir-pencere h2, .deg-ad, .satir-duzen, .not-girdi, .etiket-girdi, #eski-surumler, .oyun-not";
		const turkceKalanlar = async () => js(`(() => {
			const kalan = new Set();
			const tr = /[çğıöşüÇĞİÖŞÜ]|\\b(ve|bir|ile|için|yok|var|olarak)\\b/;
			const gez = (e) => {
				if (e.matches && e.matches(${JSON.stringify(KULLANICI)})) return;
				if (e.hidden) return;
				for (const a of ["title", "placeholder"]) { const v = e.getAttribute && e.getAttribute(a); if (v && tr.test(v)) kalan.add("[" + a + "] " + v); }
				for (const c of e.childNodes) {
					if (c.nodeType === 3) { const m = c.textContent.trim(); if (m && tr.test(m)) kalan.add(m); }
					else if (c.nodeType === 1 && c.tagName !== "SCRIPT" && c.tagName !== "STYLE") gez(c);
				}
			};
			gez(document.body);
			return [...kalan];
		})()`);
		let kalanlar = await turkceKalanlar();
		await foto("yeni_5_ingilizce.png");
		await tikla("#btn-ayarlar"); await bekle(500);
		const ilkSurum = await js(`(() => { const b = document.querySelector("#eski-surumler button"); if (b) b.click(); return !!b; })()`); await bekle(600);
		if (ilkSurum) kalanlar = kalanlar.concat(await turkceKalanlar());
		await foto("yeni_6_ingilizce_karsilastirma.png");
		kalanlar = [...new Set(kalanlar)];
		kontrol(kalanlar.length === 0, "İngilizce yeni ekranlarda Türkçe kalan arayüz yazısı yok" + (kalanlar.length ? ":\n    " + kalanlar.join("\n    ") : ""));
		await js(`document.querySelectorAll("dialog[open]").forEach(d => d.close())`);
		await tikla("#btn-ayarlar"); await bekle(200);
		await js(`(() => { const s = document.querySelector("#ayar-dil"); s.value = "tr"; s.dispatchEvent(new Event("change")); })()`); await bekle(2000);

		const sayfaHatalari = await js(`window.__hatalar || []`).catch(() => []);
		kontrol(sayfaHatalari.length === 0, "sayfada hata yok" + (sayfaHatalari.length ? ": " + sayfaHatalari.join(" | ") : ""));
	} finally {
		if (c) c.kapat();
		uyg.kill();
		setTimeout(() => { try { fs.rmSync(GECICI, { recursive: true, force: true }); } catch (_) { /* kilitli */ } }, 800);
	}
	console.log(hata ? `\n${hata} kontrol başarısız` : "\nHepsi geçti ✓");
	process.exitCode = hata ? 1 : 0;
}

main().catch((e) => { console.error(e); process.exitCode = 1; });
