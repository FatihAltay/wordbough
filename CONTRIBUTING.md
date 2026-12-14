# Katkı rehberi / Contributing

Katkılar memnuniyetle karşılanır. / Contributions are welcome.

1. Bir issue açıp ne değiştirmek istediğini kısaca anlat.
2. Değişikliği küçük tut; ilgili testi (`test/`) ekle ya da güncelle.
3. `npm test` ve gerekiyorsa `node test/arayuz_testi.js` çalıştır.
4. Pull request açıklamasında neyi, nasıl denediğini yaz.

Kurallar:

- Kullanıcının belgesi asla kaybolmaz: kayıtlar yarım yazılmaz, yedekler silinmez.
- Açılıp değiştirilmeden kaydedilen diyalog dosyaları bayt bayt aynı kalır.
- Kullanıcı verisi bilgisayardan çıkmaz; güncelleme denetimi dışında yeni bir ağ bağlantısı eklenmez (eklenirse [PRIVACY.md](PRIVACY.md) tablosuna yazılır).
- Arayüzdeki her yeni yazının `ortak/diller/` sözlüklerinde karşılığı olur (`npm test` denetler).
- Arayüz yazıları kısa tutulur; açıklamalar ipucuna (title) yazılır.

**Lisans:** Proje GPL-3.0 ile yayımlanır. Katkı göndererek, katkının bu lisansla ve proje sahibinin
ileride seçebileceği daha serbest bir açık kaynak lisansıyla (ör. MIT) da yayımlanabileceğini kabul etmiş olursun.

*English: open an issue first, keep changes small, add or update tests, run `npm test`. Never lose user
data, keep untouched dialogue files byte-identical, no network access beyond the update check, and add every new interface string
to `ortak/diller/`. By contributing you agree that your contribution may be distributed under GPL-3.0 and
under a more permissive open-source license (such as MIT) that the project owner may choose later.*
