$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path -Parent $PSScriptRoot
$pidFile = Join-Path $projectRoot '.runtime\processes.json'
if (-not (Test-Path -LiteralPath $pidFile)) { Write-Host 'Nenhum processo registrado pelo iniciador.'; exit 0 }
$processData = Get-Content -LiteralPath $pidFile -Raw | ConvertFrom-Json
foreach ($service in @('backend','frontend')) {
    $servicePid = [int]$processData.$service
    $serviceProcess = Get-Process -Id $servicePid -ErrorAction SilentlyContinue
    if ($serviceProcess) {
        $startKey = $service + 'Start'
        if ($serviceProcess.StartTime.ToUniversalTime().ToString('o') -eq $processData.$startKey) {
            # Include the interpreter child started by the Windows virtualenv launcher.
            & taskkill.exe /PID $serviceProcess.Id /T /F | Out-Null
            if ($LASTEXITCODE -ne 0 -and (Get-Process -Id $servicePid -ErrorAction SilentlyContinue)) {
                throw "Nao foi possivel encerrar o servico $service."
            }
            Write-Host "Servico $service encerrado."
        } else { Write-Warning "PID $servicePid pertence a outro processo; preservado." }
    }
}
