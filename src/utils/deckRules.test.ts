import assert from 'node:assert/strict';
import test from 'node:test';
import { createDefaultCardData, type WSCardData, type WSDeck } from '../types/card.ts';
import {
  addCardToDeckEntries,
  buildCardMap,
  canAddCardToDeck,
  getCardCountInDeck,
  removeCardFromDeckEntries,
  sortDeckEntries,
  validateDeck,
} from './deckRules.ts';
import { sanitizeStudioState } from './storage.ts';

function makeCard(id: string, patch: Partial<WSCardData> = {}): WSCardData {
  return createDefaultCardData({
    id,
    name: `测试卡_${id}`,
    cardType: 'CH',
    color: 'blue',
    level: 0,
    cost: 0,
    trigger: 'none',
    ...patch,
  });
}

test('enforces strict 50-card total and strict 8-climax rule (neither fewer nor more)', () => {
  const chCards = Array.from({ length: 11 }, (_, i) =>
    makeCard(`ch${i}`, { name: `角色${i}`, level: (i % 4) as 0 | 1 | 2 | 3 }),
  );
  const cx1 = makeCard('cx1', { name: '高潮1', cardType: 'CX', trigger: 'gate', secondaryTrigger: 'soul' });
  const cx2 = makeCard('cx2', { name: '高潮2', cardType: 'CX', trigger: 'door' });
  const cx3 = makeCard('cx3', { name: '高潮3', cardType: 'CX', trigger: 'book' });
  const cards = [...chCards, cx1, cx2, cx3];
  const map = buildCardMap(cards);

  // 42 CH + 8 CX = 50 -> valid
  const validDeck: WSDeck = {
    id: 'd1',
    name: '标准50',
    entries: [
      ...chCards.slice(0, 10).map((c) => ({ cardId: c.id, count: 4 })),
      { cardId: chCards[10].id, count: 2 },
      { cardId: cx1.id, count: 4 },
      { cardId: cx2.id, count: 4 },
    ],
    createdAt: '',
    updatedAt: '',
  };
  const ok = validateDeck(validDeck, map);
  assert.equal(ok.totalCount, 50);
  assert.equal(ok.climaxCount, 8);
  assert.equal(ok.isClimaxValid, true);
  assert.equal(ok.isValid, true);
  assert.equal(ok.triggerCounts.gate, 4);
  assert.equal(ok.triggerCounts.soul, 4);
  assert.equal(ok.triggerCounts.door, 4);

  // Cannot add 51st card
  assert.equal(canAddCardToDeck(validDeck, chCards[10], map).allowed, false);

  // 43 CH + 7 CX = 50 -> INVALID because climax < 8!
  const sevenCxDeck: WSDeck = {
    ...validDeck,
    entries: [
      ...chCards.slice(0, 10).map((c) => ({ cardId: c.id, count: 4 })),
      { cardId: chCards[10].id, count: 3 },
      { cardId: cx1.id, count: 4 },
      { cardId: cx2.id, count: 3 },
    ],
  };
  const sevenRes = validateDeck(sevenCxDeck, map);
  assert.equal(sevenRes.totalCount, 50);
  assert.equal(sevenRes.climaxCount, 7);
  assert.equal(sevenRes.isTotalValid, true);
  assert.equal(sevenRes.isClimaxValid, false);
  assert.equal(sevenRes.isValid, false);

  // Cannot add 9th CX even when total < 50
  const eightCxOnlyDeck: WSDeck = {
    ...validDeck,
    entries: [
      { cardId: cx1.id, count: 4 },
      { cardId: cx2.id, count: 4 },
    ],
  };
  const ninthCx = canAddCardToDeck(eightCxOnlyDeck, cx3, map);
  assert.equal(ninthCx.allowed, false);
});

test('enforces 4-copy same-name limit across alt-art/SSP cards and supports hidden ignoreCopyLimit', () => {
  const rr = makeCard('c-rr', { name: '细剑名手 亚丝娜', rarity: 'RR', foilMode: 'none' });
  const ssp = makeCard('c-ssp', { name: '细剑名手 亚丝娜', rarity: 'SSP', foilMode: 'sp' });
  const draftA = makeCard('draft-a', { name: '' });
  const draftB = makeCard('draft-b', { name: '' });
  const map = buildCardMap([rr, ssp, draftA, draftB]);

  const deck: WSDeck = {
    id: 'd2',
    name: '同名测试',
    entries: [
      { cardId: rr.id, count: 3 },
      { cardId: ssp.id, count: 1 },
      { cardId: draftA.id, count: 4 },
    ],
    createdAt: '',
    updatedAt: '',
  };

  // RR (3) + SSP (1) = 4 -> 5th copy of either is blocked
  assert.equal(canAddCardToDeck(deck, ssp, map).allowed, false);
  assert.equal(canAddCardToDeck(deck, rr, map).allowed, false);

  // Blank-name drafts fall back to card ID, so draftB can still be added
  assert.equal(canAddCardToDeck(deck, draftB, map).allowed, true);

  // Enable ignoreCopyLimit on RR -> unlocks same-name group (RR & SSP)
  const rrUnlimited = { ...rr, ignoreCopyLimit: true };
  const mapUnlimited = buildCardMap([rrUnlimited, ssp, draftA, draftB]);
  assert.equal(canAddCardToDeck(deck, ssp, mapUnlimited).allowed, true);

  const sixCopiesDeck: WSDeck = {
    ...deck,
    entries: [
      { cardId: rr.id, count: 4 },
      { cardId: ssp.id, count: 2 },
    ],
  };
  assert.equal(validateDeck(sixCopiesDeck, mapUnlimited).overLimitGroups.length, 0);

  // Unchecking ignoreCopyLimit preserves 6 copies non-destructively and flags overLimitGroups
  const revoked = validateDeck(sixCopiesDeck, map);
  assert.equal(revoked.overLimitGroups.length, 1);
  assert.equal(revoked.overLimitGroups[0].count, 6);
  assert.equal(revoked.overLimitCardIds.has(rr.id), true);
  assert.equal(revoked.overLimitCardIds.has(ssp.id), true);
});

test('sorts entries in WS canonical order (CH -> EV -> CX, Level, Cost, Color, Number)', () => {
  const cx = makeCard('cx', { cardType: 'CX', color: 'yellow', cardNumber: 'W01-100' });
  const ev1 = makeCard('ev1', { cardType: 'EV', level: 1, cost: 1, color: 'blue', cardNumber: 'W01-050' });
  const ch3 = makeCard('ch3', { cardType: 'CH', level: 3, cost: 2, color: 'red', cardNumber: 'W01-030' });
  const ch0b = makeCard('ch0b', { cardType: 'CH', level: 0, cost: 0, color: 'blue', cardNumber: 'W01-002' });
  const ch0y = makeCard('ch0y', { cardType: 'CH', level: 0, cost: 0, color: 'yellow', cardNumber: 'W01-001' });
  const map = buildCardMap([cx, ev1, ch3, ch0b, ch0y]);

  const sorted = sortDeckEntries(
    [
      { cardId: cx.id, count: 4 },
      { cardId: ch3.id, count: 4 },
      { cardId: ev1.id, count: 2 },
      { cardId: ch0b.id, count: 4 },
      { cardId: ch0y.id, count: 4 },
    ],
    map,
  );
  assert.deepEqual(
    sorted.map((e) => e.cardId),
    ['ch0y', 'ch0b', 'ch3', 'ev1', 'cx'],
  );
});

test('addCardToDeckEntries, removeCardFromDeckEntries, and sanitizeStudioState preserve over-limit counts cleanly', () => {
  let entries = addCardToDeckEntries([], 'a');
  entries = addCardToDeckEntries(entries, 'a');
  assert.deepEqual(entries, [{ cardId: 'a', count: 2 }]);
  entries = removeCardFromDeckEntries(entries, 'a');
  assert.deepEqual(entries, [{ cardId: 'a', count: 1 }]);
  entries = removeCardFromDeckEntries(entries, 'a');
  assert.deepEqual(entries, []);

  // sanitizeStudioState keeps count up to 50 without silently truncating >4, merges duplicates, prunes missing cards
  const c1 = makeCard('c1', { name: '杂兵', ignoreCopyLimit: false });
  const clean = sanitizeStudioState({
    cards: [c1],
    decks: [
      {
        id: 'd1',
        name: '异常测试',
        entries: [
          { cardId: 'c1', count: 4 },
          { cardId: 'c1', count: 3 },
          { cardId: 'deleted-card', count: 2 },
        ],
        createdAt: '2026-12-13T00:00:00.000Z',
        updatedAt: '2026-12-13T00:00:00.000Z',
      },
    ],
    activeDeckId: 'd1',
  });
  assert.equal(clean.decks.length, 1);
  assert.deepEqual(clean.decks[0].entries, [{ cardId: 'c1', count: 7 }]);

  // null/undefined deck safely validates as empty without throwing
  const emptySummary = validateDeck(null, buildCardMap([c1]));
  assert.equal(emptySummary.totalCount, 0);
  assert.equal(emptySummary.climaxCount, 0);
  assert.equal(emptySummary.isValid, false);
  assert.equal(getCardCountInDeck(null, 'c1'), 0);
});
