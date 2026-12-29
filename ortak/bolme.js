/*
 * Diyaloğu bölme ve birleştirme.
 *
 * bol(): bir satırdan sonrası yeni bir diyaloğa taşınır. İlk diyalog "=> yeni_diyalog/dugum" ile oraya bağlanır.
 * Yalnız oradan ulaşılan düğümler taşınır; başka yerden de gelinen düğümler yerinde kalır ve ikinci
 * diyalogdan onlara geri bağlanılır. Konuşmanın akışı değişmez.
 * birlestir(): bunun tersi.
 *
 * Diyaloglar arası hedef: "<diyalog adının sade hâli>/<düğüm>" (ör. diyalog_2/baslangic_devam).
 */
(function (kok, kur) {
	if (typeof module === "object" && module.exports) module.exports = kur(require("./cekirdek.js"));
	else kok.Bolme = kur(kok.DiyalogCekirdek);
})(typeof self !== "undefined" ? self : this, function (C) {
	"use strict";
	const sade = (ad) => C.tanimlayici(ad || "diyalog");
	const bitis = (h) => h === "END" || h === "END!";

	/** "diyalog_2/dugum" → { id, ad, dugum }; öyle bir diyalog ya da düğüm yoksa null. */
	function hedefCoz(hedef, bolumler) {
		const i = String(hedef || "").indexOf("/");
		if (i <= 0) return null;
		const dugum = hedef.slice(i + 1), ad = sade(hedef.slice(0, i));
		const b = bolumler.find((x) => sade(x.ad) === ad);
		return b && C.basliklar(C.belgeOku(b.metin || "")).includes(dugum) ? { id: b.id, ad: b.ad, dugum } : null;
	}

	/** Satırdaki atlamaların hedefini değiştirir: fn(hedef) → yeni hedef. Dönüş: değişti mi. */
	function satirHedefi(s, fn) {
		if (s.tur === "git" || s.tur === "cagir") {
			const y = fn(s.hedef);
			if (y === s.hedef) return false;
			C.satirGuncelle(s, { hedef: y });
			return true;
		}
		if (s.tur !== "secenek") return false;
		const y = s.metin.replace(/(=><? )([^[\]]*?)(\s*(?:$|(?=\[)))/g, (_x, a, h, c) => a + fn(h.trim()) + c);
		if (y === s.metin) return false;
		C.satirGuncelle(s, { metin: y });
		return true;
	}

	/** Metindeki bütün atlamaların hedefini değiştirir. */
	function hedefleriCevir(metin, ayar, fn) {
		const b = C.belgeOku(metin, ayar);
		let n = 0;
		for (const s of b.satirlar) if (satirHedefi(s, fn)) n++;
		return n ? C.belgeYaz(b) : metin;
	}

	/** Diyaloğun adı değişince ona gelen bağlantılar. */
	const adDegisti = (metin, ayar, eski, yeni) => hedefleriCevir(metin, ayar, (h) => (h.includes("/") && sade(h.slice(0, h.indexOf("/"))) === sade(eski) ? sade(yeni) + h.slice(h.indexOf("/")) : h));

	/** Başka diyaloglara giden bağlantılar: [{ hedef, satir }] */
	function caprazlar(metin, ayar) {
		const a = [];
		C.belgeOku(metin || "", ayar).satirlar.forEach((s, satir) => {
			const h = s.tur === "git" || s.tur === "cagir" ? [s.hedef] : s.tur === "secenek" ? C.satirIciAtlamalar(s.metin) : [];
			for (const x of h) if (x.includes("/") && !x.includes("{{")) a.push({ hedef: x, satir, tur: s.tur });
		});
		return a;
	}

	const gidilenler = (n) => [...n.portlar, ...n.icBaglantilar].map((p) => p.hedef);
	const hepsiniSabitle = (b, ayar) => { for (const n of C.grafKur(b).dugumler) C.akisiSabitle(b, n.ad, ayar); };
	const ithalat = (s) => s.tur === "ham" && /^\s*import\s.*\sas\s+(\S+)\s*$/.exec(s.ham);

	/** Satır bölme yeri olabilir mi: null ya da neden ("yer", "grup"). */
	function engel(b, i) {
		const L = b.satirlar, s = L[i];
		if (!s || ["bos", "baslik", "git"].includes(s.tur)) return "yer";
		if (s.tur === "kosul" && s.kosulTur !== "if") return "grup";
		if (s.tur === "secenek") {
			let k = i - 1;
			while (k >= 0 && (L[k].tur === "bos" || L[k].tur === "yorum" || L[k].girinti > s.girinti)) k--;
			if (k >= 0 && L[k].tur === "secenek" && L[k].girinti === s.girinti) return "grup";
		}
		return null;
	}

	/**
	 * metin: bölünecek diyalog, satir: taşınacak ilk satır. ad / yeniAd: iki diyaloğun adları.
	 * Dönüş: { ilk, ikinci, devam: ikincinin ilk düğümü, tasinan: [düğüm adları] } ya da { hata }.
	 */
	function bol(metin, satir, ayar, { ad, yeniAd }) {
		const b = C.belgeOku(metin, ayar);
		const neden = engel(b, satir);
		if (neden) return { hata: neden };
		let s = b.satirlar[satir];
		if (s.girinti > 0) {
			// Seçeneğin ya da koşulun içinden: önce iç içe dallar ayrı düğümlere çıkar
			const n = C.grafKur(b).dugumler.find((x) => satir >= x.bas && satir < x.son);
			if (!n || !n.ad) return { hata: "ic" };
			s._iz = true;
			C.dugumlereAyir(b, ayar, n.ad);
			s = b.satirlar.find((x) => x._iz);
			for (const x of b.satirlar) delete x._iz;
			if (!s || s.girinti > 0) return { hata: "ic" };
		}
		hepsiniSabitle(b, ayar);
		const n0 = C.grafKur(b).dugumler.find((x) => { const i = b.satirlar.indexOf(s); return i >= x.bas && i < x.son; });
		if (!n0) return { hata: "yer" };
		const mevcut = new Set(C.basliklar(b));
		const kok = (n0.ad || "baslangic").replace(/_devam(_\d+)?$/, "") + "_devam";
		let devam = kok, k = 2;
		while (mevcut.has(devam)) devam = kok + "_" + k++;
		const Y = (tur, a) => C.yeniSatir(tur, a, 0, ayar);
		C.satirEkle(b, b.satirlar.indexOf(s), [Y("git", { hedef: devam }), Y("bos", {}), Y("baslik", { ad: devam })]);

		// Taşınanlar: yalnız yeni başlangıçtan ulaşılan düğümler
		const g = C.grafKur(b), bas = g.adlar.get(devam);
		const girisler = new Set(C.girisler(b).map((x) => x.ad));
		const M = new Set(), kuyruk = [bas];
		while (kuyruk.length) {
			const n = kuyruk.shift();
			if (!n || M.has(n) || n.ad === n0.ad || n === g.dugumler[0] || (n !== bas && girisler.has(n.ad))) continue;
			M.add(n);
			for (const h of gidilenler(n)) kuyruk.push(g.adlar.get(h));
		}
		for (let degisti = true; degisti;) {
			degisti = false;
			for (const m of [...M]) if (m !== bas && g.dugumler.some((x) => !M.has(x) && gidilenler(x).includes(m.ad))) { M.delete(m); degisti = true; }
		}
		const tasinan = new Set([...M].map((n) => n.ad));
		const L = b.satirlar, ikinciSatirlar = [], silinecek = new Set();
		for (const n of [bas, ...g.dugumler.filter((x) => x !== bas && M.has(x))]) {
			let son = n.son;
			for (let i = n.bas; i < n.son; i++) silinecek.add(L[i]);
			while (son > n.bas && L[son - 1].tur === "bos") son--;
			if (ikinciSatirlar.length) ikinciSatirlar.push(Y("bos", {}));
			ikinciSatirlar.push(...L.slice(n.bas, son));
		}
		for (const x of ikinciSatirlar) satirHedefi(x, (h) => (bitis(h) || h.includes("/") || h.includes("{{") || tasinan.has(h) ? h : sade(ad) + "/" + h));
		const ilkSatirlar = L.filter((x) => !silinecek.has(x));
		for (const x of ilkSatirlar) satirHedefi(x, (h) => (tasinan.has(h) ? sade(yeniAd) + "/" + h : h));
		while (ilkSatirlar.length && ilkSatirlar[ilkSatirlar.length - 1].tur === "bos") ilkSatirlar.pop();

		const yaz = (satirlar) => satirlar.map((x) => C.satirMetni(x, b.bicim)).join(b.eol) + b.eol;
		const govde = yaz(ikinciSatirlar);
		// İkinci parçanın kullandığı olay tanımları ve dosya bildirimleri onunla da gitsin
		const olaylar = C.olaylar(b), bas2 = [];
		for (const x of ilkSatirlar) { const m = ithalat(x); if (m && govde.includes(m[1] + "/")) bas2.push(C.satirMetni(x, b.bicim)); }
		for (const x of C.degiskenleriBul(govde, ayar)) if (olaylar.has(x)) bas2.push(C.satirMetni(L[olaylar.get(x).satir], b.bicim));
		return { ilk: b.bom + yaz(ilkSatirlar), ikinci: bas2.map((x) => x + b.eol).join("") + govde, devam, tasinan: [...tasinan] };
	}

	/**
	 * İkinci diyaloğu birincinin içine alır. Dönüş: { metin, harita } (harita: ikincideki düğüm → yeni adı).
	 * Birinci tek bir yoldan ikinciye geçiyorsa oradaki geçiş kalkar, cümleler yeniden art arda gelir.
	 */
	function birlestir(m1, ad1, m2, ad2, ayar) {
		const a = C.belgeOku(m1, ayar), b = C.belgeOku(m2, ayar);
		hepsiniSabitle(a, ayar); hepsiniSabitle(b, ayar);
		const mevcut = new Set(C.basliklar(a)), harita = {};
		// Başlıksız başlayan ikinci diyalog, birincinin son düğümüne yapışmasın
		const g2 = C.grafKur(b);
		if (g2.dugumler[0] && !g2.dugumler[0].ad) C.satirEkle(b, g2.dugumler[0].ogeler[0].i, [C.yeniSatir("baslik", { ad: "devam" }, 0, ayar)]);
		for (const x of C.basliklar(b)) { let y = x, n = 2; while (mevcut.has(y)) y = x + "_" + n++; mevcut.add(y); harita[x] = y; }
		const once = (h, ad) => h.includes("/") && sade(h.slice(0, h.indexOf("/"))) === sade(ad) ? h.slice(h.indexOf("/") + 1) : null;
		const gecisler = new Set();
		for (const s of b.satirlar) {
			if (s.tur === "baslik") { if (harita[s.ad] !== s.ad) C.satirGuncelle(s, { ad: harita[s.ad] }); continue; }
			satirHedefi(s, (h) => { const x = once(h, ad1), y = once(h, ad2); return x !== null ? x : y !== null ? harita[y] || y : harita[h] || h; });
		}
		for (const s of a.satirlar) satirHedefi(s, (h) => {
			const y = once(h, ad2), x = once(h, ad1);
			if (y !== null) { if (s.tur === "git") gecisler.add(s); return harita[y] || y; }
			return x !== null ? x : h;
		});
		const olaylar = C.olaylar(a), bildirimler = new Set(a.satirlar.filter(ithalat).map((s) => s.ham.trim()));
		const gelen = b.satirlar.filter((s, i) => !(s.tur === "yorum" && [...C.olaylar(b)].some(([x, o]) => o.satir === i && olaylar.has(x))) && !(ithalat(s) && bildirimler.has(s.ham.trim())));
		while (a.satirlar.length && a.satirlar[a.satirlar.length - 1].tur === "bos") a.satirlar.pop();
		a.sondaSatirSonu = true;
		C.satirEkle(a, a.satirlar.length, [C.yeniSatir("bos", {}, 0, ayar), ...gelen]);
		// Olay tanımları ve bildirimler dosyanın başında durur
		const basa = gelen.filter((s) => ithalat(s) || (s.tur === "yorum" && /^@olay:/.test(String(s.metin || "").trim())));
		if (basa.length) { a.satirlar = a.satirlar.filter((s) => !basa.includes(s)); a.satirlar.unshift(...basa); }

		for (const s of gecisler) {
			const g = C.grafKur(a), h = g.adlar.get(s.hedef), i = a.satirlar.indexOf(s);
			const n = g.dugumler.find((x) => i >= x.bas && i < x.son);
			if (!h || h.gelen !== 1 || h === n || h === g.dugumler[0] || s.girinti > 0) continue;
			if (a.satirlar[h.bas + 1] && a.satirlar[h.bas + 1].tur === "yorum" && /^@(etiket|not|giris):/.test(String(a.satirlar[h.bas + 1].metin).trim())) continue;
			const govde = a.satirlar.slice(h.bas + 1, h.son);
			while (govde.length && govde[govde.length - 1].tur === "bos") govde.pop();
			const cikan = new Set(a.satirlar.slice(h.bas, h.son));
			a.satirlar = a.satirlar.flatMap((x) => (x === s ? govde : cikan.has(x) ? [] : [x]));
		}
		while (a.satirlar.length && a.satirlar[a.satirlar.length - 1].tur === "bos") a.satirlar.pop();
		return { metin: C.belgeYaz(a), harita };
	}

	return { sade, hedefCoz, satirHedefi, hedefleriCevir, adDegisti, caprazlar, engel, bol, birlestir };
});
