@echo off
cd /d "%~dp0"
node start.cjs --demo
if errorlevel 1 pause
