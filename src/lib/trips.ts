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
  /** 여행하는 나라의 두 글자 코드(JP …). 안 정했으면 null */
  country: string | null;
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
  country: string | null;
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
  country?: string | null;
  daily_budget: number | string | null;
  invite_code: string;
  members: MemberRow[] | null;
};

/**
 * 메이트는 "members!members_trip_id_fkey"로 어느 연결로 읽을지 정해서 읽는다.
 * trips와 members를 둘 다 가리키는 표가 서버에 생기면(예전 free_days) 그냥 "members"로는
 * 어느 길인지 몰라 서버가 오류를 낸다. 이름을 정해 두면 그런 표가 있어도 읽힌다.
 */
const columns = (withCountry: boolean) =>
  `id, name, place, start_date, end_date, color, money_mode, currency, ${withCountry ? 'country, ' : ''}daily_budget, invite_code, members!members_trip_id_fkey(user_id, nickname, is_owner, can_edit, joined_at)`;

/**
 * 나라 칸(country)은 나중에 더한 것이라 서버에 그 SQL(trip_country)이 아직 없을 수 있다.
 * 없다는 답을 한 번 받으면 그 뒤로는 나라 칸 없이 읽고 쓴다. 앱을 다시 켜면 다시 확인한다.
 */
let hasCountryColumn = true;

/** 없는 칸을 읽거나 쓰려 했을 때의 오류인지 */
function isMissingColumn(error: ServerError): boolean {
  return error.code === '42703' || error.code === 'PGRST204';
}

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
    country: row.country ?? null,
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
  if (error.code === 'PN001') return new Error('이름은 한 글자만 쓸 수 있어요.');
  if (error.code === 'PN002') {
    return new Error('이 여행에 같은 이름을 쓰는 메이트가 있어요. 다른 글자로 넣어 주세요.');
  }
  if (error.code === '42501') return new Error('이 여행에서는 할 수 없는 일이에요.');
  return explainServerError(error, '여행');
}

export async function listTrips(): Promise<Trip[]> {
  let { data, error } = await client().from('trips').select(columns(hasCountryColumn));
  if (error && hasCountryColumn && isMissingColumn(error)) {
    hasCountryColumn = false;
    ({ data, error } = await client().from('trips').select(columns(false)));
  }
  if (error) throw explain(error);
  return (data as unknown as TripRow[]).map(toTrip);
}

/**
 * 여행을 만들고 새 여행의 id를 돌려준다. 만든 사람이 첫 메이트가 된다.
 * 통화와 나라도 같이 정한다. 서버에 새 SQL이 없으면 예전 방식으로 만든 뒤 통화만 따로 바꾼다.
 */
export async function createTrip(
  input: TripInput,
  nickname: string,
  currency: string,
): Promise<string> {
  const basics = {
    p_name: input.name,
    p_place: input.place,
    p_start_date: input.startDate,
    p_end_date: input.endDate,
    p_color: input.color,
    p_money_mode: input.moneyMode,
    p_nickname: nickname,
  };

  const made = await client().rpc('create_trip', {
    ...basics,
    p_currency: currency,
    p_country: input.country,
  });
  if (!made.error) return made.data as string;
  if (made.error.code !== 'PGRST202') throw explain(made.error);

  const old = await client().rpc('create_trip', basics);
  if (old.error) throw explain(old.error);
  const id = old.data as string;
  if (currency !== 'KRW') {
    // 여행은 이미 만들어졌다. 통화를 못 바꿔도 여행 화면에서 다시 바꿀 수 있으니 멈추지 않는다.
    try {
      await client().from('trips').update({ currency }).eq('id', id);
    } catch {
      // 연결이 끊긴 경우. 통화는 예산 화면에서 바꾼다.
    }
  }
  return id;
}

export async function updateTrip(id: string, input: TripInput): Promise<void> {
  const basics = {
    name: input.name.trim(),
    place: input.place.trim(),
    start_date: input.startDate,
    end_date: input.endDate,
    color: input.color,
    money_mode: input.moneyMode,
  };
  const save = (withCountry: boolean) =>
    client()
      .from('trips')
      .update(withCountry ? { ...basics, country: input.country } : basics)
      .eq('id', id)
      .select('id');

  let { data, error } = await save(hasCountryColumn);
  if (error && hasCountryColumn && isMissingColumn(error)) {
    hasCountryColumn = false;
    ({ data, error } = await save(false));
  }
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

/** 나중에 더한 기능이라 서버에 그 SQL이 아직 없을 수 있다. 어느 파일인지 알려 준다. */
function explainNewer(error: ServerError): Error {
  if (error.code === 'PGRST202') {
    return new Error(
      '서버에 이 기능이 아직 없어요. supabase/migrations의 mates_and_date_check SQL을 Supabase에서 실행해 주세요.',
    );
  }
  return explain(error);
}

/** 메이트를 내보낸다(만든 사람만). 초대 코드도 같이 바뀌고, 새 코드를 돌려준다. */
export async function removeMember(tripId: string, userId: string): Promise<string> {
  const { data, error } = await client().rpc('remove_member', { p_trip: tripId, p_user: userId });
  if (error) throw explainNewer(error);
  return String(data ?? '');
}

/** 초대 코드를 새로 만든다(만든 사람만). 예전 코드로는 더 들어올 수 없다. */
export async function resetInviteCode(tripId: string): Promise<string> {
  const { data, error } = await client().rpc('reset_invite_code', { p_trip: tripId });
  if (error) throw explainNewer(error);
  return String(data ?? '');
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

/** 메이트 이름 줄: 혼자 / 하늘, 지수 / 하늘 외 7명 */
export function memberNames(trip: Pick<Trip, 'members'>): string {
  const names = trip.members.map((m) => m.nickname);
  if (names.length <= 1) return '혼자';
  // 넷부터는 줄여 쓴다. "하늘 외 7명"
  if (names.length >= 4) return `${names[0]} 외 ${names.length - 1}명`;
  return names.join(', ');
}
