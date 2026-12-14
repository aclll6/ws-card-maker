import {
  AlertTriangle,
  ArrowUpDown,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Edit3,
  Filter,
  Layers,
  LayoutGrid,
  Play,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  lazy,
  memo,
  Suspense,
  useEffect,
  useMemo,
  useState,
  type ComponentType,
  type DragEvent,
} from 'react';
import { getLocaleCode, useI18n, type TranslationKey } from '../../i18n';
import type {
  CardColor,
  CardType,
  TriggerType,
  WSCardData,
  WSDeck,
  WSSetPreset,
} from '../../types/card';
import {
  hydrateThumbnailCacheFromServer,
  pauseThumbnailQueue,
  resumeThumbnailQueue,
} from '../../utils/cardThumbnailCache';
import {
  buildCardMap,
  getCardCountInDeck,
  getCopyLimitGroupKey,
  validateDeck,
  WS_DECK_REQUIRED_CLIMAX,
  WS_DECK_TARGET_NON_CLIMAX,
  WS_DECK_TARGET_TOTAL,
  WS_DEFAULT_COPY_LIMIT,
} from '../../utils/deckRules';
import { LANDSCAPE_WIDTH, PORTRAIT_WIDTH, WSCardCanvas } from '../canvas/WSCardCanvas';
import { DeckCardTile } from './DeckCardTile';

export interface DeckBuilderWorkspaceProps {
  cards: WSCardData[];
  presets: WSSetPreset[];
  activeDeck: WSDeck | null;
  playtestOpen: boolean;
  onPlaytestOpenChange: (open: boolean) => void;
  onCreateDeck: () => void;
  onAddCardToDeck: (cardId: string) => void;
  onRemoveCardFromDeck: (cardId: string) => void;
  onSortDeck: () => void;
  onClearDeck: () => void;
  onEditCardInMaker: (cardId: string) => void;
  onUpdateCard: (cardId: string, patch: Partial<WSCardData>) => void;
}

const COLOR_META: { value: CardColor; labelKey: TranslationKey; hex: string }[] = [
  { value: 'yellow', labelKey: 'ws.color.yellow', hex: '#eab308' },
  { value: 'green', labelKey: 'ws.color.green', hex: '#22c55e' },
  { value: 'red', labelKey: 'ws.color.red', hex: '#ef4444' },
  { value: 'blue', labelKey: 'ws.color.blue', hex: '#3b82f6' },
];

const TRIGGER_META: { value: TriggerType; labelKey: TranslationKey; icon: string }[] = [
  { value: 'soul', labelKey: 'ws.trigger.soul', icon: 'soul.png' },
  { value: 'door', labelKey: 'ws.trigger.door', icon: 'door.png' },
  { value: 'gate', labelKey: 'ws.trigger.gate', icon: 'gate.png' },
  { value: 'book', labelKey: 'ws.trigger.book', icon: 'book.png' },
  { value: 'bag', labelKey: 'ws.trigger.bag', icon: 'goldbag.png' },
  { value: 'wind', labelKey: 'ws.trigger.wind', icon: 'bounce.png' },
  { value: 'shot', labelKey: 'ws.trigger.shot', icon: 'shot.png' },
  { value: 'treasure', labelKey: 'ws.trigger.treasure', icon: 'goldbar.png' },
  { value: 'standby', labelKey: 'ws.trigger.standby', icon: 'standby.png' },
  { value: 'choice', labelKey: 'ws.trigger.choice', icon: 'choice.png' },
  { value: 'chance', labelKey: 'ws.trigger.chance', icon: 'chance.png' },
  { value: 'discovery', labelKey: 'ws.trigger.discovery', icon: 'discover.png' },
  { value: 'focus', labelKey: 'ws.trigger.focus', icon: 'focus.png' },
  { value: 'recover', labelKey: 'ws.trigger.recover', icon: 'recover.png' },
];

const CARD_TYPE_LABEL_KEYS: Record<CardType, TranslationKey> = {
  CH: 'ws.cardType.CH',
  EV: 'ws.cardType.EV',
  CX: 'ws.cardType.CX',
};

type DeckViewMode = 'expanded' | 'stacked';

interface LazyPlaytestWorkspaceProps {
  cards: WSCardData[];
  activeDeck: WSDeck;
  onExit: () => void;
  onEditCardInMaker: (cardId: string) => void;
}

const playtestModules = import.meta.glob<{
  PlaytestWorkspace: ComponentType<LazyPlaytestWorkspaceProps>;
}>('../playtest/PlaytestWorkspace.tsx');
const playtestLoader = Object.values(playtestModules)[0] ?? null;
const LazyPlaytestWorkspace = playtestLoader
  ? lazy(() => playtestLoader().then((m) => ({ default: m.PlaytestWorkspace })))
  : null;

export const DeckBuilderWorkspace = memo(function DeckBuilderWorkspace({
  cards,
  presets,
  activeDeck,
  playtestOpen,
  onPlaytestOpenChange,
  onCreateDeck,
  onAddCardToDeck,
  onRemoveCardFromDeck,
  onSortDeck,
  onClearDeck,
  onEditCardInMaker,
  onUpdateCard,
}: DeckBuilderWorkspaceProps) {
  const { lang, t } = useI18n();
  const cardsById = useMemo(() => buildCardMap(cards), [cards]);

  // Left detail pane pinned card
  const [inspectedCardId, setInspectedCardId] = useState<string>(
    () => activeDeck?.entries[0]?.cardId ?? cards[0]?.id ?? '',
  );
  const [showAdvancedRules, setShowAdvancedRules] = useState(false);

  // Center deck display state
  const [viewMode, setViewMode] = useState<DeckViewMode>('expanded');
  const [confirmClear, setConfirmClear] = useState(false);
  const [deckDragOver, setDeckDragOver] = useState(false);
  const [poolDragOver, setPoolDragOver] = useState(false);

  // Right card pool filter state
  const [searchQuery, setSearchQuery] = useState('');
  const [seriesFilter, setSeriesFilter] = useState<string>('all');
  const [typeFilter, setTypeFilter] = useState<'all' | CardType>('all');
  const [colorFilter, setColorFilter] = useState<CardColor[]>([]);
  const [levelFilter, setLevelFilter] = useState<number[]>([]);
  const [triggerFilter, setTriggerFilter] = useState<TriggerType[]>([]);
  const [traitFilter, setTraitFilter] = useState<string>('');
  const [showMoreFilters, setShowMoreFilters] = useState(false);

  // Keep thumbnail render queue active while Deck Builder is mounted (independent of card edits)
  useEffect(() => {
    resumeThumbnailQueue();
    return () => {
      pauseThumbnailQueue();
    };
  }, []);

  // Hydrate persistent portable thumbnails once from disk
  useEffect(() => {
    void hydrateThumbnailCacheFromServer(cards);
  }, [cards]);

  // Keep inspected card valid when cards change
  const inspectedCard = useMemo(() => {
    if (inspectedCardId && cardsById.has(inspectedCardId)) {
      return cardsById.get(inspectedCardId) ?? null;
    }
    const firstDeckId = activeDeck?.entries[0]?.cardId;
    if (firstDeckId && cardsById.has(firstDeckId)) {
      return cardsById.get(firstDeckId) ?? null;
    }
    return cards[0] ?? null;
  }, [inspectedCardId, cardsById, activeDeck, cards]);

  // Reset two-step clear confirmation when switching decks
  useEffect(() => {
    setConfirmClear(false);
  }, [activeDeck?.id]);

  // Deck validation & analytics
  const validation = useMemo(
    () => validateDeck(activeDeck ?? { entries: [] }, cardsById),
    [activeDeck, cardsById],
  );

  // Split deck entries into Role/Event vs Climax
  const { nonClimaxEntries, climaxEntries } = useMemo(() => {
    const nonCx: { card: WSCardData; count: number }[] = [];
    const cx: { card: WSCardData; count: number }[] = [];
    if (!activeDeck) return { nonClimaxEntries: nonCx, climaxEntries: cx };
    for (const entry of activeDeck.entries) {
      const card = cardsById.get(entry.cardId);
      if (!card || entry.count <= 0) continue;
      if (card.cardType === 'CX') cx.push({ card, count: entry.count });
      else nonCx.push({ card, count: entry.count });
    }
    return { nonClimaxEntries: nonCx, climaxEntries: cx };
  }, [activeDeck, cardsById]);

  // Collect distinct traits in the active series scope for quick trait filter
  const availableTraits = useMemo(() => {
    const presetIds = new Set(presets.map((p) => p.id));
    const set = new Set<string>();
    for (const c of cards) {
      if (seriesFilter !== 'all') {
        if (seriesFilter === '__ungrouped__') {
          if (c.presetId && presetIds.has(c.presetId)) continue;
        } else if (c.presetId !== seriesFilter) {
          continue;
        }
      }
      for (const t of c.traits) {
        const clean = t.trim();
        if (clean) set.add(clean);
      }
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, getLocaleCode(lang)));
  }, [cards, presets, seriesFilter, lang]);

  const hasActiveFilters =
    searchQuery.trim().length > 0 ||
    seriesFilter !== 'all' ||
    typeFilter !== 'all' ||
    colorFilter.length > 0 ||
    levelFilter.length > 0 ||
    triggerFilter.length > 0 ||
    traitFilter.length > 0;

  const resetFilters = () => {
    setSearchQuery('');
    setSeriesFilter('all');
    setTypeFilter('all');
    setColorFilter([]);
    setLevelFilter([]);
    setTriggerFilter([]);
    setTraitFilter('');
  };

  // Filtered card pool (split into portrait CH/EV + landscape CX for clean aspect alignment)
  const { filteredPortraitPool, filteredClimaxPool, filteredTotalCount } = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const presetIds = new Set(presets.map((p) => p.id));
    const portrait: WSCardData[] = [];
    const climax: WSCardData[] = [];

    for (const card of cards) {
      if (seriesFilter !== 'all') {
        if (seriesFilter === '__ungrouped__') {
          if (card.presetId && presetIds.has(card.presetId)) continue;
        } else if (card.presetId !== seriesFilter) {
          continue;
        }
      }
      if (typeFilter !== 'all' && card.cardType !== typeFilter) continue;
      if (colorFilter.length > 0 && !colorFilter.includes(card.color)) continue;
      if (levelFilter.length > 0) {
        if (card.cardType === 'CX' || !levelFilter.includes(card.level)) continue;
      }
      if (triggerFilter.length > 0) {
        const matchesPrimary = triggerFilter.includes(card.trigger);
        const matchesSecondary = Boolean(
          card.cardType === 'CX' &&
            card.secondaryTrigger &&
            triggerFilter.includes(card.secondaryTrigger),
        );
        if (!matchesPrimary && !matchesSecondary) continue;
      }
      if (traitFilter && !card.traits.some((t) => t.trim() === traitFilter)) continue;
      if (q) {
        const hay = [
          card.name,
          card.cardNumber,
          card.effectText,
          card.rarity,
          ...card.traits,
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) continue;
      }

      if (card.cardType === 'CX') climax.push(card);
      else portrait.push(card);
    }

    return {
      filteredPortraitPool: portrait,
      filteredClimaxPool: climax,
      filteredTotalCount: portrait.length + climax.length,
    };
  }, [
    cards,
    presets,
    searchQuery,
    seriesFilter,
    typeFilter,
    colorFilter,
    levelFilter,
    triggerFilter,
    traitFilter,
  ]);

  const toggleColor = (c: CardColor) => {
    setColorFilter((prev) => (prev.includes(c) ? prev.filter((x) => x !== c) : [...prev, c]));
  };

  const toggleLevel = (lv: number) => {
    setLevelFilter((prev) => (prev.includes(lv) ? prev.filter((x) => x !== lv) : [...prev, lv]));
  };

  const toggleTrigger = (tr: TriggerType) => {
    setTriggerFilter((prev) =>
      prev.includes(tr) ? prev.filter((x) => x !== tr) : [...prev, tr],
    );
  };

  const parseDragPayload = (
    e: DragEvent,
  ): { cardId: string; source: 'deck' | 'pool' } | null => {
    const raw = e.dataTransfer.getData('application/x-ws-deck-card');
    if (!raw) return null;
    try {
      const parsed = JSON.parse(raw) as { cardId?: string; source?: string };
      if (
        typeof parsed.cardId === 'string' &&
        (parsed.source === 'deck' || parsed.source === 'pool')
      ) {
        return { cardId: parsed.cardId, source: parsed.source };
      }
    } catch {
      return null;
    }
    return null;
  };

  const handleDeckDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDeckDragOver(false);
    const payload = parseDragPayload(e);
    if (payload && payload.source === 'pool') {
      onAddCardToDeck(payload.cardId);
    }
  };

  const handlePoolDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setPoolDragOver(false);
    const payload = parseDragPayload(e);
    if (payload && payload.source === 'deck') {
      onRemoveCardFromDeck(payload.cardId);
    }
  };

  const inspectedCountInDeck =
    activeDeck && inspectedCard ? getCardCountInDeck(activeDeck, inspectedCard.id) : 0;

  const activeTriggerStats = TRIGGER_META.filter(
    (tm) => (validation.triggerCounts[tm.value] ?? 0) > 0,
  );
  const maxLevelCount = Math.max(
    1,
    validation.levelCounts[0],
    validation.levelCounts[1],
    validation.levelCounts[2],
    validation.levelCounts[3],
  );

  const previewScale = inspectedCard
    ? inspectedCard.cardType === 'CX'
      ? 274 / LANDSCAPE_WIDTH
      : 242 / PORTRAIT_WIDTH
    : 0.34;

  const climaxDiff = validation.climaxCount - WS_DECK_REQUIRED_CLIMAX;
  const climaxStatusText =
    climaxDiff === 0
      ? t('deck.climaxStatusExact', {
          count: validation.climaxCount,
          target: WS_DECK_REQUIRED_CLIMAX,
        })
      : climaxDiff < 0
        ? t('deck.climaxStatusMissing', {
            count: validation.climaxCount,
            target: WS_DECK_REQUIRED_CLIMAX,
            diff: -climaxDiff,
          })
        : t('deck.climaxStatusOver', {
            count: validation.climaxCount,
            target: WS_DECK_REQUIRED_CLIMAX,
            diff: climaxDiff,
          });

  if (playtestOpen && LazyPlaytestWorkspace && activeDeck && validation.totalCount >= 5) {
    return (
      <Suspense
        fallback={
          <div className="flex-1 flex items-center justify-center text-[12.5px] text-[var(--sp-text-muted)]">
            {t('deck.loadingPlaytest')}
          </div>
        }
      >
        <LazyPlaytestWorkspace
          cards={cards}
          activeDeck={activeDeck}
          onExit={() => onPlaytestOpenChange(false)}
          onEditCardInMaker={onEditCardInMaker}
        />
      </Suspense>
    );
  }

  return (
    <div className="flex-1 min-h-0 flex overflow-hidden select-none">
      {/* LEFT PANE: Inspected Card Detail Preview */}
      <aside
        aria-label={t('deck.detailPaneLabel')}
        className="sp-sidebar w-[308px] shrink-0 h-full border-r border-[var(--sp-border)] flex flex-col overflow-hidden"
      >
        {inspectedCard ? (
          <div className="flex-1 min-h-0 overflow-y-auto sp-scroll p-3.5 space-y-3">
            {/* Live HD Card Preview */}
            <div className="flex items-center justify-center py-2 px-1 rounded-[10px] bg-[var(--sp-stage-bg)] border border-[var(--sp-border)]">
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

            {/* Card Identity & Stats */}
            <div className="space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <h2 className="text-[14px] font-semibold text-[var(--sp-text-primary)] leading-snug break-words">
                    {inspectedCard.name || t('common.unnamedCard')}
                  </h2>
                  <p className="sp-num text-[11px] text-[var(--sp-text-muted)] mt-0.5">
                    {inspectedCard.cardNumber || t('common.noCardNumber')} · {inspectedCard.rarity || '-'}
                  </p>
                </div>
                {activeDeck && (
                  <span className="sp-num shrink-0 px-2 py-0.5 rounded-[6px] text-[11px] font-semibold bg-[var(--sp-accent-soft)] text-[var(--sp-accent)]">
                    {t('deck.copiesInDeck', { count: inspectedCountInDeck })}
                  </span>
                )}
              </div>

              <div className="flex flex-wrap gap-1 text-[11px]">
                <span className="px-1.5 py-0.5 rounded-[5px] bg-[var(--sp-surface-subtle)] text-[var(--sp-text-secondary)] font-medium">
                  {t(CARD_TYPE_LABEL_KEYS[inspectedCard.cardType])}
                </span>
                <span className="px-1.5 py-0.5 rounded-[5px] bg-[var(--sp-surface-subtle)] text-[var(--sp-text-secondary)]">
                  {t(
                    COLOR_META.find((c) => c.value === inspectedCard.color)?.labelKey ??
                      'ws.color.blue',
                  )}
                </span>
                {inspectedCard.cardType !== 'CX' && (
                  <>
                    <span className="sp-num px-1.5 py-0.5 rounded-[5px] bg-[var(--sp-surface-subtle)] text-[var(--sp-text-secondary)]">
                      {t('deck.lvCost', {
                        level: inspectedCard.level,
                        cost: inspectedCard.cost,
                      })}
                    </span>
                    {inspectedCard.cardType === 'CH' && (
                      <span className="sp-num px-1.5 py-0.5 rounded-[5px] bg-[var(--sp-surface-subtle)] text-[var(--sp-text-secondary)]">
                        {t('deck.powerSoul', {
                          power: inspectedCard.power,
                          soul: inspectedCard.soul,
                        })}
                      </span>
                    )}
                  </>
                )}
              </div>

              {inspectedCard.cardType === 'CH' && inspectedCard.traits.length > 0 && (
                <div className="flex flex-wrap gap-1">
                  {inspectedCard.traits.map((trait, i) => (
                    <span
                      key={`${trait}-${i}`}
                      className="px-1.5 py-0.5 rounded-[5px] text-[11px] bg-[var(--sp-surface)] border border-[var(--sp-border)] text-[var(--sp-text-secondary)]"
                    >
                      {t('ws.traitWrap', { trait })}
                    </span>
                  ))}
                </div>
              )}

              {/* Quick +/- & Jump to Maker */}
              <div className="flex items-center gap-1.5 pt-1">
                {activeDeck && (
                  <>
                    <button
                      type="button"
                      disabled={inspectedCountInDeck <= 0}
                      onClick={() => onRemoveCardFromDeck(inspectedCard.id)}
                      className="sp-btn h-[30px] px-2.5 text-[12px]"
                    >
                      -1
                    </button>
                    <button
                      type="button"
                      onClick={() => onAddCardToDeck(inspectedCard.id)}
                      className="sp-btn h-[30px] px-2.5 text-[12px]"
                    >
                      +1
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={() => onEditCardInMaker(inspectedCard.id)}
                  className="sp-btn flex-1 h-[30px] px-2.5 text-[12px] inline-flex items-center justify-center gap-1.5"
                >
                  <Edit3 className="w-3.5 h-3.5 text-[var(--sp-accent)] shrink-0" aria-hidden="true" />
                  <span className="truncate">{t('deck.editInMaker')}</span>
                </button>
              </div>
            </div>

            {/* Unobtrusive Collapsed Advanced Rule Disclosure (hidden copy-limit override) */}
            <div className="pt-3 mt-2 border-t border-[var(--sp-border)]">
              <button
                type="button"
                aria-expanded={showAdvancedRules}
                onClick={() => setShowAdvancedRules((v) => !v)}
                className="w-full flex items-center justify-between text-[11px] text-[var(--sp-text-muted)] hover:text-[var(--sp-text-secondary)] cursor-pointer py-0.5"
              >
                <span className="inline-flex items-center gap-1">
                  {showAdvancedRules ? (
                    <ChevronDown className="w-3 h-3" aria-hidden="true" />
                  ) : (
                    <ChevronRight className="w-3 h-3" aria-hidden="true" />
                  )}
                  <span>{t('deck.advancedRules')}</span>
                </span>
                {inspectedCard.ignoreCopyLimit && (
                  <span className="text-[10px] text-[var(--sp-accent)]">
                    {t('common.enabled')}
                  </span>
                )}
              </button>

              {showAdvancedRules && (
                <label className="mt-2 flex items-start gap-2 p-2 rounded-[7px] bg-[var(--sp-surface-subtle)] border border-[var(--sp-border)] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(inspectedCard.ignoreCopyLimit)}
                    onChange={(e) =>
                      onUpdateCard(inspectedCard.id, {
                        ignoreCopyLimit: e.target.checked ? true : undefined,
                      })
                    }
                    className="mt-0.5 shrink-0 cursor-pointer"
                  />
                  <span className="text-[11px] leading-relaxed text-[var(--sp-text-secondary)]">
                    {t('deck.ignoreCopyLimit')}
                    <span className="block text-[10px] text-[var(--sp-text-muted)]">
                      {t('deck.ignoreCopyLimitDesc')}
                    </span>
                  </span>
                </label>
              )}
            </div>
          </div>
        ) : (
          <div className="flex-1 flex items-center justify-center p-6 text-center text-[12px] text-[var(--sp-text-muted)]">
            {t('deck.emptyPreviewHint')}
          </div>
        )}
      </aside>

      {/* CENTER PANE: 50-Card Deck Canvas + WS Rule Analytics */}
      <section
        aria-label={t('deck.mainPaneLabel')}
        onDragOver={(e) => {
          if (e.dataTransfer.types.includes('application/x-ws-deck-card')) {
            e.preventDefault();
            setDeckDragOver(true);
          }
        }}
        onDragLeave={() => setDeckDragOver(false)}
        onDrop={handleDeckDrop}
        className={`flex-1 min-w-0 h-full flex flex-col overflow-hidden sp-stage transition-colors ${
          deckDragOver ? 'ring-2 ring-inset ring-[var(--sp-accent)]' : ''
        }`}
      >
        {!activeDeck ? (
          <div className="flex-1 flex flex-col items-center justify-center gap-3 p-8 text-center">
            <div className="w-12 h-12 rounded-[14px] bg-[var(--sp-surface)] border border-[var(--sp-border-strong)] flex items-center justify-center shadow-sm">
              <Layers className="w-6 h-6 text-[var(--sp-accent)]" aria-hidden="true" />
            </div>
            <div className="space-y-1 max-w-[340px]">
              <h2 className="text-[15px] font-semibold text-[var(--sp-text-primary)]">
                {t('deck.emptyStateTitle')}
              </h2>
              <p className="text-[12px] text-[var(--sp-text-muted)] leading-relaxed">
                {t('deck.emptyStateDesc')}
              </p>
            </div>
            <button
              type="button"
              onClick={onCreateDeck}
              className="sp-btn-primary h-[34px] px-4 text-[12.5px] inline-flex items-center gap-1.5 mt-1"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>{t('deck.createFirstDeck')}</span>
            </button>
          </div>
        ) : (
          <>
            {/* Compact WS Deck Analytics & Action Header */}
            <div className="sp-sidebar px-4 py-2.5 border-b border-[var(--sp-border)] space-y-2 shrink-0">
              {/* Row 1: Strict Rule Badges + Type Breakdown + Color Proportion Bar */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  {/* Total / 50 */}
                  <span
                    className={`sp-num inline-flex items-center gap-1 px-2 py-0.5 rounded-[6px] text-[12px] font-semibold border ${
                      validation.isTotalValid
                        ? 'bg-emerald-500/12 border-emerald-500/35 text-emerald-600 dark:text-emerald-400'
                        : 'bg-[var(--sp-surface)] border-[var(--sp-border-strong)] text-[var(--sp-text-primary)]'
                    }`}
                  >
                    {validation.isTotalValid && (
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    )}
                    <span>
                      {validation.totalCount} / {WS_DECK_TARGET_TOTAL}
                    </span>
                  </span>

                  {/* Strict Climax === 8 */}
                  <span
                    className={`sp-num inline-flex items-center gap-1 px-2 py-0.5 rounded-[6px] text-[12px] font-semibold border ${
                      validation.isClimaxValid
                        ? 'bg-emerald-500/12 border-emerald-500/35 text-emerald-600 dark:text-emerald-400'
                        : 'bg-[var(--sp-danger-soft)] border-[var(--sp-danger)]/35 text-[var(--sp-danger)]'
                    }`}
                  >
                    {validation.isClimaxValid ? (
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    ) : (
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    )}
                    <span>{climaxStatusText}</span>
                  </span>

                  <span className="text-[11.5px] text-[var(--sp-text-muted)] sp-num">
                    {t('deck.typeBreakdown', {
                      ch: validation.typeCounts.CH,
                      ev: validation.typeCounts.EV,
                      cx: validation.typeCounts.CX,
                    })}
                  </span>
                </div>

                {/* Deck Toolbar Actions */}
                <div className="flex items-center gap-1.5">
                  {LazyPlaytestWorkspace && (
                    <button
                      type="button"
                      disabled={validation.totalCount < 5}
                      onClick={() => onPlaytestOpenChange(true)}
                      title={
                        validation.totalCount < 5
                          ? t('deck.playtestNeed5Title')
                          : t('deck.playtestEnterTitle')
                      }
                      className="sp-btn-primary h-[26px] px-2.5 text-[11px] inline-flex items-center gap-1 disabled:opacity-45"
                    >
                      <Play className="w-3 h-3" aria-hidden="true" />
                      <span>{t('deck.playtestBtn')}</span>
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={activeDeck.entries.length === 0}
                    onClick={onSortDeck}
                    className="sp-btn h-[26px] px-2 text-[11px] inline-flex items-center gap-1"
                  >
                    <ArrowUpDown className="w-3 h-3" aria-hidden="true" />
                    <span>{t('deck.autoSort')}</span>
                  </button>

                  <div className="sp-segmented grid-cols-2 h-[26px] min-w-[112px]">
                    <button
                      type="button"
                      aria-pressed={viewMode === 'expanded'}
                      onClick={() => setViewMode('expanded')}
                      className="sp-segmented-item text-[10.5px] px-1.5 inline-flex items-center justify-center gap-1"
                    >
                      <LayoutGrid className="w-3 h-3 shrink-0" aria-hidden="true" />
                      <span>{t('deck.viewExpanded')}</span>
                    </button>
                    <button
                      type="button"
                      aria-pressed={viewMode === 'stacked'}
                      onClick={() => setViewMode('stacked')}
                      className="sp-segmented-item text-[10.5px] px-1.5 inline-flex items-center justify-center gap-1"
                    >
                      <Layers className="w-3 h-3 shrink-0" aria-hidden="true" />
                      <span>{t('deck.viewStacked')}</span>
                    </button>
                  </div>

                  {activeDeck.entries.length > 0 &&
                    (confirmClear ? (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            onClearDeck();
                            setConfirmClear(false);
                          }}
                          className="h-[26px] px-2 rounded-[6px] bg-[var(--sp-danger)] text-white text-[11px] font-semibold cursor-pointer"
                        >
                          {t('deck.confirmClear')}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmClear(false)}
                          className="sp-btn h-[26px] px-2 text-[11px]"
                        >
                          {t('common.cancel')}
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmClear(true)}
                        aria-label={t('deck.clearDeckLabel')}
                        title={t('deck.clearDeckTitle')}
                        className="sp-btn h-[26px] px-2 text-[11px] text-[var(--sp-text-secondary)] hover:text-[var(--sp-danger)] inline-flex items-center gap-1"
                      >
                        <Trash2 className="w-3 h-3" aria-hidden="true" />
                        <span>{t('deck.clear')}</span>
                      </button>
                    ))}
                </div>
              </div>

              {/* Row 2: Level Curve (0/1/2/3) + 4-Color Proportion + Trigger Icon Counts */}
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px]">
                {/* Level Curve */}
                <div className="flex items-center gap-2">
                  {([0, 1, 2, 3] as const).map((lv) => {
                    const cnt = validation.levelCounts[lv];
                    const barPct = cnt > 0 ? Math.max(14, Math.round((cnt / maxLevelCount) * 100)) : 0;
                    return (
                      <div key={lv} className="flex items-center gap-1">
                        <span className="text-[var(--sp-text-muted)] sp-num">L{lv}</span>
                        <div className="w-7 h-2 rounded-full bg-[var(--sp-seg-track)] overflow-hidden">
                          <div
                            className="h-full rounded-full bg-[var(--sp-accent)] transition-[width] duration-150"
                            style={{ width: `${barPct}%` }}
                          />
                        </div>
                        <span className="sp-num font-semibold text-[var(--sp-text-primary)] min-w-[14px]">
                          {cnt}
                        </span>
                      </div>
                    );
                  })}
                </div>

                {/* 4-Color Ratio Bar */}
                <div className="flex items-center gap-1.5">
                  <div className="w-24 h-2 rounded-full bg-[var(--sp-seg-track)] overflow-hidden flex">
                    {COLOR_META.map((c) => {
                      const cnt = validation.colorCounts[c.value];
                      if (cnt <= 0 || validation.totalCount <= 0) return null;
                      return (
                        <div
                          key={c.value}
                          style={{
                            width: `${(cnt / validation.totalCount) * 100}%`,
                            backgroundColor: c.hex,
                          }}
                          title={t('deck.colorCountTitle', { color: t(c.labelKey), count: cnt })}
                        />
                      );
                    })}
                  </div>
                  <div className="flex items-center gap-1.5 sp-num text-[10.5px]">
                    {COLOR_META.filter((c) => validation.colorCounts[c.value] > 0).map((c) => (
                      <span key={c.value} className="inline-flex items-center gap-0.5 text-[var(--sp-text-secondary)]">
                        <span
                          className="w-2 h-2 rounded-full inline-block"
                          style={{ backgroundColor: c.hex }}
                        />
                        {validation.colorCounts[c.value]}
                      </span>
                    ))}
                  </div>
                </div>

                {/* Trigger Icon Distribution */}
                {activeTriggerStats.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    {activeTriggerStats.map((tm) => {
                      const label = t(tm.labelKey);
                      return (
                        <span
                          key={tm.value}
                          className="sp-num inline-flex items-center gap-0.5 px-1.5 py-[1px] rounded-[5px] bg-[var(--sp-surface)] border border-[var(--sp-border)] text-[10.5px] text-[var(--sp-text-secondary)]"
                          title={`${label} ×${validation.triggerCounts[tm.value]}`}
                        >
                          <img
                            src={`/assets/official-icons/triggers/${tm.icon}`}
                            alt={label}
                            className="w-3.5 h-3.5 object-contain"
                          />
                          <span>{validation.triggerCounts[tm.value]}</span>
                        </span>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Over-limit Warning Banner (only shown if historical/rename conflict exists) */}
              {validation.overLimitGroups.length > 0 && (
                <div className="px-2.5 py-1.5 rounded-[7px] bg-[var(--sp-danger-soft)] border border-[var(--sp-danger)]/35 text-[11px] text-[var(--sp-danger)] flex items-center gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span className="truncate">
                    {t('deck.overLimitBanner', {
                      max: WS_DEFAULT_COPY_LIMIT,
                      groups: validation.overLimitGroups
                        .map((g) =>
                          t('deck.overLimitGroupItem', {
                            name: g.displayName,
                            count: g.count,
                          }),
                        )
                        .join(' / '),
                    })}
                  </span>
                </div>
              )}
            </div>

            {/* Scrollable Two-Section Deck Grid */}
            <div className="flex-1 min-h-0 overflow-y-auto sp-scroll p-4 space-y-4">
              {activeDeck.entries.length === 0 ? (
                <div className="h-full min-h-[260px] rounded-[12px] border-2 border-dashed border-[var(--sp-border-strong)] flex flex-col items-center justify-center gap-1.5 text-center p-6 text-[var(--sp-text-muted)]">
                  <span className="text-[13px] font-medium text-[var(--sp-text-secondary)]">
                    {t('deck.emptyDeckTitle')}
                  </span>
                  <span className="text-[11.5px]">{t('deck.emptyDeckHint')}</span>
                </div>
              ) : (
                <>
                  {/* Section A: Character & Event Zone (42 target) */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-[11.5px]">
                      <span className="font-semibold text-[var(--sp-text-secondary)]">
                        {t('deck.sectionNonClimax')}
                      </span>
                      <span className="sp-num text-[var(--sp-text-muted)]">
                        {validation.nonClimaxCount} / {WS_DECK_TARGET_NON_CLIMAX}
                      </span>
                    </div>

                    {nonClimaxEntries.length === 0 ? (
                      <div className="py-5 rounded-[10px] border border-dashed border-[var(--sp-border-strong)] text-center text-[11.5px] text-[var(--sp-text-muted)]">
                        {t('deck.emptyNonClimax')}
                      </div>
                    ) : viewMode === 'expanded' ? (
                      <div className="grid gap-2 grid-cols-[repeat(auto-fill,minmax(82px,1fr))]">
                        {nonClimaxEntries.flatMap(({ card, count }) =>
                          Array.from({ length: count }, (_, copyIdx) => (
                            <DeckCardTile
                              key={`${card.id}-${copyIdx}`}
                              card={card}
                              source="deck"
                              selected={inspectedCard?.id === card.id}
                              overLimit={validation.overLimitCardIds.has(card.id)}
                              onSelect={(c) => setInspectedCardId(c.id)}
                              onQuickRemove={(c) => onRemoveCardFromDeck(c.id)}
                            />
                          )),
                        )}
                      </div>
                    ) : (
                      <div className="grid gap-2.5 grid-cols-[repeat(auto-fill,minmax(98px,1fr))]">
                        {nonClimaxEntries.map(({ card, count }) => (
                          <DeckCardTile
                            key={card.id}
                            card={card}
                            source="deck"
                            selected={inspectedCard?.id === card.id}
                            overLimit={validation.overLimitCardIds.has(card.id)}
                            badgeText={`×${count}`}
                            badgeTone={
                              validation.overLimitCardIds.has(card.id) ? 'danger' : 'accent'
                            }
                            onSelect={(c) => setInspectedCardId(c.id)}
                            onQuickAdd={(c) => onAddCardToDeck(c.id)}
                            onQuickRemove={(c) => onRemoveCardFromDeck(c.id)}
                          />
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Section B: Climax Zone (Strictly 8 cards) */}
                  <div
                    className={`p-3 rounded-[10px] border space-y-2 transition-colors ${
                      validation.isClimaxValid
                        ? 'bg-emerald-500/[0.04] border-emerald-500/25'
                        : 'bg-[var(--sp-danger-soft)]/50 border-[var(--sp-danger)]/30'
                    }`}
                  >
                    <div className="flex items-center justify-between text-[11.5px]">
                      <span className="font-semibold text-[var(--sp-text-secondary)]">
                        {t('deck.sectionClimax')}
                      </span>
                      <span
                        className={`sp-num font-semibold ${
                          validation.isClimaxValid
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-[var(--sp-danger)]'
                        }`}
                      >
                        {validation.climaxCount} / {WS_DECK_REQUIRED_CLIMAX}
                      </span>
                    </div>

                    {climaxEntries.length === 0 ? (
                      <div className="py-4 rounded-[8px] border border-dashed border-[var(--sp-danger)]/30 text-center text-[11.5px] text-[var(--sp-danger)]">
                        {t('deck.emptyClimax')}
                      </div>
                    ) : viewMode === 'expanded' ? (
                      <div className="grid gap-2 grid-cols-[repeat(auto-fill,minmax(126px,1fr))]">
                        {climaxEntries.flatMap(({ card, count }) =>
                          Array.from({ length: count }, (_, copyIdx) => (
                            <DeckCardTile
                              key={`${card.id}-${copyIdx}`}
                              card={card}
                              source="deck"
                              selected={inspectedCard?.id === card.id}
                              overLimit={validation.overLimitCardIds.has(card.id)}
                              onSelect={(c) => setInspectedCardId(c.id)}
                              onQuickRemove={(c) => onRemoveCardFromDeck(c.id)}
                            />
                          )),
                        )}
                      </div>
                    ) : (
                      <div className="grid gap-2.5 grid-cols-[repeat(auto-fill,minmax(144px,1fr))]">
                        {climaxEntries.map(({ card, count }) => (
                          <DeckCardTile
                            key={card.id}
                            card={card}
                            source="deck"
                            selected={inspectedCard?.id === card.id}
                            overLimit={validation.overLimitCardIds.has(card.id)}
                            badgeText={`×${count}`}
                            badgeTone={
                              validation.overLimitCardIds.has(card.id) ? 'danger' : 'accent'
                            }
                            onSelect={(c) => setInspectedCardId(c.id)}
                            onQuickAdd={(c) => onAddCardToDeck(c.id)}
                            onQuickRemove={(c) => onRemoveCardFromDeck(c.id)}
                          />
                        ))}
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>
          </>
        )}
      </section>

      {/* RIGHT PANE: Custom Card Pool Browser & Multi-Dimensional Filters */}
      <aside
        aria-label={t('deck.poolPaneLabel')}
        onDragOver={(e) => {
          if (e.dataTransfer.types.includes('application/x-ws-deck-card')) {
            e.preventDefault();
            setPoolDragOver(true);
          }
        }}
        onDragLeave={() => setPoolDragOver(false)}
        onDrop={handlePoolDrop}
        className={`sp-sidebar w-[356px] shrink-0 h-full border-l border-[var(--sp-border)] flex flex-col overflow-hidden transition-colors ${
          poolDragOver ? 'ring-2 ring-inset ring-[var(--sp-danger)]' : ''
        }`}
      >
        {/* Pool Filter Header */}
        <div className="p-3 border-b border-[var(--sp-border)] space-y-2 shrink-0">
          <div className="flex items-center justify-between text-[11.5px]">
            <span className="font-semibold text-[var(--sp-text-secondary)]">
              {t('deck.poolTitle')}
              <span className="sp-num font-normal text-[var(--sp-text-muted)] ml-1.5">
                {filteredTotalCount} / {cards.length}
              </span>
            </span>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="text-[11px] text-[var(--sp-accent)] hover:underline inline-flex items-center gap-0.5 cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" aria-hidden="true" />
                <span>{t('common.reset')}</span>
              </button>
            )}
          </div>

          {/* Search */}
          <div className="relative">
            <Search
              className="w-3.5 h-3.5 text-[var(--sp-text-muted)] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t('deck.poolSearchPlaceholder')}
              aria-label={t('deck.poolSearchLabel')}
              className="sp-input w-full h-[28px] pl-8 pr-6 text-[12px]"
            />
            {searchQuery && (
              <button
                type="button"
                aria-label={t('deck.clearSearch')}
                onClick={() => setSearchQuery('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-[var(--sp-text-muted)] hover:text-[var(--sp-text-primary)] cursor-pointer"
              >
                <X className="w-3 h-3" aria-hidden="true" />
              </button>
            )}
          </div>

          {/* Series + Card Type */}
          <div className="grid grid-cols-[1fr_144px] gap-1.5">
            <select
              aria-label={t('deck.filterSeriesLabel')}
              value={seriesFilter}
              onChange={(e) => {
                setSeriesFilter(e.target.value);
                setTraitFilter('');
              }}
              className="sp-input h-[26px] px-2 text-[11.5px] min-w-0"
            >
              <option value="all">{t('deck.allSeries')}</option>
              {presets.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
              <option value="__ungrouped__">{t('deck.ungrouped')}</option>
            </select>

            <div className="sp-segmented grid-cols-4 h-[26px]">
              {(
                [
                  { id: 'all', labelKey: 'ws.cardType.short.all' },
                  { id: 'CH', labelKey: 'ws.cardType.short.CH' },
                  { id: 'EV', labelKey: 'ws.cardType.short.EV' },
                  { id: 'CX', labelKey: 'ws.cardType.short.CX' },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  aria-pressed={typeFilter === item.id}
                  onClick={() => setTypeFilter(item.id)}
                  className="sp-segmented-item text-[10.5px]"
                >
                  {t(item.labelKey)}
                </button>
              ))}
            </div>
          </div>

          {/* 4-Color Multi-Toggle + Level 0-3 Multi-Toggle */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5" role="group" aria-label={t('deck.filterColorLabel')}>
              {COLOR_META.map((c) => {
                const active = colorFilter.includes(c.value);
                return (
                  <button
                    key={c.value}
                    type="button"
                    aria-label={t('deck.filterColorBtn', { color: t(c.labelKey) })}
                    aria-pressed={active}
                    onClick={() => toggleColor(c.value)}
                    className="w-[20px] h-[20px] rounded-full cursor-pointer transition-transform"
                    style={{
                      backgroundColor: c.hex,
                      opacity: colorFilter.length === 0 || active ? 1 : 0.35,
                      transform: active ? 'scale(1.1)' : 'scale(1)',
                      boxShadow: active
                        ? `0 0 0 1.5px var(--sp-chrome-bg), 0 0 0 3px ${c.hex}`
                        : 'inset 0 1px 1px rgba(255,255,255,0.4)',
                    }}
                  />
                );
              })}
            </div>

            <div className="flex items-center gap-1" role="group" aria-label={t('deck.filterLevelLabel')}>
              {[0, 1, 2, 3].map((lv) => {
                const active = levelFilter.includes(lv);
                return (
                  <button
                    key={lv}
                    type="button"
                    aria-pressed={active}
                    onClick={() => toggleLevel(lv)}
                    className={`sp-num h-[22px] w-[28px] rounded-[5px] text-[11px] font-medium border cursor-pointer transition-colors ${
                      active
                        ? 'bg-[var(--sp-accent-soft)] border-[var(--sp-accent)] text-[var(--sp-accent)] font-semibold'
                        : 'bg-[var(--sp-surface)] border-[var(--sp-border-strong)] text-[var(--sp-text-secondary)] hover:bg-[var(--sp-surface-hover)]'
                    }`}
                  >
                    L{lv}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              aria-expanded={showMoreFilters}
              onClick={() => setShowMoreFilters((v) => !v)}
              className={`h-[22px] px-1.5 rounded-[5px] text-[10.5px] border inline-flex items-center gap-0.5 cursor-pointer transition-colors ${
                showMoreFilters || triggerFilter.length > 0 || traitFilter
                  ? 'bg-[var(--sp-accent-soft)] border-[var(--sp-accent)] text-[var(--sp-accent)]'
                  : 'bg-[var(--sp-surface)] border-[var(--sp-border-strong)] text-[var(--sp-text-secondary)]'
              }`}
            >
              <Filter className="w-3 h-3" aria-hidden="true" />
              <span>{t('deck.moreFilters')}</span>
            </button>
          </div>

          {/* Expandable Trigger & Trait Filters */}
          {showMoreFilters && (
            <div className="pt-2 border-t border-[var(--sp-border)] space-y-2">
              <div className="space-y-1">
                <div className="text-[10.5px] text-[var(--sp-text-muted)]">
                  {t('deck.triggerFilter')}
                </div>
                <div className="flex flex-wrap gap-1">
                  {TRIGGER_META.map((tm) => {
                    const active = triggerFilter.includes(tm.value);
                    const label = t(tm.labelKey);
                    return (
                      <button
                        key={tm.value}
                        type="button"
                        aria-pressed={active}
                        onClick={() => toggleTrigger(tm.value)}
                        className={`px-1.5 py-0.5 rounded-[5px] text-[10.5px] border inline-flex items-center gap-1 cursor-pointer transition-colors ${
                          active
                            ? 'bg-[var(--sp-accent-soft)] border-[var(--sp-accent)] text-[var(--sp-accent)] font-medium'
                            : 'bg-[var(--sp-surface)] border-[var(--sp-border)] text-[var(--sp-text-secondary)] hover:border-[var(--sp-border-strong)]'
                        }`}
                      >
                        <img
                          src={`/assets/official-icons/triggers/${tm.icon}`}
                          alt={label}
                          className="w-3 h-3 object-contain"
                        />
                        <span>{label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {availableTraits.length > 0 && (
                <div className="space-y-1">
                  <div className="text-[10.5px] text-[var(--sp-text-muted)]">
                    {t('deck.traitFilter')}
                  </div>
                  <div className="flex flex-wrap gap-1 max-h-[76px] overflow-y-auto sp-scroll">
                    {availableTraits.map((tr) => {
                      const active = traitFilter === tr;
                      return (
                        <button
                          key={tr}
                          type="button"
                          aria-pressed={active}
                          onClick={() => setTraitFilter((prev) => (prev === tr ? '' : tr))}
                          className={`px-1.5 py-0.5 rounded-[5px] text-[10.5px] border cursor-pointer transition-colors ${
                            active
                              ? 'bg-[var(--sp-accent-soft)] border-[var(--sp-accent)] text-[var(--sp-accent)] font-medium'
                              : 'bg-[var(--sp-surface)] border-[var(--sp-border)] text-[var(--sp-text-secondary)] hover:border-[var(--sp-border-strong)]'
                          }`}
                        >
                          {t('ws.traitWrap', { trait: tr })}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Scrollable Pool Card Grid */}
        <div className="flex-1 min-h-0 overflow-y-auto sp-scroll p-2.5 space-y-3">
          {filteredTotalCount === 0 ? (
            <div className="py-12 text-center text-[12px] text-[var(--sp-text-muted)]">
              {t('deck.noPoolMatches')}
            </div>
          ) : (
            <>
              {filteredPortraitPool.length > 0 && (
                <div className="grid grid-cols-3 gap-2">
                  {filteredPortraitPool.map((card) => {
                    const countInDeck = activeDeck ? getCardCountInDeck(activeDeck, card.id) : 0;
                    const groupKey = getCopyLimitGroupKey(card);
                    const groupCount = validation.groupCounts.get(groupKey) ?? 0;
                    const unlimited =
                      Boolean(card.ignoreCopyLimit) || validation.groupUnlimited.has(groupKey);
                    const atLimit = !unlimited && groupCount >= WS_DEFAULT_COPY_LIMIT;
                    const badge =
                      countInDeck > 0
                        ? unlimited
                          ? `×${countInDeck}`
                          : `${countInDeck}/${WS_DEFAULT_COPY_LIMIT}`
                        : undefined;
                    return (
                      <DeckCardTile
                        key={card.id}
                        card={card}
                        source="pool"
                        selected={inspectedCard?.id === card.id}
                        overLimit={validation.overLimitCardIds.has(card.id)}
                        dimmed={Boolean(activeDeck && atLimit)}
                        badgeText={badge}
                        badgeTone={
                          validation.overLimitCardIds.has(card.id)
                            ? 'danger'
                            : atLimit
                              ? 'accent'
                              : 'default'
                        }
                        onSelect={(c) => setInspectedCardId(c.id)}
                        onQuickAdd={activeDeck ? (c) => onAddCardToDeck(c.id) : undefined}
                        onQuickRemove={
                          activeDeck && countInDeck > 0
                            ? (c) => onRemoveCardFromDeck(c.id)
                            : undefined
                        }
                      />
                    );
                  })}
                </div>
              )}

              {filteredClimaxPool.length > 0 && (
                <div className="space-y-1.5">
                  {filteredPortraitPool.length > 0 && (
                    <div className="text-[10.5px] font-medium text-[var(--sp-text-muted)] px-0.5">
                      {t('deck.poolClimaxHeader', { count: filteredClimaxPool.length })}
                    </div>
                  )}
                  <div className="grid grid-cols-2 gap-2">
                    {filteredClimaxPool.map((card) => {
                      const countInDeck = activeDeck
                        ? getCardCountInDeck(activeDeck, card.id)
                        : 0;
                      const groupKey = getCopyLimitGroupKey(card);
                      const groupCount = validation.groupCounts.get(groupKey) ?? 0;
                      const unlimited =
                        Boolean(card.ignoreCopyLimit) || validation.groupUnlimited.has(groupKey);
                      const atLimit =
                        (!unlimited && groupCount >= WS_DEFAULT_COPY_LIMIT) ||
                        validation.climaxCount >= WS_DECK_REQUIRED_CLIMAX;
                      const badge =
                        countInDeck > 0
                          ? unlimited
                            ? `×${countInDeck}`
                            : `${countInDeck}/${WS_DEFAULT_COPY_LIMIT}`
                          : undefined;
                      return (
                        <DeckCardTile
                          key={card.id}
                          card={card}
                          source="pool"
                          selected={inspectedCard?.id === card.id}
                          overLimit={validation.overLimitCardIds.has(card.id)}
                          dimmed={Boolean(activeDeck && atLimit)}
                          badgeText={badge}
                          badgeTone={
                            validation.overLimitCardIds.has(card.id)
                              ? 'danger'
                              : atLimit
                                ? 'accent'
                                : 'default'
                          }
                          onSelect={(c) => setInspectedCardId(c.id)}
                          onQuickAdd={activeDeck ? (c) => onAddCardToDeck(c.id) : undefined}
                          onQuickRemove={
                            activeDeck && countInDeck > 0
                              ? (c) => onRemoveCardFromDeck(c.id)
                              : undefined
                          }
                        />
                      );
                    })}
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {/* Bottom Subtle MD Interaction Hint */}
        <div className="px-3 py-1.5 border-t border-[var(--sp-border)] text-[10.5px] text-[var(--sp-text-muted)] flex items-center justify-between shrink-0">
          <span>{t('deck.hintLeft')}</span>
          <span>{t('deck.hintRight')}</span>
        </div>
      </aside>
    </div>
  );
});
