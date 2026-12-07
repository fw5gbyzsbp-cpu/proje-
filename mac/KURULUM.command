#!/bin/bash
# İnşaat ERP — Mac kurulumu (bir kez). Terminal'de:  bash ~/Downloads/insaat-erp-v6/mac/KURULUM.command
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
mavi "6/6 Uygulama başlatılıyor"
cat <<BILGI

  Tarayıcıda açılacak:  http://localhost:3000 (doluysa sonraki boş port)
  Giriş:                admin@firma.local  /  Admin12345
  İlk iş:               Yönetim → Lisans → şu dosyayı yükleyin:
                        $PROJE/$LIC

  ⚠ keys/lisans_private.pem dosyasını yedekleyin (müşteri lisanslarını bu imzalar).
  Durdurmak için bu pencerede Ctrl + C. Sonraki seferlerde: bash mac/BASLAT.command
  Telefonda denemek için:  bash mac/TELEFON.command

BILGI
PORT_SONUC="$(uygulama_portu)"; zaten_aciksa_ac "$PORT_SONUC"; UPORT="$PORT_SONUC"
[ "$UPORT" = "3000" ] || echo "Not: 3000 portu başka bir programda; uygulama http://localhost:$UPORT adresinde açılacak."
open "$PROJE/lisanslar" || true
(sleep 10 && open "http://localhost:$UPORT") &
trap db_durdur EXIT
npm run dev -- -p "$UPORT"
