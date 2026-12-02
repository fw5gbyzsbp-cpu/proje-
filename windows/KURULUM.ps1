# İnşaat ERP — Windows kurulumu (bir kez). KURULUM.bat dosyasına çift tıklayın.
# Node.js ve PostgreSQL 16'yı winget ile kurar, veritabanını hazırlar,
# demo veriyi ve lisansı oluşturur, uygulamayı açar.
$ErrorActionPreference = "Stop"
[Console]::OutputEncoding = [Text.Encoding]::UTF8
Set-Location (Split-Path -Parent $PSScriptRoot)
$PROJE = (Get-Location).Path
$PG_SUPER_SIFRE = "erp_kurulum_2026"  # yalnizca yukleyici icin; uygulama kendi veritabanini kullanir

function Adim($m) { Write-Host ""; Write-Host ">> $m" -ForegroundColor Cyan }
function Tamam($m) { Write-Host "OK  $m" -ForegroundColor Green }
function Hata($m) { Write-Host ""; Write-Host "HATA: $m" -ForegroundColor Red; Read-Host "Kapatmak icin Enter"; exit 1 }
function YolYenile { $env:Path = [Environment]::GetEnvironmentVariable("Path","Machine") + ";" + [Environment]::GetEnvironmentVariable("Path","User") }
function Calistir($dosya, $argumanlar) {
  & $dosya @argumanlar
  if ($LASTEXITCODE -ne 0) { Hata "$dosya $($argumanlar -join ' ') basarisiz (kod $LASTEXITCODE)" }
}

if ($PROJE -like "*\AppData\Local\Temp\*" -or $PROJE -like "*.zip*") {
  Hata "Zip dosyasinin ICINDEN calistiriyorsunuz. Zip'e sag tiklayin -> 'Tumunu ayikla' -> acilan klasordeki windows\KURULUM.bat"
}

Adim "1/7 winget kontrol ediliyor"
if (-not (Get-Command winget -ErrorAction SilentlyContinue)) {
  Hata "winget bulunamadi. Microsoft Store'dan 'Uygulama Yukleyicisi' (App Installer) uygulamasini guncelleyip tekrar deneyin."
}
Tamam "winget hazir"

Adim "2/7 Node.js kuruluyor (yonetici izni sorulursa EVET deyin)"
YolYenile
if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
  # Proje Node 22 ile test edildi; bulunamazsa LTS kurulur
  winget install -e --id OpenJS.NodeJS.22 --accept-source-agreements --accept-package-agreements --silent
  if ($LASTEXITCODE -ne 0) { winget install -e --id OpenJS.NodeJS.LTS --accept-source-agreements --accept-package-agreements --silent }
  YolYenile
}
if (-not (Get-Command node -ErrorAction SilentlyContinue)) { Hata "Node.js kurulamadi. Bilgisayari yeniden baslatip tekrar deneyin." }
Tamam "Node $(node -v)"

Adim "3/7 PostgreSQL 16 kuruluyor (birkac dakika surebilir)"
# Not: PostgreSQL'in Windows yukleyicisi Turkce sistemlerde veritabanini olustururken
# hata verebiliyor (Turkce i/I harfi). Bu yuzden yalnizca programin dosyalarini kullanip
# veritabanini kendimiz, dilden bagimsiz (locale C, UTF8) olusturuyoruz.
$PGBIN = "C:\Program Files\PostgreSQL\16\bin"
if (-not (Test-Path "$PGBIN\initdb.exe")) {
  winget install -e --id PostgreSQL.PostgreSQL.16 --accept-source-agreements --accept-package-agreements `
    --override "--mode unattended --unattendedmodeui minimal --superpassword $PG_SUPER_SIFRE --serverport 5432 --locale C --disable-components stackbuilder"
}
if (-not (Test-Path "$PGBIN\initdb.exe")) { Hata "PostgreSQL programi kurulamadi ($PGBIN\initdb.exe yok)." }
$env:Path = "$PGBIN;$env:Path"
Tamam "PostgreSQL programi hazir"

Adim "4/7 Veritabani hazirlaniyor"
$PGDATA = "$env:PUBLIC\InsaatERP\veritabani"
$PGPORT = "5433"
if (-not (Test-Path "$PGDATA\PG_VERSION")) {
  New-Item -ItemType Directory -Force -Path (Split-Path $PGDATA) | Out-Null
  $pw = Join-Path $env:TEMP "erp_pw.txt"
  [IO.File]::WriteAllText($pw, "erp")
  Calistir "$PGBIN\initdb.exe" @("-D", $PGDATA, "-U", "erp", "--pwfile=$pw", "-A", "scram-sha-256", "-E", "UTF8", "--locale=C", "--no-instructions")
  Remove-Item $pw -ErrorAction SilentlyContinue
}
& "$PGBIN\pg_ctl.exe" -D $PGDATA status *> $null
if ($LASTEXITCODE -ne 0) {
  Calistir "$PGBIN\pg_ctl.exe" @("-D", $PGDATA, "-o", "-p $PGPORT", "-l", "$PGDATA\sunucu.log", "-w", "start")
}
$env:PGPASSWORD = "erp"
$db = & "$PGBIN\psql.exe" -h localhost -p $PGPORT -U erp -d postgres -tAc "SELECT 1 FROM pg_database WHERE datname='insaat_erp'"
if ($LASTEXITCODE -ne 0) { Hata "Veritabanina baglanilamadi. Ayrinti: $PGDATA\sunucu.log" }
if ("$db".Trim() -ne "1") { Calistir "$PGBIN\createdb.exe" @("-h", "localhost", "-p", $PGPORT, "-U", "erp", "insaat_erp") }
Remove-Item Env:PGPASSWORD
# .env: bu veritabanini kullan
if (-not (Test-Path ".env")) { Copy-Item ".env.example" ".env" }
$envIcerik = (Get-Content ".env" -Raw) -replace 'DATABASE_URL=.*', "DATABASE_URL=`"postgresql://erp:erp@localhost:$PGPORT/insaat_erp`""
[IO.File]::WriteAllText((Join-Path $PROJE ".env"), $envIcerik)
Tamam "Veritabani hazir ($PGDATA, port $PGPORT)"

Adim "5/7 Uygulama paketleri kuruluyor (birkac dakika)"
Calistir "npm.cmd" @("install","--no-fund","--no-audit")
Calistir "npx.cmd" @("prisma","generate")
Tamam "Paketler kuruldu"

Adim "6/7 Tablolar, demo veri ve lisans"
Calistir "npx.cmd" @("prisma","migrate","deploy")
Calistir "npm.cmd" @("run","seed","--","--demo")
if (-not (Test-Path "keys\lisans_private.pem")) { Calistir "npm.cmd" @("run","lisans:anahtar") }
$lic = Get-ChildItem "lisanslar\*.lic" -ErrorAction SilentlyContinue | Select-Object -First 1
if (-not $lic) {
  Calistir "npm.cmd" @("run","lisans:uret","--","--musteri","Demo Insaat","--kullanici","10","--oturum","5","--gun","365")
  $lic = Get-ChildItem "lisanslar\*.lic" | Select-Object -First 1
}
Tamam "Lisans dosyasi: $($lic.FullName)"

Adim "7/7 Uygulama baslatiliyor"
Write-Host ""
Write-Host "  Tarayicida acilacak:  http://localhost:3000" -ForegroundColor Yellow
Write-Host "  Giris:                admin@firma.local  /  Admin12345" -ForegroundColor Yellow
Write-Host "  Ilk is:               Yonetim -> Lisans -> su dosyayi yukleyin:" -ForegroundColor Yellow
Write-Host "                        $($lic.FullName)" -ForegroundColor Yellow
Write-Host ""
Write-Host "  ! keys\lisans_private.pem dosyasini yedekleyin (musteri lisanslarini bu imzalar)."
Write-Host "  Durdurmak icin bu pencereyi kapatin. Sonraki seferlerde BASLAT.bat yeterli."
Write-Host ""
Start-Process explorer.exe (Join-Path $PROJE "lisanslar")
Start-Job { Start-Sleep 10; Start-Process "http://localhost:3000" } | Out-Null
& npm.cmd run dev
