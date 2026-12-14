import { Search, Shuffle, X } from 'lucide-react';
import { memo, useMemo, useState } from 'react';
import { useI18n, type TranslationKey } from '../../i18n';
import type { CardColor, CardType, WSCardData } from '../../types/card';
import {
  getCardForInstance,
  getCardTriggers,
  getStageSlotLabel,
  type MoveDestination,
  type PlaytestState,
} from '../../utils/playtestEngine';
import { PlaytestCardView } from './PlaytestCardView';

export type InspectableZone =
  | { type: 'deck' }
  | { type: 'waitingRoom' }
  | { type: 'stock' }
  | { type: 'memory' }
  | { type: 'clock' }
  | { type: 'level' }
  | { type: 'markers'; slotIndex: number };

export interface ZoneModalInitialFilter {
  cardType?: 'all' | CardType;
  maxLevel?: number;
  soulTriggerOnly?: boolean;
  bannerText?: string;
  primaryAction?: 'hand' | 'stageRest' | 'stock';
}

export interface PlaytestZoneModalProps {
  zone: InspectableZone;
  state: PlaytestState;
  cardsById: Map<string, WSCardData>;
  initialFilter?: ZoneModalInitialFilter;
  onInspectCard: (card: WSCardData) => void;
  onMoveCard: (instanceId: string, dest: MoveDestination) => void;
  onClose: (shuffleDeckAfter?: boolean) => void;
}

const COLOR_DOTS: { value: CardColor; labelKey: TranslationKey; hex: string }[] = [
  { value: 'yellow', labelKey: 'ws.color.yellow', hex: '#eab308' },
  { value: 'green', labelKey: 'ws.color.green', hex: '#22c55e' },
  { value: 'red', labelKey: 'ws.color.red', hex: '#ef4444' },
  { value: 'blue', labelKey: 'ws.color.blue', hex: '#3b82f6' },
];

export const PlaytestZoneModal = memo(function PlaytestZoneModal({
  zone,
  state,
  cardsById,
  initialFilter,
  onInspectCard,
  onMoveCard,
  onClose,
}: PlaytestZoneModalProps) {
  const { lang, t } = useI18n();
  const [query, setQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | CardType>(
    initialFilter?.cardType ?? 'all',
  );
  const [colorFilter, setColorFilter] = useState<CardColor | 'all'>('all');
  const [levelFilter, setLevelFilter] = useState<number | 'all'>('all');
  const [soulOnly, setSoulOnly] = useState(Boolean(initialFilter?.soulTriggerOnly));
  const [stagePickId, setStagePickId] = useState<string | null>(null);

  const { title, rawIds, reverseDisplay } = useMemo(() => {
    switch (zone.type) {
      case 'deck':
        return { title: t('playtest.zoneTitle.deck'), rawIds: state.deck, reverseDisplay: false };
      case 'waitingRoom':
        return {
          title: t('playtest.zoneTitle.waitingRoom'),
          rawIds: [...state.waitingRoom].reverse(),
          reverseDisplay: true,
        };
      case 'stock':
        return {
          title: t('playtest.zoneTitle.stock'),
          rawIds: [...state.stock].reverse(),
          reverseDisplay: true,
        };
      case 'memory':
        return {
          title: t('playtest.zoneTitle.memory'),
          rawIds: state.memory,
          reverseDisplay: false,
        };
      case 'clock':
        return {
          title: t('playtest.zoneTitle.clock'),
          rawIds: state.clock,
          reverseDisplay: false,
        };
      case 'level':
        return {
          title: t('playtest.zoneTitle.level'),
          rawIds: state.level,
          reverseDisplay: false,
        };
      case 'markers': {
        const slot = state.stage[zone.slotIndex];
        return {
          title: t('playtest.zoneTitle.markers', {
            slot: getStageSlotLabel(zone.slotIndex, lang),
          }),
          rawIds: slot?.markers ?? [],
          reverseDisplay: false,
        };
      }
    }
  }, [zone, state, t, lang]);

  const filteredIds = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rawIds.filter((id) => {
      const card = getCardForInstance(state, id, cardsById);
      if (!card) return false;
      if (typeFilter !== 'all' && card.cardType !== typeFilter) return false;
      if (colorFilter !== 'all' && card.color !== colorFilter) return false;
      if (levelFilter !== 'all') {
        if (card.cardType === 'CX' || card.level !== levelFilter) return false;
      }
      if (
        initialFilter?.maxLevel !== undefined &&
        card.cardType !== 'CX' &&
        card.level > initialFilter.maxLevel
      ) {
        return false;
      }
      if (soulOnly) {
        const triggers = getCardTriggers(card);
        if (!triggers.includes('soul') && !triggers.includes('2soul')) return false;
      }
      if (q) {
        const hay = `${card.name} ${card.cardNumber} ${card.traits.join(' ')} ${card.effectText}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [rawIds, state, cardsById, typeFilter, colorFilter, levelFilter, initialFilter?.maxLevel, soulOnly, query]);

  const rawIndexById = useMemo(() => {
    const map = new Map<string, number>();
    rawIds.forEach((id, i) => {
      map.set(id, i);
    });
    return map;
  }, [rawIds]);

  const cxCount = useMemo(
    () =>
      rawIds.filter((id) => getCardForInstance(state, id, cardsById)?.cardType === 'CX')
        .length,
    [rawIds, state, cardsById],
  );

  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[2px] flex items-center justify-center p-4"
      onClick={() => onClose(false)}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="w-full max-w-[920px] max-h-[82vh] rounded-[12px] border border-[var(--sp-border-strong)] bg-[var(--sp-surface)] shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-4 py-2.5 border-b border-[var(--sp-border)] flex items-center justify-between gap-3 bg-[var(--sp-chrome-bg)]">
          <div className="flex items-center gap-2 min-w-0">
            <h3 className="text-[13.5px] font-semibold text-[var(--sp-text-primary)] truncate">
              {title}
            </h3>
            <span className="sp-num px-2 py-0.5 rounded-full text-[11px] bg-[var(--sp-surface-subtle)] text-[var(--sp-text-secondary)] border border-[var(--sp-border)]">
              {t('playtest.zoneSummary', { total: rawIds.length, climax: cxCount })}
            </span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {zone.type === 'deck' && (
              <button
                type="button"
                onClick={() => onClose(true)}
                className="sp-btn-primary h-[28px] px-3 text-[11.5px] inline-flex items-center gap-1.5"
              >
                <Shuffle className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{t('playtest.closeAndShuffle')}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => onClose(false)}
              className="sp-btn h-[28px] px-2.5 text-[11.5px] inline-flex items-center gap-1"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{t('common.close')}</span>
            </button>
          </div>
        </div>

        {/* Optional trigger / context banner */}
        {initialFilter?.bannerText && (
          <div className="px-4 py-2 bg-[var(--sp-accent-soft)] border-b border-[var(--sp-accent)]/30 text-[12px] font-medium text-[var(--sp-accent)]">
            {initialFilter.bannerText}
          </div>
        )}

        {/* Filter bar */}
        <div className="px-4 py-2 border-b border-[var(--sp-border)] flex flex-wrap items-center gap-2 bg-[var(--sp-surface-subtle)]/50">
          <div className="relative flex-1 min-w-[160px] max-w-[260px]">
            <Search
              className="w-3.5 h-3.5 text-[var(--sp-text-muted)] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t('playtest.zoneSearchPlaceholder')}
              className="sp-input w-full h-[28px] pl-8 pr-2.5 text-[11.5px] rounded-[6px]"
            />
          </div>

          <div className="flex items-center gap-1">
            {(['all', 'CH', 'EV', 'CX'] as const).map((tp) => (
              <button
                key={tp}
                type="button"
                onClick={() => setTypeFilter(tp)}
                className={`h-[26px] px-2 rounded-[6px] text-[11px] font-medium cursor-pointer ${
                  typeFilter === tp
                    ? 'bg-[var(--sp-accent)] text-[var(--sp-accent-fg)]'
                    : 'bg-[var(--sp-surface)] text-[var(--sp-text-secondary)] border border-[var(--sp-border)]'
                }`}
              >
                {tp === 'all'
                  ? t('common.all')
                  : tp === 'CH'
                    ? t('ws.cardType.CH')
                    : tp === 'EV'
                      ? t('ws.cardType.EV')
                      : t('ws.cardType.CX')}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1">
            {(['all', 0, 1, 2, 3] as const).map((lv) => (
              <button
                key={String(lv)}
                type="button"
                onClick={() => setLevelFilter(lv)}
                className={`h-[26px] px-2 rounded-[6px] text-[11px] font-medium cursor-pointer ${
                  levelFilter === lv
                    ? 'bg-[var(--sp-accent)] text-[var(--sp-accent-fg)]'
                    : 'bg-[var(--sp-surface)] text-[var(--sp-text-secondary)] border border-[var(--sp-border)]'
                }`}
              >
                {lv === 'all' ? t('playtest.allLevels') : `L${lv}`}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1">
            {COLOR_DOTS.map((c) => (
              <button
                key={c.value}
                type="button"
                onClick={() => setColorFilter((prev) => (prev === c.value ? 'all' : c.value))}
                className={`h-[26px] px-2 rounded-[6px] text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer border ${
                  colorFilter === c.value
                    ? 'border-[var(--sp-accent)] bg-[var(--sp-accent-soft)] text-[var(--sp-text-primary)]'
                    : 'border-[var(--sp-border)] bg-[var(--sp-surface)] text-[var(--sp-text-secondary)]'
                }`}
              >
                <span className="w-2 h-2 rounded-full" style={{ backgroundColor: c.hex }} />
                <span>{t(c.labelKey)}</span>
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setSoulOnly((v) => !v)}
            className={`h-[26px] px-2 rounded-[6px] text-[11px] font-medium cursor-pointer border ${
              soulOnly
                ? 'border-[var(--sp-accent)] bg-[var(--sp-accent-soft)] text-[var(--sp-accent)]'
                : 'border-[var(--sp-border)] bg-[var(--sp-surface)] text-[var(--sp-text-secondary)]'
            }`}
          >
            {t('playtest.soulOnly')}
          </button>
        </div>

        {/* Card Grid */}
        <div className="flex-1 overflow-y-auto p-4">
          {filteredIds.length === 0 ? (
            <div className="py-14 text-center text-[12.5px] text-[var(--sp-text-muted)]">
              {t('playtest.zoneEmpty')}
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
              {filteredIds.map((id, idx) => {
                const card = getCardForInstance(state, id, cardsById);
                if (!card) return null;
                const rawIdx = rawIndexById.get(id) ?? idx;
                const posBadge =
                  zone.type === 'deck'
                    ? t('playtest.topIndex', { index: rawIdx + 1 })
                    : zone.type === 'stock'
                      ? rawIdx === 0
                        ? t('playtest.topPayFirst')
                        : `#${rawIdx + 1}`
                      : reverseDisplay
                        ? `#${rawIds.length - rawIdx}`
                        : `#${rawIdx + 1}`;
                const pickingStage = stagePickId === id;

                return (
                  <div
                    key={id}
                    className="rounded-[8px] border border-[var(--sp-border)] bg-[var(--sp-surface-subtle)]/60 p-2 flex flex-col gap-1.5"
                  >
                    <div className="flex items-center justify-center h-[126px]">
                      <PlaytestCardView
                        card={card}
                        portraitHeight={122}
                        landscapeWidth={132}
                        badgeText={posBadge}
                        onMouseEnter={() => onInspectCard(card)}
                        onClick={() => onInspectCard(card)}
                      />
                    </div>
                    <div className="text-[11px] font-medium text-[var(--sp-text-primary)] truncate text-center">
                      {card.name.trim() || card.cardNumber || t('common.unnamed')}
                    </div>

                    {pickingStage ? (
                      <div className="space-y-1">
                        <div className="grid grid-cols-3 gap-1">
                          {[0, 1, 2].map((slotIdx) => (
                            <button
                              key={slotIdx}
                              type="button"
                              title={getStageSlotLabel(slotIdx, lang)}
                              onClick={() => {
                                onMoveCard(id, {
                                  zone: 'stage',
                                  slotIndex: slotIdx,
                                  orientation:
                                    initialFilter?.primaryAction === 'stageRest'
                                      ? 'rest'
                                      : 'stand',
                                });
                                setStagePickId(null);
                              }}
                              className="h-[22px] rounded bg-[var(--sp-accent)] text-[var(--sp-accent-fg)] text-[9.5px] leading-none font-medium cursor-pointer truncate px-0.5"
                            >
                              {getStageSlotLabel(slotIdx, lang)}
                            </button>
                          ))}
                        </div>
                        <div className="grid grid-cols-3 gap-1">
                          {[3, 4].map((slotIdx) => (
                            <button
                              key={slotIdx}
                              type="button"
                              title={getStageSlotLabel(slotIdx, lang)}
                              onClick={() => {
                                onMoveCard(id, {
                                  zone: 'stage',
                                  slotIndex: slotIdx,
                                  orientation:
                                    initialFilter?.primaryAction === 'stageRest'
                                      ? 'rest'
                                      : 'stand',
                                });
                                setStagePickId(null);
                              }}
                              className="h-[22px] rounded bg-[var(--sp-accent)]/80 text-[var(--sp-accent-fg)] text-[9.5px] leading-none font-medium cursor-pointer truncate px-0.5"
                            >
                              {getStageSlotLabel(slotIdx, lang)}
                            </button>
                          ))}
                          <button
                            type="button"
                            onClick={() => setStagePickId(null)}
                            className="h-[22px] rounded bg-[var(--sp-surface)] border border-[var(--sp-border)] text-[10px] text-[var(--sp-text-muted)] cursor-pointer truncate px-0.5"
                          >
                            {t('common.cancel')}
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="grid grid-cols-2 gap-1">
                        <button
                          type="button"
                          onClick={() => onMoveCard(id, { zone: 'hand' })}
                          className={`h-[23px] rounded text-[10.5px] font-medium cursor-pointer truncate px-1 ${
                            initialFilter?.primaryAction === 'hand'
                              ? 'bg-[var(--sp-accent)] text-[var(--sp-accent-fg)]'
                              : 'bg-[var(--sp-surface)] border border-[var(--sp-border)] text-[var(--sp-text-primary)] hover:border-[var(--sp-accent)]'
                          }`}
                        >
                          {t('playtest.actionToHand')}
                        </button>
                        {card.cardType === 'CH' && (
                          <button
                            type="button"
                            onClick={() => setStagePickId(id)}
                            className={`h-[23px] rounded text-[10.5px] font-medium cursor-pointer truncate px-1 ${
                              initialFilter?.primaryAction === 'stageRest'
                                ? 'bg-[var(--sp-accent)] text-[var(--sp-accent-fg)]'
                                : 'bg-[var(--sp-surface)] border border-[var(--sp-border)] text-[var(--sp-text-primary)] hover:border-[var(--sp-accent)]'
                            }`}
                          >
                            {initialFilter?.primaryAction === 'stageRest'
                              ? t('playtest.actionPlayRest')
                              : t('playtest.actionPlay')}
                          </button>
                        )}
                        {zone.type !== 'stock' && (
                          <button
                            type="button"
                            onClick={() => onMoveCard(id, { zone: 'stock' })}
                            className={`h-[23px] rounded text-[10.5px] font-medium cursor-pointer truncate px-1 ${
                              initialFilter?.primaryAction === 'stock'
                                ? 'bg-[var(--sp-accent)] text-[var(--sp-accent-fg)]'
                                : 'bg-[var(--sp-surface)] border border-[var(--sp-border)] text-[var(--sp-text-secondary)] hover:border-[var(--sp-accent)]'
                            }`}
                          >
                            {t('playtest.moveToStock')}
                          </button>
                        )}
                        {zone.type !== 'waitingRoom' && (
                          <button
                            type="button"
                            onClick={() => onMoveCard(id, { zone: 'waitingRoom' })}
                            className="h-[23px] rounded text-[10.5px] font-medium bg-[var(--sp-surface)] border border-[var(--sp-border)] text-[var(--sp-text-secondary)] hover:border-[var(--sp-accent)] cursor-pointer truncate px-1"
                          >
                            {t('playtest.dest.waitingRoom')}
                          </button>
                        )}
                        {zone.type !== 'memory' && (
                          <button
                            type="button"
                            onClick={() => onMoveCard(id, { zone: 'memory' })}
                            className="h-[23px] rounded text-[10.5px] font-medium bg-[var(--sp-surface)] border border-[var(--sp-border)] text-[var(--sp-text-secondary)] hover:border-[var(--sp-accent)] cursor-pointer truncate px-1"
                          >
                            {t('playtest.moveToMemory')}
                          </button>
                        )}
                        {zone.type !== 'deck' && (
                          <button
                            type="button"
                            onClick={() => onMoveCard(id, { zone: 'deckTop' })}
                            className="h-[23px] rounded text-[10.5px] font-medium bg-[var(--sp-surface)] border border-[var(--sp-border)] text-[var(--sp-text-secondary)] hover:border-[var(--sp-accent)] cursor-pointer truncate px-1"
                          >
                            {t('playtest.toDeckTop')}
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
});
