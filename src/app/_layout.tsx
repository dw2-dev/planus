import { Stack, type ErrorBoundaryProps } from 'expo-router';
import { StatusBar } from 'expo-status-bar';

import { View } from 'react-native';

import { EmptyState } from '@/components/empty-state';
import { PrimaryButton } from '@/components/form';
import { useOutboxSync } from '@/lib/outbox-sync';
import { SessionProvider } from '@/lib/session';
import { AppThemeProvider, useAppTheme } from '@/theme/theme-context';
import { base } from '@/theme/themes';

/** 여행 화면 아래 메뉴로 옮겨 올 때(nav 값이 있을 때)는 미끄러지는 효과 없이 바로 바꾼다. */
function tabScreen(title: string) {
  return ({ route }: { route: { params?: object } }) => ({
    title,
    animation: (route.params as { nav?: string } | undefined)?.nav ? ('none' as const) : undefined,
  });
}

function RootStack() {
  const { theme } = useAppTheme();
  // 인터넷이 없을 때 폰에 적어 둔 것을, 연결되면 서버에 올린다.
  useOutboxSync();

  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: theme.background },
        headerTintColor: base.ink,
        headerTitleStyle: { fontWeight: '700' },
        headerShadowVisible: false,
        headerBackButtonDisplayMode: 'minimal',
        contentStyle: { backgroundColor: theme.background },
      }}>
      <Stack.Screen name="index" options={{ title: '홈', headerShown: false }} />
      <Stack.Screen name="settings" options={{ title: '설정' }} />
      <Stack.Screen name="account" options={{ title: '계정' }} />
      <Stack.Screen name="privacy" options={{ title: '개인정보 처리방침' }} />
      <Stack.Screen name="trips/new" options={{ title: '새 여행' }} />
      <Stack.Screen name="trips/past" options={{ title: '지난 여행' }} />
      <Stack.Screen name="trips/[id]/index" options={tabScreen('여행')} />
      <Stack.Screen name="trips/[id]/edit" options={{ title: '여행 수정' }} />
      <Stack.Screen name="trips/[id]/mates" options={{ title: '메이트' }} />
      <Stack.Screen name="trips/[id]/dates" options={{ title: '날짜 정하기' }} />
      <Stack.Screen name="trips/[id]/prep" options={tabScreen('준비')} />
      <Stack.Screen name="trips/[id]/more" options={tabScreen('더보기')} />
      <Stack.Screen name="trips/[id]/todo" options={{ title: '할 일' }} />
      <Stack.Screen name="trips/[id]/packing-item" options={{ title: '짐' }} />
      <Stack.Screen name="trips/[id]/plan" options={tabScreen('일정')} />
      <Stack.Screen name="trips/[id]/stop" options={{ title: '장소와 이동' }} />
      <Stack.Screen name="trips/[id]/place" options={{ title: '가고 싶은 곳' }} />
      <Stack.Screen name="trips/[id]/review" options={{ title: '후기 남기기' }} />
      <Stack.Screen name="trips/[id]/late" options={{ title: '늦어졌어요' }} />
      <Stack.Screen name="trips/[id]/carry" options={{ title: '다음 여행에 가져가기' }} />
      <Stack.Screen name="trips/[id]/money" options={tabScreen('예산')} />
      <Stack.Screen name="trips/[id]/expense" options={{ title: '지출 입력' }} />
      <Stack.Screen name="trips/[id]/expense-review" options={{ title: '지출 후기' }} />
      <Stack.Screen name="trips/[id]/fund" options={{ title: '가진 돈' }} />
      <Stack.Screen name="trips/[id]/wish" options={{ title: '사고 싶은 것' }} />
      <Stack.Screen name="trips/[id]/settle-send" options={{ title: '금액만 따로 적기' }} />
      <Stack.Screen name="trips/[id]/money-settings" options={{ title: '통화와 하루 예산' }} />
      <Stack.Screen name="trips/[id]/docs" options={{ title: '서류' }} />
      <Stack.Screen name="trips/[id]/doc" options={{ title: '서류' }} />
      <Stack.Screen name="trips/[id]/phrases" options={{ title: '회화' }} />
      <Stack.Screen name="join" options={{ title: '초대받은 여행' }} />
    </Stack>
  );
}

/** 화면을 그리다 오류가 나면 흰 화면 대신 이 안내를 보여 준다. */
export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  return (
    <AppThemeProvider>
      <ErrorScreen message={error.message} onRetry={retry} />
    </AppThemeProvider>
  );
}

function ErrorScreen({ message, onRetry }: { message: string; onRetry: () => void }) {
  const { theme } = useAppTheme();
  return (
    <View
      style={{ flex: 1, justifyContent: 'center', padding: 24, backgroundColor: theme.background }}>
      <EmptyState
        peanut
        title="화면을 보여 주다 문제가 생겼어요"
        text={`다시 시도해도 같으면 앱을 껐다 켜 주세요. 적어 둔 것은 서버에 그대로 있어요.\n(${message})`}>
        <PrimaryButton label="다시 시도" onPress={onRetry} />
      </EmptyState>
    </View>
  );
}

export default function RootLayout() {
  return (
    <AppThemeProvider>
      <SessionProvider>
        <StatusBar style="dark" />
        <RootStack />
      </SessionProvider>
    </AppThemeProvider>
  );
}
