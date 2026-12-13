import assert from 'node:assert/strict';
import test from 'node:test';
import { createDefaultCardData, type WSCardData } from '../types/card.ts';
import { renumberSeriesCards } from './seriesNumbering.ts';

function makeCard(overrides: Partial<WSCardData> & { id: string }): WSCardData {
  return createDefaultCardData({
    presetId: 'set-a',
    cardNumber: 'OLD-999',
    ...overrides,
  });
}

test('sorts and numbers booster cards by official WS order (Color -> Type -> Rarity -> Level -> Cost -> Power -> Name)', () => {
  const cards: WSCardData[] = [
    makeCard({ id: 'b-cx', name: '蓝色高潮', color: 'blue', cardType: 'CX', rarity: 'CC' }),
    makeCard({ id: 'r-ev', name: '红色事件', color: 'red', cardType: 'EV', rarity: 'U', level: 1, cost: 1 }),
    makeCard({ id: 'y-ch-c-hi', name: '黄C高攻', color: 'yellow', cardType: 'CH', rarity: 'C', level: 0, cost: 0, power: 2500 }),
    makeCard({ id: 'y-ch-c-lo', name: '黄C低攻', color: 'yellow', cardType: 'CH', rarity: 'C', level: 0, cost: 0, power: 1500 }),
    makeCard({ id: 'y-ch-rr', name: '黄RR', color: 'yellow', cardType: 'CH', rarity: 'RR', level: 3, cost: 2, power: 10000 }),
    makeCard({ id: 'y-ch-rrp', name: '黄RR+', color: 'yellow', cardType: 'CH', rarity: 'RR+', level: 3, cost: 2, power: 10000 }),
    makeCard({ id: 'g-ch-r', name: '绿R', color: 'green', cardType: 'CH', rarity: 'R', level: 1, cost: 0, power: 4500 }),
    makeCard({ id: 'y-cx-cr', name: '黄CR', color: 'yellow', cardType: 'CX', rarity: 'CR' }),
    makeCard({ id: 'y-ev-u', name: '黄事件', color: 'yellow', cardType: 'EV', rarity: 'U', level: 2, cost: 1 }),
  ];

  const result = renumberSeriesCards(cards, { id: 'set-a', setCode: 'DL/W01' });

  assert.deepEqual(
    result.cards.map((c) => [c.id, c.cardNumber]),
    [
      ['y-ch-rrp', 'DL/W01-001'],
      ['y-ch-rr', 'DL/W01-002'],
      ['y-ch-c-lo', 'DL/W01-003'],
      ['y-ch-c-hi', 'DL/W01-004'],
      ['y-ev-u', 'DL/W01-005'],
      ['y-cx-cr', 'DL/W01-006'],
      ['g-ch-r', 'DL/W01-007'],
      ['r-ev', 'DL/W01-008'],
      ['b-cx', 'DL/W01-009'],
    ],
  );
  assert.equal(result.totalCount, 9);
  assert.equal(result.inheritedCount, 0);
  assert.equal(result.changedCount, 9);
  assert.equal(result.reordered, true);
});

test('assigns TD (T01..), PR (P01..), and inherits base serial without duplicating high-rarity suffix', () => {
  const cards: WSCardData[] = [
    makeCard({ id: 'sp-1', name: '星光少女', color: 'red', cardType: 'CH', rarity: 'SP', foilMode: 'sp' }),
    makeCard({ id: 'ssp-1', name: '星光少女', color: 'red', cardType: 'CH', rarity: 'SSP', foilMode: 'sp' }),
    makeCard({ id: 'sr-1', name: '星光少女', color: 'red', cardType: 'CH', rarity: 'SR' }),
    makeCard({ id: 'base-1', name: '星光少女', color: 'red', cardType: 'CH', rarity: 'RR', level: 3, cost: 2, power: 10000 }),
    makeCard({ id: 'base-cx', name: '闪耀舞台', color: 'red', cardType: 'CX', rarity: 'CR' }),
    makeCard({ id: 'rrr-cx', name: '闪耀舞台', color: 'red', cardType: 'CX', rarity: 'RRR' }),
    makeCard({ id: 'td-sp', name: '新手主角', color: 'yellow', cardType: 'CH', rarity: 'SP', foilMode: 'sp' }),
    makeCard({ id: 'td-1', name: '新手主角', color: 'yellow', cardType: 'CH', rarity: 'TD', level: 0, cost: 0, power: 2000 }),
    makeCard({ id: 'pr-1', name: '大会特典', color: 'blue', cardType: 'EV', rarity: 'PR', level: 1, cost: 0 }),
  ];

  const result = renumberSeriesCards(cards, { id: 'set-a', setCode: 'WS/S99-' });

  assert.deepEqual(
    result.cards.map((c) => [c.id, c.cardNumber]),
    [
      ['base-1', 'WS/S99-001'],
      ['sr-1', 'WS/S99-001'],
      ['sp-1', 'WS/S99-001'],
      ['ssp-1', 'WS/S99-001'],
      ['base-cx', 'WS/S99-002'],
      ['rrr-cx', 'WS/S99-002'],
      ['td-1', 'WS/S99-T01'],
      ['td-sp', 'WS/S99-T01'],
      ['pr-1', 'WS/S99-P01'],
    ],
  );
  assert.equal(result.inheritedCount, 5);
});

test('handles standalone foils without base card, duplicate SPs, unnamed drafts, and preserves other sets', () => {
  const cards: WSCardData[] = [
    makeCard({ id: 'other-1', presetId: 'set-b', name: '其他系列卡', cardNumber: 'OT/W02-042' }),
    makeCard({ id: 'draft-1', name: '', color: 'yellow', cardType: 'CH', rarity: 'C', level: 0, cost: 0, power: 1000 }),
    makeCard({ id: 'draft-2', name: '', color: 'yellow', cardType: 'CH', rarity: 'C', level: 0, cost: 0, power: 1000 }),
    makeCard({ id: 'hero-base', name: '苍穹骑士', color: 'blue', cardType: 'CH', rarity: 'RR', level: 3, cost: 2, power: 10000 }),
    makeCard({ id: 'hero-sp-1', name: '苍穹骑士', color: 'blue', cardType: 'CH', rarity: 'SP', foilMode: 'sp' }),
    makeCard({ id: 'hero-sp-2', name: '苍穹骑士', color: 'blue', cardType: 'CH', rarity: 'SP', foilMode: 'sp' }),
    makeCard({ id: 'solo-sec', name: '秘藏限定', color: 'red', cardType: 'CH', rarity: 'SEC', foilMode: 'sp' }),
    makeCard({ id: 'solo-ssp', name: '秘藏限定', color: 'red', cardType: 'CH', rarity: 'SSP', foilMode: 'sp' }),
    makeCard({ id: 'ungrouped', presetId: undefined, name: '未归类', cardNumber: 'FREE-007' }),
  ];

  const result = renumberSeriesCards(cards, { id: 'set-a', setCode: 'EX/W10' });

  assert.deepEqual(
    result.cards.map((c) => [c.id, c.cardNumber]),
    [
      ['other-1', 'OT/W02-042'],
      ['draft-1', 'EX/W10-001'],
      ['draft-2', 'EX/W10-002'],
      ['hero-base', 'EX/W10-003'],
      ['hero-sp-1', 'EX/W10-003'],
      ['hero-sp-2', 'EX/W10-003'],
      ['solo-ssp', 'EX/W10-004'],
      ['solo-sec', 'EX/W10-004'],
      ['ungrouped', 'FREE-007'],
    ],
  );
  assert.equal(result.inheritedCount, 2);

  // Idempotency: running a second time should produce zero changes
  const secondRun = renumberSeriesCards(result.cards, { id: 'set-a', setCode: 'EX/W10' });
  assert.equal(secondRun.changedCount, 0);
  assert.equal(secondRun.reordered, false);
  assert.equal(secondRun.cards, result.cards);
});
