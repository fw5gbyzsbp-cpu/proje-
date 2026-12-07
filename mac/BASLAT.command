#!/bin/bash
# İnşaat ERP — uygulamayı başlatır (kurulumdan sonra). Terminal'de:  bash mac/BASLAT.command
source "$(dirname "${BASH_SOURCE[0]}")/ortak.sh"
node_hazirla; pg_hazirla; db_baslat
cd "$PROJE"
npx prisma migrate deploy >/dev/null || hata "Veritabanı güncellenemedi."
port_bos_mu 3000 || hata "3000 portu kullanımda. Açık kalan başka bir Terminal penceresini kapatın."
echo "http://localhost:3000 açılıyor… (durdurmak için Ctrl + C)"
(sleep 8 && open "http://localhost:3000") &
trap db_durdur EXIT
npm run dev
