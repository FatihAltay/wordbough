// Uygulama testi (yazma, bölme, okuma, denetim): beta.10 özellikleri gerçek klavye ve fare olaylarıyla.
//
// Çalıştırmak:  node test/bolme_testi.js

const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawn } = require("node:child_process");
const { UZANTI } = require("../ana/depo.js");

const KOK = path.join(__dirname, "..");
const ACILIS = `(async () => { const b = (ms) => new Promise((r) => setTimeout(r, ms)); for (let i = 0; i < 30 && !document.querySelector("#acilis"); i++) { if (window.Masa && Masa.D.ad && i > 8) break; await b(100); } const a = document.querySelector("#acilis"); if (!a) return "yok"; if (Masa.D.ad) { Masa.acilis.kapat(); return "kapandi"; } a.querySelector(".acilis-yeni.ornek").click(); for (let i = 0; i < 50 && !Masa.D.ad; i++) await b(100); return "ornek"; })()`;
const CIKTI = path.join(__dirname, "cikti");
const GECICI = fs.mkdtempSync(path.join(os.tmpdir(), require("../ortak/kimlik.js").kimlik + "-bolme-"));
const VERI = path.join(GECICI, "veri"), Y1 = path.join(GECICI, "Yedek1"), Y2 = path.join(GECICI, "Yedek2"), DIS = path.join(GECICI, "disari");
fs.mkdirSync(DIS, { recursive: true });
fs.mkdirSync(CIKTI, { recursive: true });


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
	const port = 8900 + Math.floor(Math.random() * 150);
	// WORDBOUGH_EXE verilirse paketlenmiş uygulama denenir
	const uyg = spawn(process.env.WORDBOUGH_EXE || electron, [...(process.env.WORDBOUGH_EXE ? [] : [KOK]), `--remote-debugging-port=${port}`], {
		env: Object.assign({ WORDBOUGH_GIZLI: "1" }, process.env, { WORDBOUGH_VERI: VERI, WORDBOUGH_YEDEKLER: [Y1, Y2].join(path.delimiter), WORDBOUGH_TEST_KLASORU: DIS, WORDBOUGH_DIL: "tr" }),
		stdio: "ignore",
	});
	let c, hata = 0;
	const kontrol = (k, m) => { console.log((k ? "✔ " : "✖ ") + m); if (!k) hata++; };
	const bekle = (ms = 250) => new Promise((r) => setTimeout(r, ms));
	try {
		c = await cdp(port);
		const { gonder } = c;
		await gonder("Runtime.enable");
		await gonder("Emulation.setFocusEmulationEnabled", { enabled: true }); // pencere gizliyken de odak varmış gibi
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
		await js(ACILIS); for (let i = 0; i < 40 && !(await js("!!(window.Masa && window.Masa.D.ad)")); i++) await bekle(200);

		console.log(`    pencere: x=${await js("screenX")}, ${await js("outerWidth")}x${await js("outerHeight")}`);
		const yaz = async (metin) => { for (const ch of metin) { await gonder("Input.dispatchKeyEvent", { type: "keyDown", key: ch, text: ch }); await gonder("Input.dispatchKeyEvent", { type: "keyUp", key: ch }); } await bekle(150); };
		const ENTER = () => tus("Enter", "Enter", 13);
		const TAB = (shift) => tus("Tab", "Tab", 9, shift ? 8 : 0);
		const turler = () => js(`[...document.querySelectorAll("#kagit > *")].map(e => (e.className || e.tagName.toLowerCase()) + "|" + e.textContent)`);

		const fare = (type, x, y, buttons = 1) => gonder("Input.dispatchMouseEvent", { type, x, y, button: "left", buttons, clickCount: 1 });
		const yazdir = async (m) => { await gonder("Input.insertText", { text: m }); await bekle(120); };
		const metin = (n = 0) => js(`(() => { const s = [...document.querySelectorAll("#kagit figure")].map(f => Masa.D.belge.diyaloglar[f.dataset.id]); return s[${n}] ? s[${n}].metin : null; })()`);
		const sira = () => js(`[...document.querySelectorAll("#kagit > *")].map(e => e.matches("figure") ? "[" + Masa.D.belge.diyaloglar[e.dataset.id].ad + "]" : e.textContent).join("|")`);
		const dugme = (kap, yazi) => js(`(() => { const b = [...document.querySelectorAll(${JSON.stringify(kap + " button")})].find(b => b.textContent.trim() === ${JSON.stringify(yazi)}); if (!b) throw new Error("düğme yok: " + ${JSON.stringify(yazi)}); b.click(); return true; })()`).then(() => bekle(300));
		const sifirla = (html = "<p>giriş</p>") => js(`(() => { const k = document.querySelector("#kagit"); k.innerHTML = ${JSON.stringify(html)}; Masa.D.belge.diyaloglar = {}; k.focus(); getSelection().collapse(k.firstChild, 1); return 1; })()`).then(() => bekle(200));
		const odak = () => js(`(() => { const a = document.activeElement; return (a.closest(".satir-duzen") ? a.closest(".satir-duzen").className : a.id) + "=" + (a.value ?? ""); })()`);

		// 1) Boş kutu, Enter, seçenek, Devamını yaz
		await sifirla(); await tikla("#btn-diyalog"); await bekle(400);
		kontrol(await metin() === "~ baslangic\n=> END\n" && /hayalet/.test(await odak()), "yeni diyalog boş geliyor, imleç yazılacak kutuda: " + await odak());
		await yazdir("Merhaba"); await yazdir(" dünya");
		kontrol(await metin() === "~ baslangic\nMerhaba dünya\n=> END\n", "yazınca ipucu gerçek satır oldu");
		await tus("Enter", "Enter", 13); await yazdir("İkinci satır"); await tus("Enter", "Enter", 13); await tus("Enter", "Enter", 13);
		await yazdir("Üçüncü");
		kontrol(await metin() === "~ baslangic\nMerhaba dünya\nİkinci satır\nÜçüncü\n=> END\n", "Enter alta yeni cümle açtı, boş satırda çoğalmadı: " + JSON.stringify(await metin()));
		await dugme(".duzen-ekle", "+ Seçenek");
		kontrol(/t-secenek.*=$/.test(await odak()), "yeni seçenek boş geldi, imleç içinde");
		await yazdir("Evet");
		await js(`[...document.querySelectorAll("#panel .t-secenek")][1].querySelector("input.metin").focus()`); await yazdir("Hayır");
		await dugme("#panel .t-secenek", "Devamını yaz");
		kontrol(/hayalet|t-anlatici/.test(await odak()), "Devamını yaz bağlı düğümü açtı, imleç içinde: " + await odak());
		await yazdir("Güzel!");
		kontrol(/- Evet => dal_1\n- Hayır => END/.test(await metin()) && /~ dal_1\nGüzel!/.test(await metin()), "cevabın devamı yazıldı: " + JSON.stringify(await metin()));
		await foto("bolme_1_yazma.png");
		await js(`Masa.panel.sec("baslangic")`);
		await dugme("#panel .t-secenek", "1×");
		kontrol(/- Evet \[if not hikaye\.secildi_evet \/\]\n\t\$> hikaye\.secildi_evet = true\n\t=> dal_1/.test(await metin()), "bir kerelik seçenek yazıldı");
		kontrol(await js(`document.querySelectorAll("#panel .satir-duzen").length`) === 5 && await js(`document.querySelector("#panel .t-secenek input.metin").value`) === "Evet", "bir kerelik işareti satırlarda görünmüyor");

		// 2) Ad değiştirme
		await tikla("#btn-bolum-ad"); await js(`document.querySelector("#bolum-ad").select()`); await yazdir("Kapı önü"); await tus("Enter", "Enter", 13);
		kontrol(await js(`document.querySelector("#bolum-sec").selectedOptions[0].textContent`) === "Kapı önü" && (await sira()).includes("[Kapı önü]"), "diyaloğun adı değişti");

		// 3) Bölme, geri alma, birleştirme
		const asil = "~ baslangic\nAda: Bir\nKuzgun: İki\nAda: Üç\n- Git => son\n- Kal => END\n\n~ son\nAda: Bitti\n=> END\n";
		const kur = async () => { await sifirla(); await js(`Masa.diyalogEkle(); Object.values(Masa.D.belge.diyaloglar)[0].metin = ${JSON.stringify(asil)}; Masa.bolumAc(Masa.D.bolum); Masa.panel.sec("baslangic"); 1`); await bekle(400); };
		await kur();
		await js(`[...document.querySelectorAll('#panel .satir-duzen[data-i="3"] button')].find(b => b.textContent === "Böl").click()`); await bekle(500);
		kontrol(await sira() === "giriş|[Diyalog 1]||[Diyalog 2]|", "bölünce iki kutu, arasında boş satır: " + await sira());
		kontrol(await metin(0) === "~ baslangic\nAda: Bir\nKuzgun: İki\n=> diyalog_2/baslangic_devam\n" && (await metin(1)).startsWith("~ baslangic_devam\nAda: Üç\n- Git => son"), "ilk kutu ikinciye bağlı");
		await yazdir("Araya yazı");
		kontrol(await sira() === "giriş|[Diyalog 1]|Araya yazı|[Diyalog 2]|", "imleç araya geldi, hemen yazıldı");
		await bekle(300);
		kontrol(await js(`document.querySelector('#kagit figure .dal-satir[data-capraz]').textContent`) === "Devamı: Diyalog 2" && await js(`document.querySelector("#panel .p-capraz").textContent`) === "→ Diyalog 2", "kâğıtta ve panelde devamı görünüyor");
		await foto("bolme_2_bolundu.png");
		// Dene bir kutudan ötekine geçiyor
		await js(`Masa.panel._kip = "oyun"; Masa.panel.oynatBaslat("baslangic")`); await bekle(200);
		const kutu = () => js(`document.querySelector(".oynat-alani .oyun-kutu")?.firstChild.textContent || document.querySelector(".oynat-alani .oyun-not")?.textContent`);
		const ilerle = async () => { await js(`document.querySelector(".oynat-alani .oyun-kutu").click()`); await bekle(100); };
		await ilerle(); await ilerle();
		if (await js(`!!document.querySelector(".oynat-alani .oyun-secenekler div") && !document.querySelector(".oynat-alani .oyun-kutu")`)) await js(`document.querySelector(".oynat-alani .oyun-secenekler div").click()`);
		await bekle(200);
		kontrol(await kutu() === "Üç" && await js("Masa.panel.oynat.bolumId !== Masa.D.bolum"), "Dene ikinci kutuda devam etti: " + await kutu());
		await js(`document.querySelector(".oynat-alani .oyun-secenekler div").click()`); await bekle(200);
		kontrol(await kutu() === "Bitti", "seçimden sonra: " + await kutu());
		await tikla(".oynat-geri"); await bekle(200);
		kontrol(await kutu() === "Üç" && await js(`document.querySelectorAll(".oynat-alani .oyun-secenekler div").length`) === 2, "Geri son seçimi geri aldı");
		await js(`Masa.panel.oynat = null; Masa.panel.duzenCiz()`);
		// Geri al: araya yazılan kalır
		await js(`document.querySelector(".tuval-araclari button[title='Geri al']").click()`); await bekle(400);
		kontrol(await sira() === "giriş|[Diyalog 1]|Araya yazı|" && await metin(0) === asil, "↶ bölmeyi tek adımda geri aldı: " + await sira());
		await js(`Masa.panel.sec("baslangic"); [...document.querySelectorAll('#panel .satir-duzen[data-i="2"] button')].find(b => b.textContent === "Böl").click()`); await bekle(400);
		await js(`Masa.panel.sec("baslangic")`);
		await dugme("#panel .t-git", "Birleştir");
		kontrol(await sira() === "giriş|[Diyalog 1]||Araya yazı|" && await metin(0) === asil, "Birleştir eski hâline getirdi: " + await sira());
		await dugme("#bildirim", "Geri al");
		kontrol(await js(`document.querySelectorAll("#kagit figure").length`) === 2, "bildirimdeki Geri al birleştirmeyi geri aldı");
		await js("Masa.kaydet(true)"); await bekle(300);

		// 4) Dene: iç içe koşulda yalnız tutan dal
		await sifirla(); await js(`Masa.diyalogEkle(); Object.values(Masa.D.belge.diyaloglar)[0].metin = "~ a\\n$> hikaye.v = true\\nAda: baş\\nif hikaye.v\\n\\tAda: evet\\nelse\\n\\tAda: hayır\\nAda: son\\n=> END\\n"; Masa.bolumAc(Masa.D.bolum); Masa.panel._kip = "sohbet"; Masa.panel.oynatBaslat("a")`); await bekle(300);
		kontrol(await js(`!document.querySelector(".sohbet").textContent.includes("hayır") && !document.querySelector(".sohbet").textContent.includes("evet")`), "Dene iki dalı birden söylemiyor");
		await js(`document.querySelector(".secimler .tutuyor").click()`); await bekle(200);
		kontrol(await js(`(() => { const s = document.querySelector(".sohbet").textContent; return s.includes("evet") && !s.includes("hayır"); })()`), "tutan dal söylendi");
		await js(`Masa.panel.oynat = null`);

		// 5) Kopyalanan düğüm çeviri kimliğini taşımıyor; yanlış ad düzeltilebiliyor
		await js(`Object.values(Masa.D.belge.diyaloglar)[0].metin = "~ a\\nKuzgun: 1 [ID:x]\\nKuzgun: 2\\nKuzgn: 3\\n=> END\\n"; Masa.bolumAc(Masa.D.bolum); Masa.panel.cogalt("a")`); await bekle(300);
		kontrol((await metin()).split("[ID:x]").length === 2, "kopyada çeviri kimliği yok");
		await js(`Masa.panel.sec("a"); document.querySelector(".uyarilar").open = true`); await bekle(100);
		await dugme(".uyarilar", "“Kuzgun” yap");
		kontrol(!(await metin()).includes("Kuzgn"), "yanlış yazılan ad tek tıkla düzeldi");

		// 6) İçindekiler'den sahne taşıma
		await sifirla("<h1>Bir</h1><p>a</p><h2>Alt</h2><p>b</p><h1>İki</h1><p>c</p>"); await js(`document.querySelector("#kagit").dispatchEvent(new Event("input", { bubbles: true }))`); await bekle(600);
		const yer = (i) => js(`(() => { const r = document.querySelectorAll("#anahat a")[${i}].getBoundingClientRect(); return { x: r.x + 30, y: r.y + r.height / 2, ust: r.top, alt: r.bottom }; })()`);
		const p0 = await yer(0), p2 = await yer(2);
		await fare("mousePressed", p0.x, p0.y);
		for (let k = 1; k <= 5; k++) { await fare("mouseMoved", p0.x, p0.y + (p2.alt + 4 - p0.y) * k / 5); await bekle(30); }
		await foto("bolme_3_icindekiler.png");
		await fare("mouseReleased", p0.x, p2.alt + 4, 0); await bekle(500);
		kontrol(await sira() === "İki|c|Bir|a|Alt|b", "sahne altındakilerle taşındı: " + await sira());
		await js(`document.querySelector("#kagit").focus()`); await tus("z", "KeyZ", 90, CTRL);
		kontrol(await sira() === "Bir|a|Alt|b|İki|c", "Ctrl+Z sahneyi geri koydu");

		// 7) Soldaki arama cümleleri buluyor
		await js(`(() => { const a = document.querySelector("#ara"); a.value = "alt"; a.dispatchEvent(new Event("input", { bubbles: true })); return 1; })()`); await bekle(600);
		kontrol(await js(`[...document.querySelectorAll("#ara-sonuc button")].some(b => b.textContent.startsWith("Alt"))`), "soldaki arama yazıdaki yeri buldu");
		await js(`(() => { const a = document.querySelector("#ara"); a.value = ""; a.dispatchEvent(new Event("input", { bubbles: true })); return 1; })()`);

		// 8) Cutscene notu
		await sifirla(); await js(`document.querySelector("#btn-cutscene").click()`); await dugme("#cutscene-menu", "Not olarak yaz");
		await yazdir("Kamera kapıya yaklaşır"); await tus("Enter", "Enter", 13); await yazdir("Ada: Kim o?"); await tus("Enter", "Enter", 13); await yazdir("2 saniye bekler"); await bekle(200);
		const satirlari = () => js(`[...document.querySelectorAll("#kagit > p")].map(p => (p.className || "-") + ":" + p.textContent).join("|")`);
		kontrol((await satirlari()).startsWith("-:giriş|sn-cutscene:Sahne 1|sn-not:Kamera kapıya yaklaşır|sn-not:Ada: Kim o?|sn-not:2 saniye bekler"), "not tür seçmeden yazıldı: " + await satirlari());
		await foto("bolme_4_not.png");
		await dugme("#cutscene-cubugu", "Satırlara ayır");
		kontrol((await satirlari()).includes("sn-kamera:Kamera kapıya yaklaşır|sn-karakter:Ada|sn-diyalog:Kim o?|sn-bekle:2"), "not satırlara ayrıldı: " + await satirlari());
		await foto("bolme_5_not_ayrildi.png");
		await js(`document.querySelector("#kagit").focus()`); await gonder("Input.dispatchKeyEvent", { type: "keyDown", key: "z", code: "KeyZ", windowsVirtualKeyCode: 90, modifiers: CTRL, commands: ["undo"] }); await bekle(300);
		kontrol((await satirlari()).includes("sn-not:Ada: Kim o?"), "Ctrl+Z notu geri getirdi");
		await tus("Enter", "Enter", 13); await tus("Enter", "Enter", 13);
		kontrol(await js(`(() => { let b = getSelection().focusNode; while (b.parentNode !== document.querySelector("#kagit")) b = b.parentNode; return !b.className; })()`), "boş satırda Enter nottan çıktı");
		// Önceden yazılmış paragraflar seçilip nota çevrilir
		await sifirla("<p>Kapı açılır</p><p>Ada girer</p><p>dışarısı</p>");
		await js(`(() => { const k = document.querySelector("#kagit"), r = document.createRange(); r.setStart(k.children[0].firstChild, 0); r.setEnd(k.children[1].firstChild, 4); getSelection().removeAllRanges(); getSelection().addRange(r); document.querySelector("#btn-cutscene").click(); return 1; })()`);
		await dugme("#cutscene-menu", "Not olarak yaz");
		kontrol((await satirlari()).startsWith("sn-cutscene:Sahne 1|sn-not:Kapı açılır|sn-not:Ada girer") && (await satirlari()).endsWith("-:dışarısı"), "seçili paragraflar nota döndü: " + await satirlari());

		// 9) Baştan oku
		await sifirla("<h1>Başlık</h1><p>İlk yazı</p>");
		await js(`getSelection().collapse(document.querySelector("#kagit").lastChild, 1); Masa.diyalogEkle(); Object.values(Masa.D.belge.diyaloglar)[0].metin = "~ a\\nAda: Selam\\n- Evet => b\\n- Hayır => END\\n~ b\\nKuzgun: Peki\\n=> END\\n"; Masa.bolumAc(Masa.D.bolum); document.querySelector("#kagit").insertAdjacentHTML("beforeend", "<p class='sn-karakter'>Kuzgun</p><p class='sn-diyalog'>Hoşça kal</p>"); document.activeElement.blur(); document.querySelector("#btn-oku").click()`); await bekle(300);
		const okunan = () => js(`document.querySelector(".ok-akis")?.innerText.replace(/\\n+/g, "|")`);
		kontrol(/Başlık\|İlk yazı$/.test(await okunan()), "okuma başlıktan başladı: " + await okunan());
		await tus(" ", "Space", 32);
		kontrol(/Ada\|Selam$/.test(await okunan()), "diyalog sırayla geldi: " + await okunan());
		await tus("Enter", "Enter", 13); await foto("bolme_6_oku.png"); await tus("1", "Digit1", 49);
		kontrol(/Evet\|K\|Kuzgun\|Peki$/.test(await okunan()), "seçenek tuşla seçildi: " + await okunan());
		await tus("Enter", "Enter", 13);
		kontrol(/Kuzgun\|Hoşça kal$/.test(await okunan()), "kâğıttaki senaryo konuşması da okundu");
		await tus("Backspace", "Backspace", 8);
		kontrol(await js(`document.querySelectorAll(".ok-secenek").length`) === 2, "geri tuşu son seçime döndü");
		await tus("Escape", "Escape", 27);
		kontrol(await js(`!document.querySelector("#okuma-ekrani")`), "Esc okumayı kapattı");

		// 10) Kontrol, istatistik, portre, dosyalar
		await js(`Object.values(Masa.D.belge.diyaloglar)[0].metin = "~ a\\nAda: Selam\\nif 1 > 2\\n\\tAda: asla\\n- Evet => yok\\n- Hayır => END\\n"; Masa.bolumAc(Masa.D.bolum)`);
		await tikla("#btn-kontrol");
		for (let i = 0; i < 40 && !(await js(`!!document.querySelector(".kontrol-pencere [data-bitti]")`)); i++) await bekle(150);
		const kontrolYazi = await js(`document.querySelector(".kontrol-pencere").textContent`);
		kontrol(kontrolYazi.includes('"yok" adında bir başlık yok') && kontrolYazi.includes("hiç görülmedi: “Ada: asla”"), "Kontrol bozuk bağlantıyı ve görülmeyen satırı buldu");
		await foto("bolme_7_kontrol.png");
		await js(`[...document.querySelectorAll(".kontrol-pencere .kontrol-oge")].find(b => b.textContent.includes("asla")).click()`); await bekle(300);
		kontrol(await js(`!document.querySelector(".kontrol-pencere") && document.activeElement.closest(".satir-duzen")?.dataset.i`) === "3", "tıklayınca satıra gitti");
		await tikla("#btn-istatistik"); await bekle(200);
		kontrol(/Ada2/.test(await js(`document.querySelector(".istatistik.kisiler").textContent`)), "istatistikte karakterin cümle sayısı var");
		await foto("bolme_8_istatistik.png");
		await js(`document.querySelector(".istatistik-pencere .ana").click()`);
		await js(`Object.values(Masa.D.belge.diyaloglar)[0].metin = "~ a\\nAda: Selam\\n=> END\\n"; Masa.bolumAc(Masa.D.bolum)`);
		await tikla("#btn-html"); await bekle(700); await tikla("#btn-gelistirici"); await bekle(500);
		const dosyalar = fs.readdirSync(DIS), html = dosyalar.find((x) => x.endsWith(".html"));
		kontrol(!!html && dosyalar.some((x) => x.endsWith(".txt")), "oynanabilir hikâye ve geliştirici özeti kaydedildi: " + dosyalar.join(", "));

		// 11) Klasöre bağlama, diyaloglar arası import, kapalıyken değişen dosya
		fs.mkdirSync(path.join(DIS, "oyun-diyaloglari"), { recursive: true }); fs.writeFileSync(path.join(DIS, "project.godot"), "");
		await kur(); await js(`[...document.querySelectorAll('#panel .satir-duzen[data-i="3"] button')].find(b => b.textContent === "Böl").click()`); await bekle(400);
		await tikla("#btn-aktarim"); await bekle(200); await tikla("#btn-hepsini-bagla"); await bekle(2200);
		await foto("bolme_9_aktar.png");
		const oku = (ad) => fs.readFileSync(path.join(DIS, "oyun-diyaloglari", ad), "utf8");
		kontrol(oku("diyalog_1.dialogue").startsWith('import "res://oyun-diyaloglari/diyalog_2.dialogue" as diyalog_2\n~ baslangic') && oku("diyalog_2.dialogue").startsWith("~ baslangic_devam"), "her diyalog kendi dosyasında, import satırı yazıldı: " + JSON.stringify(oku("diyalog_1.dialogue").split("\n")[0]));
		kontrol(await js(`document.querySelectorAll(".dugum").length`) === 1, "import satırı düğüm olarak görünmüyor");
		await tikla("#btn-aktarim-kapat"); await js("Masa.diyalogEkle()"); await bekle(900);
		kontrol(fs.existsSync(path.join(DIS, "oyun-diyaloglari", "diyalog_3.dialogue")), "yeni diyalog klasöre kendiliğinden eklendi");
		await js("Masa.kaydet(true)"); const ad = await js("Masa.D.ad");
		await js(`Masa.yeniBelge("Başka")`); await bekle(700);
		fs.writeFileSync(path.join(DIS, "oyun-diyaloglari", "diyalog_2.dialogue"), oku("diyalog_2.dialogue").replace("Ada: Üç", "Ada: Oyundan değişti"));
		await js(`Masa.ac(${JSON.stringify(ad)})`); await bekle(1200);
		kontrol(await js(`Object.values(Masa.D.belge.diyaloglar).find(x => x.ad === "Diyalog 2").metin.includes("Oyundan değişti")`) && oku("diyalog_2.dialogue").includes("Oyundan değişti"), "kapalıyken oyunda değişen dosya kaybolmadı, alındı");
		// İki taraf da değişirse sorulur
		await js(`Masa.yeniBelge("Başka 2")`); await bekle(700);
		fs.writeFileSync(path.join(DIS, "oyun-diyaloglari", "diyalog_2.dialogue"), oku("diyalog_2.dialogue").replace("Oyundan değişti", "Oyunda bir daha"));
		await js(`(async () => { const r = await masa.oku(${JSON.stringify(ad)}); for (const x of Object.values(r.veri.diyaloglar)) x.metin = x.metin.replace("Oyundan değişti", "Burada değişti"); await masa.yaz(${JSON.stringify(ad)}, r.veri); return 1; })()`);
		await js(`Masa.ac(${JSON.stringify(ad)}); 1`); await bekle(1200);
		kontrol(await js(`!!document.querySelector("dialog.soru[open]")`), "iki taraf da değişince soruldu");
		await foto("bolme_10_soru.png");
		await dugme("dialog.soru", "Buradaki"); await bekle(500);
		kontrol(oku("diyalog_2.dialogue").includes("Burada değişti"), "seçilen hâl dosyaya yazıldı");

		// 12) Oynanabilir hikâye tek başına çalışıyor

		const sayfaHatalari = await js(`window.__hatalar || []`).catch(() => []);
		kontrol(sayfaHatalari.length === 0, "sayfada hata yok" + (sayfaHatalari.length ? ": " + sayfaHatalari.join(" | ") : ""));
		// 12) Oynanabilir hikâye tek başına (uygulamasız) çalışıyor
		await gonder("Page.navigate", { url: "file:///" + path.join(DIS, html).replace(/\\/g, "/") }); await bekle(900);
		const hikaye = () => js(`document.querySelector(".ok-akis")?.innerText.replace(/\\n+/g, "|")`);
		kontrol(await hikaye() === "Başlık|İlk yazı" && await js("typeof window.masa.oku === 'function' ? !window.Masa : true"), "hikâye dosyası tarayıcı sayfası olarak açıldı: " + await hikaye());
		await js(`document.querySelector(".ok-devam").click()`); await bekle(200);
		kontrol((await hikaye()).endsWith("Ada|Selam"), "hikâyede diyalog oynuyor: " + await hikaye());
		await foto("bolme_11_hikaye.png");
	} finally {
		if (c) c.kapat();
		uyg.kill();
		setTimeout(() => { try { fs.rmSync(GECICI, { recursive: true, force: true }); } catch (_) { /* kilitli */ } }, 800);
	}
	console.log(hata ? `\n${hata} kontrol başarısız` : "\nHepsi geçti ✓");
	process.exitCode = hata ? 1 : 0;
}

main().catch((e) => { console.error(e); process.exitCode = 1; });
