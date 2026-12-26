// Belge denetimi, istatistik, geliştirici özeti, çeviri tablosunu güncelleme, aktarım farkı, cutscene komutları.
const test = require("node:test");
const assert = require("node:assert/strict");
const C = require("../ortak/cekirdek.js");
const K = require("../ortak/kontrol.js");
const A = require("../ortak/aktarim.js");
const S = require("../ortak/senaryo.js");
const K2 = require("../ortak/cutscene.js");
const ayar = C.ayarBirlestir({ komutlar: [{ ad: "titre" }] });
const tam = (bolumler, kendi, ek) => Object.assign({}, ayar, K.belgeBilgisi(bolumler, ayar, kendi), ek);
const mesajlar = (bolumler, kendi, ek) => K.sorunlar(bolumler, tam(bolumler, kendi, ek)).filter((x) => x.seviye !== "bilgi");

test("yanlış yazılan karakter adı uyarı verir, yeni ve farklı adlar vermez", () => {
	const b = [{ id: "a", ad: "A", metin: "~ a\nKuzgun: 1\nKuzgun: 2\nKuzgn: 3\nAda: 4\nadA: 5\nAda: 6\nBekçi 1: a\nBekçi 1: b\nBekçi 2: c\n=> END\n" }];
	const m = mesajlar(b);
	assert.deepEqual(m.map((x) => x.duzelt), ["karakter:Kuzgun", "karakter:Ada"]);
	assert.deepEqual(mesajlar(b, ["Kuzgun", "Kuzgn", "Ada", "adA"]), []); // yazarın listesindeyse sorulmaz
});

test("uzun cümle, aynı kimlik, karışan diyalog adı, başka diyaloğa bozuk geçiş", () => {
	const b = [
		{ id: "a", ad: "Kapı", metin: "~ a\nAda: Bu cümle oldukça uzun bir cümle [ID:x]\nAda: kısa [ID:x]\n=> yok/b\n" },
		{ id: "b", ad: "kapi", metin: "~ b\nAda: öteki [ID:x]\n=> END\n" },
	];
	const m = mesajlar(b, [], { en_uzun: 20 });
	assert.equal(m.filter((x) => x.duzelt === "uzun").length, 1);
	assert.equal(m.filter((x) => /kimliği/.test(x.mesaj)).length, 2);
	assert.equal(m.filter((x) => /karışıyor/.test(x.mesaj)).length, 1);
	assert.equal(m[0].seviye, "hata"); assert.match(m[0].mesaj, /yok\/b/);
	assert.equal(mesajlar(b).filter((x) => x.duzelt === "uzun").length, 0); // sınır verilmediyse bakılmaz
});

test("başka diyalogda atanan değişken 'hiç atanmıyor' sayılmaz", () => {
	const b = [{ id: "a", ad: "A", metin: "~ a\nif hikaye.x\n\t=> END\nelse\n\t=> a\n" }, { id: "b", ad: "B", metin: "~ b\n$> hikaye.x = true\n=> END\n" }];
	assert.equal(K.sorunlar(b, tam(b)).filter((x) => /atanmıyor/.test(x.mesaj)).length, 0);
	assert.equal(K.sorunlar(b.slice(0, 1), tam(b.slice(0, 1))).filter((x) => /atanmıyor/.test(x.mesaj)).length, 1);
});

test("istatistik, replikler, portreler, geliştirici özeti", () => {
	const b = [{ id: "a", ad: "Kapı", metin: "# @olay: gece = Gece oldu | oyun\n~ a\n# @giris: Kapıyı çalınca\nAda: [#mutlu] Bir iki üç [ID:q]\nAda: Dört\nAnlatım\n- Seç => END\n$> titre()\n# kamera: Sağa kayar\nif hikaye.gece\n\t$> hikaye.gordu = true\n=> END\n" }];
	const i = K.istatistik(b, "bir iki", ayar);
	assert.deepEqual([i.kagitKelime, i.satir, i.kelime, i.secenek], [2, 3, 5, 1]);
	assert.deepEqual(i.karakterler, [{ ad: "Ada", satir: 2, kelime: 4 }, { ad: "", satir: 1, kelime: 1 }]);
	assert.deepEqual(K.replikler(b, "Ada", ayar).map((x) => x.metin), ["Bir iki üç", "Dört"]);
	assert.deepEqual(K.portreler(b, ayar).map((x) => x.dosya), ["ada_mutlu.png", "ada_normal.png"]);
	const o = K.gelistiriciOzeti("Belge", b, ayar);
	for (const x of ["Kapı: a  (Kapıyı çalınca)", "hikaye.gece  (Gece oldu)", "hikaye.gordu", "titre()  ×1", "Ada: mutlu, normal", "Kapı: kamera: Sağa kayar"]) assert.ok(o.includes(x), x + "\n" + o);
});

test("çeviri tablosunu güncelleme: çeviriler korunur, değişen ve yeni satırlar işaretlenir", () => {
	const b = (m) => [{ id: "a", ad: "A", metin: m }];
	const ilk = A.csvOku(A.ceviriTablosu(b("~ a\nAda: Merhaba [ID:1]\nAda: Nasılsın? [ID:2]\nAda: Gitti [ID:3]\n=> END\n"), ayar, "tr", ["en"]));
	for (const [i, y] of [[1, "Hello"], [2, "How are you?"], [3, "Gone"]]) ilk[i][2] = y;
	const r = A.ceviriGuncelle(A.csv(ilk), b("~ a\nAda: Merhaba [ID:1]\nAda: Nasılsınız? [ID:2]\nAda: Yeni [ID:4]\n=> END\n"), ayar, "tr", ["de"]);
	assert.deepEqual([r.yeni, r.degisen, r.olmayan], [1, 1, 1]);
	const y = A.csvOku(r.metin);
	assert.deepEqual(y[0], ["keys", "tr", "en", "de", "_karakter", "_diyalog", "_dugum", "_durum"]);
	assert.deepEqual(y.slice(1).map((x) => [x[0], x[1], x[2], x[7]]), [["1", "Merhaba", "Hello", ""], ["2", "Nasılsınız?", "How are you?", "yazı değişti"], ["4", "Yeni", "", "yeni"], ["3", "Gitti", "Gone", "belgede yok"]]);
	assert.equal(A.ceviriGuncelle("a,b\n1,2\n", [], ayar, "tr", []), null);
});

test("son aktarımdan beri: yeni, değişen, silinen; sonradan kimlik verilen satır yeni sayılmaz", () => {
	const k = (m) => A.aktarimKaydi([{ ad: "A", metin: m }], ayar);
	const f = A.aktarimFarki(k("~ a\nAda: Bir [ID:1]\nAda: İki\nAda: Üç [ID:3]\n"), k("~ a\nAda: Bir!! [ID:1]\nAda: İki [ID:2]\nAda: Dört [ID:4]\n"));
	assert.deepEqual([f.yeni.map((x) => x.m), f.degisen.map((x) => [x.once, x.m]), f.silinen.map((x) => x.m)], [["Dört"], [["Bir", "Bir!!"]], ["Üç"]]);
});

test("cutscene satırları ayarlardaki eşleşmelerle komut olur ve geri döner", () => {
	const { kaliplar, bozuk } = K2.kaliplariOku("efekt: Ekran titrer = titre()\nYakın: {kim} = yakin({kim})\n{kim} {n} kere zıplar = zipla({kim}, {n})\nses: Müzik: {ad} = muzik({ad})\nbozuk satır");
	assert.deepEqual(bozuk, ["bozuk satır"]);
	const a = Object.assign({}, ayar, { cumle_komutlari: kaliplar, karakterler: ["Ada", "Çiçek Kız"] });
	const og = [{ tur: "efekt", metin: "ekran titrer." }, { tur: "kamera", metin: "Yakın: Çiçek Kız" }, { tur: "hareket", metin: "Ada 2 kere zıplar" }, { tur: "ses", metin: "Müzik: Gece \"1\"" }, { tur: "kamera", metin: "Sağa kayar" }, { tur: "kamera", metin: "Yakın: Bilinmeyen" }];
	const m = S.diyalogaCevir(og, a.karakterler, a);
	assert.equal(m, "~ baslangic\n$> titre()\n$> yakin(\"cicek_kiz\")\n$> zipla(\"ada\", 2)\n$> muzik(\"Gece \\\"1\\\"\")\n# kamera: Sağa kayar\n# kamera: Yakın: Bilinmeyen\n=> END\n");
	assert.deepEqual(S.senaryoyaCevir(m, a).ogeler.slice(0, 4), [{ tur: "efekt", metin: "Ekran titrer" }, { tur: "efekt", metin: "Yakın: Çiçek Kız" }, { tur: "efekt", metin: "Ada 2 kere zıplar" }, { tur: "ses", metin: "Müzik: Gece \"1\"" }]);
	assert.deepEqual(K2.kaliplariOku(K2.kaliplariYaz(kaliplar)).kaliplar, kaliplar);
});
