#!/bin/bash
# Kalibre'yi GitHub'daki son sürüme günceller (Mac). Yeni zip indirmeye ve Apple uyarısına gerek kalmaz:
# curl ile inen dosyalara macOS "internetten indirildi" işareti koymaz.
#   Kalibre içinden: Yönetim → Güncelleme → Şimdi güncelle
#   Terminal'den:    bash "$HOME/Library/Application Support/Kalibre/mac/guncelle.sh"
# Depo gizli: GitHub'da oluşturulan salt okunur anahtar ~/InsaatERP/guncelleme-anahtari dosyasında durur
# (Kalibre → Yönetim → Güncelleme sayfasından kaydedilir) ya da KALIBRE_GITHUB_ANAHTARI ile verilir.
# Verilere dokunmaz (~/InsaatERP). Program dosyaları Kalibre.app'in içine yazılır, sonra Kalibre açılıp
# normal güncelleme adımlarını (paketler, veritabanı, derleme) kendisi yapar.
set -euo pipefail
DEPO="fw5gbyzsbp-cpu/proje-"
DAL="${KALIBRE_DAL:-main}"
mkdir -p "$HOME/InsaatERP"
KAYIT="$HOME/InsaatERP/guncelleme.log"
exec > >(tee -a "$KAYIT") 2>&1
echo "=== $(date '+%Y-%m-%d %H:%M:%S') güncelleme ==="

bildir() { /usr/bin/osascript -e "display notification \"$1\" with title \"Kalibre güncelleniyor\"" >/dev/null 2>&1 || true; echo "$1"; }
hata() { /usr/bin/osascript -e "display dialog \"$1\" buttons {\"Tamam\"} default button 1 with title \"Kalibre\" with icon stop" >/dev/null 2>&1 || true; echo "HATA: $1"; exit 1; }

# Kalibre.app nerede?
APP="${KALIBRE_APP_YOLU:-}"
if [ -z "$APP" ] || [ ! -d "$APP/Contents/Resources/kalibre" ]; then
  APP=""
  for a in "/Applications/Kalibre.app" "$HOME/Applications/Kalibre.app" "$HOME/Desktop/Kalibre.app" "$HOME/Downloads/Kalibre.app"; do
    [ -d "$a/Contents/Resources/kalibre" ] && { APP="$a"; break; }
  done
fi
[ -n "$APP" ] || hata "Kalibre uygulaması bulunamadı. Kalibre'yi Uygulamalar klasörüne taşıyıp tekrar deneyin."
[ -w "$APP/Contents/Resources/kalibre" ] || hata "Kalibre uygulamasına yazılamıyor: $APP"
echo "Uygulama: $APP"

ANAHTAR="${KALIBRE_GITHUB_ANAHTARI:-$(cat "$HOME/InsaatERP/guncelleme-anahtari" 2>/dev/null || true)}"
ANAHTAR="$(printf '%s' "$ANAHTAR" | tr -d '[:space:]')"
YETKI=(); [ -n "$ANAHTAR" ] && YETKI=(-H "Authorization: Bearer $ANAHTAR")

bildir "Yeni sürüm denetleniyor…"
KOD="$(curl -sS --max-time 20 -o "$HOME/InsaatERP/.guncelleme-yanit" -w '%{http_code}' ${YETKI[@]+"${YETKI[@]}"} -H 'Accept: application/vnd.github.sha' "https://api.github.com/repos/$DEPO/commits/$DAL" || echo 000)"
SHA="$(cat "$HOME/InsaatERP/.guncelleme-yanit" 2>/dev/null || true)"; rm -f "$HOME/InsaatERP/.guncelleme-yanit"
case "$KOD" in
  200) ;;
  401|403|404) hata "Güncelleme anahtarı eksik ya da geçersiz. Kalibre'de Yönetim → Güncelleme sayfasından GitHub anahtarını kaydedin." ;;
  *) hata "Güncelleme sunucusuna ulaşılamadı (kod $KOD). İnternet bağlantınızı kontrol edin." ;;
esac
[[ "$SHA" =~ ^[0-9a-f]{40}$ ]] || hata "Güncelleme sunucusundan beklenmeyen yanıt geldi."
KISA="${SHA:0:7}"
MEVCUT="$(cat "$APP/Contents/Resources/kalibre/SURUM" 2>/dev/null || echo yok)"
if [ "${MEVCUT%%-*}" = "$KISA" ] && [ "${1:-}" != "--zorla" ]; then
  bildir "Kalibre zaten güncel ($KISA)."
  exit 0
fi

GECICI="$(mktemp -d)"
trap 'rm -rf "$GECICI"' EXIT
bildir "Yeni sürüm indiriliyor ($KISA)…"
curl -fsSL --max-time 300 -L ${YETKI[@]+"${YETKI[@]}"} "https://api.github.com/repos/$DEPO/tarball/$SHA" -o "$GECICI/k.tgz" || hata "Yeni sürüm indirilemedi. İnternet bağlantınızı kontrol edin."
mkdir -p "$GECICI/kaynak"
tar -xzf "$GECICI/k.tgz" -C "$GECICI/kaynak" --strip-components=1 || hata "İndirilen dosya açılamadı."
[ -f "$GECICI/kaynak/package.json" ] && [ -f "$GECICI/kaynak/mac/paket/Kalibre" ] || hata "İndirilen sürüm eksik görünüyor."

# Program dosyalarını uygulamanın içine yaz (mac-paket.sh ile aynı içerik)
/usr/bin/rsync -a --delete --exclude windows --exclude 'WINDOWS-*' --exclude docs/marka "$GECICI/kaynak/" "$APP/Contents/Resources/kalibre/" || hata "Dosyalar uygulamaya yazılamadı."
printf '%s-%s\n' "$KISA" "$(date +%Y%m%d%H%M)" > "$APP/Contents/Resources/kalibre/SURUM"
cp "$GECICI/kaynak/mac/paket/Kalibre" "$APP/Contents/MacOS/Kalibre"; chmod 755 "$APP/Contents/MacOS/Kalibre"
cp "$GECICI/kaynak/mac/Kalibre.icns" "$APP/Contents/Resources/Kalibre.icns" 2>/dev/null || true
/usr/bin/xattr -dr com.apple.quarantine "$APP" 2>/dev/null || true

bildir "İndirildi. Kalibre yeni sürümü kuruyor (1-3 dakika)…"
# Kalibre'yi aç: yeni sürümü görüp kurulumu kendisi yapar ve bitince pencereyi açar
/usr/bin/open "$APP" || /bin/bash "$APP/Contents/MacOS/Kalibre"
echo "Tamam: $KISA"
