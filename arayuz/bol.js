/*
 * Diyaloğu bölme ve birleştirme (mantığı ortak/bolme.js'te): kâğıttaki kutular, panel, bağlı dosyalar ve geri alma.
 * Son işlem, diyaloglar o zamandan beri değişmediyse tek adımda geri alınır (panelde ↶ / Ctrl+Z ya da bildirimdeki Geri al).
 */
(function () {
	"use strict";
	const C = window.DiyalogCekirdek, B = window.Bolme;

	function kur({ D, kagit, panel, t, ayar, bildir, yeniId, yeniAd, dalBlokCiz, dalBloklariniYenile, bolumleriDoldur, anahatCiz, bolumAc, kirlendi, baglantiyaYaz, dosyayaBagla, klasorluMu }) {
		let son = null; // { metinler: Map(id → sonraki metin), geri() }
		const figur = (id) => kagit.querySelector(`figure.dal-blok[data-id="${id}"]`);
		const bosSatir = () => { const p = document.createElement("p"); p.append(document.createElement("br")); return p; };
		const bosMu = (e) => e && e.tagName === "P" && !e.textContent.trim() && !e.querySelector("img");

		/** Öteki diyaloglardaki bağlantıları çevirir. Dönüş: değişen kimlikler (önceki metinleriyle). */
		function otekileriCevir(haric, fn) {
			const once = new Map();
			for (const [id, x] of Object.entries(D.belge.diyaloglar)) {
				if (haric.includes(id)) continue;
				const y = B.hedefleriCevir(x.metin, ayar(), fn);
				if (y !== x.metin) { once.set(id, x.metin); x.metin = y; }
			}
			return once;
		}
		const bitir = (id, idler) => {
			bolumleriDoldur(); anahatCiz();
			bolumAc(id, false);
			dalBloklariniYenile();
			for (const x of idler) baglantiyaYaz(x);
			kirlendi();
		};
		const sakla = (idler, geri) => { son = { belge: D.belge, metinler: new Map(idler.filter((x) => D.belge.diyaloglar[x]).map((x) => [x, D.belge.diyaloglar[x].metin])), geri }; };

		/** Son bölme/birleştirme hâlâ geri alınabiliyorsa alır. Dönüş: alındı mı. */
		function geriAl() {
			if (!son || son.belge !== D.belge) { son = null; return false; }
			for (const [id, m] of son.metinler) if (!D.belge.diyaloglar[id] || D.belge.diyaloglar[id].metin !== m) return false;
			const g = son.geri;
			son = null;
			g();
			return true;
		}
		const geriDugmesi = { yazi: t("Geri al"), fn: () => { if (!geriAl()) bildir(t("Diyalog sonradan değişti; bölme geri alınamadı."), true); } };

		function bol(satir) {
			const id = D.bolum, b = D.belge.diyaloglar[id];
			if (!b) return;
			if (b.disDosya && !klasorluMu()) return bildir(t("Bu diyalog tek bir oyun dosyasına bağlı. Bölmek için önce bağlantıyı kopar ya da Oyuna aktar'dan bütün diyalogları bir klasöre bağla."), true);
			const ad = yeniAd(), r = B.bol(b.metin, satir, ayar(), { ad: b.ad, yeniAd: ad });
			if (r.hata) return bildir(t(r.hata === "grup" ? "Seçeneklerin ya da koşulun ortasından bölünmez; ilkinden ya da içindeki bir cümleden böl." : "Buradan bölünemiyor."), true);
			const yeni = yeniId(), onceMetin = b.metin, onceKonum = Object.assign({}, b.konum), gecmis = panel.gecmisAl(b);
			const tasinan = new Set(r.tasinan), konum = {};
			for (const x of r.tasinan) if (onceKonum[x]) konum[x] = onceKonum[x];
			D.belge.diyaloglar[yeni] = { ad, metin: r.ikinci, konum: {}, disDosya: null };
			b.metin = r.ilk;
			b.konum = Object.fromEntries(Object.entries(onceKonum).filter(([x]) => !tasinan.has(x)));
			const eski = B.sade(b.ad), yeniSade = B.sade(ad);
			const otekiler = otekileriCevir([id, yeni], (h) => { const i = h.indexOf("/"); return i > 0 && B.sade(h.slice(0, i)) === eski && tasinan.has(h.slice(i + 1)) ? yeniSade + h.slice(i) : h; });
			// Kâğıtta: kutunun altına araya yazılacak boş satır ve yeni kutu
			const f = figur(id), ara = bosSatir(), g = document.createElement("figure");
			g.className = "dal-blok"; g.dataset.id = yeni; g.setAttribute("contenteditable", "false");
			f.after(ara, g);
			const alt = bosMu(g.nextElementSibling) ? null : bosSatir();
			if (alt) g.after(alt);
			dalBlokCiz(g);
			bitir(id, [id, ...otekiler.keys()]);
			sakla([id, yeni, ...otekiler.keys()], () => {
				b.metin = onceMetin; b.konum = onceKonum;
				for (const [x, m] of otekiler) D.belge.diyaloglar[x].metin = m;
				const g2 = figur(yeni);
				delete D.belge.diyaloglar[yeni];
				if (g2) g2.remove();
				for (const p of [ara, alt]) if (p && p.isConnected && bosMu(p)) p.remove();
				panel.gecmisKoy(b, gecmis);
				bitir(id, [id, ...otekiler.keys()]);
				bildir(t("Bölme geri alındı."));
			});
			if (b.disDosya) dosyayaBagla(yeni);
			// İmleç araya: hemen yazılabilsin
			kagit.focus({ preventScroll: true });
			const a = document.createRange(); a.setStart(ara, 0); a.collapse(true);
			getSelection().removeAllRanges(); getSelection().addRange(a);
			ara.scrollIntoView({ block: "center", behavior: "smooth" });
			bildir(t("Bölündü: devamı “{ad}” kutusunda. Araya yazabilir, kutuyu başka yere sürükleyebilirsin.", { ad }), false, geriDugmesi);
			return yeni;
		}

		/** b kutusunu a'nın içine alır; aradaki yazı kâğıtta kalır. */
		function birlestir(a, b) {
			const A = D.belge.diyaloglar[a], X = D.belge.diyaloglar[b];
			if (!A || !X || a === b) return;
			const onceA = A.metin, onceKonum = Object.assign({}, A.konum), gecmis = panel.gecmisAl(A);
			const r = B.birlestir(A.metin, A.ad, X.metin, X.ad, ayar());
			A.metin = r.metin;
			const adlar = new Set(C.basliklar(C.belgeOku(r.metin)));
			A.konum = Object.fromEntries(Object.entries(onceKonum).filter(([x]) => adlar.has(x)));
			const sadeA = B.sade(A.ad), sadeX = B.sade(X.ad);
			const otekiler = otekileriCevir([a, b], (h) => { const i = h.indexOf("/"); return i > 0 && B.sade(h.slice(0, i)) === sadeX ? sadeA + "/" + (r.harita[h.slice(i + 1)] || h.slice(i + 1)) : h; });
			const f = figur(b), sonra = f && f.nextSibling;
			delete D.belge.diyaloglar[b];
			// Kutunun iki yanı da boş satırsa biri fazlalıktır
			const fazla = f && bosMu(f.previousElementSibling) && bosMu(f.nextElementSibling) ? f.previousElementSibling : null;
			if (f) f.remove();
			if (fazla) fazla.remove();
			bitir(a, [a, ...otekiler.keys()]);
			sakla([a, ...otekiler.keys()], () => {
				A.metin = onceA; A.konum = onceKonum;
				for (const [x, m] of otekiler) D.belge.diyaloglar[x].metin = m;
				D.belge.diyaloglar[b] = X;
				if (f) kagit.insertBefore(f, sonra && sonra.parentNode === kagit ? sonra : null);
				if (fazla) f.before(fazla);
				panel.gecmisKoy(A, gecmis);
				bitir(a, [a, ...otekiler.keys()]);
				bildir(t("Birleştirme geri alındı."));
			});
			bildir(X.disDosya ? t("Birleştirildi. “{dosya}” dosyası artık kullanılmıyor; istersen oyundan sil.", { dosya: X.disDosya.split(/[\\/]/).pop() }) : t("Birleştirildi. Aradaki yazı kâğıtta kaldı."), false, geriDugmesi);
		}

		/** Diyalog adı değişti: ona gelen bağlantılar. */
		function adDegisti(eski, yeni) {
			const d = otekileriCevir([], (h) => { const i = h.indexOf("/"); return i > 0 && B.sade(h.slice(0, i)) === B.sade(eski) ? B.sade(yeni) + h.slice(i) : h; });
			for (const id of d.keys()) baglantiyaYaz(id);
			return d.size;
		}
		/** Açık diyalogdaki bir düğümün adı değişti: öteki diyaloglardan gelen bağlantılar. */
		function dugumAdiDegisti(eski, yeni) {
			const ad = B.sade(D.belge.diyaloglar[D.bolum].ad);
			const d = otekileriCevir([D.bolum], (h) => { const i = h.indexOf("/"); return i > 0 && B.sade(h.slice(0, i)) === ad && h.slice(i + 1) === eski ? ad + "/" + yeni : h; });
			for (const id of d.keys()) { baglantiyaYaz(id); dalBloklariniYenile(id); }
		}

		return { bol, birlestir, geriAl, adDegisti, dugumAdiDegisti };
	}
	window.BolIslemleri = { kur };
})();
