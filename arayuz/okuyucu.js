/*
 * Okuyucu: Oynatici motorunu ekranda oynatır. Hem uygulamadaki "Baştan oku" hem de dışa aktarılan tek dosyalık
 * hikâye bunu kullanır; uygulamanın başka hiçbir parçasına bağlı değildir.
 *   Okuyucu.kur(kap, { motor, t, portre(karakter, ifade) → Promise<url|null>, bas: akıştaki başlangıç, kapat })
 */
(function () {
	"use strict";
	function kur(kap, { motor, t, portre, bas = 0, kapat }) {
		const S = window.Seslendir;
		const el = (etiket, sinif, ...ic) => { const e = document.createElement(etiket); if (sinif) e.className = sinif; e.append(...ic.filter((x) => x !== null && x !== undefined)); return e; };
		const dugme = (yazi, fn, ipucu, sinif) => { const b = el("button", sinif || "", yazi); if (ipucu) b.title = ipucu; b.addEventListener("click", (e) => { e.stopPropagation(); fn(); }); return b; };
		let geri = [], bekleme = 0, bitti = false, sesli = false, secenekler = null;

		const akis = el("div", "ok-akis");
		const alt = el("div", "ok-alt");
		const geriD = dugme(t("↶ Geri"), geriAl, t("Son seçimi geri al"));
		const sesD = S ? dugme(t("Sesli"), async () => {
			if (!sesli && !(await S.hazirMi())) { not(S.yokYazisi()); return; }
			sesli = !sesli; sesD.classList.toggle("secili", sesli); if (!sesli) S.sus();
		}, t("Cümleleri bilgisayarın sesiyle oku")) : null;
		kap.classList.add("okuyucu");
		kap.replaceChildren(el("div", "ok-ust", geriD, dugme(t("Baştan"), () => basla(0), t("En baştan oku")), sesD, el("span", "ok-bosluk"), kapat ? dugme(t("Kapat"), () => { dur(); kapat(); }, "Esc") : null), akis, alt);

		const ekle = (e) => { akis.append(e); requestAnimationFrame(() => { akis.scrollTop = akis.scrollHeight; }); return e; };
		const not = (m, sinif) => ekle(el("div", "ok-not " + (sinif || ""), m));
		const dur = () => { clearTimeout(bekleme); bekleme = 0; if (S) S.sus(); };
		const altYaz = (...ic) => alt.replaceChildren(...ic);
		const devamYaz = () => altYaz(dugme(t("Devam"), ilerle, t("Boşluk, Enter ya da tıkla"), "ok-devam"));

		function basla(n) {
			dur();
			motor.akistan(n);
			geri = []; bitti = false; secenekler = null;
			akis.replaceChildren();
			ilerle();
		}

		function geriAl() {
			const g = geri.pop();
			if (!g) return;
			dur();
			motor.don(g.durum);
			while (akis.children.length > g.sayi) akis.lastElementChild.remove();
			bitti = false;
			secimGoster(motor.sonraki());
		}

		function secimGoster(x) {
			secenekler = x.secenekler;
			geriD.disabled = !geri.length;
			altYaz(...x.secenekler.map((s, i) => { const b = dugme(s.yazi, () => sec(i), "", "ok-secenek"); if (i < 9) b.dataset.no = i + 1; return b; }));
			requestAnimationFrame(() => { akis.scrollTop = akis.scrollHeight; });
		}
		function sec(i) {
			geri.push({ durum: motor.sakla(), sayi: akis.children.length });
			ekle(el("div", "ok-secim", secenekler[i].yazi));
			secenekler = null;
			motor.sec(i);
			ilerle();
		}

		function konusma(x) {
			const p = x.karakter ? el("div", "ok-portre", x.karakter.slice(0, 1).toLocaleUpperCase("tr")) : null;
			if (p) {
				let h = 0; for (const c of x.karakter) h = (h * 31 + c.charCodeAt(0)) % 360;
				p.style.background = `hsl(${h}, 32%, 46%)`;
				if (portre) portre(x.karakter, x.ifade).then((u) => { if (u) { const r = el("img"); r.src = u; r.alt = ""; p.replaceChildren(r); p.style.background = "none"; } }).catch(() => {});
			}
			ekle(el("div", "ok-konusma" + (x.karakter ? "" : " anlatici"), p, el("div", "ok-balon", x.karakter ? el("b", "", x.karakter) : null, x.metin)));
			if (sesli && S) S.oku(x.metin, x.karakter);
		}

		const saniye = (m) => { const r = /^(\d+(?:[.,]\d+)?)/.exec(String(m).trim()); return r ? Math.min(10, +r[1].replace(",", ".")) : 0; };
		const ADLAR = { kamera: t("Kamera"), hareket: t("Hareket"), efekt: t("Efekt"), ses: t("Ses"), bekle: t("Bekle"), "geçiş": t("Geçiş"), gecis: t("Geçiş"), sahne: t("Sahne"), cutscene: "Cutscene" };

		/** Okuyucuyu bekletecek bir şey gelene kadar ilerler. */
		function ilerle() {
			if (bitti || secenekler) return;
			dur();
			geriD.disabled = !geri.length;
			for (let i = 0; i < 1000; i++) {
				const x = motor.sonraki();
				switch (x.tur) {
					case "bitti":
						bitti = true;
						not(t("Bitti"), "ok-bitti");
						altYaz(dugme(t("Baştan"), () => basla(0), "", "ok-devam"));
						return;
					case "secenek": secimGoster(x); return;
					case "konusma": case "anlatici": konusma(x); devamYaz(); return;
					case "yazi":
						if (x.alt === "konusma") { konusma(x); devamYaz(); return; }
						if (ADLAR[x.alt]) { if (sahneleme(x)) return; break; }
						ekle(el(x.alt === "baslik" ? "h2" : "p", x.alt === "baslik" ? "" : "ok-yazi", x.metin));
						if (x.alt === "baslik") break;
						if (sesli && S) S.oku(x.metin, "");
						devamYaz();
						return;
					case "sahneleme":
						if (x.alt === "eylem") { ekle(el("p", "ok-yazi", x.metin)); devamYaz(); return; }
						if (sahneleme(x)) return;
						break;
					case "komut":
						not("🎬 " + x.ad + "(" + x.argumanlar.join(", ") + ")");
						if (x.ad === "bekle" && bekle(saniye(x.argumanlar[0]))) return;
						break;
					case "kapali": not(t("Burada bütün seçenekler kapalı: oyuncu takılır."), "ok-sorun"); break;
					case "bulunamadi": not(t("“{ad}” bulunamadı", { ad: x.metin }), "ok-sorun"); break;
					case "dongu": not(t("Konuşma burada durmadan başa dönüyor."), "ok-sorun"); break;
				}
			}
		}
		function sahneleme(x) {
			ekle(el("div", "ok-sahne t-" + x.alt, el("b", "", ADLAR[x.alt] || x.alt), " " + x.metin));
			return x.alt === "bekle" && bekle(saniye(x.metin));
		}
		/** Süre kadar bekleyip kendiliğinden devam eder; tıklamak beklemeyi atlar. */
		function bekle(sn) {
			if (!sn) return false;
			altYaz(dugme(t("Bekleniyor… (atla)"), ilerle, "", "ok-devam"));
			bekleme = setTimeout(ilerle, sn * 1000);
			return true;
		}

		akis.addEventListener("click", () => { if (!getSelection().toString()) ilerle(); });
		const tus = (e) => {
			if (!kap.isConnected) { document.removeEventListener("keydown", tus, true); return; }
			if (e.ctrlKey || e.altKey || e.metaKey) return;
			const yut = () => { e.preventDefault(); e.stopPropagation(); };
			if (e.key === " " || e.key === "Enter") { yut(); if (!bitti) ilerle(); }
			else if (secenekler && /^[1-9]$/.test(e.key) && secenekler[e.key - 1]) { yut(); sec(e.key - 1); }
			else if (e.key === "Backspace") { yut(); geriAl(); }
			else if (e.key === "Escape" && kapat) { yut(); dur(); kapat(); }
		};
		document.addEventListener("keydown", tus, true);
		basla(bas);
		return { ilerle, basla, geriAl, dur };
	}
	window.Okuyucu = { kur };
})();
