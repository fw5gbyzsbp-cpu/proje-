#!/bin/bash
# İnşaat ERP — uygulamayı başlatır (kurulumdan sonra). Terminal'de:  bash mac/BASLAT.command
source "$(dirname "${BASH_SOURCE[0]}")/ortak.sh"
node_hazirla; pg_hazirla; db_baslat
cd "$PROJE"
npx prisma migrate deploy >/dev/null || hata "Veritabanı güncellenemedi."
PORT_SONUC="$(uygulama_portu)"; zaten_aciksa_ac "$PORT_SONUC"; UPORT="$PORT_SONUC"
echo "http://localhost:$UPORT açılıyor… (durdurmak için Ctrl + C)"
(sleep 8 && open "http://localhost:$UPORT") &
trap db_durdur EXIT
npm run dev -- -p "$UPORT"
