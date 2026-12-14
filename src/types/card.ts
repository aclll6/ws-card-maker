export type CardType = 'CH' | 'EV' | 'CX';

export type CardColor = 'yellow' | 'green' | 'red' | 'blue';

export type CardSide = 'weiss' | 'schwarz';

export type CardLanguage = 'zh' | 'ja' | 'en';

export type FoilMode = 'none' | 'sp';

export type SignatureFinish = 'gold' | 'silver' | 'holo' | 'original';

export type TriggerType =
  | 'none'
  | 'soul'
  | 'door'
  | 'gate'
  | 'book'
  | 'bag'
  | 'wind'
  | 'shot'
  | 'treasure'
  | 'standby'
  | 'choice'
  | 'chance'
  | 'discovery'
  | 'focus'
  | '2soul'
  | 'recover';

export interface ArtworkCrop {
  /** Left offset in percentage (0 ~ 100) */
  x: number;
  /** Top offset in percentage (0 ~ 100) */
  y: number;
  /** Crop width in percentage (0 ~ 100) */
  width: number;
  /** Crop height in percentage (0 ~ 100) */
  height: number;
}

export interface ArtworkConfig {
  fileUrl: string;
  x: number;
  y: number;
  scale: number;
  rotation: number;
  flipX: boolean;
  /** Optional free-selection crop region in percentage (0 ~ 100) */
  crop?: ArtworkCrop;
}

export interface SignatureConfig {
  enabled: boolean;
  finish: SignatureFinish;
  imageUrl?: string;
  text?: string;
  x: number;
  y: number;
  scale: number;
  rotation: number;
  opacity: number;
}

export type BackupIconType = 'none' | 'backup' | 'clock';

export type CxLogoPosition = 'right' | 'left' | 'top-right';

export type EffectBoxPosition = 'bottom' | 'top';

export type TraitBoxLayout = 'regular' | 'long-second';

export interface WSCardData {
  id: string;
  name: string;
  subName?: string;
  cardType: CardType;
  color: CardColor;
  side: CardSide;
  /** Card face language: Simplified Chinese ('zh', default), Japanese ('ja'), or English ('en') */
  language?: CardLanguage;
  /** Set / serial identifier e.g. "BD/W95-001" */
  cardNumber: string;
  rarity: string;
  /** Level: 0 ~ 3 (typically ignored for CX) */
  level: 0 | 1 | 2 | 3;
  /** Cost: 0+ (typically ignored for CX) */
  cost: number;
  /** Power value (applicable for CH) */
  power: number;
  /** Soul count (0 ~ 3 for CH) */
  soul: 0 | 1 | 2 | 3;
  /** Primary trigger icon */
  trigger: TriggerType;
  /** Secondary trigger icon if dual-trigger */
  secondaryTrigger?: TriggerType;
  /** Legacy single backup / clock shift selector (kept for compatibility) */
  backupIcon?: BackupIconType;
  /** Whether to show Counter/Backup (助太刀) icon */
  hasCounter?: boolean;
  /** Whether to show Alarm/Clock Shift (警铃) icon */
  hasAlarm?: boolean;
  /** Character traits (typically up to 2) */
  traits: string[];
  /** Character trait plaque layout for 1-2 traits: equal width (regular) or short 1st + wide 2nd (long-second) */
  traitBoxLayout?: TraitBoxLayout;
  /** Simplified Chinese card effect text */
  effectText: string;
  /** Effect box placement on CH/EV cards: bottom (default) or top (between level and trigger) */
  effectBoxPosition?: EffectBoxPosition;
  /** Optional flavor text (hidden/omitted by default) */
  flavorText?: string;
  /** Explicit toggle for showing flavor bar */
  showFlavorText?: boolean;
  /** Flavor bar visual style: white (spoken) or black (thought) */
  flavorStyle?: 'white' | 'black';
  /** Foil / SP treatment */
  foilMode: FoilMode;
  /** Optional signed SP overlay */
  signature?: SignatureConfig;
  /** Card illustration transform & crop configuration */
  artwork: ArtworkConfig;
  /** Optional series / IP logo URL */
  logoUrl?: string;
  /** Logo horizontal offset adjustment in logical px */
  logoOffsetX?: number;
  /** Logo vertical offset adjustment in logical px */
  logoOffsetY?: number;
  /** Logo scale multiplier (default 1) */
  logoScale?: number;
  /** Card number (serial + rarity) horizontal offset adjustment in logical px */
  cardNumberOffsetX?: number;
  /** Card number (serial + rarity) vertical offset adjustment in logical px */
  cardNumberOffsetY?: number;
  /** Card number (serial + rarity) scale multiplier (default 1) */
  cardNumberScale?: number;
  /** Climax card logo placement: bottom-right above name bar, bottom-left above effect box, or top-right corner */
  cxLogoPosition?: CxLogoPosition;
  /** Copyright / bottom legal line */
  copyright?: string;
  /** Optional SP copyright pill width in logical px (default 508 portrait / 510 climax) */
  spCopyrightWidth?: number;
  /** Optional illustrator credit */
  illustrator?: string;
  /** Optional reference to a set preset */
  presetId?: string;
  /** Number of copies in deck (1 ~ 4) */
  deckCount?: number;
  /** Rare WS rule: allow more than 4 copies of cards sharing this card name */
  ignoreCopyLimit?: boolean;
  updatedAt?: string;
}

export interface WSDeckEntry {
  cardId: string;
  count: number;
}

export interface WSDeck {
  id: string;
  name: string;
  entries: WSDeckEntry[];
  createdAt: string;
  updatedAt: string;
}

export type ThemeMode = 'light' | 'dark';

export type UILanguage = 'zh' | 'ja' | 'en';

export interface StudioState {
  theme: ThemeMode;
  uiLanguage?: UILanguage;
  cards: WSCardData[];
  presets: WSSetPreset[];
  decks: WSDeck[];
  activeCardId: string;
  activePresetId: string;
  activeDeckId: string;
  /** Optional default export folder for desktop GUI one-click PNG/ZIP exports */
  defaultExportDir?: string;
}

export interface WSSetPreset {
  id: string;
  name: string;
  setCode: string;
  side: CardSide;
  /** Default card face language for this series preset ('zh' | 'ja' | 'en') */
  language?: CardLanguage;
  copyright: string;
  /** Optional series-wide SP copyright pill width in logical px */
  spCopyrightWidth?: number;
  logoUrl?: string;
  logoOffsetX?: number;
  logoOffsetY?: number;
  logoScale?: number;
  cxLogoPosition?: CxLogoPosition;
  defaultRarity?: string;
  defaultColor?: CardColor;
  defaultTraits?: string[];
  description?: string;
}

export const SP_COPYRIGHT_WIDTH_MIN = 120;
export const SP_COPYRIGHT_WIDTH_MAX = 620;
export const SP_COPYRIGHT_WIDTH_DEFAULT = 508;

let copyrightMeasureCtx: CanvasRenderingContext2D | null = null;

/**
 * Estimate an authentic official SP copyright pill width (logical px) tightly fitting the
 * given copyright line text with balanced semicircular endcap padding.
 */
export function estimateSpCopyrightWidth(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return SP_COPYRIGHT_WIDTH_DEFAULT;
  let textWidth = trimmed.length * 6.4;
  if (typeof document !== 'undefined') {
    if (!copyrightMeasureCtx) {
      const canvas = document.createElement('canvas');
      copyrightMeasureCtx = canvas.getContext('2d');
    }
    if (copyrightMeasureCtx) {
      copyrightMeasureCtx.font = '700 10.5px "WS-OpenSans", "Open Sans", sans-serif';
      textWidth = copyrightMeasureCtx.measureText(trimmed).width;
    }
  }
  const padded = Math.round((textWidth + 48) / 2) * 2;
  return Math.max(SP_COPYRIGHT_WIDTH_MIN, Math.min(SP_COPYRIGHT_WIDTH_MAX, padded));
}

export const DEFAULT_ARTWORK_CONFIG: ArtworkConfig = {
  fileUrl: '',
  x: 0,
  y: 0,
  scale: 1,
  rotation: 0,
  flipX: false,
};

export function createDefaultCardData(overrides: Partial<WSCardData> = {}): WSCardData {
  return {
    id: overrides.id ?? 'card-default',
    name: '',
    cardType: 'CH',
    color: 'yellow',
    side: 'weiss',
    cardNumber: 'WS/S00-001',
    rarity: 'RR',
    level: 0,
    cost: 0,
    power: 1500,
    soul: 1,
    trigger: 'none',
    backupIcon: 'none',
    hasCounter: false,
    hasAlarm: false,
    traits: [],
    effectText: '',
    showFlavorText: false,
    foilMode: 'none',
    artwork: { ...DEFAULT_ARTWORK_CONFIG },
    ...overrides,
  };
}
