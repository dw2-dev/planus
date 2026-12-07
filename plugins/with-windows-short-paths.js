/**
 * 윈도우에서 안드로이드 빌드가 "Filename longer than 260 characters"로 멈추지 않게 한다.
 *
 * Expo는 CMake가 만드는 파일 경로의 길이 제한(CMAKE_OBJECT_PATH_MAX)을 1024로 올려 둔다.
 * 윈도우에서는 Android SDK에 딸린 ninja가 260자를 넘는 경로를 못 다뤄서 빌드가 실패한다.
 * 이 값을 0으로 두면 CMake의 윈도우 기본값(250)으로 돌아가, 긴 파일 이름을 짧게 줄여서 만든다.
 *
 * android 폴더를 새로 만들 때(npx expo prebuild) android/gradle.properties에 한 줄을 넣는다.
 * 윈도우가 아닌 곳(EAS 빌드 서버 등)에서는 아무것도 하지 않는다.
 */
const { withGradleProperties } = require('expo/config-plugins');

const KEY = 'expo.android.cmakeObjectPathMax';

module.exports = function withWindowsShortPaths(config) {
  if (process.platform !== 'win32') return config;

  return withGradleProperties(config, (current) => {
    current.modResults = current.modResults.filter(
      (item) => !(item.type === 'property' && item.key === KEY),
    );
    current.modResults.push({ type: 'property', key: KEY, value: '0' });
    return current;
  });
};
