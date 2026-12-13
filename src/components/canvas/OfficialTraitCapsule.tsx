import { memo, useId } from 'react';
import type { CardColor } from '../../types/card';

export interface OfficialTraitCapsuleProps {
  left: number;
  top: number;
  width: number;
  height: number;
  variant?: 'active' | 'empty';
  color?: CardColor;
}

type Pt = [number, number];

function octVerts(
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  cx: number,
  cy: number,
): Pt[] {
  return [
    [x0 + cx, y0], // 0: top-left
    [x1 - cx, y0], // 1: top-right
    [x1, y0 + cy], // 2: right-top
    [x1, y1 - cy], // 3: right-bottom
    [x1 - cx, y1], // 4: bottom-right
    [x0 + cx, y1], // 5: bottom-left
    [x0, y1 - cy], // 6: left-bottom
    [x0, y0 + cy], // 7: left-top
  ];
}

function ptsStr(pts: Pt[]): string {
  return pts.map(([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`).join(' ');
}

interface EmptyPalette {
  outerTop: string;
  outerMid: string;
  outerBotLip: string;
  outerEdge: string;
  rimTop: string;
  rimMid: string;
  rimBot: string;
  wellTop: string;
  wellUpper: string;
  wellCenter: string;
  wellLower: string;
  wellBottom: string;
  innerShadow: string;
}

/**
 * Empty inactive trait-socket palettes calibrated directly against official
 * 1024x1024 (733x1024) WSO cards (5hy_w101_p03 Red, srd_w123_t11 Blue) and
 * official 745x1040 Simplified Chinese cards (Green/Yellow).
 */
const EMPTY_PALETTES: Record<CardColor, EmptyPalette> = {
  red: {
    outerTop: '#d49682',
    outerMid: '#a45642',
    outerBotLip: '#df947a',
    outerEdge: '#8e4234',
    rimTop: '#761804',
    rimMid: '#ac441c',
    rimBot: '#df8662',
    wellTop: '#be3c0e',
    wellUpper: '#c34b0d',
    wellCenter: '#c45b0a',
    wellLower: '#c24a0c',
    wellBottom: '#bd390c',
    innerShadow: '#641002',
  },
  blue: {
    outerTop: '#b0a6bc',
    outerMid: '#7c7696',
    outerBotLip: '#b8b0cc',
    outerEdge: '#665c78',
    rimTop: '#3e365c',
    rimMid: '#646692',
    rimBot: '#a4a4cc',
    wellTop: '#6c628a',
    wellUpper: '#686e92',
    wellCenter: '#647998',
    wellLower: '#686d91',
    wellBottom: '#6c6288',
    innerShadow: '#30284a',
  },
  green: {
    outerTop: '#9ac090',
    outerMid: '#5c8454',
    outerBotLip: '#a8cc8e',
    outerEdge: '#4e7246',
    rimTop: '#224e30',
    rimMid: '#527e3e',
    rimBot: '#a6c87e',
    wellTop: '#5b8136',
    wellUpper: '#6b9039',
    wellCenter: '#6a9331',
    wellLower: '#68912f',
    wellBottom: '#5a7f2c',
    innerShadow: '#183c22',
  },
  yellow: {
    outerTop: '#dcc27c',
    outerMid: '#a88438',
    outerBotLip: '#ead07e',
    outerEdge: '#947028',
    rimTop: '#6a3e06',
    rimMid: '#a4781c',
    rimBot: '#e8c86e',
    wellTop: '#b47e08',
    wellUpper: '#c29308',
    wellCenter: '#caa408',
    wellLower: '#c19008',
    wellBottom: '#b07a08',
    innerShadow: '#542e04',
  },
};

/**
 * Official Bushiroad Weiss Schwarz trait plaque (pure inline SVG).
 *
 * Calibrated pixel-for-pixel against lossless 1024x1024 (733x1024) WSO cards
 * (5hy_w101_051/078/024/001/p03, srd_w123_t11) and printed Simplified Chinese
 * official cards:
 * - Smooth continuous concentric bevel construction (ZERO diagonal corner
 *   miter creases)
 * - Semi-transparent metallic champagne-silver outer ridge that organically
 *   harmonizes with Red/Blue/Green/Yellow frames underneath
 * - Recessed umber-to-warm-cream continuous inner bevel ring (~3.0px total rim)
 * - Parabolic amber-orange to sunny-yellow (#faee00) interior well matching
 *   measured official scanlines
 * - Color-keyed smooth `empty` variant for 1-trait / 3-slot inactive plaques
 */
export const OfficialTraitCapsule = memo(function OfficialTraitCapsule({
  left,
  top,
  width,
  height,
  variant = 'active',
  color = 'red',
}: OfficialTraitCapsuleProps) {
  const baseId = `official-trait-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;

  // Reserve 2.1px at bottom inside viewBox for authentic soft outer drop shadow
  const shadowReserve = 2.1;
  const x0 = 0.45;
  const y0 = 0.7;
  const x1 = width - 0.45;
  const y1 = Math.max(y0 + 10, height - shadowReserve);
  const bodyH = y1 - y0;
  const bodyW = x1 - x0;

  // Compact official octagonal proportions matching printed SC & L_1024 (~30.5% x, ~25.8% y)
  const cxOut = Math.min(bodyH * 0.305, bodyW * 0.145);
  const cyOut = Math.min(bodyH * 0.258, bodyH * 0.36);

  // Authentic ~3.0px smooth 3D embossed bevel ring (zero miter seams)
  const mx = Math.min(1.6, bodyH * 0.063);
  const my = Math.min(1.5, bodyH * 0.059);
  const ix = Math.min(3.05, bodyH * 0.119);
  const iy = Math.min(2.85, bodyH * 0.111);

  const O = octVerts(x0, y0, x1, y1, cxOut, cyOut);
  const M = octVerts(
    x0 + mx,
    y0 + my,
    x1 - mx,
    y1 - my,
    Math.max(2.0, cxOut - mx * 0.44),
    Math.max(1.5, cyOut - my * 0.44),
  );
  const I = octVerts(
    x0 + ix,
    y0 + iy,
    x1 - ix,
    y1 - iy,
    Math.max(1.8, cxOut - ix * 0.44),
    Math.max(1.4, cyOut - iy * 0.44),
  );

  // Soft recessed dark outer framing groove (separates cleanly even on Yellow frames)
  const G = octVerts(
    Math.max(0.05, x0 - 0.45),
    Math.max(0.05, y0 - 0.5),
    Math.min(width - 0.05, x1 + 0.45),
    y1 + 0.5,
    cxOut + 0.12,
    cyOut + 0.12,
  );

  // Soft 2-step bottom drop shadow (no SVG filter -> identical html-to-image export)
  const S1 = octVerts(x0 + 0.15, y0 + 1.25, x1 - 0.05, y1 + 1.25, cxOut, cyOut);
  const S2 = octVerts(x0 + 0.3, y0 + 2.0, x1 - 0.15, y1 + 2.0, cxOut, cyOut);

  const outerStr = ptsStr(O);
  const midStr = ptsStr(M);
  const innerStr = ptsStr(I);

  if (variant === 'empty') {
    const pal = EMPTY_PALETTES[color] ?? EMPTY_PALETTES.red;
    return (
      <svg
        aria-hidden="true"
        focusable="false"
        width={width}
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        shapeRendering="geometricPrecision"
        style={{
          position: 'absolute',
          left,
          top,
          display: 'block',
          overflow: 'hidden',
          pointerEvents: 'none',
        }}
      >
        <defs>
          <clipPath id={`${baseId}-e-clip-well`}>
            <polygon points={innerStr} />
          </clipPath>
          <linearGradient id={`${baseId}-e-outer`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={pal.outerTop} stopOpacity={0.82} />
            <stop offset="50%" stopColor={pal.outerMid} stopOpacity={0.7} />
            <stop offset="84%" stopColor={pal.outerBotLip} stopOpacity={0.86} />
            <stop offset="100%" stopColor={pal.outerEdge} stopOpacity={0.76} />
          </linearGradient>
          <linearGradient id={`${baseId}-e-rim`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={pal.rimTop} stopOpacity={0.92} />
            <stop offset="46%" stopColor={pal.rimMid} stopOpacity={0.84} />
            <stop offset="100%" stopColor={pal.rimBot} stopOpacity={0.92} />
          </linearGradient>
          <linearGradient id={`${baseId}-e-well`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={pal.wellTop} />
            <stop offset="26%" stopColor={pal.wellUpper} />
            <stop offset="52%" stopColor={pal.wellCenter} />
            <stop offset="78%" stopColor={pal.wellLower} />
            <stop offset="100%" stopColor={pal.wellBottom} />
          </linearGradient>
          <linearGradient id={`${baseId}-e-sh`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={pal.innerShadow} stopOpacity={0.58} />
            <stop offset="42%" stopColor={pal.innerShadow} stopOpacity={0} />
            <stop offset="100%" stopColor={pal.innerShadow} stopOpacity={0} />
          </linearGradient>
        </defs>

        <polygon points={ptsStr(S2)} fill="#160606" fillOpacity={0.22} />
        <polygon points={ptsStr(S1)} fill="#1a0808" fillOpacity={0.4} />
        <polygon points={ptsStr(G)} fill="#1e0c0a" fillOpacity={0.38} />

        {/* Smooth concentric bevel rings — zero corner miter seams */}
        <polygon points={outerStr} fill={`url(#${baseId}-e-outer)`} />
        <polygon points={midStr} fill={`url(#${baseId}-e-rim)`} />
        <polygon points={innerStr} fill={`url(#${baseId}-e-well)`} />
        <g clipPath={`url(#${baseId}-e-clip-well)`}>
          <polygon
            points={innerStr}
            transform="translate(0, 0.55)"
            fill="none"
            stroke={`url(#${baseId}-e-sh)`}
            strokeWidth={1.6}
            strokeLinejoin="round"
          />
        </g>
      </svg>
    );
  }

  return (
    <svg
      aria-hidden="true"
      focusable="false"
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      shapeRendering="geometricPrecision"
      style={{
        position: 'absolute',
        left,
        top,
        display: 'block',
        overflow: 'hidden',
        pointerEvents: 'none',
      }}
    >
      <defs>
        <clipPath id={`${baseId}-clip-outer`}>
          <polygon points={outerStr} />
        </clipPath>
        <clipPath id={`${baseId}-clip-well`}>
          <polygon points={innerStr} />
        </clipPath>

        {/* Continuous translucent champagne-silver outer metallic bevel — harmonizes across all 4 colors */}
        <linearGradient id={`${baseId}-outer`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#fff8f0" stopOpacity={0.82} />
          <stop offset="18%" stopColor="#d8c6b8" stopOpacity={0.72} />
          <stop offset="50%" stopColor="#9e887a" stopOpacity={0.58} />
          <stop offset="82%" stopColor="#ffeed6" stopOpacity={0.86} />
          <stop offset="100%" stopColor="#7a5648" stopOpacity={0.68} />
        </linearGradient>

        {/* Continuous smooth recessed inner bevel ring (deep umber top -> bronze sides -> warm cream bottom) */}
        <linearGradient id={`${baseId}-rim`} x1="0.08" y1="0" x2="0.12" y2="1">
          <stop offset="0%" stopColor="#521d04" stopOpacity={0.95} />
          <stop offset="18%" stopColor="#8c4c14" stopOpacity={0.9} />
          <stop offset="48%" stopColor="#c48e46" stopOpacity={0.84} />
          <stop offset="80%" stopColor="#ffd699" stopOpacity={0.96} />
          <stop offset="100%" stopColor="#e8b282" stopOpacity={0.92} />
        </linearGradient>

        {/* Parabolic amber-orange to sunny-yellow interior well matching measured 5hy_w101_051 & printed SC */}
        <linearGradient id={`${baseId}-well`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#9a4e04" />
          <stop offset="7%" stopColor="#ea8c08" />
          <stop offset="16%" stopColor="#f6a406" />
          <stop offset="28%" stopColor="#f7c400" />
          <stop offset="40%" stopColor="#f8df00" />
          <stop offset="51%" stopColor="#faee00" />
          <stop offset="63%" stopColor="#f8dc00" />
          <stop offset="75%" stopColor="#f5be00" />
          <stop offset="87%" stopColor="#f3a004" />
          <stop offset="95%" stopColor="#ef9206" />
          <stop offset="100%" stopColor="#f7aa3a" />
        </linearGradient>

        {/* Soft clipped inner top shadow (wraps seamlessly around 45° corners) */}
        <linearGradient id={`${baseId}-in-sh`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#5e2602" stopOpacity={0.62} />
          <stop offset="42%" stopColor="#5e2602" stopOpacity={0} />
          <stop offset="100%" stopColor="#5e2602" stopOpacity={0} />
        </linearGradient>

        {/* Soft clipped inner bottom warm-gold specular glow */}
        <linearGradient id={`${baseId}-in-hi`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#ffeab0" stopOpacity={0} />
          <stop offset="58%" stopColor="#ffeab0" stopOpacity={0} />
          <stop offset="100%" stopColor="#ffeab0" stopOpacity={0.62} />
        </linearGradient>

        {/* Soft outer top metallic sheen */}
        <linearGradient id={`${baseId}-out-hi`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#ffffff" stopOpacity={0.5} />
          <stop offset="32%" stopColor="#ffffff" stopOpacity={0} />
          <stop offset="100%" stopColor="#ffffff" stopOpacity={0} />
        </linearGradient>
      </defs>

      {/* 1. Authentic soft outer drop shadow + delicate framing groove */}
      <polygon points={ptsStr(S2)} fill="#1a0602" fillOpacity={0.26} />
      <polygon points={ptsStr(S1)} fill="#2e0e06" fillOpacity={0.52} />
      <polygon points={ptsStr(G)} fill="#2a0e08" fillOpacity={0.46} />

      {/* 2. Continuous smooth translucent metallic champagne-silver outer rim */}
      <polygon points={outerStr} fill={`url(#${baseId}-outer)`} />
      <g clipPath={`url(#${baseId}-clip-outer)`}>
        <polygon
          points={outerStr}
          transform="translate(0, 0.4)"
          fill="none"
          stroke={`url(#${baseId}-out-hi)`}
          strokeWidth={0.85}
          strokeLinejoin="round"
        />
      </g>

      {/* 3. Continuous smooth recessed inner bevel ring (zero diagonal corner creases) */}
      <polygon points={midStr} fill={`url(#${baseId}-rim)`} />

      {/* 4. Parabolic golden-amber interior well + soft clipped inner shading */}
      <polygon points={innerStr} fill={`url(#${baseId}-well)`} />
      <g clipPath={`url(#${baseId}-clip-well)`}>
        <polygon
          points={innerStr}
          transform="translate(0, 0.55)"
          fill="none"
          stroke={`url(#${baseId}-in-sh)`}
          strokeWidth={1.7}
          strokeLinejoin="round"
        />
        <polygon
          points={innerStr}
          transform="translate(0, -0.45)"
          fill="none"
          stroke={`url(#${baseId}-in-hi)`}
          strokeWidth={1.2}
          strokeLinejoin="round"
        />
      </g>
    </svg>
  );
});

export default OfficialTraitCapsule;
