import { memo, useId } from 'react';

/**
 * Hand-crafted vector SVG path glyphs matching Bushiroad's official Weiss Schwarz
 * ornate engraved display art font for vertical "POWER" and "SOUL" labels.
 *
 * Calibrated directly against 8x macro crops of lossless 1024x1024 WSO cards
 * (5hy_w101_051/079/024/001) and 745x1040 official Simplified Chinese prints:
 * - Signature uncial rounded "E" (Є-style), spurred "P", symmetrical flared serif "W", curved-leg "R"
 * - Bold bracketed-serif "S", high-contrast thick-thin oval "O", flared "U", beaked "L"
 * - 100% resolution-independent vector paths (zero external font or OS dependency)
 */

/** Horizontal "SOUL" path in viewBox `0 0 104 36` (centered around y=18). */
export const OFFICIAL_SOUL_PATH = [
  // S (x: 2..25): chunky ornate bold serif S with heavy vertical spurs & sculpted spine
  'M 23.8 3.0 L 23.8 11.8 L 21.6 11.8 C 20.4 8.0 17.8 6.0 14.0 6.0 C 10.9 6.0 9.0 7.4 9.0 9.7 C 9.0 12.1 11.2 13.4 15.8 14.9 C 21.8 16.9 25.2 19.4 25.2 24.4 C 25.2 30.3 20.3 33.6 13.6 33.6 C 10.1 33.6 7.3 32.7 5.2 31.4 L 3.8 33.2 L 2.5 33.2 L 2.5 23.4 L 4.7 23.4 C 6.1 27.8 9.1 30.2 13.5 30.2 C 16.9 30.2 19.1 28.6 19.1 26.0 C 19.1 23.4 17.0 21.9 12.4 20.4 C 6.4 18.4 3.2 16.0 3.2 11.2 C 3.2 5.8 7.7 2.6 14.0 2.6 C 17.3 2.6 19.8 3.5 21.6 4.6 L 22.6 3.0 Z',
  // O (x: 27..53): stout high-contrast oval O with outer & inner contour (evenodd)
  'M 40.4 2.6 C 48.3 2.6 53.5 8.7 53.5 18.0 C 53.5 27.3 48.3 33.4 40.4 33.4 C 32.5 33.4 27.3 27.3 27.3 18.0 C 27.3 8.7 32.5 2.6 40.4 2.6 Z M 40.4 6.2 C 36.2 6.2 33.9 10.8 33.9 18.0 C 33.9 25.2 36.2 29.8 40.4 29.8 C 44.6 29.8 46.9 25.2 46.9 18.0 C 46.9 10.8 44.6 6.2 40.4 6.2 Z',
  // U (x: 55..80): bold wide U with prominent bracketed top serifs
  'M 54.6 3.2 L 66.6 3.2 L 66.6 5.8 L 63.7 6.3 L 63.7 21.4 C 63.7 26.7 65.5 29.1 68.7 29.1 C 72.0 29.1 73.9 26.6 73.9 21.4 L 73.9 6.3 L 70.8 5.8 L 70.8 3.2 L 80.4 3.2 L 80.4 5.8 L 77.7 6.3 L 77.7 21.7 C 77.7 29.3 73.6 33.5 67.2 33.5 C 60.6 33.5 57.2 29.4 57.2 21.9 L 57.2 6.3 L 54.6 5.8 Z',
  // L (x: 81..102): heavy upright stem with flared top serifs & tall upward-beaked right foot
  'M 81.4 3.2 L 93.8 3.2 L 93.8 5.8 L 90.7 6.3 L 90.7 29.0 L 95.8 29.0 C 98.4 29.0 99.6 26.9 100.2 22.4 L 102.4 22.4 L 101.8 32.9 L 81.4 32.9 L 81.4 30.3 L 84.3 29.8 L 84.3 6.3 L 81.4 5.8 Z',
].join(' ');

/** Horizontal "POWER" path in viewBox `0 0 148 36` (centered around y=18). */
export const OFFICIAL_POWER_PATH = [
  // P (x: 2..26): spurred top-left serif, bold upright stem, sculpted upper bowl (evenodd)
  'M 2.0 3.2 L 16.5 3.2 C 23.0 3.2 26.6 6.6 26.6 12.2 C 26.6 17.9 22.8 21.4 16.3 21.4 L 11.7 21.4 L 11.7 29.7 L 15.3 30.3 L 15.3 32.9 L 2.0 32.9 L 2.0 30.3 L 5.3 29.7 L 5.3 6.3 L 2.0 5.8 Z M 11.7 6.6 L 11.7 18.0 L 15.5 18.0 C 18.8 18.0 20.4 15.9 20.4 12.3 C 20.4 8.6 18.8 6.6 15.5 6.6 Z',
  // O (x: 27..53): exact matching wide high-contrast oval O (evenodd)
  'M 40.2 2.6 C 48.0 2.6 53.2 8.7 53.2 18.0 C 53.2 27.3 48.0 33.4 40.2 33.4 C 32.4 33.4 27.2 27.3 27.2 18.0 C 27.2 8.7 32.4 2.6 40.2 2.6 Z M 40.2 6.2 C 36.0 6.2 33.7 10.8 33.7 18.0 C 33.7 25.2 36.0 29.8 40.2 29.8 C 44.4 29.8 46.7 25.2 46.7 18.0 C 46.7 10.8 44.4 6.2 40.2 6.2 Z',
  // W (x: 54..92): clean symmetrical ornate serif W with 3 balanced flared top crowns
  'M 53.6 3.2 L 64.4 3.2 L 64.4 5.8 L 62.0 6.3 L 66.2 23.2 L 70.6 6.3 L 68.4 5.8 L 68.4 3.2 L 77.6 3.2 L 77.6 5.8 L 75.4 6.3 L 79.8 23.2 L 84.0 6.3 L 81.6 5.8 L 81.6 3.2 L 91.6 3.2 L 91.6 5.8 L 88.8 6.3 L 81.8 33.0 L 77.0 33.0 L 73.0 16.8 L 69.0 33.0 L 64.2 33.0 L 56.4 6.3 L 53.6 5.8 Z',
  // E (x: 93..117): iconic Weiss Schwarz rounded uncial "Є"-style E with flared right beaks & center bar
  'M 115.8 3.5 L 116.6 12.4 L 114.4 12.4 C 113.0 8.4 110.4 6.6 106.5 6.6 C 101.8 6.6 99.2 10.3 99.0 15.8 L 108.5 15.8 L 109.6 13.4 L 111.6 13.4 L 111.6 22.2 L 109.6 22.2 L 108.5 19.8 L 99.0 19.8 C 99.3 25.7 102.0 29.4 106.8 29.4 C 110.8 29.4 113.4 27.4 114.8 23.2 L 117.0 23.2 L 116.2 32.7 C 113.3 33.2 109.9 33.5 106.4 33.5 C 97.4 33.5 92.4 27.5 92.4 18.0 C 92.4 8.5 97.4 2.6 106.4 2.6 C 109.9 2.6 113.1 2.9 115.8 3.5 Z',
  // R (x: 119..146): ornate serif R with sculpted bowl & sweeping flared right leg (evenodd)
  'M 119.0 3.2 L 133.5 3.2 C 139.9 3.2 143.4 6.4 143.4 11.7 C 143.4 16.0 140.5 18.9 135.9 19.9 L 142.3 29.1 C 143.3 30.3 144.4 30.7 146.0 30.7 L 146.0 32.9 L 136.5 32.9 L 129.8 20.8 L 128.2 20.8 L 128.2 29.7 L 131.2 30.3 L 131.2 32.9 L 119.0 32.9 L 119.0 30.3 L 122.0 29.7 L 122.0 6.3 L 119.0 5.8 Z M 128.2 6.5 L 128.2 17.5 L 132.1 17.5 C 135.3 17.5 137.0 15.5 137.0 11.9 C 137.0 8.3 135.3 6.5 132.1 6.5 Z',
].join(' ');

export interface OfficialPowerTabProps {
  left?: number;
  top?: number;
  width?: number;
  height?: number;
  spMode?: boolean;
}

/**
 * Official vertical metallic silver "POWER" nameplate for Character cards.
 *
 * Cleanly replaces MSE's blurry/sans-serif baked POWER tab (and fixes garbled
 * upscaled text on SP frames) across all normal & SP Character frames using
 * Bushiroad's official engraved art-font "POWER" vector path.
 */
export const OfficialPowerTab = memo(function OfficialPowerTab({
  left = 31.2,
  top = 909.4,
  width = 13.6,
  height = 45.0,
  spMode = false,
}: OfficialPowerTabProps) {
  const baseId = `official-power-tab-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;

  // Chamfered left / crisp right metallic recess plate matching MSE & official Power shield
  const platePath = [
    `M 3.2 0.5`,
    `L ${(width - 0.6).toFixed(2)} 0.5`,
    `L ${(width - 0.6).toFixed(2)} ${(height - 0.5).toFixed(2)}`,
    `L 3.2 ${(height - 0.5).toFixed(2)}`,
    `L 0.6 ${(height - 3.1).toFixed(2)}`,
    `L 0.6 3.1`,
    `Z`,
  ].join(' ');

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
        {/* Brushed cylindrical vertical chrome plate matching official Power box silver tab */}
        <linearGradient id={`${baseId}-plate`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor={spMode ? '#aeb5c0' : '#c2c8d0'} />
          <stop offset="18%" stopColor="#f2f4f8" />
          <stop offset="48%" stopColor="#ffffff" />
          <stop offset="78%" stopColor="#dae0e8" />
          <stop offset="94%" stopColor="#a0a8b4" />
          <stop offset="100%" stopColor="#666e7a" />
        </linearGradient>

        {/* Subtle vertical metallic ambient shading (bright top highlight, grounded bottom) */}
        <linearGradient id={`${baseId}-plate-v`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#ffffff" stopOpacity={0.55} />
          <stop offset="14%" stopColor="#ffffff" stopOpacity={0} />
          <stop offset="84%" stopColor="#1e2430" stopOpacity={0} />
          <stop offset="100%" stopColor="#1e2430" stopOpacity={0.28} />
        </linearGradient>
      </defs>

      <path
        d={platePath}
        fill={`url(#${baseId}-plate)`}
        stroke="#2c3340"
        strokeWidth={0.55}
        strokeLinejoin="round"
      />
      <path d={platePath} fill={`url(#${baseId}-plate-v)`} />

      {/* Subtle hairline right metallic edge catch-light */}
      <line
        x1={width - 1.35}
        y1={1.6}
        x2={width - 1.35}
        y2={height - 1.6}
        stroke="#ffffff"
        strokeOpacity={0.5}
        strokeWidth={0.5}
      />

      {/* Engraved official art-font "POWER" reading bottom-to-top (-90deg) */}
      <g
        transform={`translate(${(width * 0.51).toFixed(2)}, ${(height * 0.5).toFixed(2)}) rotate(-90) scale(0.278, 0.282) translate(-74, -18)`}
      >
        {/* Subtle engraved silver-highlight bottom lip */}
        <path
          d={OFFICIAL_POWER_PATH}
          fillRule="evenodd"
          fill="#ffffff"
          fillOpacity={0.74}
          transform="translate(0.9, 1.3)"
        />
        {/* Bold deep metallic-black stamped letterforms */}
        <path
          d={OFFICIAL_POWER_PATH}
          fillRule="evenodd"
          fill="#0f1115"
          stroke="#0f1115"
          strokeWidth={1.3}
          strokeLinejoin="round"
        />
      </g>
    </svg>
  );
});
