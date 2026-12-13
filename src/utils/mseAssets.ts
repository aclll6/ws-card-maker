import type {
  BackupIconType,
  CardColor,
  CardSide,
  CardType,
  FoilMode,
  TriggerType,
} from '../types/card';

export type MseSide = CardSide;

const MSE_STYLE_BASE = '/assets/mse/style';
const MSE_REPAIR_BASE = '/assets/mse/style_repair';

const COLOR_PREFIX: Record<CardColor, 'y' | 'g' | 'r' | 'b'> = {
  yellow: 'y',
  green: 'g',
  red: 'r',
  blue: 'b',
};

const VALID_COSTS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 20] as const;

const TRIGGER_FILE_MAP: Record<TriggerType, string> = {
  none: 'none.png',
  soul: 'soul.png',
  '2soul': 'climaxsoul.png',
  door: 'door.png',
  gate: 'gate.png',
  book: 'book.png',
  bag: 'goldbag.png',
  wind: 'bounce.png',
  shot: 'shot.png',
  treasure: 'goldbar.png',
  standby: 'standby.png',
  choice: 'choice.png',
  chance: 'chance.png',
  discovery: 'discover.png',
  focus: 'focus.png',
  recover: 'recover.png',
};

export interface MseAssetQuery {
  cardType: CardType;
  color: CardColor;
  side: MseSide;
  level: number;
  cost: number;
  soul: number;
  traitCount: number;
  trigger: TriggerType;
  secondaryTrigger?: TriggerType;
  hasCounter?: boolean;
  hasAlarm?: boolean;
  backupIcon?: BackupIconType;
  foilMode: FoilMode;
}

export interface ResolvedMseAssets {
  frameUrl: string;
  levelUrl: string | null;
  costUrl: string | null;
  triggerUrl: string;
  secondaryTriggerUrl: string | null;
  soulOverlayUrl: string | null;
  counterUrl: string | null;
  alarmUrl: string | null;
  backupSlots: string[];
  colorBarUrl: string;
  copyrightBarUrl: string | null;
  isFoilV2Layout: boolean;
}

export function getLevelAssetPath(level: number, color: CardColor): string {
  const clamped = Math.max(0, Math.min(3, Math.round(level)));
  if (clamped === 0) {
    return `${MSE_REPAIR_BASE}/level/l0.png`;
  }
  return `${MSE_REPAIR_BASE}/level/${COLOR_PREFIX[color]}l${clamped}.png`;
}

export function getCostAssetPath(cost: number): string {
  const n = Math.max(0, Math.round(cost));
  if (n >= 20) {
    return `${MSE_REPAIR_BASE}/cost/c20.png`;
  }
  // Snap unsupported values (16~19) to nearest existing cost asset (c15 or c20)
  let best = VALID_COSTS[0] as number;
  let bestDiff = Math.abs(n - best);
  for (const candidate of VALID_COSTS) {
    const diff = Math.abs(n - candidate);
    if (diff < bestDiff) {
      best = candidate;
      bestDiff = diff;
    }
  }
  return `${MSE_REPAIR_BASE}/cost/c${best}.png`;
}

export function getTriggerAssetPath(trigger: TriggerType): string {
  const fileName = TRIGGER_FILE_MAP[trigger] ?? 'none.png';
  return `${MSE_REPAIR_BASE}/triggers/${fileName}`;
}

export function getFrameAssetPath(params: {
  cardType: CardType;
  color: CardColor;
  side: MseSide;
  soul: number;
  traitCount: number;
  foilMode: FoilMode;
}): string {
  const { cardType, color, side, foilMode } = params;
  const isV2 = foilMode === 'sp';

  if (isV2) {
    const folder =
      cardType === 'CH' ? 'character' : cardType === 'EV' ? 'event' : 'climax';
    if (cardType === 'CX') {
      return `${MSE_REPAIR_BASE}/foil/v2/climax/${color}.png`;
    }
    return `${MSE_REPAIR_BASE}/foil/v2-cutout/${folder}/${color}.png`;
  }

  if (cardType === 'EV') {
    return `${MSE_REPAIR_BASE}/event/${side}/${color}.png`;
  }

  if (cardType === 'CX') {
    return `${MSE_REPAIR_BASE}/climax/${side}/${color}.png`;
  }

  // Character frame with baked wing side only (always use clean soul-free 0s3t
  // base so neither MSE's dirty baked souls nor muddy trait boxes appear; both
  // <OfficialSoulBadge /> and <OfficialTraitCapsule /> render cleanly on top).
  const c = COLOR_PREFIX[color];
  return `${MSE_REPAIR_BASE}/character/${side}/${c}0s3t.png`;
}

export function getEffectBarPath(color: CardColor): string {
  return `${MSE_STYLE_BASE}/bars/${color}bar.png`;
}

export function getCopyrightBarPath(side: MseSide, foilMode: FoilMode): string | null {
  const isV2 = foilMode === 'sp';
  if (!isV2) return null;
  const file = side === 'schwarz' ? 'black' : side;
  return `${MSE_REPAIR_BASE}/foil/v2/copyright/${file}.png`;
}

export function resolveBackupAssets(params: {
  cardType: CardType;
  hasCounter?: boolean;
  hasAlarm?: boolean;
  backupIcon?: BackupIconType;
}): {
  counterUrl: string | null;
  alarmUrl: string | null;
  backupSlots: string[];
} {
  if (params.cardType === 'CX') {
    return { counterUrl: null, alarmUrl: null, backupSlots: [] };
  }

  const showCounter = Boolean(params.hasCounter) || params.backupIcon === 'backup';
  const showAlarm = Boolean(params.hasAlarm) || params.backupIcon === 'clock';

  const counterUrl = showCounter ? `${MSE_REPAIR_BASE}/backup/back.png` : null;
  const alarmUrl = showAlarm ? `${MSE_REPAIR_BASE}/backup/clock.png` : null;

  const backupSlots: string[] = [];
  if (counterUrl) backupSlots.push(counterUrl);
  if (alarmUrl) backupSlots.push(alarmUrl);

  return { counterUrl, alarmUrl, backupSlots };
}

/**
 * Resolve all official MSE asset URLs for a given card configuration.
 * Pure, deterministic, zero side effects.
 */
export function resolveMseAssets(query: MseAssetQuery): ResolvedMseAssets {
  const {
    cardType,
    color,
    side,
    level,
    cost,
    soul,
    traitCount,
    trigger,
    secondaryTrigger,
    hasCounter,
    hasAlarm,
    backupIcon,
    foilMode,
  } = query;

  const isFoilV2Layout = foilMode === 'sp';
  const frameUrl = getFrameAssetPath({
    cardType,
    color,
    side,
    soul,
    traitCount,
    foilMode,
  });

  const levelUrl = cardType === 'CX' ? null : getLevelAssetPath(level, color);
  const costUrl = cardType === 'CX' ? null : getCostAssetPath(cost);

  const triggerUrl = getTriggerAssetPath(trigger);
  const secondaryTriggerUrl =
    cardType === 'CX' && secondaryTrigger
      ? getTriggerAssetPath(secondaryTrigger)
      : null;

  // Soul badge is rendered cleanly via <OfficialSoulBadge /> on both normal & SP CH cards.
  const soulOverlayUrl = null;

  const { counterUrl, alarmUrl, backupSlots } = resolveBackupAssets({
    cardType,
    hasCounter,
    hasAlarm,
    backupIcon,
  });

  const colorBarUrl = getEffectBarPath(color);
  const copyrightBarUrl = getCopyrightBarPath(side, foilMode);

  return {
    frameUrl,
    levelUrl,
    costUrl,
    triggerUrl,
    secondaryTriggerUrl,
    soulOverlayUrl,
    counterUrl,
    alarmUrl,
    backupSlots,
    colorBarUrl,
    copyrightBarUrl,
    isFoilV2Layout,
  };
}
