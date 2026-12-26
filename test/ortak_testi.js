// Uygulama testi (ortak dosya): iki ayrı uygulama aynı dosyayı kullanır; değişiklik ötekine gelir,
// aynı dosya yeniden açılınca kopya oluşmaz, çakışmada iki hâl de kalır. Ayrıca paneldeki tuş listesi.
//
// Çalıştırmak:  node test/ortak_testi.js

const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawn } = require("node:child_process");
const { UZANTI, belgeOku } = require("../ana/depo.js");

const KOK = path.join(__dirname, "..");
const ACILIS = `(async () => { const b = (ms) => new Promise((r) => setTimeout(r, ms)); for (let i = 0; i < 30 && !document.querySelector("#acilis"); i++) { if (window.Masa && Masa.D.ad && i > 8) break; await b(100); } const a = document.querySelector("#acilis"); if (!a) return "yok"; if (Masa.D.ad) { Masa.acilis.kapat(); return "kapandi"; } a.querySelector(".acilis-yeni.ornek").click(); for (let i = 0; i < 50 && !Masa.D.ad; i++) await b(100); return "ornek"; })()`;
const CIKTI = path.join(__dirname, "cikti");
const GECICI = fs.mkdtempSync(path.join(os.tmpdir(), require("../ortak/kimlik.js").kimlik + "-ortak-"));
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


const bekle = (ms = 250) => new Promise((r) => setTimeout(r, ms));

async function uygulama(ad, port) {
	const kok = path.join(GECICI, ad), dis = path.join(kok, "disari");
	fs.mkdirSync(dis, { recursive: true });
	const surec = spawn(require("electron"), [KOK, `--remote-debugging-port=${port}`], {
		env: Object.assign({ WORDBOUGH_GIZLI: "1" }, process.env, { WORDBOUGH_VERI: path.join(kok, "veri"), WORDBOUGH_YEDEKLER: path.join(kok, "Yedek"), WORDBOUGH_TEST_KLASORU: dis, WORDBOUGH_DIL: "tr" }), stdio: "ignore",
	});
	const u = { surec, dis };
	try {
		const c = await cdp(port);
		u.c = c;
		await c.gonder("Runtime.enable");
		await c.gonder("Emulation.setDeviceMetricsOverride", { width: 1600, height: 960, deviceScaleFactor: 1, mobile: false });
		u.js = async (ifade) => {
			const r = await c.gonder("Runtime.evaluate", { expression: ifade, awaitPromise: true, returnByValue: true });
			if (r.exceptionDetails) throw new Error(ad + ": " + (r.exceptionDetails.exception?.description || r.exceptionDetails.text));
			return r.result.value;
		};
		u.olunca = async (ifade, ms = 9000) => { for (let i = 0; i < ms / 200; i++) { if (await u.js(ifade)) return true; await bekle(200); } return false; };
		await u.olunca("!!document.querySelector('#kurulum[open]') || !!(window.Masa && Masa.D.ad)", 15000);
		await u.js(`window.__hatalar = []; window.__sorular = []; window.__cevap = true; addEventListener("error", e => __hatalar.push(e.message)); addEventListener("unhandledrejection", e => __hatalar.push(String(e.reason && e.reason.stack || e.reason))); window.confirm = (m) => { __sorular.push(m); return __cevap; }; true`);
		await u.js("document.querySelector('#kurulum[open]') && document.querySelector('#btn-kurulum-tamam').click(); true");
		await u.js(ACILIS);
		await u.olunca("!!Masa.D.ad");
		u.yaz = (html) => u.js(`(async () => { const k = document.querySelector("#kagit"); k.insertAdjacentHTML("beforeend", ${JSON.stringify(html)}); k.dispatchEvent(new Event("input")); await Masa.kaydet(); return true; })()`);
		return u;
	} catch (e) { surec.kill(); throw e; }
}

async function main() {
	const port = 9960 + Math.floor(Math.random() * 30) * 2;
	let hata = 0, ada, deniz;
	const kontrol = (k, m) => { console.log((k ? "✔ " : "✖ ") + m); if (!k) hata++; };
	const foto = async (u, ad) => { await bekle(400); const r = await u.c.gonder("Page.captureScreenshot", { format: "png" }); fs.writeFileSync(path.join(CIKTI, ad), Buffer.from(r.data, "base64")); console.log("  📷 test/cikti/" + ad); };
	try {
		ada = await uygulama("ada", port);
		deniz = await uygulama("deniz", port + 1);

		// Tuş listesi
		await ada.js("Masa.yeniBelge('Orman')"); await ada.olunca("Masa.D.ad === 'Orman'");
		await ada.js("Masa.panelAc(true); true"); await bekle();
		kontrol((await ada.js("document.querySelector('.tuval-ipucu').textContent")).includes("Çift tık yeni diyalog başlat"), "boş panelde nasıl başlanacağı yazıyor");
		await foto(ada, "ortak_1_bos_panel.png");
		const cift = `(() => { const tv = document.querySelector(".tuval"), r = tv.getBoundingClientRect(); tv.dispatchEvent(new MouseEvent("dblclick", { bubbles: true, cancelable: true, button: 0, clientX: r.left + 60, clientY: r.bottom - 90 })); return document.querySelectorAll(".dugum").length; })()`;
		kontrol(await ada.js(cift) === 1, "boş panelde çift tık diyaloğu başlattı");
		await bekle(400);
		kontrol(await ada.js(cift) === 2, "boşlukta çift tık yeni düğüm açtı");
		const ip = await ada.js("document.querySelector('.tuval-ipucu').textContent");
		kontrol(["Çift tık boşlukta yeni düğüm", "Ctrl + Shift + N yeni düğüm", "Sağ tık + sürükle düğümden bağlı yeni düğüm"].every((x) => ip.includes(x)), "tuş listesi düğüm açmayı gösteriyor");
		await foto(ada, "ortak_2_tuslar.png");
		await ada.js("Kisayollar.ata('dugum-yeni', 'F2'); document.querySelector('#btn-ayarlar').click(); true"); await bekle(400);
		kontrol((await ada.js("document.querySelector('.tuval-ipucu').textContent")).includes("F2 yeni düğüm"), "kısayol değişince liste de değişti");
		await ada.js("document.querySelector('#ayarlar').close(); true");

		// Ortak dosya
		await ada.yaz("<p>Ada'nın ilk satırı.</p>");
		await ada.js("Masa.farkliKaydet()");
		const DOSYA = path.join(ada.dis, "Orman" + UZANTI);
		kontrol(fs.existsSync(DOSYA), "Kaydet… dosyayı bıraktı");
		const ac = `Masa.dosyaAc(${JSON.stringify(DOSYA)})`;
		await deniz.js(ac);
		kontrol(await deniz.js("Masa.D.ad === 'Orman' && document.querySelector('#kagit').textContent.includes('ilk satırı')"), "öteki uygulama dosyayı açtı");
		await ada.yaz("<p>Ada'nın ikinci satırı.</p>");
		kontrol(await deniz.olunca("document.querySelector('#kagit').textContent.includes('ikinci satırı')"), "Ada yazınca Deniz'in açık belgesi güncellendi");
		await deniz.js(`(() => { const k = document.querySelector("#kagit"), p = k.lastElementChild; k.focus(); const r = document.createRange(); r.setStart(p.firstChild, 5); r.collapse(true); getSelection().removeAllRanges(); getSelection().addRange(r); return true; })()`);
		await ada.js("Masa.panel.metniDegistir('~ baslangic\\nKuzgun: Ortak cümle.\\n=> END\\n'); true");
		kontrol(await deniz.olunca("Object.values(Masa.D.belge.diyaloglar)[0].metin.includes('Ortak cümle') && document.querySelector('.dugum').textContent.includes('Ortak cümle')"), "diyalog değişikliği de geldi, panel yenilendi");
		await deniz.js("[...document.querySelectorAll('#bildirim button')].find(b => b.textContent === 'Neler değişti?').click(); true"); await bekle(200);
		kontrol(await deniz.js("(() => { const d = document.querySelector('.karsilastir-pencere[open]'); const v = !!d && d.textContent.includes('Ortak cümle'); if (d) d.close(); return v; })()"), "bildirimdeki Neler değişti? farkı gösterdi");
		await deniz.js("document.querySelector('#kagit').focus(); true");
		kontrol(await deniz.js("getSelection().focusOffset === 5 && getSelection().focusNode.data.includes('ikinci')"), "imleç yerinde kaldı");
		await deniz.yaz("<p>Deniz'in satırı.</p>");
		kontrol(await ada.olunca("document.querySelector('#kagit').textContent.includes(\"Deniz'in satırı\")"), "Deniz yazınca Ada'ya da geldi");

		// Yeniden açmak kopya oluşturmaz; kapalıyken gelen değişiklik alınır
		await deniz.js("Masa.yeniBelge('Başka')"); await deniz.olunca("Masa.D.ad === 'Başka'");
		await ada.yaz("<p>Kapalıyken yazıldı.</p>");
		await deniz.js(ac);
		kontrol(await deniz.js("Masa.D.ad === 'Orman' && document.querySelector('#kagit').textContent.includes('Kapalıyken yazıldı') && ![...document.querySelectorAll('.belge-oge .ad')].some(e => e.textContent === 'Orman 2')"), "aynı dosya yeniden açılınca kopya oluşmadı, son hâli geldi");
		kontrol(await ada.js("__sorular.length") + await deniz.js("__sorular.length") === 0, "sırayla yazınca soru sorulmadı");

		// Çakışma: Deniz yazarken (henüz kaydetmeden) Ada kaydeder
		const cakistir = async (n, cevap) => {
			await deniz.js(`__cevap = ${cevap}; __sorular = []; const k${n} = document.querySelector("#kagit"); k${n}.insertAdjacentHTML("beforeend", "<p>Deniz çakışma ${n}.</p>"); Masa.D.kirli = true; true`);
			await ada.yaz(`<p>Ada çakışma ${n}.</p>`);
			const kayit = deniz.js("Masa.kaydet()");
			// Soru penceresi: farklar gösterilebiliyor, sonra seçim
			if (!(await deniz.olunca("!!document.querySelector('dialog.soru[open]')"))) throw new Error("çakışma sorulmadı");
			if (n === 1) {
				await deniz.js("[...document.querySelectorAll('dialog.soru button')].find(b => b.textContent === 'Farkları göster').click(); true"); await bekle(200);
				kontrol(await deniz.js("[...document.querySelectorAll('.karsilastir-pencere .fark-satir')].some(x => x.textContent.includes('Ada çakışma 1'))"), "çakışmada farklar yan yana gösterildi");
				await foto(deniz, "ortak_3_cakisma.png");
				await deniz.js("document.querySelector('.karsilastir-pencere .dialog-dugmeler button').click(); true");
			}
			await deniz.js(`__sorular.push("x"); [...document.querySelectorAll("dialog.soru button")].find(b => b.textContent === ${cevap ? "'Ortak dosyadaki'" : "'Buradaki'"}).click(); true`);
			await kayit;
		};
		const oku = (ad) => deniz.js(`masa.oku(${JSON.stringify(ad)}).then(r => r && r.veri.icerik)`);
		await cakistir(1, true);
		kontrol(await deniz.js("__sorular.length === 1 && document.querySelector('#kagit').textContent.includes('Ada çakışma 1') && !document.querySelector('#kagit').textContent.includes('Deniz çakışma 1')"), "çakışmada Tamam: dosyadaki hâl alındı");
		kontrol((await oku("Orman (buradaki hâl)") || "").includes("Deniz çakışma 1"), "buradaki hâl ayrı belge olarak saklandı");
		await cakistir(2, false);
		kontrol(belgeOku(DOSYA).veri.icerik.includes("Deniz çakışma 2"), "çakışmada İptal: buradaki hâl dosyaya yazıldı");
		kontrol((await oku("Orman (ortak dosyadaki hâl)") || "").includes("Ada çakışma 2"), "dosyadaki hâl ayrı belge olarak saklandı");
		kontrol(await ada.olunca("document.querySelector('#kagit').textContent.includes('Deniz çakışma 2')"), "seçilen hâl Ada'ya da geldi");
		for (const [u, ad] of [[ada, "Ada"], [deniz, "Deniz"]]) { const h = await u.js("__hatalar"); kontrol(!h.length, ad + ": sayfa hatası yok " + h.join(" / ")); }
	} catch (e) { console.error(e); hata++; } finally {
		for (const u of [ada, deniz]) if (u) { u.c.kapat(); u.surec.kill(); }
	}
	console.log(hata ? `\n${hata} hata` : "\nHepsi geçti");
	process.exit(hata ? 1 : 0);
}
main();
