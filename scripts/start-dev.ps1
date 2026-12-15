param([switch]$OpenBrowser)

$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path -Parent $PSScriptRoot
$runtimePath = Join-Path $projectRoot '.runtime'
$pythonPath = Join-Path $projectRoot '.venv\Scripts\python.exe'
$frontendPath = Join-Path $projectRoot 'frontend'
$siteUrl = 'http://127.0.0.1:5173'
Set-Location -LiteralPath $projectRoot

function Get-LocalResponse([string]$Url) {
    try {
        return Invoke-WebRequest -Uri $Url -UseBasicParsing -TimeoutSec 3 -ErrorAction Stop
    } catch { return $null }
}

function Test-IrisBackend {
    $response = Get-LocalResponse 'http://127.0.0.1:8017/api/health/'
    if (-not $response) { return $false }
    try { return (($response.Content | ConvertFrom-Json).service -eq 'iris-api') }
    catch { return $false }
}

function Test-IrisFrontend {
    $response = Get-LocalResponse $siteUrl
    return ($response -and $response.StatusCode -eq 200 -and $response.Content -match '/iris\.svg')
}

function Wait-ForService([string]$Name, [scriptblock]$Check, [System.Diagnostics.Process]$Process) {
    for ($attempt = 0; $attempt -lt 45; $attempt++) {
        if (& $Check) { return }
        if ($Process -and $Process.HasExited) {
            throw "O servico $Name encerrou antes de iniciar. Confira os logs em $runtimePath."
        }
        Start-Sleep -Milliseconds 500
    }
    throw "O servico $Name nao ficou pronto. Confira os logs em $runtimePath."
}

$backendReady = Test-IrisBackend
$frontendReady = Test-IrisFrontend
foreach ($service in @(@{ Port = 8017; Ready = $backendReady }, @{ Port = 5173; Ready = $frontendReady })) {
    if (-not $service.Ready -and (Get-NetTCPConnection -LocalPort $service.Port -State Listen -ErrorAction SilentlyContinue)) {
        throw "A porta $($service.Port) esta ocupada por outro servico. Nenhum processo foi encerrado."
    }
}

if ($backendReady -and $frontendReady) {
    Write-Host "Iris ja esta em execucao: $siteUrl"
    if ($OpenBrowser) { Start-Process -FilePath $siteUrl }
    exit 0
}

New-Item -ItemType Directory -Path $runtimePath -Force | Out-Null
if (-not (Test-Path -LiteralPath '.env')) {
    Copy-Item -LiteralPath '.env.example' -Destination '.env'
}

if (-not $backendReady) {
    $createdEnvironment = $false
    if (-not (Test-Path -LiteralPath $pythonPath)) {
        if (-not (Get-Command python.exe -ErrorAction SilentlyContinue)) { throw 'Instale Python 3.13 para iniciar o backend.' }
        python -m venv .venv
        if ($LASTEXITCODE -ne 0) { throw 'Falha ao criar o ambiente Python.' }
        $createdEnvironment = $true
    }
    $requirementsPath = Join-Path $projectRoot 'backend\requirements.txt'
    $backendStamp = Join-Path $runtimePath 'backend-dependencies.sha256'
    $requirementsHash = (Get-FileHash -LiteralPath $requirementsPath -Algorithm SHA256).Hash
    if ($createdEnvironment -or -not (Test-Path -LiteralPath $backendStamp) -or (Get-Content -LiteralPath $backendStamp -Raw).Trim() -ne $requirementsHash) {
        Write-Host 'Conferindo dependencias do backend...'
        & $pythonPath -m pip install -r $requirementsPath
        if ($LASTEXITCODE -ne 0) { throw 'Falha ao instalar dependencias Python. Verifique a conexao com a internet.' }
        Set-Content -LiteralPath $backendStamp -Value $requirementsHash -Encoding ASCII
    }
    & $pythonPath backend\manage.py migrate
    if ($LASTEXITCODE -ne 0) { throw 'Falha nas migracoes. Confira a configuracao de .env.' }
    $demoEnabled = & $pythonPath -c "import os,sys; sys.path.insert(0,'backend'); os.environ.setdefault('DJANGO_SETTINGS_MODULE','config.settings'); from django.conf import settings; print('yes' if settings.DEMO_MODE else 'no')"
    if ($LASTEXITCODE -ne 0) { throw 'Nao foi possivel carregar a configuracao Django.' }
    if ($demoEnabled -eq 'yes') {
        & $pythonPath backend\manage.py seed_demo
        if ($LASTEXITCODE -ne 0) { throw 'Falha ao preparar a demonstracao.' }
    }
}

if (-not $frontendReady) {
    if (-not (Get-Command node.exe -ErrorAction SilentlyContinue) -or -not (Get-Command npm.cmd -ErrorAction SilentlyContinue)) {
        throw 'Instale Node.js 24 LTS com npm para iniciar a interface.'
    }
    $frontendStamp = Join-Path $runtimePath 'frontend-dependencies.sha256'
    $lockHash = (Get-FileHash -LiteralPath "$frontendPath\package-lock.json" -Algorithm SHA256).Hash
    if (-not (Test-Path -LiteralPath "$frontendPath\node_modules\vite\bin\vite.js") -or -not (Test-Path -LiteralPath $frontendStamp) -or (Get-Content -LiteralPath $frontendStamp -Raw).Trim() -ne $lockHash) {
        Write-Host 'Conferindo dependencias da interface...'
        Push-Location -LiteralPath $frontendPath
        try {
            npm.cmd ci
            if ($LASTEXITCODE -ne 0) { throw 'Falha ao instalar dependencias React. Verifique a conexao com a internet.' }
        } finally { Pop-Location }
        Set-Content -LiteralPath $frontendStamp -Value $lockHash -Encoding ASCII
    }
}

$pidFile = Join-Path $runtimePath 'processes.json'
$processData = @{}
if (Test-Path -LiteralPath $pidFile) {
    $previous = Get-Content -LiteralPath $pidFile -Raw | ConvertFrom-Json
    foreach ($property in $previous.PSObject.Properties) { $processData[$property.Name] = $property.Value }
}

if (-not $backendReady) {
    Write-Host 'Iniciando API em http://127.0.0.1:8017...'
    $backendProcess = Start-Process -FilePath $pythonPath -ArgumentList @('backend\manage.py', 'runserver', '127.0.0.1:8017', '--noreload') -WorkingDirectory $projectRoot -WindowStyle Hidden -PassThru -RedirectStandardOutput "$runtimePath\backend.log" -RedirectStandardError "$runtimePath\backend-error.log"
    $processData.backend = $backendProcess.Id
    $processData.backendStart = $backendProcess.StartTime.ToUniversalTime().ToString('o')
    $processData | ConvertTo-Json | Set-Content -LiteralPath $pidFile
    Wait-ForService 'backend' { Test-IrisBackend } $backendProcess
}

if (-not $frontendReady) {
    Write-Host "Iniciando interface em $siteUrl..."
    $frontendProcess = Start-Process -FilePath (Get-Command node.exe).Source -ArgumentList @('node_modules/vite/bin/vite.js', '--host', '127.0.0.1') -WorkingDirectory $frontendPath -WindowStyle Hidden -PassThru -RedirectStandardOutput "$runtimePath\frontend.log" -RedirectStandardError "$runtimePath\frontend-error.log"
    $processData.frontend = $frontendProcess.Id
    $processData.frontendStart = $frontendProcess.StartTime.ToUniversalTime().ToString('o')
    $processData | ConvertTo-Json | Set-Content -LiteralPath $pidFile
    Wait-ForService 'frontend' { Test-IrisFrontend } $frontendProcess
}

$apiThroughFrontend = Get-LocalResponse "$siteUrl/api/health/"
if (-not $apiThroughFrontend -or ($apiThroughFrontend.Content | ConvertFrom-Json).service -ne 'iris-api') {
    throw 'A interface iniciou, mas nao conseguiu se comunicar com a API. Confira .runtime\frontend-error.log.'
}
Write-Host "Iris pronto: $siteUrl"
Write-Host 'Clique em Explorar demonstracao na tela de entrada. Para encerrar, execute Parar-Iris.bat.'
if ($OpenBrowser) { Start-Process -FilePath $siteUrl }
