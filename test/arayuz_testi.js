// Uygulama testi: uygulamayı gerçekten açar (Electron), kullanıcı gibi yazar,
// dallanan bir diyalog kurar, Word/PDF çıkarır, Word'den aktarır, .dialogue dosyasına bağlar ve yedekleri kontrol eder.
// Ekran görüntüleri test/cikti/ içine kaydedilir.
//
// Çalıştırmak:  node test/arayuz_testi.js
// Bilgisayardaki gerçek belgelere ve yedeklere dokunmaz: her şey geçici bir klasörde olur.

const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawn } = require("node:child_process");
const { UZANTI } = require("../ana/depo.js");

const KOK = path.join(__dirname, "..");
const ACILIS = `(async () => { const b = (ms) => new Promise((r) => setTimeout(r, ms)); for (let i = 0; i < 30 && !document.querySelector("#acilis"); i++) { if (window.Masa && Masa.D.ad && i > 8) break; await b(100); } const a = document.querySelector("#acilis"); if (!a) return "yok"; if (Masa.D.ad) { Masa.acilis.kapat(); return "kapandi"; } a.querySelector(".acilis-yeni.ornek").click(); for (let i = 0; i < 50 && !Masa.D.ad; i++) await b(100); return "ornek"; })()`;
const CIKTI = path.join(__dirname, "cikti");
const GECICI = fs.mkdtempSync(path.join(os.tmpdir(), require("../ortak/kimlik.js").kimlik + "-arayuz-"));
const VERI = path.join(GECICI, "veri"), Y1 = path.join(GECICI, "Belgeler", "Yedek"), Y2 = path.join(GECICI, "Masaustu", "Yedek"), DIS = path.join(GECICI, "disari");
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
	const electron = require("electron"); // yürütülebilir dosyanın yolu
	const port = 9400 + Math.floor(Math.random() * 400);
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
		const foto = async (ad, alan) => {
			await bekle(400);
			const p = { format: "png" };
			if (alan) p.clip = Object.assign({ scale: 1 }, await js(`(() => { const r = document.querySelector(${JSON.stringify(alan)}).getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: Math.min(r.height, 1400) }; })()`));
			const r = await gonder("Page.captureScreenshot", p);
			fs.writeFileSync(path.join(CIKTI, ad), Buffer.from(r.data, "base64"));
			console.log("  📷 test/cikti/" + ad);
		};
		const tikla = (s) => js(`(() => { const e = document.querySelector(${JSON.stringify(s)}); if (!e) throw new Error("yok: " + ${JSON.stringify(s)}); e.click(); return true; })()`);
		const yaz = (s, v, olay = "input") => js(`(() => { const e = document.querySelector(${JSON.stringify(s)}); if (!e) throw new Error("yok: " + ${JSON.stringify(s)}); e.focus(); e.value = ${JSON.stringify(v)}; e.dispatchEvent(new Event(${JSON.stringify(olay)}, { bubbles: true })); return true; })()`);
		const fare = (tip, x, y) => gonder("Input.dispatchMouseEvent", { type: tip, x, y, button: "left", buttons: tip === "mouseReleased" ? 0 : 1, clickCount: 1 });
		const merkez = (s) => js(`(() => { const r = document.querySelector(${JSON.stringify(s)}).getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; })()`);
		/** Tuvalin içinde kalacak bir bırakma noktası; gerekirse önce görünümü kaydırır. */
		const tuvalIci = async (s, dx, dy) => {
			let [x, y] = await merkez(s);
			const t = await js(`(() => { const r = document.querySelector("#panel .tuval").getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; })()`);
			if (y + dy > t[3] - 50) {
				await js(`(() => { Masa.panel.kamera.y -= ${Math.ceil(y + dy - (t[3] - 50) + 20)}; Masa.panel.kamerayiUygula(); Masa.panel.cizgiler(); })()`);
				[x, y] = await merkez(s);
			}
			return [Math.max(t[0] + 40, Math.min(t[2] - 40, x + dx)), y + dy];
		};
		const surukle = async (s, x2, y2) => {
			const [x, y] = await merkez(s);
			await fare("mousePressed", x, y);
			for (let k = 1; k <= 10; k++) await fare("mouseMoved", x + ((x2 - x) * k) / 10, y + ((y2 - y) * k) / 10);
			await fare("mouseReleased", x2, y2);
			await bekle(300);
		};

		for (let i = 0; i < 60 && !(await js("!!document.querySelector('#kurulum[open]') || !!(window.Masa && window.Masa.D.ad)").catch(() => false)); i++) await bekle(200);
		await js(`window.__hatalar = []; addEventListener("error", e => __hatalar.push(e.message + " @ " + (e.error && e.error.stack || "").split(String.fromCharCode(10)).slice(1, 3).join(" | "))); addEventListener("unhandledrejection", e => __hatalar.push(String(e.reason))); window.confirm = () => true; true`);

		// 1) İlk açılış: yedek klasörleri
		kontrol(await js(`!!document.querySelector("#kurulum[open]")`), "ilk açılışta 'Belgelerin nerede dursun?' penceresi çıktı");
		await foto("1_ilk_acilis.png");
		// İlk açılışta dili değiştirmek kurulumu bozmamalı: sayfa yeniden yüklenir, pencere yine çıkar, yedek yerleri dolu gelir
		const dilDegistir = async (kod) => {
			await js(`(() => { const s = document.querySelector("#kurulum-dil"); s.value = ${JSON.stringify(kod)}; s.dispatchEvent(new Event("change")); })()`);
			await bekle(2500);
			for (let i = 0; i < 40 && !(await js("!!document.querySelector('#kurulum[open]')").catch(() => false)); i++) await bekle(200);
			await js(`window.__hatalar = window.__hatalar || []; addEventListener("error", e => __hatalar.push(e.message)); window.confirm = () => true; true`);
		};
		await dilDegistir("en");
		const kurulumEn = await js(`[!!document.querySelector("#kurulum[open]"), document.documentElement.lang, document.querySelector("#kurulum-y1").textContent, document.querySelector("#kurulum-y2").textContent]`);
		kontrol(kurulumEn[0] && kurulumEn[1] === "en" && kurulumEn[2].length > 3 && kurulumEn[3].length > 3, "ilk açılışta dil değişti, kurulum penceresi yine çıktı ve yedek yerleri dolu: " + kurulumEn.slice(2).join(" | "));
		await dilDegistir("tr");
		await tikla("#btn-kurulum-tamam");
		for (let i = 0; i < 30 && !(await js("!!document.querySelector('#acilis')")); i++) await bekle(200);
		kontrol(await js(`!!document.querySelector("#acilis .acilis-yeni.bos") && !Masa.D.ad`), "ilk açılışta başlangıç ekranı çıktı, kendiliğinden belge açılmadı");
		await foto("1b_acilis.png");
		await js(ACILIS); for (let i = 0; i < 40 && !(await js("!!(window.Masa && window.Masa.D.ad)")); i++) await bekle(200);
		kontrol((await js(`Masa.D.ad`)) === "İlk hikâyem", "ilk belge açıldı");

		// 2) Yazı: varsayılan yazı tipi ve bilgisayardaki yazı tipleri
		const font = await js(`getComputedStyle(document.querySelector("#kagit")).fontFamily`);
		kontrol(/Times New Roman/.test(font), "varsayılan yazı tipi Times New Roman: " + font);
		let fontSayisi = 0;
		for (let i = 0; i < 25 && fontSayisi <= 30; i++) { await bekle(200); fontSayisi = await js(`document.querySelectorAll("#yazi-tipleri option").length`); }
		kontrol(fontSayisi > 30, `bilgisayardaki yazı tipleri listede (${fontSayisi} tane)`);

		await js(`(() => {
			const k = document.querySelector("#kagit");
			k.innerHTML = '<h1>Kule Kapısı</h1>'
				+ '<p>Sabah sisi daha kalkmamıştı. <b>Ada</b> pelerinini silkeledi ve eski kulenin gölgesine oturdu. Kulenin öbür yanında, sarmaşıkların arasında biri kıpırdıyordu.</p>'
				+ '<h2>Birinci bölüm: Tanışma</h2>'
				+ '<p>Sarmaşıklar aralandı ve karşısında siyah pelerinli bir yolcu belirdi.</p>';
			k.dispatchEvent(new Event("input"));
			// İmleci son paragrafın sonuna koy
			const p = k.lastElementChild, r = document.createRange(); r.selectNodeContents(p); r.collapse(false);
			const s = getSelection(); s.removeAllRanges(); s.addRange(r);
		})()`);
		// Biçim çubuğundan italik: "siyah pelerinli bir yolcu" seç ve İ'ye bas
		await js(`(() => { const p = document.querySelector("#kagit").lastElementChild, t = p.firstChild, i = t.textContent.indexOf("siyah pelerinli bir yolcu");
			const r = document.createRange(); r.setStart(t, i); r.setEnd(t, i + "siyah pelerinli bir yolcu".length); const s = getSelection(); s.removeAllRanges(); s.addRange(r); })()`);
		await tikla('#bicim [data-komut="italic"]');
		kontrol(await js(`!!document.querySelector("#kagit p:last-child [style*=italic], #kagit p:last-child i")`), "biçim çubuğuyla italik yapıldı");
		await js(`(() => { const p = document.querySelector("#kagit").lastElementChild, r = document.createRange(); r.selectNodeContents(p); r.collapse(false); const s = getSelection(); s.removeAllRanges(); s.addRange(r); })()`);

		// 3) + Diyalog ve dalları sürükle-bırak ile kur
		await tikla("#btn-diyalog");
		await bekle(500);
		kontrol(await js(`!document.querySelector("#sag").hidden`), "Dallar paneli açıldı");
		await yaz(".dugum-duzen .satir-duzen input.kim", "Kuzgun", "change"); await bekle(150);
		await yaz(".dugum-duzen .satir-duzen input.metin", "Aa! Bu kulede başka biri olduğunu bilmiyordum.");
		await bekle(500);
		await js(`[...document.querySelectorAll(".duzen-ekle button")].find(b => b.textContent.includes("Seçenek")).click()`);
		await bekle(300);
		await yaz(".dugum-duzen .satir-duzen.t-secenek:nth-of-type(2) input.metin", "Ben de seni görmemiştim.");
		await bekle(500);
		await yaz(".dugum-duzen .satir-duzen.t-secenek:nth-of-type(3) input.metin", "Sen kimsin?");
		await bekle(600);
		// Seçenek çıkışlarını boşluğa sürükle → yeni düğümler
		await surukle('.dugum[data-ad="baslangic"] .port[data-k="0"] .nokta', ...(await tuvalIci('.dugum[data-ad="baslangic"] .port[data-k="0"] .nokta', -150, 130)));
		await yaz(".dugum-duzen .satir-duzen input.metin", "O zaman ikimiz de şaşırdık!"); await bekle(500);
		await js(`Masa.panel.sigdir()`); await bekle(200);
		await surukle('.dugum[data-ad="baslangic"] .port[data-k="1"] .nokta', ...(await tuvalIci('.dugum[data-ad="baslangic"] .port[data-k="1"] .nokta', 150, 130)));
		await yaz(".dugum-duzen .satir-duzen input.metin", "Ben Kuzgun. Bu ormanda yaşarım."); await bekle(500);
		const adlar = await js(`Masa.panel.graf.dugumler.map(n => n.ad)`);
		kontrol(adlar.length === 3, "iki seçenek sürüklenince iki yeni düğüm açıldı: " + adlar.join(", "));
		// İkinci düğümde yine iki seçenek
		const ikinci = adlar[2];
		await js(`Masa.panel.sec(${JSON.stringify(ikinci)})`);
		await js(`[...document.querySelectorAll(".duzen-ekle button")].find(b => b.textContent.includes("Seçenek")).click()`); await bekle(300);
		await yaz(".dugum-duzen .satir-duzen.t-secenek:nth-of-type(2) input.metin", "Ben de Ada."); await bekle(500);
		await yaz(".dugum-duzen .satir-duzen.t-secenek:nth-of-type(3) input.metin", "(Utanıp sus)"); await bekle(600);
		await js(`Masa.panel.sigdir()`); await bekle(300);
		const s0 = `.dugum[data-ad="${ikinci}"] .port[data-k="0"] .nokta`, s1 = `.dugum[data-ad="${ikinci}"] .port[data-k="1"] .nokta`;
		await surukle(s0, ...(await tuvalIci(s0, -100, 110)));
		await yaz(".dugum-duzen .satir-duzen input.metin", "Ada... Çok güzel bir isim."); await bekle(500);
		await js(`Masa.panel.sigdir()`); await bekle(300);
		await surukle(s1, ...(await tuvalIci(s1, 100, 110)));
		await yaz(".dugum-duzen .satir-duzen input.metin", "Utangaçsın galiba. Sorun değil."); await bekle(500);
		// Hepsi tek yerde buluşsun
		const bulusma = await js(`Masa.panel.yeniDugum({ x: 0, y: 900 })`);
		await yaz(".dugum-duzen .satir-duzen input.metin", "Birlikte ormanın derinliklerine doğru yürüdüler."); await bekle(150);
		await yaz(".dugum-duzen .satir-duzen input.kim", "", "change"); await bekle(300);
		await js(`Masa.panel.sigdir()`); await bekle(300);
		const yapraklar = await js(`Masa.panel.graf.dugumler.filter(n => n.ad !== ${JSON.stringify(bulusma)} && n.portlar.length === 1 && n.portlar[0].hedef === "END").map(n => n.ad)`);
		kontrol(yapraklar.length === 3, "üç dal ucu var: " + yapraklar.join(", "));
		for (const y of yapraklar) {
			await js(`Masa.panel.sigdir()`); await bekle(200);
			const [hx, hy] = await merkez(`.dugum[data-ad="${bulusma}"] .d-govde`);
			await surukle(`.dugum[data-ad="${y}"] .port[data-k="0"] .nokta`, hx, hy);
		}
		const gelen = await js(`Masa.panel.graf.adlar.get(${JSON.stringify(bulusma)}).gelen`);
		kontrol(gelen === 3, `dallar sürükleyerek tek düğümde buluştu (${gelen} bağlantı)`);
		await js(`Masa.panel.sigdir(); Masa.panel.sec("baslangic")`);
		await js(`document.querySelector('#kagit figure.dal-blok').scrollIntoView({ block: "center" })`);
		await bekle(500);
		await foto("2_uygulama.png");
		await tikla("#btn-tema"); await bekle(300);
		kontrol((await js(`document.documentElement.dataset.tema`)) === "aydinlik", "tema düğmesi aydınlık temaya geçti (varsayılan karanlık)");
		await foto("2b_aydinlik.png");
		await tikla("#btn-tema");

		// Kâğıtta iç içe görünüm
		const kagitSatirlari = await js(`[...document.querySelectorAll("#kagit .dal-satir")].map(e => getComputedStyle(e).getPropertyValue("--d").trim() + "|" + e.className.replace("dal-satir t-", "") + "|" + e.textContent)`);
		console.log("  kâğıttaki dal:\n" + kagitSatirlari.map((x) => { const [d, t, m] = x.split("|"); return "    " + "  ".repeat(+d) + `[${t}] ${m}`; }).join("\n"));
		kontrol(kagitSatirlari.some((x) => x.startsWith("4|konusma|Kuzgun: Ada")), "kâğıtta ikinci seviye dal içeride görünüyor");
		kontrol(kagitSatirlari.some((x) => x.includes("bilgi|Yollar burada birleşir")), "kâğıtta birleşme gösteriliyor");
		await foto("3_kagit.png", "#kagit");

		// 3b) Yollar buluşmak zorunda değil: ayrı sonlar
		await js(`Masa.D.belge.diyaloglar.ayrisonlar = { ad: "İki son", metin: ${JSON.stringify("~ secim\nKuzgun: Benimle gelir misin?\n- Evet => mutlu_son\n- Hayır => uzgun_son\n\n~ mutlu_son\nBirlikte uçup gittiler.\n=> END\n\n~ uzgun_son\nKuzgun tek başına uzaklaştı.\n=> END\n")}, konum: {}, disDosya: null };
			document.querySelector("#kagit").append(Object.assign(document.createElement("figure"), { className: "dal-blok" }));
			const f = document.querySelector("#kagit figure:last-child"); f.dataset.id = "ayrisonlar"; Masa.bolumAc("ayrisonlar"); true`);
		await bekle(400);
		const ikiSon = await js(`[...document.querySelectorAll('#kagit figure[data-id="ayrisonlar"] .dal-satir')].map(e => getComputedStyle(e).getPropertyValue("--d").trim() + "|" + e.className.replace("dal-satir t-", "") + "|" + e.textContent)`);
		console.log("  ayrı sonlar:\n" + ikiSon.map((x) => { const [d, t, m] = x.split("|"); return "    " + "  ".repeat(+d) + `[${t}] ${m}`; }).join("\n"));
		kontrol(ikiSon.filter((x) => x.includes("|son|")).length === 2 && !ikiSon.some((x) => x.includes("birleşir")), "iki dal iki ayrı sonla bitiyor, birleşmiyor");
		await foto("3b_iki_son.png", '#kagit figure[data-id="ayrisonlar"]');
		await js(`document.querySelector('#kagit figure[data-id="ayrisonlar"]').remove(); Masa.bolumAc(Object.keys(Masa.D.belge.diyaloglar)[0]); true`);
		await bekle(300);

		// 4) Deneme (sohbet gibi oynat)
		await js(`Masa.panel._kip = "sohbet"; document.querySelector(".duzen-ust .oynat").click()`); await bekle(200);
		await js(`[...document.querySelectorAll(".secimler button")].find(b => b.textContent.includes("Sen kimsin")).click()`); await bekle(200);
		await js(`[...document.querySelectorAll(".secimler button")].find(b => b.textContent.includes("Ben de Ada")).click()`); await bekle(200);
		const sohbet = await js(`document.querySelector(".sohbet").textContent`);
		kontrol(sohbet.includes("Çok güzel bir isim"), "Dene ile seçeneklere tıklayarak dallarda gezildi");
		await foto("4_dene.png", "#sag");

		// 4b) Oyun diyalogları: diyalog ayarları, portre, komut, değişken, oyun kutusu, uyarılar
		fs.mkdirSync(path.join(DIS, "portreler"), { recursive: true });
		// 2×2 mor bir PNG: portre yerine
		fs.writeFileSync(path.join(DIS, "portreler", "kuzgun_normal.png"), Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAFklEQVR4nGOs2HKHgYGBiYGBgYGBAQAh7QJJbmuPDAAAAABJRU5ErkJggg==", "base64"));
		await tikla("#btn-diyalog-ayar"); await bekle(200);
		// Örnek ayar dosyası (ornekler/ornek-ayar.json) alınabiliyor mu?
		fs.copyFileSync(path.join(KOK, "ornekler", "ornek-ayar.json"), path.join(DIS, "ayar.json"));
		await tikla("#da-ayar-al"); await bekle(400);
		const al = await js(`[document.querySelector("#da-karakterler").value, document.querySelector("#da-portre").textContent, document.querySelector("#da-komutlar").textContent]`);
		kontrol(al[0].includes("Bekçi") && /[\\/]portreler$/.test(al[1]) && al[2].startsWith("7 "), "örnek ayar dosyası alındı: " + al[0] + " · " + al[2].slice(0, 9));
		await yaz("#da-karakterler", "Ada, Kuzgun");
		await tikla("#da-portre-sec"); await bekle(300);
		kontrol((await js(`document.querySelector("#da-portre").textContent`)).endsWith("portreler"), "portre klasörü seçildi");
		await tikla("#da-tamam"); await bekle(400);
		await js(`Masa.panel.sec("baslangic")`); await bekle(200);
		await js(`[...document.querySelectorAll(".duzen-ekle button")].find(b => b.textContent.includes("Komut")).click()`); await bekle(300);
		await yaz(".satir-duzen.t-komut select.komut-sec", "bak", "change"); await bekle(300);
		await yaz(".satir-duzen.t-komut select:nth-of-type(2)", "kuzgun", "change"); await bekle(300);
		await yaz(".satir-duzen.t-komut select:nth-of-type(3)", "ada", "change"); await bekle(300);
		await js(`[...document.querySelectorAll(".duzen-ekle button")].find(b => b.textContent.includes("Olay")).click()`); await bekle(300);
		await yaz(".satir-duzen.t-degisken input.olay-girdi", "Tanıştı", "change"); await bekle(600);
		const bolumMetni = await js(`Masa.D.belge.diyaloglar[Masa.D.bolum].metin`);
		console.log("  bölüm metni:\n" + bolumMetni.split("\n").slice(0, 8).map((x) => "    " + x).join("\n"));
		kontrol(bolumMetni.includes('$> bak("kuzgun", "ada")') && bolumMetni.includes("$> hikaye.tanisti = true") && bolumMetni.includes("# @olay: tanisti = Tanıştı"), "komut ve olay kutucuklarla yazıldı (bak, Tanıştı → hikaye.tanisti)");
		// Oyun kutusu: portreyle
		await js(`Masa.panel._kip = "oyun"; document.querySelector(".duzen-ust .oynat").click()`); await bekle(500);
		kontrol(await js(`!!document.querySelector(".oynat-alani .oyun-kutu") && !!document.querySelector(".oynat-alani .oyun-portre img")`), "Dene oyun kutusunda, portre klasöründen resimle");
		await js(`document.querySelector(".oynat-alani").scrollIntoView({ block: "end" })`);
		await foto("4b_oyun_kutusu.png", "#sag");
		await js(`document.querySelector(".oynat-alani .oyun-kutu").click()`); await bekle(300);
		kontrol(await js(`document.querySelectorAll(".oynat-alani .oyun-secenekler div").length === 2`), "son cümleden sonra iki seçenek çıktı");
		// Uyarılar: bilinmeyen karakter → "Anlatıcı yap"
		await yaz(".satir-duzen.t-konusma input.kim", "Saat", "change"); await bekle(400);
		await js(`(() => { const d = document.querySelector(".uyarilar"); d.open = true; })()`); await bekle(200);
		kontrol(await js(`[...document.querySelectorAll(".uyarilar .uyari")].some(u => u.textContent.includes("Saat"))`), "uyarı listesinde bilinmeyen karakter uyarısı var");
		await js(`document.querySelector(".uyarilar").scrollIntoView({ block: "end" })`);
		await foto("4c_uyarilar.png", "#sag");
		await js(`[...document.querySelectorAll(".uyarilar .uyari button")].find(b => b.textContent.includes("Anlatıcı")).click()`); await bekle(400);
		kontrol((await js(`Masa.D.belge.diyaloglar[Masa.D.bolum].metin`)).includes("Saat\\: Aa!"), "Anlatıcı yap: iki nokta \\: ile yazıldı");
		// "Saat" denemesini geri al (iki adım: anlatıcıya çevirme, karakter değişikliği)
		await js(`document.querySelector(".tuval-araclari button[title='Geri al']").click()`); await bekle(300);
		await js(`document.querySelector(".tuval-araclari button[title='Geri al']").click()`); await bekle(300);
		kontrol((await js(`Masa.D.belge.diyaloglar[Masa.D.bolum].metin`)).includes("Kuzgun: Aa!"), "geri al ile eski hâline döndü");

		// 5) Kaydetme ve yedekler
		await js(`Masa.kaydet(true)`); await bekle(300);
		const durum = await js(`document.querySelector("#kayit-durumu").textContent`);
		kontrol(/3 yerde/.test(durum), "kayıt durumu: " + durum);
		for (const k of [path.join(VERI, "Belgeler"), Y1, Y2]) kontrol(fs.existsSync(path.join(k, "İlk hikâyem" + UZANTI)), "belge burada da var: " + k.replace(GECICI, "…"));
		const kayitli = JSON.parse(fs.readFileSync(path.join(Y2, "İlk hikâyem" + UZANTI), "utf8"));
		const dMetin = Object.values(kayitli.diyaloglar)[0].metin;
		fs.writeFileSync(path.join(CIKTI, "diyalog.dialogue"), dMetin);
		kontrol(/~ baslangic/.test(dMetin) && /- Sen kimsin\? => /.test(dMetin), "yedek dosyası düz ve okunaklı; diyalog Dialogue Manager söz diziminde");

		// 6) Word ve PDF
		await tikla("#btn-word"); await bekle(1500);
		const docx = path.join(DIS, "İlk hikâyem.docx");
		kontrol(fs.existsSync(docx) && fs.statSync(docx).size > 3000, "Word dosyası oluştu");
		fs.copyFileSync(docx, path.join(CIKTI, "ornek.docx"));
		await tikla("#btn-pdf"); await bekle(2500);
		const pdf = path.join(DIS, "İlk hikâyem.pdf");
		kontrol(fs.existsSync(pdf) && fs.readFileSync(pdf).subarray(0, 4).toString() === "%PDF", "PDF dosyası oluştu");
		if (fs.existsSync(pdf)) fs.copyFileSync(pdf, path.join(CIKTI, "ornek.pdf"));

		// 7) Word'den aktarım (az önce çıkan .docx'i geri al)
		fs.copyFileSync(docx, path.join(DIS, "ice-aktar.docx"));
		await tikla("#btn-word-ac"); await bekle(1500);
		const aktarilan = await js(`[Masa.D.ad, document.querySelector("#kagit h1") && document.querySelector("#kagit h1").textContent, document.querySelector("#kagit").textContent.includes("Sabah sisi")]`);
		kontrol(aktarilan[1] === "Kule Kapısı" && aktarilan[2], `Word'den aktarıldı: “${aktarilan[0]}” (başlık ve metin geldi)`);
		await foto("5_wordden_aktarim.png");

		// 7b) Kaydet…: istenen yere bir dosya bırak; sonraki kayıtlar oraya da gider
		await js(`Masa.ac("İlk hikâyem")`); await bekle(500);
		await tikla("#btn-farkli"); await bekle(800);
		const disDosya = path.join(DIS, "İlk hikâyem" + UZANTI);
		kontrol(fs.existsSync(disDosya), "Kaydet… ile seçilen yere belge dosyası bırakıldı");
		await js(`(() => { const k = document.querySelector("#kagit"); k.append(Object.assign(document.createElement("p"), { textContent: "Son paragraf eklendi." })); k.dispatchEvent(new Event("input")); })()`);
		await js(`Masa.kaydet(true)`); await bekle(500);
		kontrol(fs.readFileSync(disDosya, "utf8").includes("Son paragraf eklendi."), "sonraki kayıtta o dosya da güncellendi");
		kontrol(/4 yerde/.test(await js(`document.querySelector("#kayit-durumu").textContent`)), "kayıt durumu artık 4 yer gösteriyor");
		// Aç…: dışarıdaki bir belge dosyası
		fs.copyFileSync(disDosya, path.join(DIS, "disaridan" + UZANTI));
		await tikla("#btn-ac"); await bekle(800);
		kontrol((await js(`Masa.D.ad`)) !== "İlk hikâyem" && (await js(`document.querySelector("#kagit").textContent.includes("Son paragraf eklendi.")`)), "Aç… ile dışarıdaki belge dosyası açıldı: " + (await js(`Masa.D.ad`)));

		// 8) Dosya bağlantısı (iki yönlü)
		await js(`Masa.ac("İlk hikâyem")`); await bekle(500);
		await js(`Masa.panelAc(true)`); await bekle(200);
		await tikla("#btn-bagla"); await tikla("#btn-bagla-dosya"); await bekle(800);
		const gd = path.join(DIS, "bagli.dialogue");
		kontrol(fs.existsSync(gd) && fs.readFileSync(gd, "utf8") === dMetin, "bağlanınca .dialogue dosyası yazıldı");
		fs.writeFileSync(gd, fs.readFileSync(gd, "utf8").replace("Bu ormanda yaşarım.", "Bu ormanın bekçisiyim."));
		await bekle(3500);
		const geldi = await js(`document.querySelector("#kagit").textContent.includes("Bu ormanın bekçisiyim.")`);
		kontrol(geldi, "dışarıda değişen dosya uygulamaya geri geldi");

		// 8b) Kısayollar: fare hareketleri ve klavye, Ayarlar'dan değiştirme
		const fareD = (tip, x, y, dugme = "left", degistirici = 0, sayi = 1) => gonder("Input.dispatchMouseEvent", { type: tip, x, y, button: dugme, buttons: tip === "mouseReleased" ? 0 : (dugme === "right" ? 2 : dugme === "middle" ? 4 : 1), clickCount: sayi, modifiers: degistirici });
		const ALT = 1, CTRL = 2;
		const tikla2 = async (x, y, dugme, degistirici) => { await fareD("mousePressed", x, y, dugme, degistirici); await fareD("mouseReleased", x, y, dugme, degistirici); await bekle(250); };
		const surukle2 = async (x, y, x2, y2, dugme, degistirici = 0) => { await fareD("mousePressed", x, y, dugme, degistirici); for (let k = 1; k <= 10; k++) await fareD("mouseMoved", x + ((x2 - x) * k) / 10, y + ((y2 - y) * k) / 10, dugme, degistirici); await fareD("mouseReleased", x2, y2, dugme, degistirici); await bekle(300); };
		const dugumSayisi = () => js(`Masa.panel.graf.dugumler.length`);
		const tuvalKutusu = () => js(`(() => { const r = document.querySelector("#panel .tuval").getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; })()`);
		await js(`Masa.ac("İlk hikâyem")`); await bekle(400);
		await js(`Masa.panelAc(true); Masa.diyalogEkle()`); await bekle(500);
		await js(`Masa.panel.sigdir()`); await bekle(200);
		let [bx, by] = await merkez('.dugum[data-ad="baslangic"] .d-govde');
		let tk = await tuvalKutusu();
		await surukle2(bx, by, bx, Math.min(by + 170, tk[3] - 60), "right");
		kontrol((await dugumSayisi()) === 2 && (await js(`Masa.panel.graf.adlar.get("baslangic").portlar[0].hedef`)) !== "END", "sağ tık + sürükle (boşluğa): bağlı yeni düğüm açıldı");
		await js(`Masa.panel.sigdir()`); await bekle(200);
		tk = await tuvalKutusu();
		await fareD("mousePressed", tk[2] - 60, tk[1] + 70, "left", 0, 1); await fareD("mouseReleased", tk[2] - 60, tk[1] + 70, "left", 0, 1);
		await fareD("mousePressed", tk[2] - 60, tk[1] + 70, "left", 0, 2); await fareD("mouseReleased", tk[2] - 60, tk[1] + 70, "left", 0, 2); await bekle(400);
		kontrol((await dugumSayisi()) === 3, "boşluğa çift tık: yeni düğüm");
		const [kIki, kUc] = await js(`Masa.panel.graf.dugumler.slice(1).map(n => n.ad)`);
		await js(`Masa.panel.sigdir()`); await bekle(200);
		const [ix, iy] = await merkez(`.dugum[data-ad="${kIki}"] .d-govde`), [ux, uy] = await merkez(`.dugum[data-ad="${kUc}"] .d-govde`);
		await surukle2(ix, iy, ux, uy, "right");
		kontrol((await js(`Masa.panel.graf.adlar.get(${JSON.stringify(kIki)}).portlar[0].hedef`)) === kUc, "sağ tık + sürükle (bir düğüme): bağlandı");
		[bx, by] = await merkez('.dugum[data-ad="baslangic"] .d-govde');
		await tikla2(bx, by, "left", CTRL);
		kontrol((await dugumSayisi()) === 4 && (await js(`!!Masa.panel.graf.adlar.get("baslangic_kopya")`)), "Ctrl + sol tık: düğüm çoğaltıldı");
		await js(`Masa.panel.sigdir()`); await bekle(200);
		const [cx2, cy2] = await merkez(`.dugum[data-ad="${kIki}"] .d-govde`);
		await tikla2(cx2, cy2, "right", CTRL);
		kontrol((await js(`Masa.panel.oynat && Masa.panel.oynat.simdiki`)) === kIki, "Ctrl + sağ tık: o düğümden dene açıldı");
		const tus = async (key, code, kod, degistirici = 0) => { await gonder("Input.dispatchKeyEvent", { type: "keyDown", key, code, windowsVirtualKeyCode: kod, modifiers: degistirici }); await gonder("Input.dispatchKeyEvent", { type: "keyUp", key, code, windowsVirtualKeyCode: kod, modifiers: degistirici }); await bekle(300); };
		await js(`document.activeElement && document.activeElement.blur(); Masa.panel.oynat = null; Masa.panel.sec("baslangic_kopya")`);
		await tus("Delete", "Delete", 46);
		kontrol((await dugumSayisi()) === 3, "Delete: seçili düğüm silindi");
		await js(`document.activeElement && document.activeElement.blur(); Masa.panel.oynat = null; Masa.panel.sec("baslangic")`);
		await tus("F5", "F5", 116);
		kontrol((await js(`Masa.panel.oynat && Masa.panel.oynat.simdiki`)) === "baslangic", "F5: seçili düğümden dene");
		// Ayarlar > Kısayollar
		await tikla("#btn-ayarlar"); await bekle(300);
		await tikla('#kisayol-tablosu button.atama[data-id="kaydet"]');
		await tus("k", "KeyK", 75, CTRL);
		kontrol((await js(`Kisayollar.al("kaydet")`)) === "Ctrl+K", "klavye ataması değiştirildi: Kaydet = Ctrl+K");
		await tikla('#kisayol-tablosu button.atama[data-id="kaydet"]');
		await tus("d", "KeyD", 68, CTRL);
		kontrol((await js(`[Kisayollar.al("kaydet"), Kisayollar.al("panel")]`)).join("|") === "Ctrl+D|", "aynı tuş başka eylemdeyse oradan kaldırıldı (Dallar paneli)");
		await js(`document.querySelector('#kisayol-tablosu button.atama[data-id="dugum-cogalt"]').scrollIntoView({ block: "center" })`); await bekle(200);
		const [ax, ay] = await merkez('#kisayol-tablosu button.atama[data-id="dugum-cogalt"]');
		await tikla2(ax, ay, "left", 0);
		await tikla2(ax, ay, "left", ALT); await bekle(500);
		kontrol((await js(`Kisayollar.al("dugum-cogalt")`)) === "Alt+Sol", "fare ataması değiştirildi: Düğümü çoğalt = Alt + sol tık");
		await js(`document.querySelector('#kisayol-tablosu').scrollIntoView({ block: "center" })`);
		await foto("8b_kisayollar.png", "#ayarlar");
		await tikla("#btn-kisayol-varsayilan"); await bekle(200);
		kontrol((await js(`[Kisayollar.al("kaydet"), Kisayollar.al("panel"), Kisayollar.al("dugum-cogalt")]`)).join("|") === "Ctrl+S|Ctrl+D|Ctrl+Sol", "hepsi varsayılana döndü");
		await js(`document.querySelector("#ayarlar").close()`);

		// 9) İngilizce: dili Ayarlar'dan değiştir, ekranları dolaş, Türkçe kalan arayüz yazısı var mı?
		// Panel kapalıyken Delete hiçbir düğümü silmemeli
		await js(`Masa.panelAc(true)`); await bekle(200);
		const onceSayi = await js(`Masa.panel.graf.dugumler.length`);
		await js(`Masa.panel.sec(Masa.panel.graf.dugumler[0].ad); Masa.panelAc(false); document.activeElement && document.activeElement.blur()`); await bekle(200);
		await gonder("Input.dispatchKeyEvent", { type: "keyDown", key: "Delete", code: "Delete", windowsVirtualKeyCode: 46 }); await gonder("Input.dispatchKeyEvent", { type: "keyUp", key: "Delete", code: "Delete", windowsVirtualKeyCode: 46 }); await bekle(400);
		kontrol((await js(`document.querySelector("#sag").hidden`)) && (await js(`Masa.panel.graf.dugumler.length`)) === onceSayi, "panel kapalıyken Delete düğüm silmedi, panel de açılmadı");
		// Bağlantı: dosya bizden habersiz değişirse "çakışma", silinirse "silindi" döner (sessizce üzerine yazılmaz)
		const bagli = path.join(DIS, "cakisma.dialogue");
		fs.writeFileSync(bagli, "~ a\nAda: ilk\n=> END\n");
		await js(`masa.baglantiIzle([${JSON.stringify(bagli)}])`); await bekle(300);
		await js(`masa.baglantiYaz(${JSON.stringify(bagli)}, "~ a\\nAda: ikinci\\n=> END\\n", false)`);
		fs.writeFileSync(bagli, "~ a\nAda: dışarıdan\n=> END\n");
		const c1 = await js(`masa.baglantiYaz(${JSON.stringify(bagli)}, "~ a\\nAda: üçüncü\\n=> END\\n", false)`);
		kontrol(c1 && c1.cakisma && fs.readFileSync(bagli, "utf8").includes("dışarıdan"), "bağlı dosya dışarıda değişmişse üzerine yazılmadı, çakışma bildirildi");
		await js(`masa.baglantiYaz(${JSON.stringify(bagli)}, "~ a\\nAda: dördüncü\\n=> END\\n", true)`);
		fs.rmSync(bagli);
		const c2 = await js(`masa.baglantiYaz(${JSON.stringify(bagli)}, "~ a\\nAda: beşinci\\n=> END\\n", false)`);
		kontrol(c2 && c2.silindi && !fs.existsSync(bagli), "bağlı dosya silinmişse sessizce yeniden yaratılmadı, sorulacak");
		await js(`masa.baglantiIzle([])`);

		const sayfaHatalariTr = await js(`window.__hatalar`);
		await js(`Masa.ac("İlk hikâyem")`); await bekle(400);
		await tikla("#btn-ayarlar"); await bekle(300);
		await yaz("#ayar-dil", "en", "change");
		await bekle(2500);
		await js(ACILIS); for (let i = 0; i < 40 && !(await js("!!(window.Masa && window.Masa.D.ad)").catch(() => false)); i++) await bekle(200);
		await js(`window.__hatalar = []; addEventListener("error", e => __hatalar.push(e.message + " @ " + (e.error && e.error.stack || "").split(String.fromCharCode(10)).slice(1, 3).join(" | "))); window.confirm = () => true; true`);
		kontrol((await js(`document.documentElement.lang`)) === "en", "dil İngilizce oldu (sayfa yeniden yüklendi)");
		await js(`Masa.ac("İlk hikâyem")`); await bekle(500);
		await js(`Masa.panelAc(true)`); await bekle(300);
		await js(`Masa.bolumAc(Object.keys(Masa.D.belge.diyaloglar)[0]); Masa.panel.sec("baslangic")`); await bekle(400);
		await js(`document.querySelector(".duzen-ust .oynat").click()`); await bekle(400);
		await js(`(() => { const d = document.querySelector(".uyarilar"); if (d) d.open = true; })()`); await bekle(200);
		const KULLANICI = "#kagit, #belge-adi, .belge-oge .ad, #bolum-sec, #anahat a.h1, #anahat a.h2, #anahat a.h3, .d-satir, .p-yazi, .dugum .ad, .dugum-adi, .balon, .secim-yapildi, .secimler, .oyun-kutu, .oyun-isim, .oyun-secenekler, .yer-tutucu, datalist, #boyut, .komut-sec, .uyarilar .uyari b, option, #kayit-durumu, #ayar-yerler code, #kurulum code, #da-komutlar, .sekme-ad, .tarif-ozet, .tarif-belge, .tarif-yer, .karakter-secenegi, .deg-ad, .acilis-ad, .acilis-onizleme, .acilis-zaman, .olay-girdi, .giris-girdi, .rozet-giris span, .sohbet-giris, .giris-devam button, .giris-sec";
		const turkceKalanlar = async () => js(`(() => {
			const kalan = new Set();
			const tr = /[çğıöşüÇĞİÖŞÜ]|\\b(ve|bir|ile|için|yok|var|olarak)\\b/;
			const gez = (e) => {
				if (e.matches && e.matches(${JSON.stringify(KULLANICI)})) return;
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
		await foto("10_ingilizce.png");
		await tikla("#btn-diyalog-ayar"); await bekle(300);
		kalanlar = kalanlar.concat(await turkceKalanlar());
		await foto("11_ingilizce_ayarlar.png");
		await js(`document.querySelector("#diyalog-ayar").close()`);
		kalanlar = [...new Set(kalanlar)];
		kontrol(kalanlar.length === 0, "İngilizce ekranlarda Türkçe kalan arayüz yazısı yok" + (kalanlar.length ? ":\n    " + kalanlar.join("\n    ") : ""));
		// Türkçeye geri dön (bir sonraki testin dili)
		await tikla("#btn-ayarlar"); await bekle(200);
		await yaz("#ayar-dil", "tr", "change"); await bekle(2000);

		const sayfaHatalari = sayfaHatalariTr.concat(await js(`window.__hatalar || []`).catch(() => []));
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
