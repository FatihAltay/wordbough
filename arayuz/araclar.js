/*
 * Bütün belgeye bakan pencereler: Kontrol (sorunlar, portreler, yol testi), İstatistik, Baştan oku,
 * tek dosyalık hikâye, geliştirici özeti, "son aktarımdan beri değişenler", farkları gösterme, soru penceresi.
 */
(function () {
	"use strict";
	const C = window.DiyalogCekirdek, K = window.Kontrol, A = window.Aktarim, O = window.Oynatici;

	function kur({ D, kagit, masa, el, t, dil, ayar, bildir, aktarilacaklar, satiraGit, portre, kirlendi, aktarimDosyasi, duzYazi }) {
		/** Küçük pencere. dugmeler: [{ yazi, ana, fn }] (fn "false" dönerse açık kalır). */
		function pencere(baslik, govde, dugmeler, sinif) {
			const dlg = el("dialog", { class: "arac-pencere " + (sinif || "") });
			const kapat = () => { dlg.close(); dlg.remove(); };
			dlg.append(el("h2", null, baslik), ...[govde].flat(), el("div", { class: "dialog-dugmeler" }, ...(dugmeler || [{ yazi: t("Kapat"), ana: true }]).map((d) => el("button", { class: d.ana ? "ana" : "", onclick: () => { if (!d.fn || d.fn() !== false) kapat(); } }, d.yazi))));
			dlg.addEventListener("close", () => dlg.remove());
			document.body.append(dlg);
			dlg.showModal();
			return { dlg, kapat };
		}

		/** İki düğmeli soru; ek: { yazi, fn } pencereyi kapatmayan üçüncü düğme. Esc ikinci seçenek sayılmaz: soru açık kalır. */
		function sor(baslik, metin, ilk, ikinci, ek) {
			return new Promise((ok) => {
				const p = pencere(baslik, metin.split("\n").filter(Boolean).map((x) => el("p", null, x)), [
					...(ek ? [{ yazi: ek.yazi, fn: () => { ek.fn(); return false; } }] : []),
					{ yazi: ikinci, fn: () => ok(false) }, { yazi: ilk, ana: true, fn: () => ok(true) },
				], "soru");
				p.dlg.addEventListener("cancel", (e) => e.preventDefault());
			});
		}

		/** İki hâli yan yana gösterir. */
		function farkGoster(baslik, sol, sag, eski, yeni) {
			const F = window.Karsilastir, bolumler = F.belgeFarki(eski, yeni);
			pencere(baslik, [el("p", { class: "kucuk" }, bolumler.length ? F.ozet(bolumler) : t("Yazıda fark yok.")),
				el("div", { class: "fark-basliklar" }, el("span", null, sol), el("span", null, sag)), bolumler.length ? F.tablo(el, bolumler) : ""], null, "karsilastir-pencere");
		}

		// --- Kontrol ----------------------------------------------------------------------

		const satirYazisi = (id, satir) => {
			const x = D.belge.diyaloglar[id], s = x && C.belgeOku(x.metin, ayar()).satirlar[satir];
			return s ? (s.tur === "konusma" ? s.ad + ": " : s.tur === "secenek" ? "– " : "") + (C.gorunenYazi(s.metin) || "…") : "";
		};

		async function kontrolGoster() {
			if (!D.belge) return;
			const bolumler = aktarilacaklar(), a = ayar();
			const liste = K.sorunlar(bolumler, a);
			const cevrilmeyen = [...kagit.querySelectorAll("p.sn-cutscene")];
			const govde = el("div", { class: "kontrol-liste" });
			const ikon = { hata: "⛔", uyari: "⚠️", bilgi: "ℹ️" };
			let p = null;
			const git = (id, satir) => { p.kapat(); satiraGit(id, satir); };
			const oge = (seviye, yer, mesaj, fn) => el("button", { class: "kontrol-oge " + seviye, title: t("Oraya git"), onclick: fn }, el("span", null, ikon[seviye]), el("span", null, yer ? el("b", null, yer + ": ") : "", mesaj));
			const bolum = (ad, ogeler, bos) => govde.append(el("h3", null, ad), ...(ogeler.length ? ogeler : [el("p", { class: "kucuk" }, bos)]));
			const onemli = liste.filter((x) => x.seviye !== "bilgi"), bilgi = liste.filter((x) => x.seviye === "bilgi");
			const yaz = (x) => oge(x.seviye, x.ad + (x.dugum ? " › " + x.dugum : ""), window.Dil.metniCevir(x.mesaj), () => git(x.id, x.satir));
			bolum(t("Sorunlar ({n})", { n: onemli.length }), onemli.map(yaz), t("Sorun yok ✓"));
			if (cevrilmeyen.length) govde.append(oge("bilgi", "", t("Kâğıtta {n} cutscene yalnız yazı olarak duruyor. Oyuna gitmesi için içine tıklayıp “Diyaloğa çevir”e bas.", { n: cevrilmeyen.length }), () => { p.kapat(); cevrilmeyen[0].scrollIntoView({ block: "center" }); }));
			// Yol testi: rastgele seçimlerle binlerce oyun
			const yol = el("div", null, el("p", { class: "kucuk" }, t("Diyaloglar rastgele seçimlerle oynanıyor…")));
			govde.append(el("h3", null, t("Yol testi")), yol);
			const resim = el("div");
			govde.append(resim);
			if (bilgi.length) govde.append(el("details", null, el("summary", null, t("Bilgi ({n})", { n: bilgi.length })), ...bilgi.map(yaz)));
			p = pencere(t("Kontrol"), govde, null, "kontrol-pencere");

			if (a.portre_klasoru) {
				const eksik = [];
				for (const x of K.portreler(bolumler, a)) if (!(await masa.portreOku(a.portre_klasoru, x.dosya).catch(() => null))) eksik.push(x);
				resim.append(el("h3", null, t("Eksik yüz resimleri ({n})", { n: eksik.length })), ...(eksik.length ? eksik.map((x) => oge("uyari", x.dosya, `${x.karakter}, ${x.ifade}`, () => git(x.id, x.satir))) : [el("p", { class: "kucuk" }, t("Kullanılan bütün yüzler klasörde var ✓"))]));
			}
			await new Promise((r) => setTimeout(r, 30));
			const r = O.yolTesti(bolumler, a);
			const ad = (id) => (D.belge.diyaloglar[id] || {}).ad || "";
			const NEDEN = { kapali: t("burada bütün seçenekler kapanabiliyor; oyuncu takılır"), bulunamadi: t("gidilecek yer yok"), dongu: t("konuşma seçenek sormadan durmadan başa dönüyor") };
			yol.replaceChildren(el("p", { class: "kucuk" }, bolumler.length ? t("{n} kez rastgele oynandı.", { n: r.oyun }) + (r.gorulmeyen.length + r.takilan.length + r.nadir.length ? "" : " " + t("Her satır görüldü, takılan yer yok ✓")) : t("Belgede diyalog yok.")),
				...r.takilan.map((x) => oge("hata", ad(x.id), `“${satirYazisi(x.id, x.satir)}”: ${NEDEN[x.neden]}`, () => git(x.id, x.satir))),
				...r.gorulmeyen.map((x) => oge("uyari", ad(x.id), t("hiç görülmedi: “{yazi}”", { yazi: satirYazisi(x.id, x.satir) }), () => git(x.id, x.satir))),
				...r.nadir.map((x) => oge("bilgi", ad(x.id), t("yüzde birden az görüldü: “{yazi}”", { yazi: satirYazisi(x.id, x.satir) }), () => git(x.id, x.satir))));
			yol.dataset.bitti = "1";
		}

		// --- İstatistik -------------------------------------------------------------------

		function istatistikGoster() {
			if (!D.belge) return;
			const bolumler = aktarilacaklar(), kopya = kagit.cloneNode(true);
			kopya.querySelectorAll("figure").forEach((f) => f.remove());
			const s = K.istatistik(bolumler, [...kopya.children].map((x) => x.textContent).join("\n"), ayar());
			const dk = Math.floor(s.sure / 60), sn = s.sure % 60;
			const satir = (ad, deger) => el("tr", null, el("td", null, ad), el("td", null, String(deger)));
			const replikler = el("div", { class: "replik-liste" });
			const p = pencere(t("İstatistik"), [
				el("table", { class: "istatistik" }, satir(t("Tahmini süre"), t("{dk} dk {sn} sn", { dk, sn })), satir(t("Kâğıttaki kelime"), s.kagitKelime), satir(t("Diyalog kutusu"), s.diyalog),
					satir(t("Söylenen cümle"), s.satir), satir(t("Söylenen kelime"), s.kelime), satir(t("Seçenek"), s.secenek)),
				el("p", { class: "kucuk" }, t("Süre, bütün dallar bir kez okunursa geçecek zamandır.")),
				s.karakterler.length ? el("table", { class: "istatistik kisiler" }, el("tr", null, el("th", null, t("Karakter")), el("th", null, t("Cümle")), el("th", null, t("Kelime"))),
					...s.karakterler.map((k) => el("tr", null, el("td", null, el("button", { class: "mini", title: t("Bütün cümlelerini listele"), onclick: () => {
						replikler.replaceChildren(el("h3", null, k.ad || t("Anlatıcı")), ...K.replikler(bolumler, k.ad, ayar()).map((x) => el("button", { class: "kontrol-oge", title: x.ad, onclick: () => { p.kapat(); satiraGit(x.id, x.satir); } }, x.metin)));
						replikler.scrollIntoView({ block: "nearest" });
					} }, k.ad || t("Anlatıcı"))), el("td", null, String(k.satir)), el("td", null, String(k.kelime))))) : "",
				replikler], null, "istatistik-pencere");
		}

		// --- Baştan oku -------------------------------------------------------------------

		/** Kâğıttaki sıra: yazılar, senaryo satırları ve diyaloglar. imlec: başlanacak blok. */
		function akisKur(imlec) {
			const akis = [];
			let bas = 0, konusan = null;
			const yaz = (alt, metin, ek) => { if (metin) akis.push(Object.assign({ tur: "yazi", alt, metin }, ek)); };
			for (const e of kagit.children) {
				if (e === imlec) bas = akis.length;
				const sn = window.Senaryo.turu(e), metin = duzYazi(e).replace(/[\u200b\s]+/g, " ").trim();
				if (e.matches("figure.dal-blok")) { if (D.belge.diyaloglar[e.dataset.id]) akis.push({ tur: "diyalog", id: e.dataset.id }); konusan = null; }
				else if (sn === "karakter") konusan = metin.replace(/:+$/, "");
				else if (sn === "parantez") continue;
				else if (sn === "diyalog") yaz(konusan ? "konusma" : "eylem", metin, konusan ? { karakter: karakterAdi(konusan) } : null);
				else if (sn) { konusan = null; yaz(sn, metin); }
				else { konusan = null; if (/^(UL|OL)$/.test(e.tagName)) for (const li of e.children) yaz("yazi", "• " + li.textContent.trim()); else yaz(/^H[1-3]$/.test(e.tagName) ? "baslik" : "yazi", metin); }
			}
			return { akis, bas };
		}
		const karakterAdi = (ad) => ayar().karakterler.find((x) => x.toLocaleLowerCase("tr") === ad.toLocaleLowerCase("tr")) || ad;

		function oku(imlec) {
			if (!D.belge) return;
			const { akis, bas } = akisKur(imlec);
			if (!akis.length) { bildir(t("Okunacak bir şey yok. Önce yaz.")); return; }
			const eski = document.querySelector("#okuma-ekrani");
			if (eski) eski.remove();
			const kap = el("div", { id: "okuma-ekrani", role: "dialog", "aria-label": t("Baştan oku") });
			document.body.append(kap);
			if (document.activeElement) document.activeElement.blur();
			return window.Okuyucu.kur(kap, { t, bas, portre, kapat: () => kap.remove(), motor: O.kur({ bolumler: aktarilacaklar(), ayar: ayar(), akis }) });
		}

		async function htmlKaydet() {
			const { akis } = akisKur();
			const bolumler = aktarilacaklar(), a = ayar(), portreler = {};
			if (a.portre_klasoru) for (const x of K.portreler(bolumler, a)) for (const i of [x.ifade, "normal"]) {
				const k = C.dosyaAdi(x.karakter) + "_" + i;
				if (!(k in portreler)) { const u = await masa.portreOku(a.portre_klasoru, k + ".png").catch(() => null); if (u) portreler[k] = u; }
			}
			// Okuyucunun yazıları: arayüzün dilinde
			const YAZILAR = ["↶ Geri", "Son seçimi geri al", "Sesli", "Cümleleri bilgisayarın sesiyle oku", "Baştan", "En baştan oku", "Devam", "Boşluk, Enter ya da tıkla", "Kamera", "Hareket", "Efekt", "Ses", "Bekle", "Geçiş", "Sahne", "Bitti", "Burada bütün seçenekler kapalı: oyuncu takılır.", "“{ad}” bulunamadı", "Konuşma burada durmadan başa dönüyor.", "Bekleniyor… (atla)", "Bu bilgisayarda bu dil için kurulu ses yok. Windows'ta Ayarlar > Saat ve dil > Konuşma'dan ses ekleyebilirsin."];
			const html = await masa.oyunHtml({
				baslik: D.ad, dil: dil(), akis, bolumler, portreler,
				ayar: { karakterler: [], ifadeler: a.ifadeler, komutlar: [], degisken_oneki: a.degisken_oneki },
				yazilar: Object.fromEntries(YAZILAR.map((x) => [x, t(x)])),
			});
			return aktarimDosyasi(D.ad, html, "html", t("Oynanabilir hikâye kaydedildi. Dosyayı kime yollarsan tarayıcıda açılır."));
		}

		const ozetKaydet = () => aktarimDosyasi(D.ad + " - " + t("geliştirici özeti"), K.gelistiriciOzeti(D.ad, aktarilacaklar(), ayar()), "txt", t("Geliştirici özeti kaydedildi."));

		// --- Son aktarımdan beri ------------------------------------------------------------

		/** Aktarım yapıldı: bir sonrakinde neyin değiştiği bilinsin. */
		function aktarildi() {
			D.belge.sonAktarim = { zaman: new Date().toISOString(), satirlar: A.aktarimKaydi(aktarilacaklar(), ayar()) };
			kirlendi();
		}
		const aktarimdanBeri = () => { const s = D.belge && D.belge.sonAktarim; return s && Array.isArray(s.satirlar) ? Object.assign({ zaman: s.zaman }, A.aktarimFarki(s.satirlar, A.aktarimKaydi(aktarilacaklar(), ayar()))) : null; };
		function aktarimFarkiGoster() {
			const f = aktarimdanBeri();
			if (!f) return;
			const kim = (x) => el("b", null, (x.a || (x.s ? t("(seçenek)") : t("(anlatıcı)"))) + ": ");
			const grup = (ad, l, yaz) => (l.length ? [el("h3", null, ad + " (" + l.length + ")"), ...l.map((x) => el("div", { class: "aktarim-farki" }, el("span", { class: "kucuk" }, x.d), el("div", null, kim(x), ...[yaz(x)].flat())))] : []);
			pencere(t("Son aktarımdan beri"), el("div", { class: "kontrol-liste" },
				...grup(t("Değişen"), f.degisen, (x) => [el("del", null, x.once), " → " + x.m, x.k && !x.s ? el("span", { class: "rozet-duz" }, t("ses kaydı varsa yenilenmeli")) : ""]),
				...grup(t("Yeni"), f.yeni, (x) => x.m), ...grup(t("Silinen"), f.silinen, (x) => el("del", null, x.m)),
				f.degisen.length + f.yeni.length + f.silinen.length ? "" : el("p", null, t("Hiçbir satır değişmedi."))));
		}

		return { pencere, sor, farkGoster, kontrolGoster, istatistikGoster, akisKur, oku, htmlKaydet, ozetKaydet, aktarildi, aktarimdanBeri, aktarimFarkiGoster };
	}
	window.Araclar = { kur };
})();
