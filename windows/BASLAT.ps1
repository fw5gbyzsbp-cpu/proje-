# İnşaat ERP — uygulamayı başlatır (kurulumdan sonra)
[Console]::OutputEncoding = [Text.Encoding]::UTF8
Set-Location (Split-Path -Parent $PSScriptRoot)
$env:Path = [Environment]::GetEnvironmentVariable("Path","Machine") + ";" + [Environment]::GetEnvironmentVariable("Path","User")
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
function Hata($m) { Write-Host "HATA: $m" -ForegroundColor Red; Read-Host "Kapatmak icin Enter"; exit 1 }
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
$PS = Uygulama-Portu
if ($PS -eq "DOLU") { Hata "3000-3010 arasi portlarin hepsi dolu. Bilgisayari yeniden baslatip tekrar deneyin." }
if ($PS -like "ACIK:*") {
  $p = $PS.Substring(5)
  Write-Host "Uygulama zaten calisiyor: http://localhost:$p" -ForegroundColor Green
  & $UygulamaAcBlok "http://localhost:$p"
  Start-Sleep 2
  exit 0
}
$UPORT = $PS
if ($UPORT -ne "3000") { Write-Host "Not: 3000 portu baska bir programda; uygulama http://localhost:$UPORT adresinde acilacak." -ForegroundColor Yellow }
& npx.cmd prisma migrate deploy | Out-Null
Write-Host "http://localhost:$UPORT aciliyor... (BU PENCEREYI KAPATMAYIN, kucultebilirsiniz; kapatirsaniz program durur)" -ForegroundColor Cyan
Start-Job -ArgumentList "http://localhost:$UPORT" -ScriptBlock $UygulamaAcBlok -InitializationScript { Start-Sleep 8 } | Out-Null
& npm.cmd run dev -- -p $UPORT
