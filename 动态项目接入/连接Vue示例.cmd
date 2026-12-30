@echo off
cd /d "%~dp0"
node start.cjs --vue-demo
if errorlevel 1 pause
