const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { OrtakDosyalar } = require("../ana/ortak-dosya.js");
const { belgeOku, UZANTI } = require("../ana/depo.js");

function kur() {
	const kok = fs.mkdtempSync(path.join(os.tmpdir(), "wordbough-ortak-test-"));
	return { kok, dosya: path.join(kok, "Ortak" + UZANTI), ada: new OrtakDosyalar(path.join(kok, "ada.json")), deniz: new OrtakDosyalar(path.join(kok, "deniz.json")) };
}
const belge = (icerik, ek) => Object.assign({ baslik: "Orman", icerik, diyaloglar: {}, karakterler: [], disKopyalar: [] }, ek);

test("başkasının değişikliği yeni, kendi değişikliğimiz geride sayılır", () => {
	const { kok, dosya, ada, deniz } = kur();
	const bir = belge("<p>bir</p>"), iki = belge("<p>iki</p>");
	ada.yaz("Orman", dosya, bir, true);
	assert.equal(deniz.durum("Orman 2", dosya, bir).durum, "ayni");
	assert.equal(deniz.yaz("Orman 2", dosya, iki).durum, "yazildi");
	const d = ada.durum("Orman", dosya, bir);
	assert.equal(d.durum, "yeni");
	assert.equal(d.veri.icerik, "<p>iki</p>");
	// Bilgi uygulama kapanınca da kalır
	assert.equal(new OrtakDosyalar(path.join(kok, "ada.json")).durum("Orman", dosya, bir).durum, "yeni");
	ada.bilindi("Orman", dosya, d.veri);
	assert.equal(ada.durum("Orman", dosya, iki).durum, "ayni");
	assert.equal(ada.durum("Orman", dosya, belge("<p>üç</p>")).durum, "geride");
});

test("iki taraf da değiştiyse dosyanın üzerine yazılmaz", () => {
	const { dosya, ada, deniz } = kur();
	const bir = belge("<p>bir</p>");
	ada.yaz("Orman", dosya, bir, true);
	deniz.bilindi("Orman", dosya, bir);
	deniz.yaz("Orman", dosya, belge("<p>deniz</p>"));
	assert.equal(ada.yaz("Orman", dosya, belge("<p>ada</p>")).durum, "cakisma");
	assert.equal(belgeOku(dosya).veri.icerik, "<p>deniz</p>");
	ada.yaz("Orman", dosya, belge("<p>ada</p>"), true);
	assert.equal(belgeOku(dosya).veri.icerik, "<p>ada</p>");
});

test("başka bilgisayarın dosya yolları alınmaz; yarım dosyanın üzerine yazılmaz", () => {
	const { dosya, ada, deniz } = kur();
	const v = belge("<p>bir</p>", { disKopyalar: ["Q:\\yok\\a" + UZANTI], diyaloglar: { d1: { ad: "D", metin: "~ a\n", konum: {}, disDosya: "Q:\\yok\\a.dialogue" } } });
	ada.yaz("Orman", dosya, v, true);
	assert.deepEqual(belgeOku(dosya).veri.disKopyalar, []);
	const d = deniz.durum("Orman", dosya, belge("<p>x</p>"));
	assert.equal(d.durum, "cakisma");
	assert.equal(d.veri.diyaloglar.d1.disDosya, null);
	fs.writeFileSync(dosya, "{ yarım");
	assert.equal(ada.durum("Orman", dosya, v).durum, "okunamadi");
	assert.throws(() => ada.yaz("Orman", dosya, belge("<p>y</p>")));
});

test("ad değişince bilgi yeni ada taşınır", () => {
	const { dosya, ada } = kur();
	ada.yaz("Orman", dosya, belge("<p>bir</p>"), true);
	ada.adDegisti("Orman", "Koru");
	assert.equal(ada.durum("Koru", dosya, belge("<p>iki</p>")).durum, "geride");
});
