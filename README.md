# planus

친구와 같이 체크하며 준비하는 여행 계획 앱. Expo(React Native) + TypeScript, 서버는 Supabase.

## 켜 보기

1. 패키지 설치

   ```bash
   npm install
   ```

2. `.env.example`을 `.env`로 복사하고 Supabase 주소와 공개용(publishable) 키를 넣는다.
   값은 Supabase 대시보드의 Connect 화면에 있다. 가입 없는 로그인을 쓰려면
   Authentication > Sign In / Providers에서 Anonymous sign-ins를 켜야 한다.

3. 실행

   ```bash
   npx expo start
   ```

   폰에 Expo Go를 깔고 터미널의 QR 코드를 찍으면 열린다. `w`를 누르면 브라우저에서 열린다.

`.env`가 없어도 앱은 켜지고, 홈에 "서버 연결 전"이라고 보인다.

## 폴더

- `src/app` 화면. 파일 이름이 곧 주소다(expo-router).
- `src/components` 여러 화면이 같이 쓰는 조각.
- `src/lib` Supabase 연결, 가입 없는 로그인, 폰에만 남기는 값.
- `src/theme` 테마 색 5가지.

## 확인

```bash
npm run typecheck
```
