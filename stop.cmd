@echo off
setlocal
cd /d "%~dp0"
node local/run.mjs stop
if errorlevel 1 pause
