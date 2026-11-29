$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot
if (-not (Get-Command node -ErrorAction SilentlyContinue)) { throw 'Instala Node.js 20.18 o superior.' }
Write-Host 'EcoCiclo REP - modo demo (memoria, no Oracle)' -ForegroundColor Cyan
Write-Host 'Abre http://127.0.0.1:5175/ cuando el servidor este listo.'
node server/index.mjs --demo
if ($LASTEXITCODE -ne 0) { throw "El servidor finalizo con codigo $LASTEXITCODE" }
