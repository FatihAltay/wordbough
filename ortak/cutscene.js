/*
 * 2D oyunlar için cutscene bilgisi: hareket satırlarını oyunun komutlarına çevirme, hazır ifadeler, şablonlar.
 *
 * Hareket satırı düz yazıdır; şu kalıplar oyunda karşılığı olan komuta çevrilebilir (komut ayarlarda tanımlıysa):
 *   Ada sağa 3 adım yürür      → yuru("ada", "sag", 3)
 *   Ada sola döner             → bak("ada", "sol")
 *   Ada Kuzgun'a döner         → bak("ada", "kuzgun")
 *   Ada görünür / kaybolur     → goster("ada") / gizle("ada")
 * Kalıba uymayan yazı olduğu gibi kalır (not satırı olur).
 */
(function (kok, kur) {
	if (typeof module === "object" && module.exports) module.exports = kur(require("./cekirdek.js"));
	else kok.Cutscene2B = kur(kok.DiyalogCekirdek);
})(typeof self !== "undefined" ? self : this, function (C) {
	"use strict";

	const YONLER = {
		tr: { sag: "sağa", sol: "sola", yukari: "yukarı", asagi: "aşağı" },
		en: { sag: "right", sol: "left", yukari: "up", asagi: "down" },
	};
	const dilSec = (dil) => (dil === "tr" ? "tr" : "en");
	const yonBul = (soz) => {
		for (const y of Object.values(YONLER)) for (const [k, v] of Object.entries(y)) if (v === soz.toLocaleLowerCase("tr")) return k;
		return null;
	};

	/** Yönelme ekiyle ad: Kuzgun'a, Ada'ya, Selin'e. */
	function yonelme(ad) {
		const unluler = ad.toLocaleLowerCase("tr").match(/[aeıioöuü]/g) || ["a"];
		const ek = /[aıou]/.test(unluler[unluler.length - 1]) ? "a" : "e";
		return ad + "'" + (/[aeıioöuü]$/i.test(ad) ? "y" : "") + ek;
	}

	/** Yazının başındaki bilinen karakter (en uzun ad) ve kalanı. */
	function basindakiAd(metin, karakterler) {
		const k = metin.toLocaleLowerCase("tr");
		const ad = [...karakterler].sort((a, b) => b.length - a.length)
			.find((a) => a && k.startsWith(a.toLocaleLowerCase("tr")) && !/^[\p{L}\p{N}_]/u.test(metin.slice(a.length)));
		return ad ? { ad, kalan: metin.slice(ad.length) } : null;
	}

	/** Hareket yazısı → { tur: "yuru"|"bak"|"goster"|"gizle", kim, yon?, hedef?, adim? } ya da null. */
	function hareketOku(metin, karakterler) {
		const m = String(metin || "").replace(/\s+/g, " ").trim().replace(/\.$/, "");
		const b = basindakiAd(m, karakterler || []);
		if (!b) return null;
		const kim = b.ad, s = b.kalan.trim();
		let r;
		if ((r = /^(\S+)(?: doğru)? (\d+) adım(?: (?:yürür|gider|atar))?$/i.exec(s)) && yonBul(r[1])) return { tur: "yuru", kim, yon: yonBul(r[1]), adim: +r[2] };
		if ((r = /^walks (\d+) steps? (\S+)$/i.exec(s)) && yonBul(r[2])) return { tur: "yuru", kim, yon: yonBul(r[2]), adim: +r[1] };
		if ((r = /^(\S+) (?:döner|bakar)$/i.exec(s)) && yonBul(r[1])) return { tur: "bak", kim, yon: yonBul(r[1]) };
		if ((r = /^(?:turns|looks) (\S+)$/i.exec(s)) && yonBul(r[1])) return { tur: "bak", kim, yon: yonBul(r[1]) };
		if (/^(?:görünür|belirir|appears)$/i.test(s)) return { tur: "goster", kim };
		if (/^(?:kaybolur|disappears)$/i.test(s)) return { tur: "gizle", kim };
		if ((r = /^faces (.+)$/i.exec(s))) {
			const h = basindakiAd(r[1], karakterler);
			return h && !h.kalan ? { tur: "bak", kim, hedef: h.ad } : null;
		}
		const h = basindakiAd(s, karakterler);
		if (h && /^['’]?y?[ae] (?:döner|bakar)$/i.test(h.kalan)) return { tur: "bak", kim, hedef: h.ad };
		return null;
	}

	/** hareketOku'nun tersi. */
	function hareketYaz(h, dil) {
		const y = YONLER[dilSec(dil)][h.yon];
		if (dilSec(dil) === "tr") {
			if (h.tur === "yuru") return `${h.kim} ${y} ${h.adim} adım yürür`;
			if (h.tur === "bak") return h.hedef ? `${h.kim} ${yonelme(h.hedef)} döner` : `${h.kim} ${y} döner`;
			return `${h.kim} ${h.tur === "goster" ? "görünür" : "kaybolur"}`;
		}
		if (h.tur === "yuru") return `${h.kim} walks ${h.adim} ${h.adim === 1 ? "step" : "steps"} ${y}`;
		if (h.tur === "bak") return h.hedef ? `${h.kim} faces ${h.hedef}` : `${h.kim} turns ${y}`;
		return `${h.kim} ${h.tur === "goster" ? "appears" : "disappears"}`;
	}

	const KALIP = { yuru: ["karakter", "yon", "sayi"], bak: ["karakter", "yon_veya_karakter"], goster: ["karakter"], gizle: ["karakter"] };
	/** Oyun bu komutu beklenen bilgilerle tanıyor mu. */
	function komutVar(ad, ayar) {
		const k = ((ayar && ayar.komutlar) || []).find((x) => x.ad === ad);
		return !!k && !!KALIP[ad] && (k.parametreler || []).map((p) => p.tur).join() === KALIP[ad].join();
	}

	/** Hareket yazısı → "$> yuru(…)" satırı; oyunda karşılığı yoksa null. */
	function hareketKomutu(metin, karakterler, ayar) {
		const h = hareketOku(metin, karakterler);
		if (!h || !komutVar(h.tur, ayar)) return null;
		if (h.yon && !(ayar.yonler || []).includes(h.yon)) return null;
		const a = [C.degerYaz(C.dosyaAdi(h.kim), "karakter")];
		if (h.yon) a.push(C.degerYaz(h.yon, "yon"));
		if (h.hedef) a.push(C.degerYaz(C.dosyaAdi(h.hedef), "karakter"));
		if (h.tur === "yuru") a.push(String(h.adim));
		return `$> ${h.tur}(${a.join(", ")})`;
	}

	// --- Oyuna özel cümleler ------------------------------------------------------------
	// Ayarlardaki eşleşmeler: "efekt: Ekran titrer = titre()", "kamera: Yakın: {kim} = yakin({kim})".
	// {kim}: karakter, {n}: sayı, başka {ad}: yazı. Baştaki tür yazılmayabilir.

	const TURLU = /^(kamera|hareket|efekt|ses|camera|movement|effect|sound)\s*:\s*(.+)$/i;
	const EN = { kamera: "camera", hareket: "movement", efekt: "effect", ses: "sound" };

	/** Ayar kutusundaki yazı → [{ tur, cumle, komut }]; okunamayan satırlar "bozuk"ta döner. */
	function kaliplariOku(yazi) {
		const kaliplar = [], bozuk = [];
		for (const satir of String(yazi || "").split(/\r?\n/).map((x) => x.trim()).filter(Boolean)) {
			const m = /^(.+?)\s*=\s*(?:\$>\s*)?([A-Za-z_][A-Za-z_0-9]*\(.*\))$/.exec(satir);
			if (!m || C.satirCozumle("$> " + m[2]).tur !== "komut") { bozuk.push(satir); continue; }
			const x = TURLU.exec(m[1]);
			kaliplar.push({ tur: x ? turkce(x[1].toLowerCase()) : "", cumle: (x ? x[2] : m[1]).trim(), komut: m[2] });
		}
		return { kaliplar, bozuk };
	}
	const turkce = (tur) => Object.keys(EN).find((k) => EN[k] === tur) || tur;
	const kaliplariYaz = (l, dil) => (l || []).map((k) => (k.tur ? (dil && dilSec(dil) === "en" ? EN[k.tur] : k.tur) + ": " : "") + k.cumle + " = " + k.komut).join("\n");

	const kac = (x) => x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
	const YER = /\{([A-Za-z_]+)\}/g;

	/** Cutscene satırı → "$> komut(…)"; ayarlarda karşılığı yoksa null. */
	function cumleKomutu(tur, metin, karakterler, ayar) {
		const yazi = String(metin || "").trim().replace(/\.$/, "");
		for (const k of (ayar && ayar.cumle_komutlari) || []) {
			if (k.tur && k.tur !== tur) continue;
			const adlar = [];
			const desen = k.cumle.replace(/\.$/, "").split(YER).map((p, i) => { if (i % 2 === 0) return kac(p).replace(/\s+/g, "\\s+"); adlar.push(p); return p === "n" ? "(\\d+(?:[.,]\\d+)?)" : "(.+?)"; }).join("");
			const m = new RegExp("^" + desen + "$", "iu").exec(yazi);
			if (!m) continue;
			const deger = {};
			let olur = true;
			adlar.forEach((a, i) => {
				if (a === "n") deger[a] = m[i + 1].replace(",", ".");
				else if (a === "kim") {
					const kim = (karakterler || []).find((x) => x.toLocaleLowerCase("tr") === m[i + 1].trim().toLocaleLowerCase("tr"));
					if (kim) deger[a] = C.tirnakla(C.dosyaAdi(kim)); else olur = false;
				} else deger[a] = C.tirnakla(m[i + 1].trim());
			});
			if (!olur) continue;
			const satir = "$> " + k.komut.replace(YER, (x, a) => (a in deger ? deger[a] : x));
			if (C.satirCozumle(satir, ayar).tur === "komut") return satir;
		}
		return null;
	}

	/** Komut satırı → { tur, metin }; ayarlardaki cümlelerden hiçbirine uymuyorsa null. */
	function komuttanCumle(s, ayar) {
		for (const k of (ayar && ayar.cumle_komutlari) || []) {
			const o = C.satirCozumle("$> " + k.komut);
			if (o.tur !== "komut" || o.ad !== s.ad || o.argumanlar.length !== (s.argumanlar || []).length) continue;
			const deger = {};
			if (!o.argumanlar.every((a, i) => {
				const m = /^\{([A-Za-z_]+)\}$/.exec(a), v = C.degerOku(s.argumanlar[i]);
				if (!m) return C.degerOku(a) === v;
				deger[m[1]] = m[1] === "kim" ? ((ayar && ayar.karakterler) || []).find((x) => C.dosyaAdi(x) === v) || v : v;
				return true;
			})) continue;
			return { tur: k.tur || "efekt", metin: k.cumle.replace(YER, (x, a) => (a in deger ? deger[a] : x)) };
		}
		return null;
	}

	/** Komut satırı → hareket yazısı; karşılığı yoksa null. */
	function komuttanHareket(s, ayar, dil) {
		if (s.tur !== "komut" || !KALIP[s.ad]) return null;
		const a = (s.argumanlar || []).map(C.degerOku);
		if (a.length !== KALIP[s.ad].length || a.some((x) => !x)) return null;
		const ad = (id) => ((ayar && ayar.karakterler) || []).find((k) => C.dosyaAdi(k) === id) || id;
		const h = { tur: s.ad, kim: ad(a[0]) };
		if (s.ad === "yuru") {
			if (!YONLER.tr[a[1]] || !/^\d+$/.test(a[2])) return null;
			h.yon = a[1]; h.adim = +a[2];
		}
		if (s.ad === "bak") { if (YONLER.tr[a[1]]) h.yon = a[1]; else h.hedef = ad(a[1]); }
		return hareketYaz(h, dil);
	}

	/** Boş satırda önerilen hazır ifadeler. a: satırın karakteri, b: öteki karakter. */
	function ifadeler(tur, a, b, dil) {
		const tr = dilSec(dil) === "tr";
		const H = (h) => hareketYaz(Object.assign({ kim: a }, h), dil);
		switch (tur) {
			case "kamera": return tr
				? [`Takip: ${a}`, `Yakın: ${a}`, "Sabit, bütün oda", "Sağa kayar", "Sola kayar", "Yukarı kayar", "Aşağı kayar", "Uzaklaşır", "Oyuncuya döner"]
				: [`Follow: ${a}`, `Close: ${a}`, "Fixed, whole room", "Pans right", "Pans left", "Pans up", "Pans down", "Zooms out", "Back to the player"];
			case "hareket": return [
				...["sag", "sol", "yukari", "asagi"].map((yon) => H({ tur: "yuru", yon, adim: 2 })),
				b ? H({ tur: "bak", hedef: b }) : H({ tur: "bak", yon: "sol" }), H({ tur: "goster" }), H({ tur: "gizle" }), tr ? `${a} zıplar` : `${a} jumps`,
			];
			case "efekt": return tr
				? ["Ekran kararır", "Ekran açılır", "Ekran titrer", "Beyaz parlama", `${a} üstünde !`, `${a} üstünde ?`, "Siyah bantlar gelir", "Siyah bantlar kalkar"]
				: ["Fade to black", "Fade in", "Screen shakes", "White flash", `! above ${a}`, `? above ${a}`, "Black bars in", "Black bars out"];
			case "ses": return tr
				? ["Müzik susar", "Müzik başlar", "Ayak sesi", "Kapı sesi", "Şaşırma sesi"]
				: ["Music stops", "Music starts", "Footsteps", "Door", "Surprise sound"];
			case "bekle": return ["0.5", "1", "2", "3"];
			default: return [];
		}
	}

	/** Hazır 2D cutscene'ler. Satırlar "tür: yazı"; {A} ve {B} karakterler. */
	const SABLONLAR = [
		{ id: "karsilasma", ad: "Karşılaşma", satirlar: {
			tr: ["efekt: Siyah bantlar gelir", "hareket: {B} görünür", "hareket: {B} sola 3 adım yürür", "efekt: {A} üstünde !", "bekle: 0.5", "hareket: {A} {B>} döner", "karakter: {B}", "diyalog: …", "karakter: {A}", "diyalog: …", "efekt: Siyah bantlar kalkar", "kamera: Oyuncuya döner"],
			en: ["efekt: Black bars in", "hareket: {B} appears", "hareket: {B} walks 3 steps left", "efekt: ! above {A}", "bekle: 0.5", "hareket: {A} faces {B}", "karakter: {B}", "diyalog: …", "karakter: {A}", "diyalog: …", "efekt: Black bars out", "kamera: Back to the player"] } },
		{ id: "giris", ad: "Yeni yere giriş", satirlar: {
			tr: ["efekt: Ekran açılır", "ses: Kapı sesi", "hareket: {A} yukarı 2 adım yürür", "bekle: 0.5", "kamera: Yukarı kayar, mekânı gösterir", "bekle: 2", "karakter: {A}", "diyalog: …", "kamera: Oyuncuya döner"],
			en: ["efekt: Fade in", "ses: Door", "hareket: {A} walks 2 steps up", "bekle: 0.5", "kamera: Pans up, shows the place", "bekle: 2", "karakter: {A}", "diyalog: …", "kamera: Back to the player"] } },
		{ id: "esya", ad: "Eşya bulma", satirlar: {
			tr: ["hareket: {A} aşağı döner", "ses: Eşya sesi", "eylem: {A} eşyayı başının üstüne kaldırır.", "efekt: Eşya parlar", "bekle: 1", "eylem: Eşyanın adı kutuda yazar.", "karakter: {A}", "diyalog: …"],
			en: ["hareket: {A} turns down", "ses: Item sound", "eylem: {A} holds the item overhead.", "efekt: The item glows", "bekle: 1", "eylem: The item's name appears in a box.", "karakter: {A}", "diyalog: …"] } },
		{ id: "dusman", ad: "Büyük düşman girişi", satirlar: {
			tr: ["ses: Müzik susar", "efekt: Siyah bantlar gelir", "efekt: Ekran titrer", "bekle: 1", "kamera: Yukarı kayar", "hareket: {B} görünür", "kamera: Yakın: {B}", "karakter: {B}", "diyalog: …", "efekt: Düşmanın adı ekranda belirir", "bekle: 2", "ses: Savaş müziği başlar", "efekt: Siyah bantlar kalkar", "kamera: Oyuncuya döner"],
			en: ["ses: Music stops", "efekt: Black bars in", "efekt: Screen shakes", "bekle: 1", "kamera: Pans up", "hareket: {B} appears", "kamera: Close: {B}", "karakter: {B}", "diyalog: …", "efekt: The enemy's name appears on screen", "bekle: 2", "ses: Battle music starts", "efekt: Black bars out", "kamera: Back to the player"] } },
		{ id: "gecmis", ad: "Geçmişe dönüş", satirlar: {
			tr: ["efekt: Beyaz parlama", "efekt: Renkler solar", "ses: Eski müzik başlar", "sahne: Geçmişteki yer", "hareket: {B} görünür", "karakter: {B}", "diyalog: …", "bekle: 1", "efekt: Beyaz parlama", "efekt: Renkler geri gelir", "hareket: {A} aşağı döner", "karakter: {A}", "diyalog: …"],
			en: ["efekt: White flash", "efekt: Colors fade", "ses: Old music starts", "sahne: The place in the past", "hareket: {B} appears", "karakter: {B}", "diyalog: …", "bekle: 1", "efekt: White flash", "efekt: Colors return", "hareket: {A} turns down", "karakter: {A}", "diyalog: …"] } },
		{ id: "ayrilik", ad: "Ayrılık", satirlar: {
			tr: ["hareket: {A} {B>} döner", "karakter: {B}", "diyalog: …", "bekle: 1", "hareket: {B} sağa 4 adım yürür", "hareket: {B} kaybolur", "hareket: {A} sağa 1 adım yürür", "bekle: 2", "kamera: Uzaklaşır", "efekt: Ekran kararır"],
			en: ["hareket: {A} faces {B}", "karakter: {B}", "diyalog: …", "bekle: 1", "hareket: {B} walks 4 steps right", "hareket: {B} disappears", "hareket: {A} walks 1 step right", "bekle: 2", "kamera: Zooms out", "efekt: Fade to black"] } },
	];

	/** Şablonun satırları: [{ tur, metin }]. */
	function sablonSatirlari(id, a, b, dil) {
		const s = SABLONLAR.find((x) => x.id === id);
		return s.satirlar[dilSec(dil)].map((x) => {
			const i = x.indexOf(": ");
			return { tur: x.slice(0, i), metin: x.slice(i + 2).replaceAll("{B>}", yonelme(b)).replaceAll("{A}", a).replaceAll("{B}", b) };
		});
	}

	return { hareketOku, hareketYaz, hareketKomutu, komuttanHareket, kaliplariOku, kaliplariYaz, cumleKomutu, komuttanCumle, ifadeler, SABLONLAR, sablonSatirlari, yonelme };
});
