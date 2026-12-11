#!/bin/sh
# Konteyner açılışı: veritabanını bekle → şema güncellemelerini uygula → ilk kurulum verileri (idempotent) → uygulamayı başlat
set -e
cd /app
i=0
while [ $i -lt 60 ]; do
  i=$((i + 1))
  node -e "const{PrismaClient}=require('@prisma/client');new PrismaClient().\$queryRaw\`SELECT 1\`.then(()=>process.exit(0)).catch(()=>process.exit(1))" && break
  echo "Veritabanı bekleniyor ($i)..."; sleep 2
done
npx prisma migrate deploy
npx tsx prisma/seed.ts
mkdir -p "$DOSYA_DIZINI"
exec npx next start -p "${PORT:-3000}" -H 0.0.0.0
