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
