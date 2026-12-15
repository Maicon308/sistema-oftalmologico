$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path -Parent $PSScriptRoot
Set-Location -LiteralPath $projectRoot

if (-not (Test-Path -LiteralPath '.env')) {
    Copy-Item -LiteralPath '.env.example' -Destination '.env'
}
if (-not (Test-Path -LiteralPath '.venv\Scripts\python.exe')) {
    python -m venv .venv
    if ($LASTEXITCODE -ne 0) { throw 'Falha ao criar ambiente Python.' }
}
& '.\.venv\Scripts\python.exe' -m pip install -r backend\requirements.txt
if ($LASTEXITCODE -ne 0) { throw 'Falha ao instalar dependências Python.' }
Push-Location -LiteralPath frontend
try {
    npm.cmd ci
    if ($LASTEXITCODE -ne 0) { throw 'Falha ao instalar dependências React.' }
} finally { Pop-Location }
& '.\.venv\Scripts\python.exe' backend\manage.py migrate
if ($LASTEXITCODE -ne 0) { throw 'Falha nas migrações.' }
& '.\.venv\Scripts\python.exe' backend\manage.py seed_demo
if ($LASTEXITCODE -ne 0) { throw 'Demonstração desativada. Revise .env ou inicie manualmente.' }

New-Item -ItemType Directory -Path '.runtime' -Force | Out-Null
foreach ($port in @(8017, 5173)) {
    $listener = Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue
    if ($listener) { throw "A porta $port já está em uso. Se o Íris já estiver iniciado, abra http://127.0.0.1:5173. Nenhum processo foi encerrado." }
}
$backendProcess = Start-Process -FilePath "$projectRoot\.venv\Scripts\python.exe" -ArgumentList @('backend\manage.py', 'runserver', '127.0.0.1:8017', '--noreload') -WorkingDirectory $projectRoot -WindowStyle Hidden -PassThru -RedirectStandardOutput "$projectRoot\.runtime\backend.log" -RedirectStandardError "$projectRoot\.runtime\backend-error.log"
$frontendProcess = Start-Process -FilePath (Get-Command node.exe).Source -ArgumentList @('node_modules/vite/bin/vite.js','--host','127.0.0.1') -WorkingDirectory "$projectRoot\frontend" -WindowStyle Hidden -PassThru -RedirectStandardOutput "$projectRoot\.runtime\frontend.log" -RedirectStandardError "$projectRoot\.runtime\frontend-error.log"
@{ backend = $backendProcess.Id; frontend = $frontendProcess.Id; backendStart = $backendProcess.StartTime.ToUniversalTime().ToString('o'); frontendStart = $frontendProcess.StartTime.ToUniversalTime().ToString('o') } | ConvertTo-Json | Set-Content -LiteralPath '.runtime\processes.json'
Write-Host 'Íris iniciando em http://127.0.0.1:5173. Logs em .runtime. Use scripts/stop-dev.ps1 para encerrar estes processos.'
