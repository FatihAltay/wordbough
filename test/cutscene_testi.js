// Uygulama testi (cutscene): + Cutscene, satır türleri, alttaki çubuk, kaydetme, Word, PDF, diyaloğa çevirme.
// Uygulamayı gerçekten açar (Electron); her şey geçici bir klasörde olur.
//
// Çalıştırmak:  node test/cutscene_testi.js

const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawn } = require("node:child_process");
const { UZANTI } = require("../ana/depo.js");

const KOK = path.join(__dirname, "..");
const ACILIS = `(async () => { const b = (ms) => new Promise((r) => setTimeout(r, ms)); for (let i = 0; i < 30 && !document.querySelector("#acilis"); i++) { if (window.Masa && Masa.D.ad && i > 8) break; await b(100); } const a = document.querySelector("#acilis"); if (!a) return "yok"; if (Masa.D.ad) { Masa.acilis.kapat(); return "kapandi"; } a.querySelector(".acilis-yeni.ornek").click(); for (let i = 0; i < 50 && !Masa.D.ad; i++) await b(100); return "ornek"; })()`;
const CIKTI = path.join(__dirname, "cikti");
const GECICI = fs.mkdtempSync(path.join(os.tmpdir(), require("../ortak/kimlik.js").kimlik + "-cutscene-"));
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
	const port = 9400 + Math.floor(Math.random() * 150);
	const uyg = spawn(electron, [KOK, `--remote-debugging-port=${port}`], {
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

		// Boş kâğıt
		await js(`(() => { Masa.D.belge.karakterler = ["Ada", "Kuzgun"]; Masa.D.belge.diyaloglar = {};
			const k = document.querySelector("#kagit"); k.innerHTML = "<p>Önce düz yazı.</p>"; k.focus();
			const r = document.createRange(); r.selectNodeContents(k.firstChild); r.collapse(false);
			getSelection().removeAllRanges(); getSelection().addRange(r); return true; })()`);
		await bekle(200);
		kontrol(await js(`document.querySelector("#cutscene-cubugu").hidden`), "normal yazıda alttaki çubuk görünmüyor");

		// 1) + Cutscene, ad, satırlar
		await tikla("#btn-cutscene"); await bekle(200);
		kontrol(await js(`document.querySelectorAll("#cutscene-menu button").length`) === 8, "+ Cutscene menüsünde not, satır satır ve 6 şablon var");
		await foto("cutscene_0_menu.png");
		await tikla("#cutscene-menu button:nth-of-type(2)"); await bekle(300);
		kontrol(await js(`document.querySelectorAll("#cutscene-cubugu button").length === 11 && !document.querySelector("#cutscene-cubugu").hidden`), "+ Cutscene basınca çubuk çıktı");
		await yaz("Köprü");
		await ENTER();
		kontrol(await js(`document.querySelector("#paragraf").value`) === "sn-kamera", "addan sonra Enter kameraya geçti");
		await yaz("Uzak plan");
		await ENTER();
		await yaz("Ada durur.");
		await ENTER();
		await js(`[...document.querySelectorAll("#cutscene-cubugu button")].find(b => b.textContent.startsWith("Ses")).click()`); await bekle(200);
		await yaz("rüzgâr");
		await ENTER();
		await TAB();
		await yaz("Ada");
		await ENTER();
		await yaz("Geldik.");
		await ENTER();
		await tus("B", "KeyB", 66, CTRL | 8);
		await yaz("2 saniye");
		await foto("cutscene_1.png");
		await ENTER();
		await ENTER(); // boş eylem → çık
		await yaz("Sonra düz yazı.");
		const beklenen = ["p|Önce düz yazı.", "sn-cutscene|Köprü", "sn-kamera|Uzak plan", "sn-eylem|Ada durur.", "sn-ses|rüzgâr", "sn-karakter|Ada", "sn-diyalog|Geldik.", "sn-bekle|2 saniye", "p|Sonra düz yazı.", "p|"];
		const t1 = await turler();
		kontrol(JSON.stringify(t1) === JSON.stringify(beklenen), "satırlar doğru türlerde\n    " + JSON.stringify(t1));
		kontrol(await js(`document.querySelector("#cutscene-cubugu").hidden`), "cutscene'den çıkınca çubuk kapandı");
		await js("Masa.kaydet(true)"); await bekle(700);
		kontrol(await js(`document.querySelector("#anahat a.anahat-cutscene")?.textContent`) === "Cutscene: Köprü", "İçindekiler'de listeleniyor");
		kontrol(await js(`getComputedStyle(document.querySelector("#kagit p.sn-kamera"), "::before").content`) === '"Kamera"', "Kamera etiketi görünüyor");

		// 2) Kaydedip yeniden açma, Word, PDF
		await js("Masa.ac(Masa.D.ad)"); await bekle(800);
		kontrol(JSON.stringify(await turler()) === JSON.stringify(beklenen), "kaydedip açınca satırlar yerinde");
		const bl = await js(`Masa.bloklar().bloklar.filter(b => b.tur === "senaryo").map(b => b.parcalar.map(p => p.metin).join(""))`);
		kontrol(JSON.stringify(bl) === JSON.stringify(["Cutscene: Köprü", "Kamera: Uzak plan", "Ada durur.", "Ses: rüzgâr", "ADA", "Geldik.", "Bekle: 2 saniye"]), "Word'e etiketleriyle gidiyor " + JSON.stringify(bl));
		await tikla("#btn-pdf");
		let pdf; for (let i = 0; i < 60 && !pdf; i++) { await bekle(250); pdf = fs.readdirSync(DIS).find((x) => x.endsWith(".pdf")); }
		await bekle(500);
		if (pdf) fs.copyFileSync(path.join(DIS, pdf), path.join(CIKTI, "cutscene.pdf"));
		kontrol(!!pdf, "PDF kaydedildi: test/cikti/cutscene.pdf");

		// 3) Adsız cutscene'de Enter adı silmez; art arda iki cutscene karışmaz
		await js(`(() => { const p = document.querySelector("#kagit p.sn-bekle"); const r = document.createRange(); r.selectNodeContents(p); r.collapse(false); document.querySelector("#kagit").focus(); getSelection().removeAllRanges(); getSelection().addRange(r); return true; })()`);
		await tus("E", "KeyE", 69, CTRL | 8);
		await ENTER();
		const t2 = await turler();
		kontrol(t2[8] === "sn-cutscene|" && t2[9] === "sn-kamera|", "adsız cutscene'de Enter ad satırını koruyup kameraya geçti");
		await foto("cutscene_2.png");

		// 4) Diyaloğa çevir: yalnız imlecin olduğu cutscene, kendi adıyla
		await js(`(() => { const p = document.querySelector("#kagit p.sn-diyalog"); const r = document.createRange(); r.selectNodeContents(p); r.collapse(true); document.querySelector("#kagit").focus(); getSelection().removeAllRanges(); getSelection().addRange(r); return true; })()`); await bekle(300);
		await tikla("#btn-diyaloga-cevir"); await bekle(600);
		const d = await js(`Masa.D.belge.diyaloglar[Masa.D.bolum]`);
		kontrol(d.ad === "Köprü" && d.metin === "~ baslangic\n# cutscene: Köprü\n# kamera: Uzak plan\nAda durur.\n# ses: rüzgâr\nAda: Geldik.\n# bekle: 2 saniye\n=> END\n", "diyaloğa kendi adıyla çevrildi " + JSON.stringify(d));
		kontrol(await js(`document.querySelectorAll("#kagit p.sn-cutscene").length`) === 1, "öteki cutscene yerinde kaldı\n    " + JSON.stringify(await turler()));
		await tikla("#btn-senaryoya-cevir"); await bekle(600);
		kontrol(await js(`document.querySelectorAll("#kagit p.sn-cutscene").length === 2 && document.querySelector("#kagit p.sn-bekle").textContent === "2 saniye" && document.querySelector("#kagit p").textContent === "Önce düz yazı."`), "senaryoya geri çevrilince cutscene satırları geldi\n    " + JSON.stringify(await turler()));

		// 5) Şablon: karakterlerle dolu gelir, hazır ifade satıra yazılır, Ctrl+Z hepsini geri alır
		await js(`(() => { const k = document.querySelector("#kagit"); k.innerHTML = "<p>Üst.</p><p>Alt.</p>"; Masa.D.belge.diyaloglar = {}; const r = document.createRange(); r.selectNodeContents(k.firstChild); r.collapse(false); k.focus(); getSelection().removeAllRanges(); getSelection().addRange(r); return true; })()`);
		await tikla("#btn-cutscene"); await js(`[...document.querySelectorAll("#cutscene-menu button")].find(b => b.textContent === "Karşılaşma").click()`); await bekle(400);
		const t5 = await turler();
		kontrol(t5[0] === "p|Üst." && t5[1] === "sn-cutscene|Karşılaşma" && t5.includes("sn-hareket|Kuzgun sola 3 adım yürür") && t5.includes("sn-hareket|Ada Kuzgun'a döner") && t5[t5.length - 1] === "p|Alt.", "şablon karakterlerle geldi, üstü altı bozulmadı\n    " + JSON.stringify(t5));
		kontrol(await js(`getSelection().toString()`) === "Karşılaşma", "şablonun adı seçili geldi");
		await yaz("Köprüde");
		kontrol((await turler())[1] === "sn-cutscene|Köprüde", "yazınca ad değişti");
		await foto("cutscene_3_sablon.png");
		await ENTER();
		await tus("H", "KeyH", 72, CTRL | 8);
		const oneri = await js(`[...document.querySelectorAll("#cutscene-cubugu .hazir button")].map(b => b.textContent)`);
		kontrol(oneri.length === 8 && oneri[0] === "Ada sağa 2 adım yürür", "boş hareket satırında hazır ifadeler: " + oneri.join(" | "));
		await foto("cutscene_4_hazir.png");
		await js(`document.querySelector("#cutscene-cubugu .hazir button").click()`); await bekle(200);
		kontrol((await turler())[2] === "sn-hareket|Ada sağa 2 adım yürür", "tıklanan ifade satıra yazıldı " + (await turler())[2]);
		await js(`(() => { const k = document.querySelector("#kagit"); k.innerHTML = "<p>Üst.</p>"; const r = document.createRange(); r.selectNodeContents(k.firstChild); r.collapse(false); k.focus(); getSelection().removeAllRanges(); getSelection().addRange(r); return true; })()`);
		await tikla("#btn-cutscene"); await js(`document.querySelectorAll("#cutscene-menu button")[2].click()`); await bekle(300);
		await js(`document.querySelector("#kagit").focus()`); await tus("z", "KeyZ", 90, CTRL);
		kontrol(await js(`document.querySelectorAll("#kagit p[class]").length === 0 && document.querySelector("#kagit").textContent.trim() === "Üst."`), "Ctrl+Z şablonu birden geri aldı");

		// 6) Uzun cutscene'de yazılan satır alttaki çubuğun arkasında kalmaz
		await tikla("#btn-cutscene"); await tikla("#cutscene-menu button"); await bekle(200);
		await yaz("Uzun"); await ENTER();
		for (let i = 0; i < 24; i++) { await gonder("Input.insertText", { text: "satır " + i }); await ENTER(); }
		const yer = await js(`(() => { let b = getSelection().focusNode; while (b.parentElement.id !== "kagit") b = b.parentElement; return [b.getBoundingClientRect().bottom, document.querySelector("#cutscene-cubugu").getBoundingClientRect().top]; })()`);
		kontrol(yer[0] <= yer[1], "yazılan satır çubuğun üstünde görünüyor " + yer.map(Math.round).join(" ≤ "));
		await foto("cutscene_5_uzun.png");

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
