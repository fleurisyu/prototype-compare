@echo off
cd /d "%~dp0"
node start.cjs --list-demo
if errorlevel 1 pause
