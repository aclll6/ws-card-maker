import { getStoredUiLanguage, translate, type TranslationKey } from '../i18n/core';
import type { CardColor, TriggerType, UILanguage, WSCardData, WSDeck } from '../types/card';

export type PlaytestPhase =
  | 'mulligan'
  | 'stand'
  | 'draw'
  | 'clock'
  | 'main'
  | 'climax'
  | 'attack'
  | 'encore'
  | 'end'
  | 'opponent';

export type CardOrientation = 'stand' | 'rest' | 'reverse';

export type AttackType = 'direct' | 'front' | 'side';

export type PlaytestZoneName =
  | 'deck'
  | 'hand'
  | 'clock'
  | 'level'
  | 'stock'
  | 'waitingRoom'
  | 'memory'
  | 'climax'
  | 'stage';

export interface PlaytestCardInstance {
  instanceId: string;
  cardId: string;
}

export interface StageSlot {
  instanceId: string;
  orientation: CardOrientation;
  markers: string[];
  powerMod: number;
  soulMod: number;
  turnPowerMod: number;
  turnSoulMod: number;
  attackedThisTurn: boolean;
}

export interface PlaytestLogEntry {
  id: number;
  turn: number;
  phase: PlaytestPhase;
  text: string;
  tone: 'info' | 'accent' | 'warn' | 'danger' | 'success';
}

export interface PendingDamageState {
  targetAmount: number;
  flipped: string[];
  cancelled: boolean;
  label: string;
}

export interface PendingTriggerState {
  attackerSlot: number;
  attackType: AttackType;
  sideOppLevel: number;
  cardInstanceId: string;
  triggers: TriggerType[];
  baseSoul: number;
  triggerSoulBonus: number;
  effectHandled: boolean;
}

export type TopDeckDestination =
  | 'hand'
  | 'waitingRoom'
  | 'stock'
  | 'deckTop'
  | 'deckBottom'
  | 'memory'
  | 'clock';

export interface TopDeckPeekState {
  cardInstanceIds: string[];
}

export interface BrainstormResultState {
  cardInstanceIds: string[];
  cxCount: number;
}

export interface PlaytestState {
  deckId: string;
  deckName: string;
  instances: Record<string, PlaytestCardInstance>;
  deck: string[]; // index 0 = top, last = bottom
  hand: string[];
  clock: string[]; // index 0 = bottom (oldest), last = top (newest)
  level: string[];
  stock: string[]; // index 0 = bottom (oldest), last = top (newest)
  waitingRoom: string[]; // last = top (most recent)
  memory: string[];
  climax: string | null;
  stage: (StageSlot | null)[]; // 0,1,2 = front row; 3,4 = back row

  turnNumber: number;
  goingFirst: boolean;
  phase: PlaytestPhase;
  clockedThisTurn: boolean;
  playedClimaxThisTurn: boolean;
  attacksThisTurn: number;
  turnSoulTotal: number;
  gameOver: boolean;

  pendingRefreshPenalty: number;
  pendingLevelUp: boolean;
  pendingDamage: PendingDamageState | null;
  pendingTrigger: PendingTriggerState | null;
  topDeckPeek: TopDeckPeekState | null;
  lastBrainstorm: BrainstormResultState | null;

  log: PlaytestLogEntry[];
  nextLogId: number;
}

export interface PlaytestSession {
  present: PlaytestState;
  past: PlaytestState[];
  future: PlaytestState[];
}

export interface PlayRequirementCheck {
  ok: boolean;
  reasons: string[];
  requiredLevel: number;
  requiredCost: number;
  requiresColor: boolean;
  hasColor: boolean;
  hasStock: boolean;
}

export const PHASE_ORDER: PlaytestPhase[] = [
  'mulligan',
  'stand',
  'draw',
  'clock',
  'main',
  'climax',
  'attack',
  'encore',
  'end',
  'opponent',
];

function activeLang(override?: UILanguage): UILanguage {
  return override ?? getStoredUiLanguage();
}

function pt(
  key: TranslationKey,
  vars?: Record<string, string | number>,
  lang?: UILanguage,
): string {
  return translate(activeLang(lang), key, vars);
}

export function getPhaseLabel(phase: PlaytestPhase, lang?: UILanguage): string {
  return pt(`ws.phase.${phase}` as TranslationKey, undefined, lang);
}

export function getStageSlotLabel(slotIndex: number, lang?: UILanguage): string {
  if (slotIndex >= 0 && slotIndex <= 4) {
    return pt(`ws.stageSlot.${slotIndex}` as TranslationKey, undefined, lang);
  }
  return '';
}

export function getColorLabel(color: CardColor, lang?: UILanguage): string {
  return pt(`ws.color.${color}` as TranslationKey, undefined, lang);
}

function listSep(lang?: UILanguage): string {
  return activeLang(lang) === 'en' ? ', ' : '、';
}

export const MAX_UNDO_HISTORY = 100;
const MAX_LOG_ENTRIES = 120;

export type RngFn = () => number;

export function shuffleArray<T>(items: readonly T[], rng: RngFn = Math.random): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function cardLabel(state: PlaytestState, instanceId: string, cardsById: Map<string, WSCardData>): string {
  const inst = state.instances[instanceId];
  if (!inst) return pt('playtest.unknownCard');
  const card = cardsById.get(inst.cardId);
  return card?.name.trim() || card?.cardNumber || pt('common.unnamedCard');
}

export function getCardForInstance(
  state: PlaytestState,
  instanceId: string,
  cardsById: Map<string, WSCardData>,
): WSCardData | undefined {
  const inst = state.instances[instanceId];
  return inst ? cardsById.get(inst.cardId) : undefined;
}

function appendLog(
  state: PlaytestState,
  text: string,
  tone: PlaytestLogEntry['tone'] = 'info',
): PlaytestState {
  const entry: PlaytestLogEntry = {
    id: state.nextLogId,
    turn: state.turnNumber,
    phase: state.phase,
    text,
    tone,
  };
  const nextLog = [entry, ...state.log].slice(0, MAX_LOG_ENTRIES);
  return {
    ...state,
    log: nextLog,
    nextLogId: state.nextLogId + 1,
  };
}

/**
 * Compute all colors currently present in the player's Level zone and Clock zone.
 */
export function getAvailableColors(
  state: PlaytestState,
  cardsById: Map<string, WSCardData>,
): Set<CardColor> {
  const colors = new Set<CardColor>();
  for (const id of state.level) {
    const c = getCardForInstance(state, id, cardsById);
    if (c) colors.add(c.color);
  }
  for (const id of state.clock) {
    const c = getCardForInstance(state, id, cardsById);
    if (c) colors.add(c.color);
  }
  return colors;
}

/**
 * Standard WS play requirement check (soft validation).
 * - Level 0 CH/EV: no color requirement, level <= currentLevel (always true), stock >= cost
 * - Level 1+ CH/EV: level <= currentLevel, color in Clock/Level, stock >= cost
 * - CX: color in Clock/Level (no level/cost requirement)
 */
export function checkPlayRequirement(
  state: PlaytestState,
  instanceId: string,
  cardsById: Map<string, WSCardData>,
  lang?: UILanguage,
): PlayRequirementCheck {
  const card = getCardForInstance(state, instanceId, cardsById);
  if (!card) {
    return {
      ok: false,
      reasons: [pt('playtest.req.missingCard', undefined, lang)],
      requiredLevel: 0,
      requiredCost: 0,
      requiresColor: false,
      hasColor: true,
      hasStock: true,
    };
  }

  const currentLevel = state.level.length;
  const availableColors = getAvailableColors(state, cardsById);
  const reasons: string[] = [];

  if (card.cardType === 'CX') {
    const hasColor = availableColors.has(card.color);
    if (!hasColor) {
      reasons.push(
        pt('playtest.req.missingColor', { color: getColorLabel(card.color, lang) }, lang),
      );
    }
    return {
      ok: reasons.length === 0,
      reasons,
      requiredLevel: 0,
      requiredCost: 0,
      requiresColor: true,
      hasColor,
      hasStock: true,
    };
  }

  const requiredLevel = card.level;
  const requiredCost = Math.max(0, card.cost);
  const requiresColor = card.level >= 1;
  const hasColor = !requiresColor || availableColors.has(card.color);
  const hasStock = state.stock.length >= requiredCost;

  if (requiredLevel > currentLevel) {
    reasons.push(
      pt('playtest.req.needLevel', { need: requiredLevel, current: currentLevel }, lang),
    );
  }
  if (!hasColor) {
    reasons.push(
      pt('playtest.req.missingColor', { color: getColorLabel(card.color, lang) }, lang),
    );
  }
  if (!hasStock) {
    reasons.push(
      pt('playtest.req.needStock', { need: requiredCost, current: state.stock.length }, lang),
    );
  }

  return {
    ok: reasons.length === 0,
    reasons,
    requiredLevel,
    requiredCost,
    requiresColor,
    hasColor,
    hasStock,
  };
}

const NON_GLOBAL_BUFF_CX_TRIGGERS = new Set<TriggerType>([
  'none',
  'soul',
  '2soul',
  'standby',
]);

/**
 * Returns true if placing this Climax card in the Climax Zone grants all characters
 * +1000 Power and +1 Soul (standard 1k1 triggers, plus Draw/Book CXs whose text grants +1000).
 */
export function isGlobalBuffClimax(card: WSCardData | undefined): boolean {
  if (!card || card.cardType !== 'CX') return false;
  if (card.trigger === 'book') {
    return /[+＋]\s*1000/.test(card.effectText);
  }
  return !NON_GLOBAL_BUFF_CX_TRIGGERS.has(card.trigger);
}

export function getClimaxGlobalBuff(
  state: PlaytestState | undefined,
  cardsById: Map<string, WSCardData> | undefined,
): { power: number; soul: number } {
  if (!state?.climax || !cardsById) return { power: 0, soul: 0 };
  const cxCard = getCardForInstance(state, state.climax, cardsById);
  if (isGlobalBuffClimax(cxCard)) {
    return { power: 1000, soul: 1 };
  }
  return { power: 0, soul: 0 };
}

export function getEffectivePower(
  slot: StageSlot,
  card: WSCardData | undefined,
  state?: PlaytestState,
  cardsById?: Map<string, WSCardData>,
): number {
  const base = card?.power ?? 0;
  const cxBuff = getClimaxGlobalBuff(state, cardsById).power;
  return Math.max(0, base + slot.powerMod + slot.turnPowerMod + cxBuff);
}

export function getEffectiveSoul(
  slot: StageSlot,
  card: WSCardData | undefined,
  state?: PlaytestState,
  cardsById?: Map<string, WSCardData>,
): number {
  const base = card?.soul ?? 0;
  const cxBuff = getClimaxGlobalBuff(state, cardsById).soul;
  return Math.max(0, base + slot.soulMod + slot.turnSoulMod + cxBuff);
}

/**
 * Ensure deck has at least 1 card if waitingRoom is non-empty (WS Interrupt Refresh Rule).
 * Does NOT immediately apply the refresh point damage; queues `pendingRefreshPenalty += 1`.
 */
function ensureDeckNonEmpty(
  state: PlaytestState,
  rng: RngFn = Math.random,
): { state: PlaytestState; refreshed: boolean } {
  if (state.deck.length > 0 || state.waitingRoom.length === 0) {
    return { state, refreshed: false };
  }
  const newDeck = shuffleArray(state.waitingRoom, rng);
  let next: PlaytestState = {
    ...state,
    deck: newDeck,
    waitingRoom: [],
    pendingRefreshPenalty: state.pendingRefreshPenalty + 1,
  };
  next = appendLog(next, pt('playtest.log.refresh', { count: newDeck.length }), 'warn');
  return { state: next, refreshed: true };
}

/**
 * Draw 1 card from top of deck (handles interrupt refresh if deck hits 0 before OR after drawing).
 */
function popTopDeckCard(
  state: PlaytestState,
  rng: RngFn = Math.random,
): { state: PlaytestState; cardInstanceId: string | null } {
  const pre = ensureDeckNonEmpty(state, rng);
  let cur = pre.state;
  if (cur.deck.length === 0) {
    return { state: cur, cardInstanceId: null };
  }
  const [top, ...rest] = cur.deck;
  cur = { ...cur, deck: rest };
  // WS Rule: the instant deck becomes 0, immediately refresh waiting room into deck
  if (cur.deck.length === 0 && cur.waitingRoom.length > 0) {
    cur = ensureDeckNonEmpty(cur, rng).state;
  }
  return { state: cur, cardInstanceId: top };
}

/**
 * Check and resolve queued refresh penalties + level-up trigger when no mid-action resolution is active.
 */
function checkStateBasedActions(
  state: PlaytestState,
  cardsById: Map<string, WSCardData>,
  rng: RngFn = Math.random,
): PlaytestState {
  let cur = state;

  // Do not interrupt active damage/trigger/top-deck resolution
  if (cur.pendingDamage || cur.pendingTrigger || cur.topDeckPeek) {
    return cur;
  }

  // WS interrupt refresh rule: if deck is empty while waitingRoom has cards, refresh immediately
  if (cur.deck.length === 0 && cur.waitingRoom.length > 0) {
    cur = ensureDeckNonEmpty(cur, rng).state;
  }

  // Clear stale pendingLevelUp if sandbox moves reduced Clock below 7
  if (cur.clock.length < 7 && cur.pendingLevelUp) {
    cur = { ...cur, pendingLevelUp: false };
  }

  // Level-up check takes priority if clock already has 7+ cards
  if (cur.clock.length >= 7) {
    return { ...cur, pendingLevelUp: true };
  }

  // Apply pending refresh penalty (1 card blind from top of deck to clock)
  while (cur.pendingRefreshPenalty > 0 && !cur.pendingLevelUp) {
    const popped = popTopDeckCard(cur, rng);
    cur = popped.state;
    if (!popped.cardInstanceId) {
      cur = { ...cur, pendingRefreshPenalty: 0 };
      break;
    }
    cur = {
      ...cur,
      clock: [...cur.clock, popped.cardInstanceId],
      pendingRefreshPenalty: cur.pendingRefreshPenalty - 1,
    };
    cur = appendLog(
      cur,
      pt('playtest.log.refreshPenalty', { name: cardLabel(cur, popped.cardInstanceId, cardsById) }),
      'warn',
    );
    if (cur.clock.length >= 7) {
      cur = { ...cur, pendingLevelUp: true };
      break;
    }
  }

  return cur;
}

/**
 * Create a fresh shuffled playtest state from a WSDeck.
 */
export function createPlaytestState(
  deck: WSDeck,
  cardsById: Map<string, WSCardData>,
  options: { goingFirst?: boolean; rng?: RngFn } = {},
): PlaytestState {
  const rng = options.rng ?? Math.random;
  const goingFirst = options.goingFirst ?? true;

  const instances: Record<string, PlaytestCardInstance> = {};
  const allIds: string[] = [];
  let seq = 0;

  for (const entry of deck.entries) {
    if (entry.count <= 0 || !cardsById.has(entry.cardId)) continue;
    for (let i = 0; i < entry.count; i += 1) {
      const instanceId = `inst-${seq}`;
      seq += 1;
      instances[instanceId] = { instanceId, cardId: entry.cardId };
      allIds.push(instanceId);
    }
  }

  const shuffled = shuffleArray(allIds, rng);
  const openingCount = Math.min(5, shuffled.length);
  const hand = shuffled.slice(0, openingCount);
  const remainingDeck = shuffled.slice(openingCount);

  const initial: PlaytestState = {
    deckId: deck.id,
    deckName: deck.name,
    instances,
    deck: remainingDeck,
    hand,
    clock: [],
    level: [],
    stock: [],
    waitingRoom: [],
    memory: [],
    climax: null,
    stage: [null, null, null, null, null],

    turnNumber: 1,
    goingFirst,
    phase: 'mulligan',
    clockedThisTurn: false,
    playedClimaxThisTurn: false,
    attacksThisTurn: 0,
    turnSoulTotal: 0,
    gameOver: false,

    pendingRefreshPenalty: 0,
    pendingLevelUp: false,
    pendingDamage: null,
    pendingTrigger: null,
    topDeckPeek: null,
    lastBrainstorm: null,

    log: [],
    nextLogId: 1,
  };

  return appendLog(
    initial,
    pt('playtest.log.gameStart', {
      order: goingFirst ? pt('playtest.goingFirst') : pt('playtest.goingSecond'),
      total: allIds.length,
      opening: openingCount,
    }),
    'accent',
  );
}

export function createPlaytestSession(initialState: PlaytestState): PlaytestSession {
  return {
    present: initialState,
    past: [],
    future: [],
  };
}

export function commitPlaytestState(
  session: PlaytestSession,
  next: PlaytestState,
): PlaytestSession {
  if (next === session.present) return session;
  return {
    present: next,
    past: [...session.past.slice(-(MAX_UNDO_HISTORY - 1)), session.present],
    future: [],
  };
}

export function undoPlaytest(session: PlaytestSession): PlaytestSession {
  if (session.past.length === 0) return session;
  const previous = session.past[session.past.length - 1];
  return {
    present: previous,
    past: session.past.slice(0, -1),
    future: [session.present, ...session.future].slice(0, MAX_UNDO_HISTORY),
  };
}

export function redoPlaytest(session: PlaytestSession): PlaytestSession {
  if (session.future.length === 0) return session;
  const next = session.future[0];
  return {
    present: next,
    past: [...session.past, session.present].slice(-MAX_UNDO_HISTORY),
    future: session.future.slice(1),
  };
}

/**
 * Find the snapshot index in `[...session.past, session.present]` that first introduced `logEntryId`.
 * Returns `-1` if no past snapshot corresponds to that entry (or if it belongs only to `present`).
 */
export function findRewindSnapshotIndex(
  session: PlaytestSession,
  logEntryId: number,
): number {
  for (let i = 0; i < session.past.length; i += 1) {
    if (session.past[i].log.some((entry) => entry.id === logEntryId)) {
      return i;
    }
  }
  return -1;
}

/**
 * Rewind the session directly to the historical snapshot where `logEntryId` occurred,
 * pushing skipped states onto `future` so Redo still works.
 */
export function rewindToLogEntry(
  session: PlaytestSession,
  logEntryId: number,
): PlaytestSession {
  const idx = findRewindSnapshotIndex(session, logEntryId);
  if (idx < 0) return session;
  const timeline = [...session.past, session.present];
  return {
    present: timeline[idx],
    past: timeline.slice(0, idx),
    future: [...timeline.slice(idx + 1), ...session.future].slice(0, MAX_UNDO_HISTORY),
  };
}

/**
 * Toggle goingFirst during mulligan.
 */
export function setGoingFirst(state: PlaytestState, goingFirst: boolean): PlaytestState {
  if (state.goingFirst === goingFirst) return state;
  return appendLog(
    { ...state, goingFirst },
    goingFirst ? pt('playtest.log.toggleFirst') : pt('playtest.log.toggleSecond'),
    'info',
  );
}

/**
 * Mulligan: discard selected hand cards to waiting room, draw the same number, then start Turn 1 Draw phase.
 */
export function submitMulligan(
  state: PlaytestState,
  discardIds: readonly string[],
  cardsById: Map<string, WSCardData>,
  rng: RngFn = Math.random,
): PlaytestState {
  if (state.phase !== 'mulligan') return state;
  const discardSet = new Set(discardIds);
  const kept: string[] = [];
  const discarded: string[] = [];

  for (const id of state.hand) {
    if (discardSet.has(id)) discarded.push(id);
    else kept.push(id);
  }

  let cur: PlaytestState = {
    ...state,
    hand: kept,
    waitingRoom: [...state.waitingRoom, ...discarded],
  };

  for (let i = 0; i < discarded.length; i += 1) {
    const popped = popTopDeckCard(cur, rng);
    cur = popped.state;
    if (popped.cardInstanceId) {
      cur = { ...cur, hand: [...cur.hand, popped.cardInstanceId] };
    }
  }

  cur = appendLog(
    cur,
    discarded.length > 0
      ? pt('playtest.log.mulliganSwap', { count: discarded.length })
      : pt('playtest.log.mulliganKeep'),
    'accent',
  );

  // Move to Turn 1 Stand -> auto-stand -> Draw phase and draw 1 automatically?
  // Better UX: advance to 'draw' and draw 1 immediately so player lands cleanly in Clock phase,
  // OR land in 'draw' ready to click. Landing in 'draw' with auto-draw -> 'clock' feels super snappy,
  // let's advance to 'draw' so user sees T1 Draw clearly and can press Next or Draw!
  cur = {
    ...cur,
    phase: 'draw',
    turnNumber: 1,
    clockedThisTurn: false,
    playedClimaxThisTurn: false,
    attacksThisTurn: 0,
    turnSoulTotal: 0,
    // Small draft decks (<10 cards) should not suffer a Turn-1 refresh penalty during pre-game mulligan
    pendingRefreshPenalty: 0,
  };

  return checkStateBasedActions(cur, cardsById, rng);
}

/**
 * Draw N cards from deck to hand.
 */
export function drawCards(
  state: PlaytestState,
  count: number,
  cardsById: Map<string, WSCardData>,
  rng: RngFn = Math.random,
): PlaytestState {
  if (count <= 0) return state;
  let cur = state;
  const drawn: string[] = [];
  for (let i = 0; i < count; i += 1) {
    const popped = popTopDeckCard(cur, rng);
    cur = popped.state;
    if (!popped.cardInstanceId) break;
    drawn.push(popped.cardInstanceId);
  }
  if (drawn.length === 0) return cur;
  cur = { ...cur, hand: [...cur.hand, ...drawn] };
  const names = drawn.map((id) => cardLabel(cur, id, cardsById)).join(listSep());
  cur = appendLog(cur, pt('playtest.log.draw', { count: drawn.length, names }), 'info');
  return checkStateBasedActions(cur, cardsById, rng);
}

/**
 * Clock 1 card from hand -> draw 2 cards.
 */
export function clockCardFromHand(
  state: PlaytestState,
  instanceId: string,
  cardsById: Map<string, WSCardData>,
  rng: RngFn = Math.random,
): PlaytestState {
  if (!state.hand.includes(instanceId)) return state;
  let cur: PlaytestState = {
    ...state,
    hand: state.hand.filter((id) => id !== instanceId),
    clock: [...state.clock, instanceId],
    clockedThisTurn: true,
  };
  cur = appendLog(
    cur,
    pt('playtest.log.clock', { name: cardLabel(cur, instanceId, cardsById) }),
    'accent',
  );

  // WS rule: if clock reaches 7, level-up check happens BEFORE drawing 2,
  // or player resolves level-up then draws 2. Wait: actually in WS rule 7.4.1.2,
  // putting card into clock and drawing 2 are part of the same Clock Phase turn action;
  // Rule Actions (Level Up) trigger immediately after the Clock action completes (so after draw 2)!
  // Let's draw 2 first, then run checkStateBasedActions (which triggers level-up if clock >= 7).
  for (let i = 0; i < 2; i += 1) {
    const popped = popTopDeckCard(cur, rng);
    cur = popped.state;
    if (popped.cardInstanceId) {
      cur = { ...cur, hand: [...cur.hand, popped.cardInstanceId] };
    }
  }

  if (cur.phase === 'clock') {
    cur = { ...cur, phase: 'main' };
  }

  return checkStateBasedActions(cur, cardsById, rng);
}

/**
 * Resolve Level Up by choosing 1 card from the bottom 7 cards of Clock to move to Level Zone.
 * The remaining 6 of those 7 go to Waiting Room; any 8th+ cards stay in Clock.
 */
export function resolveLevelUp(
  state: PlaytestState,
  chosenClockInstanceId: string,
  cardsById: Map<string, WSCardData>,
  rng: RngFn = Math.random,
): PlaytestState {
  if (state.clock.length < 7) return { ...state, pendingLevelUp: false };
  const bottomSeven = state.clock.slice(0, 7);
  if (!bottomSeven.includes(chosenClockInstanceId)) return state;

  const overflowClock = state.clock.slice(7);
  const toWaitingRoom = bottomSeven.filter((id) => id !== chosenClockInstanceId);
  const nextLevel = [...state.level, chosenClockInstanceId];
  const gameOver = nextLevel.length >= 4;

  let cur: PlaytestState = {
    ...state,
    level: nextLevel,
    clock: overflowClock,
    waitingRoom: [...state.waitingRoom, ...toWaitingRoom],
    pendingLevelUp: false,
    gameOver,
  };

  cur = appendLog(
    cur,
    pt('playtest.log.levelUp', {
      level: nextLevel.length,
      name: cardLabel(cur, chosenClockInstanceId, cardsById),
      gameOver: gameOver ? pt('playtest.log.levelUpGameOver') : '',
    }),
    gameOver ? 'danger' : 'warn',
  );

  return checkStateBasedActions(cur, cardsById, rng);
}

/**
 * Pay N stock from top of stock to waiting room.
 */
export function payStock(
  state: PlaytestState,
  cost: number,
  cardsById: Map<string, WSCardData>,
  rng: RngFn = Math.random,
): PlaytestState {
  if (cost <= 0) return state;
  const actual = Math.min(cost, state.stock.length);
  if (actual === 0) return state;
  // Top of stock is the end of the array (LIFO)
  const paid = state.stock.slice(state.stock.length - actual).reverse();
  const nextStock = state.stock.slice(0, state.stock.length - actual);
  let cur: PlaytestState = {
    ...state,
    stock: nextStock,
    waitingRoom: [...state.waitingRoom, ...paid],
  };
  cur = appendLog(
    cur,
    pt('playtest.log.payStock', {
      cost: actual,
      before: state.stock.length,
      after: nextStock.length,
      names: paid.map((id) => cardLabel(cur, id, cardsById)).join(listSep()),
    }),
    'info',
  );
  return checkStateBasedActions(cur, cardsById, rng);
}

/**
 * Play a Character from hand onto a stage slot (0..4).
 * If `force` is false, checks level/color/stock requirements.
 * If `payCost` is true (default true when not forcing, or when stock is sufficient), pays card.cost from stock.
 */
export function playCharacterFromHand(
  state: PlaytestState,
  instanceId: string,
  slotIndex: number,
  cardsById: Map<string, WSCardData>,
  options: { force?: boolean; payCost?: boolean; orientation?: CardOrientation } = {},
): PlaytestState {
  if (slotIndex < 0 || slotIndex > 4) return state;
  if (!state.hand.includes(instanceId)) return state;
  const card = getCardForInstance(state, instanceId, cardsById);
  if (!card) return state;

  const check = checkPlayRequirement(state, instanceId, cardsById);
  if (!check.ok && !options.force) return state;

  let cur = state;
  const shouldPay = options.payCost ?? check.hasStock;
  if (shouldPay && card.cost > 0 && cur.stock.length >= card.cost) {
    cur = payStock(cur, card.cost, cardsById);
  }

  const nextStage = [...cur.stage];
  const displaced = nextStage[slotIndex];
  const extraWr: string[] = [];
  if (displaced) {
    extraWr.push(...displaced.markers, displaced.instanceId);
  }

  nextStage[slotIndex] = {
    instanceId,
    orientation: options.orientation ?? 'stand',
    markers: [],
    powerMod: 0,
    soulMod: 0,
    turnPowerMod: 0,
    turnSoulMod: 0,
    attackedThisTurn: false,
  };

  cur = {
    ...cur,
    hand: cur.hand.filter((id) => id !== instanceId),
    stage: nextStage,
    waitingRoom: [...cur.waitingRoom, ...extraWr],
  };

  const forceTag = options.force && !check.ok ? pt('playtest.log.forceTag') : '';
  const displaceTag = displaced
    ? pt('playtest.log.displaceTag', { name: cardLabel(cur, displaced.instanceId, cardsById) })
    : '';
  return appendLog(
    cur,
    pt('playtest.log.playCh', {
      force: forceTag,
      name: cardLabel(cur, instanceId, cardsById),
      slot: getStageSlotLabel(slotIndex),
      displace: displaceTag,
    }),
    'accent',
  );
}

/**
 * Play an Event from hand to waiting room (paying stock if applicable).
 */
export function playEventFromHand(
  state: PlaytestState,
  instanceId: string,
  cardsById: Map<string, WSCardData>,
  options: { force?: boolean; payCost?: boolean; toMemory?: boolean } = {},
): PlaytestState {
  if (!state.hand.includes(instanceId)) return state;
  const card = getCardForInstance(state, instanceId, cardsById);
  if (!card) return state;

  const check = checkPlayRequirement(state, instanceId, cardsById);
  if (!check.ok && !options.force) return state;

  let cur = state;
  const shouldPay = options.payCost ?? check.hasStock;
  if (shouldPay && card.cost > 0 && cur.stock.length >= card.cost) {
    cur = payStock(cur, card.cost, cardsById);
  }

  cur = {
    ...cur,
    hand: cur.hand.filter((id) => id !== instanceId),
    waitingRoom: options.toMemory ? cur.waitingRoom : [...cur.waitingRoom, instanceId],
    memory: options.toMemory ? [...cur.memory, instanceId] : cur.memory,
  };

  const forceTag = options.force && !check.ok ? pt('playtest.log.forceTag') : '';
  return appendLog(
    cur,
    pt('playtest.log.playEv', {
      force: forceTag,
      name: cardLabel(cur, instanceId, cardsById),
      dest: options.toMemory ? pt('ws.zone.memory') : pt('ws.zone.waitingRoom'),
    }),
    'accent',
  );
}

/**
 * Play a Climax from hand into the Climax Zone.
 */
export function playClimaxFromHand(
  state: PlaytestState,
  instanceId: string,
  cardsById: Map<string, WSCardData>,
  options: { force?: boolean } = {},
): PlaytestState {
  if (!state.hand.includes(instanceId)) return state;
  const check = checkPlayRequirement(state, instanceId, cardsById);
  if (!check.ok && !options.force) return state;

  const prevCx = state.climax;
  const cur: PlaytestState = {
    ...state,
    hand: state.hand.filter((id) => id !== instanceId),
    climax: instanceId,
    waitingRoom: prevCx ? [...state.waitingRoom, prevCx] : state.waitingRoom,
    playedClimaxThisTurn: true,
    phase: state.phase === 'main' ? 'climax' : state.phase,
  };

  const forceTag = options.force && !check.ok ? pt('playtest.log.forceColorTag') : '';
  const cxCard = getCardForInstance(cur, instanceId, cardsById);
  const buffTag = isGlobalBuffClimax(cxCard) ? pt('playtest.log.cxGlobalBuffTag') : '';
  return appendLog(
    cur,
    pt('playtest.log.playCx', {
      force: forceTag,
      name: cardLabel(cur, instanceId, cardsById),
      buff: buffTag,
    }),
    'accent',
  );
}

/**
 * Move or swap two stage slots (0..4).
 */
export function swapStageSlots(
  state: PlaytestState,
  fromSlot: number,
  toSlot: number,
  cardsById: Map<string, WSCardData>,
): PlaytestState {
  if (fromSlot === toSlot || fromSlot < 0 || fromSlot > 4 || toSlot < 0 || toSlot > 4) {
    return state;
  }
  const a = state.stage[fromSlot];
  const b = state.stage[toSlot];
  if (!a && !b) return state;

  const nextStage = [...state.stage];
  nextStage[fromSlot] = b;
  nextStage[toSlot] = a;

  const cur: PlaytestState = { ...state, stage: nextStage };
  if (a && b) {
    return appendLog(
      cur,
      pt('playtest.log.swapStage', {
        a: cardLabel(cur, a.instanceId, cardsById),
        slotA: getStageSlotLabel(fromSlot),
        b: cardLabel(cur, b.instanceId, cardsById),
        slotB: getStageSlotLabel(toSlot),
      }),
      'info',
    );
  }
  const moved = a ?? b!;
  const dst = a ? toSlot : fromSlot;
  return appendLog(
    cur,
    pt('playtest.log.moveStage', {
      name: cardLabel(cur, moved.instanceId, cardsById),
      slot: getStageSlotLabel(dst),
    }),
    'info',
  );
}

/**
 * Extract all active trigger icons from a card (primary + optional secondary).
 */
export function getCardTriggers(card: WSCardData | undefined): TriggerType[] {
  if (!card) return [];
  const list: TriggerType[] = [];
  if (card.trigger && card.trigger !== 'none') list.push(card.trigger);
  if (card.cardType === 'CX' && card.secondaryTrigger && card.secondaryTrigger !== 'none') {
    list.push(card.secondaryTrigger);
  }
  return list;
}

export function computeTriggerSoulBonus(triggers: readonly TriggerType[]): number {
  let bonus = 0;
  for (const t of triggers) {
    if (t === 'soul') bonus += 1;
    else if (t === '2soul') bonus += 2;
  }
  return bonus;
}

/**
 * Declare an attack with a Front-Row character (slot 0, 1, or 2).
 * Rests the attacker, flips the top card of deck as Trigger check, and pauses in `pendingTrigger`
 * so the player can trigger icon effects or confirm sending it to Stock.
 */
export function declareAttack(
  state: PlaytestState,
  slotIndex: number,
  attackType: AttackType,
  cardsById: Map<string, WSCardData>,
  options: { sideOppLevel?: number; rng?: RngFn } = {},
): PlaytestState {
  if (slotIndex < 0 || slotIndex > 2) return state;
  const slot = state.stage[slotIndex];
  if (!slot || slot.orientation !== 'stand') return state;
  if (state.pendingTrigger || state.pendingDamage || state.topDeckPeek) return state;

  const rng = options.rng ?? Math.random;
  const sideOppLevel = Math.max(0, options.sideOppLevel ?? 0);
  const attackerCard = getCardForInstance(state, slot.instanceId, cardsById);

  const rawSoul = getEffectiveSoul(slot, attackerCard, state, cardsById);
  const baseSoul =
    attackType === 'direct'
      ? rawSoul + 1
      : attackType === 'side'
        ? Math.max(0, rawSoul - sideOppLevel)
        : rawSoul;

  const nextStage = [...state.stage];
  nextStage[slotIndex] = {
    ...slot,
    orientation: 'rest',
    attackedThisTurn: true,
  };

  let cur: PlaytestState = {
    ...state,
    phase: 'attack',
    stage: nextStage,
    attacksThisTurn: state.attacksThisTurn + 1,
  };

  const popped = popTopDeckCard(cur, rng);
  cur = popped.state;

  const attackLabel =
    attackType === 'direct'
      ? pt('playtest.log.attackDirect')
      : attackType === 'front'
        ? pt('playtest.log.attackFront')
        : pt('playtest.log.attackSide', { level: sideOppLevel });

  if (!popped.cardInstanceId) {
    cur = {
      ...cur,
      turnSoulTotal: cur.turnSoulTotal + baseSoul,
    };
    return appendLog(
      cur,
      pt('playtest.log.attackEmptyDeck', {
        name: cardLabel(cur, slot.instanceId, cardsById),
        attack: attackLabel,
        soul: baseSoul,
      }),
      'accent',
    );
  }

  const triggerCard = getCardForInstance(cur, popped.cardInstanceId, cardsById);
  const triggers = getCardTriggers(triggerCard);
  const triggerSoulBonus = computeTriggerSoulBonus(triggers);

  cur = {
    ...cur,
    pendingTrigger: {
      attackerSlot: slotIndex,
      attackType,
      sideOppLevel,
      cardInstanceId: popped.cardInstanceId,
      triggers,
      baseSoul,
      triggerSoulBonus,
      effectHandled: false,
    },
  };

  return appendLog(
    cur,
    pt('playtest.log.attackTrigger', {
      name: cardLabel(cur, slot.instanceId, cardsById),
      attack: attackLabel,
      triggerCard: cardLabel(cur, popped.cardInstanceId, cardsById),
    }),
    'accent',
  );
}

/**
 * Mark trigger icon effect handled (e.g., after picking a card from Waiting Room),
 * optionally moving the trigger card to hand (for Treasure / Goldbar) or to stock (default).
 */
export function resolvePendingTrigger(
  state: PlaytestState,
  destination: 'stock' | 'hand' | 'waitingRoom',
  cardsById: Map<string, WSCardData>,
  options: { blindStockExtra?: boolean; drawExtra?: number; rng?: RngFn } = {},
): PlaytestState {
  const ptState = state.pendingTrigger;
  if (!ptState) return state;
  const rng = options.rng ?? Math.random;

  const finalSoul = Math.max(0, ptState.baseSoul + ptState.triggerSoulBonus);
  let cur: PlaytestState = {
    ...state,
    pendingTrigger: null,
    turnSoulTotal: state.turnSoulTotal + finalSoul,
    stock: destination === 'stock' ? [...state.stock, ptState.cardInstanceId] : state.stock,
    hand: destination === 'hand' ? [...state.hand, ptState.cardInstanceId] : state.hand,
    waitingRoom:
      destination === 'waitingRoom'
        ? [...state.waitingRoom, ptState.cardInstanceId]
        : state.waitingRoom,
  };

  const destLabel =
    destination === 'hand'
      ? pt('playtest.log.destHand')
      : destination === 'waitingRoom'
        ? pt('playtest.log.destWr')
        : pt('playtest.log.destStock');
  cur = appendLog(
    cur,
    pt('playtest.log.triggerResolved', {
      name: cardLabel(cur, ptState.cardInstanceId, cardsById),
      dest: destLabel,
      soul: finalSoul,
      total: cur.turnSoulTotal,
    }),
    'success',
  );

  if (options.blindStockExtra) {
    const popped = popTopDeckCard(cur, rng);
    cur = popped.state;
    if (popped.cardInstanceId) {
      cur = { ...cur, stock: [...cur.stock, popped.cardInstanceId] };
      cur = appendLog(
        cur,
        pt('playtest.log.triggerBlindStock', { count: cur.stock.length }),
        'info',
      );
    }
  }

  if (options.drawExtra && options.drawExtra > 0) {
    cur = drawCards(cur, options.drawExtra, cardsById, rng);
  }

  return checkStateBasedActions(cur, cardsById, rng);
}

/**
 * Simulate taking X damage (reveals cards one by one from deck top until X cards or a CX cancels).
 * Handles mid-damage deck empty Refresh (queues refresh penalty until after damage resolves).
 */
export function startTakeDamage(
  state: PlaytestState,
  amount: number,
  cardsById: Map<string, WSCardData>,
  options: { label?: string; rng?: RngFn } = {},
): PlaytestState {
  if (amount <= 0) return state;
  if (state.pendingDamage || state.pendingTrigger || state.topDeckPeek) return state;
  const rng = options.rng ?? Math.random;

  let cur = state;
  const flipped: string[] = [];
  let cancelled = false;

  for (let i = 0; i < amount; i += 1) {
    const popped = popTopDeckCard(cur, rng);
    cur = popped.state;
    if (!popped.cardInstanceId) break;
    flipped.push(popped.cardInstanceId);
    const card = getCardForInstance(cur, popped.cardInstanceId, cardsById);
    if (card?.cardType === 'CX') {
      cancelled = true;
      break;
    }
  }

  if (flipped.length === 0) return cur;

  const damageLabel = options.label ?? pt('playtest.log.takeDamageLabel', { amount });
  cur = {
    ...cur,
    pendingDamage: {
      targetAmount: amount,
      flipped,
      cancelled,
      label: damageLabel,
    },
  };

  return appendLog(
    cur,
    cancelled
      ? pt('playtest.log.damageCancelled', { label: damageLabel, flipped: flipped.length })
      : pt('playtest.log.damageHit', { label: damageLabel, flipped: flipped.length }),
    cancelled ? 'success' : 'danger',
  );
}

/**
 * Commit the pending damage check (cancelled -> waiting room; uncancelled -> clock),
 * then apply queued Refresh penalties and Level Up checks in official WS order.
 */
export function resolvePendingDamage(
  state: PlaytestState,
  cardsById: Map<string, WSCardData>,
  rng: RngFn = Math.random,
): PlaytestState {
  const pd = state.pendingDamage;
  if (!pd) return state;

  let cur: PlaytestState = {
    ...state,
    pendingDamage: null,
    waitingRoom: pd.cancelled ? [...state.waitingRoom, ...pd.flipped] : state.waitingRoom,
    clock: pd.cancelled ? state.clock : [...state.clock, ...pd.flipped],
  };

  return checkStateBasedActions(cur, cardsById, rng);
}

/**
 * Blind stock N cards from top of deck.
 */
export function blindStock(
  state: PlaytestState,
  count: number,
  cardsById: Map<string, WSCardData>,
  rng: RngFn = Math.random,
): PlaytestState {
  if (count <= 0) return state;
  let cur = state;
  let added = 0;
  for (let i = 0; i < count; i += 1) {
    const popped = popTopDeckCard(cur, rng);
    cur = popped.state;
    if (!popped.cardInstanceId) break;
    cur = { ...cur, stock: [...cur.stock, popped.cardInstanceId] };
    added += 1;
  }
  if (added === 0) return cur;
  cur = appendLog(
    cur,
    pt('playtest.log.blindStock', { count: added, total: cur.stock.length }),
    'info',
  );
  return checkStateBasedActions(cur, cardsById, rng);
}

/**
 * Burn self: put top card of deck directly into Clock (烫血).
 */
export function burnSelfClock(
  state: PlaytestState,
  cardsById: Map<string, WSCardData>,
  rng: RngFn = Math.random,
): PlaytestState {
  if (state.pendingDamage || state.pendingTrigger || state.topDeckPeek || state.pendingLevelUp) {
    return state;
  }
  const popped = popTopDeckCard(state, rng);
  let cur = popped.state;
  if (!popped.cardInstanceId) return cur;

  cur = {
    ...cur,
    clock: [...cur.clock, popped.cardInstanceId],
  };
  cur = appendLog(
    cur,
    pt('playtest.log.burnSelf', {
      name: cardLabel(cur, popped.cardInstanceId, cardsById),
      clock: cur.clock.length,
    }),
    'warn',
  );
  return checkStateBasedActions(cur, cardsById, rng);
}

/**
 * Mill N cards from top of deck directly to waiting room (Brainstorm 4/5 or Mill 1).
 */
export function millDeck(
  state: PlaytestState,
  count: number,
  cardsById: Map<string, WSCardData>,
  optionsOrRng: RngFn | { recordBrainstorm?: boolean; rng?: RngFn } = {},
): PlaytestState {
  if (count <= 0) return state;
  const rng = typeof optionsOrRng === 'function' ? optionsOrRng : (optionsOrRng.rng ?? Math.random);
  const recordBrainstorm =
    typeof optionsOrRng === 'function' ? true : (optionsOrRng.recordBrainstorm ?? true);
  let cur = state;
  const milled: string[] = [];
  for (let i = 0; i < count; i += 1) {
    const popped = popTopDeckCard(cur, rng);
    cur = popped.state;
    if (!popped.cardInstanceId) break;
    milled.push(popped.cardInstanceId);
  }
  if (milled.length === 0) return cur;
  const cxCount = milled.filter(
    (id) => getCardForInstance(cur, id, cardsById)?.cardType === 'CX',
  ).length;
  cur = {
    ...cur,
    waitingRoom: [...cur.waitingRoom, ...milled],
    lastBrainstorm: recordBrainstorm
      ? { cardInstanceIds: milled, cxCount }
      : cur.lastBrainstorm,
  };
  const milledNames = milled.map((id) => cardLabel(cur, id, cardsById)).join(listSep());
  cur = appendLog(
    cur,
    recordBrainstorm
      ? pt('playtest.log.brainstorm', { count: milled.length, hits: cxCount, names: milledNames })
      : pt('playtest.log.mill', { count: milled.length, names: milledNames }),
    recordBrainstorm && cxCount > 0 ? 'accent' : 'info',
  );
  return checkStateBasedActions(cur, cardsById, rng);
}

export function clearLastBrainstorm(state: PlaytestState): PlaytestState {
  if (!state.lastBrainstorm) return state;
  return { ...state, lastBrainstorm: null };
}

/**
 * Reveal 1 card from top of deck into the top-deck peek strip (can be called repeatedly).
 */
export function peekTopOne(
  state: PlaytestState,
  cardsById: Map<string, WSCardData>,
  rng: RngFn = Math.random,
): PlaytestState {
  if (state.pendingDamage || state.pendingTrigger || state.pendingLevelUp) {
    return state;
  }
  const popped = popTopDeckCard(state, rng);
  let cur = popped.state;
  if (!popped.cardInstanceId) return cur;
  const existing = cur.topDeckPeek?.cardInstanceIds ?? [];
  cur = {
    ...cur,
    topDeckPeek: { cardInstanceIds: [...existing, popped.cardInstanceId] },
  };
  return appendLog(
    cur,
    pt('playtest.log.peekOne', { name: cardLabel(cur, popped.cardInstanceId, cardsById) }),
    'info',
  );
}

/**
 * Start "Look at Top N Cards of Deck" drawer (Brainstorm, Scry, Salvage-top, 4-look, etc.).
 */
export function openTopDeckPeek(
  state: PlaytestState,
  count: number,
  rng: RngFn = Math.random,
): PlaytestState {
  if (count <= 0 || state.topDeckPeek || state.pendingDamage || state.pendingTrigger) {
    return state;
  }
  let cur = state;
  const peeked: string[] = [];
  for (let i = 0; i < count; i += 1) {
    const popped = popTopDeckCard(cur, rng);
    cur = popped.state;
    if (!popped.cardInstanceId) break;
    peeked.push(popped.cardInstanceId);
  }
  if (peeked.length === 0) return cur;
  cur = {
    ...cur,
    topDeckPeek: { cardInstanceIds: peeked },
  };
  return appendLog(cur, pt('playtest.log.peekMany', { count: peeked.length }), 'info');
}

/**
 * Commit all assignments from the Top Deck Peek drawer atomically.
 * `deckTopOrder` is ordered top-first (index 0 becomes top of deck).
 */
export function commitTopDeckPeek(
  state: PlaytestState,
  assignments: Record<string, TopDeckDestination>,
  deckTopOrder: readonly string[],
  cardsById: Map<string, WSCardData>,
  rng: RngFn = Math.random,
): PlaytestState {
  const peek = state.topDeckPeek;
  if (!peek) return state;

  const toHand: string[] = [];
  const toWr: string[] = [];
  const toStock: string[] = [];
  const toMemory: string[] = [];
  const toClock: string[] = [];
  const toBottom: string[] = [];
  const toTopSet = new Set<string>();

  for (const id of peek.cardInstanceIds) {
    const dest = assignments[id] ?? 'deckTop';
    switch (dest) {
      case 'hand':
        toHand.push(id);
        break;
      case 'waitingRoom':
        toWr.push(id);
        break;
      case 'stock':
        toStock.push(id);
        break;
      case 'memory':
        toMemory.push(id);
        break;
      case 'clock':
        toClock.push(id);
        break;
      case 'deckBottom':
        toBottom.push(id);
        break;
      case 'deckTop':
      default:
        toTopSet.add(id);
        break;
    }
  }

  const orderedTop: string[] = [];
  for (const id of deckTopOrder) {
    if (toTopSet.has(id)) {
      orderedTop.push(id);
      toTopSet.delete(id);
    }
  }
  for (const id of toTopSet) orderedTop.push(id);

  let cur: PlaytestState = {
    ...state,
    topDeckPeek: null,
    hand: [...state.hand, ...toHand],
    waitingRoom: [...state.waitingRoom, ...toWr],
    stock: [...state.stock, ...toStock],
    memory: [...state.memory, ...toMemory],
    clock: [...state.clock, ...toClock],
    deck: [...orderedTop, ...state.deck, ...toBottom],
  };

  const parts: string[] = [];
  if (toHand.length) parts.push(pt('playtest.log.peekSummaryHand', { count: toHand.length }));
  if (toWr.length) parts.push(pt('playtest.log.peekSummaryWr', { count: toWr.length }));
  if (toStock.length) parts.push(pt('playtest.log.peekSummaryStock', { count: toStock.length }));
  if (toMemory.length) parts.push(pt('playtest.log.peekSummaryMem', { count: toMemory.length }));
  if (toClock.length) parts.push(pt('playtest.log.peekSummaryClock', { count: toClock.length }));
  if (orderedTop.length) parts.push(pt('playtest.log.peekSummaryTop', { count: orderedTop.length }));
  if (toBottom.length) parts.push(pt('playtest.log.peekSummaryBottom', { count: toBottom.length }));

  cur = appendLog(
    cur,
    pt('playtest.log.peekCommit', {
      summary: parts.join(listSep()) || pt('playtest.log.peekNoChange'),
    }),
    'accent',
  );
  return checkStateBasedActions(cur, cardsById, rng);
}

/**
 * Shuffle the current deck.
 */
export function shuffleDeck(state: PlaytestState, rng: RngFn = Math.random): PlaytestState {
  if (state.deck.length <= 1) return state;
  return appendLog(
    { ...state, deck: shuffleArray(state.deck, rng) },
    pt('playtest.log.shuffle', { count: state.deck.length }),
    'info',
  );
}

/**
 * Advance to the next turn phase with automatic WS phase-entry rules.
 */
export function advancePhase(
  state: PlaytestState,
  cardsById: Map<string, WSCardData>,
  rng: RngFn = Math.random,
): PlaytestState {
  if (state.pendingLevelUp || state.pendingDamage || state.pendingTrigger || state.topDeckPeek) {
    return state;
  }

  switch (state.phase) {
    case 'mulligan':
      return submitMulligan(state, [], cardsById, rng);

    case 'stand': {
      // Stand all rested characters (reversed stay reversed until player sends to WR/encores or stands manually)
      const nextStage = state.stage.map((slot) =>
        slot
          ? {
              ...slot,
              orientation: slot.orientation === 'rest' ? ('stand' as const) : slot.orientation,
              attackedThisTurn: false,
            }
          : null,
      );
      let cur: PlaytestState = {
        ...state,
        stage: nextStage,
        phase: 'draw',
      };
      cur = appendLog(cur, pt('playtest.log.standPhase', { turn: cur.turnNumber }), 'info');
      return cur;
    }

    case 'draw': {
      let cur = drawCards(state, 1, cardsById, rng);
      cur = { ...cur, phase: 'clock' };
      return cur;
    }

    case 'clock': {
      let cur: PlaytestState = { ...state, phase: 'main' };
      if (!state.clockedThisTurn) {
        cur = appendLog(cur, pt('playtest.log.skipClock'), 'info');
      }
      return cur;
    }

    case 'main':
      return appendLog({ ...state, phase: 'climax' }, pt('playtest.log.enterClimax'), 'info');

    case 'climax':
      return appendLog({ ...state, phase: 'attack' }, pt('playtest.log.enterAttack'), 'info');

    case 'attack':
      return appendLog({ ...state, phase: 'encore' }, pt('playtest.log.enterEncore'), 'info');

    case 'encore': {
      // Move reversed characters to waiting room? Keep manual choice or provide button; advance to end
      let cur: PlaytestState = { ...state, phase: 'end' };
      // Clear climax zone to waiting room & clear turn-based modifiers
      const extraWr: string[] = [];
      if (cur.climax) extraWr.push(cur.climax);
      const clearedStage = cur.stage.map((slot) =>
        slot
          ? {
              ...slot,
              turnPowerMod: 0,
              turnSoulMod: 0,
            }
          : null,
      );
      cur = {
        ...cur,
        climax: null,
        waitingRoom: [...cur.waitingRoom, ...extraWr],
        stage: clearedStage,
      };
      const handWarn =
        cur.hand.length > 7
          ? pt('playtest.log.enterEndHandWarn', { count: cur.hand.length })
          : '';
      cur = appendLog(
        cur,
        pt('playtest.log.enterEnd', {
          cxNote: extraWr.length
            ? pt('playtest.log.enterEndCxNote')
            : pt('playtest.log.enterEndNoCx'),
          handWarn,
        }),
        cur.hand.length > 7 ? 'warn' : 'info',
      );
      return checkStateBasedActions(cur, cardsById, rng);
    }

    case 'end': {
      return appendLog(
        { ...state, phase: 'opponent' },
        pt('playtest.log.enterOpponent'),
        'accent',
      );
    }

    case 'opponent': {
      // Start next turn (Stand phase -> auto stand all rested, clear opponent-turn temp mods)
      const nextTurn = state.turnNumber + 1;
      const nextStage = state.stage.map((slot) =>
        slot
          ? {
              ...slot,
              orientation: slot.orientation === 'rest' ? ('stand' as const) : slot.orientation,
              turnPowerMod: 0,
              turnSoulMod: 0,
              attackedThisTurn: false,
            }
          : null,
      );
      let cur: PlaytestState = {
        ...state,
        turnNumber: nextTurn,
        phase: 'draw',
        stage: nextStage,
        clockedThisTurn: false,
        playedClimaxThisTurn: false,
        attacksThisTurn: 0,
        turnSoulTotal: 0,
      };
      cur = appendLog(cur, pt('playtest.log.nextTurn', { turn: nextTurn }), 'accent');
      return cur;
    }
  }
}

/**
 * Jump directly to a specific phase (sandbox freedom).
 */
export function setPhaseDirect(state: PlaytestState, phase: PlaytestPhase): PlaytestState {
  if (state.phase === phase || phase === 'mulligan') return state;
  return appendLog(
    { ...state, phase },
    pt('playtest.log.manualPhase', { phase: getPhaseLabel(phase) }),
    'info',
  );
}

/**
 * Remove a card instance from whichever zone currently holds it.
 */
function detachCardFromAnyZone(
  state: PlaytestState,
  instanceId: string,
): { state: PlaytestState; removedMarkers: string[]; found: boolean } {
  if (state.topDeckPeek?.cardInstanceIds.includes(instanceId)) {
    const remaining = state.topDeckPeek.cardInstanceIds.filter((id) => id !== instanceId);
    return {
      state: {
        ...state,
        topDeckPeek: remaining.length > 0 ? { cardInstanceIds: remaining } : null,
      },
      removedMarkers: [],
      found: true,
    };
  }
  if (state.deck.includes(instanceId)) {
    return {
      state: { ...state, deck: state.deck.filter((id) => id !== instanceId) },
      removedMarkers: [],
      found: true,
    };
  }
  if (state.hand.includes(instanceId)) {
    return {
      state: { ...state, hand: state.hand.filter((id) => id !== instanceId) },
      removedMarkers: [],
      found: true,
    };
  }
  if (state.clock.includes(instanceId)) {
    const nextClock = state.clock.filter((id) => id !== instanceId);
    return {
      state: {
        ...state,
        clock: nextClock,
        pendingLevelUp: nextClock.length >= 7 ? state.pendingLevelUp : false,
      },
      removedMarkers: [],
      found: true,
    };
  }
  if (state.level.includes(instanceId)) {
    const nextLevel = state.level.filter((id) => id !== instanceId);
    return {
      state: {
        ...state,
        level: nextLevel,
        gameOver: nextLevel.length >= 4,
      },
      removedMarkers: [],
      found: true,
    };
  }
  if (state.stock.includes(instanceId)) {
    return {
      state: { ...state, stock: state.stock.filter((id) => id !== instanceId) },
      removedMarkers: [],
      found: true,
    };
  }
  if (state.waitingRoom.includes(instanceId)) {
    return {
      state: { ...state, waitingRoom: state.waitingRoom.filter((id) => id !== instanceId) },
      removedMarkers: [],
      found: true,
    };
  }
  if (state.memory.includes(instanceId)) {
    return {
      state: { ...state, memory: state.memory.filter((id) => id !== instanceId) },
      removedMarkers: [],
      found: true,
    };
  }
  if (state.climax === instanceId) {
    return {
      state: { ...state, climax: null },
      removedMarkers: [],
      found: true,
    };
  }

  for (let i = 0; i < state.stage.length; i += 1) {
    const slot = state.stage[i];
    if (!slot) continue;
    if (slot.instanceId === instanceId) {
      const nextStage = [...state.stage];
      nextStage[i] = null;
      return {
        state: { ...state, stage: nextStage },
        removedMarkers: slot.markers,
        found: true,
      };
    }
    if (slot.markers.includes(instanceId)) {
      const nextStage = [...state.stage];
      nextStage[i] = { ...slot, markers: slot.markers.filter((id) => id !== instanceId) };
      return {
        state: { ...state, stage: nextStage },
        removedMarkers: [],
        found: true,
      };
    }
  }

  return { state, removedMarkers: [], found: false };
}

export type MoveDestination =
  | { zone: 'hand' | 'waitingRoom' | 'stock' | 'memory' | 'clock' | 'level' | 'climax' }
  | { zone: 'deckTop' | 'deckBottom' }
  | { zone: 'stage'; slotIndex: number; orientation?: CardOrientation }
  | { zone: 'marker'; slotIndex: number };

/**
 * Universal sandbox move: relocate any card instance from any zone to any destination.
 * If a stage character leaves the stage, its attached markers automatically go to Waiting Room.
 */
export function moveCard(
  state: PlaytestState,
  instanceId: string,
  destination: MoveDestination,
  cardsById: Map<string, WSCardData>,
  rng: RngFn = Math.random,
): PlaytestState {
  const detached = detachCardFromAnyZone(state, instanceId);
  if (!detached.found) return state;

  let cur = detached.state;
  if (detached.removedMarkers.length > 0) {
    cur = { ...cur, waitingRoom: [...cur.waitingRoom, ...detached.removedMarkers] };
  }

  let destLabel = '';
  switch (destination.zone) {
    case 'hand':
      cur = { ...cur, hand: [...cur.hand, instanceId] };
      destLabel = pt('ws.zone.hand');
      break;
    case 'waitingRoom':
      cur = { ...cur, waitingRoom: [...cur.waitingRoom, instanceId] };
      destLabel = pt('ws.zone.waitingRoom');
      break;
    case 'stock':
      cur = { ...cur, stock: [...cur.stock, instanceId] };
      destLabel = pt('ws.zone.stock');
      break;
    case 'memory':
      cur = { ...cur, memory: [...cur.memory, instanceId] };
      destLabel = pt('ws.zone.memory');
      break;
    case 'clock':
      cur = { ...cur, clock: [...cur.clock, instanceId] };
      destLabel = pt('ws.zone.clock');
      break;
    case 'level':
      cur = {
        ...cur,
        level: [...cur.level, instanceId],
        gameOver: cur.level.length + 1 >= 4,
      };
      destLabel = pt('ws.zone.level');
      break;
    case 'climax': {
      const prevCx = cur.climax;
      cur = {
        ...cur,
        climax: instanceId,
        waitingRoom: prevCx ? [...cur.waitingRoom, prevCx] : cur.waitingRoom,
      };
      destLabel = pt('ws.zone.climax');
      break;
    }
    case 'deckTop':
      cur = { ...cur, deck: [instanceId, ...cur.deck] };
      destLabel = pt('ws.zone.deckTop');
      break;
    case 'deckBottom':
      cur = { ...cur, deck: [...cur.deck, instanceId] };
      destLabel = pt('ws.zone.deckBottom');
      break;
    case 'stage': {
      const idx = destination.slotIndex;
      if (idx < 0 || idx > 4) return state;
      const nextStage = [...cur.stage];
      const displaced = nextStage[idx];
      const wrExtra = displaced ? [...displaced.markers, displaced.instanceId] : [];
      nextStage[idx] = {
        instanceId,
        orientation: destination.orientation ?? 'stand',
        markers: [],
        powerMod: 0,
        soulMod: 0,
        turnPowerMod: 0,
        turnSoulMod: 0,
        attackedThisTurn: false,
      };
      cur = {
        ...cur,
        stage: nextStage,
        waitingRoom: [...cur.waitingRoom, ...wrExtra],
      };
      destLabel = pt('playtest.log.destStageSlot', { slot: getStageSlotLabel(idx) });
      break;
    }
    case 'marker': {
      const idx = destination.slotIndex;
      const host = cur.stage[idx];
      if (!host) return state;
      const nextStage = [...cur.stage];
      nextStage[idx] = { ...host, markers: [...host.markers, instanceId] };
      cur = { ...cur, stage: nextStage };
      destLabel = pt('playtest.log.destMarkerSlot', { slot: getStageSlotLabel(idx) });
      break;
    }
  }

  // If moving out of deck caused deck to hit 0, trigger interrupt refresh
  if (cur.deck.length === 0 && cur.waitingRoom.length > 0) {
    cur = ensureDeckNonEmpty(cur, rng).state;
  }

  cur = appendLog(
    cur,
    pt('playtest.log.moveCard', {
      name: cardLabel(cur, instanceId, cardsById),
      dest: destLabel,
    }),
    'info',
  );
  return checkStateBasedActions(cur, cardsById, rng);
}

/**
 * Attach top card of deck as a Marker under a stage character.
 */
export function attachTopDeckMarker(
  state: PlaytestState,
  slotIndex: number,
  cardsById: Map<string, WSCardData>,
  rng: RngFn = Math.random,
): PlaytestState {
  const host = state.stage[slotIndex];
  if (!host) return state;
  const popped = popTopDeckCard(state, rng);
  let cur = popped.state;
  if (!popped.cardInstanceId) return cur;

  const nextStage = [...cur.stage];
  nextStage[slotIndex] = {
    ...host,
    markers: [...host.markers, popped.cardInstanceId],
  };
  cur = { ...cur, stage: nextStage };
  cur = appendLog(
    cur,
    pt('playtest.log.attachMarker', {
      host: cardLabel(cur, host.instanceId, cardsById),
      count: host.markers.length + 1,
    }),
    'info',
  );
  return checkStateBasedActions(cur, cardsById, rng);
}

/**
 * Update orientation or temporary/permanent power & soul modifiers on a stage slot.
 */
export function updateStageSlot(
  state: PlaytestState,
  slotIndex: number,
  patch: Partial<Pick<StageSlot, 'orientation' | 'powerMod' | 'soulMod' | 'turnPowerMod' | 'turnSoulMod'>>,
): PlaytestState {
  const slot = state.stage[slotIndex];
  if (!slot) return state;
  const nextStage = [...state.stage];
  nextStage[slotIndex] = { ...slot, ...patch };
  return { ...state, stage: nextStage };
}

/**
 * Cycle orientation Stand -> Rest -> Reverse -> Stand.
 */
export function cycleStageOrientation(state: PlaytestState, slotIndex: number): PlaytestState {
  const slot = state.stage[slotIndex];
  if (!slot) return state;
  const next: CardOrientation =
    slot.orientation === 'stand'
      ? 'rest'
      : slot.orientation === 'rest'
        ? 'reverse'
        : 'stand';
  return updateStageSlot(state, slotIndex, { orientation: next });
}

/**
 * Heal 1 card from top of clock (newest) to waiting room (common Lv.3 CiP heal).
 */
export function healClockTop(
  state: PlaytestState,
  cardsById: Map<string, WSCardData>,
  rng: RngFn = Math.random,
): PlaytestState {
  if (state.clock.length === 0) return state;
  const topClock = state.clock[state.clock.length - 1];
  const nextClock = state.clock.slice(0, -1);
  let cur: PlaytestState = {
    ...state,
    clock: nextClock,
    waitingRoom: [...state.waitingRoom, topClock],
    pendingLevelUp: nextClock.length >= 7 ? state.pendingLevelUp : false,
  };
  cur = appendLog(
    cur,
    pt('playtest.log.healClock', {
      name: cardLabel(cur, topClock, cardsById),
      clock: cur.clock.length,
    }),
    'success',
  );
  return checkStateBasedActions(cur, cardsById, rng);
}
