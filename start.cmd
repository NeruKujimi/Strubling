@echo off
setlocal
cd /d "%~dp0"
title Strubling - local editor
node local/run.mjs dev --open
if errorlevel 1 pause
