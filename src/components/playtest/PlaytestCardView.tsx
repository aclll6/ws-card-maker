import { memo, type DragEvent, type MouseEvent } from 'react';
import { useI18n } from '../../i18n';
import type { CardColor, WSCardData } from '../../types/card';
import { useCardThumbnail } from '../../utils/cardThumbnailCache';
import type { CardOrientation } from '../../utils/playtestEngine';

const COLOR_HEX: Record<CardColor, string> = {
  yellow: '#eab308',
  green: '#22c55e',
  red: '#ef4444',
  blue: '#3b82f6',
};

export interface PlaytestCardViewProps {
  card: WSCardData;
  /** Portrait card height in px (width computed from 716/1000 ratio). */
  portraitHeight?: number;
  /** Landscape CX card width in px (height computed from 718/1000 ratio). */
  landscapeWidth?: number;
  orientation?: CardOrientation;
  selected?: boolean;
  highlighted?: boolean;
  dimmed?: boolean;
  dangerRing?: boolean;
  badgeText?: string;
  badgeTone?: 'default' | 'accent' | 'danger' | 'success' | 'warn';
  className?: string;
  draggable?: boolean;
  onClick?: (e: MouseEvent<HTMLDivElement>) => void;
  onDoubleClick?: (e: MouseEvent<HTMLDivElement>) => void;
  onContextMenu?: (e: MouseEvent<HTMLDivElement>) => void;
  onMouseEnter?: () => void;
  onDragStart?: (e: DragEvent<HTMLDivElement>) => void;
}

const PORTRAIT_RATIO = 716 / 1000;
const LANDSCAPE_RATIO = 718 / 1000;

export const PlaytestCardView = memo(function PlaytestCardView({
  card,
  portraitHeight = 112,
  landscapeWidth,
  orientation = 'stand',
  selected = false,
  highlighted = false,
  dimmed = false,
  dangerRing = false,
  badgeText,
  badgeTone = 'default',
  className = '',
  draggable = false,
  onClick,
  onDoubleClick,
  onContextMenu,
  onMouseEnter,
  onDragStart,
}: PlaytestCardViewProps) {
  const { t } = useI18n();
  const thumbUrl = useCardThumbnail(card, true);
  const isClimax = card.cardType === 'CX';

  const resolvedWidth = isClimax
    ? Math.round(landscapeWidth ?? portraitHeight * 1.08)
    : Math.round(portraitHeight * PORTRAIT_RATIO);
  const resolvedHeight = isClimax
    ? Math.round(resolvedWidth * LANDSCAPE_RATIO)
    : Math.round(portraitHeight);

  const rotationStyle =
    orientation === 'rest'
      ? 'rotate(90deg) scale(0.84)'
      : orientation === 'reverse'
        ? 'rotate(180deg)'
        : 'none';

  const ringClass = dangerRing
    ? 'ring-2 ring-[var(--sp-danger)] shadow-md'
    : selected
      ? 'ring-2 ring-[var(--sp-accent)] shadow-md'
      : highlighted
        ? 'ring-2 ring-emerald-500 shadow-sm'
        : 'ring-1 ring-black/20 dark:ring-white/20 hover:ring-[var(--sp-accent)]';

  const badgeClass =
    badgeTone === 'danger'
      ? 'bg-[#dc2626] text-white'
      : badgeTone === 'accent'
        ? 'bg-[var(--sp-accent)] text-[var(--sp-accent-fg)]'
        : badgeTone === 'success'
          ? 'bg-emerald-600 text-white'
          : badgeTone === 'warn'
            ? 'bg-amber-500 text-black'
            : 'bg-black/80 text-white';

  return (
    <div
      role="button"
      tabIndex={0}
      draggable={draggable}
      onClick={onClick}
      onDoubleClick={onDoubleClick}
      onContextMenu={onContextMenu}
      onMouseEnter={onMouseEnter}
      onDragStart={onDragStart}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          e.stopPropagation();
          onClick?.(e as unknown as MouseEvent<HTMLDivElement>);
        }
      }}
      className={`relative shrink-0 rounded-[6px] overflow-hidden cursor-pointer select-none transition-transform duration-150 ${ringClass} ${dimmed ? 'opacity-55' : ''} ${className}`}
      style={{
        width: `${resolvedWidth}px`,
        height: `${resolvedHeight}px`,
        backgroundColor: '#18181b',
        transform: rotationStyle,
      }}
    >
      {thumbUrl ? (
        <img
          src={thumbUrl}
          alt={card.name || card.cardNumber || 'WS Card'}
          draggable={false}
          className="w-full h-full object-fill block pointer-events-none"
        />
      ) : (
        <div className="w-full h-full relative flex flex-col justify-between p-1.5 pointer-events-none overflow-hidden">
          {card.artwork.fileUrl ? (
            <img
              src={card.artwork.fileUrl}
              alt=""
              draggable={false}
              className="absolute inset-0 w-full h-full object-cover opacity-80"
            />
          ) : (
            <div
              className="absolute inset-0 opacity-30"
              style={{
                background: `linear-gradient(155deg, ${COLOR_HEX[card.color]} 0%, #09090b 85%)`,
              }}
            />
          )}
          <div className="relative flex items-center justify-between gap-1">
            <span
              className="px-1 py-0.5 rounded text-[9px] font-bold text-white shadow"
              style={{ backgroundColor: COLOR_HEX[card.color] }}
            >
              {isClimax ? 'CX' : `L${card.level}/${card.cost}`}
            </span>
          </div>
          <div className="relative bg-black/75 rounded px-1 py-0.5 text-[9.5px] leading-tight text-white font-medium truncate">
            {card.name.trim() || card.cardNumber || t('common.unnamed')}
          </div>
        </div>
      )}

      {badgeText && (
        <span
          className={`absolute top-1 right-1 px-1.5 py-0.5 rounded-[4px] text-[9.5px] font-bold leading-none shadow pointer-events-none ${badgeClass}`}
        >
          {badgeText}
        </span>
      )}
    </div>
  );
});
