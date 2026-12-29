const test = require("node:test");
const assert = require("node:assert");
const C = require("../ortak/cekirdek.js");
require("../ortak/bicimler/dialogue.js");
const K = require("../ortak/kopya.js");
const { kur } = require("../ortak/oynatici.js");
const E = require("../ortak/etiketler.js");
const ayar = C.VARSAYILAN_AYAR;
const oku = (m) => C.belgeOku(m, ayar);
const adlar = (m) => C.basliklar(oku(m));
const dugum = (m, ad) => { const b = oku(m), n = C.grafKur(b).adlar.get(ad); return C.belgeYaz(b).split("\n").slice(n.bas + 1, n.son).filter(Boolean).join("|"); };
const hatalar = (m) => C.incele(oku(m), ayar).filter((u) => u.seviye === "hata").map((u) => u.mesaj);

const KOSUL = `# @olay: deniz_var = deniz varsa
~ baslangic
Ada: Merhaba.
if hikaye.deniz_var
	=> dal_1
else
	=> dal_1_4

~ dal_1
# @etiket: taslak
# @not: kısalt
Deniz: [#mutlu] Teşekkürler. [ID:abc]
$> hikaye.tesekkur = true
- Gel => dal_1_2
- Kal => dal_1_3

~ dal_1_2
Ada: Peki.
=> dal_1

~ dal_1_3
Ada: Hoşça kal.
=> END

~ dal_1_4
Deniz: 
=> END
`;

test("devamıyla kopyalama boş düğümün içine: gelen bağ, içerik ve kopyalar arası bağlar", () => {
	const p = K.kopyala(KOSUL, "dal_1", ayar, true);
	assert.deepEqual(p.dugumler.map((x) => x.ad), ["dal_1", "dal_1_2", "dal_1_3"]);
	const b = oku(KOSUL);
	assert.ok(K.bosMu(b, C.grafKur(b).adlar.get("dal_1_4")));
	assert.ok(!K.bosMu(b, C.grafKur(b).adlar.get("dal_1_3")));
	const r = K.yapistir(KOSUL, p, ayar, { doldur: "dal_1_4", ayniDiyalog: true });
	assert.deepEqual(r.adlar, ["dal_1_4", "dal_1_2_kopya", "dal_1_3_kopya"]);
	assert.equal(dugum(r.metin, "dal_1_4"), "# @etiket: taslak|# @not: kısalt|Deniz: [#mutlu] Teşekkürler.|$> hikaye.tesekkur = true|- Gel => dal_1_2_kopya|- Kal => dal_1_3_kopya");
	assert.equal(dugum(r.metin, "dal_1_2_kopya"), "Ada: Peki.|=> dal_1_4", "döngü kopyanın kendisine döner");
	assert.equal(dugum(r.metin, "dal_1"), dugum(KOSUL, "dal_1"), "asıl düğüm değişmez");
	assert.equal(r.kopan, 0);
	assert.deepEqual(hatalar(r.metin), []);
	// Değilse yolu artık aynı konuşmayı yapar
	const oyna = (deger) => { const m = kur({ bolumler: [{ id: "a", ad: "a", metin: r.metin }], ayar, deg: { deniz_var: deger } }); m.basla("a"); return [m.sonraki(), m.sonraki(), m.sonraki()].map((x) => x.metin || x.secenekler.map((y) => y.yazi).join("/")); };
	assert.deepEqual(oyna(false), oyna(true));
});

test("tek düğüm: çıkışlar aynı diyalogda aynı yerlere gider, ad çakışmaz", () => {
	const p = K.kopyala(KOSUL, "dal_1", ayar, false);
	assert.ok(p.devamiVar);
	let r = K.yapistir(KOSUL, p, ayar, { ayniDiyalog: true });
	assert.deepEqual(r.adlar, ["dal_1_kopya"]);
	assert.match(dugum(r.metin, "dal_1_kopya"), /- Gel => dal_1_2\|- Kal => dal_1_3$/);
	r = K.yapistir(r.metin, p, ayar, { ayniDiyalog: true });
	assert.deepEqual(r.adlar, ["dal_1_kopya_2"]);
	r = K.yapistir(r.metin, K.kopyala(r.metin, "dal_1_kopya", ayar), ayar, { ayniDiyalog: true });
	assert.deepEqual(r.adlar, ["dal_1_kopya_3"]);
	assert.deepEqual(hatalar(r.metin), []);
});

test("geriye, şart olan bir düğüme dönen bağ devam sayılmaz", () => {
	const m = "~ bas\nAda: Sor.\n- Bir => a\n- İki => c\n\n~ a\nAda: Bir.\n=> b\n\n~ b\nAda: Başka?\n=> bas\n\n~ c\nAda: İki.\n=> END\n";
	const p = K.kopyala(m, "a", ayar, true);
	assert.deepEqual(p.dugumler.map((x) => x.ad), ["a", "b"]);
	assert.equal(dugum(K.yapistir(m, p, ayar, { ayniDiyalog: true }).metin, "b_kopya"), "Ada: Başka?|=> bas");
	assert.deepEqual(K.kopyala(m, "bas", ayar, true).dugumler.map((x) => x.ad), ["bas", "a", "c", "b"]);
});

test("başka diyaloğa: olay tanımı gelir, burada olmayan yere giden bağ biter", () => {
	const hedef = "~ baslangic\n";
	const p = K.kopyala(KOSUL, "baslangic", ayar, false);
	const r = K.yapistir(hedef, p, ayar, {});
	assert.deepEqual(r.adlar, ["baslangic_kopya"]);
	assert.equal(r.kopan, 2);
	assert.match(r.metin, /^# @olay: deniz_var = deniz varsa\n~ baslangic\n=> END\n\n~ baslangic_kopya\n/);
	assert.deepEqual(hatalar(r.metin), []);
	const h = K.yapistir("~ x\n=> END\n", K.kopyala(KOSUL, "baslangic", ayar, true), ayar, {});
	assert.deepEqual(adlar(h.metin), ["x", "baslangic", "dal_1", "dal_1_4", "dal_1_2", "dal_1_3"]);
	assert.equal(h.kopan, 0);
});

test("alttakine kendiliğinden akan düğümler, ortak parça ve iç içe dallar", () => {
	const m = "~ a\nAda: Bir\n=>< ortak\nif hikaye.x\n\tAda: İç\n\t=> b\nAda: Son\n~ b\nAda: İki\n~ ortak\nAda: Ortak\n";
	const p = K.kopyala(m, "a", ayar, true);
	assert.deepEqual(p.dugumler.map((x) => x.ad), ["a", "b", "ortak"]);
	const r = K.yapistir(m, p, ayar, { ayniDiyalog: true });
	assert.equal(dugum(r.metin, "a_kopya"), "Ada: Bir|=>< ortak_kopya|if hikaye.x|\tAda: İç|\t=> b_kopya|Ada: Son|=> b_kopya");
	assert.equal(dugum(r.metin, "b_kopya"), "Ada: İki|=> ortak_kopya");
	assert.deepEqual(hatalar(r.metin), []);
	assert.ok(!K.yapistir("~ z\n=> END\n", K.kopyala(m, "a", ayar), ayar, {}).metin.includes("=><"), "burada olmayan ortak parça çağrılmaz");
});

test("bir kerelik seçenek kopyada kendi işaretini alır; aynı giriş iki kez olmaz", () => {
	const m = "~ a\n# @giris: Kapı\nAda: Sor\n- Kim? [if not hikaye.secildi_kim /]\n\t$> hikaye.secildi_kim = true\n\t=> a\n- Yok => END\n";
	const r = K.yapistir(m, K.kopyala(m, "a", ayar), ayar, { ayniDiyalog: true });
	assert.equal(dugum(r.metin, "a_kopya"), "Ada: Sor|- Kim? [if not hikaye.secildi_kim_2 /]|\t$> hikaye.secildi_kim_2 = true|\t=> a_kopya|- Yok => END");
	assert.equal(C.girisler(oku(r.metin)).length, 1);
});

test("dolan düğümün kendi girişi ve notu kalır; kendine dönen bağ oluşmaz", () => {
	const m = "~ a\nAda: Git\n=> bos\n\n~ bos\n# @not: bak\n# @giris: Pencere\nAda: \n=> END\n";
	const r = K.yapistir(m, K.kopyala(m, "a", ayar), ayar, { doldur: "bos", ayniDiyalog: true });
	assert.equal(dugum(r.metin, "bos"), "# @not: bak|# @giris: Pencere|Ada: Git|=> END");
	assert.equal(r.kopan, 1);
	const b = oku(r.metin);
	assert.equal(E.oku(b, C.grafKur(b).adlar.get("bos").bas).giris, "Pencere");
});

test("seçeneklerin üstündeki boş cümle uyarı vermez ve söylenmez; başka yerdeki verir", () => {
	const uyar = (m) => C.incele(oku(m), ayar).filter((u) => /cümle boş/i.test(u.mesaj)).length;
	assert.equal(uyar("~ a\nDeniz: \n- Evet => END\n"), 0);
	assert.equal(uyar("~ a\nDeniz: [#mutlu] \n- Evet => END\n"), 0);
	assert.equal(uyar("~ a\nDeniz: \n=> END\n"), 1);
	const m = kur({ bolumler: [{ id: "a", ad: "a", metin: "~ a\nAda: Var mısın?\nDeniz: \n- Evet => END\n" }], ayar });
	m.basla("a");
	assert.deepEqual([m.sonraki().metin, m.sonraki().tur], ["Var mısın?", "secenek"]);
	// Sonunda iki nokta olan anlatıcı cümlesi boş sayılmaz
	assert.ok(!C.cumlesiz(oku("~ a\nKarar ver:\n- Evet => END\n").satirlar[1]));
	assert.ok(C.cumlesiz(oku("~ a\nDeniz: \n").satirlar[1]));
});
