// Senaryo biçimi: senaryo öğeleri ile .dialogue arasında çeviri, Word çıktısı.
const test = require("node:test");
const assert = require("node:assert/strict");
const S = require("../ortak/senaryo.js");
const C = require("../ortak/cekirdek.js");

const OGELER = [
	{ tur: "sahne", metin: "İç. Ev - gece" },
	{ tur: "eylem", metin: "Ada pencereden bakar. Not: kapı açık" },
	{ tur: "karakter", metin: "ada" },
	{ tur: "parantez", metin: "(fısıltıyla)" },
	{ tur: "diyalog", metin: "Kim var orada?" },
	{ tur: "diyalog", metin: "Cevap ver." },
	{ tur: "karakter", metin: "Kuzgun" },
	{ tur: "diyalog", metin: "Benim." },
	{ tur: "eylem", metin: "- liste gibi başlayan eylem" },
	{ tur: "gecis", metin: "Kesme" },
];

test("senaryo diyaloğa çevrilir; ad yazılışı bilinen karaktere uyar, oyunun yanlış okuyacağı satırlar not olur", () => {
	const m = S.diyalogaCevir(OGELER, ["Ada"]);
	assert.equal(m, [
		"~ baslangic", "# sahne: İç. Ev - gece", "Ada pencereden bakar. Not\\: kapı açık", "# (fısıltıyla)",
		"Ada: Kim var orada?", "Ada: Cevap ver.", "Kuzgun: Benim.", "# eylem: - liste gibi başlayan eylem", "# geçiş: Kesme", "=> END", "",
	].join("\n"));
	const b = C.belgeOku(m);
	assert.deepEqual(b.satirlar.map((s) => s.tur), ["baslik", "yorum", "anlatici", "yorum", "konusma", "konusma", "konusma", "yorum", "yorum", "git"]);
	assert.equal(b.satirlar[2].metin, "Ada pencereden bakar. Not: kapı açık");
});

test("diyalog senaryoya geri çevrilince öğeler aynı çıkar", () => {
	const r = S.senaryoyaCevir(S.diyalogaCevir(OGELER, ["Ada"]));
	assert.deepEqual(r.ogeler, OGELER.map((o) => (o.tur === "karakter" && o.metin === "ada" ? { tur: "karakter", metin: "Ada" } : o)));
});

test("başlıkları => ile izler; ifade etiketleri korunur", () => {
	const r = S.senaryoyaCevir("~ a\n# @giris: Kapı\nAda: [#mutlu] Selam\n=> b\n~ b\nKuzgun: Selam.\n=> END\n");
	assert.deepEqual(r.ogeler, [{ tur: "karakter", metin: "Ada" }, { tur: "diyalog", metin: "[#mutlu] Selam" }, { tur: "karakter", metin: "Kuzgun" }, { tur: "diyalog", metin: "Selam." }]);
});

test("seçenekli, koşullu, olaylı ya da kopuk diyalog çevrilmez", () => {
	assert.equal(S.senaryoyaCevir("~ a\nAda: x\n- Evet => END\n").hata, "secenek");
	assert.equal(S.senaryoyaCevir("~ a\nif hikaye.x\n\t=> END\n").hata, "kosul");
	assert.equal(S.senaryoyaCevir("~ a\n$> hikaye.x = true\n=> END\n").hata, "komut");
	assert.equal(S.senaryoyaCevir("~ a\nAda: x\n=> END\n~ b\nAda: y\n=> END\n").hata, "kopuk");
});

test("Word: senaryo blokları Courier ve senaryo girintileriyle yazılır", async () => {
	const { docxYap } = require("../ana/disa-aktar.js");
	const JSZip = require("jszip");
	const buf = await docxYap([
		{ tur: "senaryo", sn: "sahne", parcalar: [{ metin: "İÇ. EV - GECE" }] },
		{ tur: "senaryo", sn: "karakter", parcalar: [{ metin: "ADA" }] },
		{ tur: "senaryo", sn: "diyalog", parcalar: [{ metin: "Kim o?" }] },
		{ tur: "senaryo", sn: "gecis", parcalar: [{ metin: "KESME" }] },
	], { font: "Times New Roman", boyut: 12 });
	const xml = await (await JSZip.loadAsync(buf)).file("word/document.xml").async("string");
	assert.match(xml, /Courier New/);
	assert.match(xml, /<w:ind w:left="3400"\/>/);
	assert.match(xml, /<w:ind w:left="1800" w:right="1600"\/>/);
	assert.match(xml, /<w:jc w:val="right"\/>/);
	assert.match(xml, /İÇ\. EV - GECE/);
});

const CUTSCENE = [
	{ tur: "cutscene", metin: "Köprü" }, { tur: "kamera", metin: "Uzak plan: köprü" }, { tur: "eylem", metin: "Ada köprüye çıkar." },
	{ tur: "ses", metin: "rüzgâr" }, { tur: "karakter", metin: "Ada" }, { tur: "diyalog", metin: "Geldik." },
	{ tur: "bekle", metin: "2" }, { tur: "karakter", metin: "Ada" }, { tur: "diyalog", metin: "Hazır mısın?" },
	{ tur: "bekle", metin: "Kuzgun dönene kadar" },
];

test("cutscene diyaloğa çevrilir: kamera, ses, bekle not olur; geri çevrilince aynı çıkar", () => {
	const m = S.diyalogaCevir(CUTSCENE, []);
	assert.equal(m, ["~ baslangic", "# cutscene: Köprü", "# kamera: Uzak plan: köprü", "Ada köprüye çıkar.", "# ses: rüzgâr", "Ada: Geldik.", "# bekle: 2", "Ada: Hazır mısın?", "# bekle: Kuzgun dönene kadar", "=> END", ""].join("\n"));
	assert.deepEqual(S.senaryoyaCevir(m).ogeler, CUTSCENE);
});

test("oyunun bekle komutu varsa süreler komut olur, süre olmayanlar not kalır", () => {
	const ayar = C.ayarBirlestir({ komutlar: [{ ad: "bekle", parametreler: [{ ad: "sn", tur: "sayi" }] }] });
	const m = S.diyalogaCevir([...CUTSCENE, { tur: "bekle", metin: "1,5 saniye" }], [], ayar);
	assert.match(m, /^\$> bekle\(2\)$/m);
	assert.match(m, /^\$> bekle\(1\.5\)$/m);
	assert.match(m, /^# bekle: Kuzgun dönene kadar$/m);
	assert.deepEqual(S.senaryoyaCevir(m, ayar).ogeler, [...CUTSCENE, { tur: "bekle", metin: "1.5" }]);
	assert.equal(S.senaryoyaCevir("~ a\n$> muzik(\"orman\")\n=> END\n").hata, "komut");
});

test("Program Files'a kurulu uygulama kapanışta izin istemesin diye ayırt edilir", () => {
	const Module = require("node:module");
	const asil = Module._load;
	Module._load = (ad, ...a) => (ad === "electron" ? {} : asil(ad, ...a));
	let G;
	try { G = require("../ana/guncelleme.js"); } finally { Module._load = asil; }
	const ortam = { ProgramFiles: "C:\\Program Files", "ProgramFiles(x86)": "C:\\Program Files (x86)" };
	assert.equal(G.yoneticiIster("C:\\Program Files\\wordbough\\wordbough.exe", ortam), true);
	assert.equal(G.yoneticiIster("C:\\Users\\a\\AppData\\Local\\Programs\\wordbough\\wordbough.exe", ortam), false);
});

test("2D hareketler örnek ayardaki komutlara çevrilir ve geri okunur (Türkçe, İngilizce)", () => {
	const ayar = C.ayarBirlestir(require("../ornekler/ornek-ayar.json"));
	const cift = [
		["Ada sağa 3 adım yürür", "Ada walks 3 steps right", '$> yuru("ada", "sag", 3)'],
		["Ada aşağı 1 adım yürür", "Ada walks 1 step down", '$> yuru("ada", "asagi", 1)'],
		["Ada sola döner", "Ada turns left", '$> bak("ada", "sol")'],
		["Ada Bekçi'ye döner", "Ada faces Bekçi", '$> bak("ada", "bekci")'],
		["Ada Kuzgun'a döner", "Ada faces Kuzgun", '$> bak("ada", "kuzgun")'],
		["Kuzgun görünür", "Kuzgun appears", '$> goster("kuzgun")'],
		["Kuzgun kaybolur", "Kuzgun disappears", '$> gizle("kuzgun")'],
	];
	for (const [tr, en, komut] of cift) for (const [dil, metin] of [["tr", tr], ["en", en]]) {
		const m = S.diyalogaCevir([{ tur: "hareket", metin }], ayar.karakterler, ayar);
		assert.equal(m, "~ baslangic\n" + komut + "\n=> END\n");
		assert.deepEqual(S.senaryoyaCevir(m, ayar, dil).ogeler, [{ tur: "hareket", metin }]);
	}
	// Kalıba uymayan ya da oyunda olmayan hareket not kalır
	for (const metin of ["Ada zıplar", "Adam sola döner", "Ada sağa koşar", "Kedi sola döner"]) assert.match(S.diyalogaCevir([{ tur: "hareket", metin }], ayar.karakterler, ayar), /^# hareket: /m);
	assert.match(S.diyalogaCevir([{ tur: "hareket", metin: "Ada sola döner" }], ["Ada"], C.ayarBirlestir(null)), /^# hareket: Ada sola döner$/m);
});

test("bütün şablonlar diyaloğa çevrilip aynı geri gelir", () => {
	const K2 = require("../ortak/cutscene.js");
	const ayar = C.ayarBirlestir(require("../ornekler/ornek-ayar.json"));
	for (const s of K2.SABLONLAR) for (const dil of ["tr", "en"]) {
		const satirlar = K2.sablonSatirlari(s.id, "Ada", "Kuzgun", dil);
		assert.ok(satirlar.every((o) => S.HEPSI.includes(o.tur) && o.metin && !/[{}]/.test(o.metin)), s.id);
		assert.deepEqual(S.senaryoyaCevir(S.diyalogaCevir(satirlar, ayar.karakterler, ayar), ayar, dil).ogeler, satirlar, s.id + " " + dil);
	}
});
