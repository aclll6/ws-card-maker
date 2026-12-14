import type { CardLanguage, TriggerType } from '../types/card';

export const CLIMAX_GENERIC_EFFECT = '【永】 所有你的角色卡，力量＋1000，魂＋1。';

const CLIMAX_GENERIC_EFFECT_BY_LANG: Record<CardLanguage, string> = {
  zh: CLIMAX_GENERIC_EFFECT,
  ja: '【永】 あなたのキャラすべてに、パワーを＋1000し、ソウルを＋1。',
  en: '[CONT] All of your characters get +1000 power and +1 soul.',
};

/** Primary climax triggers that automatically pair with a secondary Soul trigger. */
export const CLIMAX_AUTO_SOUL_SECONDARY_TRIGGERS = new Set<TriggerType>([
  'gate', // 门
  'wind', // 返回
  'shot', // 射击
  'standby', // 待机
  'chance', // 机会
]);

export function shouldAutoAddSoulSecondary(trigger: TriggerType): boolean {
  return CLIMAX_AUTO_SOUL_SECONDARY_TRIGGERS.has(trigger);
}

const CLIMAX_TRIGGER_DESCRIPTIONS_BY_LANG: Record<
  CardLanguage,
  Partial<Record<TriggerType, string>>
> = {
  zh: {
    door: '（【回归】：此卡触发时，你可以选择1张自己休息室的角色卡，返回手牌）',
    gate: '（【门】：此卡触发时，你可以选择1张自己休息室的高潮卡，返回手牌）',
    bag: '（【储备】：这张卡被触发到的时候，你可以将自己卡组上1枚卡放置到库存区）',
    wind: '（【返回】：此卡触发时，你可以选择1张对方的角色卡，返回手牌）',
    shot: '（【射击】：此回合中，触发此卡的攻击角色下次给予的伤害被取消时，给予对方1点伤害）',
    treasure: '（【宝物】：此卡触发时，你将此卡返回手牌。你可以将自己卡组顶的1张卡，放置入库存区）',
    choice: '（【选择】：此卡触发时，你可以选择1张自己休息室的触发标记中有[魂]的角色卡，返回手牌或放置入库存区）',
    chance: '（【机会】：此卡触发时，此卡放置入休息室，你公开自己卡组顶的至多2张卡，选择其中1张，放置入库存区，其余的加入手牌）',
    discovery: '（【探索】：此卡触发时，你公开自己卡组顶的至多3张卡，选择至多1张角色卡，加入手牌，其余的放置入休息室）',
    focus: '（【焦点】：此卡触发时，你可以选择1张自己休息室中的事件卡或费用小于等于0的角色卡，返回手牌。）',
    recover: '（【恢复】：此卡触发时，你将至多1张自己计时区底的卡放置入休息室，或选择至多1张自己休息室的费用小于等于0的角色卡，返回手牌）',
  },
  ja: {
    door: '（【カムバック】：このカードがトリガーした時、あなたは自分の控え室のキャラを1枚選び、手札に戻してよい）',
    gate: '（【ゲート】：このカードがトリガーした時、あなたは自分の控え室のクライマックスを1枚選び、手札に戻してよい）',
    bag: '（【プール】：このカードがトリガーした時、あなたは自分の山札の上から1枚を、ストック置場に置いてよい）',
    wind: '（【リターン】：このカードがトリガーした時、あなたは相手のキャラを1枚選び、手札に戻してよい）',
    shot: '（【ショット】：このターン中、このカードをトリガーした攻撃キャラが次に与えるダメージがキャンセルされた時、相手に1ダメージを与える）',
    treasure: '（【トレジャー】：このカードがトリガーした時、あなたはこのカードを手札に戻す。あなたは自分の山札の上から1枚を、ストック置場に置いてよい）',
    choice: '（【チョイス】：このカードがトリガーした時、あなたは自分の控え室のトリガーアイコンに【ソウル】があるキャラを1枚選び、手札に戻すかストック置場に置いてよい）',
    chance: '（【チャンス】：このカードがトリガーした時、このカードを控え室に置き、あなたは自分の山札の上から2枚までを公開し、その中から1枚選び、ストック置場に置き、残りを手札に加える）',
    discovery: '（【ディスカバリー】：このカードがトリガーした時、あなたは自分の山札の上から3枚までを公開し、その中のキャラを1枚まで選び、手札に加え、残りのカードを控え室に置く）',
    focus: '（【フォーカス】：このカードがトリガーした時、あなたは自分の控え室のイベントかコスト0以下のキャラを1枚選び、手札に戻してよい）',
    recover: '（【リカバリー】：このカードがトリガーした時、あなたは自分のクロックの下から1枚までを、控え室に置くか、自分の控え室のコスト0以下のキャラを1枚まで選び、手札に戻す）',
  },
  en: {
    door: '([Comeback]: When this card triggers, you may choose 1 character in your waiting room, and return it to your hand)',
    gate: '([Gate]: When this card triggers, you may choose 1 climax in your waiting room, and return it to your hand)',
    bag: '([Pool]: When this card triggers, you may put the top card of your deck into your stock)',
    wind: "([Return]: When this card triggers, you may choose 1 of your opponent's characters, and return it to their hand)",
    shot: '([Shot]: During this turn, when the next damage dealt by the attacking character that triggered this card is canceled, deal 1 damage to your opponent)',
    treasure: '([Treasure]: When this card triggers, return this card to your hand. You may put the top card of your deck into your stock)',
    choice: '([Choice]: When this card triggers, you may choose 1 character with [Soul] in its trigger icon in your waiting room, and return it to your hand or put it into your stock)',
    chance: '([Chance]: When this card triggers, put this card into your waiting room, reveal up to 2 cards from the top of your deck, choose 1 of them, put it into your stock, and put the rest into your hand)',
    discovery: '([Discovery]: When this card triggers, reveal up to 3 cards from the top of your deck, choose up to 1 character from among them, put it into your hand, and put the rest into your waiting room)',
    focus: '([Focus]: When this card triggers, you may choose 1 event or cost 0 or lower character in your waiting room, and return it to your hand)',
    recover: '([Recovery]: When this card triggers, put up to 1 card from the bottom of your clock into your waiting room, or choose up to 1 cost 0 or lower character in your waiting room, and return it to your hand)',
  },
};

const CLIMAX_FULL_OVERRIDES_BY_LANG: Record<
  CardLanguage,
  Partial<Record<TriggerType, string>>
> = {
  zh: {
    book:
      '【永】 所有你的角色卡，力量＋1000，魂＋1。/【自】 此卡被从手牌放置入高潮区时，你抽至多1张卡，选择至多2张自己的角色卡，该回合中，魂＋1。\n' +
      '（[抽取]：此卡触发时，你可以抽1张卡）',
    standby:
      '【自】 此卡被从手牌放置入高潮区时，执行【待机】的效果。\n' +
      '（【待机】：此卡触发时，你可以选择1张自己休息室的等级小于等于自己的等级＋1的角色卡，以【休息】状态放置入舞台的任意格子）',
  },
  ja: {
    book:
      '【永】 あなたのキャラすべてに、パワーを＋1000し、ソウルを＋1。/【自】 このカードが手札からクライマックス置場に置かれた時、あなたは1枚まで引き、自分のキャラを2枚まで選び、そのターン中、ソウルを＋1。\n' +
      '（【ドロー】：このカードがトリガーした時、あなたは1枚引いてよい）',
    standby:
      '【自】 このカードが手札からクライマックス置場に置かれた時、【スタンバイ】の効果を行う。\n' +
      '（【スタンバイ】：このカードがトリガーした時、あなたは自分の控え室の自分のレベル＋1以下のレベルのキャラを1枚選び、舞台の好きな枠に【レスト】して置いてよい）',
  },
  en: {
    book:
      '[CONT] All of your characters get +1000 power and +1 soul. / [AUTO] When this card is placed on your climax area from your hand, draw up to 1 card, choose up to 2 of your characters, and those characters get +1 soul until end of turn.\n' +
      '([Draw]: When this card triggers, you may draw a card)',
    standby:
      '[AUTO] When this card is placed on your climax area from your hand, perform the [Standby] effect.\n' +
      '([Standby]: When this card triggers, you may choose 1 character with a level equal to or less than your level +1 in your waiting room, and put it on any position of your stage as [Rest])',
  },
};

const ALL_DEFAULT_CLIMAX_EFFECTS = new Set<string>(
  (['zh', 'ja', 'en'] as const).flatMap((lang) => [
    ...Object.values(CLIMAX_FULL_OVERRIDES_BY_LANG[lang]).filter((v): v is string =>
      Boolean(v),
    ),
    ...Object.values(CLIMAX_TRIGGER_DESCRIPTIONS_BY_LANG[lang])
      .filter((v): v is string => Boolean(v))
      .map((desc) => `${CLIMAX_GENERIC_EFFECT_BY_LANG[lang]}\n${desc}`),
  ]),
);

/**
 * Return the default Climax effect text for a given primary trigger and card language.
 * Returns null for 'none' / 'soul' / '2soul' (soul does not auto-populate effect text).
 */
export function getDefaultClimaxEffect(
  trigger: TriggerType,
  language: CardLanguage = 'zh',
): string | null {
  if (trigger === 'none' || trigger === 'soul' || trigger === '2soul') {
    return null;
  }
  const override = CLIMAX_FULL_OVERRIDES_BY_LANG[language][trigger];
  if (override) return override;

  const desc = CLIMAX_TRIGGER_DESCRIPTIONS_BY_LANG[language][trigger];
  if (!desc) return null;
  return `${CLIMAX_GENERIC_EFFECT_BY_LANG[language]}\n${desc}`;
}

/**
 * Check whether the current effect text is empty or matches an unmodified default
 * Climax template (in any supported language), so switching primary triggers or
 * card language updates cleanly without clobbering custom user-authored effect text.
 */
export function isDefaultOrEmptyClimaxEffect(effectText: string): boolean {
  const trimmed = effectText.trim();
  return trimmed.length === 0 || ALL_DEFAULT_CLIMAX_EFFECTS.has(trimmed);
}
