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

3. `supabase/migrations` 폴더의 SQL 파일을 이름 순서대로 Supabase 대시보드의 SQL Editor에
   붙여 넣고 Run을 누른다. 표와 "참여한 사람만 볼 수 있다"는 규칙이 만들어진다.

4. 실행

   ```bash
   npx expo start
   ```

   폰에 Expo Go를 깔고 터미널의 QR 코드를 찍으면 열린다. `w`를 누르면 브라우저에서 열린다.

`.env`가 없어도 앱은 켜지고, 홈에 "서버 연결 전"이라고 보인다.

## 폴더

- `src/app` 화면. 파일 이름이 곧 주소다(expo-router).
- `src/components` 여러 화면이 같이 쓰는 조각.
- `src/lib` Supabase 연결, 가입 없는 로그인, 여행·준비·일정·예산 읽고 쓰기, 정산 계산, 여행 중
  "다음 일정" 계산, 실시간 신호, 날짜 계산, 회화 문장, 폰에만 남기는 값.
- `src/theme` 테마 색 5가지, 여행 달력 색 12가지.
- `supabase/migrations` 서버의 표와 접근 규칙(SQL).

## 서류는 폰에만

항공권, 바우처, 여권 사본 같은 서류는 서버에 올리지 않는다. 파일과 이름, 메모 모두 그 폰의 앱 전용
공간에만 두고(`src/lib/docs.ts`), 열 때 얼굴 인식이나 지문으로 잠금을 푼다. 메이트에게는 공유 창으로
직접 보낸다. 브라우저에서는 서류 보관함이 열리지 않는다(`src/lib/docs.web.ts`).

## 계정 연결 (선택)

가입 없이 쓰는 것이 기본이다. 폰 하나에 이름 없는 사용자 하나가 자동으로 생긴다. 설정 > 계정에서
원하는 사람만 이메일을 연결한다. 비밀번호는 없고 메일로 온 숫자 코드로 확인한다. 서버에 생기는
개인정보는 이메일 주소뿐이다. 로그인 정보는 폰의 보안 저장소(키체인, 키스토어)에 둔다.

메일에 코드가 찍혀 나오려면 Supabase 대시보드에서 한 번 손봐야 한다.

- Authentication > Sign In / Providers에서 Email을 켠다.
- 먼저 메일 보내는 곳(SMTP)을 따로 연결한다(Authentication > Emails의 "Set up SMTP").
  Supabase에 딸린 기본 메일로는 메일 틀을 고칠 수 없어서 코드 대신 링크만 가고, 프로젝트 팀원
  주소로만, 한 시간에 2통쯤만 나간다. 그래서 SMTP를 연결하기 전에는 이메일 연결을 쓸 수 없다.
- SMTP를 연결한 뒤 "Magic link or OTP"와 "Change email address" 틀의 Source에 `{{ .Token }}`을
  글자 그대로 넣는다. 예: `<p>코드: {{ .Token }}</p>`. 메일을 보낼 때 그 자리가 6자리 코드로 바뀐다.
- 이메일 연결은 실제 메일로는 아직 확인하지 못했다(브라우저에서 가짜 응답으로만 확인). 처음 켤 때
  코드 받기부터 연결까지 한 번 해 본다.

## 확인

```bash
npm run typecheck
npx expo lint
```
