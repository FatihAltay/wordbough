/*
 * Eski sürümü karşılaştırma: kâğıttaki yazıyı paragraf paragraf, diyalogları satır satır
 * şimdiki hâliyle yan yana gösterir. Değişen satırların içinde değişen sözcükler ayrıca boyanır.
 */
(function () {
	"use strict";
	const t = (m, d) => window.Dil.t(m, d);

	/** İki dizinin ortak en uzun alt dizisine göre farkı: [{tur: "ayni"|"sil"|"ekle", a?, b?}] */
	function fark(A, B) {
		const n = A.length, m = B.length;
		// Baştaki ve sondaki aynı kısımları ayır (tablo küçülür)
		let bas = 0;
		while (bas < n && bas < m && A[bas] === B[bas]) bas++;
		let son = 0;
		while (son < n - bas && son < m - bas && A[n - 1 - son] === B[m - 1 - son]) son++;
		const a = A.slice(bas, n - son), b = B.slice(bas, m - son);
		const sonuc = [];
		for (let i = 0; i < bas; i++) sonuc.push({ tur: "ayni", a: A[i], b: B[i] });
		if (a.length * b.length > 4e6) {
			// Çok büyükse ayrıntısız: hepsi silindi + eklendi
			for (const x of a) sonuc.push({ tur: "sil", a: x });
			for (const x of b) sonuc.push({ tur: "ekle", b: x });
		} else {
			const w = b.length + 1;
			const L = new Uint32Array((a.length + 1) * w);
			for (let i = a.length - 1; i >= 0; i--)
				for (let j = b.length - 1; j >= 0; j--)
					L[i * w + j] = a[i] === b[j] ? L[(i + 1) * w + j + 1] + 1 : Math.max(L[(i + 1) * w + j], L[i * w + j + 1]);
			let i = 0, j = 0;
			while (i < a.length && j < b.length) {
				if (a[i] === b[j]) { sonuc.push({ tur: "ayni", a: a[i], b: b[j] }); i++; j++; }
				else if (L[(i + 1) * w + j] >= L[i * w + j + 1]) sonuc.push({ tur: "sil", a: a[i++] });
				else sonuc.push({ tur: "ekle", b: b[j++] });
			}
			while (i < a.length) sonuc.push({ tur: "sil", a: a[i++] });
			while (j < b.length) sonuc.push({ tur: "ekle", b: b[j++] });
		}
		for (let i = n - son; i < n; i++) sonuc.push({ tur: "ayni", a: A[i], b: B[i - n + m] });
		return sonuc;
	}

	/** Farkı yan yana satırlara çevirir: art arda silinen ve eklenenler karşılıklı "degisti" olur. */
	function satirlar(f) {
		const r = [];
		for (let k = 0; k < f.length;) {
			if (f[k].tur === "ayni") { r.push({ tur: "ayni", sol: f[k].a, sag: f[k].b }); k++; continue; }
			const sil = [], ekle = [];
			while (k < f.length && f[k].tur !== "ayni") { (f[k].tur === "sil" ? sil : ekle).push(f[k]); k++; }
			for (let i = 0; i < Math.max(sil.length, ekle.length); i++) {
				const s = sil[i], e = ekle[i];
				r.push({ tur: s && e ? "degisti" : s ? "silindi" : "eklendi", sol: s ? s.a : null, sag: e ? e.b : null });
			}
		}
		return r;
	}

	const BLOK = new Set(["P", "DIV", "H1", "H2", "H3", "H4", "H5", "H6", "UL", "OL", "LI", "BLOCKQUOTE", "FIGURE", "TABLE", "PRE", "HR", "SECTION", "ARTICLE"]);

	/** Kâğıt HTML'ini paragraflara böler; diyalog blokları adlarıyla tek satır olur. */
	function kagitParcalari(html, diyaloglar) {
		if (!html) return [];
		const d = new DOMParser().parseFromString("<body>" + html + "</body>", "text/html");
		const p = [];
		let satirIci = ""; // kökteki metin ve satır içi öğeler (b, i, span…) bir paragraf sayılır
		const bitir = () => { const m = satirIci.replace(/\s+/g, " ").trim(); if (m) p.push(m); satirIci = ""; };
		for (const e of d.body.childNodes) {
			if (e.nodeType === 3) { satirIci += e.textContent; continue; }
			if (e.nodeType !== 1) continue;
			if (e.tagName === "BR") { bitir(); continue; }
			if (!BLOK.has(e.tagName)) { satirIci += e.textContent; continue; }
			bitir();
			if (e.matches("figure.dal-blok")) { const b = diyaloglar && diyaloglar[e.dataset.id]; p.push("⟨" + t("Diyalog: {ad}", { ad: b ? b.ad : "?" }) + "⟩"); continue; }
			const m = e.textContent.replace(/\s+/g, " ").trim();
			if (m) p.push(m);
		}
		bitir();
		return p;
	}

	/** Bir belgenin iki hâlinin bütün farkları: [{ baslik, satirlar }] (yalnız değişen bölümler). */
	function belgeFarki(eski, yeni) {
		const bolumler = [];
		const ekle = (baslik, A, B) => {
			const s = satirlar(fark(A, B));
			if (s.some((x) => x.tur !== "ayni")) bolumler.push({ baslik, satirlar: s });
		};
		ekle(t("Yazı"), kagitParcalari(eski.icerik, eski.diyaloglar), kagitParcalari(yeni.icerik, yeni.diyaloglar));
		const ED = eski.diyaloglar || {}, YD = yeni.diyaloglar || {};
		const satir = (m) => (m || "").replace(/\r\n?/g, "\n").replace(/\n$/, "").split("\n");
		for (const id of new Set([...Object.keys(ED), ...Object.keys(YD)])) {
			const e = ED[id], y = YD[id];
			ekle(t("Diyalog: {ad}", { ad: (y || e).ad }) + (!e ? " " + t("(yeni)") : !y ? " " + t("(silinmiş)") : ""), e ? satir(e.metin) : [], y ? satir(y.metin) : []);
		}
		return bolumler;
	}

	/** Değişen satırda değişen sözcükleri işaretler. */
	function sozcukFarki(el, a, b) {
		const A = a.split(/(\s+)/), B = b.split(/(\s+)/);
		const f = fark(A, B);
		const sol = [], sag = [];
		for (const x of f) {
			if (x.tur === "ayni") { sol.push(x.a); sag.push(x.b); }
			else if (x.tur === "sil") sol.push(el("del", null, x.a));
			else sag.push(el("ins", null, x.b));
		}
		return [sol, sag];
	}

	/** Karşılaştırma tablosunu çizer. Uzun aynı kısımlar kısaltılır (tıklayınca açılır). */
	function tablo(el, bolumler) {
		const kap = el("div", { class: "karsilastirma" });
		if (!bolumler.length) { kap.append(el("p", { class: "kucuk" }, t("Bu sürüm şimdiki hâlle aynı."))); return kap; }
		for (const b of bolumler) {
			kap.append(el("h3", null, b.baslik));
			const tb = el("div", { class: "fark-tablo" });
			const s = b.satirlar;
			for (let i = 0; i < s.length; i++) {
				if (s[i].tur === "ayni") {
					let j = i;
					while (j < s.length && s[j].tur === "ayni") j++;
					const ust = i === 0 ? 0 : 2, alt = j === s.length ? 0 : 2;
					const gizliBas = Math.min(j, i + ust), gizliSon = Math.max(gizliBas, j - alt);
					for (let k = i; k < gizliBas; k++) tb.append(satirYap(el, s[k]));
					if (gizliSon - gizliBas > 2) {
						const gizli = [];
						for (let k = gizliBas; k < gizliSon; k++) { const r = satirYap(el, s[k]); r.hidden = true; gizli.push(r); }
						const kisa = el("div", { class: "fark-gizli", onclick: () => { gizli.forEach((x) => (x.hidden = false)); kisa.remove(); } },
							t("… {n} satır aynı (göster)", { n: gizli.length }));
						tb.append(kisa, ...gizli);
					} else for (let k = gizliBas; k < gizliSon; k++) tb.append(satirYap(el, s[k]));
					for (let k = gizliSon; k < j; k++) tb.append(satirYap(el, s[k]));
					i = j - 1;
					continue;
				}
				tb.append(satirYap(el, s[i]));
			}
			kap.append(tb);
		}
		return kap;
	}

	function satirYap(el, x) {
		let sol = x.sol, sag = x.sag;
		if (x.tur === "degisti") [sol, sag] = sozcukFarki(el, x.sol, x.sag);
		return el("div", { class: "fark-satir " + x.tur },
			el("div", { class: "fark-sol" }, sol === null ? "" : sol),
			el("div", { class: "fark-sag" }, sag === null ? "" : sag));
	}

	function ozet(bolumler) {
		let eklendi = 0, silindi = 0, degisti = 0;
		for (const b of bolumler) for (const x of b.satirlar) { if (x.tur === "eklendi") eklendi++; else if (x.tur === "silindi") silindi++; else if (x.tur === "degisti") degisti++; }
		return t("{d} satır değişmiş, {e} eklenmiş, {s} silinmiş", { d: degisti, e: eklendi, s: silindi });
	}

	window.Karsilastir = { fark, satirlar, belgeFarki, kagitParcalari, tablo, ozet };
})();
