// Belge deposu ve yedekler.
//
// Her belge tek bir düz dosyadır: <ad><uzantı> (UTF-8 JSON, elle de okunur; uzantı ortak/kimlik.js'te).
// Aynı dosya üç yerde tutulur: ana klasör + iki yedek klasörü.
//   - Kaydederken önce ana klasöre (geçici dosya + yeniden adlandırma, yarım yazılmış dosya kalmaz),
//     sonra her yedek klasörüne yazılır. Yedeklerde eski sürümler "eski/" altında da durur: son 10, son bir gün için saatte bir, son bir ay için günde bir.
//   - Açarken ana kopya yoksa ya da bozuksa en yeni sağlam yedek kullanılır ve ana kopya onarılır.
//   - Bir yedek dosyasını elle ana klasöre (ya da herhangi bir yedek klasörüne) kopyalamak yeter:
//     uygulama onu görür ve açar.
// Bu modül Electron'a bağlı değildir; Node testleriyle denenir.

const fs = require("node:fs");
const path = require("node:path");

const KIMLIK = require("../ortak/kimlik.js");
const { t } = require("../ortak/dil.js");
const UZANTI = KIMLIK.belgeUzantisi;
const BICIM = KIMLIK.kimlik;
const SON_SURUM_SAYISI = 10; // en yeniler hep durur; daha eskilerden son bir günde saat başı, son bir ayda gün başı birer sürüm

const ADI_UZUNLUGU = 80;

/** Adı dosya adına uygun hâle getirir (kısaltmadan). */
function adTemizle(ad) {
	return String(ad).replace(/[<>:"/\\|?*\u0000-\u001f]/g, "").replace(/\s+/g, " ").trim().replace(/[. ]+$/, "");
}

function dosyaAdiTemizle(ad) {
	return adTemizle(ad).slice(0, ADI_UZUNLUGU) || t("Adsız");
}

/** Windows'ta dosya adları büyük/küçük harfe duyarsızdır. */
const ayniAd = (a, b) => String(a).normalize("NFC").toLowerCase() === String(b).normalize("NFC").toLowerCase();

const kacir = (m) => m.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** "eski/" klasöründeki bir sürüm dosyası bu belgeye mi ait? ("a" ile "a (2)" karışmasın) */
const surumDeseni = (taban) => new RegExp("^" + kacir(taban) + " \\(\\d{4}-\\d\\d-\\d\\d \\d\\d\\.\\d\\d\\)" + kacir(UZANTI) + "$");

const iki = (n) => String(n).padStart(2, "0");
/** Sürüm dosyasının adındaki zaman (bilgisayarın saatiyle): "2026-12-26 21.40" */
const zamanAdi = (d) => `${d.getFullYear()}-${iki(d.getMonth() + 1)}-${iki(d.getDate())} ${iki(d.getHours())}.${iki(d.getMinutes())}`;

/** Sürüm dosyalarından (ad sırasında) artık tutulmayacak olanlar. */
function atilacakSurumler(adlar, simdi) {
	const tut = new Set(adlar.slice(-SON_SURUM_SAYISI)), dolu = new Set();
	for (const x of [...adlar].reverse()) {
		const m = /\((\d{4})-(\d\d)-(\d\d) (\d\d)\.(\d\d)\)[^)]*$/.exec(x);
		if (!m) { tut.add(x); continue; }
		const yas = (simdi - new Date(+m[1], m[2] - 1, +m[3], +m[4], +m[5])) / 3600000;
		const dilim = yas <= 24 ? "s" + m[0].slice(1, 14) : yas <= 24 * 31 ? "g" + m[0].slice(1, 11) : null;
		if (dilim && !dolu.has(dilim)) { dolu.add(dilim); tut.add(x); }
	}
	return adlar.filter((x) => !tut.has(x));
}

/** Dosyayı yarım bırakmadan yazar. */
function guvenliYaz(dosya, metin) {
	fs.mkdirSync(path.dirname(dosya), { recursive: true });
	const gecici = dosya + ".yaziliyor";
	fs.writeFileSync(gecici, metin, "utf8");
	fs.renameSync(gecici, dosya);
}

/** Belgeyi belge dosyasının metnine çevirir (her yerde aynı biçim). */
function belgeMetni(veri) {
	veri = Object.assign({}, veri, { bicim: BICIM, surum: 1, degisme: new Date().toISOString() });
	return JSON.stringify(veri, null, "\t") + "\n";
}

/** Dosyayı okur ve belge olarak doğrular. Bozuksa null. */
function belgeOku(dosya) {
	try {
		const metin = fs.readFileSync(dosya, "utf8").replace(/^﻿/, "");
		const v = JSON.parse(metin);
		if (!v || v.bicim !== BICIM || typeof v.icerik !== "string") return null;
		return { veri: v, metin, degisme: Date.parse(v.degisme) || fs.statSync(dosya).mtimeMs };
	} catch (_) {
		return null;
	}
}

class Depo {
	/**
	 * @param {string} anaKlasor  belgelerin asıl yeri
	 * @param {string[]} yedekKlasorleri  ek kopyaların yerleri
	 */
	constructor(anaKlasor, yedekKlasorleri = []) {
		this.ana = anaKlasor;
		this.yedekler = yedekKlasorleri.filter(Boolean);
		fs.mkdirSync(this.ana, { recursive: true });
		for (const y of this.yedekler) this.yedekKlasoruHazirla(y);
	}

	yedekKlasoruHazirla(y) {
		try {
			fs.mkdirSync(y, { recursive: true });
			const bilgi = path.join(y, t("BU KLASÖR NEDİR.txt"));
			if (!fs.existsSync(bilgi)) {
				fs.writeFileSync(bilgi, [
					t("Bu klasör {ad} uygulamasının yedek klasörüdür.", { ad: KIMLIK.ad }),
					"",
					t("Buradaki her {uzanti} dosyası bir belgenin tam kopyasıdır.", { uzanti: UZANTI }),
					t("Bir belge kaybolursa: buradaki {uzanti} dosyasını kopyalayıp uygulamanın belge klasörüne", { uzanti: UZANTI }),
					t("(Ayarlar > Belgelerin yeri) yapıştır, ya da hiçbir şey yapma: uygulama açılınca yedekten"),
					t("kendisi geri getirir."),
					"",
					t("\"eski\" klasöründe her belgenin son 10 kaydı tarihleriyle durur."),
					"",
				].join("\r\n"), "utf8");
			}
			return true;
		} catch (_) {
			return false;
		}
	}

	tumKlasorler() {
		return [this.ana, ...this.yedekler];
	}

	dosyaYolu(klasor, ad) {
		return path.join(klasor, this.dosyaTabani(ad) + UZANTI);
	}

	/** Belgenin dosya adı (uzantısız). Elle kopyalanmış uzun adlı bir dosya varsa onun adı kullanılır. */
	dosyaTabani(ad) {
		const tam = adTemizle(ad);
		if (tam.length > ADI_UZUNLUGU && this.tumKlasorler().some((k) => fs.existsSync(path.join(k, tam + UZANTI)))) return tam;
		return dosyaAdiTemizle(ad);
	}

	/** Bütün klasörlerdeki belgeler; her ad için en yeni sağlam kopya. */
	listele() {
		const enIyi = new Map();
		for (const k of this.tumKlasorler()) {
			let adlar = [];
			try { adlar = fs.readdirSync(k).filter((x) => x.toLowerCase().endsWith(UZANTI)); } catch (_) { continue; }
			for (const dosya of adlar) {
				const ad = dosya.slice(0, -UZANTI.length);
				const b = belgeOku(path.join(k, dosya));
				if (!b) continue;
				const onceki = enIyi.get(ad);
				if (!onceki || b.degisme > onceki.degisme) enIyi.set(ad, { ad, baslik: b.veri.baslik || ad, disKopyalar: b.veri.disKopyalar || [], degisme: b.degisme, klasor: k, anaKopya: k === this.ana });
			}
		}
		return [...enIyi.values()].sort((a, b) => b.degisme - a.degisme);
	}

	/**
	 * Belgeyi açar. Ana kopya yoksa/bozuksa ya da yedek daha yeniyse yedekten alır ve ana kopyayı onarır.
	 * Dönüş: { veri, kaynak, onarildi } ya da null.
	 */
	oku(ad) {
		const adaylar = this.tumKlasorler().map((k) => ({ k, b: belgeOku(this.dosyaYolu(k, ad)) })).filter((x) => x.b);
		if (!adaylar.length) return null;
		adaylar.sort((x, y) => y.b.degisme - x.b.degisme);
		const en = adaylar[0];
		const anaKopya = adaylar.find((x) => x.k === this.ana);
		let onarildi = false;
		if (!anaKopya || anaKopya.b.degisme < en.b.degisme) {
			guvenliYaz(this.dosyaYolu(this.ana, ad), en.b.metin);
			onarildi = true;
		}
		return { veri: en.b.veri, kaynak: en.k, onarildi };
	}

	/** Belgeyi ana klasöre ve bütün yedeklere yazar. Dönüş: kaç yere yazıldığı ve hatalar. */
	yaz(ad, veri) {
		const metin = belgeMetni(veri);
		const sonuc = { yazilan: 0, hatalar: [] };
		guvenliYaz(this.dosyaYolu(this.ana, ad), metin); // ana kopya yazılamazsa hata fırlasın
		sonuc.yazilan++;
		for (const y of this.yedekler) {
			try {
				this.yedekKlasoruHazirla(y);
				guvenliYaz(this.dosyaYolu(y, ad), metin);
				this.eskiSurumEkle(y, ad, metin);
				sonuc.yazilan++;
			} catch (e) {
				sonuc.hatalar.push({ klasor: y, mesaj: e.message });
			}
		}
		return sonuc;
	}

	eskiSurumEkle(y, ad, metin) {
		const eski = path.join(y, "eski");
		fs.mkdirSync(eski, { recursive: true });
		const taban = this.dosyaTabani(ad);
		// Aynı dakika içinde tekrar kaydedilirse aynı dosyanın üzerine yaz (her tuşta sürüm birikmesin)
		const simdi = new Date(), zaman = zamanAdi(simdi);
		guvenliYaz(path.join(eski, `${taban} (${zaman})${UZANTI}`), metin);
		const surumler = fs.readdirSync(eski).filter((x) => surumDeseni(taban).test(x)).sort();
		for (const x of atilacakSurumler(surumler, simdi)) fs.rmSync(path.join(eski, x), { force: true });
	}

	/** Ad değiştirir (bütün klasörlerde). */
	yenidenAdlandir(eski, yeni) {
		yeni = dosyaAdiTemizle(yeni);
		const yalnizHarf = ayniAd(this.dosyaTabani(eski), yeni); // yalnız büyük/küçük harf değişiyor
		if (!yalnizHarf && this.listele().some((x) => ayniAd(x.ad, yeni))) throw new Error(t("\"{ad}\" adında bir belge zaten var.", { ad: yeni }));
		const b = this.oku(eski);
		if (!b) throw new Error(t("Belge bulunamadı."));
		if (yalnizHarf) {
			// Aynı dosya: yaz + sil onu çöpe atardı. Dosyaları yerinde yeniden adlandır (Windows için ara adla).
			for (const k of this.tumKlasorler()) {
				const d = this.dosyaYolu(k, eski);
				if (!fs.existsSync(d)) continue;
				const ara = d + ".ad-degisiyor";
				fs.renameSync(d, ara);
				fs.renameSync(ara, path.join(k, yeni + UZANTI));
			}
		}
		this.yaz(yeni, Object.assign(b.veri, { baslik: yeni }));
		if (!yalnizHarf) this.sil(eski);
		return yeni;
	}

	/** Siler: ana klasörde "çöp" altına taşır; yedeklerdeki "eski" sürümler kalır. */
	sil(ad) {
		for (const k of this.tumKlasorler()) {
			const d = this.dosyaYolu(k, ad);
			if (!fs.existsSync(d)) continue;
			const cop = path.join(k, "cop");
			fs.mkdirSync(cop, { recursive: true });
			fs.renameSync(d, path.join(cop, `${path.basename(d, UZANTI)} (${Date.now()})${UZANTI}`));
		}
	}

	/** Bir yedeğin "eski" sürümleri (geri yüklemek için). */
	eskiSurumler(ad) {
		const desen = surumDeseni(this.dosyaTabani(ad));
		const sonuc = [];
		for (const y of this.yedekler) {
			const eski = path.join(y, "eski");
			let liste = [];
			try { liste = fs.readdirSync(eski); } catch (_) { continue; }
			for (const x of liste) if (desen.test(x)) sonuc.push({ dosya: path.join(eski, x), ad: x.slice(0, -UZANTI.length) });
		}
		// Aynı sürüm her yedek klasöründe ayrı durur: birini göster (önce ilk yedek klasörü)
		const tekil = new Map();
		for (const s of sonuc) if (!tekil.has(s.ad)) tekil.set(s.ad, s);
		return [...tekil.values()].sort((a, b) => b.ad.localeCompare(a.ad));
	}

	/** Klasörlerin durumu (ayar ekranı için). */
	durum() {
		return this.tumKlasorler().map((k, i) => {
			let yazilabilir = false;
			try { fs.mkdirSync(k, { recursive: true }); fs.accessSync(k, fs.constants.W_OK); yazilabilir = true; } catch (_) { /* yok */ }
			return { klasor: k, rol: i === 0 ? "ana" : "yedek", yazilabilir };
		});
	}
}

module.exports = { atilacakSurumler, zamanAdi, Depo, belgeOku, belgeMetni, guvenliYaz, dosyaAdiTemizle, UZANTI, BICIM };
