/*
 * Dallar paneli: bir diyalog bölümünü düğümler ve bağlantılar olarak gösterir ve düzenletir.
 * Çıkıştaki noktayı sürükle,
 * bir düğüme bırak = bağla; boşluğa bırak = yeni düğüm.
 *
 * Bölümün asıl hâli kayıtlı bir diyalog biçiminde (varsayılan .dialogue) yazılmış düz metindir (bolum.metin);
 * panel bu metni okur, değiştirir ve degisince() ile geri verir.
 */
(function () {
	"use strict";
	const C = window.DiyalogCekirdek;
	const E = window.DugumEtiketleri;
	/** Çeviri kimliği ([ID:…]) kutuda gösterilmez; yazı değişince olduğu yere (sona) geri eklenir. */
	const KIMLIK_RE = /\s*\[ID:[^\]]*\]/g;
	const kimlikAyir = (m) => {
		m = m || "";
		const hepsi = m.match(KIMLIK_RE) || [];
		return { yazi: m.replace(KIMLIK_RE, ""), kimlik: hepsi.map((k) => " " + k.trim()).join("") };
	};
	const kimlikRozeti = (kimlik) => kimlik ? el("span", { class: "kimlik-rozet", title: t("Çeviri kimliği: {kimlik}", { kimlik: kimlik.trim() }) }, "ID") : "";

	function el(etiket, oz, ...cocuk) {
		const e = document.createElement(etiket);
		if (oz) for (const [k, v] of Object.entries(oz)) {
			if (v === undefined || v === null || v === false) continue;
			if (k === "class") e.className = v;
			else if (k === "style") e.style.cssText = v;
			else if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
			else if (k === "value") e.value = v;
			else if (v === true) e.setAttribute(k, "");
			else e.setAttribute(k, v);
		}
		for (const c of cocuk.flat()) if (c !== null && c !== undefined && c !== false) e.append(c.nodeType ? c : document.createTextNode(c));
		return e;
	}

	const GENISLIK = 250;
	const ss = (ad) => `.dugum[data-ad="${CSS.escape(ad || "")}"]`;
	const temizle = (m) => window.DalAgaci.temizle(m);
	const t = (m, d) => window.Dil.t(m, d);
	/** Kopyalanan düğümler: { parca, diyalog, yerler: [{ dx, dy, boy }] }. Başka diyaloğa ve belgeye de yapıştırılır. */
	let pano = null;

	class DalPaneli {
		constructor(kap, secenekler) {
			this.kap = kap;
			this.o = secenekler; // { ayar(), karakterler(), degisince(metin, konum), bildir(m) }
			this.bolum = null;
			this.belge = null;
			this.graf = null;
			this.konum = {};
			this.kamera = { x: 30, y: 30, z: 0.9 };
			this.secili = null;
			this.geri = [];
			// Her diyaloğun geri al geçmişi ayrı tutulur: başka diyaloğa geçip dönünce de ↶ çalışır
			this.gecmisler = new WeakMap();
			this.kur();
			// Ctrl+Z: yazı kutusunun içinde değilken (seçim kutuları, tuval, düğmeler) panelin geri alması
			// Tuvale tıklanınca odak hiçbir yerde olmaz (sayfanın gövdesinde kalır): son tıklanan yer paneldeyse onundur
			document.addEventListener("pointerdown", (e) => { this._sonTiklananPanel = kap.contains(e.target); }, true);
			document.addEventListener("keydown", (e) => {
				if (!(e.ctrlKey || e.metaKey) || e.shiftKey || e.altKey || e.key.toLowerCase() !== "z") return;
				const h = e.target;
				const panelde = kap.contains(h) || ((h === document.body || h === document.documentElement) && this._sonTiklananPanel);
				if (!panelde || !this.belge) return;
				if (h.isContentEditable || h.tagName === "TEXTAREA" || (h.tagName === "INPUT" && !["checkbox", "radio", "button"].includes(h.type))) return;
				e.preventDefault();
				this.geriAl();
			});
		}

		ayar() { return this.o.ayar(); }

		kur() {
			this.kap.innerHTML = "";
			this.tuval = el("div", { class: "tuval" });
			this.ic = el("div", { class: "tuval-ic" });
			this.svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
			this.svg.setAttribute("class", "baglantilar");
			this.dugumKap = el("div", { class: "dugumler" });
			this.ic.append(this.svg, this.dugumKap);
			this.araclar = el("div", { class: "tuval-araclari" },
				el("button", { class: "ana", title: "Yeni bir düğüm (konuşma parçası)", onclick: () => this.eylemCalistir("dugum-yeni") }, "+ Düğüm"),
				el("button", { title: "Düğümleri yukarıdan aşağı yeniden diz", onclick: () => { this.konum = {}; this.ciz(); this.sigdir(); this.degisti(false); } }, "Diz"),
				el("button", { title: "Hepsini görecek kadar uzaklaş", onclick: () => this.sigdir() }, "Sığdır"),
				el("button", { title: "Geri al", onclick: () => this.geriAl() }, "↶"));
			this.ipucu = el("div", { class: "tuval-ipucu" });
			this.ipucuCiz();
			this.tuval.append(this.ic, this.araclar, this.ipucu);
			this.duzen = el("div", { class: "dugum-duzen" });
			this.kap.append(this.tuval, this.duzen);
			this.tuvalOlaylari();
		}

		/** Tuvalin altındaki küçük tuş listesi. Tuşlar Ayarlar > Kısayollar'daki atamalardan gelir. */
		ipucuCiz() {
			const K = window.Kisayollar;
			const tus = (id) => K.goster(K.al(id), K.eylem(id).tur);
			const liste = this.belge ? [
				["bosluk-yeni", "boşlukta yeni düğüm"], ["dugum-menu", "türünü seçerek yeni düğüm"], ["dugum-yeni", "yeni düğüm"], ["bagli-dugum", "düğümden bağlı yeni düğüm"],
				[null, "bağla", "Noktayı sürükle"], [null, "düğümü taşı", "Shift + sürükle"], [null, "kaydır", "Sürükle"],
				["dugum-kopyala", "kopyala"], ["dugum-kopyala-devam", "devamıyla kopyala"], ["dugum-yapistir", "yapıştır"],
				["dugum-cogalt", "çoğalt"], ["dugum-sil", "sil"], ["dene", "dene"],
			] : [["bosluk-yeni", "yeni diyalog başlat"], ["dugum-menu", "türünü seçerek başlat"], ["diyalog-ekle", "yeni diyalog başlat"]];
			this.ipucu.replaceChildren(...liste.filter(([id]) => !id || K.al(id)).map(([id, ad, sabit]) => el("span", null, el("kbd", null, id ? tus(id) : t(sabit)), " " + t(ad))));
		}

		/** bolum: { id, ad, metin, konum, kaynak } (kaynak: belgedeki diyalog nesnesi; geri al geçmişinin anahtarı) */
		yukle(bolum) {
			if (this.bolum && this.bolum.kaynak) this.gecmisler.set(this.bolum.kaynak, this.geri);
			this.bolum = bolum;
			this.belge = this.oku(bolum.metin || "");
			this.konum = Object.assign({}, bolum.konum || {});
			this.geri = (bolum.kaynak && this.gecmisler.get(bolum.kaynak)) || [];
			this.secili = null;
			this.oynat = null;
			this.ipucuCiz();
			this.ciz();
			const bas = this.graf.dugumler.find((n) => n.gelen === 0 && n.ad) || this.graf.dugumler[0];
			if (bas) this.sec(bas.ad || "");
			requestAnimationFrame(() => this.sigdir());
		}

		bos() {
			this.bolum = null;
			this.belge = null;
			this.graf = null;
			this.ipucuCiz();
			this.dugumKap.innerHTML = "";
			this.svg.innerHTML = "";
			this.duzen.innerHTML = "";
			this.duzen.append(el("p", { class: "bos-mesaj" }, "Belgede diyalog yok. Üstteki “+ Diyalog” ile kâğıda bir diyalog ekle; dalları burada kurarsın."));
		}

		metin() { return C.belgeYaz(this.belge); }

		/** Metni okur. Cümlesi henüz yazılmamış "Ada: " satırı konuşma olarak kalır (dosyadaki hâli değişmez). */
		oku(metin) {
			const b = C.belgeOku(metin, this.ayar()), bilinen = new Set(this.o.karakterler());
			for (const s of b.satirlar) {
				const ad = C.bosKonusan(s, bilinen);
				if (ad) Object.assign(s, { tur: "konusma", ad, ifade: "", metin: "" });
			}
			return b;
		}

		/** Panelde açık olmayan bir diyalog dışarıdan değişti: eski hâlini onun geri al geçmişine koy. */
		gecmiseEkle(kaynak, eskiMetin) {
			if (this.bolum && this.bolum.kaynak === kaynak) {
				if (this.geri[this.geri.length - 1] !== eskiMetin) this.geri.push(eskiMetin);
				return;
			}
			const g = this.gecmisler.get(kaynak) || [];
			if (g[g.length - 1] !== eskiMetin) g.push(eskiMetin);
			if (g.length > 100) g.shift();
			this.gecmisler.set(kaynak, g);
		}

		/** Açık diyaloğun bütün metnini değiştirir (geri al'a girer). */
		metniDegistir(m) {
			if (!this.belge) return;
			this.anlikVe(() => { this.belge = this.oku(m); });
		}

		/** Diyaloğun geri al geçmişini alıp boşaltır / geri koyar (bölme ve birleştirme kendi geri alını taşır). */
		gecmisAl(kaynak) {
			const g = this.bolum && this.bolum.kaynak === kaynak ? this.geri : this.gecmisler.get(kaynak) || [];
			this.gecmisKoy(kaynak, []);
			return g;
		}
		gecmisKoy(kaynak, g) {
			this.gecmisler.set(kaynak, g);
			if (this.bolum && this.bolum.kaynak === kaynak) this.geri = g;
		}

		/** Dışarıdan (ör. bul/değiştir) satırları değiştirir; panelin geri al'ına girer. */
		satirlariDegistir(fn) {
			if (!this.belge) return;
			this.anlikVe(() => fn(this.belge));
		}

		anlik() {
			const m = this.metin();
			if (this.geri[this.geri.length - 1] !== m) this.geri.push(m);
			if (this.geri.length > 100) this.geri.shift();
		}

		geriAl() {
			// Bölme ve birleştirme iki diyaloğu birden değiştirir: ikisi birlikte geri gelir
			if (this.o.ozelGeriAl && this.o.ozelGeriAl()) return;
			if (!this.geri.length) return;
			let m = this.geri.pop();
			if (m === this.metin() && this.geri.length) m = this.geri.pop();
			this.belge = this.oku(m);
			// Artık olmayan düğümlerin yeri de kalmasın (Sığdır onları da hesaba katardı)
			const adlar = new Set(C.basliklar(this.belge));
			for (const ad of Object.keys(this.konum)) if (ad && !adlar.has(ad)) delete this.konum[ad];
			this.ciz(); this.duzenCiz(); this.degisti();
		}

		degisti(metinDegisti = true) {
			this.bolum.metin = this.metin();
			this.bolum.konum = this.konum;
			this.o.degisince(this.bolum, metinDegisti);
		}

		// --- Çizim ------------------------------------------------------------------

		ciz() {
			if (!this.belge) return;
			this.graf = C.grafKur(this.belge);
			this._uyariSayilari = this.uyariSayilari();
			this.dugumKap.innerHTML = "";
			for (const n of this.graf.dugumler) this.dugumKap.append(this.dugumYap(n));
			this.yerlestir();
			for (const n of this.graf.dugumler) {
				const e = this.dugumKap.querySelector(ss(n.ad)), k = this.konum[n.ad || ""];
				e.style.left = k.x + "px"; e.style.top = k.y + "px";
			}
			this.cizgiler();
			this.kamerayiUygula();
		}

		dugumYap(n) {
			const ad = n.ad || "";
			const bilgi = n.ad ? E.oku(this.belge, n.bas) : { etiket: "", not: "" };
			const e = el("div", { class: "dugum" + (this.secili === ad ? " secili" : "") + (n.gelen === 0 && n.ad ? " baslangic" : "") + (bilgi.etiket ? " etiketli" : ""), "data-ad": ad,
				style: bilgi.etiket ? `--etiket-renk:${E.renk(bilgi.etiket)}` : null });
			e.append(el("div", { class: "giris" }));
			const bas = el("div", { class: "d-baslik", title: "Shift + sürükle: taşı" },
				bilgi.giris ? el("span", { class: "rozet rozet-giris", title: t("Giriş: {ad}", { ad: bilgi.giris }) }, el("span", null, bilgi.giris))
					: n.gelen === 0 && n.ad ? el("span", { class: "rozet" }, "Başlangıç") : "",
				el("span", { class: "ad" }, n.ad || "(adsız)"),
				bilgi.etiket ? el("span", { class: "etiket-rozet", title: "Etiket" }, el("span", null, bilgi.etiket)) : "",
				bilgi.not ? el("span", { class: "not-rozet", title: bilgi.not }, "✎") : "",
				this._uyariSayilari && this._uyariSayilari.get(ad) ? el("span", { class: "uyari-rozet", title: "Bu düğümde uyarı var" }, "⚠ " + this._uyariSayilari.get(ad)) : "",
				n.ad ? el("button", { class: "mini", title: "Düğümü sil", onclick: (ev) => { ev.stopPropagation(); this.dugumSil(n.ad); } }, "×") : "");
			e.append(bas);
			const govde = el("div", { class: "d-govde" });
			const satirlar = [];
			(function gez(l, d) { for (const x of l) { satirlar.push([x, d]); gez(x.cocuklar, d + 1); } })(n.govde, 0);
			if (!satirlar.length) govde.append(el("div", { class: "d-bos" }, "Boş"));
			for (const [x, d] of satirlar.slice(0, 6)) govde.append(this.satirOzeti(x, d));
			if (satirlar.length > 6) govde.append(el("div", { class: "d-bos" }, `ve ${satirlar.length - 6} satır daha`));
			e.append(govde);
			if (n.karmasik && n.ad) e.append(el("div", { class: "d-uyari" }, "İç içe dallar",
				el("button", { class: "mini", onclick: (ev) => { ev.stopPropagation(); this.anlikVe(() => C.dugumlereAyir(this.belge, this.ayar(), n.ad)); } }, "Ayır")));
			const portlar = el("div", { class: "d-portlar" });
			n.portlar.forEach((p, k) => {
				const son = p.hedef === "END" || p.hedef === "END!";
				const yazi = p.tur === "secenek" ? temizle(p.etiket) || "…" : p.tur === "kosul" ? (p.kosulTur === "else" ? t("Değilse") : this.kosulYazisi(p.etiket)) : p.tur === "degilse_yok" ? t("Değilse") : t("Sonra");
				const capraz = this.capraz(p.hedef);
				const pe = el("div", { class: `port port-${p.tur}` + (p.ortuk ? " ortuk" : ""), "data-k": k },
					el("span", { class: "p-yazi", title: yazi }, yazi),
					capraz ? el("button", { class: "mini p-capraz", title: t("“{ad}” diyaloğuna git", { ad: capraz.ad }), onclick: (ev) => { ev.stopPropagation(); this.o.caprazAc(p.hedef); } }, el("span", { class: "ad" }, "→ " + capraz.ad)) : "",
					son ? el("span", { class: "p-son", title: "Konuşma burada biter" }, "son") : "",
					el("span", { class: "p-dugmeler" },
						!son ? el("button", { class: "mini", title: "Bağlantıyı kopar, konuşma burada bitsin", onclick: (ev) => { ev.stopPropagation(); this.hedefVer(n.ad, k, "END"); } }, "■") : "",
						p.tur === "secenek" || p.tur === "kosul" ? el("button", { class: "mini", title: "Bu çıkışı sil", onclick: (ev) => { ev.stopPropagation(); this.anlikVe(() => C.portSil(this.belge, n, p, this.ayar())); } }, "×") : ""),
					el("span", { class: "nokta", title: "Sürükle ve bırak ya da tıkla" }));
				pe.querySelector(".nokta").addEventListener("pointerdown", (ev) => this.baglantiBaslat(ev, n, k));
				portlar.append(pe);
			});
			e.append(portlar);
			e.append(el("div", { class: "d-ekle" },
				el("button", { class: "mini", disabled: !["git", "akis", "secenek"].includes(n.bitis), onclick: (ev) => { ev.stopPropagation(); this.secenekEkleOdakla(n.ad); } }, "+ seçenek"),
				el("button", { class: "mini", disabled: !["git", "akis", "kosul"].includes(n.bitis), onclick: (ev) => { ev.stopPropagation(); this.anlikVe(() => C.kosulEkle(this.belge, n, this.ayar(), this.ayar().degisken_oneki + ".olay")); } }, "+ koşul")));
			e.addEventListener("pointerdown", (ev) => { if (!ev.target.closest("button, .nokta")) this.sec(ad); });
			// Düz sürükleme tuvali kaydırır; düğümü taşımak için Shift basılı tutulur
			e.addEventListener("pointerdown", (ev) => { if (ev.button === 0 && ev.shiftKey && !ev.target.closest("button, .nokta, input, select")) { ev.stopPropagation(); this.tasi(ev, ad); } });
			return e;
		}

		satirOzeti(x, d) {
			const s = x.s;
			let ic;
			const zar = s.rast ? el("small", { class: "degisen-isaret" }, t("(rastgele)") + " ") : "";
			if (s.tur === "konusma") ic = [zar, el("b", null, s.ad + ": "), temizle(s.metin) || "…"];
			else if (s.tur === "anlatici") ic = [zar, el("i", null, temizle(s.metin) || "…")];
			else if (s.tur === "cagir") ic = ["↪ " + this.hedefYazisi(s.hedef)];
			else if (s.tur === "secenek") ic = ["↳ " + temizle(s.metin)];
			else if (s.tur === "kosul") ic = [s.kosulTur === "else" ? t("Değilse") : t("Eğer {kosul}", { kosul: this.kosulYazisi(s.kosul) })];
			else if (s.tur === "git") ic = ["→ " + this.hedefYazisi(s.hedef)];
			else ic = [s.ham.trim()];
			return el("div", { class: "d-satir t-" + s.tur, style: d ? `padding-left:${d * 10}px` : "" }, ...ic);
		}

		yerlestir() {
			const g = this.graf;
			const eksik = g.dugumler.filter((n) => !this.konum[n.ad || ""]);
			if (!eksik.length) return;
			const boy = (n) => { const e = this.dugumKap.querySelector(ss(n.ad)); return e ? e.offsetHeight : 140; };
			const aralik = GENISLIK + 50;
			if (Object.keys(this.konum).length) {
				for (const n of eksik) {
					const kaynak = g.dugumler.find((x) => this.konum[x.ad || ""] && x.portlar.some((p) => p.hedef === n.ad));
					let yer;
					if (kaynak) { const k = this.konum[kaynak.ad || ""]; yer = { x: k.x, y: k.y + boy(kaynak) + 80 }; }
					else { const ks = Object.values(this.konum); yer = { x: Math.min(...ks.map((k) => k.x)), y: Math.max(...ks.map((k) => k.y)) + 240 }; }
					while (Object.values(this.konum).some((k) => Math.abs(k.x - yer.x) < aralik - 10 && Math.abs(k.y - yer.y) < 110)) yer.x += aralik;
					this.konum[n.ad || ""] = yer;
				}
				return;
			}
			// Katman katman: başlangıçtan aşağı doğru
			const katman = new Map(), sira = [], kuyruk = [];
			const isle = () => {
				while (kuyruk.length) {
					const n = kuyruk.shift(); sira.push(n);
					for (const p of [...n.portlar, ...n.icBaglantilar]) { const h = g.adlar.get(p.hedef); if (h && !katman.has(h)) { katman.set(h, katman.get(n) + 1); kuyruk.push(h); } }
				}
			};
			const kokler = g.dugumler.filter((n) => n.gelen === 0);
			for (const r of (kokler.length ? kokler : g.dugumler.slice(0, 1))) if (!katman.has(r)) { katman.set(r, 0); kuyruk.push(r); isle(); }
			for (const n of g.dugumler) if (!katman.has(n)) { katman.set(n, 0); kuyruk.push(n); isle(); }
			const katmanlar = [];
			for (const n of sira) (katmanlar[katman.get(n)] = katmanlar[katman.get(n)] || []).push(n);
			const enGenis = Math.max(...katmanlar.map((k) => (k ? k.length : 0)));
			let y = 0;
			for (const l of katmanlar) {
				if (!l) continue;
				const bas = ((enGenis - l.length) * aralik) / 2;
				let uzun = 0;
				l.forEach((n, j) => { this.konum[n.ad || ""] = { x: bas + j * aralik, y }; uzun = Math.max(uzun, boy(n)); });
				y += uzun + 80;
			}
		}

		nokta(e) {
			const r = e.getBoundingClientRect(), tv = this.tuval.getBoundingClientRect(), c = this.kamera;
			return { x: (r.left + r.width / 2 - tv.left - c.x) / c.z, y: (r.top + r.height / 2 - tv.top - c.y) / c.z };
		}

		egri(a, b, sinif) {
			const p = document.createElementNS("http://www.w3.org/2000/svg", "path");
			const dy = b.y < a.y + 10 ? 130 : Math.max(36, (b.y - a.y) / 2);
			p.setAttribute("d", `M${a.x},${a.y} C${a.x},${a.y + dy} ${b.x},${b.y - dy} ${b.x},${b.y}`);
			p.setAttribute("class", sinif || "");
			return p;
		}

		cizgiler() {
			this.svg.innerHTML = "";
			for (const n of this.graf.dugumler) {
				const e = this.dugumKap.querySelector(ss(n.ad));
				n.portlar.forEach((p, k) => {
					const h = this.graf.adlar.get(p.hedef);
					const he = h && this.dugumKap.querySelector(ss(h.ad) + " .giris");
					const pe = e.querySelector(`.port[data-k="${k}"] .nokta`);
					if (he && pe) this.svg.append(this.egri(this.nokta(pe), this.nokta(he), "port-" + p.tur + (p.ortuk ? " kesik" : "")));
				});
				for (const ic of n.icBaglantilar) {
					const h = this.graf.adlar.get(ic.hedef);
					const he = h && this.dugumKap.querySelector(ss(h.ad) + " .giris");
					if (he) this.svg.append(this.egri(this.nokta(e.querySelector(".d-govde")), this.nokta(he), "ic kesik"));
				}
			}
		}

		kamerayiUygula() {
			const c = this.kamera;
			this.ic.style.transform = `translate(${c.x}px, ${c.y}px) scale(${c.z})`;
			this.tuval.style.backgroundPosition = `${c.x}px ${c.y}px`;
			this.tuval.style.backgroundSize = `${20 * c.z}px ${20 * c.z}px`;
		}

		sigdir() {
			const ks = Object.values(this.konum);
			const tv = this.tuval;
			if (!ks.length || !tv.clientWidth) return;
			const minX = Math.min(...ks.map((k) => k.x)), maxX = Math.max(...ks.map((k) => k.x)) + GENISLIK, minY = Math.min(...ks.map((k) => k.y));
			let maxY = minY + 100;
			this.dugumKap.querySelectorAll(".dugum").forEach((e) => (maxY = Math.max(maxY, parseFloat(e.style.top) + e.offsetHeight)));
			const z = Math.min(1, Math.max(0.3, Math.min((tv.clientWidth - 40) / (maxX - minX), (tv.clientHeight - 68 - this.ipucu.offsetHeight) / (maxY - minY + 20))));
			this.kamera = { z, x: (tv.clientWidth - (maxX - minX) * z) / 2 - minX * z, y: 56 - minY * z };
			this.kamerayiUygula();
		}

		yakinlas(kat, mx, my) {
			const tv = this.tuval.getBoundingClientRect(), c = this.kamera;
			const z = Math.min(2, Math.max(0.25, c.z * kat));
			const px = (mx - tv.left - c.x) / c.z, py = (my - tv.top - c.y) / c.z;
			c.z = z; c.x = mx - tv.left - px * z; c.y = my - tv.top - py * z;
			this.kamerayiUygula();
		}

		tuvalOlaylari() {
			this.tuval.addEventListener("pointerdown", (ev) => {
				if (ev.button !== 0 && ev.button !== 1) return;
				if (ev.target.closest(".tuval-araclari, button, .nokta, input, select")) return;
				ev.preventDefault();
				getSelection().removeAllRanges();
				// İmleç kâğıtta ya da bir kutuda kalmasın: Ctrl+C, Ctrl+V ve Delete artık düğüm içindir
				if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur();
				const b ={ x: ev.clientX, y: ev.clientY, cx: this.kamera.x, cy: this.kamera.y };
				this.tuval.classList.add("kayiyor");
				const h = (m) => { this.kamera.x = b.cx + m.clientX - b.x; this.kamera.y = b.cy + m.clientY - b.y; this.kamerayiUygula(); };
				const bit = () => { this.tuval.classList.remove("kayiyor"); removeEventListener("pointermove", h); removeEventListener("pointerup", bit); };
				addEventListener("pointermove", h); addEventListener("pointerup", bit);
			});
			this.tuval.addEventListener("wheel", (ev) => { if (ev.target.closest(".dugum-menu")) return; ev.preventDefault(); this.yakinlas(ev.deltaY < 0 ? 1.12 : 1 / 1.12, ev.clientX, ev.clientY); }, { passive: false });
			new ResizeObserver(() => { if (this.graf) this.cizgiler(); }).observe(this.tuval);
			this.jestKur();
		}

		/** Tuvaldeki nokta (yakınlaştırmadan bağımsız). */
		tuvalNoktasi(m) {
			const tv = this.tuval.getBoundingClientRect(), c = this.kamera;
			return { x: (m.clientX - tv.left - c.x) / c.z, y: (m.clientY - tv.top - c.y) / c.z };
		}

		/** Ayarlardaki fare kısayolları: tıklama, çift tıklama, basılı tutup sürükleme. Düz sol tık ayrılmıştır. */
		jestKur() {
			const K = window.Kisayollar;
			this.tuval.addEventListener("contextmenu", (e) => e.preventDefault());
			this.tuval.addEventListener("pointerdown", (ev) => {
				if (ev.button === 0 && !ev.ctrlKey && !ev.metaKey && !ev.altKey && !ev.shiftKey) return;
				if (ev.target.closest(".tuval-araclari, .nokta, button, input, select")) return;
				const dEl = ev.target.closest(".dugum");
				const hedef = dEl ? "dugum" : "bosluk";
				const ad = K.fareAdi(ev);
				const tik = K.bul("tik", ad, hedef), sur = K.bul("surukle", ad, hedef);
				if (!tik && !sur) return;
				ev.preventDefault(); ev.stopPropagation();
				const kaynak = dEl ? dEl.dataset.ad : null;
				const bas = { x: ev.clientX, y: ev.clientY };
				const cikis = dEl && this.nokta(dEl.querySelector(".d-portlar") || dEl);
				let surukleniyor = false, gecici = null;
				const temizle_ = () => { if (gecici) gecici.remove(); gecici = null; this.dugumKap.querySelectorAll(".hedef").forEach((x) => x.classList.remove("hedef")); };
				const hareket = (m) => {
					if (!surukleniyor && sur && Math.hypot(m.clientX - bas.x, m.clientY - bas.y) > 6) surukleniyor = true;
					if (!surukleniyor) return;
					temizle_();
					if (cikis) { gecici = this.egri(cikis, this.tuvalNoktasi(m), "gecici"); this.svg.append(gecici); }
					const u = document.elementFromPoint(m.clientX, m.clientY), d = u && u.closest(".dugum");
					if (d && d !== dEl) d.classList.add("hedef");
				};
				const birak = (m) => {
					removeEventListener("pointermove", hareket); removeEventListener("pointerup", birak);
					temizle_();
					const u = document.elementFromPoint(m.clientX, m.clientY), d = u && u.closest(".dugum");
					if (surukleniyor) this.eylemCalistir(sur.id, { dugum: kaynak, hedefDugum: d ? d.dataset.ad : null, nokta: this.tuvalNoktasi(m) });
					else if (tik) this.eylemCalistir(tik.id, { dugum: kaynak, nokta: this.tuvalNoktasi(m), ekran: { x: m.clientX, y: m.clientY } });
				};
				addEventListener("pointermove", hareket); addEventListener("pointerup", birak);
			}, true);
			// Sağ ve orta düğmede tarayıcı çift tıklamayı bildirmez: aynı yere kısa arayla iki tıklama sayılır
			let basilan = null, onceki = null;
			this.tuval.addEventListener("pointerdown", (ev) => { basilan = ev.button === 0 ? null : { x: ev.clientX, y: ev.clientY }; if (ev.button === 0) onceki = null; }, true);
			this.tuval.addEventListener("pointerup", (ev) => {
				if (!basilan || ev.button === 0) return;
				const suruklendi = Math.hypot(ev.clientX - basilan.x, ev.clientY - basilan.y) > 6;
				basilan = null;
				if (suruklendi || ev.target.closest(".tuval-araclari, .dugum-menu, button, .nokta, input, select")) { onceki = null; return; }
				const cift = onceki && onceki.dugme === ev.button && ev.timeStamp - onceki.zaman < 500 && Math.hypot(ev.clientX - onceki.x, ev.clientY - onceki.y) < 8;
				onceki = cift ? null : { dugme: ev.button, zaman: ev.timeStamp, x: ev.clientX, y: ev.clientY };
				if (!cift) return;
				const dEl = ev.target.closest(".dugum");
				const e = K.bul("tik", K.fareAdi(ev, true), dEl ? "dugum" : "bosluk");
				if (e) this.eylemCalistir(e.id, { dugum: dEl ? dEl.dataset.ad : null, nokta: this.tuvalNoktasi(ev), ekran: { x: ev.clientX, y: ev.clientY } });
			});
			this.tuval.addEventListener("dblclick", (ev) => {
				if (ev.target.closest(".tuval-araclari, button, .nokta, input, select")) return;
				const dEl = ev.target.closest(".dugum");
				const e = K.bul("tik", K.fareAdi(ev, true), dEl ? "dugum" : "bosluk");
				if (!e) return;
				ev.preventDefault();
				this.eylemCalistir(e.id, { dugum: dEl ? dEl.dataset.ad : null, nokta: this.tuvalNoktasi(ev), ekran: { x: ev.clientX, y: ev.clientY } });
			});
		}

		/** Kısayollarla tetiklenen eylemler (klavyeden gelenlerde b boş olabilir). */
		eylemCalistir(id, b = {}) {
			if (id === "dugum-menu") return this.dugumMenusu(b.nokta, b.ekran);
			if (!this.belge && id === "dugum-yapistir" && pano) this.o.diyalogEkle(); // yeni diyaloğun boş düğümü dolar
			if (!this.belge) return id === "bosluk-yeni" || id === "dugum-yeni" ? this.o.diyalogEkle() : undefined;
			switch (id) {
				case "bagli-dugum": return this.bagliDugum(b.dugum, b.hedefDugum, b.nokta);
				case "dugum-cogalt": return b.dugum !== null && b.dugum !== undefined && this.cogalt(b.dugum);
				case "dugumden-dene": if (b.dugum === null || b.dugum === undefined) return; this.sec(b.dugum); return this.oynatBaslat(b.dugum);
				case "bosluk-yeni": return this.yeniDugum({ x: b.nokta.x - GENISLIK / 2, y: b.nokta.y });
				case "dugum-yeni": return this.yeniDugum();
				case "dugum-sil": return this.secili && this.dugumSil(this.secili);
				case "dugum-kopyala": return this.kopyala(false);
				case "dugum-kopyala-devam": return this.kopyala(true);
				case "dugum-yapistir": return this.yapistir();
				case "dene": return this.secili !== null && this.oynatBaslat(this.secili || "");
				case "sigdir": return this.sigdir();
			}
		}

		/** Boşlukta açılan menü: hangi tür düğüm? Seçilince düğüm o noktada açılır, imleç doldurulacak yere gelir. */
		dugumMenusu(nokta, ekran) {
			this.menuKapat();
			const TURLER = [
				["konusma", "Konuşma", "biri konuşur"],
				["anlatici", "Anlatıcı", "konuşanı olmayan yazı"],
				["secenek", "Seçenekli", "oyuncu cevap seçer"],
				["kosul", "Koşullu", "Eğer … olduysa / Değilse"],
				["olay", "Olay", "oyun bir şeyi hatırlar"],
				["rastgele", "Rastgele cümle", "birkaç cümle yazarsın, oyuncu her konuştuğunda oyun içlerinden birini rastgele söyler"],
				["giris", "Giriş", "bir nesneye bakınca, biriyle konuşunca"],
				...(this.ayar().komutlar.length ? [["komut", "Komut", "yürü, bak, bekle…"]] : []),
			];
			const sec = (tur) => { this.menuKapat(); this.turluDugum(tur, nokta); };
			const menu = el("div", { class: "dugum-menu", role: "menu", "aria-label": t("Yeni düğüm") }, ...TURLER.map(([tur, ad, aciklama], i) =>
				el("button", { role: "menuitem", "data-tur": tur, onclick: () => sec(tur) }, el("kbd", null, String(i + 1)), el("b", null, t(ad)), el("small", null, t(aciklama)))));
			this.tuval.append(menu);
			const tv = this.tuval.getBoundingClientRect();
			menu.style.left = Math.max(4, Math.min(ekran.x - tv.left, tv.width - menu.offsetWidth - 4)) + "px";
			menu.style.top = Math.max(4, Math.min(ekran.y - tv.top, tv.height - menu.offsetHeight - 4)) + "px";
			const dugmeler = [...menu.children];
			const disari = (e) => { if (!menu.contains(e.target)) this.menuKapat(); };
			const tus = (e) => {
				const i = dugmeler.indexOf(document.activeElement);
				if (e.key === "Escape") this.menuKapat();
				else if (e.key === "ArrowDown" || e.key === "ArrowUp") dugmeler[(i + (e.key === "ArrowDown" ? 1 : -1) + dugmeler.length) % dugmeler.length].focus();
				else if (/^[1-9]$/.test(e.key) && dugmeler[e.key - 1]) dugmeler[e.key - 1].click();
				else return;
				e.preventDefault(); e.stopPropagation();
			};
			document.addEventListener("pointerdown", disari, true);
			document.addEventListener("keydown", tus, true);
			this.menuKapat = () => {
				document.removeEventListener("pointerdown", disari, true);
				document.removeEventListener("keydown", tus, true);
				menu.remove();
				delete this.menuKapat; // sınıftaki boş hâline döner
			};
			dugmeler[0].focus();
		}
		menuKapat() { /* açık menü yok */ }

		/** Seçilen türde yeni düğüm. Diyalog yoksa önce diyalog başlatılır. Tek ↶ ile geri gelir. */
		turluDugum(tur, nokta) {
			let ad;
			if (this.belge) ad = this.yeniDugum({ x: nokta.x - GENISLIK / 2, y: nokta.y });
			else {
				this.o.diyalogEkle();
				if (!this.belge) return;
				ad = this.secili;
			}
			const ayar = this.ayar(), L = this.belge.satirlar;
			const dugum = () => C.grafKur(this.belge).adlar.get(ad);
			let i = dugum().bas + 1;
			const Y = (t_, a) => C.yeniSatir(t_, a, 0, ayar);
			// Yeni diyaloğun ilk düğümünde (konuşan yoksa) henüz satır yoktur
			if (!["konusma", "anlatici"].includes((L[i] || {}).tur)) C.satirEkle(this.belge, i, [Y("anlatici", { metin: "" })]);
			const kisi = L[i].tur === "konusma" ? L[i].ad : "";
			let odak = `.satir-duzen[data-i="${i}"] input.metin`;
			switch (tur) {
				case "konusma": if (!kisi) odak = `.satir-duzen[data-i="${i}"] input.kim`; break;
				case "anlatici": if (kisi) C.turDegistir(L[i], "anlatici", { metin: "" }); break;
				case "secenek": C.secenekEkle(this.belge, dugum(), ayar); break;
				case "kosul": C.satirSil(this.belge, i); C.kosulEkle(this.belge, dugum(), ayar, ayar.degisken_oneki + ".olay"); odak = ".t-kosul input.olay-girdi"; break;
				case "olay": C.satirSil(this.belge, i); C.satirEkle(this.belge, i, [Y("degisken", { ad: "", deger: "true" })]); odak = ".t-degisken input.olay-girdi"; break;
				case "rastgele": C.satirGuncelle(L[i], { rast: "1" }); C.satirEkle(this.belge, i + 1, [Y(L[i].tur, Object.assign(kisi ? { ad: kisi, ifade: "" } : {}, { metin: "", rast: "1" }))]); break;
				case "giris": odak = ".giris-girdi"; break;
				case "komut": C.satirSil(this.belge, i); C.satirEkle(this.belge, i, [Y("komut", { ad: ayar.komutlar[0].ad, argumanlar: this.varsayilanArgumanlar(ayar.komutlar[0]) })]); odak = ".t-komut select"; break;
			}
			this.secili = ad;
			this.ciz(); this.duzenCiz(); this.degisti();
			const g = this.duzen.querySelector(odak);
			if (g) { g.focus(); if (tur === "kosul") g.select(); }
			return ad;
		}

		/** Düğümden sürükleyip bırakınca: bir düğüme bırakıldıysa ona, boşluğa bırakıldıysa orada açılan yeni düğüme bağla. */
		bagliDugum(kaynak, hedefAd, nokta) {
			const bul = () => C.grafKur(this.belge).dugumler.find((x) => (x.ad || "") === (kaynak || ""));
			const n = bul();
			if (!n || !n.ad) return;
			if (!["git", "akis", "secenek"].includes(n.bitis)) { this.o.bildir(t("Koşullu bir düğümü bağlamak için çıkışındaki noktayı sürükle.")); return; }
			if (hedefAd) {
				if (hedefAd === kaynak) return;
				return this.anlikVe(() => this.baglaIc(n, hedefAd));
			}
			const ad = this.yeniDugum({ x: nokta.x - GENISLIK / 2, y: nokta.y });
			this.baglaIc(bul(), ad);
			this.secili = ad;
			this.ciz(); this.duzenCiz(); this.degisti();
		}

		/** Düğümün sonuna bağlantı: tek çıkışlıysa onu, seçenekliyse yeni bir seçenek ekleyip onu bağlar. */
		baglaIc(n, hedef) {
			if (n.bitis === "secenek") {
				C.secenekEkle(this.belge, n, this.ayar());
				const n2 = C.grafKur(this.belge).dugumler.find((x) => x.ad === n.ad);
				C.hedefAyarla(this.belge, n2, n2.portlar[n2.portlar.length - 1], hedef, this.ayar());
			} else C.hedefAyarla(this.belge, n, n.portlar[0], hedef, this.ayar());
		}

		/** Düğümün kopyası: aynı satırlar, yeni bir ad, biraz yanında. Çıkışları da aynı yerlere bağlı. */
		cogalt(ad) {
			const n = C.grafKur(this.belge).adlar.get(ad);
			if (!n) return;
			this.anlik();
			const L = this.belge.satirlar;
			let son = n.son;
			while (son > n.bas + 1 && L[son - 1].tur === "bos") son--;
			const mevcut = new Set(C.basliklar(this.belge));
			let yeni = ad + "_kopya", k = 2;
			while (mevcut.has(yeni)) yeni = ad + "_kopya_" + k++;
			// Kopyanın satırları yeni satırlardır: çeviri kimlikleri taşınmaz
			const kopya = L.slice(n.bas + 1, son).map((s) => { const c = C.satirCozumle(C.satirMetni(s).replace(KIMLIK_RE, ""), this.ayar()); c.sonu = ""; return c; });
			const Y = (tur, a, g) => C.yeniSatir(tur, a, g, this.ayar());
			C.satirEkle(this.belge, L.length, [Y("bos", {}, 0), Y("baslik", { ad: yeni }, 0), ...kopya]);
			const k0 = this.konum[ad];
			if (k0) this.konum[yeni] = { x: k0.x + 50, y: k0.y + 50 };
			this.secili = yeni;
			this.ciz(); this.duzenCiz(); this.degisti();
		}

		tusYazisi(id) { const K = window.Kisayollar; return K.goster(K.al(id), "tus"); }

		/** Seçili düğümü (istenirse devamıyla) kopyalar. */
		kopyala(devamiyla) {
			if (this.secili === null) return;
			const parca = window.Kopya.kopyala(this.metin(), this.secili, this.ayar(), devamiyla);
			if (!parca) return;
			const k0 = this.konum[this.secili || ""];
			const yerler = parca.dugumler.map((x) => {
				const k = this.konum[x.ad] || k0, e = this.dugumKap.querySelector(ss(x.ad));
				return { dx: k.x - k0.x, dy: k.y - k0.y, boy: e ? e.offsetHeight : 140 };
			});
			pano = { parca, diyalog: this.bolum.id, yerler };
			const ad = this.secili || t("(adsız)"), tus = this.tusYazisi("dugum-yapistir");
			this.o.bildir(parca.dugumler.length > 1 ? t("“{ad}” ve devamı kopyalandı ({n} düğüm). Yapıştır: {tus}", { ad, n: parca.dugumler.length, tus })
				: t("“{ad}” kopyalandı. Yapıştır: {tus}", { ad, tus }) + (parca.devamiVar && !devamiyla ? " · " + t("Devamıyla kopyala: {tus}", { tus: this.tusYazisi("dugum-kopyala-devam") }) : ""));
		}

		/** Kopyayı yapıştırır: seçili düğüm boşsa onun içine, değilse yanına. Tek ↶ ile geri gelir. */
		yapistir() {
			if (!pano) return this.o.bildir(t("Önce bir düğüme tıklayıp {tus} ile kopyala.", { tus: this.tusYazisi("dugum-kopyala") }));
			const { parca, diyalog, yerler } = pano, ayniDiyalog = diyalog === this.bolum.id;
			const kaynakAd = parca.dugumler[0].ad;
			const n = C.grafKur(this.belge).adlar.get(this.secili);
			const doldur = window.Kopya.bosMu(this.belge, n) && !(ayniDiyalog && n.ad === kaynakAd) ? n.ad : null;
			this.anlik();
			// Cümlesi boş "Ada:" satırının konuşma sayılması için konuşanlar bu belgede de bilinmeli
			if (this.o.karakterEkle) for (const k of parca.kisiler) this.o.karakterEkle(k);
			const r = window.Kopya.yapistir(this.metin(), parca, this.ayar(), { doldur, ayniDiyalog, kullanilan: C.degiskenleriBul(this.o.tumMetin(), this.ayar()) });
			const boylar = new Map([...this.dugumKap.querySelectorAll(".dugum")].map((e) => [e.dataset.ad, e.offsetHeight]));
			this.belge = this.oku(r.metin);

			// Yer: kopyalar birbirine göre aynı dizilişte, var olan düğümlerin üstüne binmeden
			const kx = yerler.map((y) => y.dx);
			let bas;
			if (doldur) bas = { ...this.konum[doldur] };
			else {
				const k = this.konum[ayniDiyalog && this.konum[kaynakAd] ? kaynakAd : this.secili || ""] || { x: 0, y: 0 };
				bas = { x: k.x - Math.min(...kx) + (ayniDiyalog ? Math.max(...kx) : 0) + GENISLIK + 50, y: k.y };
			}
			const oteki = Object.entries(this.konum), ilk = doldur ? 1 : 0;
			const cakisir = (kay) => yerler.slice(ilk).some((y) => oteki.some(([ad, k]) => {
				const ust = bas.y + y.dy, boy = ad === doldur ? yerler[0].boy : boylar.get(ad) || 140;
				return Math.abs(k.x - (bas.x + y.dx + kay)) < GENISLIK + 20 && ust < k.y + boy + 20 && k.y < ust + y.boy + 20;
			}));
			let kay = 0;
			while (kay < 20000 && cakisir(kay)) kay += GENISLIK + 50;
			r.adlar.forEach((ad, i) => { if (i >= ilk) this.konum[ad] = { x: bas.x + yerler[i].dx + kay, y: bas.y + yerler[i].dy }; });

			this.secili = r.adlar[0];
			this.ciz(); this.duzenCiz(); this.degisti();
			const v = this.tuval.getBoundingClientRect(), elemanlar = r.adlar.map((ad) => this.dugumKap.querySelector(ss(ad)));
			if (elemanlar.some((e) => { const k = e.getBoundingClientRect(); return k.left < v.left || k.right > v.right || k.top < v.top || k.bottom > v.bottom; })) this.sigdir();
			for (const e of elemanlar) e.classList.add("yapisti");
			this.o.bildir((doldur ? t("Kopya “{ad}” düğümünün içine yapıştırıldı.", { ad: doldur }) : t("Kopya eklendi: “{ad}”. Bağlamak için bir düğümün noktasından ona sürükle.", { ad: r.adlar[0] }))
				+ (r.kopan ? " " + t("{n} bağlantının gittiği düğüm burada yok; konuşma orada biter.", { n: r.kopan }) : ""));
		}

		tasi(ev, ad) {
			ev.preventDefault();
			const b = { x: ev.clientX, y: ev.clientY, k: { ...this.konum[ad] } };
			const e = this.dugumKap.querySelector(ss(ad));
			const h = (m) => {
				const k = this.konum[ad];
				k.x = b.k.x + (m.clientX - b.x) / this.kamera.z; k.y = b.k.y + (m.clientY - b.y) / this.kamera.z;
				e.style.left = k.x + "px"; e.style.top = k.y + "px";
				this.cizgiler();
			};
			const bit = () => { removeEventListener("pointermove", h); removeEventListener("pointerup", bit); this.degisti(false); };
			addEventListener("pointermove", h); addEventListener("pointerup", bit);
		}

		baglantiBaslat(ev, n, k) {
			ev.preventDefault(); ev.stopPropagation();
			const a = this.nokta(ev.target);
			let gecici = null;
			const tn = (m) => { const tv = this.tuval.getBoundingClientRect(), c = this.kamera; return { x: (m.clientX - tv.left - c.x) / c.z, y: (m.clientY - tv.top - c.y) / c.z }; };
			const alt = (m) => { const u = document.elementFromPoint(m.clientX, m.clientY); return { u, d: u && u.closest(".dugum") }; };
			const h = (m) => {
				if (gecici) gecici.remove();
				gecici = this.egri(a, tn(m), "gecici");
				this.svg.append(gecici);
				this.dugumKap.querySelectorAll(".hedef").forEach((x) => x.classList.remove("hedef"));
				const { d } = alt(m);
				if (d) d.classList.add("hedef");
			};
			const bit = (m) => {
				removeEventListener("pointermove", h); removeEventListener("pointerup", bit);
				if (gecici) gecici.remove();
				this.dugumKap.querySelectorAll(".hedef").forEach((x) => x.classList.remove("hedef"));
				const { u, d } = alt(m);
				if (Math.hypot(m.clientX - ev.clientX, m.clientY - ev.clientY) < 5) return this.cikisaGit(n.ad, k);
				if (d && d.dataset.ad) this.hedefVer(n.ad, k, d.dataset.ad);
				else if (u && this.tuval.contains(u) && !u.closest(".tuval-araclari") && Math.hypot(m.clientX - ev.clientX, m.clientY - ev.clientY) > 20) {
					const y = tn(m);
					this.yeniDugum({ x: y.x - GENISLIK / 2, y: y.y }, n.ad, k);
				}
			};
			addEventListener("pointermove", h); addEventListener("pointerup", bit);
		}

		// --- Düzenleme --------------------------------------------------------------

		anlikVe(fn) {
			this.anlik();
			fn();
			this.ciz(); this.duzenCiz(); this.degisti();
		}

		hedefVer(ad, k, hedef) {
			const n = this.graf.dugumler.find((x) => (x.ad || "") === (ad || ""));
			if (!n || !n.portlar[k]) return;
			this.anlikVe(() => C.hedefAyarla(this.belge, n, n.portlar[k], hedef, this.ayar()));
		}

		/** Başka diyalogdaki hedef: { id, ad, dugum } ya da null. */
		capraz(hedef) { const b = this.ayar().caprazBul; return b && String(hedef || "").includes("/") ? b(hedef) : null; }
		hedefYazisi(hedef) { const c = this.capraz(hedef); return c ? c.ad : hedef; }

		/** Çıkışın gittiği yeri açar; konuşma orada bitiyorsa bağlı yeni bir düğüm açar ("Devamını yaz"). */
		cikisaGit(ad, k) {
			const n = this.graf.dugumler.find((x) => (x.ad || "") === (ad || "")), p = n && n.portlar[k];
			if (!p) return;
			if (this.graf.adlar.has(p.hedef)) return this.gorunurSec(p.hedef);
			if (this.capraz(p.hedef)) return this.o.caprazAc(p.hedef);
			this.yeniDugum("oto", ad, k);
			this.gorunurSec(this.secili, true);
		}

		/** Düğümü seçer; tuvalde görünmüyorsa hepsini gösterecek kadar uzaklaşır. */
		gorunurSec(ad, odakla) {
			this.sec(ad);
			const e = this.dugumKap.querySelector(ss(ad));
			if (e) { const r = e.getBoundingClientRect(), v = this.tuval.getBoundingClientRect(); if (r.left < v.left || r.right > v.right || r.top < v.top || r.bottom > v.bottom) this.sigdir(); }
			if (odakla) this.satiraOdaklan();
		}

		/** Satırın yazı kutusuna odaklanır (i verilmezse ilk yazı kutusu). */
		satiraOdaklan(i) {
			const g = this.duzen.querySelector(i === undefined ? "input.metin" : `.satir-duzen[data-i="${i}"] input.metin`);
			if (g) { g.focus(); g.setSelectionRange(g.value.length, g.value.length); }
		}

		/** Satır ekler ve imleci onun yazısına koyar. */
		satirEkleOdakla(yer, satir) {
			this._yazarken = false;
			this.anlikVe(() => C.satirEkle(this.belge, yer, [satir]));
			this.satiraOdaklan(yer);
		}

		/** Seçenek ekler; imleç yazısı boş olan ilk seçeneğe gider. */
		secenekEkleOdakla(ad) {
			const n = C.grafKur(this.belge).dugumler.find((x) => (x.ad || "") === (ad || ""));
			if (!n) return;
			this.secili = ad || "";
			this.anlikVe(() => C.secenekEkle(this.belge, n, this.ayar()));
			const g = [...this.duzen.querySelectorAll(".t-secenek input.metin")].find((x) => !x.value.trim());
			if (g) g.focus();
		}

		/** Gidilebilecek yerlerin listesi: bu diyaloğun düğümleri ve öteki diyaloglar. */
		hedefSecimi(simdiki, bitis) {
			const diger = this.o.digerDiyaloglar ? this.o.digerDiyaloglar() : [];
			const sel = el("select", null, bitis ? el("option", { value: "END" }, "Konuşma biter") : null, ...C.basliklar(this.belge).map((b) => el("option", { value: b }, "→ " + b)));
			if (diger.length) sel.append(el("optgroup", { label: t("Başka diyalog") }, ...diger.map((x) => el("option", { value: x.hedef }, "→ " + x.ad))));
			if (![...sel.options].some((o) => o.value === simdiki)) sel.append(el("option", { value: simdiki }, "→ " + this.hedefYazisi(simdiki)));
			sel.value = simdiki;
			return sel;
		}

		/** Satırın konuşanını değiştirir: boş ad = anlatıcı. */
		konusaniAyarla(s, v) {
			this.anlik();
			if (!v) { if (s.tur === "konusma") C.turDegistir(s, "anlatici", { metin: s.metin }); }
			else if (s.tur === "anlatici") C.turDegistir(s, "konusma", { ad: v, ifade: "", metin: s.metin });
			else C.satirGuncelle(s, { ad: v });
			this.ciz(); this.duzenCiz(); this.degisti();
		}

		/** Konuşan listesini açar; seçilince satıra yazar ve imleci cümlenin sonuna koyar. */
		karakterSec(girdi, s, i) {
			const sayilar = {};
			for (const x of this.belge.satirlar) if (x.tur === "konusma") sayilar[x.ad] = (sayilar[x.ad] || 0) + 1;
			window.KarakterSecici.ac(girdi, {
				adlar: this.o.karakterler(),
				sayilar,
				simdiki: s.tur === "konusma" ? s.ad : "",
				anlatici: t("anlatıcı"),
				t,
				secilince: (ad) => {
					if (ad && this.o.karakterEkle) this.o.karakterEkle(ad);
					const ayni = (s.tur === "konusma" ? s.ad : "") === ad;
					if (!ayni) this.konusaniAyarla(s, ad);
					const g = this.duzen.querySelector(`.satir-duzen[data-i="${i}"] input.metin`);
					if (g) { g.focus(); g.setSelectionRange(g.value.length, g.value.length); }
				},
			});
		}

		sonKarakter() {
			const L = this.belge.satirlar;
			for (let i = L.length - 1; i >= 0; i--) if (L[i].tur === "konusma") return L[i].ad;
			return (this.o.karakterler()[0]) || "";
		}

		yeniDugum(yer, kaynakAd, kaynakPort) {
			if (!this.belge) return;
			this.anlik();
			const karakter = this.sonKarakter();
			const ad = C.dugumEkle(this.belge, this.ayar(), "dal_1", karakter || t("Kişi"));
			if (!karakter) {
				// Karakter yoksa anlatıcı satırıyla başla
				const g = C.grafKur(this.belge), n = g.adlar.get(ad);
				const s = this.belge.satirlar[n.bas + 1];
				C.turDegistir(s, "anlatici", { metin: "" });
			}
			if (yer === "oto") delete this.konum[ad]; // kaynağının altına kendiliğinden yerleşir
			else if (!yer) { const tv = this.tuval, c = this.kamera; yer = { x: (tv.clientWidth / 2 - c.x) / c.z - GENISLIK / 2, y: (tv.clientHeight / 3 - c.y) / c.z }; }
			if (yer !== "oto") this.konum[ad] = yer;
			if (kaynakAd !== undefined) {
				const g = C.grafKur(this.belge);
				const n = g.dugumler.find((x) => (x.ad || "") === (kaynakAd || ""));
				if (n && n.portlar[kaynakPort]) C.hedefAyarla(this.belge, n, n.portlar[kaynakPort], ad, this.ayar());
			}
			this.secili = ad;
			this.ciz(); this.duzenCiz(); this.degisti();
			const g = this.duzen.querySelector("input.metin");
			if (g) g.focus();
			return ad;
		}

		dugumSil(ad) {
			if (!confirm(`“${ad}” düğümü silinsin mi? Buraya gelen bağlantılar boşta kalır.`)) return;
			this.anlikVe(() => {
				// Üstteki düğüm buraya kendiliğinden akıyorsa, silinince alttakine akmasın: orada bitsin
				const sira = C.grafKur(this.belge).dugumler, k = sira.findIndex((x) => x.ad === ad), once = sira[k - 1];
				if (once) for (let i = 0; i < 20; i++) {
					const o = C.grafKur(this.belge).dugumler[k - 1], p = o.portlar.find((x) => x.ortuk && x.hedef === ad);
					if (!p) break;
					C.hedefAyarla(this.belge, o, p, "END", this.ayar());
				}
				const n = C.grafKur(this.belge).dugumler.find((x) => x.ad === ad);
				C.blokSil(this.belge, n.bas); delete this.konum[ad];
			});
		}

		sec(ad) {
			this.secili = ad;
			this.dugumKap.querySelectorAll(".dugum.secili").forEach((x) => x.classList.remove("secili"));
			const e = this.dugumKap.querySelector(ss(ad));
			if (e) e.classList.add("secili");
			this.duzenCiz();
		}

		/** Seçili düğümün satırlarını düzenleme alanı. */
		duzenCiz() {
			const kap = this.duzen;
			kap.innerHTML = "";
			if (!this.belge) return;
			this.graf = C.grafKur(this.belge);
			const n = this.graf.dugumler.find((x) => (x.ad || "") === (this.secili || ""));
			if (!n) { kap.append(el("p", { class: "bos-mesaj" }, "Bir düğüme tıkla; cümlelerini burada yazarsın.")); return; }
			const L = this.belge.satirlar;
			const adGirdi = el("input", { class: "dugum-adi", value: n.ad || "", title: "Düğümün adı (bağlantılarda görünür). Harf, rakam ve _" });
			adGirdi.addEventListener("change", () => this.yenidenAdlandir(n.ad, adGirdi.value));
			kap.append(el("div", { class: "duzen-ust" }, el("span", { class: "etiket" }, "Düğüm"), adGirdi,
				el("button", { class: "oynat", title: "Bu düğümden başlayarak konuşmayı dene", onclick: () => this.oynatBaslat(n.ad) }, "▶ Dene")));
			if (n.ad) kap.append(this.etiketSatiri(n));
			const liste = el("div", { class: "satirlar" });
			const karakterler = this.o.karakterler();
			const dl = el("datalist", { id: "dl-karakterler" }, ...karakterler.map((k) => el("option", { value: k })));
			const tumMetin = this.o.tumMetin ? this.o.tumMetin() : this.metin();
			const dlD = el("datalist", { id: "dl-degiskenler" }, ...C.degiskenleriBul(tumMetin, this.ayar()).map((k) => el("option", { value: k })));
			const dlE = el("datalist", { id: "dl-esyalar" }, ...C.esyalariBul(tumMetin).map((k) => el("option", { value: k })));
			kap.append(dl, dlD, dlE);
			// Boş düğüm: yazınca satıra dönüşen ipuçlu kutu
			const cumleVar = L.slice(n.bas, n.son).some((s, k) => !["bos", "baslik", "git", "secenek", "kosul"].includes(s.tur) && !E.etiketSatiriMi(this.belge, n.bas + k));
			if (!cumleVar && n.bitis !== "kosul" && n.ad) liste.append(this.hayaletSatir(n));
			const gizli = new Set(); // bir kerelik seçeneğin altındaki işaret ve atlama
			for (const p of n.portlar) if (p.tur === "secenek" && C.birKezAyir(L[p.satir].metin, this.ayar()).ad) for (let k = p.satir + 1; k < C.blokSonu(this.belge, p.satir); k++) gizli.add(k);
			for (let i = n.bas + (n.ad ? 1 : 0); i < n.son; i++) {
				if (gizli.has(i)) continue;
				const s = L[i];
				if (s.tur === "bos" || s.tur === "baslik" || E.etiketSatiriMi(this.belge, i)) continue;
				// Rastgele cümlelerin başında ne oldukları yazar
				if (s.rast && !(L[i - 1] || {}).rast) liste.append(el("p", { class: "degisen-baslik" }, "Hepsi söylenmez: oyun her seferinde bunlardan birini rastgele seçer."));
				liste.append(this.satirDuzen(s, i, n));
			}
			kap.append(liste);
			const yer = () => {
				const g = C.grafKur(this.belge).dugumler.find((x) => (x.ad || "") === (this.secili || ""));
				const p = g.portlar.find((x) => x.satir !== undefined);
				return g.bitis !== "akis" && p ? p.satir : (() => { let k = g.son - 1; while (k > g.bas && L[k].tur === "bos") k--; return k + 1; })();
			};
			kap.append(el("div", { class: "duzen-ekle" },
				el("button", { title: "Cümle yazarken Enter da alta yeni cümle açar", onclick: () => this.satirEkleOdakla(yer(), C.yeniSatir(this.sonKarakter() ? "konusma" : "anlatici", { ad: this.sonKarakter(), ifade: "", metin: "" }, 0, this.ayar())) }, "+ Cümle"),
				el("button", { disabled: !["git", "akis", "secenek"].includes(n.bitis), onclick: () => this.secenekEkleOdakla(n.ad) }, "+ Seçenek"),
				el("button", { disabled: !["git", "akis", "kosul"].includes(n.bitis), onclick: () => this.anlikVe(() => C.kosulEkle(this.belge, n, this.ayar(), this.ayar().degisken_oneki + ".olay")) }, "+ Koşul"),
				el("button", { title: "Oyun bir şeyi hatırlasın; başka bir yerde \"Eğer … olduysa\" diye sorulur", onclick: () => { this.anlikVe(() => C.satirEkle(this.belge, yer(), [C.yeniSatir("degisken", { ad: "", deger: "true" }, 0, this.ayar())])); const g = [...this.duzen.querySelectorAll(".t-degisken input.olay-girdi")].pop(); if (g) g.focus(); } }, "+ Olay"),
				el("button", { title: this.ayar().komutlar.length ? "Yürü, bak, bekle, müzik…" : "Komut yok: Ayarlar > Ayar dosyasından al ile oyununun komutlarını ekle", disabled: !this.ayar().komutlar.length, onclick: () => { const ilk = this.ayar().komutlar[0]; if (ilk) this.anlikVe(() => C.satirEkle(this.belge, yer(), [C.yeniSatir("komut", { ad: ilk.ad, argumanlar: this.varsayilanArgumanlar(ilk) }, 0, this.ayar())])); } }, "+ Komut"),
				el("button", { title: "Birçok yerden çağrılan bir parça (ör. selamlaşma): oraya gider, bitince buraya döner", disabled: !this.parcaHedefi(n.ad), onclick: () => this.anlikVe(() => C.satirEkle(this.belge, yer(), [C.yeniSatir("cagir", { hedef: this.parcaHedefi(n.ad) }, 0, this.ayar())])) }, "+ Ortak parça"),
				el("button", { title: "Oyunda görünmeyen bir not satırı", onclick: () => this.anlikVe(() => C.satirEkle(this.belge, yer(), [C.yeniSatir("yorum", { metin: "not" }, 0, this.ayar())])) }, "+ Not")));
			this.oynatKap = el("div", { class: "oynat-alani" });
			kap.append(this.oynatKap);
			if (this.oynat && this.bolum && this.oynat.bolumId === this.bolum.id && this.oynat.kaynak !== this.metin()) Object.assign(this.oynat, { kaynak: this.metin(), belge: this.duzBelge(this.metin()) }); // yazarken Dene de güncel kalsın
			if (this.oynat) this.oynatCiz();
			else this.onizle(this.onizlenen);
			kap.append(this.uyarilarCiz());
		}

		/** Cümleyi "rastgele" yapar; yanında başka rastgele cümle yoksa altına yazılacak ikinciyi açar. */
		degisenYap(s) {
			const L = this.belge.satirlar, i = L.indexOf(s), tek = !(L[i - 1] || {}).rast && !(L[i + 1] || {}).rast;
			this._yazarken = false;
			this.anlikVe(() => {
				C.satirGuncelle(s, { rast: "1" });
				if (tek) C.satirEkle(this.belge, i + 1, [C.yeniSatir(s.tur, Object.assign(s.tur === "konusma" ? { ad: s.ad, ifade: "" } : {}, { metin: "", rast: "1" }), s.girinti, this.ayar())]);
			});
			if (tek) this.satiraOdaklan(i + 1);
		}

		/** Ortak parça için ilk aday: başka bir düğüm ya da başka bir diyalog. */
		parcaHedefi(ad) {
			const d = C.basliklar(this.belge).filter((x) => x !== ad), o = this.o.digerDiyaloglar ? this.o.digerDiyaloglar() : [];
			return d[d.length - 1] || (o[0] && o[0].hedef) || "";
		}

		/** Boş düğümde görünen kutu: ilk harfte gerçek bir satır olur. */
		hayaletSatir(n) {
			const yer = () => { let k = n.bas + 1; while (k < n.son && E.etiketSatiriMi(this.belge, k)) k++; return k; };
			const kim = el("input", { class: "kim", list: "dl-karakterler", placeholder: "anlatıcı", title: "Konuşan (boş bırakırsan anlatıcı)" });
			const m = el("input", { class: "metin", placeholder: "İlk cümleyi buraya yaz", spellcheck: "true" });
			const yap = (metin) => { const ad = kim.value.trim().replace(/:/g, ""), i = yer(); this.satirEkleOdakla(i, C.yeniSatir(ad ? "konusma" : "anlatici", ad ? { ad, ifade: "", metin } : { metin }, 0, this.ayar())); return i; };
			m.addEventListener("input", (e) => { if (m.value && !e.isComposing) yap(m.value); });
			kim.addEventListener("change", () => { if (kim.value.trim()) { if (window.KarakterSecici) window.KarakterSecici.kullanildi(kim.value.trim()); yap(m.value); } });
			for (const g of [kim, m]) g.addEventListener("keydown", (e) => {
				const K = window.Kisayollar, S = window.KarakterSecici;
				if (!K || !S || S.acikMi() || e.isComposing || K.tusAdi(e) !== K.al("karakter-sec")) return;
				e.preventDefault(); e.stopPropagation();
				const i = yap(""), g2 = this.duzen.querySelector(`.satir-duzen[data-i="${i}"] input.metin`);
				this.karakterSec(g2, this.belge.satirlar[i], i);
			});
			return el("div", { class: "satir-duzen hayalet" }, kim, m);
		}

		/** Satırın hemen üstü başlık ya da etiket/not satırıysa yukarı taşınamaz (etiketler başlığın altında kalmalı). */
		ustuSabitMi(i) { return C.ustuSabitMi(this.belge, i); }

		/** Düğümün etiketi (renkli) ve notu: başlığın altındaki "# @etiket:" / "# @not:" satırlarına yazılır. */
		etiketSatiri(n) {
			const bilgi = E.oku(this.belge, n.bas);
			const yaz = (degerler) => {
				const g = C.grafKur(this.belge).dugumler.find((x) => x.ad === n.ad);
				if (g) this.anlikVe(() => E.yaz(C, this.belge, g.bas, degerler, this.ayar()));
			};
			const kullanilan = new Set(E.hazirlar().map((x) => x.ad));
			for (const v of E.hepsi(this.belge).values()) if (v.etiket) kullanilan.add(v.etiket);
			const dl = el("datalist", { id: "dl-etiketler" }, ...[...kullanilan].map((k) => el("option", { value: k })));
			const etiket = el("input", { class: "etiket-girdi", list: "dl-etiketler", value: bilgi.etiket, placeholder: "Etiket", title: t("Etiket: hazır olanlardan biri ya da istediğin bir ad") });
			etiket.addEventListener("change", () => yaz({ etiket: etiket.value }));
			const not = el("input", { class: "not-girdi", value: bilgi.not, placeholder: "Not (oyunda görünmez)" });
			not.addEventListener("change", () => yaz({ not: not.value }));
			const nokta = el("span", { class: "etiket-nokta", style: bilgi.etiket ? `background:${E.renk(bilgi.etiket)}` : null });
			const hizli = el("span", { class: "etiket-hizli" }, ...E.hazirlar().map((h) =>
				el("button", { class: "mini" + (bilgi.etiket === h.ad ? " secili" : ""), style: `--etiket-renk:${h.renk}`, title: h.ad,
					onclick: () => yaz({ etiket: bilgi.etiket === h.ad ? "" : h.ad }) }, h.ad)));
			// Giriş: oyunun konuşmayı bu düğümden başlattığı yer ("Sincapla konuşunca")
			const giris = el("input", { class: "giris-girdi", value: bilgi.giris, placeholder: t("Oyun buradan başlatır mı? ör. Sincapla konuşunca"),
				title: t("Giriş: oyunda bu konuşma ne olunca başlar. Oyun bu başlığı açar: {ad}", { ad: n.ad }) });
			giris.addEventListener("change", () => yaz({ giris: giris.value }));
			return el("div", null, el("div", { class: "etiket-satiri" }, dl, nokta, etiket, hizli, not),
				el("div", { class: "giris-satiri" + (bilgi.giris ? " dolu" : "") }, el("span", { class: "rozet-giris" }, "Giriş"), giris));
		}

		/** Değişken satırı olay gibi mi gösterilir: doğru/yanlış atama, hesaplı işlem yok. */
		olaySatiriMi(s) {
			return (s.deger === "true" || s.deger === "false") && !s.islem && !/[^\x00-\x7f]/.test(s.ad || "") && !(this._degiskenGibi && this._degiskenGibi.has(s));
		}

		/**
		 * Koşulun düzenleme alanı. Olaylardan kurulmuş bir koşulsa: [olay][oldu/olmadı] ve/veya [olay]…
		 * Başka bir ifadeyse yazı kutusu; düz bir cümleyse "Olaya çevir".
		 */
		kosulAlani(s, i, metinKutusu, guncelle) {
			const ayar = this.ayar();
			const yapi = s.kosul.trim() ? C.kosulCoz(s.kosul, ayar) : { baglac: "and", terimler: [] };
			const yaziyla = this._yaziyla && this._yaziyla.has(s);
			const parcalar = [];
			if (yapi && !yaziyla) {
				const yaz = (terimler, baglac) => this.anlikVe(() => C.satirGuncelle(s, { kosul: terimler.length ? C.kosulYaz({ baglac, terimler }, ayar) : "" }));
				const ekle = (deger, j) => {
					const [dl, g] = this.olayGirdisi(deger, (v) => {
						const terimler = yapi.terimler.map((x) => ({ ...x }));
						if (!v.trim()) { if (j < terimler.length) terimler.splice(j, 1); return yaz(terimler, yapi.baglac); }
						this.anlik();
						const ad = this.olayAdiYaz(v);
						if (j < terimler.length) terimler[j].ad = ad; else terimler.push({ ad, degil: false });
						C.satirGuncelle(s, { kosul: C.kosulYaz({ baglac: yapi.baglac, terimler }, ayar) });
						this.ciz(); this.duzenCiz(); this.degisti();
					});
					return [dl, g];
				};
				const kutu = el("span", { class: "kosul-olaylar" });
				yapi.terimler.forEach((x, j) => {
					let bg = "";
					if (j > 0) {
						bg = this.secim([["and", "ve"], ["or", "veya"]], yapi.baglac);
						bg.classList.add("kosul-baglac");
						bg.addEventListener("change", () => yaz(yapi.terimler, bg.value));
					}
					const d = this.secim([["", "olduysa"], ["degil", "olmadıysa"]], x.degil ? "degil" : "");
					d.classList.add("olay-durum");
					d.addEventListener("change", () => { const tt = yapi.terimler.map((y) => ({ ...y })); tt[j].degil = !!d.value; yaz(tt, yapi.baglac); });
					kutu.append(el("span", { class: "kosul-terim" }, bg, ...ekle(x.ad, j), d));
				});
				if (!yapi.terimler.length) kutu.append(...ekle("", 0));
				else kutu.append(el("button", { class: "mini", title: t("Bir olay daha ekle (ve / veya)"), onclick: (ev) => {
					ev.target.replaceWith(...ekle("", yapi.terimler.length));
					const g = [...kutu.querySelectorAll("input.olay-girdi")].pop(); if (g) g.focus();
				} }, "+"));
				parcalar.push(kutu, el("button", { class: "mini", title: t("Koşulu elle yaz (ör. hikaye.para > 3)"), onclick: () => { (this._yaziyla = this._yaziyla || new WeakSet()).add(s); this.duzenCiz(); } }, "Yazıyla"));
				return parcalar;
			}
			parcalar.push(metinKutusu(s.kosul, "ör. hikaye.anahtar_bulundu", (v) => guncelle({ kosul: v })));
			const sorun = C.kosulSorunu(s.kosul);
			if (sorun === "cumle") parcalar.push(el("span", { class: "rozet-duz", title: t("Oyun bu cümleyi koşul olarak çalıştıramaz") }, "Düz yazı"),
				el("button", { class: "mini", title: t("Cümleyi bir olayın adı yap; koşul \"bu olay olduysa\" olsun"), onclick: () => this.anlikVe(() => C.olayaCevir(this.belge, i, ayar, this.olayHaritasi())) }, "Olaya çevir"));
			else if (sorun === "harf") parcalar.push(el("button", { class: "mini", title: t("Adlardaki Türkçe harfleri oyunun okuyacağı harflere çevir"), onclick: () => this.anlikVe(() => C.degiskenAdlariniDuzelt(this.belge, ayar)) }, "Adları düzelt"));
			else if (yapi) parcalar.push(el("button", { class: "mini", title: t("Olaylardan seçerek düzenle"), onclick: () => { this._yaziyla.delete(s); this.duzenCiz(); } }, "Olaylarla"));
			return parcalar;
		}

		/** Bütün belgedeki olaylar (öteki diyaloglar dahil): Map(ad → { etiket, oyun }) */
		olayHaritasi() {
			const metin = (this.o.tumMetin ? this.o.tumMetin() : "") + "\u0000" + this.metin();
			if (this._olayOnbellek && this._olayOnbellek.metin === metin) return new Map(this._olayOnbellek.m);
			const m = C.olaylariBul(this.o.tumMetin ? this.o.tumMetin() : "");
			for (const [ad, o] of C.olaylar(this.belge)) m.set(ad, o);
			this._olayOnbellek = { metin, m: new Map(m) };
			return m;
		}

		kosulYazisi(k) { return window.DalAgaci.kosulYazisi(k, this.ayar().degisken_oneki, this.olayHaritasi()); }

		/** Olayın ekranda görünen adı. */
		olayEtiketi(ad) { const o = this.olayHaritasi().get(ad); return o ? o.etiket : String(ad || "").replace(/_/g, " "); }

		/** Yazılan düz addan olay adı; yeni bir olaysa tanımını dosyaya yazar. (anlık alınmış olmalı) */
		olayAdiYaz(etiket) {
			etiket = String(etiket || "").trim();
			if (!etiket) return "";
			const harita = this.olayHaritasi();
			const ad = C.olayAdiBul(this.belge, etiket, harita);
			if (!harita.has(ad)) C.olayYaz(this.belge, ad, etiket, false, this.ayar());
			else if (!C.olaylar(this.belge).has(ad)) C.olayYaz(this.belge, ad, harita.get(ad).etiket, harita.get(ad).oyun, this.ayar());
			return ad;
		}

		/** Olay seçme kutusu: düz adla yazılır, var olanlar listeden seçilir. */
		olayGirdisi(ad, degisince) {
			const harita = this.olayHaritasi();
			const dl = el("datalist", { id: "dl-olaylar" }, ...[...harita.values()].map((o) => el("option", { value: o.etiket })));
			const g = el("input", { class: "olay-girdi", list: "dl-olaylar", value: ad ? this.olayEtiketi(ad) : "", placeholder: t("Ne oldu? ör. Sincap ayrılığı anlattı"), spellcheck: "true" });
			g.addEventListener("change", () => degisince(g.value));
			return [dl, g];
		}

		satirDuzen(s, i, n) {
			const sat = el("div", { class: "satir-duzen t-" + s.tur, "data-i": i, style: s.girinti ? `margin-left:${s.girinti * 14}px` : "" });
			const guncelle = (alan, yeniden) => {
				if (!this._yazarken) { this.anlik(); this._yazarken = true; }
				C.satirGuncelle(s, alan);
				clearTimeout(this._zaman);
				this._zaman = setTimeout(() => { this._yazarken = false; this.ciz(); if (yeniden) this.duzenCiz(); }, 400);
				this.degisti();
			};
			const metinKutusu = (deger, ph, fn) => { const g = el("input", { class: "metin", value: deger, placeholder: ph, spellcheck: "true" }); g.addEventListener("input", () => fn(g.value)); return g; };
			if (s.tur === "konusma" || s.tur === "anlatici") {
				const kim = el("input", { class: "kim", list: "dl-karakterler", value: s.tur === "konusma" ? s.ad : "", placeholder: "anlatıcı", title: "Konuşan (boş bırakırsan anlatıcı)" });
				kim.addEventListener("change", () => {
					const v = kim.value.trim().replace(/:/g, "");
					if (v && window.KarakterSecici) window.KarakterSecici.kullanildi(v);
					this.konusaniAyarla(s, v);
				});
				const ifadeler = this.ayar().ifadeler || [];
				const ifd = this.secim([["", "ifade"], ...ifadeler.map((x) => [x, x])], s.tur === "konusma" ? s.ifade : "");
				ifd.className = "ifade";
				ifd.title = "Yüz ifadesi (portre)";
				ifd.disabled = s.tur !== "konusma";
				ifd.addEventListener("change", () => { this.anlik(); C.satirGuncelle(s, { ifade: ifd.value }); this.ciz(); this.degisti(); this.onizle(i); });
				const { yazi: gorunen, kimlik } = kimlikAyir(s.metin);
				const m = metinKutusu(gorunen, s.rast ? "Çıkabilecek bir cümle" : s.tur === "konusma" ? "Ne diyor?" : "Anlatıcı ne diyor?", (v) => { guncelle({ metin: v + kimlik }); this.onizle(i); });
				m.addEventListener("focus", () => this.onizle(i));
				// Kısayol (varsayılan Tab): konuşanların listesi açılır, son kullanılan üstte
				const secKisayolu = (e) => {
					const K = window.Kisayollar, S = window.KarakterSecici;
					if (!K || !S || S.acikMi() || e.isComposing || K.tusAdi(e) !== K.al("karakter-sec")) return;
					e.preventDefault(); e.stopPropagation();
					this.karakterSec(e.target, s, i);
				};
				kim.addEventListener("keydown", secKisayolu);
				m.addEventListener("keydown", secKisayolu);
				// Enter: alta aynı konuşandan yeni cümle
				m.addEventListener("keydown", (e) => {
					if (e.key !== "Enter" || e.isComposing || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
					e.preventDefault();
					if (!m.value.trim()) return;
					// Altta zaten boş bir cümle bekliyorsa ona geç
					const altta = this.belge.satirlar.indexOf(s) + 1, b = this.belge.satirlar[altta];
					if (b && (b.tur === "konusma" || b.tur === "anlatici") && b.girinti === s.girinti && !(b.metin || "").trim()) return this.satiraOdaklan(altta);
					this.satirEkleOdakla(this.belge.satirlar.indexOf(s) + 1, C.yeniSatir(s.tur, Object.assign(s.tur === "konusma" ? { ad: s.ad, ifade: "" } : {}, { metin: "" }, s.rast ? { rast: "1" } : {}), s.girinti, this.ayar()));
				});
				const ksAtama = window.Kisayollar && window.Kisayollar.al("karakter-sec");
				if (ksAtama) m.title = t("{tus}: konuşanı seç", { tus: window.Kisayollar.goster(ksAtama, "tus") });
				const enUzun = +this.ayar().en_uzun || 0;
				if (enUzun) { const olc = () => m.classList.toggle("uzun", C.gorunenYazi(m.value).length > enUzun); m.addEventListener("input", olc); olc(); }
				sat.append(s.rast ? el("button", { class: "mini rozet-rast", title: "Rastgele cümle. Tıklarsan her zaman söylenen normal cümle olur.", onclick: () => this.anlikVe(() => C.satirGuncelle(s, { rast: null })) }, "Rastgele") : "", kim, ifd, m, kimlikRozeti(kimlik));
			} else if (s.tur === "secenek") {
				const atla = C.satirIciAtlamalar(s.metin)[0];
				const birKez = C.birKezAyir(s.metin, this.ayar());
				const { yazi, kimlik } = kimlikAyir(birKez.metin.replace(/\s*=><? [^\[\]]*?\s*(?=$|\[)/, "").trim());
				const k = n.portlar.findIndex((p) => p.satir === i), port = n.portlar[k];
				const biter = port && (port.hedef === "END" || port.hedef === "END!");
				sat.append(el("span", { class: "rozet-secenek" }, "Seçenek"), metinKutusu(yazi, "Oyuncunun seçeceği cevap", (v) => guncelle({ metin: C.birKezKat(v + kimlik + (atla ? " => " + atla : ""), birKez.ad, this.ayar()) })), kimlikRozeti(kimlik),
					!port ? el("span", { class: "hedef-yazi" }, atla ? "→ " + atla : "")
						: el("button", { class: "mini hedef-git" + (biter ? " devam-yaz" : ""), title: biter ? t("Bu cevabın devamı için bağlı yeni bir düğüm aç") : t("Bu cevabın gittiği yeri aç"), onclick: () => this.cikisaGit(n.ad, k) }, biter ? t("Devamını yaz") : "→ " + this.hedefYazisi(port.hedef)),
					el("button", { class: "mini bir-kez" + (birKez.ad ? " secili" : ""), title: "Bir kere seçilsin: oyuncu seçince bu cevap bir daha çıkmaz", onclick: () => this.anlikVe(() => C.birKezAyarla(this.belge, this.belge.satirlar.indexOf(s), !birKez.ad, this.ayar(), C.degiskenleriBul(this.o.tumMetin ? this.o.tumMetin() : "", this.ayar()))) }, "1×"),
					el("span", { class: "satir-dugme" }, this.bolDugmesi(i), el("button", { class: "mini secenek-sil", title: "Seçeneği sil", onclick: () => this.anlikVe(() => C.blokSil(this.belge, i)) }, "×")));
			} else if (s.tur === "kosul") {
				if (s.kosulTur === "else") sat.append(el("span", { class: "rozet-kosul" }, "Değilse"));
				else sat.append(el("span", { class: "rozet-kosul" }, s.kosulTur === "if" ? "Eğer" : "Değilse eğer"), ...this.kosulAlani(s, i, metinKutusu, guncelle), el("span", { class: "satir-dugme" }, this.bolDugmesi(i)));
			} else if (s.tur === "degisken" && this.olaySatiriMi(s)) {
				// Olay: "Sincap ayrılığı anlattı" oldu/olmadı (dosyada hikaye.<ad> = true/false)
				const [dl, g] = this.olayGirdisi(s.ad, (v) => this.anlikVe(() => { const ad = this.olayAdiYaz(v); if (ad) C.satirGuncelle(s, { ad }); }));
				// Adı yazılmadan bırakılan yeni olay satırı dosyada bozuk kalmasın: kutudan çıkınca silinir
				if (!s.ad) g.addEventListener("blur", () => setTimeout(() => {
					const k = this.belge.satirlar.indexOf(s);
					if (k >= 0 && !s.ad && !g.value.trim()) { C.satirSil(this.belge, k); this.ciz(); this.duzenCiz(); this.degisti(); }
				}, 0));
				const durum = this.secim([["true", "oldu"], ["false", "olmadı"]], s.deger);
				durum.classList.add("olay-durum");
				durum.addEventListener("change", () => this.anlikVe(() => C.satirGuncelle(s, { deger: durum.value })));
				sat.append(el("span", { class: "rozet-olay", title: t("Oyun bunu hatırlar; başka bir yerde \"Eğer\" ile sorulabilir") }, "Olay"), dl, g, durum,
					el("button", { class: "mini", title: t("Değişken olarak düzenle (sayı, metin…)"), onclick: () => { (this._degiskenGibi = this._degiskenGibi || new WeakSet()).add(s); this.duzenCiz(); } }, "⋯"));
			} else if (s.tur === "degisken") {
				const onek = s.onek || this.ayar().degisken_oneki;
				const ad = el("input", { class: "degisken-adi", list: "dl-degiskenler", value: s.ad, placeholder: "degisken_adi", title: "Hikâye değişkeninin adı" });
				ad.addEventListener("input", () => guncelle({ ad: ad.value }));
				ad.addEventListener("change", () => { const temiz = C.dosyaAdi(ad.value).replace(/[^A-Za-z0-9_]/g, "_"); if (temiz !== ad.value) { ad.value = temiz; guncelle({ ad: temiz }); } });
				const islem = this.secim([["=", "="], ["+=", "+="], ["-=", "−="], ["*=", "×="], ["/=", "÷="]], s.islem || "=");
				islem.classList.add("islem-sec");
				islem.title = t("Atama: = yeni değer; += ekle; −= çıkar; ×= çarp; ÷= böl");
				islem.addEventListener("change", () => {
					// += true anlamsız (oyun reddeder): hesaplı işlemde doğru/yanlış değeri 1 olur
					const yeniAlan = { islem: islem.value === "=" ? undefined : islem.value };
					if (yeniAlan.islem && (s.deger === "true" || s.deger === "false")) yeniAlan.deger = "1";
					guncelle(yeniAlan, !!yeniAlan.deger);
				});
				const bilinen = s.deger === "true" || s.deger === "false";
				const sel = this.secim([["true", "doğru"], ["false", "yanlış"], ["__baska", "başka…"]], bilinen ? s.deger : "__baska");
				const baska = el("input", { class: "kisa", value: bilinen ? "" : s.deger, placeholder: "ör. 3" });
				baska.hidden = bilinen;
				baska.addEventListener("input", () => guncelle({ deger: baska.value || "0" }));
				sel.addEventListener("change", () => {
					if (sel.value === "__baska") { baska.hidden = false; baska.focus(); guncelle({ deger: baska.value || "0" }); }
					else if (s.islem) { baska.hidden = true; guncelle({ deger: sel.value, islem: undefined }, true); }
					else { baska.hidden = true; guncelle({ deger: sel.value }); }
				});
				sat.append(el("span", { class: "rozet-degisken", title: "Oyun bunu hatırlar" }, "Değişken"), el("span", { class: "onek" }, onek + "."), ad, islem, sel, baska);
			} else if (s.tur === "komut") {
				this.komutAlanlari(sat, s, guncelle);
			} else if (s.tur === "git") {
				const sel = this.hedefSecimi(s.hedef, true), capraz = this.capraz(s.hedef);
				sel.title = "Bundan sonra nereye?";
				sel.addEventListener("change", () => { this.anlikVe(() => C.satirGuncelle(s, { hedef: sel.value })); if (this.o.caprazDegisti) this.o.caprazDegisti(); });
				sat.append(el("span", { class: "rozet-git" }, "Sonra"), sel);
				if (capraz) sat.append(el("button", { class: "mini", title: "Devam eden diyaloğu aç", onclick: () => this.o.caprazAc(s.hedef) }, "Aç"),
					el("button", { class: "mini", title: "Devam eden diyaloğu yeniden bunun içine al", onclick: () => this.o.birlestir(this.bolum.id, capraz.id) }, "Birleştir"));
			} else if (s.tur === "cagir") {
				const sel = this.hedefSecimi(s.hedef, false);
				sel.title = "Hangi parça? Bitince buraya dönülür";
				sel.addEventListener("change", () => { this.anlikVe(() => C.satirGuncelle(s, { hedef: sel.value })); if (this.o.caprazDegisti) this.o.caprazDegisti(); });
				sat.append(el("span", { class: "rozet-git" }, "Ortak parça"), sel, el("button", { class: "mini", title: "Bu parçayı aç", onclick: () => (this.capraz(s.hedef) ? this.o.caprazAc(s.hedef) : this.graf.adlar.has(s.hedef) && this.gorunurSec(s.hedef)) }, "Aç"));
			} else {
				sat.append(metinKutusu(s.tur === "ham" ? s.ham.trim() : C.satirMetni(s).trim(), "", (v) => {
					const yeni = C.satirCozumle("\t".repeat(s.girinti) + v, this.ayar());
					yeni.sonu = s.sonu;
					this.belge.satirlar[i] = yeni;
					this.degisti();
					clearTimeout(this._zaman); this._zaman = setTimeout(() => this.ciz(), 400);
				}));
			}
			if (s.tur === "konusma" || s.tur === "anlatici" || s.tur === "yorum" || s.tur === "ham" || s.tur === "degisken" || s.tur === "komut" || s.tur === "cagir") {
				sat.append(el("span", { class: "satir-dugme" },
					el("button", { class: "mini", title: "Yukarı", disabled: this.ustuSabitMi(i), onclick: () => { if (!this.ustuSabitMi(i)) this.anlikVe(() => C.blokTasi(this.belge, i, -1)); } }, "↑"),
					el("button", { class: "mini", title: "Aşağı", onclick: () => this.anlikVe(() => C.blokTasi(this.belge, i, +1)) }, "↓"),
					el("button", { class: "mini", title: "Sil", onclick: () => this.anlikVe(() => C.blokSil(this.belge, i)) }, "×"),
					(s.tur === "konusma" || s.tur === "anlatici") && !s.rast ? el("button", { class: "mini", title: "Rastgele cümle yap: altına başka cümleler de yazarsın, oyun her seferinde içlerinden birini rastgele söyler", onclick: () => this.degisenYap(s) }, "Rastgele") : "",
					this.bolDugmesi(i)));
			}
			return sat;
		}

		/** "Böl": bu satırdan sonrası yeni bir diyalog kutusuna geçer. */
		bolDugmesi(i) {
			if (!this.o.bol || window.Bolme.engel(this.belge, i)) return "";
			return el("button", { class: "mini bol", title: "Buradan böl: bu satırdan sonrası yeni bir diyalog kutusuna geçer, araya yazı yazabilirsin", onclick: () => this.o.bol(i) }, "Böl");
		}

		secim(degerler, secili) {
			const s = el("select");
			const ekle = (hedef, liste) => { for (const [d, e] of liste) hedef.append(el("option", { value: d }, e)); };
			if (Array.isArray(degerler)) ekle(s, degerler);
			else for (const [grup, liste] of Object.entries(degerler)) { const og = el("optgroup", { label: grup }); ekle(og, liste); s.append(og); }
			if (secili && ![...s.options].some((o) => o.value === secili)) s.append(el("option", { value: secili }, secili));
			s.value = secili || "";
			return s;
		}

		karakterIdleri() {
			return [...new Set(this.o.karakterler().map(C.dosyaAdi))];
		}

		varsayilanArgumanlar(t) {
			return t.parametreler.map((p) => {
				let v = p.varsayilan;
				if (v === undefined) {
					if (p.tur === "karakter") v = this.karakterIdleri()[0] || "";
					else if (p.tur === "yon" || p.tur === "yon_veya_karakter") v = (this.ayar().yonler || [])[0] || "";
					else if (p.tur === "sayi") v = "1";
					else v = "";
				}
				return C.degerYaz(v, p.tur);
			});
		}

		/** Komut satırı: komut seçimi ve her parametre için uygun kutu. */
		komutAlanlari(sat, s, guncelle) {
			const komutlar = this.ayar().komutlar || [];
			const tanim = komutlar.find((x) => x.ad === s.ad);
			const sec = this.secim(komutlar.map((x) => [x.ad, x.etiket || x.ad]), s.ad);
			sec.className = "komut-sec";
			sec.title = tanim ? tanim.aciklama || "" : "Bu komut ayarlarda tanımlı değil";
			sec.addEventListener("change", () => {
				const yeniTanim = komutlar.find((x) => x.ad === sec.value);
				this.anlik(); C.satirGuncelle(s, { ad: yeniTanim.ad, argumanlar: this.varsayilanArgumanlar(yeniTanim) });
				this.ciz(); this.duzenCiz(); this.degisti();
			});
			sat.append(el("span", { class: "rozet-komut" }, "Komut"), sec);
			if (tanim && tanim.parametreler.length === s.argumanlar.length) {
				const arglar = s.argumanlar.slice();
				tanim.parametreler.forEach((p, j) => {
					const deger = C.degerOku(arglar[j] || "");
					const degis = (v) => { arglar[j] = C.degerYaz(v, p.tur); guncelle({ argumanlar: arglar.slice() }); };
					let g;
					if (["karakter", "yon", "yon_veya_karakter", "secim"].includes(p.tur)) {
						const kar = this.karakterIdleri().map((x) => [x, x]);
						const yon = (this.ayar().yonler || []).map((x) => [x, x]);
						const secenekler = p.tur === "karakter" ? kar : p.tur === "yon" ? yon : p.tur === "secim" ? (p.secenekler || []).map((x) => [x, x]) : { "Yöne": yon, "Karaktere": kar };
						g = this.secim(secenekler, deger);
						g.addEventListener("change", () => degis(g.value));
					} else {
						g = el("input", { class: p.tur === "sayi" ? "kisa" : "orta", value: deger, placeholder: p.ad, list: p.ad === "id" ? "dl-esyalar" : null });
						g.addEventListener("input", () => degis(g.value));
					}
					g.title = p.ad;
					sat.append(g);
				});
			} else {
				const g = el("input", { class: "metin", value: s.argumanlar.join(", "), title: "Bilgiler virgülle ayrılır" });
				g.addEventListener("input", () => { const a = C.argumanAyir(g.value); if (a) guncelle({ argumanlar: a }); });
				sat.append(el("span", { class: "onek" }, "("), g, el("span", { class: "onek" }, ")"));
			}
		}

		// --- Oyun kutusu önizlemesi ------------------------------------------------------

		/** Seçili satırı oyundaki kutu gibi gösterir (Dene çalışmıyorken). */
		onizle(i) {
			this.onizlenen = i;
			if (!this.oynatKap || this.oynat) return;
			const s = i !== undefined && this.belge && this.belge.satirlar[i];
			this.oynatKap.innerHTML = "";
			if (!s || (s.tur !== "konusma" && s.tur !== "anlatici")) return;
			this.oynatKap.append(el("div", { class: "oynat-ust" }, el("span", null, "Önizleme")), this.sahne({ konusan: s.tur === "konusma" ? s.ad : "", ifade: s.ifade, metin: s.metin }));
		}

		/** 640×360 oyun sahnesi: koyu kutu, isim etiketi, 96×96 portre, seçenekler. */
		sahne(g) {
			const kap = el("div", { class: "sahne-kap" });
			const sahne = el("div", { class: "sahne" });
			kap.append(sahne);
			if (g.not) sahne.append(el("div", { class: "oyun-not" }, g.not));
			let portreVar = false;
			if (g.metin !== undefined) {
				if (g.konusan) {
					portreVar = true;
					sahne.append(el("div", { class: "oyun-isim" }, g.konusan));
					const p = el("div", { class: "oyun-portre" });
					const ifade = g.ifade || "normal";
					const yerTutucu = () => {
						p.innerHTML = "";
						let h = 0; for (const c of g.konusan) h = (h * 31 + c.charCodeAt(0)) % 360;
						p.style.background = `hsl(${h}, 32%, 46%)`;
						p.append(el("div", { class: "yer-tutucu", title: `Portre yok: ${C.dosyaAdi(g.konusan)}_${ifade}.png` }, el("b", null, g.konusan.slice(0, 1).toLocaleUpperCase("tr")), ifade));
					};
					yerTutucu();
					if (this.o.portre) this.o.portre(g.konusan, g.ifade).then((url) => { if (url) { p.innerHTML = ""; p.style.background = ""; p.append(el("img", { src: url, alt: "" })); } }).catch(() => {});
					sahne.append(p);
				}
				const kutu = el("div", { class: "oyun-kutu", onclick: g.tikla }, temizle(g.metin));
				if (g.devam) kutu.append(el("span", { class: "devam" }, "▼"));
				sahne.append(kutu);
			}
			if (g.secenekler && g.secenekler.length) {
				const sk = el("div", { class: "oyun-secenekler" + (portreVar ? "" : " portresiz") });
				const ilk = Math.max(0, g.secenekler.findIndex((x) => !x.kapali));
				g.secenekler.forEach((x, n) => sk.append(el("div", { class: (n === ilk ? "secili" : "") + (x.kapali ? " kapali" : ""), onclick: x.tikla, title: "Seç" }, x.yazi || "…")));
				sahne.append(sk);
			}
			new ResizeObserver(() => { sahne.style.transform = `scale(${kap.clientWidth / 640})`; }).observe(kap);
			return kap;
		}

		// --- Uyarılar ------------------------------------------------------------------

		uyarilarCiz() {
			const uyarilar = C.incele(this.belge, this.ayar());
			const kap = el("details", { class: "uyarilar", open: this._uyariAcik ? true : null });
			kap.addEventListener("toggle", () => (this._uyariAcik = kap.open));
			const hata = uyarilar.filter((u) => u.seviye === "hata").length;
			kap.append(el("summary", null, uyarilar.length ? `Uyarılar (${uyarilar.length}${hata ? ", " + hata + " hata" : ""})` : "Uyarı yok ✓"));
			const ikon = { hata: "⛔", uyari: "⚠️", bilgi: "ℹ️" };
			for (const u of uyarilar) {
				const n = this.graf.dugumler.find((x) => u.satir >= x.bas && u.satir < x.son);
				const d = el("div", { class: "uyari " + u.seviye, title: "Satıra git", onclick: () => this.satiraGit(u.satir) },
					el("span", null, ikon[u.seviye] + " "), el("b", null, n && n.ad ? n.ad + ": " : ""), u.mesaj);
				if (u.duzelt === "anlatici") d.append(el("button", { class: "mini", onclick: (e) => { e.stopPropagation(); this.anlaticiyaCevir(u.satir); } }, "Anlatıcı yap"), this.o.karakterOnayla ? el("button", { class: "mini", title: "Bu ad doğru; karakter listesine ekle", onclick: (e) => { e.stopPropagation(); this.o.karakterOnayla(this.belge.satirlar[u.satir].ad); this.ciz(); this.duzenCiz(); } }, "Yeni karakter") : "");
				const dugme = (yazi, fn, ipucu) => d.append(el("button", { class: "mini", title: ipucu || "", onclick: (e) => { e.stopPropagation(); fn(); } }, yazi));
				if (u.duzelt && u.duzelt.startsWith("karakter:")) {
					const dogru = u.duzelt.slice(9), yanlis = this.belge.satirlar[u.satir].ad;
					dugme(t("“{ad}” yap", { ad: dogru }), () => this.anlikVe(() => { for (const s of this.belge.satirlar) if (s.tur === "konusma" && s.ad === yanlis) C.satirGuncelle(s, { ad: dogru }); }));
					if (this.o.karakterOnayla) dugme("Ayrı kişi", () => { this.o.karakterOnayla(yanlis); this.ciz(); this.duzenCiz(); }, t("Bu ad doğru; bir daha sorma"));
				}
				if (u.duzelt === "kimlik") dugme("Kimliği sil", () => this.anlikVe(() => { const s = this.belge.satirlar[u.satir]; C.satirGuncelle(s, { metin: s.metin.replace(KIMLIK_RE, "") }); }));
				if (u.duzelt === "olay") dugme("Olaya çevir", () => this.anlikVe(() => C.olayaCevir(this.belge, u.satir, this.ayar(), this.olayHaritasi())), t("Cümleyi bir olayın adı yap; koşul \"bu olay olduysa\" olsun"));
				if (u.duzelt === "harf") dugme("Adları düzelt", () => this.anlikVe(() => C.degiskenAdlariniDuzelt(this.belge, this.ayar())));
				if (u.duzelt === "giris" && n && n.ad) dugme("Giriş yap", () => { this.sec(n.ad); const g = this.duzen.querySelector(".giris-girdi"); if (g) { g.focus(); g.scrollIntoView({ block: "nearest" }); } }, t("Oyunun konuşmayı bu düğümden başlattığını işaretle"));
				if (u.duzelt && u.duzelt.startsWith("oyun:")) {
					const ad = u.duzelt.slice(5);
					dugme("Oyundan gelir", () => this.anlikVe(() => { const o = this.olayHaritasi().get(ad); C.olayYaz(this.belge, ad, o ? o.etiket : ad, true, this.ayar()); }), t("Bu olayı oyunun kendisi koyar (ör. oyuncu bir yere gidince)"));
				}
				kap.append(d);
			}
			return kap;
		}

		uyariSayilari() {
			const m = new Map();
			for (const u of C.incele(this.belge, this.ayar())) {
				if (u.seviye === "bilgi") continue;
				const n = this.graf.dugumler.find((x) => u.satir >= x.bas && u.satir < x.son);
				if (n) m.set(n.ad || "", (m.get(n.ad || "") || 0) + 1);
			}
			return m;
		}

		satiraGit(i) {
			const n = this.graf.dugumler.find((x) => i >= x.bas && i < x.son);
			if (!n) return;
			this.sec(n.ad || "");
			const sat = this.duzen.querySelector(`.satir-duzen[data-i="${i}"]`);
			if (sat) { sat.scrollIntoView({ block: "nearest" }); sat.classList.add("vurgu"); const g = sat.querySelector("input, select"); if (g) g.focus(); }
		}

		anlaticiyaCevir(i) {
			const s = this.belge.satirlar[i];
			this.anlikVe(() => C.turDegistir(s, "anlatici", { metin: s.ad + ": " + (s.ifade ? `[#${s.ifade}] ` : "") + s.metin }));
		}

		yenidenAdlandir(eski, yeni) {
			yeni = C.dosyaAdi(yeni).replace(/[^A-Za-z0-9_]/g, "_").replace(/^(\d)/, "_$1");
			if (!yeni || yeni === eski) return this.duzenCiz();
			if (C.basliklar(this.belge).includes(yeni)) { this.o.bildir(`“${yeni}” adında bir düğüm zaten var.`); return this.duzenCiz(); }
			this.anlikVe(() => {
				const L = this.belge.satirlar;
				for (const s of L) {
					if (s.tur === "baslik" && s.ad === eski) C.satirGuncelle(s, { ad: yeni });
					if ((s.tur === "git" || s.tur === "cagir") && s.hedef === eski) C.satirGuncelle(s, { hedef: yeni });
					if (s.tur === "secenek" && C.satirIciAtlamalar(s.metin).includes(eski)) C.satirGuncelle(s, { metin: s.metin.replace(new RegExp("(=><? )" + eski + "(?=\\s*($|\\[))"), "$1" + yeni) });
				}
				if (this.konum[eski]) { this.konum[yeni] = this.konum[eski]; delete this.konum[eski]; }
				this.secili = yeni;
			});
			if (this.o.dugumAdiDegisti) this.o.dugumAdiDegisti(eski, yeni);
		}

		// --- Dene: konuşmayı sohbet gibi oyna -----------------------------------------

		oynatBaslat(ad) {
			const kaynak = this.metin(), belge = this.duzBelge(kaynak);
			this.oynat = { gecmis: [], simdiki: ad, basAd: ad, adim: 0, zar: Math.random(), kip: this._kip || "oyun", kaynak, belge, bolumId: this.bolum.id, yigin: [], geri: [], deg: this.ilkDegerler(belge), islev: {}, degisen: new Set(), degAcik: this._degAcik !== false };
			this.dugumEtkisi(ad);
			this.oynatCiz();
		}

		/**
		 * Dene'nin oynattığı belge: içinde cümle ya da seçenek olan iç içe dallar ayrı düğümlere çıkarılır
		 * (akış aynı kalır); böylece koşulun yalnız tutan dalı söylenir, içerdeki seçenekler de sorulur.
		 */
		duzBelge(metin) {
			const b = C.belgeOku(metin, this.ayar()), bakilan = new Set();
			const dolu = (l) => l.some((x) => ["konusma", "anlatici", "secenek", "git", "cagir"].includes(x.s.tur) || dolu(x.cocuklar));
			for (;;) {
				const n = C.grafKur(b).dugumler.find((x) => x.ad && x.karmasik && !bakilan.has(x.ad) && x.govde.some((y) => y.s.tur === "secenek" || dolu(y.cocuklar)));
				if (!n) return b;
				bakilan.add(n.ad);
				C.dugumlereAyir(b, this.ayar(), n.ad);
			}
		}

		/** Dene'de başka bir diyaloğa geçiş. */
		oynatDiyalogu(id) {
			const o = this.oynat;
			o.kaynak = this.bolum.id === id ? this.metin() : this.o.metinAl(id);
			o.belge = this.duzBelge(o.kaynak);
			o.bolumId = id;
			for (const [k, v] of Object.entries(this.ilkDegerler(o.belge))) if (!(k in o.deg)) o.deg[k] = v;
		}

		/** Konuşma hedefe gider: düğüm, başka diyalog, bitiş ya da çağıran parçaya dönüş. */
		oynatGit(hedef) {
			const o = this.oynat;
			o.adim = 0; o.zar = Math.random();
			if (hedef === "END!") o.yigin = [];
			if (hedef === "END" || hedef === "END!") {
				const c = o.yigin.pop();
				if (!c) { o.simdiki = null; return; }
				Object.assign(o, c);
				return;
			}
			const c = this.capraz(hedef);
			if (c) this.oynatDiyalogu(c.id);
			o.simdiki = c ? c.dugum : hedef;
			this.dugumEtkisi(o.simdiki);
		}

		/** Son seçimden (ya da "Sonra" ile geçişten) önceki hâli saklar / geri getirir. */
		oynatSakla() {
			const o = this.oynat;
			o.geri.push(Object.assign({}, o, { gecmis: o.gecmis.slice(), yigin: o.yigin.map((x) => ({ ...x })), deg: { ...o.deg }, islev: { ...o.islev }, degisen: new Set(o.degisen), geri: null }));
			if (o.geri.length > 200) o.geri.shift();
		}
		oynatGeri() {
			const o = this.oynat, x = o && o.geri.pop();
			if (!x) return;
			this.oynat = Object.assign(x, { geri: o.geri, kip: o.kip, degAcik: o.degAcik });
			this.oynatCiz();
		}

		/** Düğümde sırayla söylenenler: rastgele öbeklerden biri, koşulu tutmayan cümleler hariç. */
		oynatSatirlari(b, n, zar) {
			const L = b.satirlar, a = [];
			for (let i = n.bas; i < n.son; i++) {
				const s = L[i];
				if (s.tur === "komut" || s.tur === "cagir") { a.push({ s, i, komut: s.tur === "komut" }); continue; }
				if (s.tur !== "konusma" && s.tur !== "anlatici") continue;
				const kosul = (x) => { const k = /\[if\s+(.*?)\s*\/?\]/.exec(x.metin || ""), r = k && this.degHesapla(k[1]); return !r || r.bilinmiyor || !!r.deger; };
				if (!s.rast) { if (kosul(s)) a.push({ s, i }); continue; }
				const grup = [];
				while (i < n.son && L[i].rast) { if (kosul(L[i])) grup.push({ s: L[i], i }); i++; }
				i--;
				let r = zar * grup.reduce((t, x) => t + (+x.s.rast || 1), 0);
				const sec = grup.find((x) => (r -= +x.s.rast || 1) < 0) || grup[grup.length - 1];
				if (sec) a.push(sec);
			}
			return a;
		}

		/** Oyun kutusunda sırayla çıkanlar: komutlar ve cümlesi yazılmamış satırlar atlanır. */
		soylenenler(satirlar) {
			const bilinen = new Set(this.o.karakterler());
			return satirlar.filter((x) => !x.komut && !C.cumlesiz(x.s, bilinen));
		}

		// --- Dene: değişkenler ---------------------------------------------------------

		/** Belgedeki bütün hikâye değişkenleri, ilk atamalarının türüne göre başlangıç değeriyle. */
		ilkDegerler(belge) {
			belge = belge || this.oynat.belge;
			const ayar = this.ayar(), d = {};
			for (const s of belge.satirlar) {
				if (s.tur === "degisken" && !(s.ad in d)) {
					const v = String(s.deger || "").trim();
					d[s.ad] = /^-?\d/.test(v) ? 0 : /^["']/.test(v) ? "" : false;
				}
			}
			for (const s of belge.satirlar)
				for (const ad of C.degiskenleriBul([s.kosul, s.metin, s.deger].filter(Boolean).join(" "), ayar)) if (!(ad in d)) d[ad] = false;
			return d;
		}

		/** İfadeyi Dene'nin o anki değerleriyle hesaplar. Bilinmeyen bir şey varsa { bilinmiyor: true }. */
		degHesapla(ifade) {
			const o = this.oynat, onek = (this.ayar().degisken_oneki || "hikaye") + ".";
			try {
				const deger = C.ifadeHesapla(ifade, (ad) => {
					if (ad.startsWith(onek)) { const k = ad.slice(onek.length); return k in o.deg ? o.deg[k] : false; }
					throw new Error("bilinmiyor");
				}, (ad, arglar, ham) => {
					if (ad === "esya_var") return !!o.islev[ham];
					if (ham in o.islev) return o.islev[ham];
					o.islev[ham] = false;
					return false;
				});
				return { deger };
			} catch (e) { return { bilinmiyor: true }; }
		}

		/** Tek satırın etkisi: atama ya da eşya komutu. */
		satirEtkisi(s) {
			const o = this.oynat;
			if (s.tur === "degisken") {
				const r = this.degHesapla(s.deger);
				if (r.bilinmiyor) return;
				let v = r.deger;
				if (s.islem) {
					// += -= *= /=: eski değerle; eski değer yoksa (ya da sayı değilse) 0
					const eski = typeof o.deg[s.ad] === "number" ? o.deg[s.ad] : (typeof o.deg[s.ad] === "string" && s.islem === "+=" ? o.deg[s.ad] : 0);
					if (s.islem === "/=" && !v) return; // sıfıra bölme: oyunda da hata olur, değeri bozma
					v = s.islem === "+=" ? eski + v : s.islem === "-=" ? eski - v : s.islem === "*=" ? eski * v : s.islem === "/=" ? eski / v : v;
				}
				o.deg[s.ad] = v; o.degisen.add(s.ad);
			} else if (s.tur === "komut" && (s.ad === "esya_ver" || s.ad === "esya_al") && s.argumanlar[0] !== undefined) {
				const k = `esya_var(${C.tirnakla(C.degerOku(s.argumanlar[0]))})`;
				o.islev[k] = s.ad === "esya_ver";
				o.degisen.add(k);
			}
		}

		/** [bas, son) aralığında en dıştaki hizanın girintisi. */
		enDisHiza(bas, son) {
			const L = this.oynat.belge.satirlar;
			let g = Infinity;
			for (let i = bas; i < son; i++) if (L[i].tur !== "bos" && L[i].tur !== "baslik" && L[i].tur !== "yorum") g = Math.min(g, L[i].girinti);
			return g;
		}

		/**
		 * Bloğun etkilerini sırayla uygular: en dış hizadaki atamalar, ve koşul zincirlerinde tutan dalın içindekiler.
		 * Düğümün çıkışı olan zincirler (atlamanın olduğu) burada atlanır; onlar çıkış seçilince uygulanır.
		 * Seçeneklerin içi de seçilince uygulanır.
		 */
		blokEtkisi(bas, son, cikisSatirlari) {
			const b = this.oynat.belge, L = b.satirlar;
			const g = this.enDisHiza(bas, son);
			if (g === Infinity) return;
			for (let i = bas; i < son; i++) {
				const s = L[i];
				if (s.girinti !== g || s.tur === "baslik") continue;
				if (s.tur === "kosul" && s.kosulTur === "if") {
					const zincir = [i];
					let k = C.blokSonu(b, i);
					for (;;) {
						while (k < son && (L[k].tur === "bos" || L[k].tur === "yorum")) k++;
						if (k < son && L[k].tur === "kosul" && L[k].girinti === g && L[k].kosulTur !== "if") { zincir.push(k); k = C.blokSonu(b, k); }
						else break;
					}
					i = k - 1;
					if (cikisSatirlari && zincir.some((z) => cikisSatirlari.has(z))) continue;
					for (const z of zincir) {
						const kz = L[z];
						let tutuyor = true;
						if (kz.kosulTur !== "else") {
							const r = this.degHesapla(kz.kosul);
							if (r.bilinmiyor) break; // bilinmiyorsa hiçbir dalı uygulama
							tutuyor = !!r.deger;
						}
						if (tutuyor) { this.blokEtkisi(z + 1, C.blokSonu(b, z)); break; }
					}
					continue;
				}
				this.satirEtkisi(s);
			}
		}

		/** Düğüme girerken: düğümün gövdesindeki etkiler (çıkışlardakiler hariç). */
		dugumEtkisi(ad) {
			const n = ad && C.grafKur(this.oynat.belge).adlar.get(ad);
			if (!n) return;
			this.blokEtkisi(n.bas, n.son, new Set(n.portlar.map((p) => p.satir).filter((x) => x !== undefined)));
		}

		/** Bir çıkıştan geçince: çıkışın kendi bloğundaki atamalar, sonra yeni düğümünkiler. */
		cikistanGec(p) {
			const o = this.oynat;
			this.oynatSakla();
			o.degisen = new Set();
			if (p.satir !== undefined && o.belge.satirlar[p.satir]) this.blokEtkisi(p.satir + 1, C.blokSonu(o.belge, p.satir));
			o.gecmis.push({ ad: o.simdiki, belge: o.belge, zar: o.zar, secim: this.portYazisi(p) });
			this.oynatGit(p.hedef);
			this.oynatCiz();
		}

		/** Her çıkış için: tutuyor mu (true/false), bilinmiyor mu (null). Koşul zincirinde ilk tutan seçilir. */
		cikisDurumlari(n) {
			const sonuc = new Map();
			let zincirTuttu = false;
			for (const p of n.portlar) {
				if (p.tur === "kosul" || p.tur === "degilse_yok") {
					if (p.kosulTur === "if") zincirTuttu = false;
					if (p.tur === "degilse_yok" || p.kosulTur === "else") { sonuc.set(p, zincirTuttu === null ? null : !zincirTuttu); continue; }
					if (zincirTuttu === true) { sonuc.set(p, false); continue; }
					const r = this.degHesapla(p.etiket);
					if (r.bilinmiyor) { sonuc.set(p, null); zincirTuttu = null; }
					else { sonuc.set(p, !!r.deger); if (r.deger) zincirTuttu = true; }
				} else if (p.tur === "secenek") {
					const m = /\[if\s+(.*?)\s*\/?\]/.exec(p.etiket || "");
					if (!m) { sonuc.set(p, true); continue; }
					const r = this.degHesapla(m[1]);
					sonuc.set(p, r.bilinmiyor ? null : !!r.deger);
				} else sonuc.set(p, true);
			}
			return sonuc;
		}

		/** Oynatırken değişkenleri gösteren ve elle değiştirmeye izin veren kutu. */
		degiskenPaneli() {
			const o = this.oynat;
			const adlar = Object.keys(o.deg).sort(), islevler = Object.keys(o.islev).sort();
			const olaylar = this.olayHaritasi();
			const kap = el("details", { class: "deg-paneli", open: o.degAcik ? true : null });
			kap.addEventListener("toggle", () => { o.degAcik = this._degAcik = kap.open; });
			kap.append(el("summary", null, t("Değişkenler ({sayi})", { sayi: adlar.length + islevler.length })));
			if (!adlar.length && !islevler.length) { kap.append(el("div", { class: "deg-bos" }, "Bu belgede değişken yok.")); return kap; }
			const tablo = el("div", { class: "deg-liste" });
			const satir = (ad, deger, yaz) => {
				let girdi;
				if (typeof deger === "boolean") girdi = el("input", { type: "checkbox", checked: deger ? true : null, onchange: (e) => yaz(e.target.checked) });
				else if (typeof deger === "number") girdi = el("input", { type: "number", value: String(deger), onchange: (e) => yaz(parseFloat(e.target.value) || 0) });
				else girdi = el("input", { type: "text", value: String(deger), onchange: (e) => yaz(e.target.value) });
				const olay = olaylar.get(ad);
				tablo.append(el("label", { class: "deg-satir" + (o.degisen.has(ad) ? " degisti" : ""), title: o.degisen.has(ad) ? "Son adımda değişti" : (olay ? ad : "") },
					el("span", { class: "deg-ad" }, olay ? olay.etiket : ad, olay && olay.oyun ? el("small", null, " " + t("(oyundan)")) : ""), girdi));
			};
			for (const ad of adlar) satir(ad, o.deg[ad], (v) => { o.deg[ad] = v; o.degisen = new Set(); this.oynatCiz(); });
			for (const ad of islevler) satir(ad, o.islev[ad], (v) => { o.islev[ad] = v; o.degisen = new Set(); this.oynatCiz(); });
			kap.append(tablo, el("button", { class: "mini", onclick: () => { o.deg = this.ilkDegerler(); o.islev = {}; o.degisen = new Set(); this.oynatCiz(); } }, "Sıfırla"));
			return kap;
		}

		oynatCiz() {
			if (this.oynat && this.oynat.kip === "oyun") return this.oyunCiz();
			return this.sohbetCiz();
		}

		kipDugmeleri() {
			const o = this.oynat;
			const kip = (k, yazi) => el("button", { class: "mini" + (o.kip === k ? " secili" : ""), onclick: () => { o.kip = this._kip = k; this.oynatCiz(); } }, yazi);
			return el("span", { class: "kipler" },
				el("button", { class: "mini oynat-geri", disabled: !o.geri.length, title: "Son seçimi geri al; öbür cevabı dene", onclick: () => this.oynatGeri() }, "↶ Geri"),
				kip("oyun", "Oyun"), kip("sohbet", "Sohbet"),
				el("button", { class: "mini", onclick: () => { this.oynat = null; this.oynatKap.innerHTML = ""; this.onizle(this.onizlenen); } }, "Kapat"));
		}

		portYazisi(p) {
			return p.tur === "secenek" ? temizle(p.etiket) : p.tur === "kosul" ? (p.kosulTur === "else" ? t("Değilse") : t("Eğer {kosul}", { kosul: this.kosulYazisi(p.etiket) })) : p.tur === "degilse_yok" ? t("Değilse") : t("Devam");
		}

		/** Oyun kutusu: satır satır ilerler, düğüm bitince çıkışlar seçenek olarak çıkar. */
		oyunCiz() {
			const kap = this.oynatKap;
			if (!kap) return;
			kap.innerHTML = "";
			const o = this.oynat;
			let g = C.grafKur(o.belge);
			let n = o.simdiki && g.adlar.get(o.simdiki);
			// Sıradaki "ortak parça"ysa oraya geçilir; o bitince kalan cümlelerden devam edilir
			for (let k = 0; n && k < 50; k++) {
				const x = this.soylenenler(this.oynatSatirlari(o.belge, n, o.zar))[o.adim];
				if (!x || x.s.tur !== "cagir") break;
				o.yigin.push({ belge: o.belge, kaynak: o.kaynak, bolumId: o.bolumId, simdiki: o.simdiki, adim: o.adim + 1, zar: o.zar });
				this.oynatGit(x.s.hedef);
				g = C.grafKur(o.belge); n = o.simdiki && g.adlar.get(o.simdiki);
			}
			let gorunum;
			if (!o.simdiki) gorunum = { not: "Konuşma bitti" };
			else if (!n) gorunum = { not: `“${o.simdiki}” bulunamadı` };
			else {
				const satirlar = this.oynatSatirlari(o.belge, n, o.zar);
				const konusmalar = this.soylenenler(satirlar);
				const notlar = satirlar.filter((x, k) => x.komut && k <= satirlar.indexOf(konusmalar[o.adim] || satirlar[satirlar.length - 1]))
					.map((x) => `🎬 ${x.s.ad}(${x.s.argumanlar.map(C.degerOku).join(", ")})`);
				const not = notlar.length ? notlar.slice(-2).join("   ") : undefined;
				if (o.adim < konusmalar.length) {
					const { s, i } = konusmalar[o.adim];
					this.onizlenen = o.bolumId === this.bolum.id && this.belge.satirlar[i] && this.belge.satirlar[i].metin === s.metin ? i : undefined;
					const sonCumle = o.adim === konusmalar.length - 1;
					const secimler = sonCumle && n.portlar.length > 1 || (sonCumle && n.portlar[0] && (n.portlar[0].tur === "secenek" || n.portlar[0].tur === "kosul"));
					gorunum = { konusan: s.tur === "konusma" ? s.ad : "", ifade: s.ifade, metin: s.metin, not, devam: !secimler,
						tikla: secimler ? null : () => { this.oynat.adim++; this.oyunCiz(); } };
					o.sonSoz = { konusan: gorunum.konusan, ifade: s.ifade, metin: s.metin };
					if (secimler) gorunum.secenekler = this.cikisSecimleri(n);
				} else {
					// Bu düğümde cümle yoksa önceki cümle ekranda kalır, seçenekler onun yanında çıkar
					gorunum = { ...(konusmalar.length ? {} : o.sonSoz), not, secenekler: this.cikisSecimleri(n) };
					if (!n.portlar.length) gorunum.not = "Konuşma bitti";
				}
			}
			kap.append(this.oynatUst(), this.sahne(gorunum), this.girisDevam(!o.simdiki), this.degiskenPaneli());
		}

		/** Dene'nin üst çubuğu: başlık, giriş seçimi, kip düğmeleri. */
		oynatUst() {
			const girisler = C.girisler(this.oynat.belge).filter((x) => x.isaretli);
			const ust = el("div", { class: "oynat-ust" }, el("span", null, "Dene"));
			if (girisler.length) {
				const ilk = C.girisler(this.oynat.belge)[0];
				const liste = [...(ilk.isaretli ? [] : [[ilk.ad, t("Baştan ({ad})", { ad: ilk.ad })]]), ...girisler.map((x) => [x.ad, x.etiket])];
				const sec = this.secim(liste, this.oynat.basAd || "");
				sec.classList.add("giris-sec");
				sec.title = t("Hangi girişten başlasın? (olaylar sıfırlanır)");
				sec.addEventListener("change", () => { if (this.oynat.bolumId !== this.bolum.id) this.o.diyalogAc(this.oynat.bolumId); this.oynatBaslat(sec.value); });
				ust.append(sec);
			}
			ust.append(this.kipDugmeleri());
			return ust;
		}

		/** Konuşma bitince: olayları koruyarak başka bir girişten devam etme düğmeleri. */
		girisDevam(bitti) {
			const girisler = C.girisler(this.oynat.belge).filter((x) => x.isaretli);
			if (!bitti || !girisler.length) return "";
			return el("div", { class: "giris-devam" }, el("span", null, t("Sonra:")),
				...girisler.map((x) => el("button", { class: "mini", title: t("Olaylar hatırlanarak bu girişten devam et"), onclick: () => this.giristenDevam(x) }, "▶ " + x.etiket)));
		}

		giristenDevam(x) {
			const o = this.oynat;
			this.oynatSakla();
			if (o.simdiki) o.gecmis.push({ ad: o.simdiki, belge: o.belge, zar: o.zar, secim: "…" });
			o.gecmis.push({ giris: true, secim: t("Sonra: {ad}", { ad: x.etiket }) });
			o.simdiki = x.ad; o.basAd = x.ad; o.adim = 0; o.zar = Math.random(); o.yigin = []; o.degisen = new Set();
			this.dugumEtkisi(x.ad);
			this.oynatCiz();
		}

		cikisYazisi(p, durum) {
			let yazi = this.portYazisi(p);
			if (p.hedef === "END" || p.hedef === "END!") yazi = t("{yazi} (biter)", { yazi });
			if (durum === false) yazi += " " + t("(tutmuyor)");
			else if (durum === null) yazi += " (?)";
			else if (p.tur === "kosul" || p.tur === "degilse_yok") yazi = "✓ " + yazi;
			return yazi;
		}

		cikisSecimleri(n) {
			// Tek "Sonra" çıkışı: seçenek göstermeden devam et
			const durum = this.cikisDurumlari(n);
			return n.portlar.map((p) => ({
				yazi: this.cikisYazisi(p, durum.get(p)),
				kapali: durum.get(p) === false, tutuyor: durum.get(p) === true && (p.tur === "kosul" || p.tur === "degilse_yok"),
				tikla: () => this.cikistanGec(p),
			}));
		}

		sohbetCiz() {
			const kap = this.oynatKap;
			if (!kap) return;
			kap.innerHTML = "";
			const o = this.oynat;
			const kutu = el("div", { class: "sohbet" }), bilinen = new Set(this.o.karakterler());
			const dugumuYaz = (ad, belge = o.belge, zar = o.zar, derin = 0) => {
				const n = C.grafKur(belge).adlar.get(ad);
				if (!n) { kutu.append(el("div", { class: "sohbet-son" }, `“${ad}” bulunamadı`)); return null; }
				for (const { s } of this.oynatSatirlari(belge, n, zar)) {
					if (C.cumlesiz(s, bilinen)) continue;
					if (s.tur === "cagir") {
						// Ortak parça burada kısaca: ilk düğümünün cümleleri
						const c = this.capraz(s.hedef);
						if (derin < 5) dugumuYaz(c ? c.dugum : s.hedef, c ? this.duzBelge(this.o.metinAl(c.id)) : belge, zar, derin + 1);
					} else if (s.tur === "konusma") kutu.append(el("div", { class: "balon" }, el("b", null, s.ad), temizle(s.metin)));
					else if (s.tur === "anlatici") kutu.append(el("div", { class: "balon anlatici" }, temizle(s.metin)));
				}
				return n;
			};
			for (const adim of o.gecmis) {
				if (adim.giris) { kutu.append(el("div", { class: "sohbet-giris" }, adim.secim)); continue; }
				dugumuYaz(adim.ad, adim.belge, adim.zar); kutu.append(el("div", { class: "secim-yapildi" }, adim.secim));
			}
			const n = o.simdiki ? dugumuYaz(o.simdiki) : null;
			const secimler = el("div", { class: "secimler" });
			if (n) for (const x of this.cikisSecimleri(n)) secimler.append(el("button", { class: (x.kapali ? "kapali" : "") + (x.tutuyor ? " tutuyor" : ""), onclick: x.tikla }, x.yazi));
			if (!o.simdiki) kutu.append(el("div", { class: "sohbet-son" }, "Konuşma bitti"));
			kap.append(this.oynatUst(), kutu, secimler, this.girisDevam(!o.simdiki), this.degiskenPaneli());
			kutu.scrollTop = kutu.scrollHeight;
		}
	}

	window.DalPaneli = DalPaneli;
})();
