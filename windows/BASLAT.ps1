# İnşaat ERP — uygulamayı başlatır (kurulumdan sonra)
[Console]::OutputEncoding = [Text.Encoding]::UTF8
Set-Location (Split-Path -Parent $PSScriptRoot)
$env:Path = [Environment]::GetEnvironmentVariable("Path","Machine") + ";" + [Environment]::GetEnvironmentVariable("Path","User")
Start-Service postgresql-x64-16 -ErrorAction SilentlyContinue
Write-Host "http://localhost:3000 aciliyor... (durdurmak icin bu pencereyi kapatin)" -ForegroundColor Cyan
Start-Job { Start-Sleep 8; Start-Process "http://localhost:3000" } | Out-Null
& npm.cmd run dev
