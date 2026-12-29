/*
 * Kısayollar: klavye tuşları ve fare hareketleri → eylemler. Ayarlar'dan değiştirilir.
 *
 * Bir atama metin olarak saklanır:
 *   klavye:   "Ctrl+Shift+N", "Delete", "F5"
 *   fare:     "Ctrl+Sağ", "Alt+Orta", "Çift Sol"   (Sol / Sağ / Orta; "Çift " = çift tıklama)
 * Eylemin türü atamanın nasıl yapılacağını söyler: tus (klavye), tik (tıklama), surukle (basılı tutup sürükleme).
 * Düz sol tık (değiştirici tuş olmadan) seçmek, taşımak ve kaydırmak için ayrılmıştır.
 */
(function () {
	"use strict";
	const t = (m, d) => window.Dil.t(m, d);
	const ANAHTAR = window.UygulamaKimligi.kimlik + ":kisayollar";

	const EYLEMLER = [
		{ id: "kaydet", ad: "Kaydet", tur: "tus", varsayilan: "Ctrl+S" },
		{ id: "panel", ad: "Dallar panelini aç/kapat", tur: "tus", varsayilan: "Ctrl+D" },
		{ id: "diyalog-ekle", ad: "Diyalog ekle", tur: "tus", varsayilan: "Ctrl+Shift+D" },
		{ id: "dugum-yeni", ad: "Yeni düğüm", tur: "tus", varsayilan: "Ctrl+Shift+N" },
		{ id: "dugum-sil", ad: "Seçili düğümü sil", tur: "tus", varsayilan: "Delete" },
		{ id: "dugum-kopyala", ad: "Seçili düğümü kopyala", tur: "tus", varsayilan: "Ctrl+C" },
		{ id: "dugum-kopyala-devam", ad: "Seçili düğümü devamıyla kopyala", tur: "tus", varsayilan: "Ctrl+Shift+C" },
		{ id: "dugum-yapistir", ad: "Düğüm yapıştır", tur: "tus", varsayilan: "Ctrl+V" },
		{ id: "dene", ad: "Seçili düğümden dene", tur: "tus", varsayilan: "F5" },
		{ id: "sigdir", ad: "Hepsini sığdır", tur: "tus", varsayilan: "Ctrl+0" },
		{ id: "tema", ad: "Temayı değiştir", tur: "tus", varsayilan: "Ctrl+Shift+L" },
		{ id: "bul", ad: "Bul", tur: "tus", varsayilan: "Ctrl+F" },
		{ id: "bul-degistir", ad: "Bul ve değiştir", tur: "tus", varsayilan: "Ctrl+H" },
		{ id: "tarif", ad: "Tarifle ara", tur: "tus", varsayilan: "Ctrl+Shift+F" },
		{ id: "sekme-yeni", ad: "Yeni belge sekmesi", tur: "tus", varsayilan: "Ctrl+T" },
		{ id: "sekme-kapat", ad: "Sekmeyi kapat", tur: "tus", varsayilan: "Ctrl+W" },
		{ id: "sekme-sonraki", ad: "Sonraki sekme", tur: "tus", varsayilan: "Ctrl+Tab" },
		{ id: "sekme-onceki", ad: "Önceki sekme", tur: "tus", varsayilan: "Ctrl+Shift+Tab" },
		{ id: "sn-sahne", ad: "Senaryo: Sahne", tur: "tus", varsayilan: "Ctrl+1" },
		{ id: "sn-eylem", ad: "Senaryo: Eylem", tur: "tus", varsayilan: "Ctrl+2" },
		{ id: "sn-karakter", ad: "Senaryo: Karakter", tur: "tus", varsayilan: "Ctrl+3" },
		{ id: "sn-parantez", ad: "Senaryo: Parantez", tur: "tus", varsayilan: "Ctrl+4" },
		{ id: "sn-diyalog", ad: "Senaryo: Diyalog", tur: "tus", varsayilan: "Ctrl+5" },
		{ id: "sn-gecis", ad: "Senaryo: Geçiş", tur: "tus", varsayilan: "Ctrl+6" },
		{ id: "cutscene-ekle", ad: "Cutscene ekle", tur: "tus", varsayilan: "Ctrl+Shift+E" },
		{ id: "sn-kamera", ad: "Cutscene: Kamera", tur: "tus", varsayilan: "Ctrl+8" },
		{ id: "sn-hareket", ad: "Cutscene: Hareket", tur: "tus", varsayilan: "Ctrl+Shift+H" },
		{ id: "sn-efekt", ad: "Cutscene: Efekt", tur: "tus", varsayilan: "Ctrl+Shift+U" },
		{ id: "sn-ses", ad: "Cutscene: Ses", tur: "tus", varsayilan: "Ctrl+9" },
		{ id: "sn-bekle", ad: "Cutscene: Bekle", tur: "tus", varsayilan: "Ctrl+Shift+B" },
		{ id: "sn-normal", ad: "Normal yazıya dön", tur: "tus", varsayilan: "Ctrl+7" },
		{ id: "karakter-sec", ad: "Cümle yazarken konuşanı seç", tur: "tus", varsayilan: "Tab", yazarken: true },
		{ id: "bagli-dugum", ad: "Düğümden sürükle: bağlı yeni düğüm", tur: "surukle", hedef: "dugum", varsayilan: "Sağ" },
		{ id: "dugum-cogalt", ad: "Düğümü çoğalt", tur: "tik", hedef: "dugum", varsayilan: "Ctrl+Sol" },
		{ id: "dugumden-dene", ad: "Düğümden dene", tur: "tik", hedef: "dugum", varsayilan: "Ctrl+Sağ" },
		{ id: "bosluk-yeni", ad: "Boşlukta yeni düğüm", tur: "tik", hedef: "bosluk", varsayilan: "Çift Sol" },
		{ id: "dugum-menu", ad: "Boşlukta türünü seçerek yeni düğüm", tur: "tik", hedef: "bosluk", varsayilan: "Çift Sağ" },
	];
	const DUGMELER = { 0: "Sol", 1: "Orta", 2: "Sağ" };
	const DEGISTIRICILER = ["Control", "Shift", "Alt", "Meta", "AltGraph", "CapsLock"];

	let kayitli = {};
	try { kayitli = JSON.parse(localStorage.getItem(ANAHTAR) || "{}"); } catch (_) { kayitli = {}; }
	const sakla = () => localStorage.setItem(ANAHTAR, JSON.stringify(kayitli));

	const eylem = (id) => EYLEMLER.find((e) => e.id === id);
	const al = (id) => (id in kayitli ? kayitli[id] : eylem(id).varsayilan);

	const onekler = (e) => (e.ctrlKey || e.metaKey ? "Ctrl+" : "") + (e.altKey ? "Alt+" : "") + (e.shiftKey ? "Shift+" : "");

	/** Klavye olayının adı: "Ctrl+Shift+N". Yalnız değiştirici tuşa basıldıysa null. */
	function tusAdi(e) {
		if (DEGISTIRICILER.includes(e.key)) return null;
		let k = e.key;
		if (k === " ") k = "Space";
		else if (k.length === 1) k = (e.code && /^Key[A-Z]$/.test(e.code)) ? e.code.slice(3) : (e.code && /^Digit\d$/.test(e.code) ? e.code.slice(5) : k.toUpperCase());
		return onekler(e) + k;
	}

	/** Fare olayının adı: "Ctrl+Sağ", "Çift Sol". */
	function fareAdi(e, cift) {
		return onekler(e) + (cift ? "Çift " : "") + (DUGMELER[e.button] || "Sol");
	}

	/** Bu olaya karşılık gelen eylem (tür ve hedef uyuyorsa). */
	function bul(tur, ad, hedef) {
		return EYLEMLER.find((e) => e.tur === tur && al(e.id) === ad && (!e.hedef || !hedef || e.hedef === hedef)) || null;
	}

	/** Atamanın ekranda görünen hâli. */
	function goster(atama, tur) {
		if (!atama) return t("Atanmamış");
		const parcalar = atama.split("+");
		const son = parcalar.pop();
		const fare = { "Sol": t("Sol tık"), "Sağ": t("Sağ tık"), "Orta": t("Orta tık"), "Çift Sol": t("Çift tık"), "Çift Sağ": t("Sağ çift tık"), "Çift Orta": t("Orta çift tık") };
		let ana = fare[son] || son;
		if (tur === "surukle") ana = t("{dugme} + sürükle", { dugme: ana });
		return [...parcalar, ana].join(" + ");
	}

	/** Düz sol tık ve düz sol sürükleme ayrılmıştır. */
	function gecersiz(atama, tur) {
		if ((tur === "tik" || tur === "surukle") && atama === "Sol") return t("Düz sol tık seçmek ve kaydırmak için ayrılmış; Ctrl, Shift ya da Alt ile birlikte kullan.");
		if (tur === "surukle" && atama === "Shift+Sol") return t("Shift + sol sürükleme düğüm taşımak için ayrılmış.");
		if (tur === "surukle" && /Çift /.test(atama)) return t("Sürüklemeye çift tık atanamaz.");
		return null;
	}

	/** İki eylem aynı atamayı paylaşamaz mı? Aynı türde ve aynı hedefte (düğüm / boşluk) iseler. */
	const ayniYer = (a, b) => a.tur === b.tur && (!a.hedef || !b.hedef || a.hedef === b.hedef);

	/** Atar. Aynı atama başka bir eylemdeyse ondan kaldırılır; kaldırılan eylemin adı döner. */
	function ata(id, atama) {
		const e = eylem(id);
		let kaldirilan = null;
		for (const d of EYLEMLER) {
			if (d.id !== id && atama && al(d.id) === atama && ayniYer(d, e)) {
				kayitli[d.id] = "";
				kaldirilan = d.ad;
			}
		}
		kayitli[id] = atama;
		sakla();
		return kaldirilan;
	}

	function varsayilanaDon(id) {
		if (id) delete kayitli[id]; else kayitli = {};
		// Varsayılana dönen atama başka bir eyleme verilmişse onu boşalt
		if (id) for (const d of EYLEMLER) if (d.id !== id && ayniYer(d, eylem(id)) && al(d.id) === al(id)) kayitli[d.id] = "";
		sakla();
	}

	window.Kisayollar = { EYLEMLER, al, ata, varsayilanaDon, tusAdi, fareAdi, bul, goster, gecersiz, eylem };
})();
