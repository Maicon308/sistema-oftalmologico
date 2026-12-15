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
            Stop-Process -InputObject $serviceProcess
            Write-Host "Serviço $service encerrado."
        } else { Write-Warning "PID $servicePid pertence a outro processo; preservado." }
    }
}
