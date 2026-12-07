/** 브라우저에서는 폰 알림을 쓰지 않는다(reminders.ts의 빈 짝). */
import type { Reminder } from '@/lib/reminders-plan';

export const remindersSupported = false;

export async function enableReminders(): Promise<boolean> {
  return false;
}

export async function disableReminders(): Promise<void> {}

export async function syncReminders(_plan: readonly Reminder[]): Promise<void> {}

export function useReminderTap(): void {}
