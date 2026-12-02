#!/bin/bash
# İnşaat ERP — Mac kurulumu (bir kez çalıştırın). Finder'da çift tıklayın.
# Gerekli programları (Homebrew, Node.js 22, PostgreSQL 16) kurar, veritabanını
# hazırlar, demo veriyi ve lisansı oluşturur, uygulamayı açar.
set -e
cd "$(dirname "$0")/.."
PROJE="$(pwd)"
mavi() { printf "\n\033[1;34m▶ %s\033[0m\n" "$1"; }
yesil() { printf "\033[1;32m✔ %s\033[0m\n" "$1"; }

mavi "1/7 Homebrew kontrol ediliyor"
if ! command -v brew >/dev/null 2>&1; then
  for b in /opt/homebrew/bin/brew /usr/local/bin/brew; do [ -x "$b" ] && eval "$($b shellenv)"; done
fi
if ! command -v brew >/dev/null 2>&1; then
  echo "Homebrew kuruluyor (Mac şifreniz istenebilir)…"
  /bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)"
  for b in /opt/homebrew/bin/brew /usr/local/bin/brew; do [ -x "$b" ] && eval "$($b shellenv)"; done
fi
yesil "Homebrew hazır"

mavi "2/7 Node.js 22 ve PostgreSQL 16 kuruluyor"
brew list node@22 >/dev/null 2>&1 || brew install node@22
brew list postgresql@16 >/dev/null 2>&1 || brew install postgresql@16
export PATH="$(brew --prefix node@22)/bin:$(brew --prefix postgresql@16)/bin:$PATH"
yesil "Node $(node -v), $(psql --version)"

mavi "3/7 Veritabanı başlatılıyor"
brew services start postgresql@16 >/dev/null 2>&1 || true
for i in $(seq 1 30); do pg_isready -q && break; sleep 1; done
psql -d postgres -tAc "SELECT 1 FROM pg_roles WHERE rolname='erp'" | grep -q 1 || psql -d postgres -c "CREATE USER erp WITH PASSWORD 'erp' CREATEDB;"
psql -d postgres -tAc "SELECT 1 FROM pg_database WHERE datname='insaat_erp'" | grep -q 1 || createdb -O erp insaat_erp
yesil "Veritabanı hazır"

mavi "4/7 Uygulama paketleri kuruluyor (birkaç dakika sürebilir)"
[ -f .env ] || cp .env.example .env
npm install --no-fund --no-audit
npx prisma generate
yesil "Paketler kuruldu"

mavi "5/7 Tablolar ve demo veri"
npx prisma migrate deploy
npm run seed -- --demo
yesil "Demo veri yüklendi"

mavi "6/7 Lisans"
if [ ! -f keys/lisans_private.pem ]; then
  npm run lisans:anahtar
fi
LIC=$(ls lisanslar/*.lic 2>/dev/null | head -1 || true)
if [ -z "$LIC" ]; then
  npm run lisans:uret -- --musteri "Demo İnşaat" --kullanici 10 --oturum 5 --gun 365
  LIC=$(ls lisanslar/*.lic | head -1)
fi
yesil "Lisans dosyası: $PROJE/$LIC"

mavi "7/7 Uygulama başlatılıyor"
cat <<BILGI

  Tarayıcıda açılacak:  http://localhost:3000
  Giriş:                admin@firma.local  /  Admin12345
  İlk iş:               Yönetim → Lisans → şu dosyayı yükleyin:
                        $PROJE/$LIC

  ⚠ keys/lisans_private.pem dosyasını yedekleyin (müşteri lisanslarını bu imzalar).
  Durdurmak için bu pencerede Ctrl + C. Sonraki seferlerde BASLAT.command yeterli.

BILGI
open "$PROJE/lisanslar" || true
(sleep 8 && open "http://localhost:3000") &
npm run dev
