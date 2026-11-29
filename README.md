# İnşaat ERP

Keşif, bütçe, saha operasyonları, satın alma, hakediş ve raporlamayı tek çatıda toplayan inşaat proje yönetim sistemi.
Mimari ve yol haritası: [`docs/MIMARI.md`](docs/MIMARI.md)

## Durum
| Faz | Kapsam | Durum |
|---|---|---|
| 1 | Altyapı, lisans (10 kullanıcı / 5 oturum), roller, proje, cari, poz kütüphanesi, keşif ve revizyonlar | ✅ Tamamlandı |
| 2 | Saha: puantaj, beton, demir, bims, imalat, çevrimdışı senkron | ⏳ Sıradaki |
| 3 | Günlük rapor, Word ve formüllü Excel çıktısı | — |
| 4 | Satın alma, depo, sözleşme, yeşil defter, hakediş | — |
| 5 | İş programı, EAC, onay rotaları, dashboard, muhasebe API | — |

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
Uçtan uca test için `tests/e2e/faz1.e2e.js` dosyasının başındaki açıklamaya bakın.

## Müşteriye kurulum (Docker)
```bash
# keys/lisans_public.pem dosyasını sunucuya kopyalayın (ÖZEL anahtar asla gönderilmez)
DB_SIFRE=guclu_sifre COOKIE_SECURE=true docker compose -f docker/docker-compose.yml up -d --build
```
Lisans dosyası arayüzden yüklenir. Paket yükseltmek (ör. 10 → 20 kullanıcı) için yeni `.lic` dosyası üretilip gönderilir.

## Güvenlik notları
- `keys/lisans_private.pem` yalnızca bizde durur, `.gitignore` ile repoya girmesi engellenmiştir. **Yedekleyin.** Kaybolursa mevcut müşterilere yeni lisans üretilemez.
- Lisans değerleri her zaman imzalı içerikten okunur. Veritabanında elle yapılan değişiklikler etkisizdir.
