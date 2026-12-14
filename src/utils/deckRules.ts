import { getStoredUiLanguage, translate } from '../i18n/core';
import type {
  CardColor,
  CardType,
  TriggerType,
  UILanguage,
  WSCardData,
  WSDeck,
  WSDeckEntry,
} from '../types/card';

export const WS_DECK_TARGET_TOTAL = 50;
export const WS_DECK_REQUIRED_CLIMAX = 8;
export const WS_DECK_TARGET_NON_CLIMAX = WS_DECK_TARGET_TOTAL - WS_DECK_REQUIRED_CLIMAX;
export const WS_DEFAULT_COPY_LIMIT = 4;

export interface OverLimitGroup {
  key: string;
  displayName: string;
  count: number;
  cardIds: string[];
}

export interface DeckValidationSummary {
  totalCount: number;
  climaxCount: number;
  nonClimaxCount: number;
  typeCounts: Record<CardType, number>;
  levelCounts: Record<0 | 1 | 2 | 3, number>;
  colorCounts: Record<CardColor, number>;
  triggerCounts: Partial<Record<TriggerType, number>>;
  groupCounts: Map<string, number>;
  groupUnlimited: Set<string>;
  overLimitGroups: OverLimitGroup[];
  overLimitCardIds: Set<string>;
  isTotalValid: boolean;
  isClimaxValid: boolean;
  isValid: boolean;
}

export interface AddCardCheckResult {
  allowed: boolean;
  reason?: string;
}

const CARD_TYPE_ORDER: Record<CardType, number> = {
  CH: 0,
  EV: 1,
  CX: 2,
};

const COLOR_ORDER: Record<CardColor, number> = {
  yellow: 0,
  green: 1,
  red: 2,
  blue: 3,
};

/**
 * Group key for the WS 4-copy same-name rule.
 * Cards with the same trimmed non-empty name share a single 4-copy limit (e.g. RR + SSP alt-art);
 * unnamed draft cards fall back to their unique card ID so drafts don't collide.
 */
export function getCopyLimitGroupKey(card: Pick<WSCardData, 'id' | 'name'>): string {
  const normalized = card.name.trim();
  return normalized ? `name:${normalized}` : `id:${card.id}`;
}

export function buildCardMap(cards: WSCardData[]): Map<string, WSCardData> {
  return new Map(cards.map((c) => [c.id, c]));
}

/**
 * Validate a Weiß Schwarz deck against strict official rules:
 * - Total cards === 50
 * - Climax cards === 8 (neither fewer nor more)
 * - Same-name cards <= 4 unless any card in that same-name group has `ignoreCopyLimit: true`
 */
export function validateDeck(
  deck: Pick<WSDeck, 'entries'> | null | undefined,
  cardsById: Map<string, WSCardData>,
  lang?: UILanguage,
): DeckValidationSummary {
  const resolvedLang = lang ?? getStoredUiLanguage();
  let totalCount = 0;
  let climaxCount = 0;
  const typeCounts: Record<CardType, number> = { CH: 0, EV: 0, CX: 0 };
  const levelCounts: Record<0 | 1 | 2 | 3, number> = { 0: 0, 1: 0, 2: 0, 3: 0 };
  const colorCounts: Record<CardColor, number> = { yellow: 0, green: 0, red: 0, blue: 0 };
  const triggerCounts: Partial<Record<TriggerType, number>> = {};

  const groupCounts = new Map<string, number>();
  const groupCardIds = new Map<string, string[]>();
  const groupNames = new Map<string, string>();
  const groupUnlimited = new Set<string>();

  // Check if any card in the library sharing the same name has ignoreCopyLimit enabled
  for (const card of cardsById.values()) {
    if (card.ignoreCopyLimit) {
      groupUnlimited.add(getCopyLimitGroupKey(card));
    }
  }

  for (const entry of deck?.entries ?? []) {
    if (entry.count <= 0) continue;
    const card = cardsById.get(entry.cardId);
    if (!card) continue;

    const count = entry.count;
    totalCount += count;
    typeCounts[card.cardType] += count;
    colorCounts[card.color] += count;

    if (card.cardType === 'CX') {
      climaxCount += count;
    } else {
      const lv = Math.max(0, Math.min(3, Math.round(card.level))) as 0 | 1 | 2 | 3;
      levelCounts[lv] += count;
    }

    if (card.trigger && card.trigger !== 'none') {
      triggerCounts[card.trigger] = (triggerCounts[card.trigger] ?? 0) + count;
    }
    if (card.cardType === 'CX' && card.secondaryTrigger && card.secondaryTrigger !== 'none') {
      triggerCounts[card.secondaryTrigger] =
        (triggerCounts[card.secondaryTrigger] ?? 0) + count;
    }

    const key = getCopyLimitGroupKey(card);
    groupCounts.set(key, (groupCounts.get(key) ?? 0) + count);
    const ids = groupCardIds.get(key);
    if (ids) ids.push(card.id);
    else groupCardIds.set(key, [card.id]);
    if (!groupNames.has(key)) {
      groupNames.set(
        key,
        card.name.trim() || card.cardNumber || translate(resolvedLang, 'common.unnamedCard'),
      );
    }
  }

  const overLimitGroups: OverLimitGroup[] = [];
  const overLimitCardIds = new Set<string>();
  for (const [key, count] of groupCounts.entries()) {
    if (count > WS_DEFAULT_COPY_LIMIT && !groupUnlimited.has(key)) {
      const cardIds = groupCardIds.get(key) ?? [];
      overLimitGroups.push({
        key,
        displayName: groupNames.get(key) ?? translate(resolvedLang, 'common.unnamedCard'),
        count,
        cardIds,
      });
      for (const id of cardIds) overLimitCardIds.add(id);
    }
  }

  const nonClimaxCount = totalCount - climaxCount;
  const isTotalValid = totalCount === WS_DECK_TARGET_TOTAL;
  const isClimaxValid = climaxCount === WS_DECK_REQUIRED_CLIMAX;
  const isValid = isTotalValid && isClimaxValid && overLimitGroups.length === 0;

  return {
    totalCount,
    climaxCount,
    nonClimaxCount,
    typeCounts,
    levelCounts,
    colorCounts,
    triggerCounts,
    groupCounts,
    groupUnlimited,
    overLimitGroups,
    overLimitCardIds,
    isTotalValid,
    isClimaxValid,
    isValid,
  };
}

export function getCardCountInDeck(
  deck: Pick<WSDeck, 'entries'> | null | undefined,
  cardId: string,
): number {
  const found = deck?.entries.find((e) => e.cardId === cardId);
  return found ? found.count : 0;
}

export function canAddCardToDeck(
  deck: Pick<WSDeck, 'entries'>,
  card: WSCardData,
  cardsById: Map<string, WSCardData>,
  lang: UILanguage = 'zh',
): AddCardCheckResult {
  const summary = validateDeck(deck, cardsById);

  if (summary.totalCount >= WS_DECK_TARGET_TOTAL) {
    return {
      allowed: false,
      reason: translate(lang, 'deckRules.deckFull', { max: WS_DECK_TARGET_TOTAL }),
    };
  }

  if (card.cardType === 'CX' && summary.climaxCount >= WS_DECK_REQUIRED_CLIMAX) {
    return {
      allowed: false,
      reason: translate(lang, 'deckRules.climaxFull', { max: WS_DECK_REQUIRED_CLIMAX }),
    };
  }

  const key = getCopyLimitGroupKey(card);
  const currentGroupCount = summary.groupCounts.get(key) ?? 0;
  const unlimited = Boolean(card.ignoreCopyLimit) || summary.groupUnlimited.has(key);
  if (!unlimited && currentGroupCount >= WS_DEFAULT_COPY_LIMIT) {
    return {
      allowed: false,
      reason: translate(lang, 'deckRules.copyLimit', {
        name: card.name.trim() || card.cardNumber || translate(lang, 'common.unnamedCard'),
        max: WS_DEFAULT_COPY_LIMIT,
      }),
    };
  }

  return { allowed: true };
}

export function addCardToDeckEntries(
  entries: WSDeckEntry[],
  cardId: string,
): WSDeckEntry[] {
  const idx = entries.findIndex((e) => e.cardId === cardId);
  if (idx === -1) {
    return [...entries, { cardId, count: 1 }];
  }
  return entries.map((e, i) => (i === idx ? { ...e, count: e.count + 1 } : e));
}

export function removeCardFromDeckEntries(
  entries: WSDeckEntry[],
  cardId: string,
): WSDeckEntry[] {
  const idx = entries.findIndex((e) => e.cardId === cardId);
  if (idx === -1) return entries;
  const current = entries[idx];
  if (current.count <= 1) {
    return entries.filter((_, i) => i !== idx);
  }
  return entries.map((e, i) => (i === idx ? { ...e, count: e.count - 1 } : e));
}

/**
 * Standard WS auto-sort: CH -> EV -> CX, Level 0..3, Cost asc, Color (Y/G/R/B), Number/Name.
 */
export function sortDeckEntries(
  entries: WSDeckEntry[],
  cardsById: Map<string, WSCardData>,
): WSDeckEntry[] {
  return [...entries].sort((a, b) => {
    const ca = cardsById.get(a.cardId);
    const cb = cardsById.get(b.cardId);
    if (!ca && !cb) return 0;
    if (!ca) return 1;
    if (!cb) return -1;

    const typeDiff = CARD_TYPE_ORDER[ca.cardType] - CARD_TYPE_ORDER[cb.cardType];
    if (typeDiff !== 0) return typeDiff;

    if (ca.cardType !== 'CX') {
      const lvDiff = ca.level - cb.level;
      if (lvDiff !== 0) return lvDiff;
      const costDiff = ca.cost - cb.cost;
      if (costDiff !== 0) return costDiff;
    }

    const colorDiff = COLOR_ORDER[ca.color] - COLOR_ORDER[cb.color];
    if (colorDiff !== 0) return colorDiff;

    const numCmp = (ca.cardNumber || '').localeCompare(cb.cardNumber || '', 'zh-CN', {
      numeric: true,
    });
    if (numCmp !== 0) return numCmp;

    return (ca.name || '').localeCompare(cb.name || '', 'zh-CN', { numeric: true });
  });
}

export function nextDefaultDeckName(
  existingDecks: Pick<WSDeck, 'name'>[],
  lang: UILanguage = 'zh',
): string {
  const used = new Set(existingDecks.map((d) => d.name.trim()));
  for (let i = 1; i <= 999; i += 1) {
    const candidate = translate(lang, 'common.defaultDeckName', { index: i });
    if (!used.has(candidate)) return candidate;
  }
  return translate(lang, 'common.defaultDeckName', { index: existingDecks.length + 1 });
}
