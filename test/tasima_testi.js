// Uygulama testi (taşıma): kâğıttaki diyalog kutusunu gerçek fare olaylarıyla sürükleme.
//
// Çalıştırmak:  node test/tasima_testi.js

const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawn } = require("node:child_process");
const { UZANTI } = require("../ana/depo.js");

const KOK = path.join(__dirname, "..");
const ACILIS = `(async () => { const b = (ms) => new Promise((r) => setTimeout(r, ms)); for (let i = 0; i < 30 && !document.querySelector("#acilis"); i++) { if (window.Masa && Masa.D.ad && i > 8) break; await b(100); } const a = document.querySelector("#acilis"); if (!a) return "yok"; if (Masa.D.ad) { Masa.acilis.kapat(); return "kapandi"; } a.querySelector(".acilis-yeni.ornek").click(); for (let i = 0; i < 50 && !Masa.D.ad; i++) await b(100); return "ornek"; })()`;
const CIKTI = path.join(__dirname, "cikti");
const GECICI = fs.mkdtempSync(path.join(os.tmpdir(), require("../ortak/kimlik.js").kimlik + "-tasima-"));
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
	const port = 9200 + Math.floor(Math.random() * 150);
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

		const fare = (type, x, y, buttons = 1) => gonder("Input.dispatchMouseEvent", { type, x, y, button: "left", buttons, clickCount: 1 });
		const orta = (sec) => js(`(() => { const r = document.querySelector(${JSON.stringify(sec)}).getBoundingClientRect(); return { x: r.x + 40, y: r.y + r.height / 2, ust: r.top, alt: r.bottom }; })()`);
		const surukle = async (x, y0, y1, birak = true) => {
			await fare("mousePressed", x, y0);
			for (let k = 1; k <= 6; k++) { await fare("mouseMoved", x, y0 + (y1 - y0) * k / 6); await bekle(30); }
			if (birak) { await fare("mouseReleased", x, y1, 0); await bekle(300); }
		};
		const sira = async () => (await js(`[...document.querySelectorAll("#kagit > *")].map(e => e.matches("figure") ? "KUTU" : e.textContent)`)).join(",");
		const kur = async (satir) => { await js(`(() => { const k = document.querySelector("#kagit"); k.innerHTML = "<p>a</p>"; Masa.D.belge.diyaloglar = {}; k.focus(); getSelection().collapse(k.firstChild, 1); Masa.diyalogEkle(); Masa.panelAc(false);
			k.lastElementChild.remove(); for (let i = 0; i < ${satir}; i++) k.insertAdjacentHTML("beforeend", "<p>s" + i + "</p>"); document.querySelector("#masa").scrollTop = 0; return 1; })()`); await bekle(400); };

		// 1) Aşağı sürükle, panel açılmasın, Ctrl+Z
		await kur(3);
		const metin = await js(`JSON.stringify(Masa.D.belge.diyaloglar)`);
		let k = await orta("figure.dal-blok"), h = await orta("#kagit > p:last-child");
		await surukle(k.x, k.y, h.alt + 10, false);
		kontrol(await js(`!document.querySelector("#tasima-cizgisi").hidden`), "sürüklerken bırakılacak yer çizgiyle görünüyor");
		await foto("tasima_1.png");
		await fare("mouseReleased", k.x, h.alt + 10, 0); await bekle(300);
		kontrol(await sira() === "a,s0,s1,s2,KUTU,", "kutu en alta geldi, altında boş satır var: " + await sira());
		kontrol(await js(`document.querySelector("#sag").hidden && document.querySelector("#tasima-cizgisi").hidden`), "sürükleme paneli açmadı, çizgi kalktı");
		kontrol(await js(`JSON.stringify(Masa.D.belge.diyaloglar)`) === metin, "diyaloğun içi aynı kaldı");
		await tus("z", "KeyZ", 90, CTRL);
		kontrol(await sira() === "a,KUTU,s0,s1,s2", "Ctrl+Z eski yerine koydu: " + await sira());

		// 2) Araya, en üste, Esc
		k = await orta("figure.dal-blok"); h = await orta("#kagit > p:nth-of-type(3)");
		await surukle(k.x, k.y, h.alt + 2);
		kontrol(await sira() === "a,s0,s1,KUTU,s2", "iki satırın arasına bırakıldı: " + await sira());
		k = await orta("figure.dal-blok"); h = await orta("#kagit > p");
		await surukle(k.x, k.y, h.ust - 10);
		kontrol(await sira() === ",KUTU,a,s0,s1,s2", "en üste bırakıldı, üstünde boş satır var: " + await sira());
		k = await orta("figure.dal-blok"); h = await orta("#kagit > p:last-child");
		await surukle(k.x, k.y, h.alt + 10, false); await tus("Escape", "Escape", 27); await fare("mouseReleased", k.x, h.alt, 0); await bekle(200);
		kontrol(await sira() === ",KUTU,a,s0,s1,s2", "Esc vazgeçti");

		// 3) Kaydedip açınca yeri korunuyor; tıklamak hâlâ paneli açıyor
		await js("Masa.kaydet(true)"); await bekle(400); await js("Masa.ac(Masa.D.ad)"); await bekle(700);
		kontrol(await sira() === ",KUTU,a,s0,s1,s2", "kaydedip açınca yeri aynı");
		k = await orta("figure.dal-blok");
		await fare("mousePressed", k.x, k.y); await fare("mouseReleased", k.x, k.y, 0); await bekle(300);
		kontrol(await js(`!document.querySelector("#sag").hidden`), "düz tıklama paneli açıyor");

		// 4) Uzun belge: kenarda sayfa kayar, kutu en alta gider
		await kur(80);
		k = await orta("figure.dal-blok"); const m = await orta("#masa");
		await surukle(k.x, k.y, m.alt - 3, false);
		for (let i = 0; i < 40; i++) { await bekle(200); if (await js(`(() => { const m = document.querySelector("#masa"); return m.scrollTop + m.clientHeight >= m.scrollHeight - 2; })()`)) break; }
		await fare("mouseReleased", k.x, m.alt - 3, 0); await bekle(400);
		kontrol(/s79,KUTU,$/.test(await sira()), "uzun belgede kenara gelince sayfa kaydı, kutu en alta indi");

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
