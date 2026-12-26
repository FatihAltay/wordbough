/*
 * Bütün belgeye bakan araçlar: sorun listesi, istatistik, kullanılan portreler, geliştirici özeti.
 * bolumler = [{ id, ad, metin }] (kâğıttaki sırayla). Hiçbir şeye yazmaz.
 */
(function (kok, kur) {
	if (typeof module === "object" && module.exports) module.exports = kur(require("./cekirdek.js"), require("./bolme.js"));
	else kok.Kontrol = kur(kok.DiyalogCekirdek, kok.Bolme);
})(typeof self !== "undefined" ? self : this, function (C, B) {
	"use strict";
	const t = C.ceviri_;
	const NOT_KALAN = /^(kamera|hareket|efekt|ses|bekle):\s*(.+)$/i;

	/** Uyarıların bütün belgeyi bilmesi için ayara eklenenler. kendiListesi: yazarın yazdığı karakterler. */
	function belgeBilgisi(bolumler, ayar, kendiListesi, karakterListesiVar) {
		const karakterSayilari = new Map((kendiListesi || []).map((k) => [k, { sayi: 0, kendi: true }]));
		const atananlar = new Set();
		for (const b of bolumler) for (const s of C.belgeOku(b.metin || "", ayar).satirlar) {
			if (s.tur === "konusma") { const k = karakterSayilari.get(s.ad); if (k) k.sayi++; else karakterSayilari.set(s.ad, { sayi: 1 }); }
			else if (s.tur === "degisken") atananlar.add(s.ad);
		}
		return { karakterSayilari, karakterListesiVar: !!karakterListesiVar, atananlar, caprazBul: (h) => B.hedefCoz(h, bolumler) };
	}

	/** Bütün diyalogların uyarıları: [{ id, ad, satir, dugum, seviye, mesaj }], önce hatalar. */
	function sorunlar(bolumler, ayar) {
		const liste = [], kimlikler = new Map(), adlar = new Map();
		for (const b of bolumler) {
			const belge = C.belgeOku(b.metin || "", ayar), g = C.grafKur(belge);
			const ekle = (u) => { const n = g.dugumler.find((x) => u.satir >= x.bas && u.satir < x.son); liste.push(Object.assign({ id: b.id, ad: b.ad, dugum: n ? n.ad || "" : "" }, u)); };
			for (const u of C.incele(belge, ayar)) ekle(u);
			const sade = C.tanimlayici(b.ad || "diyalog");
			if (adlar.has(sade)) ekle({ satir: 0, seviye: "uyari", mesaj: t("“{ad}” adı “{oteki}” adıyla karışıyor. Dosyalarda ve diyaloglar arası geçişlerde aynı sayılırlar; birinin adını değiştir.", { ad: b.ad, oteki: adlar.get(sade) }) });
			else adlar.set(sade, b.ad);
			const buradakiler = new Set();
			belge.satirlar.forEach((s, i) => {
				if (s.tur === "yorum") {
					const m = NOT_KALAN.exec(String(s.metin || "").trim());
					if (m) ekle({ satir: i, seviye: "bilgi", mesaj: t("“{metin}” oyuna not olarak gider. Komut olması için Ayarlar > Cutscene komutları'na ekle.", { metin: m[2] }) });
				}
				if (!["konusma", "anlatici", "secenek"].includes(s.tur)) return;
				const k = /\[ID:([^\]]+)\]/.exec(s.metin || "");
				if (!k || buradakiler.has(k[1])) return; // aynı diyalogdaki tekrarı incele() söyler
				buradakiler.add(k[1]);
				if (kimlikler.has(k[1])) ekle({ satir: i, seviye: "uyari", mesaj: t("Çeviri kimliği “{ad}” diyaloğundaki bir satırla aynı ({k}).", { ad: kimlikler.get(k[1]), k: k[1] }) });
				else kimlikler.set(k[1], b.ad);
			});
		}
		const sira = { hata: 0, uyari: 1, bilgi: 2 };
		return liste.map((x, i) => [x, i]).sort((a, b) => sira[a[0].seviye] - sira[b[0].seviye] || a[1] - b[1]).map((x) => x[0]);
	}

	const kelimeSay = (m) => (String(m || "").match(/[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*/gu) || []).length;

	/** Kelime ve satır sayıları, karakter başına replikler, tahmini süre (saniye). */
	function istatistik(bolumler, kagitYazisi, ayar) {
		const s = { kagitKelime: kelimeSay(kagitYazisi), diyalog: bolumler.length, satir: 0, kelime: 0, secenek: 0, sure: 0, karakterler: [] };
		const kisiler = new Map();
		for (const b of bolumler) for (const x of C.belgeOku(b.metin || "", ayar).satirlar) {
			if (!["konusma", "anlatici", "secenek"].includes(x.tur)) continue;
			const n = kelimeSay(C.gorunenYazi(x.metin));
			if (x.tur === "secenek") { s.secenek++; continue; }
			if (!n) continue;
			s.satir++; s.kelime += n;
			const ad = x.tur === "konusma" ? x.ad : "";
			const k = kisiler.get(ad) || { ad, satir: 0, kelime: 0 };
			k.satir++; k.kelime += n;
			kisiler.set(ad, k);
		}
		s.karakterler = [...kisiler.values()].sort((a, b) => b.satir - a.satir || b.kelime - a.kelime);
		s.sure = Math.round(s.kelime / 3 + s.satir + s.kagitKelime / 3.3); // oyuncu okuma hızı: saniyede 3 kelime, satır başına 1 sn geçiş
		return s;
	}

	/** Bir karakterin bütün replikleri: [{ id, ad, satir, metin }] (ad "": anlatıcı). */
	function replikler(bolumler, karakter, ayar) {
		const a = [];
		for (const b of bolumler) C.belgeOku(b.metin || "", ayar).satirlar.forEach((s, satir) => {
			if ((karakter ? s.tur === "konusma" && s.ad === karakter : s.tur === "anlatici") && C.gorunenYazi(s.metin)) a.push({ id: b.id, ad: b.ad, satir, metin: C.gorunenYazi(s.metin) });
		});
		return a;
	}

	/** Diyalogların istediği portre dosyaları: [{ karakter, ifade, dosya, id, satir }] (ilk geçtiği yerle). */
	function portreler(bolumler, ayar) {
		const m = new Map();
		for (const b of bolumler) C.belgeOku(b.metin || "", ayar).satirlar.forEach((s, satir) => {
			if (s.tur !== "konusma" || /\{\{/.test(s.ad)) return;
			const ifade = (s.ifade || "normal").split(",")[0].trim(), dosya = `${C.dosyaAdi(s.ad)}_${ifade}.png`;
			if (!m.has(dosya)) m.set(dosya, { karakter: s.ad, ifade, dosya, id: b.id, satir });
		});
		return [...m.values()];
	}

	/** Geliştiriciye tek sayfa: girişler, olaylar, değişkenler, komutlar, karakterler (düz metin). */
	function gelistiriciOzeti(baslik, bolumler, ayar) {
		const onek = (ayar.degisken_oneki || "hikaye") + ".";
		const s = [baslik, "=".repeat(Math.max(4, baslik.length)), ""];
		const bolum = (ad, satirlar) => { s.push(ad, "-".repeat(ad.length), ...(satirlar.length ? satirlar : [t("(yok)")]), ""); };
		const girisler = [], komutlar = new Map(), kisiler = new Map(), atanan = new Map(), okunan = new Set(), olaylar = new Map(), notlar = [];
		for (const b of bolumler) {
			const bl = C.belgeOku(b.metin || "", ayar);
			for (const g of C.girisler(bl)) girisler.push(`${b.ad}: ${g.ad}${g.etiket ? "  (" + g.etiket + ")" : ""}`);
			for (const [ad, o] of C.olaylar(bl)) if (!olaylar.has(ad)) olaylar.set(ad, o);
			for (const x of C.degiskenleriBul(b.metin || "", ayar)) okunan.add(x);
			for (const x of bl.satirlar) {
				if (x.tur === "komut") { const k = komutlar.get(x.ad) || { sayi: 0, arg: new Set(), ornek: C.satirMetni(x, bl.bicim).trim().replace(/^\$>\s*/, "") }; k.sayi++; k.arg.add(x.argumanlar.length); komutlar.set(x.ad, k); }
				if (x.tur === "konusma") { const k = kisiler.get(x.ad) || new Set(); k.add(x.ifade || "normal"); kisiler.set(x.ad, k); }
				if (x.tur === "degisken") atanan.set(x.ad, x.islem ? "0" : x.deger);
				const n = x.tur === "yorum" && NOT_KALAN.exec(String(x.metin || "").trim());
				if (n) notlar.push(`${b.ad}: ${n[1]}: ${n[2]}`);
			}
		}
		const etiket = (ad) => (olaylar.has(ad) ? "  (" + olaylar.get(ad).etiket + ")" : "");
		bolum(t("Konuşmaların başladığı yerler"), girisler);
		bolum(t("Oyunun kendisinin ayarlaması gerekenler"), [...okunan].filter((x) => (olaylar.has(x) && olaylar.get(x).oyun) || !atanan.has(x)).map((x) => onek + x + etiket(x)));
		bolum(t("Diyalogların ayarladıkları"), [...atanan].map(([x]) => onek + x + etiket(x)));
		const tanimli = new Set((ayar.komutlar || []).map((k) => k.ad));
		bolum(t("Kullanılan komutlar"), [...komutlar].map(([ad, k]) => `${k.ornek}  ×${k.sayi}${tanimli.has(ad) ? "" : "  " + t("(ayarlarda tanımlı değil)")}`));
		bolum(t("Karakterler ve ifadeleri"), [...kisiler].map(([ad, k]) => `${ad}: ${[...k].join(", ")}`));
		if (notlar.length) bolum(t("Oyunda karşılığı olmayan cutscene satırları"), notlar);
		return s.join("\r\n").trimEnd() + "\r\n";
	}

	return { belgeBilgisi, sorunlar, istatistik, replikler, portreler, gelistiriciOzeti, kelimeSay, NOT_KALAN };
});
