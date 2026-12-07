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
  "다음 일정" 계산, 실시간 신호, 날짜 계산, 회화 문장, 폰에만 남기는 값, 오프라인 저장과 대기 줄,
  환율, 폰 알림, 여행지로 나라 알아보기(`countries.ts`), 다녀온 나라 뽑기(`visited.ts`),
  닉네임 규칙(`nickname.ts`), 가능한 날짜에서 겹치는 날 뽑기(`date-poll.ts`).
- `src/theme` 테마 색 5가지(기본은 파란색 "하늘"), 여행 달력 색 12가지.
- `supabase/migrations` 서버의 표와 접근 규칙(SQL).

## 닉네임과 날짜 정하기

닉네임은 딱 한 글자다. 같은 여행 안에서는 메이트끼리 다른 글자를 써야 하고(영문은 대소문자를 같게
본다), 서버가 여행에 들어올 때 확인한다(`nickname_rule` SQL). 규칙이 생기기 전에 들어온 메이트의 긴
이름은 그대로 둔다.

날짜를 못 정한 여행은 개요 맨 위에 달력이 나온다. "날짜 정하기" 화면(`trips/[id]/dates`)에서 메이트마다
갈 수 있는 날을 여러 개 고르면, 가장 많이 겹치는 기간을 후보로 보여 주고 그 자리에서 여행 날짜로
정한다. 서버에는 "누가 어느 날에 되는지"만 올라가고(`free_days` SQL) 그 여행의 메이트만 본다.
날짜를 정하는 것은 "함께 편집"인 메이트만 한다.

날짜를 못 정한 여행은 일정의 타임라인이 처음에 비어 있다(빈 1~3일차를 미리 만들어 두지 않는다).
짜 두고 싶으면 "1일차부터 짜기"로 열고 "+ 날 추가"로 날을 늘린다. 날짜를 정하면 1일차가 가는 날이
되고, 정한 기간보다 뒤의 날에 넣어 둔 일정은 서버가 뺀다(장소는 남는다). 정하기 전에 몇 곳이 빠지는지
알려 준다.

`free_days` 표는 `members`에만 잇는다. `trips`에도 이으면 Supabase가 여행과 메이트 사이에 길이 두 개라고
보고 여행 목록 읽기를 거절한다(오류: Could not embed because more than one relationship was found).
예전 판의 SQL을 실행했다면 `20261207030000_free_days.sql`을 한 번 더 실행한다.

## 서류는 폰에만

항공권, 바우처, 여권 사본 같은 서류는 서버에 올리지 않는다. 파일과 이름, 메모 모두 그 폰의 앱 전용
공간에만 두고(`src/lib/docs.ts`), 열 때 얼굴 인식이나 지문으로 잠금을 푼다. 메이트에게는 공유 창으로
직접 보낸다. 브라우저에서는 서류 보관함이 열리지 않는다(`src/lib/docs.web.ts`).

## 인터넷이 없을 때

서버에서 받은 여행 내용을 폰의 앱 전용 저장소에 적어 둔다(`src/lib/offline-cache.ts`). 인터넷이 안 되면
지난번 내용을 보여 주고, 화면 아래에 한 줄로 알린다. 로그아웃하거나 계정을 지우면 같이 지운다.

인터넷 없이 할 수 있는 것은 할 일 체크, 짐 체크, 새 지출, 내 후기다. 폰에 줄 세워 뒀다가
(`src/lib/outbox.ts`) 연결되면 순서대로 올린다. 여행 만들기와 참여, 일정 편집, 정산 체크, 계정은 메이트와
엇갈리기 쉬워서 연결돼 있을 때만 된다.

## 밖으로 나가는 요청

Supabase 말고 밖으로 나가는 요청은 환율 표 하나뿐이다(`src/lib/rates.ts`, open.er-api.com). 주소에 "KRW"만
들어가고 사용자나 여행, 금액은 보내지 않는다. 설정의 "원화로도 보기"를 끄면 요청하지 않는다.

여행지 이름으로 나라를 알아보는 것(`src/lib/countries.ts`)은 앱에 들어 있는 표만 쓴다. 지도 서비스나
주소 검색에 여행지를 보내지 않는다. 홈의 지도 탭에 직접 더한 "다녀온 나라"는 폰에만 남는다.

마감 알림(`src/lib/reminders.ts`)은 폰 안에서만 예약한다. 서버가 보내는 알림(푸시)이 아니라서 기기 번호를
어디에도 올리지 않는다. 회화의 "듣기"는 폰에 들어 있는 읽어 주기 기능을 쓴다. 내 문장은 폰에만 남는다.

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

## 폰에 설치하기 (안드로이드)

Expo Go는 컴퓨터가 켜져 있어야 열린다. 컴퓨터 없이 쓰려면 설치 파일(APK)을 만들어 폰에 깐다.
만드는 방법은 두 가지다. 두 방법은 서명 키가 달라서, 한쪽으로 깐 앱 위에 다른 쪽 APK를 덮어 깔 수
없다(지우고 다시 깔아야 하고, 지우면 폰의 로그인 정보가 사라져 새 사용자로 시작한다). 하나로 정해 쓴다.

### 내 컴퓨터에서 만들기 (윈도우, Android Studio 필요)

```bash
npm run apk
```

`scripts/build-apk.cmd`가 Android Studio에 딸린 자바와 SDK를 찾아 빌드한다. 결과는
`android/app/build/outputs/apk/release/app-release.apk`에 생긴다. 이 파일을 폰으로 옮겨서 열면 설치된다.

- 요즘 폰이 쓰는 arm64용만 만든다. 처음은 오래 걸리고, 그다음부터는 바뀐 부분만 다시 만든다.
- 컴퓨터의 가상 폰(Android Studio의 Device Manager에서 켠 에뮬레이터)에서 볼 때는 `npm run apk:emu`를
  쓴다. 폰용 APK는 가상 폰에서 설치는 되지만 열자마자 꺼지므로, 가상 폰용(x86_64)을 따로 만들어
  `android/app/build/outputs/apk/emulator/app-emulator.apk`에 두고 켜져 있는 가상 폰에 설치해 연다.
  폰용 APK는 그대로 남는다.
- `.env`의 Supabase 주소와 공개용 키가 그대로 앱에 들어간다.
- `android` 폴더는 git에 올리지 않는다. 없으면 스크립트가 `npx expo prebuild`로 만든다. 패키지를
  더하거나 `app.json`을 바꿨으면 `android` 폴더를 지우고 다시 돌린다.
- 윈도우는 파일 경로가 260자를 넘으면 빌드가 "Filename longer than 260 characters"로 멈춘다.
  `plugins/with-windows-short-paths.js`가 `android/gradle.properties`에
  `expo.android.cmakeObjectPathMax=0`을 넣어 파일 이름을 짧게 만든다. Android Studio에서 `android`
  폴더를 열어 Build > Build APK(s)로 만들 때도 이 설정이 쓰인다.
- 서명은 Expo가 넣어 주는 디버그 키로 한다. 스토어에 올릴 파일은 이 방법으로 만들지 않는다.

### Expo 서버에서 만들기 (EAS Build)

expo.dev 계정이 있어야 한다. 무료 플랜은 순서를 기다리는 시간이 있다.

1. 로그인하고, 이 폴더를 Expo 계정의 프로젝트와 잇는다(처음 한 번). `app.json`에 프로젝트 번호가 적힌다.

   ```bash
   npx eas-cli login
   npx eas-cli init
   ```

2. `.env`는 빌드 서버로 올라가지 않으니, 같은 값을 EAS의 preview 환경에 올린다(처음 한 번, 값이
   바뀌면 다시). 보이는 정도를 물으면 Plain text를 고른다. 공개용 키라 앱에 들어가도 되는 값이다.

   ```bash
   npx eas-cli env:push preview --path .env
   ```

3. 빌드한다. 끝나면 설치 링크와 QR 코드가 나온다. 메이트에게도 그 링크를 보내면 된다.

   ```bash
   npx eas-cli build -p android --profile preview
   ```

어느 방법이든 코드를 고치면 다시 빌드해서 새로 깔아야 반영된다. 서버의 표를 바꾸는 SQL은 앱 빌드와
상관없이 Supabase에서 따로 실행한다.

## 확인

```bash
npm run typecheck
npx expo lint
```
