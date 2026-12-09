#!/bin/bash
# Kalibre — Mac kurulumu (bir kez). Terminal'de:  bash ~/Downloads/<klasör>/mac/KURULUM.command
# Sonunda Kalibre.app oluşturulur; sonraki kullanımlarda Terminal gerekmez.
source "$(dirname "${BASH_SOURCE[0]}")/ortak.sh"

mavi "1/6 Node.js"; node_hazirla
mavi "2/6 PostgreSQL"; pg_hazirla
mavi "3/6 Veritabanı"; db_baslat
mavi "4/6 Uygulama paketleri (birkaç dakika)"
cd "$PROJE"
npm install --no-fund --no-audit || hata "Paketler kurulamadı."
npx prisma generate >/dev/null || hata "Prisma istemcisi üretilemedi."
yesil "Paketler kuruldu"
mavi "5/6 Tablolar, demo veri ve lisans"
npx prisma migrate deploy || hata "Tablolar oluşturulamadı."
npm run -s seed -- --demo || hata "Demo veri yüklenemedi."
[ -f keys/lisans_private.pem ] || npm run -s lisans:anahtar
LIC="$(ls lisanslar/*.lic 2>/dev/null | head -1 || true)"
if [ -z "$LIC" ]; then
  npm run -s lisans:uret -- --musteri "Demo İnşaat" --kullanici 10 --oturum 5 --gun 365
  LIC="$(ls lisanslar/*.lic | head -1)"
fi
yesil "Lisans dosyası: $PROJE/$LIC"
mavi "6/6 Kalibre uygulaması hazırlanıyor (1-3 dakika)"
# Eski sürüm arka planda çalışıyorsa durdur (derleme onun dosyalarını değiştirecek)
if [ -f "$HOME/InsaatERP/uygulama.pid" ]; then
  ESKI="$(cat "$HOME/InsaatERP/uygulama.pid")"; pkill -P "$ESKI" 2>/dev/null || true; kill "$ESKI" 2>/dev/null || true
  rm -f "$HOME/InsaatERP/uygulama.pid"
fi
npm run build || hata "Uygulama derlenemedi."
uygulama_olustur
open "$PROJE/lisanslar" || true
cat <<BILGI

  ✅ KURULUM TAMAM. Bundan sonra Terminal'e gerek yok.

  Kalibre'yi açmak için:  Masaüstündeki veya Launchpad'deki  Kalibre  simgesine çift tıklayın.
                          (Dock'a sürükleyip sabitleyebilirsiniz.)
  Kapatmak için:          Launchpad → "Kalibre Kapat"  (ya da Mac'i kapatmanız yeterli)

  Giriş:                  admin@firma.local  /  Admin12345
  İlk iş:                 Yönetim → Lisans → şu dosyayı yükleyin:
                          $PROJE/$LIC

  ⚠ keys/lisans_private.pem dosyasını yedekleyin (müşteri lisanslarını bu imzalar).
  ⚠ Bu klasörü ($PROJE) silmeyin veya taşımayın; taşırsanız kurulumu yeniden çalıştırın.

BILGI
open "$KALIBRE_APP"
sleep 2
