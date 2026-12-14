import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronDown,
  ChevronRight,
  Edit3,
  Eye,
  Flame,
  Layers,
  Redo2,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  Swords,
  Undo2,
  X,
} from 'lucide-react';
import {
  memo,
  useCallback,
  useEffect,
  useMemo,
  useState,
  type DragEvent,
} from 'react';
import { useI18n, type TranslationKey } from '../../i18n';
import type { CardColor, TriggerType, WSCardData, WSDeck } from '../../types/card';
import {
  hydrateThumbnailCacheFromServer,
  resumeThumbnailQueue,
} from '../../utils/cardThumbnailCache';
import { buildCardMap, validateDeck } from '../../utils/deckRules';
import {
  advancePhase,
  attachTopDeckMarker,
  blindStock,
  burnSelfClock,
  checkPlayRequirement,
  clearLastBrainstorm,
  clockCardFromHand,
  commitPlaytestState,
  createPlaytestSession,
  createPlaytestState,
  cycleStageOrientation,
  declareAttack,
  drawCards,
  findRewindSnapshotIndex,
  getAvailableColors,
  getCardForInstance,
  getClimaxGlobalBuff,
  getColorLabel,
  getEffectivePower,
  getEffectiveSoul,
  getPhaseLabel,
  getStageSlotLabel,
  millDeck,
  moveCard,
  payStock,
  peekTopOne,
  PHASE_ORDER,
  playCharacterFromHand,
  playClimaxFromHand,
  playEventFromHand,
  redoPlaytest,
  resolveLevelUp,
  resolvePendingDamage,
  resolvePendingTrigger,
  rewindToLogEntry,
  setGoingFirst,
  setPhaseDirect,
  shuffleDeck,
  startTakeDamage,
  submitMulligan,
  swapStageSlots,
  undoPlaytest,
  updateStageSlot,
  type AttackType,
  type MoveDestination,
  type PlaytestSession,
  type PlaytestState,
} from '../../utils/playtestEngine';
import { LANDSCAPE_WIDTH, PORTRAIT_WIDTH, WSCardCanvas } from '../canvas/WSCardCanvas';
import { PlaytestCardView } from './PlaytestCardView';
import {
  PlaytestZoneModal,
  type InspectableZone,
  type ZoneModalInitialFilter,
} from './PlaytestZoneModal';

export interface PlaytestWorkspaceProps {
  cards: WSCardData[];
  activeDeck: WSDeck;
  onExit: () => void;
  onEditCardInMaker: (cardId: string) => void;
}

const COLOR_HEX: Record<CardColor, string> = {
  yellow: '#eab308',
  green: '#22c55e',
  red: '#ef4444',
  blue: '#3b82f6',
};

const TRIGGER_DESC_KEYS: Record<TriggerType, TranslationKey> = {
  none: 'playtest.trigDesc.none',
  soul: 'playtest.trigDesc.soul',
  '2soul': 'playtest.trigDesc.2soul',
  door: 'playtest.trigDesc.door',
  gate: 'playtest.trigDesc.gate',
  book: 'playtest.trigDesc.book',
  bag: 'playtest.trigDesc.bag',
  wind: 'playtest.trigDesc.wind',
  shot: 'playtest.trigDesc.shot',
  treasure: 'playtest.trigDesc.treasure',
  standby: 'playtest.trigDesc.standby',
  choice: 'playtest.trigDesc.choice',
  chance: 'playtest.trigDesc.chance',
  discovery: 'playtest.trigDesc.discovery',
  focus: 'playtest.trigDesc.focus',
  recover: 'playtest.trigDesc.recover',
};

const ORIENTATION_LABEL_KEYS = {
  stand: 'ws.orientation.stand',
  rest: 'ws.orientation.rest',
  reverse: 'ws.orientation.reverse',
} as const satisfies Record<string, TranslationKey>;

interface PendingForceConfirm {
  kind: 'CH' | 'EV' | 'CX';
  instanceId: string;
  slotIndex?: number;
  toMemory?: boolean;
  reasons: string[];
  cardName: string;
}

type DragPayload =
  | { source: 'hand'; instanceId: string }
  | { source: 'stage'; slotIndex: number; instanceId: string }
  | { source: 'clock'; instanceId: string }
  | { source: 'peek'; instanceId: string };

const DRAG_MIME = 'application/x-ws-playtest-card';

export const PlaytestWorkspace = memo(function PlaytestWorkspace({
  cards,
  activeDeck,
  onExit,
  onEditCardInMaker,
}: PlaytestWorkspaceProps) {
  const { lang, t } = useI18n();
  const cardsById = useMemo(() => buildCardMap(cards), [cards]);
  const deckValidation = useMemo(
    () => validateDeck(activeDeck, cardsById),
    [activeDeck, cardsById],
  );

  const [session, setSession] = useState<PlaytestSession>(() =>
    createPlaytestSession(createPlaytestState(activeDeck, cardsById, { goingFirst: true })),
  );
  const state = session.present;

  // Selection & transient UI state
  const [inspectedCardId, setInspectedCardId] = useState<string>(
    () => activeDeck.entries[0]?.cardId ?? cards[0]?.id ?? '',
  );
  const [mulliganSelected, setMulliganSelected] = useState<Set<string>>(() => new Set());
  const [selectedHandId, setSelectedHandId] = useState<string | null>(null);
  const [selectedStageSlot, setSelectedStageSlot] = useState<number | null>(null);
  const [sideOppLevel, setSideOppLevel] = useState<number>(0);
  const [customDamage, setCustomDamage] = useState<string>('3');
  const [showLog, setShowLog] = useState(true);
  const [forceConfirm, setForceConfirm] = useState<PendingForceConfirm | null>(null);
  const [zoneModal, setZoneModal] = useState<{
    zone: InspectableZone;
    initialFilter?: ZoneModalInitialFilter;
  } | null>(null);
  const [isCompactPlaymat, setIsCompactPlaymat] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth < 1280 : false,
  );

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(max-width: 1279px)');
    const sync = () => setIsCompactPlaymat(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  // Ensure thumbnail cache stays active
  useEffect(() => {
    resumeThumbnailQueue();
    void hydrateThumbnailCacheFromServer(cards);
  }, [cards]);

  // Reset game if user switches activeDeck in toolbar while in playtest
  useEffect(() => {
    if (state.deckId !== activeDeck.id) {
      setSession(
        createPlaytestSession(createPlaytestState(activeDeck, cardsById, { goingFirst: true })),
      );
      setMulliganSelected(new Set());
      setSelectedHandId(null);
      setSelectedStageSlot(null);
      setForceConfirm(null);
      setZoneModal(null);
    }
  }, [activeDeck, cardsById, state.deckId]);

  const dispatch = useCallback((updater: (prev: PlaytestState) => PlaytestState) => {
    setSession((prev) => commitPlaytestState(prev, updater(prev.present)));
  }, []);

  const handleRestart = useCallback(
    (goingFirst = state.goingFirst) => {
      setSession(
        createPlaytestSession(createPlaytestState(activeDeck, cardsById, { goingFirst })),
      );
      setMulliganSelected(new Set());
      setSelectedHandId(null);
      setSelectedStageSlot(null);
      setForceConfirm(null);
      setZoneModal(null);
    },
    [activeDeck, cardsById, state.goingFirst],
  );

  const handleUndo = useCallback(() => {
    setForceConfirm(null);
    setSession((prev) => undoPlaytest(prev));
  }, []);

  const handleRedo = useCallback(() => {
    setForceConfirm(null);
    setSession((prev) => redoPlaytest(prev));
  }, []);

  const handleRewindToLog = useCallback((logEntryId: number) => {
    setForceConfirm(null);
    setZoneModal(null);
    setSelectedHandId(null);
    setSelectedStageSlot(null);
    setMulliganSelected(new Set());
    setSession((prev) => rewindToLogEntry(prev, logEntryId));
  }, []);

  // Keyboard shortcuts: Ctrl+Z / Ctrl+Shift+Z / Escape / Space
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inInput =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable);
      if (inInput) return;

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        handleRedo();
        return;
      }
      if (e.key === 'Escape') {
        if (zoneModal) setZoneModal(null);
        else if (forceConfirm) setForceConfirm(null);
        else {
          setSelectedHandId(null);
          setSelectedStageSlot(null);
        }
        return;
      }
      if (
        e.key === ' ' &&
        !target?.closest('button, select, a, [role="button"]') &&
        !zoneModal &&
        !forceConfirm &&
        !state.pendingLevelUp &&
        !state.pendingDamage &&
        !state.pendingTrigger &&
        !state.topDeckPeek &&
        state.phase !== 'mulligan'
      ) {
        e.preventDefault();
        dispatch((s) => advancePhase(s, cardsById));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    handleUndo,
    handleRedo,
    zoneModal,
    forceConfirm,
    state.pendingLevelUp,
    state.pendingDamage,
    state.pendingTrigger,
    state.topDeckPeek,
    state.phase,
    dispatch,
    cardsById,
  ]);

  const inspectedCard = useMemo(() => {
    if (inspectedCardId && cardsById.has(inspectedCardId)) {
      return cardsById.get(inspectedCardId) ?? null;
    }
    const firstHand = state.hand[0];
    if (firstHand) return getCardForInstance(state, firstHand, cardsById) ?? null;
    return cards[0] ?? null;
  }, [inspectedCardId, cardsById, state, cards]);

  const availableColors = useMemo(
    () => getAvailableColors(state, cardsById),
    [state, cardsById],
  );

  const deckCxCount = useMemo(
    () =>
      state.deck.filter((id) => getCardForInstance(state, id, cardsById)?.cardType === 'CX')
        .length,
    [state, cardsById],
  );

  const wrCxCount = useMemo(
    () =>
      state.waitingRoom.filter(
        (id) => getCardForInstance(state, id, cardsById)?.cardType === 'CX',
      ).length,
    [state, cardsById],
  );

  const hasBlockingInterrupt = Boolean(
    state.pendingLevelUp || state.pendingDamage || state.pendingTrigger,
  );
  const hasInterrupt = Boolean(hasBlockingInterrupt || state.topDeckPeek);

  const climaxBuff = useMemo(
    () => getClimaxGlobalBuff(state, cardsById),
    [state, cardsById],
  );

  const inspectCard = useCallback((card: WSCardData | undefined) => {
    if (card) setInspectedCardId(card.id);
  }, []);

  // Attempt to play hand card to stage slot with soft requirement validation
  const tryPlayHandToStage = useCallback(
    (instanceId: string, slotIndex: number) => {
      const card = getCardForInstance(state, instanceId, cardsById);
      if (!card) return;
      if (card.cardType !== 'CH') {
        dispatch((s) => moveCard(s, instanceId, { zone: 'stage', slotIndex }, cardsById));
        setSelectedHandId(null);
        return;
      }
      const check = checkPlayRequirement(state, instanceId, cardsById, lang);
      if (!check.ok) {
        setForceConfirm({
          kind: 'CH',
          instanceId,
          slotIndex,
          reasons: check.reasons,
          cardName: card.name.trim() || card.cardNumber || t('playtest.unnamedCh'),
        });
        return;
      }
      dispatch((s) => playCharacterFromHand(s, instanceId, slotIndex, cardsById));
      setSelectedHandId(null);
      setForceConfirm(null);
    },
    [state, cardsById, dispatch, lang, t],
  );

  const tryPlayHandEvent = useCallback(
    (instanceId: string, toMemory = false) => {
      const card = getCardForInstance(state, instanceId, cardsById);
      if (!card) return;
      const check = checkPlayRequirement(state, instanceId, cardsById, lang);
      if (!check.ok) {
        setForceConfirm({
          kind: 'EV',
          instanceId,
          toMemory,
          reasons: check.reasons,
          cardName: card.name.trim() || card.cardNumber || t('playtest.unnamedEv'),
        });
        return;
      }
      dispatch((s) => playEventFromHand(s, instanceId, cardsById, { toMemory }));
      setSelectedHandId(null);
      setForceConfirm(null);
    },
    [state, cardsById, dispatch, lang, t],
  );

  const tryPlayHandClimax = useCallback(
    (instanceId: string) => {
      const card = getCardForInstance(state, instanceId, cardsById);
      if (!card) return;
      const check = checkPlayRequirement(state, instanceId, cardsById, lang);
      if (!check.ok) {
        setForceConfirm({
          kind: 'CX',
          instanceId,
          reasons: check.reasons,
          cardName: card.name.trim() || card.cardNumber || t('playtest.unnamedCx'),
        });
        return;
      }
      dispatch((s) => playClimaxFromHand(s, instanceId, cardsById));
      setSelectedHandId(null);
      setForceConfirm(null);
    },
    [state, cardsById, dispatch, lang, t],
  );

  const confirmForcePlay = () => {
    if (!forceConfirm) return;
    if (forceConfirm.kind === 'CH' && forceConfirm.slotIndex !== undefined) {
      dispatch((s) =>
        playCharacterFromHand(s, forceConfirm.instanceId, forceConfirm.slotIndex!, cardsById, {
          force: true,
        }),
      );
    } else if (forceConfirm.kind === 'EV') {
      dispatch((s) =>
        playEventFromHand(s, forceConfirm.instanceId, cardsById, {
          force: true,
          toMemory: forceConfirm.toMemory,
        }),
      );
    } else if (forceConfirm.kind === 'CX') {
      dispatch((s) => playClimaxFromHand(s, forceConfirm.instanceId, cardsById, { force: true }));
    }
    setForceConfirm(null);
    setSelectedHandId(null);
  };

  // Drag helpers
  const readDragPayload = (e: DragEvent): DragPayload | null => {
    const raw = e.dataTransfer.getData(DRAG_MIME);
    if (!raw) return null;
    try {
      return JSON.parse(raw) as DragPayload;
    } catch {
      return null;
    }
  };

  const allowDrop = (e: DragEvent) => {
    if (e.dataTransfer.types.includes(DRAG_MIME)) {
      e.preventDefault();
    }
  };

  const handleDropOnStageSlot = (slotIndex: number, e: DragEvent) => {
    e.preventDefault();
    const payload = readDragPayload(e);
    if (!payload) return;
    if (payload.source === 'hand') {
      tryPlayHandToStage(payload.instanceId, slotIndex);
    } else if (payload.source === 'stage') {
      dispatch((s) => swapStageSlots(s, payload.slotIndex, slotIndex, cardsById));
    } else if (payload.source === 'clock' || payload.source === 'peek') {
      dispatch((s) => moveCard(s, payload.instanceId, { zone: 'stage', slotIndex }, cardsById));
    }
  };

  const handleDropOnZone = (
    zone: 'climax' | 'waitingRoom' | 'stock' | 'memory' | 'clock' | 'hand' | 'deckTop',
    e: DragEvent,
  ) => {
    e.preventDefault();
    const payload = readDragPayload(e);
    if (!payload) return;
    if (zone === 'climax' && payload.source === 'hand') {
      tryPlayHandClimax(payload.instanceId);
      return;
    }
    if (zone === 'clock' && payload.source === 'hand' && state.phase === 'clock' && !state.clockedThisTurn) {
      dispatch((s) => clockCardFromHand(s, payload.instanceId, cardsById));
      setSelectedHandId(null);
      return;
    }
    dispatch((s) => moveCard(s, payload.instanceId, { zone }, cardsById));
    setSelectedHandId(null);
    setSelectedStageSlot(null);
  };

  // Selected hand card metadata
  const selectedHandCard = useMemo(
    () => (selectedHandId ? getCardForInstance(state, selectedHandId, cardsById) : undefined),
    [selectedHandId, state, cardsById],
  );

  // Selected stage slot metadata
  const selectedStageObj =
    selectedStageSlot !== null ? state.stage[selectedStageSlot] : null;
  const selectedStageCard = useMemo(
    () =>
      selectedStageObj
        ? getCardForInstance(state, selectedStageObj.instanceId, cardsById)
        : undefined,
    [selectedStageObj, state, cardsById],
  );

  const handleStageSlotClick = (slotIndex: number) => {
    // 1. If a CH hand card is selected, play it onto this slot
    if (selectedHandId && selectedHandCard?.cardType === 'CH' && state.phase !== 'mulligan') {
      tryPlayHandToStage(selectedHandId, slotIndex);
      return;
    }
    // 2. Otherwise select/deselect stage slot
    const slot = state.stage[slotIndex];
    if (slot) {
      inspectCard(getCardForInstance(state, slot.instanceId, cardsById));
      setSelectedHandId(null);
      setSelectedStageSlot((prev) => (prev === slotIndex ? null : slotIndex));
    } else {
      setSelectedStageSlot(null);
    }
  };

  const handleHandCardClick = (instanceId: string) => {
    const card = getCardForInstance(state, instanceId, cardsById);
    inspectCard(card);
    setSelectedStageSlot(null);

    if (state.phase === 'mulligan') {
      setMulliganSelected((prev) => {
        const next = new Set(prev);
        if (next.has(instanceId)) next.delete(instanceId);
        else next.add(instanceId);
        return next;
      });
      return;
    }

    setSelectedHandId((prev) => (prev === instanceId ? null : instanceId));
  };

  const nextPhaseCtaLabel = useMemo(() => {
    switch (state.phase) {
      case 'mulligan':
        return t('playtest.cta.mulligan');
      case 'stand':
        return t('playtest.cta.stand');
      case 'draw':
        return t('playtest.cta.draw');
      case 'clock':
        return state.clockedThisTurn ? t('playtest.cta.clockDone') : t('playtest.cta.clockSkip');
      case 'main':
        return t('playtest.cta.main');
      case 'climax':
        return t('playtest.cta.climax');
      case 'attack':
        return t('playtest.cta.attack');
      case 'encore':
        return t('playtest.cta.encore');
      case 'end':
        return t('playtest.cta.end');
      case 'opponent':
        return t('playtest.cta.opponent', { turn: state.turnNumber + 1 });
    }
  }, [state.phase, state.clockedThisTurn, state.turnNumber, t]);

  const renderStageSlot = (slotIndex: number) => {
    const slot = state.stage[slotIndex];
    const card = slot ? getCardForInstance(state, slot.instanceId, cardsById) : undefined;
    const isSelected = selectedStageSlot === slotIndex;
    const canDropCh = Boolean(selectedHandId && selectedHandCard?.cardType === 'CH' && state.phase !== 'mulligan');
    const effPower = slot ? getEffectivePower(slot, card, state, cardsById) : 0;
    const effSoul = slot ? getEffectiveSoul(slot, card, state, cardsById) : 0;
    const powerChanged = slot
      ? slot.powerMod + slot.turnPowerMod + climaxBuff.power !== 0
      : false;
    const soulChanged = slot
      ? slot.soulMod + slot.turnSoulMod + climaxBuff.soul !== 0
      : false;

    return (
      <div
        key={slotIndex}
        onDragOver={allowDrop}
        onDrop={(e) => handleDropOnStageSlot(slotIndex, e)}
        onClick={() => handleStageSlotClick(slotIndex)}
        className={`relative w-[138px] xl:w-[158px] h-[196px] xl:h-[220px] rounded-[10px] border transition-all flex flex-col items-center justify-center p-1.5 cursor-pointer ${
          isSelected
            ? 'border-[var(--sp-accent)] bg-[var(--sp-accent-soft)]/50 ring-2 ring-[var(--sp-accent)]/40'
            : canDropCh
              ? 'border-emerald-500/70 bg-emerald-500/8 hover:bg-emerald-500/15'
              : 'border-[var(--sp-border-strong)] bg-[var(--sp-surface)]/55 hover:border-[var(--sp-accent)]/60'
        }`}
      >
        <span className="absolute top-1 left-1.5 text-[10px] font-semibold text-[var(--sp-text-muted)] pointer-events-none">
          {getStageSlotLabel(slotIndex, lang)}
        </span>

        {slot && card ? (
          <>
            <div className="relative flex items-center justify-center w-full flex-1 min-h-0">
              <PlaytestCardView
                card={card}
                orientation={slot.orientation}
                selected={isSelected}
                draggable
                onMouseEnter={() => inspectCard(card)}
                onDragStart={(e) => {
                  e.dataTransfer.setData(
                    DRAG_MIME,
                    JSON.stringify({
                      source: 'stage',
                      slotIndex,
                      instanceId: slot.instanceId,
                    } satisfies DragPayload),
                  );
                }}
                onContextMenu={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  dispatch((s) => cycleStageOrientation(s, slotIndex));
                }}
                portraitHeight={isCompactPlaymat ? 146 : 172}
                landscapeWidth={isCompactPlaymat ? 118 : 136}
              />
              {slot.markers.length > 0 && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setZoneModal({ zone: { type: 'markers', slotIndex } });
                  }}
                  title={t('playtest.viewMarkersTitle')}
                  className="absolute bottom-0.5 left-1 px-1.5 py-0.5 rounded bg-purple-600 text-white text-[9.5px] font-bold shadow cursor-pointer"
                >
                  M×{slot.markers.length}
                </button>
              )}
              {slot.orientation !== 'stand' && (
                <span className="absolute top-0.5 right-1 px-1 py-0.5 rounded bg-black/75 text-white text-[9px] font-medium pointer-events-none">
                  {t(ORIENTATION_LABEL_KEYS[slot.orientation])}
                </span>
              )}
            </div>

            {/* Live Power / Soul pill */}
            <div className="mt-1 w-full flex items-center justify-center gap-1.5 text-[10.5px] sp-num leading-none">
              <span
                className={`px-1.5 py-0.5 rounded font-semibold ${
                  powerChanged
                    ? 'bg-[var(--sp-accent)] text-[var(--sp-accent-fg)]'
                    : 'bg-[var(--sp-surface-subtle)] text-[var(--sp-text-primary)]'
                }`}
              >
                {effPower}
              </span>
              <span
                className={`px-1.5 py-0.5 rounded font-semibold ${
                  soulChanged
                    ? 'bg-amber-500 text-black'
                    : 'bg-[var(--sp-surface-subtle)] text-[var(--sp-text-secondary)]'
                }`}
              >
                {t('playtest.soulShort', { soul: effSoul })}
              </span>
            </div>
          </>
        ) : (
          canDropCh && (
            <div className="text-[10.5px] text-emerald-600 dark:text-emerald-400 text-center px-1 select-none">
              {t('playtest.clickPlayToStage')}
            </div>
          )
        )}
      </div>
    );
  };

  // Trigger quick action buttons for pendingTrigger
  const triggerActionButtons = useMemo(() => {
    const pt = state.pendingTrigger;
    if (!pt) return null;
    const actions: { label: string; onClick: () => void }[] = [];

    for (const trig of pt.triggers) {
      if (trig === 'door') {
        actions.push({
          label: t('playtest.trigAct.door'),
          onClick: () =>
            setZoneModal({
              zone: { type: 'waitingRoom' },
              initialFilter: {
                cardType: 'CH',
                primaryAction: 'hand',
                bannerText: t('playtest.trigBanner.door'),
              },
            }),
        });
      } else if (trig === 'gate') {
        actions.push({
          label: t('playtest.trigAct.gate'),
          onClick: () =>
            setZoneModal({
              zone: { type: 'waitingRoom' },
              initialFilter: {
                cardType: 'CX',
                primaryAction: 'hand',
                bannerText: t('playtest.trigBanner.gate'),
              },
            }),
        });
      } else if (trig === 'book') {
        actions.push({
          label: t('playtest.trigAct.book'),
          onClick: () =>
            dispatch((s) =>
              resolvePendingTrigger(s, 'stock', cardsById, { drawExtra: 1 }),
            ),
        });
      } else if (trig === 'bag') {
        actions.push({
          label: t('playtest.trigAct.bag'),
          onClick: () =>
            dispatch((s) =>
              resolvePendingTrigger(s, 'stock', cardsById, { blindStockExtra: true }),
            ),
        });
      } else if (trig === 'treasure') {
        actions.push({
          label: t('playtest.trigAct.treasure'),
          onClick: () =>
            dispatch((s) =>
              resolvePendingTrigger(s, 'hand', cardsById, { blindStockExtra: true }),
            ),
        });
      } else if (trig === 'standby') {
        const maxLv = state.level.length + 1;
        actions.push({
          label: t('playtest.trigAct.standby', { level: maxLv }),
          onClick: () =>
            setZoneModal({
              zone: { type: 'waitingRoom' },
              initialFilter: {
                cardType: 'CH',
                maxLevel: maxLv,
                primaryAction: 'stageRest',
                bannerText: t('playtest.trigBanner.standby', { level: maxLv }),
              },
            }),
        });
      } else if (trig === 'choice') {
        actions.push({
          label: t('playtest.trigAct.choice'),
          onClick: () =>
            setZoneModal({
              zone: { type: 'waitingRoom' },
              initialFilter: {
                cardType: 'CH',
                soulTriggerOnly: true,
                primaryAction: 'hand',
                bannerText: t('playtest.trigBanner.choice'),
              },
            }),
        });
      }
    }

    return actions;
  }, [state.pendingTrigger, state.level.length, dispatch, cardsById, t]);

  const climaxCard = state.climax
    ? getCardForInstance(state, state.climax, cardsById)
    : undefined;
  const topWrCard =
    state.waitingRoom.length > 0
      ? getCardForInstance(state, state.waitingRoom[state.waitingRoom.length - 1], cardsById)
      : undefined;
  const topMemoryCard =
    state.memory.length > 0
      ? getCardForInstance(state, state.memory[state.memory.length - 1], cardsById)
      : undefined;

  const isPreviewLandscape = inspectedCard?.cardType === 'CX';
  const previewBaseWidth = isPreviewLandscape ? LANDSCAPE_WIDTH : PORTRAIT_WIDTH;
  const previewTargetWidth = isPreviewLandscape
    ? isCompactPlaymat
      ? 200
      : 232
    : isCompactPlaymat
      ? 144
      : 164;
  const previewScale = previewTargetWidth / previewBaseWidth;

  return (
    <div className="flex-1 min-h-0 flex overflow-hidden">
      {/* LEFT SIDEBAR: Return button + Live High-Res Card Preview + Action Log */}
      <aside
        aria-label={t('playtest.sidebarLabel')}
        className="sp-sidebar w-[232px] xl:w-[264px] shrink-0 h-full border-r border-[var(--sp-border)] flex flex-col overflow-hidden"
      >
        {/* Top Back Bar */}
        <div className="px-3 py-2 border-b border-[var(--sp-border)] flex items-center justify-between gap-2 shrink-0">
          <button
            type="button"
            onClick={onExit}
            className="sp-btn h-[28px] px-2.5 text-[11.5px] inline-flex items-center gap-1.5 font-medium shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>{t('playtest.backToDeckBuilder')}</span>
          </button>
          <span
            title={activeDeck.name}
            className="text-[11.5px] font-semibold text-[var(--sp-text-secondary)] truncate"
          >
            {activeDeck.name}
          </span>
        </div>

        {/* Draft deck soft notice */}
        {!deckValidation.isValid && (
          <div className="px-3 py-1.5 bg-amber-500/12 border-b border-amber-500/25 text-[10.5px] text-amber-700 dark:text-amber-300 flex items-center gap-1.5 shrink-0">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>
              {t('playtest.draftNotice', {
                total: deckValidation.totalCount,
                climax: deckValidation.climaxCount,
              })}
            </span>
          </div>
        )}

        {/* High-Res Live Card Preview */}
        <div className="p-3 border-b border-[var(--sp-border)] shrink-0">
          {inspectedCard ? (
            <div className="space-y-2">
              <div className="flex items-center justify-center py-1.5 px-1 rounded-[10px] bg-[var(--sp-stage-bg)] border border-[var(--sp-border)]">
                <div
                  style={{
                    borderRadius: Math.round(34 * previewScale),
                    boxShadow: '0 8px 20px rgba(0,0,0,0.22)',
                  }}
                >
                  <WSCardCanvas
                    card={inspectedCard}
                    displayScale={previewScale}
                    interactive={false}
                  />
                </div>
              </div>

              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-[12.5px] font-semibold text-[var(--sp-text-primary)] truncate">
                    {inspectedCard.name.trim() || t('common.unnamedCard')}
                  </div>
                  <div className="text-[10.5px] text-[var(--sp-text-muted)] sp-num">
                    {inspectedCard.cardType === 'CX'
                      ? t('playtest.cxMeta', {
                          color: getColorLabel(inspectedCard.color, lang),
                          trigger: t(TRIGGER_DESC_KEYS[inspectedCard.trigger]),
                        })
                      : t('playtest.nonCxMeta', {
                          level: inspectedCard.level,
                          cost: inspectedCard.cost,
                          power: inspectedCard.power,
                          soul: inspectedCard.soul,
                          color: getColorLabel(inspectedCard.color, lang),
                        })}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    if (
                      (session.past.length > 0 || state.turnNumber > 0) &&
                      !window.confirm(t('playtest.confirmLeave'))
                    ) {
                      return;
                    }
                    onEditCardInMaker(inspectedCard.id);
                  }}
                  title={t('playtest.editInMakerTitle')}
                  className="sp-btn h-[24px] px-2 text-[10.5px] inline-flex items-center gap-1 shrink-0"
                >
                  <Edit3 className="w-3 h-3 text-[var(--sp-accent)]" aria-hidden="true" />
                  <span>{t('common.edit')}</span>
                </button>
              </div>

              {inspectedCard.effectText.trim() && (
                <div className="max-h-[84px] overflow-y-auto rounded-[6px] bg-[var(--sp-surface-subtle)] border border-[var(--sp-border)] px-2 py-1.5 text-[11px] leading-relaxed text-[var(--sp-text-secondary)] whitespace-pre-wrap">
                  {inspectedCard.effectText}
                </div>
              )}
            </div>
          ) : (
            <div className="py-10 text-center text-[11.5px] text-[var(--sp-text-muted)]">
              {t('playtest.hoverPreviewHint')}
            </div>
          )}
        </div>

        {/* Collapsible Action Log */}
        <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
          <button
            type="button"
            onClick={() => setShowLog((v) => !v)}
            className="px-3 py-1.5 border-b border-[var(--sp-border)] flex items-center justify-between text-[11px] font-semibold text-[var(--sp-text-secondary)] hover:bg-[var(--sp-surface-hover)] cursor-pointer shrink-0"
          >
            <span className="inline-flex items-center gap-1">
              {showLog ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
              <span>{t('playtest.logHeader', { count: state.log.length })}</span>
            </span>
          </button>

          {showLog && (
            <div className="flex-1 overflow-y-auto px-2.5 py-2 space-y-1">
              {state.log.map((entry) => {
                const canRewind = findRewindSnapshotIndex(session, entry.id) >= 0;
                const toneClass =
                  entry.tone === 'danger'
                    ? 'bg-[var(--sp-danger-soft)] text-[var(--sp-danger)]'
                    : entry.tone === 'warn'
                      ? 'bg-amber-500/12 text-amber-700 dark:text-amber-300'
                      : entry.tone === 'success'
                        ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                        : entry.tone === 'accent'
                          ? 'bg-[var(--sp-accent-soft)] text-[var(--sp-text-primary)]'
                          : 'text-[var(--sp-text-secondary)]';
                return (
                  <button
                    key={entry.id}
                    type="button"
                    disabled={!canRewind}
                    onClick={() => canRewind && handleRewindToLog(entry.id)}
                    title={canRewind ? t('playtest.rewindTitle') : undefined}
                    className={`group w-full text-left text-[11px] leading-snug px-2 py-1 rounded-[5px] flex items-start justify-between gap-1.5 transition-colors ${toneClass} ${
                      canRewind
                        ? 'cursor-pointer hover:ring-1 hover:ring-[var(--sp-accent)]/60'
                        : 'cursor-default'
                    }`}
                  >
                    <span className="min-w-0 flex-1 break-words">
                      <span className="sp-num text-[9.5px] opacity-70 mr-1.5">
                        T{entry.turn}·{getPhaseLabel(entry.phase, lang)}
                      </span>
                      <span>{entry.text}</span>
                    </span>
                    {canRewind && (
                      <span className="shrink-0 opacity-0 group-hover:opacity-100 text-[9.5px] text-[var(--sp-accent)] font-semibold pt-0.5 transition-opacity">
                        {t('playtest.rewindBtn')}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </aside>

      {/* MAIN PLAYMAT COLUMN */}
      <section className="flex-1 min-w-0 h-full flex flex-col overflow-hidden sp-stage">
        {/* TOP STRIP: Phase Stepper + Quick Sandbox Controls */}
        <div className="sp-sidebar px-3.5 py-2 border-b border-[var(--sp-border)] space-y-2 shrink-0">
          {/* Row 1: Turn + Phase Stepper + Undo/Redo/Restart */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="sp-num px-2 py-0.5 rounded-[6px] bg-[var(--sp-accent)] text-[var(--sp-accent-fg)] text-[11.5px] font-bold">
                T{state.turnNumber}
              </span>

              <div className="sp-segmented grid-cols-2 h-[24px] min-w-[92px]">
                <button
                  type="button"
                  aria-pressed={state.goingFirst}
                  onClick={() => dispatch((s) => setGoingFirst(s, true))}
                  className="sp-segmented-item text-[10.5px] px-2"
                >
                  {t('playtest.goingFirst')}
                </button>
                <button
                  type="button"
                  aria-pressed={!state.goingFirst}
                  onClick={() => dispatch((s) => setGoingFirst(s, false))}
                  className="sp-segmented-item text-[10.5px] px-2"
                >
                  {t('playtest.goingSecond')}
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-0.5 bg-[var(--sp-surface-subtle)] p-0.5 rounded-[7px] border border-[var(--sp-border)]">
                {PHASE_ORDER.map((ph) => {
                  const active = state.phase === ph;
                  const disabled = ph === 'mulligan' && state.phase !== 'mulligan';
                  return (
                    <button
                      key={ph}
                      type="button"
                      disabled={disabled || hasInterrupt}
                      onClick={() => dispatch((s) => setPhaseDirect(s, ph))}
                      className={`h-[22px] px-2 rounded-[5px] text-[10.5px] font-medium transition-colors cursor-pointer disabled:cursor-default ${
                        active
                          ? 'bg-[var(--sp-accent)] text-[var(--sp-accent-fg)] font-semibold shadow-sm'
                          : disabled
                            ? 'text-[var(--sp-text-muted)]/45'
                            : 'text-[var(--sp-text-secondary)] hover:bg-[var(--sp-surface-hover)]'
                      }`}
                    >
                      {getPhaseLabel(ph, lang)}
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                disabled={hasInterrupt}
                onClick={() => {
                  if (state.phase === 'mulligan') {
                    dispatch((s) =>
                      submitMulligan(s, Array.from(mulliganSelected), cardsById),
                    );
                    setMulliganSelected(new Set());
                  } else {
                    dispatch((s) => advancePhase(s, cardsById));
                  }
                }}
                className="sp-btn-primary h-[26px] px-3 text-[11.5px] inline-flex items-center gap-1 disabled:opacity-45"
              >
                <span>{nextPhaseCtaLabel}</span>
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={session.past.length === 0}
                onClick={handleUndo}
                title={t('toolbar.undoTitle')}
                className="sp-btn h-[26px] px-2 text-[11px] inline-flex items-center gap-1 disabled:opacity-40"
              >
                <Undo2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{t('toolbar.undo')}</span>
              </button>
              <button
                type="button"
                disabled={session.future.length === 0}
                onClick={handleRedo}
                title={t('toolbar.redoTitle')}
                className="sp-btn h-[26px] px-2 text-[11px] inline-flex items-center gap-1 disabled:opacity-40"
              >
                <Redo2 className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => handleRestart()}
                className="sp-btn h-[26px] px-2.5 text-[11px] inline-flex items-center gap-1"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{t('playtest.restart')}</span>
              </button>
            </div>
          </div>

          {/* Row 2: Sandbox Quick Actions + Damage Simulator + Live Stats */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                disabled={hasBlockingInterrupt || state.deck.length + state.waitingRoom.length === 0}
                onClick={() => dispatch((s) => peekTopOne(s, cardsById))}
                className="sp-btn h-[24px] px-2.5 text-[11px] inline-flex items-center gap-1 disabled:opacity-45"
                title={t('playtest.peekTopTitle')}
              >
                <Eye className="w-3 h-3 text-[var(--sp-accent)]" aria-hidden="true" />
                <span>{t('playtest.peekTop')}</span>
              </button>

              <button
                type="button"
                disabled={hasInterrupt}
                onClick={() => dispatch((s) => drawCards(s, 1, cardsById))}
                className="sp-btn h-[24px] px-2.5 text-[11px] disabled:opacity-45"
              >
                {t('playtest.drawBtn')}
              </button>

              <button
                type="button"
                disabled={hasInterrupt}
                onClick={() =>
                  dispatch((s) => millDeck(s, 1, cardsById, { recordBrainstorm: false }))
                }
                className="sp-btn h-[24px] px-2.5 text-[11px] disabled:opacity-45"
                title={t('playtest.mill1Title')}
              >
                {t('playtest.mill1')}
              </button>

              <button
                type="button"
                disabled={hasInterrupt}
                onClick={() => dispatch((s) => burnSelfClock(s, cardsById))}
                className="sp-btn h-[24px] px-2.5 text-[11px] disabled:opacity-45"
                title={t('playtest.burnSelfTitle')}
              >
                {t('playtest.burnSelf')}
              </button>

              <div className="inline-flex items-center gap-0.5 bg-[var(--sp-surface-subtle)] border border-[var(--sp-border)] rounded-[6px] px-1.5 h-[24px]">
                <span className="text-[10.5px] text-[var(--sp-text-muted)] mr-0.5">
                  {t('playtest.brainstorm')}
                </span>
                {[4, 5].map((n) => (
                  <button
                    key={n}
                    type="button"
                    disabled={hasInterrupt}
                    onClick={() => dispatch((s) => millDeck(s, n, cardsById, { recordBrainstorm: true }))}
                    className="px-1.5 h-[18px] rounded text-[10.5px] font-semibold hover:bg-[var(--sp-accent)] hover:text-[var(--sp-accent-fg)] cursor-pointer disabled:opacity-40"
                    title={t('playtest.brainstormTitle', { count: n })}
                  >
                    {n}
                  </button>
                ))}
                {state.lastBrainstorm && (
                  <span
                    className={`sp-num ml-0.5 px-1 rounded text-[10px] font-bold ${
                      state.lastBrainstorm.cxCount > 0
                        ? 'bg-amber-500 text-black'
                        : 'bg-[var(--sp-surface)] text-[var(--sp-text-muted)]'
                    }`}
                  >
                    {t('playtest.brainstormHitShort', { count: state.lastBrainstorm.cxCount })}
                  </span>
                )}
              </div>
            </div>

            {/* Damage Simulator + Output Telemetry */}
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex items-center gap-0.5 bg-[var(--sp-danger-soft)] border border-[var(--sp-danger)]/30 rounded-[6px] px-1.5 h-[24px]">
                <Flame className="w-3 h-3 text-[var(--sp-danger)] mr-0.5" aria-hidden="true" />
                <span className="text-[10.5px] font-medium text-[var(--sp-danger)] mr-0.5">
                  {t('playtest.takeDamage')}
                </span>
                {[1, 2, 3, 4].map((dmg) => (
                  <button
                    key={dmg}
                    type="button"
                    disabled={hasInterrupt}
                    onClick={() => dispatch((s) => startTakeDamage(s, dmg, cardsById))}
                    className="px-1.5 h-[18px] rounded text-[10.5px] font-semibold text-[var(--sp-danger)] hover:bg-[var(--sp-danger)] hover:text-white cursor-pointer disabled:opacity-40"
                  >
                    {dmg}
                  </button>
                ))}
                <input
                  type="number"
                  min={1}
                  max={12}
                  value={customDamage}
                  onChange={(e) => setCustomDamage(e.target.value)}
                  className="w-[28px] h-[18px] text-center rounded bg-[var(--sp-surface)] border border-[var(--sp-danger)]/30 text-[10.5px] sp-num"
                />
                <button
                  type="button"
                  disabled={hasInterrupt}
                  onClick={() => {
                    const n = Math.max(1, Math.min(12, parseInt(customDamage, 10) || 1));
                    dispatch((s) => startTakeDamage(s, n, cardsById));
                  }}
                  className="px-1.5 h-[18px] rounded bg-[var(--sp-danger)] text-white text-[10px] font-semibold cursor-pointer disabled:opacity-40"
                >
                  {t('playtest.resolveDamageBtn')}
                </button>
              </div>

              <span className="sp-num px-2 py-0.5 rounded-[6px] bg-amber-500/15 border border-amber-500/35 text-[10.5px] text-amber-700 dark:text-amber-300 font-semibold">
                {t('playtest.turnSoulOutput', { soul: state.turnSoulTotal })}
              </span>
            </div>
          </div>
        </div>

        {/* CORE PLAYMAT (Official WS Playmat Proportions) */}
        <div className="flex-1 min-h-0 overflow-y-auto px-3 xl:px-4 py-2.5 flex flex-col gap-2">
          <div className="grid grid-cols-[164px_minmax(0,1fr)_164px] xl:grid-cols-[196px_minmax(0,1fr)_196px] gap-2.5 xl:gap-4 items-stretch w-full max-w-[1240px] mx-auto">
            {/* LEFT COLUMN: Climax (Landscape 1000:718) + Stock (Tall Vertical Strip) */}
            <div className="flex flex-col gap-3">
              {/* Climax Zone: Official Landscape Card Proportion */}
              <div
                onDragOver={allowDrop}
                onDrop={(e) => handleDropOnZone('climax', e)}
                onClick={() => {
                  if (selectedHandId && selectedHandCard?.cardType === 'CX' && state.phase !== 'mulligan') {
                    tryPlayHandClimax(selectedHandId);
                  } else if (climaxCard) {
                    inspectCard(climaxCard);
                  }
                }}
                className={`relative w-full h-[120px] xl:h-[140px] rounded-[10px] border p-2 transition-colors flex items-center justify-center cursor-pointer ${
                  selectedHandCard?.cardType === 'CX'
                    ? 'border-emerald-500 bg-emerald-500/10 ring-2 ring-emerald-500/40'
                    : 'border-[var(--sp-border-strong)] bg-[var(--sp-surface)]/75 hover:border-[var(--sp-accent)]'
                }`}
              >
                <span className="absolute top-1 left-2 text-[10px] font-semibold text-[var(--sp-text-muted)] pointer-events-none">
                  {t('ws.zone.climax')}
                </span>
                {climaxBuff.power > 0 && (
                  <span className="absolute bottom-1 left-2 px-1.5 py-0.5 rounded bg-amber-500 text-black text-[9.5px] font-bold shadow pointer-events-none z-10">
                    {t('playtest.globalCxBuff')}
                  </span>
                )}
                {state.climax && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      dispatch((s) => moveCard(s, s.climax!, { zone: 'waitingRoom' }, cardsById));
                    }}
                    className="absolute top-1 right-2 text-[10px] text-[var(--sp-text-muted)] hover:text-[var(--sp-danger)] cursor-pointer z-10"
                  >
                    {t('playtest.toWaitingRoomShort')}
                  </button>
                )}
                {climaxCard ? (
                  <PlaytestCardView
                    card={climaxCard}
                    portraitHeight={isCompactPlaymat ? 92 : 106}
                    landscapeWidth={isCompactPlaymat ? 138 : 164}
                    onMouseEnter={() => inspectCard(climaxCard)}
                  />
                ) : (
                  selectedHandCard?.cardType === 'CX' && (
                    <div className="text-[11px] text-emerald-600 dark:text-emerald-400">
                      {t('playtest.clickPlayCx')}
                    </div>
                  )
                )}
              </div>

              {/* Stock Zone: Official Tall Vertical Strip running alongside Back Stage & Level */}
              <div
                onDragOver={allowDrop}
                onDrop={(e) => handleDropOnZone('stock', e)}
                onClick={() => setZoneModal({ zone: { type: 'stock' } })}
                className="flex-1 min-h-[424px] rounded-[10px] border border-[var(--sp-border-strong)] bg-[var(--sp-surface)]/75 p-2.5 cursor-pointer hover:border-[var(--sp-accent)] transition-colors flex flex-col items-center justify-between"
              >
                <div className="w-full flex items-center justify-between">
                  <span className="text-[10.5px] font-semibold text-[var(--sp-text-muted)]">
                    {t('ws.zone.stock')}
                  </span>
                  <span className="sp-num text-[13px] font-bold text-[var(--sp-accent)]">
                    {state.stock.length}
                  </span>
                </div>

                <div className="my-2 flex-1 w-full overflow-y-auto flex justify-center">
                  {state.stock.length > 0 && (() => {
                    const cardH = isCompactPlaymat ? 89 : 105;
                    const cardW = isCompactPlaymat ? 124 : 146;
                    const step =
                      state.stock.length <= 1
                        ? 0
                        : Math.max(10, Math.min(24, Math.floor(235 / (state.stock.length - 1))));
                    const stackH = cardH + (state.stock.length - 1) * step;
                    return (
                      <div
                        className="relative shrink-0"
                        style={{ width: `${cardW}px`, height: `${stackH}px` }}
                      >
                        {state.stock.map((id, idx) => (
                          <div
                            key={id}
                            className="absolute left-0 rounded-[6px] overflow-hidden border border-white/25 bg-slate-900 flex items-center justify-center pointer-events-none"
                            style={{
                              top: `${idx * step}px`,
                              width: `${cardW}px`,
                              height: `${cardH}px`,
                              zIndex: idx + 1,
                              boxShadow: '0 -2px 6px rgba(0, 0, 0, 0.48)',
                            }}
                          >
                            <img
                              src="/assets/official-icons/ws-card-back.png"
                              alt=""
                              draggable={false}
                              className="block shrink-0 object-fill"
                              style={{
                                width: `${cardH}px`,
                                height: `${cardW}px`,
                                transform: 'rotate(-90deg)',
                              }}
                            />
                          </div>
                        ))}
                      </div>
                    );
                  })()}
                </div>

                <div className="w-full flex gap-1.5" onClick={(e) => e.stopPropagation()}>
                  <button
                    type="button"
                    disabled={hasInterrupt}
                    onClick={() => dispatch((s) => blindStock(s, 1, cardsById))}
                    className="sp-btn flex-1 h-[26px] text-[10.5px] font-medium disabled:opacity-40 px-1 truncate"
                  >
                    {t('playtest.blindStock')}
                  </button>
                  <button
                    type="button"
                    disabled={state.stock.length === 0}
                    onClick={() => dispatch((s) => payStock(s, 1, cardsById))}
                    className="sp-btn flex-1 h-[26px] text-[10.5px] font-medium disabled:opacity-40 px-1 truncate"
                  >
                    {t('playtest.payStock')}
                  </button>
                </div>
              </div>
            </div>

            {/* CENTER COLUMN: Official Stage (3 Front + 2 Back, all identical 716:1000) + Level & 7-Slot Clock */}
            <div className="flex flex-col justify-between gap-3 min-w-0">
              {/* Stage */}
              <div className="flex flex-col items-center gap-2.5 xl:gap-3">
                <div className="flex items-center justify-center gap-2 xl:gap-4 w-full">
                  {[0, 1, 2].map((idx) => renderStageSlot(idx))}
                </div>
                <div className="flex items-center justify-center gap-4 xl:gap-6 w-full">
                  {[3, 4].map((idx) => renderStageSlot(idx))}
                </div>
              </div>

              {/* Level Zone (Landscape Strip) + Clock Zone (7 Portrait Slots) */}
              <div className="grid grid-cols-[156px_minmax(0,1fr)] xl:grid-cols-[206px_minmax(0,1fr)] gap-2 xl:gap-3">
                {/* Level Zone */}
                <div
                  onClick={() => setZoneModal({ zone: { type: 'level' } })}
                  className="h-[116px] rounded-[10px] border border-[var(--sp-border-strong)] bg-[var(--sp-surface)]/75 px-2.5 py-1.5 cursor-pointer hover:border-[var(--sp-accent)] flex flex-col justify-between"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold text-[var(--sp-text-primary)]">
                      {t('ws.zone.level')}{' '}
                      <span className="sp-num text-[var(--sp-accent)]">Lv.{state.level.length}</span>
                    </span>
                    <div className="flex items-center gap-1" title={t('playtest.availableColorsTitle')}>
                      {(['yellow', 'green', 'red', 'blue'] as CardColor[]).map((c) => (
                        <span
                          key={c}
                          className={`w-2.5 h-2.5 rounded-full border ${
                            availableColors.has(c)
                              ? 'opacity-100 border-black/20'
                              : 'opacity-15 border-current'
                          }`}
                          style={{ backgroundColor: COLOR_HEX[c] }}
                        />
                      ))}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 flex-1 overflow-x-auto">
                    {state.level.map((id) => {
                      const card = getCardForInstance(state, id, cardsById);
                      if (!card) return null;
                      return (
                        <PlaytestCardView
                          key={id}
                          card={card}
                          portraitHeight={76}
                          landscapeWidth={82}
                          onMouseEnter={() => inspectCard(card)}
                        />
                      );
                    })}
                  </div>
                </div>

                {/* Clock Zone: 7 Official Portrait Card Slots */}
                <div
                  onDragOver={allowDrop}
                  onDrop={(e) => handleDropOnZone('clock', e)}
                  onClick={() => setZoneModal({ zone: { type: 'clock' } })}
                  className="h-[116px] rounded-[10px] border border-[var(--sp-border-strong)] bg-[var(--sp-surface)]/75 px-2.5 py-1.5 cursor-pointer hover:border-[var(--sp-accent)] flex flex-col justify-between"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold text-[var(--sp-text-primary)]">
                      {t('ws.zone.clock')}{' '}
                      <span className="sp-num text-[var(--sp-danger)]">{state.clock.length} / 7</span>
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 flex-1 overflow-x-auto">
                    {Array.from({ length: Math.max(7, state.clock.length) }).map((_, idx) => {
                      const id = state.clock[idx];
                      const card = id ? getCardForInstance(state, id, cardsById) : undefined;
                      return (
                        <div
                          key={id ?? `clock-slot-${idx}`}
                          className="relative w-[56px] h-[78px] shrink-0 rounded-[6px] border border-dashed border-[var(--sp-border-strong)]/70 bg-[var(--sp-surface-subtle)]/45 flex items-center justify-center"
                        >
                          {card && id ? (
                            <PlaytestCardView
                              card={card}
                              portraitHeight={78}
                              landscapeWidth={64}
                              badgeText={String(idx + 1)}
                              draggable
                              onMouseEnter={() => inspectCard(card)}
                              onClick={(e) => {
                                e.stopPropagation();
                                inspectCard(card);
                              }}
                              onDragStart={(e) => {
                                e.stopPropagation();
                                e.dataTransfer.setData(
                                  DRAG_MIME,
                                  JSON.stringify({ source: 'clock', instanceId: id } satisfies DragPayload),
                                );
                              }}
                            />
                          ) : (
                            <span className="sp-num text-[10px] text-[var(--sp-text-muted)]/45 select-none">
                              {idx + 1}
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>

            {/* RIGHT COLUMN: Memory (Landscape 1000:718) + Deck (Portrait 716:1000) + Waiting Room (Portrait 716:1000) */}
            <div className="flex flex-col items-center gap-3">
              {/* Memory Zone: Official Landscape Card Proportion (196x140) */}
              <div
                onDragOver={allowDrop}
                onDrop={(e) => handleDropOnZone('memory', e)}
                onClick={() => setZoneModal({ zone: { type: 'memory' } })}
                className="relative w-[196px] h-[140px] rounded-[10px] border border-[var(--sp-border-strong)] bg-[var(--sp-surface)]/75 p-2 cursor-pointer hover:border-[var(--sp-accent)] transition-colors flex items-center justify-center"
              >
                <span className="absolute top-1 left-2 text-[10px] font-semibold text-[var(--sp-text-muted)] pointer-events-none">
                  {t('ws.zone.memory')}
                </span>
                <span className="absolute top-1 right-2 sp-num text-[12px] font-bold text-[var(--sp-text-primary)] pointer-events-none">
                  {state.memory.length}
                </span>
                {topMemoryCard && (
                  <PlaytestCardView
                    card={topMemoryCard}
                    orientation={topMemoryCard.cardType === 'CX' ? 'stand' : 'rest'}
                    portraitHeight={148}
                    landscapeWidth={154}
                    onMouseEnter={() => inspectCard(topMemoryCard)}
                  />
                )}
              </div>

              {/* Deck: Official WS Card Back (126x176) + Remaining & CX Count on the Left */}
              <div className="w-full flex items-center justify-end gap-2">
                <div className="flex flex-col items-end gap-1.5 sp-num shrink-0">
                  <div className="px-2 py-1 rounded-[7px] bg-[var(--sp-surface)]/90 border border-[var(--sp-border-strong)] text-right">
                    <div className="text-[9.5px] text-[var(--sp-text-muted)] leading-none">
                      {t('playtest.remaining')}
                    </div>
                    <div className="text-[16px] font-bold text-[var(--sp-text-primary)] leading-tight mt-0.5">
                      {state.deck.length}
                    </div>
                  </div>
                  <div className="px-2 py-1 rounded-[7px] bg-amber-500/12 border border-amber-500/35 text-right">
                    <div className="text-[9.5px] text-amber-700 dark:text-amber-300 leading-none">
                      {t('ws.cardType.short.CX')}
                    </div>
                    <div className="text-[15px] font-bold text-amber-700 dark:text-amber-300 leading-tight mt-0.5">
                      {deckCxCount}
                    </div>
                  </div>
                </div>

                <div
                  onDragOver={allowDrop}
                  onDrop={(e) => handleDropOnZone('deckTop', e)}
                  onClick={() => setZoneModal({ zone: { type: 'deck' } })}
                  title={t('playtest.deckZoneTitle')}
                  className="relative w-[126px] h-[176px] shrink-0 rounded-[8px] border border-[var(--sp-border-strong)] bg-[var(--sp-surface)]/80 overflow-hidden cursor-pointer hover:ring-2 hover:ring-[var(--sp-accent)] shadow-md transition-all"
                >
                  {state.deck.length > 0 ? (
                    <img
                      src="/assets/official-icons/ws-card-back.png"
                      alt={t('playtest.deckCardBackAlt')}
                      draggable={false}
                      className="w-full h-full object-fill block pointer-events-none"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-[11px] text-[var(--sp-text-muted)]">
                      {t('playtest.deckEmpty')}
                    </div>
                  )}
                </div>
              </div>

              {/* Waiting Room: Official Portrait Card Proportion (126x176) + Total & CX Count on the Left */}
              <div className="w-full flex items-center justify-end gap-2">
                <div className="flex flex-col items-end gap-1.5 sp-num shrink-0">
                  <div className="px-2 py-1 rounded-[7px] bg-[var(--sp-surface)]/90 border border-[var(--sp-border-strong)] text-right">
                    <div className="text-[9.5px] text-[var(--sp-text-muted)] leading-none">
                      {t('playtest.total')}
                    </div>
                    <div className="text-[16px] font-bold text-[var(--sp-text-primary)] leading-tight mt-0.5">
                      {state.waitingRoom.length}
                    </div>
                  </div>
                  <div className="px-2 py-1 rounded-[7px] bg-amber-500/12 border border-amber-500/35 text-right">
                    <div className="text-[9.5px] text-amber-700 dark:text-amber-300 leading-none">
                      {t('ws.cardType.short.CX')}
                    </div>
                    <div className="text-[15px] font-bold text-amber-700 dark:text-amber-300 leading-tight mt-0.5">
                      {wrCxCount}
                    </div>
                  </div>
                </div>

                <div
                  onDragOver={allowDrop}
                  onDrop={(e) => handleDropOnZone('waitingRoom', e)}
                  onClick={() => setZoneModal({ zone: { type: 'waitingRoom' } })}
                  className="relative w-[114px] xl:w-[126px] h-[176px] shrink-0 rounded-[10px] border border-[var(--sp-border-strong)] bg-[var(--sp-surface)]/80 pt-5 pb-1.5 px-1.5 cursor-pointer hover:border-[var(--sp-accent)] flex items-center justify-center"
                >
                  <span className="absolute top-1 left-2 right-2 text-[10px] font-semibold text-[var(--sp-text-muted)] pointer-events-none truncate">
                    {t('ws.zone.waitingRoom')}
                  </span>
                  {topWrCard && (
                    <PlaytestCardView
                      card={topWrCard}
                      portraitHeight={isCompactPlaymat ? 132 : 142}
                      landscapeWidth={isCompactPlaymat ? 98 : 110}
                      onMouseEnter={() => inspectCard(topWrCard)}
                    />
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* CONTEXTUAL ACTION BAR FOR SELECTED STAGE CHARACTER */}
          {selectedStageSlot !== null && selectedStageObj && selectedStageCard && (
            <div className="sp-sidebar rounded-[9px] border border-[var(--sp-accent)]/45 px-3 py-2 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11.5px] font-bold text-[var(--sp-accent)]">
                  {getStageSlotLabel(selectedStageSlot, lang)} ·{' '}
                  {selectedStageCard.name.trim() || selectedStageCard.cardNumber}
                </span>

                {/* Attack actions for standing front-row characters */}
                {selectedStageSlot < 3 && selectedStageObj.orientation === 'stand' && !hasInterrupt && (
                  <div className="inline-flex items-center gap-1 bg-[var(--sp-accent-soft)] border border-[var(--sp-accent)]/35 rounded-[6px] px-1.5 py-0.5">
                    <Swords className="w-3.5 h-3.5 text-[var(--sp-accent)]" aria-hidden="true" />
                    {(
                      [
                        { type: 'direct', label: t('playtest.directAttackBtn') },
                        { type: 'front', label: t('playtest.frontAttackBtn') },
                      ] as { type: AttackType; label: string }[]
                    ).map((a) => (
                      <button
                        key={a.type}
                        type="button"
                        onClick={() =>
                          dispatch((s) =>
                            declareAttack(s, selectedStageSlot, a.type, cardsById),
                          )
                        }
                        className="h-[22px] px-2 rounded bg-[var(--sp-accent)] text-[var(--sp-accent-fg)] text-[10.5px] font-semibold cursor-pointer"
                      >
                        {a.label}
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() =>
                        dispatch((s) =>
                          declareAttack(s, selectedStageSlot, 'side', cardsById, {
                            sideOppLevel,
                          }),
                        )
                      }
                      className="h-[22px] px-2 rounded bg-[var(--sp-surface)] border border-[var(--sp-accent)]/40 text-[10.5px] font-medium cursor-pointer"
                    >
                      {t('playtest.sideAttackBtn', { level: sideOppLevel })}
                    </button>
                    <select
                      aria-label={t('playtest.sideOppLevelLabel')}
                      value={sideOppLevel}
                      onChange={(e) => setSideOppLevel(Number(e.target.value))}
                      className="h-[22px] rounded bg-[var(--sp-surface)] border border-[var(--sp-border)] text-[10px] px-1"
                    >
                      {[0, 1, 2, 3].map((lv) => (
                        <option key={lv} value={lv}>
                          {t('playtest.sideOppLevelOption', { level: lv })}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => dispatch((s) => cycleStageOrientation(s, selectedStageSlot))}
                  className="sp-btn h-[24px] px-2 text-[10.5px]"
                >
                  {t('playtest.stateLabel', {
                    state: t(ORIENTATION_LABEL_KEYS[selectedStageObj.orientation]),
                  })}
                </button>

                {/* Turn Power & Soul Modifiers */}
                <div className="inline-flex items-center gap-0.5 bg-[var(--sp-surface-subtle)] border border-[var(--sp-border)] rounded-[6px] px-1 h-[24px] text-[10px]">
                  <span className="text-[var(--sp-text-muted)] px-0.5">
                    {t('playtest.powerShort')}
                  </span>
                  {[-1000, -500, 500, 1000].map((delta) => (
                    <button
                      key={delta}
                      type="button"
                      onClick={() =>
                        dispatch((s) =>
                          updateStageSlot(s, selectedStageSlot, {
                            turnPowerMod: (s.stage[selectedStageSlot]?.turnPowerMod ?? 0) + delta,
                          }),
                        )
                      }
                      className="px-1 h-[18px] rounded hover:bg-[var(--sp-surface-hover)] cursor-pointer sp-num"
                    >
                      {delta > 0 ? `+${delta}` : delta}
                    </button>
                  ))}
                  <span className="text-[var(--sp-text-muted)] pl-1 pr-0.5">
                    {t('playtest.soulLabel')}
                  </span>
                  {[-1, 1].map((delta) => (
                    <button
                      key={delta}
                      type="button"
                      onClick={() =>
                        dispatch((s) =>
                          updateStageSlot(s, selectedStageSlot, {
                            turnSoulMod: (s.stage[selectedStageSlot]?.turnSoulMod ?? 0) + delta,
                          }),
                        )
                      }
                      className="px-1 h-[18px] rounded hover:bg-[var(--sp-surface-hover)] cursor-pointer sp-num"
                    >
                      {delta > 0 ? '+1' : '-1'}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1">
                <button
                  type="button"
                  disabled={hasInterrupt}
                  onClick={() => dispatch((s) => attachTopDeckMarker(s, selectedStageSlot, cardsById))}
                  className="sp-btn h-[24px] px-2 text-[10.5px] disabled:opacity-40"
                >
                  {t('playtest.attachTopMarker')}
                </button>
                {(
                  [
                    { zone: 'waitingRoom', label: t('playtest.moveToWaitingRoom') },
                    { zone: 'hand', label: t('playtest.moveToHand') },
                    { zone: 'stock', label: t('playtest.moveToStock') },
                    { zone: 'memory', label: t('playtest.moveToMemory') },
                    { zone: 'clock', label: t('playtest.moveToClock') },
                  ] as const
                ).map((m) => (
                  <button
                    key={m.zone}
                    type="button"
                    onClick={() => {
                      dispatch((s) =>
                        moveCard(s, selectedStageObj.instanceId, { zone: m.zone }, cardsById),
                      );
                      setSelectedStageSlot(null);
                    }}
                    className="sp-btn h-[24px] px-2 text-[10.5px]"
                  >
                    {m.label}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setSelectedStageSlot(null)}
                  className="sp-btn h-[24px] w-[24px] inline-flex items-center justify-center"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            </div>
          )}

          {/* CONTEXTUAL ACTION BAR FOR SELECTED HAND CARD */}
          {selectedHandId && selectedHandCard && state.phase !== 'mulligan' && (
            <div className="sp-sidebar rounded-[9px] border border-[var(--sp-accent)]/45 px-3 py-2 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11.5px] font-bold text-[var(--sp-accent)]">
                  {t('ws.zone.hand')} · {selectedHandCard.name.trim() || selectedHandCard.cardNumber}
                </span>

                {state.phase === 'clock' && !state.clockedThisTurn && (
                  <button
                    type="button"
                    disabled={hasInterrupt}
                    onClick={() => {
                      dispatch((s) => clockCardFromHand(s, selectedHandId, cardsById));
                      setSelectedHandId(null);
                    }}
                    className="sp-btn-primary h-[25px] px-2.5 text-[11px] disabled:opacity-40"
                  >
                    {t('playtest.clockAndDraw2')}
                  </button>
                )}

                {selectedHandCard.cardType === 'CH' && (
                  <div className="inline-flex items-center gap-1">
                    <span className="text-[10.5px] text-[var(--sp-text-muted)]">
                      {t('playtest.playToStageLabel')}
                    </span>
                    {[0, 1, 2, 3, 4].map((slotIdx) => (
                      <button
                        key={slotIdx}
                        type="button"
                        onClick={() => tryPlayHandToStage(selectedHandId, slotIdx)}
                        className="sp-btn h-[24px] px-2 text-[10.5px] font-medium"
                      >
                        {getStageSlotLabel(slotIdx, lang)}
                      </button>
                    ))}
                  </div>
                )}

                {selectedHandCard.cardType === 'EV' && (
                  <>
                    <button
                      type="button"
                      onClick={() => tryPlayHandEvent(selectedHandId, false)}
                      className="sp-btn-primary h-[25px] px-2.5 text-[11px]"
                    >
                      {t('playtest.playEventWr')}
                    </button>
                    <button
                      type="button"
                      onClick={() => tryPlayHandEvent(selectedHandId, true)}
                      className="sp-btn h-[25px] px-2.5 text-[11px]"
                    >
                      {t('playtest.playEventMem')}
                    </button>
                  </>
                )}

                {selectedHandCard.cardType === 'CX' && (
                  <button
                    type="button"
                    onClick={() => tryPlayHandClimax(selectedHandId)}
                    className="sp-btn-primary h-[25px] px-2.5 text-[11px]"
                  >
                    {t('playtest.playClimaxBtn')}
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-1">
                {(
                  [
                    { zone: 'waitingRoom', label: t('playtest.discard') },
                    { zone: 'clock', label: t('playtest.moveToClock') },
                    { zone: 'stock', label: t('playtest.moveToStock') },
                    { zone: 'memory', label: t('playtest.moveToMemory') },
                    { zone: 'deckTop', label: t('playtest.toDeckTop') },
                    { zone: 'deckBottom', label: t('playtest.toDeckBottom') },
                  ] as const
                ).map((m) => (
                  <button
                    key={m.zone}
                    type="button"
                    onClick={() => {
                      dispatch((s) => moveCard(s, selectedHandId, { zone: m.zone }, cardsById));
                      setSelectedHandId(null);
                    }}
                    className="sp-btn h-[24px] px-2 text-[10.5px]"
                  >
                    {m.label}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setSelectedHandId(null)}
                  className="sp-btn h-[24px] w-[24px] inline-flex items-center justify-center"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            </div>
          )}
        </div>

        {/* CONTEXTUAL BANNERS (Displayed right above Hand Tray so Playmat never jumps) */}
        {state.gameOver && (
          <div className="mx-3 mb-2 px-3.5 py-2 rounded-[8px] bg-[var(--sp-danger-soft)] border border-[var(--sp-danger)]/40 flex items-center justify-between gap-2 shrink-0">
            <span className="text-[12px] font-semibold text-[var(--sp-danger)] inline-flex items-center gap-1.5">
              <ShieldAlert className="w-4 h-4 shrink-0" aria-hidden="true" />
              {t('playtest.gameOverBanner')}
            </span>
            <button
              type="button"
              onClick={() => handleRestart()}
              className="sp-btn h-[25px] px-2.5 text-[11px] shrink-0"
            >
              {t('playtest.restartBtn')}
            </button>
          </div>
        )}

        {state.phase === 'mulligan' && (
          <div className="mx-3 mb-2 px-3.5 py-2 rounded-[9px] bg-[var(--sp-accent-soft)] border border-[var(--sp-accent)]/40 flex flex-wrap items-center justify-between gap-2 shrink-0">
            <div className="text-[12px] text-[var(--sp-text-primary)]">
              <strong className="text-[var(--sp-accent)]">{t('playtest.mulliganTitle')}</strong>{' '}
              {t('playtest.mulliganDescPre')}
              <strong>{mulliganSelected.size}</strong>
              {t('playtest.mulliganDescPost')}
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  dispatch((s) => submitMulligan(s, Array.from(mulliganSelected), cardsById));
                  setMulliganSelected(new Set());
                }}
                className="sp-btn-primary h-[26px] px-3 text-[11.5px] inline-flex items-center gap-1"
              >
                <Check className="w-3.5 h-3.5" aria-hidden="true" />
                <span>
                  {mulliganSelected.size > 0
                    ? t('playtest.mulliganSubmit', { count: mulliganSelected.size })
                    : t('playtest.keepAllHand')}
                </span>
              </button>
            </div>
          </div>
        )}

        {/* Pending Level Up (Choose 1 of bottom 7 clock cards) */}
        {state.pendingLevelUp && (
          <div className="mx-3 mb-2 p-3 rounded-[10px] bg-amber-500/12 border border-amber-500/50 shadow-md space-y-2 shrink-0">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[12.5px] font-bold text-amber-700 dark:text-amber-300">
                {t('playtest.levelUpBanner', { level: state.level.length + 1 })}
              </span>
            </div>
            <div className="flex items-center gap-2.5 overflow-x-auto pb-1">
              {state.clock.slice(0, 7).map((id, idx) => {
                const card = getCardForInstance(state, id, cardsById);
                if (!card) return null;
                return (
                  <div key={id} className="shrink-0 flex flex-col items-center gap-1">
                    <PlaytestCardView
                      card={card}
                      highlighted
                      portraitHeight={96}
                      landscapeWidth={106}
                      badgeText={`#${idx + 1} ${getColorLabel(card.color, lang)}`}
                      badgeTone="warn"
                      onMouseEnter={() => inspectCard(card)}
                      onClick={() => dispatch((s) => resolveLevelUp(s, id, cardsById))}
                    />
                    <span className="text-[10px] text-[var(--sp-text-secondary)] max-w-[82px] truncate">
                      {card.name.trim() || card.cardNumber}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Pending Damage Check */}
        {state.pendingDamage && (
          <div
            className={`mx-3 mb-2 p-3 rounded-[10px] border shadow-md space-y-2 shrink-0 ${
              state.pendingDamage.cancelled
                ? 'bg-emerald-500/12 border-emerald-500/45'
                : 'bg-[var(--sp-danger-soft)] border-[var(--sp-danger)]/45'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Sparkles
                  className={`w-4 h-4 ${
                    state.pendingDamage.cancelled ? 'text-emerald-500' : 'text-[var(--sp-danger)]'
                  }`}
                  aria-hidden="true"
                />
                <span className="text-[12.5px] font-bold text-[var(--sp-text-primary)]">
                  {state.pendingDamage.label}:{' '}
                  {state.pendingDamage.cancelled
                    ? t('playtest.damageCancelled', {
                        count: state.pendingDamage.flipped.length,
                      })
                    : t('playtest.damageUncancelled', {
                        count: state.pendingDamage.flipped.length,
                      })}
                </span>
                {state.pendingRefreshPenalty > 0 && (
                  <span className="px-2 py-0.5 rounded-full text-[10.5px] font-semibold bg-amber-500/20 text-amber-700 dark:text-amber-300">
                    {t('playtest.refreshPenaltyTag', { count: state.pendingRefreshPenalty })}
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={() => dispatch((s) => resolvePendingDamage(s, cardsById))}
                className="sp-btn-primary h-[27px] px-3 text-[11.5px]"
              >
                {t('playtest.confirmResolve')}
              </button>
            </div>

            <div className="flex items-center gap-2.5 overflow-x-auto pb-0.5">
              {state.pendingDamage.flipped.map((id, idx) => {
                const card = getCardForInstance(state, id, cardsById);
                if (!card) return null;
                const isCx = card.cardType === 'CX';
                return (
                  <PlaytestCardView
                    key={id}
                    card={card}
                    highlighted={isCx}
                    portraitHeight={96}
                    landscapeWidth={104}
                    badgeText={
                      isCx
                        ? t('playtest.damageCancelBadge')
                        : t('playtest.damageFlipBadge', { index: idx + 1 })
                    }
                    badgeTone={isCx ? 'success' : 'danger'}
                    onMouseEnter={() => inspectCard(card)}
                    onClick={() => inspectCard(card)}
                  />
                );
              })}
            </div>
          </div>
        )}

        {/* Pending Trigger Check */}
        {state.pendingTrigger && (
          <div className="mx-3 mb-2 p-3 rounded-[10px] bg-[var(--sp-accent-soft)] border border-[var(--sp-accent)]/45 shadow-md flex flex-wrap items-center justify-between gap-3 shrink-0">
            <div className="flex items-center gap-3 min-w-0">
              {(() => {
                const tc = getCardForInstance(state, state.pendingTrigger.cardInstanceId, cardsById);
                if (!tc) return null;
                return (
                  <PlaytestCardView
                    card={tc}
                    portraitHeight={92}
                    landscapeWidth={100}
                    badgeText={t('playtest.triggerCheckBadge')}
                    badgeTone="accent"
                    onMouseEnter={() => inspectCard(tc)}
                    onClick={() => inspectCard(tc)}
                  />
                );
              })()}
              <div className="space-y-1 min-w-0">
                <div className="text-[12.5px] font-bold text-[var(--sp-text-primary)] flex flex-wrap items-center gap-2">
                  <span>
                    {t('playtest.triggerCheckPrefix')}
                    {state.pendingTrigger.triggers.length > 0
                      ? state.pendingTrigger.triggers
                          .map((tr) => t(TRIGGER_DESC_KEYS[tr]))
                          .join(' + ')
                      : t('playtest.noTriggerIcons')}
                  </span>
                  <span className="sp-num px-2 py-0.5 rounded bg-amber-500/20 text-amber-700 dark:text-amber-300 text-[11px]">
                    {t('playtest.attackTotalSoul', {
                      total:
                        state.pendingTrigger.baseSoul + state.pendingTrigger.triggerSoulBonus,
                    })}
                    {state.pendingTrigger.triggerSoulBonus > 0
                      ? ` ${t('playtest.attackSoulDetail', {
                          base: state.pendingTrigger.baseSoul,
                          bonus: state.pendingTrigger.triggerSoulBonus,
                        })}`
                      : ''}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {triggerActionButtons?.map((act) => (
                    <button
                      key={act.label}
                      type="button"
                      onClick={act.onClick}
                      className="sp-btn h-[25px] px-2.5 text-[11px] font-medium border-[var(--sp-accent)]/50"
                    >
                      {act.label}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => dispatch((s) => resolvePendingTrigger(s, 'stock', cardsById))}
                    className="sp-btn-primary h-[26px] px-3 text-[11.5px]"
                  >
                    {t('playtest.triggerToStockDone')}
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Top Deck Peek Strip (Draggable back to Deck / Waiting Room / Hand etc.) */}
        {state.topDeckPeek && state.topDeckPeek.cardInstanceIds.length > 0 && (
          <div className="mx-3 mb-2 px-3 py-2 rounded-[10px] bg-[var(--sp-accent-soft)] border border-[var(--sp-accent)]/45 shadow-md flex flex-wrap items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-3 overflow-x-auto py-0.5">
              <div className="flex flex-col gap-1 shrink-0">
                <span className="text-[11.5px] font-bold text-[var(--sp-accent)] inline-flex items-center gap-1">
                  <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>
                    {t('playtest.peekStripTitle', {
                      count: state.topDeckPeek.cardInstanceIds.length,
                    })}
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() => dispatch((s) => peekTopOne(s, cardsById))}
                  className="sp-btn h-[22px] px-2 text-[10px]"
                >
                  {t('playtest.peekOneMore')}
                </button>
              </div>

              <div className="flex items-center gap-2.5">
                {state.topDeckPeek.cardInstanceIds.map((id) => {
                  const card = getCardForInstance(state, id, cardsById);
                  if (!card) return null;
                  return (
                    <div
                      key={id}
                      className="flex flex-col items-center gap-1 p-1.5 rounded-[8px] bg-[var(--sp-surface)] border border-[var(--sp-border-strong)] shrink-0"
                    >
                      <PlaytestCardView
                        card={card}
                        portraitHeight={84}
                        landscapeWidth={94}
                        draggable
                        onMouseEnter={() => inspectCard(card)}
                        onClick={() => inspectCard(card)}
                        onDragStart={(e) => {
                          e.dataTransfer.setData(
                            DRAG_MIME,
                            JSON.stringify({ source: 'peek', instanceId: id } satisfies DragPayload),
                          );
                        }}
                      />
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() =>
                            dispatch((s) => moveCard(s, id, { zone: 'deckTop' }, cardsById))
                          }
                          className="sp-btn h-[20px] px-1.5 text-[10px]"
                        >
                          {t('playtest.toTopShort')}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            dispatch((s) => moveCard(s, id, { zone: 'waitingRoom' }, cardsById))
                          }
                          className="sp-btn h-[20px] px-1.5 text-[10px]"
                        >
                          {t('playtest.dest.waitingRoom')}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() =>
                  dispatch((s) => {
                    let cur = s;
                    const ids = [...(cur.topDeckPeek?.cardInstanceIds ?? [])].reverse();
                    for (const id of ids) {
                      cur = moveCard(cur, id, { zone: 'deckTop' }, cardsById);
                    }
                    return cur;
                  })
                }
                className="sp-btn h-[24px] px-2 text-[10.5px]"
              >
                {t('playtest.allToTop')}
              </button>
              <button
                type="button"
                onClick={() =>
                  dispatch((s) => {
                    let cur = s;
                    const ids = [...(cur.topDeckPeek?.cardInstanceIds ?? [])];
                    for (const id of ids) {
                      cur = moveCard(cur, id, { zone: 'waitingRoom' }, cardsById);
                    }
                    return cur;
                  })
                }
                className="sp-btn h-[24px] px-2 text-[10.5px]"
              >
                {t('playtest.allToWaitingRoom')}
              </button>
            </div>
          </div>
        )}

        {/* Brainstorm Result Strip */}
        {state.lastBrainstorm && !hasInterrupt && (
          <div className="mx-3 mb-2 px-3 py-2 rounded-[9px] bg-[var(--sp-surface)] border border-[var(--sp-border-strong)] shadow-sm flex flex-wrap items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2.5 overflow-x-auto">
              <span
                className={`sp-num px-2 py-0.5 rounded-[6px] text-[12px] font-bold shrink-0 ${
                  state.lastBrainstorm.cxCount > 0
                    ? 'bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-500/40'
                    : 'bg-[var(--sp-surface-subtle)] text-[var(--sp-text-secondary)] border border-[var(--sp-border)]'
                }`}
              >
                {t('playtest.brainstormStrip', {
                  total: state.lastBrainstorm.cardInstanceIds.length,
                  hits: state.lastBrainstorm.cxCount,
                })}
              </span>
              <div className="flex items-center gap-1.5">
                {state.lastBrainstorm.cardInstanceIds.map((id) => {
                  const card = getCardForInstance(state, id, cardsById);
                  if (!card) return null;
                  const isCx = card.cardType === 'CX';
                  return (
                    <PlaytestCardView
                      key={id}
                      card={card}
                      portraitHeight={56}
                      landscapeWidth={68}
                      highlighted={isCx}
                      badgeText={isCx ? t('ws.cardType.short.CX') : undefined}
                      badgeTone="warn"
                      onMouseEnter={() => inspectCard(card)}
                      onClick={() => inspectCard(card)}
                    />
                  );
                })}
              </div>
            </div>
            <button
              type="button"
              onClick={() => dispatch((s) => clearLastBrainstorm(s))}
              className="sp-btn h-[24px] w-[24px] inline-flex items-center justify-center shrink-0"
              aria-label={t('playtest.closeBrainstormLabel')}
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Soft Requirement Force-Play Banner */}
        {forceConfirm && (
          <div className="mx-3 mb-2 px-3.5 py-2 rounded-[8px] bg-amber-500/15 border border-amber-500/45 flex flex-wrap items-center justify-between gap-2 shrink-0">
            <div className="text-[12px] text-[var(--sp-text-primary)]">
              <strong className="text-amber-700 dark:text-amber-300">
                {t('playtest.ruleNoticeTitle')}
              </strong>{' '}
              {t('playtest.ruleNoticeBody', {
                name: forceConfirm.cardName,
                reasons: forceConfirm.reasons.join(lang === 'en' ? '; ' : '、'),
              })}
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={confirmForcePlay}
                className="sp-btn-primary h-[25px] px-3 text-[11px]"
              >
                {t('playtest.forcePlayBtn')}
              </button>
              <button
                type="button"
                onClick={() => setForceConfirm(null)}
                className="sp-btn h-[25px] px-2 text-[11px]"
              >
                {t('common.cancel')}
              </button>
            </div>
          </div>
        )}

        {/* End Phase Hand Limit Hint */}
        {state.phase === 'end' && state.hand.length > 7 && (
          <div className="mx-3 mb-1.5 px-3 py-1.5 rounded-[7px] bg-amber-500/12 border border-amber-500/35 text-[11.5px] text-amber-700 dark:text-amber-300 shrink-0">
            {t('playtest.endPhaseHandLimit', {
              count: state.hand.length,
              excess: state.hand.length - 7,
            })}
          </div>
        )}

        {/* Going First Turn 1 Attack Hint */}
        {state.goingFirst && state.turnNumber === 1 && state.phase === 'attack' && state.attacksThisTurn >= 1 && (
          <div className="mx-3 mb-1.5 px-3 py-1.5 rounded-[7px] bg-amber-500/12 border border-amber-500/35 text-[11px] text-amber-700 dark:text-amber-300 shrink-0">
            {t('playtest.goingFirstAttackHint', { count: state.attacksThisTurn })}
          </div>
        )}

        {/* BOTTOM HAND TRAY */}
        <div
          onDragOver={allowDrop}
          onDrop={(e) => handleDropOnZone('hand', e)}
          className="sp-sidebar border-t border-[var(--sp-border)] px-3.5 py-2 shrink-0"
        >
          <div className="flex items-center justify-between mb-1.5">
            <div className="flex items-center gap-2">
              <Layers className="w-3.5 h-3.5 text-[var(--sp-accent)]" aria-hidden="true" />
              <span className="text-[11.5px] font-semibold text-[var(--sp-text-primary)]">
                {t('ws.zone.hand')}{' '}
                <span className="sp-num text-[var(--sp-accent)]">({state.hand.length})</span>
              </span>
            </div>
          </div>

          <div className="flex items-end gap-2 overflow-x-auto pb-1 min-h-[116px]">
            {state.hand.map((id) => {
                const card = getCardForInstance(state, id, cardsById);
                if (!card) return null;
                const isMulliganMarked =
                  state.phase === 'mulligan' && mulliganSelected.has(id);
                const isSelected = selectedHandId === id;
                const req =
                  state.phase !== 'mulligan'
                    ? checkPlayRequirement(state, id, cardsById, lang)
                    : null;

                return (
                  <div
                    key={id}
                    className={`shrink-0 transition-transform duration-120 ${
                      isSelected || isMulliganMarked ? '-translate-y-2' : 'hover:-translate-y-1.5'
                    }`}
                  >
                    <PlaytestCardView
                      card={card}
                      portraitHeight={110}
                      landscapeWidth={120}
                      selected={isSelected}
                      dangerRing={isMulliganMarked}
                      highlighted={Boolean(
                        !isSelected &&
                          state.phase === 'main' &&
                          card.cardType === 'CH' &&
                          req?.ok,
                      )}
                      badgeText={isMulliganMarked ? t('playtest.mulliganMarkedBadge') : undefined}
                      badgeTone={isMulliganMarked ? 'danger' : 'default'}
                      draggable={state.phase !== 'mulligan'}
                      onMouseEnter={() => inspectCard(card)}
                      onClick={() => handleHandCardClick(id)}
                      onDragStart={(e) => {
                        e.dataTransfer.setData(
                          DRAG_MIME,
                          JSON.stringify({ source: 'hand', instanceId: id } satisfies DragPayload),
                        );
                      }}
                    />
                  </div>
                );
              })}
          </div>
        </div>
      </section>

      {/* ZONE INSPECTOR / SEARCH MODAL */}
      {zoneModal && (
        <PlaytestZoneModal
          zone={zoneModal.zone}
          state={state}
          cardsById={cardsById}
          initialFilter={zoneModal.initialFilter}
          onInspectCard={inspectCard}
          onMoveCard={(instanceId: string, dest: MoveDestination) => {
            dispatch((s) => moveCard(s, instanceId, dest, cardsById));
          }}
          onClose={(shuffleAfter) => {
            if (shuffleAfter) {
              dispatch((s) => shuffleDeck(s));
            }
            setZoneModal(null);
          }}
        />
      )}
    </div>
  );
});
