/*
 * Çekirdek: diyalog belgesinin satır modeli, düzenleme işlemleri, uyarılar ve düğüm grafiği.
 * Dosya biçimine bağlı değildir: okuma/yazma kod/bicimler/ altındaki biçim modüllerindedir
 * (şimdilik .dialogue). Bir biçim modülü C.bicimKaydet() ile kendini kaydeder.
 *
 * Kayıpsızlık kuralı: her satır okunduğu hâliyle (ham) saklanır. Bir satır
 * düzenlenmedikçe kaydederken aynen ham hâli yazılır; satır sonları (CRLF/LF),
 * dosya başındaki BOM ve dosya sonundaki satır sonu da korunur.
 *
 * Tarayıcıda `window.DiyalogCekirdek`, Node'da `require()` ile kullanılır.
 */
(function (kok, kur) {
	if (typeof module === "object" && module.exports) {
		module.exports = kur();
		require("./bicimler/dialogue.js")(module.exports);
	}
	else kok.DiyalogCekirdek = kur();
})(typeof self !== "undefined" ? self : this, function () {
	"use strict";

	/** Arayüz dili: uygulama Dil.t'yi bağlar; bağlamazsa Türkçe kalır. */
	const ceviri = (m, d) => (api.ceviri ? api.ceviri(m, d) : m.replace(/\{(\w+)\}/g, (x, k) => (d && k in d ? d[k] : x)));

	// --- Biçimler ----------------------------------------------------------------------

	const BICIMLER = [];

	/** Bir dosya biçimini kaydeder (bkz. kod/bicimler/dialogue.js). İlk kaydedilen varsayılandır. */
	function bicimKaydet(b) {
		if (!BICIMLER.some((x) => x.kimlik === b.kimlik)) BICIMLER.push(b);
	}

	/** Dosya adına (uzantısına) göre biçim; bilinmiyorsa null. */
	function bicimBul(dosyaAdi) {
		const k = String(dosyaAdi || "").toLowerCase();
		return BICIMLER.find((b) => b.uzantilar.some((u) => k.endsWith(u))) || null;
	}

	const bicimler = () => BICIMLER.slice();
	const varsayilanBicim = () => BICIMLER[0];
	const bicimSec = (bicim) => (typeof bicim === "string" ? BICIMLER.find((b) => b.kimlik === bicim) : bicim) || varsayilanBicim();

	// --- Varsayılan ayarlar (proje klasöründe ayar dosyası yoksa) ---------------------

	// Genel varsayılanlar. Bir oyuna özel karakterler, komutlar ve portre klasörü o oyunun
	// ayar dosyasından gelir (örnek: ornekler/ornek-ayar.json).
	const VARSAYILAN_AYAR = {
		karakterler: [],
		ifadeler: ["normal", "mutlu", "uzgun", "sasirmis", "kizgin", "korkmus"],
		yonler: ["asagi", "yukari", "sol", "sag"],
		portre_klasoru: "",
		diyalog_klasoru: "",
		degisken_oneki: "hikaye",
		varsayilan_bicim: "dialogue",      // yeni dosyaların biçimi (ortak/bicimler/ içindeki kimlik)
		atlanan_klasorler: ["addons", "node_modules"], // dosya ararken girilmeyen klasörler (gizliler hep atlanır)
		komutlar: [],
		kosullar: [],
	};

	/** Kullanıcının ayarını varsayılanlarla birleştirir (eksik alanlar varsayılandan gelir). */
	function ayarBirlestir(kullanici) {
		const a = JSON.parse(JSON.stringify(VARSAYILAN_AYAR));
		if (!kullanici || typeof kullanici !== "object") return a;
		for (const k of Object.keys(kullanici)) if (kullanici[k] !== undefined && kullanici[k] !== null) a[k] = kullanici[k];
		a.karakterler = (a.karakterler || []).map((k) => (typeof k === "string" ? k : k.ad)).filter(Boolean);
		a.komutlar = (a.komutlar || []).map((k) => ({ parametreler: [], ...k }));
		a.kosullar = (a.kosullar || []).map((k) => ({ parametreler: [], ...k }));
		return a;
	}

	// --- Yardımcılar ------------------------------------------------------------------

	const TR = { "ı": "i", "İ": "i", "ş": "s", "Ş": "s", "ğ": "g", "Ğ": "g", "ç": "c", "Ç": "c", "ö": "o", "Ö": "o", "ü": "u", "Ü": "u" };

	/** Türkçe harfsiz, küçük harfli dosya adı: "Çiçek Kız" → "cicek_kiz". */
	function dosyaAdi(metin) {
		return String(metin).replace(/[ıİşŞğĞçÇöÖüÜ]/g, (h) => TR[h]).toLowerCase().trim().replace(/ /g, "_");
	}

	function kacisliMi(s) {
		return /^(["']).*\1$/s.test(s);
	}

	/** "\"cilek\"" → cilek; tırnaksızsa olduğu gibi. */
	function degerOku(token) {
		token = String(token).trim();
		if (kacisliMi(token)) {
			return token.slice(1, -1).replace(/\\(["'\\])/g, "$1");
		}
		return token;
	}

	function tirnakla(s) {
		return '"' + String(s).replace(/\\/g, "\\\\").replace(/"/g, '\\"') + '"';
	}

	function sayiMi(s) {
		return /^-?\d+(\.\d+)?$/.test(String(s).trim());
	}

	/** Parametre türüne göre ham değeri koda çevirir. */
	function degerYaz(deger, tur) {
		deger = String(deger);
		if (tur === "sayi") return sayiMi(deger) ? deger.trim() : (deger.trim() === "" ? "0" : deger.trim());
		if (tur === "ifade") return deger.trim();
		return tirnakla(deger);
	}

	/** "a, \"b, c\", f(1, 2)" → ["a", "\"b, c\"", "f(1, 2)"]. Bozuksa null. */
	function argumanAyir(s) {
		const sonuc = [];
		let derinlik = 0, tirnak = null, bas = 0;
		if (s.trim() === "") return [];
		for (let i = 0; i < s.length; i++) {
			const c = s[i];
			if (tirnak) {
				if (c === "\\") i++;
				else if (c === tirnak) tirnak = null;
			} else if (c === '"' || c === "'") tirnak = c;
			else if (c === "(" || c === "[" || c === "{") derinlik++;
			else if (c === ")" || c === "]" || c === "}") { derinlik--; if (derinlik < 0) return null; }
			else if (c === "," && derinlik === 0) { sonuc.push(s.slice(bas, i).trim()); bas = i + 1; }
		}
		if (tirnak || derinlik !== 0) return null;
		sonuc.push(s.slice(bas).trim());
		return sonuc;
	}

	function regexKacis(s) {
		return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
	}

	// --- Satır çözümleme --------------------------------------------------------------

	/*
	 * Satır türleri:
	 *  bos       boş satır
	 *  yorum     # not
	 *  baslik    ~ ad
	 *  konusma   Karakter: [#ifade] metin
	 *  anlatici  konuşanı olmayan satır
	 *  secenek   - metin
	 *  kosul     if / elif / else   (alan: kosulTur, kosul)
	 *  degisken  $> hikaye.ad = deger
	 *  komut     $> ad(arg, ...)
	 *  git       => baslik
	 *  ham       aracın tanımadığı satır (olduğu gibi korunur, elle düzenlenir)
	 */

	/** Bir satırı çözümler: girinti burada, satırın kendisi biçim modülünde ayrılır. */
	function satirCozumle(ham, ayar, bicim) {
		ayar = ayar || VARSAYILAN_AYAR;
		bicim = bicimSec(bicim);
		const m = /^(\t*)([ \t]*)(.*)$/s.exec(ham);
		const s = { girinti: m[1].length, bosluk: m[2], ham: ham, degisti: false };
		Object.assign(s, bicim.satirCozumle(m[3].replace(/\s+$/, ""), ayar));
		return s;
	}

	/** Bir satırı alanlarından yeniden üretir. */
	function satirUret(s, bicim) {
		bicim = bicimSec(bicim);
		const girinti = (bicim.girintiKarakteri || "\t").repeat(s.girinti || 0) + (s.bosluk || "");
		return bicim.satirUret(s, girinti);
	}

	/** Anlatıcı metnini biçimin kurallarına göre kaçışlar (ör. .dialogue'da ": " → "\\: "). */
	function anlaticiKacis(metin, bicim) {
		bicim = bicimSec(bicim);
		return bicim.anlaticiKacis ? bicim.anlaticiKacis(metin) : metin;
	}

	// --- Bayt <-> metin -----------------------------------------------------------------

	/** Dosya baytlarını metne çevirir. BOM silinmez (ignoreBOM), bozuk UTF-8 hata verir. */
	function baytCoz(bayt) {
		return new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(bayt);
	}

	function baytYap(metin) {
		return new TextEncoder().encode(metin);
	}

	// --- Belge ------------------------------------------------------------------------

	/**
	 * Metni belgeye çevirir.
	 * Belge: { bom, satirlar: [satir...], sondaSatirSonu, eol }
	 * Her satırda: ham (orijinal metin), sonu ("\r\n" | "\n" | "\r" | "") ve çözümlenmiş alanlar.
	 */
	function belgeOku(metin, ayar, bicim) {
		ayar = ayar || VARSAYILAN_AYAR;
		bicim = bicimSec(bicim);
		if (bicim.belgeOku) return bicimiBagla(bicim.belgeOku(metin, ayar), bicim);
		let bom = "";
		if (metin.charCodeAt(0) === 0xfeff) { bom = "\ufeff"; metin = metin.slice(1); }
		const parcalar = metin.split(/(\r\n|\n|\r)/);
		const satirlar = [];
		let crlf = 0, lf = 0;
		for (let i = 0; i < parcalar.length; i += 2) {
			const sonu = parcalar[i + 1] || "";
			if (sonu === "\r\n") crlf++; else if (sonu) lf++;
			const s = satirCozumle(parcalar[i], ayar, bicim);
			s.sonu = sonu;
			satirlar.push(s);
		}
		// "a\n" bölününce sonda boş bir parça kalır: o gerçek bir satır değil.
		let sondaSatirSonu = false;
		if (satirlar.length > 0 && satirlar[satirlar.length - 1].ham === "" && satirlar[satirlar.length - 1].sonu === "") {
			satirlar.pop();
			sondaSatirSonu = satirlar.length > 0;
		}
		const b = { bom, satirlar, sondaSatirSonu, eol: crlf > lf ? "\r\n" : "\n" };
		return bicimiBagla(b, bicim);
	}

	/** Belgenin biçimi (sayılmayan bir alan: kopyalama ve karşılaştırmalarda görünmez). */
	function bicimiBagla(b, bicim) {
		Object.defineProperty(b, "bicim", { value: bicim, enumerable: false, writable: true, configurable: true });
		return b;
	}

	function satirMetni(s, bicim) {
		return s.degisti ? satirUret(s, bicim) : s.ham;
	}

	/** Belgeyi metne çevirir. Değişmeyen satırlar aynen yazılır. */
	function belgeYaz(b) {
		const bicim = b.bicim || varsayilanBicim();
		if (bicim.belgeYaz) return bicim.belgeYaz(b);
		satirSonlariniDuzelt(b);
		let cikti = b.bom;
		for (const s of b.satirlar) cikti += satirMetni(s, bicim) + s.sonu;
		return cikti;
	}

	/** Eklenen/silinen satırlardan sonra satır sonlarını tutarlı yapar; dokunulmamış satırları bozmaz. */
	function satirSonlariniDuzelt(b) {
		const n = b.satirlar.length;
		for (let i = 0; i < n; i++) {
			const s = b.satirlar[i];
			const son = i === n - 1;
			if (!son && !s.sonu) s.sonu = b.eol;
			if (son) {
				if (b.sondaSatirSonu && !s.sonu) s.sonu = b.eol;
				if (!b.sondaSatirSonu && s.sonu) s.sonu = "";
			}
		}
	}

	/** Yeni satır nesnesi. */
	function yeniSatir(tur, alanlar, girinti, ayar, bicim) {
		ayar = ayar || VARSAYILAN_AYAR;
		const s = Object.assign({ tur, girinti: girinti || 0, bosluk: "", sonu: "", degisti: true }, alanlar || {});
		if (tur === "degisken" && !s.onek) s.onek = ayar.degisken_oneki || "hikaye";
		s.ham = satirUret(s, bicim);
		return s;
	}

	/** Satırın alanı değişince çağrılır. */
	function satirGuncelle(s, alanlar) {
		Object.assign(s, alanlar);
		s.degisti = true;
		return s;
	}

	/** Bir satırı başka bir türe çevirir (ör. konuşma → anlatıcı). */
	function turDegistir(s, tur, alanlar) {
		for (const k of ["ad", "ifade", "metin", "kosulTur", "kosul", "ikiNokta", "deger", "islem", "argumanlar", "hedef", "hamMetin"]) delete s[k];
		s.tur = tur;
		return satirGuncelle(s, alanlar);
	}

	// --- Yapı: bloklar ---------------------------------------------------------------

	const KAPSAYICI = { secenek: 1, kosul: 1 };

	function kapsayiciMi(s) {
		return !!KAPSAYICI[s.tur];
	}

	/** i. satırın bloğunun bittiği yerin (hariç) indeksi: altındaki daha içerideki satırlar dahil. */
	function blokSonu(b, i) {
		const L = b.satirlar, g = L[i].girinti;
		if (L[i].tur === "baslik") {
			// Başlığın bloğu: sonraki başlığa kadar.
			let j = i + 1;
			while (j < L.length && L[j].tur !== "baslik") j++;
			return j;
		}
		let j = i + 1, son = i + 1;
		while (j < L.length) {
			const s = L[j];
			if (s.tur === "bos") { j++; continue; }
			if (s.girinti > g) { j++; son = j; continue; }
			break;
		}
		return son;
	}

	function satirEkle(b, indeks, satirlar) {
		b.satirlar.splice(indeks, 0, ...satirlar);
		satirSonlariniDuzelt(b);
	}

	function blokSil(b, i) {
		const son = blokSonu(b, i);
		const silinen = b.satirlar.splice(i, son - i);
		satirSonlariniDuzelt(b);
		return silinen;
	}

	function satirSil(b, i) {
		const s = b.satirlar.splice(i, 1);
		satirSonlariniDuzelt(b);
		return s;
	}

	/** Bloğu bir önceki/sonraki kardeş bloğun öbür yanına taşır. Yeni indeksi döner. */
	/**
	 * Satır yukarı taşınamaz mı: üstündeki (boş olmayan) satır başlıksa ya da başlığın hemen altındaki
	 * yorum öbeğindense (# @etiket: / # @not: burada durur). Böylece etiketler hep başlığın altında kalır.
	 */
	function ustuSabitMi(b, i) {
		const L = b.satirlar;
		let k = i - 1;
		while (k >= 0 && L[k].tur === "bos") k--;
		if (k < 0 || L[k].tur === "baslik") return true;
		let j = k;
		while (j >= 0 && L[j].tur === "yorum") j--;
		return j < k && j >= 0 && L[j].tur === "baslik";
	}

	function blokTasi(b, i, yon) {
		const L = b.satirlar;
		const g = L[i].girinti;
		const son = blokSonu(b, i);
		if (yon < 0) {
			if (ustuSabitMi(b, i)) return i;
			// Bir önceki aynı girintili satırı bul (arada boş satırlar olabilir).
			let k = i - 1;
			while (k >= 0 && (L[k].tur === "bos" || L[k].girinti > g)) k--;
			if (k < 0 || L[k].girinti < g) {
				// Kardeş yok: sadece bir satır yukarı kay (boş satırın üstüne geç).
				if (i > 0 && L[i - 1].tur === "bos") { const blok = L.splice(i, son - i); L.splice(i - 1, 0, ...blok); satirSonlariniDuzelt(b); return i - 1; }
				return i;
			}
			const blok = L.splice(i, son - i);
			L.splice(k, 0, ...blok);
			satirSonlariniDuzelt(b);
			return k;
		} else {
			if (son >= L.length) return i;
			let k = son;
			while (k < L.length && L[k].tur === "bos") k++;
			if (k >= L.length || L[k].girinti < g) {
				if (L[son] && L[son].tur === "bos") { const blok = L.splice(i, son - i); L.splice(i + 1, 0, ...blok); satirSonlariniDuzelt(b); return i + 1; }
				return i;
			}
			const sonrakiSon = blokSonu(b, k);
			const blok = L.splice(i, son - i);
			const yeni = sonrakiSon - blok.length;
			L.splice(yeni, 0, ...blok);
			satirSonlariniDuzelt(b);
			return yeni;
		}
	}

	/** Satırı (ve bloğunu) bir içeri/dışarı alır. */
	function girintiDegistir(b, i, fark) {
		const son = blokSonu(b, i);
		const L = b.satirlar;
		if (L[i].tur === "baslik") return false;
		if (fark < 0 && L[i].girinti === 0) return false;
		for (let j = i; j < son; j++) {
			const s = L[j];
			if (s.tur === "bos") continue;
			if (s.tur === "baslik") continue;
			s.girinti = Math.max(0, s.girinti + fark);
			s.degisti = true;
		}
		return true;
	}

	// --- İnceleme: uyarılar ----------------------------------------------------------

	function basliklar(b) {
		return b.satirlar.filter((s) => s.tur === "baslik").map((s) => s.ad);
	}

	/** Satır metnindeki "=> hedef" atlamalarını bulur (seçeneklerin sonunda olur). */
	function satirIciAtlamalar(metin) {
		const sonuc = [];
		const r = /=><? ([^\[\]]*?)\s*(?=$|\[)/g;
		let m;
		while ((m = r.exec(metin))) sonuc.push(m[1].trim());
		return sonuc;
	}

	function bilinenKarakterler(ayar) {
		return (ayar.karakterler || []).map((k) => k.toLowerCase());
	}

	/**
	 * Belgedeki sorunları bulur.
	 * Dönüş: [{ satir: indeks, seviye: "hata"|"uyari"|"bilgi", mesaj, duzelt?: anahtar }]
	 */
	function incele(b, ayar) {
		ayar = ayar || VARSAYILAN_AYAR;
		const uyarilar = [];
		const ekle = (satir, seviye, mesaj, duzelt) => uyarilar.push({ satir, seviye, mesaj, duzelt });
		const bicim = b.bicim || varsayilanBicim();
		if (bicim.incele) bicim.incele(b, ayar, ekle);
		const L = b.satirlar;
		const bas = new Map();
		L.forEach((s, i) => {
			if (s.tur !== "baslik") return;
			if (bas.has(s.ad)) ekle(i, "hata", `"${s.ad}" başlığı dosyada iki kez var. Her başlık bir kez olmalı.`);
			else bas.set(s.ad, i);
		});
		const komutlar = new Map((ayar.komutlar || []).map((k) => [k.ad, k]));
		const ifadeler = ayar.ifadeler || [];

		let onceki = null; // boş/yorum olmayan son satır
		let ilkBaslikGoruldu = false;
		const hedefKontrol = (i, hedef) => {
			if (!hedef) { ekle(i, "hata", "Nereye gidileceği yazılmamış."); return; }
			if ((bicim.bitisHedefleri || ["END"]).includes(hedef)) return;
			if (hedef.includes("/") || hedef.includes("{{")) return; // başka dosya / ifade: dokunma
			if (!bas.has(hedef)) ekle(i, "hata", `"${hedef}" adında bir başlık yok. (Var olanlar: ${[...bas.keys()].join(", ") || "hiç yok"})`);
		};

		L.forEach((s, i) => {
			if (s.tur === "bos" || s.tur === "yorum") return;

			// Girinti kontrolleri
			if (s.tur === "baslik") {
				ilkBaslikGoruldu = true;
				if (s.girinti > 0) ekle(i, "hata", "Başlık (~) satırın en başında olmalı, içeride olamaz.");
				if (!s.ad) ekle(i, "hata", "Başlığın adı boş.");
				else if (/^\d/.test(s.ad)) ekle(i, "hata", "Başlık adı rakamla başlayamaz.");
			} else {
				const ustGirinti = onceki ? onceki.girinti : 0;
				if (s.girinti > ustGirinti + 1) ekle(i, "hata", "Bu satır gereğinden fazla içeride (fazla Tab var).", "girinti");
				else if (s.girinti === ustGirinti + 1 && onceki && !kapsayiciMi(onceki))
					ekle(i, "hata", "Bu satır içeride ama üstündeki satır bir seçenek ya da koşul değil.", "girinti");
				else if (s.girinti > 0 && !onceki) ekle(i, "hata", "Bu satır içeride ama üstünde seçenek ya da koşul yok.", "girinti");
			}

			// Türlere özel
			if (s.tur === "kosul" && (s.kosulTur === "elif" || s.kosulTur === "else")) {
				// Aynı girintide hemen önceki (alt satırlar hariç) bir if/elif olmalı
				let k = i - 1;
				while (k >= 0 && (L[k].tur === "bos" || L[k].tur === "yorum" || L[k].girinti > s.girinti)) k--;
				const o = L[k];
				if (!o || o.girinti !== s.girinti || o.tur !== "kosul" || o.kosulTur === "else")
					ekle(i, "hata", `"${s.kosulTur === "else" ? "Değilse" : "Değilse eğer"}" satırının hemen üstünde (aynı hizada) bir "Eğer" olmalı.`);
			}
			if (s.tur === "kosul" && s.kosulTur !== "else" && !s.kosul) ekle(i, "hata", "Koşul boş.");
			if (kapsayiciMi(s)) {
				let k = i + 1;
				while (k < L.length && (L[k].tur === "bos" || L[k].tur === "yorum")) k++;
				const cocukVar = k < L.length && L[k].girinti > s.girinti;
				if (!cocukVar && s.tur === "kosul") ekle(i, "uyari", "Bu koşulun altında hiç satır yok (altındakiler bir Tab içeride olmalı).");
			}
			if (s.tur === "konusma") {
				if (s.ifade && !s.ifade.includes(",") && !ifadeler.includes(s.ifade))
					ekle(i, "bilgi", `"${s.ifade}" ifadesi listede yok (${ifadeler.join(", ")}).`);
				if (!s.metin.trim()) ekle(i, "uyari", "Cümle boş.");
			}
			if (s.tur === "anlatici") {
				if (!s.metin.trim()) ekle(i, "uyari", "Cümle boş.");
			}
			if (s.tur === "secenek") {
				for (const h of satirIciAtlamalar(s.metin)) hedefKontrol(i, h);
				if (!s.metin.trim()) ekle(i, "uyari", "Seçeneğin yazısı boş.");
			}
			if (s.tur === "git") hedefKontrol(i, s.hedef);
			if (s.tur === "komut") {
				const tanim = komutlar.get(s.ad);
				if (!tanim) ekle(i, "uyari", `"${s.ad}" diye bir komut tanımlı değil. Oyunda yoksa hata verir.`);
				else if (tanim.parametreler.length !== s.argumanlar.length)
					ekle(i, "uyari", `"${s.ad}" ${tanim.parametreler.length} bilgi istiyor, burada ${s.argumanlar.length} tane var.`);
				else if (tanim) {
					tanim.parametreler.forEach((p, j) => {
						const v = s.argumanlar[j];
						if (p.tur === "sayi" && !sayiMi(v)) ekle(i, "uyari", `"${p.ad}" bir sayı olmalı.`);
						if (p.tur !== "sayi" && !kacisliMi(v)) ekle(i, "bilgi", `"${p.ad}" tırnak içinde değil; bir değişken mi?`);
					});
				}
			}
			if (s.tur === "degisken" && !s.ad) ekle(i, "hata", "Değişkenin adı boş.");
			if (s.tur !== "baslik" && !ilkBaslikGoruldu && s.tur !== "ham") {
				ekle(i, "bilgi", "Bu satır hiçbir başlığın (~) altında değil; oyunda ulaşılamayabilir.");
				ilkBaslikGoruldu = true; // bir kez söylemek yeter
			}
			onceki = s;
		});
		ulasilabilirlikIncele(b, ayar, ekle);
		const sira = { hata: 0, uyari: 1, bilgi: 2 };
		uyarilar.sort((a, c) => a.satir - c.satir || sira[a.seviye] - sira[c.seviye]);
		return uyarilar;
	}

	/**
	 * Hiçbir yoldan varılamayan düğümler ve okunup hiç atanmayan değişkenler.
	 * Başlangıç: ilk başlık (oyun konuşmayı oradan açar). Yalnız "bilgi" düzeyinde: oyun
	 * başka bir başlığı doğrudan açabilir, değişken de başka bir diyalogda atanabilir.
	 */
	function ulasilabilirlikIncele(b, ayar, ekle) {
		const L = b.satirlar;
		const onekAdi = ayar.degisken_oneki || "hikaye";
		// Düğümler
		let graf;
		try { graf = grafKur(b); } catch (_) { return; }
		const adli = graf.dugumler.filter((n) => n.ad);
		if (adli.length > 1) {
			const ulasilan = new Set();
			let dinamik = false;
			const ilk = graf.dugumler[0];
			const kuyruk = [ilk];
			const hamAtlamalar = (n) => {
				const h = [];
				for (let i = n.bas; i < n.son; i++) if (L[i].tur === "ham") for (const m of String(L[i].ham).matchAll(/=><?\s+([A-Za-z_][\w/]*)/g)) h.push(m[1]);
				return h;
			};
			while (kuyruk.length) {
				const n = kuyruk.shift();
				if (!n || ulasilan.has(n)) continue;
				ulasilan.add(n);
				const hedefler = [...n.portlar.map((p) => p.hedef), ...n.icBaglantilar.map((p) => p.hedef), ...hamAtlamalar(n)];
				if (hedefler.some((h) => /\{\{/.test(h || ""))) dinamik = true; // hedefi oyunda hesaplanan atlama
				for (const h of hedefler) if (graf.adlar.has(h)) kuyruk.push(graf.adlar.get(h));
			}
			if (!dinamik) for (const n of adli) {
				if (!ulasilan.has(n)) ekle(n.baslikSatiri, "bilgi", `"${n.ad}" düğümüne başlangıçtan hiçbir yol gelmiyor. Oyun bu başlığı doğrudan açmıyorsa bu kısım hiç görünmez.`);
			}
		}
		// Değişkenler: okunan ama bu diyalogda hiç atanmayan
		const r = new RegExp("\\b" + regexKacis(onekAdi) + "\\.([\\p{L}_][\\p{L}\\p{N}_]*)", "gu");
		const atanan = new Set(), okunan = new Map();
		const oku = (metin, i) => { for (const m of String(metin || "").matchAll(r)) if (!okunan.has(m[1])) okunan.set(m[1], i); };
		const atamaRe = new RegExp("^\\s*(?:\\$>|set|do)\\s+" + regexKacis(onekAdi) + "\\.([\\p{L}_][\\p{L}\\p{N}_]*)\\s*(?:=(?!=)|\\+=|-=|\\*=|/=)", "u");
		L.forEach((s, i) => {
			if (s.tur === "degisken") { atanan.add(s.ad); oku(s.deger, i); }
			else if (s.tur === "kosul") oku(s.kosul, i);
			else if (s.tur === "secenek" || s.tur === "konusma" || s.tur === "anlatici") oku((s.metin || "").match(/\[if [^\]]*\]|\{\{.*?\}\}/g), i);
			else if (s.tur === "komut") oku((s.argumanlar || []).join(","), i);
			else if (s.tur === "ham") {
				const a = atamaRe.exec(s.ham);
				if (a) atanan.add(a[1]);
				oku(String(s.ham).replace(atamaRe, ""), i);
			}
		});
		for (const [ad, i] of okunan) {
			if (!atanan.has(ad)) ekle(i, "bilgi", `"${onekAdi}.${ad}" okunuyor ama bu diyalogda hiç atanmıyor. Başka bir diyalog ya da oyun atamıyorsa hep boş (false) kalır.`);
		}
	}

	// --- Öneriler ---------------------------------------------------------------------

	/** Metinde geçen hikâye değişkenleri. */
	function degiskenleriBul(metin, ayar) {
		ayar = ayar || VARSAYILAN_AYAR;
		const onek = regexKacis(ayar.degisken_oneki || "hikaye");
		const r = new RegExp("\\b" + onek + "\\.([\\p{L}_][\\p{L}\\p{N}_]*)", "gu");
		const set = new Set();
		let m;
		while ((m = r.exec(metin))) set.add(m[1]);
		return [...set].sort();
	}

	/** Metinde geçen eşya id'leri (esya_var/esya_ver/esya_al("...")). */
	function esyalariBul(metin) {
		const r = /\besya_(?:var|ver|al|kullan)\(\s*["']([^"']+)["']/g;
		const set = new Set();
		let m;
		while ((m = r.exec(metin))) set.add(m[1]);
		return [...set].sort();
	}

	function karakterleriBul(b) {
		const set = new Set();
		for (const s of b.satirlar) if (s.tur === "konusma") set.add(s.ad);
		return [...set];
	}

	// --- Koşul ifadeleri (önizleme için küçük hesaplayıcı) ---------------------------

	/**
	 * Basit ifadeleri hesaplar: not/!, and/or/&&/||, ==, !=, <, >, <=, >=, +, -, parantez,
	 * true/false, sayı, "metin", hikaye.x, fonksiyon(...).
	 * cevir(ad) değişkenleri, cagir(ad, argumanlar, ham) fonksiyonları çözer.
	 */
	function ifadeHesapla(metin, cevir, cagir) {
		const t = [];
		const r = /\s*(\d+(?:\.\d+)?|"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|==|!=|<=|>=|&&|\|\||[\p{L}_][\p{L}\p{N}_]*(?:\.[\p{L}_][\p{L}\p{N}_]*)*|[()!<>+\-*/,])/guy;
		let m, son = 0;
		while ((m = r.exec(metin))) { t.push(m[1]); son = r.lastIndex; }
		if (metin.slice(son).trim()) throw new Error("çözülemedi");
		let p = 0;
		const bak = () => t[p];
		const al = () => t[p++];
		function veya() { let a = ve(); while (bak() === "or" || bak() === "||") { al(); const c = ve(); a = a || c; } return a; }
		function ve() { let a = degil(); while (bak() === "and" || bak() === "&&") { al(); const c = degil(); a = a && c; } return a; }
		function degil() { if (bak() === "not" || bak() === "!") { al(); return !degil(); } return kiyas(); }
		function kiyas() {
			let a = topla();
			while (["==", "!=", "<", ">", "<=", ">="].includes(bak())) {
				const o = al(), c = topla();
				a = o === "==" ? a == c : o === "!=" ? a != c : o === "<" ? a < c : o === ">" ? a > c : o === "<=" ? a <= c : a >= c;
			}
			return a;
		}
		function topla() { let a = carp(); while (bak() === "+" || bak() === "-") { const o = al(), c = carp(); a = o === "+" ? a + c : a - c; } return a; }
		function carp() { let a = tek(); while (bak() === "*" || bak() === "/") { const o = al(), c = tek(); a = o === "*" ? a * c : a / c; } return a; }
		function tek() {
			const x = al();
			if (x === undefined) throw new Error("eksik");
			if (x === "(") { const v = veya(); if (al() !== ")") throw new Error(")"); return v; }
			if (x === "-") return -tek();
			if (/^\d/.test(x)) return parseFloat(x);
			if (/^["']/.test(x)) return degerOku(x);
			if (x === "true") return true;
			if (x === "false") return false;
			if (/^[A-Za-z_]/.test(x)) {
				if (bak() === "(") {
					al();
					const arglar = [];
					const bas = p;
					if (bak() !== ")") { arglar.push(veya()); while (bak() === ",") { al(); arglar.push(veya()); } }
					if (al() !== ")") throw new Error(")");
					return cagir(x, arglar, x + "(" + t.slice(bas, p - 1).join("") + ")");
				}
				return cevir(x);
			}
			throw new Error("beklenmeyen " + x);
		}
		const v = veya();
		if (p < t.length) throw new Error("fazla");
		return v;
	}

	// --- Ağaç (önizlemede oynatmak için) ---------------------------------------------

	/** Düz satır listesini girintiye göre ağaca çevirir. Boş ve yorum satırları atlanır. */
	function agacKur(b, yorumlarDahil) {
		const kok = { cocuklar: [], girinti: -1 };
		const yigin = [kok];
		b.satirlar.forEach((s, i) => {
			if (s.tur === "bos" || (s.tur === "yorum" && !yorumlarDahil)) return;
			const dugum = { s, i, cocuklar: [], girinti: s.girinti };
			if (s.tur === "baslik") dugum.girinti = 0;
			while (yigin.length > 1 && yigin[yigin.length - 1].girinti >= dugum.girinti) yigin.pop();
			const ust = yigin[yigin.length - 1];
			dugum.ust = ust;
			dugum.sira = ust.cocuklar.length;
			ust.cocuklar.push(dugum);
			yigin.push(dugum);
		});
		return kok;
	}


	// --- Düğüm grafiği ---------------------------------------------------------------
	//
	// Her başlık (~) bir düğümdür. Düğümün sonu çıkışlarını belirler:
	//   => hedef                      → tek çıkış ("sonra")
	//   - Seçenek => hedef  (x N)     → her seçenek bir çıkış
	//   if koşul / \t=> hedef / else  → her dal bir çıkış
	//   hiçbiri                       → sonraki başlığa akar
	// İçinde iç içe seçenek/koşul olan düğümler "karmaşık" sayılır; dugumlereAyir() bunları
	// anlamı değişmeden ayrı başlıklara böler.

	function tekGit(d) {
		return d.cocuklar.length === 1 && d.cocuklar[0].s.tur === "git" && d.cocuklar[0].cocuklar.length === 0;
	}

	function grafKur(b) {
		const kok = agacKur(b);
		const dugumler = [];
		let cur = null;
		for (const d of kok.cocuklar) {
			if (d.s.tur === "baslik") { cur = { ad: d.s.ad, baslikSatiri: d.i, ogeler: [] }; dugumler.push(cur); }
			else {
				if (!cur) { cur = { ad: null, baslikSatiri: -1, ogeler: [] }; dugumler.push(cur); }
				cur.ogeler.push(d);
			}
		}
		const L = b.satirlar;
		for (const n of dugumler) n.bas = n.baslikSatiri >= 0 ? n.baslikSatiri : 0;
		dugumler.forEach((n, k) => {
			const sonraki = dugumler[k + 1];
			n.son = sonraki ? sonraki.bas : L.length;
			n.sonraki = sonraki && sonraki.ad ? sonraki.ad : "END";
			bitisCoz(n);
		});
		// Gelen bağlantılar
		const adlar = new Map(dugumler.filter((n) => n.ad).map((n) => [n.ad, n]));
		for (const n of dugumler) n.gelen = 0;
		for (const n of dugumler) {
			for (const p of n.portlar) if (adlar.has(p.hedef)) adlar.get(p.hedef).gelen++;
			for (const p of n.icBaglantilar) if (adlar.has(p.hedef)) adlar.get(p.hedef).gelen++;
		}
		return { dugumler, adlar };
	}

	function bitisCoz(n) {
		const o = n.ogeler;
		n.portlar = [];
		n.icBaglantilar = [];
		let govdeSon = o.length;
		const son = o[o.length - 1];
		if (!son) {
			n.bitis = "akis";
			n.portlar.push({ tur: "akis", etiket: "sonra", hedef: n.sonraki, ortuk: true });
		} else if (son.s.tur === "git" && son.cocuklar.length === 0) {
			n.bitis = "git";
			govdeSon = o.length - 1;
			n.portlar.push({ tur: "git", etiket: "sonra", hedef: son.s.hedef, satir: son.i });
		} else if (son.s.tur === "secenek") {
			let j = o.length - 1;
			while (j > 0 && o[j - 1].s.tur === "secenek") j--;
			const grup = o.slice(j);
			if (grup.every((x) => x.cocuklar.length === 0 || tekGit(x))) {
				n.bitis = "secenek";
				govdeSon = j;
				for (const x of grup) {
					const ic = satirIciAtlamalar(x.s.metin)[0];
					const p = { tur: "secenek", etiket: x.s.metin, satir: x.i };
					if (ic) p.hedef = ic;
					else if (tekGit(x)) { p.hedef = x.cocuklar[0].s.hedef; p.cocukSatir = x.cocuklar[0].i; }
					else { p.hedef = n.sonraki; p.ortuk = true; }
					n.portlar.push(p);
				}
			}
		} else if (son.s.tur === "kosul") {
			let j = o.length - 1;
			while (j > 0 && o[j].s.tur === "kosul" && o[j].s.kosulTur !== "if") j--;
			const zincir = o.slice(j);
			if (o[j].s.tur === "kosul" && o[j].s.kosulTur === "if" && zincir.every((x) => x.s.tur === "kosul" && tekGit(x))) {
				n.bitis = "kosul";
				govdeSon = j;
				for (const x of zincir) {
					n.portlar.push({ tur: "kosul", etiket: x.s.kosulTur === "else" ? "Değilse" : x.s.kosul, kosulTur: x.s.kosulTur,
						satir: x.i, hedef: x.cocuklar[0].s.hedef, cocukSatir: x.cocuklar[0].i });
				}
				if (son.s.kosulTur !== "else") {
					n.portlar.push({ tur: "degilse_yok", etiket: "Değilse", hedef: n.sonraki, ortuk: true, ekleSatiri: zincirSonu(son) });
				}
			}
		}
		if (!n.bitis) {
			n.bitis = "akis";
			n.portlar.push({ tur: "akis", etiket: "sonra", hedef: n.sonraki, ortuk: true });
		}
		n.govde = o.slice(0, govdeSon);
		n.karmasik = n.govde.some((x) => x.cocuklar.length > 0 || x.s.tur === "secenek" || x.s.tur === "kosul");
		// Gövdedeki (iç içe) atlamalar
		(function gez(liste) {
			for (const x of liste) {
				if (x.s.tur === "git") n.icBaglantilar.push({ hedef: x.s.hedef, satir: x.i });
				if (x.s.tur === "secenek") for (const h of satirIciAtlamalar(x.s.metin)) n.icBaglantilar.push({ hedef: h, satir: x.i });
				gez(x.cocuklar);
			}
		})(n.govde);
	}

	function zincirSonu(d) {
		let x = d;
		while (x.cocuklar.length) x = x.cocuklar[x.cocuklar.length - 1];
		return x.i + 1;
	}

	/** Düğümün son dolu satırından sonraki indeks (boş satırlardan önce). */
	function dugumIcSonu(b, n) {
		let k = n.son - 1;
		while (k > n.bas && b.satirlar[k].tur === "bos") k--;
		return k + 1;
	}

	/** Bir çıkışın hedefini değiştirir (bağlantı kurmak). */
	function hedefAyarla(b, n, p, hedef, ayar) {
		const L = b.satirlar;
		const Y = (t, a, g) => yeniSatir(t, a, g, ayar);
		if (p.cocukSatir !== undefined) { satirGuncelle(L[p.cocukSatir], { hedef }); return; }
		switch (p.tur) {
			case "git": satirGuncelle(L[p.satir], { hedef }); return;
			case "secenek": {
				const s = L[p.satir];
				const r = /=><? [^\[\]]*?\s*(?=$|\[)/;
				if (satirIciAtlamalar(s.metin).length) satirGuncelle(s, { metin: s.metin.replace(r, "=> " + hedef + (/\[/.test(s.metin.slice(s.metin.search(r))) ? " " : "")) });
				else satirGuncelle(s, { metin: s.metin.replace(/\s+$/, "") + " => " + hedef });
				return;
			}
			case "degilse_yok":
				satirEkle(b, p.ekleSatiri, [Y("kosul", { kosulTur: "else", kosul: "", ikiNokta: "" }, 0), Y("git", { hedef }, 1)]);
				return;
			case "akis":
				satirEkle(b, dugumIcSonu(b, n), [Y("git", { hedef }, 0)]);
				return;
		}
	}

	/** Düğümün sonuna seçenek ekler. Dönüş: başarılı mı. */
	function secenekEkle(b, n, ayar, metin) {
		const Y = (t, a, g) => yeniSatir(t, a, g, ayar);
		const L = b.satirlar;
		if (n.bitis === "secenek") {
			const sonP = n.portlar[n.portlar.length - 1];
			const yer = sonP.cocukSatir !== undefined ? sonP.cocukSatir + 1 : sonP.satir + 1;
			satirEkle(b, yer, [Y("secenek", { metin: (metin || ceviri("Yeni seçenek")) + " => END" }, 0)]);
			return true;
		}
		if (n.bitis === "git") {
			const p = n.portlar[0];
			L.splice(p.satir, 1, Y("secenek", { metin: ceviri("Seçenek 1") + " => " + p.hedef }, 0), Y("secenek", { metin: ceviri("Seçenek 2") + " => END" }, 0));
			satirSonlariniDuzelt(b);
			return true;
		}
		if (n.bitis === "akis") {
			satirEkle(b, dugumIcSonu(b, n), [Y("secenek", { metin: ceviri("Seçenek 1") + " => " + n.sonraki }, 0), Y("secenek", { metin: ceviri("Seçenek 2") + " => END" }, 0)]);
			return true;
		}
		return false;
	}

	/** Düğümün sonuna "Eğer ... / Değilse" ekler. */
	function kosulEkle(b, n, ayar, kosul) {
		const Y = (t, a, g) => yeniSatir(t, a, g, ayar);
		const L = b.satirlar;
		const parca = (hedef) => [
			Y("kosul", { kosulTur: "if", kosul: kosul || (ayar.degisken_oneki || "hikaye") + ".yeni_degisken", ikiNokta: "" }, 0), Y("git", { hedef }, 1),
			Y("kosul", { kosulTur: "else", kosul: "", ikiNokta: "" }, 0), Y("git", { hedef: "END" }, 1)];
		if (n.bitis === "git") { L.splice(n.portlar[0].satir, 1, ...parca(n.portlar[0].hedef)); satirSonlariniDuzelt(b); return true; }
		if (n.bitis === "akis") { satirEkle(b, dugumIcSonu(b, n), parca(n.sonraki)); return true; }
		if (n.bitis === "kosul") {
			// Değilse'den önce bir "Değilse eğer" ekle
			const elsePort = n.portlar.find((p) => p.kosulTur === "else");
			const yer = elsePort ? elsePort.satir : n.portlar.find((p) => p.tur === "degilse_yok").ekleSatiri;
			satirEkle(b, yer, [Y("kosul", { kosulTur: "elif", kosul: kosul || (ayar.degisken_oneki || "hikaye") + ".yeni_degisken", ikiNokta: "" }, 0), Y("git", { hedef: "END" }, 1)]);
			return true;
		}
		return false;
	}

	/** Bir çıkışı siler (seçenek ya da koşul dalı). "sonra" çıkışı END yapılır. */
	function portSil(b, n, p, ayar) {
		if (p.tur === "secenek" || (p.tur === "kosul" && p.kosulTur !== "if")) { blokSil(b, p.satir); return true; }
		if (p.tur === "kosul" && p.kosulTur === "if") {
			// İlk dalı silince bir sonraki "elif" "if" olur; tek "else" kalırsa sadece gidişi kalır.
			const dallar = n.portlar.filter((x) => x.tur === "kosul");
			const ikinci = dallar[1];
			if (ikinci && ikinci.kosulTur === "elif") { satirGuncelle(b.satirlar[ikinci.satir], { kosulTur: "if" }); blokSil(b, p.satir); return true; }
			const hedef = ikinci ? ikinci.hedef : n.sonraki;
			const son = ikinci ? blokSonu(b, ikinci.satir) : blokSonu(b, p.satir);
			b.satirlar.splice(p.satir, son - p.satir, yeniSatir("git", { hedef }, 0, ayar));
			satirSonlariniDuzelt(b);
			return true;
		}
		if (p.ortuk && p.tur === "akis") { satirEkle(b, dugumIcSonu(b, n), [yeniSatir("git", { hedef: "END" }, 0, ayar)]); return true; }
		hedefAyarla(b, n, p, "END", ayar);
		return true;
	}

	/** Dosyanın sonuna yeni bir düğüm (başlık) ekler. Dönüş: başlığın adı. */
	/**
	 * Düğümün örtük (yazılmamış, alttaki başlığa akan) çıkışlarını şimdiki hedefleriyle yazıya döker.
	 * Böylece dosyaya düğüm eklenince ya da silinince başka bir düğüme kendiliğinden bağlanmaz.
	 */
	function akisiSabitle(b, ad, ayar) {
		for (let tur = 0; tur < 20; tur++) {
			const n = grafKur(b).dugumler.find((x) => x.ad === ad);
			const p = n && n.portlar.find((x) => x.ortuk);
			if (!p) return;
			hedefAyarla(b, n, p, p.hedef, ayar);
		}
	}

	function dugumEkle(b, ayar, ad, karakter) {
		const sonDugum = grafKur(b).dugumler.filter((x) => x.ad).pop();
		if (sonDugum) akisiSabitle(b, sonDugum.ad, ayar);
		const mevcut = new Set(basliklar(b));
		let n = 1, yeni = ad || "dugum_1";
		while (mevcut.has(yeni)) yeni = (ad || "dugum") + "_" + ++n;
		const Y = (t, a, g) => yeniSatir(t, a, g, ayar);
		const L = b.satirlar;
		const blok = [];
		if (L.length && L[L.length - 1].tur !== "bos") blok.push(Y("bos", {}, 0));
		blok.push(Y("baslik", { ad: yeni }, 0), Y("konusma", { ad: karakter || ayar.karakterler[0] || ceviri("Karakter"), ifade: "", metin: "" }, 0), Y("git", { hedef: "END" }, 0));
		if (L.length && !b.sondaSatirSonu) b.sondaSatirSonu = true;
		satirEkle(b, L.length, blok);
		return yeni;
	}

	function kopyaSatir(s, girinti) {
		const c = Object.assign({}, s);
		if (Array.isArray(s.argumanlar)) c.argumanlar = s.argumanlar.slice();
		if (!s.degisti) c.ham = "\t".repeat(girinti) + s.ham.replace(/^\t*/, "");
		c.girinti = girinti;
		return c;
	}

	function altAgacKopyala(d, girinti) {
		const sonuc = [kopyaSatir(d.s, girinti)];
		for (const c of d.cocuklar) sonuc.push(...altAgacKopyala(c, girinti + 1 + (c.s.girinti - d.s.girinti - 1)));
		return sonuc;
	}

	/**
	 * İç içe seçenek/koşul içeren başlıkları, anlamı değişmeden ayrı başlıklara (düğümlere) böler.
	 * Zaten düz olan başlıklara dokunmaz. Dönüş: oluşturulan yeni başlık sayısı.
	 */
	function dugumlereAyir(b, ayar, sadeceAd) {
		ayar = ayar || VARSAYILAN_AYAR;
		const mevcut = new Set(basliklar(b));
		const benzersiz = (taban) => { let ad = taban, n = 2; while (mevcut.has(ad)) ad = taban + "_" + n++; mevcut.add(ad); return ad; };
		const Y = (t, a, g) => yeniSatir(t, a, g, ayar);
		let yeniSayisi = 0;
		const g0 = grafKur(b);
		const hedefler = g0.dugumler.filter((n) => n.ad && n.karmasik && (!sadeceAd || n.ad === sadeceAd));
		for (const n0 of hedefler.reverse()) {
			// İndeksler sondan başa işlendiği için geçerli kalır.
			const g = grafKur(b);
			const n = g.adlar.get(n0.ad);
			const kok = agacKur(b, true);
			const ust = kok.cocuklar;
			const ilk = ust.findIndex((d) => d.i === n.bas);
			const seq = [];
			for (let k = ilk + 1; k < ust.length && ust[k].s.tur !== "baslik"; k++) seq.push(ust[k]);

			const bolumler = [];
			const bol = (liste, ad, sonra) => {
				const ana = { ad, satirlar: [] };
				bolumler.push(ana);
				let k = 0;
				while (k < liste.length) {
					const d = liste[k], s = d.s;
					if (s.tur === "secenek" || (s.tur === "kosul" && s.kosulTur === "if")) {
						const grup = [d];
						k++;
						if (s.tur === "secenek") while (k < liste.length && liste[k].s.tur === "secenek") grup.push(liste[k++]);
						else while (k < liste.length && liste[k].s.tur === "kosul" && liste[k].s.kosulTur !== "if") grup.push(liste[k++]);
						const kalan = liste.slice(k);
						let devam = sonra;
						const altlar = [];
						const dolu = kalan.filter((x) => x.s.tur !== "yorum");
						let devamBolumu = false;
						if (dolu.length === 1 && dolu[0].s.tur === "git" && dolu[0].cocuklar.length === 0) devam = dolu[0].s.hedef;
						else if (dolu.length) { devam = benzersiz(ad + "_devam"); devamBolumu = true; }
						grup.forEach((o, m) => {
							if (o.s.tur === "secenek") {
								const ic = satirIciAtlamalar(o.s.metin)[0];
								const c = kopyaSatir(o.s, 0);
								let ek = null;
								if (o.cocuklar.length === 0) { if (!ic) ek = devam; }
								else if (tekGit(o) && !ic) ek = o.cocuklar[0].s.hedef;
								else if (tekGit(o) && ic) { /* önce çocuk gider: çocuğun hedefi geçerli */ ek = null; c.metin = c.metin.replace(/\s*=><? [^\[\]]*?\s*(?=$|\[)/, ""); c.degisti = true; ek = o.cocuklar[0].s.hedef; }
								else { const cad = benzersiz(ad + "_" + (m + 1)); if (ic) { c.metin = c.metin.replace(/\s*=><? [^\[\]]*?\s*(?=$|\[)/, ""); } ek = cad; altlar.push([o.cocuklar, cad, ic || devam]); }
								if (ek) { c.metin = c.metin.replace(/\s+$/, "") + " => " + ek; c.degisti = true; }
								ana.satirlar.push(c);
							} else {
								ana.satirlar.push(kopyaSatir(o.s, 0));
								if (tekGit(o)) ana.satirlar.push(kopyaSatir(o.cocuklar[0].s, 1));
								else {
									const cad = benzersiz(ad + "_" + (o.s.kosulTur === "else" ? "degilse" : "eger"));
									ana.satirlar.push(Y("git", { hedef: cad }, 1));
									altlar.push([o.cocuklar, cad, devam]);
								}
							}
						});
						if (s.tur === "kosul" && grup[grup.length - 1].s.kosulTur !== "else") {
							ana.satirlar.push(Y("kosul", { kosulTur: "else", kosul: "", ikiNokta: "" }, 0), Y("git", { hedef: devam }, 1));
						}
						for (const [l, a, so] of altlar) bol(l, a, so);
						if (devamBolumu) bol(kalan, devam, sonra);
						return;
					}
					if (s.tur === "git" && d.cocuklar.length === 0) {
						while (k < liste.length) ana.satirlar.push(...altAgacKopyala(liste[k++], 0));
						return;
					}
					ana.satirlar.push(...altAgacKopyala(d, 0));
					k++;
				}
				ana.satirlar.push(Y("git", { hedef: sonra }, 0));
			};
			bol(seq, n.ad, n.sonraki);

			const L = b.satirlar;
			const ic = dugumIcSonu(b, n);
			const cikti = [L[n.bas]];
			bolumler.forEach((bl, k) => {
				if (k > 0) { cikti.push(Y("bos", {}, 0), Y("baslik", { ad: bl.ad }, 0)); yeniSayisi++; }
				cikti.push(...bl.satirlar);
			});
			cikti.forEach((s) => { if (s.degisti === false && s.sonu === undefined) s.sonu = ""; });
			const sonlar = cikti.map((s) => s.sonu);
			L.splice(n.bas, ic - n.bas, ...cikti);
			// Taşınan satırların satır sonlarını sıfırla, sonra tutarlı hâle getir
			cikti.forEach((s, k) => { if (k < cikti.length - 1 && !sonlar[k]) s.sonu = ""; });
			const sonSatir = cikti[cikti.length - 1];
			if (n.bas + cikti.length < L.length && !sonSatir.sonu) sonSatir.sonu = b.eol;
			satirSonlariniDuzelt(b);
		}
		return yeniSayisi;
	}

	const api = {
		ceviri: null,
		bicimKaydet, bicimBul, bicimler, varsayilanBicim, bicimSec,
		grafKur, hedefAyarla, secenekEkle, kosulEkle, portSil, dugumEkle, akisiSabitle, dugumlereAyir,
		VARSAYILAN_AYAR, ayarBirlestir,
		baytCoz, baytYap,
		dosyaAdi, degerOku, degerYaz, tirnakla, sayiMi, argumanAyir,
		satirCozumle, satirUret, satirMetni, anlaticiKacis,
		belgeOku, belgeYaz, yeniSatir, satirGuncelle, turDegistir,
		kapsayiciMi, blokSonu, satirEkle, blokSil, satirSil, blokTasi, ustuSabitMi, girintiDegistir,
		incele, basliklar, satirIciAtlamalar, degiskenleriBul, esyalariBul, karakterleriBul,
		ifadeHesapla, agacKur,
	};
	return api;
});
