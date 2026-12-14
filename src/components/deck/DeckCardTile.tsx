import { Minus, Plus } from 'lucide-react';
import { memo, useEffect, useRef, useState, type DragEvent, type MouseEvent } from 'react';
import { useI18n } from '../../i18n';
import type { CardColor, WSCardData } from '../../types/card';
import { useCardThumbnail } from '../../utils/cardThumbnailCache';

const COLOR_HEX: Record<CardColor, string> = {
  yellow: '#eab308',
  green: '#22c55e',
  red: '#ef4444',
  blue: '#3b82f6',
};

export interface DeckCardTileProps {
  card: WSCardData;
  source: 'deck' | 'pool';
  selected?: boolean;
  overLimit?: boolean;
  dimmed?: boolean;
  badgeText?: string;
  badgeTone?: 'default' | 'accent' | 'danger' | 'muted';
  onSelect: (card: WSCardData) => void;
  onQuickAdd?: (card: WSCardData) => void;
  onQuickRemove?: (card: WSCardData) => void;
}

export const DeckCardTile = memo(function DeckCardTile({
  card,
  source,
  selected = false,
  overLimit = false,
  dimmed = false,
  badgeText,
  badgeTone = 'default',
  onSelect,
  onQuickAdd,
  onQuickRemove,
}: DeckCardTileProps) {
  const { t } = useI18n();
  const tileRef = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = tileRef.current;
    if (!el) return;
    if (typeof IntersectionObserver === 'undefined') {
      setVisible(true);
      return;
    }
    const obs = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setVisible(true);
          obs.disconnect();
        }
      },
      { rootMargin: '220px' },
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  const thumbUrl = useCardThumbnail(card, visible);
  const isClimax = card.cardType === 'CX';

  const handleContextMenu = (e: MouseEvent<HTMLDivElement>) => {
    e.preventDefault();
    onSelect(card);
    if (source === 'pool') {
      onQuickAdd?.(card);
    } else {
      onQuickRemove?.(card);
    }
  };

  const handleDoubleClick = (e: MouseEvent<HTMLDivElement>) => {
    e.preventDefault();
    if (source === 'pool') {
      onQuickAdd?.(card);
    }
  };

  const handleDragStart = (e: DragEvent<HTMLDivElement>) => {
    e.dataTransfer.setData(
      'application/x-ws-deck-card',
      JSON.stringify({ cardId: card.id, source }),
    );
    e.dataTransfer.effectAllowed = 'copyMove';
  };

  const badgeStyle =
    badgeTone === 'danger'
      ? 'bg-[#dc2626] text-white'
      : badgeTone === 'accent'
        ? 'bg-[var(--sp-accent)] text-[var(--sp-accent-fg)]'
        : badgeTone === 'muted'
          ? 'bg-black/70 text-white/75'
          : 'bg-black/80 text-white';

  return (
    <div
      ref={tileRef}
      role="button"
      tabIndex={0}
      draggable
      onClick={() => onSelect(card)}
      onContextMenu={handleContextMenu}
      onDoubleClick={handleDoubleClick}
      onDragStart={handleDragStart}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onSelect(card);
        }
      }}
      className={`group relative rounded-[7px] overflow-hidden cursor-pointer select-none transition-transform duration-120 hover:-translate-y-0.5 ${
        isClimax ? 'aspect-[1000/718]' : 'aspect-[716/1000]'
      } ${
        overLimit
          ? 'ring-2 ring-[var(--sp-danger)] shadow-sm'
          : selected
            ? 'ring-2 ring-[var(--sp-accent)] shadow-md'
            : 'ring-1 ring-black/15 dark:ring-white/15 hover:ring-[var(--sp-accent)]'
      } ${dimmed ? 'opacity-65' : ''}`}
      style={{ backgroundColor: '#18181b' }}
    >
      {thumbUrl ? (
        <img
          src={thumbUrl}
          alt={card.name || card.cardNumber || 'WS Card'}
          draggable={false}
          className="w-full h-full object-fill block pointer-events-none"
        />
      ) : (
        /* Instant lightweight skeleton while WebP thumbnail renders */
        <div className="w-full h-full relative flex flex-col justify-between overflow-hidden pointer-events-none">
          {card.artwork.fileUrl ? (
            <img
              src={card.artwork.fileUrl}
              alt=""
              draggable={false}
              className="absolute inset-0 w-full h-full object-cover opacity-85"
            />
          ) : (
            <div
              className="absolute inset-0 opacity-25"
              style={{
                background: `linear-gradient(155deg, ${COLOR_HEX[card.color]} 0%, #09090b 85%)`,
              }}
            />
          )}
          <div
            className="relative z-10 flex items-center justify-between px-1.5 pt-1"
            style={{
              background:
                'linear-gradient(180deg, rgba(0,0,0,0.68) 0%, rgba(0,0,0,0) 100%)',
            }}
          >
            <span
              className="sp-num text-[9.5px] font-bold px-1 rounded-[3px] text-white"
              style={{ backgroundColor: COLOR_HEX[card.color] }}
            >
              {isClimax ? 'CX' : `L${card.level}`}
            </span>
            {!isClimax && (
              <span className="sp-num text-[9px] font-semibold text-white/90 drop-shadow">
                C{card.cost}
              </span>
            )}
          </div>
          <div
            className="relative z-10 px-1.5 py-1 border-t-2"
            style={{
              borderColor: COLOR_HEX[card.color],
              background:
                'linear-gradient(0deg, rgba(0,0,0,0.85) 0%, rgba(0,0,0,0.55) 100%)',
            }}
          >
            <div className="text-[9.5px] font-semibold text-white truncate leading-tight">
              {card.name || t('common.unnamed')}
            </div>
          </div>
        </div>
      )}

      {/* Quantity / Copy Badge */}
      {badgeText && (
        <span
          className={`sp-num absolute bottom-1 right-1 z-20 px-1.5 py-[1px] rounded-[4px] text-[10px] font-bold leading-tight shadow-sm pointer-events-none ${badgeStyle}`}
        >
          {badgeText}
        </span>
      )}

      {/* Subtle Hover Quick +/- Controls */}
      {(onQuickAdd || onQuickRemove) && (
        <div
          onClick={(e) => e.stopPropagation()}
          onDoubleClick={(e) => e.stopPropagation()}
          className="absolute top-1 right-1 z-20 flex items-center gap-0.5 opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity"
        >
          {onQuickRemove && (
            <button
              type="button"
              aria-label={t('deck.tileRemoveCard', { name: card.name || t('common.card') })}
              onClick={() => onQuickRemove(card)}
              className="w-5 h-5 rounded-[4px] bg-black/75 hover:bg-[#dc2626] text-white flex items-center justify-center cursor-pointer shadow"
            >
              <Minus className="w-3 h-3" aria-hidden="true" />
            </button>
          )}
          {onQuickAdd && (
            <button
              type="button"
              aria-label={t('deck.tileAddCard', { name: card.name || t('common.card') })}
              onClick={() => onQuickAdd(card)}
              className="w-5 h-5 rounded-[4px] bg-black/75 hover:bg-[var(--sp-accent)] text-white flex items-center justify-center cursor-pointer shadow"
            >
              <Plus className="w-3 h-3" aria-hidden="true" />
            </button>
          )}
        </div>
      )}
    </div>
  );
});
