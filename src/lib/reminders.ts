/**
 * 폰 알림(마감 전날·당일, 출발 전날).
 *
 * 알림은 이 폰 안에서만 예약한다. 서버에서 보내는 알림(푸시)이 아니라서 기기 번호 같은 것을
 * 어디에도 보내지 않고, 인터넷이 없어도 울린다. 대신 앱을 열어야 새 할 일이 알림에 반영된다.
 */
import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import { useRouter } from 'expo-router';
import { useEffect } from 'react';
import { Platform } from 'react-native';

import { REMINDERS_KEY, setPref } from '@/lib/prefs';
import { reminderSignature, type Reminder } from '@/lib/reminders-plan';
import { readLocal, writeLocal } from '@/lib/storage';

export const remindersSupported = true;

const CHANNEL = 'deadlines';
const SIGNATURE_KEY = 'planus.remindersPlanned';

// 앱을 보고 있을 때도 알림을 띄운다(소리는 내지 않는다).
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: false,
    shouldSetBadge: false,
  }),
});

async function ensureChannel() {
  if (Platform.OS !== 'android') return;
  await Notifications.setNotificationChannelAsync(CHANNEL, {
    name: '마감 알림',
    importance: AndroidImportance.DEFAULT,
  });
}

/** 알림을 켠다. 폰이 알림을 허락하지 않으면 false */
export async function enableReminders(): Promise<boolean> {
  await ensureChannel();
  let permission = await Notifications.getPermissionsAsync();
  if (!permission.granted && permission.canAskAgain) {
    permission = await Notifications.requestPermissionsAsync();
  }
  if (!permission.granted) return false;
  setPref(REMINDERS_KEY, 'on');
  return true;
}

/** 알림을 끄고 예약해 둔 것을 모두 지운다. */
export async function disableReminders(): Promise<void> {
  setPref(REMINDERS_KEY, 'off');
  writeLocal(SIGNATURE_KEY, '');
  await Notifications.cancelAllScheduledNotificationsAsync();
}

let syncing = false;

/** 예약해 둔 알림을 지금 계획대로 맞춘다. 달라진 것이 없으면 아무것도 하지 않는다. */
export async function syncReminders(plan: readonly Reminder[]): Promise<void> {
  const signature = reminderSignature(plan);
  if (syncing || readLocal(SIGNATURE_KEY) === signature) return;
  syncing = true;
  try {
    const permission = await Notifications.getPermissionsAsync();
    if (!permission.granted) return;
    await ensureChannel();
    await Notifications.cancelAllScheduledNotificationsAsync();
    for (const item of plan) {
      await Notifications.scheduleNotificationAsync({
        content: { title: item.title, body: item.body, data: { tripId: item.tripId } },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DATE,
          date: item.at,
          channelId: CHANNEL,
        },
      });
    }
    writeLocal(SIGNATURE_KEY, signature);
  } catch {
    // 알림은 있으면 좋은 것이라, 예약에 실패해도 앱은 그대로 쓴다. 다음에 열 때 다시 해 본다.
  } finally {
    syncing = false;
  }
}

/** 알림을 눌러 앱을 열면 그 여행의 준비 화면으로 간다. */
export function useReminderTap(): void {
  const router = useRouter();
  const response = Notifications.useLastNotificationResponse();
  const tripId = response?.notification.request.content.data?.tripId;
  const responseId = response?.notification.request.identifier;

  useEffect(() => {
    if (typeof tripId !== 'string' || !responseId) return;
    router.push({ pathname: '/trips/[id]/prep', params: { id: tripId } });
    Notifications.clearLastNotificationResponse();
  }, [router, tripId, responseId]);
}
