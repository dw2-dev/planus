/**
 * 서류 보관함의 웹 쪽. 브라우저에는 "이 앱만 쓰는 잠긴 공간"이 없어서 서류를 받지 않는다.
 * 폰 쪽(docs.ts)과 같은 이름을 내보내되, 화면은 docsSupported를 보고 안내만 한다.
 */
import type { DocMeta, Picked, TripDoc, UnlockResult } from '@/lib/docs-types';

export * from '@/lib/docs-types';

export const docsSupported = false;

const PHONE_ONLY = '서류 보관함은 폰 앱에서만 쓸 수 있어요.';

export function isLockOn(): boolean {
  return true;
}

export function setLockOn(_on: boolean): void {}

export function isUnlocked(): boolean {
  return false;
}

export function lockNow(): void {}

export async function unlock(): Promise<UnlockResult> {
  return 'failed';
}

export function listDocs(_tripId: string): TripDoc[] {
  return [];
}

export async function addDoc(_tripId: string, _picked: Picked, _meta: DocMeta): Promise<TripDoc> {
  throw new Error(PHONE_ONLY);
}

export function updateDoc(_tripId: string, _id: string, _meta: DocMeta): void {
  throw new Error(PHONE_ONLY);
}

export function deleteDoc(_tripId: string, _id: string): void {
  throw new Error(PHONE_ONLY);
}

export function deleteTripDocs(_tripId: string): void {}

export function countAllDocs(): number {
  return 0;
}

export function deleteAllDocs(): void {}

export function docUri(_tripId: string, _doc: TripDoc): string {
  return '';
}

export async function openDoc(_tripId: string, _doc: TripDoc): Promise<void> {
  throw new Error(PHONE_ONLY);
}

export async function sendDoc(_tripId: string, _doc: TripDoc): Promise<void> {
  throw new Error(PHONE_ONLY);
}

export async function pickPhoto(): Promise<Picked | null> {
  throw new Error(PHONE_ONLY);
}

export async function takePhoto(): Promise<Picked | null> {
  throw new Error(PHONE_ONLY);
}

export async function pickFile(): Promise<Picked | null> {
  throw new Error(PHONE_ONLY);
}
