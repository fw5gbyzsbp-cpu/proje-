# İnşaat ERP — uygulamayı başlatır (kurulumdan sonra)
[Console]::OutputEncoding = [Text.Encoding]::UTF8
Set-Location (Split-Path -Parent $PSScriptRoot)
$env:Path = [Environment]::GetEnvironmentVariable("Path","Machine") + ";" + [Environment]::GetEnvironmentVariable("Path","User")
$PGBIN = "C:\Program Files\PostgreSQL\16\bin"
$PGDATA = "$env:PUBLIC\InsaatERP\veritabani"
& "$PGBIN\pg_ctl.exe" -D $PGDATA status *> $null
if ($LASTEXITCODE -ne 0) { & "$PGBIN\pg_ctl.exe" -D $PGDATA -o "-p 5433" -l "$PGDATA\sunucu.log" -w start }
function Hata($m) { Write-Host "HATA: $m" -ForegroundColor Red; Read-Host "Kapatmak icin Enter"; exit 1 }
# --- Port: uygulama zaten açıksa onu kullan, 3000 doluysa sonraki boş port ---
function Bizim-Uygulama($p) {
  try { $r = Invoke-WebRequest -Uri "http://localhost:$p/manifest.webmanifest" -UseBasicParsing -TimeoutSec 3; return ($r.Content -match "İnşaat ERP") } catch { return $false }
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
  Start-Process "http://localhost:$p"
  Read-Host "Kapatmak icin Enter"
  exit 0
}
$UPORT = $PS
if ($UPORT -ne "3000") { Write-Host "Not: 3000 portu baska bir programda; uygulama http://localhost:$UPORT adresinde acilacak." -ForegroundColor Yellow }
& npx.cmd prisma migrate deploy | Out-Null
Write-Host "http://localhost:$UPORT aciliyor... (durdurmak icin bu pencereyi kapatin)" -ForegroundColor Cyan
Start-Job -ArgumentList $UPORT { param($p) Start-Sleep 8; Start-Process "http://localhost:$p" } | Out-Null
& npm.cmd run dev -- -p $UPORT
