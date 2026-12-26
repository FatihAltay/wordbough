// Gidiş-dönüş testi: .dialogue dosyaları açılıp hiç değiştirilmeden kaydedilince birebir aynı kalmalı.
//
// Çalıştırmak:  node --test test/
// Kendi dosyalarını da denemek için:  DIALOGUE_DOSYALARI="a.dialogue;b.dialogue" node --test test/
//
// Test kaynak dosyalara YAZMAZ: önce test/kopyalar/ içine kopyalar, sonra kopyaları açıp kaydeder.

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const C = require("../ortak/cekirdek.js");

const ORNEK = path.join(__dirname, "ornekler");
const KAYNAKLAR = [path.join(ORNEK, "ornek_crlf.dialogue"), path.join(ORNEK, "ornek_lf.dialogue"),
	...(process.env.DIALOGUE_DOSYALARI || "").split(";").filter(Boolean)];
const KOPYA = path.join(__dirname, "kopyalar");

/** Uygulamanın "aç" + "kaydet" adımlarının aynısı: bayt → metin → belge → metin → bayt. */
function acVeKaydet(dosya) {
	const metin = C.baytCoz(fs.readFileSync(dosya));
	const belge = C.belgeOku(metin);
	fs.writeFileSync(dosya, C.baytYap(C.belgeYaz(belge)));
	return belge;
}

fs.mkdirSync(KOPYA, { recursive: true });

for (const kaynak of KAYNAKLAR) {
	const goreli = path.basename(kaynak);
	test(`değiştirmeden kaydedince birebir aynı: ${goreli}`, { skip: !fs.existsSync(kaynak) && "dosya yok" }, () => {
		const kopya = path.join(KOPYA, path.basename(goreli));
		fs.copyFileSync(kaynak, kopya);
		const once = fs.readFileSync(kopya);
		const belge = acVeKaydet(kopya);
		const sonra = fs.readFileSync(kopya);
		assert.ok(belge.satirlar.length > 5, "dosya okunamadı");
		assert.ok(once.equals(sonra), "kaydedilen dosya baytı baytına aynı değil");
		// Kaynak dosya da hâlâ kopyayla aynı (ona hiç yazılmadı)
		assert.ok(fs.readFileSync(kaynak).equals(once));
	});

	test(`her satır alanlarından yeniden üretilince de aynı: ${goreli}`, { skip: !fs.existsSync(kaynak) && "dosya yok" }, () => {
		// Daha sert kontrol: tüm satırları "düzenlenmiş" sayıp alanlarından yeniden yaz.
		// Satır üretici, elle yazılmış dosyayla aynı biçimi vermeli.
		const metin = fs.readFileSync(kaynak, "utf8");
		const belge = C.belgeOku(metin);
		for (const s of belge.satirlar) s.degisti = true;
		assert.equal(C.belgeYaz(belge), metin);
	});

	test(`araç her satırı tanıyor: ${goreli}`, { skip: !fs.existsSync(kaynak) && "dosya yok" }, () => {
		const belge = C.belgeOku(fs.readFileSync(kaynak, "utf8"));
		const taninmayan = belge.satirlar.filter((s) => s.tur === "ham").map((s) => s.ham);
		assert.deepEqual(taninmayan, []);
		const hatalar = C.incele(belge).filter((u) => u.seviye === "hata");
		assert.deepEqual(hatalar, []);
	});
}

test("satır sonları, BOM ve dosya sonu korunur", () => {
	const ornekler = [
		"",
		"~ a\n",
		"~ a",
		"~ a\r\nAda: selam\r\n=> END\r\n",
		"﻿~ a\nAda: selam\n",
		"~ a\r\nkarışık\nsatır\r\n\r\n\n",
		"  boşluklu girinti\n\t \tkarışık\n",
		"~ x\n\twhile hikaye.a < 3\n\t\t% Ada: rastgele\n=>< y\n$>> hikaye.a += 1\nset x = 1\n",
		"Ada: [#mutlu, buyuk] iki etiket\nAnlatıcı\\: kaçışlı\n- seçenek => son [if hikaye.a /]\n",
	];
	for (const m of ornekler) assert.equal(C.belgeYaz(C.belgeOku(m)), m, JSON.stringify(m));
});

test("BOM'lu dosya bayt düzeyinde korunur", () => {
	const bayt = Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), Buffer.from("~ a\r\nKuzgun: selam\r\n", "utf8")]);
	const geri = Buffer.from(C.baytYap(C.belgeYaz(C.belgeOku(C.baytCoz(bayt)))));
	assert.ok(geri.equals(bayt));
});

test("bilinmeyen satırlar olduğu gibi kalır ve 'ham' sayılır", () => {
	const metin = "~ a\nwhile hikaye.x\n\tAda: hi\nmatch hikaye.y\n=>< b\n$>> f()\n";
	const b = C.belgeOku(metin);
	assert.deepEqual(b.satirlar.filter((s) => s.tur === "ham").length, 3);
	assert.equal(b.satirlar.find((s) => s.tur === "cagir").hedef, "b");
	// Başka bir satır değişse bile tanınmayanlar aynen yazılır
	C.satirGuncelle(b.satirlar[2], { metin: "merhaba" });
	assert.equal(C.belgeYaz(b), metin.replace("Ada: hi", "Ada: merhaba"));
});

test("satır türleri doğru tanınıyor", () => {
	const b = C.belgeOku([
		"# not",
		"~ kuzgun",
		"Kuzgun: [#mutlu] Merhaba yolcu!",
		"Bu cümlenin konuşanı yok.",
		"- Teşekkür ederim!",
		"\tif hikaye.x",
		"\t\t$> hikaye.y = true",
		"\telif esya_var(\"cilek\")",
		"\t\t$> yuru(\"bekci\", \"sag\", 1)",
		"\telse",
		"\t\t=> END",
		"",
	].join("\n"));
	assert.deepEqual(b.satirlar.map((s) => s.tur),
		["yorum", "baslik", "konusma", "anlatici", "secenek", "kosul", "degisken", "kosul", "komut", "kosul", "git"]);
	const k = b.satirlar[2];
	assert.deepEqual([k.ad, k.ifade, k.metin], ["Kuzgun", "mutlu", "Merhaba yolcu!"]);
	assert.deepEqual(b.satirlar[8].argumanlar, ['"bekci"', '"sag"', "1"]);
	assert.equal(b.satirlar[7].kosul, 'esya_var("cilek")');
});

test("uyarılar: anlatıcı satırında ': ' ve olmayan başlığa =>", () => {
	const b = C.belgeOku("~ a\nSaat: gece yarısı oldu.\n=> yok_boyle\n- git => b\n=> END\n");
	const u = C.incele(b);
	assert.ok(u.some((x) => x.satir === 1 && x.duzelt === "anlatici"), "':' uyarısı yok");
	assert.ok(u.some((x) => x.satir === 2 && x.seviye === "hata" && x.mesaj.includes("yok_boyle")));
	assert.ok(u.some((x) => x.satir === 3 && x.mesaj.includes('"b"')));
	// Anlatıcıya çevrilince iki nokta kaçışlı yazılır ve DM karakter adı sanmaz
	const s = b.satirlar[1];
	C.turDegistir(s, "anlatici", { metin: "Saat: gece yarısı oldu." });
	assert.equal(C.satirMetni(s), "Saat\\: gece yarısı oldu.");
	assert.equal(C.satirCozumle(C.satirMetni(s)).tur, "anlatici");
});

test("dosyaAdi oyundaki gibi", () => {
	assert.equal(C.dosyaAdi("Kuzgun"), "kuzgun");
	assert.equal(C.dosyaAdi("Çiçek Kız"), "cicek_kiz");
	assert.equal(C.dosyaAdi("İpek"), "ipek");
});
