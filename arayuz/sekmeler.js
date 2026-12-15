/*
 * Sekmeler: açık belgeler üstte sekme olarak durur. Tıklayınca o belgeye geçilir (önce şimdiki kaydedilir),
 * "+" yeni belge açar, "×" ya da orta tık sekmeyi kapatır (belge silinmez, soldaki listede durur).
 * Sekme listesi bu bilgisayarda hatırlanır; uygulama yeniden açılınca sekmeler geri gelir.
 */
(function () {
	"use strict";
	const t = (m, d) => window.Dil.t(m, d);

	function kur(b) {
		// b: { el, kap, D, ac(ad), yeniBelge(), listedeVarMi(ad) }
		const el = b.el;
		const ANAHTAR = window.UygulamaKimligi.kimlik + ":sekmeler";
		let sekmeler = [];
		try { sekmeler = JSON.parse(localStorage.getItem(ANAHTAR) || "[]").filter((x) => typeof x === "string"); } catch (_) { sekmeler = []; }
		const sakla = () => localStorage.setItem(ANAHTAR, JSON.stringify(sekmeler));
		let surukle = null;

		function ciz() {
			b.kap.innerHTML = "";
			sekmeler.forEach((ad, i) => {
				const etkin = ad === b.D.ad;
				const kapat = el("button", { class: "sekme-kapat", title: t("Sekmeyi kapat (Ctrl+W)"), "aria-label": t("Sekmeyi kapat"), hidden: sekmeler.length < 2 }, "×");
				kapat.addEventListener("click", (e) => { e.stopPropagation(); kapa(ad); });
				const s = el("div", { class: "sekme" + (etkin ? " etkin" : ""), role: "tab", "aria-selected": String(etkin), title: ad, draggable: "true", tabindex: etkin ? "0" : "-1" },
					el("span", { class: "sekme-ad" }, ad), etkin && b.D.kirli ? el("span", { class: "sekme-kirli", title: t("Kaydedilmedi") }, "•") : "", kapat);
				s.addEventListener("click", () => { if (!etkin) b.ac(ad); });
				s.addEventListener("auxclick", (e) => { if (e.button === 1 && sekmeler.length > 1) { e.preventDefault(); kapa(ad); } });
				s.addEventListener("mousedown", (e) => { if (e.button === 1) e.preventDefault(); });
				// Sürükleyip sırasını değiştir
				s.addEventListener("dragstart", (e) => { surukle = i; e.dataTransfer.effectAllowed = "move"; s.classList.add("suruklenen"); });
				s.addEventListener("dragend", () => { surukle = null; ciz(); });
				s.addEventListener("dragover", (e) => { if (surukle === null) return; e.preventDefault(); });
				s.addEventListener("drop", (e) => {
					e.preventDefault();
					if (surukle === null || surukle === i) return;
					const [x] = sekmeler.splice(surukle, 1);
					sekmeler.splice(i, 0, x);
					surukle = null;
					sakla(); ciz();
				});
				b.kap.append(s);
			});
			const yeni = el("button", { class: "sekme-yeni", title: t("Yeni belge sekmesi (Ctrl+T)"), "aria-label": t("Yeni belge sekmesi") }, "+");
			yeni.addEventListener("click", () => b.yeniBelge());
			b.kap.append(yeni);
			const etkin = b.kap.querySelector(".sekme.etkin");
			if (etkin && etkin.scrollIntoView) etkin.scrollIntoView({ block: "nearest", inline: "nearest" });
		}

		/** Bir belge açıldı: sekmesi yoksa şimdiki sekmenin sağına eklenir. */
		function acildi(ad, onceki) {
			if (!sekmeler.includes(ad)) {
				const i = sekmeler.indexOf(onceki);
				sekmeler.splice(i >= 0 ? i + 1 : sekmeler.length, 0, ad);
				sakla();
			}
			ciz();
		}

		async function kapa(ad) {
			if (sekmeler.length < 2) return;
			const i = sekmeler.indexOf(ad);
			if (i < 0) return;
			if (ad === b.D.ad) await b.ac(sekmeler[i + 1] || sekmeler[i - 1]);
			sekmeler.splice(sekmeler.indexOf(ad), 1);
			sakla(); ciz();
		}

		function adDegisti(eski, yeni) {
			const i = sekmeler.indexOf(eski);
			if (i >= 0) { if (sekmeler.includes(yeni)) sekmeler.splice(i, 1); else sekmeler[i] = yeni; }
			sakla(); ciz();
		}

		/** Belge silindi: sekmesi de gider. */
		function silindi(ad) {
			sekmeler = sekmeler.filter((x) => x !== ad);
			sakla(); ciz();
		}

		/** Artık var olmayan belgelerin sekmelerini at (başka yerden silinmiş olabilir). */
		function ayikla(adlar) {
			const var_ = new Set(adlar);
			const once = sekmeler.length;
			sekmeler = sekmeler.filter((x) => var_.has(x));
			if (sekmeler.length !== once) sakla();
		}

		function komsu(yon) {
			if (sekmeler.length < 2) return;
			const i = sekmeler.indexOf(b.D.ad);
			b.ac(sekmeler[(i + yon + sekmeler.length) % sekmeler.length]);
		}

		return { ciz, acildi, kapa, adDegisti, silindi, ayikla, sonraki: () => komsu(1), onceki: () => komsu(-1), kapatSimdiki: () => kapa(b.D.ad), liste: () => sekmeler.slice(), ilk: () => sekmeler.find((x) => x !== undefined) };
	}

	window.Sekmeler = { kur };
})();
