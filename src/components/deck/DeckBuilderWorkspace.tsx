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
  Plus,
  RotateCcw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  memo,
  useEffect,
  useMemo,
  useState,
  type DragEvent,
} from 'react';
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
  onCreateDeck: () => void;
  onAddCardToDeck: (cardId: string) => void;
  onRemoveCardFromDeck: (cardId: string) => void;
  onSortDeck: () => void;
  onClearDeck: () => void;
  onEditCardInMaker: (cardId: string) => void;
  onUpdateCard: (cardId: string, patch: Partial<WSCardData>) => void;
}

const COLOR_META: { value: CardColor; label: string; hex: string }[] = [
  { value: 'yellow', label: '黄', hex: '#eab308' },
  { value: 'green', label: '绿', hex: '#22c55e' },
  { value: 'red', label: '红', hex: '#ef4444' },
  { value: 'blue', label: '蓝', hex: '#3b82f6' },
];

const TRIGGER_META: { value: TriggerType; label: string; icon: string }[] = [
  { value: 'soul', label: '魂', icon: 'soul.png' },
  { value: 'door', label: '回归', icon: 'door.png' },
  { value: 'gate', label: '门', icon: 'gate.png' },
  { value: 'book', label: '抽取', icon: 'book.png' },
  { value: 'bag', label: '储备', icon: 'goldbag.png' },
  { value: 'wind', label: '返回', icon: 'bounce.png' },
  { value: 'shot', label: '射击', icon: 'shot.png' },
  { value: 'treasure', label: '宝物', icon: 'goldbar.png' },
  { value: 'standby', label: '待机', icon: 'standby.png' },
  { value: 'choice', label: '选择', icon: 'choice.png' },
  { value: 'chance', label: '机会', icon: 'chance.png' },
  { value: 'discovery', label: '探索', icon: 'discover.png' },
  { value: 'focus', label: '焦点', icon: 'focus.png' },
  { value: 'recover', label: '恢复', icon: 'recover.png' },
];

const CARD_TYPE_LABELS: Record<CardType, string> = {
  CH: '角色',
  EV: '事件',
  CX: '高潮',
};

type DeckViewMode = 'expanded' | 'stacked';

export const DeckBuilderWorkspace = memo(function DeckBuilderWorkspace({
  cards,
  presets,
  activeDeck,
  onCreateDeck,
  onAddCardToDeck,
  onRemoveCardFromDeck,
  onSortDeck,
  onClearDeck,
  onEditCardInMaker,
  onUpdateCard,
}: DeckBuilderWorkspaceProps) {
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
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'zh-CN'));
  }, [cards, presets, seriesFilter]);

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
      ? `高潮 ${validation.climaxCount}/${WS_DECK_REQUIRED_CLIMAX}`
      : climaxDiff < 0
        ? `高潮 ${validation.climaxCount}/${WS_DECK_REQUIRED_CLIMAX}（缺 ${-climaxDiff}）`
        : `高潮 ${validation.climaxCount}/${WS_DECK_REQUIRED_CLIMAX}（超 ${climaxDiff}）`;

  return (
    <div className="flex-1 min-h-0 flex overflow-hidden select-none">
      {/* LEFT PANE: Inspected Card Detail Preview */}
      <aside
        aria-label="卡片详情预览"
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
                    {inspectedCard.name || '未命名卡片'}
                  </h2>
                  <p className="sp-num text-[11px] text-[var(--sp-text-muted)] mt-0.5">
                    {inspectedCard.cardNumber || '无编号'} · {inspectedCard.rarity || '-'}
                  </p>
                </div>
                {activeDeck && (
                  <span className="sp-num shrink-0 px-2 py-0.5 rounded-[6px] text-[11px] font-semibold bg-[var(--sp-accent-soft)] text-[var(--sp-accent)]">
                    已投入{inspectedCountInDeck}枚
                  </span>
                )}
              </div>

              <div className="flex flex-wrap gap-1 text-[11px]">
                <span className="px-1.5 py-0.5 rounded-[5px] bg-[var(--sp-surface-subtle)] text-[var(--sp-text-secondary)] font-medium">
                  {CARD_TYPE_LABELS[inspectedCard.cardType]}
                </span>
                <span className="px-1.5 py-0.5 rounded-[5px] bg-[var(--sp-surface-subtle)] text-[var(--sp-text-secondary)]">
                  {COLOR_META.find((c) => c.value === inspectedCard.color)?.label}
                </span>
                {inspectedCard.cardType !== 'CX' && (
                  <>
                    <span className="sp-num px-1.5 py-0.5 rounded-[5px] bg-[var(--sp-surface-subtle)] text-[var(--sp-text-secondary)]">
                      Lv.{inspectedCard.level} / 费 {inspectedCard.cost}
                    </span>
                    {inspectedCard.cardType === 'CH' && (
                      <span className="sp-num px-1.5 py-0.5 rounded-[5px] bg-[var(--sp-surface-subtle)] text-[var(--sp-text-secondary)]">
                        {inspectedCard.power} · {inspectedCard.soul}魂
                      </span>
                    )}
                  </>
                )}
              </div>

              {inspectedCard.cardType === 'CH' && inspectedCard.traits.length > 0 && (
                <div className="flex flex-wrap gap-1">
                  {inspectedCard.traits.map((t, i) => (
                    <span
                      key={`${t}-${i}`}
                      className="px-1.5 py-0.5 rounded-[5px] text-[11px] bg-[var(--sp-surface)] border border-[var(--sp-border)] text-[var(--sp-text-secondary)]"
                    >
                      《{t}》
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
                  <Edit3 className="w-3.5 h-3.5 text-[var(--sp-accent)]" aria-hidden="true" />
                  <span>在制卡器中编辑</span>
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
                  <span>高级规则</span>
                </span>
                {inspectedCard.ignoreCopyLimit && (
                  <span className="text-[10px] text-[var(--sp-accent)]">已开启</span>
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
                    允许超过 4 张同名限制
                    <span className="block text-[10px] text-[var(--sp-text-muted)]">
                      仅用于卡面自带“可投入任意张同名卡”的特殊效果卡
                    </span>
                  </span>
                </label>
              )}
            </div>
          </div>
        ) : (
          <div className="flex-1 flex items-center justify-center p-6 text-center text-[12px] text-[var(--sp-text-muted)]">
            点击任意卡片查看高清卡面与效果详情
          </div>
        )}
      </aside>

      {/* CENTER PANE: 50-Card Deck Canvas + WS Rule Analytics */}
      <section
        aria-label="卡组构筑主区"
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
                开始构筑你的 WS 卡组
              </h2>
              <p className="text-[12px] text-[var(--sp-text-muted)] leading-relaxed">
                从右侧自制卡池挑选 50 张卡片（含 8 张高潮卡），实时查看等级曲线与颜色比例，并单独导出当前卡组。
              </p>
            </div>
            <button
              type="button"
              onClick={onCreateDeck}
              className="sp-btn-primary h-[34px] px-4 text-[12.5px] inline-flex items-center gap-1.5 mt-1"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>新建第一套卡组</span>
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
                    角色 {validation.typeCounts.CH} · 事件 {validation.typeCounts.EV} · 高潮{' '}
                    {validation.typeCounts.CX}
                  </span>
                </div>

                {/* Deck Toolbar Actions */}
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={activeDeck.entries.length === 0}
                    onClick={onSortDeck}
                    className="sp-btn h-[26px] px-2 text-[11px] inline-flex items-center gap-1"
                  >
                    <ArrowUpDown className="w-3 h-3" aria-hidden="true" />
                    <span>自动排序</span>
                  </button>

                  <div className="sp-segmented grid-cols-2 h-[26px] w-[108px]">
                    <button
                      type="button"
                      aria-pressed={viewMode === 'expanded'}
                      onClick={() => setViewMode('expanded')}
                      className="sp-segmented-item text-[10.5px] inline-flex items-center justify-center gap-1"
                    >
                      <LayoutGrid className="w-3 h-3" aria-hidden="true" />
                      <span>展开</span>
                    </button>
                    <button
                      type="button"
                      aria-pressed={viewMode === 'stacked'}
                      onClick={() => setViewMode('stacked')}
                      className="sp-segmented-item text-[10.5px] inline-flex items-center justify-center gap-1"
                    >
                      <Layers className="w-3 h-3" aria-hidden="true" />
                      <span>堆叠</span>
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
                          确认清空
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmClear(false)}
                          className="sp-btn h-[26px] px-2 text-[11px]"
                        >
                          取消
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmClear(true)}
                        aria-label="清空卡组"
                        title="清空当前卡组"
                        className="sp-btn h-[26px] px-2 text-[11px] text-[var(--sp-text-secondary)] hover:text-[var(--sp-danger)] inline-flex items-center gap-1"
                      >
                        <Trash2 className="w-3 h-3" aria-hidden="true" />
                        <span>清空</span>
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
                          title={`${c.label} ${cnt} 张`}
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
                    {activeTriggerStats.map((tm) => (
                      <span
                        key={tm.value}
                        className="sp-num inline-flex items-center gap-0.5 px-1.5 py-[1px] rounded-[5px] bg-[var(--sp-surface)] border border-[var(--sp-border)] text-[10.5px] text-[var(--sp-text-secondary)]"
                        title={`${tm.label} ×${validation.triggerCounts[tm.value]}`}
                      >
                        <img
                          src={`/assets/official-icons/triggers/${tm.icon}`}
                          alt={tm.label}
                          className="w-3.5 h-3.5 object-contain"
                        />
                        <span>{validation.triggerCounts[tm.value]}</span>
                      </span>
                    ))}
                  </div>
                )}
              </div>

              {/* Over-limit Warning Banner (only shown if historical/rename conflict exists) */}
              {validation.overLimitGroups.length > 0 && (
                <div className="px-2.5 py-1.5 rounded-[7px] bg-[var(--sp-danger-soft)] border border-[var(--sp-danger)]/35 text-[11px] text-[var(--sp-danger)] flex items-center gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span className="truncate">
                    同名卡超过 {WS_DEFAULT_COPY_LIMIT} 张上限：
                    {validation.overLimitGroups
                      .map((g) => `「${g.displayName}」(${g.count}张)`)
                      .join('、')}
                  </span>
                </div>
              )}
            </div>

            {/* Scrollable Two-Section Deck Grid */}
            <div className="flex-1 min-h-0 overflow-y-auto sp-scroll p-4 space-y-4">
              {activeDeck.entries.length === 0 ? (
                <div className="h-full min-h-[260px] rounded-[12px] border-2 border-dashed border-[var(--sp-border-strong)] flex flex-col items-center justify-center gap-1.5 text-center p-6 text-[var(--sp-text-muted)]">
                  <span className="text-[13px] font-medium text-[var(--sp-text-secondary)]">
                    当前卡组为空（0 / 50）
                  </span>
                  <span className="text-[11.5px]">
                    右键单击、双击或拖拽右侧卡池中的自制卡到此处加入卡组
                  </span>
                </div>
              ) : (
                <>
                  {/* Section A: Character & Event Zone (42 target) */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-[11.5px]">
                      <span className="font-semibold text-[var(--sp-text-secondary)]">
                        角色 & 事件
                      </span>
                      <span className="sp-num text-[var(--sp-text-muted)]">
                        {validation.nonClimaxCount} / {WS_DECK_TARGET_NON_CLIMAX}
                      </span>
                    </div>

                    {nonClimaxEntries.length === 0 ? (
                      <div className="py-5 rounded-[10px] border border-dashed border-[var(--sp-border-strong)] text-center text-[11.5px] text-[var(--sp-text-muted)]">
                        尚未投入角色或事件卡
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
                        高潮卡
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
                        尚未投入高潮卡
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
        aria-label="自制卡池浏览器"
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
              自制卡池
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
                <span>重置</span>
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
              placeholder="搜索卡名 / 编号 / 效果 / 特征"
              aria-label="搜索自制卡池"
              className="sp-input w-full h-[28px] pl-8 pr-6 text-[12px]"
            />
            {searchQuery && (
              <button
                type="button"
                aria-label="清空搜索"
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
              aria-label="按系列筛选"
              value={seriesFilter}
              onChange={(e) => {
                setSeriesFilter(e.target.value);
                setTraitFilter('');
              }}
              className="sp-input h-[26px] px-2 text-[11.5px] min-w-0"
            >
              <option value="all">全部系列</option>
              {presets.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
              <option value="__ungrouped__">未归类</option>
            </select>

            <div className="sp-segmented grid-cols-4 h-[26px]">
              {(
                [
                  { id: 'all', label: '全' },
                  { id: 'CH', label: '角' },
                  { id: 'EV', label: '事' },
                  { id: 'CX', label: '潮' },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  aria-pressed={typeFilter === t.id}
                  onClick={() => setTypeFilter(t.id)}
                  className="sp-segmented-item text-[10.5px]"
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          {/* 4-Color Multi-Toggle + Level 0-3 Multi-Toggle */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5" role="group" aria-label="颜色筛选">
              {COLOR_META.map((c) => {
                const active = colorFilter.includes(c.value);
                return (
                  <button
                    key={c.value}
                    type="button"
                    aria-label={`筛选${c.label}色`}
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

            <div className="flex items-center gap-1" role="group" aria-label="等级筛选">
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
              <span>更多</span>
            </button>
          </div>

          {/* Expandable Trigger & Trait Filters */}
          {showMoreFilters && (
            <div className="pt-2 border-t border-[var(--sp-border)] space-y-2">
              <div className="space-y-1">
                <div className="text-[10.5px] text-[var(--sp-text-muted)]">触发标记</div>
                <div className="flex flex-wrap gap-1">
                  {TRIGGER_META.map((tm) => {
                    const active = triggerFilter.includes(tm.value);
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
                          alt={tm.label}
                          className="w-3 h-3 object-contain"
                        />
                        <span>{tm.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {availableTraits.length > 0 && (
                <div className="space-y-1">
                  <div className="text-[10.5px] text-[var(--sp-text-muted)]">特征筛选</div>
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
                          《{tr}》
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
              没有符合筛选条件的自制卡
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
                      高潮卡（{filteredClimaxPool.length}）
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
          <span>左键预览 · 右键/双击 +1</span>
          <span>拖出卡组 -1</span>
        </div>
      </aside>
    </div>
  );
});
