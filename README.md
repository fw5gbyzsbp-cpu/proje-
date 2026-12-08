# Kalibre — İnşaat Yönetim Sistemi

Keşif, bütçe, saha operasyonları, satın alma, hakediş ve raporlamayı tek çatıda toplayan inşaat proje yönetim sistemi.
Mimari ve yol haritası: [`docs/MIMARI.md`](docs/MIMARI.md)

## Durum
| Faz | Kapsam | Durum |
|---|---|---|
| 1 | Altyapı, lisans (10 kullanıcı / 5 oturum), roller, proje, cari, poz kütüphanesi, keşif ve revizyonlar | ✅ Tamamlandı |
| 2 | Planlama: teklif, dolaylı maliyet, kâr, fiyat revizyonu, proje aşamaları, dokümanlar, teklif Excel | ✅ Tamamlandı |
| 3 | Kalan tüm modüller (veri modeli hazır, 89 tablo) — paketler: 3A Saha → 3B İK → 3C Satınalma/Depo → 3D Sözleşme/Hakediş → 3E Finans → 3F Onay/Raporlar | ⏳ Devam ediyor |

## Geliştirme ortamı
```bash
cp .env.example .env              # DATABASE_URL'i düzenleyin
npm install
npx prisma migrate deploy
npm run seed -- --demo            # roller + admin + demo proje
npm run lisans:anahtar            # (yalnızca bir kez) lisans imza anahtarları
npm run lisans:uret -- --musteri "Demo İnşaat" --kullanici 10 --oturum 5 --gun 365
npm run dev                       # http://localhost:3000  ·  admin@firma.local / Admin12345
```
İlk girişte **Yönetim → Lisans** ekranından `lisanslar/*.lic` dosyasını yükleyin.

## Testler
```bash
npm test          # birim testleri (para/KDV, lisans imzası, poz, keşif ağacı)
npm run typecheck
```
Uçtan uca testler: `tests/e2e/faz1.e2e.js`, `faz2`, `faz3a`, `faz3b`, `faz3c`, `faz3d` (kullanım dosya başında).
Dokümanlar varsayılan olarak `./depo` klasörüne yazılır (`DOSYA_DIZINI` ile değiştirilebilir; Docker'da kalıcı volume).

## Müşteriye kurulum (Docker)
```bash
# keys/lisans_public.pem dosyasını sunucuya kopyalayın (ÖZEL anahtar asla gönderilmez)
DB_SIFRE=guclu_sifre COOKIE_SECURE=true docker compose -f docker/docker-compose.yml up -d --build
```
Lisans dosyası arayüzden yüklenir. Paket yükseltmek (ör. 10 → 20 kullanıcı) için yeni `.lic` dosyası üretilip gönderilir.

## Güvenlik notları
- `keys/lisans_private.pem` yalnızca bizde durur, `.gitignore` ile repoya girmesi engellenmiştir. **Yedekleyin.** Kaybolursa mevcut müşterilere yeni lisans üretilemez.
- Lisans değerleri her zaman imzalı içerikten okunur. Veritabanında elle yapılan değişiklikler etkisizdir.

## Telefonda kullanım (çevrimdışı)
- Tarayıcıda açıp **Ana ekrana ekle** (Android Chrome: menü → "Uygulamayı yükle"; iPhone Safari: Paylaş → "Ana Ekrana Ekle").
- İnternet varken açılan saha sayfaları (puantaj, ekipman, taşeron, beton, demir, bims, imalat) internetsiz de açılır.
- İnternet yokken kaydedilenler telefonda bekler, bağlantı gelince otomatik gönderilir; aynı kayıt iki kez uygulanmaz.
- Not: servis çalışanı yalnızca **HTTPS** veya `localhost` üzerinde çalışır; şantiyede kullanım için sunucu HTTPS ile yayınlanmalıdır.
