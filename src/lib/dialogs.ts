/** 폰과 웹에서 똑같이 쓰는 확인 창, 복사, 공유. */
import * as Clipboard from 'expo-clipboard';
import { Alert, Platform, Share } from 'react-native';

/** "정말 할까요?"를 묻는다. 하겠다고 하면 true */
export function confirm(title: string, message: string, okLabel: string): Promise<boolean> {
  if (Platform.OS === 'web') {
    return Promise.resolve(window.confirm(`${title}\n\n${message}`));
  }
  return new Promise((resolve) => {
    Alert.alert(
      title,
      message,
      [
        { text: '취소', style: 'cancel', onPress: () => resolve(false) },
        { text: okLabel, style: 'destructive', onPress: () => resolve(true) },
      ],
      { cancelable: true, onDismiss: () => resolve(false) },
    );
  });
}

export async function copyText(text: string): Promise<boolean> {
  try {
    return await Clipboard.setStringAsync(text);
  } catch {
    return false;
  }
}

/** 공유 창을 연다. 공유 창이 없는 곳(일부 브라우저)에서는 복사하고 'copied'를 돌려준다. */
export async function shareText(message: string): Promise<'shared' | 'copied' | 'failed'> {
  if (Platform.OS === 'web') {
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({ text: message });
        return 'shared';
      } catch {
        // 사용자가 닫았거나 막힌 경우: 복사로 넘어간다.
      }
    }
    return (await copyText(message)) ? 'copied' : 'failed';
  }
  try {
    await Share.share({ message });
    return 'shared';
  } catch {
    return 'failed';
  }
}
