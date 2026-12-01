@echo off
setlocal

cd "%userprofile%\mystuff\learning\python\projects\lcpgamecol\mobile"

adb reverse --remove-all
adb reverse tcp:8000 tcp:8000
adb reverse tcp:8001 tcp:8001
npx expo run:android

pause
exit
endlocal