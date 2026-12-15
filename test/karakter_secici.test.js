const test = require("node:test");
const assert = require("node:assert/strict");
const S = require("../arayuz/karakter_secici.js");

test("sıralama: son zamanlarda çok kullanılan önde, sonra belgede çok konuşan, sonra ada göre", () => {
	const adlar = ["Ada", "Bora", "Cem", "Deniz"];
	// Bora iki kez ama eskiden, Cem bir kez ama en son
	assert.deepEqual(S.sirala(adlar, ["Bora", "Bora", "Cem"], {}).slice(0, 2), ["Bora", "Cem"]);
	// Çok eski kullanımlar yeni tek kullanımın gerisinde kalır
	const eski = Array(3).fill("Ada").concat(Array(30).fill("Deniz"), ["Cem"]);
	const s = S.sirala(adlar, eski, {});
	assert.equal(s[0], "Deniz");
	assert.ok(s.indexOf("Cem") < s.indexOf("Ada"));
	// Geçmiş yoksa belgedeki satır sayısı, o da yoksa alfabe
	assert.deepEqual(S.sirala(adlar, [], { Cem: 5, Ada: 2 }), ["Cem", "Ada", "Bora", "Deniz"]);
	// Listede olmayan geçmiş adları yok sayılır
	assert.deepEqual(S.sirala(["Ece"], ["Yok"], {}), ["Ece"]);
});

test("süzme: adın ya da bir kelimesinin başı; I/ı/İ/i aynı", () => {
	assert.ok(S.uyar("Işık", "ı"));
	assert.ok(S.uyar("Işık", "i"));
	assert.ok(S.uyar("İpek", "ip"));
	assert.ok(S.uyar("Yaşlı Kadın", "ka"));
	assert.ok(!S.uyar("Ada", "d"));
	assert.ok(S.uyar("Ada", ""));
});
