/*
 * Tarifle ara penceresi: "kızın anahtarı bulduğu yer" gibi aklında kalanı yazarsın, bütün belgelerde
 * (kâğıttaki paragraflar ve diyalog düğümleri) en çok benzeyen yerler sıralanır; tıklayınca oraya gider.
 * Puanlama ortak/tarif_ara.js'de; bu dosya yalnız parçaları toplar, listeyi çizer ve sonuca götürür.
 */
(function () {
	"use strict";
	const C = window.DiyalogCekirdek;
	const T = window.TarifAra;
	const t = (m, d) => window.Dil.t(m, d);

	/** Diyalog satırının okunan yazısı: etiketler, [if …], => hedefler, {{ }} çıkar. */
	const okunan = (m) => String(m || "").replace(/\[[^\]]*\]|\{\{[\s\S]*?\}\}|=><?\s*[^\s\[]+/g, " ").replace(/\s+/g, " ").trim();

	/** Bir belgenin aranacak parçaları. kagitKoku: kâğıdın (ya da ayrıştırılmış içeriğin) kökü. */
	function parcalariTopla(belgeAd, kagitKoku, diyaloglar, sira, ayar) {
		const parcalar = [];
		window.BulDegistir.paragraflar(kagitKoku).forEach((p, i) => {
			if (p.yazi.trim().length >= 3) parcalar.push({ yazi: p.yazi, tur: "kagit", belge: belgeAd, sira: i });
		});
		for (const id of sira) {
			const dy = diyaloglar[id];
			if (!dy) continue;
			let dugum = null;
			const bitir = () => { if (dugum && dugum.satirlar.length) parcalar.push({ yazi: dugum.satirlar.join("\n"), tur: "diyalog", belge: belgeAd, id, diyalogAd: dy.ad, dugum: dugum.ad, satir: dugum.satir }); };
			C.belgeOku(dy.metin || "", ayar).satirlar.forEach((s, i) => {
				if (s.tur === "baslik") { bitir(); dugum = { ad: s.ad, satir: i, satirlar: [] }; return; }
				if (!dugum) dugum = { ad: "", satir: i, satirlar: [] };
				if (s.tur === "konusma") dugum.satirlar.push(s.ad + ": " + okunan(s.metin));
				else if (s.tur === "anlatici" || s.tur === "secenek") dugum.satirlar.push((s.tur === "secenek" ? "– " : "") + okunan(s.metin));
			});
			bitir();
		}
		return parcalar;
	}

	function kur(b) {
		// b: { kagit, D, ayar, el, kagitSirasi, bolumAc, panelAc, panel, ac, masa, bildir }
		const el = b.el;
		const onbellek = new Map(); // belge adı → { degisme, parcalar }
		let sonuclar = [], sec = 0, zaman = 0, sayac = 0;

		const girdi = el("input", { type: "search", class: "tarif-girdi", placeholder: "Aklında kalanı yaz: kim, ne oldu, nerede…", "aria-label": "Tarifle ara", spellcheck: "false" });
		const hepsi = el("input", { type: "checkbox", checked: true });
		const durum = el("div", { class: "tarif-durum kucuk" });
		const liste = el("div", { class: "tarif-liste", role: "listbox" });
		const pencere = el("div", { id: "tarif-paneli", hidden: true, role: "dialog", "aria-label": "Tarifle ara" },
			el("div", { class: "tarif-ust" }, girdi,
				el("label", { class: "tarif-kapsam", title: "Kapalıyken yalnız açık belgede arar" }, hepsi, "Bütün belgeler"),
				el("button", { class: "mini", title: "Kapat (Esc)", onclick: () => kapat() }, "×")),
			durum, liste);
		document.body.append(pencere);

		async function belgeParcalari(ozet) {
			const o = onbellek.get(ozet.ad);
			if (o && o.degisme === ozet.degisme) return o.parcalar;
			const r = await b.masa.oku(ozet.ad).catch(() => null);
			if (!r || !r.veri) return [];
			const kok = new DOMParser().parseFromString(r.veri.icerik || "", "text/html").body;
			const diyaloglar = r.veri.diyaloglar || {};
			const sira = [...kok.querySelectorAll("figure.dal-blok")].map((f) => f.dataset.id).filter((id) => diyaloglar[id]);
			for (const id of Object.keys(diyaloglar)) if (!sira.includes(id)) sira.push(id);
			const ayar = Object.assign(C.ayarBirlestir(r.veri.diyalogAyari || null), { karakterler: [] });
			const parcalar = parcalariTopla(ozet.ad, kok, diyaloglar, sira, ayar);
			onbellek.set(ozet.ad, { degisme: ozet.degisme, parcalar });
			return parcalar;
		}

		async function ara() {
			const benim = ++sayac;
			const q = girdi.value.trim();
			if (!q) { sonuclar = []; durum.textContent = t("Hatırladığın kelimeleri yaz; ekleri, sırası ve yazım hataları önemli değil."); return ciz(); }
			if (!T.tarifKelimeleri(q).length) { sonuclar = []; durum.textContent = t("Biraz daha anlat: bir ad, bir eşya ya da ne olduğu."); return ciz(); }
			let parcalar = b.D.belge ? parcalariTopla(b.D.ad, b.kagit, b.D.belge.diyaloglar, b.kagitSirasi(), b.ayar()) : [];
			if (hepsi.checked) {
				const ozetler = (await b.masa.listele().catch(() => [])).filter((x) => x.ad !== b.D.ad);
				for (const o of ozetler) { parcalar = parcalar.concat(await belgeParcalari(o)); if (benim !== sayac) return; }
			}
			if (benim !== sayac) return;
			sonuclar = T.ara(q, parcalar, { ust: 40 });
			sec = 0;
			durum.textContent = sonuclar.length ? t("En çok benzeyenden aza doğru {n} yer", { n: sonuclar.length }) : t("Benzeyen bir yer bulunamadı. Başka kelimelerle anlatmayı dene.");
			ciz();
		}

		/** Yazının aynen geçtiği yerler (bütün belgelerde): [{ parca, isaretler }]. */
		async function yazida(q, ust = 30) {
			const sonuc = [], B = window.BulDegistir;
			const bak = (parcalar) => { for (const p of parcalar) { const y = B.eslesmeler(p.yazi, q, false); if (y.length && sonuc.length < ust) sonuc.push({ parca: p, isaretler: y.map((i) => [i, i + q.length]) }); } };
			if (b.D.belge) bak(parcalariTopla(b.D.ad, b.kagit, b.D.belge.diyaloglar, b.kagitSirasi(), b.ayar()));
			for (const o of (await b.masa.listele().catch(() => [])).filter((x) => x.ad !== b.D.ad)) { if (sonuc.length >= ust) break; bak(await belgeParcalari(o)); }
			return sonuc;
		}

		function vurgulu(yazi, isaretler) {
			const kap = el("span", { class: "tarif-yazi" });
			let i = 0;
			for (const [x, y] of isaretler) {
				if (x < i) continue;
				kap.append(yazi.slice(i, x), el("mark", null, yazi.slice(x, y)));
				i = y;
			}
			kap.append(yazi.slice(i));
			return kap;
		}

		function ciz() {
			liste.innerHTML = "";
			sonuclar.forEach((s, i) => {
				const p = s.parca;
				const o = T.ozetle(p.yazi.replace(/\n/g, " · "), s.isaretler);
				const yer = p.tur === "kagit" ? t("Yazı") : t("Diyalog: {ad}", { ad: p.diyalogAd }) + (p.dugum ? " › " + p.dugum : "");
				const satir = el("div", { class: "tarif-sonuc" + (i === sec ? " secili" : ""), role: "option", "aria-selected": String(i === sec) },
					el("div", { class: "tarif-yer" },
						el("span", { class: "tarif-puan", style: `--puan:${Math.round(s.puan * 100)}%`, title: t("Benzerlik: %{n}", { n: Math.round(s.puan * 100) }) }),
						p.belge !== b.D.ad ? el("b", { class: "tarif-belge" }, p.belge) : "",
						el("span", null, yer)),
					el("div", { class: "tarif-ozet" }, o.basta ? "…" : "", vurgulu(o.yazi, o.isaretler), o.sonda ? "…" : ""));
				satir.addEventListener("click", () => { sec = i; git(s); });
				satir.addEventListener("mousemove", () => { if (sec !== i) { sec = i; isaretle(); } });
				liste.append(satir);
			});
		}
		function isaretle() {
			[...liste.children].forEach((x, i) => { x.classList.toggle("secili", i === sec); x.setAttribute("aria-selected", String(i === sec)); });
			const x = liste.children[sec];
			if (x) x.scrollIntoView({ block: "nearest" });
		}

		/** Sonuca gider: gerekirse belgeyi açar; paragrafı seçer ya da diyalog düğümünü panelde açar. */
		async function git(s) {
			const p = s.parca;
			if (p.belge !== b.D.ad) { await b.ac(p.belge); await new Promise((r) => setTimeout(r, 50)); }
			if (p.tur === "kagit") {
				const pr = window.BulDegistir.paragraflar(b.kagit);
				const hedef = pr[p.sira] && pr[p.sira].yazi === p.yazi ? pr[p.sira] : pr.find((x) => x.yazi === p.yazi);
				if (!hedef) return b.bildir(t("Bu yer değişmiş; aramayı yenile."), true);
				const r = document.createRange();
				const ilk = hedef.parcalar[0].dugum, son = hedef.parcalar[hedef.parcalar.length - 1].dugum;
				if (s.isaretler.length) {
					const yer = (i, bitis) => { for (const x of hedef.parcalar) { const u = x.dugum.data.length; if (bitis ? i <= x.bas + u : i < x.bas + u) return [x.dugum, i - x.bas]; } return [son, son.data.length]; };
					const [n1, o1] = yer(s.isaretler[0][0], false), [n2, o2] = yer(s.isaretler[0][1], true);
					r.setStart(n1, o1); r.setEnd(n2, o2);
				} else { r.setStart(ilk, 0); r.setEnd(son, son.data.length); }
				const kutu = r.getBoundingClientRect(), masa = document.querySelector("#masa"), m = masa.getBoundingClientRect();
				masa.scrollTop += kutu.top - m.top - m.height / 3;
				b.kagit.focus();
				getSelection().removeAllRanges(); getSelection().addRange(r);
				const blok = (ilk.parentElement && ilk.parentElement.closest("p, h1, h2, h3, h4, h5, h6, li, blockquote, div")) || null;
				if (blok && blok !== b.kagit) { blok.classList.remove("tarif-parla"); void blok.offsetWidth; blok.classList.add("tarif-parla"); }
			} else {
				if (!b.D.belge || !b.D.belge.diyaloglar[p.id]) return b.bildir(t("Bu yer değişmiş; aramayı yenile."), true);
				b.panelAc(true);
				if (b.D.bolum !== p.id) b.bolumAc(p.id);
				if (p.dugum !== undefined) b.panel.sec(p.dugum);
				const f = b.kagit.querySelector(`figure.dal-blok[data-id="${CSS.escape(p.id)}"]`);
				if (f) f.scrollIntoView({ block: "center", behavior: "smooth" });
			}
		}

		function ac() {
			pencere.hidden = false;
			const m = document.querySelector("#masa").getBoundingClientRect();
			pencere.style.top = m.top + 8 + "px";
			pencere.style.left = Math.max(8, m.left + (m.width - Math.min(560, m.width - 16)) / 2) + "px";
			girdi.focus();
			girdi.select();
			ara();
		}
		function kapat() { pencere.hidden = true; }

		girdi.addEventListener("input", () => { clearTimeout(zaman); zaman = setTimeout(ara, 180); });
		hepsi.addEventListener("change", ara);
		girdi.addEventListener("keydown", (e) => {
			if (e.key === "Escape") { e.preventDefault(); kapat(); }
			else if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); if (sonuclar.length) { sec = (sec + (e.key === "ArrowDown" ? 1 : -1) + sonuclar.length) % sonuclar.length; isaretle(); } }
			else if (e.key === "Enter") { e.preventDefault(); if (sonuclar[sec]) git(sonuclar[sec]); }
		});
		pencere.addEventListener("keydown", (e) => { if (e.key === "Escape") { e.preventDefault(); kapat(); } });

		return { yazida, sonucaGit: git, vurgulu, ac, kapat, acikMi: () => !pencere.hidden, ara, sonuclar: () => sonuclar, git: (i) => git(sonuclar[i]) };
	}

	window.TarifPenceresi = { kur, parcalariTopla };
})();
