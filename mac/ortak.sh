#!/bin/bash
# Kalibre — Mac ortak fonksiyonlar (KURULUM / BASLAT / TELEFON tarafından kullanılır)
# Homebrew ve Xcode GEREKMEZ. Node.js, PostgreSQL ve cloudflared proje içindeki
# .araclar klasörüne indirilir; Mac'e hiçbir şey kurulmaz, yönetici şifresi istenmez.
set -euo pipefail

PROJE="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
ARACLAR="$PROJE/.araclar"
PG_SURUM="16.16.0-beta.19"
PGDATA="$HOME/InsaatERP/veritabani"   # veriler proje klasörü dışında: güncellemede kaybolmaz
PGPORT=5433

mavi() { printf "\n\033[1;34m▶ %s\033[0m\n" "$1"; }
yesil() { printf "\033[1;32m✔ %s\033[0m\n" "$1"; }
hata() {
  printf "\n\033[1;31mHATA: %s\033[0m\n" "$1"
  if [ -n "${KALIBRE_UYGULAMA:-}" ]; then
    # Kalibre.app'ten çalışırken Terminal yok: hatayı pencereyle göster
    /usr/bin/osascript - "$1" >/dev/null 2>&1 <<'APPLESCRIPT' || true
on run argv
  display alert "Kalibre açılamadı" message (item 1 of argv) & return & return & "Ayrıntı: ~/InsaatERP/uygulama.log" as critical
end run
APPLESCRIPT
  else
    read -r -p "Kapatmak için Enter'a basın " _ || true
  fi
  exit 1
}

case "$(uname -m)" in
  arm64) MIMARI_NODE="darwin-arm64"; MIMARI_PG="darwin-arm64"; MIMARI_CF="darwin-arm64" ;;
  x86_64) MIMARI_NODE="darwin-x64"; MIMARI_PG="darwin-x64"; MIMARI_CF="darwin-amd64" ;;
  *) hata "Desteklenmeyen işlemci: $(uname -m)" ;;
esac
[ "$(uname -s)" = "Darwin" ] || hata "Bu betik yalnızca Mac içindir."

# ---------- Node.js 22 (resmi siteden, SHA-256 kontrollü) ----------
node_hazirla() {
  if [ ! -x "$ARACLAR/node/bin/node" ]; then
    mkdir -p "$ARACLAR"
    local taban="https://nodejs.org/dist/latest-v22.x"
    local ozet dosya beklenen gercek
    ozet="$(curl -fsSL "$taban/SHASUMS256.txt")" || hata "Node.js sürüm listesi indirilemedi. İnternet bağlantınızı kontrol edin."
    dosya="$(printf '%s\n' "$ozet" | awk -v m="$MIMARI_NODE" '$2 ~ ("-" m ".tar.gz$") {print $2; exit}')"
    beklenen="$(printf '%s\n' "$ozet" | awk -v f="$dosya" '$2 == f {print $1}')"
    [ -n "$dosya" ] || hata "Node.js paketi bulunamadı."
    echo "Node.js indiriliyor: $dosya"
    curl -fL --progress-bar -o "$ARACLAR/node.tar.gz" "$taban/$dosya" || hata "Node.js indirilemedi."
    gercek="$(shasum -a 256 "$ARACLAR/node.tar.gz" | awk '{print $1}')"
    [ "$gercek" = "$beklenen" ] || { rm -f "$ARACLAR/node.tar.gz"; hata "Node.js dosyası doğrulanamadı (sağlama toplamı tutmuyor)."; }
    rm -rf "$ARACLAR/node" && mkdir -p "$ARACLAR/node"
    tar -xzf "$ARACLAR/node.tar.gz" -C "$ARACLAR/node" --strip-components 1
    rm -f "$ARACLAR/node.tar.gz"
  fi
  export PATH="$ARACLAR/node/bin:$PATH"
  yesil "Node $(node -v)"
}

# ---------- PostgreSQL 16 (hazır derlenmiş npm paketi) ----------
pg_hazirla() {
  PGBIN="$ARACLAR/pg/node_modules/@embedded-postgres/$MIMARI_PG/native/bin"
  if [ ! -x "$PGBIN/postgres" ]; then
    echo "PostgreSQL indiriliyor (ilk seferde, ~30 MB)…"
    mkdir -p "$ARACLAR/pg"
    npm install --no-save --no-audit --no-fund --prefix "$ARACLAR/pg" "@embedded-postgres/$MIMARI_PG@$PG_SURUM" >/dev/null || hata "PostgreSQL indirilemedi."
  fi
  [ -x "$PGBIN/postgres" ] || hata "PostgreSQL programı bulunamadı ($PGBIN)."
  yesil "PostgreSQL programı hazır"
}

# ---------- Veritabanını oluştur (bir kez) ve başlat ----------
db_baslat() {
  if [ ! -f "$PGDATA/PG_VERSION" ]; then
    echo "Veritabanı oluşturuluyor: $PGDATA"
    mkdir -p "$PGDATA"
    local pw; pw="$(mktemp)"; printf 'erp' > "$pw"
    # locale C: Türkçe sistem dilinden (i/I) etkilenmesin
    "$PGBIN/initdb" -D "$PGDATA" -U erp --pwfile="$pw" -A scram-sha-256 -E UTF8 --locale=C --no-instructions >/dev/null || { rm -f "$pw"; hata "Veritabanı oluşturulamadı."; }
    rm -f "$pw"
    printf "\n# İnşaat ERP\nport = %s\nlisten_addresses = 'localhost'\nunix_socket_directories = ''\n" "$PGPORT" >> "$PGDATA/postgresql.conf"
  fi
  if ! "$PGBIN/pg_ctl" -D "$PGDATA" status >/dev/null 2>&1; then
    # Mac düzgün kapanmadıysa eski kilit dosyası kalır: sahibi çalışan bir postgres değilse sil
    if [ -f "$PGDATA/postmaster.pid" ]; then
      local eski; eski="$(head -1 "$PGDATA/postmaster.pid" | tr -dc 0-9)"
      if [ -z "$eski" ] || ! ps -p "$eski" -o comm= 2>/dev/null | grep -q postgres; then rm -f "$PGDATA/postmaster.pid"; fi
    fi
    "$PGBIN/pg_ctl" -D "$PGDATA" -l "$PGDATA/sunucu.log" -w -t 60 start >/dev/null || hata "Veritabanı başlamadı. Ayrıntı: $PGDATA/sunucu.log"
  fi
  # .env: bu veritabanını kullan (veritabanının kendisini Prisma ilk çalıştırmada oluşturur)
  cd "$PROJE"
  [ -f .env ] || cp .env.example .env
  perl -pi -e "s|^DATABASE_URL=.*|DATABASE_URL=\"postgresql://erp:erp\@localhost:$PGPORT/insaat_erp\"|" .env
  yesil "Veritabanı çalışıyor (port $PGPORT)"
}

db_durdur() { [ -n "${PGBIN:-}" ] && "$PGBIN/pg_ctl" -D "$PGDATA" -m fast stop >/dev/null 2>&1 || true; }

# ---------- Cloudflare hızlı tüneli ----------
cloudflared_hazirla() {
  CF="$ARACLAR/cloudflared"
  if [ ! -x "$CF" ]; then
    echo "Cloudflare tünel aracı indiriliyor…"
    curl -fL --progress-bar -o "$ARACLAR/cf.tgz" "https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-$MIMARI_CF.tgz" || hata "cloudflared indirilemedi."
    tar -xzf "$ARACLAR/cf.tgz" -C "$ARACLAR" && rm -f "$ARACLAR/cf.tgz"
    chmod +x "$CF"
  fi
  yesil "Tünel aracı hazır"
}

port_bos_mu() { ! lsof -nP -iTCP:"$1" -sTCP:LISTEN >/dev/null 2>&1; }

# Bu portta bizim uygulamamız mı çalışıyor?
# (manifest dosyası veritabanından bağımsızdır: uygulama hata verse bile tanınır)
bizim_uygulama_mi() { curl -s --max-time 3 "http://localhost:$1/manifest.webmanifest" 2>/dev/null | grep -qE "Kalibre|İnşaat ERP"; }

# Uygulama portu: 3000 boşsa 3000, uygulamamız zaten açıksa "ACIK:<port>", değilse ilk boş port (3001…3010)
uygulama_portu() {
  for p in 3000 3001 3002 3003 3004 3005 3006 3007 3008 3009 3010; do
    if bizim_uygulama_mi "$p"; then echo "ACIK:$p"; return; fi
  done
  for p in 3000 3001 3002 3003 3004 3005 3006 3007 3008 3009 3010; do
    if port_bos_mu "$p"; then echo "$p"; return; fi
  done
  echo "DOLU"
}

# Uygulama zaten çalışıyorsa tarayıcıyı açıp çık
zaten_aciksa_ac() {
  [ "$1" = "DOLU" ] && hata "3000–3010 arası portların hepsi dolu. Bilgisayarı yeniden başlatıp tekrar deneyin."
  case "$1" in ACIK:*)
    local p="${1#ACIK:}"
    yesil "Uygulama zaten çalışıyor: http://localhost:$p"
    echo "Tarayıcı açılıyor. (Kapatmak için o uygulamanın Terminal penceresinde Ctrl + C.)"
    open "http://localhost:$p" || true
    exit 0 ;;
  esac
}

# ---------- Uygulama penceresi ----------
# 1) Chrome/Edge'de "uygulama olarak yüklenmiş" Kalibre varsa onu aç (kendi Dock simgesi olan gerçek pencere)
# 2) İlk seferde Chrome/Edge'i normal açıp yükleme yolunu bir kez göster
# 3) Değilse Chrome/Edge/Brave adres çubuksuz pencere, o da yoksa Safari
yuklu_pwa() {
  local d
  for d in "$HOME/Applications/Chrome Apps.localized" "$HOME/Applications/Edge Apps.localized" "$HOME/Applications/Brave Browser Apps.localized"; do
    [ -d "$d" ] || continue
    find "$d" -maxdepth 1 -name 'Kalibre*.app' 2>/dev/null | head -1
  done | head -1
}
pencere_ac() {
  local url="$1" t pwa tarayici=""
  pwa="$(yuklu_pwa)"
  if [ -n "$pwa" ] && [ "$url" = "http://localhost:3000" ]; then open -a "$pwa" && return 0; fi
  for t in "Google Chrome" "Microsoft Edge" "Brave Browser"; do
    if [ -d "/Applications/$t.app" ] || [ -d "$HOME/Applications/$t.app" ]; then tarayici="$t"; break; fi
  done
  if [ -n "$tarayici" ]; then
    local isaret="$HOME/InsaatERP/.pwa-ipucu-gosterildi"
    if [ -z "$pwa" ] && [ ! -f "$isaret" ]; then
      touch "$isaret"
      open -a "$tarayici" "$url"
      /usr/bin/osascript - "$tarayici" >/dev/null 2>&1 <<'APPLESCRIPT' &
on run argv
  delay 3
  display dialog "Kalibre'yi gerçek bir uygulama gibi kullanmak için (bir kez):" & return & return & "Açılan " & (item 1 of argv) & " penceresinde adres çubuğunun sağındaki 'Yükle' simgesine (ekran ve ok) tıklayın, sonra 'Yükle' deyin." & return & return & "Simge yoksa: sağ üstteki ⋮ menüsü → 'Yayınla, kaydet ve paylaş' → 'Kalibre'yi yükle'." & return & return & "Bundan sonra Kalibre kendi penceresinde, kendi Dock simgesiyle açılır." buttons {"Tamam"} default button 1 with title "Kalibre" with icon note
end run
APPLESCRIPT
      return 0
    fi
    open -na "$tarayici" --args --app="$url" --window-size=1366,860 && return 0
  fi
  open -a Safari "$url" 2>/dev/null || open "$url"
}

# ---------- Kalibre.app (Dock / Launchpad / Masaüstü simgesi) ----------
# Uygulama bu Mac'te oluşturulduğu için Gatekeeper uyarısı çıkmaz.
uygulama_paketi_yaz() {  # $1 = .app yolu, $2 = görünen ad, $3 = uygulama.sh komutu
  local app="$1"
  rm -rf "$app"
  mkdir -p "$app/Contents/MacOS" "$app/Contents/Resources"
  cat > "$app/Contents/Info.plist" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>CFBundleName</key><string>$2</string>
  <key>CFBundleDisplayName</key><string>$2</string>
  <key>CFBundleIdentifier</key><string>com.kalibre.erp.$3</string>
  <key>CFBundleExecutable</key><string>calistir</string>
  <key>CFBundleIconFile</key><string>Kalibre</string>
  <key>CFBundlePackageType</key><string>APPL</string>
  <key>CFBundleShortVersionString</key><string>1.0</string>
  <key>LSMinimumSystemVersion</key><string>11.0</string>
  <key>NSHighResolutionCapable</key><true/>
</dict></plist>
PLIST
  cat > "$app/Contents/MacOS/calistir" <<CALISTIR
#!/bin/bash
export KALIBRE_UYGULAMA=1
exec /bin/bash "$PROJE/mac/uygulama.sh" $3
CALISTIR
  chmod +x "$app/Contents/MacOS/calistir"
  cp -X "$PROJE/mac/Kalibre.icns" "$app/Contents/Resources/Kalibre.icns"
  xattr -cr "$app" 2>/dev/null || true
  touch "$app"
}

uygulama_olustur() {
  local hedef="/Applications"
  [ -w "$hedef" ] || { hedef="$HOME/Applications"; mkdir -p "$hedef"; }
  uygulama_paketi_yaz "$hedef/Kalibre.app" "Kalibre" ac
  uygulama_paketi_yaz "$hedef/Kalibre Kapat.app" "Kalibre Kapat" kapat
  # Masaüstüne kısayol
  ln -sfn "$hedef/Kalibre.app" "$HOME/Desktop/Kalibre" 2>/dev/null || true
  KALIBRE_APP="$hedef/Kalibre.app"
  /System/Library/Frameworks/CoreServices.framework/Frameworks/LaunchServices.framework/Support/lsregister -f "$KALIBRE_APP" >/dev/null 2>&1 || true
  yesil "Kalibre uygulaması oluşturuldu: $KALIBRE_APP (Masaüstünde de kısayolu var)"
}
