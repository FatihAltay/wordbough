// README için ekran görüntüleri: uygulamayı İngilizce ve örnek bir belgeyle açar, docs/ içine kaydeder.
// Çalıştırmak:  node test/ekran_goruntusu.js
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawn } = require("node:child_process");
const KIMLIK = require("../ortak/kimlik.js");

const KOK = path.join(__dirname, "..");
const ACILIS = `(async () => { const b = (ms) => new Promise((r) => setTimeout(r, ms)); for (let i = 0; i < 30 && !document.querySelector("#acilis"); i++) { if (window.Masa && Masa.D.ad && i > 8) break; await b(100); } const a = document.querySelector("#acilis"); if (!a) return "yok"; if (Masa.D.ad) { Masa.acilis.kapat(); return "kapandi"; } a.querySelector(".acilis-yeni.ornek").click(); for (let i = 0; i < 50 && !Masa.D.ad; i++) await b(100); return "ornek"; })()`;
const DOCS = path.join(KOK, "docs");
const GECICI = fs.mkdtempSync(path.join(os.tmpdir(), KIMLIK.kimlik + "-ekran-"));
const VERI = path.join(GECICI, "veri"), Y1 = path.join(GECICI, "y1"), Y2 = path.join(GECICI, "y2");

const DIYALOG = `~ start
Raven: [#surprised] Oh! I didn't know anyone else was in this tower.
- I didn't see you either. => surprised
- Who are you? => who

~ surprised
Raven: Then we were both surprised!
=> together

~ who
Raven: I'm the Raven. I have lived here for a hundred years.
- I'm Ada. => name
- (Stay silent) => silent

~ name
$> hikaye.knows_name = true
Raven: [#happy] Ada... What a lovely name.
=> together

~ silent
Raven: Shy, are you? That's all right.
=> together

~ together
Together they climbed the stairs toward the top of the tower.
=> END
`;

const BELGE = {
	bicim: KIMLIK.kimlik, surum: 1, baslik: "The Tower Gate", degisme: new Date().toISOString(),
	icerik: '<h1>The Tower Gate</h1><p>The morning fog had not lifted yet. <b>Ada</b> shook out her cloak and sat down in the shadow of the old tower. On the other side, something moved among the ivy.</p>'
		+ '<h2>Chapter one: The meeting</h2><p>The ivy parted, and a black raven landed on the stone beside her.</p>'
		+ '<figure class="dal-blok" data-id="d1" contenteditable="false"></figure><p>When they reached the top, the whole valley was waiting below.</p>',
	diyaloglar: { d1: { ad: "Meeting the Raven", metin: DIYALOG, konum: {}, disDosya: null } },
	karakterler: [],
	diyalogAyari: { karakterler: ["Ada", "Raven"], ifadeler: ["normal", "happy", "sad", "surprised"], degisken_oneki: "hikaye", portre_klasoru: null },
};

fs.mkdirSync(path.join(VERI, "Belgeler"), { recursive: true });
fs.mkdirSync(DOCS, { recursive: true });
fs.writeFileSync(path.join(VERI, "ayar.json"), JSON.stringify({ kurulumTamam: true, yedekler: [Y1, Y2], dil: "en" }));
fs.writeFileSync(path.join(VERI, "Belgeler", "The Tower Gate" + KIMLIK.belgeUzantisi), JSON.stringify(BELGE, null, "\t"));

async function main() {
	const port = 9600 + Math.floor(Math.random() * 300);
	const uyg = spawn(require("electron"), [KOK, `--remote-debugging-port=${port}`], { env: Object.assign({ WORDBOUGH_GIZLI: "1" }, process.env, { WORDBOUGH_VERI: VERI }), stdio: "ignore" });
	try {
		let h;
		for (let i = 0; i < 100 && !h; i++) { try { h = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((x) => x.type === "page"); } catch (_) { /* açılıyor */ } if (!h) await new Promise((r) => setTimeout(r, 200)); }
		const ws = new WebSocket(h.webSocketDebuggerUrl);
		await new Promise((r) => (ws.onopen = r));
		let n = 0; const bek = new Map();
		ws.onmessage = (m) => { const v = JSON.parse(m.data); if (v.id && bek.has(v.id)) { bek.get(v.id)(v); bek.delete(v.id); } };
		const g = (method, params = {}) => new Promise((ok) => { const id = ++n; bek.set(id, (v) => ok(v.result)); ws.send(JSON.stringify({ id, method, params })); });
		const js = async (e) => (await g("Runtime.evaluate", { expression: e, awaitPromise: true, returnByValue: true })).result.value;
		const bekle = (ms) => new Promise((r) => setTimeout(r, ms));
		await g("Emulation.setDeviceMetricsOverride", { width: 1600, height: 940, deviceScaleFactor: 1, mobile: false });
		await js(ACILIS); for (let i = 0; i < 50 && !(await js("!!(window.Masa && window.Masa.D.ad)")); i++) await bekle(200);
		const foto = async (ad, secici) => {
			await bekle(500);
			const p = { format: "png" };
			if (secici) p.clip = Object.assign({ scale: 1 }, await js(`(() => { const r = document.querySelector(${JSON.stringify(secici)}).getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; })()`));
			fs.writeFileSync(path.join(DOCS, ad), Buffer.from((await g("Page.captureScreenshot", p)).data, "base64"));
			console.log("docs/" + ad);
		};
		await js(`Masa.panelAc(true)`); await bekle(400);
		await js(`Masa.bolumAc("d1", false); Masa.panel.konum = {}; Masa.panel.ciz(); Masa.panel.sigdir(); Masa.panel.sec("who")`); await bekle(400);
		await js(`document.querySelector("#kagit figure.dal-blok").scrollIntoView({ block: "center" })`);
		await foto("ekran-ana.png");
		await js(`Masa.panel.sec("start"); Masa.panel._kip = "oyun"; document.querySelector(".duzen-ust .oynat").click()`); await bekle(300);
		await js(`document.querySelector(".oynat-alani .oyun-kutu").click()`); await bekle(300);
		await js(`document.querySelector(".oynat-alani").scrollIntoView({ block: "end" })`);
		await foto("ekran-oyun.png", "#sag");
		await js(`Masa.panelAc(false)`); await bekle(300);
		await js(`document.querySelector("#kagit figure.dal-blok").scrollIntoView({ block: "center" })`);
		await foto("ekran-kagit.png", "#kagit");
		await js(`document.documentElement.dataset.tema = "aydinlik"; Masa.panelAc(true)`); await bekle(300);
		await js(`Masa.panel.sigdir(); document.querySelector("#kagit figure.dal-blok").scrollIntoView({ block: "center" })`);
		await foto("ekran-aydinlik.png");
		ws.close();
	} finally {
		uyg.kill();
		setTimeout(() => { try { fs.rmSync(GECICI, { recursive: true, force: true }); } catch (_) { /* kilitli */ } }, 800);
	}
}
main().catch((e) => { console.error(e); process.exitCode = 1; });
