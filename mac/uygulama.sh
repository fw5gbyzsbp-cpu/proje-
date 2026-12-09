#!/bin/bash
# Kalibre.app ve "Kalibre Kapat.app" bu betiği çalıştırır (Terminal açılmaz).
#   uygulama.sh ac     → veritabanını ve uygulamayı arka planda başlatır, pencereyi açar
#   uygulama.sh kapat  → uygulamayı ve veritabanını durdurur
KAYIT_DIZIN="$HOME/InsaatERP"; mkdir -p "$KAYIT_DIZIN"
KAYIT="$KAYIT_DIZIN/uygulama.log"
exec >>"$KAYIT" 2>&1
echo "=== $(date '+%Y-%m-%d %H:%M:%S') $1 ==="
source "$(dirname "${BASH_SOURCE[0]}")/ortak.sh"
PIDDOSYA="$KAYIT_DIZIN/uygulama.pid"
bildir() { /usr/bin/osascript -e "display notification \"$1\" with title \"Kalibre\"" >/dev/null 2>&1 || true; }

[ -x "$ARACLAR/node/bin/node" ] && [ -d "$PROJE/node_modules" ] || hata "Kurulum tamamlanmamış. Kalibre'yi kapatıp yeniden açın; kurulum kendiliğinden tamamlanır."
export PATH="$ARACLAR/node/bin:$PATH"

sunucu_durdur() {
  if [ -f "$PIDDOSYA" ]; then
    local pid; pid="$(cat "$PIDDOSYA")"
    pkill -P "$pid" 2>/dev/null || true; kill "$pid" 2>/dev/null || true
    rm -f "$PIDDOSYA"
  fi
}

case "${1:-ac}" in
  kapat)
    sunucu_durdur
    PGBIN="$ARACLAR/pg/node_modules/@embedded-postgres/$MIMARI_PG/native/bin"; db_durdur
    bildir "Kalibre kapatıldı."
    exit 0 ;;
esac

# Zaten açıksa yalnızca pencereyi aç
PORT_SONUC="$(uygulama_portu)"
case "$PORT_SONUC" in
  ACIK:*) pencere_ac "http://localhost:${PORT_SONUC#ACIK:}"; exit 0 ;;
  DOLU) hata "3000–3010 arası portların hepsi dolu. Mac'i yeniden başlatıp tekrar deneyin." ;;
esac
UPORT="$PORT_SONUC"

bildir "Kalibre başlatılıyor…"
pg_hazirla; db_baslat
cd "$PROJE"
npx prisma migrate deploy >/dev/null || hata "Veritabanı güncellenemedi."
if [ ! -f .next/BUILD_ID ]; then
  bildir "İlk açılış hazırlanıyor (1-3 dakika)…"
  npm run build || hata "Uygulama derlenemedi."
fi
sunucu_durdur
# Çift çatallama: Kalibre.app simgesi kapansa da sunucu arka planda çalışmaya devam eder
( nohup /bin/sh -c 'echo $$ > "$0"; exec "$1" "$2" start -p "$3"' \
    "$PIDDOSYA" "$ARACLAR/node/bin/node" "$PROJE/node_modules/next/dist/bin/next" "$UPORT" >>"$KAYIT" 2>&1 & )
for _ in $(seq 1 90); do bizim_uygulama_mi "$UPORT" && break; sleep 1; done
bizim_uygulama_mi "$UPORT" || hata "Uygulama başlamadı."
pencere_ac "http://localhost:$UPORT"
