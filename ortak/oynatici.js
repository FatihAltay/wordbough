/*
 * Oynatıcı: diyalogları (ve istenirse kâğıttaki yazıyı) oyundaki gibi sırayla yürütür.
 * "Baştan oku", yol testi ve tek dosyalık oynanabilir hikâye bunu kullanır. Ekrana bir şey çizmez.
 *
 *   const m = Oynatici.kur({ bolumler, ayar, akis });
 *   m.sonraki()  → { tur: "konusma"|"anlatici"|"sahneleme"|"komut"|"yazi"|"secenek"|"kapali"|"bulunamadi"|"dongu"|"bitti", … }
 *   m.sec(i)     → seçenek seçilir, sonraki() ile devam edilir
 *   m.sakla() / m.don(x)  → geri alma
 *
 * akis: kâğıttaki sıra: [{ tur: "yazi", alt, metin } | { tur: "diyalog", id }]. Verilmezse basla(id, dugum) kullanılır.
 */
(function (kok, kur) {
	if (typeof module === "object" && module.exports) module.exports = kur(require("./cekirdek.js"));
	else kok.Oynatici = kur(kok.DiyalogCekirdek);
})(typeof self !== "undefined" ? self : this, function (C) {
	"use strict";
	const SAHNELEME = /^(sahne|geçiş|cutscene|kamera|hareket|efekt|ses|bekle|eylem):\s*(.*)$/i;
	const KOSUL = /\[if\s+(.*?)\s*\/?\]/;

	function hazirla(bol, ayar) {
		const b = C.belgeOku(bol.metin || "", ayar);
		// Yazarın notu ağacı bölmesin: altındaki satır kadar içeride sayılır
		const L = b.satirlar.map((x) => Object.assign({}, x));
		for (let i = L.length - 1, sonraki = 0; i >= 0; i--) {
			if (L[i].tur === "bos") continue;
			if (L[i].tur === "yorum") L[i].girinti = Math.max(L[i].girinti || 0, sonraki);
			else sonraki = L[i].tur === "baslik" ? 0 : L[i].girinti;
		}
		const kok = C.agacKur(Object.assign({}, b, { satirlar: L }), true).cocuklar;
		const yer = new Map();
		kok.forEach((x, i) => { if (x.s.tur === "baslik" && !yer.has(x.s.ad)) yer.set(x.s.ad, i); });
		return { id: bol.id, ad: bol.ad, sade: C.tanimlayici(bol.ad || "diyalog"), b, kok, yer };
	}

	/** Bütün hikâye değişkenleri, atandıkları türün boş değeriyle. */
	function ilkDegerler(programlar, ayar) {
		const d = {};
		for (const p of programlar) for (const s of p.b.satirlar) if (s.tur === "degisken" && s.ad && !(s.ad in d)) {
			const v = String(s.deger || "").trim();
			d[s.ad] = s.islem || /^-?\d/.test(v) ? 0 : /^["']/.test(v) ? "" : false;
		}
		for (const p of programlar) for (const s of p.b.satirlar)
			for (const ad of C.degiskenleriBul([s.kosul, s.metin, s.deger].filter(Boolean).join(" "), ayar)) if (!(ad in d)) d[ad] = false;
		return d;
	}

	function kur({ bolumler, ayar, akis, rastgele, deg, islevDegeri, gorulunce }) {
		ayar = ayar || C.VARSAYILAN_AYAR;
		rastgele = rastgele || Math.random;
		const P = bolumler.map((b) => hazirla(b, ayar));
		const onek = (ayar.degisken_oneki || "hikaye") + ".";
		const program = (id) => P.find((p) => p.id === id);
		let S;
		const sifirla = () => { S = { deg: Object.assign(ilkDegerler(P, ayar), deg || {}), islev: {}, yigin: [], cagri: [], p: null, akis: 0, bekleyen: null, gidilen: new Set(), secim: null, bitti: false }; };
		sifirla();

		// Yalnız başka bir diyalogdan gelinen kutular: oraya gidilmediyse sırası gelince atlanır
		const devamlar = new Set();
		for (const p of P) for (const s of p.b.satirlar) for (const h of s.tur === "git" ? [s.hedef] : s.tur === "secenek" ? C.satirIciAtlamalar(s.metin) : []) {
			const c = h.includes("/") && capraz(h);
			if (c && c.p !== p) devamlar.add(c.p.id);
		}
		function capraz(h) {
			const i = h.indexOf("/"), ad = C.tanimlayici(h.slice(0, i)), p = P.find((x) => x.sade === ad);
			return p && p.yer.has(h.slice(i + 1)) ? { p, dugum: h.slice(i + 1) } : null;
		}

		function hesapla(ifade) {
			return C.ifadeHesapla(ifade, (ad) => {
				if (!ad.startsWith(onek)) throw new Error("bilinmiyor");
				const k = ad.slice(onek.length);
				return k in S.deg ? S.deg[k] : false;
			}, (_ad, _arg, ham) => {
				if (!(ham in S.islev)) S.islev[ham] = islevDegeri ? islevDegeri(ham) : false;
				return S.islev[ham];
			});
		}
		const tutar = (kosul) => { try { return !!hesapla(kosul); } catch (_) { return false; } };
		const yazi = (m) => C.gorunenYazi(String(m || "").replace(/\{\{(.*?)\}\}/g, (_x, e) => { try { return String(hesapla(e)); } catch (_) { return "…"; } })).replace(/\\:/g, ":");

		function ata(s) {
			let v;
			try { v = hesapla(s.deger); } catch (_) { return; }
			if (s.islem) {
				const e = S.deg[s.ad], eski = typeof e === "number" || (typeof e === "string" && s.islem === "+=") ? e : 0;
				if (s.islem === "/=" && !v) return;
				v = s.islem === "+=" ? eski + v : s.islem === "-=" ? eski - v : s.islem === "*=" ? eski * v : eski / v;
			}
			S.deg[s.ad] = v;
		}

		const gir = (p, dugum) => {
			S.p = p;
			S.gidilen.add(p.id);
			const g = C.girisler(p.b)[0];
			const k = dugum !== undefined && dugum !== null ? p.yer.get(dugum) : g && !p.kok.some((x) => x.s.tur !== "baslik" && x.s.tur !== "yorum" && x.s.tur !== "ham" && x.i < g.satir) ? p.yer.get(g.ad) : 0;
			S.yigin = [{ liste: p.kok, k: k || 0, p }];
		};
		const diyalogBitti = () => { S.yigin = []; S.cagri = []; S.p = null; if (!akis) S.bitti = true; };

		/** => hedef. Dönüş: gösterilecek bir şey varsa o. */
		function git(h, satir) {
			if (h === "END!" ) return diyalogBitti();
			if (h === "END") {
				const c = S.cagri.pop();
				if (!c) return diyalogBitti();
				S.yigin = c.yigin; S.p = c.p;
				return null;
			}
			if (!h.includes("/") && S.p.yer.has(h)) { S.yigin = [{ liste: S.p.kok, k: S.p.yer.get(h), p: S.p }]; return null; }
			const c = h.includes("/") && capraz(h);
			if (!c) { const r = { tur: "bulunamadi", metin: h, id: S.p.id, satir }; diyalogBitti(); return r; }
			if (akis && c.p !== S.p && !S.cagri.length) {
				const simdi = S.akis - 1, hedef = akis.findIndex((x) => x.tur === "diyalog" && x.id === c.p.id);
				if (hedef > simdi) {
					// Hemen sonraki kutuya geçiliyorsa aradaki yazı da okunur
					if (!akis.slice(simdi + 1, hedef).some((x) => x.tur === "diyalog")) { S.bekleyen = { id: c.p.id, dugum: c.dugum }; S.yigin = []; S.p = null; return null; }
					S.akis = hedef + 1;
				}
			}
			gir(c.p, c.dugum);
			return null;
		}

		function sonraki() {
			if (S.secim) return S.secim;
			for (let adim = 0; adim < 5000; adim++) {
				if (S.bitti) return { tur: "bitti" };
				if (!S.yigin.length) {
					if (S.p && S.cagri.length) { const c = S.cagri.pop(); S.yigin = c.yigin; S.p = c.p; continue; }
					S.p = null;
					if (!akis || S.akis >= akis.length) { S.bitti = true; continue; }
					const x = akis[S.akis++];
					if (x.tur !== "diyalog") return x;
					const p = program(x.id);
					if (!p) continue;
					if (S.bekleyen && S.bekleyen.id === x.id) { const d = S.bekleyen.dugum; S.bekleyen = null; gir(p, d); continue; }
					if (devamlar.has(x.id) || S.gidilen.has(x.id)) continue;
					gir(p);
					continue;
				}
				const f = S.yigin[S.yigin.length - 1];
				if (f.k >= f.liste.length) { S.yigin.pop(); continue; }
				const x = f.liste[f.k++], s = x.s, id = S.p.id;
				const gorundu = (i) => { if (gorulunce) gorulunce(id, i); };
				switch (s.tur) {
					case "baslik": if (x.cocuklar.length) S.yigin.push({ liste: x.cocuklar, k: 0 }); break;
					case "yorum": {
						const m = SAHNELEME.exec(String(s.metin || "").trim());
						if (m) return { tur: "sahneleme", alt: m[1].toLocaleLowerCase("tr"), metin: m[2], id, satir: x.i };
						break;
					}
					case "konusma": case "anlatici": {
						let sec = x;
						if (s.rast) {
							const grup = [x];
							while (f.k < f.liste.length && f.liste[f.k].s.rast) grup.push(f.liste[f.k++]);
							const uygun = grup.filter((y) => { const k = KOSUL.exec(y.s.metin); return !k || tutar(k[1]); });
							if (!uygun.length) break;
							let r = rastgele() * uygun.reduce((a, y) => a + (+y.s.rast || 1), 0);
							sec = uygun.find((y) => (r -= +y.s.rast || 1) < 0) || uygun[uygun.length - 1];
						} else { const k = KOSUL.exec(s.metin); if (k && !tutar(k[1])) break; }
						if (sec.cocuklar.length) S.yigin.push({ liste: sec.cocuklar, k: 0 });
						const m = C.cumlesiz(sec.s) ? "" : yazi(sec.s.metin);
						if (!m) break;
						gorundu(sec.i);
						return { tur: s.tur === "konusma" || sec.s.tur === "konusma" ? sec.s.tur : "anlatici", karakter: sec.s.ad || "", ifade: sec.s.ifade || "", metin: m, id, satir: sec.i };
					}
					case "secenek": {
						const grup = [x];
						while (f.k < f.liste.length && (f.liste[f.k].s.tur === "secenek" || f.liste[f.k].s.tur === "yorum")) { if (f.liste[f.k].s.tur === "secenek") grup.push(f.liste[f.k]); f.k++; }
						const liste = grup.map((y) => { const k = KOSUL.exec(y.s.metin); return { yazi: yazi(y.s.metin) || "…", kapali: !!k && !tutar(k[1]), satir: y.i, x: y }; });
						for (const y of liste) if (!y.kapali) gorundu(y.satir);
						if (liste.every((y) => y.kapali)) return { tur: "kapali", id, satir: x.i };
						return (S.secim = { tur: "secenek", secenekler: liste.filter((y) => !y.kapali), id, satir: x.i });
					}
					case "kosul": {
						if (s.kosulTur !== "if") break; // zincirin dışında kalmış
						const zincir = [x];
						while (f.k < f.liste.length && (f.liste[f.k].s.tur === "yorum" || (f.liste[f.k].s.tur === "kosul" && f.liste[f.k].s.kosulTur !== "if"))) { const y = f.liste[f.k]; if (y.s.tur === "yorum" && !(f.liste[f.k + 1] && f.liste[f.k + 1].s.tur === "kosul" && f.liste[f.k + 1].s.kosulTur !== "if")) break; f.k++; if (y.s.tur === "kosul") zincir.push(y); }
						const y = zincir.find((z) => z.s.kosulTur === "else" || tutar(z.s.kosul));
						if (y && y.cocuklar.length) S.yigin.push({ liste: y.cocuklar, k: 0 });
						break;
					}
					case "degisken": ata(s); break;
					case "komut": {
						const a = s.argumanlar.map(C.degerOku);
						if ((s.ad === "esya_ver" || s.ad === "esya_al") && a.length) S.islev[`esya_var(${C.tirnakla(a[0])})`] = s.ad === "esya_ver";
						return { tur: "komut", ad: s.ad, argumanlar: a, id, satir: x.i };
					}
					case "git": { const r = git(s.hedef, x.i); if (r) return r; break; }
					case "cagir": {
						if (s.hedef === "END" || s.hedef === "END!") break;
						if (S.cagri.length > 50) { diyalogBitti(); return { tur: "dongu", id, satir: x.i }; }
						const c = { yigin: S.yigin.map((y) => Object.assign({}, y)), p: S.p };
						S.cagri.push(c);
						const r = git(s.hedef, x.i);
						if (r) return r;
						break;
					}
				}
			}
			const r = { tur: "dongu", id: S.p && S.p.id, satir: 0 };
			diyalogBitti();
			return r;
		}

		function sec(i) {
			const c = S.secim && S.secim.secenekler[i];
			if (!c) return false;
			S.secim = null;
			const liste = c.x.cocuklar.slice(), h = C.satirIciAtlamalar(c.x.s.metin)[0];
			if (h) liste.push({ s: /=><\s/.test(c.x.s.metin) ? { tur: "cagir", hedef: h } : { tur: "git", hedef: h }, i: c.satir, cocuklar: [] });
			if (liste.length) S.yigin.push({ liste, k: 0 });
			return true;
		}

		const sakla = () => Object.assign({}, S, { deg: Object.assign({}, S.deg), islev: Object.assign({}, S.islev), gidilen: new Set(S.gidilen), yigin: S.yigin.map((x) => Object.assign({}, x)), cagri: S.cagri.map((c) => ({ p: c.p, yigin: c.yigin.map((x) => Object.assign({}, x)) })) });
		return {
			sonraki, sec, sifirla, sakla,
			don: (x) => { S = x; S = sakla(); },
			basla: (id, dugum) => { sifirla(); const p = program(id); if (p) gir(p, dugum); else S.bitti = true; },
			/** Akışta n. öğeden başlar ("imleçten oku"). */
			akistan: (n) => { sifirla(); S.akis = n; },
			degerler: () => S.deg,
		};
	}

	/**
	 * Yol testi: diyalogları rastgele seçimlerle çok kez oynar.
	 * Dönüş: { oyun, gorulmeyen: [{ id, satir }], nadir: [{ id, satir, yuzde }], takilan: [{ id, satir, neden }] }.
	 * Oyunların yarısı sıfırdan, yarısı değişkenlerin rastgele değerleriyle başlar (başka yerde ya da oyunda atananlar için).
	 */
	function yolTesti(bolumler, ayar, { enCok = 3000, sure = 1500, rastgele = Math.random, simdi = Date.now } = {}) {
		ayar = ayar || C.VARSAYILAN_AYAR;
		const sayac = new Map(), takilan = new Map();
		let deg = {};
		const m = kur({
			bolumler, ayar, rastgele,
			islevDegeri: () => rastgele() < 0.5,
			gorulunce: (id, i) => { const k = id + "|" + i; if (!goruldu.has(k)) { goruldu.add(k); sayac.set(k, (sayac.get(k) || 0) + 1); } },
		});
		let goruldu = new Set();
		const baslar = [];
		for (const b of bolumler) { const g = C.girisler(C.belgeOku(b.metin || "", ayar)); if (g.length) for (const x of g) baslar.push([b.id, x.ad]); else baslar.push([b.id]); }
		if (!baslar.length) return { oyun: 0, gorulmeyen: [], nadir: [], takilan: [] };
		const sayilar = [0, 1, ...bolumler.flatMap((b) => [...String(b.metin || "").matchAll(/(?:[<>]=?|==|!=)\s*(\d+)/g)].flatMap((x) => [+x[1] - 1, +x[1], +x[1] + 1]))];
		const bitisSaati = simdi() + sure;
		let oyun = 0;
		for (; oyun < enCok && (oyun < baslar.length * 4 || simdi() < bitisSaati); oyun++) {
			goruldu = new Set();
			m.basla(...baslar[oyun % baslar.length]);
			deg = m.degerler();
			if (Math.floor(oyun / baslar.length) % 2) for (const k of Object.keys(deg)) {
				if (/^secildi_/.test(k)) continue;
				if (typeof deg[k] === "boolean") deg[k] = rastgele() < 0.5;
				else if (typeof deg[k] === "number") deg[k] = sayilar[Math.floor(rastgele() * sayilar.length)];
			}
			let secimsiz = 0;
			for (let adim = 0; adim < 600; adim++) {
				const x = m.sonraki();
				if (x.tur === "bitti") break;
				if (x.tur === "secenek") { secimsiz = 0; m.sec(Math.floor(rastgele() * x.secenekler.length)); continue; }
				const sorun = x.tur === "kapali" || x.tur === "bulunamadi" || x.tur === "dongu" ? x.tur : ++secimsiz > 400 ? "dongu" : null;
				if (sorun) { const k = x.id + "|" + x.satir + "|" + sorun; if (!takilan.has(k)) takilan.set(k, { id: x.id, satir: x.satir, neden: sorun }); if (sorun === "dongu") break; }
			}
		}
		const gorulmeyen = [], nadir = [];
		for (const b of bolumler) {
			const bl = C.belgeOku(b.metin || "", ayar);
			const kendi = baslar.filter((x) => x[0] === b.id).length;
			bl.satirlar.forEach((s, i) => {
				if (!["konusma", "anlatici", "secenek"].includes(s.tur) || !(C.gorunenYazi(s.metin) || /\{\{/.test(s.metin))) return;
				const n = sayac.get(b.id + "|" + i) || 0;
				if (!n) gorulmeyen.push({ id: b.id, satir: i });
				else if (n / (oyun * kendi / baslar.length) < 0.01) nadir.push({ id: b.id, satir: i, yuzde: n * 100 / (oyun * kendi / baslar.length) });
			});
		}
		return { oyun, gorulmeyen, nadir, takilan: [...takilan.values()] };
	}

	return { kur, yolTesti, ilkDegerler };
});
