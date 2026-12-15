/*
 * Tarifle ara: tam kelimeleri hatırlamasan da anlattığın olayın geçtiği yeri bulur.
 * İnternetsiz, yapay zekâsız çalışır. Kelimeler ekleriyle, yazım hatalarıyla, Türkçe harfsiz
 * yazılmış hâlleriyle de eşleşir. Sıra ve "ve, bir, sonra" gibi dolgu kelimeleri önemsizdir.
 * Bir parçanın puanı, tarifteki kelimelerin ne kadarının (nadir kelimeler daha değerli) ve
 * ne kadar yakın biçimde geçtiğine, bir de bu kelimelerin parçada birbirine yakın durmasına bağlıdır.
 */
(function (kok, kur) {
	if (typeof module === "object" && module.exports) module.exports = kur();
	else kok.TarifAra = kur();
})(typeof self !== "undefined" ? self : this, function () {
	"use strict";

	/** Küçük harfe çevirir ve Türkçe harfleri sadeleştirir: "Işığı" → "isigi". */
	function sadelestir(m) {
		return String(m)
			.replace(/[İIı]/g, "i")
			.toLocaleLowerCase("tr")
			.replace(/[şŞ]/g, "s").replace(/[çÇ]/g, "c").replace(/[ğĞ]/g, "g")
			.replace(/[öÖ]/g, "o").replace(/[üÜ]/g, "u").replace(/[âÂ]/g, "a").replace(/[îÎ]/g, "i").replace(/[ûÛ]/g, "u");
	}

	// Aramada anlam taşımayan kelimeler (sadeleştirilmiş hâlleriyle)
	const DOLGU = new Set(("ve ile veya ya da de ki mi mu bu su o bir iki biri sey seyi seyler icin gibi kadar cok daha en ama fakat " +
		"sonra once sonunda olan oldu olur olmus oluyor olarak var yok gibi diye yani hem ne neden nasil nerede kim hangi " +
		"ben sen biz siz onlar onu ona onun bana sana beni seni bize size kendi her hep hic sadece bile artik zaten " +
		"yer yerde yeri yerinde kisim kismi bolum olay olayi sahne sahnesi galiba sanirim herhalde falan filan " +
		"the a an and or of to in on at is was it that this with for").split(/\s+/));

	/** Yazıyı kelimelere ayırır: [{ k: sadeleştirilmiş kelime, bas, son }] (bas/son asıl yazıdaki yer). */
	function kelimeler(yazi) {
		const sonuc = [];
		const r = /[\p{L}\p{N}]+/gu;
		let m;
		while ((m = r.exec(yazi))) sonuc.push({ k: sadelestir(m[0]), bas: m.index, son: m.index + m[0].length });
		return sonuc;
	}

	/** Tarifin anlamlı kelimeleri (tekrarsız). */
	function tarifKelimeleri(tarif) {
		const goruldu = new Set();
		return kelimeler(tarif).map((x) => x.k).filter((k) => k.length >= 2 && !DOLGU.has(k) && !goruldu.has(k) && goruldu.add(k));
	}

	/** En fazla "sinir" kadar fark varsa Damerau–Levenshtein uzaklığı, yoksa sinir+1. */
	function uzaklik(a, b, sinir) {
		if (Math.abs(a.length - b.length) > sinir) return sinir + 1;
		const d = [];
		for (let i = 0; i <= a.length; i++) { d[i] = [i]; }
		for (let j = 0; j <= b.length; j++) d[0][j] = j;
		for (let i = 1; i <= a.length; i++) {
			let enAz = Infinity;
			for (let j = 1; j <= b.length; j++) {
				const m = a[i - 1] === b[j - 1] ? 0 : 1;
				d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + m);
				if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
				enAz = Math.min(enAz, d[i][j]);
			}
			if (enAz > sinir) return sinir + 1;
		}
		return d[a.length][b.length];
	}

	/**
	 * İki kelimenin benzerliği (0–1). Türkçe eklerle uzadığı için ortak baş çok değerlidir:
	 * "kapı" ~ "kapıyı", "koştu" ~ "koşarken". Yazım hatası da hoş görülür: "anahatr" ~ "anahtar".
	 */
	function benzerlik(t, k) {
		if (t === k) return 1;
		const kisa = Math.min(t.length, k.length);
		let ortak = 0;
		while (ortak < kisa && t[ortak] === k[ortak]) ortak++;
		// Biri ötekinin başıysa (ek almış hâli): kök ne kadar uzunsa o kadar güvenilir
		if (ortak === kisa && kisa >= 3) return kisa >= 5 ? 0.9 : kisa === 4 ? 0.85 : 0.7;
		// Kökleri ortak, ekleri farklı: "koştu" / "koşarken"
		if (ortak >= 4) return ortak >= 6 ? 0.8 : 0.7;
		if (ortak === 3 && kisa <= 5 && Math.max(t.length, k.length) <= 9) return 0.55;
		// Yazım hatası: kelimenin başı (ek hariç) bir harf farklı
		if (t.length >= 4) {
			const sinir = t.length >= 7 ? 2 : 1;
			const kb = k.slice(0, t.length + 1);
			const u = Math.min(uzaklik(t, k.slice(0, t.length), sinir), uzaklik(t, kb, sinir));
			if (u <= sinir) return u === 1 ? 0.75 : 0.6;
		}
		return 0;
	}

	/**
	 * Arar. parcalar: [{ yazi, ... }] (her biri kâğıttan bir paragraf ya da diyalogdan bir düğüm).
	 * Döner: [{ parca, puan (0–1), isaretler: [[bas, son]] }] en iyiden kötüye; zayıf olanlar elenir.
	 */
	function ara(tarif, parcalar, secenek = {}) {
		const tk = tarifKelimeleri(tarif);
		if (!tk.length) return [];
		const enAz = secenek.enAz != null ? secenek.enAz : 0.3;
		const ust = secenek.ust || 30;
		const hazir = parcalar.map((p) => ({ p, k: kelimeler(p.yazi || "") }));
		// Kelime başına en iyi benzerlik, her parça için (önbellekli)
		const onbellek = new Map();
		const benzer = (t, k) => { const a = t + "|" + k; if (!onbellek.has(a)) onbellek.set(a, benzerlik(t, k)); return onbellek.get(a); };
		const eslesme = hazir.map(({ k }) => tk.map((t) => {
			let iyi = 0, yer = [];
			for (let i = 0; i < k.length; i++) {
				const b = benzer(t, k[i].k);
				if (b > iyi) { iyi = b; yer = [i]; } else if (b === iyi && b > 0) yer.push(i);
			}
			return { iyi, yer };
		}));
		// Nadir kelime daha değerli: kaç parçada geçtiğine göre ağırlık
		const N = hazir.length;
		const agirlik = tk.map((_, j) => {
			const kac = eslesme.filter((e) => e[j].iyi >= 0.7).length;
			return Math.log(1 + (N + 1) / (kac + 0.5));
		});
		const toplamAgirlik = agirlik.reduce((a, b) => a + b, 0);
		const sonuc = [];
		hazir.forEach(({ p, k }, i) => {
			const e = eslesme[i];
			let kapsam = 0;
			e.forEach((x, j) => (kapsam += x.iyi * agirlik[j]));
			kapsam /= toplamAgirlik;
			if (kapsam <= 0) return;
			// Bulunan kelimeler birbirine yakınsa küçük bir ödül (aynı cümlede anlatılan olay)
			const yerler = e.filter((x) => x.iyi >= 0.55).map((x) => x.yer[0]).sort((a, b) => a - b);
			let yakinlik = 0;
			if (yerler.length >= 2) {
				const yayilim = yerler[yerler.length - 1] - yerler[0] + 1;
				yakinlik = Math.min(1, (yerler.length * 2) / yayilim);
			}
			// Çok uzun parçalar her şeyi içerir: hafifçe cezalandır
			const uzunluk = 1 / (1 + Math.max(0, k.length - 60) / 300);
			const puan = Math.min(1, kapsam * (0.85 + 0.15 * yakinlik) * uzunluk);
			if (puan < enAz) return;
			const isaretler = [];
			e.forEach((x) => { if (x.iyi >= 0.55) for (const y of x.yer) isaretler.push([k[y].bas, k[y].son]); });
			isaretler.sort((a, b) => a[0] - b[0]);
			sonuc.push({ parca: p, puan, isaretler });
		});
		sonuc.sort((a, b) => b.puan - a.puan);
		return sonuc.slice(0, ust);
	}

	/** Sonuç için kısa bir görünüm: ilk işaretin çevresi. Döner: { yazi, isaretler } (kısaltılmış yazıya göre). */
	function ozetle(yazi, isaretler, uzunluk = 160) {
		if (yazi.length <= uzunluk) return { yazi, isaretler, basta: false, sonda: false };
		const ilk = isaretler.length ? isaretler[0][0] : 0;
		let bas = Math.max(0, ilk - Math.floor(uzunluk / 3));
		const bosluk = yazi.lastIndexOf(" ", bas);
		if (bas > 0 && bosluk > bas - 20) bas = bosluk + 1;
		const son = Math.min(yazi.length, bas + uzunluk);
		return {
			yazi: yazi.slice(bas, son),
			isaretler: isaretler.filter(([x, y]) => x >= bas && y <= son).map(([x, y]) => [x - bas, y - bas]),
			basta: bas > 0, sonda: son < yazi.length,
		};
	}

	return { ara, ozetle, sadelestir, tarifKelimeleri, benzerlik, kelimeler };
});
