/*
 * Bul ve değiştir: kâğıttaki yazıda ve belgedeki bütün diyalogların cümlelerinde birlikte arar.
 * Kâğıttaki eşleşmeler CSS vurgu API'siyle boyanır (yazıya dokunulmaz). Kâğıtta bir paragrafın yazısı
 * bütün olarak aranır: "A<b>da</b>" gibi biçimle bölünmüş bir kelime de bulunur.
 * Kâğıtta değiştirme insertText ile yapılır; "Tümü"nün kâğıttaki değişiklikleri tek Ctrl+Z ile geri gelir.
 * "Tümü"den sonra çubuktaki "Geri al" kâğıdı ve bütün diyalogları birden eski hâline döndürür.
 * Diyalogdaki değişiklik o diyaloğun panel geçmişine de girer (panelde açık olmasa da).
 * Diyalogda yalnız görünen yazı aranır: [#ifade], [if …], => hedef gibi kısımlar atlanır.
 */
(function () {
	"use strict";
	const C = window.DiyalogCekirdek;
	const t = (m, d) => window.Dil.t(m, d);

	/** Cümlede aranmayacak yerler: köşeli ayraçlı etiketler, {{ ifadeler }} ve => hedef (satırın neresinde olursa). */
	function yasakAraliklar(metin) {
		const a = [];
		const r = /\[[^\]]*\]|\{\{[\s\S]*?\}\}|=><?\s*[^\s\[]+/g;
		let m;
		while ((m = r.exec(metin))) a.push([m.index, m.index + m[0].length]);
		return a;
	}

	/**
	 * Harfe duyarsız karşılaştırma için: I, ı, İ, i aynı sayılır (senaryolarda Türkçe ve İngilizce adlar karışık).
	 * Uzunluk değişmez, böylece bulunan yer asıl metinde de aynı yerdir.
	 */
	function katla(m) {
		let y = "";
		for (const c of String(m)) {
			if (c === "I" || c === "İ" || c === "ı") { y += "i"; continue; }
			const k = c.toLowerCase();
			y += k.length === c.length ? k : c;
		}
		return y;
	}

	/** Diyalog satırına giden yeni yazıda satırın anlamını değiştirecek işaretler. */
	const YASAK_YENI = /=>|\[|\]|\{\{|\}\}/;

	function eslesmeler(metin, aranan, harf) {
		const sonuc = [];
		if (!aranan) return sonuc;
		const k = harf ? metin : katla(metin), h = harf ? aranan : katla(aranan);
		let i = 0;
		while ((i = k.indexOf(h, i)) !== -1) { sonuc.push(i); i += Math.max(1, h.length); }
		return sonuc;
	}

	const ARANAN_TURLER = ["konusma", "anlatici", "secenek"];

	/** Paragrafı bölen öğeler: bunların sınırında yazı birleştirilmez. */
	const BLOK = new Set(["P", "DIV", "H1", "H2", "H3", "H4", "H5", "H6", "UL", "OL", "LI", "BLOCKQUOTE", "FIGURE", "TABLE", "TR", "TD", "TH", "PRE", "HR", "SECTION", "ARTICLE", "BR", "IMG"]);

	/**
	 * Kâğıdın yazısını paragraflara ayırır: [{ yazi, parcalar: [{ dugum, bas }] }].
	 * Bir paragrafın içindeki kalın, eğik, renkli parçalar tek yazı olarak birleşir. Diyalog kutuları atlanır.
	 */
	function paragraflar(kok) {
		const sonuc = [];
		let p = null;
		const bitir = () => { if (p && p.parcalar.length) sonuc.push(p); p = null; };
		(function gez(d) {
			for (const c of d.childNodes) {
				if (c.nodeType === 3) {
					if (!c.data) continue;
					if (!p) p = { yazi: "", parcalar: [] };
					p.parcalar.push({ dugum: c, bas: p.yazi.length });
					p.yazi += c.data;
				} else if (c.nodeType === 1) {
					if (c.matches("figure.dal-blok")) { bitir(); continue; }
					const blok = BLOK.has(c.tagName);
					if (blok) bitir();
					gez(c);
					if (blok) bitir();
				}
			}
		})(kok);
		bitir();
		return sonuc;
	}

	/** Paragraftaki i. harfin yeri: { dugum, ofs }. son: aralığın sonu (önceki parçanın sonunda kalır). */
	function yerBul(p, i, son) {
		const P = p.parcalar;
		for (let k = 0; k < P.length; k++) {
			const bas = P[k].bas, bit = bas + P[k].dugum.data.length;
			if (son ? i > bas && i <= bit : i >= bas && i < bit) return { dugum: P[k].dugum, ofs: i - bas };
		}
		const s = P[P.length - 1];
		return { dugum: s.dugum, ofs: s.dugum.data.length };
	}

	function kur(b) {
		// b: { kagit, D, panel, ayar, bolumAc, panelAc, kirlendi, dalBloklariniYenile, baglantiyaYaz, el }
		const el = b.el;
		const vurgu = typeof Highlight !== "undefined" && CSS.highlights;
		let liste = [], simdiki = -1;

		const aranan = el("input", { type: "search", class: "bul-girdi", placeholder: "Bul", "aria-label": "Bul" });
		const yeni = el("input", { type: "text", class: "bul-girdi", placeholder: "Bununla değiştir", "aria-label": "Bununla değiştir" });
		const harf = el("input", { type: "checkbox" });
		const sayac = el("span", { class: "bul-sayac" });
		const geriDugmesi = el("button", { class: "mini geri-al-toplu", hidden: true, title: "Son “Tümü”nü kâğıtta ve diyaloglarda geri al", onclick: () => topluGeriAl() }, "Geri al");
		const cubuk = el("div", { id: "bul-cubugu", hidden: true, role: "search" },
			el("div", { class: "bul-satir" }, aranan,
				el("label", { class: "bul-harf", title: "Büyük/küçük harfe dikkat et" }, harf, "Aa"),
				sayac,
				el("button", { class: "mini", title: "Önceki (Shift+Enter)", onclick: () => git(-1) }, "↑"),
				el("button", { class: "mini", title: "Sonraki (Enter)", onclick: () => git(1) }, "↓"),
				el("button", { class: "mini", title: "Kapat (Esc)", onclick: () => kapat() }, "×")),
			el("div", { class: "bul-satir degistir-satiri" }, yeni,
				el("button", { class: "mini", onclick: () => birDegistir() }, "Değiştir"),
				el("button", { class: "mini", onclick: () => tumunuDegistir() }, "Tümü"),
				geriDugmesi));
		document.body.append(cubuk);

		// --- Arama ---------------------------------------------------------------------


		function ara() {
			const q = aranan.value, h = harf.checked;
			liste = [];
			if (q && b.D.belge) {
				for (const p of paragraflar(b.kagit))
					for (const i of eslesmeler(p.yazi, q, h)) liste.push({ yer: "kagit", bas: yerBul(p, i, false), son: yerBul(p, i + q.length, true) });
				for (const id of b.kagitSirasi()) {
					const dy = b.D.belge.diyaloglar[id];
					const belge = C.belgeOku(dy.metin || "", b.ayar());
					belge.satirlar.forEach((s, satir) => {
						if (!ARANAN_TURLER.includes(s.tur)) return;
						const yasak = yasakAraliklar(s.metin || "");
						for (const i of eslesmeler(s.metin || "", q, h)) {
							if (yasak.some(([x, y]) => i < y && i + q.length > x)) continue;
							liste.push({ yer: "diyalog", id, satir, bas: i, son: i + q.length, ad: dy.ad });
						}
					});
				}
			}
			if (simdiki >= liste.length) simdiki = liste.length - 1;
			if (simdiki < 0 && liste.length) simdiki = 0;
			boya();
		}

		function aralik(x) {
			const r = document.createRange();
			r.setStart(x.bas.dugum, x.bas.ofs); r.setEnd(x.son.dugum, x.son.ofs);
			return r;
		}

		function boya() {
			const kagittakiler = liste.filter((x) => x.yer === "kagit");
			if (vurgu) {
				CSS.highlights.set("bul", new Highlight(...kagittakiler.map(aralik)));
				const s = liste[simdiki];
				if (s && s.yer === "kagit") CSS.highlights.set("bul-simdiki", new Highlight(aralik(s)));
				else CSS.highlights.delete("bul-simdiki");
			}
			const diyalogda = liste.length - kagittakiler.length;
			sayac.textContent = !aranan.value ? "" : !liste.length ? t("Yok") : t("{n}/{toplam}", { n: simdiki + 1, toplam: liste.length }) + (diyalogda ? " · " + t("{n} diyalogda", { n: diyalogda }) : "");
			sayac.classList.toggle("yok", !!aranan.value && !liste.length);
		}

		function goster(x) {
			if (!x) return;
			if (x.yer === "kagit") {
				const r = aralik(x).getBoundingClientRect(), m = document.querySelector("#masa"), k = m.getBoundingClientRect();
				if (r.top < k.top + 40 || r.bottom > k.bottom - 40) m.scrollTop += r.top - k.top - k.height / 3;
			} else {
				if ($sag().hidden) b.panelAc(true);
				if (b.D.bolum !== x.id) b.bolumAc(x.id);
				b.panel.satiraGit(x.satir);
				const g = document.querySelector(`#panel .satir-duzen[data-i="${x.satir}"] input.metin`);
				if (g && g.setSelectionRange) {
					// Girdideki yazı satırın metni olmayabilir (ör. konuşmada "Ad: " yok): içinde bul
					const bas = g.value.indexOf((C.belgeOku(b.D.belge.diyaloglar[x.id].metin, b.ayar()).satirlar[x.satir].metin || "").slice(x.bas, x.son));
					if (bas >= 0) g.setSelectionRange(bas, bas + (x.son - x.bas));
				}
				aranan.focus();
			}
		}
		const $sag = () => document.querySelector("#sag");

		function git(yon) {
			ara();
			if (!liste.length) return;
			simdiki = (simdiki + yon + liste.length) % liste.length;
			boya();
			goster(liste[simdiki]);
		}

		// --- Değiştirme ----------------------------------------------------------------

		/** Bir diyalogdaki eşleşmeleri (sondan başa) değiştirir. Döner: { id, kaynak, once, sonra }. */
		function diyalogdaDegistir(id, hepsi) {
			const dy = b.D.belge.diyaloglar[id];
			const once = dy.metin || "";
			const yaz = (belge) => {
				const sirali = hepsi.slice().sort((a, c) => c.satir - a.satir || c.bas - a.bas);
				for (const x of sirali) {
					const s = belge.satirlar[x.satir];
					if (!s || !ARANAN_TURLER.includes(s.tur)) continue;
					C.satirGuncelle(s, { metin: s.metin.slice(0, x.bas) + yeni.value + s.metin.slice(x.son) });
				}
			};
			if (b.D.bolum === id && b.panel.belge) b.panel.satirlariDegistir(yaz);
			else {
				const belge = C.belgeOku(once, b.ayar());
				yaz(belge);
				diyalogaYaz(id, C.belgeYaz(belge));
				b.panel.gecmiseEkle(dy, once);
			}
			return { id, kaynak: dy, once, sonra: dy.metin || "" };
		}

		/** Panelde açık olmayan diyaloğun metnini değiştirir. */
		function diyalogaYaz(id, metin) {
			b.D.belge.diyaloglar[id].metin = metin;
			b.dalBloklariniYenile(id);
			b.baglantiyaYaz(id);
			b.kirlendi();
		}

		function kagittaDegistir(r) {
			const sec = getSelection();
			sec.removeAllRanges();
			sec.addRange(r);
			b.kagit.focus();
			if (yeni.value) document.execCommand("insertText", false, yeni.value);
			else document.execCommand("delete");
		}

		// --- "Tümü"nü geri alma ---------------------------------------------------------
		// toplu: { adim: kâğıtta yapılan değişiklik sayısı, iz: kâğıdın değişiklik sonrası yazısı,
		//          diyaloglar: [{ id, kaynak, once, sonra }], durum: "yapildi" | "geri" }
		let toplu = null, kendimiz = false;
		const kagitIzi = () => paragraflar(b.kagit).map((p) => p.yazi).join("\n");

		function kagidiGeriAl(yon) {
			if (!toplu || !toplu.adim) return true;
			if (kagitIzi() !== toplu.iz) return false;
			kendimiz = true;
			try {
				b.kagit.focus();
				for (let k = 0; k < toplu.adim; k++) document.execCommand(yon < 0 ? "undo" : "redo");
			} finally { kendimiz = false; }
			toplu.iz = kagitIzi();
			return true;
		}

		/** Ctrl+Z / Ctrl+Y kâğıtta "Tümü"nün hemen arkasından gelirse kâğıttaki bütün değişiklikler birden. */
		b.kagit.addEventListener("beforeinput", (e) => {
			if (kendimiz || !toplu || !toplu.adim) return;
			const geri = e.inputType === "historyUndo", ileri = e.inputType === "historyRedo";
			if (!(geri && toplu.durum === "yapildi") && !(ileri && toplu.durum === "geri")) return;
			if (kagitIzi() !== toplu.iz) { toplu = null; geriDugmesi.hidden = true; return; }
			e.preventDefault();
			kagidiGeriAl(geri ? -1 : 1);
			toplu.durum = geri ? "geri" : "yapildi";
			geriDugmesi.hidden = toplu.durum !== "yapildi";
		});

		/** "Geri al" düğmesi: kâğıdı ve diyalogları "Tümü"den önceki hâline döndürür. */
		function topluGeriAl() {
			if (!toplu || toplu.durum !== "yapildi") return;
			let olmayan = 0;
			if (!kagidiGeriAl(-1)) olmayan += toplu.adim;
			for (const d of toplu.diyaloglar) {
				const dy = b.D.belge && b.D.belge.diyaloglar[d.id];
				if (!dy || dy !== d.kaynak || (dy.metin || "") !== d.sonra) { olmayan++; continue; }
				if (b.D.bolum === d.id && b.panel.belge) b.panel.metniDegistir(d.once);
				else { diyalogaYaz(d.id, d.once); b.panel.gecmiseEkle(dy, d.sonra); }
			}
			toplu = null;
			geriDugmesi.hidden = true;
			simdiki = -1;
			ara();
			b.bildir(olmayan ? t("Geri alındı; sonradan değişen yerler olduğu gibi bırakıldı.") : t("Geri alındı."), !!olmayan);
		}

		const diyalogaUymaz = () => YASAK_YENI.test(yeni.value);
		const uyar = () => b.bildir(t("Diyalog cümlelerinde yeni yazı “=>”, “[”, “]”, “{{” ya da “}}” içeremez: bunlar oyun için atlama, etiket ve değişken demek. Bu yerler değiştirilmedi."), true);

		function birDegistir() {
			ara();
			const x = liste[simdiki];
			if (!x) return;
			if (x.yer !== "kagit" && diyalogaUymaz()) return uyar();
			toplu = null; geriDugmesi.hidden = true;
			if (x.yer === "kagit") kagittaDegistir(aralik(x));
			else diyalogdaDegistir(x.id, [x]);
			// Yeni yazının içinde aranan yazı geçiyorsa onları atla: sıradaki eşleşme değiştirilenden sonraki
			const icinde = eslesmeler(yeni.value, aranan.value, harf.checked).length;
			const yer = simdiki;
			ara();
			if (liste.length) { simdiki = (yer + icinde) % liste.length; boya(); goster(liste[simdiki]); }
			aranan.focus();
		}

		function tumunuDegistir() {
			ara();
			if (!liste.length) return;
			const atlanan = diyalogaUymaz() ? liste.filter((x) => x.yer === "diyalog").length : 0;
			const toplam = liste.length - atlanan;
			// Kâğıt: aralıklar canlıdır, her değişiklikte kendiliğinden kayar; yine de sondan başa gidilir
			const araliklar = liste.filter((x) => x.yer === "kagit").map(aralik).reverse();
			for (const r of araliklar) kagittaDegistir(r);
			const gruplar = new Map();
			for (const x of liste) if (x.yer === "diyalog") { if (!gruplar.has(x.id)) gruplar.set(x.id, []); gruplar.get(x.id).push(x); }
			const diyaloglar = [];
			if (!atlanan) for (const [id, hepsi] of gruplar) diyaloglar.push(diyalogdaDegistir(id, hepsi));
			toplu = { adim: araliklar.length, iz: kagitIzi(), diyaloglar, durum: "yapildi" };
			geriDugmesi.hidden = !toplam;
			simdiki = -1;
			ara();
			if (atlanan) uyar();
			else b.bildir(t("{n} yer değiştirildi.", { n: toplam }));
			aranan.focus();
		}

		// --- Açma / kapama -------------------------------------------------------------

		function ac(degistirle) {
			cubuk.hidden = false;
			const m = document.querySelector("#masa").getBoundingClientRect();
			cubuk.style.top = m.top + 8 + "px";
			cubuk.style.right = innerWidth - m.right + 20 + "px";
			cubuk.classList.toggle("degistir", !!degistirle);
			const sec = getSelection();
			const secili = sec && sec.rangeCount && b.kagit.contains(sec.anchorNode) ? sec.toString() : "";
			if (secili && !secili.includes("\n") && secili.length < 200) aranan.value = secili;
			simdiki = -1;
			ara();
			(degistirle && aranan.value ? yeni : aranan).focus();
			aranan.select();
		}

		function kapat() {
			cubuk.hidden = true;
			if (vurgu) { CSS.highlights.delete("bul"); CSS.highlights.delete("bul-simdiki"); }
			const x = liste[simdiki];
			liste = [];
			if (x && x.yer === "kagit") {
				const sec = getSelection();
				sec.removeAllRanges(); sec.addRange(aralik(x)); b.kagit.focus();
			}
		}

		aranan.addEventListener("input", () => { simdiki = -1; ara(); if (liste.length) goster(liste[simdiki]); });
		harf.addEventListener("change", () => { simdiki = -1; ara(); });
		const tuslar = (e) => {
			if (e.key === "Escape") { e.preventDefault(); kapat(); }
			else if (e.key === "Enter" && e.target === aranan) { e.preventDefault(); git(e.shiftKey ? -1 : 1); }
			else if (e.key === "Enter" && e.target === yeni) { e.preventDefault(); e.ctrlKey ? tumunuDegistir() : birDegistir(); }
		};
		aranan.addEventListener("keydown", tuslar);
		yeni.addEventListener("keydown", tuslar);
		// Belge değişince (yazarken, başka belge açılınca) vurguları tazele
		let zaman = 0;
		const tazele = () => { if (cubuk.hidden) return; clearTimeout(zaman); zaman = setTimeout(ara, 200); };
		new MutationObserver(tazele).observe(b.kagit, { childList: true, subtree: true, characterData: true });

		return { ac, kapat, acikMi: () => !cubuk.hidden, ara: tazele, liste: () => liste, geriAl: topluGeriAl };
	}

	window.BulDegistir = { kur, eslesmeler, yasakAraliklar, katla, paragraflar };
})();
