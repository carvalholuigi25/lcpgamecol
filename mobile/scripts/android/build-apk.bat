@echo off
setlocal

for %%I in ("%~dp0..\..") do set "MOBILE_DIR=%%~fI"
cd /d "%MOBILE_DIR%" || exit /b 1

where npm.cmd >nul 2>&1
if errorlevel 1 (
    echo ERROR: npm was not found. Install Node.js and ensure npm is on PATH.
    exit /b 1
)

call npm run android:apk -- %*
set "EXIT_CODE=%ERRORLEVEL%"
if not "%EXIT_CODE%"=="0" echo ERROR: Local APK build failed with exit code %EXIT_CODE%.

endlocal & exit /b %EXIT_CODE%
