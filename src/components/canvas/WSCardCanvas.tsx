import {
  forwardRef,
  memo,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent,
  type ReactNode,
} from 'react';
import { parseEffectLines, type EffectToken } from '../../parser/effectParser';
import {
  SP_COPYRIGHT_WIDTH_DEFAULT,
  SP_COPYRIGHT_WIDTH_MAX,
  SP_COPYRIGHT_WIDTH_MIN,
  type ArtworkConfig,
  type CardColor,
  type CardLanguage,
  type SignatureFinish,
  type WSCardData,
} from '../../types/card';
import { computeArtworkPlacement } from '../../utils/artworkGeometry';
import { resolveMseAssets } from '../../utils/mseAssets';
import { CnSymbolIcon, CounterClauseBadge, LinkClauseBadge } from '../icons/CnSymbols';
import OfficialSoulBadge from './OfficialSoulBadge';
import OfficialTraitCapsule from './OfficialTraitCapsule';
import { OfficialPowerTab } from './OfficialArtText';

export const PORTRAIT_WIDTH = 716;
export const PORTRAIT_HEIGHT = 1000;
export const LANDSCAPE_WIDTH = 1000;
export const LANDSCAPE_HEIGHT = 718;

const MSE_PORTRAIT_W = 448;
const MSE_PORTRAIT_H = 626;
const MSE_LANDSCAPE_W = 626;
const MSE_LANDSCAPE_H = 448;

const COLOR_ACCENT_RGB: Record<CardColor, string> = {
  yellow: '234, 179, 8',
  green: '34, 197, 94',
  red: '220, 38, 38',
  blue: '37, 99, 235',
};

export interface WSCardCanvasProps {
  card: WSCardData;
  /** Preview display scale (use 1 for full-resolution export) */
  displayScale?: number;
  /** Enable pointer drag & wheel zoom on artwork layer */
  interactive?: boolean;
  /** Live pointer tilt (-1 ~ 1), kept optional for backwards compatibility */
  tilt?: { x: number; y: number };
  /** Callback invoked when interactive artwork manipulation changes transform */
  onArtworkChange?: (patch: Partial<ArtworkConfig>) => void;
  className?: string;
}

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

function useWebfontsVersion(): number {
  const [version, setVersion] = useState(0);
  useEffect(() => {
    if (typeof document === 'undefined' || !('fonts' in document)) return;
    let active = true;
    const bump = () => {
      if (active) setVersion((v) => v + 1);
    };
    void document.fonts.ready.then(bump);
    document.fonts.addEventListener?.('loadingdone', bump);
    return () => {
      active = false;
      document.fonts.removeEventListener?.('loadingdone', bump);
    };
  }, []);
  return version;
}

function AutoShrinkText({
  text,
  maxWidth,
  fontKey,
  style,
  className,
}: {
  text: string;
  maxWidth: number;
  fontKey?: string;
  style?: CSSProperties;
  className?: string;
}) {
  const spanRef = useRef<HTMLSpanElement>(null);
  const fontsVersion = useWebfontsVersion();

  useLayoutEffect(() => {
    const el = spanRef.current;
    if (!el || maxWidth <= 0) return;
    el.style.transform = '';
    const w = el.scrollWidth;
    if (w > maxWidth) {
      const ratio = Math.max(0.45, maxWidth / w);
      el.style.transform = `scaleX(${ratio.toFixed(4)})`;
    }
  }, [text, maxWidth, fontKey, fontsVersion]);

  return (
    <span
      ref={spanRef}
      className={className}
      style={{
        display: 'inline-block',
        whiteSpace: 'nowrap',
        transformOrigin: 'center center',
        ...style,
      }}
    >
      {text}
    </span>
  );
}

type EffectRenderBlock =
  | { kind: 'spacer' }
  | { kind: 'line'; tokens: EffectToken[] }
  | { kind: 'replay'; lines: EffectToken[][] };

function hasReplayKeyword(tokens: EffectToken[]): boolean {
  return tokens.some(
    (t) =>
      (t.type === 'keyword' && t.symbol === '回放') ||
      ((t.type === 'bold' || t.type === 'redText') && hasReplayKeyword(t.tokens)),
  );
}

function startsWithAbilityTiming(tokens: EffectToken[]): boolean {
  if (tokens.length === 0) return false;
  return (
    tokens[0].type === 'timing' ||
    ((tokens[0].type === 'bold' || tokens[0].type === 'redText') &&
      startsWithAbilityTiming(tokens[0].tokens))
  );
}

function groupEffectBlocks(rawLines: EffectToken[][]): EffectRenderBlock[] {
  // Trim leading/trailing empty lines and collapse consecutive blank lines to at most 1 spacer
  const normalized: EffectToken[][] = [];
  for (const line of rawLines) {
    const isEmpty = line.length === 0;
    if (isEmpty && (normalized.length === 0 || normalized[normalized.length - 1].length === 0)) {
      continue;
    }
    normalized.push(line);
  }
  while (normalized.length > 0 && normalized[normalized.length - 1].length === 0) {
    normalized.pop();
  }

  const blocks: EffectRenderBlock[] = [];
  let i = 0;
  while (i < normalized.length) {
    const line = normalized[i];
    if (line.length === 0) {
      blocks.push({ kind: 'spacer' });
      i += 1;
      continue;
    }
    if (hasReplayKeyword(line)) {
      const replayLines: EffectToken[][] = [line];
      let j = i + 1;
      while (j < normalized.length) {
        const nextLine = normalized[j];
        if (
          nextLine.length === 0 ||
          startsWithAbilityTiming(nextLine) ||
          hasReplayKeyword(nextLine)
        ) {
          break;
        }
        replayLines.push(nextLine);
        j += 1;
      }
      blocks.push({ kind: 'replay', lines: replayLines });
      i = j;
      continue;
    }
    blocks.push({ kind: 'line', tokens: line });
    i += 1;
  }
  return blocks;
}

function computeLineHeightForSize(fontSize: number, isClimax: boolean): number {
  if (isClimax) {
    if (fontSize >= 17.5) return 1.36;
    if (fontSize >= 15.5) return 1.31;
    if (fontSize >= 13.5) return 1.26;
    return 1.21;
  }
  if (fontSize >= 19.5) return 1.36;
  if (fontSize >= 17.5) return 1.31;
  if (fontSize >= 15) return 1.26;
  return 1.21;
}

const MIN_EFFECT_FONT_SIZE = 11.5;

/**
 * Circular multi-ring white text-shadow halo for sharp-cornered JP/EN SSP effect fonts.
 * Produces true rounded outer corners/joins (unlike Chromium's mitered -webkit-text-stroke)
 * and renders identically in live DOM and html-to-image PNG exports.
 */
const SP_ROUNDED_WHITE_TEXT_SHADOW = (() => {
  const shadows: string[] = [];
  // Inner solid fill ring (r = 1.0px, 8 angles)
  for (let i = 0; i < 8; i += 1) {
    const a = (i * Math.PI * 2) / 8;
    const x = (Math.cos(a) * 1.0).toFixed(2);
    const y = (Math.sin(a) * 1.0).toFixed(2);
    shadows.push(`${x}px ${y}px 0 #ffffff`);
  }
  // Outer rounded contour ring (r = 1.9px, 16 angles)
  for (let i = 0; i < 16; i += 1) {
    const a = (i * Math.PI * 2) / 16;
    const x = (Math.cos(a) * 1.9).toFixed(2);
    const y = (Math.sin(a) * 1.9).toFixed(2);
    shadows.push(`${x}px ${y}px 0.25px #ffffff`);
  }
  shadows.push('0 0 1.4px rgba(255,255,255,0.95)');
  return shadows.join(', ');
})();

function AutoFitEffectContent({
  effectText,
  effectBlocks,
  cardLanguage,
  isClimax,
  isOfficialSp,
  isTopEffectBox = false,
  contentMaxHeight,
}: {
  effectText: string;
  effectBlocks: EffectRenderBlock[];
  cardLanguage: CardLanguage;
  isClimax: boolean;
  isOfficialSp: boolean;
  isTopEffectBox?: boolean;
  contentMaxHeight: number;
}) {
  const baseFontSize =
    cardLanguage === 'en' ? (isClimax ? 16 : 18.5) : isClimax ? 17 : 20;
  const fontsVersion = useWebfontsVersion();
  const fitKey = `${cardLanguage}|${isClimax ? 1 : 0}|${isOfficialSp ? 1 : 0}|${isTopEffectBox ? 1 : 0}|${contentMaxHeight}|${fontsVersion}|${effectText}`;
  const [fitState, setFitState] = useState<{ key: string; fontSize: number }>(() => ({
    key: fitKey,
    fontSize: baseFontSize,
  }));
  const contentRef = useRef<HTMLDivElement>(null);

  const fontSize = fitState.key === fitKey ? fitState.fontSize : baseFontSize;
  const lineHeight = computeLineHeightForSize(fontSize, isClimax);

  useLayoutEffect(() => {
    const el = contentRef.current;
    if (!el || contentMaxHeight <= 0) return;

    const overflow = el.scrollHeight - contentMaxHeight;
    if (overflow > 1 && fontSize > MIN_EFFECT_FONT_SIZE) {
      const ratio = Math.max(
        0.55,
        Math.min(0.96, Math.sqrt(contentMaxHeight / el.scrollHeight)),
      );
      let next = Math.max(
        MIN_EFFECT_FONT_SIZE,
        Math.floor(fontSize * ratio * 2) / 2,
      );
      if (next >= fontSize) {
        next = Math.max(MIN_EFFECT_FONT_SIZE, fontSize - 0.5);
      }
      if (next < fontSize) {
        setFitState({ key: fitKey, fontSize: next });
      }
    }
  }, [fitKey, fontSize, contentMaxHeight]);

  return (
    <div
      ref={contentRef}
      style={{
        color: '#111111',
        fontSize,
        lineHeight,
        fontWeight: cardLanguage === 'ja' ? 300 : cardLanguage === 'en' ? 400 : 500,
        letterSpacing: cardLanguage === 'en' ? '0em' : '-0.01em',
        textAlign: 'left',
        wordBreak: cardLanguage === 'en' ? 'normal' : 'break-word',
        overflowWrap: 'break-word',
        ...(isOfficialSp
          ? cardLanguage === 'ja' || cardLanguage === 'en'
            ? {
                WebkitTextStroke: '0',
                textShadow: SP_ROUNDED_WHITE_TEXT_SHADOW,
              }
            : {
                WebkitTextStroke: '3.6px #ffffff',
                paintOrder: 'stroke fill',
                textShadow: '0 0 1.5px rgba(255,255,255,0.95)',
              }
          : undefined),
      }}
    >
      {effectBlocks.map((block, blockIdx) => {
        if (block.kind === 'spacer') {
          return <div key={blockIdx} style={{ height: '0.4em' }} />;
        }
        if (block.kind === 'replay') {
          return (
            <div
              key={blockIdx}
              style={{
                border: '2.5px solid #009933',
                borderRadius: 1,
                padding: '4px 8px',
                marginTop: blockIdx === 0 ? 0 : 5,
                background: 'transparent',
              }}
            >
              {block.lines.map((lineTokens, subIdx) => (
                <p
                  key={subIdx}
                  style={{ margin: subIdx === 0 ? 0 : '2.5px 0 0 0' }}
                >
                  {lineTokens.map((token, tokenIdx) =>
                    renderEffectToken(
                      token,
                      tokenIdx,
                      fontSize,
                      cardLanguage,
                      isOfficialSp,
                    ),
                  )}
                </p>
              ))}
            </div>
          );
        }
        return (
          <p
            key={blockIdx}
            style={{
              margin: blockIdx === 0 ? 0 : '3px 0 0 0',
            }}
          >
            {block.tokens.map((token, tokenIdx) =>
              renderEffectToken(
                token,
                tokenIdx,
                fontSize,
                cardLanguage,
                isOfficialSp,
              ),
            )}
          </p>
        );
      })}
    </div>
  );
}

function getSignatureFilter(finish: SignatureFinish): string {
  switch (finish) {
    case 'gold':
      return 'sepia(1) saturate(3.4) hue-rotate(10deg) brightness(1.08) drop-shadow(0 1px 2px rgba(0,0,0,0.65))';
    case 'silver':
      return 'grayscale(1) contrast(1.25) brightness(1.38) drop-shadow(0 1px 2px rgba(0,0,0,0.65))';
    case 'holo':
      return 'saturate(1.9) contrast(1.15) hue-rotate(24deg) drop-shadow(0 0 3px rgba(255,255,255,0.65)) drop-shadow(0 1px 2px rgba(0,0,0,0.65))';
    case 'original':
    default:
      return 'drop-shadow(0 1px 2px rgba(0,0,0,0.45))';
  }
}

function getSignatureTextStyle(finish: SignatureFinish): CSSProperties {
  switch (finish) {
    case 'gold':
      return {
        backgroundImage:
          'linear-gradient(135deg, #fef08a 0%, #eab308 42%, #fde047 68%, #a16207 100%)',
        WebkitBackgroundClip: 'text',
        color: 'transparent',
        filter: 'drop-shadow(0 2px 3px rgba(0,0,0,0.75))',
      };
    case 'silver':
      return {
        backgroundImage:
          'linear-gradient(135deg, #ffffff 0%, #cbd5e1 45%, #f8fafc 70%, #64748b 100%)',
        WebkitBackgroundClip: 'text',
        color: 'transparent',
        filter: 'drop-shadow(0 2px 3px rgba(0,0,0,0.75))',
      };
    case 'holo':
      return {
        backgroundImage:
          'linear-gradient(125deg, #f472b6 0%, #fde047 28%, #4ade80 55%, #38bdf8 80%, #c084fc 100%)',
        WebkitBackgroundClip: 'text',
        color: 'transparent',
        filter: 'drop-shadow(0 2px 3px rgba(0,0,0,0.75))',
      };
    case 'original':
    default:
      return {
        color: '#ffffff',
        textShadow: '0 2px 4px rgba(0,0,0,0.85)',
      };
  }
}

function renderEffectToken(
  token: EffectToken,
  idx: number,
  symbolSize: number,
  language: CardLanguage,
  isOfficialSp: boolean,
): ReactNode {
  switch (token.type) {
    case 'timing':
    case 'keyword':
    case 'limit':
    case 'state':
    case 'trigger':
      return (
        <CnSymbolIcon
          key={idx}
          token={token.symbol}
          size={symbolSize}
          language={language}
          className="mx-[1.5px]"
        />
      );
    case 'cost':
      return (
        <CnSymbolIcon
          key={idx}
          token={token.symbol}
          size={symbolSize}
          language={language}
        />
      );
    case 'counter':
      return (
        <CounterClauseBadge
          key={idx}
          power={token.power}
          level={token.level}
          size={symbolSize}
          language={language}
          className="mx-[1.5px]"
        />
      );
    case 'link':
      return (
        <LinkClauseBadge
          key={idx}
          label={token.label}
          size={symbolSize}
          language={language}
          className="mx-[1.5px]"
        />
      );
    case 'redText':
      return (
        <span key={idx} style={{ color: '#DC1E1E', fontWeight: 800 }}>
          {token.tokens.map((child, childIdx) =>
            renderEffectToken(child, childIdx, symbolSize, language, isOfficialSp),
          )}
        </span>
      );
    case 'italicText':
      return (
        <span
          key={idx}
          style={{
            fontFamily: 'var(--ws-font-italic)',
            fontStyle: 'italic',
            color: isOfficialSp ? '#2d2d2d' : '#4a4a4a',
          }}
        >
          (
          {token.tokens.map((child, childIdx) =>
            renderEffectToken(child, childIdx, symbolSize, language, isOfficialSp),
          )}
          )
        </span>
      );
    case 'bold':
      return (
        <span
          key={idx}
          style={{
            fontWeight: 800,
            fontSynthesisWeight: 'auto',
          }}
        >
          {token.tokens.map((child, childIdx) =>
            renderEffectToken(child, childIdx, symbolSize, language, isOfficialSp),
          )}
        </span>
      );
    case 'trait':
      return <span key={idx}>{token.raw}</span>;
    case 'cardName':
      return <span key={idx}>{token.raw}</span>;
    case 'text':
      return <span key={idx}>{token.value}</span>;
    case 'newline':
      return null;
  }
}

export const WSCardCanvas = memo(
  forwardRef<HTMLDivElement, WSCardCanvasProps>(function WSCardCanvas(
    {
      card,
      displayScale = 1,
      interactive = false,
      onArtworkChange,
      className,
    },
    ref,
  ) {
    const isClimax = card.cardType === 'CX';
    const cardLanguage: CardLanguage = card.language ?? 'zh';
    const logicalWidth = isClimax ? LANDSCAPE_WIDTH : PORTRAIT_WIDTH;
    const logicalHeight = isClimax ? LANDSCAPE_HEIGHT : PORTRAIT_HEIGHT;

    const sx = isClimax
      ? LANDSCAPE_WIDTH / MSE_LANDSCAPE_W
      : PORTRAIT_WIDTH / MSE_PORTRAIT_W;
    const sy = isClimax
      ? LANDSCAPE_HEIGHT / MSE_LANDSCAPE_H
      : PORTRAIT_HEIGHT / MSE_PORTRAIT_H;

    const activeTraits = useMemo(
      () => card.traits.map((t) => t.trim()).filter(Boolean).slice(0, 3),
      [card.traits],
    );

    const isOfficialSp = card.foilMode === 'sp';

    const artImgRef = useRef<HTMLImageElement>(null);
    const [artNaturalMeta, setArtNaturalMeta] = useState<{
      url: string;
      width: number;
      height: number;
    }>({ url: '', width: 0, height: 0 });

    useLayoutEffect(() => {
      const url = card.artwork.fileUrl;
      const img = artImgRef.current;
      if (!url || !img) return;
      if (img.complete && img.naturalWidth > 0 && img.naturalHeight > 0) {
        setArtNaturalMeta((prev) =>
          prev.url === url &&
          prev.width === img.naturalWidth &&
          prev.height === img.naturalHeight
            ? prev
            : { url, width: img.naturalWidth, height: img.naturalHeight },
        );
      }
    }, [card.artwork.fileUrl]);

    const artNaturalSize = useMemo(
      () =>
        artNaturalMeta.url === card.artwork.fileUrl
          ? { width: artNaturalMeta.width, height: artNaturalMeta.height }
          : { width: 0, height: 0 },
      [artNaturalMeta, card.artwork.fileUrl],
    );

    const assets = useMemo(
      () =>
        resolveMseAssets({
          cardType: card.cardType,
          color: card.color,
          side: card.side,
          level: card.level,
          cost: card.cost,
          soul: card.soul,
          traitCount: activeTraits.length,
          trigger: card.trigger,
          secondaryTrigger: card.secondaryTrigger,
          hasCounter: card.hasCounter,
          hasAlarm: card.hasAlarm,
          backupIcon: card.backupIcon,
          foilMode: isOfficialSp ? 'sp' : 'none',
        }),
      [
        card.cardType,
        card.color,
        card.side,
        card.level,
        card.cost,
        card.soul,
        activeTraits.length,
        card.trigger,
        card.secondaryTrigger,
        card.hasCounter,
        card.hasAlarm,
        card.backupIcon,
        isOfficialSp,
      ],
    );

    const hasEffectText = card.effectText.trim().length > 0;
    const effectBlocks = useMemo(
      () =>
        hasEffectText
          ? groupEffectBlocks(parseEffectLines(card.effectText, cardLanguage))
          : [],
      [card.effectText, cardLanguage, hasEffectText],
    );

    // Interactive drag & wheel zoom state for Z1 artwork (rAF-coalesced)
    const dragRef = useRef<{
      pointerId: number;
      startClientX: number;
      startClientY: number;
      originX: number;
      originY: number;
    } | null>(null);
    const dragRafRef = useRef<number | null>(null);
    const pendingDragPosRef = useRef<{ x: number; y: number } | null>(null);

    useEffect(() => {
      return () => {
        if (dragRafRef.current !== null) {
          cancelAnimationFrame(dragRafRef.current);
          dragRafRef.current = null;
        }
      };
    }, []);

    const handlePointerDown = (e: PointerEvent<HTMLDivElement>) => {
      if (
        !interactive ||
        !onArtworkChange ||
        e.button !== 0 ||
        !card.artwork.fileUrl
      ) {
        return;
      }
      e.preventDefault();
      e.currentTarget.setPointerCapture(e.pointerId);
      dragRef.current = {
        pointerId: e.pointerId,
        startClientX: e.clientX,
        startClientY: e.clientY,
        originX: card.artwork.x,
        originY: card.artwork.y,
      };
    };

    const handlePointerMove = (e: PointerEvent<HTMLDivElement>) => {
      const drag = dragRef.current;
      if (!drag || drag.pointerId !== e.pointerId || !onArtworkChange) return;
      const safeScale = displayScale > 0 ? displayScale : 1;
      const dx = (e.clientX - drag.startClientX) / safeScale;
      const dy = (e.clientY - drag.startClientY) / safeScale;
      pendingDragPosRef.current = {
        x: Math.round((drag.originX + dx) * 10) / 10,
        y: Math.round((drag.originY + dy) * 10) / 10,
      };
      if (dragRafRef.current === null) {
        dragRafRef.current = requestAnimationFrame(() => {
          dragRafRef.current = null;
          if (pendingDragPosRef.current) {
            const next = pendingDragPosRef.current;
            pendingDragPosRef.current = null;
            onArtworkChange(next);
          }
        });
      }
    };

    const handlePointerUp = (e: PointerEvent<HTMLDivElement>) => {
      if (dragRef.current?.pointerId === e.pointerId) {
        dragRef.current = null;
        if (dragRafRef.current !== null) {
          cancelAnimationFrame(dragRafRef.current);
          dragRafRef.current = null;
        }
        if (pendingDragPosRef.current && onArtworkChange) {
          const next = pendingDragPosRef.current;
          pendingDragPosRef.current = null;
          onArtworkChange(next);
        }
      }
    };

    const innerCardRef = useRef<HTMLDivElement | null>(null);
    const setCardContainerRef = useCallback(
      (node: HTMLDivElement | null) => {
        innerCardRef.current = node;
        if (typeof ref === 'function') {
          ref(node);
        } else if (ref) {
          ref.current = node;
        }
      },
      [ref],
    );

    const wheelStateRef = useRef({
      interactive,
      hasArtwork: Boolean(card.artwork.fileUrl),
      scale: card.artwork.scale,
      onArtworkChange,
    });
    wheelStateRef.current = {
      interactive,
      hasArtwork: Boolean(card.artwork.fileUrl),
      scale: card.artwork.scale,
      onArtworkChange,
    };

    useEffect(() => {
      const el = innerCardRef.current;
      if (!el) return;
      const onNativeWheel = (e: globalThis.WheelEvent) => {
        const cur = wheelStateRef.current;
        if (!cur.interactive || !cur.onArtworkChange || !cur.hasArtwork) return;
        e.preventDefault();
        const factor = e.deltaY < 0 ? 1.06 : 0.94;
        const nextScale = clamp(
          Math.round(cur.scale * factor * 1000) / 1000,
          0.1,
          8,
        );
        cur.onArtworkChange({ scale: nextScale });
      };
      el.addEventListener('wheel', onNativeWheel, { passive: false });
      return () => el.removeEventListener('wheel', onNativeWheel);
    }, []);

    const artworkPlacement = useMemo(
      () =>
        computeArtworkPlacement(
          logicalWidth,
          logicalHeight,
          artNaturalSize.width || logicalWidth,
          artNaturalSize.height || logicalHeight,
          card.artwork,
        ),
      [logicalWidth, logicalHeight, artNaturalSize, card.artwork],
    );

    const accentRgb = COLOR_ACCENT_RGB[card.color] ?? COLOR_ACCENT_RGB.blue;

    const isTripleTrait = activeTraits.length >= 3;
    const isLongSecondTrait =
      !isTripleTrait && card.traitBoxLayout === 'long-second';
    const isTopEffectBox = !isClimax && card.effectBoxPosition === 'top';
    const traitSlot1Text = activeTraits.length >= 2 ? activeTraits[0] : '';
    const traitSlot2Text =
      activeTraits.length >= 2
        ? activeTraits[1]
        : activeTraits.length === 1
          ? activeTraits[0]
          : '';
    const traitSlot3Text = isTripleTrait ? activeTraits[2] : '';

    const copyrightColor = card.side === 'schwarz' ? '#f0bc2e' : '#967814';
    const copyrightLineText = [
      card.copyright?.trim(),
      card.illustrator?.trim() ? `illust.${card.illustrator.trim()}` : '',
    ]
      .filter(Boolean)
      .join('  ');

    const defaultCopyrightWidth = isClimax ? 510 : SP_COPYRIGHT_WIDTH_DEFAULT;
    const spCopyrightPillWidth =
      isOfficialSp && typeof card.spCopyrightWidth === 'number'
        ? Math.max(
            SP_COPYRIGHT_WIDTH_MIN,
            Math.min(isClimax ? 580 : SP_COPYRIGHT_WIDTH_MAX, Math.round(card.spCopyrightWidth)),
          )
        : defaultCopyrightWidth;
    const copyrightCenterX = isClimax ? 671 : 358;
    const copyrightBoxWidth = isOfficialSp ? spCopyrightPillWidth : defaultCopyrightWidth;
    const copyrightBoxLeft = isOfficialSp
      ? Math.round(copyrightCenterX - spCopyrightPillWidth / 2)
      : isClimax
        ? 416
        : 104;
    const spCopyrightImgWidth = Math.max(540, spCopyrightPillWidth + 32);

    const showFlavor = Boolean(card.showFlavorText && card.flavorText?.trim());
    const isFlavorBlack = card.flavorStyle === 'black';
    const flavorGradient = isFlavorBlack
      ? 'linear-gradient(90deg, rgba(15,15,18,0) 0%, rgba(15,15,18,0.82) 14%, rgba(15,15,18,0.88) 50%, rgba(15,15,18,0.82) 86%, rgba(15,15,18,0) 100%)'
      : 'linear-gradient(90deg, rgba(255,255,255,0) 0%, rgba(255,255,255,0.86) 14%, rgba(255,255,255,0.92) 50%, rgba(255,255,255,0.86) 86%, rgba(255,255,255,0) 100%)';

    const serialText = `${card.cardNumber}${card.rarity ? ` ${card.rarity}` : ''}`;

    const serialBox = isClimax
      ? { left: 420, top: 647, width: 136, height: 12 }
      : card.cardType === 'CH'
        ? { left: 65, top: 888, width: 132, height: 12 }
        : { left: 68, top: 928, width: 124, height: 12 };

    const nameBox = isClimax
      ? isOfficialSp
        ? { left: 572, top: 632, width: 388, height: 41, fontSize: 31 }
        : { left: 604, top: 632, width: 324, height: 40, fontSize: 31 }
      : card.cardType === 'CH'
        ? isOfficialSp
          ? { left: 214, top: 890, width: 364, height: 41, fontSize: 30 }
          : {
              left: 244,
              top: 891,
              width: 336,
              height: 39,
              fontSize: 30,
            }
        : isOfficialSp
          ? { left: 214, top: 914, width: 364, height: 41, fontSize: 30 }
          : {
              left: 244,
              top: 915,
              width: 336,
              height: 40,
              fontSize: 30,
            };

    const nameCenterY = nameBox.top + nameBox.height / 2;
    const chEvLogoHeight = isOfficialSp ? 42 : 38;
    const chEvLogoTop = Math.round(nameCenterY + 3.5 - chEvLogoHeight / 2);
    const chEvLogoLeft = isOfficialSp ? 588 : 584;

    const cxPrimaryCx = 43.2 * sx;
    const cxPrimaryCy = 36.5 * sy;
    const cxSecondaryCx = 43.2 * sx;
    const cxSecondaryCy = cxPrimaryCy + 77.5;
    const cxTriggerW = 55.2 * sy;
    const cxTriggerH = 62.8 * sx;

    const renderEffectBox = (maxHeight: number) => {
      const chromePadY = isOfficialSp ? 23 : 23;
      const contentMaxHeight = Math.max(80, maxHeight - chromePadY);

      if (isOfficialSp) {
        return (
          <div
            style={{
              width: '100%',
              maxHeight,
              overflow: 'hidden',
              padding: isClimax ? '10px 8px 11px' : '11px 13px 12px',
              background: 'transparent',
            }}
          >
            <AutoFitEffectContent
              effectText={card.effectText}
              effectBlocks={effectBlocks}
              cardLanguage={cardLanguage}
              isClimax={isClimax}
              isOfficialSp={isOfficialSp}
              isTopEffectBox={isTopEffectBox}
              contentMaxHeight={contentMaxHeight}
            />
          </div>
        );
      }

      return (
        <div
          style={{
            width: '100%',
            maxHeight,
            overflow: 'hidden',
            borderRadius: 5,
            boxShadow: '0 0 0 1px rgba(0,0,0,0.12), 0 1px 4px rgba(0,0,0,0.12)',
          }}
        >
          <img
            src={assets.colorBarUrl}
            alt=""
            draggable={false}
            style={{
              display: 'block',
              width: '100%',
              height: 6,
              objectFit: 'fill',
            }}
          />
          <div
            style={{
              backgroundColor: 'rgba(255, 255, 255, 0.80)',
              backgroundImage: `linear-gradient(180deg, rgba(${accentRgb}, 0.14) 0%, rgba(255,255,255,0) 10px, rgba(255,255,255,0) calc(100% - 10px), rgba(${accentRgb}, 0.14) 100%)`,
              padding: isClimax ? '4px 8px 5px' : '5px 13px 6px',
            }}
          >
            <AutoFitEffectContent
              effectText={card.effectText}
              effectBlocks={effectBlocks}
              cardLanguage={cardLanguage}
              isClimax={isClimax}
              isOfficialSp={isOfficialSp}
              isTopEffectBox={isTopEffectBox}
              contentMaxHeight={contentMaxHeight}
            />
          </div>
          <img
            src={assets.colorBarUrl}
            alt=""
            draggable={false}
            style={{
              display: 'block',
              width: '100%',
              height: 6,
              objectFit: 'fill',
              transform: 'scaleY(-1)',
            }}
          />
        </div>
      );
    };

    const renderFlavorBar = (fontSize: number, width: number | string) => (
      <div
        data-layer="z4-flavor-text"
        style={{
          width,
          padding: '4px 28px',
          textAlign: 'center',
          fontFamily: 'var(--ws-font-flavor)',
          fontSize,
          fontWeight: cardLanguage === 'ja' ? 300 : cardLanguage === 'en' ? 400 : 600,
          lineHeight: 1.3,
          whiteSpace: 'pre-line',
          color: isFlavorBlack ? '#ffffff' : '#111111',
          background: flavorGradient,
        }}
      >
        {card.flavorText}
      </div>
    );

    return (
      <div
        className={className}
        data-card-lang={cardLanguage}
        style={{
          width: logicalWidth * displayScale,
          height: logicalHeight * displayScale,
          position: 'relative',
          flexShrink: 0,
        }}
      >
        {/* Z0: Standard Rounded Corner Clipping Container */}
        <div
          ref={setCardContainerRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          style={{
            width: logicalWidth,
            height: logicalHeight,
            transform: displayScale === 1 ? undefined : `scale(${displayScale})`,
            transformOrigin: 'top left',
            borderRadius: 34,
            overflow: 'hidden',
            position: 'relative',
            backgroundColor: '#111827',
            userSelect: 'none',
            cursor: interactive && card.artwork.fileUrl ? 'grab' : 'default',
            fontFamily: 'var(--ws-font-cn)',
          }}
        >
          {/* Z1: Artwork Layer */}
          <div
            data-layer="z1-artwork"
            style={{
              position: 'absolute',
              inset: 0,
              zIndex: 1,
              overflow: 'hidden',
              background:
                'radial-gradient(circle at 50% 35%, #27272a 0%, #09090b 100%)',
            }}
          >
            {card.artwork.fileUrl && (
              <div
                style={{
                  position: 'absolute',
                  left: '50%',
                  top: '50%',
                  width: artworkPlacement.boxW,
                  height: artworkPlacement.boxH,
                  marginLeft: -artworkPlacement.boxW / 2,
                  marginTop: -artworkPlacement.boxH / 2,
                  overflow: 'hidden',
                  transform: `translate(${card.artwork.x}px, ${card.artwork.y}px) rotate(${card.artwork.rotation}deg) scale(${card.artwork.scale}) scaleX(${card.artwork.flipX ? -1 : 1})`,
                  transformOrigin: 'center center',
                  pointerEvents: 'none',
                }}
              >
                <img
                  ref={artImgRef}
                  src={card.artwork.fileUrl}
                  alt={card.name || 'Card artwork'}
                  draggable={false}
                  onLoad={(e) => {
                    const el = e.currentTarget;
                    const loadedUrl = card.artwork.fileUrl;
                    if (el.naturalWidth > 0 && el.naturalHeight > 0) {
                      setArtNaturalMeta((prev) =>
                        prev.url === loadedUrl &&
                        prev.width === el.naturalWidth &&
                        prev.height === el.naturalHeight
                          ? prev
                          : {
                              url: loadedUrl,
                              width: el.naturalWidth,
                              height: el.naturalHeight,
                            },
                      );
                    }
                  }}
                  style={{
                    position: 'absolute',
                    left: artworkPlacement.imgOffsetX,
                    top: artworkPlacement.imgOffsetY,
                    width: artworkPlacement.fullImgW,
                    height: artworkPlacement.fullImgH,
                    maxWidth: 'none',
                    maxHeight: 'none',
                    userSelect: 'none',
                  }}
                />
              </div>
            )}
          </div>

          {/* Z2: Official MSE Frame Layer */}
          <div
            data-layer="z2-frame"
            style={{
              position: 'absolute',
              inset: 0,
              zIndex: 2,
              pointerEvents: 'none',
            }}
          >
            <img
              src={assets.frameUrl}
              alt="Card frame"
              draggable={false}
              style={{
                position: 'absolute',
                inset: 0,
                width: '100%',
                height: '100%',
                objectFit: 'fill',
              }}
            />

            {/* Trait Plaques: official 1024x1024-calibrated vector plaques for all CH cards (1–3 traits) */}
            {card.cardType === 'CH' &&
              (isTripleTrait ? (
                <>
                  <OfficialTraitCapsule left={307} top={938.2} width={128.5} height={28.4} color={card.color} />
                  <OfficialTraitCapsule left={435.5} top={938.2} width={128.5} height={28.4} color={card.color} />
                  <OfficialTraitCapsule left={564} top={938.2} width={128.5} height={28.4} color={card.color} />
                </>
              ) : isLongSecondTrait ? (
                <>
                  {traitSlot1Text ? (
                    <OfficialTraitCapsule left={307} top={938.2} width={128.5} height={28.4} color={card.color} />
                  ) : (
                    !assets.isFoilV2Layout &&
                    traitSlot2Text && (
                      <OfficialTraitCapsule
                        left={307}
                        top={938.2}
                        width={128.5}
                        height={28.4}
                        variant="empty"
                        color={card.color}
                      />
                    )
                  )}
                  {traitSlot2Text && (
                    <OfficialTraitCapsule left={435.5} top={938.2} width={257} height={28.4} color={card.color} />
                  )}
                </>
              ) : (
                <>
                  {traitSlot1Text ? (
                    <OfficialTraitCapsule left={331.5} top={938.2} width={162} height={28.4} color={card.color} />
                  ) : (
                    !assets.isFoilV2Layout &&
                    traitSlot2Text && (
                      <OfficialTraitCapsule
                        left={331.5}
                        top={938.2}
                        width={162}
                        height={28.4}
                        variant="empty"
                        color={card.color}
                      />
                    )
                  )}
                  {traitSlot2Text && (
                    <OfficialTraitCapsule left={493.5} top={938.2} width={162} height={28.4} color={card.color} />
                  )}
                </>
              ))}

            {/* Official Art-Font POWER vertical silver nameplate for all CH cards (normal & SP) */}
            {card.cardType === 'CH' && <OfficialPowerTab spMode={isOfficialSp} />}

            {/* Official Soul Badge for all CH cards (normal & SP, soul 1~3) */}
            {card.cardType === 'CH' && card.soul > 0 && (
              <OfficialSoulBadge
                soul={card.soul as 1 | 2 | 3}
                color={card.color}
                spMode={isOfficialSp}
              />
            )}

            {/* Official SP Copyright Pill Backing (variable width with crisp circular endcaps & undistorted weave) */}
            {isOfficialSp && assets.copyrightBarUrl && copyrightLineText && (
              <div
                style={{
                  position: 'absolute',
                  left: copyrightBoxLeft,
                  top: isClimax ? 685 : 970,
                  width: spCopyrightPillWidth,
                  height: 22,
                  borderRadius: 999,
                  overflow: 'hidden',
                  pointerEvents: 'none',
                }}
              >
                <img
                  src={assets.copyrightBarUrl}
                  alt=""
                  draggable={false}
                  style={{
                    position: 'absolute',
                    left: (spCopyrightPillWidth - spCopyrightImgWidth) / 2,
                    top: 0,
                    width: spCopyrightImgWidth,
                    height: 22,
                    maxWidth: 'none',
                    objectFit: 'fill',
                  }}
                />
              </div>
            )}
          </div>

          {/* Z3 & Z4: Dynamic Flavor + Effect Text Stack */}
          {!isClimax && !isTopEffectBox && (showFlavor || hasEffectText) && (
            <div
              data-layer="z3-z4-effect-box"
              style={{
                position: 'absolute',
                left: 34,
                width: 648,
                bottom: card.cardType === 'CH' ? 120 : 95,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: 5,
                zIndex: 4,
                pointerEvents: 'none',
              }}
            >
              {showFlavor && renderFlavorBar(19.5, '92%')}
              {hasEffectText && renderEffectBox(540)}
            </div>
          )}

          {!isClimax && isTopEffectBox && hasEffectText && (
            <div
              data-layer="z3-z4-effect-box"
              style={{
                position: 'absolute',
                left: 118,
                top: 26,
                width: 480,
                zIndex: 4,
                pointerEvents: 'none',
              }}
            >
              {renderEffectBox(520)}
            </div>
          )}

          {!isClimax && isTopEffectBox && showFlavor && (
            <div
              style={{
                position: 'absolute',
                left: 34,
                width: 648,
                bottom: card.cardType === 'CH' ? 120 : 95,
                display: 'flex',
                justifyContent: 'center',
                zIndex: 4,
                pointerEvents: 'none',
              }}
            >
              {renderFlavorBar(19.5, '92%')}
            </div>
          )}

          {isClimax && hasEffectText && (
            <div
              data-layer="z3-z4-effect-box"
              style={{
                position: 'absolute',
                left: 16,
                bottom: 22,
                width: 358,
                zIndex: 4,
                pointerEvents: 'none',
              }}
            >
              {renderEffectBox(420)}
            </div>
          )}

          {isClimax && showFlavor && (
            <div
              style={{
                position: 'absolute',
                left: 416,
                bottom: 96,
                width: 556,
                zIndex: 4,
                pointerEvents: 'none',
              }}
            >
              {renderFlavorBar(21, '100%')}
            </div>
          )}

          {/* Z5: Four Corners & Bottom Bar Parameter Layer */}
          <div
            data-layer="z5-params"
            style={{
              position: 'absolute',
              inset: 0,
              zIndex: 5,
              pointerEvents: 'none',
            }}
          >
            {/* Top-Left Level, Cost, Counter/Alarm (CH & EV only) — Official WSO seamless coordinates */}
            {!isClimax && assets.levelUrl && (
              <img
                src={assets.levelUrl}
                alt={`Lv.${card.level}`}
                draggable={false}
                style={{
                  position: 'absolute',
                  left: 23.7,
                  top: 17.6,
                  width: 87.0,
                  height: 101.6,
                  objectFit: 'contain',
                  zIndex: 2,
                }}
              />
            )}

            {!isClimax && assets.costUrl && (
              <img
                src={assets.costUrl}
                alt={`Cost ${card.cost}`}
                draggable={false}
                style={{
                  position: 'absolute',
                  left: 26.2,
                  top: 102.5,
                  width: 82.0,
                  height: 84.0,
                  objectFit: 'contain',
                  zIndex: 1,
                }}
              />
            )}

            {!isClimax &&
              assets.backupSlots.map((iconUrl, slotIdx) => (
                <img
                  key={iconUrl}
                  src={iconUrl}
                  alt={slotIdx === 0 ? 'Backup' : 'Clock'}
                  draggable={false}
                  style={{
                    position: 'absolute',
                    left: 23 * sx,
                    top: (slotIdx === 0 ? 118 : 156) * sy,
                    width: 38 * sx,
                    height: 38 * sy,
                    objectFit: 'contain',
                  }}
                />
              ))}

            {/* Trigger Icons: official 124x141 WSO RGBA (incl. official none hex); CX stacked vertically rotated -90° */}
            <img
              src={assets.triggerUrl}
              alt={`Trigger: ${card.trigger}`}
              draggable={false}
              style={
                isClimax
                  ? {
                      position: 'absolute',
                      left: cxPrimaryCx - cxTriggerW / 2,
                      top: cxPrimaryCy - cxTriggerH / 2,
                      width: cxTriggerW,
                      height: cxTriggerH,
                      objectFit: 'contain',
                      transform: 'rotate(-90deg)',
                      transformOrigin: 'center center',
                    }
                  : {
                      position: 'absolute',
                      left: 385 * sx,
                      top: 14 * sy,
                      width: 51 * sx,
                      height: 58 * sy,
                      objectFit: 'contain',
                    }
              }
            />

            {isClimax && assets.secondaryTriggerUrl && (
              <img
                src={assets.secondaryTriggerUrl}
                alt={`Trigger 2: ${card.secondaryTrigger}`}
                draggable={false}
                style={{
                  position: 'absolute',
                  left: cxSecondaryCx - cxTriggerW / 2,
                  top: cxSecondaryCy - cxTriggerH / 2,
                  width: cxTriggerW,
                  height: cxTriggerH,
                  objectFit: 'contain',
                  transform: 'rotate(-90deg)',
                  transformOrigin: 'center center',
                }}
              />
            )}

            {/* Serial / Card Number & Rarity */}
            <div
              style={{
                position: 'absolute',
                left: serialBox.left,
                top: serialBox.top,
                width: serialBox.width,
                height: serialBox.height,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontFamily: 'var(--ws-font-serial)',
                fontSize: 14.3,
                fontWeight: 700,
                color: '#111111',
                WebkitTextStroke: '0.25px rgba(17,17,17,0.85)',
                letterSpacing: '-0.02em',
                lineHeight: 1,
                overflow: 'visible',
                transform: `translate(${card.cardNumberOffsetX ?? 0}px, ${card.cardNumberOffsetY ?? 0}px) scale(${card.cardNumberScale ?? 1})`,
                transformOrigin: 'center center',
              }}
            >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  transform: 'translateY(-0.5px)',
                }}
              >
                <AutoShrinkText
                  text={serialText}
                  maxWidth={serialBox.width - 4}
                  fontKey={cardLanguage}
                />
              </div>
            </div>

            {/* Card Name */}
            <div
              style={{
                position: 'absolute',
                left: nameBox.left,
                top: nameBox.top,
                width: nameBox.width,
                height: nameBox.height,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontFamily: 'var(--ws-font-name)',
                fontSize: nameBox.fontSize,
                fontWeight: 700,
                color: '#ffffff',
                textShadow: isOfficialSp
                  ? '1.5px 1.5px 0 rgba(0,0,0,0.92), 0 0 4px rgba(0,0,0,0.85)'
                  : '1.5px 1.5px 0 rgba(0,0,0,0.88), 0 0 3px rgba(0,0,0,0.55)',
                letterSpacing: '0.02em',
                lineHeight: 1,
              }}
            >
              <AutoShrinkText
                text={card.name}
                maxWidth={nameBox.width}
                fontKey={cardLanguage}
              />
            </div>

            {/* Power (CH only) */}
            {card.cardType === 'CH' && (
              <div
                style={{
                  position: 'absolute',
                  left: 48,
                  top: 912,
                  width: 145,
                  height: 40,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontFamily: 'var(--ws-font-power)',
                  fontSize: String(card.power).length >= 5 ? 49 : 53,
                  fontWeight: 700,
                  color: '#ffffff',
                  WebkitTextStroke: '0.35px rgba(255,255,255,0.9)',
                  letterSpacing: '-0.025em',
                  lineHeight: 1,
                  textShadow: '0 1px 1.5px rgba(0,0,0,0.85)',
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    transform: 'translateY(4.5px)',
                  }}
                >
                  <AutoShrinkText
                    text={String(card.power)}
                    maxWidth={140}
                  />
                </div>
              </div>
            )}

            {/* Traits (CH only) */}
            {card.cardType === 'CH' &&
              (isTripleTrait ? (
                <>
                  {[
                    { left: 314, text: traitSlot1Text },
                    { left: 442.5, text: traitSlot2Text },
                    { left: 571, text: traitSlot3Text },
                  ].map((slot, i) => (
                    <div
                      key={i}
                      style={{
                        position: 'absolute',
                        left: slot.left,
                        top: 937.5,
                        width: 114.5,
                        height: 28,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontFamily: 'var(--ws-font-trait)',
                        fontSize: 13.5,
                        fontWeight: cardLanguage === 'en' ? 700 : 600,
                        lineHeight: 1,
                        color: '#111111',
                      }}
                    >
                      <AutoShrinkText text={slot.text} maxWidth={108} fontKey={cardLanguage} />
                    </div>
                  ))}
                </>
              ) : isLongSecondTrait ? (
                <>
                  <div
                    style={{
                      position: 'absolute',
                      left: 314,
                      top: 937.5,
                      width: 114.5,
                      height: 28,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontFamily: 'var(--ws-font-trait)',
                      fontSize: 15.5,
                      fontWeight: cardLanguage === 'en' ? 700 : 600,
                      lineHeight: 1,
                      color: '#111111',
                    }}
                  >
                    <AutoShrinkText text={traitSlot1Text} maxWidth={108} fontKey={cardLanguage} />
                  </div>
                  <div
                    style={{
                      position: 'absolute',
                      left: 444,
                      top: 937.5,
                      width: 240,
                      height: 28,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontFamily: 'var(--ws-font-trait)',
                      fontSize: 15.5,
                      fontWeight: cardLanguage === 'en' ? 700 : 600,
                      lineHeight: 1,
                      color: '#111111',
                    }}
                  >
                    <AutoShrinkText text={traitSlot2Text} maxWidth={234} fontKey={cardLanguage} />
                  </div>
                </>
              ) : (
                <>
                  <div
                    style={{
                      position: 'absolute',
                      left: 340,
                      top: 937.5,
                      width: 145,
                      height: 28,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontFamily: 'var(--ws-font-trait)',
                      fontSize: 15.5,
                      fontWeight: cardLanguage === 'en' ? 700 : 600,
                      lineHeight: 1,
                      color: '#111111',
                    }}
                  >
                    <AutoShrinkText text={traitSlot1Text} maxWidth={139} fontKey={cardLanguage} />
                  </div>
                  <div
                    style={{
                      position: 'absolute',
                      left: 502,
                      top: 937.5,
                      width: 145,
                      height: 28,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontFamily: 'var(--ws-font-trait)',
                      fontSize: 15.5,
                      fontWeight: cardLanguage === 'en' ? 700 : 600,
                      lineHeight: 1,
                      color: '#111111',
                    }}
                  >
                    <AutoShrinkText text={traitSlot2Text} maxWidth={139} fontKey={cardLanguage} />
                  </div>
                </>
              ))}

            {/* Bottom-Right (or CX Bottom-Left/Right) Series / IP Logo */}
            {card.logoUrl && (
              <div
                style={{
                  ...(isClimax
                    ? card.cxLogoPosition === 'left'
                      ? {
                          position: 'absolute',
                          left: 24,
                          top: 470,
                          width: 156,
                          height: 78,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'flex-start',
                        }
                      : card.cxLogoPosition === 'top-right'
                        ? {
                            position: 'absolute',
                            left: 816,
                            top: 26,
                            width: 156,
                            height: 78,
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'flex-end',
                          }
                        : {
                            position: 'absolute',
                            left: 816,
                            top: showFlavor ? 468 : 538,
                            width: 156,
                            height: 78,
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                          }
                    : {
                        position: 'absolute',
                        left: chEvLogoLeft,
                        top: chEvLogoTop,
                        width: 102,
                        height: chEvLogoHeight,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }),
                  transform: `translate(${card.logoOffsetX ?? 0}px, ${card.logoOffsetY ?? 0}px) scale(${card.logoScale ?? 1})`,
                  transformOrigin: 'center center',
                }}
              >
                <img
                  src={card.logoUrl}
                  alt="Series logo"
                  draggable={false}
                  style={{
                    maxWidth: '100%',
                    maxHeight: '100%',
                    objectFit: 'contain',
                    filter: 'drop-shadow(0 1px 2px rgba(0,0,0,0.45))',
                  }}
                />
              </div>
            )}

            {/* Bottom Copyright & Illustrator Bar */}
            {copyrightLineText && (
              <div
                style={{
                  position: 'absolute',
                  left: copyrightBoxLeft,
                  top: isClimax ? 685 : 970,
                  width: copyrightBoxWidth,
                  height: 22,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontFamily: 'var(--ws-font-serial)',
                  fontSize: 10.5,
                  fontWeight: 700,
                  color: copyrightColor,
                  lineHeight: 1,
                }}
              >
                <AutoShrinkText
                  text={copyrightLineText}
                  maxWidth={Math.max(80, copyrightBoxWidth - 22)}
                  fontKey={cardLanguage}
                />
              </div>
            )}
          </div>

          {/* Z6: Optional SP Signature Overlay Layer */}
          <div
            data-layer="z6-signature"
            style={{
              position: 'absolute',
              inset: 0,
              zIndex: 6,
              pointerEvents: 'none',
            }}
          >
            {card.signature?.enabled &&
              (card.signature.imageUrl || card.signature.text) && (
                <div
                  style={{
                    position: 'absolute',
                    left: `${card.signature.x}%`,
                    top: `${card.signature.y}%`,
                    transform: `translate(-50%, -50%) rotate(${card.signature.rotation}deg) scale(${card.signature.scale})`,
                    opacity: clamp(card.signature.opacity, 0, 1),
                    transformOrigin: 'center center',
                  }}
                >
                  {card.signature.imageUrl ? (
                    <img
                      src={card.signature.imageUrl}
                      alt="SP Signature"
                      draggable={false}
                      style={{
                        maxWidth: 320,
                        maxHeight: 220,
                        objectFit: 'contain',
                        filter: getSignatureFilter(card.signature.finish),
                      }}
                    />
                  ) : (
                    <div
                      style={{
                        fontFamily:
                          "'WS-WarnockPro', 'Noto Sans SC', Georgia, cursive",
                        fontSize: 48,
                        fontWeight: 700,
                        fontStyle: 'italic',
                        letterSpacing: '0.04em',
                        whiteSpace: 'nowrap',
                        ...getSignatureTextStyle(card.signature.finish),
                      }}
                    >
                      {card.signature.text}
                    </div>
                  )}
                </div>
              )}
          </div>
        </div>
      </div>
    );
  }),
);
