#!/bin/sh
# Yedek konteyneri: her gece 03:00'te veritabanı (pg_dump) ve doküman klasörünü /yedekler'e alır; YEDEK_GUN günden eskileri siler.
set -e
yedek_al() {
  T=$(date +%Y%m%d-%H%M)
  pg_dump -h db -U kalibre -d kalibre -Fc -f "/yedekler/veritabani-$T.dump"
  tar -czf "/yedekler/dokumanlar-$T.tar.gz" -C /veri depo
  find /yedekler -name 'veritabani-*.dump' -mtime +"${YEDEK_GUN:-14}" -delete
  find /yedekler -name 'dokumanlar-*.tar.gz' -mtime +"${YEDEK_GUN:-14}" -delete
  echo "$(date) yedek alındı: $T"
}
if [ "$1" = "simdi" ]; then yedek_al; exit 0; fi
while true; do
  simdi=$(date +%s); hedef=$(date -d "$(date +%Y-%m-%d) 03:00" +%s 2>/dev/null || echo 0)
  [ "$hedef" -le "$simdi" ] && hedef=$((hedef + 86400))
  [ "$hedef" -le 86400 ] && hedef=$((simdi + 86400))
  sleep $((hedef - simdi))
  yedek_al || echo "$(date) YEDEK HATASI"
done
