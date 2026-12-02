# İnşaat ERP — Windows kurulumu (bir kez). KURULUM.bat dosyasına çift tıklayın.
# Node.js ve PostgreSQL 16'yı winget ile kurar, veritabanını hazırlar,
# demo veriyi ve lisansı oluşturur, uygulamayı açar.
$ErrorActionPreference = "Stop"
[Console]::OutputEncoding = [Text.Encoding]::UTF8
Set-Location (Split-Path -Parent $PSScriptRoot)
$PROJE = (Get-Location).Path
$PG_SUPER_SIFRE = "erp_kurulum_2026"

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
$PGBIN = "C:\Program Files\PostgreSQL\16\bin"
if (-not (Test-Path "$PGBIN\psql.exe")) {
  winget install -e --id PostgreSQL.PostgreSQL.16 --accept-source-agreements --accept-package-agreements `
    --override "--mode unattended --unattendedmodeui minimal --superpassword $PG_SUPER_SIFRE --serverport 5432 --servicename postgresql-x64-16"
}
if (-not (Test-Path "$PGBIN\psql.exe")) { Hata "PostgreSQL kurulamadi." }
$env:Path = "$PGBIN;$env:Path"
Start-Service postgresql-x64-16 -ErrorAction SilentlyContinue
Tamam "PostgreSQL hazir"

Adim "4/7 Veritabani hazirlaniyor"
$env:PGPASSWORD = $PG_SUPER_SIFRE
$hazir = $false
for ($i = 0; $i -lt 30; $i++) { & "$PGBIN\pg_isready.exe" -h localhost -q; if ($LASTEXITCODE -eq 0) { $hazir = $true; break }; Start-Sleep 1 }
if (-not $hazir) { Hata "Veritabani sunucusu baslamadi." }
$rol = & "$PGBIN\psql.exe" -h localhost -U postgres -d postgres -tAc "SELECT 1 FROM pg_roles WHERE rolname='erp'"
if ($LASTEXITCODE -ne 0) { Hata "Veritabanina baglanilamadi. Daha once farkli sifreyle PostgreSQL kurulmus olabilir; bize yazin." }
if ("$rol".Trim() -ne "1") { Calistir "$PGBIN\psql.exe" @("-h","localhost","-U","postgres","-d","postgres","-c","CREATE USER erp WITH PASSWORD 'erp' CREATEDB;") }
$db = & "$PGBIN\psql.exe" -h localhost -U postgres -d postgres -tAc "SELECT 1 FROM pg_database WHERE datname='insaat_erp'"
if ("$db".Trim() -ne "1") { Calistir "$PGBIN\createdb.exe" @("-h","localhost","-U","postgres","-O","erp","insaat_erp") }
Remove-Item Env:PGPASSWORD
Tamam "Veritabani hazir"

Adim "5/7 Uygulama paketleri kuruluyor (birkac dakika)"
if (-not (Test-Path ".env")) { Copy-Item ".env.example" ".env" }
Calistir "npm.cmd" @("install","--no-fund","--no-audit")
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
