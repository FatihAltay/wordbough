// Belgeyi Word (.docx) dosyasına çevirir. Arayüz belgeyi düz "bloklar" listesi olarak gönderir:
//   { tur: "h1"|"h2"|"h3"|"p"|"ul"|"ol"|"alinti"|"diyalog"|"ayrac", hiza, seviye, parcalar: [{ metin, kalin, italik, alti, ustu, font, boyut, renk }] }
//   senaryo: { tur: "senaryo", sn: "sahne"|"eylem"|"karakter"|"parantez"|"diyalog"|"gecis", parcalar }
//   diyalog: { tur: "diyalog", ad, satirlar: [{ derinlik, tur: "konusma"|"anlatici"|"secenek"|"kosul"|"bag"|"son"|"bilgi", karakter, metin }] }

const {
	Document, Packer, Paragraph, TextRun, HeadingLevel, AlignmentType, LevelFormat, BorderStyle,
} = require("docx");

const HIZA = { left: AlignmentType.LEFT, center: AlignmentType.CENTER, right: AlignmentType.RIGHT, justify: AlignmentType.JUSTIFIED };
const BASLIK = { h1: HeadingLevel.HEADING_1, h2: HeadingLevel.HEADING_2, h3: HeadingLevel.HEADING_3 };
const IPLIK_RENK = ["8B7FD6", "E0609E", "E39B2B", "3E9C8F", "7A86A8"];

function kosu(p, ek) {
	return new TextRun(Object.assign({
		text: p.metin,
		bold: !!p.kalin || undefined,
		italics: !!p.italik || undefined,
		underline: p.alti ? {} : undefined,
		strike: !!p.ustu || undefined,
		font: p.font || undefined,
		size: p.boyut ? Math.round(p.boyut * 2) : undefined,
		color: p.renk ? p.renk.replace("#", "") : undefined,
	}, ek || {}));
}

function diyalogParagraflari(b, ayarlar) {
	const sonuc = [];
	sonuc.push(new Paragraph({
		spacing: { before: 200, after: 80 },
		children: [new TextRun({ text: b.ad || require("../ortak/dil.js").t("Diyalog"), bold: true, color: "4B4F8A", size: Math.round((ayarlar.boyut || 12) * 2 * 0.9) })],
	}));
	for (const s of b.satirlar) {
		const d = s.derinlik || 0;
		const renk = IPLIK_RENK[d % IPLIK_RENK.length];
		const ortak = {
			indent: { left: 240 + d * 420 },
			spacing: { before: 20, after: 20 },
			border: d > 0 ? { left: { style: BorderStyle.SINGLE, size: 12, color: renk, space: 8 } } : undefined,
		};
		let cocuklar;
		switch (s.tur) {
			case "konusma":
				cocuklar = [new TextRun({ text: s.karakter + ": ", bold: true }), new TextRun({ text: s.metin })];
				break;
			case "anlatici":
				cocuklar = [new TextRun({ text: s.metin, italics: true })];
				break;
			case "secenek":
				cocuklar = [new TextRun({ text: "↳ " + s.metin, bold: true, color: "C2185B" })];
				break;
			case "kosul":
				cocuklar = [new TextRun({ text: "↳ " + s.metin, bold: true, color: "B26A00" })];
				break;
			case "bag":
				cocuklar = [new TextRun({ text: "→ " + s.metin, italics: true, color: "6B7385" })];
				break;
			case "son":
				cocuklar = [new TextRun({ text: "■ " + (s.metin || "Konuşma biter"), color: "6B7385", size: 18 })];
				break;
			default:
				cocuklar = [new TextRun({ text: s.metin, color: "6B7385", size: 18 })];
		}
		sonuc.push(new Paragraph(Object.assign(ortak, { children: cocuklar })));
	}
	sonuc.push(new Paragraph({ children: [], spacing: { after: 120 } }));
	return sonuc;
}

// Senaryo öğeleri: A4'te yazı alanı 9026 twip; girintiler sinema senaryosu düzenine yakın.
const SENARYO_FONT = "Courier New";
function senaryoBicimi(sn) {
	const once = 240;
	switch (sn) {
		case "sahne": return { spacing: { before: 360, after: 120 }, keepNext: true };
		case "cutscene": return { spacing: { before: 360, after: 120 }, keepNext: true, border: { bottom: { style: BorderStyle.SINGLE, size: 8, color: "1C2333", space: 4 } } };
		case "karakter": return { indent: { left: 3400 }, spacing: { before: once, after: 0 }, keepNext: true };
		case "parantez": return { indent: { left: 2600, right: 2200 }, spacing: { before: 0, after: 0 }, keepNext: true };
		case "diyalog": return { indent: { left: 1800, right: 1600 }, spacing: { before: 0, after: 0 } };
		case "gecis": return { alignment: AlignmentType.RIGHT, spacing: { before: once, after: once } };
		default: return { spacing: { before: once, after: 0 } };
	}
}

async function docxYap(bloklar, ayarlar = {}) {
	const font = ayarlar.font || "Times New Roman";
	const boyut = ayarlar.boyut || 12;
	const cocuklar = [];
	for (const b of bloklar) {
		if (b.tur === "diyalog") { cocuklar.push(...diyalogParagraflari(b, ayarlar)); continue; }
		const runs = (b.parcalar || []).map((p) => kosu(p));
		const ozellik = { children: runs, alignment: HIZA[b.hiza] };
		if (BASLIK[b.tur]) ozellik.heading = BASLIK[b.tur];
		if (b.tur === "ul") ozellik.bullet = { level: Math.min(b.seviye || 0, 8) };
		if (b.tur === "ol") ozellik.numbering = { reference: "numarali", level: Math.min(b.seviye || 0, 8) };
		if (b.tur === "alinti") Object.assign(ozellik, { indent: { left: 567 }, border: { left: { style: BorderStyle.SINGLE, size: 12, color: "B8BED0", space: 8 } } });
		if (b.tur === "senaryo") Object.assign(ozellik, senaryoBicimi(b.sn), { children: (b.parcalar || []).map((p) => kosu(p, { font: SENARYO_FONT, size: 24, bold: b.sn === "sahne" || b.sn === "cutscene" || !!p.kalin || undefined })) });
		if (b.tur === "ayrac") Object.assign(ozellik, { children: [new TextRun({ text: "* * *" })], alignment: AlignmentType.CENTER });
		cocuklar.push(new Paragraph(ozellik));
	}
	const doc = new Document({
		creator: require("../ortak/kimlik.js").ad,
		styles: {
			default: { document: { run: { font, size: boyut * 2 }, paragraph: { spacing: { after: 120, line: 300 } } } },
			paragraphStyles: [
				{ id: "Heading1", name: "Heading 1", basedOn: "Normal", next: "Normal", quickFormat: true, run: { font, size: Math.round(boyut * 2 * 1.8), bold: true }, paragraph: { spacing: { before: 360, after: 160 }, outlineLevel: 0 } },
				{ id: "Heading2", name: "Heading 2", basedOn: "Normal", next: "Normal", quickFormat: true, run: { font, size: Math.round(boyut * 2 * 1.4), bold: true }, paragraph: { spacing: { before: 280, after: 120 }, outlineLevel: 1 } },
				{ id: "Heading3", name: "Heading 3", basedOn: "Normal", next: "Normal", quickFormat: true, run: { font, size: Math.round(boyut * 2 * 1.15), bold: true, italics: true }, paragraph: { spacing: { before: 200, after: 80 }, outlineLevel: 2 } },
			],
		},
		numbering: {
			config: [{
				reference: "numarali",
				levels: [0, 1, 2, 3, 4, 5, 6, 7, 8].map((l) => ({ level: l, format: LevelFormat.DECIMAL, text: `%${l + 1}.`, alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 720 + l * 360, hanging: 360 } } } })),
			}],
		},
		sections: [{
			properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: 1440, right: 1440, bottom: 1440, left: 1440 } } },
			children: cocuklar,
		}],
	});
	return Packer.toBuffer(doc);
}

/**
 * Seslendirme senaryosu: her karakter ayrı bir bölüm, her replik numaralı, kimliği ve ses dosyasının adıyla.
 * gruplar: [{ karakter, satirlar: [{ sira, kimlik, metin, ifade, diyalog, dugum, dosya }] }]
 */
async function seslendirmeDocx(baslik, gruplar, yazilar = {}) {
	const y = (k, v) => yazilar[k] || v;
	const cocuklar = [new Paragraph({ heading: HeadingLevel.TITLE, children: [new TextRun({ text: baslik, bold: true, size: 40 })] })];
	for (const g of gruplar) {
		cocuklar.push(new Paragraph({ heading: HeadingLevel.HEADING_1, pageBreakBefore: cocuklar.length > 1, children: [new TextRun({ text: g.karakter + " (" + g.satirlar.length + ")", bold: true, size: 32 })] }));
		for (const s of g.satirlar) {
			cocuklar.push(new Paragraph({
				spacing: { before: 200, after: 40 }, keepNext: true,
				children: [new TextRun({ text: s.sira + ".  ", bold: true }), new TextRun({ text: s.metin, size: 26 })],
			}));
			const bilgi = [s.ifade ? y("ifade", "İfade") + ": " + s.ifade : "", s.diyalog + " › " + s.dugum, s.kimlik ? y("kimlik", "Kimlik") + ": " + s.kimlik : "", y("dosya", "Ses dosyası") + ": " + s.dosya].filter(Boolean).join("   ·   ");
			cocuklar.push(new Paragraph({ indent: { left: 400 }, spacing: { after: 120 }, children: [new TextRun({ text: bilgi, color: "6B7385", size: 18 })] }));
		}
	}
	const doc = new Document({
		creator: require("../ortak/kimlik.js").ad,
		styles: { default: { document: { run: { font: "Arial", size: 22 } } } },
		sections: [{ properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: 1200, right: 1200, bottom: 1200, left: 1200 } } }, children: cocuklar }],
	});
	return Packer.toBuffer(doc);
}

module.exports = { docxYap, seslendirmeDocx };
