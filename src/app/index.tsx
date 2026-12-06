import { Link } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ConnectionNotice } from '@/components/connection-notice';
import { useAppTheme } from '@/theme/theme-context';
import { base } from '@/theme/themes';

const steps = [
  { title: '여행 만들기', detail: '이름 · 날짜 · 달력 색' },
  { title: '메이트 초대', detail: '링크만 보내면 가입 없이 참여' },
  { title: '같이 체크', detail: '할 일 · 짐 · 일정 · 정산' },
];

// Link asChild의 자식에는 스타일 배열을 줄 수 없어서 StyleSheet.flatten으로 합친다.

/** 홈. 지금은 여행이 없을 때의 모습만 있다(시안 24). 달력과 여행 목록은 2단계에서 붙인다. */
export default function HomeScreen() {
  const { theme } = useAppTheme();

  return (
    <SafeAreaView style={[styles.screen, { backgroundColor: theme.background }]}>
      <View style={styles.header}>
        <Text style={styles.logo} accessibilityRole="header">
          planus
        </Text>
        <View style={styles.headerActions}>
          <Link href="/settings" asChild>
            <Pressable style={styles.textButton} accessibilityRole="button">
              <Text style={styles.textButtonLabel}>설정</Text>
            </Pressable>
          </Link>
          <Link href="/trips/new" asChild>
            <Pressable
              style={StyleSheet.flatten([styles.pill, { backgroundColor: theme.accent }])}
              accessibilityRole="button">
              <Text style={[styles.pillLabel, { color: theme.onAccent }]}>+ 새 여행</Text>
            </Pressable>
          </Link>
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        <ConnectionNotice />

        <View style={styles.card}>
          <View>
            <Text style={styles.cardTitle}>아직 여행이 없어요</Text>
            <Text style={styles.cardText}>
              준비할 것, 일정, 쓴 돈을 메이트와 한곳에서 챙겨요.
            </Text>
          </View>

          <View style={styles.steps}>
            {steps.map((step, index) => (
              <View key={step.title} style={styles.step}>
                <View style={[styles.stepNumber, { backgroundColor: theme.tint }]}>
                  <Text style={[styles.stepNumberLabel, { color: theme.accentText }]}>
                    {index + 1}
                  </Text>
                </View>
                <Text style={styles.stepTitle}>
                  {step.title} <Text style={styles.stepDetail}>{step.detail}</Text>
                </Text>
              </View>
            ))}
          </View>

          <Link href="/trips/new" asChild>
            <Pressable
              style={StyleSheet.flatten([styles.primary, { backgroundColor: theme.accent }])}
              accessibilityRole="button">
              <Text style={[styles.primaryLabel, { color: theme.onAccent }]}>첫 여행 만들기</Text>
            </Pressable>
          </Link>
        </View>

        <Link href="/join" asChild>
          <Pressable
            style={StyleSheet.flatten([styles.invite, { backgroundColor: theme.tint }])}
            accessibilityRole="button">
            <View style={styles.inviteText}>
              <Text style={styles.inviteTitle}>초대 링크를 받았나요?</Text>
              <Text style={styles.inviteDetail}>링크를 열고 닉네임만 넣으면 바로 함께해요</Text>
            </View>
            <Text style={[styles.chevron, { color: theme.accentText }]}>›</Text>
          </Pressable>
        </Link>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 14,
    paddingBottom: 10,
  },
  logo: { fontSize: 24, fontWeight: '700', color: base.ink },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  textButton: { minHeight: 44, paddingHorizontal: 12, justifyContent: 'center' },
  textButtonLabel: { fontSize: 14, fontWeight: '500', color: base.ink },
  pill: { minHeight: 44, paddingHorizontal: 16, borderRadius: 22, justifyContent: 'center' },
  pillLabel: { fontSize: 14, fontWeight: '500' },
  content: { paddingHorizontal: 20, paddingTop: 4, paddingBottom: 20, gap: 12 },
  card: { backgroundColor: base.card, borderRadius: 20, padding: 16, gap: 12 },
  cardTitle: { fontSize: 17, fontWeight: '700', color: base.ink },
  cardText: { marginTop: 2, fontSize: 13, color: base.sub },
  steps: { gap: 8 },
  step: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  stepNumber: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepNumberLabel: { fontSize: 13, fontWeight: '700' },
  stepTitle: { flex: 1, fontSize: 14, fontWeight: '700', color: base.ink },
  stepDetail: { fontSize: 12, fontWeight: '400', color: base.sub },
  primary: { minHeight: 52, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  primaryLabel: { fontSize: 16, fontWeight: '700' },
  invite: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 60,
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 20,
  },
  inviteText: { flex: 1 },
  inviteTitle: { fontSize: 14, fontWeight: '700', color: base.ink },
  inviteDetail: { fontSize: 12, color: base.sub },
  chevron: { fontSize: 20 },
});
