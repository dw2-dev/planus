import type { ReactNode } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type TextInputProps,
} from 'react-native';

import { useAppTheme } from '@/theme/theme-context';
import { base } from '@/theme/themes';

/** 입력 칸 위의 작은 이름표 */
export function Label({ children }: { children: ReactNode }) {
  return <Text style={styles.label}>{children}</Text>;
}

/** 이름표가 붙은 한 줄 입력 칸 */
export function Field({ label, style, ...input }: TextInputProps & { label: string }) {
  return (
    <View style={styles.field}>
      <Label>{label}</Label>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor="#8A94A3"
        style={[styles.input, style]}
        {...input}
      />
    </View>
  );
}

type ButtonProps = {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  busy?: boolean;
};

/** 화면의 주된 버튼. 테마 색으로 채운다. */
export function PrimaryButton({ label, onPress, disabled, busy }: ButtonProps) {
  const { theme } = useAppTheme();
  const off = disabled || busy;

  return (
    <Pressable
      style={[styles.primary, { backgroundColor: theme.accent }, off && styles.off]}
      onPress={onPress}
      disabled={off}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!off, busy: !!busy }}>
      {busy ? (
        <ActivityIndicator color={theme.onAccent} />
      ) : (
        <Text style={[styles.primaryLabel, { color: theme.onAccent }]}>{label}</Text>
      )}
    </Pressable>
  );
}

/** 덜 중요한 버튼. 흰 바탕에 테두리 */
export function SecondaryButton({ label, onPress, disabled, busy }: ButtonProps) {
  const off = disabled || busy;

  return (
    <Pressable
      style={[styles.secondary, off && styles.off]}
      onPress={onPress}
      disabled={off}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!off, busy: !!busy }}>
      {busy ? (
        <ActivityIndicator color={base.ink} />
      ) : (
        <Text style={styles.secondaryLabel}>{label}</Text>
      )}
    </Pressable>
  );
}

/** 잘못됐을 때 보여 주는 빨간 상자. message가 없으면 그리지 않는다. */
export function ErrorBox({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <View style={styles.error} accessibilityRole="alert">
      <Text style={styles.errorText}>{message}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  label: { fontSize: 13, fontWeight: '500', color: base.sub },
  field: { gap: 6 },
  input: {
    height: 48,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: base.border,
    borderRadius: 12,
    backgroundColor: base.card,
    fontSize: 15,
    color: base.ink,
  },
  primary: { minHeight: 52, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  primaryLabel: { fontSize: 16, fontWeight: '700' },
  secondary: {
    minHeight: 52,
    paddingHorizontal: 16,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: base.border,
    backgroundColor: base.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryLabel: { fontSize: 14, fontWeight: '700', color: base.ink },
  off: { opacity: 0.45 },
  error: {
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 12,
    backgroundColor: base.dangerTint,
  },
  errorText: { fontSize: 13, color: base.danger },
});
