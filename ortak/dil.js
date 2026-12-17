/*
 * Arayüz dili. Yazılar kodda Türkçe yazılır ve t("…") ile sarılır; başka bir dil seçiliyse
 * ortak/diller/<kod>.js sözlüğündeki karşılığı gösterilir (yoksa Türkçesi). Değişkenler {ad} ile:
 *   t("Kaydedildi {saat}", { saat: "21:30" })
 * Yeni dil eklemek: ortak/diller/en.js'i kopyala, çevir, Dil.sozlukEkle("kod", "Ad", {...}) ile kaydet,
 * arayuz/index.html'e <script> satırını ve ana/ana.js'teki require satırını ekle.
 */
(function (kok, kur) {
	if (typeof module === "object" && module.exports) module.exports = kur();
	else kok.Dil = kur();
})(typeof self !== "undefined" ? self : this, function () {
	"use strict";

	const SOZLUKLER = { tr: { ad: "Türkçe", sozluk: {} } };
	let etkin = "tr";

	function sozlukEkle(kod, ad, sozluk) {
		SOZLUKLER[kod] = { ad, sozluk };
	}

	function ayarla(kod) {
		etkin = SOZLUKLER[kod] ? kod : "tr";
		return etkin;
	}

	/** İşletim sisteminin diline göre öneri: Türkçe değilse İngilizce. */
	function oner(yerel) {
		const k = String(yerel || "").toLowerCase().split(/[-_]/)[0];
		return SOZLUKLER[k] ? k : "en";
	}

	function t(metin, degerler) {
		let s = (etkin !== "tr" && SOZLUKLER[etkin].sozluk[metin]) || metin;
		if (degerler) s = s.replace(/\{(\w+)\}/g, (m, k) => (k in degerler ? String(degerler[k]) : m));
		return s;
	}

	// {ad} içeren anahtarlar kalıptır: ekranda çıkmış hâllerini (değerler doldurulmuş) tanır.
	const kaliplar = {};
	function kaliplariHazirla() {
		if (kaliplar[etkin]) return kaliplar[etkin];
		const liste = [];
		for (const [anahtar, karsilik] of Object.entries(SOZLUKLER[etkin].sozluk)) {
			if (!/\{\w+\}/.test(anahtar)) continue;
			const adlar = [];
			const kalip = anahtar.split(/(\{\w+\})/).map((p) => {
				const m = /^\{(\w+)\}$/.exec(p);
				if (m) { adlar.push(m[1]); return "([\\s\\S]*?)"; }
				return p.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
			}).join("");
			liste.push({ re: new RegExp("^" + kalip + "$"), adlar, karsilik, uzunluk: anahtar.length });
		}
		liste.sort((x, y) => y.uzunluk - x.uzunluk);
		return (kaliplar[etkin] = liste);
	}

	/** Ekranda görünen hazır bir metni çevirir: önce birebir, sonra kalıplarla. Bulamazsa aynen döner. */
	function metniCevir(metin) {
		if (etkin === "tr" || !metin) return metin;
		const sozluk = SOZLUKLER[etkin].sozluk;
		const bas = metin.match(/^\s*/)[0], son = metin.match(/\s*$/)[0];
		const m = metin.trim();
		if (!m) return metin;
		if (sozluk[m]) return bas + sozluk[m] + son;
		for (const k of kaliplariHazirla()) {
			const e = k.re.exec(m);
			if (!e) continue;
			const d = {};
			k.adlar.forEach((ad, i) => (d[ad] = metniCevir(e[i + 1])));
			return bas + k.karsilik.replace(/\{(\w+)\}/g, (x, ad) => (ad in d ? d[ad] : x)) + son;
		}
		return metin;
	}

	/**
	 * Bir bölgedeki arayüz yazılarını çevirir ve sonradan eklenenleri de izler.
	 * atla: kullanıcının kendi yazdıklarının bulunduğu öğeler (CSS seçici); onlara dokunulmaz.
	 */
	function izle(kok, atla) {
		if (etkin === "tr" || typeof document === "undefined") return;
		const atlanir = (e) => e && e.closest && atla && e.closest(atla);
		const oznitelik = (e) => {
			for (const a of ["title", "placeholder", "aria-label", "label"]) {
				const v = e.getAttribute && e.getAttribute(a);
				if (v) { const y = metniCevir(v); if (y !== v) e.setAttribute(a, y); }
			}
		};
		const dugum = (n) => {
			if (n.nodeType === 3) {
				if (atlanir(n.parentElement)) return;
				const y = metniCevir(n.textContent);
				if (y !== n.textContent) n.textContent = y;
			} else if (n.nodeType === 1) {
				if (atlanir(n)) return;
				oznitelik(n);
				for (const c of n.childNodes) dugum(c);
			}
		};
		dugum(kok);
		new MutationObserver((kayitlar) => {
			for (const k of kayitlar) {
				if (k.type === "childList") k.addedNodes.forEach(dugum);
				else if (k.type === "characterData") dugum(k.target);
				else if (k.type === "attributes" && !atlanir(k.target)) oznitelik(k.target);
			}
		}).observe(kok, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ["title", "placeholder", "aria-label", "label"] });
	}

	const diller = () => Object.entries(SOZLUKLER).map(([kod, d]) => ({ kod, ad: d.ad }));
	const kod = () => etkin;

	return { sozlukEkle, ayarla, oner, t, metniCevir, izle, diller, kod, SOZLUKLER };
});
