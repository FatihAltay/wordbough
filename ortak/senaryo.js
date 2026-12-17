/*
 * Senaryo biçimi: sinema senaryosu öğeleri ile dallanan diyalog arasında çeviri.
 *
 * Öğeler: sahne (sahne başlığı), eylem, karakter, parantez, diyalog, gecis.
 * Diyaloğa çevirince:
 *   sahne     → # sahne: METİN
 *   gecis     → # geçiş: METİN
 *   parantez  → # (metin)          (oyuncuya görünmez, oyuncu yönü notu)
 *   karakter + diyalog → Karakter: metin
 *   eylem     → anlatıcı satırı
 * Senaryoya çevirmek bunun tersidir; yalnız seçeneksiz, koşulsuz (düz akan) diyaloglar çevrilir.
 */
(function (kok, kur) {
	if (typeof module === "object" && module.exports) module.exports = kur(require("./cekirdek.js"));
	else kok.SenaryoCeviri = kur(kok.DiyalogCekirdek);
})(typeof self !== "undefined" ? self : this, function (C) {
	"use strict";

	const TURLER = ["sahne", "eylem", "karakter", "parantez", "diyalog", "gecis"];
	/** Enter'a satır sonunda basınca gelen öğe. */
	const SONRAKI = { sahne: "eylem", eylem: "eylem", karakter: "diyalog", parantez: "diyalog", diyalog: "karakter", gecis: "sahne" };
	/** Ekranda ve çıktıda büyük harfle yazılanlar. */
	const BUYUK = new Set(["sahne", "karakter", "gecis"]);

	const sade = (m) => String(m || "").replace(/\s+/g, " ").trim();
	const kucuk = (m) => sade(m).toLocaleLowerCase("tr");

	/** Bir satırın beklenen türde okunup okunmadığı. */
	function okunur(satir, tur) {
		return C.satirCozumle(satir).tur === tur;
	}

	/**
	 * Senaryo öğelerinden .dialogue metni.
	 * ogeler: [{ tur, metin }], karakterler: bilinen adlar (yazılışları bunlara uydurulur).
	 */
	function diyalogaCevir(ogeler, karakterler) {
		const bilinen = new Map((karakterler || []).map((a) => [kucuk(a), a]));
		const satirlar = ["~ baslangic"];
		let konusan = null;
		for (const o of ogeler) {
			const metin = sade(o.metin);
			if (!metin && o.tur !== "karakter") continue;
			switch (o.tur) {
				case "sahne": satirlar.push("# sahne: " + metin); konusan = null; break;
				case "gecis": satirlar.push("# geçiş: " + metin); konusan = null; break;
				case "parantez": satirlar.push("# (" + metin.replace(/^\(\s*/, "").replace(/\s*\)$/, "") + ")"); break;
				case "karakter": {
					const ad = metin.replace(/:+$/, "").trim();
					konusan = ad ? (bilinen.get(kucuk(ad)) || ad) : null;
					break;
				}
				case "diyalog": {
					const satir = konusan ? konusan + ": " + metin : C.anlaticiKacis(metin);
					if (okunur(satir, konusan ? "konusma" : "anlatici")) satirlar.push(satir);
					else satirlar.push("# eylem: " + metin);
					break;
				}
				default: { // eylem
					const satir = C.anlaticiKacis(metin);
					if (okunur(satir, "anlatici")) satirlar.push(satir);
					else satirlar.push("# eylem: " + metin); // "- ", "=> " gibi başlayan yazı oyunda başka bir şey sanılmasın
					konusan = null;
				}
			}
		}
		satirlar.push("=> END");
		return satirlar.join("\n") + "\n";
	}

	/**
	 * .dialogue metninden senaryo öğeleri. Düz akmayan diyalogda { hata } döner.
	 * Başlıklar ilkinden başlayıp "=> başlık" ile ya da alt alta akarak izlenir.
	 */
	function senaryoyaCevir(metin, ayar) {
		const b = C.belgeOku(metin, ayar);
		const L = b.satirlar;
		const baslikYeri = new Map();
		L.forEach((s, i) => { if (s.tur === "baslik" && !baslikYeri.has(s.ad)) baslikYeri.set(s.ad, i); });
		for (const s of L) {
			if (s.tur === "secenek") return { hata: "secenek" };
			if (s.tur === "kosul") return { hata: "kosul" };
			if (s.tur === "degisken" || s.tur === "komut" || s.tur === "ham") return { hata: "komut" };
		}
		const ogeler = [];
		const gorulen = new Set();
		let i = L.findIndex((s) => s.tur !== "bos" && s.tur !== "yorum");
		if (i < 0) i = 0;
		let onceki = null; // son konuşan; araya başka şey girince sıfırlanır
		const ekle = (tur, m) => ogeler.push({ tur, metin: m });
		while (i < L.length) {
			const s = L[i];
			if (s.tur === "baslik") {
				if (gorulen.has(s.ad)) break;
				gorulen.add(s.ad);
			} else if (s.tur === "git") {
				const h = s.hedef;
				if (!h || h === "END" || h === "END!" || !baslikYeri.has(h) || gorulen.has(h)) break;
				i = baslikYeri.get(h);
				continue;
			} else if (s.tur === "yorum") {
				const m = String(s.metin || "").trim();
				let r;
				if (/^@/.test(m)) { /* giriş, olay: senaryoda karşılığı yok */ }
				else if ((r = /^sahne:\s*(.*)$/i.exec(m))) { ekle("sahne", r[1]); onceki = null; }
				else if ((r = /^geçiş:\s*(.*)$/i.exec(m))) { ekle("gecis", r[1]); onceki = null; }
				else if ((r = /^eylem:\s*(.*)$/i.exec(m))) { ekle("eylem", r[1]); onceki = null; }
				else if ((r = /^\((.*)\)$/.exec(m))) ekle("parantez", "(" + r[1] + ")");
				else if (m) { ekle("eylem", "Not: " + m); onceki = null; }
			} else if (s.tur === "konusma") {
				const sonParantez = ogeler.length && ogeler[ogeler.length - 1].tur === "parantez";
				if (s.ad !== onceki) {
					if (sonParantez) { const p = ogeler.pop(); ekle("karakter", s.ad); ogeler.push(p); }
					else ekle("karakter", s.ad);
				}
				ekle("diyalog", (s.ifade ? "[#" + s.ifade + "] " : "") + (s.metin || ""));
				onceki = s.ad;
			} else if (s.tur === "anlatici") {
				ekle("eylem", s.metin || "");
				onceki = null;
			}
			i++;
		}
		const ulasilmayan = [...baslikYeri.keys()].filter((a) => !gorulen.has(a));
		if (ulasilmayan.length) return { hata: "kopuk", basliklar: ulasilmayan };
		return { ogeler };
	}

	return { TURLER, SONRAKI, BUYUK, diyalogaCevir, senaryoyaCevir };
});
