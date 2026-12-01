# İnşaat ERP — Mimari Plan (v2)

> **v2 (Aralık 2026):** Müşterinin iş süreci haritası (teklif kaydından proje kapanışına) ve
> daha önceki tedarikçiye gönderdikleri modül listesi doğrultusunda faz planı revize edildi.
> Faz 1 ✅ · Faz 2 ✅ (Planlama: teklif, dolaylı maliyet, aşamalar, dokümanlar)
> Veritabanı şeması: [`prisma/schema.prisma`](../prisma/schema.prisma). Şema doğrulandı ve PostgreSQL 16'da 58 tablo ile test edildi.

---

## 1. Kesinleşen İş Kararları

| Konu | Karar |
|---|---|
| Kurulum modeli | **Tek şirket**: her müşteriye ayrı kurulum, ayrı veritabanı (Docker) |
| Lisans | İmzalı lisans dosyası: **10 kayıtlı aktif kullanıcı**, **5 eş zamanlı oturum**, bitiş tarihi, açık modüller |
| Çevrimdışı | Saha kayıtları cihazda saklanır, internet gelince otomatik senkronize olur |
| Muhasebe | REST API + Webhook, ayrıca Logo/Mikro/Netsis uyumlu Excel/CSV aktarımı |
| KDV | Her fiyat girişinde kullanıcı KDV oranını seçer; KDV hariç, KDV ve KDV dahil tutarlar otomatik hesaplanır |
| Para birimi | Varsayılan TL; USD/EUR ve kur alanı mevcut |
| Maliyet | Maliyetler **KDV hariç** izlenir (KDV indirilebilir olduğu için maliyet değildir) |

---

## 2. Teknoloji Yığını

| Katman | Seçim | Neden |
|---|---|---|
| Uygulama | **Next.js 15 (App Router) + TypeScript** | Web ve API tek projede, sunucu tarafında render, büyük ekosistem |
| Arayüz | **Tailwind CSS + shadcn/ui** | Hızlı, tutarlı, mobil uyumlu bileşenler |
| Tablolar | **TanStack Table** | Puantaj, keşif ve hakediş için büyük ve düzenlenebilir tablolar |
| Formlar | **React Hook Form + Zod** | Doğrulama şemaları istemci, sunucu ve senkronizasyonda ortak kullanılır |
| Veritabanı | **PostgreSQL 16 + Prisma 6** | İlişkisel bütünlük, `Decimal` para tipi, migration yönetimi |
| Kimlik doğrulama | **Kendi oturum katmanımız** (Argon2 + httpOnly cookie) | Eş zamanlı oturum sınırı ve admin tarafından oturum kapatma gerekiyor; hazır kütüphaneler bunu esnek yapmıyor |
| Çevrimdışı | **PWA (Serwist) + IndexedDB (Dexie)** + kendi senkronizasyon kuyruğumuz | Telefona uygulama olarak kurulur, internet yokken de çalışır |
| Sunucu durumu | **TanStack Query** | Önbellek, yeniden deneme, çevrimdışı durum yönetimi |
| Raporlar | **exceljs** (formüllü .xlsx), **docx** (antetli Word) | Faz 3 |
| Grafikler | **Recharts** | Dashboard (Faz 5) |
| Arka plan işleri | **pg-boss** (PostgreSQL tabanlı kuyruk) | Webhook gönderimi ve rapor üretimi için; ek altyapı (Redis) gerektirmez |
| Dosyalar | Yerel disk veya **MinIO** (S3 uyumlu) | İrsaliye fotoğrafı, sözleşme PDF |
| Test | **Vitest** (hesap motorları), **Playwright** (uçtan uca) | Hakediş ve puantaj hesapları birim testleriyle güvenceye alınır |
| Dağıtım | **Docker Compose** (app + postgres + minio) | Müşteri sunucusuna tek komutla kurulum |

---

## 3. Klasör Yapısı

Modül bazlı yapı kullanılıyor: her iş modülü kendi şemasını, servisini, sunucu aksiyonlarını ve bileşenlerini kendi klasöründe tutar. `app/` klasörü yalnızca yönlendirme yapar ve ince kalır.

```
insaat-erp/
├── prisma/
│   ├── schema.prisma
│   ├── migrations/
│   └── seed.ts                    # roller, yetkiler, meslekler, birimler, demo proje
├── docker/
│   ├── Dockerfile
│   └── docker-compose.yml
├── scripts/
│   └── lisans-uret.ts             # (yalnızca bizde) imzalı lisans dosyası üretir
├── public/
│   └── manifest.webmanifest
├── src/
│   ├── app/
│   │   ├── (auth)/giris/
│   │   ├── (panel)/
│   │   │   ├── layout.tsx         # menü, proje seçici, senkronizasyon göstergesi
│   │   │   ├── dashboard/
│   │   │   ├── projeler/[projeId]/
│   │   │   │   ├── kesif/
│   │   │   │   ├── puantaj/
│   │   │   │   ├── beton/
│   │   │   │   ├── demir/
│   │   │   │   ├── duvar/
│   │   │   │   ├── imalat/
│   │   │   │   └── gunluk-rapor/
│   │   │   ├── poz-kutuphanesi/
│   │   │   ├── personel/
│   │   │   ├── cariler/
│   │   │   └── yonetim/           # kullanıcılar, roller, lisans, oturumlar, şirket
│   │   ├── api/
│   │   │   ├── sync/              # çevrimdışı senkronizasyon (push/pull)
│   │   │   └── v1/                # harici REST API (Faz 5)
│   │   └── sw.ts                  # service worker (Serwist)
│   │
│   ├── modules/                   # ★ iş mantığı burada
│   │   ├── auth/                  # oturum, şifre, eş zamanlı oturum sınırı
│   │   ├── lisans/                # imza doğrulama, kullanıcı sınırı
│   │   ├── yetki/                 # yetki kataloğu, can(), guard'lar
│   │   ├── proje/
│   │   ├── poz/
│   │   ├── kesif/                 # revizyon, kalem ağacı, bütçe hesabı
│   │   ├── cari/
│   │   ├── personel/
│   │   ├── puantaj/
│   │   ├── beton/
│   │   ├── demir/
│   │   ├── duvar/
│   │   ├── imalat/
│   │   ├── maliyet/               # MaliyetHareketi defterine yazan servis
│   │   └── sync/                  # sunucu tarafı mutasyon uygulayıcı
│   │       # her modülde aynı iç yapı:
│   │       #   schema.ts    (Zod)   service.ts (iş kuralları)
│   │       #   actions.ts   (server actions)   hesap.ts (saf fonksiyonlar)
│   │       #   components/  hesap.test.ts
│   │
│   ├── offline/                   # istemci tarafı çevrimdışı katman
│   │   ├── db.ts                  # Dexie (IndexedDB) tabloları
│   │   ├── kuyruk.ts              # mutasyon kuyruğu
│   │   └── senkron.ts             # internet gelince gönder, sonra güncel veriyi çek
│   │
│   ├── lib/
│   │   ├── prisma.ts
│   │   ├── para.ts                # Decimal yardımcıları, KDV hesabı, yuvarlama
│   │   ├── tarih.ts
│   │   └── audit.ts
│   └── components/ui/             # shadcn bileşenleri
└── docs/
    └── MIMARI.md
```

---

## 4. Veritabanı Şeması: İlişki Diyagramı

Toplam **58 tablo**. Aşağıda okunabilirlik için modül modül gösteriliyor.

### 4.1 Altyapı: Lisans, Kullanıcı, Rol, Oturum, Senkronizasyon

```mermaid
erDiagram
    License ||--o{ User : "sınırlar (10 kullanıcı / 5 oturum)"
    Role ||--o{ User : ""
    User ||--o{ Session : "eş zamanlı oturumlar"
    User ||--o{ Cihaz : "PWA cihazları"
    Cihaz ||--o{ Session : ""
    Cihaz ||--o{ SyncMutasyon : "çevrimdışı işlemler"
    User ||--o{ ProjeUyesi : ""
    Proje ||--o{ ProjeUyesi : ""
    Role ||--o{ ProjeUyesi : "projeye özel rol"
    User ||--o{ AuditLog : ""
```

### 4.2 Keşif, Poz ve Bütçe

```mermaid
erDiagram
    PozKutuphanesi ||--o{ Poz : ""
    Proje ||--o{ Kesif : ""
    Kesif ||--o{ KesifRevizyonu : "Rev-0, Rev-1, Rev-2"
    KesifRevizyonu ||--o{ KesifKalemi : ""
    KesifKalemi ||--o{ KesifKalemi : "grup / alt kalem"
    Poz ||--o{ KesifKalemi : ""
    KesifKalemi ||--o{ MaliyetHareketi : "gerçekleşen maliyet"
    Proje ||--o{ MaliyetHareketi : ""
```

**Önemli karar: tek maliyet defteri (`MaliyetHareketi`).** Puantaj, beton, demir, bims, stok çıkışı, fatura ve hakediş kayıtlarının hepsi onaylandığında bu tabloya **Malzeme / İşçilik / Taşeron / Makine** bileşeniyle bir satır yazar. Bütçe sapması, maliyet ilerlemesi (%), EAC ve dashboard tek bir tablodan, tutarlı şekilde hesaplanır.

### 4.3 Saha Operasyonları

```mermaid
erDiagram
    Meslek ||--o{ Personel : ""
    Cari ||--o{ Personel : "taşeron işçisi"
    Personel ||--o{ Puantaj : "günlük"
    Proje ||--o{ Puantaj : ""
    Proje ||--o{ BetonGirisi : "1 satır = 1 mikser"
    Proje ||--o{ DemirGirisi : ""
    DemirGirisi ||--o{ DemirGirisKalemi : "çap bazında (Ø8-Ø32)"
    Proje ||--o{ DuvarMalzemeGirisi : "bims / tuğla"
    Malzeme ||--o{ DuvarMalzemeGirisi : ""
    Proje ||--o{ ImalatKaydi : "örülen m², kalıp m² ..."
    Proje ||--o{ GunlukRapor : "günde 1"
    KesifKalemi ||--o{ Puantaj : ""
    KesifKalemi ||--o{ BetonGirisi : ""
    KesifKalemi ||--o{ ImalatKaydi : ""
```

### 4.4 Satın Alma ve Depo (Faz 4)

```mermaid
erDiagram
    SatinAlmaTalebi ||--o{ TalepKalemi : ""
    SatinAlmaTalebi ||--o{ Teklif : "tedarikçi teklifleri"
    Teklif ||--o{ TeklifKalemi : ""
    TalepKalemi ||--o{ TeklifKalemi : "karşılaştırma tablosu"
    Teklif ||--o| Siparis : "seçilen teklif"
    Siparis ||--o{ SiparisKalemi : ""
    Siparis ||--o{ Irsaliye : "mal kabul"
    Irsaliye ||--o{ IrsaliyeKalemi : ""
    Irsaliye ||--o{ Fatura : ""
    Depo ||--o{ StokHareketi : "giriş / çıkış / transfer"
    Malzeme ||--o{ StokHareketi : ""
```

### 4.5 Sözleşme, Yeşil Defter ve Hakediş (Faz 4)

```mermaid
erDiagram
    Cari ||--o{ Sozlesme : ""
    Sozlesme ||--o{ SozlesmeKalemi : ""
    Sozlesme ||--o{ Zeyilname : "ek protokol"
    Zeyilname ||--o{ SozlesmeKalemi : "eklenen kalem"
    Sozlesme ||--o{ Avans : ""
    ImalatKaydi ||--o{ YesilDefterKaydi : "otomatik aktarım"
    SozlesmeKalemi ||--o{ YesilDefterKaydi : ""
    Sozlesme ||--o{ Hakedis : "1, 2, 3 ..."
    Hakedis ||--o{ HakedisKalemi : ""
    Hakedis ||--o{ HakedisKesinti : "avans, teminat, stopaj ..."
    Hakedis ||--o{ YesilDefterKaydi : "ödendi → kilitli"
```

**Hakediş formülü (kümülatif yöntem):**
```
Bu Dönem İş Tutarı = Kümülatif İş Tutarı − Önceki Hakedişlerin Kümülatifi
Ödenecek Net Tutar = Bu Dönem İş + Fiyat Farkı + KDV
                     − (Avans Mahsubu + Teminat + Stopaj + KDV Tevkifatı + Diğer Kesintiler)
```

### 4.6 Planlama, Onay ve Entegrasyon (Faz 5)

```mermaid
erDiagram
    Proje ||--o{ Aktivite : ""
    Aktivite ||--o{ Aktivite : "WBS"
    Aktivite ||--o{ AktiviteBagimliligi : "FS / SS / FF / SF"
    Aktivite ||--o{ IlerlemeKaydi : "fiziksel %"
    KesifKalemi ||--o{ Aktivite : ""
    OnayRotasi ||--o{ OnayAdimi : "rol veya kişi, tutar limiti"
    OnayRotasi ||--o{ OnayTalebi : ""
    OnayTalebi ||--o{ OnayIslemi : "onay / ret geçmişi"
    WebhookAboneligi ||--o{ WebhookTeslimati : "giden kutusu"
```

**EAC (Tahmini Tamamlanma Maliyeti):**
```
BAC = geçerli bütçe (onaylı revizyon)    EV  = Σ (aktivite ağırlığı × fiziksel %) × BAC
AC  = Σ MaliyetHareketi                  CPI = EV / AC
EAC = AC + (BAC − EV) / CPI
```

---

## 5. Kritik Tasarımlar

### 5.1 Lisans ve Eş Zamanlı Oturum Kontrolü
- Lisans dosyası **Ed25519 ile imzalanır**. Özel anahtar yalnızca bizde durur, uygulamanın içinde yalnızca açık anahtar bulunur. Müşteri dosyadaki "10"u "50" yaparsa imza bozulur ve sistem lisansı reddeder.
- **Kullanıcı sınırı:** Yeni kullanıcı eklenirken veya pasif bir kullanıcı aktifleştirilirken `aktif kullanıcı sayısı < maxKullanici` kontrol edilir.
- **Oturum sınırı:** Girişte, son 30 dakika içinde hareketi olan ve kapatılmamış oturumlar sayılır. 5 ise giriş reddedilir: *"Eş zamanlı oturum sınırına (5) ulaşıldı."* Admin "Aktif Oturumlar" ekranından bir oturumu kapatabilir.
- Aynı kullanıcı ikinci cihazdan girerse ayrı oturum sayılır.
- Sayım bir PostgreSQL transaction'ı ve advisory lock altında yapılır. Böylece aynı anda giriş yapan iki kişi sınırı aşamaz.
- Lisans süresi bitince sistem **salt okunur moda** geçer. Veri silinmez, yeni kayıt girilemez.

### 5.2 Çevrimdışı Senkronizasyon
1. Kayıt kimlikleri (UUID) **cihazda üretilir**. Böylece internet yokken de kayıt oluşturulabilir.
2. Her kayıt önce IndexedDB'ye yazılır ve kuyruğa bir işlem eklenir (`istemciMutasyonId`, `bazVersiyon`).
3. İnternet gelince kuyruk sırayla `/api/sync/push` adresine gönderilir. Sunucu her işlemi **bir kez** uygular (`SyncMutasyon.istemciMutasyonId` tekil olduğu için tekrar gönderim zararsızdır).
4. **Çakışma:** Sunucudaki `version` istemcinin gördüğünden büyükse işlem `CAKISMA` olarak işaretlenir. Alan bazında birleştirme denenir; olmazsa son yazan kazanır ve eski değer AuditLog'da saklanır. Kullanıcıya "1 kayıt çakıştı" uyarısı gösterilir.
5. Ardından `/api/sync/pull?since=` ile o projenin güncel verisi çekilir (personel, keşif kalemleri, malzemeler, son 30 günün saha kayıtları).
6. **Çevrimdışı çalışan ekranlar:** puantaj, beton, demir, bims, imalat, günlük rapor. **İnternet gerektiren işlemler:** onaylar, hakediş, satın alma siparişi, kullanıcı yönetimi.
7. Puantajda `(proje, personel, tarih)` tekil olduğu için iki cihaz aynı kişiyi girerse tek kayıtta birleşir. İki ayrı kayıt oluşmaz.

### 5.3 KDV ve Para Hesapları
- Bütün tutarlar `Decimal` tipinde tutulur; `float` hiç kullanılmaz. Yuvarlama kuruş seviyesinde ve yarım yukarı (half-up) yapılır.
- Ortak fonksiyon: `kdvHesapla(miktar, birimFiyat, kdvOrani)`, dönüş değeri `{ tutar, kdvTutari, toplamTutar }`. Bu fonksiyon istemcide (çevrimdışı) ve sunucuda **aynı kodla** çalışır.
- Puantajda yevmiye ve mesai ücreti **kayıt anında kayda kopyalanır**. Böylece personelin ücreti sonradan değişse bile geçmiş hakedişler bozulmaz.

### 5.4 Rol ve Yetki (RBAC)
Yetkiler kodda bir katalog olarak tanımlanır (`modul:islem` biçiminde). Roller bu yetkilerden oluşan listelerdir; admin yeni rol tanımlayabilir.

| Yetki | Admin | Proje Müdürü | Şantiye Şefi | Saha Mühendisi | Satın Alma | Muhasebe |
|---|:-:|:-:|:-:|:-:|:-:|:-:|
| Kullanıcı ve lisans yönetimi | ✅ | | | | | |
| Proje ve keşif düzenleme | ✅ | ✅ | 👁 | 👁 | | 👁 |
| Keşif revizyonu onayı | ✅ | ✅ | | | | |
| Puantaj, beton, demir, bims girişi | ✅ | ✅ | ✅ | ✅ | | 👁 |
| Saha kaydı silme / kilit açma | ✅ | ✅ | ✅ | | | |
| Satın alma talebi | ✅ | ✅ | ✅ | ✅ | ✅ | |
| Teklif ve sipariş | ✅ | ✅ | | | ✅ | 👁 |
| Hakediş hazırlama | ✅ | ✅ | ✅ | | | ✅ |
| Hakediş onayı | ✅ | ✅ | | | | |
| Fiyat ve tutar görme | ✅ | ✅ | ✅ | ⚙️ | ✅ | ✅ |
| Muhasebe aktarımı ve API anahtarları | ✅ | | | | | ✅ |

👁 = görüntüleme, ⚙️ = ayarlanabilir (örneğin saha mühendisi miktar girer ama fiyat görmez).

Kullanıcı yalnızca **üye olduğu projeleri** görür.

---

## 5.5 Müşteri Süreç Haritası ve Modül Eşleşmesi (v2)

**Süreç haritası → sistemdeki karşılığı**

| Süreç adımı | Sistemde |
|---|---|
| Teklif kaydı | Proje (durum: Teklif Aşamasında) |
| Maliyetlendirme: doğrudan maliyet (taşeron, satın alma) | Keşif revizyonu (aşama: Teklif maliyeti), poz bileşenleri |
| Maliyetlendirme: dolaylı maliyetler | Dolaylı maliyet planı (aylık × süre / götürü / oran) |
| Firma kârı eklenmesi → Teklif | Proje teklifi: risk %, kâr %, indirim → birim fiyat cetveli + Excel |
| Fiyat revizyonu ↺ | "Fiyat revizyonu istendi" → yeni teklif no, önceki tekliften zincirli |
| Reddedildi → İptal edilen projeler | Red → proje durumu İptal (iptal sekmesi) |
| Onaylandı → Maliyetlendirme güncellemesi | Kabul → keşif ve dolaylı plan "Uygulama bütçesi" revizyonlarına kopyalanır |
| Sözleşme süreci (ihaleler, sözleşme, yer teslimi, SGK) | Proje aşamaları (Sözleşme Süreci grubu) |
| İnşaat başlaması | Yer teslimi / inşaat başlangıcı tamamlanınca proje → Devam Ediyor |
| İnşaat süreci (resmi onaylar, kesin hesap, geçici/kesin kabul, SGK kapanış) | Proje aşamaları (İnşaat Süreci grubu) + Faz 4 hakediş |
| Yönetim raporlaması → Proje kapanışı | Proje aşamaları (Kapanış) → proje Tamamlandı |
| Projeler içinde doküman yükleme/depolama/indirme | Dokümanlar: klasör, sürüm, aşamaya bağlama |
| Geçmiş proje fiyatları | Faz 6: kapanan projelerin gerçekleşen birim maliyetleri → poz kütüphanesi |
| Gelir/gider kontrolü (firmaya/işverene kesilen faturalar ve ödemeleri) | Faz 5: alış/satış faturası, ödeme, tahsilat |

**Modül listesi → faz**

| Modül | Faz |
|---|---|
| Yetki ve Denetim Mekanizmaları | ✅ 1 |
| Planlama Yönetimi | ✅ 2 (iş programı ve nakit akışı: 5) |
| İ.K. Yönetimi | 3 |
| Satınalma Yönetimi, Depo Yönetimi | 4 |
| Sözleşme ve Hakediş Yönetimi | 4 |
| Ön Muhasebe Yönetimi, Finans Yönetimi | 5 |
| İş Akışları (Onay), Mobil Onay, Elektronik Bildirimler | 6 |
| Yönetici Bilgi Panosu, Yönetimsel Raporlar, Bilgi Setleri | 6 |
| Bilgi Kütüphanesi | ✅ 2 (proje dokümanları), 6 (şirket geneli şablon/mevzuat) |

Lisans dosyasındaki `moduller` alanı ile modüller ayrı ayrı satılabilir.

## 6. Faz 1: Altyapı, Lisans/Yetki, Proje, Keşif ve Poz

| # | Teslimat | Kabul kriteri |
|---|---|---|
| 1.1 | Proje iskeleti: Next.js, Tailwind, shadcn, Prisma, Docker Compose, ESLint, Vitest | `docker compose up` ile sistem ayağa kalkar |
| 1.2 | Seed: 6 sistem rolü ve yetkileri, admin kullanıcı, meslekler, demo proje | `npm run seed` çalışır |
| 1.3 | Lisans modülü: imzalı dosya yükleme, doğrulama, lisans durum ekranı, `lisans-uret` betiği | Değiştirilmiş dosya reddedilir; süresi biten lisans sistemi salt okunur moda alır |
| 1.4 | Giriş/çıkış, Argon2 ile şifre, oturum çerezi, eş zamanlı oturum sınırı, aktif oturumlar ekranı | 6. oturum reddedilir; admin bir oturumu kapatınca yer açılır |
| 1.5 | Kullanıcı ve rol yönetimi, 10 kullanıcı sınırı, proje üyeliği | 11. aktif kullanıcı eklenemez |
| 1.6 | Yetki altyapısı: `can()`, sayfa ve aksiyon koruyucuları, menünün role göre şekillenmesi | Yetkisiz işlem sunucu tarafında 403 döner |
| 1.7 | Şirket ayarları (antet, logo, varsayılan KDV, mesai katsayısı) | |
| 1.8 | Cari kartları (tedarikçi, taşeron, işveren) | |
| 1.9 | Proje CRUD ve proje seçici | |
| 1.10 | Poz kütüphanesi: CRUD, Excel'den toplu içe aktarma, bileşen kırılımı | Bileşenlerin toplamı birim fiyattan farklıysa uyarı verilir |
| 1.11 | Keşif ve revizyonlar: kalem ağacı, pozdan kalem ekleme, revizyon kopyalama (Rev-1 → Rev-2), "geçerli bütçe" seçimi | Revizyonlar arası karşılaştırma tablosu çalışır |
| 1.12 | Bütçe özeti: bileşen bazında (Malzeme/İşçilik/Taşeron/Makine) toplamlar | |
| 1.13 | Audit log altyapısı | Her değişiklik önceki ve sonraki değerleriyle loglanır |

## 6.5 Faz 2 (v2): Planlama ✅

| # | Teslimat | Durum |
|---|---|---|
| 2.1 | Dolaylı maliyet planı (revizyonlu; aylık × süre, götürü, doğrudan maliyetin %'si; kategori dağılımı) | ✅ |
| 2.2 | Teklif: doğrudan + dolaylı + risk + kâr − indirim; birim fiyatlara katsayı ile dağıtım; yuvarlama farkı şeffaf | ✅ |
| 2.3 | Teklif Excel: işveren kopyası (formüllü cetvel, maliyet yok) + iç maliyet analizi | ✅ |
| 2.4 | Teklif döngüsü: gönderildi → kabul / fiyat revizyonu / red; gönderilen teklifin dayanağı (plan) kilitlenir | ✅ |
| 2.5 | Kabul → uygulama bütçesi revizyonları + proje aşamaları; red → iptal arşivi | ✅ |
| 2.6 | Proje aşamaları (15 standart + özel), sorumlu, plan/gerçekleşen tarih, otomatik proje durum geçişi | ✅ |
| 2.7 | Dokümanlar: klasör, çoklu yükleme, sürüm, aşamaya bağlama, yetkili indirme | ✅ |
| 2.8 | Proje listesi: Devam eden / Teklif aşamasında / Tamamlanan / İptal sekmeleri | ✅ |
| 2.9 | İK rolü, yeni yetkiler ve sürüm yetki yükseltmesi (seed) | ✅ |

## 7. Faz 3 (v2): Saha Operasyonları + İK Çekirdeği

> v1'deki "Faz 2: Saha" kapsamı aynen Faz 3'e taşındı; buna İK (özlük, SGK giriş/çıkış, İSG belge süreleri) eklenecek.

| # | Teslimat | Kabul kriteri |
|---|---|---|
| 2.1 | PWA: manifest, service worker, telefona kurulum, çevrimdışı ekran önbelleği | İnternet kapalıyken uygulama açılır |
| 2.2 | Çevrimdışı katman: Dexie tabloları, mutasyon kuyruğu, `/api/sync/push` ve `/api/sync/pull`, senkronizasyon göstergesi | Uçak modunda girilen 20 kayıt, internet gelince eksiksiz aktarılır; aynı kuyruğun tekrar gönderimi mükerrer kayıt oluşturmaz |
| 2.3 | Personel kartları: meslek, ücret tipi, yevmiye, saatlik ücret, taşeron bağlantısı | |
| 2.4 | **Puantaj ekranı**: gün × personel ızgarası, 1 / 0.5 / 0 seçimi ve mesai saati, "dünü kopyala", toplu giriş | Telefonda tek elle kullanılabilir |
| 2.5 | Puantaj hesap motoru ve tarih aralığı raporu (kişi bazında gün, mesai, net hakediş) | Birim testleri: yarım gün, mesai, ücret değişikliği senaryoları |
| 2.6 | **Beton girişi**: mikser bazında satır, sınıf, irsaliye, plaka, m³, mahal, birim fiyat ve KDV | Gün ve mahal bazında mikser sayısı ile m³ toplamı |
| 2.7 | **Demir girişi**: irsaliye başlığı ve çap bazında kg kalemleri, ton fiyatı ve KDV | Çap bazında tonaj özeti |
| 2.8 | **Bims/tuğla girişi**: palet ve adet dönüşümü, birim fiyat ve KDV | |
| 2.9 | **İmalat kaydı**: örülen m², ölçü detayı (adet × en × boy × yükseklik), keşif kalemi ve taşeron bağlantısı | Faz 4'te yeşil deftere aktarılmaya hazır |
| 2.10 | Maliyet defterine yazma: saha kayıtları kaydedildiğinde veya güncellendiğinde `MaliyetHareketi` güncellenir | Keşif kalemi bazında "bütçe ve gerçekleşen" tablosu çalışır |
| 2.11 | Saha kayıtlarının kilitlenmesi: X gün geçmiş kayıt yalnızca yetkili tarafından düzenlenebilir | |

**Faz 2 sonunda elde edilecek:** Şantiye şefi telefondan internetsiz puantaj, beton, demir ve bims girer. Proje müdürü ofisten keşif kalemi bazında bütçe ve gerçekleşen maliyeti anlık görür. Faz 3'teki günlük rapor ve Word/Excel çıktıları bu verinin üzerine kurulur.

---

## 8. Sonraki Fazlar (v2)
- **Faz 3:** Saha (puantaj, beton, demir, bims, imalat, çevrimdışı) + İK + günlük faaliyet raporu (Word).
- **Faz 4:** Malzeme ve taşeron ihaleleri (teklif karşılaştırma), sipariş, irsaliye, depo/stok, sözleşme (şablon, muhasebe/İK incelemesi), zeyilname, avans, yeşil defter, ataşman, hakediş, kesin hesap.
- **Faz 5:** Ön muhasebe ve finans: alış/satış faturası, ödeme, tahsilat, kasa/banka, çek/senet, teminat mektupları, iş programı, nakit akışı (plan/revizyon/takip), gelir-gider kontrolü.
- **Faz 6:** Onay rotaları + mobil onay, e-posta/anlık bildirimler, yönetici panosu, üst yönetim raporu, bilgi setleri, formüllü çok sayfalı Excel, geçmiş proje fiyatları, REST API/Webhook, Logo/Mikro/Netsis aktarımı.
