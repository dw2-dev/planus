/**
 * 기본 회화 문장(시안 16). 앱에 들어 있어서 인터넷이 없어도 보인다.
 * 현지 말 + 한글로 적은 소리 + 영어를 함께 보여 준다.
 */
import { readLocal, writeLocal } from '@/lib/storage';

export type PhraseLang = 'ja' | 'zh' | 'en';

export const phraseLangs: { key: PhraseLang; label: string }[] = [
  { key: 'ja', label: '일본어' },
  { key: 'zh', label: '중국어' },
  { key: 'en', label: '영어만' },
];

export type PhraseCategory = 'basic' | 'food' | 'move' | 'shop' | 'help';

export const phraseCategories: { key: PhraseCategory; label: string }[] = [
  { key: 'basic', label: '기본' },
  { key: 'food', label: '식당' },
  { key: 'move', label: '교통' },
  { key: 'shop', label: '쇼핑' },
  { key: 'help', label: '응급' },
];

export type Phrase = {
  category: PhraseCategory;
  ko: string;
  en: string;
  ja: string;
  /** 일본어 소리를 한글로 */
  jaSound: string;
  /** 중국어(간체) */
  zh: string;
  /** 중국어 소리를 한글로 */
  zhSound: string;
};

const p = (
  category: PhraseCategory,
  ko: string,
  en: string,
  ja: string,
  jaSound: string,
  zh: string,
  zhSound: string,
): Phrase => ({ category, ko, en, ja, jaSound, zh, zhSound });

export const phrases: Phrase[] = [
  p('basic', '안녕하세요', 'Hello.', 'こんにちは', '콘니치와', '你好', '니하오'),
  p(
    'basic',
    '감사합니다',
    'Thank you.',
    'ありがとうございます',
    '아리가토- 고자이마스',
    '谢谢',
    '셰셰',
  ),
  p('basic', '죄송합니다', "I'm sorry.", 'すみません', '스미마센', '对不起', '뚜이부치'),
  p('basic', '저기요', 'Excuse me.', 'すみません', '스미마센', '不好意思', '부하오이쓰'),
  p(
    'basic',
    '영어 할 줄 아세요?',
    'Do you speak English?',
    '英語は話せますか？',
    '에-고와 하나세마스카',
    '你会说英语吗？',
    '니 후이 슈어 잉위 마',
  ),
  p(
    'basic',
    '화장실이 어디예요?',
    'Where is the restroom?',
    'トイレはどこですか？',
    '토이레와 도코데스카',
    '洗手间在哪里？',
    '시쇼우지엔 짜이 나리',
  ),
  p(
    'basic',
    '사진 좀 찍어 주시겠어요?',
    'Could you take a photo for me?',
    '写真を撮ってもらえますか？',
    '샤신오 톳테 모라에마스카',
    '可以帮我拍照吗？',
    '커이 방 워 파이자오 마',
  ),

  p('food', '두 명이에요', 'Table for two, please.', '二人です', '후타리데스', '两位', '량 웨이'),
  p(
    'food',
    '이거 주세요',
    "I'll have this, please.",
    'これをください',
    '코레오 쿠다사이',
    '我要这个',
    '워 야오 쩌거',
  ),
  p(
    'food',
    '영어 메뉴 있나요?',
    'Do you have an English menu?',
    '英語のメニューはありますか？',
    '에-고노 메뉴-와 아리마스카',
    '有英文菜单吗？',
    '요우 잉원 차이단 마',
  ),
  p(
    'food',
    '물 좀 주세요',
    'Water, please.',
    'お水をください',
    '오미즈오 쿠다사이',
    '请给我水',
    '칭 게이 워 수이',
  ),
  p(
    'food',
    '알레르기가 있어요',
    'I have a food allergy.',
    'アレルギーがあります',
    '아레루기-가 아리마스',
    '我有过敏',
    '워 요우 궈민',
  ),
  p(
    'food',
    '계산해 주세요',
    'Check, please.',
    'お会計お願いします',
    '오카이케- 오네가이시마스',
    '买单',
    '마이단',
  ),
  p(
    'food',
    '카드 되나요?',
    'Can I pay by card?',
    'カードは使えますか？',
    '카-도와 츠카에마스카',
    '可以刷卡吗？',
    '커이 솨카 마',
  ),

  p(
    'move',
    '이 주소로 가 주세요',
    'Please take me to this address.',
    'この住所までお願いします',
    '코노 쥬-쇼마데 오네가이시마스',
    '请到这个地址',
    '칭 따오 쩌거 디즈',
  ),
  p(
    'move',
    '역이 어디예요?',
    'Where is the station?',
    '駅はどこですか？',
    '에키와 도코데스카',
    '地铁站在哪里？',
    '디티에잔 짜이 나리',
  ),
  p(
    'move',
    '이거 공항 가나요?',
    'Does this go to the airport?',
    'これは空港に行きますか？',
    '코레와 쿠-코-니 이키마스카',
    '这个去机场吗？',
    '쩌거 취 지창 마',
  ),
  p(
    'move',
    '표는 어디서 사요?',
    'Where can I buy a ticket?',
    '切符はどこで買えますか？',
    '킷푸와 도코데 카에마스카',
    '在哪里买票？',
    '짜이 나리 마이 퍄오',
  ),
  p(
    'move',
    '얼마나 걸려요?',
    'How long does it take?',
    'どのくらいかかりますか？',
    '도노쿠라이 카카리마스카',
    '要多长时间？',
    '야오 뚜어 창 스지엔',
  ),
  p(
    'move',
    '여기서 내릴게요',
    "I'll get off here.",
    'ここで降ります',
    '코코데 오리마스',
    '我在这里下车',
    '워 짜이 쩌리 샤처',
  ),

  p(
    'shop',
    '얼마예요?',
    'How much is this?',
    'いくらですか？',
    '이쿠라데스카',
    '多少钱？',
    '뚜어샤오 치엔',
  ),
  p(
    'shop',
    '면세 되나요?',
    'Can I get this tax-free?',
    '免税できますか？',
    '멘제- 데키마스카',
    '可以退税吗？',
    '커이 투이수이 마',
  ),
  p(
    'shop',
    '입어 봐도 돼요?',
    'Can I try this on?',
    '試着してもいいですか？',
    '시챠쿠 시테모 이-데스카',
    '可以试穿吗？',
    '커이 스촨 마',
  ),
  p(
    'shop',
    '다른 색 있어요?',
    'Do you have this in another color?',
    '他の色はありますか？',
    '호카노 이로와 아리마스카',
    '有别的颜色吗？',
    '요우 비에더 옌써 마',
  ),
  p(
    'shop',
    '봉투 주세요',
    'A bag, please.',
    '袋をください',
    '후쿠로오 쿠다사이',
    '请给我袋子',
    '칭 게이 워 따이즈',
  ),
  p(
    'shop',
    '그냥 볼게요',
    "I'm just looking.",
    '見ているだけです',
    '미테이루 다케데스',
    '我只是看看',
    '워 즈스 칸칸',
  ),

  p(
    'help',
    '도와주세요',
    'Please help me.',
    '助けてください',
    '타스케테 쿠다사이',
    '请帮帮我',
    '칭 방방 워',
  ),
  p(
    'help',
    '몸이 안 좋아요',
    "I don't feel well.",
    '具合が悪いです',
    '구아이가 와루이데스',
    '我不舒服',
    '워 뿌 수푸',
  ),
  p(
    'help',
    '병원이 어디예요?',
    'Where is the hospital?',
    '病院はどこですか？',
    '뵤-인와 도코데스카',
    '医院在哪里？',
    '이위엔 짜이 나리',
  ),
  p(
    'help',
    '여권을 잃어버렸어요',
    'I lost my passport.',
    'パスポートをなくしました',
    '파스포-토오 나쿠시마시타',
    '我的护照丢了',
    '워 더 후자오 띠우 러',
  ),
  p(
    'help',
    '경찰을 불러 주세요',
    'Please call the police.',
    '警察を呼んでください',
    '케-사츠오 욘데 쿠다사이',
    '请叫警察',
    '칭 쟈오 징차',
  ),
  p(
    'help',
    '길을 잃었어요',
    "I'm lost.",
    '道に迷いました',
    '미치니 마요이마시타',
    '我迷路了',
    '워 미루 러',
  ),
];

/** 그 말로 보여 줄 글과 소리. 영어만 고르면 영어가 큰 글이 된다. */
export function localText(
  phrase: Phrase,
  lang: PhraseLang,
): { text: string; sound: string | null } {
  if (lang === 'ja') return { text: phrase.ja, sound: phrase.jaSound };
  if (lang === 'zh') return { text: phrase.zh, sound: phrase.zhSound };
  return { text: phrase.en, sound: null };
}

/** 나라를 모를 때 통화로 말을 짐작한다. 엔이면 일본어, 위안·대만 달러·홍콩 달러면 중국어 */
export function guessLang(currency: string): PhraseLang {
  if (currency === 'JPY') return 'ja';
  if (currency === 'CNY' || currency === 'TWD' || currency === 'HKD') return 'zh';
  return 'en';
}

const key = (tripId: string) => `planus.phraseLang.${tripId}`;

/** 이 여행에서 고른 말. 고른 적이 없으면 여행하는 나라로 짐작한 말(guess)을 쓴다. 이 폰에만 남는다. */
export function readLang(tripId: string, guess: PhraseLang): PhraseLang {
  const saved = readLocal(key(tripId));
  return saved === 'ja' || saved === 'zh' || saved === 'en' ? saved : guess;
}

export function saveLang(tripId: string, lang: PhraseLang): void {
  writeLocal(key(tripId), lang);
}

/** 소리로 들려줄 때 폰의 읽어 주기 기능에 넘기는 말 코드 */
export function speechLang(lang: PhraseLang): string {
  if (lang === 'ja') return 'ja-JP';
  if (lang === 'zh') return 'zh-CN';
  return 'en-US';
}

// ---------------------------------------------------------------------------
// 내 문장: 내가 적어 둔 문장. 이 폰에만 남고 서버에는 가지 않는다.
// ---------------------------------------------------------------------------

export type MyPhrase = {
  id: string;
  /** 어느 말로 적었는지 */
  lang: PhraseLang;
  /** 한국어 뜻 */
  ko: string;
  /** 상대에게 보여 줄 문장 */
  text: string;
};

const MY_KEY = 'planus.myPhrases';
export const MY_PHRASE_MAX = 100;

export function readMyPhrases(): MyPhrase[] {
  try {
    const saved = JSON.parse(readLocal(MY_KEY) ?? '[]') as unknown;
    if (!Array.isArray(saved)) return [];
    return saved.filter(
      (item): item is MyPhrase =>
        !!item &&
        typeof item.id === 'string' &&
        typeof item.ko === 'string' &&
        typeof item.text === 'string' &&
        (item.lang === 'ja' || item.lang === 'zh' || item.lang === 'en'),
    );
  } catch {
    return [];
  }
}

export function saveMyPhrases(list: MyPhrase[]): void {
  writeLocal(MY_KEY, JSON.stringify(list.slice(0, MY_PHRASE_MAX)));
}
