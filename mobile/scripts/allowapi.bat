@echo off
setlocal

cd "%userprofile%\mystuff\learning\python\projects\lcpgamecol\mobile"

adb reverse --remove-all
adb reverse tcp:8000 tcp:8000
adb reverse tcp:8001 tcp:8001

echo "Now, the api is allowed to connected in https://localhost:5000 and http://localhost:5001"

pause
exit
endlocal