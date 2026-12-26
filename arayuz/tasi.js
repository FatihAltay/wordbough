/*
 * Kâğıttaki diyalog kutusunu sürükleyerek taşıma.
 *   Kutu tutulup sürüklenir; bırakılacağı yer çizgiyle gösterilir. Kâğıdın kenarına gelince sayfa kayar.
 *   Esc vazgeçer. Taşımadan hemen sonra Ctrl+Z kutuyu eski yerine koyar.
 */
(function () {
	"use strict";
	const ESIK = 6; // bu kadar piksel oynamadan sürükleme sayılmaz (tıklama paneli açar)
	const KENAR = 60; // kâğıdın görünen alanının üst ve alt kenarında kendiliğinden kaydırma payı

	/** İçindekiler'deki öğenin düzeyi (küçük olan ötekileri kapsar); listede olmayan öğe için 0. */
	function duzey(e) {
		if (/^H[1-3]$/.test(e.tagName)) return e.textContent.trim() ? +e.tagName[1] : 0;
		if (e.matches("figure.dal-blok")) return 6;
		return { sahne: 4, cutscene: 5 }[window.Senaryo.turu(e)] || 0;
	}

	/** Öğeyle birlikte taşınanlar: başlık ve sahnede altındaki her şey, cutscene'de kendi satırları, diyalogda yalnız kutu. */
	function sahneBloklari(oge) {
		const d = duzey(oge), a = [oge];
		if (d === 6) return a;
		for (let e = oge.nextElementSibling; e; e = e.nextElementSibling) {
			const x = duzey(e);
			if (x && x <= d) break;
			if (d === 5 && !window.Senaryo.turu(e)) break;
			a.push(e);
		}
		return a;
	}

	function kur({ kagit, masa, tasindi }) {
		let s = null; // süren sürükleme
		let son = null; // son taşıma (geri almak için)
		const cizgi = document.createElement("div");
		cizgi.id = "tasima-cizgisi";
		cizgi.hidden = true;
		document.body.append(cizgi);

		const bosSatir = () => { const p = document.createElement("p"); p.append(document.createElement("br")); return p; };

		/** Fareye en yakın aralık: kutu bu öğenin önüne gelir (null: en sona). */
		function hedefBul(y) {
			let iyi = null;
			const dene = (onune, yer) => { const u = Math.abs(yer - y); if (!iyi || u < iyi.u) iyi = { onune, yer, u }; };
			let alt = null;
			for (const e of kagit.children) {
				if (e === s.fig) continue;
				const r = e.getBoundingClientRect();
				dene(e, alt === null ? r.top - 4 : (alt + r.top) / 2);
				alt = r.bottom;
			}
			if (alt !== null) dene(null, alt + 4);
			return iyi;
		}

		function goster() {
			s.hedef = hedefBul(s.y);
			if (!s.hedef) return;
			const k = kagit.getBoundingClientRect(), st = getComputedStyle(kagit), m = masa.getBoundingClientRect();
			cizgi.style.left = k.left + parseFloat(st.paddingLeft) + "px";
			cizgi.style.width = k.width - parseFloat(st.paddingLeft) - parseFloat(st.paddingRight) + "px";
			cizgi.style.top = s.hedef.yer - 1 + "px";
			cizgi.hidden = s.hedef.yer < m.top || s.hedef.yer > m.bottom;
		}

		function kaydir() {
			if (!s || !s.basladi) return;
			const m = masa.getBoundingClientRect();
			const hiz = s.y < m.top + KENAR ? s.y - m.top - KENAR : s.y > m.bottom - KENAR ? s.y - m.bottom + KENAR : 0;
			if (hiz) { masa.scrollTop += Math.max(-24, Math.min(24, hiz / 3)); goster(); }
			s.kare = requestAnimationFrame(kaydir);
		}

		function bitir(birak) {
			if (!s) return;
			const { fig, hedef, basladi, kare } = s;
			s = null;
			cancelAnimationFrame(kare);
			cizgi.hidden = true;
			fig.classList.remove("tasiniyor");
			document.body.classList.remove("kutu-tasiniyor");
			if (!basladi) return;
			// Sürüklemenin ardından gelen tıklama paneli açmasın
			const yut = (e) => { e.stopPropagation(); e.preventDefault(); };
			addEventListener("click", yut, { capture: true, once: true });
			setTimeout(() => removeEventListener("click", yut, { capture: true }), 0);
			if (birak && hedef && fig.isConnected && (!hedef.onune || hedef.onune.isConnected)) tasi(fig, hedef.onune);
		}

		function tasi(fig, onune) {
			if (onune === fig || onune === fig.nextElementSibling) return; // yeri değişmedi
			son = { ogeler: [fig], eski: fig.nextElementSibling, eklenen: [] };
			kagit.insertBefore(fig, onune);
			// Kutunun altında ve üstünde yazacak yer kalsın
			const ekle = (konum) => { const p = bosSatir(); fig[konum](p); son.eklenen.push(p); };
			if (!fig.nextElementSibling || fig.nextElementSibling.matches("figure")) ekle("after");
			if (!fig.previousElementSibling) ekle("before");
			fig.scrollIntoView({ block: "nearest" });
			tasindi();
		}

		/** İçindekiler'den: sahneyi (altındakilerle) başka bir öğenin önüne ya da en sona taşır. */
		function sahneTasi(oge, onune) {
			const ogeler = sahneBloklari(oge), sonraki = ogeler[ogeler.length - 1].nextElementSibling;
			if (ogeler.includes(onune) || onune === sonraki) return false;
			son = { ogeler, eski: sonraki, eklenen: [] };
			for (const e of ogeler) kagit.insertBefore(e, onune);
			if (!kagit.lastElementChild || kagit.lastElementChild.matches("figure")) { const p = bosSatir(); kagit.append(p); son.eklenen.push(p); }
			ogeler[0].scrollIntoView({ block: "center" });
			tasindi();
			return true;
		}

		/** İçindekiler listesini sürüklenir yapar. Listedeki her bağın _oge'si kâğıttaki öğedir. */
		function anahatKur(liste) {
			let a = null;
			const temizle = () => liste.querySelectorAll(".birak-once, .birak-sonra").forEach((x) => x.classList.remove("birak-once", "birak-sonra"));
			const bitir = (birak) => {
				if (!a) return;
				const { bag, basladi, hedef } = a;
				a = null;
				temizle();
				liste.querySelectorAll(".tasinan").forEach((x) => x.classList.remove("tasinan"));
				document.body.classList.remove("kutu-tasiniyor");
				if (!basladi) return;
				const yut = (e) => { e.stopPropagation(); e.preventDefault(); };
				addEventListener("click", yut, { capture: true, once: true });
				setTimeout(() => removeEventListener("click", yut, { capture: true }), 0);
				if (birak && hedef) sahneTasi(bag._oge, hedef.onune);
			};
			liste.addEventListener("pointerdown", (e) => { const bag = e.button === 0 && e.target.closest("a"); if (bag && bag._oge) { e.preventDefault(); a = { bag, y0: e.clientY }; } });
			addEventListener("pointermove", (e) => {
				if (!a) return;
				if (!(e.buttons & 1)) return bitir(false);
				const baglar = [...liste.querySelectorAll("a")];
				if (!a.basladi) {
					if (Math.abs(e.clientY - a.y0) < ESIK) return;
					a.basladi = true;
					document.body.classList.add("kutu-tasiniyor");
					const giden = sahneBloklari(a.bag._oge);
					for (const b of baglar) if (giden.includes(b._oge)) b.classList.add("tasinan");
				}
				const kap = liste.parentElement.getBoundingClientRect();
				if (e.clientY < kap.top + 24) liste.parentElement.scrollTop -= 8; else if (e.clientY > kap.bottom - 24) liste.parentElement.scrollTop += 8;
				temizle();
				const sonraki = baglar.find((b) => { const r = b.getBoundingClientRect(); return e.clientY < r.top + r.height / 2; });
				a.hedef = { onune: sonraki ? sonraki._oge : null };
				if (sonraki) sonraki.classList.add("birak-once"); else baglar[baglar.length - 1].classList.add("birak-sonra");
			});
			addEventListener("pointerup", () => bitir(true));
			addEventListener("pointercancel", () => bitir(false));
			document.addEventListener("keydown", (e) => { if (a && a.basladi && e.key === "Escape") { e.preventDefault(); e.stopPropagation(); bitir(false); } }, true);
		}

		kagit.addEventListener("pointerdown", (e) => {
			const fig = e.button === 0 && e.target.closest("figure.dal-blok");
			if (fig && fig.parentElement === kagit) s = { fig, x0: e.clientX, y0: e.clientY, y: e.clientY, basladi: false };
		});
		addEventListener("pointermove", (e) => {
			if (!s) return;
			if (!(e.buttons & 1)) return bitir(false);
			s.y = e.clientY;
			if (!s.basladi) {
				if (Math.hypot(e.clientX - s.x0, e.clientY - s.y0) < ESIK) return;
				s.basladi = true;
				s.fig.classList.add("tasiniyor");
				document.body.classList.add("kutu-tasiniyor");
				s.kare = requestAnimationFrame(kaydir);
			}
			goster();
		});
		addEventListener("pointerup", () => bitir(true));
		addEventListener("pointercancel", () => bitir(false));
		addEventListener("blur", () => bitir(false));
		document.addEventListener("selectstart", (e) => { if (s) e.preventDefault(); });
		kagit.addEventListener("dragstart", (e) => { if (s) e.preventDefault(); }); // kutu seçiliyken tarayıcının kendi sürüklemesi başlamasın

		kagit.addEventListener("input", () => { son = null; }); // sonradan yazıldıysa Ctrl+Z yazıyı geri alır
		document.addEventListener("keydown", (e) => {
			if (s && s.basladi && e.key === "Escape") { e.preventDefault(); e.stopPropagation(); bitir(false); return; }
			if (!son || !(e.ctrlKey || e.metaKey) || e.shiftKey || e.altKey || e.key.toLowerCase() !== "z") return;
			if (document.activeElement !== kagit && document.activeElement !== document.body) return;
			const { ogeler, eski, eklenen } = son;
			son = null;
			if (ogeler.some((x) => x.parentNode !== kagit) || (eski && eski.parentNode !== kagit)) return;
			e.preventDefault(); e.stopPropagation();
			for (const x of ogeler) kagit.insertBefore(x, eski);
			for (const p of eklenen) if (!p.textContent.trim()) p.remove();
			ogeler[0].scrollIntoView({ block: "nearest" });
			tasindi();
		}, true);
		return { sahneTasi, anahatKur };
	}

	window.KutuTasima = { kur, sahneBloklari };
})();
