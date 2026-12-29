// Uygulama testi (kopyala / yapıştır): düğüm kopyalama, boş cümlede Dene, belge adının seçilmesi. Gerçek fare ve klavye olaylarıyla.
//
// Çalıştırmak:  node test/kopya_testi.js

const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawn } = require("node:child_process");
const { UZANTI } = require("../ana/depo.js");

const KOK = path.join(__dirname, "..");
const ACILIS = `(async () => { const b = (ms) => new Promise((r) => setTimeout(r, ms)); for (let i = 0; i < 30 && !document.querySelector("#acilis"); i++) { if (window.Masa && Masa.D.ad && i > 8) break; await b(100); } const a = document.querySelector("#acilis"); if (!a) return "yok"; if (Masa.D.ad) { Masa.acilis.kapat(); return "kapandi"; } a.querySelector(".acilis-yeni.ornek").click(); for (let i = 0; i < 50 && !Masa.D.ad; i++) await b(100); return "ornek"; })()`;
const CIKTI = path.join(__dirname, "cikti");
const GECICI = fs.mkdtempSync(path.join(os.tmpdir(), require("../ortak/kimlik.js").kimlik + "-kopya-"));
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

		const sag = async (x, y, kac = 2, ara = 80) => { for (let i = 0; i < kac; i++) { for (const type of ["mousePressed", "mouseReleased"]) await gonder("Input.dispatchMouseEvent", { type, x, y, button: "right", buttons: type === "mousePressed" ? 2 : 0, clickCount: i + 1 }); await bekle(ara); } await bekle(150); };
		const bosluk = () => js(`(() => { const r = document.querySelector(".tuval").getBoundingClientRect(); return { x: Math.round(r.x + 40), y: Math.round(r.bottom - 120) }; })()`);
		const menuVar = () => js(`!!document.querySelector(".dugum-menu")`);
		const sonDugum = async () => (await metin()).split("\n~ ").pop().split("\n").slice(1).join("|");
		const ac = async () => { await js(`window.__kay = (window.__kay || 0) + 1; Masa.panel.kamera = { x: 400 + __kay * 500, y: 20, z: 0.5 }; Masa.panel.kamerayiUygula(); 1`); const b = await bosluk(); await sag(b.x, b.y); return b; };
		const secTur = async (tur) => { await ac(); await js(`document.querySelector('.dugum-menu [data-tur="${tur}"]').click()`); await bekle(250); };

		// Gerçek klavyedeki gibi "\r" harfiyle: kutular değeri ancak böyle kaydeder
		const enter = async () => { await gonder("Input.dispatchKeyEvent", { type: "keyDown", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13, text: "\r" }); await gonder("Input.dispatchKeyEvent", { type: "keyUp", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13 }); await bekle(400); };

		// Kopyala / yapıştır
		const KOSUL = "~ baslangic\nAda: Merhaba.\nif hikaye.x\n\t=> dal_1\nelse\n\t=> dal_1_4\n\n~ dal_1\n# @etiket: taslak\nDeniz: [#mutlu] Teşekkürler.\n$> hikaye.tesekkur = true\n=> dal_1_2\n\n~ dal_1_2\nAda: Peki.\n- Gel => END\n- Kal => dal_1\n\n~ dal_1_4\nDeniz: \n=> END\n";
		const kur = async (m) => { await js(`document.querySelector(".tuval") || 1`); await js(`Masa.D.belge.diyaloglar[Masa.D.bolum].metin = ${JSON.stringify(m)}; Masa.D.belge.diyaloglar[Masa.D.bolum].konum = {}; Masa.bolumAc(Masa.D.bolum)`); await bekle(400); };
		const sec = async (ad) => { const k = await js(`(() => { const r = document.querySelector('.dugum[data-ad="${ad}"] .d-baslik .ad').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`); await fare("mousePressed", k.x, k.y); await fare("mouseReleased", k.x, k.y, 0); await bekle(200); };
		const kopyala = (devam) => tus("c", "KeyC", 67, CTRL + (devam ? 8 : 0)), yapistir = () => tus("v", "KeyV", 86, CTRL), geri = () => tus("z", "KeyZ", 90, CTRL);
		const m1 = () => js("Masa.D.belge.diyaloglar[Masa.D.bolum].metin"), secili = () => js("Masa.panel.secili"), bildirim = () => js(`document.querySelector("#bildirim").textContent`);
		const icerik = async (ad) => ((await m1()).split(new RegExp("(?:^|\\n)~ ")).find((x) => x.startsWith(ad + "\n")) || "").split("\n").slice(1).filter(Boolean).join("|");
		const binen = () => js(`(() => { const r = [...document.querySelectorAll(".dugum")].map(e => e.getBoundingClientRect()); return r.some((a, i) => r.some((b, k) => k > i && a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom)); })()`);
		await sifirla("<p>giriş</p>"); await js("Masa.panelAc(true); Masa.diyalogEkle ? Masa.diyalogEkle() : document.querySelector('#kagit').focus()");
		if (!(await js("Masa.D.bolum && !!Masa.D.belge.diyaloglar[Masa.D.bolum]"))) { await tus("d", "KeyD", 68, CTRL + 8); }
		await kur(KOSUL);
		const ipucu = await js(`document.querySelector(".tuval-ipucu").textContent`);
		kontrol(/Ctrl \+ C kopyala/.test(ipucu) && /Ctrl \+ Shift \+ C devamıyla kopyala/.test(ipucu) && /Ctrl \+ V yapıştır/.test(ipucu), "kısayol satırında görünüyor");
		await sec("baslangic"); await yapistir(); kontrol(await m1() === KOSUL && /Önce bir düğüme/.test(await bildirim()), "kopyalamadan yapıştırınca ne yapılacağı yazıyor");

		await sec("dal_1"); await kopyala(true); kontrol(/2 düğüm/.test(await bildirim()), "devamıyla kopyalandı: " + await bildirim());
		await sec("dal_1_4"); await yapistir();
		kontrol(await icerik("dal_1_4") === "# @etiket: taslak|Deniz: [#mutlu] Teşekkürler.|$> hikaye.tesekkur = true|=> dal_1_2_kopya", "boş düğümün içi doldu: " + await icerik("dal_1_4"));
		kontrol(await icerik("dal_1_2_kopya") === "Ada: Peki.|- Gel => END|- Kal => dal_1_4" && (await icerik("baslangic")).endsWith("else|\t=> dal_1_4"), "devamı da geldi, bağlar kopyaların arasında, koşulun ucu yerinde");
		kontrol(await secili() === "dal_1_4" && !(await binen()), "yapışan düğüm seçili, düğümler üst üste binmiyor");
		await foto("kopya_1.png");
		await geri(); kontrol(await m1() === KOSUL && !(await js("'dal_1_2_kopya' in Masa.panel.konum")), "Ctrl+Z tek seferde geri aldı");

		await sec("dal_1"); await kopyala(false); kontrol(/Devamıyla kopyala: Ctrl \+ Shift \+ C/.test(await bildirim()), "tek düğüm kopyalanınca devamlı yolu da söylüyor");
		await yapistir(); kontrol(await secili() === "dal_1_kopya" && (await icerik("dal_1_kopya")).endsWith("=> dal_1_2") && !(await binen()), "kendisi seçiliyken yanına yapıştı, aynı yere bağlı");
		await yapistir(); kontrol(await secili() === "dal_1_kopya_2" && !(await binen()), "ikinci yapıştırma ayrı bir kopya");
		kontrol(await js(`(() => { const v = document.querySelector(".tuval").getBoundingClientRect(), k = document.querySelector(".dugum.secili").getBoundingClientRect(); return k.left >= v.left && k.right <= v.right && k.top >= v.top && k.bottom <= v.bottom; })()`), "kopya ekranda görünüyor");
		await foto("kopya_2.png");
		await geri(); await geri(); kontrol(await m1() === KOSUL, "iki Ctrl+Z iki kopyayı geri aldı");

		// Yazı kutusunda Ctrl+C / Ctrl+V yazınındır
		await sec("dal_1"); await js(`window.__engel = null; addEventListener("keydown", (e) => { if (e.key !== "Control") __engel = e.defaultPrevented; }); document.querySelector("#panel .satir-duzen input.metin").focus()`);
		await yapistir(); const e1 = await js("__engel"); await kopyala(); const e2 = await js("__engel");
		kontrol(e1 === false && e2 === false && await m1() === KOSUL, "imleç yazı kutusundayken kısayollar yazıya kalıyor");
		await js(`document.querySelector("#kagit").focus()`); { const k = await js(`(() => { const r = document.querySelector("#kagit p").getBoundingClientRect(); return { x: r.x + 5, y: r.y + 5 }; })()`); await fare("mousePressed", k.x, k.y); await fare("mouseReleased", k.x, k.y, 0); }
		await yapistir(); kontrol(await js("__engel") === false && await m1() === KOSUL, "kâğıtta da yazıya kalıyor");

		// Ctrl + sol tık (çoğalt) eskisi gibi
		{ const k = await js(`(() => { const r = document.querySelector('.dugum[data-ad="dal_1"] .d-baslik .ad').getBoundingClientRect(); return { x: r.x + 5, y: r.y + 5 }; })()`);
			for (const type of ["mousePressed", "mouseReleased"]) await gonder("Input.dispatchMouseEvent", { type, x: k.x, y: k.y, button: "left", buttons: type === "mousePressed" ? 1 : 0, clickCount: 1, modifiers: CTRL });
			await bekle(300); kontrol(await secili() === "dal_1_kopya", "Ctrl + sol tık çoğaltıyor"); await geri(); }

		// Başka diyalog, başka belge
		await sec("dal_1"); await kopyala(true);
		const ilkBolum = await js("Masa.D.bolum");
		await js(`document.querySelector("#kagit").focus()`); await tus("d", "KeyD", 68, CTRL + 8);
		kontrol(await js("Masa.D.bolum") !== ilkBolum, "ikinci diyalog açıldı"); await sec("baslangic"); await yapistir();
		kontrol((await icerik("baslangic")).endsWith("=> dal_1_2") && await icerik("dal_1_2") === "Ada: Peki.|- Gel => END|- Kal => baslangic", "başka diyaloğa yapıştı: " + JSON.stringify(await m1()));
		await js(`document.querySelector("#btn-yeni").click()`); await bekle(1200);
		await js("Masa.panelAc(true)"); await bekle(300);
		{ const b = await bosluk(); await fare("mousePressed", b.x, b.y); await fare("mouseReleased", b.x, b.y, 0); await bekle(200); }
		await yapistir(); await bekle(300);
		kontrol((await icerik("baslangic")).includes("Deniz: [#mutlu] Teşekkürler.") && (await js("Masa.panel.o.karakterler()")).includes("Deniz"), "başka belgeye, diyalog yokken de yapıştı: " + JSON.stringify(await m1()));

		// Boş cümleli seçenek düğümü: önceki cümle ekranda kalır
		await kur("~ a\nAda: Var mısın?\n=> b\n\n~ b\nSelin: \n- Evet => c\n- Hayır => END\n\n~ c\nAda: Güzel.\n=> END\n");
		kontrol(await js(`document.querySelectorAll(".uyari-rozet").length`) === 0, "boş cümleli seçenek düğümü uyarı göstermiyor");
		await sec("a"); await tus("F5", "F5", 116);
		const kutu = () => js(`[...document.querySelectorAll(".oynat .sahne > *, .sahne-kap .sahne > *")].filter(e => /oyun-(isim|kutu|secenekler)/.test(e.className)).map(e => e.className.split(" ")[0] + ":" + (e.children.length && /secenekler/.test(e.className) ? [...e.children].map(x => x.textContent).join("/") : e.textContent.replace("▼", ""))).join("|")`);
		await js(`document.querySelector(".oyun-kutu").click()`); await bekle(200);
		await js(`(document.querySelector(".oyun-secenekler > *") || { click() {} }).click()`); await bekle(200);
		const g1 = await kutu(); kontrol(g1 === "oyun-isim:Ada|oyun-kutu:Var mısın?|oyun-secenekler:Evet/Hayır (biter)", "Dene: önceki cümle kaldı, seçenekler yanında: " + g1);
		await foto("kopya_3.png");
		await js(`document.querySelector(".oyun-secenekler > *").click()`); await bekle(200); kontrol((await kutu()).includes("Güzel."), "seçince devam etti");
		await js(`document.querySelector(".oynat-geri").click()`); await bekle(200); kontrol(await kutu() === g1, "↶ Geri aynı görünümü getirdi");
		await dugme("#panel", "Sohbet"); kontrol(await js(`[...document.querySelectorAll(".sohbet .balon")].map(e => e.textContent).join("|")`) === "AdaVar mısın?", "Sohbet'te boş balon yok"); await dugme("#panel", "Oyun");
		await sec("b"); await tus("F5", "F5", 116); kontrol(!(await kutu()).includes("oyun-kutu"), "doğrudan bu düğümden denenince boş kutu çıkmıyor");
		kontrol(await js(`document.querySelector("#panel .satir-duzen .kim").value`) === "Selin", "listede olmayan konuşan da kaybolmuyor");

		// Belge adı: tıklayınca seçili gelir
		{ const eski = await js("Masa.D.ad"), k = await js(`(() => { const r = document.querySelector("#belge-adi").getBoundingClientRect(); return { x: r.x + 8, y: r.y + r.height / 2 }; })()`);
			await fare("mousePressed", k.x, k.y); await fare("mouseReleased", k.x, k.y, 0); await bekle(200);
			await yazdir("Köprü sahnesi"); const deger = await js(`document.querySelector("#belge-adi").value`);
			kontrol(/^Adsız belge/.test(eski) && deger === "Köprü sahnesi", "ada tıklayıp yazınca eski ad kalmıyor: " + deger);
			await fare("mousePressed", k.x + 20, k.y); await fare("mouseReleased", k.x + 20, k.y, 0); await bekle(200);
			kontrol(await js(`(() => { const e = document.querySelector("#belge-adi"); return e.selectionStart === e.selectionEnd; })()`), "ikinci tıklama imleci koyuyor");
			await enter(); await bekle(900); kontrol(await js("Masa.D.ad + '|' + Masa.D.belge.baslik") === "Köprü sahnesi|Köprü sahnesi", "belge adı değişti: " + await js("Masa.D.ad + '|' + Masa.D.belge.baslik")); }
		kontrol((await js("__hatalar")).length === 0, "sayfada hata yok " + JSON.stringify(await js("__hatalar")));

	} finally {
		if (c) c.kapat();
		uyg.kill();
		setTimeout(() => { try { fs.rmSync(GECICI, { recursive: true, force: true }); } catch (_) { /* kilitli */ } }, 800);
	}
	console.log(hata ? `\n${hata} kontrol başarısız` : "\nHepsi geçti ✓");
	process.exitCode = hata ? 1 : 0;
}

main().catch((e) => { console.error(e); process.exitCode = 1; });
