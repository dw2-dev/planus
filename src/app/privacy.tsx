import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { useAppTheme } from '@/theme/theme-context';
import { base } from '@/theme/themes';

const sections: { title: string; lines: string[] }[] = [
  {
    title: '서버에 저장하는 것',
    lines: [
      '여행마다 내가 적은 닉네임(한 글자)',
      '여행 내용: 이름, 여행지와 나라, 날짜, 할 일, 짐, 일정, 일정과 지출에 남긴 후기, 지출, 정산, 공금에 누가 얼마 넣었는지',
      '날짜를 정하기 전에 내가 갈 수 있다고 고른 날짜. 날짜만 저장하고 이유는 적지 않아요.',
      '가고 싶은 곳에 누른 "가고 싶어요" 표시. 누가 어느 장소에 눌렀는지만 저장해요.',
      '이메일 주소: 설정에서 계정에 연결한 사람만',
      '사용자를 구별하는 무작위 번호. 이름이나 전화번호와 이어져 있지 않아요.',
    ],
  },
  {
    title: '이 폰에만 저장하는 것',
    lines: [
      '서류 보관함의 파일, 서류 이름, 메모. 서버로 보내지 않아요.',
      '테마 색, 기본 닉네임, 회화에서 고른 말과 내가 적은 문장, 잠금 설정',
      '지도 탭에 직접 더한 "다녀온 나라". 서버로 보내지 않아요.',
      '회화의 "못 먹는 것"에 고른 알레르기와 안 먹는 것. 서버로 보내지 않고, 메이트에게도 보이지 않고, 번역 서비스에도 보내지 않아요.',
      '출발 카드를 접어 뒀는지',
      '인터넷이 없을 때 보여 주려고 받아 둔 내 여행 내용. 로그아웃하거나 계정을 지우면 같이 지워요.',
      '마감 알림. 이 폰 안에서만 예약하고, 알림을 보내려고 서버에 기기 정보를 올리지 않아요.',
      '로그인 정보. 폰의 보안 저장소에 둬요.',
    ],
  },
  {
    title: '누가 볼 수 있나요',
    lines: [
      '여행 내용은 그 여행에 참여한 메이트만 봐요.',
      '"내 돈"으로 적은 가진 돈은 나만 봐요.',
      '이메일 주소는 메이트에게도 보이지 않아요.',
      '광고나 사용 기록 분석 도구를 쓰지 않고, 다른 곳에 팔거나 넘기지 않아요.',
    ],
  },
  {
    title: '어디에 보관하나요',
    lines: [
      '서버는 Supabase의 데이터베이스를 써요. 확인 코드 메일도 Supabase를 거쳐 나가요.',
      '폰과 서버 사이는 암호화된 연결(HTTPS)로 오가요.',
      '원화 어림에 쓰는 환율 표는 open.er-api.com에서 받아요. 요청에는 내 정보나 여행, 금액이 들어가지 않고, 설정에서 끌 수 있어요.',
    ],
  },
  {
    title: '지우려면',
    lines: [
      '여행 하나: 여행을 만든 사람이 여행 수정에서 지워요.',
      '전부: 설정 > 계정 > 계정 지우기. 서버의 내 계정, 이메일, 내가 만든 것이 지워져요.',
      '서류: 서류 화면에서 하나씩, 또는 설정에서 한꺼번에 지워요.',
    ],
  },
  {
    title: '문의',
    lines: ['앱을 정식으로 내놓기 전에, 운영하는 사람과 연락할 곳을 여기에 적어요.'],
  },
];

/** 개인정보 처리방침. 앱이 실제로 저장하는 것만 적는다. 저장하는 것이 바뀌면 여기도 고친다. */
export default function PrivacyScreen() {
  const { theme } = useAppTheme();

  return (
    <ScrollView
      style={{ backgroundColor: theme.background }}
      contentContainerStyle={styles.content}>
      <Text style={styles.lead}>
        planus는 가입 없이 쓸 수 있고, 꼭 필요한 것만 저장해요. 아래가 전부예요.
      </Text>
      {sections.map((section) => (
        <View key={section.title} style={styles.card}>
          <Text style={styles.title} accessibilityRole="header">
            {section.title}
          </Text>
          {section.lines.map((line) => (
            <View key={line} style={styles.line}>
              <Text style={styles.dot}>·</Text>
              <Text style={styles.text}>{line}</Text>
            </View>
          ))}
        </View>
      ))}
      <Text style={styles.note}>2026년 12월 8일 초안</Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 20, paddingBottom: 32, gap: 12 },
  lead: { fontSize: 14, lineHeight: 21, color: base.ink },
  card: { backgroundColor: base.card, borderRadius: 20, padding: 16, gap: 6 },
  title: { fontSize: 15, fontWeight: '700', color: base.ink, marginBottom: 2 },
  line: { flexDirection: 'row', gap: 6 },
  dot: { fontSize: 13, lineHeight: 20, color: base.sub },
  text: { flex: 1, fontSize: 13, lineHeight: 20, color: base.ink },
  note: { fontSize: 12, color: base.sub, textAlign: 'center' },
});
