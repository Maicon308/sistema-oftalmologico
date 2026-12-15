@echo off
setlocal
title Iris - Encerrar servicos
cd /d "%~dp0"
powershell.exe -NoLogo -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\stop-dev.ps1"
if errorlevel 1 (
    echo.
    echo Nao foi possivel encerrar os servicos. Confira a mensagem acima.
    pause
    exit /b 1
)
echo Servicos locais do Iris encerrados.
exit /b 0
