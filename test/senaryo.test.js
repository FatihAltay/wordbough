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
