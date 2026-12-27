@echo off
setlocal
cd /d "%~dp0"
title CodingMusic - IDE
node local/run.mjs ide --open
if errorlevel 1 pause
