import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';

import { SessionProvider } from '@/lib/session';
import { AppThemeProvider, useAppTheme } from '@/theme/theme-context';
import { base } from '@/theme/themes';

function RootStack() {
  const { theme } = useAppTheme();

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
      <Stack.Screen name="trips/new" options={{ title: '새 여행' }} />
      <Stack.Screen name="join" options={{ title: '초대받은 여행' }} />
    </Stack>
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
