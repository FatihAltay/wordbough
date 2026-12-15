const test = require("node:test");
const assert = require("node:assert/strict");
const C = require("../ortak/cekirdek.js");
require("../ortak/bicimler/dialogue.js");
const E = require("../ortak/etiketler.js");
const D = require("../ortak/dal-agaci.js");

const AYAR = C.ayarBirlestir({ karakterler: ["Ada", "Kuzgun"] });
const oku = (satirlar) => C.belgeOku(satirlar.join("\n") + "\n", AYAR, "dialogue");

test("düz cümle koşul ayırt edilir; oyunun anladığı ifadeler hata sayılmaz", () => {
	for (const k of ["kuzgunla konuşmaya giderse", "bir süre ada'nın peşinden koşarsa", "Eğer kuleye çıkıp geri dönerse"]) assert.equal(C.kosulSorunu(k), "cumle", k);
	for (const k of ["hikaye.a", "not hikaye.a and hikaye.b", "\"x\" in hikaye.l", "hikaye.g % 2 == 0", "hikaye.l[0]", "esya_var(\"elma\")", "hikaye.ad == \"Işık\""]) assert.equal(C.kosulSorunu(k), null, k);
	assert.equal(C.kosulSorunu("hikaye.ışık"), "harf");
});

test("olaya çevir: cümle olayın adı olur, koşul ASCII değişken olur, öteki satırlar aynı kalır", () => {
	const b = oku(["~ bas", "Ada: Merhaba.", "if Eğer kuzgunla konuşup geri dönerse", "\t=> son", "else", "\t=> END", "", "~ son", "Ada: Bitti.", "=> END"]);
	const once = C.belgeYaz(b).split("\n");
	const u = C.incele(b, AYAR).find((x) => x.duzelt === "olay");
	assert.ok(u);
	const ad = C.olayaCevir(b, u.satir, AYAR);
	assert.match(ad, /^[a-z_][a-z0-9_]*$/);
	const sonra = C.belgeYaz(b).split("\n");
	assert.equal(sonra[0], `# @olay: ${ad} = kuzgunla konuşup geri dönerse`);
	assert.ok(sonra.includes(`if hikaye.${ad}`));
	assert.deepEqual(sonra.slice(1).filter((x) => !x.startsWith("if ")), once.filter((x) => !x.startsWith("if ")));
	assert.ok(!C.incele(b, AYAR).some((x) => x.duzelt === "olay"));
	assert.equal(C.olaylar(b).get(ad).etiket, "kuzgunla konuşup geri dönerse");
});

test("olay adları: aynı ad yeniden kullanılır, ayrılmış kelimeler kaçınılır, Türkçe harfler çevrilir", () => {
	const b = oku(["~ bas", "=> END"]);
	C.olayYaz(b, "kapi_acildi", "Kapı açıldı", false, AYAR);
	assert.equal(C.olayAdiBul(b, "kapı  açıldı "), "kapi_acildi");
	assert.equal(C.olayAdiBul(b, "Kapı açıldı!"), "kapi_acildi_2");
	assert.equal(C.asciiAd("Not"), "not_");
	assert.equal(C.asciiAd("Işığı yaktı"), "isigi_yakti");
});

test("Türkçe harfli adlar düzeltilirken var olan adla birleşmez", () => {
	const b = oku(["~ bas", "$> hikaye.ışık = true", "$> hikaye.isik = false", "if hikaye.ışık and hikaye.isik", "\t=> END", "=> END"]);
	C.degiskenAdlariniDuzelt(b, AYAR);
	const m = C.belgeYaz(b);
	assert.match(m, /\$> hikaye\.isik_2 = true/);
	assert.match(m, /if hikaye\.isik_2 and hikaye\.isik\n/);
});

test("girişler: işaretli başlıklar başlangıç sayılır, dal ağacı ilk başlıktan başlar", () => {
	const b = oku(["~ bas", "Ada: Merhaba.", "=> END", "", "~ kuzgun", "Kuzgun: Gak.", "=> devam", "", "~ devam", "Kuzgun: Gel.", "=> bas"]);
	assert.ok(C.incele(b, AYAR).some((u) => u.duzelt === "giris"));
	const i = b.satirlar.findIndex((s) => s.tur === "baslik" && s.ad === "kuzgun");
	E.yaz(C, b, i, { giris: "Kuzgunla konuşunca", etiket: "taslak" }, AYAR);
	assert.deepEqual(b.satirlar.slice(i + 1, i + 3).map((s) => s.metin), ["@etiket: taslak", "@giris: Kuzgunla konuşunca"]);
	assert.ok(!C.incele(b, AYAR).some((u) => u.duzelt === "giris"));
	assert.deepEqual(C.girisler(b).map((g) => [g.ad, g.isaretli]), [["bas", false], ["kuzgun", true]]);
	const agac = D.dalSatirlari(b, AYAR);
	assert.equal(agac[0].dugum, "bas");
	assert.ok(agac.some((x) => x.metin === "Giriş: Kuzgunla konuşunca"));
});

test("koşul yazısı olayların düz adlarını kullanır, \"Eğer\" ve \"ise\" iki kez yazılmaz", () => {
	const et = new Map([["a", { etiket: "Kapı açıldı" }], ["b", { etiket: "eve giderse" }]]);
	assert.equal(D.kosulYazisi("hikaye.a", "hikaye", et), "Kapı açıldı ise");
	assert.equal(D.kosulYazisi("hikaye.b", "hikaye", et), "eve giderse");
	assert.equal(D.kosulYazisi("hikaye.a and not hikaye.b", "hikaye", et), "Kapı açıldı ve eve giderse (olmadıysa)");
	assert.equal(D.kosulYazisi("Eğer bir şey olursa", "hikaye", et), "bir şey olursa");
});

test("uyarılar: bütün dalları aynı yere giden koşul, boş konuşma satırı", () => {
	const b = oku(["~ bas", "Ada: ", "if hikaye.a", "\t=> END", "else", "\t=> END"]);
	const u = C.incele(b, AYAR).map((x) => x.mesaj);
	assert.ok(u.some((m) => m.includes("aynı yere gidiyor")));
	assert.ok(u.some((m) => m.includes("Konuşanın adı var ama cümle boş")));
});
