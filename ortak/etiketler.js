/*
 * Düğüm etiketleri ve notları. Diyalog dosyasında başlığın hemen altındaki yorum satırları olarak durur:
 *
 *   ~ kapida
 *   # @etiket: taslak
 *   # @not: Ada'nın cevabı daha kısa olmalı
 *   # @giris: Kapıyı çalınca          (oyun konuşmayı bu başlıktan başlatır)
 *   Ada: ...
 *
 * Oyun motoru yorumları okumaz; dosya bozulmaz. Düğüm silinince, taşınınca, çoğaltılınca
 * etiketi de onunla gider (başlığın bloğunun içinde olduğu için).
 */
(function (kok, kur) {
	const api = kur();
	if (typeof module === "object" && module.exports) module.exports = api;
	else kok.DugumEtiketleri = api;
})(typeof self !== "undefined" ? self : this, function () {
	"use strict";

	const ALANLAR = ["etiket", "not", "giris"];
	const DESEN = /^@(etiket|not|giris):\s?(.*)$/;

	/** Hazır etiketler ve renkleri. Başka bir ad da yazılabilir; rengi addan türetilir. */
	const HAZIR = [
		{ ad: "taslak", renk: "#d9a441" },
		{ ad: "gözden geçir", renk: "#5b8def" },
		{ ad: "bitti", renk: "#4caf7a" },
		{ ad: "sorun", renk: "#d9534f" },
	];

	/** Hazır etiketler, arayüz dilinde (api.ceviri arayüzden verilir). */
	function hazirlar() {
		return HAZIR.map((h) => ({ ad: api.ceviri ? api.ceviri(h.ad) : h.ad, renk: h.renk }));
	}

	function renk(ad) {
		const h = HAZIR.find((x) => x.ad === ad) || hazirlar().find((x) => x.ad === ad);
		if (h) return h.renk;
		let x = 0;
		for (const c of String(ad)) x = (x * 31 + c.charCodeAt(0)) % 360;
		return `hsl(${x}, 45%, 55%)`;
	}

	/**
	 * Başlığın hemen altındaki yorum satırlarından etiket/not olanlar (aralarında düz yorum olabilir).
	 * Dönüş: { etiket, not, satirlar: { etiket: i, not: i }, hepsi: { etiket: [i…], not: [i…] } }.
	 * Aynı alandan birden çok satır varsa ilki geçerlidir; ötekiler düz yorum gibi görünür.
	 */
	function oku(b, baslikIndeksi) {
		const L = b.satirlar;
		const sonuc = { etiket: "", not: "", giris: "", satirlar: {}, hepsi: { etiket: [], not: [], giris: [] } };
		if (!L[baslikIndeksi] || L[baslikIndeksi].tur !== "baslik") return sonuc;
		for (let i = baslikIndeksi + 1; i < L.length && L[i].tur === "yorum"; i++) {
			const m = DESEN.exec((L[i].metin || "").trim());
			if (!m) continue;
			sonuc.hepsi[m[1]].push(i);
			if (!(m[1] in sonuc.satirlar)) { sonuc[m[1]] = m[2].trim() || (m[1] === "giris" ? L[baslikIndeksi].ad : ""); sonuc.satirlar[m[1]] = i; }
		}
		return sonuc;
	}

	/** Bu satır geçerli bir etiket/not satırı mı? (düzenleyicide ayrı satır olarak gösterilmez) */
	function etiketSatiriMi(b, i) {
		const L = b.satirlar;
		if (!L[i] || L[i].tur !== "yorum" || !DESEN.test((L[i].metin || "").trim())) return false;
		let k = i - 1;
		while (k >= 0 && L[k].tur === "yorum") k--;
		if (k < 0 || L[k].tur !== "baslik") return false;
		const x = oku(b, k);
		return x.satirlar.etiket === i || x.satirlar.not === i || x.satirlar.giris === i;
	}

	/**
	 * Etiketi/notu yazar. Boş değer o alanın bütün satırlarını siler; dolu değer ilkini günceller,
	 * aynı alandaki fazlalıkları siler. C: DiyalogCekirdek. Dokunulmayan satırlar olduğu gibi kalır.
	 */
	function yaz(C, b, baslikIndeksi, degerler, ayar) {
		for (const alan of ALANLAR) {
			if (!(alan in degerler)) continue;
			const deger = String(degerler[alan] || "").replace(/[\r\n]+/g, " ").trim();
			let simdi = oku(b, baslikIndeksi);
			// Fazlalıkları (ya da değer boşsa hepsini) sondan başa sil
			const silinecek = deger ? simdi.hepsi[alan].slice(1) : simdi.hepsi[alan].slice();
			for (const i of silinecek.reverse()) C.satirSil(b, i);
			if (!deger) continue;
			simdi = oku(b, baslikIndeksi);
			const i = simdi.satirlar[alan];
			if (i !== undefined) {
				if (simdi[alan] !== deger) C.satirGuncelle(b.satirlar[i], { metin: `@${alan}: ${deger}` });
			} else {
				// Sıra: etiket, not, giriş
				let yer = baslikIndeksi + 1;
				const once = ALANLAR.slice(0, ALANLAR.indexOf(alan)).map((a) => simdi.satirlar[a]).filter((x) => x !== undefined);
				if (once.length) yer = Math.max(...once) + 1;
				C.satirEkle(b, yer, [C.yeniSatir("yorum", { metin: `@${alan}: ${deger}` }, 0, ayar)]);
			}
		}
	}

	/** Belgedeki bütün düğümlerin etiketleri: Map(başlık adı → { etiket, not, giris }) */
	function hepsi(b) {
		const m = new Map();
		b.satirlar.forEach((s, i) => {
			if (s.tur !== "baslik") return;
			const x = oku(b, i);
			if (x.etiket || x.not || x.giris) m.set(s.ad, { etiket: x.etiket, not: x.not, giris: x.giris });
		});
		return m;
	}

	const api = { HAZIR, hazirlar, renk, oku, yaz, hepsi, etiketSatiriMi, ceviri: null };
	return api;
});
