import type { TriggerType } from '../types/card';

export const CLIMAX_GENERIC_EFFECT = '【永】 所有你的角色卡，力量＋1000，魂＋1。';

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

const CLIMAX_TRIGGER_DESCRIPTIONS: Partial<Record<TriggerType, string>> = {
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
};

const CLIMAX_FULL_OVERRIDES: Partial<Record<TriggerType, string>> = {
  book:
    '【永】 所有你的角色卡，力量＋1000，魂＋1。/【自】 此卡被从手牌放置入高潮区时，你抽至多1张卡，选择至多2张自己的角色卡，该回合中，魂＋1。\n' +
    '（[抽取]：此卡触发时，你可以抽1张卡）',
  standby:
    '【自】 此卡被从手牌放置入高潮区时，执行【待机】的效果。\n' +
    '（【待机】：此卡触发时，你可以选择1张自己休息室的等级小于等于自己的等级＋1的角色卡，以【休息】状态放置入舞台的任意格子）',
};

const ALL_DEFAULT_CLIMAX_EFFECTS = new Set<string>([
  ...Object.values(CLIMAX_FULL_OVERRIDES).filter((v): v is string => Boolean(v)),
  ...Object.values(CLIMAX_TRIGGER_DESCRIPTIONS)
    .filter((v): v is string => Boolean(v))
    .map((desc) => `${CLIMAX_GENERIC_EFFECT}\n${desc}`),
]);

/**
 * Return the default Simplified Chinese Climax effect text for a given primary trigger.
 * Returns null for 'none' / 'soul' / '2soul' (soul does not auto-populate effect text).
 */
export function getDefaultClimaxEffect(trigger: TriggerType): string | null {
  if (trigger === 'none' || trigger === 'soul' || trigger === '2soul') {
    return null;
  }
  const override = CLIMAX_FULL_OVERRIDES[trigger];
  if (override) return override;

  const desc = CLIMAX_TRIGGER_DESCRIPTIONS[trigger];
  if (!desc) return null;
  return `${CLIMAX_GENERIC_EFFECT}\n${desc}`;
}

/**
 * Check whether the current effect text is empty or matches an unmodified default
 * Climax template, so switching primary triggers updates cleanly without clobbering
 * custom user-authored effect text.
 */
export function isDefaultOrEmptyClimaxEffect(effectText: string): boolean {
  const trimmed = effectText.trim();
  return trimmed.length === 0 || ALL_DEFAULT_CLIMAX_EFFECTS.has(trimmed);
}
