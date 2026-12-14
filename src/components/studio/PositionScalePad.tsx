import { memo, useCallback, useEffect, useRef, type KeyboardEvent, type ReactNode } from 'react';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, RotateCcw } from 'lucide-react';
import { useI18n } from '../../i18n';

export interface PositionScalePadProps {
  title: string;
  offsetX: number;
  offsetY: number;
  scale: number;
  minScale?: number;
  maxScale?: number;
  stepScale?: number;
  minOffset?: number;
  maxOffset?: number;
  stepPx?: number;
  shiftStepPx?: number;
  onChange: (patch: { offsetX?: number; offsetY?: number; scale?: number }) => void;
  onReset: () => void;
  children?: ReactNode;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export const PositionScalePad = memo(function PositionScalePad({
  title,
  offsetX,
  offsetY,
  scale,
  minScale = 0.5,
  maxScale = 1.8,
  stepScale = 0.05,
  minOffset = -120,
  maxOffset = 120,
  stepPx = 1,
  shiftStepPx = 5,
  onChange,
  onReset,
  children,
}: PositionScalePadProps) {
  const { t } = useI18n();
  const posRef = useRef({ x: offsetX, y: offsetY });
  useEffect(() => {
    posRef.current = { x: offsetX, y: offsetY };
  }, [offsetX, offsetY]);

  const padRef = useRef<HTMLDivElement>(null);
  const delayTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const repeatTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const stopRepeat = useCallback(() => {
    if (delayTimerRef.current !== null) {
      clearTimeout(delayTimerRef.current);
      delayTimerRef.current = null;
    }
    if (repeatTimerRef.current !== null) {
      clearInterval(repeatTimerRef.current);
      repeatTimerRef.current = null;
    }
  }, []);

  useEffect(() => stopRepeat, [stopRepeat]);

  const nudge = useCallback(
    (dx: number, dy: number, step: number) => {
      const nextX = clamp(posRef.current.x + dx * step, minOffset, maxOffset);
      const nextY = clamp(posRef.current.y + dy * step, minOffset, maxOffset);
      posRef.current = { x: nextX, y: nextY };
      onChange({ offsetX: nextX, offsetY: nextY });
    },
    [minOffset, maxOffset, onChange],
  );

  const startHold = useCallback(
    (dx: number, dy: number, shiftKey: boolean) => {
      stopRepeat();
      padRef.current?.focus();
      const step = shiftKey ? shiftStepPx : stepPx;
      nudge(dx, dy, step);
      delayTimerRef.current = setTimeout(() => {
        repeatTimerRef.current = setInterval(() => {
          nudge(dx, dy, step);
        }, 45);
      }, 260);
    },
    [nudge, shiftStepPx, stepPx, stopRepeat],
  );

  const handleKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const step = e.shiftKey ? shiftStepPx : stepPx;
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      nudge(0, -1, step);
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      nudge(0, 1, step);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      nudge(-1, 0, step);
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      nudge(1, 0, step);
    }
  };

  const dirBtnClass =
    'sp-btn w-7 h-7 !rounded-[6px] flex items-center justify-center text-[var(--sp-text-secondary)] hover:text-[var(--sp-text-primary)] select-none';

  return (
    <div className="rounded-[9px] bg-[var(--sp-surface-subtle)] border border-[var(--sp-border)] p-2.5 space-y-2">
      <div className="flex items-center justify-between gap-2 text-[12px]">
        <div className="flex items-center gap-2 min-w-0">
          <span className="font-medium text-[var(--sp-text-secondary)] truncate">
            {title}
          </span>
          <span className="sp-num text-[11px] text-[var(--sp-text-muted)] shrink-0">
            X {offsetX} · Y {offsetY}
          </span>
        </div>
        <button
          type="button"
          onClick={onReset}
          className="text-[11px] font-medium text-[var(--sp-accent)] hover:underline cursor-pointer shrink-0"
        >
          {t('common.reset')}
        </button>
      </div>

      <div className="flex items-center gap-3">
        <div
          ref={padRef}
          tabIndex={0}
          role="group"
          aria-label={title}
          onKeyDown={handleKeyDown}
          className="grid grid-cols-3 gap-1 p-1 rounded-[8px] shrink-0"
        >
          <div />
          <button
            type="button"
            aria-label={t('pad.moveUp')}
            title={t('pad.moveUpTitle')}
            onPointerDown={(e) => {
              e.preventDefault();
              startHold(0, -1, e.shiftKey);
            }}
            onPointerUp={stopRepeat}
            onPointerLeave={stopRepeat}
            onPointerCancel={stopRepeat}
            onClick={(e) => {
              if (e.detail === 0) nudge(0, -1, e.shiftKey ? shiftStepPx : stepPx);
            }}
            className={dirBtnClass}
          >
            <ArrowUp className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
          <div />

          <button
            type="button"
            aria-label={t('pad.moveLeft')}
            title={t('pad.moveLeftTitle')}
            onPointerDown={(e) => {
              e.preventDefault();
              startHold(-1, 0, e.shiftKey);
            }}
            onPointerUp={stopRepeat}
            onPointerLeave={stopRepeat}
            onPointerCancel={stopRepeat}
            onClick={(e) => {
              if (e.detail === 0) nudge(-1, 0, e.shiftKey ? shiftStepPx : stepPx);
            }}
            className={dirBtnClass}
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
          </button>

          <button
            type="button"
            aria-label={t('pad.center')}
            title={t('pad.center')}
            onClick={() => onChange({ offsetX: 0, offsetY: 0 })}
            className="sp-btn w-7 h-7 !rounded-[6px] flex items-center justify-center text-[var(--sp-text-muted)] hover:text-[var(--sp-accent)]"
          >
            <RotateCcw className="w-3 h-3" aria-hidden="true" />
          </button>

          <button
            type="button"
            aria-label={t('pad.moveRight')}
            title={t('pad.moveRightTitle')}
            onPointerDown={(e) => {
              e.preventDefault();
              startHold(1, 0, e.shiftKey);
            }}
            onPointerUp={stopRepeat}
            onPointerLeave={stopRepeat}
            onPointerCancel={stopRepeat}
            onClick={(e) => {
              if (e.detail === 0) nudge(1, 0, e.shiftKey ? shiftStepPx : stepPx);
            }}
            className={dirBtnClass}
          >
            <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
          </button>

          <div />
          <button
            type="button"
            aria-label={t('pad.moveDown')}
            title={t('pad.moveDownTitle')}
            onPointerDown={(e) => {
              e.preventDefault();
              startHold(0, 1, e.shiftKey);
            }}
            onPointerUp={stopRepeat}
            onPointerLeave={stopRepeat}
            onPointerCancel={stopRepeat}
            onClick={(e) => {
              if (e.detail === 0) nudge(0, 1, e.shiftKey ? shiftStepPx : stepPx);
            }}
            className={dirBtnClass}
          >
            <ArrowDown className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
          <div />
        </div>

        <div className="flex-1 min-w-0 space-y-1.5">
          <label className="block space-y-1 text-[11px] text-[var(--sp-text-secondary)]">
            <div className="flex items-center justify-between">
              <span>{t('pad.scale')}</span>
              <span className="sp-num font-medium text-[var(--sp-text-primary)]">
                {scale.toFixed(2)}×
              </span>
            </div>
            <input
              type="range"
              min={minScale}
              max={maxScale}
              step={stepScale}
              value={scale}
              onChange={(e) => onChange({ scale: Number(e.target.value) })}
              className="sp-range"
            />
          </label>
        </div>
      </div>

      {children}
    </div>
  );
});
