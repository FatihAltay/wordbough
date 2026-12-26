/*
 * Dal ağacı: düğüm grafiğini kâğıtta gösterilecek iç içe satırlara çevirir
 * (her cevap bir öncekinin altında, bir kademe içeride).
 *
 * Birleşen dallar (birden fazla yerden gelinen düğüm) bir kez gösterilir: bütün gelen
 * yolların ortak atasının altında, dallardan sonra. Dallarda "→ … kısmına geçer" yazar.
 * Geri dönen bağlantılar (döngüler) de aynı şekilde "→" ile gösterilir.
 *
 * Dönüş: [{ derinlik, tur, karakter?, metin, satir?, dugum? }]
 *   tur: konusma | anlatici | secenek | kosul | bag | son | bilgi | islem
 */
(function (kok, kur) {
	if (typeof module === "object" && module.exports) module.exports = kur(require("./cekirdek.js"));
	else kok.DalAgaci = kur(kok.DiyalogCekirdek);
})(typeof self !== "undefined" ? self : this, function (C) {
	"use strict";
	const t = (m, d) => (C.ceviri ? C.ceviri(m, d) : m.replace(/\{(\w+)\}/g, (x, k) => (d && k in d ? d[k] : x)));

	function temizle(m) {
		return String(m || "")
			.replace(/\[if [^\]]*\]/g, "")
			.replace(/\[#[^\]]*\]/g, "")
			.replace(/\[ID:[^\]]*\]/g, "") // çeviri kimliği: oyuncu görmez
			.replace(/\[\/?[a-z_]+(=[^\]]*)?\]/gi, "")
			.replace(/=><? [^\[]*$/, "")
			.replace(/\\:/g, ":")
			.trim();
	}

	/**
	 * Koşulu okunur yazıya çevirir. etiketler: Map(olay adı → { etiket }) verilirse olayların düz adları kullanılır.
	 * Yazar koşulu "Eğer …" diye yazdıysa baştaki "Eğer" atılır (ekranda "Eğer Eğer" görünmesin).
	 */
	function kosulYazisi(k, onek, etiketler) {
		onek = onek || "hikaye";
		const ad = (x) => (etiketler && etiketler.get(x) ? etiketler.get(x).etiket : x.replace(/_/g, " "));
		const y = C.kosulCoz(k, { degisken_oneki: onek });
		if (y) {
			if (y.terimler.length === 1) {
				const x = ad(y.terimler[0].ad);
				// Ad zaten "koşarsa", "giderse" gibi bitiyorsa "ise" eklenmez
				const sartli = /(s[ae]|ys[ae])$/i.test(x.trim());
				if (y.terimler[0].degil) return sartli ? t("{ad} (olmadıysa)", { ad: x }) : t("{ad} değilse", { ad: x });
				return sartli ? x : t("{ad} ise", { ad: x });
			}
			return y.terimler.map((x) => {
				const a = ad(x.ad);
				if (!x.degil) return a;
				return /(s[ae]|ys[ae])$/i.test(a.trim()) ? t("{ad} (olmadıysa)", { ad: a }) : t("{ad} değil", { ad: a });
			}).join(y.baglac === "or" ? t(" veya ") : t(" ve "));
		}
		let m;
		if ((m = /^esya_var\(["'](.+?)["']\)$/.exec(k))) return t("{ad} varsa", { ad: m[1] });
		return C.egerAt(k);
	}

	/** Düğümün ilk cümlesi (bağlantı yazılarında kullanılır). */
	function ozet(n, b) {
		for (let i = n.bas; i < n.son; i++) {
			const s = b.satirlar[i];
			if (s.tur === "konusma") return `${s.ad}: ${temizle(s.metin)}`;
			if (s.tur === "anlatici") return temizle(s.metin);
		}
		return n.ad;
	}

	function kisalt(m, n) {
		m = String(m);
		return m.length > n ? m.slice(0, n - 1) + "…" : m;
	}

	function dalSatirlari(b, ayar) {
		const onek = (ayar && ayar.degisken_oneki) || "hikaye";
		const g = C.grafKur(b);
		const dugumler = g.dugumler.filter((n) => n.ad);
		if (!dugumler.length) return [];
		const cikislar = (n) => n.portlar.map((p) => ({ p, h: g.adlar.get(p.hedef) || null }));

		// 1) Başlangıçtan derinlik öncelikli gez: ulaşılanlar ve geri dönen bağlantılar
		const etk = C.olaylar(b);
		// Kökler: ilk başlık, işaretli girişler, sonra kendisine hiç gelinmeyenler
		const kokler = [];
		for (const n of [dugumler[0], ...C.girisler(b).map((x) => g.adlar.get(x.ad)), ...dugumler.filter((n) => n.gelen === 0)])
			if (n && n.ad && !kokler.includes(n)) kokler.push(n);
		const ulasilan = new Set();
		const geriBag = new Set(); // "kaynakAd>hedefAd"
		const yigindaki = new Set();
		const gez = (n) => {
			ulasilan.add(n); yigindaki.add(n);
			for (const { h } of cikislar(n)) {
				if (!h) continue;
				if (yigindaki.has(h)) geriBag.add(n.ad + ">" + h.ad);
				else if (!ulasilan.has(h)) gez(h);
			}
			yigindaki.delete(n);
		};
		for (const r of kokler) if (!ulasilan.has(r)) gez(r);
		for (const n of dugumler) if (!ulasilan.has(n)) { kokler.push(n); gez(n); }

		// 2) Her düğümün kâğıtta altına yazılacağı yer (ebeveyn): tek geleni varsa o,
		//    birden fazlaysa gelenlerin ortak atası.
		const gelenler = new Map(dugumler.map((n) => [n, []]));
		for (const n of dugumler) for (const { h } of cikislar(n)) if (h && !geriBag.has(n.ad + ">" + h.ad) && !gelenler.get(h).includes(n)) gelenler.get(h).push(n);
		const ebeveyn = new Map();
		const zincir = (n) => { const z = []; for (let x = n; x; x = ebeveyn.get(x)) z.push(x); return z; };
		const kalan = new Set(dugumler.filter((n) => !kokler.includes(n)));
		for (const r of kokler) ebeveyn.set(r, null);
		let ilerledi = true;
		while (kalan.size && ilerledi) {
			ilerledi = false;
			for (const n of [...kalan]) {
				const gl = gelenler.get(n);
				if (!gl.every((x) => ebeveyn.has(x))) continue;
				if (gl.length === 1) ebeveyn.set(n, gl[0]);
				else {
					const zz = gl.map(zincir);
					const ortak = zz[0].find((x) => zz.every((z) => z.includes(x)));
					ebeveyn.set(n, ortak || null);
				}
				kalan.delete(n);
				ilerledi = true;
			}
		}
		for (const n of kalan) ebeveyn.set(n, null); // çözülemeyen: ayrı göster

		// 3) Yaz
		const cikti = [];
		const yazildi = new Set();
		const ekle = (o) => cikti.push(o);
		const yaz = (n, d) => {
			yazildi.add(n);
			// Gövde satırları (iç içe olanlar dahil)
			(function govde(liste, ic) {
				for (const x of liste) {
					const s = x.s;
					const ortak = { derinlik: d + ic, satir: x.i, dugum: n.ad };
					if (s.tur === "konusma") ekle(Object.assign(ortak, { tur: "konusma", karakter: s.ad, metin: temizle(s.metin) }, s.rast ? { rast: true } : {}));
					else if (s.tur === "anlatici") ekle(Object.assign(ortak, { tur: "anlatici", metin: temizle(s.metin) }, s.rast ? { rast: true } : {}));
				else if (s.tur === "cagir") { const h = g.adlar.get(s.hedef), c = !h && ayar && ayar.caprazBul && ayar.caprazBul(s.hedef); ekle(Object.assign(ortak, { tur: "islem", metin: t("Ortak parça: {ad}", { ad: h ? kisalt(ozet(h, b), 50) : c ? c.ad : s.hedef }) }, c ? { capraz: s.hedef } : {})); }
					else if (s.tur === "secenek") ekle(Object.assign(ortak, { tur: "secenek", metin: temizle(s.metin) }));
					else if (s.tur === "kosul") ekle(Object.assign(ortak, { tur: "kosul", metin: s.kosulTur === "else" ? t("Değilse") : t("Eğer {kosul}", { kosul: kosulYazisi(s.kosul, onek, etk) }) }));
					else if (s.tur === "git") ekle(Object.assign(ortak, { tur: (s.hedef === "END" || s.hedef === "END!") ? "son" : "bag", metin: (s.hedef === "END" || s.hedef === "END!") ? t("Konuşma biter") : s.hedef }));
					else if (s.tur === "degisken") ekle(Object.assign(ortak, { tur: "islem", metin: `${etk.has(s.ad) ? etk.get(s.ad).etiket : s.ad.replace(/_/g, " ")}: ${s.deger === "true" ? t("evet") : s.deger === "false" ? t("hayır") : s.deger}` }));
					else if (s.tur === "komut") ekle(Object.assign(ortak, { tur: "islem", metin: `${s.ad}(${s.argumanlar.map(C.degerOku).join(", ")})` }));
					govde(x.cocuklar, ic + 1);
				}
			})(n.govde, 0);
			const cik = cikislar(n);
			const etiketli = cik.length > 1 || (cik[0] && (cik[0].p.tur === "secenek" || cik[0].p.tur === "kosul"));
			for (const { p, h } of cik) {
				let dd = d;
				if (etiketli) {
					const metin = p.tur === "secenek" ? temizle(p.etiket) : p.tur === "kosul" ? (p.kosulTur === "else" ? t("Değilse") : t("Eğer {kosul}", { kosul: kosulYazisi(p.etiket, onek, etk) })) : p.tur === "degilse_yok" ? t("Değilse") : t("Sonra");
					ekle({ derinlik: d + 1, tur: p.tur === "secenek" ? "secenek" : "kosul", metin, satir: p.satir, dugum: n.ad });
					dd = d + 1;
				}
				if (p.hedef === "END" || p.hedef === "END!") { ekle({ derinlik: dd + (etiketli ? 1 : 0), tur: "son", metin: t("Konuşma biter"), dugum: n.ad }); continue; }
				const c = !h && p.hedef.includes("/") && ayar && ayar.caprazBul && ayar.caprazBul(p.hedef);
				if (c) { ekle({ derinlik: dd + (etiketli ? 1 : 0), tur: "bag", metin: t("Devamı: {ad}", { ad: c.ad }), capraz: p.hedef, dugum: n.ad }); continue; }
				if (!h) { ekle({ derinlik: dd + (etiketli ? 1 : 0), tur: "bag", metin: t("\"{ad}\" bulunamadı", { ad: p.hedef }), dugum: n.ad }); continue; }
				const altina = ebeveyn.get(h) === n && !yazildi.has(h) && !geriBag.has(n.ad + ">" + h.ad) && gelenler.get(h).length <= 1;
				if (altina) yaz(h, etiketli ? dd + 1 : dd);
				else ekle({ derinlik: dd + (etiketli ? 1 : 0), tur: "bag", metin: kisalt(ozet(h, b), 60), hedef: h.ad, dugum: n.ad });
			}
			// Bu düğümün altında birleşen yollar
			for (const m of dugumler) {
				if (ebeveyn.get(m) === n && !yazildi.has(m) && gelenler.get(m).length > 1) {
					ekle({ derinlik: d, tur: "bilgi", metin: t("Yollar burada birleşir"), dugum: m.ad });
					yaz(m, d);
				}
			}
		};
		kokler.forEach((r, k) => {
			if (yazildi.has(r)) return;
			const giris = C.girisEtiketi(b, r.baslikSatiri);
			if (giris) ekle({ derinlik: 0, tur: "bilgi", metin: t("Giriş: {ad}", { ad: giris }), dugum: r.ad });
			else if (k > 0) ekle({ derinlik: 0, tur: "bilgi", metin: t("Ayrı bir başlangıç"), dugum: r.ad });
			yaz(r, 0);
		});
		for (const n of dugumler) if (!yazildi.has(n)) { ekle({ derinlik: 0, tur: "bilgi", metin: t("Ayrı bir parça"), dugum: n.ad }); yaz(n, 0); }
		return cikti;
	}

	return { dalSatirlari, kosulYazisi, temizle };
});
