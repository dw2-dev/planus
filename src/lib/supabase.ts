import 'react-native-url-polyfill/auto';
import 'expo-sqlite/localStorage/install';

import { createClient, type SupabaseClient } from '@supabase/supabase-js';

import { sessionStorage } from '@/lib/session-storage';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const publishableKey = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

/**
 * .env에 주소와 키가 없으면 null이다. 그때도 앱은 켜지고, 화면에 "서버 연결 전"이라고 보인다.
 * 여기에는 공개용(publishable) 키만 쓴다. secret 키는 앱에 넣지 않는다.
 */
export const supabase: SupabaseClient | null =
  url && publishableKey
    ? createClient(url, publishableKey, {
        auth: {
          // 폰에서는 보안 저장소, 웹에서는 브라우저 저장소
          storage: sessionStorage,
          autoRefreshToken: true,
          persistSession: true,
          detectSessionInUrl: false,
        },
      })
    : null;
