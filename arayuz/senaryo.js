/*
 * Kâğıtta senaryo yazımı: paragrafları sahne, eylem, karakter, parantez, diyalog, geçiş yapar.
 *   Enter  satır sonunda bir sonraki öğeye geçer (karakter → diyalog → karakter …).
 *          Boş öğede Enter: eylem olur; boş eylemde normal yazıya döner.
 *   (      boş diyalog satırında parantez açar.
 *   Tab    öğenin türünü sırayla değiştirir (Shift+Tab geri). Boş normal paragrafta senaryoyu başlatır.
 *   Karakter yazarken bilinen adlar tamamlanır; Enter ya da Tab ile kabul edilir.
 * Paragraflar <p class="sn-…"> olarak saklanır.
 */
(function () {
	"use strict";
	const S = window.SenaryoCeviri;
	const { TURLER, SONRAKI } = S;

	/** Paragrafın senaryo türü (yoksa null). */
	function turu(blok) {
		if (!blok || blok.nodeType !== 1 || blok.tagName !== "P") return null;
		for (const c of blok.classList) if (c.startsWith("sn-") && TURLER.includes(c.slice(3))) return c.slice(3);
		return null;
	}

	function kur({ kagit, kirlendi, durum, karakterler }) {
		const blokBul = (n) => {
			let b = n && (n.nodeType === 1 ? n : n.parentElement);
			while (b && b.parentElement !== kagit) b = b.parentElement;
			return b && b !== kagit ? b : null;
		};
		const secim = () => { const s = getSelection(); return s.rangeCount && kagit.contains(s.anchorNode) ? s : null; };
		const imlecBlogu = () => { const s = secim(); return s ? blokBul(s.focusNode) : null; };

		/** Seçimin kapsadığı üst düzey bloklar (dal blokları hariç). */
		function secimBloklari() {
			const s = secim();
			if (!s) return [];
			const r = s.getRangeAt(0);
			const bas = blokBul(r.startContainer), son = blokBul(r.endContainer);
			if (!bas) return [];
			const liste = [];
			for (let b = bas; b; b = b.nextElementSibling) {
				if (!b.matches("figure")) liste.push(b);
				if (b === son || !son) break;
			}
			return liste;
		}

		/** Bloğun türünü ayarlar; P değilse P'ye çevirir. tur null ise normal paragraf. */
		function turVer(blok, tur) {
			if (blok.tagName !== "P") {
				const p = document.createElement("p");
				p.append(...blok.childNodes);
				blok.replaceWith(p);
				blok = p;
			}
			for (const c of [...blok.classList]) if (c.startsWith("sn-")) blok.classList.remove(c);
			if (tur) blok.classList.add("sn-" + tur);
			if (!blok.classList.length) blok.removeAttribute("class");
			return blok;
		}

		const bosMu = (blok) => /^\(?\s*\)?$/.test(blok.textContent.replace(/​/g, "").trim());

		function imleciKoy(blok, sona) {
			const r = document.createRange();
			r.selectNodeContents(blok);
			r.collapse(!sona);
			const s = getSelection();
			s.removeAllRanges();
			s.addRange(r);
		}

		/** Parantez boşsa "()" yazıp imleci içine koyar. */
		function parantezHazirla(blok) {
			if (blok.textContent.trim()) return;
			imleciKoy(blok, true);
			document.execCommand("insertText", false, "()");
			getSelection().modify("move", "backward", "character");
		}

		/** Seçili paragrafları (ya da imlecin olduğunu) bu türe çevirir. tur null: normal yazı. */
		function ayarla(tur) {
			kagit.focus();
			const bloklar = secimBloklari();
			if (!bloklar.length) return;
			const s = getSelection();
			const tek = bloklar.length === 1 && s.isCollapsed;
			const ofset = tek ? imlecOfseti(bloklar[0]) : null;
			const yeni = bloklar.map((b) => turVer(b, tur));
			if (tek) {
				imleciOfseteKoy(yeni[0], ofset);
				if (tur === "parantez") parantezHazirla(yeni[0]);
			}
			kirlendi();
			durum();
		}

		/** İmlecin blok başından kaç karakter ötede olduğu. */
		function imlecOfseti(blok) {
			const s = getSelection();
			if (!s.rangeCount) return 0;
			const r = document.createRange();
			r.selectNodeContents(blok);
			try { r.setEnd(s.focusNode, s.focusOffset); } catch (_) { return 0; }
			return r.toString().length;
		}

		function imleciOfseteKoy(blok, ofset) {
			const w = document.createTreeWalker(blok, NodeFilter.SHOW_TEXT);
			let n, kalan = ofset;
			while ((n = w.nextNode())) {
				if (kalan <= n.textContent.length) {
					const r = document.createRange();
					r.setStart(n, kalan); r.collapse(true);
					const s = getSelection(); s.removeAllRanges(); s.addRange(r);
					return;
				}
				kalan -= n.textContent.length;
			}
			imleciKoy(blok, true);
		}

		/** İmleçten blok sonuna kadar olan yazı. */
		const kalanYazi = (blok) => {
			const s = getSelection();
			const r = document.createRange();
			r.selectNodeContents(blok);
			try { r.setStart(s.focusNode, s.focusOffset); } catch (_) { return ""; }
			return r.toString().replace(/\u200b/g, "").trim();
		};
		const sondaMi = (blok) => {
			const s = getSelection();
			const r = document.createRange();
			r.selectNodeContents(blok);
			try { r.setStart(s.focusNode, s.focusOffset); } catch (_) { return true; }
			return !r.toString().replace(/​/g, "").length;
		};

		/** Bilinen karakter adları: ayarlar + kâğıttaki karakter satırları. */
		function adlar() {
			const hepsi = [...(karakterler() || [])];
			for (const p of kagit.querySelectorAll("p.sn-karakter")) {
				const a = p.textContent.trim();
				if (a && !hepsi.some((x) => x.toLocaleLowerCase("tr") === a.toLocaleLowerCase("tr"))) hepsi.push(a);
			}
			return hepsi;
		}

		let tamamliyor = false;
		/** Karakter satırında yazılanı bilinen bir adla tamamlar: kalan kısım seçili eklenir. */
		function tamamla(blok) {
			const s = getSelection();
			if (!s.isCollapsed || !sondaMi(blok)) return;
			const yazilan = blok.textContent.replace(/​/g, "");
			if (!yazilan.trim()) return;
			const k = yazilan.toLocaleLowerCase("tr");
			const aday = adlar().find((a) => a.length > yazilan.length && a.toLocaleLowerCase("tr").startsWith(k) && a !== blok.textContent);
			if (!aday) return;
			const kalan = aday.slice(yazilan.length);
			tamamliyor = true;
			document.execCommand("insertText", false, kalan);
			tamamliyor = false;
			for (let i = 0; i < kalan.length; i++) s.modify("extend", "backward", "character");
		}

		/** Seçili tamamlama varsa kabul eder (imleci sona alır). */
		function tamamlamayiKabulEt(blok) {
			const s = getSelection();
			if (s.isCollapsed || turu(blok) !== "karakter" || !sondaMi2(blok)) return false;
			s.collapseToEnd();
			return true;
		}
		/** Seçimin sonu blok sonunda mı. */
		const sondaMi2 = (blok) => {
			const s = getSelection();
			const r = s.getRangeAt(0);
			const t = document.createRange();
			t.selectNodeContents(blok);
			try { t.setStart(r.endContainer, r.endOffset); } catch (_) { return false; }
			return !t.toString().length && blokBul(r.startContainer) === blok;
		};

		kagit.addEventListener("input", (e) => {
			if (tamamliyor || e.inputType !== "insertText") return;
			const blok = imlecBlogu();
			if (turu(blok) === "karakter") tamamla(blok);
		});

		kagit.addEventListener("keydown", (e) => {
			if (e.defaultPrevented || e.isComposing) return;
			const blok = imlecBlogu();
			if (!blok) return;
			const tur = turu(blok);

			if (e.key === "Enter" && !e.shiftKey && !e.ctrlKey && !e.altKey && !e.metaKey) {
				if (!tur) return;
				e.preventDefault();
				tamamlamayiKabulEt(blok);
				if (!getSelection().isCollapsed) document.execCommand("delete");
				if (bosMu(blok)) {
					// Boş öğede Enter: eylem olur; boş eylemde senaryodan çıkılır
					const yeni = turVer(blok, tur === "eylem" ? null : "eylem");
					if (tur === "parantez") yeni.textContent = "";
					if (!yeni.firstChild) yeni.append(document.createElement("br"));
					imleciKoy(yeni, true);
					kirlendi(); durum();
					return;
				}
				// Parantezde imleç kapanıştan hemen önceyse sondaymış gibi davran
				if (tur === "parantez" && kalanYazi(blok) === ")") imleciKoy(blok, true);
				const sonda = sondaMi(blok);
				document.execCommand("insertParagraph");
				const yeni = imlecBlogu();
				if (yeni && yeni !== blok) {
					turVer(yeni, sonda ? SONRAKI[tur] : tur);
					if (sonda) imleciKoy(yeni, true);
				}
				kirlendi(); durum();
				return;
			}

			// Boş diyalog satırında "(" parantez açar
			if (e.key === "(" && tur === "diyalog" && bosMu(blok) && !e.ctrlKey && !e.altKey) {
				e.preventDefault();
				parantezHazirla(turVer(blok, "parantez"));
				kirlendi(); durum();
				return;
			}

			if (e.key === "Tab" && !e.ctrlKey && !e.altKey && !e.metaKey) {
				if (!tur && !(blok.tagName === "P" && bosMu(blok) && !e.shiftKey)) return;
				e.preventDefault();
				if (tamamlamayiKabulEt(blok)) { kirlendi(); return; }
				const sira = tur ? (TURLER.indexOf(tur) + (e.shiftKey ? TURLER.length - 1 : 1)) % TURLER.length : TURLER.indexOf("eylem");
				const yeniTur = TURLER[sira];
				const ofset = imlecOfseti(blok);
				const yeni = turVer(blok, yeniTur);
				if (tur === "parantez" && /^\(\s*\)$/.test(yeni.textContent.trim())) { yeni.textContent = ""; yeni.append(document.createElement("br")); imleciKoy(yeni, true); }
				else imleciOfseteKoy(yeni, ofset);
				if (yeniTur === "parantez") parantezHazirla(yeni);
				kirlendi(); durum();
			}
		});

		return { turu, ayarla, imlecTuru: () => turu(imlecBlogu()), secimBloklari, blokBul };
	}

	window.Senaryo = { kur, turu };
})();
