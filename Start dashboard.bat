@echo off
rem Starts the background helper for the Refresh button and opens the dashboard.
cd /d "%~dp0"
where pyw >nul 2>nul || (echo Python was not found. Install it from python.org and try again. & pause & exit /b 1)
start "" pyw -3 refresh_helper.py
