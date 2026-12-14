import { AnimatePresence, motion } from 'framer-motion';
import { Check, RotateCcw, X } from 'lucide-react';
import {
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { useI18n } from '../../i18n';
import type { ArtworkCrop } from '../../types/card';

interface ArtworkCropModalProps {
  open: boolean;
  imageUrl: string;
  initialCrop?: ArtworkCrop;
  isClimax: boolean;
  onClose: () => void;
  onConfirm: (crop: ArtworkCrop | undefined) => void;
}

type AspectMode = 'free' | 'portrait' | 'landscape';

type DragMode =
  | 'move'
  | 'nw'
  | 'n'
  | 'ne'
  | 'e'
  | 'se'
  | 's'
  | 'sw'
  | 'w';

const FULL_CROP: ArtworkCrop = { x: 0, y: 0, width: 100, height: 100 };

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

export function ArtworkCropModal({
  open,
  imageUrl,
  initialCrop,
  isClimax,
  onClose,
  onConfirm,
}: ArtworkCropModalProps) {
  const { t } = useI18n();
  const [crop, setCrop] = useState<ArtworkCrop>(initialCrop ?? FULL_CROP);
  const [aspectMode, setAspectMode] = useState<AspectMode>('free');
  const [naturalSize, setNaturalSize] = useState({ width: 100, height: 100 });
  const stageRef = useRef<HTMLDivElement>(null);

  const dragRef = useRef<{
    mode: DragMode;
    startX: number;
    startY: number;
    origin: ArtworkCrop;
  } | null>(null);

  useEffect(() => {
    if (open) {
      setCrop(initialCrop ?? FULL_CROP);
      setAspectMode('free');
    }
  }, [open, initialCrop]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const targetRatio =
    aspectMode === 'portrait'
      ? 63 / 88
      : aspectMode === 'landscape'
        ? 88 / 63
        : null;

  const imgAspect =
    naturalSize.height > 0 ? naturalSize.width / naturalSize.height : 1;

  // Enforce exact aspect ratio within [0, 100] bounds when user selects portrait/landscape lock
  const applyAspectMode = (mode: AspectMode) => {
    setAspectMode(mode);
    if (mode === 'free') return;

    const desiredRatio = mode === 'portrait' ? 63 / 88 : 88 / 63;
    // In % coordinates: width% / height% = k = desiredRatio / imgAspect
    const k = desiredRatio / imgAspect;
    const minSize = 10;
    const maxW = Math.min(100, 100 * k);
    const minW = Math.min(maxW, Math.max(minSize, minSize * k));

    const nextW = clamp(crop.width, minW, maxW);
    const nextH = clamp(nextW / k, 0.1, 100);
    const centerX = crop.x + crop.width / 2;
    const centerY = crop.y + crop.height / 2;
    const nextX = clamp(centerX - nextW / 2, 0, Math.max(0, 100 - nextW));
    const nextY = clamp(centerY - nextH / 2, 0, Math.max(0, 100 - nextH));

    setCrop({
      x: Math.round(nextX * 10) / 10,
      y: Math.round(nextY * 10) / 10,
      width: Math.round(nextW * 10) / 10,
      height: Math.round(nextH * 10) / 10,
    });
  };

  const startDrag = (mode: DragMode, e: ReactPointerEvent<HTMLElement>) => {
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      mode,
      startX: e.clientX,
      startY: e.clientY,
      origin: { ...crop },
    };
  };

  const handlePointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    const stage = stageRef.current;
    if (!drag || !stage) return;

    const rect = stage.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const dxPct = ((e.clientX - drag.startX) / rect.width) * 100;
    const dyPct = ((e.clientY - drag.startY) / rect.height) * 100;
    const o = drag.origin;
    const minSize = 8;

    if (drag.mode === 'move') {
      setCrop({
        ...o,
        x: clamp(o.x + dxPct, 0, 100 - o.width),
        y: clamp(o.y + dyPct, 0, 100 - o.height),
      });
      return;
    }

    if (targetRatio) {
      // Exact anchor-preserving aspect-locked resize in percentage coordinates (w / h = k)
      const k = targetRatio / imgAspect;
      const minW = Math.max(minSize, minSize * k);
      const minH = minW / k;
      const oRight = o.x + o.width;
      const oBottom = o.y + o.height;
      const oCenterX = o.x + o.width / 2;
      const oCenterY = o.y + o.height / 2;

      if (drag.mode === 'n' || drag.mode === 's') {
        const rawH = drag.mode === 'n' ? o.height - dyPct : o.height + dyPct;
        const availH = drag.mode === 'n' ? oBottom : 100 - o.y;
        const maxH = Math.min(availH, 100 / k);
        const h = clamp(rawH, Math.min(minH, maxH), maxH);
        const w = clamp(h * k, 0.1, 100);
        const left = clamp(oCenterX - w / 2, 0, Math.max(0, 100 - w));
        const top = drag.mode === 'n' ? Math.max(0, oBottom - h) : o.y;
        setCrop({
          x: Math.round(left * 10) / 10,
          y: Math.round(top * 10) / 10,
          width: Math.round(w * 10) / 10,
          height: Math.round(h * 10) / 10,
        });
        return;
      }

      if (drag.mode === 'w' || drag.mode === 'e') {
        const rawW = drag.mode === 'w' ? o.width - dxPct : o.width + dxPct;
        const availW = drag.mode === 'w' ? oRight : 100 - o.x;
        const maxW = Math.min(availW, 100 * k);
        const w = clamp(rawW, Math.min(minW, maxW), maxW);
        const h = clamp(w / k, 0.1, 100);
        const left = drag.mode === 'w' ? Math.max(0, oRight - w) : o.x;
        const top = clamp(oCenterY - h / 2, 0, Math.max(0, 100 - h));
        setCrop({
          x: Math.round(left * 10) / 10,
          y: Math.round(top * 10) / 10,
          width: Math.round(w * 10) / 10,
          height: Math.round(h * 10) / 10,
        });
        return;
      }

      // Corner handles (nw / ne / sw / se): fix opposite corner as exact anchor
      const anchorX = drag.mode.includes('w') ? oRight : o.x;
      const anchorY = drag.mode.includes('n') ? oBottom : o.y;
      const availW = drag.mode.includes('w') ? anchorX : 100 - anchorX;
      const availH = drag.mode.includes('n') ? anchorY : 100 - anchorY;
      const maxW = Math.min(availW, availH * k);
      const rawW = drag.mode.includes('w') ? o.width - dxPct : o.width + dxPct;
      const rawH = drag.mode.includes('n') ? o.height - dyPct : o.height + dyPct;
      const proposedW = Math.abs(dxPct) >= Math.abs(dyPct) * k ? rawW : rawH * k;
      const w = clamp(proposedW, Math.min(minW, maxW), maxW);
      const h = clamp(w / k, 0.1, availH);
      const left = drag.mode.includes('w') ? Math.max(0, anchorX - w) : anchorX;
      const top = drag.mode.includes('n') ? Math.max(0, anchorY - h) : anchorY;

      setCrop({
        x: Math.round(left * 10) / 10,
        y: Math.round(top * 10) / 10,
        width: Math.round(w * 10) / 10,
        height: Math.round(h * 10) / 10,
      });
      return;
    }

    let left = o.x;
    let top = o.y;
    let right = o.x + o.width;
    let bottom = o.y + o.height;

    if (drag.mode.includes('w')) {
      left = clamp(o.x + dxPct, 0, right - minSize);
    }
    if (drag.mode.includes('e')) {
      right = clamp(o.x + o.width + dxPct, left + minSize, 100);
    }
    if (drag.mode.includes('n')) {
      top = clamp(o.y + dyPct, 0, bottom - minSize);
    }
    if (drag.mode.includes('s')) {
      bottom = clamp(o.y + o.height + dyPct, top + minSize, 100);
    }

    const w = right - left;
    const h = bottom - top;

    setCrop({
      x: Math.round(left * 10) / 10,
      y: Math.round(top * 10) / 10,
      width: Math.round(clamp(w, minSize, 100 - left) * 10) / 10,
      height: Math.round(clamp(h, minSize, 100 - top) * 10) / 10,
    });
  };

  const endDrag = () => {
    dragRef.current = null;
  };

  const handleConfirm = () => {
    const isFull =
      crop.x <= 0.2 &&
      crop.y <= 0.2 &&
      crop.width >= 99.6 &&
      crop.height >= 99.6;
    onConfirm(isFull ? undefined : crop);
    onClose();
  };

  const HANDLES: { mode: DragMode; style: React.CSSProperties; cursor: string }[] = [
    { mode: 'nw', style: { left: -6, top: -6 }, cursor: 'nwse-resize' },
    { mode: 'n', style: { left: '50%', top: -6, transform: 'translateX(-50%)' }, cursor: 'ns-resize' },
    { mode: 'ne', style: { right: -6, top: -6 }, cursor: 'nesw-resize' },
    { mode: 'e', style: { right: -6, top: '50%', transform: 'translateY(-50%)' }, cursor: 'ew-resize' },
    { mode: 'se', style: { right: -6, bottom: -6 }, cursor: 'nwse-resize' },
    { mode: 's', style: { left: '50%', bottom: -6, transform: 'translateX(-50%)' }, cursor: 'ns-resize' },
    { mode: 'sw', style: { left: -6, bottom: -6 }, cursor: 'nesw-resize' },
    { mode: 'w', style: { left: -6, top: '50%', transform: 'translateY(-50%)' }, cursor: 'ew-resize' },
  ];

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-center justify-center p-6 bg-black/55 backdrop-blur-md"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.97, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 8 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            role="dialog"
            aria-modal="true"
            aria-label={t('crop.title')}
            className="w-full max-w-3xl rounded-[14px] border border-[var(--sp-border-strong)] p-5 flex flex-col gap-4"
            style={{
              backgroundColor: 'var(--sp-popover-bg)',
              boxShadow: 'var(--sp-popover-shadow)',
              color: 'var(--sp-text-primary)',
            }}
          >
            {/* Header */}
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-[14px] font-semibold">{t('crop.title')}</h3>
                <p className="text-[12px] text-[var(--sp-text-muted)] mt-0.5">
                  {t('crop.subtitle', {
                    hint: isClimax ? t('crop.hintLandscape') : t('crop.hintPortrait'),
                  })}
                </p>
              </div>
              <button
                type="button"
                aria-label={t('crop.closeLabel')}
                onClick={onClose}
                className="sp-icon-btn"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            {/* Aspect Ratio Toolbar */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="sp-segmented grid-cols-3 h-[30px] items-center">
                {(
                  [
                    { id: 'free', label: t('crop.ratioFree') },
                    { id: 'portrait', label: t('crop.ratioPortrait') },
                    { id: 'landscape', label: t('crop.ratioLandscape') },
                  ] as const
                ).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    aria-pressed={aspectMode === m.id}
                    onClick={() => applyAspectMode(m.id)}
                    className="sp-segmented-item px-3 h-full text-[12px]"
                  >
                    {m.label}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => {
                  setAspectMode('free');
                  setCrop(FULL_CROP);
                }}
                className="sp-btn h-[30px] px-3 text-[12px] inline-flex items-center gap-1.5"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                {t('crop.resetOriginal')}
              </button>
            </div>

            {/* Interactive Crop Stage */}
            <div
              className="flex items-center justify-center rounded-[10px] bg-black/55 p-4 min-h-[360px] max-h-[60vh] overflow-hidden"
              onPointerMove={handlePointerMove}
              onPointerUp={endDrag}
              onPointerCancel={endDrag}
            >
              <div
                ref={stageRef}
                className="relative inline-block select-none"
                style={{ maxHeight: '52vh', maxWidth: '100%' }}
              >
                <img
                  src={imageUrl}
                  alt="Crop source"
                  draggable={false}
                  onLoad={(e) => {
                    const el = e.currentTarget;
                    setNaturalSize({
                      width: el.naturalWidth || 100,
                      height: el.naturalHeight || 100,
                    });
                  }}
                  className="block max-h-[52vh] max-w-full object-contain rounded-lg"
                />

                {/* Dimmed overlay outside selection */}
                <div
                  className="absolute inset-0 pointer-events-none rounded-lg"
                  style={{
                    background: 'rgba(0, 0, 0, 0.52)',
                    clipPath: `polygon(0% 0%, 100% 0%, 100% 100%, 0% 100%, 0% ${crop.y}%, ${crop.x}% ${crop.y}%, ${crop.x}% ${crop.y + crop.height}%, ${crop.x + crop.width}% ${crop.y + crop.height}%, ${crop.x + crop.width}% ${crop.y}%, 0% ${crop.y}%)`,
                  }}
                />

                {/* Active Draggable Crop Box */}
                <div
                  onPointerDown={(e) => startDrag('move', e)}
                  style={{
                    position: 'absolute',
                    left: `${crop.x}%`,
                    top: `${crop.y}%`,
                    width: `${crop.width}%`,
                    height: `${crop.height}%`,
                    border: '2px solid #ffffff',
                    boxShadow: '0 0 0 1px rgba(0,0,0,0.65)',
                    cursor: 'move',
                  }}
                >
                  {/* Rule of thirds guide lines */}
                  <div className="absolute inset-0 pointer-events-none grid grid-cols-3 grid-rows-3 opacity-35">
                    <div className="border-r border-b border-white/70" />
                    <div className="border-r border-b border-white/70" />
                    <div className="border-b border-white/70" />
                    <div className="border-r border-b border-white/70" />
                    <div className="border-r border-b border-white/70" />
                    <div className="border-b border-white/70" />
                    <div className="border-r border-white/70" />
                    <div className="border-r border-white/70" />
                    <div />
                  </div>

                  {/* 8 Resize Handles */}
                  {HANDLES.map((h) => (
                    <div
                      key={h.mode}
                      onPointerDown={(e) => startDrag(h.mode, e)}
                      style={{
                        position: 'absolute',
                        width: 12,
                        height: 12,
                        borderRadius: 999,
                        backgroundColor: '#ffffff',
                        border: '2px solid #0f172a',
                        cursor: h.cursor,
                        ...h.style,
                      }}
                    />
                  ))}
                </div>
              </div>
            </div>

            {/* Footer */}
            <div className="flex items-center justify-between text-[12px]">
              <span className="sp-num text-[var(--sp-text-muted)] font-mono">
                {t('crop.selectionInfo', {
                  x: crop.x.toFixed(1),
                  y: crop.y.toFixed(1),
                  w: crop.width.toFixed(1),
                  h: crop.height.toFixed(1),
                })}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="sp-btn h-[32px] px-4 text-[12.5px]"
                >
                  {t('common.cancel')}
                </button>
                <button
                  type="button"
                  onClick={handleConfirm}
                  className="sp-btn-primary h-[32px] px-4 text-[12.5px] inline-flex items-center gap-1.5"
                >
                  <Check className="w-3.5 h-3.5" aria-hidden="true" />
                  {t('crop.apply')}
                </button>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
