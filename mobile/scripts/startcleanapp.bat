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

set "dirproj=%userprofile%\mystuff\learning\python\projects\lcpgamecol\mobile"
cd "%dirproj%"

./gradlew stop
./gradlew clean
REM ./gradlew clean assembleDebug --no-daemon

rmdir /s /q "%userprofile%\.gradle\caches"
rmdir /s /q "%dirproj%\android\.gradle"
rmdir /s /q "%dirproj%\node_modules"
rmdir /s /q "%userprofile%\.gradle"
rmdir /s /q "%userprofile%\.cxx"

REM https://docs.expo.dev/troubleshooting/clear-cache-windows/
REM https://docs.expo.dev/troubleshooting/windows-long-paths/
REM https://developer.android.com/studio/projects/configure-cmake?hl=pt-br
REM https://github.com/expo/expo/issues/51861#issuecomment-6400953665
@REM  set ANDROID_HOME=c:\andstudio
set ANDROID_CMAKE_HOME=c:\asdk\Sdk\cmake\4.4.5
set ANDROID_CMAKE_VERSION=4.4.5

npm i
npm cache clean --force

watchman watch-del-all 
adb reverse --remove-all
adb reverse tcp:8000 tcp:8000
adb reverse tcp:8001 tcp:8001

if not exist "%dirproj%\node_modules\expo-dev-client" (
    npx expo install expo-dev-client
)

npx expo prebuild --clean
npx expo run:android
@REM  npx expo run:android --variant release
@REM npx expo run:android --variant debug

pause
exit
endlocal