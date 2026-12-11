#!/bin/sh
# Yeni sürüme geçiş:  sh sunucu/guncelle.sh
# Önce yedek alır, sonra kodu günceller, imajı yeniden derler ve uygulamayı yeniden başlatır (veritabanı şeması açılışta güncellenir).
set -e
cd "$(dirname "$0")/.."
docker compose exec -T yedek sh /yedekle.sh simdi
git pull --ff-only
docker compose build app
docker compose up -d
echo "Güncelleme tamam. Durum: docker compose ps"
