import { Link } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { PeanutNote } from '@/components/peanut-note';
import { useAppTheme } from '@/theme/theme-context';
import { base } from '@/theme/themes';

/**
 * 홈의 "시작" 탭. 처음 온 사람이 무엇을 누를지 헷갈리지 않게 할 일 두 가지만 크게 둔다.
 * 여행이 하나도 없으면 앱을 열었을 때 이 탭이 먼저 보인다.
 */
export function HomeStart({ hasTrips }: { hasTrips: boolean }) {
  const { theme } = useAppTheme();

  return (
    <View style={styles.wrap}>
      <PeanutNote
        title={hasTrips ? '여행을 하나 더 챙길까요?' : '어서 와요, 어떻게 시작할까요?'}
        text="친구와 여행 준비, 일정, 쓴 돈을 같이 챙겨요. 가입은 필요 없어요."
      />

      <Link href="/trips/new" asChild>
        <Pressable
          style={StyleSheet.flatten([styles.big, { backgroundColor: theme.accent }])}
          accessibilityRole="button"
          accessibilityLabel="새 여행 만들기">
          <View style={styles.bigText}>
            <Text style={[styles.bigTitle, { color: theme.onAccent }]}>새 여행 만들기</Text>
            <Text style={[styles.bigDetail, { color: theme.onAccent }]}>
              이름과 여행지만 넣으면 바로 시작돼요
            </Text>
          </View>
          <Text style={[styles.chevron, { color: theme.onAccent }]}>›</Text>
        </Pressable>
      </Link>

      <Link href="/join" asChild>
        <Pressable
          style={StyleSheet.flatten([styles.big, styles.plain])}
          accessibilityRole="button"
          accessibilityLabel="초대 코드로 참가하기">
          <View style={styles.bigText}>
            <Text style={styles.bigTitle}>초대 코드로 참가하기</Text>
            <Text style={styles.bigDetail}>메이트가 보내 준 코드와 내 이름만 넣어요</Text>
          </View>
          <Text style={[styles.chevron, { color: theme.accentText }]}>›</Text>
        </Pressable>
      </Link>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 14 },
  big: {
    minHeight: 104,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 18,
    paddingHorizontal: 20,
    borderRadius: 22,
  },
  plain: { backgroundColor: base.card, borderWidth: 1, borderColor: base.border },
  bigText: { flex: 1, gap: 4 },
  bigTitle: { fontSize: 20, fontWeight: '700', color: base.ink },
  bigDetail: { fontSize: 14, color: base.sub },
  chevron: { fontSize: 26 },
});
