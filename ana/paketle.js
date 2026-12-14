// Windows kurulum programını derler. Ad, kimlik ve dosya ilişkilendirmesi ortak/kimlik.js'ten gelir.
// Kullanım: npm run paketle  →  dist/<Ad>-Setup-<sürüm>.exe + latest.yml (otomatik güncelleme bilgisi)
// Yeni sürüm yayımlarken Releases'e üçünü birden yükle: .exe, .exe.blockmap, latest.yml
const builder = require("electron-builder");
const K = require("../ortak/kimlik.js");

builder.build({
	targets: builder.Platform.WINDOWS.createTarget("nsis"),
	publish: "never",
	config: {
		appId: K.uygulamaKimligi,
		productName: K.ad,
		executableName: K.kimlik,
		icon: "ana/simge.png",
		files: ["ana/**", "arayuz/**", "ortak/**", "package.json"],
		fileAssociations: [{ ext: K.belgeUzantisi.slice(1), name: K.belgeTuru, description: K.belgeTuru, role: "Editor", icon: "ana/simge.png" }],
		win: { target: "nsis" },
		artifactName: "${productName}-Setup-${version}.${ext}",
		publish: [{ provider: "github", owner: K.depo.sahip, repo: K.depo.ad, releaseType: "prerelease" }],
		nsis: { oneClick: false, allowToChangeInstallationDirectory: true, createDesktopShortcut: true, shortcutName: K.ad },
	},
}).then((d) => console.log("Hazır:", d.filter((x) => x.endsWith(".exe")).join(", ")))
	.catch((e) => { console.error(e); process.exitCode = 1; });
