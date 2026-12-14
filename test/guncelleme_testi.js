// Otomatik güncelleme testi: paketlenmiş uygulamayı (dist/win-unpacked) açar, yerel bir sunucu
// önce "aynı sürüm" sonra "daha yeni sürüm" yayımlar; uygulamanın bunu bulup indirdiğini ve
// Güncelle düğmesini gösterdiğini denetler. Kurulum yapılmaz (testte kapanırken kurma kapalı,
// uygulama da kurulmadan sonlandırılır).
// Önce: npm run paketle      Sonra: node test/guncelleme_testi.js
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const http = require("node:http");
const { spawn } = require("node:child_process");
const K = require("../ortak/kimlik.js");
const surum = require("../package.json").version;

const DIST = path.join(__dirname, "..", "dist");
const EXE = path.join(DIST, "win-unpacked", K.kimlik + ".exe");
const GECICI = fs.mkdtempSync(path.join(os.tmpdir(), K.kimlik + "-guncelleme-"));
const latest = fs.readFileSync(path.join(DIST, "latest.yml"), "utf8");
let yayimlanan = latest; // önce aynı sürüm

async function main() {
	if (!fs.existsSync(EXE)) throw new Error("Önce npm run paketle");
	const sunucu = http.createServer((req, res) => {
		const ad = decodeURIComponent(req.url.split("?")[0].replace(/^\//, ""));
		if (ad === "latest.yml") { res.writeHead(200, { "content-type": "text/yaml" }); return res.end(yayimlanan); }
		const yol = path.join(DIST, ad);
		if (!fs.existsSync(yol)) { res.writeHead(404); return res.end(); }
		res.writeHead(200, { "content-length": fs.statSync(yol).size });
		fs.createReadStream(yol).pipe(res);
	});
	await new Promise((r) => sunucu.listen(0, "127.0.0.1", r));
	const port = 9700 + Math.floor(Math.random() * 200);
	const uyg = spawn(EXE, [`--remote-debugging-port=${port}`], {
		env: Object.assign({}, process.env, {
			WORDBOUGH_VERI: path.join(GECICI, "veri"), WORDBOUGH_YEDEKLER: [path.join(GECICI, "y1"), path.join(GECICI, "y2")].join(path.delimiter),
			WORDBOUGH_DIL: "tr", WORDBOUGH_GUNCELLEME_URL: `http://127.0.0.1:${sunucu.address().port}/`,
		}), stdio: "ignore",
	});
	let hata = 0;
	const kontrol = (k, m) => { console.log((k ? "✔ " : "✖ ") + m); if (!k) hata++; };
	try {
		let h;
		for (let i = 0; i < 100 && !h; i++) { try { h = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((x) => x.type === "page"); } catch (_) { /* açılıyor */ } if (!h) await new Promise((r) => setTimeout(r, 200)); }
		const ws = new WebSocket(h.webSocketDebuggerUrl);
		await new Promise((r) => (ws.onopen = r));
		let n = 0; const bek = new Map();
		ws.onmessage = (m) => { const v = JSON.parse(m.data); if (v.id && bek.has(v.id)) { bek.get(v.id)(v); bek.delete(v.id); } };
		const js = (e) => new Promise((ok) => { const id = ++n; bek.set(id, (v) => ok(v.result && v.result.result && v.result.result.value)); ws.send(JSON.stringify({ id, method: "Runtime.evaluate", params: { expression: e, awaitPromise: true, returnByValue: true } })); });
		const bekleDurum = async (d, sure) => { for (let i = 0; i < sure * 5; i++) { const b = await js("window.Masa && Masa.guncellemeBilgisi() && Masa.guncellemeBilgisi().durum"); if (b === d) return true; await new Promise((r) => setTimeout(r, 200)); } return false; };

		kontrol(await bekleDurum("guncel", 30), `açılışta kendiliğinden denetledi: ${surum} en yeni sürüm`);
		yayimlanan = latest.replace(/^version: .*$/m, "version: 0.9.9-beta.9");
		await js(`document.querySelector("#btn-guncelleme-denetle").click()`);
		kontrol(await bekleDurum("hazir", 90), "'Şimdi denetle' yeni sürümü buldu ve arka planda indirdi");
		const dugme = await js(`[!document.querySelector("#btn-guncelle").hidden, document.querySelector("#btn-guncelle").textContent]`);
		kontrol(dugme && dugme[0] && dugme[1].includes("0.9.9-beta.9"), "üst çubukta Güncelle düğmesi çıktı: " + (dugme && dugme[1]));
		ws.close();
	} finally {
		uyg.kill(); // kurulum yapılmadan sonlandır
		sunucu.close();
		setTimeout(() => {
			for (const d of [GECICI, path.join(process.env.LOCALAPPDATA || "", K.kimlik + "-updater")]) { try { fs.rmSync(d, { recursive: true, force: true }); } catch (_) { /* kilitli */ } }
		}, 1500);
	}
	console.log(hata ? `\n${hata} kontrol başarısız` : "\nHepsi geçti ✓");
	process.exitCode = hata ? 1 : 0;
}
main().catch((e) => { console.error(e); process.exitCode = 1; });
