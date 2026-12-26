const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { Depo, UZANTI } = require("../ana/depo.js");

function kur() {
	const kok = fs.mkdtempSync(path.join(os.tmpdir(), "wordbough-depo-test-"));
	const ana = path.join(kok, "ana"), y1 = path.join(kok, "Belgeler", "yedek"), y2 = path.join(kok, "Masaustu", "yedek");
	return { kok, ana, y1, y2, depo: new Depo(ana, [y1, y2]) };
}
const belge = (icerik) => ({ baslik: "Orman", icerik, diyaloglar: {} });

test("kaydedilen belge üç yerde birden durur", () => {
	const { depo, ana, y1, y2 } = kur();
	const s = depo.yaz("Orman", belge("<p>bir</p>"));
	assert.equal(s.yazilan, 3);
	for (const k of [ana, y1, y2]) assert.ok(fs.existsSync(path.join(k, "Orman" + UZANTI)), k);
	assert.ok(fs.existsSync(path.join(y1, "BU KLASÖR NEDİR.txt"))); // Türkçe (testte dil seçilmedi)
	assert.equal(depo.oku("Orman").veri.icerik, "<p>bir</p>");
});

test("ana kopya silinirse yedekten gelir ve ana kopya onarılır", () => {
	const { depo, ana } = kur();
	depo.yaz("Orman", belge("<p>iki</p>"));
	fs.rmSync(path.join(ana, "Orman" + UZANTI));
	assert.equal(depo.listele().length, 1);
	const o = depo.oku("Orman");
	assert.equal(o.veri.icerik, "<p>iki</p>");
	assert.ok(o.onarildi);
	assert.ok(fs.existsSync(path.join(ana, "Orman" + UZANTI)));
});

test("ana kopya bozulursa ve bir yedek de silinirse diğer yedek kullanılır", () => {
	const { depo, ana, y1 } = kur();
	depo.yaz("Orman", belge("<p>üç</p>"));
	fs.writeFileSync(path.join(ana, "Orman" + UZANTI), "{ yarım yazılm");
	fs.rmSync(path.join(y1, "Orman" + UZANTI));
	assert.equal(depo.oku("Orman").veri.icerik, "<p>üç</p>");
});

test("bütün uygulama klasörü silinse bile yeni kurulum yedeklerden açar", () => {
	const { depo, ana, y1, y2 } = kur();
	depo.yaz("Orman", belge("<p>dört</p>"));
	fs.rmSync(ana, { recursive: true, force: true });
	const yeni = new Depo(ana, [y1, y2]);
	assert.deepEqual(yeni.listele().map((x) => x.ad), ["Orman"]);
	assert.equal(yeni.oku("Orman").veri.icerik, "<p>dört</p>");
});

test("yedek dosyasını elle ana klasöre kopyalamak yeter", () => {
	const a = kur(), b = kur();
	a.depo.yaz("Kayıp", belge("<p>beş</p>"));
	fs.copyFileSync(path.join(a.y2, "Kayıp" + UZANTI), path.join(b.ana, "Kayıp" + UZANTI));
	assert.equal(b.depo.oku("Kayıp").veri.icerik, "<p>beş</p>");
});

test("yedekte eski sürümler tutulur, en fazla 10", () => {
	const { depo, y1 } = kur();
	for (let i = 0; i < 3; i++) depo.yaz("Orman", belge("<p>" + i + "</p>"));
	const eski = fs.readdirSync(path.join(y1, "eski"));
	assert.ok(eski.length >= 1 && eski.length <= 10);
	assert.ok(depo.eskiSurumler("Orman").length >= 1);
});

test("bir yedek klasörü yazılamazsa ana kopya ve diğer yedek yine yazılır", () => {
	const { depo, kok, ana, y2 } = kur();
	const bozuk = path.join(kok, "dosya-olan-yer");
	fs.writeFileSync(bozuk, "klasör değil");
	depo.yedekler = [path.join(bozuk, "alt"), y2];
	const s = depo.yaz("Orman", belge("<p>altı</p>"));
	assert.equal(s.yazilan, 2);
	assert.equal(s.hatalar.length, 1);
	assert.ok(fs.existsSync(path.join(ana, "Orman" + UZANTI)) && fs.existsSync(path.join(y2, "Orman" + UZANTI)));
});

test("silinen belge çöpe gider, kaybolmaz", () => {
	const { depo, ana } = kur();
	depo.yaz("Orman", belge("<p>yedi</p>"));
	depo.sil("Orman");
	assert.equal(depo.listele().length, 0);
	assert.equal(fs.readdirSync(path.join(ana, "cop")).length, 1);
});

test("yalnız büyük/küçük harfi değişen ad: belge çöpe gitmez", () => {
	const { depo } = kur();
	depo.yaz("hikaye", belge("<p>bir</p>"));
	assert.equal(depo.yenidenAdlandir("hikaye", "Hikaye"), "Hikaye");
	const l = depo.listele();
	assert.deepEqual(l.map((x) => x.ad), ["Hikaye"]);
	assert.equal(depo.oku("Hikaye").veri.icerik, "<p>bir</p>");
});

test("başka bir belgenin adı büyük/küçük harf farkıyla alınamaz", () => {
	const { depo } = kur();
	depo.yaz("foo", belge("FOO"));
	depo.yaz("bar", belge("BAR"));
	assert.throws(() => depo.yenidenAdlandir("bar", "FOO"));
	assert.equal(depo.oku("foo").veri.icerik, "FOO");
});

test("\"a\" kaydedilince \"a (2)\" belgesinin eski sürümleri silinmez ve karışmaz", () => {
	const { depo, y1 } = kur();
	const eski = path.join(y1, "eski");
	fs.mkdirSync(eski, { recursive: true });
	for (let i = 0; i < 5; i++) fs.writeFileSync(path.join(eski, `a (2) (2020-01-0${i + 1} 10.00)${UZANTI}`), "{}");
	for (let i = 0; i < 10; i++) fs.writeFileSync(path.join(eski, `a (2020-02-${10 + i} 10.00)${UZANTI}`), "{}");
	depo.yaz("a", belge("x"));
	assert.equal(fs.readdirSync(eski).filter((x) => x.startsWith("a (2) (")).length, 5);
	assert.ok(depo.eskiSurumler("a").every((s) => !s.ad.startsWith("a (2) (")));
	assert.equal(depo.eskiSurumler("a (2)").length, 5);
});

test("eski sürümler: son 10, son bir günde saatte bir, son bir ayda günde bir", () => {
	const { atilacakSurumler, zamanAdi } = require("../ana/depo.js");
	const simdi = new Date(2026, 5, 15, 12, 0), ad = (dk) => `a (${zamanAdi(new Date(simdi - dk * 60000))})${UZANTI}`;
	// İki gün boyunca her 5 dakikada bir, ondan önceki 60 gün için günde iki sürüm
	const adlar = [];
	for (let d = 0; d < 2880; d += 5) adlar.push(ad(d));
	for (let g = 2; g < 60; g++) adlar.push(ad(g * 1440 + 10), ad(g * 1440 + 300));
	adlar.sort();
	const at = new Set(atilacakSurumler(adlar, simdi)), kalan = adlar.filter((x) => !at.has(x));
	assert.deepEqual(kalan.slice(-10), adlar.slice(-10));
	assert.ok(kalan.length > 55 && kalan.length < 70, String(kalan.length));
	assert.ok(kalan.includes(ad(1440 * 20 + 10)) && !kalan.includes(ad(1440 * 20 + 300)) && !kalan.includes(ad(1440 * 40 + 10)));
	assert.deepEqual(atilacakSurumler(kalan, simdi), []); // yeniden çalışınca aynı kalır
});

test("elle kopyalanmış uzun adlı belge listelenir ve açılır", () => {
	const { depo, ana } = kur();
	const uzun = "U".repeat(90);
	fs.mkdirSync(ana, { recursive: true });
	fs.writeFileSync(path.join(ana, uzun + UZANTI), require("../ana/depo.js").belgeMetni(belge("uzun")));
	assert.ok(depo.listele().some((x) => x.ad === uzun));
	assert.equal(depo.oku(uzun).veri.icerik, "uzun");
});

test("eski sürümler her yedek klasöründen bir kez listelenir", () => {
	const { depo } = kur();
	depo.yaz("Tek", belge("x"));
	const l = depo.eskiSurumler("Tek");
	assert.equal(l.length, 1);
	assert.equal(new Set(l.map((s) => s.ad)).size, l.length);
});
