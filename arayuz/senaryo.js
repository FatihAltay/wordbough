/*
 * Kâğıtta senaryo yazımı: paragrafları sahne, eylem, karakter, parantez, diyalog, geçiş yapar.
 *   Enter  satır sonunda bir sonraki öğeye geçer (karakter → diyalog → karakter …).
 *          Boş öğede Enter: eylem olur; boş eylemde normal yazıya döner.
 *   (      boş diyalog satırında parantez açar.
 *   Tab    öğenin türünü sırayla değiştirir (Shift+Tab geri). Boş normal paragrafta senaryoyu başlatır.
 * Cutscene: "cutscene" satırıyla başlar, arkasındaki kesintisiz senaryo satırları ona aittir.
 *   İçinde ayrıca kamera, hareket, efekt, ses, bekle satırları vardır ve Tab bunları da dolaşır.
 *   Karakter yazarken bilinen adlar tamamlanır; Enter ya da Tab ile kabul edilir.
 * Paragraflar <p class="sn-…"> olarak saklanır.
 */
(function () {
	"use strict";
	const S = window.SenaryoCeviri;
	const { TURLER, SONRAKI, HEPSI, CUTSCENE, CUTSCENE_SIRASI } = S;

	/** Paragrafın senaryo türü (yoksa null). */
	function turu(blok) {
		if (!blok || blok.nodeType !== 1 || blok.tagName !== "P") return null;
		for (const c of blok.classList) if (c.startsWith("sn-") && HEPSI.includes(c.slice(3))) return c.slice(3);
		return null;
	}

	/** Satırın ait olduğu cutscene'in ad satırı (yoksa null). */
	function cutsceneBasi(blok) {
		for (let b = blok; b && turu(b); b = b.previousElementSibling) if (turu(b) === "cutscene") return b;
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
				// Serbest not: boş satırda Enter nottan çıkar; adın altında not varsa Enter ona iner
				if (tur === "not" && bosMu(blok)) { const y = turVer(blok, null); if (!y.firstChild) y.append(document.createElement("br")); imleciKoy(y, true); kirlendi(); durum(); return; }
				if (tur === "cutscene" && turu(blok.nextElementSibling) === "not" && (sondaMi(blok) || bosMu(blok))) { imleciKoy(blok.nextElementSibling, true); durum(); return; }
				tamamlamayiKabulEt(blok);
				if (tur === "cutscene" && bosMu(blok)) { // adsız cutscene: ad satırı kalır, ilk satıra geçilir
					const p = document.createElement("p");
					p.className = "sn-" + SONRAKI.cutscene;
					p.append(document.createElement("br"));
					blok.after(p);
					imleciKoy(p, true);
					kirlendi(); durum();
					return;
				}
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
					turVer(yeni, sonda ? SONRAKI[tur] : tur === "cutscene" ? "eylem" : tur);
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
				if (tur === "cutscene" || tur === "not") return;
				const dizi = CUTSCENE.includes(tur) || cutsceneBasi(blok) ? CUTSCENE_SIRASI : TURLER;
				const yeniTur = tur ? dizi[(dizi.indexOf(tur) + (e.shiftKey ? dizi.length - 1 : 1)) % dizi.length] : "eylem";
				const ofset = imlecOfseti(blok);
				const yeni = turVer(blok, yeniTur);
				if (tur === "parantez" && /^\(\s*\)$/.test(yeni.textContent.trim())) { yeni.textContent = ""; yeni.append(document.createElement("br")); imleciKoy(yeni, true); }
				else imleciOfseteKoy(yeni, ofset);
				if (yeniTur === "parantez") parantezHazirla(yeni);
				kirlendi(); durum();
			}
		});

		/** İmlecin olduğu yere yeni bir cutscene açar; imleç adına gelir. satirlar: şablonun satırları, ad: şablonun adı. */
		function cutsceneEkle(satirlar, ad) {
			const blok = imlecBlogu();
			const yeni = document.createElement("p");
			yeni.append(document.createElement("br"));
			if (!blok) kagit.append(yeni);
			else if (blok.tagName === "P" && bosMu(blok)) blok.replaceWith(yeni);
			else blok.after(yeni);
			// Arkasındaki senaryo satırları yanlışlıkla bu cutscene'e katılmasın; en sonda da yazacak yer kalsın
			if (!yeni.nextElementSibling || turu(yeni.nextElementSibling)) {
				const bos = document.createElement("p");
				bos.append(document.createElement("br"));
				yeni.after(bos);
			}
			kagit.focus();
			imleciKoy(yeni, true);
			// execCommand: Ctrl+Z bütün cutscene'i birden geri alsın
			const kac = (m) => m.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]));
			const isaret = "data-yeni-cutscene";
			document.execCommand("insertHTML", false, [{ tur: "cutscene", metin: ad || "" }, ...(satirlar || [])]
				.map((o, i) => `<p class="sn-${o.tur}"${i ? "" : " " + isaret + "='1'"}>${kac(o.metin) || "<br>"}</p>`).join(""));
			const bas = kagit.querySelector("[" + isaret + "]");
			if (bas) {
				bas.removeAttribute(isaret);
				const r = document.createRange();
				r.selectNodeContents(bas); // şablonun adı seçili gelsin, yazınca değişsin
				const s = getSelection();
				s.removeAllRanges(); s.addRange(r);
				if (!ad) s.collapseToStart();
				bas.scrollIntoView({ block: "nearest" });
			}
			kirlendi(); durum();
		}

		/**
		 * Serbest cutscene notu: ad satırı ve altında türsüz yazı. Seçili paragraflar varsa onlar nota döner;
		 * imleç hemen yazılacak yere gelir.
		 */
		function notEkle(ad) {
			const s = getSelection();
			const secili = secim() && !s.isCollapsed ? secimBloklari().filter((b) => b.textContent.trim()) : [];
			if (!secili.length) {
				cutsceneEkle([{ tur: "not", metin: "" }], ad);
				const bas = imlecBlogu();
				if (bas && turu(bas.nextElementSibling) === "not") imleciKoy(bas.nextElementSibling, true);
				durum();
				return;
			}
			bloklariYaz(secili, [{ tur: "cutscene", metin: ad }, ...secili.map((b) => ({ tur: "not", metin: b.textContent.replace(/[\u200b\s]+/g, " ").trim() }))]);
		}

		/** İmlecin içinde olduğu kesintisiz not satırları. */
		function notBloklari() {
			let b = imlecBlogu();
			if (turu(b) !== "not") return [];
			while (turu(b.previousElementSibling) === "not") b = b.previousElementSibling;
			const l = [];
			for (; b && turu(b) === "not"; b = b.nextElementSibling) l.push(b);
			return l;
		}

		/** Art arda blokların yerine verilen senaryo satırlarını yazar; tek Ctrl+Z ile geri gelir. */
		function bloklariYaz(bloklar, satirlar) {
			if (!bloklar.length || !satirlar.length) return;
			kagit.focus();
			const son = bloklar[bloklar.length - 1];
			const r = document.createRange();
			r.setStart(bloklar[0], 0);
			r.setEnd(son, son.childNodes.length);
			const s = getSelection();
			s.removeAllRanges(); s.addRange(r);
			const kac = (m) => m.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]));
			document.execCommand("insertHTML", false, satirlar.map((o) => `<p class="sn-${o.tur}">${kac(o.metin) || "<br>"}</p>`).join(""));
			kirlendi(); durum();
		}

		/** Satırın yazısını değiştirir (hazır ifade seçilince); geri alınabilir. */
		function satirYaz(metin) {
			const blok = imlecBlogu();
			if (!blok) return;
			const r = document.createRange();
			r.selectNodeContents(blok);
			const s = getSelection();
			s.removeAllRanges(); s.addRange(r);
			document.execCommand("insertText", false, metin);
			kirlendi(); durum();
		}

		return { notEkle, notBloklari, bloklariYaz, turu, satirYaz, adlar, cutsceneEkle, ayarla, imlecTuru: () => turu(imlecBlogu()), imlecBlogu, secimBloklari, blokBul };
	}

	window.Senaryo = { kur, turu, cutsceneBasi };
})();
