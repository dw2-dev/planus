import { useRouter } from 'expo-router';

import { TripForm } from '@/components/trip-form';
import { firstLetter } from '@/lib/nickname';
import { NICKNAME_KEY, readLocal, writeLocal } from '@/lib/storage';
import { createTrip } from '@/lib/trips';
import { refreshTrips } from '@/lib/use-trips';

/** 새 여행 만들기(시안 02). 여행지를 적으면 나라를 알아보고 통화까지 같이 정한다. */
export default function NewTripScreen() {
  const router = useRouter();

  return (
    <TripForm
      askNickname
      askCurrency
      initial={{ nickname: firstLetter(readLocal(NICKNAME_KEY)) }}
      submitLabel="여행 만들기"
      hint="메이트 초대는 만든 다음 여행 화면에서 해요"
      onSubmit={async ({ nickname, currency, ...input }) => {
        const id = await createTrip(input, nickname, currency);
        writeLocal(NICKNAME_KEY, nickname);
        await refreshTrips();
        router.replace({ pathname: '/trips/[id]', params: { id } });
      }}
    />
  );
}
