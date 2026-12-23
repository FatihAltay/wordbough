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
 * Cutscene (ara sahne) satırları: cutscene (adı), kamera, hareket, efekt, ses, bekle. Diyalogda not satırı olurlar:
 *   # cutscene: Ad, # kamera: metin, # hareket: metin …
 *   Hareket, oyunun yuru/bak/goster/gizle komutlarına uyuyorsa komut olur (ortak/cutscene.js).
 *   Oyunun tek sayı alan bir "bekle" komutu varsa ve süre sayıysa: $> bekle(2)
 * Senaryoya çevirmek bunun tersidir; yalnız seçeneksiz, koşulsuz (düz akan) diyaloglar çevrilir.
 */
(function (kok, kur) {
	if (typeof module === "object" && module.exports) module.exports = kur(require("./cekirdek.js"), require("./cutscene.js"));
	else kok.SenaryoCeviri = kur(kok.DiyalogCekirdek, kok.Cutscene2B);
})(typeof self !== "undefined" ? self : this, function (C, K2) {
	"use strict";

	const TURLER = ["sahne", "eylem", "karakter", "parantez", "diyalog", "gecis"];
	/** Enter'a satır sonunda basınca gelen öğe. */
	const CUTSCENE = ["cutscene", "kamera", "hareket", "efekt", "ses", "bekle"];
	const HEPSI = [...TURLER, ...CUTSCENE];
	/** Cutscene içinde Tab'ın dolaştığı sıra. */
	const CUTSCENE_SIRASI = ["kamera", "hareket", "eylem", "karakter", "parantez", "diyalog", "efekt", "ses", "bekle", "gecis", "sahne"];
	const SONRAKI = { cutscene: "kamera", kamera: "eylem", hareket: "eylem", efekt: "eylem", ses: "eylem", bekle: "eylem", sahne: "eylem", eylem: "eylem", karakter: "diyalog", parantez: "diyalog", diyalog: "karakter", gecis: "sahne" };
	/** Ekranda ve çıktıda büyük harfle yazılanlar. */
	const BUYUK = new Set(["sahne", "karakter", "gecis"]);

	const sade = (m) => String(m || "").replace(/\s+/g, " ").trim();
	const kucuk = (m) => sade(m).toLocaleLowerCase("tr");

	/** "2", "1,5 sn", "2 saniye" → 2; süre değilse null. */
	function sure(metin) {
		const r = /^(\d+(?:[.,]\d+)?)\s*(?:s|sn|saniye|sec|secs|second|seconds)?\.?$/i.exec(sade(metin));
		return r ? String(+r[1].replace(",", ".")) : null;
	}
	const beklemeKomutu = (ayar) => ((ayar && ayar.komutlar) || []).some((k) => k.ad === "bekle" && (k.parametreler || []).length === 1 && k.parametreler[0].tur === "sayi");

	/** Bir satırın beklenen türde okunup okunmadığı. */
	function okunur(satir, tur) {
		return C.satirCozumle(satir).tur === tur;
	}

	/**
	 * Senaryo öğelerinden .dialogue metni.
	 * ogeler: [{ tur, metin }], karakterler: bilinen adlar (yazılışları bunlara uydurulur),
	 * ayar: diyalog ayarları (oyunun "bekle" komutu için; verilmese de olur).
	 */
	function diyalogaCevir(ogeler, karakterler, ayar) {
		const bilinen = new Map((karakterler || []).map((a) => [kucuk(a), a]));
		const adlar = [...new Set([...(karakterler || []), ...ogeler.filter((o) => o.tur === "karakter").map((o) => bilinen.get(kucuk(o.metin)) || sade(o.metin))])];
		const satirlar = ["~ baslangic"];
		let konusan = null;
		for (const o of ogeler) {
			const metin = sade(o.metin);
			if (!metin && o.tur !== "karakter") continue;
			switch (o.tur) {
				case "sahne": satirlar.push("# sahne: " + metin); konusan = null; break;
				case "gecis": satirlar.push("# geçiş: " + metin); konusan = null; break;
				case "cutscene": satirlar.push("# cutscene: " + metin); konusan = null; break;
				case "hareket": satirlar.push(K2.hareketKomutu(metin, adlar, ayar) || "# hareket: " + metin); break;
				case "kamera": case "efekt": case "ses": satirlar.push("# " + o.tur + ": " + metin); break;
				case "bekle": {
					const sn = sure(metin);
					satirlar.push(sn && beklemeKomutu(ayar) ? "$> bekle(" + sn + ")" : "# bekle: " + metin);
					break;
				}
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
	function senaryoyaCevir(metin, ayar, dil = "tr") {
		const b = C.belgeOku(metin, ayar);
		const L = b.satirlar;
		const bekleme = (s) => s.tur === "komut" && s.ad === "bekle" && (s.argumanlar || []).length === 1 && sure(s.argumanlar[0]) !== null;
		const baslikYeri = new Map();
		L.forEach((s, i) => { if (s.tur === "baslik" && !baslikYeri.has(s.ad)) baslikYeri.set(s.ad, i); });
		for (const s of L) {
			if (s.tur === "secenek") return { hata: "secenek" };
			if (s.tur === "kosul") return { hata: "kosul" };
			if (s.tur === "degisken" || (s.tur === "komut" && !bekleme(s) && !K2.komuttanHareket(s, ayar, dil)) || s.tur === "ham") return { hata: "komut" };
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
			} else if (s.tur === "komut") {
				if (bekleme(s)) ekle("bekle", sure(s.argumanlar[0]));
				else ekle("hareket", K2.komuttanHareket(s, ayar, dil));
				onceki = null;
			} else if (s.tur === "yorum") {
				const m = String(s.metin || "").trim();
				let r;
				if (/^@/.test(m)) { /* giriş, olay: senaryoda karşılığı yok */ }
				else if ((r = /^sahne:\s*(.*)$/i.exec(m))) { ekle("sahne", r[1]); onceki = null; }
				else if ((r = /^geçiş:\s*(.*)$/i.exec(m))) { ekle("gecis", r[1]); onceki = null; }
				else if ((r = /^(cutscene|kamera|hareket|efekt|ses|bekle):\s*(.*)$/i.exec(m))) { ekle(r[1].toLowerCase(), r[2]); onceki = null; }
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

	return { TURLER, CUTSCENE, HEPSI, CUTSCENE_SIRASI, SONRAKI, BUYUK, diyalogaCevir, senaryoyaCevir };
});
