// Uygulama testi (Oyuna aktar ve Geri bildirim): uygulamayı gerçekten açar, bir diyalog ekler,
// çeviri kimliği verir, çeviri tablosu / seslendirme / Ink / Yarn çıkarır, çeviriyi geri alır
// ve geri bildirim penceresinden e-posta iletisini hazırlar. Her şey geçici bir klasörde olur.
//
// Çalıştırmak:  node test/aktarim_arayuz_testi.js

const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawn } = require("node:child_process");
const KIMLIK = require("../ortak/kimlik.js");

const KOK = path.join(__dirname, "..");
const ACILIS = `(async () => { const b = (ms) => new Promise((r) => setTimeout(r, ms)); for (let i = 0; i < 30 && !document.querySelector("#acilis"); i++) { if (window.Masa && Masa.D.ad && i > 8) break; await b(100); } const a = document.querySelector("#acilis"); if (!a) return "yok"; if (Masa.D.ad) { Masa.acilis.kapat(); return "kapandi"; } a.querySelector(".acilis-yeni.ornek").click(); for (let i = 0; i < 50 && !Masa.D.ad; i++) await b(100); return "ornek"; })()`;
const CIKTI = path.join(__dirname, "cikti");
const GECICI = fs.mkdtempSync(path.join(os.tmpdir(), KIMLIK.kimlik + "-aktarim-"));
const VERI = path.join(GECICI, "veri"), Y1 = path.join(GECICI, "y1"), Y2 = path.join(GECICI, "y2"), DIS = path.join(GECICI, "disari");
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

const DIYALOG = [
	"~ baslangic",
	"Kuzgun: [#mutlu] Merhaba! Kuleye hoş geldin.",
	"$> hikaye.tanisti = true",
	"- Teşekkürler => tesekkur",
	"- Sen kimsin?",
	"\tKuzgun: Kulenin bekçisiyim.",
	"=> END",
	"",
	"~ tesekkur",
	"Ada: Burası çok güzel.",
	"if hikaye.tanisti",
	"\tKuzgun: Yine bekleriz.",
	"=> END",
	"",
	"~ kayip",
	"Ada: Buraya hiç gelinmez.",
	"=> END",
	"",
].join("\n");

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
		await gonder("Emulation.setDeviceMetricsOverride", { width: 1500, height: 940, deviceScaleFactor: 1, mobile: false });
		const js = async (ifade) => {
			const r = await gonder("Runtime.evaluate", { expression: ifade, awaitPromise: true, returnByValue: true });
			if (r.exceptionDetails) throw new Error("Sayfada hata: " + (r.exceptionDetails.exception?.description || r.exceptionDetails.text));
			return r.result.value;
		};
		const foto = async (ad, alan) => {
			await bekle(400);
			const p = { format: "png" };
			if (alan) p.clip = Object.assign({ scale: 1 }, await js(`(() => { const r = document.querySelector(${JSON.stringify(alan)}).getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; })()`));
			const r = await gonder("Page.captureScreenshot", p);
			fs.writeFileSync(path.join(CIKTI, ad), Buffer.from(r.data, "base64"));
			console.log("  📷 test/cikti/" + ad);
		};
		const tikla = (s) => js(`(() => { const e = document.querySelector(${JSON.stringify(s)}); if (!e) throw new Error("yok: " + ${JSON.stringify(s)}); e.click(); return true; })()`);
		const yaz = (s, v, olay = "input") => js(`(() => { const e = document.querySelector(${JSON.stringify(s)}); if (!e) throw new Error("yok: " + ${JSON.stringify(s)}); e.value = ${JSON.stringify(v)}; e.dispatchEvent(new Event(${JSON.stringify(olay)}, { bubbles: true })); return true; })()`);
		const dosya = (ad) => path.join(DIS, ad);
		const dosyaBekle = async (ad) => { for (let i = 0; i < 30 && !fs.existsSync(dosya(ad)); i++) await bekle(200); return fs.existsSync(dosya(ad)); };

		for (let i = 0; i < 60 && !(await js("!!document.querySelector('#kurulum[open]') || !!(window.Masa && window.Masa.D.ad)").catch(() => false)); i++) await bekle(200);
		await js(`window.__hatalar = []; addEventListener("error", e => __hatalar.push(e.message)); addEventListener("unhandledrejection", e => __hatalar.push(String(e.reason))); window.confirm = () => true; true`);
		await tikla("#btn-kurulum-tamam");
		await js(ACILIS); for (let i = 0; i < 40 && !(await js("!!(window.Masa && window.Masa.D.ad)")); i++) await bekle(200);
		const ad = await js(`Masa.D.ad`);
		kontrol(!!ad, "belge açıldı: " + ad);

		// Belgeye bir diyalog
		await js(`(() => {
			Masa.D.belge.diyaloglar.kule = { ad: "Kule Girişi", metin: ${JSON.stringify(DIYALOG)}, konum: {}, disDosya: null };
			const f = document.createElement("figure"); f.className = "dal-blok"; f.dataset.id = "kule";
			document.querySelector("#kagit").append(f); Masa.bolumAc("kule"); return true; })()`);
		await bekle(500);

		// Yeni uyarılar panelde
		const uyarilar = await js(`[...document.querySelectorAll("#panel .uyari, #panel [class*=uyari] li, #panel .uyarilar *")].map(e => e.textContent).join(" | ")`);
		kontrol(/hiçbir yol gelmiyor/.test(uyarilar) || (await js(`DiyalogCekirdek.incele(DiyalogCekirdek.belgeOku(Masa.D.belge.diyaloglar.kule.metin)).some(u => /"kayip" düğümüne/.test(u.mesaj))`)), "ulaşılamayan düğüm uyarısı var (kayip)");

		// Oyuna aktar penceresi
		await tikla("#btn-aktarim"); await bekle(300);
		kontrol(await js(`!!document.querySelector("#aktarim[open]")`), "Oyuna aktar penceresi açıldı");
		kontrol(/Diyalog: 1 · Satır: 7 · Kimlikli: 0/.test(await js(`document.querySelector("#aktarim-bilgi").textContent`)), "bilgi satırı: " + (await js(`document.querySelector("#aktarim-bilgi").textContent`)));
		await foto("12_oyuna_aktar.png", "#aktarim");

		// Çeviri kimliği ver
		await tikla("#btn-kimlik-ver"); await bekle(400);
		const metin = await js(`Masa.D.belge.diyaloglar.kule.metin`);
		const kimlikSayisi = (metin.match(/\[ID:/g) || []).length;
		kontrol(kimlikSayisi === 7, "7 satıra çeviri kimliği verildi: " + kimlikSayisi);
		kontrol(!(await js(`document.querySelector('#kagit figure[data-id="kule"]').textContent.includes("[ID:")`)), "kâğıtta kimlikler görünmüyor");
		kontrol(/Kimlikli: 7/.test(await js(`document.querySelector("#aktarim-bilgi").textContent`)), "bilgi satırı güncellendi");

		// Çeviri tablosu
		await yaz("#aktarim-diller", "en, de", "change");
		await tikla("#btn-ceviri-csv");
		const csvAd = ad + " - çeviri.csv";
		kontrol(await dosyaBekle(csvAd), "çeviri tablosu kaydedildi: " + csvAd);
		const csv = fs.existsSync(dosya(csvAd)) ? fs.readFileSync(dosya(csvAd), "utf8") : "";
		kontrol(csv.startsWith("keys,tr,en,de,_karakter") && csv.split("\r\n").filter(Boolean).length === 8, "tabloda başlık + 7 satır");

		// Çeviriyi geri al: en sütununu doldurup içeri al
		const satirlar = csv.replace(/^﻿/, "").split("\r\n").filter(Boolean).map((r) => r.split(","));
		const ceviri = satirlar.map((r, i) => (i === 0 ? r : [r[0], r[1], "EN " + r[1], ...r.slice(3)]).join(",")).join("\r\n");
		fs.writeFileSync(dosya("ceviri.csv"), ceviri);
		await yaz("#aktarim-al-dil", "en");
		await tikla("#btn-ceviri-al"); await bekle(800);
		const cevrilmis = await js(`Masa.D.belge.diyaloglar.kule.metin`);
		kontrol((cevrilmis.match(/EN /g) || []).length === 7 && (cevrilmis.match(/\[ID:/g) || []).length === 7 && cevrilmis.includes("=> tesekkur") && cevrilmis.includes("[#mutlu] EN Merhaba!"), "çeviri geri alındı; kimlikler, ifade ve atlamalar korundu");

		// Seslendirme
		await tikla("#btn-ses-csv");
		kontrol(await dosyaBekle(ad + " - seslendirme.csv"), "seslendirme listesi (CSV) kaydedildi");
		await tikla("#btn-ses-word");
		const sesWord = ad + " - Seslendirme.docx";
		kontrol(await dosyaBekle(sesWord) && fs.statSync(dosya(sesWord)).size > 3000, "seslendirme senaryosu (Word) kaydedildi");

		// Ink ve Yarn
		await tikla("#btn-ink");
		kontrol(await dosyaBekle(ad + ".ink") && /=== tesekkur ===/.test(fs.readFileSync(dosya(ad + ".ink"), "utf8")), "Ink dosyası kaydedildi");
		await tikla("#btn-yarn");
		kontrol(await dosyaBekle(ad + ".yarn") && /title: tesekkur\n---/.test(fs.readFileSync(dosya(ad + ".yarn"), "utf8")), "Yarn dosyası kaydedildi");
		await tikla("#btn-aktarim-kapat");

		// Geri bildirim
		await tikla("#btn-geri-bildirim"); await bekle(300);
		kontrol(await js(`!!document.querySelector("#geri-bildirim[open]")`), "Geri bildirim penceresi açıldı");
		kontrol((await js(`document.querySelector("#gb-adres").textContent`)) === KIMLIK.eposta, "pencerede e-posta adresi yazıyor");
		await yaz("#gb-mesaj", "kısa");
		await tikla("#btn-gb-gonder"); await bekle(300);
		kontrol(!fs.existsSync(dosya("geri-bildirim.txt")) && (await js(`!!document.querySelector("#geri-bildirim[open]")`)), "kısa mesaj gönderilmedi, pencere açık kaldı");
		await foto("13_geri_bildirim.png", "#geri-bildirim");
		await js(`document.querySelector("#gb-tur").value = "oneri"; true`);
		await yaz("#gb-ad", "Deneme Kişisi");
		await yaz("#gb-eposta", "deneme@example.com");
		await yaz("#gb-mesaj", "Düğümleri renklendirebilmek güzel olurdu & teşekkürler.");
		await tikla("#btn-gb-gonder"); await bekle(500);
		const mailto = fs.existsSync(dosya("geri-bildirim.txt")) ? fs.readFileSync(dosya("geri-bildirim.txt"), "utf8") : "";
		const govde = mailto ? decodeURIComponent(mailto.split("&body=")[1] || "") : "";
		kontrol(mailto.startsWith("mailto:" + KIMLIK.eposta + "?subject=" + encodeURIComponent("[Wordbough] Öneri")), "e-posta iletisi doğru adrese ve konuyla hazırlandı");
		kontrol(govde.includes("Düğümleri renklendirebilmek güzel olurdu & teşekkürler.") && govde.includes("Yanıt adresi: deneme@example.com") && /Wordbough \d/.test(govde), "iletide mesaj, yanıt adresi ve sürüm bilgisi var");
		kontrol(!(await js(`!!document.querySelector("#geri-bildirim[open]")`)), "gönderince pencere kapandı");

		// İngilizce: yeni pencerelerde Türkçe kalan yazı yok
		await tikla("#btn-ayarlar"); await bekle(200);
		await yaz("#ayar-dil", "en", "change"); await bekle(2500);
		await js(ACILIS); for (let i = 0; i < 40 && !(await js("!!(window.Masa && window.Masa.D.ad)").catch(() => false)); i++) await bekle(200);
		await js(`window.confirm = () => true; document.querySelector("#btn-aktarim").click(); true`); await bekle(300);
		const turkce = /[çğıöşüÇĞİÖŞÜ]|\b(ve|bir|için|Çeviri|Seslendirme|Gönder|Konu)\b/;
		const kalan = await js(`(() => { const k = []; for (const id of ["#aktarim", "#geri-bildirim"]) { const d = document.querySelector(id); const w = document.createTreeWalker(d, NodeFilter.SHOW_TEXT); let n; while ((n = w.nextNode())) { const s = n.textContent.trim(); if (s && n.parentElement.id !== "aktarim-bilgi" && n.parentElement.id !== "gb-adres") k.push(s); } for (const e of d.querySelectorAll("[placeholder],[title]")) k.push(e.getAttribute("placeholder") || e.getAttribute("title")); } return k; })()`);
		const turkceKalan = kalan.filter((s) => turkce.test(s));
		kontrol(turkceKalan.length === 0, "İngilizce pencerelerde Türkçe kalmadı" + (turkceKalan.length ? ": " + turkceKalan.join(" | ") : ""));
		await foto("14_oyuna_aktar_en.png", "#aktarim");
		await js(`document.querySelector("#aktarim").close(); true`);
		await tikla("#btn-ayarlar"); await bekle(200);
		await yaz("#ayar-dil", "tr", "change"); await bekle(2000);

		const hatalar = await js(`window.__hatalar || []`).catch(() => []);
		kontrol(hatalar.length === 0, "sayfada hata yok" + (hatalar.length ? ": " + hatalar.join(" | ") : ""));
	} finally {
		if (c) c.kapat();
		uyg.kill();
		setTimeout(() => { try { fs.rmSync(GECICI, { recursive: true, force: true }); } catch (_) { /* kilitli */ } }, 800);
	}
	console.log(hata ? `\n${hata} kontrol başarısız` : "\nHepsi geçti ✓");
	process.exitCode = hata ? 1 : 0;
}

main().catch((e) => { console.error(e); process.exitCode = 1; });
