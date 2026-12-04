@echo off
REM Start the lcpgamecol Android app on an emulator or a physical device.
REM
REM Steps: start the FastAPI backend in its own window (unless it already runs),
REM boot or find the target, map the API ports with "adb reverse", then
REM "npx expo run:android". With the ports reversed the app reaches the backend
REM at http://localhost:8000 from both the emulator and a USB phone.
REM
REM Usage: mobile\scripts\startandroid.bat [emulator^|device^|auto] [options] [-- expo args]
REM Run with --help for the options. Double-click = auto.

setlocal EnableExtensions EnableDelayedExpansion

for %%I in ("%~dp0..") do set "MOBILE_DIR=%%~fI"
for %%I in ("%~dp0..\..") do set "PROJECT_ROOT=%%~fI"

set "API_PORT=8000"
set "REVERSE_PORTS=8000 8001 8081"
set "BOOT_TIMEOUT=240"

set "MODE=auto"
set "AVD="
set "SERIAL="
set "HTTPS=0"
set "START_BACKEND=1"
set "API_URL="
set "EXPO_ARGS="

REM --- Arguments ---------------------------------------------------------------
:parse
if "%~1"=="" goto parsed
if /i "%~1"=="emulator"     (set "MODE=emulator" & shift & goto parse)
if /i "%~1"=="device"       (set "MODE=device" & shift & goto parse)
if /i "%~1"=="auto"         (set "MODE=auto" & shift & goto parse)
if /i "%~1"=="--https"      (set "HTTPS=1" & shift & goto parse)
if /i "%~1"=="--no-backend" (set "START_BACKEND=0" & shift & goto parse)
if /i "%~1"=="-h"     goto usage
if /i "%~1"=="--help" goto usage
if /i "%~1"=="/?"     goto usage
if /i "%~1"=="--avd" (
    if "%~2"=="" (set "ERR=--avd needs a name" & goto fail)
    set "AVD=%~2" & shift & shift & goto parse
)
if /i "%~1"=="--serial" (
    if "%~2"=="" (set "ERR=--serial needs a value" & goto fail)
    set "SERIAL=%~2" & shift & shift & goto parse
)
if /i "%~1"=="--api-url" (
    if "%~2"=="" (set "ERR=--api-url needs a URL" & goto fail)
    set "API_URL=%~2" & shift & shift & goto parse
)
if "%~1"=="--" (shift & goto collect)
set "ERR=unknown argument: %~1 (see --help)"
goto fail

:collect
if "%~1"=="" goto parsed
set "EXPO_ARGS=!EXPO_ARGS! %1"
shift
goto collect

:parsed

REM --- Android SDK -------------------------------------------------------------
set "SDK="
for %%D in ("%ANDROID_HOME%" "%ANDROID_SDK_ROOT%" "C:\andstudio" "%LOCALAPPDATA%\Android\Sdk") do (
    if not defined SDK if not "%%~D"=="" if exist "%%~D\platform-tools\adb.exe" set "SDK=%%~fD"
)
if not defined SDK (set "ERR=Android SDK not found. Set ANDROID_HOME to the SDK folder." & goto fail)
set "PATH=%SDK%\platform-tools;%SDK%\emulator;%PATH%"
echo ==^> Android SDK: %SDK%

adb start-server >nul 2>&1
if errorlevel 1 (set "ERR=adb could not start" & goto fail)

REM --- Target ------------------------------------------------------------------
if defined SERIAL (
    call :is_online "%SERIAL%"
    if errorlevel 1 (set "ERR=device '%SERIAL%' is not connected (see 'adb devices')" & goto fail)
    if /i "!SERIAL:~0,9!"=="emulator-" (
        call :wait_boot
        if errorlevel 1 goto fail
    )
    goto target_ready
)

if /i "%MODE%"=="auto" (
    call :first_physical
    if defined FOUND (set "MODE=device") else (set "MODE=emulator")
    echo ==^> Mode: !MODE!
)
if /i "%MODE%"=="emulator" (call :use_emulator) else (call :use_device)
if errorlevel 1 goto fail

:target_ready

REM --- Backend -----------------------------------------------------------------
if "%START_BACKEND%"=="1" (
    call :start_backend
    if errorlevel 1 goto fail
)

REM --- Ports, API address, app -------------------------------------------------
echo ==^> Mapping ports on %SERIAL%: %REVERSE_PORTS%
for %%P in (%REVERSE_PORTS%) do (
    adb -s %SERIAL% reverse tcp:%%P tcp:%%P >nul
    if errorlevel 1 (set "ERR=adb reverse tcp:%%P failed" & goto fail)
)

if not defined API_URL (
    set "MYHOSTNAME=localhost"
    if "%HTTPS%"=="1" (set "API_URL=https://%MYHOSTNAME%:%API_PORT%") else (set "API_URL=http://%MYHOSTNAME%:%API_PORT%")
)
REM A variable set here wins over mobile\.env and mobile\.env.local
set "EXPO_PUBLIC_API_URL=%API_URL%"
echo ==^> EXPO_PUBLIC_API_URL=%EXPO_PUBLIC_API_URL%

cd /d "%MOBILE_DIR%"
if not exist "node_modules\" (
    echo ==^> Installing mobile dependencies
    call npm install
    if errorlevel 1 (set "ERR=npm install failed" & goto fail)
)

echo ==^> npx expo run:android --device %SERIAL%%EXPO_ARGS%
call npx expo run:android --device %SERIAL%%EXPO_ARGS%
set "RC=%ERRORLEVEL%"
if not "%RC%"=="0" (
    echo ERROR: expo run:android exited with code %RC%
    pause
)
endlocal & exit /b %RC%

REM =============================================================================
REM Subroutines
REM =============================================================================

:use_emulator
if not exist "%SDK%\emulator\emulator.exe" (set "ERR=emulator not found in %SDK%\emulator (install it with the SDK Manager)" & exit /b 1)
if not defined AVD (
    call :first_emulator
    if defined FOUND (
        set "SERIAL=!FOUND!"
        call :avd_of !SERIAL!
        echo ==^> Using running emulator !SERIAL! ^(!AVD_NAME!^)
        call :wait_boot
        exit /b !ERRORLEVEL!
    )
    for /f "delims=" %%A in ('emulator -list-avds 2^>nul ^| findstr /v /b /c:"INFO"') do (
        if not defined AVD set "AVD=%%A"
    )
    if not defined AVD (set "ERR=no AVD found. Create one in Android Studio > Device Manager." & exit /b 1)
) else (
    set "AVD_OK="
    for /f "delims=" %%A in ('emulator -list-avds 2^>nul') do if "%%A"=="!AVD!" set "AVD_OK=1"
    if not defined AVD_OK (set "ERR=AVD '!AVD!' not found. List them with: %SDK%\emulator\emulator.exe -list-avds" & exit /b 1)
    for /f "skip=1 tokens=1,2" %%A in ('adb devices') do (
        set "S=%%A"
        if "%%B"=="device" if "!S:~0,9!"=="emulator-" if not defined SERIAL (
            call :avd_of %%A
            if "!AVD_NAME!"=="!AVD!" set "SERIAL=%%A"
        )
    )
    if defined SERIAL (
        echo ==^> Using running emulator !SERIAL! ^(!AVD!^)
        call :wait_boot
        exit /b !ERRORLEVEL!
    )
)

REM Remember the emulators already listed, to spot the new one
set "BEFORE= "
for /f "skip=1 tokens=1" %%A in ('adb devices') do (
    set "S=%%A"
    if "!S:~0,9!"=="emulator-" set "BEFORE=!BEFORE!%%A "
)
echo ==^> Booting AVD '%AVD%'
start "Android Emulator" /D "%SDK%\emulator" /MIN "%SDK%\emulator\emulator.exe" -avd "%AVD%" -netdelay none -netspeed full
set /a WAITED=0
:emu_appear
call :sleep 2
set /a WAITED+=2
for /f "skip=1 tokens=1" %%A in ('adb devices') do (
    set "S=%%A"
    if "!S:~0,9!"=="emulator-" if not defined SERIAL (
        if "!BEFORE: %%A =!"=="!BEFORE!" set "SERIAL=%%A"
    )
)
if defined SERIAL goto emu_found
if !WAITED! geq %BOOT_TIMEOUT% (set "ERR=emulator '%AVD%' did not appear in adb within %BOOT_TIMEOUT%s" & exit /b 1)
goto emu_appear
:emu_found
adb -s %SERIAL% wait-for-device
call :wait_boot
if errorlevel 1 exit /b 1
echo ==^> Emulator %SERIAL% (%AVD%) is ready
exit /b 0

:use_device
call :first_physical
if not defined FOUND (
    set "UNAUTH="
    for /f "skip=1 tokens=1,2" %%A in ('adb devices') do if "%%B"=="unauthorized" set "UNAUTH=1"
    if defined UNAUTH (
        set "ERR=the phone is unauthorized: unlock it and accept the 'Allow USB debugging' prompt"
    ) else (
        set "ERR=no physical device found. Enable Developer options > USB debugging, plug in the phone and check 'adb devices'."
    )
    exit /b 1
)
set "SERIAL=%FOUND%"
if %COUNT% gtr 1 echo ==^> Several devices connected; using %SERIAL%. Pick another with --serial.
set "MODEL="
for /f "delims=" %%M in ('adb -s %SERIAL% shell getprop ro.product.model 2^>nul') do set "MODEL=%%M"
echo ==^> Using device %SERIAL% (%MODEL%)
exit /b 0

REM FOUND = first online physical device, COUNT = how many there are
:first_physical
set "FOUND="
set /a COUNT=0
for /f "skip=1 tokens=1,2" %%A in ('adb devices') do (
    set "S=%%A"
    if "%%B"=="device" if not "!S:~0,9!"=="emulator-" (
        set /a COUNT+=1
        if not defined FOUND set "FOUND=%%A"
    )
)
exit /b 0

REM FOUND = first online emulator
:first_emulator
set "FOUND="
for /f "skip=1 tokens=1,2" %%A in ('adb devices') do (
    set "S=%%A"
    if "%%B"=="device" if "!S:~0,9!"=="emulator-" if not defined FOUND set "FOUND=%%A"
)
exit /b 0

REM errorlevel 0 when serial %1 is online
:is_online
for /f "skip=1 tokens=1,2" %%A in ('adb devices') do (
    if "%%A"=="%~1" if "%%B"=="device" exit /b 0
)
exit /b 1

REM AVD_NAME = AVD behind emulator serial %1 (first line of "adb emu avd name")
:avd_of
set "AVD_NAME="
for /f "delims=" %%N in ('adb -s %1 emu avd name 2^>nul') do if not defined AVD_NAME set "AVD_NAME=%%N"
exit /b 0

:wait_boot
echo ==^> Waiting for %SERIAL% to finish booting
set /a WAITED=0
:wait_boot_loop
set "BOOT="
for /f "delims=" %%B in ('adb -s %SERIAL% shell getprop sys.boot_completed 2^>nul') do set "BOOT=%%B"
if defined BOOT if "!BOOT:~0,1!"=="1" exit /b 0
if !WAITED! geq %BOOT_TIMEOUT% (set "ERR=%SERIAL% did not boot within %BOOT_TIMEOUT%s" & exit /b 1)
call :sleep 2
set /a WAITED+=2
goto wait_boot_loop

:start_backend
call :port_open %API_PORT%
if not errorlevel 1 (
    echo ==^> Backend already listening on port %API_PORT%
    exit /b 0
)
if not exist "%PROJECT_ROOT%\.venv\Scripts\python.exe" (set "ERR=%PROJECT_ROOT%\.venv not found: create it with 'python -m venv .venv' and install requirements.txt" & exit /b 1)
set "SSL_ARGS="
if "%HTTPS%"=="1" (
    if not exist "%PROJECT_ROOT%\certs\localhost.pem" (set "ERR=certs\localhost.pem missing: run 'npm run cert' in the project root" & exit /b 1)
    if not exist "%PROJECT_ROOT%\certs\localhost-key.pem" (set "ERR=certs\localhost-key.pem missing: run 'npm run cert' in the project root" & exit /b 1)
    set "SSL_ARGS= --ssl-certfile certs/localhost.pem --ssl-keyfile certs/localhost-key.pem"
)
echo ==^> Starting the backend in a new window ("lcpgamecol API"; close it to stop the backend)
start "lcpgamecol API" /D "%PROJECT_ROOT%" cmd /k ""%PROJECT_ROOT%\.venv\Scripts\python.exe" -m uvicorn main:app --reload --env-file config.env!SSL_ARGS!"
set /a WAITED=0
:backend_wait
call :port_open %API_PORT%
if not errorlevel 1 (
    echo ==^> Backend is up on port %API_PORT%
    exit /b 0
)
if !WAITED! geq 60 (set "ERR=the backend did not open port %API_PORT% within 60s: see the 'lcpgamecol API' window" & exit /b 1)
call :sleep 1
set /a WAITED+=1
goto backend_wait

REM errorlevel 0 when something listens on 127.0.0.1:%1 (locale-independent, unlike netstat)
:port_open
powershell -NoProfile -NonInteractive -Command "$c = New-Object Net.Sockets.TcpClient; try { $c.Connect('127.0.0.1', %1); exit 0 } catch { exit 1 } finally { $c.Close() }" >nul 2>&1
exit /b %ERRORLEVEL%

REM Wait %1 seconds (ping works even when stdin is redirected, unlike timeout)
:sleep
set /a PINGS=%1+1
ping -n %PINGS% 127.0.0.1 >nul
exit /b 0

:usage
echo Usage: mobile\scripts\startandroid.bat [emulator^|device^|auto] [options] [-- expo args]
echo   emulator          Use a running emulator, or boot one
echo   device            Use a physical device (USB, or wireless debugging already paired)
echo   auto (default)    A physical device if one is connected, else the emulator
echo Options:
echo   --avd NAME        AVD to boot (default: the first from "emulator -list-avds")
echo   --serial SERIAL   adb serial to use (see "adb devices")
echo   --https           Start the backend with certs\localhost.pem; API URL becomes https://
echo   --no-backend      Do not start the backend
echo   --api-url URL     Override EXPO_PUBLIC_API_URL (e.g. http://192.168.1.20:8000)
echo   -h, --help        Show this help
echo Anything after -- goes to "npx expo run:android" (e.g. -- --variant release).
endlocal & exit /b 0

:fail
REM !ERR! (not %ERR%): delayed expansion keeps a ">" in the message from redirecting
echo ERROR: !ERR!
pause
endlocal & exit /b 1
