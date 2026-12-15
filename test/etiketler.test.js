const test = require("node:test");
const assert = require("node:assert/strict");
const C = require("../ortak/cekirdek.js");
require("../ortak/bicimler/dialogue.js");
const E = require("../ortak/etiketler.js");

const METIN = ["~ bas", "Ada: Merhaba.", "=> son", "", "~ son", "# @etiket: taslak", "# @not: kısalt", "Ada: Hoşça kal.", "=> END", ""].join("\r\n");

test("etiket ve not okunur; dokunulmayan dosya bayt bayt aynı kalır", () => {
	const b = C.belgeOku(METIN);
	assert.equal(C.belgeYaz(b), METIN);
	const i = b.satirlar.findIndex((s) => s.tur === "baslik" && s.ad === "son");
	assert.deepEqual({ etiket: E.oku(b, i).etiket, not: E.oku(b, i).not }, { etiket: "taslak", not: "kısalt" });
	assert.equal(E.oku(b, 0).etiket, "");
	assert.equal(E.etiketSatiriMi(b, i + 1), true);
	assert.equal(E.etiketSatiriMi(b, i + 3), false);
	assert.deepEqual([...E.hepsi(b).keys()], ["son"]);
});

test("etiket eklenir, değişir, silinir; satır sonları korunur", () => {
	const b = C.belgeOku(METIN);
	E.yaz(C, b, 0, { etiket: "bitti", not: "iyi" });
	let m = C.belgeYaz(b);
	assert.ok(m.startsWith("~ bas\r\n# @etiket: bitti\r\n# @not: iyi\r\nAda: Merhaba."), m);
	const son = b.satirlar.findIndex((s) => s.tur === "baslik" && s.ad === "son");
	E.yaz(C, b, son, { etiket: "", not: "" });
	m = C.belgeYaz(b);
	assert.ok(!m.includes("taslak") && !m.includes("kısalt"));
	assert.ok(!/[^\r]\n/.test(m), "LF karışmamalı");
	// Yalnız not varken etiket eklemek notun önüne gelir
	const b2 = C.belgeOku("~ a\n# @not: x\nAda: y\n");
	E.yaz(C, b2, 0, { etiket: "sorun" });
	assert.equal(C.belgeYaz(b2), "~ a\n# @etiket: sorun\n# @not: x\nAda: y\n");
});

test("başlıktan ayrı duran yorum etiket sayılmaz; graf etiket satırını cümle saymaz", () => {
	const b = C.belgeOku("~ a\nAda: y\n# @etiket: taslak\n=> END\n");
	assert.equal(E.oku(b, 0).etiket, "");
	const b2 = C.belgeOku("~ a\n# @etiket: taslak\n=> END\n");
	const g = C.grafKur(b2);
	assert.equal(g.dugumler[0].portlar[0].hedef, "END");
});

test("renk: hazır etiketler sabit, ötekiler addan", () => {
	assert.equal(E.renk("bitti"), E.HAZIR.find((x) => x.ad === "bitti").renk);
	assert.equal(E.renk("benim"), E.renk("benim"));
});

test("aynı alandan iki satır: ilki geçerli, ikincisi düz yorum; silince ikisi de gider", () => {
	const b = C.belgeOku("~ a\n# @etiket: t\n# @etiket: u\nAda: x\n");
	assert.equal(E.oku(b, 0).etiket, "t");
	assert.equal(E.etiketSatiriMi(b, 1), true);
	assert.equal(E.etiketSatiriMi(b, 2), false, "ikinci satır gizlenmemeli");
	E.yaz(C, b, 0, { etiket: "" });
	assert.equal(C.belgeYaz(b), "~ a\nAda: x\n");
	const b2 = C.belgeOku("~ a\n# @etiket: t\n# @etiket: u\nAda: x\n");
	E.yaz(C, b2, 0, { etiket: "bitti" });
	assert.equal(C.belgeYaz(b2), "~ a\n# @etiket: bitti\nAda: x\n");
});

test("düz yorumdan sonra gelen etiket satırı tanınır; etiket verince ikinci satır eklenmez", () => {
	const b = C.belgeOku("~ a\n# kendi notum\n# @etiket: taslak\nAda: x\n");
	assert.equal(E.oku(b, 0).etiket, "taslak");
	assert.equal(E.etiketSatiriMi(b, 2), true);
	assert.equal(E.etiketSatiriMi(b, 1), false);
	E.yaz(C, b, 0, { etiket: "bitti" });
	assert.equal(C.belgeYaz(b), "~ a\n# kendi notum\n# @etiket: bitti\nAda: x\n");
});

test("blokTasi: satır başlığın ya da etiket satırlarının üstüne çıkamaz", () => {
	const b = C.belgeOku(METIN);
	const i = b.satirlar.findIndex((s) => s.metin === "Hoşça kal.");
	assert.equal(C.ustuSabitMi(b, i), true);
	assert.equal(C.blokTasi(b, i, -1), i);
	assert.equal(C.belgeYaz(b), METIN);
	const j = b.satirlar.findIndex((s) => s.metin === "Merhaba.");
	assert.equal(C.blokTasi(b, j, -1), j);
	assert.equal(C.belgeYaz(b), METIN);
	// Etiketin altındaki ikinci satır birinciyle yer değiştirebilir
	const c = C.belgeOku(["~ a", "# @etiket: bitti", "Ada: Bir.", "Ada: İki.", ""].join("\n"));
	const k = c.satirlar.findIndex((s) => s.metin === "İki.");
	assert.equal(C.blokTasi(c, k, -1), k - 1);
	assert.equal(C.belgeYaz(c), ["~ a", "# @etiket: bitti", "Ada: İki.", "Ada: Bir.", ""].join("\n"));
});

test("yeni düğüm eklenince en alttaki boş düğüm ona kendiliğinden bağlanmaz", () => {
	const ayar = C.VARSAYILAN_AYAR || {};
	const b = C.belgeOku(["~ a", "Ada: Merhaba.", "=> b", "", "~ b", "Ada: Boş düğüm.", ""].join("\n"));
	const once = C.grafKur(b).dugumler.find((x) => x.ad === "b").portlar.map((p) => p.hedef);
	const yeni = C.dugumEkle(b, Object.assign({ karakterler: ["Ada"] }, ayar));
	const sonra = C.grafKur(b).dugumler.find((x) => x.ad === "b").portlar.map((p) => p.hedef);
	assert.deepEqual(once, ["END"]);
	assert.deepEqual(sonra, ["END"]);
	assert.ok(yeni && C.basliklar(b).includes(yeni));
});
