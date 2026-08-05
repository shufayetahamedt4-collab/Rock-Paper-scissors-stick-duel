@echo off
REM Rebuild StickDuel.apk after editing the game in the project root.
REM Double-click this file (requires: JDK 17 + Android SDK + Node).
cd /d "%~dp0"

echo Copying game files into www...
copy /Y "..\index.html" "www\index.html" >nul
copy /Y "..\style.css" "www\style.css" >nul
copy /Y "..\game.js" "www\game.js" >nul
if not exist "www\assets" mkdir "www\assets"
xcopy /E /Y /Q /I "..\assets" "www\assets" >nul

echo Syncing Capacitor...
call npx cap sync android
if errorlevel 1 goto :err

echo Building APK...
set JAVA_HOME=C:\Program Files\Java\jdk-17
cd android
call gradlew.bat assembleDebug --no-daemon
if errorlevel 1 goto :err
cd ..

copy /Y "android\app\build\outputs\apk\debug\app-debug.apk" "..\StickDuel.apk" >nul
echo.
echo DONE - APK saved as ..\StickDuel.apk
pause
exit /b 0

:err
echo.
echo BUILD FAILED - see output above.
pause
exit /b 1
