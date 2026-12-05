@echo off
setlocal

for %%I in ("%~dp0..\..") do set "MOBILE_DIR=%%~fI"
cd /d "%MOBILE_DIR%" || (
    echo ERROR: Could not open the mobile project directory: "%MOBILE_DIR%"
    exit /b 1
)

echo Clearing Android build cache and stopping services...
where adb.exe >nul 2>&1
if not errorlevel 1 (
    adb kill-server >nul 2>&1
)

if exist "%MOBILE_DIR%\android\gradlew.bat" (
    call "%MOBILE_DIR%\android\gradlew.bat" --stop >nul 2>&1
)

echo Clearing Android build directories...
call :remove_dir "%MOBILE_DIR%\android\.gradle"
call :remove_dir "%MOBILE_DIR%\android\.cxx"
call :remove_dir "%MOBILE_DIR%\android\app\build"
call :remove_dir "%USERPROFILE%\.gradle\caches"
call :remove_dir "%USERPROFILE%\.gradle\daemon"
call :remove_dir "%USERPROFILE%\.cxx"

if exist "%TEMP%" (
    for /d %%D in ("%TEMP%\expo-*") do call :remove_dir "%%D"
)

echo Android build caches cleared.
cd %MOBILE_DIR%
pause
exit

:remove_dir
if exist "%~1" (
    rmdir /s /q "%~1"
)
exit /b