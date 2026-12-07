/**
 * 못 먹는 것 카드: 알레르기가 있거나 안 먹는 것을 골라 두면, 식당에서 보여 줄 문장을 만들어 준다.
 *
 * 건강에 관한 내용이라 이 폰에만 남긴다. 서버에 올리지 않고 메이트에게도 보이지 않는다.
 * 번역 서비스에도 보내지 않는다. 아래 표에 든 말만 쓰고, 표에 없는 것은 직접 적은 그대로 보여 준다.
 */
import type { PhraseLang } from '@/lib/phrases';
import { readLocal, removeLocal, writeLocal } from '@/lib/storage';

/** allergy: 알레르기(조금도 안 된다), avoid: 안 먹는다(빼 달라) */
export type DietLevel = 'allergy' | 'avoid';

export const dietLevels: { key: DietLevel; label: string }[] = [
  { key: 'allergy', label: '알레르기가 있어요' },
  { key: 'avoid', label: '안 먹어요' },
];

export type DietFood = { key: string; ko: string; ja: string; zh: string; en: string };

const f = (key: string, ko: string, ja: string, zh: string, en: string): DietFood => ({
  key,
  ko,
  ja,
  zh,
  en,
});

/** 자주 묻는 재료. 중국어는 간체자다. */
export const dietFoods: DietFood[] = [
  f('egg', '달걀', '卵', '鸡蛋', 'eggs'),
  f('milk', '우유·유제품', '牛乳・乳製品', '牛奶和乳制品', 'milk and dairy'),
  f('wheat', '밀가루', '小麦', '小麦（面粉）', 'wheat'),
  f('buckwheat', '메밀', 'そば', '荞麦', 'buckwheat'),
  f('peanut', '땅콩', 'ピーナッツ（落花生）', '花生', 'peanuts'),
  f('nuts', '견과류', 'ナッツ類', '坚果', 'tree nuts'),
  f('soy', '콩(대두)', '大豆', '大豆', 'soy'),
  f('sesame', '참깨', 'ごま', '芝麻', 'sesame'),
  f('shrimp', '새우', 'えび', '虾', 'shrimp'),
  f('crab', '게', 'かに', '螃蟹', 'crab'),
  f('shellfish', '조개류', '貝類', '贝类', 'shellfish'),
  f('squid', '오징어·문어', 'いか・たこ', '鱿鱼和章鱼', 'squid and octopus'),
  f('fish', '생선', '魚', '鱼', 'fish'),
  f('seafood', '해산물 전부', '魚介類', '海鲜', 'all seafood'),
  f('raw', '날것(회)', '生もの（刺身）', '生的食物（生鱼片）', 'raw food (raw fish)'),
  f('pork', '돼지고기', '豚肉', '猪肉', 'pork'),
  f('beef', '소고기', '牛肉', '牛肉', 'beef'),
  f('chicken', '닭고기', '鶏肉', '鸡肉', 'chicken'),
  f('meat', '고기 전부', '肉類', '肉类', 'all meat'),
  f('alcohol', '술(알코올)', 'お酒（アルコール）', '酒精', 'alcohol'),
  f('cilantro', '고수', 'パクチー', '香菜', 'cilantro (coriander)'),
  f('spicy', '매운 것', '辛いもの', '辣的', 'spicy food'),
  f('garlic', '마늘', 'にんにく', '大蒜', 'garlic'),
  f('onion', '파·양파', 'ねぎ・玉ねぎ', '葱和洋葱', 'green onions and onions'),
  f('mushroom', '버섯', 'きのこ', '蘑菇', 'mushrooms'),
  f('cucumber', '오이', 'きゅうり', '黄瓜', 'cucumber'),
  f('tomato', '토마토', 'トマト', '番茄', 'tomatoes'),
  f('peach', '복숭아', '桃', '桃子', 'peaches'),
  f('kiwi', '키위', 'キウイ', '猕猴桃', 'kiwi'),
  f('honey', '꿀', 'はちみつ', '蜂蜜', 'honey'),
  f('gelatin', '젤라틴', 'ゼラチン', '明胶', 'gelatin'),
  f('gluten', '글루텐', 'グルテン', '麸质', 'gluten'),
];

/** 표에서 고른 것 */
export type DietPick = { key: string; level: DietLevel };

/** 표에 없어서 직접 적은 것. 적은 말 그대로 보여 주니, 어느 말로 적었는지 같이 둔다. */
export type DietCustom = { id: string; lang: PhraseLang; text: string; level: DietLevel };

export type Diet = { picks: DietPick[]; custom: DietCustom[] };

export const emptyDiet: Diet = { picks: [], custom: [] };

export const DIET_CUSTOM_MAX = 20;
export const DIET_CUSTOM_LENGTH = 30;

const KEY = 'planus.diet';

const isLevel = (value: unknown): value is DietLevel => value === 'allergy' || value === 'avoid';
const isLang = (value: unknown): value is PhraseLang =>
  value === 'ja' || value === 'zh' || value === 'en';

/** 폰에 적어 둔 것을 읽는다. 모양이 이상한 것은 버린다. */
export function parseDiet(raw: string | null): Diet {
  try {
    const saved = JSON.parse(raw ?? 'null') as { picks?: unknown; custom?: unknown } | null;
    if (!saved || typeof saved !== 'object') return emptyDiet;
    const known = new Set(dietFoods.map((food) => food.key));
    const picks = (Array.isArray(saved.picks) ? saved.picks : []).filter(
      (item): item is DietPick =>
        !!item && typeof item.key === 'string' && known.has(item.key) && isLevel(item.level),
    );
    const custom = (Array.isArray(saved.custom) ? saved.custom : []).filter(
      (item): item is DietCustom =>
        !!item &&
        typeof item.id === 'string' &&
        typeof item.text === 'string' &&
        item.text.trim().length > 0 &&
        isLang(item.lang) &&
        isLevel(item.level),
    );
    return { picks, custom: custom.slice(0, DIET_CUSTOM_MAX) };
  } catch {
    return emptyDiet;
  }
}

export function readDiet(): Diet {
  return parseDiet(readLocal(KEY));
}

export function saveDiet(diet: Diet): void {
  if (diet.picks.length === 0 && diet.custom.length === 0) removeLocal(KEY);
  else writeLocal(KEY, JSON.stringify(diet));
}

/** 표의 재료를 누른다. 같은 칸에서 다시 누르면 빠지고, 다른 칸에 있던 것은 이 칸으로 옮긴다. */
export function togglePick(diet: Diet, key: string, level: DietLevel): Diet {
  const current = diet.picks.find((pick) => pick.key === key);
  const rest = diet.picks.filter((pick) => pick.key !== key);
  if (current?.level === level) return { ...diet, picks: rest };
  return { ...diet, picks: [...rest, { key, level }] };
}

/** 직접 적은 것을 더한다. 빈 글이거나 이미 같은 것이 있거나 꽉 찼으면 그대로 돌려준다. */
export function addCustom(
  diet: Diet,
  lang: PhraseLang,
  text: string,
  level: DietLevel,
  id = `${Date.now()}-${diet.custom.length}`,
): Diet {
  const clean = text.trim().slice(0, DIET_CUSTOM_LENGTH);
  if (!clean || diet.custom.length >= DIET_CUSTOM_MAX) return diet;
  if (diet.custom.some((item) => item.lang === lang && item.text === clean)) return diet;
  return { ...diet, custom: [...diet.custom, { id, lang, text: clean, level }] };
}

export function removeCustom(diet: Diet, id: string): Diet {
  return { ...diet, custom: diet.custom.filter((item) => item.id !== id) };
}

/**
 * 그 칸(알레르기, 안 먹어요)에 든 것의 이름. 표의 순서대로, 직접 적은 것은 뒤에 붙는다.
 * lang은 어느 말의 카드인지, shownIn은 표의 재료를 어느 말로 적을지다(한국어 뜻을 만들 때 'ko').
 */
function namesOf(diet: Diet, level: DietLevel, lang: PhraseLang, shownIn: PhraseLang | 'ko') {
  const picked = new Set(diet.picks.filter((pick) => pick.level === level).map((pick) => pick.key));
  const fromTable = dietFoods.filter((food) => picked.has(food.key)).map((food) => food[shownIn]);
  // 직접 적은 것은 번역하지 못하니, 그 말로 적은 것만 넣는다. 한국어 뜻에도 적은 그대로 보여 준다.
  const typed = diet.custom
    .filter((item) => item.level === level && item.lang === lang)
    .map((item) => item.text);
  return [...fromTable, ...typed];
}

/** 영어로 늘어놓기: A / A and B / A, B and C */
function englishList(names: string[], last: 'and' | 'or'): string {
  if (names.length <= 1) return names.join('');
  return `${names.slice(0, -1).join(', ')} ${last} ${names[names.length - 1]}`;
}

export type DietCard = {
  /** 상대에게 보여 줄 글 */
  text: string;
  /** 한국어 뜻 */
  ko: string;
};

/** 식당에서 보여 줄 카드. 그 말로 보여 줄 것이 하나도 없으면 null */
export function dietCard(diet: Diet, lang: PhraseLang): DietCard | null {
  const allergy = namesOf(diet, 'allergy', lang, lang);
  const avoid = namesOf(diet, 'avoid', lang, lang);
  if (allergy.length === 0 && avoid.length === 0) return null;

  const lines: string[] = [];
  if (lang === 'ja') {
    if (allergy.length > 0) {
      lines.push(
        `私は${allergy.join('、')}のアレルギーがあります。少しでも入っていると食べられません。`,
      );
    }
    if (avoid.length > 0) lines.push(`${avoid.join('、')}は食べられません。入れないでください。`);
  } else if (lang === 'zh') {
    if (allergy.length > 0) lines.push(`我对${allergy.join('、')}过敏。一点儿也不能吃。`);
    if (avoid.length > 0) lines.push(`我不吃${avoid.join('、')}。请不要放。`);
  } else {
    if (allergy.length > 0) {
      lines.push(
        `I am allergic to ${englishList(allergy, 'and')}. I cannot eat even a small amount.`,
      );
    }
    if (avoid.length > 0) {
      lines.push(
        `I don't eat ${englishList(avoid, 'or')}. Please make my food without ${avoid.length > 1 ? 'them' : 'it'}.`,
      );
    }
  }

  // 한국어 뜻은 보여 줄 글에 실제로 들어간 것만 적는다(다른 말로 직접 적은 것은 빠진다).
  const koAllergy = namesOf(diet, 'allergy', lang, 'ko');
  const koAvoid = namesOf(diet, 'avoid', lang, 'ko');
  const ko: string[] = [];
  if (koAllergy.length > 0) {
    ko.push(`${koAllergy.join(', ')} 알레르기가 있어요. 조금이라도 들어 있으면 못 먹어요.`);
  }
  if (koAvoid.length > 0) ko.push(`안 먹는 것: ${koAvoid.join(', ')}. 빼 주세요.`);

  return { text: lines.join('\n'), ko: ko.join('\n') };
}

/** 고른 것이 모두 몇 개인지(다른 말로 직접 적은 것도 센다) */
export function dietCount(diet: Diet): number {
  return diet.picks.length + diet.custom.length;
}
