/*
 * Karakter seçici: cümle yazarken kısayola (varsayılan Tab) basınca konuşanların listesi açılır.
 * Liste son zamanlarda en çok kullanılandan en aza sıralanır. Yön tuşları + Enter / Tab ya da fareyle seçilir;
 * harfe basmak listeyi süzer, Esc kapatır. Son seçimler bu bilgisayarda hatırlanır (yerel depoda).
 */
(function (kok, kur) {
	if (typeof module === "object" && module.exports) module.exports = kur();
	else kok.KarakterSecici = kur();
})(typeof self !== "undefined" ? self : this, function () {
	"use strict";
	const GECMIS_UZUNLUK = 60;
	const SONUM = 0.9; // her eski kullanım bir öncekinin %90'ı kadar sayılır

	/**
	 * Sıralar: önce son kullanımlar (yakın tarihli ve sık olan önde), sonra belgede çok konuşan, sonra ada göre.
	 * adlar: seçilebilecek karakterler; gecmis: eskiden yeniye seçilen adlar; sayilar: { ad: belgedeki satır sayısı }.
	 */
	function sirala(adlar, gecmis, sayilar) {
		const puan = new Map(adlar.map((a) => [a, 0]));
		let agirlik = 1;
		for (let i = (gecmis || []).length - 1; i >= 0; i--, agirlik *= SONUM)
			if (puan.has(gecmis[i])) puan.set(gecmis[i], puan.get(gecmis[i]) + agirlik);
		const sayi = (a) => (sayilar && sayilar[a]) || 0;
		return [...adlar].sort((a, b) => puan.get(b) - puan.get(a) || sayi(b) - sayi(a) || a.localeCompare(b, "tr"));
	}

	/** Süzme: adın başı (ya da bir kelimesinin başı) yazılana uyuyor mu; I/ı/İ/i aynı. */
	const katla = (m) => m.replace(/[Iİı]/g, "i").toLocaleLowerCase("tr");
	function uyar(ad, suzgec) {
		if (!suzgec) return true;
		const k = katla;
		return k(ad).split(/[\s_-]+/).some((p) => p.startsWith(k(suzgec))) || k(ad).startsWith(k(suzgec));
	}

	function depoAnahtari() {
		return (typeof window !== "undefined" && window.UygulamaKimligi ? window.UygulamaKimligi.kimlik : "wordbough") + ":karakter-gecmisi";
	}
	function gecmis() {
		try { const g = JSON.parse(localStorage.getItem(depoAnahtari()) || "[]"); return Array.isArray(g) ? g : []; } catch (_) { return []; }
	}
	/** Bir karakterin kullanıldığını kaydeder (sıralama için). */
	function kullanildi(ad) {
		if (!ad) return;
		const g = gecmis();
		g.push(ad);
		while (g.length > GECMIS_UZUNLUK) g.shift();
		try { localStorage.setItem(depoAnahtari(), JSON.stringify(g)); } catch (_) { /* depo dolu: sıralama eskisi gibi kalır */ }
	}

	let acik = null; // { kutu, girdi, kapat }

	/**
	 * Listeyi girdinin altında açar.
	 * s: { adlar, sayilar, simdiki, anlatici: "anlatıcı" yazısı (boşsa satır yok), secilince(ad | "") , t }
	 */
	function ac(girdi, s) {
		kapat();
		const t = s.t || ((m) => m);
		const sirali = sirala(s.adlar, gecmis(), s.sayilar);
		let suzgec = "", sec = 0, gorunen = [];
		const kutu = document.createElement("div");
		kutu.className = "karakter-listesi";
		kutu.setAttribute("role", "listbox");
		const baslik = document.createElement("div");
		baslik.className = "karakter-listesi-baslik";
		const liste = document.createElement("div");
		kutu.append(baslik, liste);
		document.body.append(kutu);

		function ciz() {
			gorunen = sirali.filter((a) => uyar(a, suzgec)).map((ad) => ({ ad }));
			if (s.anlatici !== "" && (!suzgec || uyar(s.anlatici, suzgec))) gorunen.push({ ad: "" });
			// Listede olmayan bir ad yazıldıysa: yeni karakter olarak ekleme seçeneği
			const yeniAd = suzgec.trim().replace(/:/g, "");
			if (yeniAd && !sirali.some((a) => katla(a) === katla(yeniAd))) gorunen.push({ ad: yeniAd, yeni: true });
			if (sec >= gorunen.length) sec = Math.max(0, gorunen.length - 1);
			baslik.textContent = suzgec ? suzgec : t("Konuşan: ↑↓ ve Enter, ya da harf yaz");
			liste.innerHTML = "";
			gorunen.forEach(({ ad, yeni }, i) => {
				const o = document.createElement("div");
				o.className = "karakter-secenegi" + (ad === "" ? " anlatici" : "") + (yeni ? " yeni" : "") + (ad === s.simdiki && !yeni ? " simdiki" : "");
				o.setAttribute("role", "option");
				o.textContent = ad === "" ? s.anlatici : yeni ? t("Yeni karakter: {ad}", { ad }) : ad;
				if (i < 9) { const k = document.createElement("kbd"); k.textContent = String(i + 1); o.append(k); }
				o.addEventListener("mousedown", (e) => { e.preventDefault(); bitir(ad); });
				o.addEventListener("mousemove", () => { if (sec !== i) { sec = i; isaretle(); } });
				liste.append(o);
			});
			isaretle();
			yerlestir();
		}
		function isaretle() {
			[...liste.children].forEach((o, i) => { o.classList.toggle("secili", i === sec); o.setAttribute("aria-selected", String(i === sec)); });
			const o = liste.children[sec];
			if (o && o.scrollIntoView) o.scrollIntoView({ block: "nearest" });
		}
		function yerlestir() {
			const r = girdi.getBoundingClientRect();
			kutu.style.left = Math.max(4, Math.min(r.left, innerWidth - kutu.offsetWidth - 4)) + "px";
			const alt = r.bottom + 2;
			kutu.style.top = (alt + kutu.offsetHeight > innerHeight - 4 ? Math.max(4, r.top - kutu.offsetHeight - 2) : alt) + "px";
		}
		function bitir(ad) {
			kapat();
			if (ad === undefined) return;
			if (ad) kullanildi(ad);
			s.secilince(ad);
		}
		const tus = (e) => {
			if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); if (gorunen.length) { sec = (sec + (e.key === "ArrowDown" ? 1 : -1) + gorunen.length) % gorunen.length; isaretle(); } }
			else if (e.key === "Home" || e.key === "End") { e.preventDefault(); sec = e.key === "Home" ? 0 : gorunen.length - 1; isaretle(); }
			else if (e.key === "Enter" || (e.key === "Tab" && !e.shiftKey)) { e.preventDefault(); if (gorunen.length) bitir(gorunen[sec].ad); else kapat(); }
			else if (e.key === "Escape" || (e.key === "Tab" && e.shiftKey)) { e.preventDefault(); kapat(); }
			else if (e.key === "Backspace") { e.preventDefault(); if (suzgec) { suzgec = suzgec.slice(0, -1); sec = 0; ciz(); } else kapat(); }
			else if (/^[1-9]$/.test(e.key) && !suzgec && !e.ctrlKey && !e.altKey) { e.preventDefault(); const g = gorunen[Number(e.key) - 1]; if (g) bitir(g.ad); }
			else if (e.key.length === 1 && !e.ctrlKey && !e.altKey && !e.metaKey) { e.preventDefault(); suzgec += e.key; sec = 0; ciz(); }
			else return;
			e.stopPropagation();
		};
		const disari = (e) => { if (!kutu.contains(e.target) && e.target !== girdi) kapat(); };
		girdi.addEventListener("keydown", tus, true);
		girdi.addEventListener("blur", kapatGecikmeli);
		addEventListener("mousedown", disari, true);
		addEventListener("resize", kapatGecikmeli);
		function kapatGecikmeli() { setTimeout(() => { if (acik && acik.kutu === kutu && document.activeElement !== girdi) kapat(); }, 0); }
		acik = {
			kutu, girdi,
			kapat: () => {
				girdi.removeEventListener("keydown", tus, true);
				girdi.removeEventListener("blur", kapatGecikmeli);
				removeEventListener("mousedown", disari, true);
				removeEventListener("resize", kapatGecikmeli);
				kutu.remove();
			},
		};
		ciz();
	}

	function kapat() {
		if (!acik) return;
		const a = acik;
		acik = null;
		a.kapat();
	}

	return { ac, kapat, sirala, uyar, kullanildi, gecmis, acikMi: () => !!acik };
});
