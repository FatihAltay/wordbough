// Otomatik güncelleme: GitHub Releases'teki yeni sürümleri denetler, arka planda indirir,
// kullanıcı "Güncelle" deyince (ya da uygulama kapanırken) kurar.
// Uygulamanın internete çıktığı tek yer burasıdır (PRIVACY.md). Ayarlardan kapatılabilir.

const { app, ipcMain } = require("electron");
const { t } = require("../ortak/dil.js");

const ALTI_SAAT = 6 * 60 * 60 * 1000;

/** Uygulama yönetici izni isteyen bir klasöre mi kurulu. */
function yoneticiIster(exe, ortam = process.env) {
	return [ortam.ProgramFiles, ortam["ProgramFiles(x86)"], ortam.ProgramW6432].filter(Boolean)
		.some((k) => exe.toLowerCase().startsWith(k.toLowerCase() + "\\"));
}

function kur({ pencere, ayarOku, ayarKaydet, kapatmayaIzinVer }) {
	let autoUpdater = null;
	try { ({ autoUpdater } = require("electron-updater")); } catch (_) { /* paket yoksa güncelleme yok */ }

	const testAdresi = process.env.WORDBOUGH_GUNCELLEME_URL; // otomatik testler için yerel sunucu
	const calisabilir = !!autoUpdater && (app.isPackaged || !!testAdresi);
	let durum = { durum: calisabilir ? "bos" : "gelistirme" };

	const gonder = (d) => {
		durum = d;
		const p = pencere();
		if (p && !p.isDestroyed()) p.webContents.send("guncelleme", bilgi());
	};
	const bilgi = () => Object.assign({ surum: app.getVersion(), otomatik: ayarOku().guncellemeOtomatik !== false }, durum);

	if (autoUpdater) {
		autoUpdater.logger = null;
		autoUpdater.autoDownload = true;
		// Bütün kullanıcılar için kurulduysa (Program Files) kurulum yönetici izni sorar; uygulamayı kapatınca
		// durduk yere izin penceresi çıkmasın, yalnız "Güncelle" denince kurulsun.
		autoUpdater.autoInstallOnAppQuit = !yoneticiIster(process.execPath);
		autoUpdater.allowPrerelease = /-/.test(app.getVersion()); // ön sürümdeyken ön sürümleri de al
		if (testAdresi) {
			autoUpdater.forceDevUpdateConfig = true;
			autoUpdater.autoInstallOnAppQuit = false; // test asla kurulum yapmasın
			autoUpdater.setFeedURL({ provider: "generic", url: testAdresi });
		}
		autoUpdater.on("checking-for-update", () => gonder({ durum: "denetleniyor" }));
		autoUpdater.on("update-available", (i) => gonder({ durum: "indiriliyor", yeni: i.version, yuzde: 0 }));
		autoUpdater.on("update-not-available", () => gonder({ durum: "guncel", zaman: Date.now() }));
		autoUpdater.on("download-progress", (p) => gonder(Object.assign({}, durum, { durum: "indiriliyor", yuzde: Math.round(p.percent || 0) })));
		autoUpdater.on("update-downloaded", (i) => gonder({ durum: "hazir", yeni: i.version }));
		autoUpdater.on("error", (e) => gonder({ durum: "hata", hata: String((e && e.message) || e).split("\n")[0] }));
	}

	const denetle = () => {
		if (!calisabilir) { gonder({ durum: "gelistirme" }); return; }
		if (durum.durum === "indiriliyor" || durum.durum === "hazir") return;
		autoUpdater.checkForUpdates().catch(() => { /* error olayı bildirir */ });
	};

	ipcMain.handle("guncelleme-durumu", () => ({ ok: true, deger: bilgi() }));
	ipcMain.handle("guncelleme-denetle", () => { denetle(); return { ok: true, deger: true }; });
	ipcMain.handle("guncelleme-otomatik", (_e, acik) => {
		ayarKaydet({ guncellemeOtomatik: !!acik });
		if (acik) denetle();
		return { ok: true, deger: bilgi() };
	});
	ipcMain.handle("guncelleme-kur", () => {
		if (durum.durum !== "hazir") return { ok: false, hata: t("Güncelleme hazır değil.") };
		kapatmayaIzinVer();
		if (testAdresi) return { ok: true, deger: "test" }; // test asla kurulum yapmasın
		// Sihirbaz açılmadan kurar, sonra uygulamayı yeniden açar
		setImmediate(() => autoUpdater.quitAndInstall(true, true));
		return { ok: true, deger: true };
	});

	// Açılıştan biraz sonra ve 6 saatte bir
	if (calisabilir) {
		setTimeout(() => { if (ayarOku().guncellemeOtomatik !== false) denetle(); }, testAdresi ? 1500 : 5000);
		setInterval(() => { if (ayarOku().guncellemeOtomatik !== false) denetle(); }, ALTI_SAAT);
	}
	return { denetle };
}

module.exports = { kur, yoneticiIster };
