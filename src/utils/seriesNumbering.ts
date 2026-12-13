import type { CardColor, CardType, WSCardData, WSSetPreset } from '../types/card';

const COLOR_ORDER: Record<CardColor, number> = {
  yellow: 0,
  green: 1,
  red: 2,
  blue: 3,
};

const CARD_TYPE_ORDER: Record<CardType, number> = {
  CH: 0,
  EV: 1,
  CX: 2,
};

const BASE_RARITY_ORDER: Record<string, number> = {
  'RR+': 0,
  RR: 1,
  R: 2,
  U: 3,
  C: 4,
  CR: 5,
  CC: 6,
};

const FOIL_RARITY_RANK: Record<string, number> = {
  SR: 0,
  RRR: 1,
  OFR: 2,
  SP: 3,
  SSP: 4,
  SEC: 5,
};

export interface SeriesRenumberResult {
  cards: WSCardData[];
  totalCount: number;
  changedCount: number;
  inheritedCount: number;
  reordered: boolean;
}

function normalizeRarity(rarity: string): string {
  return rarity.trim().toUpperCase();
}

export function getFoilRarityRank(rarity: string): number | null {
  const rank = FOIL_RARITY_RANK[normalizeRarity(rarity)];
  return rank === undefined ? null : rank;
}

export function isFoilParallelRarity(rarity: string): boolean {
  return getFoilRarityRank(rarity) !== null;
}

function compareOfficialWsOrder(
  a: WSCardData,
  b: WSCardData,
  indexById: Map<string, number>,
): number {
  const colorDiff = (COLOR_ORDER[a.color] ?? 9) - (COLOR_ORDER[b.color] ?? 9);
  if (colorDiff !== 0) return colorDiff;

  const typeDiff = (CARD_TYPE_ORDER[a.cardType] ?? 9) - (CARD_TYPE_ORDER[b.cardType] ?? 9);
  if (typeDiff !== 0) return typeDiff;

  const ra = BASE_RARITY_ORDER[normalizeRarity(a.rarity)] ?? 9;
  const rb = BASE_RARITY_ORDER[normalizeRarity(b.rarity)] ?? 9;
  if (ra !== rb) return ra - rb;

  const levelA = a.cardType === 'CX' ? 4 : a.level;
  const levelB = b.cardType === 'CX' ? 4 : b.level;
  if (levelA !== levelB) return levelA - levelB;

  const costA = a.cardType === 'CX' ? 0 : a.cost;
  const costB = b.cardType === 'CX' ? 0 : b.cost;
  if (costA !== costB) return costA - costB;

  const powerA = a.cardType === 'CH' ? a.power : 0;
  const powerB = b.cardType === 'CH' ? b.power : 0;
  if (powerA !== powerB) return powerA - powerB;

  const nameDiff = a.name
    .trim()
    .localeCompare(b.name.trim(), 'zh-Hans-CN', { numeric: true });
  if (nameDiff !== 0) return nameDiff;

  const foilA = getFoilRarityRank(a.rarity) ?? -1;
  const foilB = getFoilRarityRank(b.rarity) ?? -1;
  if (foilA !== foilB) return foilA - foilB;

  return (indexById.get(a.id) ?? 0) - (indexById.get(b.id) ?? 0);
}

function findMatchingBaseCard(
  foilCard: WSCardData,
  baseCards: WSCardData[],
): WSCardData | null {
  const cleanName = foilCard.name.trim();
  if (!cleanName) return null;

  const sameName = baseCards.filter((c) => c.name.trim() === cleanName);
  if (sameName.length === 0) return null;

  return (
    sameName.find(
      (c) => c.cardType === foilCard.cardType && c.color === foilCard.color,
    ) ??
    sameName.find((c) => c.cardType === foilCard.cardType) ??
    sameName[0]
  );
}

/**
 * Renumber and sort all cards belonging to a series preset using official Weiß Schwarz rules:
 * - Main booster cards (RR+/RR/R/U/C/CR/CC): Yellow -> Green -> Red -> Blue, CH -> EV -> CX,
 *   Rarity -> Level -> Cost -> Power -> Name, numbered 001..999.
 * - TD cards: numbered T01..T99 in official WS order.
 * - PR cards: numbered P01..P99 in official WS order.
 * - Foil / alt-art cards (SR/RRR/OFR/SP/SSP/SEC): inherit the matching same-name base card's
 *   serial code without appending a duplicate rarity suffix (since rarity is rendered next to the
 *   serial on the card). Standalone foils without a base card receive sequential booster numbers.
 */
export function renumberSeriesCards(
  allCards: WSCardData[],
  preset: Pick<WSSetPreset, 'id' | 'setCode'>,
): SeriesRenumberResult {
  const targetIndices: number[] = [];
  const seriesCards: WSCardData[] = [];
  const indexById = new Map<string, number>();

  for (let i = 0; i < allCards.length; i += 1) {
    const c = allCards[i];
    indexById.set(c.id, i);
    if (c.presetId === preset.id) {
      targetIndices.push(i);
      seriesCards.push(c);
    }
  }

  if (seriesCards.length === 0) {
    return {
      cards: allCards,
      totalCount: 0,
      changedCount: 0,
      inheritedCount: 0,
      reordered: false,
    };
  }

  const boosterBase: WSCardData[] = [];
  const tdBase: WSCardData[] = [];
  const prBase: WSCardData[] = [];
  const foils: WSCardData[] = [];

  for (const card of seriesCards) {
    const r = normalizeRarity(card.rarity);
    if (isFoilParallelRarity(r)) {
      foils.push(card);
    } else if (r === 'TD') {
      tdBase.push(card);
    } else if (r === 'PR') {
      prBase.push(card);
    } else {
      boosterBase.push(card);
    }
  }

  boosterBase.sort((a, b) => compareOfficialWsOrder(a, b, indexById));
  tdBase.sort((a, b) => compareOfficialWsOrder(a, b, indexById));
  prBase.sort((a, b) => compareOfficialWsOrder(a, b, indexById));

  const codeByCardId = new Map<string, string>();
  const baseCodeById = new Map<string, string>();

  boosterBase.forEach((card, idx) => {
    const code = String(idx + 1).padStart(3, '0');
    codeByCardId.set(card.id, code);
    baseCodeById.set(card.id, code);
  });

  tdBase.forEach((card, idx) => {
    const code = `T${String(idx + 1).padStart(2, '0')}`;
    codeByCardId.set(card.id, code);
    baseCodeById.set(card.id, code);
  });

  prBase.forEach((card, idx) => {
    const code = `P${String(idx + 1).padStart(2, '0')}`;
    codeByCardId.set(card.id, code);
    baseCodeById.set(card.id, code);
  });

  // Search priority for alt-art inheritance: Booster -> TD -> PR
  const allBaseOrdered = [...boosterBase, ...tdBase, ...prBase];
  const inheritedByBaseId = new Map<string, WSCardData[]>();
  const standaloneFoils: WSCardData[] = [];
  let inheritedCount = 0;

  for (const foil of foils) {
    const base = findMatchingBaseCard(foil, allBaseOrdered);
    if (base) {
      inheritedCount += 1;
      const list = inheritedByBaseId.get(base.id);
      if (list) list.push(foil);
      else inheritedByBaseId.set(base.id, [foil]);
    } else {
      standaloneFoils.push(foil);
    }
  }

  const compareFoils = (a: WSCardData, b: WSCardData): number => {
    const rankA = getFoilRarityRank(a.rarity) ?? 99;
    const rankB = getFoilRarityRank(b.rarity) ?? 99;
    if (rankA !== rankB) return rankA - rankB;
    return (indexById.get(a.id) ?? 0) - (indexById.get(b.id) ?? 0);
  };

  const assignFoilCodesForGroup = (baseCore: string, group: WSCardData[]) => {
    const sorted = [...group].sort(compareFoils);
    for (const card of sorted) {
      codeByCardId.set(card.id, baseCore);
    }
    return sorted;
  };

  // Assign inherited foil codes grouped immediately after each base card
  const orderedSeriesCards: WSCardData[] = [];
  const pushBaseGroup = (baseList: WSCardData[]) => {
    for (const base of baseList) {
      orderedSeriesCards.push(base);
      const children = inheritedByBaseId.get(base.id);
      if (children && children.length > 0) {
        const baseCore = baseCodeById.get(base.id) ?? '001';
        orderedSeriesCards.push(...assignFoilCodesForGroup(baseCore, children));
      }
    }
  };

  pushBaseGroup(boosterBase);

  // Assign standalone foils sequential booster numbers after regular booster cards,
  // sharing a base slot when multiple standalone foils have the exact same non-empty name/type/color
  standaloneFoils.sort((a, b) => compareOfficialWsOrder(a, b, indexById));
  const standaloneGroups: WSCardData[][] = [];
  const standaloneGroupByKey = new Map<string, WSCardData[]>();
  for (const card of standaloneFoils) {
    const cleanName = card.name.trim();
    const key = cleanName ? `${cleanName}|${card.cardType}|${card.color}` : `id:${card.id}`;
    const existing = standaloneGroupByKey.get(key);
    if (existing) {
      existing.push(card);
    } else {
      const next = [card];
      standaloneGroupByKey.set(key, next);
      standaloneGroups.push(next);
    }
  }

  let nextBoosterSeq = boosterBase.length + 1;
  for (const group of standaloneGroups) {
    const core = String(nextBoosterSeq).padStart(3, '0');
    nextBoosterSeq += 1;
    orderedSeriesCards.push(...assignFoilCodesForGroup(core, group));
  }

  pushBaseGroup(tdBase);
  pushBaseGroup(prBase);

  const cleanPrefix = preset.setCode.trim().replace(/-+$/, '') || 'WS/S00';
  const now = new Date().toISOString();
  let changedCount = 0;
  let reordered = false;

  const updatedSeriesCards = orderedSeriesCards.map((card, slotIdx) => {
    if (seriesCards[slotIdx]?.id !== card.id) {
      reordered = true;
    }
    const code = codeByCardId.get(card.id) ?? '001';
    const nextNumber = `${cleanPrefix}-${code}`;
    if (card.cardNumber !== nextNumber) {
      changedCount += 1;
      return {
        ...card,
        cardNumber: nextNumber,
        updatedAt: now,
      };
    }
    return card;
  });

  if (changedCount === 0 && !reordered) {
    return {
      cards: allCards,
      totalCount: seriesCards.length,
      changedCount: 0,
      inheritedCount,
      reordered: false,
    };
  }

  const nextAllCards = [...allCards];
  for (let i = 0; i < targetIndices.length; i += 1) {
    nextAllCards[targetIndices[i]] = updatedSeriesCards[i];
  }

  return {
    cards: nextAllCards,
    totalCount: seriesCards.length,
    changedCount,
    inheritedCount,
    reordered,
  };
}
