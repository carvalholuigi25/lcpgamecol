@echo off
setlocal

REM src: https://docs.expo.dev/develop/development-builds/expo-go-to-dev-build/
REM src 2: https://stackoverflow.com/questions/46878638/how-to-clear-react-native-cache

taskkill /f /im java.exe
taskkill /f /im javac.exe
taskkill /f /im expo.exe
taskkill /f /im gradle.exe
taskkill /f /im gradlew.exe
taskkill /f /im node.exe

cd "%userprofile%\mystuff\learning\python\projects\lcpgamecol\mobile"

REM cd android && ./gradlew cleanBuildCache && cd ..
rmdir /s /q android/.gradle
rmdir /s /q node_modules

npm i
npm cache clean --force

watchman watch-del-all 
adb reverse --remove-all
adb reverse tcp:8000 tcp:8000
adb reverse tcp:8001 tcp:8001
npx expo install expo-dev-client
npx expo prebuild --clean
npx expo run:android

pause
exit
endlocal