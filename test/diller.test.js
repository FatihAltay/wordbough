// Dil testleri: koddaki her t("…") yazısının ve sabit HTML yazılarının her dilde karşılığı var mı?
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const Dil = require("../ortak/dil.js");
require("../ortak/diller/en.js");

const KOK = path.join(__dirname, "..");
const oku = (p) => fs.readFileSync(path.join(KOK, p), "utf8");
const KOD = ["ana/ana.js", "ana/depo.js", "ana/disa-aktar.js", "ana/guncelleme.js", "arayuz/uygulama.js", "arayuz/panel.js", "arayuz/kisayollar.js", "ortak/dal-agaci.js", "ortak/cekirdek.js", "ortak/aktarim.js", "arayuz/bul.js", "arayuz/karsilastir.js", "arayuz/karakter_secici.js", "arayuz/tarif.js", "ortak/tarif_ara.js", "arayuz/sekmeler.js", "arayuz/acilis.js", "arayuz/senaryo.js", "arayuz/tasi.js", "arayuz/bol.js", "arayuz/araclar.js", "arayuz/okuyucu.js", "arayuz/ses.js", "ortak/kontrol.js", "ortak/bolme.js", "ortak/oynatici.js", "ortak/senaryo.js", "ortak/cutscene.js"];

function koddakiAnahtarlar() {
	const set = new Set();
	for (const d of KOD) {
		const s = oku(d);
		const r = /\b(?:t|ceviri_?)\(\s*("(?:[^"\\]|\\.)*")/g;
		let m;
		while ((m = r.exec(s))) set.add(JSON.parse(m[1]));
	}
	return set;
}

function htmlYazilari() {
	const s = oku("arayuz/index.html").replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, "");
	const set = new Set();
	for (const m of s.matchAll(/>([^<>]+)</g)) {
		const y = m[1].trim();
		if (y && /[A-Za-zÇĞİÖŞÜçğıöşü]/.test(y) && !/^(Word|PDF|Normal|Times New Roman)$/.test(y) && !/\.(png|json)$/.test(y)) set.add(y);
	}
	for (const m of s.matchAll(/(?:title|placeholder|aria-label)="([^"]+)"/g)) set.add(m[1]);
	set.delete("hikaye"); set.delete("normal, mutlu, utangac");
	return set;
}

for (const { kod, ad } of Dil.diller().filter((d) => d.kod !== "tr")) {
	const sozluk = Dil.SOZLUKLER[kod].sozluk;
	test(`${ad}: koddaki bütün t("…") yazılarının karşılığı var`, () => {
		const eksik = [...koddakiAnahtarlar()].filter((k) => !(k in sozluk));
		assert.deepEqual(eksik, []);
	});
	test(`${ad}: kısayol eylemlerinin adlarının karşılığı var`, () => {
		const adlar = [...oku("arayuz/kisayollar.js").matchAll(/\{ id: "[^"]+", ad: "([^"]+)"/g)].map((m) => m[1]);
		assert.ok(adlar.length >= 10);
		assert.deepEqual(adlar.filter((k) => !(k in sozluk)), []);
	});
	test(`${ad}: cutscene şablonlarının adları ve satırları var`, () => {
		const { SABLONLAR } = require("../ortak/cutscene.js");
		assert.deepEqual(SABLONLAR.filter((s) => !(s.ad in sozluk) || (s.satirlar[kod] || []).length !== s.satirlar.tr.length).map((s) => s.id), []);
	});
	test(`${ad}: sabit HTML yazılarının karşılığı var`, () => {
		const eksik = [...htmlYazilari()].filter((k) => !(k in sozluk));
		assert.deepEqual(eksik, []);
	});
	test(`${ad}: karşılıklardaki {değişkenler} anahtardakilerle aynı`, () => {
		const degiskenler = (s) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(",");
		const bozuk = Object.entries(sozluk).filter(([k, v]) => degiskenler(k) !== degiskenler(v) && k !== "İlk hikâyem (giriş)").map(([k]) => k);
		assert.deepEqual(bozuk, []);
	});
}

test("kalıplar ekrandaki hazır metinleri çeviriyor", () => {
	Dil.ayarla("en");
	assert.equal(Dil.metniCevir("Kaydedildi 21:30 · 3 yerde"), "Saved 21:30 · 3 places");
	assert.equal(Dil.metniCevir('"Değilse" satırının hemen üstünde (aynı hizada) bir "Eğer" olmalı.'), 'An "If" must be directly above the "Else" line (at the same indentation).');
	assert.equal(Dil.metniCevir("kullanıcının kendi yazısı"), "kullanıcının kendi yazısı");
	Dil.ayarla("tr");
	assert.equal(Dil.metniCevir("Kaydedildi 21:30 · 3 yerde"), "Kaydedildi 21:30 · 3 yerde");
});

test("bilgisayarın diline göre öneri", () => {
	assert.equal(Dil.oner("tr-TR"), "tr");
	assert.equal(Dil.oner("en-US"), "en");
	assert.equal(Dil.oner("de-DE"), "en");
});
