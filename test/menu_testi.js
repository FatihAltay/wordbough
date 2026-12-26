// Uygulama testi (düğüm menüsü): boşlukta çift sağ tıkla türünü seçerek düğüm açma, gerçek fare olaylarıyla.
//
// Çalıştırmak:  node test/menu_testi.js

const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawn } = require("node:child_process");
const { UZANTI } = require("../ana/depo.js");

const KOK = path.join(__dirname, "..");
const ACILIS = `(async () => { const b = (ms) => new Promise((r) => setTimeout(r, ms)); for (let i = 0; i < 30 && !document.querySelector("#acilis"); i++) { if (window.Masa && Masa.D.ad && i > 8) break; await b(100); } const a = document.querySelector("#acilis"); if (!a) return "yok"; if (Masa.D.ad) { Masa.acilis.kapat(); return "kapandi"; } a.querySelector(".acilis-yeni.ornek").click(); for (let i = 0; i < 50 && !Masa.D.ad; i++) await b(100); return "ornek"; })()`;
const CIKTI = path.join(__dirname, "cikti");
const GECICI = fs.mkdtempSync(path.join(os.tmpdir(), require("../ortak/kimlik.js").kimlik + "-menu-"));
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
	const port = 8700 + Math.floor(Math.random() * 150);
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

		const sag = async (x, y, kac = 2, ara = 80) => { for (let i = 0; i < kac; i++) { for (const type of ["mousePressed", "mouseReleased"]) await gonder("Input.dispatchMouseEvent", { type, x, y, button: "right", buttons: type === "mousePressed" ? 2 : 0, clickCount: i + 1 }); await bekle(ara); } await bekle(150); };
		const bosluk = () => js(`(() => { const r = document.querySelector(".tuval").getBoundingClientRect(); return { x: Math.round(r.x + 40), y: Math.round(r.bottom - 120) }; })()`);
		const menuVar = () => js(`!!document.querySelector(".dugum-menu")`);
		const sonDugum = async () => (await metin()).split("\n~ ").pop().split("\n").slice(1).join("|");
		const ac = async () => { await js(`window.__kay = (window.__kay || 0) + 1; Masa.panel.kamera = { x: 400 + __kay * 500, y: 20, z: 0.5 }; Masa.panel.kamerayiUygula(); 1`); const b = await bosluk(); await sag(b.x, b.y); return b; };
		const secTur = async (tur) => { await ac(); await js(`document.querySelector('.dugum-menu [data-tur="${tur}"]').click()`); await bekle(250); };

		// Gerçek klavyedeki gibi "\r" harfiyle: kutular değeri ancak böyle kaydeder
		const enter = async () => { await gonder("Input.dispatchKeyEvent", { type: "keyDown", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13, text: "\r" }); await gonder("Input.dispatchKeyEvent", { type: "keyUp", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13 }); await bekle(400); };

		// Diyalog yokken: menüden başlatma
		await sifirla("<p>giriş</p>"); await js("Masa.panel.bos(); Masa.panelAc(true)"); await bekle(300);
		{ const b = await bosluk(); await sag(b.x, b.y, 1); kontrol(!(await menuVar()), "tek sağ tık menü açmıyor"); await bekle(700); await sag(b.x, b.y, 1); kontrol(!(await menuVar()), "uzun arayla iki sağ tık menü açmıyor"); await bekle(700); await sag(b.x, b.y); }
		kontrol(await js(`document.querySelectorAll(".dugum-menu button").length`) === 7 && await js(`document.activeElement.dataset.tur`) === "konusma", "çift sağ tık menüyü açtı, ilk tür seçili");
		await foto("menu_1.png");
		await tus("Escape", "Escape", 27); kontrol(!(await menuVar()), "Esc menüyü kapattı");
		await secTur("secenek"); await yazdir("Ne dersin?"); await bekle(500);
		kontrol(await metin() === "~ baslangic\nNe dersin?\n- => END\n- => END\n", "diyalog yokken Seçenekli diyaloğu başlattı: " + JSON.stringify(await metin()));

		// Boşlukta düğümler
		const b1 = await ac(); await tus("4", "Digit4", 52);
		kontrol((await sonDugum()).startsWith("if hikaye.olay|\t=> END|else|\t=> END") && /t-kosul/.test(await odak()), "4 tuşu Koşullu düğüm açtı, imleç olayda: " + await sonDugum());
		const yer = await js(`(() => { const e = document.querySelector(".dugum.secili").getBoundingClientRect(); return { x: e.x + e.width / 2, y: e.y }; })()`);
		kontrol(Math.abs(yer.x - b1.x) < 3 && Math.abs(yer.y - b1.y) < 3, "düğüm tıklanan yerde açıldı");
		await js(`document.querySelector(".tuval-araclari button[title='Geri al']").click()`); await bekle(300);
		kontrol(!(await metin()).includes("dal_1"), "↶ tek adımda geri aldı");
		await js(`Masa.D.belge.diyaloglar[Masa.D.bolum].metin = "~ a\\nAda: Selam\\n=> END\\n"; Masa.bolumAc(Masa.D.bolum)`); await bekle(300);
		await secTur("konusma"); await yazdir("Kim?"); await bekle(500); kontrol(await sonDugum() === "Ada: Kim?|=> END|", "Konuşma: " + await sonDugum());
		await secTur("anlatici"); await yazdir("Rüzgâr eser."); await bekle(500); kontrol(await sonDugum() === "Rüzgâr eser.|=> END|", "Anlatıcı: " + await sonDugum());
		await secTur("rastgele"); await yazdir("Bir"); await tus("Enter", "Enter", 13); await yazdir("İki"); await bekle(500); kontrol((await sonDugum()) === "% Ada: Bir|% Ada: İki|=> END|", "Rastgele cümle: " + await sonDugum());
		kontrol(await js(`document.querySelector("#panel .degisen-baslik").textContent.includes("birini rastgele seçer") && document.querySelectorAll("#panel .degisen-baslik").length === 1`), "rastgele cümlelerin başında ne oldukları yazıyor");
		await foto("menu_3.png");
		await secTur("konusma"); await yazdir("Merhaba"); await bekle(500); await js(`[...document.querySelectorAll("#panel .satir-dugme button")].find(b => b.textContent === "Rastgele").click()`); await bekle(200); await yazdir("Yine mi sen?"); await bekle(500);
		kontrol(await sonDugum() === "% Ada: Merhaba|% Ada: Yine mi sen?|=> END|", "Rastgele düğmesi ikinci cümleyi açtı, imleç içinde: " + await sonDugum());
		await secTur("olay"); await yazdir("Kapı açıldı"); await enter(); kontrol((await sonDugum()).includes("$> hikaye.kapi_acildi = true"), "Olay: " + await sonDugum());
		await secTur("olay"); await yazdir("Kapı açıldı"); await bekle(300); await enter(); kontrol((await sonDugum()).includes("$> hikaye.kapi_acildi = true"), "Olay: listede olan ad da Enter'la kaydoldu: " + await sonDugum());
		await secTur("giris"); await yazdir("Heykele bakınca"); await enter(); await bekle(300); kontrol((await sonDugum()).startsWith("# @giris: Heykele bakınca"), "Giriş: " + await sonDugum());
		// Cümlesi yazılmamış konuşma, diyalog yeniden açılınca da konuşma
		const once = await metin(); await js(`Masa.bolumAc(Masa.D.bolum); Masa.panel.sec([...Masa.panel.graf.adlar.keys()].pop())`); await bekle(300);
		kontrol(await js(`document.querySelector("#panel .satir-duzen .kim").value + "|" + document.querySelector("#panel .satir-duzen .metin").value`) === "Ada|" && await metin() === once, "boş cümlede konuşan kaybolmuyor");
		// Düğümün üstünde menü çıkmaz; dışarı tıklayınca kapanır
		const d0 = await js(`(() => { Masa.panel.sigdir(); const r = document.querySelector(".dugum .d-govde").getBoundingClientRect(); return { x: r.x + 20, y: r.y + 5 }; })()`);
		await sag(d0.x, d0.y); kontrol(!(await menuVar()), "düğümün üstünde menü açılmıyor");
		await ac(); await fare("mousePressed", 500, 400); await fare("mouseReleased", 500, 400, 0); await bekle(200); kontrol(!(await menuVar()), "kâğıda tıklayınca menü kapandı");
		{ const n = await js(`document.querySelectorAll(".dugum").length`), once = await metin();
			for (const [ad, tikla2] of [["sol", async (x, y) => { await fare("mousePressed", x, y); await fare("mouseReleased", x, y, 0); await bekle(200); }], ["sağ", (x, y) => sag(x, y, 1)]]) {
				const b = await ac(); const vardi = await menuVar(); await tikla2(b.x + 440, b.y - 60);
				kontrol(vardi && !(await menuVar()) && await js(`document.querySelectorAll(".dugum").length`) === n && await metin() === once, "panelin boş yerine " + ad + " tık menüyü kapattı, düğüm açılmadı");
				await bekle(600);
			} }
		await js(`Masa.panel.sigdir()`); await foto("menu_2.png");

	} finally {
		if (c) c.kapat();
		uyg.kill();
		setTimeout(() => { try { fs.rmSync(GECICI, { recursive: true, force: true }); } catch (_) { /* kilitli */ } }, 800);
	}
	console.log(hata ? `\n${hata} kontrol başarısız` : "\nHepsi geçti ✓");
	process.exitCode = hata ? 1 : 0;
}

main().catch((e) => { console.error(e); process.exitCode = 1; });
