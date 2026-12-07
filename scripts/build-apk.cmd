@echo off
chcp 65001 >nul
rem 내 컴퓨터에서 안드로이드 설치 파일(APK)을 만든다. Android Studio가 깔려 있어야 한다.
rem 쓰는 법: npm run apk
rem 결과: android\app\build\outputs\apk\release\app-release.apk
rem
rem 컴퓨터의 가상 폰(에뮬레이터)에서 볼 때: npm run apk:emu
rem 가상 폰은 실제 폰과 부품 종류(x86_64)가 달라서 APK를 따로 만든다. 켜져 있는 가상 폰에 설치까지 한다.
rem 결과: android\app\build\outputs\apk\emulator\app-emulator.apk (폰용 APK는 그대로 둔다)
setlocal

set "ARCH=arm64-v8a"
if /i "%~1"=="emu" set "ARCH=x86_64"

rem Android Studio에 딸린 자바와 SDK를 쓴다. 이미 정해 둔 값이 있으면 그것을 쓴다.
if not defined JAVA_HOME set "JAVA_HOME=C:\Program Files\Android\Android Studio\jbr"
if not defined ANDROID_HOME set "ANDROID_HOME=%LOCALAPPDATA%\Android\Sdk"

if not exist "%JAVA_HOME%\bin\java.exe" (
  echo Android Studio의 자바를 찾지 못했어요: %JAVA_HOME%
  exit /b 1
)
if not exist "%ANDROID_HOME%\platform-tools" (
  echo Android SDK를 찾지 못했어요: %ANDROID_HOME%
  exit /b 1
)

cd /d "%~dp0.."

rem android 폴더는 git에 올리지 않는다. 없으면 app.json을 보고 새로 만든다.
rem 패키지를 더하거나 app.json을 바꿨으면 android 폴더를 지우고 다시 돌린다.
rem (prebuild는 android 폴더를 처음부터 다시 만들어서, 그 안에 있던 APK와 빌드 캐시도 지워진다.)
if not exist android\gradlew.bat (
  set CI=1
  call npx expo prebuild --platform android || exit /b 1
)

rem 요즘 폰이 쓰는 arm64만 만든다(빠르고 파일도 작다). 가상 폰용은 x86_64만 만든다.
rem 윈도우의 260자 경로 제한에 걸리지 않게 파일 이름을 짧게 만든다(plugins\with-windows-short-paths.js와 같은 값).
set NODE_ENV=production
cd android
set "PHONE_APK=%cd%\app\build\outputs\apk\release\app-release.apk"
set "EMU_DIR=%cd%\app\build\outputs\apk\emulator"

rem 가상 폰용을 만들면 폰용 APK 자리에 덮어써지므로, 폰용을 잠깐 옮겨 뒀다가 되돌린다.
if /i not "%ARCH%"=="x86_64" goto :build
if not exist "%EMU_DIR%" mkdir "%EMU_DIR%"
if exist "%PHONE_APK%" copy /y "%PHONE_APK%" "%EMU_DIR%\phone-keep.apk" >nul

:build
call "%cd%\gradlew.bat" :app:assembleRelease -PreactNativeArchitectures=%ARCH% -Pexpo.android.cmakeObjectPathMax=0
set "BUILD_RESULT=%ERRORLEVEL%"

if /i not "%ARCH%"=="x86_64" goto :phone_done

if "%BUILD_RESULT%"=="0" move /y "%PHONE_APK%" "%EMU_DIR%\app-emulator.apk" >nul
if exist "%EMU_DIR%\phone-keep.apk" move /y "%EMU_DIR%\phone-keep.apk" "%PHONE_APK%" >nul
if not "%BUILD_RESULT%"=="0" exit /b 1

echo.
echo 다 됐어요: %EMU_DIR%\app-emulator.apk
echo 켜져 있는 가상 폰에 설치해요.
"%ANDROID_HOME%\platform-tools\adb.exe" -e install -r "%EMU_DIR%\app-emulator.apk"
if errorlevel 1 goto :install_failed
"%ANDROID_HOME%\platform-tools\adb.exe" -e shell monkey -p com.planus.app -c android.intent.category.LAUNCHER 1 >nul 2>&1
exit /b 0

:install_failed
echo 설치하지 못했어요. Android Studio의 Device Manager에서 가상 폰을 켠 뒤 다시 해 주세요.
exit /b 1

:phone_done
if not "%BUILD_RESULT%"=="0" exit /b 1
echo.
echo 다 됐어요: %PHONE_APK%
endlocal
