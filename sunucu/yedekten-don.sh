#!/bin/sh
# Yedekten geri dönüş:  sh sunucu/yedekten-don.sh 20261211-0300
# (yedekler/ klasöründeki veritabani-<zaman>.dump ve dokumanlar-<zaman>.tar.gz kullanılır)
# DİKKAT: Sunucudaki mevcut veriler bu yedekteki hâliyle DEĞİŞTİRİLİR.
set -e
cd "$(dirname "$0")/.."
Z="$1"
if [ -z "$Z" ]; then echo "Kullanım: sh sunucu/yedekten-don.sh <zaman>   Mevcut yedekler:"; ls yedekler | sed -n 's/^veritabani-\(.*\)\.dump$/  \1/p'; exit 1; fi
[ -f "yedekler/veritabani-$Z.dump" ] || { echo "yedekler/veritabani-$Z.dump bulunamadı"; exit 1; }
printf "Tüm veriler %s yedeğine döndürülecek. Devam için EVET yazın: " "$Z"; read c; [ "$c" = "EVET" ] || exit 1
docker compose stop app
docker compose exec -T yedek pg_restore -h db -U kalibre -d kalibre --clean --if-exists --no-owner "/yedekler/veritabani-$Z.dump"
if [ -f "yedekler/dokumanlar-$Z.tar.gz" ]; then
  docker compose run --rm --no-deps -v "$(pwd)/yedekler:/yedekler:ro" --entrypoint sh app -c "rm -rf /veri/depo && tar -xzf /yedekler/dokumanlar-$Z.tar.gz -C /veri"
fi
docker compose start app
echo "Geri dönüş tamam. Birkaç saniye sonra Kalibre açılır."
