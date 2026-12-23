// Uygulama testi (senaryo): sahne, eylem, karakter, parantez, diyalog, geçiş; Enter/Tab akışı;
// karakter adı tamamlama; senaryo ile diyalog arasında çeviri; Word blokları.
// Uygulamayı gerçekten açar (Electron); her şey geçici bir klasörde olur.
//
// Çalıştırmak:  node test/senaryo_testi.js

const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawn } = require("node:child_process");
const { UZANTI } = require("../ana/depo.js");

const KOK = path.join(__dirname, "..");
const ACILIS = `(async () => { const b = (ms) => new Promise((r) => setTimeout(r, ms)); for (let i = 0; i < 30 && !document.querySelector("#acilis"); i++) { if (window.Masa && Masa.D.ad && i > 8) break; await b(100); } const a = document.querySelector("#acilis"); if (!a) return "yok"; if (Masa.D.ad) { Masa.acilis.kapat(); return "kapandi"; } a.querySelector(".acilis-yeni.ornek").click(); for (let i = 0; i < 50 && !Masa.D.ad; i++) await b(100); return "ornek"; })()`;
const CIKTI = path.join(__dirname, "cikti");
const GECICI = fs.mkdtempSync(path.join(os.tmpdir(), require("../ortak/kimlik.js").kimlik + "-senaryo-"));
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
	const port = 9800 + Math.floor(Math.random() * 150);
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

		// Boş kâğıt, bilinen karakterler
		await js(`(() => {
			Masa.D.belge.karakterler = ["Ada", "Kuzgun"];
			Masa.D.belge.diyaloglar = {};
			const k = document.querySelector("#kagit");
			k.innerHTML = "<p><br></p>";
			k.focus();
			const r = document.createRange(); r.selectNodeContents(k.firstChild); r.collapse(true);
			getSelection().removeAllRanges(); getSelection().addRange(r);
			return true;
		})()`);
		await bekle(200);

		// 1) Ctrl+1 sahne, Enter → eylem, Tab → karakter, ad tamamlama, Enter → diyalog …
		await tus("1", "Digit1", 49, CTRL);
		kontrol(await js(`document.querySelector("#kagit p").className`) === "sn-sahne", "Ctrl+1 paragrafı sahne başlığı yaptı");
		await yaz("iç. ev - gece");
		await ENTER();
		kontrol(await js(`getSelection().focusNode.parentElement.closest("p")?.className || getSelection().focusNode.className`) === "sn-eylem", "sahneden sonra Enter eyleme geçti");
		await yaz("Ada içeri girer.");
		await ENTER();
		await TAB();
		kontrol(await js(`document.querySelector("#paragraf").value`) === "sn-karakter", "Tab eylemi karaktere çevirdi; seçici Karakter gösteriyor");
		await yaz("ku");
		kontrol(await js(`document.querySelectorAll("#kagit p")[2].textContent`) === "kuzgun" && (await js(`getSelection().toString()`)).toLocaleLowerCase("tr") === "zgun", "karakter adı tamamlandı (kalan kısım seçili)");
		await ENTER();
		await yaz("Benim.");
		await ENTER();
		await yaz("Ada");
		await ENTER();
		await yaz("(");
		kontrol(await js(`document.querySelectorAll("#kagit p")[5].className`) === "sn-parantez" && await js(`document.querySelectorAll("#kagit p")[5].textContent`) === "()", "boş diyalogda ( parantez açtı, () yazıldı");
		await yaz("fısıltıyla");
		await ENTER();
		await yaz("Kim o?");
		await ENTER();
		await ENTER(); // boş karakter → eylem
		await ENTER(); // boş eylem → normal yazı
		const t1 = await turler();
		kontrol(JSON.stringify(t1) === JSON.stringify(["sn-sahne|iç. ev - gece", "sn-eylem|Ada içeri girer.", "sn-karakter|kuzgun", "sn-diyalog|Benim.", "sn-karakter|Ada", "sn-parantez|(fısıltıyla)", "sn-diyalog|Kim o?", "p|"]), "Enter/Tab akışı doğru öğeleri verdi" + (JSON.stringify(t1).length ? "\n    " + JSON.stringify(t1) : ""));
		kontrol(await js(`[...document.querySelectorAll("#anahat a.anahat-sahne")].map(a => a.textContent).join()`) === "İÇ. EV - GECE", "sahne başlığı İçindekiler'de büyük harfle görünüyor");
		kontrol(await js(`getComputedStyle(document.querySelectorAll("#kagit p")[4]).textTransform`) === "uppercase", "karakter adı büyük harfle gösteriliyor");
		await foto("senaryo_1_yazim.png");

		// 2) Kaydedip yeniden açınca sınıflar kalıyor
		await js("Masa.kaydet(true)"); await bekle(300);
		await js("Masa.ac(Masa.D.ad)"); await bekle(800);
		kontrol(JSON.stringify(await turler()) === JSON.stringify(t1), "kaydedip yeniden açınca senaryo öğeleri yerinde");

		// 3) Word blokları
		const bl = await js(`Masa.bloklar().bloklar.filter(b => b.tur === "senaryo").map(b => b.sn + ":" + b.parcalar.map(p => p.metin).join(""))`);
		kontrol(JSON.stringify(bl) === JSON.stringify(["sahne:İÇ. EV - GECE", "eylem:Ada içeri girer.", "karakter:KUZGUN", "diyalog:Benim.", "karakter:ADA", "parantez:(fısıltıyla)", "diyalog:Kim o?"]), "Word'e senaryo blokları (büyük harfler dahil) gidiyor");

		// 4) Diyaloğa çevir: imleç bir diyalog satırında
		await js(`(() => { const p = document.querySelectorAll("#kagit p")[3]; const r = document.createRange(); r.selectNodeContents(p); r.collapse(true); document.querySelector("#kagit").focus(); getSelection().removeAllRanges(); getSelection().addRange(r); return true; })()`);
		await bekle(300);
		kontrol(await js(`!document.querySelector("#btn-diyaloga-cevir").hidden`), "imleç senaryodayken \"Diyaloğa çevir\" görünüyor");
		await tikla("#btn-diyaloga-cevir"); await bekle(600);
		const metin = await js(`Masa.D.belge.diyaloglar[Masa.D.bolum]?.metin`);
		kontrol(metin === "~ baslangic\n# sahne: iç. ev - gece\nAda içeri girer.\nKuzgun: Benim.\n# (fısıltıyla)\nAda: Kim o?\n=> END\n", "senaryo diyaloğa çevrildi" + "\n    " + JSON.stringify(metin));
		kontrol(await js(`document.querySelectorAll("#kagit p[class^=sn-]").length`) === 0 && await js(`document.querySelectorAll("#kagit figure.dal-blok").length`) === 1, "kâğıtta senaryonun yerini diyalog bloğu aldı");
		await foto("senaryo_2_diyalog.png");

		// 5) Senaryoya geri çevir, sonra Ctrl+Z
		await tikla("#btn-senaryoya-cevir"); await bekle(600);
		const t2 = await turler();
		kontrol(JSON.stringify(t2.filter(x => x.startsWith("sn-"))) === JSON.stringify(["sn-sahne|iç. ev - gece", "sn-eylem|Ada içeri girer.", "sn-karakter|Kuzgun", "sn-diyalog|Benim.", "sn-karakter|Ada", "sn-parantez|(fısıltıyla)", "sn-diyalog|Kim o?"]), "diyalog senaryoya geri çevrildi" + "\n    " + JSON.stringify(t2));
		kontrol(await js(`document.querySelectorAll("#kagit figure.dal-blok").length`) === 0, "diyalog bloğu kalktı");
		await js(`document.querySelector("#kagit").focus()`);
		await tus("z", "KeyZ", 90, CTRL); await tus("z", "KeyZ", 90, CTRL); await bekle(500);
		kontrol(await js(`document.querySelectorAll("#kagit figure.dal-blok").length === 1 && Object.keys(Masa.D.belge.diyaloglar).length === 1`), "Ctrl+Z diyaloğu geri getirdi");

		// 6) Seçenekli diyalog senaryoya çevrilmez
		await js(`(() => { const id = Object.keys(Masa.D.belge.diyaloglar)[0]; Masa.panelAc(true); Masa.bolumAc(id); Masa.D.belge.diyaloglar[id].metin = "~ baslangic\\nAda: Gel.\\n- Gelirim => END\\n- Gelmem => END\\n"; Masa.bolumAc(id); return true; })()`); await bekle(400);
		await tikla("#btn-senaryoya-cevir"); await bekle(400);
		kontrol(await js(`document.querySelectorAll("#kagit figure.dal-blok").length`) === 1, "seçenekli diyalog senaryoya çevrilmedi");
		kontrol(/seçenek var/.test(await js(`document.querySelector("#bildirim").textContent`)), "nedeni söylendi");

		// 7) Paragraf seçiciyle normal yazıya dönüş
		await js(`(() => { const k = document.querySelector("#kagit"); k.insertAdjacentHTML("beforeend", "<p class='sn-eylem'>Son.</p>"); const p = k.lastElementChild; const r = document.createRange(); r.selectNodeContents(p); r.collapse(true); k.focus(); getSelection().removeAllRanges(); getSelection().addRange(r); return true; })()`); await bekle(200);
		await js(`(() => { const s = document.querySelector("#paragraf"); s.value = "p"; s.dispatchEvent(new Event("change")); return true; })()`); await bekle(300);
		kontrol(await js(`document.querySelector("#kagit").lastElementChild.outerHTML`) === "<p>Son.</p>", "Normal seçince senaryo biçimi kalkıyor");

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
