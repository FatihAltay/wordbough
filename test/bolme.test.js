// Diyaloğu bölme/birleştirme, diyaloglar arası bağlantılar, rastgele cümle, ortak parça, bir kerelik seçenek, oynatıcı ve yol testi.
const test = require("node:test");
const assert = require("node:assert/strict");
const C = require("../ortak/cekirdek.js");
const B = require("../ortak/bolme.js");
const O = require("../ortak/oynatici.js");
const A = require("../ortak/aktarim.js");
const K = require("../ortak/kontrol.js");
const { dalSatirlari } = require("../ortak/dal-agaci.js");
const ayar = C.VARSAYILAN_AYAR;

/** Aynı seçimlerle (seçim dizisi) duyulan her şey. */
function oyna(bolumler, secimler, bas) {
	const m = O.kur({ bolumler, ayar, rastgele: () => 0 });
	m.basla(bas || bolumler[0].id);
	const duyulan = [], s = secimler.slice();
	for (let i = 0; i < 300; i++) {
		const x = m.sonraki();
		if (x.tur === "bitti") break;
		if (x.tur === "secenek") { duyulan.push("? " + x.secenekler.map((y) => y.yazi).join("|")); if (!s.length) break; m.sec(s.shift() % x.secenekler.length); continue; }
		duyulan.push(x.tur + ":" + (x.karakter || "") + ":" + (x.metin || x.ad || ""));
	}
	return duyulan;
}
const yollar = [];
for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) for (let c = 0; c < 2; c++) yollar.push([a, b, c, a, b]);

const HIKAYE = `# @olay: anahtar = Anahtarı buldu
~ baslangic
Ada: Merhaba
Kuzgun: Kapı kilitli.
Ada: Ne yapalım?
- Ara => ara
- Bekle => bekle
- Git => END

~ ara
Ada: Buldum!
$> hikaye.anahtar = true
=> son

~ bekle
Ada: Bekledim.
if hikaye.anahtar
	Ada: Anahtar bende.
	- Aç
		Ada: Açıldı.
	- Açma => son
else
	Kuzgun: Anahtar yok.
=> son

~ son
Kuzgun: Bitti.
=> END
`;

test("her satırdan bölmek konuşmayı değiştirmez; birleştirince de aynı kalır", () => {
	const L = C.belgeOku(HIKAYE).satirlar;
	const asil = yollar.map((y) => oyna([{ id: "a", ad: "Diyalog 1", metin: HIKAYE }], y));
	let n = 0;
	L.forEach((s, i) => {
		const r = B.bol(HIKAYE, i, ayar, { ad: "Diyalog 1", yeniAd: "Diyalog 2" });
		if (r.hata) { assert.ok(["yer", "grup"].includes(r.hata) || s.tur === "yorum", i + " " + r.hata); return; }
		n++;
		const iki = [{ id: "a", ad: "Diyalog 1", metin: r.ilk }, { id: "b", ad: "Diyalog 2", metin: r.ikinci }];
		assert.deepEqual(yollar.map((y) => oyna(iki, y)), asil, "satır " + i + "\n" + r.ilk + "\n--\n" + r.ikinci);
		for (const x of iki) assert.deepEqual(C.incele(C.belgeOku(x.metin), Object.assign({}, ayar, { karakterler: ["Ada", "Kuzgun"] }, K.belgeBilgisi(iki, ayar))).filter((u) => u.seviye === "hata"), [], "satır " + i);
		const bir = B.birlestir(r.ilk, "Diyalog 1", r.ikinci, "Diyalog 2", ayar);
		assert.ok(!bir.metin.includes("diyalog_"), bir.metin);
		assert.deepEqual(yollar.map((y) => oyna([{ id: "a", ad: "Diyalog 1", metin: bir.metin }], y)), asil, "birleşik, satır " + i + "\n" + bir.metin);
	});
	assert.ok(n >= 12, String(n));
});

test("ortadan bölünce yalnız devamı taşınır; başka yerden gelinen düğüm yerinde kalır", () => {
	const i = C.belgeOku(HIKAYE).satirlar.findIndex((s) => s.metin === "Buldum!");
	const r = B.bol(HIKAYE, i, ayar, { ad: "Diyalog 1", yeniAd: "Oda sahnesi" });
	assert.deepEqual(r.tasinan, ["ara_devam"]);
	assert.match(r.ilk, /~ ara\n=> oda_sahnesi\/ara_devam/);
	assert.match(r.ikinci, /=> diyalog_1\/son/);
	assert.match(r.ikinci, /^# @olay: anahtar/); // kullandığı olayın tanımı da gelir
	// Baştan bölüp birleştirince düz konuşma eskisi gibi tek düğüm
	const duz = "~ a\nAda: 1\nAda: 2\nAda: 3\n=> END\n";
	const b2 = B.bol(duz, 2, ayar, { ad: "X", yeniAd: "Y" });
	assert.equal(b2.ikinci, "~ a_devam\nAda: 2\nAda: 3\n=> END\n");
	assert.equal(B.birlestir(b2.ilk, "X", b2.ikinci, "Y", ayar).metin, duz);
});

test("seçenek grubunun ortasından ve Değilse'den bölünmez", () => {
	const L = C.belgeOku(HIKAYE);
	assert.equal(B.engel(L, L.satirlar.findIndex((s) => s.tur === "secenek" && s.metin.startsWith("Bekle"))), "grup");
	assert.equal(B.engel(L, L.satirlar.findIndex((s) => s.kosulTur === "else")), "grup");
	assert.equal(B.engel(L, L.satirlar.findIndex((s) => s.tur === "secenek")), null);
});

test("diyalog adı değişince ona gelen bağlantılar da değişir", () => {
	assert.equal(B.adDegisti("~ a\n- Git => diyalog_2/x\n=> diyalog_2/y\n=>< baska/z\n", ayar, "Diyalog 2", "Çatı Katı"), "~ a\n- Git => cati_kati/x\n=> cati_kati/y\n=>< baska/z\n");
	assert.deepEqual(B.hedefCoz("diyalog_2/x", [{ id: "q", ad: "Diyalog 2", metin: "~ x\n" }]), { id: "q", ad: "Diyalog 2", dugum: "x" });
	assert.equal(B.hedefCoz("diyalog_2/yok", [{ id: "q", ad: "Diyalog 2", metin: "~ x\n" }]), null);
});

test("kâğıtta bölünen yer 'Devamı: …' diye görünür", () => {
	const iki = [{ id: "a", ad: "Diyalog 1", metin: "~ a\nAda: 1\n=> diyalog_2/b\n" }, { id: "b", ad: "Diyalog 2", metin: "~ b\nAda: 2\n=> END\n" }];
	const s = dalSatirlari(C.belgeOku(iki[0].metin), Object.assign({}, ayar, K.belgeBilgisi(iki, ayar)));
	assert.equal(s[s.length - 1].metin, "Devamı: Diyalog 2");
	assert.equal(s[s.length - 1].capraz, "diyalog_2/b");
});

test("rastgele cümle: okunur, aynen yazılır, ağırlığa göre seçilir, Ink ve Yarn'a aktarılır", () => {
	const m = "~ a\n% Ada: bir\n%3 Ada: iki\n% üç\nAda: son\n=> END\n";
	const b = C.belgeOku(m);
	assert.deepEqual(b.satirlar.slice(1, 4).map((s) => [s.tur, s.rast]), [["konusma", "1"], ["konusma", "3"], ["anlatici", "1"]]);
	for (const s of b.satirlar) s.degisti = true;
	assert.equal(C.belgeYaz(b), m);
	const say = {};
	let r = 0;
	const o = O.kur({ bolumler: [{ id: "a", ad: "A", metin: m }], ayar, rastgele: () => ((r += 0.2) % 1) });
	for (let i = 0; i < 100; i++) { o.basla("a"); const x = o.sonraki().metin; say[x] = (say[x] || 0) + 1; assert.equal(o.sonraki().metin, "son"); }
	assert.ok(say.iki > say.bir && say["üç"] > 0, JSON.stringify(say));
	const ink = A.inkYaz([{ ad: "A", metin: m }], ayar);
	assert.match(ink.metin, /\{ shuffle:\n\t- Ada: bir\n\t- Ada: iki\n\t- üç\n\}\nAda: son/);
	assert.equal(ink.atlananlar.length, 1);
	assert.match(A.yarnYaz([{ ad: "A", metin: m }], ayar).metin, /=> Ada: bir\n=> Ada: iki\n=> üç\nAda: son/);
});

test("ortak parça: gider, bitince kaldığı yere döner; END! bütün konuşmayı bitirir", () => {
	const m = "~ a\nAda: 1\n=>< ortak\nAda: 2\n=> END\n~ ortak\nKuzgun: selam\n=> END\n";
	assert.deepEqual(oyna([{ id: "a", ad: "A", metin: m }], []), ["konusma:Ada:1", "konusma:Kuzgun:selam", "konusma:Ada:2"]);
	assert.deepEqual(oyna([{ id: "a", ad: "A", metin: m.replace("selam\n=> END", "selam\n=> END!") }], []), ["konusma:Ada:1", "konusma:Kuzgun:selam"]);
	const iki = [{ id: "a", ad: "A", metin: "~ a\n=>< selamlar/s\nAda: 2\n=> END\n" }, { id: "b", ad: "Selamlar", metin: "~ s\nKuzgun: selam\n=> END\n" }];
	assert.deepEqual(oyna(iki, []), ["konusma:Kuzgun:selam", "konusma:Ada:2"]);
	assert.ok(!C.incele(C.belgeOku(m), ayar).some((u) => u.duzelt === "giris"), "ortak parça ulaşılamaz sayılmaz");
});

test("bir kerelik seçenek: seçilince kaybolur; kapatınca satır eski hâline döner", () => {
	const m = "~ a\nAda: Sor.\n- Kimsin? => kim\n- Hoşça kal [if hikaye.x] => END\n~ kim\nKuzgun: Kuzgun.\n=> a\n";
	const b = C.belgeOku(m);
	assert.ok(C.birKezAyarla(b, 2, true, ayar));
	const y = C.belgeYaz(b);
	assert.match(y, /- Kimsin\? \[if not hikaye\.secildi_kimsin \/\]\n\t\$> hikaye\.secildi_kimsin = true\n\t=> kim/);
	const g = C.grafKur(C.belgeOku(y)).dugumler[0];
	assert.equal(g.bitis, "secenek"); assert.equal(g.karmasik, false); assert.equal(g.portlar[0].hedef, "kim");
	const o = O.kur({ bolumler: [{ id: "a", ad: "A", metin: y.replace("[if hikaye.x] ", "") }], ayar });
	o.basla("a"); o.sonraki();
	assert.equal(o.sonraki().secenekler.length, 2); o.sec(0); o.sonraki(); o.sonraki();
	assert.deepEqual(o.sonraki().secenekler.map((x) => x.yazi), ["Hoşça kal"]);
	// Koşulu olan seçenekte ikisi birlikte
	const i = b.satirlar.findIndex((s) => s.tur === "secenek" && s.metin.startsWith("Hoşça"));
	C.birKezAyarla(b, i, true, ayar);
	assert.match(C.belgeYaz(b), /\[if hikaye\.x and not hikaye\.secildi_hosca_kal \/\]/);
	assert.equal(C.birKezAyir(b.satirlar[i].metin, ayar).metin, "Hoşça kal [if hikaye.x /]");
	C.birKezAyarla(b, 2, false, ayar);
	assert.match(C.belgeYaz(b), /- Kimsin\?\n\t=> kim/);
	// Ayır bunu bozmaz
	const ic = C.belgeOku("~ a\nif hikaye.y\n\tAda: 1\n- S [if not hikaye.secildi_s /]\n\t$> hikaye.secildi_s = true\n\t=> END\n- T => END\n");
	C.dugumlereAyir(ic, ayar);
	assert.match(C.belgeYaz(ic), /- S \[if not hikaye\.secildi_s \/\]\n\t\$> hikaye\.secildi_s = true\n\t=> END/);
});

test("oynatıcı: iç içe koşulda yalnız tutan dal; geri alma", () => {
	const m = "~ a\n$> hikaye.v = true\nif hikaye.v\n\tAda: evet\nelse\n\tAda: hayir\nAda: sonra\n- X\n\tAda: x\n- Y\n\tAda: y\nAda: ortak\n=> END\n";
	assert.deepEqual(oyna([{ id: "a", ad: "A", metin: m }], [1]), ["konusma:Ada:evet", "konusma:Ada:sonra", "? X|Y", "konusma:Ada:y", "konusma:Ada:ortak"]);
	const o = O.kur({ bolumler: [{ id: "a", ad: "A", metin: m }], ayar });
	o.basla("a"); o.sonraki(); o.sonraki(); o.sonraki();
	const s = o.sakla(); o.sec(0); assert.equal(o.sonraki().metin, "x");
	o.don(s); o.sec(1); assert.equal(o.sonraki().metin, "y");
	o.don(s); o.sec(0); assert.equal(o.sonraki().metin, "x");
});

test("akış: yazı ve diyaloglar sırayla; bölünen kutuya arasındaki yazı okunarak geçilir, gidilmeyen devam atlanır", () => {
	const bolumler = [{ id: "a", ad: "Diyalog 1", metin: "~ a\nAda: 1\n- Devam => diyalog_2/b\n- Bitir => END\n" }, { id: "b", ad: "Diyalog 2", metin: "~ b\nAda: 2\n=> END\n" }];
	const akis = [{ tur: "yazi", metin: "giriş" }, { tur: "diyalog", id: "a" }, { tur: "yazi", metin: "ara" }, { tur: "diyalog", id: "b" }, { tur: "yazi", metin: "son" }];
	const gez = (sec) => { const m = O.kur({ bolumler, ayar, akis }), d = []; for (;;) { const x = m.sonraki(); if (x.tur === "bitti") return d; if (x.tur === "secenek") m.sec(sec); else d.push(x.metin); } };
	assert.deepEqual(gez(0), ["giriş", "1", "ara", "2", "son"]);
	assert.deepEqual(gez(1), ["giriş", "1", "ara", "son"]);
});

test("yol testi: hiç görülmeyen satırı, kapalı kalan seçenekleri ve sonsuz döngüyü bulur", () => {
	const r = O.yolTesti([{ id: "a", ad: "A", metin: "~ a\nAda: 1\nif 1 > 2\n\tAda: asla\n- X => a2\n- Y => b\n~ a2\nAda: 2\n- Kapalı [if false /] => END\n~ b\nAda: döner\n=> b\n" }], ayar, { sure: 100 });
	assert.deepEqual(r.gorulmeyen.map((x) => x.satir), [3, 8]);
	assert.deepEqual(r.takilan.map((x) => x.neden).sort(), ["dongu", "kapali"]);
	const temiz = O.yolTesti([{ id: "a", ad: "A", metin: HIKAYE }], ayar, { sure: 100 });
	assert.ok(temiz.oyun > 50);
	assert.deepEqual([temiz.gorulmeyen, temiz.takilan], [[], []]);
});
