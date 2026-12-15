/*
 * Açılış ekranı: uygulama açılınca belgeye doğrudan girmek yerine yeni bir belge başlatma
 * (boş, örnekli, dosyadan, Word'den) ve son belgelerden birini seçme yeri.
 * Logoya tıklayınca da açılır. "Açılışta göster" kapatılırsa uygulama son belgeyle açılır.
 */
(function () {
	"use strict";
	const t = (m, d) => window.Dil.t(m, d);

	function kur(b) {
		// b: { el, liste(), D, ac(ad), bos(), ornek(), dosyaAc(), wordAc(), zamanYaz(t), masa }
		const el = b.el;
		const ANAHTAR = window.UygulamaKimligi.kimlik + ":acilis-goster";
		let kap = null, onizlemeler = new Map();

		const gosterilsinMi = () => localStorage.getItem(ANAHTAR) !== "0";

		function kapat() {
			if (!kap) return;
			if (!b.D.ad) return; // açık belge yoksa ekran kalır
			kap.remove(); kap = null;
			document.removeEventListener("keydown", tus, true);
		}

		function tus(e) {
			if (e.key === "Escape" && b.D.ad) { e.preventDefault(); kapat(); }
		}

		/** Bir işi yapıp ekranı kapatır (iş belge açtıysa). */
		const yap = (fn) => async () => { await fn(); if (b.D.ad) kapat(); };

		/** Belgenin ilk satırları: küçük sayfa önizlemesi için. */
		async function onizleme(ad, hedef) {
			try {
				if (!onizlemeler.has(ad)) {
					const r = await b.masa.oku(ad);
					const d = document.createElement("div");
					d.innerHTML = (r && r.veri && r.veri.icerik) || "";
					d.querySelectorAll("figure").forEach((f) => f.replaceWith(" ⤷ "));
					const baslik = (d.querySelector("h1, h2") || {}).textContent || "";
					onizlemeler.set(ad, { baslik: baslik.trim(), metin: d.textContent.replace(/\s+/g, " ").trim().slice(baslik.length ? baslik.trim().length : 0, 260) });
				}
				const o = onizlemeler.get(ad);
				hedef.innerHTML = "";
				if (o.baslik) hedef.append(el("b", null, o.baslik));
				hedef.append(el("span", null, o.metin));
			} catch (_) { /* önizleme olmasa da olur */ }
		}

		function sayfa(sinif, ...ic) {
			return el("div", { class: "acilis-sayfa " + (sinif || "") }, ...ic);
		}

		function ac() {
			if (kap) kap.remove();
			const son = localStorage.getItem(window.UygulamaKimligi.kimlik + ":son-belge");
			const liste = b.liste().slice().sort((x, y) => new Date(y.degisme) - new Date(x.degisme));
			const ara = el("input", { class: "acilis-ara", type: "search", placeholder: t("Belgelerde ara"), "aria-label": t("Belgelerde ara") });
			const izgara = el("div", { class: "acilis-izgara", role: "list" });

			const ciz = () => {
				const s = ara.value.trim().toLocaleLowerCase("tr");
				izgara.innerHTML = "";
				const gorunen = liste.filter((x) => !s || x.ad.toLocaleLowerCase("tr").includes(s));
				if (!gorunen.length) izgara.append(el("p", { class: "acilis-bos" }, liste.length ? t("Bulunamadı.") : t("Henüz belge yok. Yukarıdan yeni bir belgeyle başla.")));
				for (const x of gorunen) {
					const on = el("div", { class: "acilis-onizleme" });
					const kart = el("button", { class: "acilis-kart" + (x.ad === son ? " son" : ""), role: "listitem", title: x.ad },
						sayfa("", on),
						el("span", { class: "acilis-ad" }, x.ad),
						el("span", { class: "acilis-zaman" }, x.ad === son ? t("Son açılan, {zaman}", { zaman: b.zamanYaz(x.degisme) }) : b.zamanYaz(x.degisme)));
					kart.addEventListener("click", yap(() => b.ac(x.ad)));
					izgara.append(kart);
					onizleme(x.ad, on);
				}
			};
			ara.addEventListener("input", ciz);
			ara.addEventListener("keydown", (e) => { if (e.key === "Enter") { const ilk = izgara.querySelector(".acilis-kart"); if (ilk) ilk.click(); } });

			const goster = el("input", { type: "checkbox", checked: gosterilsinMi() ? true : null });
			goster.addEventListener("change", () => localStorage.setItem(ANAHTAR, goster.checked ? "1" : "0"));

			const yeni = (baslik, aciklama, sinif, ic, fn) => {
				const k = el("button", { class: "acilis-yeni " + sinif }, sayfa(sinif, ...ic), el("span", { class: "acilis-ad" }, baslik), el("span", { class: "acilis-zaman" }, aciklama));
				k.addEventListener("click", yap(fn));
				return k;
			};

			kap = el("div", { id: "acilis", role: "dialog", "aria-modal": "true", "aria-label": t("Başlangıç") },
				el("div", { class: "acilis-ic" },
					el("header", { class: "acilis-ust" },
						el("img", { src: "../ortak/logo.svg", alt: "", width: "30", height: "30" }),
						el("h1", null, window.UygulamaKimligi.ad),
						el("div", { class: "bosluk" }),
						b.D.ad ? el("button", { class: "acilis-kapat", title: t("Açık belgeye dön (Esc)"), onclick: () => kapat() }, t("Belgeye dön")) : ""),
					el("section", { class: "acilis-bolum" },
						el("h2", null, t("Yeni")),
						el("div", { class: "acilis-yeniler" },
							yeni(t("Boş belge"), t("Sıfırdan yaz"), "bos", [el("span", { class: "arti" }, "+")], b.bos),
							yeni(t("Örnekle başla"), t("Kısa bir örnek belge"), "ornek",
								[el("b", null, t("İlk hikâyem")), el("span", null, t("Buraya yazmaya başla."))], b.ornek),
							yeni(t("Dosya aç…"), t("Bilgisayardan bir dosya"), "dosya", [el("span", { class: "simge" }, "⇪")], b.dosyaAc),
							yeni(t("Word aç…"), t("Bir .docx belgesini içe al"), "word", [el("span", { class: "simge" }, "W")], b.wordAc))),
					el("section", { class: "acilis-bolum" },
						el("div", { class: "acilis-bolum-ust" }, el("h2", null, t("Son belgeler")), liste.length > 4 ? ara : ""),
						izgara),
					el("label", { class: "acilis-goster" }, goster, t("Açılışta bu ekranı göster"))));
			document.body.append(kap);
			document.addEventListener("keydown", tus, true);
			ciz();
			const ilk = kap.querySelector(".acilis-kart.son") || kap.querySelector(".acilis-yeni.bos");
			if (ilk) ilk.focus();
		}

		return { ac, kapat, acikMi: () => !!kap, gosterilsinMi };
	}

	window.Acilis = { kur };
})();
