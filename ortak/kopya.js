/*
 * Düğüm kopyalama ve yapıştırma.
 *
 * kopyala(): bir düğümü, istenirse devamıyla birlikte, diyalogdan bağımsız bir parçaya çevirir.
 * yapistir(): parçayı bir diyaloğa ekler. Adlar çakışmaz, kopyaların arasındaki bağlar kopyalara bağlanır.
 * Aynı diyalogda parçanın dışına giden bağlar eski yerlerine gider; başka diyalogda orada konuşma biter.
 */
(function (kok, kur) {
	if (typeof module === "object" && module.exports) module.exports = kur(require("./cekirdek.js"), require("./bolme.js"), require("./etiketler.js"));
	else kok.Kopya = kur(kok.DiyalogCekirdek, kok.Bolme, kok.DugumEtiketleri);
})(typeof self !== "undefined" ? self : this, function (C, B, E) {
	"use strict";
	const KIMLIK = /\s*\[ID:[^\]]*\]/g;
	const bitis = (h) => h === "END" || h === "END!";
	const yorum = (s, desen) => s.tur === "yorum" && desen.test(String(s.metin || "").trim());
	const ithalat = (s) => s.tur === "ham" && /^\s*import\s.*\sas\s+(\S+)\s*$/.exec(s.ham);
	const gidilenler = (n) => [...n.portlar, ...n.icBaglantilar].map((p) => p.hedef);
	const bul = (g, ad) => g.dugumler.find((x) => (x.ad || "") === (ad || ""));

	/** Baştan başlayıp yasak düğüme hiç girmeden ulaşılanlar. */
	function ulasilan(g, baslar, yasak) {
		const M = new Set(), kuyruk = [...baslar];
		while (kuyruk.length) {
			const n = kuyruk.shift();
			if (!n || n === yasak || M.has(n)) continue;
			M.add(n);
			for (const h of gidilenler(n)) kuyruk.push(g.adlar.get(h));
		}
		return M;
	}

	/**
	 * Düğüm ve devamı. Konuşma geriye, bu düğüme gelirken geçilmesi şart olan bir düğüme dönüyorsa
	 * orada durulur: geri dönüş devam değildir.
	 */
	function devami(b, g, n) {
		const girisler = C.girisler(b).map((x) => g.adlar.get(x.ad));
		const baslar = [g.dugumler[0], ...girisler, ...g.dugumler.filter((x) => x.gelen === 0)];
		const once = (x) => x !== n && !baslar.includes(n) && ulasilan(g, baslar).has(n) && !ulasilan(g, baslar, x).has(n);
		const M = new Set(), kuyruk = [n];
		while (kuyruk.length) {
			const x = kuyruk.shift();
			if (!x || M.has(x) || once(x)) continue;
			M.add(x);
			for (const h of gidilenler(x)) kuyruk.push(g.adlar.get(h));
		}
		return [...M];
	}

	/** Dönüş: { dugumler: [{ ad, satirlar }], olaylar, bildirimler, kisiler, devamiVar } ya da null. İlki kopyalanan düğümdür. */
	function kopyala(metin, ad, ayar, devamiyla) {
		const b = C.belgeOku(metin, ayar);
		for (const x of C.grafKur(b).dugumler) C.akisiSabitle(b, x.ad, ayar);
		const g = C.grafKur(b), n = bul(g, ad), L = b.satirlar;
		if (!n) return null;
		const secilen = devamiyla ? devami(b, g, n) : [n];
		const dugumler = secilen.map((x) => {
			let satirlar = L.slice(x.ad ? x.bas + 1 : x.bas, x.son);
			if (!x.ad) satirlar = satirlar.filter((s) => !yorum(s, /^@olay:/) && !/^\s*(import|using)\s/.test(s.tur === "ham" ? s.ham : ""));
			while (satirlar.length && satirlar[satirlar.length - 1].tur === "bos") satirlar.pop();
			// Kopyanın satırları yeni satırlardır: çeviri kimlikleri taşınmaz
			return { ad: x.ad || "", satirlar: satirlar.map((s) => C.satirMetni(s, b.bicim).replace(KIMLIK, "")) };
		});
		const govde = dugumler.flatMap((x) => x.satirlar).join("\n"), tanimlar = C.olaylar(b);
		return {
			dugumler,
			olaylar: C.degiskenleriBul(govde, ayar).filter((x) => tanimlar.has(x)).map((x) => ({ ad: x, etiket: tanimlar.get(x).etiket, oyun: tanimlar.get(x).oyun })),
			bildirimler: L.filter((s) => ithalat(s) && govde.includes(ithalat(s)[1] + "/")).map((s) => s.ham.trim()),
			kisiler: [...new Set(secilen.flatMap((x) => L.slice(x.bas, x.son)).filter((s) => s.tur === "konusma").map((s) => s.ad))],
			devamiVar: gidilenler(n).some((h) => g.adlar.has(h) && h !== n.ad),
		};
	}

	/** Henüz bir şey yazılmamış düğüm: yalnız boş cümle var, konuşma orada bitiyor. */
	function bosMu(b, n) {
		return !!n && !!n.ad && n.portlar.length === 1 && bitis(n.portlar[0].hedef) && !n.icBaglantilar.length
			&& b.satirlar.slice(n.bas + 1, n.son).every((s) => s.tur === "bos" || s.tur === "git" || yorum(s, /^@(etiket|not|giris):/) || C.cumlesiz(s));
	}

	/**
	 * doldur: içine yapıştırılacak boş düğüm (adı ve ona gelen bağlar kalır).
	 * ayniDiyalog: parça bu diyalogdan mı kopyalandı. kullanilan: belgedeki değişken adları.
	 * Dönüş: { metin, adlar: kopyaların adları (sırayla), kopan: hedefi burada olmayan bağ sayısı }.
	 */
	function yapistir(metin, parca, ayar, { doldur, ayniDiyalog, kullanilan } = {}) {
		const b = C.belgeOku(metin, ayar);
		const sonDugum = C.grafKur(b).dugumler.filter((x) => x.ad).pop();
		if (sonDugum) C.akisiSabitle(b, sonDugum.ad, ayar);
		const eskiler = new Set(C.basliklar(b)), mevcut = new Set(eskiler), harita = new Map(), adlar = [];
		parca.dugumler.forEach((x, k) => {
			let yeni = k === 0 && doldur ? doldur : x.ad || "dal_1", n = 2;
			if (!(k === 0 && doldur) && mevcut.has(yeni)) {
				const kok = yeni.replace(/_kopya(_\d+)?$/, "") + "_kopya";
				for (yeni = kok; mevcut.has(yeni);) yeni = kok + "_" + n++;
			}
			mevcut.add(yeni); harita.set(x.ad, yeni); adlar.push(yeni);
		});

		// Bir kerelik seçenekler kopyada kendi işaretini kullanır: birinde seçilen ötekinde kapanmaz
		const onek = (ayar.degisken_oneki || "hikaye") + ".";
		const dolu = new Set([...(kullanilan || []), ...C.degiskenleriBul(metin, ayar)]);
		const govde = parca.dugumler.flatMap((x) => x.satirlar).join("\n"), isaretler = new Map();
		for (const ad of C.degiskenleriBul(govde, ayar)) {
			if (!/^secildi_/.test(ad) || !dolu.has(ad)) continue;
			const kok = ad.replace(/_\d+$/, "");
			let yeni, n = 2;
			do yeni = kok + "_" + n++; while (dolu.has(yeni));
			dolu.add(yeni); isaretler.set(onek + ad, onek + yeni);
		}
		const isaretle = (m) => (isaretler.size ? m.replace(/[\p{L}\p{N}_]+\.secildi_[A-Za-z0-9_]+/gu, (x) => isaretler.get(x) || x) : m);

		let kopan = 0;
		const hedef = (h) => {
			if (bitis(h) || h.includes("{{")) return h;
			if (h.includes("/")) { if (!ayar.caprazBul || ayar.caprazBul(h) || parca.bildirimler.length) return h; }
			else if (harita.has(h)) return harita.get(h);
			else if (ayniDiyalog && eskiler.has(h) && h !== doldur) return h;
			kopan++;
			return "END";
		};
		const girisler = new Set(C.girisler(b).filter((x) => x.isaretli).map((x) => x.etiket));
		const satirlar = (x) => {
			const a = [];
			for (const m of x.satirlar) {
				const s = C.satirCozumle(isaretle(m), ayar);
				s.sonu = "";
				if (yorum(s, /^@giris:/) && girisler.has(String(s.metin).trim().slice(7).trim() || x.ad)) continue;
				B.satirHedefi(s, hedef);
				if (s.tur === "cagir" && bitis(s.hedef)) continue; // ortak parça burada yok: konuşma onsuz sürer
				if (s.tur === "secenek" && /=>< END/.test(s.metin)) C.satirGuncelle(s, { metin: s.metin.replace(/=>< (END!?)/g, "=> $1") });
				a.push(s);
			}
			return a;
		};
		const Y = (tur, a) => C.yeniSatir(tur, a, 0, ayar);
		parca.dugumler.forEach((x, k) => {
			if (k > 0 || !doldur) {
				if (b.satirlar.length && !b.sondaSatirSonu) b.sondaSatirSonu = true;
				const once = b.satirlar.length && b.satirlar[b.satirlar.length - 1].tur !== "bos" ? [Y("bos", {})] : [];
				C.satirEkle(b, b.satirlar.length, [...once, Y("baslik", { ad: adlar[k] }), ...satirlar(x)]);
				return;
			}
			const n = C.grafKur(b).adlar.get(doldur), eski = E.oku(b, n.bas);
			let son = n.son;
			while (son > n.bas + 1 && b.satirlar[son - 1].tur === "bos") son--;
			b.satirlar.splice(n.bas + 1, son - n.bas - 1);
			C.satirEkle(b, n.bas + 1, satirlar(x));
			const yeni = E.oku(b, n.bas), geri = {};
			if (eski.giris) geri.giris = eski.giris;
			for (const alan of ["etiket", "not"]) if (eski[alan] && !yeni[alan]) geri[alan] = eski[alan];
			E.yaz(C, b, n.bas, geri, ayar);
		});
		const bildirimler = new Set(b.satirlar.filter(ithalat).map((s) => s.ham.trim()));
		for (const o of parca.olaylar) if (!C.olaylar(b).has(o.ad)) C.olayYaz(b, o.ad, o.etiket, o.oyun, ayar);
		for (const m of parca.bildirimler) if (!bildirimler.has(m)) C.satirEkle(b, 0, [C.satirCozumle(m, ayar)]);
		return { metin: C.belgeYaz(b), adlar, kopan };
	}

	return { kopyala, yapistir, bosMu };
});
