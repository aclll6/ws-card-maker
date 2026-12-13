import { memo, useId } from 'react';
import type { CardColor } from '../../types/card';
import { OFFICIAL_SOUL_PATH } from './OfficialArtText';

export interface OfficialSoulBadgeProps {
  soul: 1 | 2 | 3;
  color?: CardColor;
  left?: number;
  top?: number;
  spMode?: boolean;
}

type Pt = [number, number];

function rightChamferedRect(
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  cxRight: number,
  cyRight: number,
  cxLeft = 2.6,
  cyLeft = 2.6,
): Pt[] {
  return [
    [x0 + cxLeft, y0],
    [x1 - cxRight, y0],
    [x1, y0 + cyRight],
    [x1, y1 - cyRight],
    [x1 - cxRight, y1],
    [x0 + cxLeft, y1],
    [x0, y1 - cyLeft],
    [x0, y0 + cyLeft],
  ];
}

function ptsStr(pts: Pt[]): string {
  return pts.map(([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`).join(' ');
}

const SOUL_BADGE_WIDTHS: Record<1 | 2 | 3, number> = {
  1: 51.0,
  2: 78.4,
  3: 105.8,
};

interface SoulMetalPalette {
  aoStroke: string;
  outerTop: string;
  outerMid: string;
  outerDeep: string;
  outerBot: string;
  sheenA: string;
  sheenDip: string;
  sheenB: string;
  glint: string;
  innerWallTop: string;
  innerWallBot: string;
  cavityFill: string;
  cavityOpacity: number;
  cavityShadow: string;
  tabEdge: string;
  tabBody: string;
  tabPeak: string;
  tabGroove: string;
}

/**
 * Color-harmonized studio-lit brushed-metal palettes calibrated against 6x macro
 * crops of lossless 1024x1024 WSO cards (Red, Blue, Green, Yellow) + SP.
 */
const SOUL_PALETTES: Record<CardColor, SoulMetalPalette> = {
  blue: {
    aoStroke: '#091830',
    outerTop: '#dce8f8',
    outerMid: '#7e96b8',
    outerDeep: '#2e466a',
    outerBot: '#bfd2ea',
    sheenA: '#f6faff',
    sheenDip: '#a8bdd8',
    sheenB: '#eef5ff',
    glint: '#ffffff',
    innerWallTop: '#142642',
    innerWallBot: '#d0dff2',
    cavityFill: '#061328',
    cavityOpacity: 0.56,
    cavityShadow: '#020816',
    tabEdge: '#7a8ea8',
    tabBody: '#dce5f2',
    tabPeak: '#f8fbff',
    tabGroove: '#1c2f4d',
  },
  red: {
    aoStroke: '#360a08',
    outerTop: '#f2e4d8',
    outerMid: '#a88470',
    outerDeep: '#522c20',
    outerBot: '#dcc0ae',
    sheenA: '#fff8ef',
    sheenDip: '#c4a692',
    sheenB: '#fdf0df',
    glint: '#fff8ec',
    innerWallTop: '#3c140a',
    innerWallBot: '#ead0bc',
    cavityFill: '#240704',
    cavityOpacity: 0.56,
    cavityShadow: '#120201',
    tabEdge: '#8a6f60',
    tabBody: '#e8dcd2',
    tabPeak: '#fdf9f3',
    tabGroove: '#4a2016',
  },
  green: {
    aoStroke: '#082414',
    outerTop: '#e4f2e8',
    outerMid: '#7e9c88',
    outerDeep: '#2c4c36',
    outerBot: '#c2d8c8',
    sheenA: '#f6fff8',
    sheenDip: '#a6c0ae',
    sheenB: '#ecf8ef',
    glint: '#f8fff9',
    innerWallTop: '#102e1a',
    innerWallBot: '#cce2d2',
    cavityFill: '#061c0e',
    cavityOpacity: 0.56,
    cavityShadow: '#020e06',
    tabEdge: '#728a78',
    tabBody: '#d8e8dc',
    tabPeak: '#f6fcf7',
    tabGroove: '#183c24',
  },
  yellow: {
    aoStroke: '#3a2a04',
    outerTop: '#faf2d8',
    outerMid: '#b49c5e',
    outerDeep: '#604a14',
    outerBot: '#e6d6a4',
    sheenA: '#fffdf0',
    sheenDip: '#cfc088',
    sheenB: '#fff9e0',
    glint: '#fffdf2',
    innerWallTop: '#3e2c06',
    innerWallBot: '#f0dfaa',
    cavityFill: '#241a03',
    cavityOpacity: 0.54,
    cavityShadow: '#120c01',
    tabEdge: '#908056',
    tabBody: '#eee5c8',
    tabPeak: '#fdfbf0',
    tabGroove: '#4c380c',
  },
};

const SP_PALETTE: SoulMetalPalette = {
  aoStroke: '#07090f',
  outerTop: '#edf2f8',
  outerMid: '#8a92a2',
  outerDeep: '#363c4a',
  outerBot: '#ced6e2',
  sheenA: '#ffffff',
  sheenDip: '#b4bcc8',
  sheenB: '#f2f6fc',
  glint: '#ffffff',
  innerWallTop: '#181e2a',
  innerWallBot: '#d6dde8',
  cavityFill: '#080b12',
  cavityOpacity: 0.72,
  cavityShadow: '#020408',
  tabEdge: '#788090',
  tabBody: '#dce2ec',
  tabPeak: '#fafbfd',
  tabGroove: '#1e2432',
};

/**
 * Official Bushiroad Weiss Schwarz Character Soul Badge.
 *
 * Studio-lit brushed 3D tubular metallic frame calibrated against 6x macro crops
 * of lossless 1024x1024 WSO cards across all 4 colors + SP:
 * - Soft translucent brushed-metal outer rim + smooth rounded tubular chrome sheen
 *   with studio reflections and lower-right chamfer glint (no wireframe strokes)
 * - Flush integrated brushed-metal vertical "SOUL" nameplate seamlessly flowing
 *   into top/bottom rails, engraved with Bushiroad's official art-font "SOUL" path
 * - Spotless translucent darkened cavity with recessed inner depth shadow
 * - Genuine official WSO unpacked silver fleur-de-lis hexagon(s)
 */
export const OfficialSoulBadge = memo(function OfficialSoulBadge({
  soul,
  color = 'red',
  left = 199.0,
  top = 932.4,
  spMode = false,
}: OfficialSoulBadgeProps) {
  const baseId = `official-soul-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const pal = spMode ? SP_PALETTE : (SOUL_PALETTES[color] ?? SOUL_PALETTES.red);
  const width = SOUL_BADGE_WIDTHS[soul];
  const height = 34.8;

  // Main 3D metallic track spans y = 0.8..32.0 (31.2px tall); bottom 2.8px reserved for soft shadow
  const x0 = 0.7;
  const y0 = 0.8;
  const x1 = width - 0.7;
  const y1 = 32.0;

  // Concentric geometry for smooth 3D tubular brushed-metal rail & sunken cavity
  const outerPts = rightChamferedRect(x0, y0, x1, y1, 7.6, 7.0, 2.8, 2.8);
  const ridgePts = rightChamferedRect(
    x0 + 1.45,
    y0 + 1.4,
    x1 - 1.45,
    y1 - 1.4,
    6.95,
    6.35,
    2.15,
    2.15,
  );
  const innerWallPts = rightChamferedRect(
    x0 + 2.65,
    y0 + 2.55,
    x1 - 2.7,
    y1 - 2.55,
    6.2,
    5.6,
    1.6,
    1.6,
  );
  const cavityPts = rightChamferedRect(
    x0 + 3.05,
    y0 + 2.95,
    x1 - 3.1,
    y1 - 2.95,
    5.95,
    5.35,
    1.45,
    1.45,
  );

  // Soft 2-step bottom-right drop shadow + tight outer ambient occlusion groove
  const shadow2Pts = rightChamferedRect(x0 + 0.4, y0 + 2.1, x1 + 0.3, y1 + 2.1, 7.6, 7.0, 2.8, 2.8);
  const shadow1Pts = rightChamferedRect(x0 + 0.2, y0 + 1.25, x1 + 0.15, y1 + 1.25, 7.6, 7.0, 2.8, 2.8);
  const groovePts = rightChamferedRect(x0 - 0.45, y0 - 0.45, x1 + 0.45, y1 + 0.45, 7.8, 7.2, 3.0, 3.0);

  // Subtle top-rail catch-light & lower-right chamfer glint
  const topGlintPts: Pt[] = [ridgePts[0], ridgePts[1], ridgePts[2]];
  const botGlintPts: Pt[] = [ridgePts[3], ridgePts[4], ridgePts[5]];

  // Left integrated vertical "SOUL" nameplate (fits flush inside the outer chrome silhouette)
  const tabX0 = x0 + 0.75;
  const tabY0 = y0 + 0.75;
  const tabW = 12.6;
  const tabH = y1 - y0 - 1.5;
  const tabCx = tabX0 + tabW * 0.5;
  const tabCy = tabY0 + tabH * 0.5;
  const tabPts = rightChamferedRect(
    tabX0,
    tabY0,
    tabX0 + tabW,
    tabY0 + tabH,
    0.8,
    0.8,
    2.1,
    2.1,
  );

  const outerStr = ptsStr(outerPts);
  const cavityStr = ptsStr(cavityPts);

  return (
    <div
      aria-label={`Soul ${soul}`}
      style={{
        position: 'absolute',
        left,
        top,
        width,
        height,
        pointerEvents: 'none',
      }}
    >
      <svg
        aria-hidden="true"
        focusable="false"
        width={width}
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        shapeRendering="geometricPrecision"
        style={{
          position: 'absolute',
          inset: 0,
          display: 'block',
          overflow: 'hidden',
        }}
      >
        <defs>
          <clipPath id={`${baseId}-clip-outer`}>
            <polygon points={outerStr} />
          </clipPath>
          <clipPath id={`${baseId}-clip-cav`}>
            <polygon points={cavityStr} />
          </clipPath>

          {/* Translucent outer brushed-metal body — softly harmonizes with underlying knit weave */}
          <linearGradient id={`${baseId}-body`} x1="0.08" y1="0" x2="0.92" y2="1">
            <stop offset="0%" stopColor={pal.outerTop} stopOpacity={0.86} />
            <stop offset="28%" stopColor={pal.outerMid} stopOpacity={0.76} />
            <stop offset="56%" stopColor={pal.outerDeep} stopOpacity={0.8} />
            <stop offset="84%" stopColor={pal.outerBot} stopOpacity={0.88} />
            <stop offset="100%" stopColor={pal.outerDeep} stopOpacity={0.86} />
          </linearGradient>

          {/* Studio-lit tubular brushed-chrome sheen sweeping horizontally+diagonally along rail */}
          <linearGradient id={`${baseId}-sheen`} x1="0" y1="0.1" x2="1" y2="0.9">
            <stop offset="0%" stopColor={pal.sheenA} stopOpacity={0.92} />
            <stop offset="30%" stopColor={pal.sheenDip} stopOpacity={0.74} />
            <stop offset="56%" stopColor={pal.sheenB} stopOpacity={0.94} />
            <stop offset="82%" stopColor={pal.sheenDip} stopOpacity={0.78} />
            <stop offset="100%" stopColor={pal.sheenA} stopOpacity={0.92} />
          </linearGradient>

          {/* Soft vertical bevel shading across the metallic rail */}
          <linearGradient id={`${baseId}-rail-v`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#ffffff" stopOpacity={0.38} />
            <stop offset="22%" stopColor="#ffffff" stopOpacity={0} />
            <stop offset="76%" stopColor={pal.aoStroke} stopOpacity={0} />
            <stop offset="100%" stopColor={pal.aoStroke} stopOpacity={0.34} />
          </linearGradient>

          {/* Smooth inner beveled wall dropping into recessed cavity */}
          <linearGradient id={`${baseId}-inwall`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={pal.innerWallTop} stopOpacity={0.88} />
            <stop offset="54%" stopColor={pal.innerWallTop} stopOpacity={0.58} />
            <stop offset="88%" stopColor={pal.innerWallBot} stopOpacity={0.68} />
            <stop offset="100%" stopColor={pal.glint} stopOpacity={0.76} />
          </linearGradient>

          {/* Soft inner inset cavity shadow (recessed depth, zero noise/crust) */}
          <linearGradient id={`${baseId}-cav-sh-v`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={pal.cavityShadow} stopOpacity={0.64} />
            <stop offset="28%" stopColor={pal.cavityShadow} stopOpacity={0.12} />
            <stop offset="76%" stopColor={pal.cavityShadow} stopOpacity={0} />
            <stop offset="100%" stopColor={pal.cavityShadow} stopOpacity={0.26} />
          </linearGradient>

          <linearGradient id={`${baseId}-cav-sh-h`} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor={pal.cavityShadow} stopOpacity={0.54} />
            <stop offset="22%" stopColor={pal.cavityShadow} stopOpacity={0} />
            <stop offset="84%" stopColor={pal.cavityShadow} stopOpacity={0} />
            <stop offset="100%" stopColor={pal.cavityShadow} stopOpacity={0.38} />
          </linearGradient>

          {/* Flush warm/cool color-matched brushed-chrome vertical SOUL plaque */}
          <linearGradient id={`${baseId}-tab`} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor={pal.tabEdge} />
            <stop offset="18%" stopColor={pal.tabBody} />
            <stop offset="48%" stopColor={pal.tabPeak} />
            <stop offset="80%" stopColor={pal.tabBody} />
            <stop offset="100%" stopColor={pal.tabEdge} />
          </linearGradient>

          <linearGradient id={`${baseId}-tab-v`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={pal.glint} stopOpacity={0.64} />
            <stop offset="15%" stopColor={pal.glint} stopOpacity={0} />
            <stop offset="84%" stopColor={pal.aoStroke} stopOpacity={0} />
            <stop offset="100%" stopColor={pal.aoStroke} stopOpacity={0.32} />
          </linearGradient>
        </defs>

        {/* 1. Grounded 2-step drop shadow & subtle dark outer contour */}
        <polygon points={ptsStr(shadow2Pts)} fill={pal.aoStroke} fillOpacity={0.24} />
        <polygon points={ptsStr(shadow1Pts)} fill={pal.aoStroke} fillOpacity={0.48} />
        <polygon points={ptsStr(groovePts)} fill={pal.aoStroke} fillOpacity={0.58} />

        {/* 2. Translucent brushed 3D tubular metallic frame */}
        <polygon points={outerStr} fill={`url(#${baseId}-body)`} />

        {/* Wide rounded studio-lit tubular chrome crown wrapping seamlessly around all 45° corners */}
        <g clipPath={`url(#${baseId}-clip-outer)`}>
          <polygon
            points={ptsStr(ridgePts)}
            fill="none"
            stroke={`url(#${baseId}-sheen)`}
            strokeWidth={2.25}
            strokeLinejoin="round"
          />
          <rect x={0} y={0} width={width} height={height} fill={`url(#${baseId}-rail-v)`} />
          <polyline
            points={ptsStr(topGlintPts)}
            fill="none"
            stroke={pal.glint}
            strokeOpacity={0.72}
            strokeWidth={0.65}
            strokeLinejoin="round"
            strokeLinecap="round"
          />
          <polyline
            points={ptsStr(botGlintPts)}
            fill="none"
            stroke={pal.glint}
            strokeOpacity={0.78}
            strokeWidth={0.72}
            strokeLinejoin="round"
            strokeLinecap="round"
          />
        </g>

        {/* Smooth inner beveled metallic wall sloping into recessed cavity */}
        <polygon
          points={ptsStr(innerWallPts)}
          fill="none"
          stroke={`url(#${baseId}-inwall)`}
          strokeWidth={1.0}
          strokeLinejoin="round"
        />

        {/* 3. Completely clean smooth sunken translucent cavity (zero mechanical crust/noise) */}
        <polygon
          points={cavityStr}
          fill={pal.cavityFill}
          fillOpacity={pal.cavityOpacity}
        />
        <g clipPath={`url(#${baseId}-clip-cav)`}>
          <rect x={0} y={0} width={width} height={height} fill={`url(#${baseId}-cav-sh-v)`} />
          <rect x={tabX0 + tabW - 1} y={0} width={width - tabW} height={height} fill={`url(#${baseId}-cav-sh-h)`} />
          <polygon
            points={cavityStr}
            transform="translate(0.3, 0.65)"
            fill="none"
            stroke={pal.cavityShadow}
            strokeOpacity={0.5}
            strokeWidth={1.5}
            strokeLinejoin="round"
          />
        </g>

        {/* 4. Flush integrated brushed-metal vertical SOUL nameplate (blends seamlessly into top/bottom rails) */}
        <polygon points={ptsStr(tabPts)} fill={`url(#${baseId}-tab)`} />
        <polygon points={ptsStr(tabPts)} fill={`url(#${baseId}-tab-v)`} />
        {/* Crisp vertical recessed metallic divider ONLY on right edge facing the cavity */}
        <line
          x1={tabX0 + tabW - 0.55}
          y1={tabY0 + 1.4}
          x2={tabX0 + tabW - 0.55}
          y2={tabY0 + tabH - 1.4}
          stroke={pal.glint}
          strokeOpacity={0.62}
          strokeWidth={0.6}
        />
        <line
          x1={tabX0 + tabW + 0.15}
          y1={tabY0 + 1.2}
          x2={tabX0 + tabW + 0.15}
          y2={tabY0 + tabH - 1.2}
          stroke={pal.tabGroove}
          strokeOpacity={0.86}
          strokeWidth={0.85}
        />

        {/* 5. Official engraved bold art-font "SOUL" vector glyph path reading bottom-to-top (-90deg) */}
        <g
          transform={`translate(${tabCx.toFixed(2)}, ${tabCy.toFixed(2)}) rotate(-90) scale(0.252, 0.286) translate(-52, -18)`}
        >
          {/* Delicate engraved highlight lip for physical stamped-metal depth */}
          <path
            d={OFFICIAL_SOUL_PATH}
            fillRule="evenodd"
            fill={pal.glint}
            fillOpacity={0.72}
            transform="translate(0.9, 1.3)"
          />
          <path
            d={OFFICIAL_SOUL_PATH}
            fillRule="evenodd"
            fill="#0d0f13"
            stroke="#0d0f13"
            strokeWidth={1.55}
            strokeLinejoin="round"
          />
        </g>
      </svg>

      {/* Genuine official WSO metallic silver fleur-de-lis hexagon(s) nestled cleanly in frame */}
      {Array.from({ length: soul }).map((_, idx) => (
        <img
          key={idx}
          src="/assets/official-icons/soul_hex.png"
          alt=""
          draggable={false}
          style={{
            position: 'absolute',
            left: 14.3 + idx * 27.4,
            top: 0.0,
            width: 29.0,
            height: 32.8,
            objectFit: 'contain',
            filter: 'drop-shadow(0 0.9px 1.1px rgba(0,0,0,0.56))',
          }}
        />
      ))}
    </div>
  );
});

export default OfficialSoulBadge;
