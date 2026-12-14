import { createInitialStudioState } from '../data/sampleCards';
import { getStoredUiLanguage, isValidUiLanguage, translate } from '../i18n';
import {
  createDefaultCardData,
  DEFAULT_ARTWORK_CONFIG,
  type ArtworkConfig,
  type ArtworkCrop,
  type CardColor,
  type CardLanguage,
  type CardSide,
  type CardType,
  type CxLogoPosition,
  type FoilMode,
  type SignatureConfig,
  type SignatureFinish,
  type StudioState,
  type TriggerType,
  type UILanguage,
  type WSCardData,
  type WSDeck,
  type WSDeckEntry,
  type WSSetPreset,
} from '../types/card';

export const LOCAL_STORAGE_KEY = 'ws-card-maker:studio-state:v1';

export type PersistenceStatus = 'server' | 'local' | 'saving' | 'error';

export interface SaveStudioResult {
  source: 'server' | 'local';
  localOk: boolean;
  localQuotaExceeded: boolean;
  stale?: boolean;
}

const VALID_CARD_TYPES = new Set<CardType>(['CH', 'EV', 'CX']);
const VALID_COLORS = new Set<CardColor>(['yellow', 'green', 'red', 'blue']);
const VALID_SIDES = new Set<CardSide>(['weiss', 'schwarz']);
const VALID_FINISHES = new Set<SignatureFinish>(['gold', 'silver', 'holo', 'original']);
const VALID_TRIGGERS = new Set<TriggerType>([
  'none',
  'soul',
  'door',
  'gate',
  'book',
  'bag',
  'wind',
  'shot',
  'treasure',
  'standby',
  'choice',
  'chance',
  'discovery',
  'focus',
  '2soul',
  'recover',
]);

// If backend fails, pause retries for 15s then automatically probe again (never permanently stuck offline)
const BACKEND_RETRY_COOLDOWN_MS = 15_000;
const CLEANUP_INTERVAL_MS = 2 * 60 * 1000;

let backendDownUntil = 0;
let lastCleanupAt = 0;
let saveChain: Promise<void> = Promise.resolve();
let latestSaveGen = 0;

export function generateId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function isBackendCoolingDown(): boolean {
  return Date.now() < backendDownUntil;
}

function markBackendDown(): void {
  backendDownUntil = Date.now() + BACKEND_RETRY_COOLDOWN_MS;
}

function markBackendUp(): void {
  backendDownUntil = 0;
}

function finiteOr(v: unknown, fallback: number): number {
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function sanitizeColor(c: unknown): CardColor {
  return typeof c === 'string' && VALID_COLORS.has(c as CardColor)
    ? (c as CardColor)
    : 'blue';
}

function sanitizeCardType(t: unknown): CardType {
  return typeof t === 'string' && VALID_CARD_TYPES.has(t as CardType)
    ? (t as CardType)
    : 'CH';
}

function sanitizeSide(s: unknown): CardSide {
  return typeof s === 'string' && VALID_SIDES.has(s as CardSide)
    ? (s as CardSide)
    : 'weiss';
}

function sanitizeCardLanguage(val: unknown): CardLanguage | undefined {
  return val === 'zh' || val === 'ja' || val === 'en' ? val : undefined;
}

function sanitizeTrigger(t: unknown): TriggerType {
  return typeof t === 'string' && VALID_TRIGGERS.has(t as TriggerType)
    ? (t as TriggerType)
    : 'none';
}

function sanitizeFoilMode(mode: unknown): FoilMode {
  if (mode === 'sp' || mode === 'foil_v1' || mode === 'foil_v2') {
    return 'sp';
  }
  return 'none';
}

function sanitizeCrop(raw: unknown): ArtworkCrop | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const c = raw as Partial<ArtworkCrop>;
  const x = finiteOr(c.x, 0);
  const y = finiteOr(c.y, 0);
  const width = finiteOr(c.width, 100);
  const height = finiteOr(c.height, 100);
  if (width <= 0 || height <= 0) return undefined;
  return { x, y, width, height };
}

function sanitizeArtwork(raw: unknown): ArtworkConfig {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_ARTWORK_CONFIG };
  }
  const a = raw as Partial<ArtworkConfig>;
  return {
    fileUrl: typeof a.fileUrl === 'string' ? a.fileUrl : '',
    x: finiteOr(a.x, 0),
    y: finiteOr(a.y, 0),
    scale: Math.max(0.1, Math.min(8, finiteOr(a.scale, 1))),
    rotation: finiteOr(a.rotation, 0),
    flipX: Boolean(a.flipX),
    crop: sanitizeCrop(a.crop),
  };
}

function sanitizeSignature(raw: unknown): SignatureConfig | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const s = raw as Partial<SignatureConfig>;
  return {
    enabled: Boolean(s.enabled),
    finish:
      typeof s.finish === 'string' && VALID_FINISHES.has(s.finish as SignatureFinish)
        ? (s.finish as SignatureFinish)
        : 'gold',
    imageUrl: typeof s.imageUrl === 'string' && s.imageUrl ? s.imageUrl : undefined,
    text: typeof s.text === 'string' ? s.text : '',
    x: finiteOr(s.x, 72),
    y: finiteOr(s.y, 74),
    scale: Math.max(0.2, Math.min(4, finiteOr(s.scale, 1))),
    rotation: finiteOr(s.rotation, -8),
    opacity: Math.max(0, Math.min(1, finiteOr(s.opacity, 0.95))),
  };
}

function sanitizeCard(raw: unknown, index: number): WSCardData {
  const base = createDefaultCardData({ id: generateId(`card-${index + 1}`) });
  if (!raw || typeof raw !== 'object') return base;
  const r = raw as Partial<WSCardData> & { foilIntensity?: number };
  const { foilIntensity: _unusedFoilIntensity, ...rest } = r;

  const levelRaw = Math.max(0, Math.min(3, Math.round(finiteOr(r.level, base.level))));
  const soulRaw = Math.max(0, Math.min(3, Math.round(finiteOr(r.soul, base.soul))));

  return {
    ...base,
    ...rest,
    id: typeof r.id === 'string' && r.id.trim() ? r.id.trim() : base.id,
    name: typeof r.name === 'string' ? r.name : '',
    cardType: sanitizeCardType(r.cardType),
    color: sanitizeColor(r.color),
    side: sanitizeSide(r.side),
    language: sanitizeCardLanguage(r.language),
    cardNumber: typeof r.cardNumber === 'string' ? r.cardNumber : base.cardNumber,
    rarity: typeof r.rarity === 'string' ? r.rarity : base.rarity,
    level: levelRaw as 0 | 1 | 2 | 3,
    cost: Math.max(0, Math.min(20, Math.round(finiteOr(r.cost, 0)))),
    power: Math.max(0, Math.round(finiteOr(r.power, base.power))),
    soul: soulRaw as 0 | 1 | 2 | 3,
    trigger: sanitizeTrigger(r.trigger),
    secondaryTrigger:
      r.secondaryTrigger !== undefined ? sanitizeTrigger(r.secondaryTrigger) : undefined,
    traits: Array.isArray(r.traits)
      ? r.traits.filter((t): t is string => typeof t === 'string').slice(0, 3)
      : [],
    traitBoxLayout: r.traitBoxLayout === 'long-second' ? 'long-second' : undefined,
    effectText: typeof r.effectText === 'string' ? r.effectText : '',
    effectBoxPosition: r.effectBoxPosition === 'top' ? 'top' : undefined,
    flavorText: typeof r.flavorText === 'string' ? r.flavorText : undefined,
    showFlavorText: Boolean(r.showFlavorText),
    flavorStyle: r.flavorStyle === 'black' ? 'black' : 'white',
    foilMode: sanitizeFoilMode(r.foilMode),
    signature: sanitizeSignature(r.signature),
    artwork: sanitizeArtwork(r.artwork),
    logoUrl: typeof r.logoUrl === 'string' && r.logoUrl ? r.logoUrl : undefined,
    logoOffsetX:
      r.logoOffsetX !== undefined
        ? Math.max(-240, Math.min(240, finiteOr(r.logoOffsetX, 0)))
        : undefined,
    logoOffsetY:
      r.logoOffsetY !== undefined
        ? Math.max(-240, Math.min(240, finiteOr(r.logoOffsetY, 0)))
        : undefined,
    logoScale:
      r.logoScale !== undefined
        ? Math.max(0.25, Math.min(3, finiteOr(r.logoScale, 1)))
        : undefined,
    cardNumberOffsetX:
      r.cardNumberOffsetX !== undefined
        ? Math.max(-240, Math.min(240, finiteOr(r.cardNumberOffsetX, 0)))
        : undefined,
    cardNumberOffsetY:
      r.cardNumberOffsetY !== undefined
        ? Math.max(-240, Math.min(240, finiteOr(r.cardNumberOffsetY, 0)))
        : undefined,
    cardNumberScale:
      r.cardNumberScale !== undefined
        ? Math.max(0.5, Math.min(2.5, finiteOr(r.cardNumberScale, 1)))
        : undefined,
    cxLogoPosition:
      r.cxLogoPosition === 'left' || r.cxLogoPosition === 'top-right'
        ? r.cxLogoPosition
        : 'right',
    copyright: typeof r.copyright === 'string' ? r.copyright : undefined,
    spCopyrightWidth:
      r.spCopyrightWidth !== undefined
        ? Math.max(120, Math.min(620, Math.round(finiteOr(r.spCopyrightWidth, 508))))
        : undefined,
    illustrator: typeof r.illustrator === 'string' ? r.illustrator : undefined,
    deckCount: Math.max(1, Math.min(4, Math.round(finiteOr(r.deckCount, 1)))),
    ignoreCopyLimit: r.ignoreCopyLimit ? true : undefined,
  };
}

function sanitizeDeck(
  raw: unknown,
  index: number,
  validCardIds: Set<string>,
): WSDeck | null {
  if (!raw || typeof raw !== 'object') return null;
  const d = raw as Partial<WSDeck>;
  const now = new Date().toISOString();
  const name =
    typeof d.name === 'string' && d.name.trim()
      ? d.name.trim()
      : translate(getStoredUiLanguage(), 'common.defaultDeckName', { index: index + 1 });

  const merged = new Map<string, number>();
  if (Array.isArray(d.entries)) {
    for (const item of d.entries) {
      if (!item || typeof item !== 'object') continue;
      const e = item as Partial<WSDeckEntry>;
      if (typeof e.cardId !== 'string' || !validCardIds.has(e.cardId)) continue;
      const n = Math.round(finiteOr(e.count, 0));
      if (n <= 0) continue;
      const prev = merged.get(e.cardId) ?? 0;
      merged.set(e.cardId, Math.min(50, prev + n));
    }
  }

  const entries: WSDeckEntry[] = [];
  for (const [cardId, count] of merged.entries()) {
    entries.push({ cardId, count: Math.max(1, Math.min(50, count)) });
  }

  return {
    id: typeof d.id === 'string' && d.id.trim() ? d.id.trim() : generateId('deck'),
    name,
    entries,
    createdAt: typeof d.createdAt === 'string' && d.createdAt ? d.createdAt : now,
    updatedAt: typeof d.updatedAt === 'string' && d.updatedAt ? d.updatedAt : now,
  };
}

function sanitizePreset(raw: unknown, index: number): WSSetPreset | null {
  if (!raw || typeof raw !== 'object') return null;
  const p = raw as Partial<WSSetPreset>;
  const name =
    typeof p.name === 'string' && p.name.trim()
      ? p.name.trim()
      : translate(getStoredUiLanguage(), 'common.defaultSeriesName', { index: index + 1 });
  const setCode = typeof p.setCode === 'string' && p.setCode.trim() ? p.setCode.trim() : `WS/S0${index + 1}`;
  return {
    id: typeof p.id === 'string' && p.id.trim() ? p.id.trim() : generateId('preset'),
    name,
    setCode,
    side: sanitizeSide(p.side),
    language: sanitizeCardLanguage(p.language),
    copyright: typeof p.copyright === 'string' ? p.copyright : '',
    spCopyrightWidth:
      p.spCopyrightWidth !== undefined
        ? Math.max(120, Math.min(620, Math.round(finiteOr(p.spCopyrightWidth, 508))))
        : undefined,
    logoUrl: typeof p.logoUrl === 'string' && p.logoUrl ? p.logoUrl : undefined,
    logoOffsetX: p.logoOffsetX !== undefined ? finiteOr(p.logoOffsetX, 0) : undefined,
    logoOffsetY: p.logoOffsetY !== undefined ? finiteOr(p.logoOffsetY, 0) : undefined,
    logoScale:
      p.logoScale !== undefined
        ? Math.max(0.5, Math.min(2.5, finiteOr(p.logoScale, 1)))
        : undefined,
    cxLogoPosition:
      p.cxLogoPosition === 'left' ||
      p.cxLogoPosition === 'right' ||
      p.cxLogoPosition === 'top-right'
        ? (p.cxLogoPosition as CxLogoPosition)
        : undefined,
    defaultRarity: typeof p.defaultRarity === 'string' ? p.defaultRarity : undefined,
    defaultColor: p.defaultColor ? sanitizeColor(p.defaultColor) : undefined,
    defaultTraits: Array.isArray(p.defaultTraits)
      ? Array.from(
          new Set(
            p.defaultTraits
              .filter((t): t is string => typeof t === 'string')
              .map((t) => t.trim())
              .filter(Boolean),
          ),
        ).slice(0, 30)
      : undefined,
    description: typeof p.description === 'string' ? p.description : undefined,
  };
}

export function sanitizeStudioState(state: Partial<StudioState>): StudioState {
  const fallback = createInitialStudioState();
  const rawCards = Array.isArray(state.cards) && state.cards.length > 0 ? state.cards : fallback.cards;
  const seenCardIds = new Set<string>();
  const cards = rawCards.map((rawCard, idx) => {
    const clean = sanitizeCard(rawCard, idx);
    if (seenCardIds.has(clean.id)) {
      clean.id = generateId(`card-${idx + 1}`);
    }
    seenCardIds.add(clean.id);
    return clean;
  });

  const rawPresets = Array.isArray(state.presets) ? state.presets : [];
  const seenPresetIds = new Set<string>();
  const presets = rawPresets
    .map((p, idx) => sanitizePreset(p, idx))
    .filter((p): p is WSSetPreset => p !== null)
    .map((preset, idx) => {
      if (seenPresetIds.has(preset.id)) {
        preset = { ...preset, id: generateId(`preset-${idx + 1}`) };
      }
      seenPresetIds.add(preset.id);
      return preset;
    });

  const rawDecks = Array.isArray(state.decks) ? state.decks : [];
  const seenDeckIds = new Set<string>();
  const decks = rawDecks
    .map((d, idx) => sanitizeDeck(d, idx, seenCardIds))
    .filter((d): d is WSDeck => d !== null)
    .map((deck, idx) => {
      if (seenDeckIds.has(deck.id)) {
        deck = { ...deck, id: generateId(`deck-${idx + 1}`) };
      }
      seenDeckIds.add(deck.id);
      return deck;
    });

  const activeCardId =
    typeof state.activeCardId === 'string' && cards.some((c) => c.id === state.activeCardId)
      ? state.activeCardId
      : cards[0].id;
  const activePresetId =
    typeof state.activePresetId === 'string' && presets.some((p) => p.id === state.activePresetId)
      ? state.activePresetId
      : (presets[0]?.id ?? '');
  const activeDeckId =
    typeof state.activeDeckId === 'string' && decks.some((d) => d.id === state.activeDeckId)
      ? state.activeDeckId
      : (decks[0]?.id ?? '');

  const uiLang: UILanguage = isValidUiLanguage(state.uiLanguage)
    ? state.uiLanguage
    : getStoredUiLanguage();

  return {
    theme: state.theme === 'dark' ? 'dark' : 'light',
    ...(uiLang !== 'zh' ? { uiLanguage: uiLang } : {}),
    cards,
    presets,
    decks,
    activeCardId,
    activePresetId,
    activeDeckId,
    defaultExportDir:
      typeof state.defaultExportDir === 'string' && state.defaultExportDir.trim()
        ? state.defaultExportDir.trim()
        : undefined,
  };
}

function saveToLocal(state: StudioState): { ok: boolean; quotaExceeded: boolean } {
  try {
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(state));
    return { ok: true, quotaExceeded: false };
  } catch (err) {
    const isQuota =
      err instanceof DOMException &&
      (err.name === 'QuotaExceededError' ||
        err.name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
        err.code === 22);
    return { ok: false, quotaExceeded: isQuota };
  }
}

export async function loadStudioState(): Promise<{
  state: StudioState;
  source: 'server' | 'local';
}> {
  try {
    const res = await fetch('/api/state', { method: 'GET' });
    if (res.ok) {
      markBackendUp();
      const data = (await res.json()) as Partial<StudioState> | null;
      if (data && Array.isArray(data.cards) && data.cards.length > 0) {
        const merged = sanitizeStudioState(data);
        saveToLocal(merged);
        return { state: merged, source: 'server' };
      }
    } else if (res.status >= 500) {
      markBackendDown();
    }
  } catch {
    markBackendDown();
  }

  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<StudioState>;
      if (parsed && Array.isArray(parsed.cards) && parsed.cards.length > 0) {
        return {
          state: sanitizeStudioState(parsed),
          source: 'local',
        };
      }
    }
  } catch {
    // Ignore malformed localStorage
  }

  return { state: createInitialStudioState(), source: 'local' };
}

export async function saveStudioState(state: StudioState): Promise<SaveStudioResult> {
  const gen = ++latestSaveGen;
  const localRes = saveToLocal(state);

  if (isBackendCoolingDown()) {
    return {
      source: 'local',
      localOk: localRes.ok,
      localQuotaExceeded: localRes.quotaExceeded,
      stale: gen !== latestSaveGen,
    };
  }

  let result: SaveStudioResult = {
    source: 'local',
    localOk: localRes.ok,
    localQuotaExceeded: localRes.quotaExceeded,
  };

  const task = saveChain.then(async () => {
    // Coalesce superseded writes already overtaken by a newer generation
    if (gen !== latestSaveGen) {
      result = {
        source: 'local',
        localOk: localRes.ok,
        localQuotaExceeded: localRes.quotaExceeded,
        stale: true,
      };
      return;
    }

    try {
      const res = await fetch('/api/state', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(state),
      });
      if (res.ok) {
        markBackendUp();
        const now = Date.now();
        if (now - lastCleanupAt > CLEANUP_INTERVAL_MS) {
          lastCleanupAt = now;
          void fetch('/api/cleanup-uploads', { method: 'POST' }).catch(() => {});
        }
        result = {
          source: 'server',
          localOk: localRes.ok,
          localQuotaExceeded: localRes.quotaExceeded,
          stale: gen !== latestSaveGen,
        };
        return;
      }
      if (res.status >= 500) {
        markBackendDown();
      }
    } catch {
      markBackendDown();
    }
    result = {
      source: 'local',
      localOk: localRes.ok,
      localQuotaExceeded: localRes.quotaExceeded,
      stale: gen !== latestSaveGen,
    };
  });

  saveChain = task.catch(() => {});
  await task;
  return result;
}

/**
 * Best-effort synchronous flush for pagehide / visibilitychange so closing the
 * tab right after editing never drops the last debounced 350ms change.
 */
export function flushStudioStateOnUnload(state: StudioState): void {
  saveToLocal(state);
  if (isBackendCoolingDown()) return;
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
      const blob = new Blob([JSON.stringify(state)], { type: 'application/json' });
      navigator.sendBeacon('/api/state', blob);
    }
  } catch {
    // Best-effort flush only
  }
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () =>
      reject(
        reader.error ??
          new Error(translate(getStoredUiLanguage(), 'storage.readImageFileFailed')),
      );
    reader.readAsDataURL(file);
  });
}

/**
 * Upload an image file to the Express persistence server, falling back to an
 * in-browser Data URL only when the local backend is unreachable. Explicit 4xx
 * validation errors (unsupported format / file too large) are surfaced directly.
 */
export async function uploadStudioImage(file: File): Promise<string> {
  if (!isBackendCoolingDown()) {
    try {
      const formData = new FormData();
      formData.append('file', file);
      const res = await fetch('/api/upload', {
        method: 'POST',
        body: formData,
      });
      if (res.ok) {
        markBackendUp();
        const json = (await res.json()) as { url?: string };
        if (json.url) {
          return json.url;
        }
      } else if (res.status >= 400 && res.status < 500) {
        markBackendUp();
        let message = translate(getStoredUiLanguage(), 'storage.uploadFailed', {
          status: res.status,
        });
        try {
          const errJson = (await res.json()) as { error?: string };
          if (errJson?.error) message = errJson.error;
        } catch {
          // Ignore non-JSON body
        }
        throw new Error(message);
      } else if (res.status >= 500) {
        markBackendDown();
      }
    } catch (err) {
      if (err instanceof Error && !err.message.includes('Failed to fetch') && err.name !== 'TypeError') {
        throw err;
      }
      markBackendDown();
    }
  }
  return readFileAsDataUrl(file);
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () =>
      reject(
        reader.error ??
          new Error(translate(getStoredUiLanguage(), 'storage.readImageDataFailed')),
      );
    reader.readAsDataURL(blob);
  });
}

function dataUrlToFile(dataUrl: string, baseName: string): File | null {
  const match = /^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/.exec(dataUrl);
  if (!match) return null;
  const mime = match[1].toLowerCase();
  const extMap: Record<string, string> = {
    'image/png': 'png',
    'image/jpeg': 'jpg',
    'image/webp': 'webp',
    'image/gif': 'gif',
    'image/svg+xml': 'svg',
    'image/avif': 'avif',
  };
  const ext = extMap[mime] ?? 'png';
  try {
    const binary = atob(match[2]);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new File([bytes], `${baseName}.${ext}`, { type: mime });
  } catch {
    return null;
  }
}

function remapStudioImageUrls(
  state: StudioState,
  mapUrl: (url: string | undefined) => string | undefined,
): StudioState {
  return {
    ...state,
    cards: state.cards.map((card) => ({
      ...card,
      artwork: {
        ...card.artwork,
        fileUrl: mapUrl(card.artwork.fileUrl) ?? card.artwork.fileUrl,
      },
      logoUrl: mapUrl(card.logoUrl),
      signature: card.signature
        ? {
            ...card.signature,
            imageUrl: mapUrl(card.signature.imageUrl),
          }
        : undefined,
    })),
    presets: state.presets.map((preset) => ({
      ...preset,
      logoUrl: mapUrl(preset.logoUrl),
    })),
  };
}

/**
 * Prepare a portable, self-contained StudioState JSON backup:
 * - Strips machine-local `defaultExportDir`
 * - Inlines all `/projects/uploads/...` images as Data URLs so backups survive cross-machine
 *   imports and upload garbage collection.
 */
export async function inlineStudioImagesForExport(state: StudioState): Promise<StudioState> {
  const uniqueUrls = new Set<string>();
  const collect = (url?: string) => {
    if (url && url.startsWith('/projects/uploads/')) {
      uniqueUrls.add(url);
    }
  };
  for (const card of state.cards) {
    collect(card.artwork.fileUrl);
    collect(card.logoUrl);
    collect(card.signature?.imageUrl);
  }
  for (const preset of state.presets) {
    collect(preset.logoUrl);
  }

  const resolvedMap = new Map<string, string>();
  const urls = Array.from(uniqueUrls);
  const CONCURRENCY = 6;
  for (let i = 0; i < urls.length; i += CONCURRENCY) {
    const chunk = urls.slice(i, i + CONCURRENCY);
    await Promise.all(
      chunk.map(async (url) => {
        try {
          const res = await fetch(url);
          if (!res.ok) return;
          const blob = await res.blob();
          const dataUrl = await blobToDataUrl(blob);
          resolvedMap.set(url, dataUrl);
        } catch {
          // Preserve original URL if fetch fails
        }
      }),
    );
  }

  const { defaultExportDir: _strippedExportDir, ...portableState } = state;
  return remapStudioImageUrls(portableState, (url) =>
    url && resolvedMap.has(url) ? resolvedMap.get(url) : url,
  );
}

/**
 * When importing a self-contained JSON backup on a Desktop/local-server session,
 * persist embedded `data:image/...` URLs back into `projects/uploads/` so state
 * remains lightweight and localStorage never overflows.
 */
export async function rehydrateImportedStudioImages(state: StudioState): Promise<StudioState> {
  if (isBackendCoolingDown()) return state;

  const uniqueDataUrls = new Set<string>();
  const collect = (url?: string) => {
    if (url && url.startsWith('data:image/')) {
      uniqueDataUrls.add(url);
    }
  };
  for (const card of state.cards) {
    collect(card.artwork.fileUrl);
    collect(card.logoUrl);
    collect(card.signature?.imageUrl);
  }
  for (const preset of state.presets) {
    collect(preset.logoUrl);
  }

  if (uniqueDataUrls.size === 0) return state;

  const uploadedMap = new Map<string, string>();
  let idx = 0;
  for (const dataUrl of uniqueDataUrls) {
    if (isBackendCoolingDown()) break;
    idx += 1;
    const file = dataUrlToFile(dataUrl, `imported-${idx}`);
    if (!file) continue;
    try {
      const uploadedUrl = await uploadStudioImage(file);
      if (uploadedUrl && !uploadedUrl.startsWith('data:')) {
        uploadedMap.set(dataUrl, uploadedUrl);
      }
    } catch {
      // Keep original Data URL on upload failure
    }
  }

  if (uploadedMap.size === 0) return state;
  return remapStudioImageUrls(state, (url) =>
    url && uploadedMap.has(url) ? uploadedMap.get(url) : url,
  );
}
