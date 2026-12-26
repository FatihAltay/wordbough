/*
 * Sesli okuma: bilgisayarda kurulu (internetsiz) sesler. Her karaktere adından türetilen ayrı bir ses/perde düşer.
 * dil: "tr" | "en" … Oynanabilir hikâye dosyası da bunu kullanır.
 */
(function () {
	"use strict";
	const api = {
		dil: "tr",
		t: (m) => m,
		/** Seçili dilde, internet istemeyen sesler. */
		sesler: () => ("speechSynthesis" in window ? speechSynthesis.getVoices().filter((v) => v.localService !== false && v.lang.toLowerCase().replace("_", "-").split("-")[0] === api.dil) : []),
		/** Sesler geç yüklenebilir: en çok 1,5 sn bekler. */
		async hazirMi() {
			for (let i = 0; i < 15 && !api.sesler().length; i++) await new Promise((r) => setTimeout(r, 100));
			return api.sesler().length > 0;
		},
		yokYazisi: () => api.t("Bu bilgisayarda bu dil için kurulu ses yok. Windows'ta Ayarlar > Saat ve dil > Konuşma'dan ses ekleyebilirsin."),
		oku(metin, kisi, bitince) {
			api.sus();
			const l = api.sesler();
			if (!l.length || !metin) return false;
			let h = 0;
			for (const c of String(kisi || "")) h = (h * 31 + c.charCodeAt(0)) >>> 0;
			const s = new SpeechSynthesisUtterance(metin);
			s.voice = kisi ? l[h % l.length] : l[0];
			s.lang = s.voice.lang;
			s.pitch = kisi ? 0.7 + ((h >>> 4) % 8) * 0.1 : 1;
			if (bitince) s.onend = bitince;
			speechSynthesis.speak(s);
			return true;
		},
		sus() { if ("speechSynthesis" in window) speechSynthesis.cancel(); },
	};
	window.Seslendir = api;
})();
