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

	/** Dosya, düğüm ve başka araçlardaki adlar için: harf, rakam, _ ; rakamla başlamaz. "Kule Girişi" → "kule_girisi". */
	function tanimlayici(s) {
		const p = dosyaAdi(s || "").replace(/[^a-z0-9_]/g, "_").replace(/_+/g, "_").replace(/^_|_$/g, "") || "x";
		return /^[0-9]/.test(p) ? "n_" + p : p;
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
	 *  cagir     =>< baslik            (ortak parça: oraya gider, bitince geri döner)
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

	/** Oyuncunun gördüğü yazı: köşeli etiketler, {{ }} ve => hedef olmadan. */
	function gorunenYazi(metin) {
		return String(metin || "").replace(/\{\{[\s\S]*?\}\}/g, "").replace(/\[(?:if\s|#|ID:|\/?[a-z_]+)[^\]]*\]/gi, "").replace(/\s*=><? [^\[\]]*$/, "").replace(/\s+/g, " ").trim();
	}

	/** İki ad arasındaki harf farkı (yer değiştirme tek hata sayılır). */
	function harfFarki(a, b) {
		const d = Array.from({ length: a.length + 1 }, (_x, i) => [i]);
		for (let j = 0; j <= b.length; j++) d[0][j] = j;
		for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) {
			d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
			if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
		}
		return d[a.length][b.length];
	}

	/**
	 * Ad büyük olasılıkla yanlış yazılmış başka bir karakter mi? sayilar: Map(ad → { sayi, kendi }) (kendi: yazarın
	 * listesinde var, sorulmaz). Benzeyen ad listede olmalı ya da belgede daha çok geçmeli. Dönüş: ad ya da null.
	 */
	function benzerKarakter(ad, sayilar) {
		const ben = sayilar.get(ad) || { sayi: 0 };
		if (ben.kendi || /\{\{/.test(ad)) return null;
		const sade = (x) => x.toLocaleLowerCase("tr");
		const rakam = (x) => x.replace(/\D/g, "");
		let iyi = null;
		for (const [k, o] of sayilar) {
			if (k === ad || rakam(k) !== rakam(ad) || !(o.kendi || o.sayi > ben.sayi)) continue;
			const uzun = Math.max(k.length, ad.length), fark = harfFarki(sade(k), sade(ad));
			if (fark > (uzun >= 8 ? 2 : uzun >= 4 ? 1 : 0)) continue;
			if (!iyi || fark < iyi.fark) iyi = { k, fark };
		}
		return iyi && iyi.k;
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
		const kosulDenetle = (i, kosul) => {
			const sorun = kosulSorunu(kosul);
			if (sorun === "cumle") ekle(i, "hata", "Bu koşul düz bir cümle; oyun bu diyaloğu açamaz. Olaya çevir ya da nota dönüştür.", "olay");
			else if (sorun === "harf") ekle(i, "hata", "Koşuldaki adda Türkçe harf var (ı, ş, ğ, ü, ö, ç); oyun bu adı okuyamaz.", "harf");
		};
		const hedefKontrol = (i, hedef) => {
			if (!hedef) { ekle(i, "hata", "Nereye gidileceği yazılmamış."); return; }
			if ((bicim.bitisHedefleri || ["END"]).includes(hedef)) return;
			if (hedef.includes("{{")) return; // ifade: dokunma
			if (hedef.includes("/")) {
				// Başka bir diyalog kutusu: belge biliniyorsa var mı diye bakılır; içe alınan dosyalar atlanır
				const takma = hedef.slice(0, hedef.indexOf("/"));
				if (ayar.caprazBul && !L.some((s) => s.tur === "ham" && new RegExp("^\\s*import\\s.*\\sas\\s+" + regexKacis(takma) + "\\s*$").test(s.ham)) && !ayar.caprazBul(hedef))
					ekle(i, "hata", ceviri("“{hedef}” başka bir diyalogda bulunamadı.", { hedef }));
				return;
			}
			if (!bas.has(hedef)) ekle(i, "hata", `"${hedef}" adında bir başlık yok. (Var olanlar: ${[...bas.keys()].join(", ") || "hiç yok"})`);
		};

		const kimlikler = new Map();
		const enUzun = +ayar.en_uzun || 0;
		L.forEach((s, i) => {
			if (s.tur === "bos" || s.tur === "yorum") return;
			if (s.tur === "konusma" || s.tur === "anlatici" || s.tur === "secenek") {
				const k = /\[ID:([^\]]+)\]/.exec(s.metin || "");
				if (k) {
					if (kimlikler.has(k[1])) ekle(i, "uyari", ceviri("Çeviri kimliği başka bir satırla aynı ({k}). Çeviride ve seslendirmede ikisi tek satır sanılır.", { k: k[1] }), "kimlik");
					else kimlikler.set(k[1], i);
				}
				const boy = enUzun ? gorunenYazi(s.metin).length : 0;
				if (boy > enUzun) ekle(i, "uyari", ceviri("Cümle uzun: {n} harf, sınır {sinir}. Konuşma balonuna sığmayabilir.", { n: boy, sinir: enUzun }), "uzun");
			}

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
			if (s.tur === "kosul" && s.kosulTur !== "else") kosulDenetle(i, s.kosul);
			if (s.tur === "secenek") { const m = /\[if\s+(.*?)\s*\/?\]/.exec(s.metin || ""); if (m) kosulDenetle(i, m[1]); }
			if (s.tur === "degisken" && /[^\x00-\x7f]/.test(s.ad || "")) ekle(i, "hata", "Değişkenin adında Türkçe harf var (ı, ş, ğ, ü, ö, ç); oyun bu adı okuyamaz.", "harf");
			if (kapsayiciMi(s)) {
				let k = i + 1;
				while (k < L.length && (L[k].tur === "bos" || L[k].tur === "yorum")) k++;
				const cocukVar = k < L.length && L[k].girinti > s.girinti;
				if (!cocukVar && s.tur === "kosul") ekle(i, "uyari", "Bu koşulun altında hiç satır yok (altındakiler bir Tab içeride olmalı).");
			}
			// Seçeneklerin hemen üstündeki boş cümle: önceki cümle ekranda kalır, seçenekler onun yanında çıkar
			const secenekOncesi = () => { let k = i + 1; while (k < L.length && (L[k].tur === "bos" || L[k].tur === "yorum")) k++; return k < L.length && L[k].tur === "secenek" && L[k].girinti === s.girinti; };
			if (s.tur === "konusma") {
				if (s.ifade && !s.ifade.includes(",") && !ifadeler.includes(s.ifade))
					ekle(i, "bilgi", `"${s.ifade}" ifadesi listede yok (${ifadeler.join(", ")}).`);
				if (!s.metin.trim() && !secenekOncesi()) ekle(i, "uyari", "Cümle boş.");
			}
			if (s.tur === "anlatici" && !(cumlesiz(s) && secenekOncesi())) {
				if (!s.metin.trim()) ekle(i, "uyari", "Cümle boş.");
				else if (/^[^\s:\[\]{}()]+(?: [^\s:\[\]{}()]+)?:$/u.test(s.metin.trim())) ekle(i, "uyari", `Konuşanın adı var ama cümle boş ("${s.metin.trim()}"). Oyunda anlatıcı bunu söyler.`);
			}
			if (s.tur === "secenek") {
				for (const h of satirIciAtlamalar(s.metin)) hedefKontrol(i, h);
				if (!gorunenYazi(s.metin) && !/\{\{/.test(s.metin)) ekle(i, "uyari", "Seçeneğin yazısı boş.");
			}
			if (s.tur === "git" || s.tur === "cagir") hedefKontrol(i, s.hedef);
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
			const kuyruk = [graf.dugumler[0], ...girisler(b).map((g) => graf.adlar.get(g.ad)).filter(Boolean)];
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
			// Yalnız kendisine hiçbir yerden gelinmeyen düğümler söylenir; ötekiler onların devamıdır.
			if (!dinamik) for (const n of adli) {
				if (!ulasilan.has(n) && n.gelen === 0) ekle(n.baslikSatiri, "bilgi", `"${n.ad}" düğümüne başlangıçtan hiçbir yol gelmiyor. Oyun konuşmayı buradan başlatacaksa "Giriş" olarak işaretle; yoksa bu kısım hiç görünmez.`, "giris");
			}
			// Birbirine dönen ama başlangıçtan ulaşılmayan kümeler: söylenen kopuk düğümlerden gidilemeyen her kümenin ilki
			if (!dinamik) {
				const gorulen = new Set(ulasilan);
				const gez = (n) => {
					const kuyruk2 = [n];
					while (kuyruk2.length) {
						const x = kuyruk2.shift();
						if (!x || gorulen.has(x)) continue;
						gorulen.add(x);
						for (const h of [...x.portlar.map((p) => p.hedef), ...x.icBaglantilar.map((p) => p.hedef), ...hamAtlamalar(x)]) if (graf.adlar.has(h)) kuyruk2.push(graf.adlar.get(h));
					}
				};
				for (const n of adli) if (!ulasilan.has(n) && n.gelen === 0) gez(n);
				for (const n of adli) if (!gorulen.has(n)) {
					ekle(n.baslikSatiri, "bilgi", `"${n.ad}" düğümüne başlangıçtan hiçbir yol gelmiyor. Oyun konuşmayı buradan başlatacaksa "Giriş" olarak işaretle; yoksa bu kısım hiç görünmez.`, "giris");
					gez(n);
				}
			}
		}
		// Bütün dalları aynı yere giden koşullar
		for (const n of graf.dugumler) {
			const k = n.portlar.filter((p) => p.tur === "kosul" || p.tur === "degilse_yok");
			if (k.length > 1 && new Set(k.map((p) => p.hedef)).size === 1 && k[0].satir !== undefined)
				ekle(k[0].satir, "uyari", "Bu koşulun bütün dalları aynı yere gidiyor; koşul hiçbir şeyi değiştirmiyor.");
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
		const tanimli = olaylar(b);
		for (const [ad, i] of okunan) {
			if (atanan.has(ad) || (ayar.atananlar && ayar.atananlar.has(ad))) continue;
			const o = tanimli.get(ad);
			if (o && o.oyun) continue;
			if (o) ekle(i, "bilgi", `"${o.etiket}" olayı bu diyalogda hiç olmuyor. Başka bir diyalogda olmuyorsa "Oyundan gelir" diye işaretle; yoksa hep "olmadı" sayılır.`, "oyun:" + ad);
			else ekle(i, "bilgi", `"${onekAdi}.${ad}" okunuyor ama bu diyalogda hiç atanmıyor. Başka bir diyalog ya da oyun atamıyorsa hep boş (false) kalır.`);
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

	// --- Olaylar ve girişler ------------------------------------------------------------
	//
	// Olay: oyunun hatırladığı, adı düz Türkçe olan bir şey ("Sincap ayrılığı anlattı").
	// Dosyada bir hikâye değişkenidir (hikaye.sincap_ayriligi_anlatti = true); düz adı
	// başlıkların üstündeki bir not satırında durur, oyun motoru bunu okumaz:
	//   # @olay: sincap_ayriligi_anlatti = Sincap ayrılığı anlattı
	//   # @olay: pesinden_kostu = Kuzgun'un peşinden koştu | oyun     ("| oyun": oyun kodu koyar)
	// Giriş: oyunun konuşmayı başlatabildiği başlık. Başlığın altındaki not satırı:
	//   ~ sincap
	//   # @giris: Sincapla konuşunca

	const AYRILMIS = new Set(["not", "and", "or", "in", "null", "self", "true", "false", "if", "elif", "else", "while", "match", "when"]);
	const OLAY_RE = /^@olay:\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*(\|\s*oyun\s*)?$/;
	const GIRIS_RE = /^@giris:\s?(.*)$/;

	/** Oyunun kabul ettiği değişken adı: Türkçe harfsiz, küçük harf, _ ile. "Kuzgun'un peşinden koştu" → "kuzgunun_pesinden_kostu" */
	function asciiAd(metin, enFazla) {
		let s = String(metin || "").replace(/[ıİşŞğĞçÇöÖüÜ]/g, (h) => TR[h]).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
		s = s.replace(/['’`]/g, "").replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "");
		if (enFazla && s.length > enFazla) s = s.slice(0, enFazla).replace(/_[^_]*$/, "") || s.slice(0, enFazla);
		if (!s) s = "olay";
		if (/^\d/.test(s)) s = "_" + s;
		// Oyunun ifade dilinde ayrılmış kelimeler değişken adı olamaz ("Not" → "not" koşulu bozar)
		if (AYRILMIS.has(s)) s += "_";
		return s;
	}

	/** Metindeki olay tanımları (bütün belgeden toplanabilsin diye düz metinden de okunur). Map(ad → { etiket, oyun }) */
	function olaylariBul(metin) {
		const m = new Map();
		for (const satir of String(metin || "").split(/\r?\n/)) {
			const x = /^\s*#\s*(@olay:.*)$/.exec(satir);
			const o = x && OLAY_RE.exec(x[1].trim());
			if (o && !m.has(o[1])) m.set(o[1], { etiket: o[2] || o[1].replace(/_/g, " "), oyun: !!o[3] });
		}
		return m;
	}

	/** Belgedeki olay tanım satırları: Map(ad → { etiket, oyun, satir }) */
	function olaylar(b) {
		const m = new Map();
		b.satirlar.forEach((s, i) => {
			if (s.tur !== "yorum") return;
			const o = OLAY_RE.exec(String(s.metin || "").trim());
			if (o && !m.has(o[1])) m.set(o[1], { etiket: o[2] || o[1].replace(/_/g, " "), oyun: !!o[3], satir: i });
		});
		return m;
	}

	/** Olayın tanımını yazar ya da günceller. Yeni tanımlar dosyanın en üstündeki not satırlarına eklenir. */
	function olayYaz(b, ad, etiket, oyun, ayar) {
		const metin = `@olay: ${ad} = ${String(etiket || ad).replace(/[\r\n|]+/g, " ").replace(/\s+/g, " ").trim()}${oyun ? " | oyun" : ""}`;
		const var_ = olaylar(b).get(ad);
		if (var_) { if (b.satirlar[var_.satir].metin !== metin) satirGuncelle(b.satirlar[var_.satir], { metin }); return; }
		let k = 0;
		while (k < b.satirlar.length && b.satirlar[k].tur === "yorum" && OLAY_RE.test(String(b.satirlar[k].metin || "").trim())) k++;
		satirEkle(b, k, [yeniSatir("yorum", { metin }, 0, ayar)]);
	}

	/** Düz addan olay adı bulur ya da yeni bir ad üretir (var olanlarla çakışmadan). */
	function olayAdiBul(b, etiket, digerleri) {
		const hepsi = new Map([...(digerleri || new Map()), ...olaylar(b)]);
		const sade = (x) => String(x).replace(/\s+/g, " ").trim().toLocaleLowerCase("tr");
		const ayni = [...hepsi].find(([, o]) => sade(o.etiket) === sade(etiket));
		if (ayni) return ayni[0];
		const kok = asciiAd(etiket, 40);
		let ad = kok, n = 2;
		while (hepsi.has(ad)) ad = kok + "_" + n++;
		return ad;
	}

	/** Başlığın giriş etiketi (yoksa ""). */
	function girisEtiketi(b, baslikIndeksi) {
		const L = b.satirlar;
		for (let i = baslikIndeksi + 1; i < L.length && L[i].tur === "yorum"; i++) {
			const m = GIRIS_RE.exec(String(L[i].metin || "").trim());
			if (m) return m[1].trim() || L[baslikIndeksi].ad;
		}
		return "";
	}

	/** Girişler: işaretli başlıklar. Hiç işaret yoksa ilk başlık. [{ ad, etiket, satir, isaretli }] */
	function girisler(b) {
		const g = [];
		b.satirlar.forEach((s, i) => { if (s.tur === "baslik") { const e = girisEtiketi(b, i); if (e) g.push({ ad: s.ad, etiket: e, satir: i, isaretli: true }); } });
		const ilk = b.satirlar.findIndex((s) => s.tur === "baslik");
		if (ilk >= 0 && !g.some((x) => x.satir === ilk)) g.unshift({ ad: b.satirlar[ilk].ad, etiket: "", satir: ilk, isaretli: false });
		return g;
	}

	/**
	 * Basit koşul: olaylar "ve" ya da "veya" ile (hepsi aynı bağlaçla), her biri olduysa/olmadıysa.
	 * "hikaye.a and not hikaye.b" → { baglac: "and", terimler: [{ ad: "a", degil: false }, { ad: "b", degil: true }] }
	 * Başka biçimdeki ifadeler için null.
	 */
	function kosulCoz(kosul, ayar) {
		const onek = regexKacis((ayar && ayar.degisken_oneki) || "hikaye");
		const k = String(kosul || "").trim();
		if (!k) return null;
		const parcalar = k.split(/\s+(and|or|&&|\|\|)\s+/);
		const baglaclar = parcalar.filter((_, i) => i % 2 === 1).map((x) => (x === "&&" ? "and" : x === "||" ? "or" : x));
		if (new Set(baglaclar).size > 1) return null;
		const terimler = [];
		for (let i = 0; i < parcalar.length; i += 2) {
			const m = new RegExp("^(not\\s+|!\\s*)?" + onek + "\\.([A-Za-z_][A-Za-z0-9_]*)(?:\\s*==\\s*(true|false))?$").exec(parcalar[i].trim());
			if (!m) return null;
			terimler.push({ ad: m[2], degil: !!m[1] !== (m[3] === "false") });
		}
		return { baglac: baglaclar[0] || "and", terimler };
	}

	/** kosulCoz'un tersi. */
	function kosulYaz(yapi, ayar) {
		const onek = (ayar && ayar.degisken_oneki) || "hikaye";
		return yapi.terimler.map((t) => (t.degil ? "not " : "") + onek + "." + t.ad).join(" " + (yapi.baglac === "or" ? "or" : "and") + " ");
	}

	/**
	 * Koşul oyunun anlayacağı bir ifade değil mi? (düz bir cümle, kesme işareti, iki kelime yan yana…)
	 * Dönüş: null (sorun yok), "cumle" (ifade değil), "harf" (değişken adında Türkçe harf var).
	 */
	function kosulSorunu(kosul) {
		const k = String(kosul || "").trim();
		if (!k) return null;
		// Kelimeleri sırayla oku; tırnak açılıp kapanmıyorsa (kuzgun'un…) ya da iki ad yan yanaysa bu bir cümledir.
		// Önizlemenin hesaplayamadığı ama oyunun anlayabileceği ifadeler ("a" in x, x % 2, x[0]) hata sayılmaz.
		const r = /\s*("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|\d+(?:\.\d+)?|[\p{L}_][\p{L}\p{N}_]*(?:\.[\p{L}_][\p{L}\p{N}_]*)*|\S)/guy;
		const ANAHTAR = new Set(["and", "or", "not", "in", "is", "true", "false", "null"]);
		let m, onceki = null, harf = false;
		while ((m = r.exec(k))) {
			const x = m[1];
			if (x === "'" || x === "\u2019" || x === '"') return "cumle"; // kapanmayan tırnak
			const ad = /^[\p{L}_]/u.test(x) && !ANAHTAR.has(x);
			if (ad && onceki === "ad") return "cumle";
			if (ad && /[^\x00-\x7f]/.test(x)) harf = true;
			onceki = ad ? "ad" : ANAHTAR.has(x) ? "anahtar" : /^["'\d]/.test(x) ? "deger" : x;
			if (onceki === ")" || onceki === "]") onceki = "ad"; // f(x) y → yan yana
		}
		return harf ? "harf" : null;
	}

	/** Koşul yazısındaki baştaki "Eğer"i atar (yazar zaten "Eğer" diye başlatmışsa). */
	function egerAt(metin) {
		return String(metin || "").trim().replace(/^(eğer|eger|if)\s+/i, "");
	}

	/**
	 * Düz cümleyle yazılmış koşulu olaya çevirir: cümle olayın düz adı olur, koşul "hikaye.<ad>" olur.
	 * i: koşul satırı ya da [if …] koşullu seçenek. Dönüş: olayın adı (çevrilemediyse null).
	 */
	function olayaCevir(b, i, ayar, digerOlaylar) {
		ayar = ayar || VARSAYILAN_AYAR;
		const s = b.satirlar[i];
		const onek = ayar.degisken_oneki || "hikaye";
		let cumle, yaz;
		if (s && s.tur === "kosul" && s.kosulTur !== "else") { cumle = s.kosul; yaz = (k) => satirGuncelle(s, { kosul: k }); }
		else if (s && s.tur === "secenek") {
			const m = /\[if\s+(.*?)\s*\/?\]/.exec(s.metin);
			if (!m) return null;
			cumle = m[1]; yaz = (k) => satirGuncelle(s, { metin: s.metin.replace(m[0], `[if ${k} /]`) });
		} else return null;
		const etiket = egerAt(cumle).replace(/\s+/g, " ");
		if (!etiket) return null;
		const ad = olayAdiBul(b, etiket, digerOlaylar);
		yaz(onek + "." + ad);
		if (!olaylar(b).has(ad)) {
			const baska = digerOlaylar && digerOlaylar.get(ad);
			olayYaz(b, ad, baska ? baska.etiket : etiket, baska ? baska.oyun : false, ayar);
		}
		return ad;
	}

	/** Türkçe harfli değişken adlarını oyunun okuyacağı adlara çevirir (bütün dosyada). Dönüş: değişen ad sayısı. */
	function degiskenAdlariniDuzelt(b, ayar) {
		ayar = ayar || VARSAYILAN_AYAR;
		const onek = ayar.degisken_oneki || "hikaye";
		const r = new RegExp("\\b" + regexKacis(onek) + "\\.([\\p{L}_][\\p{L}\\p{N}_]*)", "gu");
		const eslesme = new Map();
		// Var olan adlarla çakışmasın: "ışık" ile "isik" ayrı kalmalı
		const kullanilan = new Set();
		for (const s of b.satirlar) {
			if (s.tur === "degisken" && s.ad) kullanilan.add(s.ad);
			for (const m of [s.kosul, s.metin, s.deger, s.ham].filter(Boolean).join(" ").matchAll(r)) kullanilan.add(m[1]);
		}
		for (const ad of olaylar(b).keys()) kullanilan.add(ad);
		const yeniAd = (ad) => {
			if (!eslesme.has(ad)) {
				const kok = asciiAd(ad);
				let y = kok, n = 2;
				while (kullanilan.has(y)) y = kok + "_" + n++;
				kullanilan.add(y);
				eslesme.set(ad, y);
			}
			return eslesme.get(ad);
		};
		const cevir = (metin) => String(metin).replace(r, (tam, ad) => (/[^\x00-\x7f]/.test(ad) ? onek + "." + yeniAd(ad) : tam));
		for (const s of b.satirlar) {
			if (s.tur === "kosul" && s.kosul) { const y = cevir(s.kosul); if (y !== s.kosul) satirGuncelle(s, { kosul: y }); }
			else if (s.tur === "degisken") {
				if (/[^\x00-\x7f]/.test(s.ad) && (!s.onek || s.onek === onek)) satirGuncelle(s, { ad: yeniAd(s.ad) });
				const y = cevir(s.deger); if (y !== s.deger) satirGuncelle(s, { deger: y });
			} else if ((s.tur === "secenek" || s.tur === "konusma" || s.tur === "anlatici") && s.metin) { const y = cevir(s.metin); if (y !== s.metin) satirGuncelle(s, { metin: y }); }
		}
		return eslesme.size;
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

	/** Bir kerelik seçenek: altında yalnız kendi "seçildi" işareti ve bir atlama var. */
	function birKezGit(d) {
		const c = d.cocuklar;
		return d.s.tur === "secenek" && c.length === 2 && c[0].s.tur === "degisken" && /^secildi_/.test(c[0].s.ad) && c[1].s.tur === "git" && !c[0].cocuklar.length && !c[1].cocuklar.length;
	}

	function grafKur(b) {
		const kok = agacKur(b);
		const dugumler = [];
		let cur = null;
		for (const d of kok.cocuklar) {
			if (d.s.tur === "baslik") { cur = { ad: d.s.ad, baslikSatiri: d.i, ogeler: [] }; dugumler.push(cur); }
			else {
				if (!cur && d.s.tur === "ham" && /^\s*(import|using)\s/.test(d.s.ham)) continue; // dosya başı bildirimleri düğüm değil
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
			if (grup.every((x) => x.cocuklar.length === 0 || tekGit(x) || birKezGit(x))) {
				n.bitis = "secenek";
				govdeSon = j;
				for (const x of grup) {
					const ic = satirIciAtlamalar(x.s.metin)[0];
					const p = { tur: "secenek", etiket: x.s.metin, satir: x.i };
					if (ic) p.hedef = ic;
					else if (tekGit(x)) { p.hedef = x.cocuklar[0].s.hedef; p.cocukSatir = x.cocuklar[0].i; }
					else if (birKezGit(x)) { p.hedef = x.cocuklar[1].s.hedef; p.cocukSatir = x.cocuklar[1].i; }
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
				if (x.s.tur === "git" || x.s.tur === "cagir") n.icBaglantilar.push({ hedef: x.s.hedef, satir: x.i });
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

	/**
	 * Cümlesi yazılmamış konuşmanın konuşanı: "Ada: " (yoksa ""). Sondaki boşluk onu "Karar ver:" gibi bir anlatıcı
	 * cümlesinden ayırır; boşluk yoksa ad bilinen bir karakter olmalıdır.
	 */
	function bosKonusan(s, bilinen) {
		const m = s.tur === "anlatici" && /^([^:]+):$/.exec(s.metin || "");
		return m && ((!s.degisti && /:[ \t]+$/.test(s.ham || "")) || (bilinen && bilinen.has(m[1]))) ? m[1] : "";
	}
	/** Cümlesi yazılmamış satır mı? */
	const cumlesiz = (s, bilinen) => (s.tur === "konusma" || s.tur === "anlatici") && !/\{\{/.test(s.metin || "") && (!gorunenYazi(s.metin) || !!bosKonusan(s, bilinen));

	const secenekMetni = (metin, hedef) => (metin ? metin + " " : "") + "=> " + hedef;

	// --- Bir kerelik seçenek ------------------------------------------------------------
	//   - Soru [if not hikaye.secildi_soru /]
	//   	$> hikaye.secildi_soru = true
	//   	=> cevap

	const birKezDeseni = (ayar) => new RegExp("(?:\\s+and\\s+)?not\\s+" + regexKacis((ayar && ayar.degisken_oneki) || "hikaye") + "\\.(secildi_[A-Za-z0-9_]+)");

	/** Seçenek yazısını bir kerelik işaretinden ayırır: { metin, ad } (ad: işaretin adı ya da ""). */
	function birKezAyir(metin, ayar) {
		const m = String(metin || ""), k = /\[if\s+(.*?)\s*\/?\]/.exec(m), r = k && birKezDeseni(ayar).exec(k[1]);
		if (!r) return { metin: m, ad: "" };
		const kalan = k[1].replace(r[0], "").trim();
		return { metin: kalan ? m.replace(k[0], "[if " + kalan + " /]") : (m.slice(0, k.index).replace(/\s+$/, "") + m.slice(k.index + k[0].length)), ad: r[1] };
	}

	/** birKezAyir'ın tersi. */
	function birKezKat(metin, ad, ayar) {
		if (!ad) return metin;
		const kosul = "not " + ((ayar && ayar.degisken_oneki) || "hikaye") + "." + ad;
		const k = /\[if\s+(.*?)\s*\/?\]/.exec(metin);
		if (k) return metin.replace(k[0], "[if " + k[1] + " and " + kosul + " /]");
		const j = /\s*=><? [^\[\]]*$/.exec(metin), yer = j ? j.index : metin.length;
		return metin.slice(0, yer) + " [if " + kosul + " /]" + metin.slice(yer);
	}

	/** Seçeneği bir kerelik yapar ya da geri çevirir. kullanilan: bütün belgedeki değişken adları (çakışmasın). */
	function birKezAyarla(b, i, acik, ayar, kullanilan) {
		const s = b.satirlar[i];
		if (!s || s.tur !== "secenek") return false;
		const simdi = birKezAyir(s.metin, ayar);
		if (!!simdi.ad === !!acik) return false;
		if (!acik) {
			satirGuncelle(s, { metin: simdi.metin });
			const j = b.satirlar.slice(i + 1, blokSonu(b, i)).findIndex((x) => x.tur === "degisken" && x.ad === simdi.ad);
			if (j >= 0) satirSil(b, i + 1 + j);
			return true;
		}
		const var_ = new Set([...(kullanilan || []), ...degiskenleriBul(belgeYaz(b), ayar)]);
		const kok = "secildi_" + (gorunenYazi(s.metin) ? asciiAd(gorunenYazi(s.metin), 24) : "secenek").replace(/^_+/, "");
		let ad = kok, n = 2;
		while (var_.has(ad)) ad = kok + "_" + n++;
		// Satır içindeki atlama alta iner: seçilince önce işaretlenir, sonra gidilir
		const hedef = satirIciAtlamalar(s.metin)[0];
		let hedefSatiri = null, metin = s.metin;
		if (hedef) { metin = metin.replace(/\s*=><? [^\[\]]*?\s*(?=$|\[)/, " ").trim(); hedefSatiri = yeniSatir("git", { hedef }, s.girinti + 1, ayar); }
		else {
			const n0 = grafKur(b).dugumler.find((x) => i >= x.bas && i < x.son), p = n0 && n0.portlar.find((x) => x.satir === i && x.ortuk);
			if (p) hedefSatiri = yeniSatir("git", { hedef: p.hedef }, s.girinti + 1, ayar);
		}
		satirGuncelle(s, { metin: birKezKat(metin, ad, ayar) });
		const son = blokSonu(b, i);
		if (hedefSatiri) satirEkle(b, son, [hedefSatiri]);
		satirEkle(b, i + 1, [yeniSatir("degisken", { ad, deger: "true" }, s.girinti + 1, ayar)]);
		return true;
	}

	/** Düğümün sonuna seçenek ekler. Dönüş: başarılı mı. */
	function secenekEkle(b, n, ayar, metin) {
		const Y = (t, a, g) => yeniSatir(t, a, g, ayar);
		const L = b.satirlar;
		if (n.bitis === "secenek") {
			const sonP = n.portlar[n.portlar.length - 1];
			const yer = sonP.cocukSatir !== undefined ? sonP.cocukSatir + 1 : sonP.satir + 1;
			satirEkle(b, yer, [Y("secenek", { metin: secenekMetni(metin, "END") }, 0)]);
			return true;
		}
		if (n.bitis === "git") {
			const p = n.portlar[0];
			L.splice(p.satir, 1, Y("secenek", { metin: secenekMetni(metin, p.hedef) }, 0), Y("secenek", { metin: secenekMetni("", "END") }, 0));
			satirSonlariniDuzelt(b);
			return true;
		}
		if (n.bitis === "akis") {
			satirEkle(b, dugumIcSonu(b, n), [Y("secenek", { metin: secenekMetni(metin, n.sonraki) }, 0), Y("secenek", { metin: secenekMetni("", "END") }, 0)]);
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
								if (birKezGit(o)) { ana.satirlar.push(c, ...o.cocuklar.map((x) => kopyaSatir(x.s, 1))); return; }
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
		ceviri: null, ceviri_: ceviri,
		gorunenYazi, cumlesiz, bosKonusan, benzerKarakter, birKezAyir, birKezKat, birKezAyarla,
		bicimKaydet, bicimBul, bicimler, varsayilanBicim, bicimSec,
		grafKur, hedefAyarla, secenekEkle, kosulEkle, portSil, dugumEkle, akisiSabitle, dugumlereAyir,
		VARSAYILAN_AYAR, ayarBirlestir,
		baytCoz, baytYap,
		dosyaAdi, tanimlayici, degerOku, degerYaz, tirnakla, sayiMi, argumanAyir,
		satirCozumle, satirUret, satirMetni, anlaticiKacis,
		belgeOku, belgeYaz, yeniSatir, satirGuncelle, turDegistir,
		kapsayiciMi, blokSonu, satirEkle, blokSil, satirSil, blokTasi, ustuSabitMi, girintiDegistir,
		incele, basliklar, satirIciAtlamalar, degiskenleriBul, esyalariBul, karakterleriBul,
		ifadeHesapla, agacKur,
		asciiAd, olaylariBul, olaylar, olayYaz, olayAdiBul, girisEtiketi, girisler, kosulCoz, kosulYaz, kosulSorunu, egerAt, olayaCevir, degiskenAdlariniDuzelt,
	};
	return api;
});
