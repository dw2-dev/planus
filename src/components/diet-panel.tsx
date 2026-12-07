import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Chip, Segmented } from '@/components/controls';
import { ErrorBox, Field, SecondaryButton } from '@/components/form';
import { confirm } from '@/lib/dialogs';
import {
  DIET_CUSTOM_LENGTH,
  DIET_CUSTOM_MAX,
  addCustom,
  dietCard,
  dietCount,
  dietFoods,
  dietLevels,
  emptyDiet,
  readDiet,
  removeCustom,
  saveDiet,
  togglePick,
  type Diet,
  type DietCard,
  type DietLevel,
} from '@/lib/diet';
import type { PhraseLang } from '@/lib/phrases';
import { useAppTheme } from '@/theme/theme-context';
import { base } from '@/theme/themes';

type Props = {
  lang: PhraseLang;
  /** '일본어'처럼 지금 고른 말의 이름 */
  langLabel: string;
  /** 카드를 화면 가득 크게 띄운다 */
  onShow: (card: DietCard) => void;
  /** 카드를 소리로 들려준다 */
  onListen: (card: DietCard) => void;
};

/**
 * 못 먹는 것 카드. 알레르기가 있거나 안 먹는 것을 골라 두면 식당에서 보여 줄 문장이 된다.
 * 고른 것은 이 폰에만 남는다(서버에도, 메이트에게도 가지 않는다).
 */
export function DietPanel({ lang, langLabel, onShow, onListen }: Props) {
  const { theme } = useAppTheme();
  const [diet, setDiet] = useState<Diet>(readDiet);
  const [level, setLevel] = useState<DietLevel>('allergy');
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);

  const change = (next: Diet) => {
    setDiet(next);
    saveDiet(next);
  };

  const card = dietCard(diet, lang);
  const levelOf = (key: string) => diet.picks.find((pick) => pick.key === key)?.level;
  // 직접 적은 것은 그 말로 적은 것만 이 카드에 들어간다.
  const typed = diet.custom.filter((item) => item.lang === lang);
  const otherLevel = dietLevels.find((option) => option.key !== level)?.label ?? '';

  const add = () => {
    const clean = text.trim();
    if (!clean) return setError('못 먹는 것을 적어 주세요.');
    if (diet.custom.length >= DIET_CUSTOM_MAX) {
      return setError(`직접 적는 것은 ${DIET_CUSTOM_MAX}개까지예요.`);
    }
    if (typed.some((item) => item.text === clean)) return setError('이미 적어 둔 것이에요.');
    setError(null);
    change(addCustom(diet, lang, clean, level));
    setText('');
  };

  const clear = async () => {
    const ok = await confirm(
      '못 먹는 것을 모두 지울까요?',
      '이 폰에 적어 둔 것이 지워져요.',
      '지우기',
    );
    if (ok) change(emptyDiet);
  };

  return (
    <View style={styles.wrap}>
      {card ? (
        <View style={styles.card}>
          <Pressable
            style={styles.cardText}
            onPress={() => onShow(card)}
            accessibilityRole="button"
            accessibilityLabel="못 먹는 것 카드, 크게 보여 주기">
            <Text style={styles.local}>{card.text}</Text>
            <Text style={styles.ko}>{card.ko}</Text>
          </Pressable>
          <View style={styles.cardButtons}>
            <Pressable
              style={[styles.button, { backgroundColor: theme.accent }]}
              onPress={() => onShow(card)}
              accessibilityRole="button"
              accessibilityLabel="크게 보여 주기">
              <Text style={[styles.buttonLabel, { color: theme.onAccent }]}>크게 보여 주기</Text>
            </Pressable>
            <Pressable
              style={[styles.button, { backgroundColor: theme.tint }]}
              onPress={() => onListen(card)}
              accessibilityRole="button"
              accessibilityLabel="못 먹는 것 카드, 소리로 듣기">
              <Text style={[styles.buttonLabel, { color: theme.accentText }]}>듣기</Text>
            </Pressable>
          </View>
        </View>
      ) : (
        <View style={styles.card}>
          <Text style={styles.emptyTitle}>못 먹는 것을 골라 두세요</Text>
          <Text style={styles.ko}>
            {dietCount(diet) > 0
              ? `${langLabel} 카드에 넣을 것이 없어요. 아래에서 고르거나 ${langLabel}로 적어 주세요.`
              : '아래에서 고르면 식당에서 보여 줄 카드가 만들어져요.'}
          </Text>
        </View>
      )}

      <View style={styles.form}>
        <Segmented<DietLevel> options={dietLevels} value={level} onChange={setLevel} />
        <Text style={styles.hint}>
          {level === 'allergy'
            ? '조금만 들어가도 안 되는 것을 골라요.'
            : '몸에는 괜찮지만 빼 달라고 할 것을 골라요.'}
        </Text>

        <View style={styles.chips}>
          {dietFoods.map((food) => {
            const mine = levelOf(food.key);
            const elsewhere = !!mine && mine !== level;
            return (
              <Chip
                key={food.key}
                multi
                // 다른 칸에 골라 둔 것은 어느 칸인지 적어 둔다. 누르면 이 칸으로 옮겨 온다.
                label={elsewhere ? `${food.ko} (${otherLevel})` : food.ko}
                selected={mine === level}
                onPress={() => change(togglePick(diet, food.key, level))}
              />
            );
          })}
        </View>

        {typed.length > 0 && (
          <View style={styles.typed}>
            <Text style={styles.hint}>직접 적은 것 · 누르면 지워져요</Text>
            <View style={styles.chips}>
              {typed.map((item) => (
                <Pressable
                  key={item.id}
                  style={[styles.typedChip, { backgroundColor: theme.tint }]}
                  onPress={() => change(removeCustom(diet, item.id))}
                  accessibilityRole="button"
                  accessibilityLabel={`${item.text} 지우기`}>
                  <Text style={[styles.typedLabel, { color: theme.accentText }]}>
                    {item.text} · {item.level === 'allergy' ? '알레르기' : '안 먹어요'} ✕
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>
        )}

        <Field
          label={`여기 없는 것 직접 적기 · ${langLabel}`}
          value={text}
          onChangeText={setText}
          placeholder={lang === 'ja' ? 'セロリ' : lang === 'zh' ? '芹菜' : 'celery'}
          maxLength={DIET_CUSTOM_LENGTH}
          autoCorrect={false}
          onSubmitEditing={add}
        />
        <ErrorBox message={error} />
        <SecondaryButton
          label={level === 'allergy' ? '알레르기에 넣기' : '안 먹어요에 넣기'}
          onPress={add}
        />
        {dietCount(diet) > 0 && (
          <Pressable
            style={styles.clear}
            onPress={clear}
            accessibilityRole="button"
            accessibilityLabel="못 먹는 것 모두 지우기">
            <Text style={styles.clearLabel}>모두 지우기</Text>
          </Pressable>
        )}
      </View>

      <Text style={styles.note}>
        고른 것은 이 폰에만 남아요. 서버에 올라가지 않고, 메이트에게도 보이지 않아요. 직접 적은 것은
        번역해 주지 않으니 {langLabel}로 적어 주세요. 알레르기가 심하면 카드를 보여 준 뒤에도
        직원에게 한 번 더 확인해 주세요.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 12 },
  card: { backgroundColor: base.card, borderRadius: 20, padding: 16, gap: 10 },
  cardText: { gap: 8 },
  local: { fontSize: 20, fontWeight: '700', color: base.ink, lineHeight: 30 },
  ko: { fontSize: 13, color: base.sub, lineHeight: 19 },
  cardButtons: { flexDirection: 'row', gap: 8 },
  button: {
    flex: 1,
    minHeight: 44,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  buttonLabel: { fontSize: 14, fontWeight: '700' },
  emptyTitle: { fontSize: 15, fontWeight: '700', color: base.ink },
  form: { backgroundColor: base.card, borderRadius: 20, padding: 16, gap: 10 },
  hint: { fontSize: 13, color: base.sub },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  typed: { gap: 6 },
  typedChip: { minHeight: 44, paddingHorizontal: 14, borderRadius: 22, justifyContent: 'center' },
  typedLabel: { fontSize: 14, fontWeight: '700' },
  clear: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  clearLabel: { fontSize: 13, color: base.sub },
  note: { fontSize: 12, color: base.sub, textAlign: 'center' },
});
