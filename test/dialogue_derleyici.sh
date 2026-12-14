#!/bin/sh
# .dialogue biçimi için dış doğrulama: dosyaları biçimin kendi derleyicisiyle (Dialogue Manager
# eklentisi) derler. Gerekenler: eklentiyi çalıştıran motorun yürütülebilir dosyası ve eklentinin
# bulunduğu bir proje.
# Kullanım: sh test/dialogue_derleyici.sh dosya1.dialogue dosya2.dialogue ...
# GODOT=motorun yolu, EKLENTI_PROJESI=eklentinin (addons/dialogue_manager) bulunduğu proje klasörü
set -e
BURASI="$(cd "$(dirname "$0")" && pwd)"
: "${EKLENTI_PROJESI:?EKLENTI_PROJESI ayarlanmalı: addons/dialogue_manager klasörünü içeren proje}"
GODOT="${GODOT:-godot}"
GECICI="$(mktemp -d)"
mkdir -p "$GECICI/addons"
cp -r "$EKLENTI_PROJESI/addons/dialogue_manager" "$GECICI/addons/"
cp "$BURASI/dis-derleyici/dialogue_derle.gd" "$GECICI/"
printf 'config_version=5\n[application]\nconfig/name="dogrulama"\n[editor_plugins]\nenabled=PackedStringArray("res://addons/dialogue_manager/plugin.cfg")\n' > "$GECICI/project.godot"
"$GODOT" --headless --path "$GECICI" --import >/dev/null 2>&1 || true
"$GODOT" --headless --path "$GECICI" --script res://dialogue_derle.gd -- "$@"
DURUM=$?
rm -rf "$GECICI"
exit $DURUM
