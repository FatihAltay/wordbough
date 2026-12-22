// Ortak dosyalar: "Kaydet…" ile bırakılan ya da dışarıdan açılan belge dosyaları.
//
// Aynı dosyayı iki bilgisayar kullanabilir (ör. eşitlenen bir bulut klasöründe). Bunun için her belge ve
// dosya çiftinde en son bilinen içeriğin parmak izi saklanır; dosya ondan farklıysa başkası değiştirmiştir.
// Bu modül Electron'a bağlı değildir; Node testleriyle denenir.

const fs = require("node:fs");
const crypto = require("node:crypto");
const { belgeOku, belgeMetni, guvenliYaz } = require("./depo.js");
const { t } = require("../ortak/dil.js");

/** Belgenin içeriği dışındaki alanlar: her kayıtta ya da her bilgisayarda değişebilir, karşılaştırılmaz. */
const DISARIDA = new Set(["bicim", "surum", "degisme", "baslik", "disKopyalar"]);

function sirala(x) {
	if (Array.isArray(x)) return x.map(sirala);
	if (!x || typeof x !== "object") return x;
	return Object.fromEntries(Object.keys(x).sort().map((k) => [k, sirala(x[k])]));
}

/** Belgenin içeriğinin parmak izi (kayıt zamanı, ad ve bu bilgisayara özgü dosya yolları hariç). */
function parmakIzi(veri) {
	const v = JSON.parse(JSON.stringify(veri));
	for (const k of DISARIDA) delete v[k];
	for (const d of Object.values(v.diyaloglar || {})) delete d.disDosya;
	return crypto.createHash("sha1").update(JSON.stringify(sirala(v))).digest("hex");
}

/** Ortak dosyadan gelen veri: başka bilgisayarın dosya yolları burada kullanılmaz. */
function disaridanGelen(veri) {
	const diyaloglar = {};
	for (const [id, d] of Object.entries(veri.diyaloglar || {})) diyaloglar[id] = Object.assign({}, d, { disDosya: d.disDosya && fs.existsSync(d.disDosya) ? d.disDosya : null });
	return Object.assign({}, veri, { diyaloglar, disKopyalar: [] });
}

class OrtakDosyalar {
	/** @param {string} kayit  parmak izlerinin saklandığı dosya */
	constructor(kayit) {
		this.kayit = kayit;
		try { this.izler = JSON.parse(fs.readFileSync(kayit, "utf8")) || {}; } catch (_) { this.izler = {}; }
	}

	sakla() { guvenliYaz(this.kayit, JSON.stringify(this.izler, null, "\t")); }

	izVer(ad, dosya, iz) {
		if ((this.izler[ad] || {})[dosya] === iz) return;
		(this.izler[ad] = this.izler[ad] || {})[dosya] = iz;
		this.sakla();
	}

	/** Belge bu dosyanın içeriğini aldı. */
	bilindi(ad, dosya, veri) { this.izVer(ad, dosya, parmakIzi(veri)); return true; }

	/**
	 * Dosya ile belgenin karşılaştırması:
	 *   ayni | yok (dosya silinmiş) | okunamadi (bozuk ya da yarım inmiş)
	 *   yeni (yalnız dosya değişmiş) | geride (yalnız belge değişmiş) | cakisma (ikisi de değişmiş)
	 */
	durum(ad, dosya, veri) {
		if (!fs.existsSync(dosya)) return { durum: "yok" };
		const b = belgeOku(dosya);
		if (!b) return { durum: "okunamadi" };
		const disIz = parmakIzi(b.veri), benimIz = parmakIzi(veri), son = (this.izler[ad] || {})[dosya];
		if (disIz === benimIz) { this.izVer(ad, dosya, disIz); return { durum: "ayni" }; }
		if (disIz === son) return { durum: "geride" };
		return { durum: benimIz === son ? "yeni" : "cakisma", veri: disaridanGelen(b.veri) };
	}

	/** Belgeyi dosyaya yazar. Dosyayı başkası değiştirdiyse yazmaz (zorla değilse), durumu döndürür. */
	yaz(ad, dosya, veri, zorla) {
		if (!zorla) {
			const d = this.durum(ad, dosya, veri);
			if (d.durum === "okunamadi") throw new Error(t("Ortak dosya okunamadı."));
			if (d.durum !== "yok" && d.durum !== "geride") return d;
		}
		guvenliYaz(dosya, belgeMetni(Object.assign({}, veri, { disKopyalar: [] })));
		this.izVer(ad, dosya, parmakIzi(veri));
		return { durum: "yazildi" };
	}

	adDegisti(eski, yeni) {
		if (!this.izler[eski] || eski === yeni) return;
		this.izler[yeni] = this.izler[eski];
		delete this.izler[eski];
		this.sakla();
	}

	silindi(ad) {
		if (!this.izler[ad]) return;
		delete this.izler[ad];
		this.sakla();
	}
}

module.exports = { OrtakDosyalar, parmakIzi, disaridanGelen };
