/*
 * Uygulamanın kimliği. Adı değiştirmek için yalnız burayı değiştir:
 * pencere başlığı, kurulum programı, yedek klasörlerinin adları ve belgeler buradan alır.
 */
(function (kok, kur) {
	if (typeof module === "object" && module.exports) module.exports = kur();
	else kok.UygulamaKimligi = kur();
})(typeof self !== "undefined" ? self : this, function () {
	return {
		ad: "Wordbough",
		kimlik: "wordbough",                  // iç ad: kayıtlar ve klasör adları için
		uygulamaKimligi: "com.fatihaltay.wordbough",
		belgeUzantisi: ".wordbough",          // belge dosyalarının uzantısı
		belgeTuru: "Wordbough belgesi",
		logo: "logo.svg",                     // ortak/ klasöründe
		depo: { sahip: "FatihAltay", ad: "wordbough" }, // GitHub: güncellemeler buradaki Releases'ten gelir
		eposta: "fatihealtay@gmail.com",      // geri bildirimlerin gittiği adres
	};
});
