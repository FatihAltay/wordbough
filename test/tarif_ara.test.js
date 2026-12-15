const test = require("node:test");
const assert = require("node:assert/strict");
const T = require("../ortak/tarif_ara.js");

const P = [
	"Deniz sabah erkenden kalktı ve bahçeye çıktı. Kuşlar ötüyordu.",
	"Selin kapıyı çaldı ama kimse açmadı. Sonra anahtarı paspasın altında buldu.",
	"Akşam yemeğinde annesi ona eski bir mektup verdi. Mektupta dedesinin el yazısı vardı.",
	"Ormanda kaybolan köpeği aramak için fenerleri yaktılar.",
	"Kasabada büyük bir yangın çıktı, herkes meydana koştu.",
].map((yazi) => ({ yazi }));
const ilk = (q) => { const r = T.ara(q, P); return r.length ? r[0].parca.yazi : null; };

test("tarif, kelimeler birebir geçmese de doğru yeri bulur", () => {
	assert.match(ilk("anahtarı kapının önünde bulduğu yer"), /^Selin/);
	assert.match(ilk("annesinin mektubu verdiği sahne"), /^Akşam/);
	assert.match(ilk("köpek kayboldu ormanda"), /^Ormanda/);
	assert.match(ilk("dedesinin yazisi"), /^Akşam/, "Türkçe harfsiz yazılınca da bulur");
	assert.match(ilk("anahatr"), /^Selin/, "yazım hatası hoş görülür");
	assert.match(ilk("KUŞLARIN ÖTTÜĞÜ BAHÇE"), /^Deniz/, "büyük harf ve ekler önemsiz");
});

test("dolgu kelimeleri tek başına bir şey bulmaz; ilgisiz tarif boş döner", () => {
	assert.deepEqual(T.tarifKelimeleri("ve bir sonra o olay"), []);
	assert.deepEqual(T.ara("ve bir sonra", P), []);
	assert.deepEqual(T.ara("uzay gemisi gezegen", P), []);
});

test("işaretler bulunan kelimelerin yerini gösterir; özet uzun yazıyı kısaltır", () => {
	const r = T.ara("anahtar paspas", P)[0];
	const yazi = r.parca.yazi;
	assert.deepEqual(r.isaretler.map(([a, b]) => yazi.slice(a, b)), ["anahtarı", "paspasın"]);
	const uzun = "x ".repeat(200) + "hedef kelime burada" + " y".repeat(200);
	const o = T.ozetle(uzun, [[400, 405]], 80);
	assert.ok(o.yazi.length <= 80 && o.basta && o.sonda);
	assert.equal(o.yazi.slice(o.isaretler[0][0], o.isaretler[0][1]), "hedef");
});

test("benzerlik: ekli hâller ve kökler yakın, ilgisiz kelimeler uzak", () => {
	assert.equal(T.benzerlik("kapi", "kapi"), 1);
	assert.ok(T.benzerlik("kapi", "kapiyi") >= 0.8);
	assert.ok(T.benzerlik("kosarken", "kostu") >= 0.55);
	assert.equal(T.benzerlik("kedi", "masa"), 0);
});
