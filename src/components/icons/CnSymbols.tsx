import type {
  AbilityTimingSymbol,
  CardStateSymbol,
  CostDigitSymbol,
  EffectSymbol,
  KeywordBadgeSymbol,
  LimitBadgeSymbol,
  TriggerSymbol,
} from '../../parser/effectParser';

export type CnSymbolToken = EffectSymbol | '高潮联动';

export interface CnSymbolIconProps {
  token: CnSymbolToken | string;
  /** Base height in px (widths scale proportionally for wide badges) */
  size?: number;
  className?: string;
}

const CIRCLED_DIGIT_MAP: Record<string, CostDigitSymbol> = {
  '⓪': '0',
  '①': '1',
  '②': '2',
  '③': '3',
  '④': '4',
  '⑤': '5',
  '⑥': '6',
  '⑦': '7',
  '⑧': '8',
  '⑨': '9',
  '⑩': '10',
  '⑪': '11',
  '⑫': '12',
  '⑬': '13',
  '⑭': '14',
  '⑮': '15',
  '⑯': '16',
  '⑰': '17',
  '⑱': '18',
  '⑲': '19',
  '⑳': '20',
};

const TIMING_FILE_MAP: Record<AbilityTimingSymbol, string> = {
  永: 'cont.png',
  自: 'auto.png',
  起: 'act.png',
};

const TIMING_SET = new Set<string>(['永', '自', '起']);
const LIMIT_SET = new Set<string>(['游戏1', '回合1', '回合2', '回合3']);
const BOLD_TEXT_KEYWORDS = new Set<string>([
  '经验',
  '集中',
  '共鸣',
  '记忆',
  '继承',
  '应援',
  '再演',
  '羁绊',
  '大活跃',
  '加速',
  '切换',
  '绊',
  '助太刀',
  '变化',
  '连携',
  '移换',
  '援护',
]);
const STATE_FILE_MAP: Record<string, string> = {
  竖置: 'state_stand.png',
  横置: 'state_rest.png',
  倒置: 'state_reverse.png',
  竖: 'state_stand.png',
  横: 'state_rest.png',
  倒: 'state_reverse.png',
};

/**
 * Exact same official trigger PNGs used by the corner Trigger slot
 * (/assets/official-icons/triggers/*.png)
 */
const OFFICIAL_TRIGGER_STYLE_PNG: Record<TriggerSymbol, string> = {
  魂: 'soul.png',
  回归: 'door.png',
  门: 'gate.png',
  抽取: 'book.png',
  储备: 'goldbag.png',
  返回: 'bounce.png',
  射击: 'shot.png',
  宝物: 'goldbar.png',
  待机: 'standby.png',
  选择: 'choice.png',
  机会: 'chance.png',
  探索: 'discover.png',
  焦点: 'focus.png',
  恢复: 'recover.png',
};

function OfficialTriggerStyleImg({
  filename,
  size,
  alt,
  className,
}: {
  filename: string;
  size: number;
  alt: string;
  className?: string;
}) {
  const box = Math.round(size * 1.05);
  return (
    <span
      className={className}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        width: `${box}px`,
        height: `${box}px`,
        verticalAlign: '-0.18em',
        WebkitTextStroke: '0',
        textShadow: 'none',
        filter: 'none',
      }}
    >
      <img
        src={`/assets/official-icons/triggers/${filename}`}
        alt={alt}
        draggable={false}
        style={{
          width: '100%',
          height: '100%',
          objectFit: 'contain',
        }}
      />
    </span>
  );
}

/**
 * Official Simplified Chinese WS 【永】【自】【起】 HD-restored badges extracted from official cards.
 */
function TimingBadge({
  symbol,
  size,
  className,
}: {
  symbol: AbilityTimingSymbol;
  size: number;
  className?: string;
}) {
  const boxSize = Math.round(size * 1.14);
  const filename = TIMING_FILE_MAP[symbol];

  return (
    <span
      className={className}
      aria-label={`【${symbol}】`}
      role="img"
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        width: `${boxSize}px`,
        height: `${boxSize}px`,
        verticalAlign: '-0.22em',
        WebkitTextStroke: '0',
        textShadow: 'none',
        filter: 'none',
      }}
    >
      <img
        src={`/assets/official-icons/${filename}`}
        alt={`【${symbol}】`}
        draggable={false}
        style={{
          width: '100%',
          height: '100%',
          objectFit: 'contain',
        }}
      />
    </span>
  );
}

/**
 * Official Simplified Chinese WS 【闹铃】 keyword with B&W diamond clock icon.
 */
function AlarmKeywordBadge({
  size,
  className,
}: {
  size: number;
  className?: string;
}) {
  const iconSize = Math.round(size * 1.14);
  return (
    <span
      className={className}
      style={{
        display: 'inline',
        whiteSpace: 'nowrap',
        fontWeight: 800,
        fontSynthesisWeight: 'auto',
        fontSize: `${size}px`,
        letterSpacing: '0.01em',
        color: 'inherit',
      }}
    >
      <span
        aria-label="闹铃"
        role="img"
        style={{
          display: 'inline-block',
          width: `${iconSize}px`,
          height: `${iconSize}px`,
          verticalAlign: '-0.18em',
          marginRight: '2px',
          WebkitTextStroke: '0',
          textShadow: 'none',
          filter: 'none',
        }}
      >
        <img
          src="/assets/official-icons/alarm_clock.png"
          alt="闹铃"
          draggable={false}
          style={{
            display: 'block',
            width: '100%',
            height: '100%',
            objectFit: 'contain',
          }}
        />
      </span>
      <span>闹铃</span>
    </span>
  );
}

/**
 * Official Simplified Chinese WS 【高潮联动】 badge unpacked from WSO (100x28 ratio).
 */
function OfficialCxComboBadge({
  size,
  className,
}: {
  size: number;
  className?: string;
}) {
  const h = Math.round(size * 1.12);
  const width = Math.round((h * 100) / 28);

  return (
    <span
      className={className}
      aria-label="【高潮联动】"
      role="img"
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        width: `${width}px`,
        height: `${h}px`,
        verticalAlign: '-0.20em',
        WebkitTextStroke: '0',
        textShadow: 'none',
        filter: 'none',
      }}
    >
      <img
        src="/assets/official-icons/cx_combo.png"
        alt="【高潮联动】"
        draggable={false}
        style={{
          width: '100%',
          height: '100%',
          objectFit: 'contain',
        }}
      />
    </span>
  );
}

/**
 * Official Simplified Chinese WS counter clause:
 * [Official Fist PNG] + bold "助太刀{power} 等级{level}"
 */
export function CounterClauseBadge({
  power = '',
  level = '',
  size = 18,
  showLevel = true,
  className,
}: {
  power?: string;
  level?: string;
  size?: number;
  showLevel?: boolean;
  className?: string;
}) {
  const iconSize = Math.round(size * 1.14);
  const labelText = showLevel ? `助太刀${power} 等级${level}` : '助太刀';
  return (
    <span
      className={className}
      style={{
        display: 'inline',
        fontWeight: 800,
        fontSynthesisWeight: 'auto',
        fontSize: `${size}px`,
        letterSpacing: '0.01em',
        color: 'inherit',
      }}
    >
      <span
        aria-label="助太刀"
        role="img"
        style={{
          display: 'inline-block',
          width: `${iconSize}px`,
          height: `${iconSize}px`,
          verticalAlign: '-0.18em',
          marginRight: '3px',
          WebkitTextStroke: '0',
          textShadow: 'none',
          filter: 'none',
        }}
      >
        <img
          src="/assets/official-icons/counter_fist.png"
          alt="助太刀"
          draggable={false}
          style={{
            display: 'block',
            width: '100%',
            height: '100%',
            objectFit: 'contain',
          }}
        />
      </span>
      <span>{labelText}</span>
    </span>
  );
}

/**
 * Official Simplified Chinese WS link clause:
 * [Official Chain PNG] + bold custom link name (e.g. "[链]武装")
 */
export function LinkClauseBadge({
  label = '',
  size = 18,
  className,
}: {
  label?: string;
  size?: number;
  className?: string;
}) {
  const iconSize = Math.round(size * 1.08);
  return (
    <span
      className={className}
      style={{
        display: 'inline',
        fontWeight: 800,
        fontSynthesisWeight: 'auto',
        fontSize: `${size}px`,
        letterSpacing: '0.01em',
        color: 'inherit',
      }}
    >
      <span
        aria-label="链接"
        role="img"
        style={{
          display: 'inline-block',
          width: `${iconSize}px`,
          height: `${iconSize}px`,
          verticalAlign: '-0.16em',
          marginRight: label ? '2px' : undefined,
          WebkitTextStroke: '0',
          textShadow: 'none',
          filter: 'none',
        }}
      >
        <img
          src="/assets/official-icons/link_chain.png"
          alt="链接"
          draggable={false}
          style={{
            display: 'block',
            width: '100%',
            height: '100%',
            objectFit: 'contain',
          }}
        />
      </span>
      {label ? <span>{label}</span> : null}
    </span>
  );
}

/**
 * Official Simplified Chinese WS 【回放】 badge unpacked from WSO (66x26 ratio).
 */
function OfficialReplayBadge({
  size,
  className,
}: {
  size: number;
  className?: string;
}) {
  const h = Math.round(size * 1.12);
  const width = Math.round((h * 66) / 26);

  return (
    <span
      className={className}
      aria-label="【回放】"
      role="img"
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        width: `${width}px`,
        height: `${h}px`,
        verticalAlign: '-0.20em',
        WebkitTextStroke: '0',
        textShadow: 'none',
        filter: 'none',
      }}
    >
      <img
        src="/assets/official-icons/replay.png"
        alt="【回放】"
        draggable={false}
        style={{
          width: '100%',
          height: '100%',
          objectFit: 'contain',
        }}
      />
    </span>
  );
}

/**
 * Official Simplified Chinese WS 【游戏1】 (HD-restored black hexagon + yellow digit)
 * and 【回合1】~【回合3】 (official WSO royal-blue slanted parallelogram assets).
 */
function LimitRibbonBadge({
  symbol,
  size,
  className,
}: {
  symbol: LimitBadgeSymbol;
  size: number;
  className?: string;
}) {
  if (symbol === '游戏1') {
    const h = Math.round(size * 1.14);
    const width = Math.round((h * 75) / 22);
    return (
      <span
        className={className}
        aria-label="【游戏1】"
        role="img"
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          width: `${width}px`,
          height: `${h}px`,
          verticalAlign: '-0.21em',
          WebkitTextStroke: '0',
          textShadow: 'none',
          filter: 'none',
        }}
      >
        <img
          src="/assets/official-icons/game1.png"
          alt="【游戏1】"
          draggable={false}
          style={{
            width: '100%',
            height: '100%',
            objectFit: 'contain',
          }}
        />
      </span>
    );
  }

  const digit = symbol.slice(2);
  const h = Math.round(size * 1.12);
  const width = Math.round((h * 88) / 28);
  return (
    <span
      className={className}
      aria-label={`【${symbol}】`}
      role="img"
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        width: `${width}px`,
        height: `${h}px`,
        verticalAlign: '-0.20em',
        WebkitTextStroke: '0',
        textShadow: 'none',
        filter: 'none',
      }}
    >
      <img
        src={`/assets/official-icons/turn${digit}.png`}
        alt={`【${symbol}】`}
        draggable={false}
        style={{
          width: '100%',
          height: '100%',
          objectFit: 'contain',
        }}
      />
    </span>
  );
}

/**
 * Map numeric cost digits (0~20) directly to Unicode circled glyphs inside WS-TensenMO.
 */
function formatCircledCostNumber(digit: string): string {
  const n = Number(digit);
  if (n === 0) return '⓪';
  if (n >= 1 && n <= 20) {
    return String.fromCodePoint(0x245f + n);
  }
  return `(${digit})`;
}

/**
 * Official WSO Rest / Reverse / Stand icons unpacked from `03_card_text_icons/state_and_ability`.
 */
function StateOrientationIcon({
  state,
  size,
  className,
}: {
  state: CardStateSymbol | string;
  size: number;
  className?: string;
}) {
  const boxSize = Math.round(size * 1.12);
  return (
    <span
      className={className}
      aria-label={`[${state}]`}
      role="img"
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        width: `${boxSize}px`,
        height: `${boxSize}px`,
        verticalAlign: '-0.20em',
        WebkitTextStroke: '0',
        textShadow: 'none',
        filter: 'none',
      }}
    >
      <img
        src={`/assets/official-icons/${STATE_FILE_MAP[state]}`}
        alt={`[${state}]`}
        draggable={false}
        style={{
          width: '100%',
          height: '100%',
          objectFit: 'contain',
        }}
      />
    </span>
  );
}

export function CnSymbolIcon({
  token,
  size = 18,
  className,
}: CnSymbolIconProps) {
  const normalizedDigit = CIRCLED_DIGIT_MAP[token] ?? token;

  if (TIMING_SET.has(token)) {
    return (
      <TimingBadge
        symbol={token as AbilityTimingSymbol}
        size={size}
        className={className}
      />
    );
  }

  if (token === '联动' || token === '高潮联动') {
    return <OfficialCxComboBadge size={size} className={className} />;
  }

  if (token === '回放') {
    return <OfficialReplayBadge size={size} className={className} />;
  }

  if (token === '闹铃' || token === '警铃') {
    return <AlarmKeywordBadge size={size} className={className} />;
  }

  if (token === '助太刀图标') {
    return (
      <CounterClauseBadge
        size={size}
        showLevel={false}
        className={className}
      />
    );
  }

  if (token === '链接图标') {
    return <LinkClauseBadge label="链接" size={size} className={className} />;
  }

  if (token === '链接') {
    return <LinkClauseBadge label="" size={size} className={className} />;
  }

  if (LIMIT_SET.has(token)) {
    return (
      <LimitRibbonBadge
        symbol={token as LimitBadgeSymbol}
        size={size}
        className={className}
      />
    );
  }

  if (BOLD_TEXT_KEYWORDS.has(token)) {
    return (
      <span
        className={className}
        style={{
          fontWeight: 800,
          fontSynthesisWeight: 'auto',
          fontSize: `${size}px`,
          letterSpacing: '0.01em',
          color: 'inherit',
          display: 'inline',
        }}
      >
        {token as KeywordBadgeSymbol}
      </span>
    );
  }

  if (/^\d{1,2}$/.test(normalizedDigit)) {
    return (
      <span
        className={className}
        aria-label={`(${normalizedDigit})`}
        style={{
          fontFamily: 'var(--ws-font-cost)',
          fontWeight: 500,
          fontSize: `${size}px`,
          lineHeight: 1,
          display: 'inline',
        }}
      >
        {formatCircledCostNumber(normalizedDigit)}
      </span>
    );
  }

  if (token in STATE_FILE_MAP) {
    return (
      <StateOrientationIcon
        state={token}
        size={size}
        className={className}
      />
    );
  }

  if (token in OFFICIAL_TRIGGER_STYLE_PNG) {
    return (
      <OfficialTriggerStyleImg
        filename={OFFICIAL_TRIGGER_STYLE_PNG[token as TriggerSymbol]}
        size={size}
        alt={`[${token}]`}
        className={className}
      />
    );
  }

  return (
    <span className={className} style={{ fontSize: Math.round(size * 0.78) }}>
      [{token}]
    </span>
  );
}
