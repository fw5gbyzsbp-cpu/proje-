# İnşaat ERP — uygulamayı başlatır (kurulumdan sonra)
[Console]::OutputEncoding = [Text.Encoding]::UTF8
Set-Location (Split-Path -Parent $PSScriptRoot)
$env:Path = [Environment]::GetEnvironmentVariable("Path","Machine") + ";" + [Environment]::GetEnvironmentVariable("Path","User")
$PGBIN = "C:\Program Files\PostgreSQL\16\bin"
$PGDATA = "$env:PUBLIC\InsaatERP\veritabani"
& "$PGBIN\pg_ctl.exe" -D $PGDATA status *> $null
if ($LASTEXITCODE -ne 0) { & "$PGBIN\pg_ctl.exe" -D $PGDATA -o "-p 5433" -l "$PGDATA\sunucu.log" -w start }
Write-Host "http://localhost:3000 aciliyor... (durdurmak icin bu pencereyi kapatin)" -ForegroundColor Cyan
Start-Job { Start-Sleep 8; Start-Process "http://localhost:3000" } | Out-Null
& npm.cmd run dev
