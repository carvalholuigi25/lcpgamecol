@echo off
setlocal

taskkill /f /im "adb.exe"
taskkill /f /im "emulator.exe"

cd "c:\andstudio\emulator\"
@REM emulator.exe -list-avds

for /f "delims=" %%A in ('emulator.exe -list-avds') do (
    set "avdname=%%A"
    goto :done
)

:done
emulator.exe -avd %avdname%

pause
exit
endlocal