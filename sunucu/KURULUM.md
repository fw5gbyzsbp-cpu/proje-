# Kalibre — internet sunucusuna kurulum

Bu kurulumda müşteri hiçbir şey kurmaz. Tarayıcıdan `https://erp.firmaniz.com` adresine girer; telefon da aynı adresi kullanır.

Sunucuda 4 parça çalışır, hepsi tek komutla açılır:

| Parça | Görevi |
|---|---|
| **db** | PostgreSQL veritabanı |
| **app** | Kalibre |
| **caddy** | HTTPS sertifikasını (Let's Encrypt) kendisi alır ve yeniler |
| **yedek** | Her gece 03:00'te veritabanını ve dokümanları `yedekler/` klasörüne yedekler, 14 günden eskileri siler |

## 1. Sunucu kirala

- **Önerilen boyut:** 2 işlemci, **4 GB RAM**, 40 GB disk, **Ubuntu 24.04**.
- **Örnek firmalar:** Hetzner, DigitalOcean; Türkiye'de Natro, Turhost, Güzel Hosting VPS.
- **KVKK:** Personel TC kimlik numaraları gibi kişisel veriler tutulduğu için sunucunun **Türkiye'de** olması KVKK açısından daha kolaydır. Emin değilseniz bir hukukçuya danışın.
- Kiralayınca size bir **IP adresi** ve **root şifresi** verilir.

## 2. Alan adını sunucuya yönlendir

Alan adını aldığınız firmanın panelinde (ör. `firmaniz.com`) bir **A kaydı** ekleyin:

| Tür | Ad | Değer |
|---|---|---|
| A | `erp` | sunucunun IP adresi |

Kaydın yayılması birkaç dakika ile birkaç saat sürebilir. Kontrol etmek için: `ping erp.firmaniz.com` komutu sunucunun IP'sini göstermeli.

## 3. Sunucuya bağlan ve Docker'ı kur

Mac'te Terminal'i, Windows'ta PowerShell'i açın:

```bash
ssh root@SUNUCU_IP
```

Sunucuda sırayla çalıştırın:

```bash
curl -fsSL https://get.docker.com | sh
```

```bash
ufw allow 22 && ufw allow 80 && ufw allow 443 && ufw --force enable
```

## 4. Kalibre'yi indir ve ayarla

```bash
git clone https://github.com/<hesap>/<depo>.git /opt/kalibre && cd /opt/kalibre
# Depo gizliyse kullanıcı adı yerine GitHub kullanıcı adınızı, şifre yerine salt okunur
# anahtarı (github_pat_…, Contents: Read-only) girin. Güncellemelerde tekrar sormasın diye:
#   git config credential.helper store
```

Depo gizli (private) ise GitHub şifre yerine bir **erişim anahtarı** (Personal Access Token) ister. Alternatif olarak zip'i bilgisayarınızdan sunucuya kopyalayabilirsiniz:

```bash
scp Kalibre.zip root@SUNUCU_IP:/opt/
```

Ayar dosyasını oluşturun:

```bash
cp .env.sunucu.ornek .env && nano .env
```

`.env` içinde şunları doldurun:

- `ALAN_ADI=erp.firmaniz.com`
- `DB_SIFRE=` : uzun ve rastgele bir şifre. Üretmek için `openssl rand -hex 24` komutunu çalıştırıp çıktıyı yapıştırın.
- `ADMIN_EPOSTA=` ve `ADMIN_SIFRE=` : ilk yönetici hesabı.
- `SIRKET_UNVANI=`

Kaydetmek için **Ctrl+O → Enter**, çıkmak için **Ctrl+X**.

## 5. Başlat

```bash
docker compose up -d --build
```

İlk açılış 3–5 dakika sürer (program derlenir). Durumu görmek için:

```bash
docker compose ps
```

`app` satırında **healthy** yazınca `https://erp.firmaniz.com` adresini açın. Ardından:

1. `ADMIN_EPOSTA` / `ADMIN_SIFRE` ile giriş yapın.
2. **Yönetim → Lisans** sayfasından müşterinin `.lic` dosyasını yükleyin.
3. **Şirket Ayarları**'nda unvanı, vergi numarasını ve logoyu girin.
4. Yönetici şifresini değiştirin ve kullanıcıları açın.

## Günlük işler

**Güncelleme (yeni sürüm):** Önce yedek alır, sonra günceller. Veriler korunur.

```bash
cd /opt/kalibre && sh sunucu/guncelle.sh
```

**Elle yedek almak:**

```bash
cd /opt/kalibre && docker compose exec yedek sh /yedekle.sh simdi
```

**Yedekleri listelemek:**

```bash
ls /opt/kalibre/yedekler
```

**Yedekten geri dönmek:** Mevcut verilerin yerine yedekteki veriler geçer. Komut önce onay ister.

```bash
cd /opt/kalibre && sh sunucu/yedekten-don.sh 20261211-0300
```

**Kayıtlara (log) bakmak:**

```bash
cd /opt/kalibre && docker compose logs --tail 100 app
```

**Durdurmak / yeniden başlatmak:**

```bash
cd /opt/kalibre && docker compose restart
```

## Önemli

- **Yedekler aynı sunucuda durur.** Sunucu tamamen kaybolursa yedekler de gider. Haftada bir `yedekler/` klasörünü bilgisayarınıza indirin ya da sunucu firmasının **otomatik anlık görüntü (snapshot / backup)** hizmetini açın:

  ```bash
  scp -r root@SUNUCU_IP:/opt/kalibre/yedekler ./kalibre-yedek
  ```

- **`.env` dosyasını kimseyle paylaşmayın;** veritabanı şifresi içinde.
- **Sağlık kontrolü:** `https://erp.firmaniz.com/api/saglik` adresi `{"durum":"ok"}` döner. Ücretsiz izleme servisleri (ör. UptimeRobot) bu adrese bakarak sunucu düşerse size e-posta atabilir.
- **Telefon:** Aynı adresi telefonda açıp "Ana ekrana ekle" deyin. İnternet kesilince çevrimdışı kayıt, bağlantı gelince eşitleme aynen çalışır.
- **Birden fazla müşteri:** Her müşteriye ayrı bir sunucu ya da aynı sunucuda ayrı bir klasör (`/opt/kalibre-firmaA`) kurulur. Aynı sunucuda ikinci kurulum için 80/443 portları paylaşılamadığından tek bir Caddy ile yönlendirme gerekir; bu kurulum ayrıca yapılandırılmalıdır.
