/* Arayüz (uygulamanın adı ortak/kimlik.js'te) */
(function () {
	"use strict";
	const C = window.DiyalogCekirdek;
	const masa = window.masa;
	const $ = (s) => document.querySelector(s);
	const kagit = $("#kagit");
	const KIMLIK = window.UygulamaKimligi;
	document.title = KIMLIK.ad;

	// --- Dil: ana süreç hangi dilin seçili olduğunu söyler; arayüz yazıları ekrana çıkarken çevrilir.
	const Dil = window.Dil;
	const t = Dil.t;
	Dil.ayarla(masa.dil.kod);
	document.documentElement.lang = Dil.kod();
	C.ceviri = t;
	window.DugumEtiketleri.ceviri = t;
	// Kullanıcının kendi yazdıkları (kâğıt, cümleler, seçenekler, adlar) çevrilmez:
	const KULLANICI_YAZISI = "#kagit, #belge-adi, .belge-oge .ad, #bolum-sec, #anahat a.h1, #anahat a.h2, #anahat a.h3, .d-satir, .p-yazi, .dugum .ad, .dugum-adi, .balon, .secim-yapildi, .secimler, .oyun-kutu, .oyun-isim, .oyun-secenekler, .yer-tutucu, datalist, #boyut, .komut-sec, .uyarilar .uyari b, .etiket-rozet span, .etiket-girdi, .not-rozet, .deg-ad, .fark-sol, .fark-sag, .karsilastir-pencere h2, .sekme-ad, .tarif-ozet, .tarif-belge, .karakter-secenegi, .karakter-listesi-baslik, .acilis-ad, .acilis-onizleme, .acilis-zaman, .olay-girdi, .giris-girdi, .rozet-giris span, .sohbet-giris, .giris-devam button, .giris-sec, .p-capraz, .hedef-git:not(.devam-yaz), #okuma-ekrani .ok-akis, #okuma-ekrani .ok-secenek, #ara-sonuc button, .kontrol-oge, .istatistik.kisiler td, .replik-liste h3, .aktarim-farki, #oyun-klasoru";
	Dil.izle(document.body, KULLANICI_YAZISI);
	const eskiConfirm = window.confirm.bind(window);
	window.confirm = (m) => eskiConfirm(Dil.metniCevir(m));

	const VARSAYILAN_FONT = "Times New Roman";
	const VARSAYILAN_BOYUT = 12;
	const BOYUTLAR = [8, 9, 10, 10.5, 11, 12, 13, 14, 16, 18, 20, 22, 24, 28, 32, 36, 48, 60, 72];
	const IPLIK = ["var(--iplik-1)", "var(--iplik-2)", "var(--iplik-3)", "var(--iplik-4)", "var(--iplik-5)"];

	const D = {
		ad: null,          // açık belgenin dosya adı
		belge: null,       // { baslik, icerik, diyaloglar: { id: { ad, metin, konum, disDosya } }, karakterler }
		kirli: false,
		bolum: null,       // sağ panelde açık diyalog id'si
		kurulum: null,
		yedekSayisi: 0,
	};

	function el(etiket, oz, ...cocuk) {
		const e = document.createElement(etiket);
		if (oz) for (const [k, v] of Object.entries(oz)) {
			if (v === undefined || v === null || v === false) continue;
			if (k === "class") e.className = v;
			else if (k === "style") e.style.cssText = v;
			else if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
			else if (v === true) e.setAttribute(k, "");
			else e.setAttribute(k, v);
		}
		for (const c of cocuk.flat()) if (c !== null && c !== undefined && c !== false) e.append(c.nodeType ? c : document.createTextNode(c));
		return e;
	}

	let bildirimZaman = 0;
	/** dugme: { yazi, fn } verilirse bildirimde düğme çıkar ve bildirim daha uzun kalır. */
	function bildir(m, hata, dugme) {
		const b = $("#bildirim");
		b.textContent = m; b.className = hata ? "hata" : ""; b.hidden = false;
		if (dugme) b.append(el("button", { onclick: () => { b.hidden = true; dugme.fn(); } }, dugme.yazi));
		clearTimeout(bildirimZaman);
		bildirimZaman = setTimeout(() => (b.hidden = true), dugme ? 12000 : hata ? 6000 : 2600);
	}

	/** Diyalog ayarları: belgenin kendi ayarları, yoksa varsayılanlar (karakterler hep belgeden de toplanır). */
	const ayar = () => Object.assign(C.ayarBirlestir((D.belge && D.belge.diyalogAyari) || null), { karakterler: karakterler() }, belgeBilgisi());
	const karakterler = () => [...belgeBilgisi().karakterSayilari.keys()];
	/** Uyarıların baktığı bütün belge bilgisi (konuşanlar, atanan değişkenler, diyaloglar arası geçişler); metinler değişince yenilenir. */
	let bilgi = null;
	function belgeBilgisi() {
		const kendi = D.belge ? [...((D.belge.diyalogAyari && D.belge.diyalogAyari.karakterler) || []), ...(D.belge.karakterler || [])] : [];
		const bolumler = D.belge ? Object.entries(D.belge.diyaloglar).map(([id, b]) => ({ id, ad: b.ad, metin: b.metin })) : [];
		const iz = JSON.stringify([kendi, bolumler, D.belge && D.belge.diyalogAyari && D.belge.diyalogAyari.degisken_oneki]);
		if (!bilgi || bilgi.iz !== iz) bilgi = { iz, deger: window.Kontrol.belgeBilgisi(bolumler, C.ayarBirlestir((D.belge && D.belge.diyalogAyari) || null), kendi, !!(D.belge && D.belge.diyalogAyari && (D.belge.diyalogAyari.karakterler || []).length)) };
		return bilgi.deger;
	}

	// --- Kurulum: yedek klasörleri ---------------------------------------------------

	async function kurulumuGoster() {
		const k = await masa.kurulumDurumu();
		D.kurulum = k;
		if (k.tamam) return;
		const onerilen = k.yedekler || [];
		const yedekler = (k.eskiYedekler && k.eskiYedekler.length ? k.eskiYedekler : onerilen).slice(0, 2);
		for (let i = 0; yedekler.length < 2 && i < onerilen.length; i++) if (!yedekler.includes(onerilen[i])) yedekler.push(onerilen[i]);
		const dlg = $("#kurulum");
		$("#kurulum-ana").textContent = k.anaKlasor;
		const goster = () => { $("#kurulum-y1").textContent = yedekler[0]; $("#kurulum-y2").textContent = yedekler[1]; };
		goster();
		if (k.eskiYedekler && k.eskiYedekler.length) {
			const b = $("#eski-yedek-bilgi");
			b.hidden = false;
			b.textContent = "Önceki bir kurulumdan kalan yedekler bulundu. Başla'ya basınca içlerindeki belgeler geri gelecek.";
		}
		dlg.querySelectorAll("[data-sec]").forEach((btn) => btn.addEventListener("click", async () => {
			const i = +btn.dataset.sec;
			const k2 = await masa.klasorSec(yedekler[i]);
			if (k2) { yedekler[i] = k2; goster(); }
		}));
		dlg.showModal();
		await new Promise((ok) => $("#btn-kurulum-tamam").addEventListener("click", ok, { once: true }));
		await masa.kurulumuBitir(yedekler);
		dlg.close();
	}

	async function ayarlariGoster() {
		const dlg = $("#ayarlar");
		kisayollariCiz();
		const ciz = async () => {
			const durum = await masa.depoDurumu();
			const kap = $("#ayar-yerler");
			kap.innerHTML = "";
			durum.forEach((d, i) => {
				kap.append(el("li", null,
					el("span", { class: "yer-ad" }, i === 0 ? "Uygulama" : i + ". yedek"),
					el("span", null, el("code", null, d.klasor), el("br"), el("span", { class: d.yazilabilir ? "durum-iyi" : "durum-kotu" }, d.yazilabilir ? "Hazır" : "Yazılamıyor")),
					el("span", null,
						el("button", { onclick: () => masa.klasoruAc(d.klasor) }, "Aç"),
						i > 0 ? el("button", { onclick: async () => {
							const yeni = await masa.klasorSec(d.klasor);
							if (!yeni) return;
							const yedekler = durum.slice(1).map((x) => x.klasor);
							yedekler[i - 1] = yeni;
							await masa.kurulumuBitir(yedekler);
							if (D.ad) await kaydet(true);
							ciz();
						} }, "Değiştir") : "")));
			});
			const es = $("#eski-surumler");
			es.innerHTML = "";
			const liste = D.ad ? await masa.eskiSurumler(D.ad) : [];
			if (!liste.length) es.append(el("p", { class: "kucuk" }, "Henüz eski sürüm yok. Belge kaydedildikçe yedeklere sürüm eklenir: son 10 sürüm, son bir gün için saatte bir, son bir ay için günde bir tutulur."));
			// Aynı sürüm her yedek klasöründe ayrı durur: bir kez göster
			const gorulen = new Set();
			for (const s of liste) {
				if (gorulen.has(s.ad)) continue;
				gorulen.add(s.ad);
				es.append(el("button", { title: "Şimdiki hâlle karşılaştır", onclick: () => surumKarsilastir(s, dlg) }, surumZamani(s.ad)));
			}
		};
		await ciz();
		dlg.showModal();
	}

	/** "Orman (2026-12-26 21.40)" → "Bugün 21:40", "Dün 21:40", "24 Ara 21:40" */
	function surumZamani(ad) {
		const m = /\((\d{4})-(\d\d)-(\d\d) (\d\d)\.(\d\d)\)$/.exec(ad);
		if (!m) return ad;
		const d = new Date(+m[1], m[2] - 1, +m[3]), bugun = new Date(), dun = new Date();
		dun.setDate(dun.getDate() - 1);
		const gun = d.toDateString() === bugun.toDateString() ? t("Bugün") : d.toDateString() === dun.toDateString() ? t("Dün")
			: d.toLocaleDateString(Dil.kod() === "tr" ? "tr-TR" : "en-GB", Object.assign({ day: "numeric", month: "short" }, d.getFullYear() !== bugun.getFullYear() ? { year: "numeric" } : {}));
		return `${gun} ${m[4]}:${m[5]}`;
	}

	/** Belgenin bağlantısız kopyası: diyaloglar oyun dosyasına bağlı değil, Kaydet… yerlerine yazılmaz. */
	function bagsizKopya(veri, ad) {
		const diyaloglar = {};
		for (const [id, x] of Object.entries(veri.diyaloglar || {})) diyaloglar[id] = Object.assign({}, x, { disDosya: null });
		return Object.assign({}, veri, { baslik: ad, diyaloglar, disKopyalar: [] });
	}

	/** Eski sürümü şimdiki hâlle yan yana gösterir; oradan ayrı belge olarak açılır ya da geri dönülür. */
	async function surumKarsilastir(s, ayarDlg) {
		const K = window.Karsilastir;
		const veri = await masa.eskiSurumuOku(s.dosya);
		const simdi = { icerik: icerikAl(), diyaloglar: D.belge.diyaloglar };
		const bolumler = K.belgeFarki(veri, simdi);
		const dlg = el("dialog", { class: "karsilastir-pencere" });
		const kapat = () => { dlg.close(); dlg.remove(); };
		dlg.append(
			el("h2", null, t("“{ad}” ile şimdiki hâl", { ad: s.ad })),
			el("p", { class: "kucuk" }, bolumler.length ? K.ozet(bolumler) : ""),
			el("div", { class: "fark-basliklar" }, el("span", null, "Eski sürüm"), el("span", null, "Şimdiki hâl")),
			K.tablo(el, bolumler),
			el("div", { class: "dialog-dugmeler" },
				el("button", { onclick: kapat }, "Vazgeç"),
				el("button", { title: "Eski sürüm yeni bir belge olarak açılır; şimdiki belgen değişmez", onclick: async () => {
					const ad = await masa.yeniAd(D.ad + t(" (eski sürüm)"));
					await masa.yaz(ad, bagsizKopya(veri, ad));
					kapat(); ayarDlg.close();
					await listeyiYenile();
					await ac(ad);
					bildir(t("Eski sürüm “{ad}” adıyla açıldı. Asıl belgen değişmedi.", { ad }));
				} }, "Ayrı belge olarak aç"),
				el("button", { class: "ana", disabled: !bolumler.length, onclick: async () => {
					const yedekAd = await masa.yeniAd(D.ad + t(" (dönmeden önce)"));
					if (!confirm(t("Belge bu sürüme dönsün mü? Şimdiki hâli “{ad}” adıyla ayrı bir belge olarak saklanır.", { ad: yedekAd }))) return;
					await kaydet(true);
					await bekleyenBaglantilariYaz();
					await masa.yaz(yedekAd, bagsizKopya(Object.assign({}, D.belge, { icerik: icerikAl() }), yedekAd));
					const ad = D.ad;
					// Bağlantılar (oyun dosyası, Kaydet… yerleri) şimdiki belgeninki kalır
					const simdikiBag = D.belge.diyaloglar, disKopyalar = D.belge.disKopyalar;
					const donen = Object.assign({}, veri, { baslik: ad, disKopyalar, diyaloglar: {} });
					for (const [id, x] of Object.entries(veri.diyaloglar || {})) donen.diyaloglar[id] = Object.assign({}, x, { disDosya: simdikiBag[id] ? simdikiBag[id].disDosya || null : null });
					D.ad = null; D.belge = null; // ac() aynı belgeyi yeniden okusun
					await masa.yaz(ad, donen);
					kapat(); ayarDlg.close();
					await listeyiYenile();
					await ac(ad);
					// Bağlı oyun dosyaları: metni değişenler için sor
					const bagli = Object.keys(donen.diyaloglar).filter((id) => donen.diyaloglar[id].disDosya && simdikiBag[id] && simdikiBag[id].metin !== donen.diyaloglar[id].metin);
					if (bagli.length && confirm(t("Bu sürümdeki {n} diyalog bir oyun dosyasına bağlı. Oyun dosyaları da bu sürüme döndürülsün mü?", { n: bagli.length })))
						for (const id of bagli) await baglantiyiSimdiYaz(id);
					bildir(t("Belge “{surum}” sürümüne döndü. Önceki hâli “{ad}” adıyla duruyor.", { surum: s.ad, ad: yedekAd }));
				} }, "Bu sürüme dön")));
		dlg.addEventListener("close", () => dlg.remove());
		document.body.append(dlg);
		dlg.showModal();
	}

	// --- Belgeler listesi -------------------------------------------------------------

	let liste = [];
	async function listeyiYenile() {
		liste = await masa.listele();
		sekme.ayikla(liste.map((x) => x.ad));
		listeyiCiz();
	}

	function zamanYaz(t) {
		const d = new Date(t), simdi = new Date();
		if (d.toDateString() === simdi.toDateString()) return d.toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" });
		return d.toLocaleDateString("tr-TR", { day: "numeric", month: "short" });
	}

	function listeyiCiz() {
		const kap = $("#belgeler");
		const ara = $("#ara").value.trim().toLocaleLowerCase("tr");
		kap.innerHTML = "";
		const gorunen = liste.filter((b) => !ara || b.ad.toLocaleLowerCase("tr").includes(ara));
		if (!gorunen.length) kap.append(el("p", { class: "kucuk", style: "padding: 0 8px" }, liste.length ? "Bulunamadı." : "Henüz belge yok."));
		cumleAra();
		for (const b of gorunen) {
			kap.append(el("div", { class: "belge-oge" + (b.ad === D.ad ? " secili" : ""), title: b.ad, onclick: () => ac(b.ad) },
				el("span", { class: "ad" }, b.ad),
				el("span", { class: "zaman" }, zamanYaz(b.degisme)),
				el("button", { class: "sil", title: "Belgeyi sil (çöpe taşınır)", onclick: async (e) => {
					e.stopPropagation();
					if (!confirm(`“${b.ad}” silinsin mi? Dosya çöp klasörüne taşınır, yedeklerdeki eski sürümleri kalır.`)) return;
					await masa.sil(b.ad);
					if (D.ad === b.ad) { D.ad = null; D.belge = null; }
					sekme.silindi(b.ad);
					await listeyiYenile();
					if (!D.ad) { const s = sekme.liste()[0] || (liste[0] && liste[0].ad); if (s) await ac(s); else await yeniBelge(); }
				} }, "×")));
		}
	}

	/** Soldaki arama kutusu: adların altında, yazının geçtiği cümleler (bütün belgelerde). */
	let aramaZamani = 0, aramaSirasi = 0, arananYazi = "";
	function cumleAra() {
		const q = $("#ara").value.trim(), kap = $("#ara-sonuc");
		if (q === arananYazi) return; // liste kayıt yüzünden yenilendi
		arananYazi = q;
		clearTimeout(aramaZamani);
		const benim = ++aramaSirasi;
		if (q.length < 2) { kap.hidden = true; kap.innerHTML = ""; return; }
		aramaZamani = setTimeout(async () => {
			const sonuc = await tarif.yazida(q);
			if (benim !== aramaSirasi) return;
			kap.hidden = !sonuc.length;
			kap.replaceChildren(el("h3", null, t("Yazıda geçen yerler")), ...sonuc.map((s) => {
				const o = window.TarifAra.ozetle(s.parca.yazi.replace(/\n/g, " · "), s.isaretler, 90);
				return el("button", { onclick: () => tarif.sonucaGit(s) }, o.basta ? "…" : "", tarif.vurgulu(o.yazi, o.isaretler), o.sonda ? "…" : "", el("small", null, (s.parca.belge !== D.ad ? s.parca.belge + " · " : "") + (s.parca.tur === "kagit" ? t("Yazı") : s.parca.diyalogAd)));
			}));
		}, 200);
	}

	// --- Açma / kaydetme ---------------------------------------------------------------

	function bosBelge(baslik) {
		return { baslik, icerik: "", diyaloglar: {}, karakterler: [] };
	}

	async function yeniBelge(baslik, icerik) {
		await kaydet();
		const ad = await masa.yeniAd(baslik || t("Adsız belge"));
		const b = bosBelge(ad);
		if (icerik) b.icerik = icerik;
		const s = await masa.yaz(ad, b);
		D.yedekSayisi = s.yazilan;
		await listeyiYenile();
		await ac(ad);
		kagit.focus();
	}

	async function ac(ad) {
		if (D.ad === ad && D.belge) return;
		await kaydet();
		const r = await masa.oku(ad);
		if (!r) return bildir("Belge açılamadı.", true);
		const onceki = D.ad;
		localStorage.setItem(KIMLIK.kimlik + ":son-belge", ad);
		D.ad = ad;
		D.belge = Object.assign(bosBelge(ad), r.veri);
		D.kirli = false;
		kagit.innerHTML = temizHtml(D.belge.icerik);
		kagit.querySelectorAll("figure.dal-blok").forEach(dalBlokCiz);
		$("#belge-adi").value = ad;
		if (r.onarildi) bildir("Belgenin asıl kopyası eksik ya da eskiydi; yedekten geri getirildi.");
		durumYaz("Açıldı");
		listeyiCiz();
		anahatCiz();
		bolumleriDoldur();
		const ilk = Object.keys(D.belge.diyaloglar)[0];
		if (ilk) bolumAc(ilk, false); else panel.bos();
		sekme.acildi(ad, onceki);
		await baglantilariDenetle();
		if (D.ad !== ad) return;
		baglantiIzle();
		ortakIzle();
		ortakDenetle();
	}

	// --- Ortak dosyalar (Kaydet… ile bırakılan ya da dışarıdan açılan dosyalar) ------------------

	const ortakIzle = () => masa.disIzle((D.belge && D.belge.disKopyalar) || []).catch(() => {});
	const ayniYol = (a, b) => a.replace(/\//g, "\\").toLowerCase() === b.replace(/\//g, "\\").toLowerCase();

	let ortakSira = Promise.resolve();
	/** Açık belgenin ortak dosyaları başka yerde değiştiyse yeni hâlini alır. Denetimler sırayla yapılır. */
	function ortakDenetle() {
		return (ortakSira = ortakSira.then(ortakKarsilastir).catch((e) => bildir(e.message, true)));
	}

	async function ortakKarsilastir() {
		if (kaydediliyor) await kaydediliyor;
		const ad = D.ad;
		if (!ad || !D.belge) return;
		// Yazılmakta olan değişiklik varsa karşılaştırmayı kayıt yapar
		const mesgul = () => D.ad !== ad || D.kirli || !!kaydediliyor;
		let alindi = false;
		const once = { icerik: icerikAl(), diyaloglar: JSON.parse(JSON.stringify(D.belge.diyaloglar)) };
		for (const d of [...(D.belge.disKopyalar || [])]) {
			if (mesgul()) return;
			const r = await masa.disDurum(ad, d, D.belge);
			if (mesgul()) return;
			if (r.durum === "geride") await masa.disYaz(ad, d, D.belge);
			else if (r.durum === "cakisma") await ortakCakisma(d, r.veri);
			else if (r.durum === "yeni") {
				// Panelde yarım kalan yazı varsa önce belgeye geçsin
				const odak = document.activeElement;
				if (odak && $("#panel").contains(odak)) { odak.blur(); if (mesgul()) return; }
				ortaktanAl(r.veri);
				await masa.yaz(ad, D.belge);
				await masa.disBilindi(ad, d, r.veri);
				alindi = true;
			}
		}
		if (!alindi) return;
		// Belgenin başka ortak dosyaları da varsa yeni hâl onlara da gitsin
		for (const d of [...(D.belge ? D.belge.disKopyalar : [])]) if (!mesgul()) await masa.disYaz(ad, d, D.belge);
		await listeyiYenile();
		if (!D.belge) return;
		const sonra = { icerik: icerikAl(), diyaloglar: JSON.parse(JSON.stringify(D.belge.diyaloglar)) };
		bildir(t("Belge ortak dosyada değişti; yeni hâli alındı."), false, { yazi: t("Neler değişti?"), fn: () => araclar.farkGoster(t("Neler değişti?"), t("Önceki hâl"), t("Yeni hâl"), once, sonra) });
	}

	/** Açık belgenin içeriğini ortak dosyadakiyle değiştirir. Bu bilgisayardaki dosya bağlantıları kalır. */
	function ortaktanAl(veri) {
		const eski = D.belge, diyaloglar = {}, degisen = [];
		for (const [id, x] of Object.entries(veri.diyaloglar || {})) {
			const e = eski.diyaloglar[id];
			diyaloglar[id] = Object.assign({}, x, { disDosya: e ? e.disDosya || null : x.disDosya });
			if (e && e.disDosya && e.metin !== x.metin) degisen.push(id);
		}
		const imlec = imlecYeri(), kap = kagit.parentElement, kayma = kap.scrollTop;
		D.belge = Object.assign(bosBelge(D.ad), veri, { baslik: D.ad, disKopyalar: eski.disKopyalar || [], diyaloglar });
		D.kirli = false;
		clearTimeout(kayitZamani);
		kagit.innerHTML = temizHtml(D.belge.icerik);
		kagit.querySelectorAll("figure.dal-blok").forEach(dalBlokCiz);
		imleciKoy(imlec);
		kap.scrollTop = kayma;
		anahatCiz();
		bolumleriDoldur();
		baglantiIzle();
		const dugum = panel.secili, bolum = diyaloglar[D.bolum] ? D.bolum : Object.keys(diyaloglar)[0];
		if (bolum) {
			const ayni = bolum === D.bolum;
			bolumAc(bolum, false);
			if (ayni && dugum && panel.graf.adlar.has(dugum)) panel.sec(dugum);
		} else { D.bolum = null; panel.bos(); }
		degisen.forEach(baglantiyaYaz);
		durumYaz("Güncellendi");
	}

	/** İmlecin kâğıttaki yeri: kaçıncı paragraf, kaçıncı harf. */
	function imlecYeri() {
		const s = getSelection();
		if (document.activeElement !== kagit || !s.rangeCount || !kagit.contains(s.focusNode)) return null;
		let blok = s.focusNode;
		while (blok !== kagit && blok.parentNode !== kagit) blok = blok.parentNode;
		if (blok === kagit) return null;
		const r = document.createRange();
		r.setStart(blok, 0); r.setEnd(s.focusNode, s.focusOffset);
		return { sira: [...kagit.childNodes].indexOf(blok), harf: r.toString().length };
	}

	function imleciKoy(yer) {
		const blok = yer && kagit.childNodes[Math.min(yer.sira, kagit.childNodes.length - 1)];
		if (!blok) return;
		const r = document.createRange();
		r.selectNodeContents(blok); r.collapse(true);
		let kalan = yer.harf;
		const gez = document.createTreeWalker(blok, NodeFilter.SHOW_TEXT);
		for (let n = gez.nextNode(); n; n = gez.nextNode()) {
			r.setStart(n, Math.min(kalan, n.length)); r.collapse(true);
			if (kalan <= n.length) break;
			kalan -= n.length;
		}
		const s = getSelection();
		s.removeAllRanges(); s.addRange(r);
	}

	/** Belge hem burada hem ortak dosyada değişmiş: hangisi kalsın? Öteki ayrı bir belge olarak saklanır. */
	async function ortakCakisma(dosya, disaridaki) {
		const ad = D.ad;
		const al = await araclar.sor(t("İki yerde birden değişmiş"), t("“{ad}” hem burada hem ortak dosyada değişmiş. Hangisi kalsın?\nÖteki hâl ayrı bir belge olarak saklanır.", { ad }),
			t("Ortak dosyadaki"), t("Buradaki"), { yazi: t("Farkları göster"), fn: () => araclar.farkGoster(t("Farklar"), t("Buradaki"), t("Ortak dosyadaki"), { icerik: icerikAl(), diyaloglar: D.belge.diyaloglar }, disaridaki) });
		const yedekAd = await masa.yeniAd(ad + (al ? t(" (buradaki hâl)") : t(" (ortak dosyadaki hâl)")));
		if (al) {
			const benim = bagsizKopya(Object.assign({}, D.belge, { icerik: icerikAl() }), yedekAd);
			ortaktanAl(disaridaki);
			await masa.yaz(yedekAd, benim);
			await masa.yaz(ad, D.belge);
			await masa.disBilindi(ad, dosya, disaridaki);
		} else {
			await masa.yaz(yedekAd, bagsizKopya(disaridaki, yedekAd));
			await masa.disYaz(ad, dosya, D.belge, true);
		}
		await listeyiYenile();
		bildir(t("Öteki hâl “{ad}” adıyla saklandı.", { ad: yedekAd }));
	}

	function durumYaz(m, hata) {
		const d = $("#kayit-durumu");
		d.textContent = m;
		d.classList.toggle("hata", !!hata);
		const nokta = document.querySelector("#sekmeler .sekme.etkin .sekme-kirli");
		if (!!nokta !== !!D.kirli) sekme.ciz();
	}

	/** Kâğıdın içeriği: diyalog blokları boş yer tutucu olarak saklanır (asıl hâli diyaloglar'da). */
	function icerikAl() {
		const kopya = kagit.cloneNode(true);
		kopya.querySelectorAll("figure.dal-blok").forEach((f) => { f.innerHTML = ""; f.className = "dal-blok"; f.removeAttribute("style"); });
		return kopya.innerHTML;
	}

	let kayitZamani = 0;
	function kirlendi() {
		D.kirli = true;
		durumYaz("Kaydedilmedi");
		clearTimeout(kayitZamani);
		kayitZamani = setTimeout(() => kaydet(), 1200);
	}

	let kaydediliyor = null;
	async function kaydet(zorla) {
		if (!D.ad || !D.belge || (!D.kirli && !zorla)) return;
		clearTimeout(kayitZamani);
		if (kaydediliyor) await kaydediliyor;
		D.belge.icerik = icerikAl();
		D.belge.baslik = D.ad;
		D.kirli = false;
		kaydediliyor = masa.yaz(D.ad, D.belge).then(async (s) => {
			// Kullanıcının seçtiği yerlerdeki kopyalar (Kaydet… ile bırakılanlar)
			for (const d of D.belge.disKopyalar || []) {
				try {
					const r = await masa.disYaz(D.ad, d, D.belge);
					// Dosyayı bu arada başka biri değiştirdi: üzerine yazma, sor
					if (r.veri) await ortakCakisma(d, r.veri);
					s.yazilan++;
				} catch (e) { s.hatalar.push({ klasor: d, mesaj: e.message }); }
			}
			D.yedekSayisi = s.yazilan;
			const saat = new Date().toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" });
			if (s.hatalar.length) durumYaz(`Kaydedildi ${saat}, ama ${s.hatalar.length} yere yazılamadı`, true);
			else durumYaz(`Kaydedildi ${saat} · ${s.yazilan} yerde`);
			const b = liste.find((x) => x.ad === D.ad);
			if (b) { b.degisme = Date.now(); listeyiCiz(); }
		}).catch((e) => { D.kirli = true; durumYaz("Kaydedilemedi: " + e.message, true); }).finally(() => (kaydediliyor = null));
		await kaydediliyor;
	}

	async function yenidenAdlandir() {
		const yeni = $("#belge-adi").value.trim();
		if (!yeni || yeni === D.ad) { $("#belge-adi").value = D.ad || ""; return; }
		await kaydet();
		try {
			const ad = await masa.yenidenAdlandir(D.ad, yeni);
			sekme.adDegisti(D.ad, ad);
			const klasor = localStorage.getItem(klasorAnahtari(D.ad));
			if (klasor && ad !== D.ad) { localStorage.setItem(klasorAnahtari(ad), klasor); localStorage.removeItem(klasorAnahtari(D.ad)); }
			D.ad = null;
			await listeyiYenile();
			await ac(ad);
			bildir(`Adı “${ad}” oldu.`);
		} catch (e) {
			bildir(e.message, true);
			$("#belge-adi").value = D.ad;
		}
	}

	/** Yapıştırılan / Word'den gelen HTML'i güvenli ve sade hâle getirir. */
	function temizHtml(html) {
		const sablon = document.createElement("template");
		sablon.innerHTML = html || "";
		const izinli = new Set(["P", "H1", "H2", "H3", "H4", "BLOCKQUOTE", "UL", "OL", "LI", "B", "STRONG", "I", "EM", "U", "S", "STRIKE", "BR", "HR", "SPAN", "FONT", "SUB", "SUP", "FIGURE", "DIV", "A", "IMG", "TABLE", "TBODY", "THEAD", "TR", "TD", "TH"]);
		const gez = (dugum) => {
			for (const c of [...dugum.childNodes]) {
				if (c.nodeType === 8) { c.remove(); continue; }
				if (c.nodeType !== 1) continue;
				if (!izinli.has(c.tagName)) { if (["SCRIPT", "STYLE", "IFRAME", "OBJECT", "META", "LINK"].includes(c.tagName)) c.remove(); else { gez(c); c.replaceWith(...c.childNodes); } continue; }
				for (const a of [...c.attributes]) {
					const ok = a.name === "style" || (c.tagName === "P" && a.name === "class" && a.value.trim().startsWith("sn-") && window.SenaryoCeviri.HEPSI.includes(a.value.trim().slice(3))) || (c.tagName === "FIGURE" && (a.name === "class" || a.name === "data-id" || a.name === "contenteditable")) || (c.tagName === "IMG" && a.name === "src" && /^data:image\//.test(a.value)) || (c.tagName === "FONT" && (a.name === "face" || a.name === "color")) || (c.tagName === "A" && a.name === "href" && /^https?:/.test(a.value));
					if (!ok) c.removeAttribute(a.name);
				}
				if (c.hasAttribute("style")) c.setAttribute("style", c.getAttribute("style").replace(/(position|z-index|behavior|expression)[^;]*;?/gi, ""));
				gez(c);
			}
		};
		gez(sablon.content);
		const kap = document.createElement("div");
		kap.append(sablon.content);
		kap.querySelectorAll("figure").forEach((f) => { if (!f.classList.contains("dal-blok")) f.replaceWith(...f.childNodes); else f.setAttribute("contenteditable", "false"); });
		return kap.innerHTML;
	}

	// --- Kâğıttaki diyalog blokları --------------------------------------------------------

	function yeniId() {
		return "d" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
	}

	function dalBlokCiz(fig) {
		const id = fig.dataset.id;
		const b = D.belge.diyaloglar[id];
		fig.setAttribute("contenteditable", "false");
		fig.className = "dal-blok" + (D.bolum === id && !$("#sag").hidden ? " etkin" : "");
		fig.innerHTML = "";
		if (!b) { fig.append(el("figcaption", null, t("Bu diyalog bulunamadı"))); return; }
		fig.append(el("figcaption", null, el("span", null, b.ad), b.disDosya ? el("span", { class: "duzenle", title: b.disDosya }, t("Dosyaya bağlı")) : "", el("span", { class: "duzenle" }, t("Düzenle")), el("span", { class: "duzenle" }, t("Taşımak için sürükle"))));
		const okunan = C.belgeOku(b.metin);
		const satirlar = window.DalAgaci.dalSatirlari(okunan, ayar());
		if (!satirlar.length) fig.append(el("div", { class: "dal-satir t-bilgi", style: "--d:0" }, t("Boş diyalog")));
		const etiketler = window.DugumEtiketleri.hepsi(okunan), gosterilen = new Set();
		for (const s of satirlar) {
			const d = el("div", { class: "dal-satir t-" + s.tur + (s.rast ? " rast" : ""), style: `--d:${s.derinlik}`, "data-dugum": s.dugum || "", "data-capraz": s.capraz || null, title: s.capraz ? t("Devamını aç") : s.rast ? t("Rastgele cümle: oyun her seferinde bunlardan birini rastgele söyler") : null });
			for (let k = 0; k < s.derinlik; k++) d.append(el("span", { class: "iplik", style: `left:${k * 22 + 7}px;background:${IPLIK[k % IPLIK.length]}` }));
			if (s.tur === "konusma") d.append(el("b", null, s.karakter + ": "), s.metin);
			else d.append(s.metin);
			if (s.rast) d.append(el("small", { class: "degisen-isaret" }, " " + t("(rastgele)")));
			// Düğümün etiketi ve notu, o düğümün kâğıttaki ilk satırında
			const et = s.dugum && !gosterilen.has(s.dugum) && etiketler.get(s.dugum);
			if (et) {
				gosterilen.add(s.dugum);
				if (et.etiket) d.append(el("span", { class: "etiket-rozet", style: `--etiket-renk:${window.DugumEtiketleri.renk(et.etiket)}` }, el("span", null, et.etiket)));
				if (et.not) d.append(el("span", { class: "not-rozet", title: et.not }, "✎"));
			}
			fig.append(d);
		}
	}

	function dalBloklariniYenile(id) {
		kagit.querySelectorAll(id ? `figure.dal-blok[data-id="${id}"]` : "figure.dal-blok").forEach(dalBlokCiz);
	}

	// --- Senaryo (arayuz/senaryo.js, ortak/senaryo.js) ------------------------------------

	const senaryo = window.Senaryo.kur({ kagit, kirlendi: () => kirlendi(), durum: () => durumuGuncelle(), karakterler: () => karakterler() });

	/** Cutscene satırlarının başında görünen etiketler. Biçim sayfasına yazılır ki PDF'e de gitsin. */
	const ETIKETLI = { cutscene: "Cutscene", kamera: t("Kamera"), hareket: t("Hareket"), efekt: t("Efekt"), ses: t("Ses"), bekle: t("Bekle") };
	{
		const sayfa = document.styleSheets[0];
		for (const [k, ad] of Object.entries(ETIKETLI)) sayfa.insertRule(`#kagit p.sn-${k}::before { content: ${JSON.stringify(ad)}; }`, sayfa.cssRules.length);
	}

	/** Paragraf türü seçici: "p", "h1"…, ya da senaryo öğesi "sn-…". */
	function paragrafTuru(deger) {
		if (/^sn-/.test(deger)) return senaryo.ayarla(deger.slice(3));
		kagit.focus();
		// Senaryo öğesinden çıkarken sınıfı da kaldır
		for (const b of senaryo.secimBloklari()) if (window.Senaryo.turu(b)) { b.classList.remove("sn-" + window.Senaryo.turu(b)); if (!b.classList.length) b.removeAttribute("class"); }
		komut("formatBlock", deger);
	}

	/** Senaryo parçası: seçim varsa seçili senaryo paragrafları, yoksa imlecin olduğu kesintisiz senaryo paragrafları. */
	function senaryoParcasi() {
		const sec = getSelection();
		const turu = window.Senaryo.turu;
		if (sec.rangeCount && !sec.isCollapsed) return senaryo.secimBloklari().filter((b) => turu(b) || (b.tagName === "P" && !b.textContent.trim()));
		const bas = senaryo.secimBloklari()[0];
		if (!turu(bas)) return [];
		let ilk = bas, son = bas;
		while (ilk.previousElementSibling && turu(ilk.previousElementSibling)) ilk = ilk.previousElementSibling;
		while (son.nextElementSibling && turu(son.nextElementSibling)) son = son.nextElementSibling;
		// Bir cutscene'in içindeyse yalnız o cutscene
		const cs = window.Senaryo.cutsceneBasi(bas);
		if (cs) ilk = cs;
		const liste = [];
		for (let b = ilk; b; b = b.nextElementSibling) {
			if (b !== ilk && turu(b) === "cutscene") break;
			liste.push(b);
			if (b === son) break;
		}
		return liste;
	}

	/** Cutscene'de adı geçecek iki kişi: önce satırdan önce konuşan ya da hareket eden, sonra öteki. */
	function cutsceneKisileri(blok) {
		const adlar = senaryo.adlar();
		const k = (x) => x.toLocaleLowerCase("tr");
		let a = null;
		for (let b = blok && blok.previousElementSibling; b && !a && window.Senaryo.turu(b); b = b.previousElementSibling) {
			const yazi = k(b.textContent.trim());
			if (["karakter", "hareket"].includes(window.Senaryo.turu(b))) a = adlar.find((x) => yazi === k(x) || yazi.startsWith(k(x) + " "));
		}
		a = a || adlar[0] || t("Oyuncu");
		return [a, adlar.find((x) => k(x) !== k(a)) || t("Öteki karakter")];
	}

	function cutsceneMenusu() {
		const kap = $("#cutscene-menu");
		const K2 = window.Cutscene2B;
		const oge = (ad, fn) => el("button", { onmousedown: (e) => e.preventDefault(), onclick: () => { kap.hidden = true; if (D.belge) fn(); } }, ad);
		const not = oge(t("Not olarak yaz"), () => senaryo.notEkle(yeniCutsceneAdi()));
		not.className = "ana-secenek";
		not.title = t("Satır türü seçmeden, aklından geçtiği gibi yaz. Yazılmış paragrafları seçip basarsan onlar nota döner.");
		kap.replaceChildren(not,
			oge(t("Satır satır (kamera, hareket…)"), () => senaryo.cutsceneEkle()),
			el("p", { class: "kucuk" }, t("2D şablonlar")),
			...K2.SABLONLAR.map((s) => oge(t(s.ad), () => { const [a, b] = cutsceneKisileri(null); senaryo.cutsceneEkle(K2.sablonSatirlari(s.id, a, b, Dil.kod()), t(s.ad)); })));
		kap.hidden = !kap.hidden;
	}

	/** "Sahne 3": kâğıttaki cutscene sayısına göre sıradaki ad. */
	const yeniCutsceneAdi = () => t("Sahne {n}", { n: kagit.querySelectorAll("p.sn-cutscene").length + 1 });

	/** Not satırlarını kamera, hareket, konuşma… satırlarına ayırır (Ctrl+Z geri alır). */
	function notuAyir() {
		const bloklar = senaryo.notBloklari();
		if (!bloklar.length) return;
		senaryo.bloklariYaz(bloklar, window.SenaryoCeviri.notuCoz(bloklar.map(duzYazi), senaryo.adlar()));
		bildir(t("Satırlara ayrıldı. Yanlış olan satıra tıklayıp alttan türünü değiştir. Beğenmezsen Ctrl+Z."));
	}

	/** İmleç bir cutscene'in içindeyken altta görünen satır türleri; tıklayınca satır o türe döner. */
	function cutsceneCubugu() {
		const kap = $("#cutscene-cubugu");
		const blok = senaryo.imlecBlogu();
		const tur = blok && (window.Senaryo.cutsceneBasi(blok) || window.Senaryo.turu(blok) === "not") ? window.Senaryo.turu(blok) : null;
		kap.hidden = !tur;
		if (!tur) return;
		if (tur === "not") {
			// Serbest not: tür düğmeleri yok, yalnız yaz
			kap.replaceChildren(el("span", { class: "nasil" }, t("Aklından geçtiği gibi yaz. Enter: yeni satır. Boş satırda Enter: çık.")),
				blok.textContent.trim() || senaryo.notBloklari().length > 1 ? el("button", { title: t("Notu kamera, hareket, ses ve konuşma satırlarına kendiliğinden ayırır"), onmousedown: (e) => e.preventDefault(), onclick: notuAyir }, t("Satırlara ayır")) : "");
			cubukArkasindaKalmasin(blok);
			return;
		}
		const K = window.Kisayollar;
		const adlar = { kamera: t("Kamera"), hareket: t("Hareket"), eylem: t("Eylem"), karakter: t("Karakter"), parantez: t("Parantez"), diyalog: t("Diyalog"), efekt: t("Efekt"), ses: t("Ses"), bekle: t("Bekle"), gecis: t("Geçiş"), sahne: t("Sahne") };
		// Boş satırda (ya da hazır bir ifade seçiliyken) 2D için hazır ifadeler
		const [a, b] = cutsceneKisileri(blok);
		const hazir = window.Cutscene2B.ifadeler(tur, a, b, Dil.kod());
		const yazi = blok.textContent.replace(/\u200b/g, "").trim();
		const oneri = !yazi || hazir.includes(yazi) ? hazir : [];
		kap.replaceChildren(
			oneri.length ? el("div", { class: "hazir" }, oneri.map((m) => el("button", { class: m === yazi ? "aktif" : "", onmousedown: (e) => e.preventDefault(), onclick: () => senaryo.satirYaz(m) }, tur === "bekle" ? t("{n} sn", { n: m }) : m))) : null,
			...Object.entries(adlar).map(([k, ad]) => el("button", { class: k === tur ? "aktif" : "", disabled: tur === "cutscene", onmousedown: (e) => e.preventDefault(), onclick: () => paragrafTuru("sn-" + k) },
				ad, K.al("sn-" + k) ? el("kbd", null, K.goster(K.al("sn-" + k), "tus")) : null)),
			el("span", { class: "nasil" }, tur === "cutscene" ? t("Cutscene'in adını yaz, Enter'a bas.") : t("Enter: yeni satır. Tab: türü değiştir. Boş eylemde Enter: çık.")));
		cubukArkasindaKalmasin(blok);
	}
	/** Yazılan satır alttaki çubuğun arkasında kalmasın. */
	function cubukArkasindaKalmasin(blok) {
		const kap = $("#cutscene-cubugu");
		const tasan = blok.getBoundingClientRect().bottom + 12 - kap.getBoundingClientRect().top;
		if (getSelection().isCollapsed && tasan > 0 && blok.offsetHeight < 300) $("#masa").scrollTop += tasan;
	}

	function senaryoDugmeleri() {
		const d = $("#btn-diyaloga-cevir");
		if (d) d.hidden = !senaryoParcasi().some((b) => window.Senaryo.turu(b));
	}

	/** Paragrafın yazısı (ekranda büyük harf gösterilse de yazıldığı gibi); satır sonları boşluk olur. */
	function duzYazi(b) {
		const k = b.cloneNode(true);
		k.querySelectorAll("br").forEach((x) => x.replaceWith(" "));
		return k.textContent;
	}

	/** Seçili (ya da imlecin içinde olduğu) senaryo parçasını kâğıtta dallanan bir diyaloğa çevirir. */
	function senaryoyuDiyalogaCevir() {
		if (!D.belge) return;
		const bloklar = senaryoParcasi();
		const ogeler = bloklar.filter((b) => window.Senaryo.turu(b)).map((b) => ({ tur: window.Senaryo.turu(b), metin: duzYazi(b) }));
		if (!ogeler.length) { bildir("Önce senaryo paragraflarını seç.", true); return; }
		const id = yeniId();
		const cs = ogeler.find((o) => o.tur === "cutscene" && o.metin.trim());
		D.belge.diyaloglar[id] = { ad: yeniDiyalogAdi(cs && cs.metin.trim()), metin: window.SenaryoCeviri.diyalogaCevir(ogeler, karakterler(), ayar()), konum: {}, disDosya: null };
		// Yeni karakterler listeye girsin
		const bilinen = karakterler().map((a) => a.toLocaleLowerCase("tr"));
		for (const o of ogeler) {
			const ad = o.tur === "karakter" && o.metin.replace(/:+$/, "").trim();
			if (ad && !bilinen.includes(ad.toLocaleLowerCase("tr")) && !C.benzerKarakter(ad, belgeBilgisi().karakterSayilari)) { D.belge.karakterler = [...(D.belge.karakterler || []), ad]; bilinen.push(ad.toLocaleLowerCase("tr")); }
		}
		// Ctrl+Z ile geri alınabilsin diye kâğıt değişikliği execCommand ile
		const r = document.createRange();
		// Aralık paragrafların içinde kalsın; dışına taşarsa arkadaki paragrafın türü silinir
		const sonBlok = bloklar[bloklar.length - 1];
		r.setStart(bloklar[0], 0);
		r.setEnd(sonBlok, sonBlok.childNodes.length);
		const sec = getSelection();
		sec.removeAllRanges(); sec.addRange(r);
		document.execCommand("insertHTML", false, `<figure class="dal-blok" data-id="${id}" contenteditable="false"></figure><p><br></p>`);
		const fig = kagit.querySelector(`figure.dal-blok[data-id="${id}"]`);
		if (fig) dalBlokCiz(fig);
		bolumleriDoldur();
		panelAc(true);
		bolumAc(id);
		anahatCiz();
		kirlendi();
		if (oyunKlasoru()) dosyayaBagla(id);
		const kalan = C.belgeOku(D.belge.diyaloglar[id].metin).satirlar.filter((s) => s.tur === "yorum" && window.Kontrol.NOT_KALAN.test(String(s.metin).trim())).length;
		bildir(kalan ? t("Diyaloğa çevrildi. {n} cutscene satırı oyunda komut olmadığı için not olarak kaldı (Ayarlar > Cutscene komutları).", { n: kalan }) : "Senaryo diyaloğa çevrildi. Seçenekleri sağdaki panelden ekleyebilirsin.");
	}

	/** Belgede başka diyaloğun kullanmadığı ad: verilen ad ya da "Diyalog 3". */
	function yeniDiyalogAdi(istenen) {
		const var_ = new Set(Object.values(D.belge.diyaloglar).map((b) => C.tanimlayici(b.ad)));
		if (istenen && !var_.has(C.tanimlayici(istenen))) return istenen;
		for (let n = istenen ? 2 : Object.keys(D.belge.diyaloglar).length + 1; ; n++) { const ad = istenen ? istenen + " " + n : t("Diyalog {n}", { n }); if (!var_.has(C.tanimlayici(ad))) return ad; }
	}

	/** Açık diyaloğu (seçeneksiz, düz akıyorsa) kâğıtta senaryo paragraflarına çevirir. */
	function diyaloguSenaryoyaCevir() {
		if (!D.belge || !D.bolum) return;
		const b = D.belge.diyaloglar[D.bolum];
		const fig = kagit.querySelector(`figure.dal-blok[data-id="${D.bolum}"]`);
		if (!b || !fig) return;
		const r = window.SenaryoCeviri.senaryoyaCevir(b.metin, ayar(), Dil.kod());
		if (r.hata) {
			const neden = {
				secenek: "Bu diyalogda seçenek var. Yalnız düz akan (seçeneksiz, koşulsuz) diyaloglar senaryoya çevrilir.",
				kosul: "Bu diyalogda koşul var. Yalnız düz akan (seçeneksiz, koşulsuz) diyaloglar senaryoya çevrilir.",
				komut: "Bu diyalogda olay ya da komut satırı var; senaryoda karşılığı olmadığı için çevrilmedi.",
				kopuk: "Bu diyalogda başka yerden ulaşılan kısımlar var; senaryoya çevrilmedi.",
			}[r.hata];
			bildir(neden, true);
			return;
		}
		const kac = (m) => String(m).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;" }[c]));
		const html = r.ogeler.map((o) => `<p class="sn-${o.tur}">${kac(o.metin) || "<br>"}</p>`).join("") || "<p><br></p>";
		// Ctrl+Z ile geri alınabilsin diye execCommand: imleci bloğun hemen arkasına koyup geri silmek bloğu kaldırır
		// İki yanında boş satır yoksa ekle: yoksa ilk ve son satır komşu paragraflarla birleşir
		const bosSatir = (e) => e && e.tagName === "P" && !e.className && !e.textContent.trim() && !e.querySelector("img");
		if (!bosSatir(fig.nextElementSibling)) fig.after(el("p", null, el("br")));
		if (!bosSatir(fig.previousElementSibling)) fig.before(el("p", null, el("br")));
		kagit.focus();
		const sec = getSelection();
		const rg = document.createRange();
		rg.setStart(fig.nextElementSibling, 0);
		rg.collapse(true);
		sec.removeAllRanges(); sec.addRange(rg);
		document.execCommand("delete");
		if (kagit.contains(fig)) { bildir("Diyalog senaryoya çevrilemedi.", true); return; }
		document.execCommand("insertHTML", false, html);
		anahatCiz();
		kirlendi();
		bildir("Diyalog senaryoya çevrildi. Ctrl+Z ile geri alabilirsin.");
	}

	function diyalogEkle() {
		if (!D.belge) return;
		const id = yeniId();
		const kisi = karakterler()[0];
		D.belge.diyaloglar[id] = {
			ad: yeniDiyalogAdi(),
			metin: kisi ? `~ baslangic\n${kisi}: \n=> END\n` : "~ baslangic\n=> END\n",
			konum: {}, disDosya: null,
		};
		const fig = el("figure", { class: "dal-blok", "data-id": id, contenteditable: "false" });
		const sonra = el("p", null, el("br"));
		const sec = getSelection();
		let yerlesti = false;
		if (sec.rangeCount && kagit.contains(sec.anchorNode)) {
			// İmlecin olduğu paragraftan sonra ekle
			let blok = sec.anchorNode.nodeType === 1 ? sec.anchorNode : sec.anchorNode.parentElement;
			while (blok && blok.parentElement !== kagit) blok = blok.parentElement;
			if (blok) { blok.after(fig, sonra); yerlesti = true; }
		}
		if (!yerlesti) kagit.append(fig, sonra);
		dalBlokCiz(fig);
		bolumleriDoldur();
		panelAc(true);
		bolumAc(id);
		anahatCiz();
		kirlendi();
		if (oyunKlasoru()) dosyayaBagla(id);
		panel.satiraOdaklan(); // hemen yazılabilsin
	}

	// --- Sağ panel --------------------------------------------------------------------

	const portreOnbellek = new Map();
	/** Portre: <klasör>/<karakter>_<ifade>.png, yoksa _normal.png. */
	async function portreBul(karakter, ifade) {
		const klasor = D.belge && D.belge.diyalogAyari && D.belge.diyalogAyari.portre_klasoru;
		if (!klasor) return null;
		for (const i of [ifade || "normal", "normal"]) {
			const dosya = `${C.dosyaAdi(karakter)}_${i}.png`;
			const k = klasor + "|" + dosya;
			if (!portreOnbellek.has(k)) portreOnbellek.set(k, await masa.portreOku(klasor, dosya).catch(() => null));
			if (portreOnbellek.get(k)) return portreOnbellek.get(k);
		}
		return null;
	}
	const panel = new window.DalPaneli($("#panel"), {
		ayar,
		karakterler,
		/** Karakter seçiciden eklenen yeni karakter: satırdan silinse de listede kalsın diye belgeye yazılır. */
		karakterEkle: (ad) => {
			if (!D.belge || !ad || karakterler().includes(ad)) return;
			D.belge.karakterler = [...(D.belge.karakterler || []), ad];
			kirlendi();
		},
		bildir,
		diyalogEkle: () => diyalogEkle(),
		tumMetin: () => (D.belge ? Object.values(D.belge.diyaloglar).map((b) => b.metin).join("\n") : ""),
		portre: portreBul,
		// Diyaloglar arası: bölme, birleştirme, geçişler
		bol: (satir) => bolme.bol(satir),
		birlestir: (a, b) => bolme.birlestir(a, b),
		ozelGeriAl: () => bolme.geriAl(),
		diyalogAc: (id) => bolumAc(id),
		caprazAc: (h) => caprazAc(h),
		caprazDegisti: () => ithalatlariDuzelt(),
		dugumAdiDegisti: (eski, yeni) => bolme.dugumAdiDegisti(eski, yeni),
		metinAl: (id) => (D.belge.diyaloglar[id] || { metin: "" }).metin,
		digerDiyaloglar: () => kagitSirasi().filter((id) => id !== D.bolum).map((id) => { const b = D.belge.diyaloglar[id], g = C.girisler(C.belgeOku(b.metin))[0]; return g && { ad: b.ad, hedef: C.tanimlayici(b.ad) + "/" + g.ad }; }).filter(Boolean),
		/** "Ayrı kişi": ad yazarın listesine girer, benzerliği bir daha sorulmaz. */
		karakterOnayla: (ad) => { D.belge.karakterler = [...new Set([...(D.belge.karakterler || []), ad])]; kirlendi(); },
		degisince: (bolum, metinDegisti) => {
			if (!D.belge || !D.bolum) return;
			D.belge.diyaloglar[D.bolum] = Object.assign(D.belge.diyaloglar[D.bolum], { metin: bolum.metin, konum: bolum.konum });
			if (metinDegisti) {
				dalBloklariniYenileGecikmeli(D.bolum);
				baglantiyaYaz(D.bolum);
			}
			kirlendi();
		},
	});

	const bolme = window.BolIslemleri.kur({ D, kagit, panel, t, ayar, bildir, yeniId, yeniAd: () => yeniDiyalogAdi(), dalBlokCiz, dalBloklariniYenile, bolumleriDoldur, anahatCiz, bolumAc, kirlendi, baglantiyaYaz,
		dosyayaBagla: (id) => dosyayaBagla(id).then(ithalatlariDuzelt), klasorluMu: () => !!oyunKlasoru() });
	const araclar = window.Araclar.kur({ D, kagit, masa, el, t, dil: () => Dil.kod(), ayar, bildir, portre: portreBul, kirlendi: () => kirlendi(), duzYazi,
		aktarilacaklar: () => aktarilacaklar(), aktarimDosyasi: (...a) => aktarimDosyasi(...a),
		satiraGit: (id, satir) => { $("#aktarim").close(); panelAc(true); if (D.bolum !== id) bolumAc(id); panel.satiraGit(satir); } });

	/** "diyalog_2/dugum": o diyaloğu ve düğümü panelde açar. */
	function caprazAc(h) {
		const c = window.Bolme.hedefCoz(h, aktarilacaklar());
		if (!c) return;
		panelAc(true);
		bolumAc(c.id);
		panel.sec(c.dugum);
	}

	// --- Bul ve değiştir (arayuz/bul.js) -------------------------------------------------
	const bul = window.BulDegistir.kur({ kagit, D, panel, ayar, el, bildir, kagitSirasi, bolumAc, panelAc, kirlendi, dalBloklariniYenile, baglantiyaYaz });

	// --- Sekmeler (arayuz/sekmeler.js) ------------------------------------------------
	const sekme = window.Sekmeler.kur({ el, kap: $("#sekmeler"), D, ac: (ad) => ac(ad), yeniBelge: () => yeniBelge() });
	const acilis = window.Acilis.kur({ el, D, masa, liste: () => liste, zamanYaz, ac: (ad) => ac(ad), bos: () => yeniBelge(), ornek: () => ornekBelge(), dosyaAc: () => dosyaAc(), wordAc: () => wordAc() });

	// --- Tarifle ara (arayuz/tarif.js) -------------------------------------------------
	const tarif = window.TarifPenceresi.kur({ kagit, D, ayar, el, kagitSirasi, bolumAc, panelAc, panel, ac: (ad) => ac(ad), masa, bildir });

	let dalZaman = 0;
	function dalBloklariniYenileGecikmeli(id) { clearTimeout(dalZaman); dalZaman = setTimeout(() => dalBloklariniYenile(id), 250); }

	function panelAc(ac) {
		const sag = $("#sag");
		sag.hidden = !ac;
		$("#btn-dallar").setAttribute("aria-pressed", String(ac));
		localStorage.setItem("panel-acik", ac ? "1" : "0");
		dalBloklariniYenile();
		if (ac && D.bolum) requestAnimationFrame(() => { panel.ciz(); panel.sigdir(); });
	}

	function bolumleriDoldur() {
		const sel = $("#bolum-sec");
		sel.innerHTML = "";
		const ids = kagitSirasi();
		if (!ids.length) sel.append(el("option", { value: "" }, t("Diyalog yok")));
		for (const id of ids) sel.append(el("option", { value: id }, D.belge.diyaloglar[id].ad));
		sel.value = D.bolum || "";
	}

	/** Diyaloglar, kâğıtta göründükleri sırayla (kâğıtta olmayanlar sonda). */
	function kagitSirasi() {
		if (!D.belge) return [];
		const sira = [...kagit.querySelectorAll("figure.dal-blok")].map((f) => f.dataset.id).filter((id) => D.belge.diyaloglar[id]);
		for (const id of Object.keys(D.belge.diyaloglar)) if (!sira.includes(id)) sira.push(id);
		return [...new Set(sira)];
	}

	function bolumAc(id, odakla = true) {
		if (!D.belge || !D.belge.diyaloglar[id]) return;
		D.bolum = id;
		$("#bolum-sec").value = id;
		const b = D.belge.diyaloglar[id];
		panel.yukle({ id, ad: b.ad, metin: b.metin, konum: b.konum || {}, kaynak: b });
		baglantiDugmesi();
		dalBloklariniYenile();
		if (odakla) { const f = kagit.querySelector(`figure.dal-blok[data-id="${id}"]`); if (f) f.scrollIntoView({ block: "nearest", behavior: "smooth" }); }
	}

	// --- Kısayollar -----------------------------------------------------------------------

	function temaDegistir() {
		const yeni = document.documentElement.dataset.tema === "karanlik" ? "aydinlik" : "karanlik";
		document.documentElement.dataset.tema = yeni;
		localStorage.setItem("tema", yeni);
		dalBloklariniYenile();
	}

	function kisayolCalistir(id) {
		switch (id) {
			case "kaydet": return kaydet(true);
			case "panel": return panelAc($("#sag").hidden);
			case "diyalog-ekle": return diyalogEkle();
			case "cutscene-ekle": return D.belge && senaryo.cutsceneEkle();
			case "tema": return temaDegistir();
			case "bul": return bul.ac(false);
			case "bul-degistir": return bul.ac(true);
			case "tarif": return tarif.ac();
			case "sekme-yeni": return yeniBelge();
			case "sekme-kapat": return sekme.kapatSimdiki();
			case "sekme-sonraki": return sekme.sonraki();
			case "sekme-onceki": return sekme.onceki();
			case "sn-sahne": case "sn-eylem": case "sn-karakter": case "sn-parantez": case "sn-diyalog": case "sn-gecis": case "sn-normal": case "sn-kamera": case "sn-hareket": case "sn-efekt": case "sn-ses": case "sn-bekle":
				if (document.activeElement !== kagit) return; // yalnız kâğıtta yazarken
				return paragrafTuru(id === "sn-normal" ? "p" : id);
			default:
				// Dallar paneli eylemleri yalnız panel açıkken; silme ve deneme yalnız son tıklama paneldeyken
				if ($("#sag").hidden) return;
				if ((id === "dugum-sil" || id === "dene") && sonTiklananBolge !== "panel") return;
				return panel.eylemCalistir(id, {});
		}
	}

	/** Kopyala / yapıştır düğüm için mi: son tıklama panelde, imleç yazı kutusunda değil, seçili yazı yok. */
	function dugumPanosu(h) {
		if ($("#sag").hidden || sonTiklananBolge !== "panel" || getSelection().toString()) return false;
		return !(h.isContentEditable || h.tagName === "TEXTAREA" || (h.tagName === "INPUT" && !["checkbox", "radio", "button"].includes(h.type)));
	}

	let kisayolKaydediliyor = null;
	let sonTiklananBolge = null;
	document.addEventListener("pointerdown", (e) => { sonTiklananBolge = e.target.closest && e.target.closest("#sag") ? "panel" : "diger"; }, true);
	let fareKaydiIptali = null; // kayıt sırasında Esc dinleyicisi; kayıt bitince kaldırılır
	const fareKaydiniBitir = () => { if (fareKaydiIptali) document.removeEventListener("keydown", fareKaydiIptali, true); fareKaydiIptali = null; kisayolKaydediliyor = null; };
	function kisayollariCiz() {
		const K = window.Kisayollar;
		const tablo = $("#kisayol-tablosu");
		tablo.innerHTML = "";
		panel.ipucuCiz();
		for (const e of K.EYLEMLER) {
			const dugme = el("button", { class: "atama", "data-id": e.id, title: e.tur === "tus" ? t("Tıkla, sonra yeni tuşa bas") : t("Tıkla, sonra bu düğmenin üstünde fareyle yap") }, K.goster(K.al(e.id), e.tur));
			dugme.addEventListener("click", (ev) => { if (e.tur === "tus") kisayolKaydet(e, dugme); else ev.preventDefault(); });
			if (e.tur !== "tus") dugme.addEventListener("pointerdown", (ev) => fareKaydet(ev, e, dugme));
			dugme.addEventListener("contextmenu", (ev) => ev.preventDefault());
			tablo.append(el("tr", null,
				el("td", null, t(e.ad)),
				el("td", { class: "tur" }, e.tur === "tus" ? t("Klavye") : e.tur === "tik" ? t("Tıklama") : t("Sürükleme")),
				el("td", null, dugme),
				el("td", null, el("button", { class: "mini", title: t("Varsayılana döndür"), onclick: () => { K.varsayilanaDon(e.id); kisayollariCiz(); } }, "↺"))));
		}
	}

	function atamaSonucu(e, atama) {
		const K = window.Kisayollar;
		const sorun = K.gecersiz(atama, e.tur);
		if (sorun) { bildir(sorun, true); return kisayollariCiz(); }
		const kaldirilan = K.ata(e.id, atama);
		if (kaldirilan) bildir(t("Bu atama “{ad}” eyleminden kaldırıldı.", { ad: t(kaldirilan) }));
		kisayollariCiz();
	}

	function kisayolKaydet(e, dugme) {
		if (kisayolKaydediliyor) return;
		dugme.textContent = t("Bir tuşa bas…");
		dugme.classList.add("kayit");
		const dinle = (k) => {
			k.preventDefault(); k.stopPropagation();
			if (k.key === "Escape") { bitir(); return kisayollariCiz(); }
			const ad = window.Kisayollar.tusAdi(k);
			if (!ad) return;
			bitir();
			atamaSonucu(e, ad);
		};
		const bitir = () => { document.removeEventListener("keydown", dinle, true); kisayolKaydediliyor = null; };
		kisayolKaydediliyor = e.id;
		document.addEventListener("keydown", dinle, true);
	}

	function fareKaydet(ev, e, dugme) {
		const K = window.Kisayollar;
		if (!dugme.classList.contains("kayit")) {
			// İlk tıklama kayda başlatır (düz sol tık); sonraki hareket kaydedilir
			if (ev.button === 0 && !ev.ctrlKey && !ev.altKey && !ev.shiftKey && !ev.metaKey) {
				ev.preventDefault();
				dugme.classList.add("kayit");
				dugme.textContent = e.tur === "surukle" ? t("Fare düğmesini basılı tutarak sürükle…") : t("Fareyle tıkla…");
				kisayolKaydediliyor = e.id;
				fareKaydiIptali = (k) => { if (k.key === "Escape") { fareKaydiniBitir(); kisayollariCiz(); } };
				document.addEventListener("keydown", fareKaydiIptali, true);
				return;
			}
		}
		ev.preventDefault();
		const tek = K.fareAdi(ev);
		if (e.tur === "surukle") { fareKaydiniBitir(); return atamaSonucu(e, tek); }
		// Tıklama: kısa süre içinde ikinci tıklama gelirse çift tıklama sayılır
		if (dugme._bekleyen) { clearTimeout(dugme._bekleyen); dugme._bekleyen = null; fareKaydiniBitir(); return atamaSonucu(e, K.fareAdi(ev, true)); }
		dugme._bekleyen = setTimeout(() => { dugme._bekleyen = null; fareKaydiniBitir(); atamaSonucu(e, tek); }, 350);
	}

	// --- Güncellemeler ---------------------------------------------------------------------

	let guncellemeBilgisi = null;
	let ertelenenSurum = null; // "Şimdi değil" denen sürüm: uygulama yeniden açılana kadar bildirilmez
	function guncellemeCiz(g) {
		guncellemeBilgisi = g;
		const dugme = $("#btn-guncelle"), durum = $("#guncelleme-durumu");
		dugme.hidden = g.durum !== "hazir";
		if (g.durum === "hazir") dugme.textContent = t("Güncelle ({surum})", { surum: g.yeni });
		$("#guncelleme-karti").hidden = g.durum !== "hazir" || ertelenenSurum === g.yeni;
		if (g.durum === "hazir") $("#guncelleme-karti-ad").textContent = t("Yeni sürüm hazır: {surum}", { surum: g.yeni });
		durum.hidden = g.durum !== "indiriliyor";
		if (g.durum === "indiriliyor") durum.textContent = t("Güncelleme indiriliyor… %{yuzde}", { yuzde: g.yuzde || 0 });
		const bilgi = $("#guncelleme-bilgi");
		const metinler = {
			bos: t("Sürüm {surum}", { surum: g.surum }),
			gelistirme: t("Sürüm {surum} (geliştirme kopyası: güncelleme denetlenmez)", { surum: g.surum }),
			denetleniyor: t("Denetleniyor…"),
			guncel: t("Sürüm {surum}: en yeni sürüm bu.", { surum: g.surum }),
			indiriliyor: t("Yeni sürüm {yeni} indiriliyor… %{yuzde}", { yeni: g.yeni, yuzde: g.yuzde || 0 }),
			hazir: t("Yeni sürüm {yeni} hazır. Üstteki Güncelle düğmesine bas.", { yeni: g.yeni }),
			hata: t("Denetlenemedi: {hata}", { hata: g.hata }),
		};
		bilgi.textContent = metinler[g.durum] || "";
		$("#guncelleme-otomatik").checked = g.otomatik !== false;
		$("#btn-guncelleme-denetle").disabled = g.durum === "gelistirme" || g.durum === "denetleniyor" || g.durum === "indiriliyor";
	}

	async function guncellemeKur() {
		masa.guncellemeDegisince(guncellemeCiz);
		guncellemeCiz(await masa.guncellemeDurumu());
		$("#btn-guncelleme-denetle").addEventListener("click", () => masa.guncellemeDenetle());
		$("#guncelleme-otomatik").addEventListener("change", async (e) => guncellemeCiz(await masa.guncellemeOtomatik(e.target.checked)));
		const guncelle = async () => {
			$("#guncelleme-karti").hidden = true;
			await kaydet(true);
			await bekleyenBaglantilariYaz();
			bildir(t("Güncelleniyor, uygulama yeniden başlayacak…"));
			masa.guncellemeKur().catch((e) => bildir(e.message, true));
		};
		$("#btn-guncelle").addEventListener("click", guncelle);
		$("#btn-guncelleme-kur").addEventListener("click", guncelle);
		$("#btn-guncelleme-sonra").addEventListener("click", () => { ertelenenSurum = guncellemeBilgisi.yeni; $("#guncelleme-karti").hidden = true; });
	}

	// --- Oyuna aktar: çeviri, seslendirme, Ink, Yarn ----------------------------------------

	const A = window.Aktarim;
	/** Belgedeki diyaloglar, kâğıttaki sırayla. */
	const aktarilacaklar = () => kagitSirasi().map((id) => ({ id, ad: D.belge.diyaloglar[id].ad, metin: D.belge.diyaloglar[id].metin }));

	/** Bir diyaloğun metnini dışarıdan değiştirir: panel, kâğıt, bağlı dosya ve kayıt güncellenir. */
	function diyalogMetniDegistir(id, metin) {
		D.belge.diyaloglar[id].metin = metin;
		if (D.bolum === id) bolumAc(id, false);
		dalBloklariniYenile(id);
		baglantiyaYaz(id);
		kirlendi();
	}

	function aktarimGoster() {
		if (!D.belge) return;
		const bolumler = aktarilacaklar();
		const satir = A.cevrilecekSatirlar(bolumler, ayar());
		const kimlikli = satir.filter((s) => s.kimlik).length;
		$("#aktarim-bilgi").textContent = bolumler.length
			? t("Diyalog: {n} · Satır: {satir} · Kimlikli: {kimlikli}", { n: bolumler.length, satir: satir.length, kimlikli })
			: t("Bu belgede henüz diyalog yok. Önce + Diyalog ile bir diyalog ekle.");
		$("#aktarim").querySelectorAll(".aktarim-satir button").forEach((b) => (b.disabled = !bolumler.length));
		const diller = localStorage.getItem(KIMLIK.kimlik + ":ceviri-dilleri");
		if (diller !== null) $("#aktarim-diller").value = diller;
		const sorun = window.Kontrol.sorunlar(bolumler, ayar()).filter((x) => x.seviye !== "bilgi");
		$("#aktarim-sorun").textContent = !bolumler.length ? "" : sorun.length ? t("⚠️ {n} sorun var; aktarmadan önce bak.", { n: sorun.length }) : t("Sorun yok ✓");
		const fark = araclar.aktarimdanBeri();
		$("#aktarim-son").hidden = !fark;
		if (fark) $("#aktarim-son-bilgi").textContent = t("Son aktarımdan ({zaman}) beri: {y} yeni, {d} değişen, {s} silinen cümle", { zaman: new Date(fark.zaman).toLocaleString(Dil.kod() === "tr" ? "tr-TR" : "en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }), y: fark.yeni.length, d: fark.degisen.length, s: fark.silinen.length });
		$("#oyun-klasoru").textContent = oyunKlasoru() ? t("Bağlı klasör: {klasor}", { klasor: oyunKlasoru() }) : "";
		$("#btn-klasor-birak").hidden = !oyunKlasoru();
		$("#aktarim-kaynak-dil").value = localStorage.getItem(KIMLIK.kimlik + ":kaynak-dil") || Dil.kod();
		if (!$("#aktarim").open) $("#aktarim").showModal();
	}

	async function aktarimDosyasi(ad, metin, tur, mesaj) {
		try {
			const d = await masa.metinKaydet(ad, metin, tur);
			if (d && tur !== "html" && tur !== "txt") araclar.aktarildi();
			if (d) { bildir(mesaj); masa.dosyayiGoster(d); }
			return d;
		} catch (e) { bildir(t("Kaydedilemedi: {hata}", { hata: e.message }), true); return null; }
	}

	function aktarimKur() {
		$("#btn-aktarim").addEventListener("click", aktarimGoster);
		$("#btn-aktarim-kapat").addEventListener("click", () => $("#aktarim").close());
		$("#aktarim-diller").addEventListener("change", (e) => localStorage.setItem(KIMLIK.kimlik + ":ceviri-dilleri", e.target.value));
		$("#aktarim-kaynak-dil").addEventListener("change", (e) => localStorage.setItem(KIMLIK.kimlik + ":kaynak-dil", e.target.value.trim()));
		$("#btn-kimlik-ver").addEventListener("click", () => {
			const bolumler = aktarilacaklar();
			const kullanilan = A.kullanilanKimlikler(bolumler);
			let toplam = 0;
			for (const b of bolumler) {
				const r = A.kimlikVer(b.metin, b.ad, kullanilan, ayar());
				if (r.eklenen) { diyalogMetniDegistir(b.id, r.metin); toplam += r.eklenen; }
			}
			bildir(toplam ? t("{n} satıra çeviri kimliği verildi.", { n: toplam }) : t("Bütün satırların zaten çeviri kimliği var."));
			aktarimGoster();
		});
		$("#btn-ceviri-csv").addEventListener("click", async () => {
			await kaydet();
			const kaynak = $("#aktarim-kaynak-dil").value.trim() || Dil.kod();
			const diller = $("#aktarim-diller").value.split(/[,;\s]+/).map((x) => x.trim()).filter((x) => x && x !== kaynak);
			const bolumler = aktarilacaklar();
			if (A.cevrilecekSatirlar(bolumler, ayar()).some((s) => !s.kimlik) && !confirm(t("Bazı satırların çeviri kimliği yok; onların anahtarı yazının kendisi olur ve yazı değişince çevirisi kaybolur. Yine de devam edilsin mi? (Önce “Satırlara çeviri kimliği ver” daha iyi.)"))) return;
			await aktarimDosyasi(D.ad + " - " + t("çeviri"), A.ceviriTablosu(bolumler, ayar(), kaynak, diller), "csv", t("Çeviri tablosu kaydedildi."));
		});
		$("#btn-ceviri-guncelle").addEventListener("click", async () => {
			await kaydet();
			try {
				const eski = await masa.tabloAc();
				if (eski === null) return;
				const kaynak = $("#aktarim-kaynak-dil").value.trim() || Dil.kod();
				const r = A.ceviriGuncelle(eski, aktarilacaklar(), ayar(), kaynak, $("#aktarim-diller").value.split(/[,;\s]+/).map((x) => x.trim()).filter((x) => x && x !== kaynak));
				if (!r) return bildir(t("Bu dosya bir çeviri tablosu değil (ilk sütun “keys” olmalı)."), true);
				const d = await masa.tabloYaz(r.metin);
				araclar.aktarildi();
				aktarimGoster();
				bildir(t("Tablo güncellendi: {y} yeni, {d} değişen, {s} artık belgede olmayan satır. Eski çeviriler duruyor.", { y: r.yeni, d: r.degisen, s: r.olmayan }));
				masa.dosyayiGoster(d);
			} catch (e) { bildir(t("Kaydedilemedi: {hata}", { hata: e.message }), true); }
		});
		$("#btn-aktarim-kontrol").addEventListener("click", () => araclar.kontrolGoster());
		$("#btn-aktarim-fark").addEventListener("click", () => araclar.aktarimFarkiGoster());
		$("#btn-gelistirici").addEventListener("click", async () => { await kaydet(); await araclar.ozetKaydet(); });
		$("#btn-html").addEventListener("click", async () => { await kaydet(); await araclar.htmlKaydet(); });
		$("#btn-hepsini-bagla").addEventListener("click", hepsiniBagla);
		$("#btn-klasor-birak").addEventListener("click", () => { localStorage.removeItem(klasorAnahtari()); aktarimGoster(); bildir(t("Klasör bırakıldı. Bağlı dosyalar bağlı kalır; yeni diyaloglar artık eklenmez.")); });
		$("#btn-ceviri-al").addEventListener("click", async () => {
			const dil = $("#aktarim-al-dil").value.trim();
			if (!dil) { bildir(t("Hangi dilin sütunu alınacak? Dil kutusuna yaz (ör. en)."), true); $("#aktarim-al-dil").focus(); return; }
			let metin;
			try { metin = await masa.metinAc("csv"); } catch (e) { bildir(e.message, true); return; }
			if (metin === null) return;
			const tablo = A.csvOku(metin);
			if (!tablo[0] || tablo[0][0] !== "keys" || tablo[0].indexOf(dil) < 1) { bildir(t("Bu tabloda “{dil}” sütunu yok.", { dil }), true); return; }
			if (!confirm(t("Bu belgedeki yazılar “{dil}” çevirisiyle değiştirilecek. Geri almak için belgenin eski sürümlerini kullanabilirsin. Devam edilsin mi?", { dil }))) return;
			await kaydet(true);
			let toplam = 0;
			const atlanan = [];
			for (const b of aktarilacaklar()) {
				const r = A.ceviriUygula(b.metin, tablo, dil, ayar());
				if (r.degisen) { diyalogMetniDegistir(b.id, r.metin); toplam += r.degisen; }
				atlanan.push(...r.atlanan);
			}
			if (atlanan.length) bildir(t("{n} satır çevrildi. {atlanan} satır uygulanmadı: {ornek}", { n: toplam, atlanan: atlanan.length, ornek: atlanan[0].anahtar + " (" + atlanan[0].neden + ")" }), true);
			else bildir(t("{n} satır çevrildi.", { n: toplam }));
			aktarimGoster();
		});
		$("#btn-ses-csv").addEventListener("click", async () => {
			await kaydet();
			await aktarimDosyasi(D.ad + " - " + t("seslendirme"), A.seslendirmeCsv(aktarilacaklar(), ayar()), "csv", t("Seslendirme listesi kaydedildi."));
		});
		$("#btn-ses-word").addEventListener("click", async () => {
			await kaydet();
			const gruplar = A.seslendirmeListesi(aktarilacaklar(), ayar());
			if (!gruplar.length) { bildir(t("Seslendirilecek bir replik yok."), true); return; }
			try {
				const d = await masa.seslendirmeWord(D.ad, gruplar, { ifade: t("İfade"), kimlik: t("Kimlik"), dosya: t("Ses dosyası") });
				if (d) { araclar.aktarildi(); bildir(t("Seslendirme senaryosu kaydedildi.")); masa.dosyayiGoster(d); }
			} catch (e) { bildir(t("Kaydedilemedi: {hata}", { hata: e.message }), true); }
		});
		for (const [dugme, tur, yaz, ad] of [["#btn-ink", "ink", A.inkYaz, "Ink"], ["#btn-yarn", "yarn", A.yarnYaz, "Yarn Spinner"]]) {
			$(dugme).addEventListener("click", async () => {
				await kaydet();
				const r = yaz(aktarilacaklar(), ayar());
				const d = await aktarimDosyasi(D.ad, r.metin, tur, t("{ad} dosyası kaydedildi.", { ad }));
				if (d && r.atlananlar.length) bildir(t("{ad} dosyası kaydedildi. {n} uyarı: {ornek}", { ad, n: r.atlananlar.length, ornek: r.atlananlar.slice(0, 2).join(" · ") }), true);
			});
		}
	}

	// --- Geri bildirim -------------------------------------------------------------------

	function geriBildirimKur() {
		const dlg = $("#geri-bildirim");
		$("#gb-adres").textContent = KIMLIK.eposta;
		$("#btn-geri-bildirim").addEventListener("click", () => { dlg.showModal(); $("#gb-mesaj").focus(); });
		$("#btn-gb-iptal").addEventListener("click", () => dlg.close());
		$("#btn-gb-kopyala").addEventListener("click", async () => {
			try { await navigator.clipboard.writeText(KIMLIK.eposta); bildir(t("Adres kopyalandı.")); } catch (_) { bildir(KIMLIK.eposta); }
		});
		$("#btn-gb-gonder").addEventListener("click", async () => {
			const mesaj = $("#gb-mesaj").value.trim();
			const eposta = $("#gb-eposta").value.trim();
			if (mesaj.length < 10) { bildir(t("Mesaj en az 10 harf olmalı."), true); $("#gb-mesaj").focus(); return; }
			if (eposta && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(eposta)) { bildir(t("E-posta adresi geçerli görünmüyor."), true); $("#gb-eposta").focus(); return; }
			const tur = $("#gb-tur").selectedOptions[0].textContent;
			const ad = $("#gb-ad").value.trim().replace(/[\r\n]+/g, " ");
			const satirlar = [mesaj, ""];
			if (ad) satirlar.push(t("Ad: {ad}", { ad }));
			if (eposta) satirlar.push(t("Yanıt adresi: {eposta}", { eposta }));
			if ($("#gb-sistem").checked) {
				try {
					const s = await masa.sistemBilgisi();
					satirlar.push("", "—", `${KIMLIK.ad} ${s.surum} · ${s.sistem} · Electron ${s.electron} · ${s.dil}`);
				} catch (_) { /* bilgi alınamazsa iletisiz değil */ }
			}
			let govde = satirlar.join("\r\n");
			// Uzun mailto: bağlantılarını Windows ve e-posta programları kesiyor: fazlası panodan yapıştırılsın
			if (encodeURIComponent(govde).length > 1800) {
				try { await navigator.clipboard.writeText(govde); } catch (_) { /* pano yoksa kısaltılmış ileti gider */ }
				let kisa = govde;
				while (encodeURIComponent(kisa).length > 1500) kisa = kisa.slice(0, Math.floor(kisa.length * 0.9));
				govde = kisa + "…\r\n\r\n" + t("Mesajın tamamı panoya kopyalandı; e-postaya yapıştır.");
				bildir(t("Mesajın tamamı panoya kopyalandı; e-postaya yapıştır."));
			}
			try {
				await masa.geriBildirim(`[${KIMLIK.ad}] ${tur}`, govde);
				bildir(t("E-posta programın açıldı. İletiyi oradan gönder; teşekkürler!"));
				dlg.close();
				$("#gb-mesaj").value = "";
			} catch (e) {
				bildir(t("E-posta programı açılamadı. Mesajını şu adrese gönderebilirsin: {eposta}", { eposta: KIMLIK.eposta }), true);
			}
		});
	}

	// --- Diyalog ayarları ------------------------------------------------------------------

	async function diyalogAyariGoster() {
		if (!D.belge) return;
		const dlg = $("#diyalog-ayar");
		const a = ayar();
		const kendi = Object.assign({}, D.belge.diyalogAyari || {});
		const liste = (s) => s.split(",").map((x) => x.trim()).filter(Boolean);
		// Yazım hatası gibi duran adlar listeye kendiliğinden girmesin
		$("#da-karakterler").value = (kendi.karakterler || karakterler().filter((k) => !C.benzerKarakter(k, a.karakterSayilari))).join(", ");
		$("#da-enuzun").value = kendi.en_uzun || "";
		$("#da-cumleler").value = window.Cutscene2B.kaliplariYaz(kendi.cumle_komutlari, Dil.kod());
		$("#da-ifadeler").value = a.ifadeler.join(", ");
		$("#da-onek").value = a.degisken_oneki;
		let portre = kendi.portre_klasoru || null;
		let komutlar = kendi.komutlar || null;
		const goster = () => {
			$("#da-portre").textContent = portre || "Seçilmedi";
			$("#da-komutlar").textContent = `${(komutlar || a.komutlar).length} komut: ` + (komutlar || a.komutlar).map((k) => k.etiket || k.ad).join(", ");
		};
		goster();
		$("#da-portre-sec").onclick = async () => { const k = await masa.klasorSec(portre || undefined, "Portre klasörünü seç"); if (k) { portre = k; goster(); } };
		$("#da-portre-kaldir").onclick = () => { portre = null; goster(); };
		$("#da-ayar-al").onclick = async () => {
			try {
				const j = await masa.ayarDosyasiAc();
				if (!j) return;
				if (j.karakterler) $("#da-karakterler").value = j.karakterler.map((k) => (typeof k === "string" ? k : k.ad)).join(", ");
				if (j.ifadeler) $("#da-ifadeler").value = j.ifadeler.join(", ");
				if (j.degisken_oneki) $("#da-onek").value = j.degisken_oneki;
				if (j.komutlar) komutlar = j.komutlar;
				if (j.en_uzun) $("#da-enuzun").value = j.en_uzun;
				if (Array.isArray(j.cutscene_komutlari)) $("#da-cumleler").value = j.cutscene_komutlari.join("\n");
				if (j.portre_klasoru_tam) portre = j.portre_klasoru_tam;
				kendi.yonler = j.yonler || kendi.yonler;
				kendi.kosullar = j.kosullar || kendi.kosullar;
				goster();
				bildir("Ayar dosyası alındı. Kaydet'e basınca geçerli olur.");
			} catch (e) { bildir("Ayar dosyası okunamadı: " + e.message, true); }
		};
		$("#da-iptal").onclick = () => dlg.close();
		$("#da-tamam").onclick = () => {
			const { kaliplar, bozuk } = window.Cutscene2B.kaliplariOku($("#da-cumleler").value);
			if (bozuk.length) { bildir(t("Bu satır anlaşılmadı: “{satir}”. Örnek: efekt: Ekran titrer = titre()", { satir: bozuk[0] }), true); $("#da-cumleler").focus(); return; }
			D.belge.diyalogAyari = Object.assign(kendi, {
				karakterler: liste($("#da-karakterler").value),
				ifadeler: liste($("#da-ifadeler").value),
				degisken_oneki: $("#da-onek").value.trim() || "hikaye",
				portre_klasoru: portre,
				en_uzun: Math.max(0, parseInt($("#da-enuzun").value, 10) || 0) || null,
				cumle_komutlari: kaliplar,
			});
			if (komutlar) D.belge.diyalogAyari.komutlar = komutlar;
			portreOnbellek.clear();
			dlg.close();
			kirlendi();
			if (D.bolum) bolumAc(D.bolum, false);
			dalBloklariniYenile();
			bildir("Diyalog ayarları kaydedildi.");
		};
		dlg.showModal();
	}

	// --- Biçimlendirme -------------------------------------------------------------------

	function komut(ad, deger) {
		kagit.focus();
		document.execCommand("styleWithCSS", false, true);
		document.execCommand(ad, false, deger);
		kirlendi();
		durumuGuncelle();
	}

	/** Seçili yazıya punto ver: execCommand'ın 1–7 ölçeği yerine gerçek punto. */
	function boyutVer(pt) {
		kagit.focus();
		document.execCommand("styleWithCSS", false, false);
		document.execCommand("fontSize", false, "7");
		kagit.querySelectorAll('font[size="7"]').forEach((f) => {
			const s = el("span", { style: `font-size:${pt}pt` });
			s.append(...f.childNodes);
			f.replaceWith(s);
		});
		kirlendi();
	}

	function fontVer(ad) {
		if (!ad) return;
		kagit.focus();
		document.execCommand("styleWithCSS", false, true);
		document.execCommand("fontName", false, ad);
		kirlendi();
	}

	function durumuGuncelle() {
		const sec = getSelection();
		if (!sec.rangeCount || !kagit.contains(sec.anchorNode)) return;
		const e = sec.anchorNode.nodeType === 1 ? sec.anchorNode : sec.anchorNode.parentElement;
		const st = getComputedStyle(e);
		if (document.activeElement !== $("#yazi-tipi")) $("#yazi-tipi").value = st.fontFamily.split(",")[0].replace(/["']/g, "").trim();
		const pt = Math.round(parseFloat(st.fontSize) * 0.75 * 2) / 2;
		const bs = $("#boyut");
		if (![...bs.options].some((o) => +o.value === pt)) bs.append(el("option", { value: pt }, String(pt)));
		bs.value = String(pt);
		let blok = e;
		while (blok && blok.parentElement !== kagit && blok !== kagit) blok = blok.parentElement;
		const tur = blok && blok !== kagit ? blok.tagName.toLowerCase() : "p";
		const sn = window.Senaryo.turu(blok);
		$("#paragraf").value = sn ? "sn-" + sn : ["h1", "h2", "h3", "blockquote"].includes(tur) ? tur : "p";
		senaryoDugmeleri();
		cutsceneCubugu();
		for (const b of document.querySelectorAll("#bicim [data-komut]")) {
			let aktif = false;
			try { aktif = document.queryCommandState(b.dataset.komut); } catch (_) { /* yok */ }
			b.classList.toggle("aktif", aktif);
		}
	}

	let yaziTipleriTam = false;
	async function yaziTipleriniYukle() {
		const dl = $("#yazi-tipleri");
		let aileler = [];
		for (let deneme = 0; deneme < 3 && !aileler.length; deneme++) {
			try {
				if (window.queryLocalFonts) aileler = [...new Set((await window.queryLocalFonts()).map((f) => f.family))];
			} catch (_) { await new Promise((r) => setTimeout(r, 300)); }
		}
		yaziTipleriTam = aileler.length > 0;
		if (!aileler.length) aileler = ["Times New Roman", "Arial", "Calibri", "Cambria", "Georgia", "Garamond", "Segoe UI", "Verdana", "Tahoma", "Courier New", "Book Antiqua", "Palatino Linotype", "Constantia", "Candara", "Corbel", "Bahnschrift", "Comic Sans MS", "Consolas"];
		aileler.sort((a, b) => a.localeCompare(b, "tr"));
		dl.innerHTML = "";
		for (const a of aileler) dl.append(el("option", { value: a }));
		$("#yazi-tipi").title = `Yazı tipi (bilgisayarda ${aileler.length} yazı tipi var)`;
	}

	// --- Ana hatlar ---------------------------------------------------------------------

	function anahatCiz() {
		const kap = $("#anahat");
		kap.innerHTML = "";
		let say = 0;
		const ipucu = t("Tıkla: git. Sürükle: altındakilerle birlikte taşı.");
		const eskiSay = () => { const a = kap.lastElementChild; if (a && !a._oge) { a._oge = simdiki; a.title = ipucu; } };
		let simdiki = null;
		for (const e of kagit.children) {
			eskiSay();
			simdiki = e;
			if (/^H[1-3]$/.test(e.tagName) && e.textContent.trim()) {
				kap.append(el("a", { class: e.tagName.toLowerCase(), onclick: () => e.scrollIntoView({ behavior: "smooth", block: "start" }) }, e.textContent.trim()));
				say++;
			} else if (window.Senaryo.turu(e) === "cutscene") {
				kap.append(el("a", { class: "anahat-cutscene", onclick: () => e.scrollIntoView({ behavior: "smooth", block: "start" }) }, "Cutscene: " + (e.textContent.trim() || t("adsız"))));
				say++;
			} else if (window.Senaryo.turu(e) === "sahne" && e.textContent.trim()) {
				kap.append(el("a", { class: "anahat-sahne", onclick: () => e.scrollIntoView({ behavior: "smooth", block: "start" }) }, e.textContent.trim().toLocaleUpperCase("tr")));
				say++;
			} else if (e.matches("figure.dal-blok") && D.belge.diyaloglar[e.dataset.id]) {
				kap.append(el("a", { class: "dal", onclick: () => { e.scrollIntoView({ behavior: "smooth", block: "center" }); panelAc(true); bolumAc(e.dataset.id); } }, "Diyalog: " + D.belge.diyaloglar[e.dataset.id].ad));
				say++;
			}
		}
		eskiSay();
		if (!say) kap.append(el("p", { class: "kucuk", style: "margin: 0 8px" }, "Başlıklar ve diyaloglar burada listelenir."));
	}

	// --- Dışa aktarma -------------------------------------------------------------------

	/** Kâğıdı Word için düz bloklara çevirir. */
	function bloklar() {
		const sonuc = [];
		const kokStil = getComputedStyle(kagit);
		const kokFont = kokStil.fontFamily.split(",")[0].replace(/["']/g, "").trim();
		const kokBoyut = parseFloat(kokStil.fontSize);
		const kokRenk = kokStil.color;
		const parcalar = (blok) => {
			const p = [];
			const gez = (n) => {
				if (n.nodeType === 3) {
					if (!n.textContent) return;
					const st = getComputedStyle(n.parentElement);
					const font = st.fontFamily.split(",")[0].replace(/["']/g, "").trim();
					const boyut = parseFloat(st.fontSize);
					const renk = st.color === kokRenk ? null : st.color.match(/\d+/g).slice(0, 3).map((x) => (+x).toString(16).padStart(2, "0")).join("");
					p.push({
						metin: n.textContent.replace(/\s+/g, " "),
						kalin: +st.fontWeight >= 600, italik: st.fontStyle === "italic",
						alti: st.textDecorationLine.includes("underline") || !!n.parentElement.closest("u"),
						ustu: st.textDecorationLine.includes("line-through") || !!n.parentElement.closest("s, strike"),
						font: font !== kokFont ? font : undefined,
						boyut: Math.abs(boyut - kokBoyut) > 0.3 ? Math.round(boyut * 0.75 * 2) / 2 : undefined,
						renk: renk || undefined,
					});
				} else if (n.nodeName === "BR") p.push({ metin: "\n" });
				else for (const c of n.childNodes) gez(c);
			};
			gez(blok);
			return p;
		};
		const hiza = (e) => { const a = getComputedStyle(e).textAlign; return a === "start" ? "left" : a; };
		const isle = (e, seviye = 0) => {
			if (e.nodeType === 3) { if (e.textContent.trim()) sonuc.push({ tur: "p", parcalar: [{ metin: e.textContent }] }); return; }
			if (e.nodeType !== 1) return;
			const etiket = e.tagName;
			if (e.matches("figure.dal-blok")) {
				const b = D.belge.diyaloglar[e.dataset.id];
				if (b) sonuc.push({ tur: "diyalog", ad: b.ad, satirlar: window.DalAgaci.dalSatirlari(C.belgeOku(b.metin), ayar()) });
			} else if (etiket === "UL" || etiket === "OL") {
				for (const li of e.children) {
					const icListe = [...li.children].filter((x) => x.tagName === "UL" || x.tagName === "OL");
					const kopya = li.cloneNode(true);
					kopya.querySelectorAll("ul, ol").forEach((x) => x.remove());
					const gecici = li.cloneNode(false);
					// Biçimleri doğru okumak için asıl düğümün metin parçalarını kullan
					const p = parcalar(li).filter(() => true);
					const icMetin = icListe.map((x) => x.textContent).join("");
					sonuc.push({ tur: etiket === "UL" ? "ul" : "ol", seviye, hiza: hiza(li), parcalar: icMetin ? p.slice(0, Math.max(1, p.length - icListe.reduce((s, x) => s + parcalar(x).length, 0))) : p });
					for (const x of icListe) isle(x, seviye + 1);
					void kopya; void gecici;
				}
			} else if (etiket === "HR") sonuc.push({ tur: "ayrac" });
			else if (/^H[1-3]$/.test(etiket)) sonuc.push({ tur: etiket.toLowerCase(), hiza: hiza(e), parcalar: parcalar(e) });
			else if (etiket === "BLOCKQUOTE") sonuc.push({ tur: "alinti", hiza: hiza(e), parcalar: parcalar(e) });
			else if (window.Senaryo.turu(e)) {
				const sn = window.Senaryo.turu(e);
				const p = parcalar(e).map((x) => Object.assign({}, x, { font: undefined, boyut: undefined }));
				if (window.SenaryoCeviri.BUYUK.has(sn)) p.forEach((x) => { x.metin = x.metin.toLocaleUpperCase("tr"); });
				if (ETIKETLI[sn]) p.unshift({ metin: ETIKETLI[sn] + ": ", kalin: true }); // ekrandaki etiket CSS'ten gelir, Word'e elle
				sonuc.push({ tur: "senaryo", sn, parcalar: p });
			}
			else if (etiket === "DIV" && [...e.children].some((x) => /^(P|H[1-3]|UL|OL|BLOCKQUOTE|FIGURE|DIV|HR)$/.test(x.tagName))) for (const c of e.childNodes) isle(c, seviye);
			else sonuc.push({ tur: "p", hiza: hiza(e), parcalar: parcalar(e) });
		};
		for (const c of kagit.childNodes) isle(c);
		return { bloklar: sonuc, ayarlar: { font: kokFont, boyut: Math.round(kokBoyut * 0.75) } };
	}

	async function wordKaydet() {
		if (!D.belge) return;
		await kaydet();
		const { bloklar: b, ayarlar } = bloklar();
		try {
			const d = await masa.wordKaydet(D.ad, b, ayarlar);
			if (d) { bildir("Word belgesi kaydedildi."); masa.dosyayiGoster(d); }
		} catch (e) { bildir("Word belgesi kaydedilemedi: " + e.message, true); }
	}

	async function pdfKaydet() {
		if (!D.belge) return;
		await kaydet();
		const kopya = kagit.cloneNode(true);
		kopya.removeAttribute("contenteditable");
		kopya.querySelectorAll("[contenteditable]").forEach((x) => x.removeAttribute("contenteditable"));
		kopya.querySelectorAll(".duzenle").forEach((x) => x.remove());
		kopya.querySelectorAll(".dal-blok").forEach((x) => x.classList.remove("etkin"));
		const stil = [...document.styleSheets].flatMap((s) => { try { return [...s.cssRules].map((r) => r.cssText); } catch (_) { return []; } }).join("\n");
		const html = `<!DOCTYPE html><html lang="tr" data-tema="aydinlik"><head><meta charset="utf-8"><title>${D.ad.replace(/[<&]/g, "")}</title><style>${stil}
			@page { size: A4; margin: 25mm 25mm 25mm 25mm; }
			html, body { background: #fff; overflow: visible; height: auto; display: block; }
			#kagit { width: auto; min-height: 0; padding: 0; margin: 0; box-shadow: none; background: #fff; color: #111; outline: none; }
			.dal-blok { break-inside: auto; margin-left: 0; margin-right: 0; }
			.dal-satir { break-inside: avoid; }
			h1, h2, h3 { break-after: avoid; }
		</style></head><body><article id="kagit">${kopya.innerHTML}</article></body></html>`;
		try {
			const d = await masa.pdfKaydet(D.ad, html);
			if (d) { bildir("PDF kaydedildi."); masa.dosyayiGoster(d); }
		} catch (e) { bildir("PDF kaydedilemedi: " + e.message, true); }
	}

	async function farkliKaydet() {
		if (!D.belge) return;
		await kaydet(true);
		try {
			const d = await masa.farkliKaydet(D.ad, D.belge);
			if (!d) return;
			D.belge.disKopyalar = [...new Set([...(D.belge.disKopyalar || []), d])];
			await kaydet(true);
			ortakIzle();
			bildir("Kaydedildi. Bundan sonra o dosya da güncellenecek.");
			masa.dosyayiGoster(d);
		} catch (e) { bildir("Kaydedilemedi: " + e.message, true); }
	}

	/** Bilgisayardaki bir belge dosyasını açar: kitaplığa alınır, o dosyayla bağlı kalır. */
	async function dosyaAc(dosya) {
		try {
			const r = await masa.hikayeAc(dosya || null);
			if (!r) return;
			await kaydet();
			await listeyiYenile();
			// Bu dosya daha önce açıldıysa (ya da zaten bu uygulamanın belgesiyse) yeni bir kopya açma
			const acik = liste.find((x) => x.disKopyalar.some((d) => ayniYol(d, r.dosya))) || (r.kitaplikta && liste.find((x) => x.ad === r.ad));
			if (acik) {
				await ac(acik.ad);
				await ortakDenetle();
				return;
			}
			const var_ = liste.find((x) => x.ad === r.ad);
			const ad = var_ ? await masa.yeniAd(r.ad) : r.ad;
			const veri = Object.assign({}, r.veri, { baslik: ad, disKopyalar: [r.dosya] });
			await masa.yaz(ad, veri);
			await masa.disBilindi(ad, r.dosya, r.veri);
			await listeyiYenile();
			await ac(ad);
			bildir(`“${ad}” açıldı. Değişiklikler ${r.dosya.split(/[\\/]/).pop()} dosyasına da kaydedilecek.`);
		} catch (e) { bildir(e.message, true); }
	}

	async function wordAc() {
		try {
			const r = await masa.wordAc();
			if (!r) return;
			await yeniBelge(r.ad, temizHtml(r.html));
			bildir(r.uyarilar ? `“${r.ad}” açıldı. Word'deki bazı özel biçimler sadeleştirildi.` : `“${r.ad}” açıldı.`);
		} catch (e) { bildir("Word belgesi açılamadı: " + e.message, true); }
	}

	// --- Dış dosya bağlantısı (ör. oyun projesindeki .dialogue) ---------------------------------

	function baglantiDugmesi() {
		const b = D.belge && D.bolum && D.belge.diyaloglar[D.bolum];
		const bagli = !!(b && b.disDosya);
		$("#btn-bagla").classList.toggle("bagli", bagli);
		$("#btn-bagla-kopar").hidden = !bagli;
		$("#bagla-bilgi").textContent = bagli ? "Bağlı: " + b.disDosya + " — burada değişince oraya yazılır, dosya başka yerde değişince buraya gelir." : "Bu diyalog bir dosyaya bağlı değil.";
	}

	// Bağlı dosyanın en son bildiğimiz hâlinin izi: uygulama kapalıyken hangi tarafın değiştiği bundan anlaşılır
	const baglantiIzi = (metin) => { let a = 5381, b = 52711; for (let i = 0; i < metin.length; i++) { const c = metin.charCodeAt(i); a = (a * 33) ^ c; b = (b * 31 + c) | 0; } return metin.length + "." + (a >>> 0).toString(36) + (b >>> 0).toString(36); };
	const izAnahtari = (dosya) => KIMLIK.kimlik + ":bagli:" + dosya.toLowerCase();
	const izSakla = (dosya, metin) => localStorage.setItem(izAnahtari(dosya), baglantiIzi(metin));

	/** Belge açılınca: bağlı dosyalar kapalıyken değişmişse yeni hâli alınır; iki taraf da değiştiyse sorulur. */
	async function baglantilariDenetle() {
		const ad = D.ad;
		for (const [id, b] of Object.entries(D.belge.diyaloglar)) {
			if (!b.disDosya) continue;
			const disk = await masa.baglantiOku(b.disDosya).catch(() => null);
			if (D.ad !== ad || !D.belge.diyaloglar[id]) return;
			if (disk === null) continue; // dosya yok: ilk yazışta sorulur
			const iz = localStorage.getItem(izAnahtari(b.disDosya));
			if (disk === b.metin) izSakla(b.disDosya, disk);
			else if (iz === baglantiIzi(disk)) await baglantiyiSimdiYaz(id, true);
			else if (iz === baglantiIzi(b.metin)) disaridakiniAl(id, disk);
			else if (await araclar.sor(t("Bağlı dosya farklı"), t("“{ad}” diyaloğu ile bağlı olduğu dosyanın içi farklı. Hangisi kalsın?", { ad: b.ad }) + "\n" + b.disDosya, t("Dosyadaki"), t("Buradaki"),
				{ yazi: t("Farkları göster"), fn: () => araclar.farkGoster(t("Farklar"), t("Buradaki"), t("Dosyadaki"), { diyaloglar: { x: b } }, { diyaloglar: { x: { ad: b.ad, metin: disk } } }) })) disaridakiniAl(id, disk);
			else await baglantiyiSimdiYaz(id, true);
			if (D.ad !== ad) return;
		}
	}

	// Bütün diyalogların bağlandığı oyun klasörü (bu bilgisayara özgüdür, belgeye yazılmaz)
	const klasorAnahtari = (ad = D.ad) => KIMLIK.kimlik + ":oyun-klasoru:" + ad;
	const oyunKlasoru = () => (D.ad ? localStorage.getItem(klasorAnahtari()) : null);

	/** Diyaloğu oyun klasöründe kendi dosyasına bağlar. Dosya var ve farklıysa sorar. Dönüş: bağlandı mı. */
	async function dosyayaBagla(id) {
		const b = D.belge.diyaloglar[id], klasor = oyunKlasoru();
		if (!b || b.disDosya || !klasor || !(await masa.klasorVar(klasor))) return false;
		const kullanilan = new Set(Object.values(D.belge.diyaloglar).map((x) => x.disDosya && x.disDosya.toLowerCase()));
		let dosya = await masa.yolBirlestir(klasor, C.tanimlayici(b.ad) + ".dialogue");
		for (let n = 2; kullanilan.has(dosya.toLowerCase()); n++) dosya = await masa.yolBirlestir(klasor, C.tanimlayici(b.ad) + "_" + n + ".dialogue");
		const disk = await masa.baglantiOku(dosya);
		if (disk !== null && disk !== b.metin) {
			const al = await araclar.sor(t("Dosya zaten var"), t("“{dosya}” zaten var ve içi “{ad}” diyaloğundan farklı. Hangisi kalsın?", { dosya: dosya.split(/[\\/]/).pop(), ad: b.ad }), t("Dosyadaki"), t("Buradaki"),
				{ yazi: t("Farkları göster"), fn: () => araclar.farkGoster(t("Farklar"), t("Buradaki"), t("Dosyadaki"), { diyaloglar: { x: b } }, { diyaloglar: { x: { ad: b.ad, metin: disk } } }) });
			if (al) { b.metin = disk; b.konum = {}; if (D.bolum === id) bolumAc(id, false); }
		}
		b.disDosya = dosya;
		await masa.baglantiYaz(dosya, b.metin, true);
		izSakla(dosya, b.metin);
		dalBloklariniYenile(id); baglantiDugmesi(); baglantiIzle(); kirlendi();
		return true;
	}

	async function hepsiniBagla() {
		try {
			const klasor = await masa.oyunKlasoruSec();
			if (!klasor) return;
			localStorage.setItem(klasorAnahtari(), klasor);
			let n = 0;
			for (const id of kagitSirasi()) if (await dosyayaBagla(id)) n++;
			const cozulemeyen = await ithalatlariDuzelt();
			araclar.aktarildi();
			aktarimGoster();
			bildir(cozulemeyen ? t("{n} diyalog bağlandı. Klasör bir oyun projesinin içinde olmadığı için diyaloglar arası geçişlerin import yolunu elle düzelt.", { n }) : t("{n} diyalog bağlandı. Yeni diyaloglar da bu klasöre eklenecek.", { n }), !!cozulemeyen);
		} catch (e) { bildir(t("Bağlanamadı: {hata}", { hata: e.message }), true); }
	}

	/** Bağlı dosyalar birbirine geçiyorsa oyun için gereken import satırlarını yazar. Dönüş: yolu bulunamayan sayısı. */
	async function ithalatlariDuzelt() {
		const B = window.Bolme, ad = D.ad;
		let cozulemeyen = 0;
		for (const [id, b] of Object.entries(D.belge.diyaloglar)) {
			if (!b.disDosya) continue;
			const gereken = new Map();
			for (const c of B.caprazlar(b.metin, ayar())) {
				const h = B.hedefCoz(c.hedef, aktarilacaklar()), x = h && D.belge.diyaloglar[h.id];
				if (x && x.disDosya) gereken.set(c.hedef.slice(0, c.hedef.indexOf("/")), x.disDosya);
			}
			const satirlar = new Map();
			for (const [takma, dosya] of gereken) {
				const yol = await masa.projeYolu(dosya);
				if (!yol) cozulemeyen++;
				satirlar.set(takma, `import "${yol || "res://" + dosya.split(/[\\/]/).pop()}" as ${takma}`);
			}
			if (D.ad !== ad) return cozulemeyen;
			const bl = C.belgeOku(b.metin, ayar());
			const benim = new Set(Object.values(D.belge.diyaloglar).map((x) => C.tanimlayici(x.ad)));
			// Bizim diyaloglarımıza ait import'lar yenilenir, yazarın elle yazdıklarına dokunulmaz
			const kalan = bl.satirlar.filter((s) => { const m = s.tur === "ham" && /^\s*import\s.*\sas\s+(\S+)\s*$/.exec(s.ham); return !(m && benim.has(m[1]) && (!satirlar.has(m[1]) || s.ham.trim() !== satirlar.get(m[1]))); });
			const olan = new Set(kalan.filter((s) => s.tur === "ham").map((s) => s.ham.trim()));
			const eklenecek = [...satirlar.values()].filter((x) => !olan.has(x)).map((x) => Object.assign(C.satirCozumle(x, ayar()), { sonu: bl.eol }));
			if (!eklenecek.length && kalan.length === bl.satirlar.length) continue;
			bl.satirlar = [...eklenecek, ...kalan];
			diyalogMetniDegistir(id, C.belgeYaz(bl));
		}
		return cozulemeyen;
	}

	function baglantiIzle() {
		if (!D.belge) return;
		const dosyalar = Object.values(D.belge.diyaloglar).map((b) => b.disDosya).filter(Boolean);
		masa.baglantiIzle(dosyalar).catch(() => {});
	}

	let baglantiZaman = {};
	function baglantiyaYaz(id) {
		const b = D.belge.diyaloglar[id];
		if (!b || !b.disDosya) return;
		clearTimeout(baglantiZaman[id]);
		baglantiZaman[id] = setTimeout(() => { delete baglantiZaman[id]; baglantiyiSimdiYaz(id); }, 600);
	}

	/** Bağlı dosyaya yazar. Dosya bizden habersiz değiştiyse ya da silindiyse kullanıcıya sorar. */
	async function baglantiyiSimdiYaz(id, zorla) {
		const b = D.belge && D.belge.diyaloglar[id];
		if (!b || !b.disDosya) return;
		try {
			const metin = b.metin, r = await masa.baglantiYaz(b.disDosya, metin, !!zorla);
			if (r && !r.cakisma && !r.silindi) izSakla(b.disDosya, metin);
			if (r && r.cakisma) {
				if (confirm(t("“{ad}” bağlı dosyada da değişmiş.\n\nTamam: dosyadaki hâlini al (buradaki son değişiklik gider).\nİptal: buradaki hâlini dosyaya yaz.", { ad: b.ad }))) disaridakiniAl(id, r.disaridaki);
				else await baglantiyiSimdiYaz(id, true);
			} else if (r && r.silindi) {
				if (confirm(t("“{ad}” diyaloğunun bağlı olduğu dosya silinmiş.\n\nTamam: dosyayı yeniden oluştur.\nİptal: bağlantıyı kopar.", { ad: b.ad }))) await baglantiyiSimdiYaz(id, true);
				else { b.disDosya = null; baglantiDugmesi(); baglantiIzle(); dalBloklariniYenile(id); kirlendi(); }
			}
		} catch (e) { bildir(t("Bağlı dosyaya yazılamadı: {hata}", { hata: e.message }), true); }
	}

	/** Bekleyen (henüz yazılmamış) bağlantı yazımlarını hemen yazar: kapanış ve güncellemeden önce. */
	async function bekleyenBaglantilariYaz() {
		for (const id of Object.keys(baglantiZaman)) {
			clearTimeout(baglantiZaman[id]);
			delete baglantiZaman[id];
			await baglantiyiSimdiYaz(id);
		}
	}

	function disaridakiniAl(id, metin) {
		const b = D.belge.diyaloglar[id];
		b.metin = metin;
		if (b.disDosya) izSakla(b.disDosya, metin);
		if (D.bolum === id) bolumAc(id, false);
		dalBloklariniYenile(id);
		kirlendi();
		bildir(t("“{ad}” dosyada değişti; yeni hâli alındı.", { ad: b.ad }));
	}

	async function disBagla() {
		$("#bagla-menu").hidden = true;
		const b = D.belge && D.bolum && D.belge.diyaloglar[D.bolum];
		if (!b) return bildir("Önce bir diyalog seç ya da ekle.", true);
		const dosya = await masa.baglantiDosyasiSec(C.dosyaAdi(b.ad));
		if (!dosya) return;
		const disaridaki = await masa.baglantiOku(dosya);
		if (disaridaki !== null && disaridaki !== b.metin) {
			const al = confirm("Bu dosya zaten var ve içi farklı.\n\nTamam: dosyadaki diyaloğu buraya al.\nİptal: buradaki diyaloğu dosyanın üzerine yaz.");
			if (al) { b.metin = disaridaki; b.konum = {}; }
		}
		b.disDosya = dosya;
		await masa.baglantiYaz(dosya, b.metin, true); // hangisinin kalacağı az önce soruldu
		izSakla(dosya, b.metin);
		bolumAc(D.bolum);
		dalBloklariniYenile(D.bolum);
		baglantiIzle();
		kirlendi();
		bildir("Dosyaya bağlandı. Değişiklikler iki yönlü aktarılacak.");
	}

	async function disAl() {
		$("#bagla-menu").hidden = true;
		const r = await masa.baglantiDosyasiAc();
		if (!r) return;
		const id = yeniId();
		D.belge.diyaloglar[id] = { ad: yeniDiyalogAdi(r.dosya.split(/[\\/]/).pop().replace(/\.dialogue$/, "")), metin: r.metin, konum: {}, disDosya: r.dosya };
		izSakla(r.dosya, r.metin);
		const fig = el("figure", { class: "dal-blok", "data-id": id, contenteditable: "false" });
		kagit.append(fig, el("p", null, el("br")));
		dalBlokCiz(fig);
		bolumleriDoldur();
		panelAc(true);
		bolumAc(id);
		anahatCiz();
		baglantiIzle();
		kirlendi();
		bildir("Diyalog belgenin sonuna eklendi ve dosyaya bağlandı.");
	}

	function disKopar() {
		$("#bagla-menu").hidden = true;
		const b = D.belge.diyaloglar[D.bolum];
		if (!b) return;
		b.disDosya = null;
		baglantiDugmesi(); baglantiIzle(); dalBloklariniYenile(D.bolum); kirlendi();
		bildir("Bağlantı kaldırıldı. Dosya silinmedi.");
	}

	masa.baglantiDegisince((dosya, metin) => {
		if (!D.belge) return;
		for (const [id, b] of Object.entries(D.belge.diyaloglar)) {
			if (b.disDosya !== dosya || b.metin === metin) continue;
			if (baglantiZaman[id]) {
				// Burada henüz dosyaya yazılmamış bir değişiklik var: sor
				clearTimeout(baglantiZaman[id]);
				delete baglantiZaman[id];
				if (confirm(t("“{ad}” bağlı dosyada da değişmiş.\n\nTamam: dosyadaki hâlini al (buradaki son değişiklik gider).\nİptal: buradaki hâlini dosyaya yaz.", { ad: b.ad }))) disaridakiniAl(id, metin);
				else baglantiyiSimdiYaz(id, true);
			} else disaridakiniAl(id, metin);
		}
	});
	masa.baglantiSilinince((dosya) => {
		if (!D.belge) return;
		for (const b of Object.values(D.belge.diyaloglar)) {
			if (b.disDosya === dosya) bildir(t("“{ad}” diyaloğunun bağlı olduğu dosya silindi. Bir sonraki değişiklikte ne yapılacağı sorulacak.", { ad: b.ad }), true);
		}
	});

	// --- Olaylar ------------------------------------------------------------------------

	function olaylar() {
		$("#btn-sol").addEventListener("click", () => { $("#sol").hidden = !$("#sol").hidden; });
		$("#btn-yeni").addEventListener("click", () => yeniBelge());
		$("#ara").addEventListener("input", listeyiCiz);
		$("#btn-tarif").addEventListener("click", () => tarif.ac());
		$("#belge-adi").addEventListener("change", yenidenAdlandir);
		// Ada gelince hepsi seçilir: yazılan, eski adın önüne ya da arkasına eklenmez. İkinci tıklama imleci koyar.
		let adaYeniGelindi = false;
		$("#belge-adi").addEventListener("focus", (e) => { e.target.select(); });
		$("#belge-adi").addEventListener("pointerdown", (e) => { adaYeniGelindi = document.activeElement !== e.target; });
		$("#belge-adi").addEventListener("click", (e) => { if (adaYeniGelindi && e.target.selectionStart === e.target.selectionEnd) e.target.select(); adaYeniGelindi = false; });
		$("#belge-adi").addEventListener("keydown", (e) => { if (e.key === "Enter") e.target.blur(); if (e.key === "Escape") { e.target.value = D.ad; e.target.blur(); } });
		$("#btn-word").addEventListener("click", wordKaydet);
		$("#btn-pdf").addEventListener("click", pdfKaydet);
		$("#btn-word-ac").addEventListener("click", wordAc);
		$("#btn-farkli").addEventListener("click", farkliKaydet);
		$("#btn-ac").addEventListener("click", () => dosyaAc());
		$("#logo").addEventListener("click", () => acilis.ac());
		masa.dosyaAcIstendi((d) => dosyaAc(d));
		masa.disDegisince(() => ortakDenetle());
		$("#btn-ayarlar").addEventListener("click", ayarlariGoster);
		guncellemeKur();
		aktarimKur();
		geriBildirimKur();
		for (const id of ["#kurulum-dil", "#ayar-dil"]) {
			const sec = $(id);
			for (const d of masa.dil.diller) sec.append(el("option", { value: d.kod }, d.ad));
			sec.value = Dil.kod();
			sec.addEventListener("change", async () => { await kaydet(); bildir(t("Dil değişti. Uygulama yeniden yükleniyor…")); masa.dilAyarla(sec.value); });
		}
		$("#btn-diyalog-ayar").addEventListener("click", diyalogAyariGoster);
		$("#btn-tema").addEventListener("click", temaDegistir);
		$("#btn-kisayol-varsayilan").addEventListener("click", () => { window.Kisayollar.varsayilanaDon(); kisayollariCiz(); });
		$("#btn-ayar-kapat").addEventListener("click", () => $("#ayarlar").close());
		$("#btn-dallar").addEventListener("click", () => panelAc($("#sag").hidden));
		$("#btn-diyalog").addEventListener("click", diyalogEkle);
		$("#btn-ayrac").addEventListener("click", () => komut("insertHorizontalRule"));
		$("#bolum-sec").addEventListener("change", (e) => bolumAc(e.target.value));
		// Diyaloğun adı: ✎ listeyi yazı kutusuna çevirir
		const adKutusu = $("#bolum-ad");
		const adBitir = (kaydedilsin) => {
			if (adKutusu.hidden) return;
			const id = adKutusu.dataset.id, b = D.belge && D.belge.diyaloglar[id], ad = adKutusu.value.replace(/\s+/g, " ").trim();
			adKutusu.hidden = true; $("#bolum-sec").hidden = false;
			if (!kaydedilsin || !b || !ad || ad === b.ad) return;
			if (Object.entries(D.belge.diyaloglar).some(([x, y]) => x !== id && C.tanimlayici(y.ad) === C.tanimlayici(ad))) return bildir(t("“{ad}” adında bir diyalog zaten var.", { ad }), true);
			const eski = b.ad;
			b.ad = ad;
			bolme.adDegisti(eski, ad);
			bolumleriDoldur(); dalBloklariniYenile(); anahatCiz(); kirlendi();
			if (D.bolum) bolumAc(D.bolum, false);
			ithalatlariDuzelt();
		};
		$("#btn-bolum-ad").addEventListener("mousedown", (e) => { if (!adKutusu.hidden) e.preventDefault(); });
		$("#btn-bolum-ad").addEventListener("click", () => {
			if (!adKutusu.hidden) return adBitir(true);
			const b = D.belge && D.belge.diyaloglar[D.bolum];
			if (!b) return;
			adKutusu.dataset.id = D.bolum;
			adKutusu.value = b.ad;
			$("#bolum-sec").hidden = true; adKutusu.hidden = false;
			adKutusu.focus(); adKutusu.select();
		});
		adKutusu.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); adBitir(true); } else if (e.key === "Escape") { e.stopPropagation(); adBitir(false); } });
		adKutusu.addEventListener("blur", () => adBitir(true));
		$("#btn-kontrol").addEventListener("click", () => araclar.kontrolGoster());
		$("#btn-istatistik").addEventListener("click", () => araclar.istatistikGoster());
		$("#btn-oku").addEventListener("mousedown", (e) => e.preventDefault()); // imleç yerinde kalsın
		$("#btn-oku").addEventListener("click", (e) => {
			let blok = null;
			const s = getSelection();
			if (e.shiftKey && s.rangeCount && kagit.contains(s.anchorNode)) { blok = s.anchorNode; while (blok && blok.parentNode !== kagit) blok = blok.parentNode; }
			araclar.oku(blok);
		});
		$("#btn-kagitta-goster").addEventListener("click", () => { const f = kagit.querySelector(`figure.dal-blok[data-id="${D.bolum}"]`); if (f) f.scrollIntoView({ behavior: "smooth", block: "center" }); });
		$("#btn-bagla").addEventListener("click", (e) => { e.stopPropagation(); baglantiDugmesi(); $("#bagla-menu").hidden = !$("#bagla-menu").hidden; });
		document.addEventListener("click", (e) => { if (!e.target.closest(".disDosya")) $("#bagla-menu").hidden = true; });
		$("#btn-bagla-dosya").addEventListener("click", disBagla);
		$("#btn-bagla-al").addEventListener("click", disAl);
		$("#btn-bagla-kopar").addEventListener("click", disKopar);

		// Biçim çubuğu
		document.querySelectorAll("#bicim [data-komut]").forEach((b) => {
			b.addEventListener("mousedown", (e) => e.preventDefault()); // seçim kaybolmasın
			b.addEventListener("click", () => komut(b.dataset.komut));
		});
		$("#paragraf").addEventListener("change", (e) => paragrafTuru(e.target.value));
		$("#btn-diyaloga-cevir").addEventListener("mousedown", (e) => e.preventDefault());
		$("#btn-diyaloga-cevir").addEventListener("click", senaryoyuDiyalogaCevir);
		$("#btn-cutscene").addEventListener("mousedown", (e) => e.preventDefault()); // imleç yerinde kalsın
		$("#btn-cutscene").addEventListener("click", (e) => { e.stopPropagation(); cutsceneMenusu(); });
		document.addEventListener("click", () => { $("#cutscene-menu").hidden = true; });
		document.addEventListener("keydown", (e) => { if (e.key === "Escape") $("#cutscene-menu").hidden = true; });
		$("#btn-senaryoya-cevir").addEventListener("click", diyaloguSenaryoyaCevir);
		const bs = $("#boyut");
		for (const b of BOYUTLAR) bs.append(el("option", { value: b }, String(b)));
		bs.value = String(VARSAYILAN_BOYUT);
		bs.addEventListener("change", () => boyutVer(bs.value));
		const yt = $("#yazi-tipi");
		yt.addEventListener("focus", () => { if (!yaziTipleriTam) yaziTipleriniYukle(); });
		yt.value = VARSAYILAN_FONT;
		yt.addEventListener("change", () => fontVer(yt.value));
		yt.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); fontVer(yt.value); } });
		// Seçimi yazı tipi kutusuna geçerken kaybetme
		let kayitliSecim = null;
		kagit.addEventListener("blur", () => { const s = getSelection(); if (s.rangeCount) kayitliSecim = s.getRangeAt(0).cloneRange(); });
		const secimiGeriAl = () => { if (kayitliSecim) { const s = getSelection(); s.removeAllRanges(); s.addRange(kayitliSecim); } };
		const eskiFont = fontVer, eskiBoyut = boyutVer;
		fontVer = (a) => { secimiGeriAl(); eskiFont(a); };
		boyutVer = (p) => { secimiGeriAl(); eskiBoyut(p); };
		const renk = $("#renk");
		renk.addEventListener("input", () => { renk.parentElement.style.setProperty("--secili-renk", renk.value); secimiGeriAl(); komut("foreColor", renk.value); });

		// Kâğıt
		kagit.addEventListener("input", () => { kirlendi(); anahatCizGecikmeli(); });
		document.addEventListener("selectionchange", durumuGuncelle);
		window.KutuTasima.kur({ kagit, masa: $("#masa"), tasindi: () => { bolumleriDoldur(); anahatCiz(); kirlendi(); } }).anahatKur($("#anahat"));
		kagit.addEventListener("click", (e) => {
			const f = e.target.closest("figure.dal-blok");
			if (!f) return;
			panelAc(true);
			bolumAc(f.dataset.id, false);
			const satir = e.target.closest(".dal-satir");
			if (satir && satir.dataset.capraz) return caprazAc(satir.dataset.capraz);
			if (satir && satir.dataset.dugum) panel.sec(satir.dataset.dugum);
		});
		kagit.addEventListener("paste", (e) => {
			const html = e.clipboardData.getData("text/html");
			if (!html) return;
			e.preventDefault();
			document.execCommand("insertHTML", false, temizHtml(html));
		});
		// Bir diyalog bloğu kâğıttan silinirse (seçip sil), diyaloğu da kaldır
		new MutationObserver(() => {
			if (!D.belge) return;
			const kagittakiler = new Set([...kagit.querySelectorAll("figure.dal-blok")].map((f) => f.dataset.id));
			let degisti = false;
			for (const id of Object.keys(D.belge.diyaloglar)) {
				if (!kagittakiler.has(id)) { (D.silinenler = D.silinenler || {})[id] = D.belge.diyaloglar[id]; delete D.belge.diyaloglar[id]; degisti = true; }
			}
			for (const id of kagittakiler) {
				if (!D.belge.diyaloglar[id] && D.silinenler && D.silinenler[id]) { D.belge.diyaloglar[id] = D.silinenler[id]; dalBloklariniYenile(id); degisti = true; } // geri alındı (Ctrl+Z)
			}
			if (degisti) {
				bolumleriDoldur(); anahatCiz(); baglantiIzle();
				if (D.bolum && !D.belge.diyaloglar[D.bolum]) { D.bolum = null; const ilk = kagitSirasi()[0]; if (ilk) bolumAc(ilk, false); else panel.bos(); }
			}
		}).observe(kagit, { childList: true, subtree: false });

		// Kısayollar (Ayarlar > Kısayollar'dan değiştirilir)
		document.addEventListener("keydown", (e) => {
			if (kisayolKaydediliyor) return;
			const ad = window.Kisayollar.tusAdi(e);
			if (!ad) return;
			const ey = window.Kisayollar.bul("tus", ad);
			if (!ey || ey.yazarken) return; // yazarken çalışanlar (konuşanı seç) kendi kutularında dinlenir
			const yaziyor = e.target.closest && e.target.closest("input, textarea, select, [contenteditable], #kagit");
			if (yaziyor && !/^(Ctrl|Alt)\+/.test(ad) && !/^F\d+$/.test(ad)) return; // yazarken düz tuşlar yazıya gider
			if (document.querySelector("dialog[open]")) return;
			if (/^dugum-(kopyala|yapistir)/.test(ey.id) && !dugumPanosu(e.target)) return; // yazıdaki kopyala / yapıştır
			e.preventDefault();
			kisayolCalistir(ey.id);
		});

		// Sağ panel genişliği
		const tut = document.querySelector(".sag-tutamak");
		tut.addEventListener("pointerdown", (e) => {
			e.preventDefault();
			const h = (m) => { const g = Math.min(innerWidth * 0.75, Math.max(380, innerWidth - m.clientX)); document.documentElement.style.setProperty("--sag-genislik", g + "px"); };
			const bit = () => { removeEventListener("pointermove", h); removeEventListener("pointerup", bit); localStorage.setItem("sag-genislik", getComputedStyle(document.documentElement).getPropertyValue("--sag-genislik")); panel.cizgiler(); };
			addEventListener("pointermove", h); addEventListener("pointerup", bit);
		});
		const g = localStorage.getItem("sag-genislik");
		if (g) document.documentElement.style.setProperty("--sag-genislik", g);

		masa.kapanmadanOnce(async () => { await kaydet(); await bekleyenBaglantilariYaz(); masa.kapat(); });
		addEventListener("blur", () => kaydet());
	}

	let anahatZaman = 0;
	function anahatCizGecikmeli() { clearTimeout(anahatZaman); anahatZaman = setTimeout(anahatCiz, 400); }

	async function baslat() {
		olaylar();
		await kurulumuGoster();
		yaziTipleriniYukle();
		await listeyiYenile();
		const baslangic = await masa.baslangicDosyasi();
		if (baslangic) await dosyaAc(baslangic);
		else if (liste.length) {
			// Geçen sefer açık olan belge (sekmelerde hangisi etkinse); yoksa listenin ilki
			const son = localStorage.getItem(KIMLIK.kimlik + ":son-belge");
			const ad = [son, ...sekme.liste()].find((x) => x && liste.some((b) => b.ad === x)) || liste[0].ad;
			await ac(ad);
		} else if (!acilis.gosterilsinMi()) await ornekBelge();
		panelAc(localStorage.getItem("panel-acik") === "1");
		// Açılış ekranı: dışarıdan bir dosyayla açılmadıysa (ya da hiç belge yoksa) başta görünür
		if (!baslangic && (acilis.gosterilsinMi() || !D.ad)) acilis.ac();
	}

	/** Nasıl çalıştığını anlatan kısa bir örnek belge. */
	async function ornekBelge() {
		await yeniBelge(t("İlk hikâyem"));
		kagit.innerHTML = Dil.kod() !== "tr" ? t("İlk hikâyem (giriş)") : "<h1>İlk hikâyem</h1><p>Buraya yazmaya başla. Bir konuşmanın dallanmasını istediğin yerde üstteki <b>+ Diyalog</b>'a bas: dalları sağdaki panelde kurarsın, kâğıtta da iç içe görünür.</p><p><br></p>";
		anahatCiz();
		kirlendi();
	}

	window.Masa = { bolme, araclar, D, panel, bul, tarif, sekme, acilis, guncellemeBilgisi: () => guncellemeBilgisi, ac, kaydet, farkliKaydet, dosyaAc, diyalogEkle, panelAc, bolumAc, bloklar, yeniBelge, listeyiYenile };
	baslat().catch((e) => bildir("Başlatılamadı: " + e.message, true));
})();
