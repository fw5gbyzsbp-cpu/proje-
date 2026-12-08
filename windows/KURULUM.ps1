# İnşaat ERP — Windows kurulumu (bir kez). KURULUM.bat dosyasına çift tıklayın.
# Node.js ve PostgreSQL 16'yı winget ile kurar, veritabanını hazırlar,
# demo veriyi ve lisansı oluşturur, uygulamayı açar.
$ErrorActionPreference = "Stop"
[Console]::OutputEncoding = [Text.Encoding]::UTF8
Set-Location (Split-Path -Parent $PSScriptRoot)
$PROJE = (Get-Location).Path
$PG_SUPER_SIFRE = "erp_kurulum_2026"  # yalnizca yukleyici icin; uygulama kendi veritabanini kullanir

# --- Uygulamayi tarayici sekmesi yerine kendi penceresinde ac (Edge/Chrome uygulama modu) ---
$UygulamaAcBlok = {
  param($url)
  $adaylar = @(
    "${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe",
    "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe",
    "$env:ProgramFiles\Google\Chrome\Application\chrome.exe",
    "${env:ProgramFiles(x86)}\Google\Chrome\Application\chrome.exe",
    "$env:LOCALAPPDATA\Google\Chrome\Application\chrome.exe"
  )
  $exe = $adaylar | Where-Object { $_ -and (Test-Path $_) } | Select-Object -First 1
  if ($exe) { Start-Process $exe -ArgumentList "--app=$url", "--window-size=1366,860" } else { Start-Process $url }
}
function Adim($m) { Write-Host ""; Write-Host ">> $m" -ForegroundColor Cyan }
function Tamam($m) { Write-Host "OK  $m" -ForegroundColor Green }
function Hata($m) { Write-Host ""; Write-Host "HATA: $m" -ForegroundColor Red; Read-Host "Kapatmak icin Enter"; exit 1 }
# --- Port: uygulama zaten açıksa onu kullan, 3000 doluysa sonraki boş port ---
function Bizim-Uygulama($p) {
  try { $r = Invoke-WebRequest -Uri "http://localhost:$p/manifest.webmanifest" -UseBasicParsing -TimeoutSec 3; return ($r.Content -match "Kalibre|İnşaat ERP") } catch { return $false }
}
function Port-Bos($p) { -not (Get-NetTCPConnection -LocalPort $p -State Listen -ErrorAction SilentlyContinue) }
function Uygulama-Portu {
  foreach ($p in 3000..3010) { if (Bizim-Uygulama $p) { return "ACIK:$p" } }
  foreach ($p in 3000..3010) { if (Port-Bos $p) { return "$p" } }
  return "DOLU"
}
function YolYenile { $env:Path = [Environment]::GetEnvironmentVariable("Path","Machine") + ";" + [Environment]::GetEnvironmentVariable("Path","User") }
function Calistir($dosya, $argumanlar) {
  & $dosya @argumanlar
  if ($LASTEXITCODE -ne 0) { Hata "$dosya $($argumanlar -join ' ') basarisiz (kod $LASTEXITCODE)" }
}

if ($PROJE -like "*\AppData\Local\Temp\*" -or $PROJE -like "*.zip*") {
  Hata "Zip dosyasinin ICINDEN calistiriyorsunuz. Zip'e sag tiklayin -> 'Tumunu ayikla' -> acilan klasordeki windows\KURULUM.bat"
}

# WhatsApp/e-posta/internetten gelen dosyalardaki "indirildi" isaretini kaldir
Get-ChildItem -LiteralPath $PROJE -Force -ErrorAction SilentlyContinue | Where-Object { $_.Name -notin @("node_modules",".next") } | ForEach-Object { if ($_.PSIsContainer) { Get-ChildItem -LiteralPath $_.FullName -Recurse -File -ErrorAction SilentlyContinue } else { $_ } } | Unblock-File -ErrorAction SilentlyContinue

if ($PROJE -like "*\OneDrive*") {
  Write-Host ""
  Write-Host "UYARI: Program OneDrive klasorunde ($PROJE)." -ForegroundColor Yellow
  Write-Host "OneDrive binlerce dosyayi buluta yuklemeye calisir; kurulum yavaslar ve hata verebilir." -ForegroundColor Yellow
  Write-Host "Onerilen: klasoru C:\InsaatERP altina tasiyip WINDOWS-KURULUM.bat'i oradan calistirmak." -ForegroundColor Yellow
  Write-Host "Yine de devam etmek icin Enter'a basin." -ForegroundColor Yellow
  Read-Host | Out-Null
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
# Veritabani zaten calisiyorsa (onceki pencereden kalmis olabilir) dokunma
& "$PGBIN\pg_isready.exe" -h localhost -p $PGPORT -t 3 *> $null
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
    & "$PGBIN\pg_ctl.exe" -D $PGDATA -o "-p $PGPORT" -l "$PGDATA\sunucu.log" -w -t 40 start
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
# Internet anlik koparsa (DNS / EAI_AGAIN) 4 kez dene
function Tekrar-Dene($ad, $dosya, $argumanlar) {
  for ($i = 1; $i -le 4; $i++) {
    & $dosya @argumanlar
    if ($LASTEXITCODE -eq 0) { return }
    if ($i -lt 4) {
      Write-Host ""
      Write-Host "$ad basarisiz (deneme $i/4). Internet baglantisi kontrol ediliyor, 15 sn sonra tekrar denenecek..." -ForegroundColor Yellow
      Start-Sleep 15
    }
  }
  Hata "$ad 4 denemede de basarisiz. Internet baglantinizi kontrol edin (Wi-Fi / modem), sonra WINDOWS-KURULUM.bat'i tekrar calistirin."
}
Tekrar-Dene "Paket indirme" "npm.cmd" @("install","--no-fund","--no-audit")
Tekrar-Dene "Prisma bileseni indirme" "npx.cmd" @("prisma","generate")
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
Write-Host "  Tarayicida acilacak:  http://localhost:3000 (doluysa sonraki bos port)" -ForegroundColor Yellow
Write-Host "  Giris:                admin@firma.local  /  Admin12345" -ForegroundColor Yellow
Write-Host "  Ilk is:               Yonetim -> Lisans -> su dosyayi yukleyin:" -ForegroundColor Yellow
Write-Host "                        $($lic.FullName)" -ForegroundColor Yellow
Write-Host ""
Write-Host "  ! keys\lisans_private.pem dosyasini yedekleyin (musteri lisanslarini bu imzalar)."
Write-Host "  Durdurmak icin bu pencereyi kapatin. Sonraki seferlerde BASLAT.bat yeterli."
Write-Host ""
$PS = Uygulama-Portu
if ($PS -eq "DOLU") { Hata "3000-3010 arasi portlarin hepsi dolu. Bilgisayari yeniden baslatip tekrar deneyin." }
if ($PS -like "ACIK:*") {
  $p = $PS.Substring(5)
  Write-Host "Uygulama zaten calisiyor: http://localhost:$p" -ForegroundColor Green
  & $UygulamaAcBlok "http://localhost:$p"
  Read-Host "Kapatmak icin Enter"
  exit 0
}
$UPORT = $PS
if ($UPORT -ne "3000") { Write-Host "Not: 3000 portu baska bir programda; uygulama http://localhost:$UPORT adresinde acilacak." -ForegroundColor Yellow }
# --- Masaustune "Insaat ERP" simgesi ---
try {
  $masaustu = [Environment]::GetFolderPath("Desktop")
  $ws = New-Object -ComObject WScript.Shell
  Remove-Item -LiteralPath (Join-Path $masaustu "İnşaat ERP.lnk") -ErrorAction SilentlyContinue
  $k = $ws.CreateShortcut((Join-Path $masaustu "Kalibre.lnk"))
  $k.TargetPath = "$env:SystemRoot\System32\WindowsPowerShell\v1.0\powershell.exe"
  $k.Arguments = "-NoProfile -ExecutionPolicy Bypass -WindowStyle Minimized -File `"$PROJE\windows\BASLAT.ps1`""
  $k.WorkingDirectory = $PROJE
  $k.IconLocation = "$PROJE\windows\ikon.ico"
  $k.Description = "Kalibre İnşaat Yönetim Sistemi"
  $k.Save()
  Tamam "Masaustune 'Kalibre' simgesi eklendi"
} catch { Write-Host "Not: masaustu simgesi olusturulamadi ($_)" -ForegroundColor Yellow }
Start-Process explorer.exe (Join-Path $PROJE "lisanslar")
Start-Job -ArgumentList "http://localhost:$UPORT" -ScriptBlock $UygulamaAcBlok -InitializationScript { Start-Sleep 10 } | Out-Null
& npm.cmd run dev -- -p $UPORT
