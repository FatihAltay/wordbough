// Oyun projesine özgü tek bilgi: bir dosyanın proje içindeki "res://" yolu (Godot projesinin kökünde project.godot durur).
const fs = require("node:fs");
const path = require("node:path");

/** Dosyanın proje içi yolu; üst klasörlerin hiçbiri bir proje değilse null. */
function projeYolu(dosya) {
	for (let k = path.dirname(dosya); ; k = path.dirname(k)) {
		if (fs.existsSync(path.join(k, "project.godot"))) return "res://" + path.relative(k, dosya).split(path.sep).join("/");
		if (path.dirname(k) === k) return null;
	}
}
module.exports = { projeYolu };
