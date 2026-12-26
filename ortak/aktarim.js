/*
 * Dışa aktarma: bir belgedeki diyalogları oyun yapımının başka araçlarına çevirir.
 *
 *   - Çeviri kimlikleri: konuşma, anlatıcı ve seçenek satırlarına Dialogue Manager'ın [ID:…] anahtarı.
 *   - Çeviri tablosu (CSV): Godot'nun çeviri içe aktarıcısının okuduğu "keys,<dil>" tablosu.
 *   - Seslendirme listesi: karakter başına replikler, satır kimliği ve ses dosyası adıyla (CSV ya da Word için satırlar).
 *   - Ink (.ink) ve Yarn Spinner (.yarn) betikleri.
 *
 * Girdi: bolumler = [{ ad, metin }] (bir belgenin diyalogları, kâğıttaki sırayla). Hiçbir dosyaya yazmaz;
 * metin üretir. Tarayıcıda window.Aktarim, Node'da require() ile kullanılır.
 */
(function (kok, kur) {
	if (typeof module === "object" && module.exports) module.exports = kur(require("./cekirdek.js"));
	else kok.Aktarim = kur(kok.DiyalogCekirdek);
})(typeof self !== "undefined" ? self : this, function (C) {
	"use strict";
	const t = (m, d) => (C.ceviri ? C.ceviri(m, d) : m.replace(/\{(\w+)\}/g, (x, k) => (d && k in d ? d[k] : x)));

	const KIMLIK_RE = /\s*\[ID:([^\]]*)\]/;
	const KOSUL_RE = /\s*\[if\s+(.*?)\s*\/?\]/;
	const ATLAMA_RE = /\s*=>(<?)\s+([^\s[\]](?:[^[\]]*[^\s[\]])?)\s*$/;
	const CEVRILEN = { konusma: 1, anlatici: 1, secenek: 1 };

	/** {{ … }} ifadelerinin içini aynı uzunlukta doldurur: içlerindeki "=>" ya da "[" atlama/etiket sanılmasın. */
	function maskele(m) {
		return m.replace(/\{\{[\s\S]*?\}\}/g, (x) => "{{" + "x".repeat(x.length - 4) + "}}");
	}

	/** Satırda oyuncuya görünmeyen parçalar: [ID:…], [if …] ve sondaki => hedef (önündeki boşlukla). [[bas, son], …] */
	function korunanlar(m) {
		const k = maskele(m), a = [];
		for (const r of [/\s*\[ID:[^\]]*\]/g, /\s*\[if\s[^\]]*\]/g]) for (const x of k.matchAll(r)) a.push([x.index, x.index + x[0].length]);
		// [#etiket]: Dialogue Manager yazıdan yalnız etiketi siler, çevresindeki boşlukları bırakır (anahtar da öyle olur)
		for (const x of k.matchAll(/\[#[^\]]*\]/g)) a.push([x.index, x.index + x[0].length]);
		const j = ATLAMA_RE.exec(k);
		if (j) a.push([j.index, k.length]);
		return a.sort((p, q) => p[0] - q[0]);
	}

	/** Satırdaki [#etiket] adları ([#a, #b] de olur); boşluklar "_" olur ki etiket bölünmesin. */
	function satirEtiketleri(metin) {
		const m = String(metin || ""), k = maskele(m), a = [];
		for (const x of k.matchAll(/\[#[^\]]*\]/g))
			for (const e of m.slice(x.index + 1, x.index + x[0].length - 1).split(","))
				{ const ad = e.trim().replace(/^#/, "").trim().replace(/\s+/g, "_").replace(/#/g, ""); if (ad) a.push(ad); }
		return a;
	}

	/** Satırdaki çeviri kimliği (yoksa ""). */
	function kimlikAl(metin) {
		const m = KIMLIK_RE.exec(maskele(metin || ""));
		return m ? String(metin).slice(m.index, m.index + m[0].length).replace(/^\s*\[ID:|\]$/g, "").trim() : "";
	}

	/** Oyuncuya görünen yazı: kimlik, koşul ve atlama olmadan (biçim etiketleri ve {{…}} kalır). */
	function gorunenMetin(metin) {
		const m = String(metin || "");
		let s = "", i = 0;
		for (const [b, e] of korunanlar(m)) { if (b > i) s += m.slice(i, b); i = Math.max(i, e); }
		return (s + m.slice(i)).trim();
	}

	/** Görünen yazının satırdaki yeri: ilk ve son görünen harf. ortada: yazının arasında gizli parça var mı. */
	function gorunenAralik(m) {
		const k = korunanlar(m);
		const korunan = (i) => k.some(([b, e]) => i >= b && i < e);
		let bas = -1, son = -1;
		for (let i = 0; i < m.length; i++) {
			if (korunan(i) || /\s/.test(m[i])) continue;
			if (bas < 0) bas = i;
			son = i + 1;
		}
		const ortada = bas >= 0 && k.some(([b, e]) => b >= bas && e <= son && /\S/.test(m.slice(b, e)));
		return { bas, son, ortada };
	}

	/** Seçenek yazısını parçalarına ayırır. */
	function secenekCoz(metin) {
		const m = String(metin || "");
		const k = maskele(m);
		const atla = ATLAMA_RE.exec(k);
		const kosul = KOSUL_RE.exec(k);
		return {
			yazi: gorunenMetin(m),
			kosul: kosul ? m.slice(kosul.index, kosul.index + kosul[0].length).replace(/^\s*\[if\s+/, "").replace(/\s*\/?\]$/, "").trim() : "",
			hedef: atla ? m.slice(atla.index).replace(/^\s*=><?\s+/, "").trim() : "",
			donus: atla ? atla[1] === "<" : false,
			kimlik: kimlikAl(m),
		};
	}

	/** Yazıyı kimlik eki için güvenli parçaya çevirir: "Kule Girişi" → "kule_girisi". */
	function parca(s) {
		return C.dosyaAdi(s || "").replace(/[^a-z0-9_]/g, "_").replace(/_+/g, "_").replace(/^_|_$/g, "") || "x";
	}

	/** Belgede (bütün diyaloglarda) kullanılan kimlikler. */
	function kullanilanKimlikler(bolumler) {
		const set = new Set();
		for (const b of bolumler) for (const m of String(b.metin || "").matchAll(/\[ID:([^\]]*)\]/g)) set.add(m[1].trim());
		return set;
	}

	/** Bir satırı başlıklarıyla dolaşır: fn(satir, indeks, dugumAdi). */
	function satirlariGez(b, fn) {
		let dugum = "";
		b.satirlar.forEach((s, i) => {
			if (s.tur === "baslik") dugum = s.ad;
			fn(s, i, dugum);
		});
	}

	/**
	 * Kimliği olmayan çevrilecek satırlara [ID:…] ekler (görünen yazının hemen arkasına:
	 * "- Evet [ID:x] [if a] => b"). Dönüş: { metin, eklenen }. Değişmeyen satırlar bayt bayt aynı kalır.
	 * rastgele: test için değiştirilebilir (varsayılan Math.random).
	 */
	function kimlikVer(metin, bolumAdi, kullanilan, ayar, rastgele) {
		const b = C.belgeOku(metin, ayar);
		kullanilan = kullanilan || new Set();
		rastgele = rastgele || Math.random;
		let eklenen = 0;
		satirlariGez(b, (s, _i, dugum) => {
			if (!CEVRILEN[s.tur] || kimlikAl(s.metin) || !gorunenMetin(s.metin)) return;
			let k;
			let deneme = 0;
			do k = parca(bolumAdi) + "_" + parca(dugum) + "_" + Math.floor(rastgele() * 0x10000).toString(16).padStart(4, "0") + (deneme++ >= 20 ? "_" + deneme : "");
			while (kullanilan.has(k));
			kullanilan.add(k);
			const m = s.metin.replace(/\s*\[ID:\s*\]/g, ""); // boş kimlik etiketi
			const { son } = gorunenAralik(m);
			C.satirGuncelle(s, { metin: m.slice(0, son) + " [ID:" + k + "]" + m.slice(son) });
			eklenen++;
		});
		return { metin: eklenen ? C.belgeYaz(b) : metin, eklenen };
	}

	/** Çevrilecek bütün satırlar: [{ kimlik, anahtar, metin, karakter, tur, diyalog, dugum, ifade }]. */
	function cevrilecekSatirlar(bolumler, ayar) {
		const sonuc = [];
		for (const bol of bolumler) {
			const b = C.belgeOku(bol.metin || "", ayar);
			satirlariGez(b, (s, _i, dugum) => {
				if (!CEVRILEN[s.tur]) return;
				const metin = gorunenMetin(s.metin);
				if (!metin) return;
				const kimlik = kimlikAl(s.metin);
				sonuc.push({ kimlik, anahtar: kimlik || metin, metin, karakter: s.tur === "konusma" ? s.ad : "", tur: s.tur, diyalog: bol.ad || "", dugum, ifade: s.ifade || "" });
			});
		}
		return sonuc;
	}

	function csvHucre(v, formulKoru) {
		v = String(v == null ? "" : v);
		// Excel "=", "+", "-", "@" ile başlayan hücreyi formül sanıp çalıştırır
		if (formulKoru && /^[=+\-@]/.test(v)) v = "'" + v;
		return /[",;\r\n]/.test(v) || /^\s|\s$/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v;
	}

	/**
	 * CSV metni. Excel için (formulKoru) BOM'lu: Excel UTF-8'i ancak böyle tanır ve formül sanılacak hücreler korunur.
	 * Godot'nun çeviri içe aktarıcısı ise BOM'suz UTF-8 ister.
	 */
	function csv(satirlar, formulKoru) {
		return (formulKoru ? "\ufeff" : "") + satirlar.map((r) => r.map((h) => csvHucre(h, formulKoru)).join(",")).join("\r\n") + "\r\n";
	}

	/** RFC 4180 CSV okuyucu. Ayırıcı ilk satırdan anlaşılır: virgül ya da (Türkçe Excel'in kaydettiği) noktalı virgül. */
	function csvOku(metin) {
		metin = String(metin || "").replace(/^\ufeff/, "");
		const ilk = metin.split(/\r?\n/)[0].replace(/"[^"]*"/g, "");
		const ayirici = (ilk.match(/;/g) || []).length > (ilk.match(/,/g) || []).length ? ";" : ",";
		const satirlar = [];
		let r = [], h = "", tirnak = false;
		for (let i = 0; i < metin.length; i++) {
			const c = metin[i];
			if (tirnak) {
				if (c === '"' && metin[i + 1] === '"') { h += '"'; i++; }
				else if (c === '"') tirnak = false;
				else h += c;
			} else if (c === '"') tirnak = true;
			else if (c === ayirici) { r.push(h); h = ""; }
			else if (c === "\n" || c === "\r") {
				if (c === "\r" && metin[i + 1] === "\n") i++;
				r.push(h); satirlar.push(r); r = []; h = "";
			} else h += c;
		}
		if (h !== "" || r.length) { r.push(h); satirlar.push(r); }
		return satirlar;
	}

	/**
	 * Godot çeviri tablosu: "keys,<dil>" ve yalnız okuyana yardım eden "_" ile başlayan sütunlar
	 * (Godot bunları atlar). Kimliği olmayan satırın anahtarı yazının kendisidir (Dialogue Manager da öyle yapar).
	 */
	function ceviriTablosu(bolumler, ayar, dil, hedefDiller) {
		const goruldu = new Set();
		const satirlar = [["keys", dil || "tr", ...(hedefDiller || []), "_karakter", "_diyalog", "_dugum"]];
		for (const s of cevrilecekSatirlar(bolumler, ayar)) {
			if (goruldu.has(s.anahtar)) continue;
			goruldu.add(s.anahtar);
			satirlar.push([s.anahtar, s.metin, ...(hedefDiller || []).map(() => ""), s.karakter || (s.tur === "secenek" ? t("(seçenek)") : t("(anlatıcı)")), s.diyalog, s.dugum]);
		}
		return csv(satirlar);
	}

	/**
	 * Var olan çeviri tablosunu belgenin şimdiki hâline getirir: çeviriler korunur, yeni satırlar eklenir.
	 * "_durum" sütunu: yeni | yazı değişti (çevirisi gözden geçirilmeli) | belgede yok.
	 * Dönüş: { metin, yeni, degisen, olmayan } ya da tablo tanınmazsa null.
	 */
	function ceviriGuncelle(eskiMetin, bolumler, ayar, dil, hedefDiller) {
		const eski = csvOku(eskiMetin);
		const bas = eski[0] || [];
		if (bas[0] !== "keys") return null;
		dil = bas.includes(dil) ? dil : bas[1] || dil;
		const YARDIMCI = ["_karakter", "_diyalog", "_dugum", "_durum"];
		const diller = [...new Set([...bas.slice(1).filter((x) => x && x !== dil && !YARDIMCI.includes(x)), ...(hedefDiller || []).filter((x) => x !== dil)])];
		const hucre = (r, ad) => { const i = bas.indexOf(ad); return i < 0 ? "" : r[i] || ""; };
		const satirlari = new Map(eski.slice(1).filter((r) => r[0]).map((r) => [r[0], r]));
		const cikti = [["keys", dil, ...diller, ...YARDIMCI]], goruldu = new Set();
		const say = { yeni: 0, degisen: 0, olmayan: 0 };
		const DEGISTI = t("yazı değişti"), YENI = t("yeni"), YOK = t("belgede yok");
		for (const s of cevrilecekSatirlar(bolumler, ayar)) {
			if (goruldu.has(s.anahtar)) continue;
			goruldu.add(s.anahtar);
			const r = satirlari.get(s.anahtar);
			const cevrilmis = r && diller.some((d) => hucre(r, d).trim());
			let durum = "";
			if (!r) { durum = YENI; say.yeni++; }
			else if (hucre(r, dil) !== s.metin) { say.degisen++; durum = cevrilmis ? DEGISTI : YENI; }
			else if (hucre(r, "_durum") === DEGISTI) durum = DEGISTI; // çevirmen silene kadar durur
			cikti.push([s.anahtar, s.metin, ...diller.map((d) => (r ? hucre(r, d) : "")), s.karakter || (s.tur === "secenek" ? t("(seçenek)") : t("(anlatıcı)")), s.diyalog, s.dugum, durum]);
		}
		for (const [k, r] of satirlari) {
			if (goruldu.has(k) || !diller.some((d) => hucre(r, d).trim())) continue; // çevirisi olmayan eski satır atılır
			say.olmayan++;
			cikti.push([k, hucre(r, dil), ...diller.map((d) => hucre(r, d)), hucre(r, "_karakter"), hucre(r, "_diyalog"), hucre(r, "_dugum"), YOK]);
		}
		return Object.assign({ metin: csv(cikti) }, say);
	}

	/** Aktarım anındaki satırların kaydı; sonraki aktarımda neyin değiştiğini bulmak için. */
	const aktarimKaydi = (bolumler, ayar) => cevrilecekSatirlar(bolumler, ayar).map((s) => ({ k: s.kimlik, m: s.metin, a: s.karakter, d: s.diyalog, ...(s.tur === "secenek" ? { s: 1 } : {}) }));

	/** İki kaydın farkı: { yeni, degisen: [{ once, … }], silinen }. Kimliği olan satır yazısı değişse de aynı satırdır. */
	function aktarimFarki(eski, simdiki) {
		const anahtar = (x) => (x.k ? "k:" + x.k : "m:" + x.a + "|" + x.d + "|" + x.m);
		const grupla = (l) => { const m = new Map(); for (const x of l) { const a = anahtar(x); if (!m.has(a)) m.set(a, []); m.get(a).push(x); } return m; };
		const E = grupla(eski), Y = grupla(simdiki);
		const sonuc = { yeni: [], degisen: [], silinen: [] };
		for (const [a, l] of Y) {
			const e = E.get(a) || [];
			l.forEach((x, i) => { if (!e[i]) sonuc.yeni.push(x); else if (e[i].m !== x.m || e[i].a !== x.a) sonuc.degisen.push(Object.assign({ once: e[i].m }, x)); });
		}
		for (const [a, l] of E) l.slice((Y.get(a) || []).length).forEach((x) => sonuc.silinen.push(x));
		// Aktarımdan sonra kimlik verilmiş satır yeni sayılmasın
		for (const x of [...sonuc.yeni]) {
			const i = x.k ? sonuc.silinen.findIndex((e) => !e.k && e.m === x.m && e.a === x.a && e.d === x.d) : -1;
			if (i >= 0) { sonuc.silinen.splice(i, 1); sonuc.yeni.splice(sonuc.yeni.indexOf(x), 1); }
		}
		return sonuc;
	}

	/** Seslendirilecek satırlar (konuşma + anlatıcı), karakter adına göre gruplu. Ses dosyası adları eşsizdir. */
	function seslendirmeListesi(bolumler, ayar, uzanti) {
		uzanti = uzanti || ".ogg";
		const gruplar = new Map();
		const dosyalar = new Set();
		let sira = 0;
		for (const s of cevrilecekSatirlar(bolumler, ayar)) {
			if (s.tur === "secenek") continue;
			const karakter = s.karakter || t("Anlatıcı");
			sira++;
			const taban = parca(karakter) + "_" + (s.kimlik ? parca(s.kimlik) : parca(s.diyalog) + "_" + parca(s.dugum) + "_" + String(sira).padStart(3, "0"));
			let dosya = taban + uzanti, n = 2;
			while (dosyalar.has(dosya)) dosya = taban + "_" + n++ + uzanti;
			dosyalar.add(dosya);
			if (!gruplar.has(karakter)) gruplar.set(karakter, []);
			gruplar.get(karakter).push({ sira, karakter, kimlik: s.kimlik, metin: s.metin, ifade: s.ifade, diyalog: s.diyalog, dugum: s.dugum, dosya });
		}
		return [...gruplar.entries()].map(([karakter, satirlar]) => ({ karakter, satirlar }));
	}

	function seslendirmeCsv(bolumler, ayar) {
		const satirlar = [[t("Sıra"), t("Karakter"), t("Kimlik"), t("Replik"), t("İfade"), t("Diyalog"), t("Düğüm"), t("Ses dosyası")]];
		const hepsi = seslendirmeListesi(bolumler, ayar).flatMap((g) => g.satirlar).sort((a, b) => a.sira - b.sira);
		for (const s of hepsi) satirlar.push([s.sira, s.karakter, s.kimlik, s.metin, s.ifade, s.diyalog, s.dugum, s.dosya]);
		return csv(satirlar, true);
	}

	/**
	 * Çeviri tablosundaki bir dilin sütununu belgeye uygular: yalnız görünen yazı değişir; kimlik, koşul ve
	 * atlama yerinde kalır. Satırın türünü ya da anlamını değiştirecek çeviriler uygulanmaz, "atlanan"da döner.
	 * Dönüş: { metin, degisen, atlanan: [{ anahtar, neden }] }.
	 */
	function ceviriUygula(metin, tablo, dil, ayar) {
		const basliklar = tablo[0] || [];
		const sutun = basliklar.indexOf(dil);
		const atlanan = [];
		if (sutun < 1) return { metin, degisen: 0, atlanan };
		const harita = new Map();
		for (const r of tablo.slice(1)) if (r[0] && r[sutun] && String(r[sutun]).trim()) harita.set(r[0], String(r[sutun]).trim());
		const b = C.belgeOku(metin, ayar);
		let degisen = 0;
		satirlariGez(b, (s) => {
			if (!CEVRILEN[s.tur]) return;
			const eski = gorunenMetin(s.metin);
			if (!eski) return;
			const anahtar = kimlikAl(s.metin) || eski;
			const yeniYazi = harita.get(anahtar);
			if (!yeniYazi || yeniYazi === eski) return;
			const atla = (neden) => atlanan.push({ anahtar, neden });
			if (/[\r\n]/.test(yeniYazi)) return atla(t("çeviride satır sonu var"));
			if (/\[ID:|\[if\s|=>/.test(maskele(yeniYazi))) return atla(t("çeviride [ID:…], [if …] ya da => var"));
			const a = gorunenAralik(s.metin);
			if (a.ortada) return atla(t("yazının arasında koşul var; bu satırı elle çevir"));
			const once = { metin: s.metin, degisti: s.degisti };
			const onceSecenek = secenekCoz(s.metin);
			C.satirGuncelle(s, { metin: s.metin.slice(0, a.bas) + yeniYazi + s.metin.slice(a.son) });
			// Yeniden okununca aynı türde, aynı konuşanla, aynı kimlik/koşul/atlamayla mı?
			const sinama = C.satirCozumle(C.satirUret(s, b.bicim), ayar, b.bicim);
			const sonraSecenek = sinama.metin !== undefined ? secenekCoz(sinama.metin) : {};
			if (sinama.tur !== s.tur || (s.tur === "konusma" && sinama.ad !== s.ad) || gorunenMetin(sinama.metin) !== yeniYazi
				|| sonraSecenek.kimlik !== onceSecenek.kimlik || sonraSecenek.kosul !== onceSecenek.kosul || sonraSecenek.hedef !== onceSecenek.hedef) {
				s.metin = once.metin; s.degisti = once.degisti;
				return atla(t("çeviri satırın türünü ya da bağlantısını değiştiriyor"));
			}
			degisen++;
		});
		return { metin: degisen ? C.belgeYaz(b) : metin, degisen, atlanan };
	}

	// --- Ink / Yarn ----------------------------------------------------------------

	/** Ink ve Yarn'ın kabul ettiği ad: harf, rakam, _ ; rakamla başlamaz. */
	const tanimlayici = C.tanimlayici;

	// Ink'in ayrılmış sözcükleri: düğüm adı olamaz
	const AYRILMIS = new Set(["true", "false", "not", "and", "or", "mod", "has", "hasnt", "END", "DONE", "function", "return", "else", "VAR", "CONST", "LIST", "INCLUDE", "EXTERNAL", "temp", "ref", "stopping", "cycle", "shuffle", "once"]);

	/** Diyalogların düğümlerini toplar: [{ ad (aktarılan), ogeler, sonraki, harita }]. yasak: kullanılmayacak adlar. */
	function dugumleriTopla(bolumler, ayar, yasak) {
		const coklu = bolumler.length > 1;
		const sonuc = [];
		const adlar = new Set(yasak);
		const bolumHaritalari = new Map(); // tanımlayıcı(diyalog adı) → (başlık → aktarılan ad)
		const basNotlari = [];
		const yeniAd = (taban) => { let ad = taban, n = 2; while (adlar.has(ad) || AYRILMIS.has(ad)) ad = taban + "_" + n++; adlar.add(ad); return ad; };
		for (const bol of bolumler) {
			const b = C.belgeOku(bol.metin || "", ayar);
			// Yazarın notları da çıktıya yorum olarak geçsin. Motor yorumu görmez: altındaki satır daha
			// içerideyse not da o kadar içeride sayılır (yoksa "if" ile içi arasındaki not ağacı böler).
			const L = b.satirlar.map((x) => ({ ...x }));
			for (let i = L.length - 1, sonraki = 0; i >= 0; i--) {
				if (L[i].tur === "bos") continue;
				if (L[i].tur === "yorum") L[i].girinti = Math.max(L[i].girinti || 0, sonraki);
				else sonraki = L[i].tur === "baslik" ? 0 : L[i].girinti;
			}
			const kok = C.agacKur({ ...b, satirlar: L }, true);
			// Giriş işaretlenmemiş belgede çıktı eskisi gibi kalır; işaretliyse ilk başlık da giriştir
			const girisListesi = C.girisler(b);
			const girisler = new Map(girisListesi.some((g) => g.isaretli) ? girisListesi.map((g) => [g.satir, g]) : []);
			const harita = new Map();
			const onek = coklu ? tanimlayici(bol.ad || "diyalog") + "__" : "";
			const bolumDugumleri = [];
			let cur = null;
			for (const d of kok.cocuklar) {
				if (d.s.tur === "baslik") {
					const ad = yeniAd(onek + tanimlayici(d.s.ad));
					harita.set(d.s.ad, ad);
					cur = { ad, ogeler: [], giris: girisler.get(d.i) || null };
					bolumDugumleri.push(cur);
				} else {
					if (!cur && d.s.tur === "yorum" && !d.cocuklar.length) {
						// Dosya başındaki notlar düğüm açmaz: olay tanımları bildirimlere, düz notlar dosyanın başına
						const m = String(d.s.metin || "").trim();
						if (m && !/^@(olay|giris):/.test(m)) basNotlari.push(m);
						continue;
					}
					if (!cur && d.s.tur === "ham" && /^\s*(import|using)\s/.test(d.s.ham)) continue; // Dialogue Manager'ın dosya bildirimleri
					if (!cur) { cur = { ad: yeniAd(onek + "baslangic"), ogeler: [] }; bolumDugumleri.push(cur); }
					cur.ogeler.push(d);
				}
			}
			bolumDugumleri.forEach((n, i) => { n.sonraki = bolumDugumleri[i + 1] ? bolumDugumleri[i + 1].ad : null; n.harita = harita; });
			bolumHaritalari.set(tanimlayici(bol.ad || "diyalog"), harita);
			sonuc.push(...bolumDugumleri);
		}
		return { dugumler: sonuc, bolumHaritalari, yeniAd, basNotlari };
	}

	/** i'den sonraki ilk yorum olmayan öğenin türü. */
	function sonrakiTur(liste, i) {
		let j = i;
		while (liste[j] && liste[j].s.tur === "yorum") j++;
		return liste[j] ? liste[j].s.tur : null;
	}

	function tekSatir(m) { return String(m || "").replace(/[\r\n]+/g, " ").trim(); }

	function bitisMi(h) { return h === "END" || h === "END!"; }

	/** Bir alt ağaçta seçenek var mı? */
	function secenekVar(liste) {
		return liste.some((x) => x.s.tur === "secenek" || secenekVar(x.cocuklar));
	}

	/** Ortak gezgin: her biçim kendi yazıcısını verir. */
	function betikYaz(bolumler, ayar, y) {
		ayar = ayar || C.VARSAYILAN_AYAR;
		const onek = ayar.degisken_oneki || "hikaye";
		const onekRe = new RegExp("\\b" + onek.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\\.([\\p{L}_][\\p{L}\\p{N}_]*)", "gu");
		const degAdi = (ad) => y.degisken(tanimlayici(onek + "_" + ad));
		// Değişken ve komut adları düğüm adlarıyla çakışmasın
		const yasak = new Set();
		for (const bol of bolumler) {
			for (const m of String(bol.metin || "").matchAll(onekRe)) yasak.add(tanimlayici(onek + "_" + m[1]));
			for (const m of String(bol.metin || "").matchAll(/\$>\s*([A-Za-z_][A-Za-z_0-9]*)\s*\(/g)) yasak.add(m[1]);
		}
		const { dugumler, bolumHaritalari, yeniAd, basNotlari } = dugumleriTopla(bolumler, ayar, yasak);
		const degiskenler = new Map(); // ad → ilk değer (tür için)
		const komutlar = new Map(); // ad → argüman sayıları
		const atlananlar = [];
		const not = (m) => { if (!atlananlar.includes(m)) atlananlar.push(m); };
		const ifade = (m) => String(m || "").replace(onekRe, (_x, ad) => {
			if (!degiskenler.has(ad)) degiskenler.set(ad, "false");
			return degAdi(ad);
		});
		const yazi = (m, anlatici) => {
			// {{ ifade }} → biçimin araya yerleştirme yazımı; gerisi kaçışlanır
			const kac = anlatici && y.anlaticiKacis ? y.anlaticiKacis : y.kacis;
			return String(m || "").split(/(\{\{.*?\}\})/).map((p) => (/^\{\{.*\}\}$/.test(p) ? y.yerlestir(ifade(p.slice(2, -2).trim())) : kac(p))).join("");
		};
		const kimlikler = new Set();
		const kimlikEtiketi = (k) => {
			if (kimlikler.has(k)) { not(t("aynı çeviri kimliği birden çok satırda: {k}", { k })); return null; }
			kimlikler.add(k);
			return y.kimlikEtiketi(k);
		};

		const govde = [], ekler = []; // ekler: koşul dallarından çıkarılan tünel düğümleri
		for (const n of dugumler) {
			let cikti = [];
			let sonAtlama = false;
			const satirYaz = (girinti, s) => { if (s !== null) cikti.push(y.girinti(girinti) + s); };
			/** Koşulun çıktıdaki ifadesi. Düz cümleyle yazılmışsa koda yazılmaz: yorum olur, koşul hep yanlış sayılır. */
			const kosulIfadesi = (k, girinti) => {
				let sorun = C.kosulSorunu(k);
				// Türkçe harfli değişken adları burada sorun değil: aktarılırken ASCII'ye çevrilir
				if (sorun === "harf") sorun = C.kosulSorunu(String(k).replace(onekRe, (_x, ad) => onek + "." + tanimlayici(ad)));
				if (!sorun) return ifade(k);
				const kisa = String(k).replace(/\s+/g, " ").trim();
				not(t("düz yazıyla yazılmış koşul: “{k}”; çıktıda hep yanlış sayılır, önce olaya çevir", { k: kisa }));
				satirYaz(girinti, y.yorum(t("düz yazı koşul: {k}", { k: kisa })));
				return "false";
			};
			/** Hedef başlığın aktarılan adı; END için null. Çözülemezse not düşer ve konuşmayı bitirir. */
			const hedefAd = (h, girinti) => {
				if (bitisMi(h)) return null;
				if (n.harita.has(h)) return n.harita.get(h);
				const bolu = h.indexOf("/");
				if (bolu > 0) {
					const harita = bolumHaritalari.get(tanimlayici(h.slice(0, bolu)));
					if (harita && harita.has(h.slice(bolu + 1))) return harita.get(h.slice(bolu + 1));
				}
				not(t("çözülemeyen atlama: => {h}", { h }));
				satirYaz(girinti, y.yorum(t("aktarılamadı: {satir}", { satir: "=> " + h })));
				return null;
			};
			/** Yazarın notu: yorum olur. Olay tanımı ve giriş işareti başka yerde yazıldığı için atlanır. */
			const yorumYaz = (x, girinti) => {
				const m = String(x.s.metin || "").trim();
				if (!m || /^@(olay|giris):/.test(m)) return;
				satirYaz(girinti, y.yorum(tekSatir(m)));
			};
			const gez = (liste, girinti, secimDerinligi) => {
				for (let i = 0; i < liste.length; i++) {
					const x = liste[i], s = x.s;
					if (s.tur === "yorum") { yorumYaz(x, girinti); gez(x.cocuklar, girinti, secimDerinligi); continue; }
					sonAtlama = false;
					if (s.rast) {
						// Art arda "%" satırları: rastgele biri söylenir
						const grup = [x];
						while (liste[i + 1] && liste[i + 1].s.rast) grup.push(liste[++i]);
						if (grup.length > 1) {
							if (grup.some((g) => g.s.rast !== grup[0].s.rast)) not(t("rastgele cümlelerin ağırlıkları aktarılmadı; hepsi eşit olasılıkla seçilir"));
							const once = cikti;
							cikti = [];
							for (const g of grup) gez([{ ...g, s: { ...g.s, rast: null } }], 0, secimDerinligi);
							const yazilan = cikti;
							cikti = once;
							for (const r of y.rastgele(yazilan)) satirYaz(girinti, r);
							continue;
						}
					}
					if (s.tur === "konusma" || s.tur === "anlatici") {
						const etiketler = [];
						if (s.ifade) etiketler.push(y.etiket("ifade:" + s.ifade));
						for (const e of satirEtiketleri(s.metin)) etiketler.push(y.etiket(e));
						const k = kimlikAl(s.metin);
						if (k) etiketler.push(kimlikEtiketi(k));
						const metin = yazi(gorunenMetin(s.metin), s.tur === "anlatici");
						const etiketYazisi = etiketler.filter(Boolean).join(" ");
						satirYaz(girinti, (s.tur === "konusma" ? y.kacis(s.ad) + ": " : y.anlaticiBasi(metin)) + metin + (etiketYazisi ? " " + etiketYazisi : ""));
						gez(x.cocuklar, girinti + 1, secimDerinligi);
					} else if (s.tur === "git") {
						satirYaz(girinti, y.atla(hedefAd(s.hedef, girinti)));
						sonAtlama = true;
					} else if (s.tur === "degisken") {
						if (!degiskenler.has(s.ad) || degiskenler.get(s.ad) === "false") degiskenler.set(s.ad, s.islem ? "0" : s.deger);
						satirYaz(girinti, s.islem ? y.ata(degAdi(s.ad), degAdi(s.ad) + " " + s.islem[0] + " (" + ifade(s.deger) + ")") : y.ata(degAdi(s.ad), ifade(s.deger)));
					} else if (s.tur === "komut") {
						if (!komutlar.has(s.ad)) komutlar.set(s.ad, new Set());
						komutlar.get(s.ad).add(s.argumanlar.length);
						satirYaz(girinti, y.komut(s.ad, s.argumanlar.map(ifade)));
					} else if (s.tur === "secenek") {
						// Ardışık seçenekler tek bir seçim grubu
						const grup = [];
						while (i < liste.length && (liste[i].s.tur === "secenek" || (liste[i].s.tur === "yorum" && sonrakiTur(liste, i) === "secenek"))) grup.push(liste[i++]);
						i--;
						for (const g of grup) {
							if (g.s.tur === "yorum") { yorumYaz(g, girinti); continue; }
							const c = secenekCoz(g.s.metin);
							const etiketler = [...satirEtiketleri(g.s.metin).map(y.etiket), ...(c.kimlik ? [kimlikEtiketi(c.kimlik)].filter(Boolean) : [])];
							satirYaz(girinti, y.secenek(secimDerinligi + 1, yazi(c.yazi, true), c.kosul ? kosulIfadesi(c.kosul, girinti) : "", etiketler));
							const icGirinti = girinti + y.secenekIcGirinti;
							gez(g.cocuklar, icGirinti, secimDerinligi + 1);
							if (c.hedef) {
								if (c.donus) not(t("dönüşlü atlama (=><): hedef bitince geri dönülmeyebilir; oyunda dene"));
								const h = hedefAd(c.hedef, icGirinti);
								satirYaz(icGirinti, c.donus ? y.donerekAtla(h) : y.atla(h));
							}
						}
						const toplanma = y.toplanma(secimDerinligi + 1);
						if (toplanma !== null) satirYaz(girinti, toplanma);
						sonAtlama = false;
					} else if (s.tur === "kosul" && s.kosulTur === "if") {
						const zincir = [x];
						const dalArasi = new Map(); // dal → önündeki notlar
						for (;;) {
							let j = i + 1;
							while (liste[j] && liste[j].s.tur === "yorum") j++;
							const z = liste[j];
							if (!z || z.s.tur !== "kosul" || z.s.kosulTur === "if") break;
							dalArasi.set(z, liste.slice(i + 1, j));
							zincir.push(z); i = j;
							if (z.s.kosulTur === "else") break;
						}
						satirYaz(girinti, y.kosulBas());
						zincir.forEach((z, k) => {
							for (const yo of dalArasi.get(z) || []) yorumYaz(yo, girinti);
							const kosul = z.s.kosulTur === "else" ? "" : kosulIfadesi(z.s.kosul, girinti);
							satirYaz(girinti, y.kosulDal(z.s.kosulTur, kosul, k));
							if (y.kosuldaSecenekTunel && secenekVar(z.cocuklar)) {
								// Ink: koşul dalının içinde seçenek ve toplanma (-) olamaz; dal ayrı bir düğüme
								// taşınır ve tünelle çağrılır (bitince koşulun arkasından devam edilir).
								const ad = yeniAd(n.ad + "__dal");
								const onceki = cikti, oncekiSon = sonAtlama;
								cikti = [];
								gez(z.cocuklar, 0, 0);
								if (!sonAtlama) cikti.push(y.tunelSonu);
								ekler.push(y.dugum(ad, cikti));
								cikti = onceki; sonAtlama = oncekiSon;
								satirYaz(girinti + 1, y.tunel(ad));
							} else gez(z.cocuklar, girinti + 1, secimDerinligi);
						});
						satirYaz(girinti, y.kosulSon());
						sonAtlama = false;
					} else if (s.tur === "cagir") {
						not(t("dönüşlü atlama (=><): hedef bitince geri dönülmeyebilir; oyunda dene"));
						satirYaz(girinti, y.donerekAtla(hedefAd(s.hedef, girinti)));
						gez(x.cocuklar, girinti + 1, secimDerinligi);
					} else if (s.tur === "ham" || s.tur === "kosul") {
						const ham = String(s.ham || "").trim();
						not(t("aktarılamadı: {satir}", { satir: ham }));
						satirYaz(girinti, y.yorum(t("aktarılamadı: {satir}", { satir: ham })));
						gez(x.cocuklar, girinti + 1, secimDerinligi);
					}
				}
			};
			gez(n.ogeler, 0, 0);
			if (!sonAtlama) cikti.push(y.atla(n.sonraki));
			govde.push(y.dugum(n.ad, cikti, n.giris));
		}
		for (const [ad, sayilar] of komutlar) if (sayilar.size > 1) not(t("“{ad}” komutu farklı sayıda bilgiyle kullanılıyor; Ink bunu derlemez", { ad }));
		const komutListesi = [...komutlar].map(([ad, sayilar]) => [ad, Math.max(...sayilar)]);
		// Olaylar (# @olay:): hiç kullanılmasalar da bildirilir; oyun kaynaklıları oyun atar
		const olaylar = new Map();
		for (const bol of bolumler) for (const [ad, o] of C.olaylariBul(bol.metin)) if (!olaylar.has(ad)) olaylar.set(ad, o);
		for (const ad of olaylar.keys()) if (!degiskenler.has(ad)) degiskenler.set(ad, "false");
		const girisler = dugumler.filter((n) => n.giris).map((n) => ({ ad: n.ad, etiket: n.giris.etiket, isaretli: n.giris.isaretli }));
		const oyunOlaylari = [...olaylar].filter(([, o]) => o.oyun).map(([ad, o]) => ({ ad: degAdi(ad), etiket: o.etiket }));
		const bas = y.bas({
			ilk: dugumler[0] ? dugumler[0].ad : null,
			degiskenler: [...degiskenler].map(([ad, deger]) => ({ ad: degAdi(ad), deger: ifade(deger), aciklama: olaylar.has(ad) ? olaylar.get(ad).etiket : "" })),
			komutlar: komutListesi,
		});
		// Programcı için özet: oyun konuşmayı hangi düğümlerden açar, hangi olayları kendisi atar
		const ozet = basNotlari.map((m) => y.yorum(tekSatir(m)));
		if (girisler.some((g) => g.isaretli)) {
			ozet.push(y.yorum(t("Girişler (oyun konuşmayı bu düğümlerden başlatır):")));
			for (const g of girisler) ozet.push(y.yorum("  " + g.ad + (g.etiket ? ": " + tekSatir(g.etiket) : "")));
		}
		if (oyunOlaylari.length) {
			ozet.push(y.yorum(t("Oyunun ayarlaması gereken olaylar:")));
			for (const o of oyunOlaylari) ozet.push(y.yorum("  " + o.ad + ": " + tekSatir(o.etiket)));
		}
		if (ozet.length) bas.splice(1, 0, ...ozet);
		const hepsi = [...govde, ...ekler];
		return { metin: [...bas, ...hepsi].join("\n").replace(/\n{3,}/g, "\n\n") + "\n", atlananlar, girisler, oyunOlaylari };
	}

	/** Değişkenin ilk değeri: atanan değerin türünde boş değer (atanmadan önce). */
	function baslangicDegeri(d) {
		if (C.sayiMi(d)) return "0";
		if (/^(["']).*\1$/.test(d)) return '""';
		return "false";
	}

	const INK = {
		girinti: (n) => "\t".repeat(n),
		secenekIcGirinti: 1,
		kacis: (m) => m.replace(/[\\{}[\]|#<>~]/g, "\\$&").replace(/-(?=\\>)/g, "\\-").replace(/\/([/*])/g, "/\\$1"),
		// "//" ve "/*" yorum başlatır; ilk eğik çizgi kaçışlanırsa satır sonunda kalan "\" alt satırı yapıştırır
		anlaticiBasi: (m) => (/^[*+\-=~]/.test(m) ? "\\" : ""),
		yerlestir: (e) => "{" + e + "}",
		degisken: (ad) => ad,
		etiket: (e) => "#" + e,
		kimlikEtiketi: (k) => "#id:" + k,
		atla: (h) => "-> " + (h || "END"),
		donerekAtla: (h) => (h ? "-> " + h + " ->" : "-> END"),
		ata: (ad, v) => "~ " + ad + " = " + v,
		komut: (ad, arglar) => "~ " + ad + "(" + arglar.join(", ") + ")",
		secenek: (d, yazi, kosul, etiketler) => "+".repeat(d) + " " + (kosul ? "{" + kosul + "} " : "") + "[" + yazi + "]" + (etiketler.length ? " " + etiketler.join(" ") : ""),
		toplanma: (d) => "-".repeat(d),
		kosulBas: () => "{",
		kosulDal: (tur, kosul) => (tur === "else" ? "- else:" : "- " + kosul + ":"),
		kosulSon: () => "}",
		rastgele: (satirlar) => ["{ shuffle:", ...satirlar.map((x) => "\t- " + x), "}"],
		kosuldaSecenekTunel: true,
		tunel: (ad) => "-> " + ad + " ->",
		tunelSonu: "->->",
		yorum: (m) => "// " + m,
		// Giriş Ink'te yalnız yorum: knot başına etiket konursa ilk satırın etiketlerine karışır
		dugum: (ad, satirlar, giris) => [...(giris ? ["// " + (giris.etiket ? t("Giriş: {ad}", { ad: tekSatir(giris.etiket) }) : t("Giriş"))] : []), "=== " + ad + " ===", ...satirlar, ""].join("\n"),
		bas({ ilk, degiskenler, komutlar }) {
			const s = ["// " + t("{ad} ile aktarıldı.", { ad: "Wordbough" }), ""];
			for (const d of degiskenler) s.push("VAR " + d.ad + " = " + baslangicDegeri(d.deger) + (d.aciklama ? " // " + tekSatir(d.aciklama) : ""));
			for (const [ad, n] of komutlar) s.push("EXTERNAL " + ad + "(" + Array.from({ length: n }, (_x, i) => "a" + (i + 1)).join(", ") + ")");
			if (degiskenler.length || komutlar.length) s.push("");
			s.push("-> " + (ilk || "END"), "");
			// Oyun komutu bağlamazsa da çalışsın diye boş yedek fonksiyonlar
			for (const [ad, n] of komutlar) s.push("=== function " + ad + "(" + Array.from({ length: n }, (_x, i) => "a" + (i + 1)).join(", ") + ") ===", "~ return", "");
			return s;
		},
	};

	/** Yarn komut bilgisi: sabit değer olduğu gibi, gerisi {ifade} (boşluk bilgileri bölmesin). */
	function yarnArguman(a) {
		a = String(a).trim();
		if (/^"(?:[^"\\]|\\.)*"$/.test(a) || C.sayiMi(a) || /^(true|false)$/.test(a)) return a;
		if (/^'(?:[^'\\]|\\.)*'$/.test(a)) return C.tirnakla(C.degerOku(a));
		return "{" + a + "}";
	}

	const YARN = {
		girinti: (n) => "    ".repeat(n),
		secenekIcGirinti: 1,
		kacis: (m) => m.replace(/[\\{}[\]#<>/]/g, "\\$&"),
		// Anlatıcı ve seçenek yazısında ":" konuşanın adı sanılır
		anlaticiKacis: (m) => YARN.kacis(m).replace(/:/g, "\\:"),
		anlaticiBasi: () => "",
		yerlestir: (e) => "{" + e + "}",
		degisken: (ad) => "$" + ad,
		etiket: (e) => "#" + e,
		kimlikEtiketi: (k) => "#line:" + k,
		atla: (h) => (h ? "<<jump " + h + ">>" : "<<stop>>"),
		donerekAtla: (h) => (h ? "<<detour " + h + ">>" : "<<stop>>"),
		ata: (ad, v) => "<<set " + ad + " to " + v + ">>",
		komut: (ad, arglar) => "<<" + ad + (arglar.length ? " " + arglar.map(yarnArguman).join(" ") : "") + ">>",
		secenek: (_d, yazi, kosul, etiketler) => "-> " + yazi + (kosul ? " <<if " + kosul + ">>" : "") + (etiketler.length ? " " + etiketler.join(" ") : ""),
		rastgele: (satirlar) => satirlar.map((x) => "=> " + x),
		toplanma: () => null,
		kosulBas: () => null,
		kosulDal: (tur, kosul, k) => (tur === "else" ? "<<else>>" : (k === 0 ? "<<if " : "<<elseif ") + kosul + ">>"),
		kosulSon: () => "<<endif>>",
		yorum: (m) => "// " + m,
		// Giriş: düğüm etiketi (satır etiketi değil) ve okunur bir başlık
		dugum: (ad, satirlar, giris) => ["title: " + ad, ...(giris ? ["tags: giris", ...(giris.etiket ? ["giris: " + tekSatir(giris.etiket)] : [])] : []), "---", ...satirlar, "===", ""].join("\n"),
		bas({ degiskenler }) {
			const s = ["// " + t("{ad} ile aktarıldı.", { ad: "Wordbough" })];
			for (const d of degiskenler) s.push("<<declare " + d.ad + " = " + baslangicDegeri(d.deger) + ">>" + (d.aciklama ? " // " + tekSatir(d.aciklama) : ""));
			s.push("");
			return s;
		},
	};

	function inkYaz(bolumler, ayar) {
		return betikYaz(bolumler, ayar, INK);
	}

	function yarnYaz(bolumler, ayar) {
		const r = betikYaz(bolumler, ayar, YARN);
		// Yarn'da bildirimler bir düğümün içinde olmalı: ilk düğümün gövdesine taşı
		const bildirimler = r.metin.match(/^<<declare .*$/gm) || [];
		if (bildirimler.length) {
			r.metin = r.metin.replace(/^<<declare .*\n/gm, "");
			r.metin = r.metin.replace(/(title: [^\n]+\n(?:[^\n]*\n)*?---\n)/, (x) => x + bildirimler.join("\n") + "\n");
		}
		return r;
	}

	return {
		kimlikAl, gorunenMetin, secenekCoz, kimlikVer, kullanilanKimlikler,
		cevrilecekSatirlar, ceviriTablosu, ceviriGuncelle, ceviriUygula, aktarimKaydi, aktarimFarki, csv, csvOku,
		seslendirmeListesi, seslendirmeCsv,
		inkYaz, yarnYaz, tanimlayici,
	};
});
