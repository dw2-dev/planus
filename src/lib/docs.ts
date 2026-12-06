/**
 * 서류 보관함: 항공권, 바우처, 여권 사본 같은 파일을 이 폰의 앱 전용 공간에만 저장한다.
 * 파일도, 서류 이름도 서버에 보내지 않는다. 메이트에게 보여 주려면 메신저로 직접 보낸다.
 * 웹에서는 쓸 수 없고(docs.web.ts), 폰에서만 동작한다.
 */
import * as DocumentPicker from 'expo-document-picker';
import { Directory, File, Paths } from 'expo-file-system';
import * as ImagePicker from 'expo-image-picker';
import * as LocalAuthentication from 'expo-local-authentication';
import * as Sharing from 'expo-sharing';

import type { DocMeta, Picked, TripDoc, UnlockResult } from '@/lib/docs-types';
import { readLocal, writeLocal } from '@/lib/storage';

export * from '@/lib/docs-types';

export const docsSupported = true;

// ---------------------------------------------------------------------------
// 잠금
// ---------------------------------------------------------------------------

const LOCK_KEY = 'planus.docsLock';
/** 한 번 풀면 이만큼은 다시 묻지 않는다. */
const UNLOCK_MS = 5 * 60 * 1000;
let unlockedAt = 0;

/** 보관함을 열 때 잠금을 쓰는지. 따로 끄지 않았으면 켜져 있다. */
export function isLockOn(): boolean {
  return readLocal(LOCK_KEY) !== 'off';
}

export function setLockOn(on: boolean): void {
  writeLocal(LOCK_KEY, on ? 'on' : 'off');
}

export function isUnlocked(): boolean {
  return !isLockOn() || Date.now() - unlockedAt < UNLOCK_MS;
}

export function lockNow(): void {
  unlockedAt = 0;
}

/** 얼굴 인식, 지문, 또는 폰 비밀번호로 잠금을 푼다. */
export async function unlock(): Promise<UnlockResult> {
  if (!isLockOn()) return 'ok';
  const level = await LocalAuthentication.getEnrolledLevelAsync();
  if (level === LocalAuthentication.SecurityLevel.NONE) {
    // 폰에 화면 잠금이 아예 없으면 막을 방법이 없다. 열어 주되 화면에서 알린다.
    unlockedAt = Date.now();
    return 'no-lock';
  }
  const result = await LocalAuthentication.authenticateAsync({
    promptMessage: '서류 보관함 열기',
    cancelLabel: '취소',
  });
  if (!result.success) return 'failed';
  unlockedAt = Date.now();
  return 'ok';
}

// ---------------------------------------------------------------------------
// 저장
// ---------------------------------------------------------------------------

function folder(tripId: string): Directory {
  const dir = new Directory(Paths.document, 'docs', tripId);
  if (!dir.exists) dir.create({ intermediates: true, idempotent: true });
  return dir;
}

function indexFile(tripId: string): File {
  return new File(folder(tripId), 'index.json');
}

function writeIndex(tripId: string, docs: TripDoc[]): void {
  const file = indexFile(tripId);
  if (!file.exists) file.create({ intermediates: true });
  file.writeSync(JSON.stringify(docs));
}

export function listDocs(tripId: string): TripDoc[] {
  try {
    const file = indexFile(tripId);
    if (!file.exists) return [];
    const parsed: unknown = JSON.parse(file.textSync());
    return Array.isArray(parsed) ? (parsed as TripDoc[]) : [];
  } catch {
    return [];
  }
}

function extensionOf(picked: Picked): string {
  const fromName = /\.([a-zA-Z0-9]{1,5})$/.exec(picked.name)?.[1];
  if (fromName) return fromName.toLowerCase();
  if (picked.mime === 'application/pdf') return 'pdf';
  if (picked.mime === 'image/png') return 'png';
  return 'jpg';
}

function newId(): string {
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
}

/** 고른 파일을 보관함으로 복사해 넣는다. */
export async function addDoc(tripId: string, picked: Picked, meta: DocMeta): Promise<TripDoc> {
  const id = newId();
  const fileName = `${id}.${extensionOf(picked)}`;
  await new File(picked.uri).copy(new File(folder(tripId), fileName));
  const doc: TripDoc = {
    id,
    ...meta,
    title: meta.title.trim(),
    note: meta.note.trim(),
    fileName,
    mime: picked.mime,
    addedAt: new Date().toISOString(),
  };
  writeIndex(tripId, [...listDocs(tripId), doc]);
  return doc;
}

export function updateDoc(tripId: string, id: string, meta: DocMeta): void {
  writeIndex(
    tripId,
    listDocs(tripId).map((doc) =>
      doc.id === id ? { ...doc, ...meta, title: meta.title.trim(), note: meta.note.trim() } : doc,
    ),
  );
}

export function deleteDoc(tripId: string, id: string): void {
  const docs = listDocs(tripId);
  const doc = docs.find((d) => d.id === id);
  if (doc) {
    const file = new File(folder(tripId), doc.fileName);
    if (file.exists) file.delete();
  }
  writeIndex(
    tripId,
    docs.filter((d) => d.id !== id),
  );
}

/** 여행을 지우거나 나갈 때 그 여행의 서류를 이 폰에서 지운다. 실패해도 여행 지우기는 막지 않는다. */
export function deleteTripDocs(tripId: string): void {
  try {
    const dir = new Directory(Paths.document, 'docs', tripId);
    if (dir.exists) dir.delete();
  } catch {
    // 못 지웠으면 설정의 "이 폰의 서류 모두 지우기"로 지울 수 있다.
  }
}

/** 이 폰에 넣어 둔 서류가 모두 몇 장인지(여행을 가리지 않고) */
export function countAllDocs(): number {
  try {
    const root = new Directory(Paths.document, 'docs');
    if (!root.exists) return 0;
    return root
      .list()
      .reduce((sum, entry) => (entry instanceof Directory ? sum + listDocs(entry.name).length : sum), 0);
  } catch {
    return 0;
  }
}

/** 이 폰의 서류를 모두 지운다. */
export function deleteAllDocs(): void {
  const root = new Directory(Paths.document, 'docs');
  if (root.exists) root.delete();
}

function fileOf(tripId: string, doc: TripDoc): File {
  return new File(folder(tripId), doc.fileName);
}

/** 화면에 사진을 그릴 때 쓰는 주소 */
export function docUri(tripId: string, doc: TripDoc): string {
  return fileOf(tripId, doc).uri;
}

/** 폰의 미리보기로 연다(PDF, 사진). 인터넷이 없어도 열린다. */
export async function openDoc(tripId: string, doc: TripDoc): Promise<void> {
  const file = fileOf(tripId, doc);
  if (!file.exists) throw new Error('파일을 찾지 못했어요. 지우고 다시 넣어 주세요.');
  if (!(await file.canPreview({ mimeType: doc.mime }))) {
    throw new Error('이 폰에 이 파일을 열 수 있는 앱이 없어요.');
  }
  await file.preview({ title: doc.title, mimeType: doc.mime });
}

/** 공유 창을 띄운다. 메신저를 골라 메이트에게 직접 보낸다. */
export async function sendDoc(tripId: string, doc: TripDoc): Promise<void> {
  const file = fileOf(tripId, doc);
  if (!file.exists) throw new Error('파일을 찾지 못했어요. 지우고 다시 넣어 주세요.');
  if (!(await Sharing.isAvailableAsync())) throw new Error('이 폰에서는 보내기를 쓸 수 없어요.');
  await Sharing.shareAsync(file.uri, { mimeType: doc.mime, dialogTitle: doc.title });
}

// ---------------------------------------------------------------------------
// 고르기
// ---------------------------------------------------------------------------

/** 사진첩에서 사진 한 장 */
export async function pickPhoto(): Promise<Picked | null> {
  const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: 'images', quality: 1 });
  if (result.canceled || !result.assets[0]) return null;
  const asset = result.assets[0];
  return {
    uri: asset.uri,
    name: asset.fileName ?? 'photo.jpg',
    mime: asset.mimeType ?? 'image/jpeg',
  };
}

/** 카메라로 바로 찍기. 카메라를 허락하지 않으면 알려 준다. */
export async function takePhoto(): Promise<Picked | null> {
  const permission = await ImagePicker.requestCameraPermissionsAsync();
  if (!permission.granted) {
    throw new Error('카메라를 쓸 수 있게 허락해야 찍을 수 있어요. 폰 설정에서 바꿀 수 있어요.');
  }
  const result = await ImagePicker.launchCameraAsync({ mediaTypes: 'images', quality: 1 });
  if (result.canceled || !result.assets[0]) return null;
  const asset = result.assets[0];
  return {
    uri: asset.uri,
    name: asset.fileName ?? 'photo.jpg',
    mime: asset.mimeType ?? 'image/jpeg',
  };
}

/** PDF나 사진 파일 하나 */
export async function pickFile(): Promise<Picked | null> {
  const result = await DocumentPicker.getDocumentAsync({
    type: ['application/pdf', 'image/*'],
    copyToCacheDirectory: true,
    multiple: false,
  });
  if (result.canceled || !result.assets[0]) return null;
  const asset = result.assets[0];
  return {
    uri: asset.uri,
    name: asset.name,
    mime: asset.mimeType ?? (/\.pdf$/i.test(asset.name) ? 'application/pdf' : 'image/jpeg'),
  };
}
