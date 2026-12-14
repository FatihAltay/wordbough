# .dialogue biçiminin kendi derleyicisiyle (Dialogue Manager eklentisi) dosyaları derler, hataları yazar.
# test/dialogue_derleyici.sh tarafından geçici bir projede çalıştırılır.
extends SceneTree

func _init() -> void:
	var hata_var := false
	for yol in OS.get_cmdline_user_args():
		var metin := FileAccess.get_file_as_string(yol)
		var sonuc = DMCompiler.compile_string(metin, "res://" + yol.get_file())
		if sonuc.errors.is_empty():
			print("TAMAM  ", yol.get_file(), "  (", sonuc.cues.size(), " başlık, ", sonuc.lines.size(), " satır)")
		else:
			hata_var = true
			for h in sonuc.errors:
				print("HATA   ", yol.get_file(), " satır ", h.line_number, ": ", DMConstants.get_error_message(h.error))
	quit(1 if hata_var else 0)
