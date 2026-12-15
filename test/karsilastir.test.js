const test = require("node:test");
const assert = require("node:assert/strict");
global.window = global.window || {};
window.Dil = { t: (m, d) => String(m).replace(/\{(\w+)\}/g, (_, k) => (d && k in d ? d[k] : _)) };
require("../arayuz/karsilastir.js");
require("../arayuz/bul.js");
const K = window.Karsilastir, B = window.BulDegistir;

test("satır farkı: değişen, eklenen, silinen", () => {
	const s = K.satirlar(K.fark(["a", "b", "c", "d"], ["a", "x", "c", "e", "d", "f"]));
	assert.deepEqual(s.map((x) => x.tur), ["ayni", "degisti", "ayni", "eklendi", "ayni", "eklendi"]);
	const s2 = K.satirlar(K.fark(["a", "b"], []));
	assert.deepEqual(s2.map((x) => x.tur), ["silindi", "silindi"]);
	assert.deepEqual(K.satirlar(K.fark([], [])), []);
});

test("belge farkı yalnız değişen diyalogları verir", () => {
	const eski = { icerik: "", diyaloglar: { d1: { ad: "A", metin: "~ a\nAda: x\n" }, d2: { ad: "B", metin: "~ b\n" } } };
	const yeni = { icerik: "", diyaloglar: { d1: { ad: "A", metin: "~ a\nAda: y\n" }, d2: { ad: "B", metin: "~ b\n" }, d3: { ad: "C", metin: "~ c\n" } } };
	const f = K.belgeFarki(eski, yeni);
	assert.deepEqual(f.map((b) => b.baslik), ["Diyalog: A", "Diyalog: C (yeni)"]);
});

test("bul: büyük/küçük harf ve Türkçe İ", () => {
	assert.deepEqual(B.eslesmeler("Ali ali ALİ", "ali", false), [0, 4, 8]);
	assert.deepEqual(B.eslesmeler("INK ink ınk İnk", "ink", false), [0, 4, 8, 12]);
	assert.deepEqual(B.eslesmeler("IŞIK ışık", "ışık", false), [0, 5]);
	assert.deepEqual(B.eslesmeler("Ali ali", "ali", true), [4]);
	assert.deepEqual(B.eslesmeler("aaa", "aa", false), [0]);
});

test("bul: etiket ve hedef kısımları aranmaz", () => {
	const y = B.yasakAraliklar("Gel [if hikaye.gel] => gel");
	const metin = "Gel [if hikaye.gel] => gel";
	const sonuc = B.eslesmeler(metin, "gel", false).filter((i) => !y.some(([a, b]) => i < b && i + 3 > a));
	assert.deepEqual(sonuc, [0]);
});

test("bul: => hedef satırın ortasında da, {{ }} içi de aranmaz", () => {
	const ara = (metin, q) => { const y = B.yasakAraliklar(metin); return B.eslesmeler(metin, q, false).filter((i) => !y.some(([a, b]) => i < b && i + q.length > a)); };
	assert.deepEqual(ara("Bekle => bekle [ID:k2]", "bekle"), [0]);
	assert.deepEqual(ara("Merhaba {{hikaye.ada}} ada", "ada"), [23]);
	assert.deepEqual(ara("Git =><bekle", "bekle"), []);
});
