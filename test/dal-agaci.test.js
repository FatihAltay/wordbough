const test = require("node:test");
const assert = require("node:assert/strict");
const C = require("../ortak/cekirdek.js");
const { dalSatirlari } = require("../ortak/dal-agaci.js");

const yaz = (cikti) => cikti.map((s) => "  ".repeat(s.derinlik) + `[${s.tur}] ` + (s.karakter ? s.karakter + ": " : "") + s.metin).join("\n");

test("iki seçenek, her biri ayrı cümle, sonunda tek yerde buluşur", () => {
	const b = C.belgeOku([
		"~ bas", "Ada: Hangi yoldan?", "- Sol => sol", "- Sağ => sag",
		"~ sol", "Ada: Soldayım.", "=> bulusma",
		"~ sag", "Ada: Sağdayım.", "=> bulusma",
		"~ bulusma", "Ada: Buluştuk.", "=> END", "",
	].join("\n"));
	const c = yaz(dalSatirlari(b));
	assert.equal(c, [
		"[konusma] Ada: Hangi yoldan?",
		"  [secenek] Sol",
		"    [konusma] Ada: Soldayım.",
		"    [bag] Ada: Buluştuk.",
		"  [secenek] Sağ",
		"    [konusma] Ada: Sağdayım.",
		"    [bag] Ada: Buluştuk.",
		"[bilgi] Yollar burada birleşir",
		"[konusma] Ada: Buluştuk.",
		"[son] Konuşma biter",
	].join("\n"));
});

test("iç içe seçenekler derinleşir; geri dönen bağlantı döngü yapmaz", () => {
	const b = C.belgeOku([
		"~ a", "Kuzgun: Merhaba.", "- Selam => b", "- Bir daha söyle => a",
		"~ b", "Kuzgun: Nasılsın?", "- İyi => END", "- Kötü => c",
		"~ c", "Kuzgun: Üzüldüm.", "=> END", "",
	].join("\n"));
	const c = dalSatirlari(b);
	assert.ok(c.some((s) => s.tur === "bag" && s.hedef === "a"), "geri bağlantı yok");
	assert.equal(c.find((s) => s.metin === "Üzüldüm.").derinlik, 4);
});

test("eski usul iç içe yazılmış dosya da gösterilir", () => {
	const b = C.belgeOku("~ t\nBekçi: Selam!\n- Teşekkürler\n\tBekçi: Rica ederim.\n- Sen kimsin?\n\tBekçi: Bekçiım.\n=> END\n");
	const c = dalSatirlari(b);
	assert.ok(c.find((s) => s.metin === "Rica ederim.").derinlik > c.find((s) => s.metin === "Selam!").derinlik);
});

test("gövdedeki => END! konuşmanın sonudur; [if …] koşulu yazıda görünmez", () => {
	const b = C.belgeOku(["~ bas", "Ada: Hadi.", "- Evet [if hikaye.x]", "\tAda: Peki.", "\t=> END!", "- Hayır [if hikaye.y /] => END", ""].join("\n"));
	const c = dalSatirlari(b);
	assert.ok(!c.some((s) => /\[if/.test(s.metin)), yaz(c));
	assert.ok(!c.some((s) => s.tur === "bag" && s.metin === "END!"), yaz(c));
});
