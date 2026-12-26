/*
 * Biçim: .dialogue (Dialogue Manager eklentisinin düz metin biçimi)
 *
 * Bir biçim modülü, dosya metnini çekirdeğin satır modeline çevirir ve geri yazar.
 * Satır modeli (çekirdekte anlatılır): bos, yorum, baslik, konusma, anlatici, secenek,
 * kosul, degisken, komut, git, cagir, ham. Bu modül her satırı bu türlerden birine çevirir;
 * tanımadığı satırları "ham" olarak bırakır ki olduğu gibi geri yazılabilsin.
 *
 * Yeni bir biçim (Ink, Yarn, JSON...) eklemek için bu dosyanın yanına aynı alanları
 * veren bir modül yaz ve C.bicimKaydet() ile kaydet:
 *   kimlik, ad, uzantilar,
 *   satirCozumle(govde, ayar) → { tur, ...alanlar }   (girinti çekirdekte ayrılır)
 *   satirUret(s, girintiMetni) → metin
 *   girintiKarakteri: "\t"
 *   yeniDosya(ad, karakter) → metin
 *   incele(b, ayar, ekle)   (biçime özgü uyarılar, isteğe bağlı)
 * Satır tabanlı olmayan bir biçim belgeOku(metin, ayar) / belgeYaz(b) da verebilir.
 */
(function (kok, kur) {
	if (typeof module === "object" && module.exports) module.exports = kur;
	else kur(kok.DiyalogCekirdek);
})(typeof self !== "undefined" ? self : this, function (C) {
	"use strict";

	const BASLIK_GECERLI = /^[A-Za-z_0-9]+$/;

	function regexKacis(s) {
		return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
	}

	/** Anlatıcı metninde ": " varsa karakter adı sanılmasın diye "\: " yazılır. */
	function anlaticiKacis(metin) {
		return metin.replace(/(^|[^\\]):(?= )/g, "$1\\:");
	}

	function satirCozumle(g, ayar) {
		if (g === "") return { tur: "bos" };
		if (g.startsWith("#")) return { tur: "yorum", metin: g.slice(1).replace(/^ /, "") };
		let m;
		if ((m = /^~ (.*)$/.exec(g))) return { tur: "baslik", ad: m[1].trim() };
		if ((m = /^(if|elif) (.+?)(:?)$/.exec(g))) return { tur: "kosul", kosulTur: m[1], kosul: m[2].trim(), ikiNokta: m[3] };
		if ((m = /^else(:?)$/.exec(g))) return { tur: "kosul", kosulTur: "else", kosul: "", ikiNokta: m[1] };
		// "% cümle", "%3 cümle": art arda gelenlerden rastgele biri söylenir (sayı: ağırlık)
		if ((m = /^%(\d+(?:\.\d+)?)? (.+)$/.exec(g))) {
			const s = satirCozumle(m[2], ayar);
			if ((s.tur === "konusma" || s.tur === "anlatici") && !s.rast) return Object.assign(s, { rast: m[1] || "1" });
			return { tur: "ham" };
		}
		// "=>< ortak": o parçaya gidip geri döner
		if ((m = /^=>< ([^\[\]]+)$/.exec(g))) return { tur: "cagir", hedef: m[1].trim() };
		if (/^(if|elif|else|while|match|when|import|using|do|do!|set|%|=><|\$>>)(\s|$)/.test(g) || g.startsWith("%")) return { tur: "ham" };
		if ((m = /^\$> (.*)$/.exec(g))) {
			const ifade = m[1].trim();
			const onek = regexKacis(ayar.degisken_oneki || "hikaye");
			let d;
			// "=" ya da artırma/azaltma: += -= *= /=
			if ((d = new RegExp("^" + onek + "\\.([\\p{L}_][\\p{L}\\p{N}_]*)\\s*([-+*/]?=)(?!=)\\s*(.+)$", "u").exec(ifade)))
				return Object.assign({ tur: "degisken", ad: d[1], deger: d[3].trim(), onek: ayar.degisken_oneki || "hikaye" }, d[2] !== "=" ? { islem: d[2] } : {});
			if ((d = /^([A-Za-z_][A-Za-z_0-9]*)\((.*)\)$/.exec(ifade))) {
				const arglar = C.argumanAyir(d[2]);
				if (arglar) return { tur: "komut", ad: d[1], argumanlar: arglar };
			}
			return { tur: "ham" };
		}
		if ((m = /^=> (.*)$/.exec(g))) return { tur: "git", hedef: m[1].trim() };
		if ((m = /^- (.*)$/.exec(g))) return { tur: "secenek", metin: m[1] };
		if (g === "-" || g.startsWith("=>")) return { tur: "ham" };

		// Konuşma mı anlatıcı mı? Bu biçimde ilk ": " öncesi karakter adıdır ("\:" kaçışlıdır).
		const kacissiz = g.replace(/\\:/g, "\u0000\u0000"); // iki karakter: konumlar g ile aynı kalsın
		const i = kacissiz.indexOf(": ");
		if (i > 0) {
			const ad = g.slice(0, i).trim();
			let geri = g.slice(i + 2);
			let ifade = "";
			const t = /^\[#([^\]]*)\]\s?(.*)$/s.exec(geri);
			if (t) { ifade = t[1]; geri = t[2]; }
			return { tur: "konusma", ad: ad, ifade: ifade, metin: geri };
		}
		return { tur: "anlatici", metin: g.replace(/\\:/g, ":") };
	}

	function satirUret(s, t) {
		if (s.rast && (s.tur === "konusma" || s.tur === "anlatici")) return t + "%" + (s.rast === "1" ? "" : s.rast) + " " + satirUret(Object.assign({}, s, { rast: null }), "");
		switch (s.tur) {
			case "bos": return t.replace(/[ \t]+$/, "") === "" ? "" : t;
			case "yorum": return t + "# " + (s.metin || "");
			case "baslik": return "~ " + (s.ad || "");
			case "konusma": {
				const ifade = s.ifade ? "[#" + s.ifade + "] " : "";
				return t + (s.ad || "") + ": " + ifade + (s.metin || "");
			}
			case "anlatici": return t + anlaticiKacis(s.metin || "");
			case "secenek": return t + "- " + (s.metin || "");
			case "kosul":
				if (s.kosulTur === "else") return t + "else" + (s.ikiNokta || "");
				return t + s.kosulTur + " " + (s.kosul || "true") + (s.ikiNokta || "");
			case "degisken": return t + "$> " + (s.onek || "hikaye") + "." + (s.ad || "") + " " + (s.islem || "=") + " " + (s.deger || "true");
			case "komut": return t + "$> " + s.ad + "(" + (s.argumanlar || []).join(", ") + ")";
			case "cagir": return t + "=>< " + (s.hedef || "END");
			case "git": return t + "=> " + (s.hedef || "END");
			case "ham": return s.hamMetin !== undefined ? t + s.hamMetin : t + String(s.ham || "").replace(/^[\t ]*/, ""); // girinti değişince ham satır da kayar
		}
		return s.ham;
	}

	function yeniDosya(ad, karakter) {
		return `~ ${ad}\n${karakter}: Merhaba!\n=> END\n`;
	}

	/** Bu biçime özgü uyarılar. */
	function incele(b, ayar, ekle) {
		const karakterler = (ayar.karakterler || []).map((k) => k.toLowerCase());
		b.satirlar.forEach((s, i) => {
			if (s.bosluk && s.tur !== "bos") ekle(i, "uyari", "Girintide boşluk var. Bu biçimde girinti sadece Tab ile olur.", "bosluk");
			if (s.tur === "baslik" && s.ad && !/^\d/.test(s.ad) && !BASLIK_GECERLI.test(s.ad.replace(/\//g, "")))
				ekle(i, "hata", "Başlık adında sadece İngilizce harf, rakam ve _ olabilir (ş, ğ, ı, boşluk olmaz). Ör: kule_giris");
			if (s.tur === "konusma" && ayar.karakterSayilari) {
				// Belgedeki bütün konuşanlar bilindiği için yeni ad uyarı değildir; bilinen bir ada çok benzeyen söylenir
				const benzer = C.benzerKarakter(s.ad, ayar.karakterSayilari);
				if (benzer) ekle(i, "uyari", C.ceviri_("“{ad}” adı “{benzer}” adına çok benziyor. Yazım hatası olabilir mi?", { ad: s.ad, benzer }), "karakter:" + benzer);
				else {
					// Yazar karakter listesi yaptıysa listede olmayan ve yalnız bir kez geçen ad büyük olasılıkla anlatıcı cümlesidir
					const k = ayar.karakterSayilari.get(s.ad);
					if (ayar.karakterListesiVar && !(k && (k.kendi || k.sayi > 1)) && !/{{/.test(s.ad))
						ekle(i, "uyari", `"${s.ad}" diye bir karakter yok. Bu bir anlatıcı satırıysa: ": " öncesi karakter adı sayılır. Anlatıcı yapılırsa iki nokta \\: diye yazılır.`, "anlatici");
				}
			} else if (s.tur === "konusma" && !karakterler.includes(s.ad.toLowerCase()) && !/{{/.test(s.ad))
				ekle(i, "uyari", `"${s.ad}" diye bir karakter yok. Bu bir anlatıcı satırıysa: ": " öncesi karakter adı sayılır. Anlatıcı yapılırsa iki nokta \\: diye yazılır.`, "anlatici");
			if (s.tur === "anlatici" && s.metin.includes(":") && s.degisti)
				ekle(i, "bilgi", "Anlatıcı satırında iki nokta var; karakter adı sanılmasın diye \\: olarak yazılıyor.");
		});
	}

	const bicim = {
		kimlik: "dialogue",
		ad: "Dialogue Manager (.dialogue)",
		uzantilar: [".dialogue"],
		girintiKarakteri: "\t",
		bitisHedefleri: ["END", "END!"],
		satirCozumle, satirUret, yeniDosya, incele, anlaticiKacis,
	};
	if (C) C.bicimKaydet(bicim);
	return bicim;
});
