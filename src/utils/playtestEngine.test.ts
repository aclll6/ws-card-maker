import assert from 'node:assert/strict';
import test from 'node:test';
import { createDefaultCardData, type WSCardData, type WSDeck } from '../types/card';
import {
  advancePhase,
  attachTopDeckMarker,
  blindStock,
  burnSelfClock,
  checkPlayRequirement,
  clearLastBrainstorm,
  clockCardFromHand,
  commitPlaytestState,
  commitTopDeckPeek,
  createPlaytestSession,
  createPlaytestState,
  declareAttack,
  getEffectivePower,
  getEffectiveSoul,
  healClockTop,
  isGlobalBuffClimax,
  millDeck,
  moveCard,
  openTopDeckPeek,
  payStock,
  peekTopOne,
  playCharacterFromHand,
  playClimaxFromHand,
  redoPlaytest,
  resolveLevelUp,
  resolvePendingDamage,
  resolvePendingTrigger,
  rewindToLogEntry,
  startTakeDamage,
  submitMulligan,
  swapStageSlots,
  undoPlaytest,
} from './playtestEngine';

function makeDeterministicRng(seed = 42): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(1664525, s) + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

function makeTestDeck(): { deck: WSDeck; cardsById: Map<string, WSCardData> } {
  const cards: WSCardData[] = [
    createDefaultCardData({
      id: 'ch-lv0-y',
      name: 'Lv0黄角色',
      cardType: 'CH',
      color: 'yellow',
      level: 0,
      cost: 0,
      power: 2500,
      soul: 1,
      trigger: 'none',
    }),
    createDefaultCardData({
      id: 'ch-lv1-r',
      name: 'Lv1红角色',
      cardType: 'CH',
      color: 'red',
      level: 1,
      cost: 1,
      power: 5500,
      soul: 1,
      trigger: 'soul',
    }),
    createDefaultCardData({
      id: 'ch-lv3-b',
      name: 'Lv3蓝角色',
      cardType: 'CH',
      color: 'blue',
      level: 3,
      cost: 2,
      power: 10000,
      soul: 2,
      trigger: 'soul',
    }),
    createDefaultCardData({
      id: 'cx-r-door',
      name: '红色回归高潮',
      cardType: 'CX',
      color: 'red',
      level: 0,
      cost: 0,
      power: 0,
      soul: 0,
      trigger: 'door',
      secondaryTrigger: 'soul',
    }),
    createDefaultCardData({
      id: 'cx-y-treasure',
      name: '黄色宝物高潮',
      cardType: 'CX',
      color: 'yellow',
      level: 0,
      cost: 0,
      power: 0,
      soul: 0,
      trigger: 'treasure',
    }),
  ];

  const cardsById = new Map(cards.map((c) => [c.id, c]));
  const deck: WSDeck = {
    id: 'deck-test',
    name: '测试卡组',
    entries: [
      { cardId: 'ch-lv0-y', count: 20 },
      { cardId: 'ch-lv1-r', count: 14 },
      { cardId: 'ch-lv3-b', count: 8 },
      { cardId: 'cx-r-door', count: 4 },
      { cardId: 'cx-y-treasure', count: 4 },
    ],
    createdAt: '2026-12-13T00:00:00Z',
    updatedAt: '2026-12-13T00:00:00Z',
  };

  return { deck, cardsById };
}

test('initial deal has 5 hand + 45 deck and mulligan swaps selected cards', () => {
  const { deck, cardsById } = makeTestDeck();
  const rng = makeDeterministicRng(1);
  let state = createPlaytestState(deck, cardsById, { goingFirst: true, rng });

  assert.equal(state.hand.length, 5);
  assert.equal(state.deck.length, 45);
  assert.equal(state.phase, 'mulligan');

  const toDiscard = state.hand.slice(0, 3);
  state = submitMulligan(state, toDiscard, cardsById, rng);

  assert.equal(state.hand.length, 5);
  assert.equal(state.waitingRoom.length, 3);
  assert.equal(state.deck.length, 42);
  assert.equal(state.phase, 'draw');
  for (const id of toDiscard) {
    assert.ok(state.waitingRoom.includes(id));
    assert.ok(!state.hand.includes(id));
  }
});

test('clocking draws 2 cards and 7+ clock triggers level-up keeping excess in clock', () => {
  const { deck, cardsById } = makeTestDeck();
  const rng = makeDeterministicRng(2);
  let state = createPlaytestState(deck, cardsById, { rng });
  state = submitMulligan(state, [], cardsById, rng);
  // Advance draw -> clock
  state = advancePhase(state, cardsById, rng);
  assert.equal(state.phase, 'clock');
  assert.equal(state.hand.length, 6);

  // Put 6 cards into clock first so clocking the 7th triggers level up
  const seedClock = state.deck.slice(0, 6);
  state = {
    ...state,
    deck: state.deck.slice(6),
    clock: seedClock,
  };

  const clockedId = state.hand[0];
  state = clockCardFromHand(state, clockedId, cardsById, rng);
  assert.equal(state.clock.length, 7);
  assert.equal(state.pendingLevelUp, true);
  assert.equal(state.phase, 'main');
  assert.equal(state.hand.length, 7); // 6 - 1 + 2

  // Add an 8th card to clock to test overflow retention
  state = { ...state, clock: [...state.clock, state.deck[0]], deck: state.deck.slice(1) };
  const chosenForLevel = state.clock[2];
  const overflowCard = state.clock[7];

  state = resolveLevelUp(state, chosenForLevel, cardsById, rng);
  assert.equal(state.pendingLevelUp, false);
  assert.equal(state.level.length, 1);
  assert.equal(state.level[0], chosenForLevel);
  assert.equal(state.clock.length, 1);
  assert.equal(state.clock[0], overflowCard);
  assert.equal(state.waitingRoom.length, 6);
});

test('play requirement checks level, color, stock, and supports force override & displacement', () => {
  const { deck, cardsById } = makeTestDeck();
  const rng = makeDeterministicRng(3);
  let state = createPlaytestState(deck, cardsById, { rng });

  const lv0Inst = Object.values(state.instances).find((i) => i.cardId === 'ch-lv0-y')!.instanceId;
  const lv1Inst = Object.values(state.instances).find((i) => i.cardId === 'ch-lv1-r')!.instanceId;
  const cxInst = Object.values(state.instances).find((i) => i.cardId === 'cx-r-door')!.instanceId;

  // Put all three in hand cleanly
  state = {
    ...state,
    phase: 'main',
    hand: [lv0Inst, lv1Inst, cxInst],
    deck: state.deck.filter((id) => id !== lv0Inst && id !== lv1Inst && id !== cxInst),
    stock: [],
    clock: [],
    level: [],
  };

  // Lv0 yellow needs no color/stock
  assert.equal(checkPlayRequirement(state, lv0Inst, cardsById).ok, true);
  // Lv1 red fails level, color, and stock
  const lv1Check = checkPlayRequirement(state, lv1Inst, cardsById);
  assert.equal(lv1Check.ok, false);
  assert.equal(lv1Check.reasons.length, 3);
  // CX red fails color
  assert.equal(checkPlayRequirement(state, cxInst, cardsById).ok, false);

  // Play Lv0 normally to slot 0, attach a marker, then force-play Lv1 on slot 0 to test displacement
  state = playCharacterFromHand(state, lv0Inst, 0, cardsById);
  assert.equal(state.stage[0]?.instanceId, lv0Inst);

  state = attachTopDeckMarker(state, 0, cardsById, rng);
  assert.equal(state.stage[0]?.markers.length, 1);
  const markerId = state.stage[0]!.markers[0];

  state = playCharacterFromHand(state, lv1Inst, 0, cardsById, { force: true });
  assert.equal(state.stage[0]?.instanceId, lv1Inst);
  assert.ok(state.waitingRoom.includes(lv0Inst));
  assert.ok(state.waitingRoom.includes(markerId));

  // Swapping slot 0 and slot 1 moves Lv1 to slot 1
  state = swapStageSlots(state, 0, 1, cardsById);
  assert.equal(state.stage[0], null);
  assert.equal(state.stage[1]?.instanceId, lv1Inst);

  // Force-play climax
  state = playClimaxFromHand(state, cxInst, cardsById, { force: true });
  assert.equal(state.climax, cxInst);
});

test('attack direct/side/front with trigger check updates stock and turnSoulTotal', () => {
  const { deck, cardsById } = makeTestDeck();
  const rng = makeDeterministicRng(4);
  let state = createPlaytestState(deck, cardsById, { rng });

  const lv0Inst = Object.values(state.instances).find((i) => i.cardId === 'ch-lv0-y')!.instanceId;
  const doorCxInst = Object.values(state.instances).find((i) => i.cardId === 'cx-r-door')!.instanceId;

  // Place Lv0 on front slot 0 and door+soul CX on top of deck
  state = moveCard(state, lv0Inst, { zone: 'stage', slotIndex: 0 }, cardsById, rng);
  state = moveCard(state, doorCxInst, { zone: 'deckTop' }, cardsById, rng);

  state = declareAttack(state, 0, 'direct', cardsById, { rng });
  assert.equal(state.stage[0]?.orientation, 'rest');
  assert.ok(state.pendingTrigger);
  assert.equal(state.pendingTrigger.cardInstanceId, doorCxInst);
  assert.equal(state.pendingTrigger.baseSoul, 2); // 1 base + 1 direct
  assert.equal(state.pendingTrigger.triggerSoulBonus, 1); // door + soul

  state = resolvePendingTrigger(state, 'stock', cardsById, { rng });
  assert.equal(state.pendingTrigger, null);
  assert.equal(state.turnSoulTotal, 3);
  assert.equal(state.stock[state.stock.length - 1], doorCxInst);
});

test('damage cancels on CX and mid-damage empty deck triggers interrupt refresh + delayed refresh penalty', () => {
  const { deck, cardsById } = makeTestDeck();
  const rng = makeDeterministicRng(5);
  let state = createPlaytestState(deck, cardsById, { rng });

  const chIds = Object.values(state.instances)
    .filter((i) => i.cardId === 'ch-lv0-y')
    .map((i) => i.instanceId);
  const cxIds = Object.values(state.instances)
    .filter((i) => i.cardId === 'cx-r-door')
    .map((i) => i.instanceId);

  // Case 1: CX on 2nd card cancels 3 damage
  state = {
    ...state,
    deck: [chIds[0], cxIds[0], chIds[1], chIds[2]],
    waitingRoom: [chIds[3], chIds[4]],
    clock: [],
    pendingRefreshPenalty: 0,
  };
  state = startTakeDamage(state, 3, cardsById, { rng });
  assert.equal(state.pendingDamage?.cancelled, true);
  assert.equal(state.pendingDamage?.flipped.length, 2);

  state = resolvePendingDamage(state, cardsById, rng);
  assert.equal(state.clock.length, 0);
  assert.ok(state.waitingRoom.includes(chIds[0]));
  assert.ok(state.waitingRoom.includes(cxIds[0]));

  // Case 2: Deck has only 1 non-CX card, waitingRoom has 4 non-CX cards; taking 3 damage refreshes mid-damage
  state = {
    ...state,
    deck: [chIds[5]],
    waitingRoom: [chIds[6], chIds[7], chIds[8], chIds[9]],
    clock: [],
    pendingRefreshPenalty: 0,
  };
  state = startTakeDamage(state, 3, cardsById, { rng });
  assert.equal(state.pendingDamage?.cancelled, false);
  assert.equal(state.pendingDamage?.flipped.length, 3);
  assert.equal(state.pendingRefreshPenalty, 1); // queued until damage resolves

  state = resolvePendingDamage(state, cardsById, rng);
  // 3 damage cards + 1 refresh penalty card = 4 cards in clock!
  assert.equal(state.clock.length, 4);
  assert.equal(state.pendingRefreshPenalty, 0);
  assert.equal(state.deck.length, 1); // 5 total - 3 damage - 1 refresh penalty
});

test('top deck peek distributes cards atomically and undo/redo restores snapshots cleanly', () => {
  const { deck, cardsById } = makeTestDeck();
  const rng = makeDeterministicRng(6);
  const initial = createPlaytestState(deck, cardsById, { rng });
  let session = createPlaytestSession(initial);

  const peeked = openTopDeckPeek(session.present, 4, rng);
  session = commitPlaytestState(session, peeked);
  assert.equal(session.present.topDeckPeek?.cardInstanceIds.length, 4);

  const [c0, c1, c2, c3] = session.present.topDeckPeek!.cardInstanceIds;
  const committed = commitTopDeckPeek(
    session.present,
    {
      [c0]: 'hand',
      [c1]: 'waitingRoom',
      [c2]: 'deckTop',
      [c3]: 'deckBottom',
    },
    [c2],
    cardsById,
    rng,
  );
  session = commitPlaytestState(session, committed);
  assert.equal(session.present.topDeckPeek, null);
  assert.ok(session.present.hand.includes(c0));
  assert.ok(session.present.waitingRoom.includes(c1));
  assert.equal(session.present.deck[0], c2);
  assert.equal(session.present.deck[session.present.deck.length - 1], c3);

  // Blind stock + heal sanity
  let s = blindStock(session.present, 2, cardsById, rng);
  assert.equal(s.stock.length, 2);
  s = moveCard(s, c0, { zone: 'clock' }, cardsById, rng);
  s = healClockTop(s, cardsById);
  assert.equal(s.clock.length, 0);

  // Undo twice returns back to initial state
  session = undoPlaytest(session);
  assert.equal(session.present.topDeckPeek?.cardInstanceIds.length, 4);
  session = undoPlaytest(session);
  assert.equal(session.present.deck.length, initial.deck.length);
  session = redoPlaytest(session);
  assert.equal(session.present.topDeckPeek?.cardInstanceIds.length, 4);
});

test('burnSelfClock moves top deck card to clock and millDeck records brainstorm CX hit count', () => {
  const { deck, cardsById } = makeTestDeck();
  const rng = makeDeterministicRng(7);
  let state = createPlaytestState(deck, cardsById, { rng });

  const chIds = Object.values(state.instances)
    .filter((i) => i.cardId === 'ch-lv0-y')
    .map((i) => i.instanceId);
  const cxIds = Object.values(state.instances)
    .filter((i) => i.cardId === 'cx-r-door')
    .map((i) => i.instanceId);

  state = {
    ...state,
    phase: 'main',
    deck: [chIds[0], cxIds[0], chIds[1], cxIds[1], chIds[2], chIds[3], chIds[4]],
    clock: [],
    waitingRoom: [],
  };

  // Burn self (烫血): puts chIds[0] into clock
  state = burnSelfClock(state, cardsById, rng);
  assert.equal(state.clock.length, 1);
  assert.equal(state.clock[0], chIds[0]);

  // Brainstorm 4 (集中4): mills cxIds[0], chIds[1], cxIds[1], chIds[2] -> 2 CX hits!
  state = millDeck(state, 4, cardsById, rng);
  assert.equal(state.lastBrainstorm?.cardInstanceIds.length, 4);
  assert.equal(state.lastBrainstorm?.cxCount, 2);
  assert.equal(state.waitingRoom.length, 4);

  // Push 1 (推1) does not overwrite brainstorm result
  state = millDeck(state, 1, cardsById, { recordBrainstorm: false, rng });
  assert.equal(state.waitingRoom.length, 5);
  assert.equal(state.lastBrainstorm?.cxCount, 2);

  // Brainstorm 5 (集中5)
  state = { ...state, deck: [chIds[0], cxIds[0], chIds[1], chIds[2], chIds[3]] };
  state = millDeck(state, 5, cardsById, { recordBrainstorm: true, rng });
  assert.equal(state.lastBrainstorm?.cardInstanceIds.length, 5);
  assert.equal(state.lastBrainstorm?.cxCount, 1);

  state = clearLastBrainstorm(state);
  assert.equal(state.lastBrainstorm, null);
});

test('peekTopOne reveals 1 card at a time and dragging/moving closes peek; 1000/1 climax auto-buffs stage', () => {
  const { deck, cardsById } = makeTestDeck();
  const bookCx = createDefaultCardData({
    id: 'cx-b-book',
    name: '抽取高潮',
    cardType: 'CX',
    color: 'blue',
    trigger: 'book',
  });
  const standbyCx = createDefaultCardData({
    id: 'cx-g-standby',
    name: '待机高潮',
    cardType: 'CX',
    color: 'green',
    trigger: 'standby',
  });
  const soulCx = createDefaultCardData({
    id: 'cx-y-2soul',
    name: '双魂高潮',
    cardType: 'CX',
    color: 'yellow',
    trigger: '2soul',
  });
  cardsById.set(bookCx.id, bookCx);
  cardsById.set(standbyCx.id, standbyCx);
  cardsById.set(soulCx.id, soulCx);

  assert.equal(isGlobalBuffClimax(cardsById.get('cx-r-door')), true);
  assert.equal(isGlobalBuffClimax(cardsById.get('cx-y-treasure')), true);
  assert.equal(isGlobalBuffClimax(bookCx), false);
  assert.equal(isGlobalBuffClimax(standbyCx), false);
  assert.equal(isGlobalBuffClimax(soulCx), false);

  const rng = makeDeterministicRng(8);
  let state = createPlaytestState(deck, cardsById, { rng });
  const top0 = state.deck[0];
  const top1 = state.deck[1];

  // Peek 1, then peek another
  state = peekTopOne(state, cardsById, rng);
  assert.deepEqual(state.topDeckPeek?.cardInstanceIds, [top0]);
  state = peekTopOne(state, cardsById, rng);
  assert.deepEqual(state.topDeckPeek?.cardInstanceIds, [top0, top1]);

  // Drag top0 to waitingRoom, top1 back to deckTop -> closes peek
  state = moveCard(state, top0, { zone: 'waitingRoom' }, cardsById, rng);
  assert.deepEqual(state.topDeckPeek?.cardInstanceIds, [top1]);
  state = moveCard(state, top1, { zone: 'deckTop' }, cardsById, rng);
  assert.equal(state.topDeckPeek, null);
  assert.equal(state.deck[0], top1);

  // Place a Lv0 character (2500 / 1 soul) on stage 0 and a Door CX in Climax Zone -> +1000 / +1 soul
  const lv0Inst = Object.values(state.instances).find((i) => i.cardId === 'ch-lv0-y')!.instanceId;
  const doorInst = Object.values(state.instances).find((i) => i.cardId === 'cx-r-door')!.instanceId;
  state = moveCard(state, lv0Inst, { zone: 'stage', slotIndex: 0 }, cardsById, rng);
  assert.equal(getEffectivePower(state.stage[0]!, cardsById.get('ch-lv0-y'), state, cardsById), 2500);
  assert.equal(getEffectiveSoul(state.stage[0]!, cardsById.get('ch-lv0-y'), state, cardsById), 1);

  state = moveCard(state, doorInst, { zone: 'climax' }, cardsById, rng);
  assert.equal(getEffectivePower(state.stage[0]!, cardsById.get('ch-lv0-y'), state, cardsById), 3500);
  assert.equal(getEffectiveSoul(state.stage[0]!, cardsById.get('ch-lv0-y'), state, cardsById), 2);

  // Removing CX removes buff immediately
  state = moveCard(state, doorInst, { zone: 'waitingRoom' }, cardsById, rng);
  assert.equal(getEffectivePower(state.stage[0]!, cardsById.get('ch-lv0-y'), state, cardsById), 2500);
  assert.equal(getEffectiveSoul(state.stage[0]!, cardsById.get('ch-lv0-y'), state, cardsById), 1);
});

test('phase advances through opponent turn to next turn and rewindToLogEntry jumps to historical step', () => {
  const { deck, cardsById } = makeTestDeck();
  const rng = makeDeterministicRng(9);
  const initial = createPlaytestState(deck, cardsById, { rng });
  let session = createPlaytestSession(initial);
  const initialLogId = session.present.log[0].id;

  // Mulligan -> draw -> clock -> main -> climax -> attack -> encore -> end -> opponent -> T2 draw
  session = commitPlaytestState(session, submitMulligan(session.present, [], cardsById, rng));
  const afterMulliganLogId = session.present.log[0].id;

  const expectedPhases = [
    'clock',
    'main',
    'climax',
    'attack',
    'encore',
    'end',
    'opponent',
    'draw',
  ] as const;

  for (const expected of expectedPhases) {
    session = commitPlaytestState(session, advancePhase(session.present, cardsById, rng));
    assert.equal(session.present.phase, expected);
  }
  assert.equal(session.present.turnNumber, 2);

  // Rewind directly back to after-mulligan step
  session = rewindToLogEntry(session, afterMulliganLogId);
  assert.equal(session.present.turnNumber, 1);
  assert.equal(session.present.phase, 'draw');
  assert.ok(session.future.length >= 8);

  // Rewind all the way back to initial deal
  session = rewindToLogEntry(session, initialLogId);
  assert.equal(session.present.phase, 'mulligan');
  assert.equal(session.past.length, 0);
});

test('clears pendingLevelUp and gameOver when sandbox moves drop below thresholds, refreshes on payStock into empty deck, and buffs +1000 book CX', () => {
  const { deck, cardsById } = makeTestDeck();
  const rng = makeDeterministicRng(42);
  let state = createPlaytestState(deck, cardsById, { rng });

  // Move 7 cards to clock -> pendingLevelUp becomes true
  const sevenIds = state.deck.slice(0, 7);
  for (const id of sevenIds) {
    state = moveCard(state, id, { zone: 'clock' }, cardsById, rng);
  }
  assert.equal(state.clock.length, 7);
  assert.equal(state.pendingLevelUp, true);

  // Moving 1 card out of clock clears pendingLevelUp instead of deadlocking
  state = moveCard(state, sevenIds[0], { zone: 'waitingRoom' }, cardsById, rng);
  assert.equal(state.clock.length, 6);
  assert.equal(state.pendingLevelUp, false);

  // Moving 4 cards to level sets gameOver; moving 1 back out clears gameOver
  const fourIds = state.deck.slice(0, 4);
  for (const id of fourIds) {
    state = moveCard(state, id, { zone: 'level' }, cardsById, rng);
  }
  assert.equal(state.gameOver, true);
  state = moveCard(state, fourIds[3], { zone: 'waitingRoom' }, cardsById, rng);
  assert.equal(state.gameOver, false);

  // payStock when deck is 0 immediately triggers interrupt refresh
  const emptyDeckState = {
    ...state,
    deck: [],
    waitingRoom: [],
    stock: state.deck.slice(0, 2),
    pendingRefreshPenalty: 0,
  };
  const afterPay = payStock(emptyDeckState, 1, cardsById, rng);
  assert.equal(afterPay.deck.length, 0); // 1 card refreshed then consumed by refresh penalty -> clock
  assert.equal(afterPay.clock.length, emptyDeckState.clock.length + 1);

  // Modern Book CX with +1000 in effectText grants +1000/+1 soul
  const modernBookCx = createDefaultCardData({
    id: 'cx-b-book-1k1',
    name: '现代书高潮',
    cardType: 'CX',
    color: 'blue',
    trigger: 'book',
    effectText: '【永】 所有你的角色卡，力量＋1000，魂＋1。',
  });
  assert.equal(isGlobalBuffClimax(modernBookCx), true);
});
