// Oyuna aktarma testleri: çeviri kimlikleri, çeviri tablosu, seslendirme, Ink, Yarn ve yeni uyarılar.
const test = require("node:test");
const assert = require("node:assert/strict");
const C = require("../ortak/cekirdek.js");
const A = require("../ortak/aktarim.js");
const { dalSatirlari } = require("../ortak/dal-agaci.js");

const sirali = () => { let i = 0; return () => (i++ * 7 % 100) / 100; };

const ORNEK = [
	"~ baslangic",
	"Kuzgun: [#mutlu] Merhaba {{hikaye.ad}}! Bu: deneme.",
	"$> hikaye.tanisti = true",
	"$> bak(\"kuzgun\", \"ada\")",
	"- Evet [if hikaye.tanisti] => dal_1",
	"- Hayır",
	"\tAda: Peki.",
	"\t- İç seçenek => END",
	"\t- Öbürü",
	"if hikaye.para > 3",
	"\t=> dal_1",
	"else",
	"\tBir rüzgâr esti.",
	"do something()",
	"",
	"~ dal_1",
	"Ada: Son.",
	"=> END!",
	"",
].join("\r\n");

test("çeviri kimliği: konuşma, anlatıcı ve seçeneklere eklenir; öbür satırlar bayt bayt aynı", () => {
	const r = A.kimlikVer(ORNEK, "Kule Girişi", new Set(), null, sirali());
	assert.equal(r.eklenen, 8);
	const eski = ORNEK.split("\r\n"), yeni = r.metin.split("\r\n");
	assert.equal(yeni.length, eski.length);
	for (let i = 0; i < eski.length; i++) if (!/\[ID:/.test(yeni[i])) assert.equal(yeni[i], eski[i]);
	assert.match(yeni[4], /^- Evet \[ID:kule_girisi_baslangic_[0-9a-f]{4}\] \[if hikaye\.tanisti\] => dal_1$/);
	assert.match(yeni[1], /^Kuzgun: \[#mutlu\] Merhaba \{\{hikaye\.ad\}\}! Bu: deneme\. \[ID:/);
	assert.match(yeni[12], /^\tBir rüzgâr esti\. \[ID:/);
	// İkinci kez: hiçbir şey eklenmez, metin aynı kalır
	const r2 = A.kimlikVer(r.metin, "Kule Girişi", A.kullanilanKimlikler([{ metin: r.metin }]));
	assert.equal(r2.eklenen, 0);
	assert.equal(r2.metin, r.metin);
	// Kimlikler eşsiz
	const kimlikler = [...r.metin.matchAll(/\[ID:([^\]]+)\]/g)].map((m) => m[1]);
	assert.equal(new Set(kimlikler).size, kimlikler.length);
	// Kimliği olan satır hâlâ aynı türde ve dal ağacında kimlik görünmüyor
	const b = C.belgeOku(r.metin);
	assert.equal(b.satirlar[1].tur, "konusma");
	assert.equal(b.satirlar[1].ifade, "mutlu");
	assert.ok(!dalSatirlari(b).some((s) => /\[ID:/.test(s.metin)));
	assert.deepEqual(C.incele(b).filter((u) => u.seviye === "hata"), []);
});

test("çeviri tablosu: Godot biçimi, kimliksiz satırın anahtarı yazının kendisi; geri okununca aynı", () => {
	const metin = A.kimlikVer("~ a\nAda: Bir, \"iki\"\nAda: Üç\n", "d", new Set(), null, sirali()).metin + "Ada: Kimliksiz\n";
	const csv = A.ceviriTablosu([{ ad: "Diyalog", metin }], null, "tr", ["en", "de"]);
	assert.ok(csv.startsWith("keys,tr,en,de,_karakter,_diyalog,_dugum\r\n"));
	const tablo = A.csvOku(csv);
	assert.equal(tablo.length, 4);
	assert.equal(tablo[1][1], "Bir, \"iki\"");
	assert.equal(tablo[3][0], "Kimliksiz");
	assert.equal(tablo[3][1], "Kimliksiz");
	assert.equal(tablo[1][4], "Ada");
});

test("çeviri geri alınır: yalnız yazı değişir, kimlik/koşul/atlama kalır", () => {
	const metin = "~ a\nAda: Merhaba [ID:k1]\n- Evet [ID:k2] [if hikaye.x] => b\nAnlatıcı yok\n~ b\nAda: Son\n";
	const tablo = [["keys", "tr", "en"], ["k1", "Merhaba", "Hello"], ["k2", "Evet", "Yes"], ["Son", "Son", "The end"]];
	const r = A.ceviriUygula(metin, tablo, "en");
	assert.equal(r.degisen, 3);
	assert.equal(r.metin, "~ a\nAda: Hello [ID:k1]\n- Yes [ID:k2] [if hikaye.x] => b\nAnlatıcı yok\n~ b\nAda: The end\n");
	assert.equal(A.ceviriUygula(metin, tablo, "fr").degisen, 0);
});

test("seslendirme: karakter başına gruplar, sıra ve ses dosyası adı", () => {
	const metin = A.kimlikVer(ORNEK, "Kule", new Set(), null, sirali()).metin;
	const g = A.seslendirmeListesi([{ ad: "Kule", metin }]);
	assert.deepEqual(g.map((x) => x.karakter), ["Kuzgun", "Ada", "Anlatıcı"]);
	const ada = g.find((x) => x.karakter === "Ada").satirlar;
	assert.deepEqual(ada.map((s) => s.metin), ["Peki.", "Son."]);
	assert.match(ada[0].dosya, /^ada_kule_baslangic_[0-9a-f]{4}\.ogg$/);
	assert.equal(g[0].satirlar[0].ifade, "mutlu");
	const csv = A.seslendirmeCsv([{ ad: "Kule", metin }]);
	assert.equal(A.csvOku(csv).length, 5);
	// Kimlik yoksa da her satırın dosya adı eşsiz
	const k = A.seslendirmeListesi([{ ad: "Kule", metin: ORNEK }]).flatMap((x) => x.satirlar.map((s) => s.dosya));
	assert.equal(new Set(k).size, k.length);
});

test("Ink: düğümler, seçenekler, toplanma, koşullar, değişkenler ve komutlar", () => {
	const { metin, atlananlar } = A.inkYaz([{ ad: "Kule", metin: ORNEK }]);
	assert.deepEqual(atlananlar, ["aktarılamadı: do something()"]);
	for (const parca of [
		"VAR hikaye_ad = false", "VAR hikaye_tanisti = false", "EXTERNAL bak(a1, a2)", "-> baslangic",
		"=== baslangic ===", "Kuzgun: Merhaba {hikaye_ad}! Bu: deneme. #ifade:mutlu", "~ hikaye_tanisti = true", "~ bak(\"kuzgun\", \"ada\")",
		"+ {hikaye_tanisti} [Evet]\n\t-> dal_1", "+ [Hayır]\n\tAda: Peki.\n\t++ [İç seçenek]\n\t\t-> END\n\t++ [Öbürü]\n\t--\n-",
		"{\n- hikaye_para > 3:\n\t-> dal_1\n- else:\n\tBir rüzgâr esti.\n}", "// aktarılamadı: do something()\n-> dal_1",
		"=== dal_1 ===\nAda: Son.\n-> END", "=== function bak(a1, a2) ===\n~ return",
	]) assert.ok(metin.includes(parca), "Ink'te yok: " + parca + "\n\n" + metin);
});

test("Ink ve Yarn: özel karakterler kaçışlanır, adlar tanımlayıcıya çevrilir", () => {
	const m = "~ çıkış kapısı\nAda: {süslü} [b]kalın[/b] # değil -> ok // yorum değil\n- * yıldız\n=> END\n";
	const ink = A.inkYaz([{ ad: "x", metin: m }]).metin;
	assert.ok(ink.includes("=== cikis_kapisi ==="), ink);
	assert.ok(ink.includes("Ada: \\{süslü\\} \\[b\\]kalın\\[/b\\] \\# değil \\-\\> ok /\\/ yorum değil"), ink);
	// "//" yorum sayılmasın; satır sonunda "\" kalıp alt satırı yapıştırmasın
	const ink2 = A.inkYaz([{ ad: "x", metin: "~ a\nAda: bir // iki /* üç\n$> hikaye.s = 0\n" }]).metin;
	assert.ok(ink2.includes("Ada: bir /\\/ iki /\\* üç\n~ hikaye_s = 0"), ink2);
	// [#etiket] Dialogue Manager'daki gibi yazıdan çıkar, iç boşluklar kalır (kimliksiz satırın anahtarı)
	assert.equal(A.gorunenMetin("Merhaba [#mutlu] dünya. [ID:k]"), "Merhaba  dünya.");
	assert.equal(A.gorunenMetin("Belki [#tag]"), "Belki");
	// Rastgele hep aynı sayıyı verse de kimlik verme takılmaz
	const r = A.kimlikVer("~ a\nAda: x\nAda: y\nAda: z\n", "d", new Set(), null, () => 0.5);
	assert.equal(new Set([...r.metin.matchAll(/\[ID:([^\]]+)\]/g)].map((m) => m[1])).size, 3);
	const yarn = A.yarnYaz([{ ad: "x", metin: m }]).metin;
	assert.ok(yarn.includes("title: cikis_kapisi\n---\n"), yarn);
	assert.ok(yarn.includes("Ada: \\{süslü\\} \\[b\\]kalın\\[\\/b\\] \\# değil -\\> ok \\/\\/ yorum değil"), yarn);
});

test("Yarn: seçenekler girintili, koşullar <<if>>, değişkenler $ ile ve bildirimler ilk düğümde", () => {
	const metin = A.kimlikVer(ORNEK, "Kule", new Set(), null, sirali()).metin;
	const { metin: yarn } = A.yarnYaz([{ ad: "Kule", metin }]);
	for (const parca of [
		"title: baslangic\n---\n<<declare $hikaye_ad = false>>", "<<declare $hikaye_tanisti = false>>",
		"Kuzgun: Merhaba {$hikaye_ad}! Bu: deneme. #ifade:mutlu #line:kule_baslangic_",
		"<<set $hikaye_tanisti to true>>", "<<bak \"kuzgun\" \"ada\">>",
		"-> Evet <<if $hikaye_tanisti>> #line:", "    <<jump dal_1>>", "-> Hayır #line:", "    Ada: Peki. #line:", "    -> İç seçenek #line:", "        <<stop>>",
		"<<if $hikaye_para > 3>>\n    <<jump dal_1>>\n<<else>>\n    Bir rüzgâr esti. #line:", "<<endif>>",
		"title: dal_1\n---\nAda: Son. #line:", "<<stop>>\n===",
	]) assert.ok(yarn.includes(parca), "Yarn'da yok: " + parca + "\n\n" + yarn);
	assert.ok(!/\bnull\b/.test(yarn));
});

test("birden çok diyalog tek dosyada: düğüm adları çakışmaz, bağlantılar kendi diyaloğunda kalır", () => {
	const bolumler = [{ ad: "Kule", metin: "~ bas\nAda: bir\n=> son\n~ son\nAda: iki\n" }, { ad: "Orman", metin: "~ bas\nAda: üç\n=> son\n~ son\nAda: dört\n" }];
	const ink = A.inkYaz(bolumler).metin;
	assert.ok(ink.includes("=== kule__bas ===\nAda: bir\n-> kule__son"), ink);
	assert.ok(ink.includes("=== orman__bas ===\nAda: üç\n-> orman__son"), ink);
	assert.ok(ink.includes("=== kule__son ===\nAda: iki\n-> END"), ink);
});

test("uyarı: başlangıçtan ulaşılamayan düğüm", () => {
	const b = C.belgeOku("~ a\nAda: x\n- Git => c\n- Kal => END\n~ b\nAda: y\n=> END\n~ c\nAda: z\n=> END\n");
	const u = C.incele(b).filter((x) => /hiçbir yol/.test(x.mesaj));
	assert.equal(u.length, 1);
	assert.match(u[0].mesaj, /"b"/);
	assert.equal(u[0].satir, 4);
	assert.equal(u[0].seviye, "bilgi");
	// Akarak (atlamasız) gelinen düğüm ulaşılabilir sayılır; tek düğümde uyarı yok
	assert.deepEqual(C.incele(C.belgeOku("~ a\nAda: x\n~ b\nAda: y\n")).filter((x) => /hiçbir yol/.test(x.mesaj)), []);
	assert.deepEqual(C.incele(C.belgeOku("~ a\nAda: x\n")).filter((x) => /hiçbir yol/.test(x.mesaj)), []);
});

test("uyarı: okunup bu diyalogda hiç atanmayan değişken", () => {
	const b = C.belgeOku("~ a\nif hikaye.k\n\tAda: x\n- Seç [if hikaye.m /] => END\n$> hikaye.m = true\nset hikaye.n = 1\nAda: {{hikaye.n}} {{hikaye.z}}\n");
	const u = C.incele(b).filter((x) => /atanmıyor/.test(x.mesaj)).map((x) => x.mesaj);
	assert.equal(u.length, 2);
	assert.match(u[0], /"hikaye\.k"/);
	assert.match(u[1], /"hikaye\.z"/);
});

test("Ink ve Yarn: += ile artırma", () => {
	const m = "~ a\n$> hikaye.para += 5\nif hikaye.para > 3\n\tAda: zengin\n=> END\n";
	const ink = A.inkYaz([{ ad: "x", metin: m }]).metin, yarn = A.yarnYaz([{ ad: "x", metin: m }]).metin;
	assert.ok(ink.includes("VAR hikaye_para = 0") && ink.includes("~ hikaye_para = hikaye_para + (5)"), ink);
	assert.ok(yarn.includes("<<declare $hikaye_para = 0>>") && yarn.includes("<<set $hikaye_para to $hikaye_para + (5)>>"), yarn);
	assert.deepEqual(C.incele(C.belgeOku(m)).filter((u) => /atanmıyor/.test(u.mesaj)), []);
});

test("çeviri geri alınırken koşul, yapı ve anlam korunur; uygulanamayanlar bildirilir", () => {
	const metin = [
		"~ a",
		"- [if hikaye.go] go [ID:k1] => b",
		"Anlatıcı satırı [ID:k2]",
		"- Evet [ID:k3] => b",
		"Ada: Hi [if hikaye.x] there [ID:k4]",
		"Ada: Tek [ID:k5]",
		"Ada: İki nokta [ID:k6]",
		"~ b",
		"Ada: Son",
		"",
	].join("\n");
	const tablo = [["keys", "tr", "de"], ["k1", "go", "geh"], ["k2", "Anlatıcı satırı", "- Wahl"], ["k3", "Evet", "Ja => END"],
		["k4", "Hi there", "Hallo da"], ["k5", "Tek", "Zeile\nzwei"], ["k6", "İki nokta", "Achtung: hier"]];
	const r = A.ceviriUygula(metin, tablo, "de");
	const L = r.metin.split("\n");
	assert.equal(L[1], "- [if hikaye.go] geh [ID:k1] => b");
	assert.equal(L[2], "Anlatıcı satırı [ID:k2]");
	assert.equal(L[3], "- Evet [ID:k3] => b");
	assert.equal(L[4], "Ada: Hi [if hikaye.x] there [ID:k4]");
	assert.equal(L[5], "Ada: Tek [ID:k5]");
	assert.equal(L[6], "Ada: Achtung: hier [ID:k6]");
	assert.equal(r.degisen, 2);
	assert.deepEqual(r.atlanan.map((x) => x.anahtar).sort(), ["k2", "k3", "k4", "k5"]);
});

test("çeviri tablosu Türkçe Excel'in noktalı virgülüyle de okunur", () => {
	const t = A.csvOku("keys;tr;en\r\nk1;\"a;b\";x\r\n");
	assert.deepEqual(t, [["keys", "tr", "en"], ["k1", "a;b", "x"]]);
});

test("çeviri kimliği: koşulla başlayan seçenek, {{ }} içindeki =>, boş [ID:]", () => {
	const r = A.kimlikVer("~ a\n- [if hikaye.x] Git\n- Git {{ a => b }}\nAda: Boş [ID:]\n", "d", new Set(), null, sirali());
	const L = r.metin.split("\n");
	assert.match(L[1], /^- \[if hikaye\.x\] Git \[ID:d_a_[0-9a-f]{4}\]$/);
	assert.match(L[2], /^- Git \{\{ a => b \}\} \[ID:d_a_[0-9a-f]{4}\]$/);
	assert.match(L[3], /^Ada: Boş \[ID:d_a_[0-9a-f]{4}\]$/);
	assert.equal(A.secenekCoz("Git {{ a => b }} [ID:k]").hedef, "");
});

test("seslendirme: kimlikleri benzeyen satırların ses dosyası adları çakışmaz; Excel formülü çalışmaz", () => {
	const g = A.seslendirmeListesi([{ ad: "x", metin: "~ a\nAda: bir [ID:K.1]\nAda: iki [ID:k_1]\nAda: =SUM(1) [ID:k2]\n" }]);
	const d = g[0].satirlar.map((s) => s.dosya);
	assert.equal(new Set(d).size, 3);
	assert.ok(A.seslendirmeCsv([{ ad: "x", metin: "~ a\nAda: =SUM(1)\n" }]).includes(",'=SUM(1),"));
});

test("Ink/Yarn: başka diyaloğa atlama, çözülemeyen hedef, kimlik tekrarı, iki nokta, komut bilgileri", () => {
	const bolumler = [{ ad: "Kule", metin: "~ bas\nAda: x [ID:ayni]\n=> Orman/son\n" }, { ad: "Orman", metin: "~ son\nAda: y [ID:ayni]\nKapı\\: açık\n- Merhaba: dünya\n$> oyna(\"x\", hikaye.para, 1 + 2)\n$> oyna(1)\n=> {{hikaye.hedef}}\n" }];
	const ink = A.inkYaz(bolumler), yarn = A.yarnYaz(bolumler);
	assert.ok(ink.metin.includes("=== kule__bas ===\nAda: x #id:ayni\n-> orman__son"), ink.metin);
	assert.ok(yarn.metin.includes("<<jump orman__son>>"), yarn.metin);
	assert.equal((yarn.metin.match(/#line:ayni/g) || []).length, 1, yarn.metin);
	assert.ok(yarn.atlananlar.some((x) => /aynı çeviri kimliği/.test(x)));
	assert.ok(yarn.metin.includes("Kapı\\: açık") && yarn.metin.includes("-> Merhaba\\: dünya"), yarn.metin);
	assert.ok(yarn.metin.includes("<<oyna \"x\" {$hikaye_para} {1 + 2}>>"), yarn.metin);
	assert.ok(ink.atlananlar.some((x) => /çözülemeyen atlama: => \{\{hikaye\.hedef\}\}/.test(x)), ink.atlananlar.join("\n"));
	assert.ok(ink.atlananlar.some((x) => /“oyna” komutu farklı sayıda/.test(x)));
	assert.ok(!/-> hikaye_hedef/.test(ink.metin));
});

test("Ink: koşul dalındaki seçenekler tünel düğümüne taşınır; düğüm adları değişkenlerle çakışmaz", () => {
	const m = "~ bas\nif hikaye.x\n\t- Bir\n\t\tAda: bir\n\t- İki => END\nAda: sonra\n=> END\n~ hikaye_x\nAda: çakışan ad\n";
	const ink = A.inkYaz([{ ad: "x", metin: m }]).metin;
	assert.ok(/\{\n- hikaye_x:\n\t-> bas__dal ->\n\}\nAda: sonra/.test(ink), ink);
	assert.ok(/=== bas__dal ===\n\+ \[Bir\]\n\tAda: bir\n\+ \[İki\]\n\t-> END\n-\n->->/.test(ink), ink);
	assert.ok(ink.includes("=== hikaye_x_2 ===") && !ink.includes("=== hikaye_x ==="), ink);
	const yarn = A.yarnYaz([{ ad: "x", metin: m }]).metin;
	assert.ok(/<<if \$hikaye_x>>\n    -> Bir\n        Ada: bir/.test(yarn), yarn);
});

test("uyarı: hedefi hesaplanan atlama varken ulaşılamaz düğüm uyarısı verilmez", () => {
	const b = C.belgeOku("~ a\n=> {{hikaye.h}}\n~ b\nAda: y\n");
	assert.deepEqual(C.incele(b).filter((x) => /hiçbir yol/.test(x.mesaj)), []);
});

test("Ink/Yarn: Türkçe harfli değişken adları ASCII'ye çevrilir, bildirim ve kullanım aynı adı taşır", () => {
	const m = "~ bas\n$> hikaye.ışık_sayısı = 2\n$> hikaye.ışık_sayısı *= 2\nif hikaye.ışık_sayısı > 1 && !hikaye.kapalı\n\tAda: {{hikaye.ışık_sayısı + 1}}\n";
	const yarn = A.yarnYaz([{ ad: "x", metin: m }]);
	assert.deepEqual(yarn.atlananlar, []);
	assert.ok(yarn.metin.includes("<<declare $hikaye_isik_sayisi = 0>>") && yarn.metin.includes("<<declare $hikaye_kapali = false>>"), yarn.metin);
	assert.ok(yarn.metin.includes("<<set $hikaye_isik_sayisi to $hikaye_isik_sayisi * (2)>>"), yarn.metin);
	assert.ok(yarn.metin.includes("<<if $hikaye_isik_sayisi > 1 && !$hikaye_kapali>>") && yarn.metin.includes("{$hikaye_isik_sayisi + 1}"), yarn.metin);
	const ink = A.inkYaz([{ ad: "x", metin: m }]).metin;
	assert.ok(ink.includes("VAR hikaye_isik_sayisi = 0") && ink.includes("~ hikaye_isik_sayisi = 2"), ink);
	// Çekirdek de tanır: atanmış sayılır, uyarı yalnız kapalı için
	const uyarilar = C.incele(C.belgeOku(m)).filter((x) => /okunuyor ama/.test(x.mesaj)).map((x) => x.mesaj);
	assert.equal(uyarilar.length, 1);
	assert.ok(uyarilar[0].includes("hikaye.kapalı"), uyarilar[0]);
});

test("Ink/Yarn: seçenekte boşluklu başlığa atlama; [#etiket] çıktıya etiket olarak geçer; tek başına =>< dönüşlü atlama olur", () => {
	const m = "~ bas\nAda: Merhaba [#mutlu, #göz kırp]\n- Git [#a] => son durak\n=>< son durak\nAda: döndü\n~ son durak\nAda: son\n";
	const yarn = A.yarnYaz([{ ad: "x", metin: m }]).metin;
	assert.ok(yarn.includes("Ada: Merhaba #mutlu #göz_kırp"), yarn);
	assert.ok(/-> Git #a\n    <<jump son_durak>>/.test(yarn), yarn);
	assert.ok(yarn.includes("<<detour son_durak>>") && !yarn.includes("aktarılamadı"), yarn);
	const ink = A.inkYaz([{ ad: "x", metin: m }]).metin;
	assert.ok(ink.includes("+ [Git] #a") && ink.includes("-> son_durak ->"), ink);
	assert.equal(A.gorunenMetin("Git => son durak"), "Git");
});

test("Ink/Yarn: girişler düğüm etiketi/yorum olur, olaylar bildirilir, düz yazı koşul koda yazılmaz", () => {
	const m = [
		"# @olay: sincap_anlatti = Sincap anlattı",
		"# @olay: pesinden_kostu = Bekçinin peşinden koştu | oyun",
		"~ bekci",
		"# @giris: Bekçiyle konuşunca",
		"if hikaye.pesinden_kostu",
		"\t=> kovalama",
		"if bir süre peşinden koşarsa",
		"\tBekçi: Olmaz.",
		"elif hikaye.sincap_anlatti",
		"\tBekçi: Biliyorsun demek.",
		"else",
		"\tBekçi: Merhaba.",
		"- Sor [if Sincap'la konuştuysa] => END",
		"- Git => END",
		"",
		"~ kovalama",
		"Bekçi: Kaçma!",
		"=> END",
		"",
		"~ sincap",
		"# @giris: Sincapla konuşunca",
		"Sincap: Duydun mu?",
		"$> hikaye.sincap_anlatti = true",
		"=> END",
	].join("\n");
	const y = A.yarnYaz([{ ad: "x", metin: m }]);
	assert.ok(/title: bekci\ntags: giris\ngiris: Bekçiyle konuşunca\n---\n<<declare/.test(y.metin), y.metin);
	assert.ok(y.metin.includes("title: sincap\ntags: giris\ngiris: Sincapla konuşunca\n---"), y.metin);
	assert.ok(!/title: kovalama\ntags/.test(y.metin), y.metin);
	assert.ok(y.metin.includes("<<declare $hikaye_pesinden_kostu = false>> // Bekçinin peşinden koştu"), y.metin);
	assert.ok(y.metin.includes("// düz yazı koşul: bir süre peşinden koşarsa\n<<if false>>"), y.metin);
	assert.ok(y.metin.includes("<<elseif $hikaye_sincap_anlatti>>"), y.metin);
	assert.ok(y.metin.includes("-> Sor <<if false>>") && !y.metin.includes("konuştuysa>>"), y.metin);
	assert.ok(y.metin.includes("// Oyunun ayarlaması gereken olaylar:\n//   $hikaye_pesinden_kostu: Bekçinin peşinden koştu"), y.metin);
	assert.equal(y.atlananlar.filter((n) => n.startsWith("düz yazıyla")).length, 2);
	assert.deepEqual(y.girisler.map((g) => g.ad), ["bekci", "sincap"]);
	assert.deepEqual(y.oyunOlaylari, [{ ad: "$hikaye_pesinden_kostu", etiket: "Bekçinin peşinden koştu" }]);
	const ink = A.inkYaz([{ ad: "x", metin: m }]).metin;
	assert.ok(ink.includes("// Giriş: Sincapla konuşunca\n=== sincap ===") && !ink.includes("# giris"), ink);
	assert.ok(ink.includes("VAR hikaye_sincap_anlatti = false // Sincap anlattı"), ink);
	assert.ok(ink.includes("- false:") && ink.includes("+ {false} [Sor]"), ink);
	// Giriş işaretlenmemiş belgede çıktı değişmez
	const sade = A.yarnYaz([{ ad: "x", metin: "~ a\nA: b\n=> END\n" }]).metin;
	assert.ok(sade.includes("title: a\n---") && !sade.includes("Girişler"), sade);
	// İşaretli bir giriş varsa işaretsiz ilk başlık da giriş etiketi alır
	const iki = A.yarnYaz([{ ad: "x", metin: "~ a\nA: b\n=> END\n~ c\n# @giris: C ile\nA: d\n=> END\n" }]).metin;
	assert.ok(iki.includes("title: a\ntags: giris\n---") && iki.includes("title: c\ntags: giris\ngiris: C ile\n---"), iki);
});

test("Ink/Yarn: yazarın notları yorum olarak geçer, akışı bozmaz", () => {
	const m = [
		"# @olay: a = A oldu",
		"# genel not",
		"~ bas",
		"# @giris: Kapıda",
		"# @not: kısalt",
		"Ada: Merhaba.",
		"if hikaye.a",
		"# içerideki not",
		"\tAda: Biliyorum.",
		"# dal arası not",
		"else",
		"\tAda: Bilmiyorum.",
		"- Bir",
		"# seçenek arası not",
		"- İki",
		"=> END",
		"# sondaki not",
		"",
		"~ son",
		"Ada: Bitti.",
	].join("\n");
	const y = A.yarnYaz([{ ad: "x", metin: m }]).metin;
	assert.ok(!/title: baslangic/.test(y) && !y.includes("@olay") && !y.includes("@giris"), y);
	assert.ok(y.includes("// @not: kısalt") && /^\/\/ Wordbough ile aktarıldı\.\n\/\/ genel not\n/.test(y), y);
	assert.ok(/<<if \$hikaye_a>>\n {4}\/\/ içerideki not\n {4}Ada: Biliyorum\.\n\/\/ dal arası not\n<<else>>/.test(y), y);
	assert.ok(/-> Bir\n\/\/ seçenek arası not\n-> İki/.test(y), y);
	assert.ok(/<<stop>>\n\/\/ sondaki not\n===/.test(y), y);
	const ink = A.inkYaz([{ ad: "x", metin: m }]).metin;
	assert.ok(/\+ \[Bir\]\n\/\/ seçenek arası not\n\+ \[İki\]/.test(ink), ink);
	assert.ok(/-> END\n\/\/ sondaki not\n\n=== son ===/.test(ink), ink);
});
