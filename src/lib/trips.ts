/**
 * 여행과 메이트를 서버에서 읽고 쓴다.
 * 누가 무엇을 볼 수 있는지는 서버 규칙(supabase/migrations)이 정하고, 여기서는 부르기만 한다.
 */
import type { DateKey } from '@/lib/dates';
import { explainServerError, type ServerError } from '@/lib/errors';
import { supabase } from '@/lib/supabase';

export type MoneyMode = 'pool' | 'split';

export type Member = {
  userId: string;
  nickname: string;
  isOwner: boolean;
  canEdit: boolean;
  joinedAt: string;
};

export type Trip = {
  id: string;
  name: string;
  place: string;
  startDate: DateKey | null;
  endDate: DateKey | null;
  color: string;
  moneyMode: MoneyMode;
  /** 돈을 적을 때 쓰는 통화(KRW, JPY …) */
  currency: string;
  /** 하루에 쓰기로 한 돈. 안 정했으면 null */
  dailyBudget: number | null;
  inviteCode: string;
  members: Member[];
};

export type TripInput = {
  name: string;
  place: string;
  startDate: DateKey | null;
  endDate: DateKey | null;
  color: string;
  moneyMode: MoneyMode;
};

export type TripPreview = {
  id: string;
  name: string;
  place: string;
  startDate: DateKey | null;
  endDate: DateKey | null;
  color: string;
  ownerNickname: string | null;
  memberCount: number;
  alreadyMember: boolean;
};

type MemberRow = {
  user_id: string;
  nickname: string;
  is_owner: boolean;
  can_edit: boolean;
  joined_at: string;
};

type TripRow = {
  id: string;
  name: string;
  place: string;
  start_date: string | null;
  end_date: string | null;
  color: string;
  money_mode: MoneyMode;
  currency: string;
  daily_budget: number | string | null;
  invite_code: string;
  members: MemberRow[] | null;
};

const TRIP_COLUMNS =
  'id, name, place, start_date, end_date, color, money_mode, currency, daily_budget, invite_code, members(user_id, nickname, is_owner, can_edit, joined_at)';

function toTrip(row: TripRow): Trip {
  const members = (row.members ?? [])
    .map((m) => ({
      userId: m.user_id,
      nickname: m.nickname,
      isOwner: m.is_owner,
      canEdit: m.can_edit,
      joinedAt: m.joined_at,
    }))
    // 만든 사람이 맨 앞, 그다음은 들어온 순서
    .sort((a, b) => Number(b.isOwner) - Number(a.isOwner) || a.joinedAt.localeCompare(b.joinedAt));

  return {
    id: row.id,
    name: row.name,
    place: row.place,
    startDate: row.start_date,
    endDate: row.end_date,
    color: row.color,
    moneyMode: row.money_mode,
    currency: row.currency,
    dailyBudget: row.daily_budget === null ? null : Number(row.daily_budget),
    inviteCode: row.invite_code,
    members,
  };
}

function client() {
  if (!supabase) throw new Error('서버에 연결되지 않았어요');
  return supabase;
}


/** 서버가 준 오류를 사람이 읽을 말로 바꾼다. */
function explain(error: ServerError): Error {
  if (error.code === 'P0002') return new Error('초대 코드를 찾지 못했어요. 다시 확인해 주세요.');
  if (error.code === '42501') return new Error('이 여행에서는 할 수 없는 일이에요.');
  return explainServerError(error, '여행');
}

export async function listTrips(): Promise<Trip[]> {
  const { data, error } = await client().from('trips').select(TRIP_COLUMNS);
  if (error) throw explain(error);
  return (data as unknown as TripRow[]).map(toTrip);
}

/** 여행을 만들고 새 여행의 id를 돌려준다. 만든 사람이 첫 메이트가 된다. */
export async function createTrip(input: TripInput, nickname: string): Promise<string> {
  const { data, error } = await client().rpc('create_trip', {
    p_name: input.name,
    p_place: input.place,
    p_start_date: input.startDate,
    p_end_date: input.endDate,
    p_color: input.color,
    p_money_mode: input.moneyMode,
    p_nickname: nickname,
  });
  if (error) throw explain(error);
  return data as string;
}

export async function updateTrip(id: string, input: TripInput): Promise<void> {
  const { data, error } = await client()
    .from('trips')
    .update({
      name: input.name.trim(),
      place: input.place.trim(),
      start_date: input.startDate,
      end_date: input.endDate,
      color: input.color,
      money_mode: input.moneyMode,
    })
    .eq('id', id)
    .select('id');
  if (error) throw explain(error);
  // 규칙에 막히면 오류 없이 0줄이 돌아온다.
  if (!data || data.length === 0) throw new Error('보기만 할 수 있는 여행이라 고칠 수 없어요.');
}

/** 통화와 하루 예산을 정한다. */
export async function updateTripMoney(
  id: string,
  input: { currency: string; dailyBudget: number | null },
): Promise<void> {
  const { data, error } = await client()
    .from('trips')
    .update({ currency: input.currency, daily_budget: input.dailyBudget })
    .eq('id', id)
    .select('id');
  if (error) throw explain(error);
  if (!data || data.length === 0) throw new Error('보기만 할 수 있는 여행이라 고칠 수 없어요.');
}

export async function deleteTrip(id: string): Promise<void> {
  const { data, error } = await client().from('trips').delete().eq('id', id).select('id');
  if (error) throw explain(error);
  if (!data || data.length === 0) throw new Error('여행을 만든 사람만 지울 수 있어요.');
}

/** 초대 코드로 여행을 미리 본다. 없는 코드면 null */
export async function findTripByCode(code: string): Promise<TripPreview | null> {
  const { data, error } = await client().rpc('find_trip_by_code', { p_code: code });
  if (error) throw explain(error);
  const row = (data as unknown as Record<string, unknown>[] | null)?.[0];
  if (!row) return null;
  return {
    id: row.id as string,
    name: row.name as string,
    place: row.place as string,
    startDate: (row.start_date as string | null) ?? null,
    endDate: (row.end_date as string | null) ?? null,
    color: row.color as string,
    ownerNickname: (row.owner_nickname as string | null) ?? null,
    memberCount: row.member_count as number,
    alreadyMember: row.already_member as boolean,
  };
}

/** 초대 코드로 참여하고 그 여행의 id를 돌려준다. */
export async function joinTrip(code: string, nickname: string): Promise<string> {
  const { data, error } = await client().rpc('join_trip', { p_code: code, p_nickname: nickname });
  if (error) throw explain(error);
  return data as string;
}

export async function setMemberCanEdit(
  tripId: string,
  userId: string,
  canEdit: boolean,
): Promise<void> {
  const { error } = await client().rpc('set_member_can_edit', {
    p_trip: tripId,
    p_user: userId,
    p_can_edit: canEdit,
  });
  if (error) throw explain(error);
}

export async function leaveTrip(tripId: string, userId: string): Promise<void> {
  const { data, error } = await client()
    .from('members')
    .delete()
    .eq('trip_id', tripId)
    .eq('user_id', userId)
    .select('user_id');
  if (error) throw explain(error);
  if (!data || data.length === 0) throw new Error('여행을 만든 사람은 나갈 수 없어요.');
}

/** 초대 코드를 읽기 좋게: ABCD-2345 */
export function formatInviteCode(code: string): string {
  return code.length === 8 ? `${code.slice(0, 4)}-${code.slice(4)}` : code;
}

/** 메이트 이름 줄: 혼자 / 하늘, 지수 */
export function memberNames(trip: Pick<Trip, 'members'>): string {
  if (trip.members.length <= 1) return '혼자';
  return trip.members.map((m) => m.nickname).join(', ');
}
