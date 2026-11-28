@echo off
chcp 65001 >nul
title Zap Adventures - A Ilha das Marés
cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 (
  echo Node.js nao foi encontrado. Instale a versao LTS em https://nodejs.org e rode este arquivo de novo.
  pause
  exit /b 1
)

if not exist node_modules (
  echo Instalando dependencias pela primeira vez...
  call npm install
)

rem Monta o jogo sempre, para abrir a versao mais nova do codigo (leva poucos segundos).
echo Preparando a versao mais nova do jogo...
call npm run build
if errorlevel 1 (
  echo Nao foi possivel montar o jogo. Veja a mensagem acima.
  pause
  exit /b 1
)

echo.
echo  A ilha esta abrindo no navegador: http://localhost:4190
echo  Feche esta janela para encerrar o jogo.
echo.
start "" cmd /c "timeout /t 2 >nul & start http://localhost:4190"
call npm run preview -- --strictPort
