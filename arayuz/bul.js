/*
 * Bul ve değiştir: kâğıttaki yazıda ve belgedeki bütün diyalogların cümlelerinde birlikte arar.
 * Kâğıttaki eşleşmeler CSS vurgu API'siyle boyanır (yazıya dokunulmaz). Kâğıtta değiştirme
 * insertText ile yapılır, Ctrl+Z ile geri alınır. Açık diyalogda değiştirme panelin geri al'ına girer.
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

	function kur(b) {
		// b: { kagit, D, panel, ayar, bolumAc, panelAc, kirlendi, dalBloklariniYenile, baglantiyaYaz, el }
		const el = b.el;
		const vurgu = typeof Highlight !== "undefined" && CSS.highlights;
		let liste = [], simdiki = -1;

		const aranan = el("input", { type: "search", class: "bul-girdi", placeholder: "Bul", "aria-label": "Bul" });
		const yeni = el("input", { type: "text", class: "bul-girdi", placeholder: "Bununla değiştir", "aria-label": "Bununla değiştir" });
		const harf = el("input", { type: "checkbox" });
		const sayac = el("span", { class: "bul-sayac" });
		const cubuk = el("div", { id: "bul-cubugu", hidden: true, role: "search" },
			el("div", { class: "bul-satir" }, aranan,
				el("label", { class: "bul-harf", title: "Büyük/küçük harfe dikkat et" }, harf, "Aa"),
				sayac,
				el("button", { class: "mini", title: "Önceki (Shift+Enter)", onclick: () => git(-1) }, "↑"),
				el("button", { class: "mini", title: "Sonraki (Enter)", onclick: () => git(1) }, "↓"),
				el("button", { class: "mini", title: "Kapat (Esc)", onclick: () => kapat() }, "×")),
			el("div", { class: "bul-satir degistir-satiri" }, yeni,
				el("button", { class: "mini", onclick: () => birDegistir() }, "Değiştir"),
				el("button", { class: "mini", onclick: () => tumunuDegistir() }, "Tümü")));
		document.body.append(cubuk);

		// --- Arama ---------------------------------------------------------------------

		function kagitMetinleri() {
			const w = document.createTreeWalker(b.kagit, NodeFilter.SHOW_TEXT, {
				acceptNode: (n) => (n.parentElement && n.parentElement.closest("figure.dal-blok") ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT),
			});
			const d = [];
			let n;
			while ((n = w.nextNode())) d.push(n);
			return d;
		}

		function ara() {
			const q = aranan.value, h = harf.checked;
			liste = [];
			if (q && b.D.belge) {
				for (const dugum of kagitMetinleri())
					for (const i of eslesmeler(dugum.textContent, q, h)) liste.push({ yer: "kagit", dugum, bas: i, son: i + q.length });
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
			r.setStart(x.dugum, x.bas); r.setEnd(x.dugum, x.son);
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

		/** Bir diyalogdaki eşleşmeleri (sondan başa) değiştirir. */
		function diyalogdaDegistir(id, hepsi) {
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
				const dy = b.D.belge.diyaloglar[id];
				const belge = C.belgeOku(dy.metin || "", b.ayar());
				yaz(belge);
				dy.metin = C.belgeYaz(belge);
				b.dalBloklariniYenile(id);
				b.baglantiyaYaz(id);
				b.kirlendi();
			}
		}

		function kagittaDegistir(x) {
			const sec = getSelection();
			sec.removeAllRanges();
			sec.addRange(aralik(x));
			b.kagit.focus();
			if (yeni.value) document.execCommand("insertText", false, yeni.value);
			else document.execCommand("delete");
		}

		const diyalogaUymaz = () => YASAK_YENI.test(yeni.value);
		const uyar = () => b.bildir(t("Diyalog cümlelerinde yeni yazı “=>”, “[”, “]”, “{{” ya da “}}” içeremez: bunlar oyun için atlama, etiket ve değişken demek. Bu yerler değiştirilmedi."), true);

		function birDegistir() {
			ara();
			const x = liste[simdiki];
			if (!x) return;
			if (x.yer !== "kagit" && diyalogaUymaz()) return uyar();
			if (x.yer === "kagit") kagittaDegistir(x);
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
			// Kâğıt: sondan başa, böylece önceki eşleşmelerin yeri kaymaz
			const kagittakiler = liste.filter((x) => x.yer === "kagit").reverse();
			for (const x of kagittakiler) kagittaDegistir(x);
			const gruplar = new Map();
			for (const x of liste) if (x.yer === "diyalog") { if (!gruplar.has(x.id)) gruplar.set(x.id, []); gruplar.get(x.id).push(x); }
			if (!atlanan) for (const [id, hepsi] of gruplar) diyalogdaDegistir(id, hepsi);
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

		return { ac, kapat, acikMi: () => !cubuk.hidden, ara: tazele, liste: () => liste };
	}

	window.BulDegistir = { kur, eslesmeler, yasakAraliklar, katla };
})();
