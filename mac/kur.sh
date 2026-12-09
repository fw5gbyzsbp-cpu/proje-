#!/bin/bash
# Kalibre.app ilk açılışta / güncellemede bunu arka planda çalıştırır (Terminal açılmaz).
#   kur.sh <sürüm>
export KALIBRE_UYGULAMA=1
source "$(dirname "${BASH_SOURCE[0]}")/ortak.sh"
SURUM_YENI="${1:-bilinmiyor}"
mkdir -p "$HOME/InsaatERP"
echo $$ > "$HOME/InsaatERP/kurulum.pid"
trap 'rm -f "$HOME/InsaatERP/kurulum.pid"' EXIT
bildir() { /usr/bin/osascript -e "display notification \"$1\" with title \"Kalibre hazırlanıyor\"" >/dev/null 2>&1 || true; }
tekrar() { local i; for i in 1 2 3 4; do "$@" && return 0; echo "Deneme $i başarısız, 15 sn sonra tekrar…"; sleep 15; done; return 1; }

echo "=== $(date '+%Y-%m-%d %H:%M:%S') kurulum $SURUM_YENI ($PROJE) ==="
bildir "1/5 Gerekli araçlar indiriliyor…"
node_hazirla; pg_hazirla; db_baslat
cd "$PROJE"
bildir "2/5 Program paketleri kuruluyor (birkaç dakika)…"
tekrar npm install --no-fund --no-audit || hata "Paketler indirilemedi. İnternet bağlantınızı kontrol edip Kalibre'yi tekrar açın."
tekrar npx prisma generate || hata "Prisma bileşeni indirilemedi. İnternet bağlantınızı kontrol edip Kalibre'yi tekrar açın."
bildir "3/5 Veritabanı hazırlanıyor…"
npx prisma migrate deploy || hata "Veritabanı tabloları oluşturulamadı."
npm run -s seed -- --demo || hata "Başlangıç verileri yüklenemedi."
[ -f keys/lisans_private.pem ] || npm run -s lisans:anahtar
# Açık anahtarı her zaman özel anahtardan yeniden üret (ikisi hiçbir koşulda ayrışmasın)
node -e "const c=require('crypto'),f=require('fs');f.writeFileSync('keys/lisans_public.pem',c.createPublicKey(c.createPrivateKey(f.readFileSync('keys/lisans_private.pem'))).export({type:'spki',format:'pem'}))" || hata "Lisans anahtarı okunamadı."
LIC="$(ls lisanslar/*.lic 2>/dev/null | head -1 || true)"
if [ -z "$LIC" ]; then
  npm run -s lisans:uret -- --musteri "Demo İnşaat" --kullanici 10 --oturum 5 --gun 365
  LIC="$(ls lisanslar/*.lic | head -1)"
fi
npx tsx scripts/lisans-kur.ts "$LIC" || hata "Lisans etkinleştirilemedi."
bildir "4/5 Program derleniyor (1-3 dakika)…"
if [ -f "$HOME/InsaatERP/uygulama.pid" ]; then
  ESKI="$(cat "$HOME/InsaatERP/uygulama.pid")"; pkill -P "$ESKI" 2>/dev/null || true; kill "$ESKI" 2>/dev/null || true
  rm -f "$HOME/InsaatERP/uygulama.pid"
fi
npm run build || hata "Program derlenemedi."
# Launchpad'e "Kalibre Kapat" (bu Mac'te oluşturulur, uyarı çıkmaz)
mkdir -p "$HOME/Applications"
uygulama_paketi_yaz "$HOME/Applications/Kalibre Kapat.app" "Kalibre Kapat" kapat
printf '%s\n' "$SURUM_YENI" > "$PROJE/SURUM"
bildir "5/5 Kalibre hazır, açılıyor."
exec /bin/bash "$PROJE/mac/uygulama.sh" ac
