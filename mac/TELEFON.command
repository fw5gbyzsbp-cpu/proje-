#!/bin/bash
# Kalibre — TELEFONDA (iPhone / Android) DENEME. Terminal'de:  bash mac/TELEFON.command
# Uygulamayı üretim modunda başlatır ve Cloudflare'in ücretsiz hızlı tüneliyle geçici bir
# https:// adresi açar. Bu pencere açık kaldığı sürece çalışır; Mac uyku moduna geçmez.
source "$(dirname "${BASH_SOURCE[0]}")/ortak.sh"

mavi "1/5 Araçlar"; node_hazirla; pg_hazirla; cloudflared_hazirla
mavi "2/5 Veritabanı"; db_baslat
mavi "3/5 Uygulama derleniyor (ilk seferde 1-3 dakika)"
cd "$PROJE"
[ -d node_modules ] || hata "Önce mac/KURULUM.command çalıştırın."
npx prisma migrate deploy >/dev/null || hata "Veritabanı güncellenemedi."
[ -f .next/BUILD_ID ] || npm run build || hata "Derleme başarısız."
# Telefon için üretim derlemesi kendi portunda çalışır (geliştirme sunucusu açık olsa da olur)
UPORT=""; for p in 3100 3101 3102 3103 3104 3105; do port_bos_mu "$p" && { UPORT=$p; break; }; done
[ -n "$UPORT" ] || hata "3100–3105 portlarının hepsi dolu. Bilgisayarı yeniden başlatıp tekrar deneyin."

mavi "4/5 Uygulama başlatılıyor"
LOGDIR="$(mktemp -d)"
PORT=$UPORT npm start >"$LOGDIR/uygulama.log" 2>&1 &
SUNUCU=$!
TUNEL=""
temizle() { kill "$TUNEL" "$SUNUCU" 2>/dev/null || true; pkill -P "$SUNUCU" 2>/dev/null || true; db_durdur; }
trap temizle EXIT
for _ in $(seq 1 60); do curl -fs -o /dev/null "http://localhost:$UPORT/giris" && break; sleep 1; done
curl -fs -o /dev/null "http://localhost:$UPORT/giris" || hata "Uygulama başlamadı. Ayrıntı: $LOGDIR/uygulama.log"
caffeinate -dims -w $$ &   # bu pencere açıkken Mac uyumasın

mavi "5/5 Güvenli (https) adres alınıyor"
"$CF" tunnel --no-autoupdate --url "http://localhost:$UPORT" >"$LOGDIR/tunel.log" 2>&1 &
TUNEL=$!
ADRES=""
for _ in $(seq 1 60); do
  ADRES="$(grep -oE 'https://[a-z0-9-]+\.trycloudflare\.com' "$LOGDIR/tunel.log" | head -1 || true)"
  [ -n "$ADRES" ] && break; sleep 1
done
[ -n "$ADRES" ] || hata "Tünel adresi alınamadı. İnternet bağlantınızı kontrol edin. Ayrıntı: $LOGDIR/tunel.log"

printf "\n\033[1;32m============================================================\n"
printf "  TELEFONDA BU ADRESİ AÇIN:\n\n  \033[1;33m%s\033[1;32m\n\n" "$ADRES"
printf "  iPhone: Safari ile açın → Paylaş → Ana Ekrana Ekle\n"
printf "  Android: Chrome ile açın → menü → Uygulamayı yükle\n"
printf "============================================================\033[0m\n\n"
echo "Telefon kamerasıyla okutabileceğiniz karekod:"
npx --yes qrcode-terminal@0.12.0 "$ADRES" 2>/dev/null || true
echo "$ADRES" > "$PROJE/TELEFON-ADRESI.txt"
open "$ADRES" || true
printf "\n\033[1;31mUYARI: Bu adresi bilen herkes giriş sayfasını görebilir. admin şifresini değiştirin.\033[0m\n"
echo "Adres her başlatmada değişir. Durdurmak için bu pencerede Ctrl + C."
wait "$TUNEL"
