// Biçim modülleri ve markasızlık testleri.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const C = require("../ortak/cekirdek.js");
const KIMLIK = require("../ortak/kimlik.js");

test(".dialogue biçimi kayıtlı ve uzantıdan bulunuyor", () => {
	assert.equal(C.bicimBul("diyaloglar/kule.dialogue").kimlik, "dialogue");
	assert.equal(C.bicimBul("resim.png"), null);
	assert.equal(C.varsayilanBicim().kimlik, "dialogue");
});

test("başka bir biçim eklenebiliyor ve çekirdek onu kullanıyor", () => {
	// Oyuncak bir biçim: "@Karakter metin" konuşma, "> başlık" başlık
	C.bicimKaydet({
		kimlik: "oyuncak", ad: "Oyuncak", uzantilar: [".oyuncak"], girintiKarakteri: "\t", bitisHedefleri: ["SON"],
		satirCozumle: (g) => g === "" ? { tur: "bos" } : g.startsWith(">") ? { tur: "baslik", ad: g.slice(1).trim() }
			: g.startsWith("@") ? { tur: "konusma", ad: g.slice(1).split(" ")[0], ifade: "", metin: g.split(" ").slice(1).join(" ") } : { tur: "ham" },
		satirUret: (s, t) => s.tur === "baslik" ? "> " + s.ad : s.tur === "konusma" ? t + "@" + s.ad + " " + s.metin : s.tur === "bos" ? "" : s.ham,
		yeniDosya: (ad) => "> " + ad + "\n",
	});
	const bicim = C.bicimBul("x.oyuncak");
	const metin = "> giris\n@Ada Merhaba\nbilinmeyen satır\n";
	const b = C.belgeOku(metin, null, bicim);
	assert.deepEqual(b.satirlar.map((s) => s.tur), ["baslik", "konusma", "ham"]);
	assert.equal(C.belgeYaz(b), metin);
	C.satirGuncelle(b.satirlar[1], { metin: "Selam" });
	assert.equal(C.belgeYaz(b), "> giris\n@Ada Selam\nbilinmeyen satır\n");
	// Biçime özgü kural çekirdeğe sızmıyor: .dialogue'un ":" uyarısı burada yok
	assert.ok(!C.incele(b).some((u) => u.duzelt === "anlatici"));
});

test("arayüz ve çekirdekte motor/eklenti markası geçmiyor, ad tek yerde", () => {
	// Biçim modülleri (ortak/bicimler/) desteklenen biçimin adını taşıyabilir; geri kalan her şey markasız.
	const dosyalar = ["arayuz/index.html", "arayuz/uygulama.js", "arayuz/panel.js", "arayuz/stil.css", "arayuz/tema.js",
		"ana/ana.js", "ana/depo.js", "ana/disa-aktar.js", "ana/onyukle.js", "ortak/cekirdek.js", "ortak/dal-agaci.js"];
	for (const d of dosyalar) {
		const m = fs.readFileSync(path.join(__dirname, "..", d), "utf8");
		assert.ok(!/godot|dialogue manager/i.test(m), d + " içinde marka adı var");
		assert.ok(!m.includes(KIMLIK.ad), d + " içinde uygulama adı sabit yazılmış (kod/kimlik.js'ten gelmeli)");
	}
});

test(".dialogue: '\\:' kaçışından sonraki ': ' doğru yerden ayrılır", () => {
	const s = C.satirCozumle("Not\\: x: merhaba");
	assert.equal(s.tur, "konusma");
	assert.equal(s.ad, "Not\\: x");
	assert.equal(s.metin, "merhaba");
	s.degisti = true;
	assert.equal(C.satirUret(s), "Not\\: x: merhaba");
});

test(".dialogue: içeri alınan blokta do/%/set gibi ham satırlar da kayar", () => {
	const b = C.belgeOku("~ start\n- Yes\n\tdo x()\n\t% A: hi\n\tNathan: ok\n=> END\n");
	C.girintiDegistir(b, 1, 1);
	assert.equal(C.belgeYaz(b), "~ start\n\t- Yes\n\t\tdo x()\n\t\t% A: hi\n\t\tNathan: ok\n=> END\n");
});

test(".dialogue: $> hikaye.x += 1 (ve -=, *=, /=) değişken satırı sayılır ve aynen yazılır", () => {
	for (const islem of ["+=", "-=", "*=", "/="]) {
		const s = C.satirCozumle(`\t$> hikaye.para ${islem} 2`);
		assert.equal(s.tur, "degisken", islem);
		assert.equal(s.islem, islem);
		assert.equal(s.deger, "2");
		s.degisti = true;
		assert.equal(C.satirUret(s), `\t$> hikaye.para ${islem} 2`);
	}
	const d = C.satirCozumle("$> hikaye.a = 1");
	assert.equal(d.islem, undefined);
	assert.equal(C.satirCozumle("$> hikaye.a == 1").tur, "ham");
});
