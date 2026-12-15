@echo off
setlocal
title Iris - Oftalmologia
cd /d "%~dp0"
echo.
echo  IRIS - OFTALMOLOGIA
echo  Preparando o consultorio local...
echo.
powershell.exe -NoLogo -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\start-dev.ps1" -OpenBrowser
if errorlevel 1 (
    echo.
    echo Nao foi possivel iniciar o Iris. Confira a mensagem acima.
    echo Os logs de inicializacao ficam na pasta .runtime.
    pause
    exit /b 1
)
echo.
echo Iris disponivel em http://127.0.0.1:5173
echo Para encerrar os servicos, execute Parar-Iris.bat.
exit /b 0
