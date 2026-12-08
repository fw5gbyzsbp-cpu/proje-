# İnşaat ERP — TELEFONDA (iPhone / Android) DENEME
# Uygulamayı üretim modunda başlatır ve Cloudflare'in ücretsiz hızlı tüneliyle
# geçici bir https:// adresi açar. Telefon bu adresten girip uygulamayı ana ekrana kurabilir.
# Bu pencere açık kaldığı sürece çalışır. Önce KURULUM.bat bir kez çalıştırılmış olmalı.
$ErrorActionPreference = "Stop"
[Console]::OutputEncoding = [Text.Encoding]::UTF8
Set-Location (Split-Path -Parent $PSScriptRoot)
$PROJE = (Get-Location).Path
$env:Path = [Environment]::GetEnvironmentVariable("Path","Machine") + ";" + [Environment]::GetEnvironmentVariable("Path","User")

function Adim($m) { Write-Host ""; Write-Host ">> $m" -ForegroundColor Cyan }
function Hata($m) { Write-Host ""; Write-Host "HATA: $m" -ForegroundColor Red; Read-Host "Kapatmak icin Enter"; exit 1 }

if (-not (Test-Path ".env")) { Hata "Once windows\KURULUM.bat dosyasini calistirin." }

Adim "1/5 Veritabani baslatiliyor"
$PGBIN = "C:\Program Files\PostgreSQL\16\bin"
$PGDATA = "$env:PUBLIC\InsaatERP\veritabani"
# Veritabani zaten calisiyorsa (onceki pencereden kalmis olabilir) dokunma
& "$PGBIN\pg_isready.exe" -h localhost -p 5433 -t 3 *> $null
if ($LASTEXITCODE -ne 0) {
  & "$PGBIN\pg_ctl.exe" -D $PGDATA status *> $null
  if ($LASTEXITCODE -ne 0) {
    # Bilgisayar duzgun kapanmadiysa eski kilit dosyasi kalir ve sunucu acilmaz: temizle
    $kilit = Join-Path $PGDATA "postmaster.pid"
    if (Test-Path $kilit) {
      $eskiPid = (Get-Content $kilit -TotalCount 1).Trim()
      $calisan = Get-Process -Id $eskiPid -ErrorAction SilentlyContinue
      if (-not $calisan -or $calisan.ProcessName -ne "postgres") { Remove-Item $kilit -Force -ErrorAction SilentlyContinue }
    }
    & "$PGBIN\pg_ctl.exe" -D $PGDATA -o "-p 5433" -l "$PGDATA\sunucu.log" -w -t 40 start
    if ($LASTEXITCODE -ne 0) {
      Write-Host ""
      Write-Host "Veritabani baslatilamadi. Kayit dosyasinin son satirlari ($PGDATA\sunucu.log):" -ForegroundColor Red
      Get-Content "$PGDATA\sunucu.log" -Tail 15 -ErrorAction SilentlyContinue | ForEach-Object { Write-Host "  $_" -ForegroundColor Yellow }
      Write-Host ""
      Write-Host "Bu ekranin goruntusunu gonderin." -ForegroundColor Red
      Read-Host "Kapatmak icin Enter"
      exit 1
    }
  }
}
if ($LASTEXITCODE -ne 0) { Hata "Veritabani baslamadi. Ayrinti: $PGDATA\sunucu.log" }

Adim "2/5 Cloudflare tunel araci kontrol ediliyor"
function Bul-Cloudflared {
  $c = Get-Command cloudflared -ErrorAction SilentlyContinue
  if ($c) { return $c.Source }
  foreach ($y in @("C:\Program Files (x86)\cloudflared\cloudflared.exe", "C:\Program Files\cloudflared\cloudflared.exe")) { if (Test-Path $y) { return $y } }
  return $null
}
$CF = Bul-Cloudflared
if (-not $CF) {
  Write-Host "cloudflared kuruluyor (yonetici izni sorulursa EVET deyin)..."
  winget install -e --id Cloudflare.cloudflared --accept-source-agreements --accept-package-agreements --silent
  $env:Path = [Environment]::GetEnvironmentVariable("Path","Machine") + ";" + [Environment]::GetEnvironmentVariable("Path","User")
  $CF = Bul-Cloudflared
}
if (-not $CF) { Hata "cloudflared kurulamadi. Bilgisayari yeniden baslatip tekrar deneyin." }

Adim "3/5 Uygulama derleniyor (ilk seferde 1-3 dakika)"
& npx.cmd prisma migrate deploy
if ($LASTEXITCODE -ne 0) { Hata "Veritabani guncellenemedi." }
& npm.cmd run build
if ($LASTEXITCODE -ne 0) { Hata "Derleme basarisiz." }

Adim "4/5 Uygulama baslatiliyor"
# Telefon icin uretim sunucusu kendi bos portunda calisir (BASLAT acik olsa da olur)
$UPORT = $null
foreach ($p in 3100..3105) { if (-not (Get-NetTCPConnection -LocalPort $p -State Listen -ErrorAction SilentlyContinue)) { $UPORT = "$p"; break } }
if (-not $UPORT) { Hata "3100-3105 portlarinin hepsi dolu. Bilgisayari yeniden baslatip tekrar deneyin." }
$env:PORT = $UPORT
$sunucu = Start-Process -FilePath "npm.cmd" -ArgumentList "start" -PassThru -WindowStyle Minimized
$hazir = $false
for ($i = 0; $i -lt 60; $i++) {
  try { Invoke-WebRequest -Uri "http://localhost:$UPORT/giris" -UseBasicParsing -TimeoutSec 2 | Out-Null; $hazir = $true; break } catch { Start-Sleep 1 }
}
if (-not $hazir) { Stop-Process -Id $sunucu.Id -Force -ErrorAction SilentlyContinue; Hata "Uygulama baslamadi." }

Adim "5/5 Guvenli (https) adres aliniyor"
$log = Join-Path $env:TEMP "insaat-erp-tunel.log"
Remove-Item $log -ErrorAction SilentlyContinue
$tunel = Start-Process -FilePath $CF -ArgumentList "tunnel", "--no-autoupdate", "--url", "http://localhost:$UPORT" -PassThru -WindowStyle Hidden -RedirectStandardError $log
$adres = $null
for ($i = 0; $i -lt 60 -and -not $adres; $i++) {
  Start-Sleep 1
  if (Test-Path $log) { $m = Select-String -Path $log -Pattern "https://[a-z0-9-]+\.trycloudflare\.com" | Select-Object -First 1; if ($m) { $adres = $m.Matches[0].Value } }
}
if (-not $adres) {
  Stop-Process -Id $tunel.Id, $sunucu.Id -Force -ErrorAction SilentlyContinue
  Hata "Tunel adresi alinamadi. Internet baglantinizi kontrol edin. Ayrinti: $log"
}

Write-Host ""
Write-Host "============================================================" -ForegroundColor Green
Write-Host "  TELEFONDA BU ADRESI ACIN:" -ForegroundColor Green
Write-Host ""
Write-Host "  $adres" -ForegroundColor Yellow
Write-Host ""
Write-Host "  iPhone: Safari ile acin -> Paylas -> Ana Ekrana Ekle" -ForegroundColor Green
Write-Host "  Android: Chrome ile acin -> menu -> Uygulamayi yukle" -ForegroundColor Green
Write-Host "============================================================" -ForegroundColor Green
Write-Host ""
Write-Host "Telefon kamerasiyla okutabileceginiz karekod:" -ForegroundColor Cyan
& npx.cmd --yes qrcode-terminal@0.12.0 $adres 2>$null
Set-Content -Path (Join-Path $PROJE "TELEFON-ADRESI.txt") -Value $adres
Start-Process $adres
Write-Host ""
Write-Host "UYARI: Bu adresi bilen herkes giris sayfasini gorebilir. admin sifresini degistirin." -ForegroundColor Red
Write-Host "Adres her baslatmada degisir. Bilgisayar uyku moduna gecerse baglanti kopar."
Write-Host ""
Read-Host "Durdurmak icin bu pencerede Enter'a basin"
Stop-Process -Id $tunel.Id, $sunucu.Id -Force -ErrorAction SilentlyContinue
Get-CimInstance Win32_Process -Filter "Name='node.exe'" | Where-Object { $_.CommandLine -like "*next*start*" } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
