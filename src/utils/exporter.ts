import { toCanvas } from 'html-to-image';
import JSZip from 'jszip';
import { createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import {
  LANDSCAPE_HEIGHT,
  LANDSCAPE_WIDTH,
  PORTRAIT_HEIGHT,
  PORTRAIT_WIDTH,
  WSCardCanvas,
} from '../components/canvas/WSCardCanvas';
import { translate, type TranslationKey } from '../i18n/core';
import type { CardColor, TriggerType, UILanguage, WSCardData, WSDeck } from '../types/card';
import { drawArtworkToCanvas } from './artworkGeometry';
import {
  sortDeckEntries,
  validateDeck,
  WS_DECK_REQUIRED_CLIMAX,
  WS_DECK_TARGET_TOTAL,
} from './deckRules';
import { saveBlobFile, type SaveFileOutcome } from './desktop';

export type ExportScale = 1 | 2 | 3;

/** Strict 5 MB ceiling (4.95 MB < both 5,000,000 B decimal and 5 MiB binary limits). */
export const MAX_EXPORT_PNG_BYTES = 4_950_000;
/** Strict 15 MB ceiling for stacked Deck Overview Sheet PNG (14.8 MB < 15,000,000 B). */
export const MAX_DECK_SHEET_PNG_BYTES = 14_800_000;
const MIN_FALLBACK_EXPORT_SCALE = 0.75;
const MAX_SIZE_FIT_ATTEMPTS = 6;

interface FontSpec {
  key: string;
  family: string;
  url: string;
  format: 'opentype' | 'truetype';
  weight: string;
  style?: 'normal' | 'italic';
  subsettable: boolean;
}

const CARD_FONT_SPECS: Record<string, FontSpec> = {
  tensenMo: {
    key: 'tensenMo',
    family: 'WS-TensenMO',
    url: '/assets/fonts/TensenMORoundedSCGb6-R.otf',
    format: 'opentype',
    weight: '100 600',
    subsettable: true,
  },
  tensenMoBold: {
    key: 'tensenMoBold',
    family: 'WS-TensenMO',
    url: '/assets/fonts/TensenMORoundedSCGb6-M.otf',
    format: 'opentype',
    weight: '700 900',
    subsettable: true,
  },
  serifSc: {
    key: 'serifSc',
    family: 'WS-SerifSC',
    url: '/assets/fonts/NotoSerifCJKsc-Bold.otf',
    format: 'opentype',
    weight: '400 900',
    subsettable: true,
  },
  notoCircled: {
    key: 'notoCircled',
    family: 'WS-NotoCircled',
    url: '/assets/fonts/NotoSansSC-Circled.ttf',
    format: 'truetype',
    weight: '100 900',
    subsettable: false,
  },
  warnockPro: {
    key: 'warnockPro',
    family: 'WS-WarnockPro',
    url: '/assets/mse/fonts/warnockpro-semibold.otf',
    format: 'opentype',
    weight: '600 800',
    subsettable: false,
  },
  openSans600: {
    key: 'openSans600',
    family: 'WS-OpenSans',
    url: '/assets/mse/fonts/opensans-semibold.ttf',
    format: 'truetype',
    weight: '600',
    subsettable: false,
  },
  openSans700: {
    key: 'openSans700',
    family: 'WS-OpenSans',
    url: '/assets/mse/fonts/opensans-bold.ttf',
    format: 'truetype',
    weight: '700',
    subsettable: false,
  },
  openSans800: {
    key: 'openSans800',
    family: 'WS-OpenSans',
    url: '/assets/mse/fonts/opensans-extrabold.ttf',
    format: 'truetype',
    weight: '800 900',
    subsettable: false,
  },
  folkJp: {
    key: 'folkJp',
    family: 'WS-FolkJP',
    url: '/assets/fonts/AP-OTF-FolkProN-Medium.otf',
    format: 'opentype',
    weight: '400 900',
    subsettable: true,
  },
  shinMGoJpLight: {
    key: 'shinMGoJpLight',
    family: 'WS-ShinMGoJP',
    url: '/assets/fonts/A-OTF-ShinMGoPr6N-Light.otf',
    format: 'opentype',
    weight: '100 499',
    subsettable: true,
  },
  shinMGoJpRegular: {
    key: 'shinMGoJpRegular',
    family: 'WS-ShinMGoJP',
    url: '/assets/fonts/A-OTF-ShinMGoPr6N-Regular.otf',
    format: 'opentype',
    weight: '500 699',
    subsettable: true,
  },
  shinMGoJpMedium: {
    key: 'shinMGoJpMedium',
    family: 'WS-ShinMGoJP',
    url: '/assets/fonts/A-OTF-ShinMGoPr6N-Medium.otf',
    format: 'opentype',
    weight: '700 900',
    subsettable: true,
  },
  agfaRotisEn: {
    key: 'agfaRotisEn',
    family: 'WS-AgfaRotis',
    url: '/assets/mse/fonts/agfa%20rotis%20semi%20serif.ttf',
    format: 'truetype',
    weight: '400 900',
    subsettable: false,
  },
  vagabondEnReg: {
    key: 'vagabondEnReg',
    family: 'WS-Vagabond',
    url: '/assets/mse/fonts/vagabond-regular.ttf',
    format: 'truetype',
    weight: '100 600',
    subsettable: false,
  },
  vagabondEnBold: {
    key: 'vagabondEnBold',
    family: 'WS-Vagabond',
    url: '/assets/mse/fonts/vagabond-bold.ttf',
    format: 'truetype',
    weight: '700 900',
    subsettable: false,
  },
  vagabondEnItalic: {
    key: 'vagabondEnItalic',
    family: 'WS-VagabondItalic',
    url: '/assets/mse/fonts/vagabondcondenseditalic.ttf',
    format: 'truetype',
    weight: '100 900',
    style: 'italic',
    subsettable: false,
  },
  souvenirEn: {
    key: 'souvenirEn',
    family: 'WS-SouvenirEN',
    url: '/assets/mse/fonts/souvenir%20lt.ttf',
    format: 'truetype',
    weight: '100 900',
    subsettable: false,
  },
};

const TENSEN_FALLBACK_CHARS =
  '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz/-+-×*/%.,:;!?()[]《》「」【】[] ·，。！？：；（）「」《》【】永自起横倒竖置高潮联动回放游戏回合闹铃警铃经验集中共鸣记忆继承应援再演羁绊大活跃加速切换助太刀变化连携链接移换援护⓪①②③④⑤⑥⑦⑧⑨⑩⑪⑫⑬⑭⑮⑯⑰⑱⑲⑳© ';

const JP_FALLBACK_CHARS =
  '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz/-＋＋×*/%.,:;!?()[]《》「」『』【】・、。！？：；（）アラーム助太刀レベル経験集中共鳴記憶継承応援アンコール絆大活躍シフトチェンジ援護レゾナンスリンク⓪①②③④⑤⑥⑦⑧⑨⑩⑪⑫⑬⑭⑮⑯⑰⑱⑲⑳© ';

const MAX_SUBSET_CSS_CACHE = 36;
const MAX_ASSET_DATA_URL_CACHE = 48;

const fontBytesCache = new Map<string, Promise<Uint8Array>>();
const fullFontCssCache = new Map<string, Promise<string>>();
const subsetCssCache = new Map<string, string>();
const assetDataUrlCache = new Map<string, Promise<string>>();

export class ExportAbortedError extends Error {
  constructor() {
    super('Export aborted');
    this.name = 'ExportAbortedError';
  }
}

export function isExportAbortedError(err: unknown): boolean {
  return (
    err instanceof ExportAbortedError ||
    (err instanceof DOMException && err.name === 'AbortError')
  );
}

interface HbSubsetExports {
  memory: WebAssembly.Memory;
  malloc: (size: number) => number;
  free: (ptr: number) => void;
  hb_blob_create: (
    data: number,
    length: number,
    mode: number,
    userData: number,
    destroy: number,
  ) => number;
  hb_blob_destroy: (blob: number) => void;
  hb_blob_get_length: (blob: number) => number;
  hb_blob_get_data: (blob: number, lengthPtr: number) => number;
  hb_face_create: (blob: number, index: number) => number;
  hb_face_destroy: (face: number) => void;
  hb_face_reference_blob: (face: number) => number;
  hb_set_add: (setPtr: number, codePoint: number) => void;
  hb_subset_input_create_or_fail: () => number;
  hb_subset_input_destroy: (input: number) => void;
  hb_subset_input_unicode_set: (input: number) => number;
  hb_subset_or_fail: (face: number, input: number) => number;
}

let hbSubsetPromise: Promise<HbSubsetExports | null> | null = null;

function sanitizeFilename(name: string): string {
  return (
    name
      .trim()
      .replace(/[\\/:*?"<>|]+/g, '_')
      .replace(/\s+/g, '_')
      .slice(0, 64) || 'ws-card'
  );
}

function uint8ToBase64(bytes: Uint8Array): string {
  const chunkSize = 0x8000;
  const parts: string[] = [];
  for (let i = 0; i < bytes.length; i += chunkSize) {
    parts.push(
      String.fromCharCode(...bytes.subarray(i, Math.min(bytes.length, i + chunkSize))),
    );
  }
  return btoa(parts.join(''));
}

function getFontMime(format: FontSpec['format']): string {
  return format === 'opentype' ? 'font/otf' : 'font/ttf';
}

function formatFontFaceRule(spec: FontSpec, bytes: Uint8Array): string {
  const b64 = uint8ToBase64(bytes);
  const style = spec.style ?? 'normal';
  return `@font-face{font-family:'${spec.family}';src:url('data:${getFontMime(spec.format)};base64,${b64}') format('${spec.format}');font-weight:${spec.weight};font-style:${style};font-display:swap;}`;
}

function fetchFontBytes(spec: FontSpec): Promise<Uint8Array> {
  const existing = fontBytesCache.get(spec.key);
  if (existing) return existing;

  const promise = fetch(spec.url)
    .then(async (res) => {
      if (!res.ok) {
        throw new Error(`HTTP ${res.status} fetching font ${spec.url}`);
      }
      return new Uint8Array(await res.arrayBuffer());
    })
    .catch((err) => {
      fontBytesCache.delete(spec.key);
      throw err;
    });

  fontBytesCache.set(spec.key, promise);
  return promise;
}

function getFullFontCssRule(spec: FontSpec): Promise<string> {
  const cached = fullFontCssCache.get(spec.key);
  if (cached) return cached;

  const promise = fetchFontBytes(spec)
    .then((bytes) => formatFontFaceRule(spec, bytes))
    .catch((err) => {
      fullFontCssCache.delete(spec.key);
      throw err;
    });

  fullFontCssCache.set(spec.key, promise);
  return promise;
}

function getHbSubsetInstance(): Promise<HbSubsetExports | null> {
  if (hbSubsetPromise) return hbSubsetPromise;

  hbSubsetPromise = (async () => {
    try {
      const res = await fetch('/assets/wasm/harfbuzz-subset.wasm');
      if (!res.ok) return null;
      const wasmBytes = await res.arrayBuffer();
      const { instance } = await WebAssembly.instantiate(wasmBytes);
      return instance.exports as unknown as HbSubsetExports;
    } catch {
      return null;
    }
  })();

  return hbSubsetPromise;
}

function deduplicateSortedChars(text: string): string {
  const chars = new Set<string>();
  for (const ch of text) {
    chars.add(ch);
  }
  if (chars.size === 0) {
    chars.add(' ');
  }
  return Array.from(chars).sort().join('');
}

function subsetFontWithHb(
  hb: HbSubsetExports,
  fontBytes: Uint8Array,
  uniqueChars: string,
): Uint8Array | null {
  const ptr = hb.malloc(fontBytes.byteLength);
  if (!ptr) return null;

  let blob = 0;
  let face = 0;
  let input = 0;
  let subFace = 0;
  let subBlob = 0;

  try {
    new Uint8Array(hb.memory.buffer, ptr, fontBytes.byteLength).set(fontBytes);
    blob = hb.hb_blob_create(ptr, fontBytes.byteLength, 2, 0, 0);
    face = hb.hb_face_create(blob, 0);
    input = hb.hb_subset_input_create_or_fail();
    if (!input) return null;

    const uniSet = hb.hb_subset_input_unicode_set(input);
    for (const ch of uniqueChars) {
      const cp = ch.codePointAt(0);
      if (cp !== undefined) {
        hb.hb_set_add(uniSet, cp);
      }
    }

    subFace = hb.hb_subset_or_fail(face, input);
    if (!subFace) return null;

    subBlob = hb.hb_face_reference_blob(subFace);
    const len = hb.hb_blob_get_length(subBlob);
    const dataPtr = hb.hb_blob_get_data(subBlob, 0);
    if (len <= 200 || !dataPtr) return null;

    return new Uint8Array(hb.memory.buffer, dataPtr, len).slice();
  } catch {
    return null;
  } finally {
    if (subBlob) hb.hb_blob_destroy(subBlob);
    if (subFace) hb.hb_face_destroy(subFace);
    if (input) hb.hb_subset_input_destroy(input);
    if (face) hb.hb_face_destroy(face);
    if (blob) hb.hb_blob_destroy(blob);
    hb.free(ptr);
  }
}

async function getSubsettedFontCss(
  spec: FontSpec,
  rawText: string,
): Promise<string> {
  const uniqueChars = deduplicateSortedChars(rawText);
  const cacheKey = `${spec.key}:${uniqueChars}`;
  const cached = subsetCssCache.get(cacheKey);
  if (cached) {
    // Refresh LRU order
    subsetCssCache.delete(cacheKey);
    subsetCssCache.set(cacheKey, cached);
    return cached;
  }

  try {
    const [hb, bytes] = await Promise.all([
      getHbSubsetInstance(),
      fetchFontBytes(spec),
    ]);
    if (hb) {
      const subBytes = subsetFontWithHb(hb, bytes, uniqueChars);
      if (subBytes && subBytes.byteLength > 200) {
        const rule = formatFontFaceRule(spec, subBytes);
        if (subsetCssCache.size >= MAX_SUBSET_CSS_CACHE) {
          const oldest = subsetCssCache.keys().next().value;
          if (oldest !== undefined) subsetCssCache.delete(oldest);
        }
        subsetCssCache.set(cacheKey, rule);
        return rule;
      }
    }
  } catch {
    // Fall back safely to cached full font CSS
  }

  return getFullFontCssRule(spec);
}

async function buildFontEmbedCssForCard(card: WSCardData): Promise<string> {
  const tasks: Promise<string>[] = [];

  // Always embed compact OpenSans weights for serial, copyright, and cost circles
  tasks.push(getFullFontCssRule(CARD_FONT_SPECS.openSans600));
  tasks.push(getFullFontCssRule(CARD_FONT_SPECS.openSans700));
  tasks.push(getFullFontCssRule(CARD_FONT_SPECS.openSans800));

  const needsWarnockPro =
    card.cardType === 'CH' ||
    Boolean(card.signature?.enabled && !card.signature.imageUrl && card.signature.text?.trim());
  if (needsWarnockPro) {
    tasks.push(getFullFontCssRule(CARD_FONT_SPECS.warnockPro));
  }

  if (card.effectText.trim().length > 0) {
    tasks.push(getFullFontCssRule(CARD_FONT_SPECS.notoCircled));
  }

  const cardLang = card.language ?? 'zh';
  const serialAndCopyright = `${card.cardNumber ?? ''}${card.rarity ?? ''}${card.copyright ?? ''}${card.illustrator ? `illust.${card.illustrator}` : ''}`;

  if (cardLang === 'ja') {
    const jpEffectAndFlavor = `${card.effectText}${card.showFlavorText ? (card.flavorText ?? '') : ''}${JP_FALLBACK_CHARS}`;
    if (
      card.effectText.trim().length > 0 ||
      Boolean(card.showFlavorText && card.flavorText?.trim())
    ) {
      tasks.push(getSubsettedFontCss(CARD_FONT_SPECS.shinMGoJpLight, jpEffectAndFlavor));
    }
    if (card.effectText.trim().length > 0 || serialAndCopyright.trim().length > 0) {
      tasks.push(
        getSubsettedFontCss(
          CARD_FONT_SPECS.shinMGoJpMedium,
          `${jpEffectAndFlavor}${serialAndCopyright}`,
        ),
      );
    }
    const jpTraitAndSerial = `${card.traits.join('')}${serialAndCopyright}${JP_FALLBACK_CHARS}`;
    if (
      card.traits.some((t) => t.trim().length > 0) ||
      serialAndCopyright.trim().length > 0
    ) {
      tasks.push(getSubsettedFontCss(CARD_FONT_SPECS.shinMGoJpRegular, jpTraitAndSerial));
    }
    if (card.name.trim().length > 0) {
      tasks.push(getSubsettedFontCss(CARD_FONT_SPECS.folkJp, `${card.name} `));
    }
  } else if (cardLang === 'en') {
    if (card.name.trim().length > 0) {
      tasks.push(getFullFontCssRule(CARD_FONT_SPECS.agfaRotisEn));
    }
    if (
      card.effectText.trim().length > 0 ||
      card.traits.some((t) => t.trim().length > 0)
    ) {
      tasks.push(getFullFontCssRule(CARD_FONT_SPECS.vagabondEnReg));
      tasks.push(getFullFontCssRule(CARD_FONT_SPECS.vagabondEnBold));
      tasks.push(getFullFontCssRule(CARD_FONT_SPECS.vagabondEnItalic));
    }
    if (card.showFlavorText && card.flavorText?.trim()) {
      tasks.push(getFullFontCssRule(CARD_FONT_SPECS.souvenirEn));
    }
  } else {
    const hasTensenText =
      card.effectText.trim().length > 0 ||
      card.traits.some((t) => t.trim().length > 0) ||
      serialAndCopyright.trim().length > 0;
    if (hasTensenText) {
      const tensenText = `${card.effectText}${card.traits.join('')}${serialAndCopyright}${TENSEN_FALLBACK_CHARS}`;
      tasks.push(getSubsettedFontCss(CARD_FONT_SPECS.tensenMo, tensenText));
      tasks.push(getSubsettedFontCss(CARD_FONT_SPECS.tensenMoBold, tensenText));
    }

    const hasSerifText =
      card.name.trim().length > 0 ||
      Boolean(card.showFlavorText && card.flavorText?.trim());
    if (hasSerifText) {
      const serifText = `${card.name}${card.showFlavorText ? (card.flavorText ?? '') : ''} `;
      tasks.push(getSubsettedFontCss(CARD_FONT_SPECS.serifSc, serifText));
    }
  }

  const rules = await Promise.all(tasks);
  return rules.join('\n');
}

function getStaticAssetDataUrl(srcUrl: string): Promise<string> {
  const normalized = srcUrl.startsWith(window.location.origin)
    ? srcUrl.slice(window.location.origin.length)
    : srcUrl;
  const cached = assetDataUrlCache.get(normalized);
  if (cached) {
    // Refresh LRU order
    assetDataUrlCache.delete(normalized);
    assetDataUrlCache.set(normalized, cached);
    return cached;
  }

  const promise = fetch(normalized)
    .then(async (res) => {
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const blob = await res.blob();
      return new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(reader.error ?? new Error('FileReader error'));
        reader.readAsDataURL(blob);
      });
    })
    .catch(() => {
      assetDataUrlCache.delete(normalized);
      return srcUrl;
    });

  if (assetDataUrlCache.size >= MAX_ASSET_DATA_URL_CACHE) {
    const oldest = assetDataUrlCache.keys().next().value;
    if (oldest !== undefined) assetDataUrlCache.delete(oldest);
  }
  assetDataUrlCache.set(normalized, promise);
  return promise;
}

/**
 * Lightly pre-warm only the compact WASM subsetter + small Latin fonts (~1.5 MB).
 * Heavy CJK OTF fonts (~50 MB) are deferred until the user interacts with export controls.
 */
export function warmExporterCaches(): void {
  void getHbSubsetInstance();
  void getFullFontCssRule(CARD_FONT_SPECS.openSans600).catch(() => {});
  void getFullFontCssRule(CARD_FONT_SPECS.openSans700).catch(() => {});
  void getFullFontCssRule(CARD_FONT_SPECS.openSans800).catch(() => {});
  void getFullFontCssRule(CARD_FONT_SPECS.warnockPro).catch(() => {});
}

/**
 * On-demand warm-up for CJK OTF font buffers triggered when hovering/focusing export actions.
 */
export function warmCjkFontsOnDemand(): void {
  warmExporterCaches();
  void fetchFontBytes(CARD_FONT_SPECS.tensenMo).catch(() => {});
  void fetchFontBytes(CARD_FONT_SPECS.tensenMoBold).catch(() => {});
  void fetchFontBytes(CARD_FONT_SPECS.serifSc).catch(() => {});
}

async function waitForOverlayImages(container: HTMLElement): Promise<void> {
  if ('fonts' in document) {
    await document.fonts.ready;
  }

  const images = Array.from(container.querySelectorAll('img')).filter(
    (img) => !img.closest('[data-layer="z1-artwork"]'),
  );

  // Pre-inline static /assets/ images from memory cache so html-to-image skips re-fetching them
  await Promise.all(
    images.map(async (img) => {
      const attrSrc = img.getAttribute('src') ?? '';
      if (attrSrc.startsWith('/assets/')) {
        const dataUrl = await getStaticAssetDataUrl(attrSrc);
        if (dataUrl.startsWith('data:')) {
          img.src = dataUrl;
        }
      }
      if (!img.complete) {
        await new Promise<void>((resolve) => {
          img.addEventListener('load', () => resolve(), { once: true });
          img.addEventListener('error', () => resolve(), { once: true });
        });
      }
      if (typeof img.decode === 'function') {
        try {
          await img.decode();
        } catch {
          // Ignore decode failures for already-decoded inline assets
        }
      }
    }),
  );

  await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Failed to load image: ${src.slice(0, 64)}`));
    img.src = src;
  });
}

function paintCardBackground(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
): void {
  ctx.fillStyle = '#111827';
  ctx.fillRect(0, 0, width, height);
  const grad = ctx.createRadialGradient(
    width * 0.5,
    height * 0.35,
    0,
    width * 0.5,
    height * 0.35,
    Math.max(width, height) * 0.7,
  );
  grad.addColorStop(0, '#27272a');
  grad.addColorStop(1, '#09090b');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);
}

async function compositeCardToPngBlob(
  card: WSCardData,
  width: number,
  height: number,
  scale: number,
  artworkImg: HTMLImageElement | null,
  overlayCanvas: HTMLCanvasElement,
): Promise<{ blob: Blob; pixelWidth: number; pixelHeight: number }> {
  const pixelWidth = Math.max(1, Math.round(width * scale));
  const pixelHeight = Math.max(1, Math.round(height * scale));
  const outCanvas = document.createElement('canvas');
  outCanvas.width = pixelWidth;
  outCanvas.height = pixelHeight;
  const ctx = outCanvas.getContext('2d');
  if (!ctx) {
    throw new Error('Could not initialize 2D context for card export');
  }

  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.scale(pixelWidth / width, pixelHeight / height);
  ctx.beginPath();
  ctx.roundRect(0, 0, width, height, 34);
  ctx.clip();

  paintCardBackground(ctx, width, height);
  if (artworkImg) {
    drawArtworkToCanvas(ctx, artworkImg, width, height, card.artwork);
  }
  ctx.drawImage(overlayCanvas, 0, 0, width, height);
  ctx.restore();

  const blob = await new Promise<Blob | null>((resolve) =>
    outCanvas.toBlob((b) => resolve(b), 'image/png'),
  );
  outCanvas.width = 0;
  outCanvas.height = 0;

  if (!blob) {
    throw new Error(`Failed to encode card "${card.name || card.id}" to PNG Blob`);
  }
  return { blob, pixelWidth, pixelHeight };
}

async function renderMountedCardToBlob(
  card: WSCardData,
  cardElement: HTMLElement,
  width: number,
  height: number,
  pixelRatio: ExportScale,
  maxBytes: number = MAX_EXPORT_PNG_BYTES,
): Promise<Blob> {
  const t0 = performance.now();

  const [fontEmbedCSS, artworkImg] = await Promise.all([
    buildFontEmbedCssForCard(card),
    card.artwork.fileUrl ? loadImage(card.artwork.fileUrl).catch(() => null) : Promise.resolve(null),
    waitForOverlayImages(cardElement),
  ]);

  const prevBg = cardElement.style.backgroundColor;
  cardElement.style.backgroundColor = 'transparent';

  let overlayCanvas: HTMLCanvasElement;
  try {
    overlayCanvas = await toCanvas(cardElement, {
      width,
      height,
      pixelRatio,
      cacheBust: false,
      skipAutoScale: true,
      fontEmbedCSS,
      filter: (node) =>
        !(node instanceof HTMLElement && node.dataset?.layer === 'z1-artwork'),
    });
  } finally {
    cardElement.style.backgroundColor = prevBg;
  }

  let currentScale: number = pixelRatio;
  let result = await compositeCardToPngBlob(
    card,
    width,
    height,
    currentScale,
    artworkImg,
    overlayCanvas,
  );

  for (
    let attempt = 1;
    maxBytes > 0 &&
    result.blob.size > maxBytes &&
    currentScale > MIN_FALLBACK_EXPORT_SCALE &&
    attempt <= MAX_SIZE_FIT_ATTEMPTS;
    attempt += 1
  ) {
    // PNG byte size scales roughly with pixel count (scale^1.8~2.0); target 95% of ceiling so most fits need 1 retry
    const shrinkFactor = Math.max(
      0.65,
      Math.min(0.95, Math.sqrt((maxBytes * 0.95) / result.blob.size)),
    );
    let nextScale = Number((currentScale * shrinkFactor).toFixed(3));
    if (nextScale >= currentScale - 0.02) {
      nextScale = Number((currentScale - 0.05).toFixed(3));
    }
    currentScale = Math.max(MIN_FALLBACK_EXPORT_SCALE, nextScale);
    result = await compositeCardToPngBlob(
      card,
      width,
      height,
      currentScale,
      artworkImg,
      overlayCanvas,
    );
  }

  overlayCanvas.width = 0;
  overlayCanvas.height = 0;

  console.info(
    `[WS Exporter] Rendered "${card.cardNumber || card.id}" (${result.pixelWidth}x${result.pixelHeight}, ${currentScale}x, ${(result.blob.size / (1024 * 1024)).toFixed(2)} MB) in ${Math.round(performance.now() - t0)} ms`,
  );
  return result.blob;
}

function createOffscreenHost(): { host: HTMLDivElement; root: Root } {
  const host = document.createElement('div');
  host.style.position = 'fixed';
  host.style.left = '-12000px';
  host.style.top = '0';
  host.style.pointerEvents = 'none';
  host.style.zIndex = '-1';
  document.body.appendChild(host);
  return { host, root: createRoot(host) };
}

async function mountCardOnHost(
  host: HTMLDivElement,
  root: Root,
  card: WSCardData,
): Promise<{ element: HTMLDivElement; width: number; height: number }> {
  const isClimax = card.cardType === 'CX';
  const width = isClimax ? LANDSCAPE_WIDTH : PORTRAIT_WIDTH;
  const height = isClimax ? LANDSCAPE_HEIGHT : PORTRAIT_HEIGHT;
  host.style.width = `${width}px`;
  host.style.height = `${height}px`;

  let cardElement: HTMLDivElement | null = null;
  root.render(
    createElement(WSCardCanvas, {
      card,
      displayScale: 1,
      interactive: false,
      ref: (el: HTMLDivElement | null) => {
        cardElement = el;
      },
    }),
  );

  // Yield a frame so newly mounted JP/EN @font-face rules start loading, then wait for fonts + auto-fit layout convergence
  await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
  if ('fonts' in document) {
    await document.fonts.ready.catch(() => {});
  }
  await new Promise<void>((resolve) =>
    requestAnimationFrame(() =>
      requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
    ),
  );

  const element = cardElement ?? (host.firstElementChild as HTMLDivElement | null);
  if (!element) {
    throw new Error('Failed to mount offscreen card element');
  }
  return { element, width, height };
}

export async function renderCardToBlob(
  card: WSCardData,
  pixelRatio: ExportScale = 2,
  maxBytes: number = MAX_EXPORT_PNG_BYTES,
): Promise<Blob> {
  const { host, root } = createOffscreenHost();
  try {
    const { element, width, height } = await mountCardOnHost(host, root, card);
    return await renderMountedCardToBlob(card, element, width, height, pixelRatio, maxBytes);
  } finally {
    root.unmount();
    host.remove();
  }
}

export async function exportSingleCardPng(
  card: WSCardData,
  pixelRatio: ExportScale = 2,
  saveOptions?: { defaultDir?: string; directSave?: boolean; maxBytes?: number; lang?: UILanguage },
): Promise<SaveFileOutcome> {
  const lang: UILanguage = saveOptions?.lang ?? 'zh';
  const blob = await renderCardToBlob(
    card,
    pixelRatio,
    saveOptions?.maxBytes ?? MAX_EXPORT_PNG_BYTES,
  );
  const label = [card.cardNumber, card.rarity, card.name || 'card']
    .filter(Boolean)
    .join('_');
  return saveBlobFile(blob, `${sanitizeFilename(label)}.png`, {
    title: translate(lang, 'dialog.saveFile'),
    filters: [{ name: translate(lang, 'dialog.filterPng'), extensions: ['png'] }],
    defaultDir: saveOptions?.defaultDir,
    directSave: saveOptions?.directSave,
  });
}

export type BuiltDeckExportMode = 'unique' | 'expanded';

export async function renderCardThumbnailBlob(
  card: WSCardData,
  scale = 0.35,
): Promise<Blob> {
  const { host, root } = createOffscreenHost();
  try {
    const { element, width, height } = await mountCardOnHost(host, root, card);
    const [fontEmbedCSS, artworkImg] = await Promise.all([
      buildFontEmbedCssForCard(card),
      card.artwork.fileUrl ? loadImage(card.artwork.fileUrl).catch(() => null) : Promise.resolve(null),
      waitForOverlayImages(element),
    ]);

    const prevBg = element.style.backgroundColor;
    element.style.backgroundColor = 'transparent';

    let overlayCanvas: HTMLCanvasElement;
    try {
      // 0.5x overlay canvas gives 1.4x supersampling over 0.35x thumbnail at 4x lower cost than 1x
      overlayCanvas = await toCanvas(element, {
        width,
        height,
        pixelRatio: Math.max(0.5, scale),
        cacheBust: false,
        skipAutoScale: true,
        fontEmbedCSS,
        filter: (node) =>
          !(node instanceof HTMLElement && node.dataset?.layer === 'z1-artwork'),
      });
    } finally {
      element.style.backgroundColor = prevBg;
    }

    const pixelWidth = Math.max(1, Math.round(width * scale));
    const pixelHeight = Math.max(1, Math.round(height * scale));
    const outCanvas = document.createElement('canvas');
    outCanvas.width = pixelWidth;
    outCanvas.height = pixelHeight;
    const ctx = outCanvas.getContext('2d');
    if (!ctx) {
      throw new Error('Could not initialize 2D context for card thumbnail');
    }

    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.scale(pixelWidth / width, pixelHeight / height);
    ctx.beginPath();
    ctx.roundRect(0, 0, width, height, 34);
    ctx.clip();

    paintCardBackground(ctx, width, height);
    if (artworkImg) {
      drawArtworkToCanvas(ctx, artworkImg, width, height, card.artwork);
    }
    ctx.drawImage(overlayCanvas, 0, 0, width, height);
    ctx.restore();

    overlayCanvas.width = 0;
    overlayCanvas.height = 0;

    let blob = await new Promise<Blob | null>((resolve) =>
      outCanvas.toBlob((b) => resolve(b), 'image/webp', 0.86),
    );
    if (!blob) {
      blob = await new Promise<Blob | null>((resolve) =>
        outCanvas.toBlob((b) => resolve(b), 'image/png'),
      );
    }
    outCanvas.width = 0;
    outCanvas.height = 0;

    if (!blob) {
      throw new Error(`Failed to encode thumbnail for "${card.name || card.id}"`);
    }
    return blob;
  } finally {
    root.unmount();
    host.remove();
  }
}

export async function exportBuiltDeckZip(
  deck: WSDeck,
  cardsById: Map<string, WSCardData>,
  mode: BuiltDeckExportMode,
  pixelRatio: ExportScale = 2,
  onProgress?: (current: number, total: number, label: string) => void,
  signal?: AbortSignal,
  saveOptions?: { defaultDir?: string; directSave?: boolean; maxBytes?: number; lang?: UILanguage },
): Promise<SaveFileOutcome> {
  const lang: UILanguage = saveOptions?.lang ?? 'zh';
  const validEntries = deck.entries
    .map((entry) => ({
      entry,
      card: cardsById.get(entry.cardId),
    }))
    .filter((item): item is { entry: { cardId: string; count: number }; card: WSCardData } =>
      Boolean(item.card && item.entry.count > 0),
    );

  if (validEntries.length === 0) {
    return { saved: false, canceled: true };
  }
  if (signal?.aborted) throw new ExportAbortedError();

  const totalCards = validEntries.reduce((sum, item) => sum + item.entry.count, 0);
  const climaxCount = validEntries.reduce(
    (sum, item) => sum + (item.card.cardType === 'CX' ? item.entry.count : 0),
    0,
  );

  const zip = new JSZip();
  const manifest = {
    deckId: deck.id,
    deckName: deck.name,
    exportMode: mode,
    totalCards,
    climaxCount,
    uniqueCards: validEntries.length,
    exportedAt: new Date().toISOString(),
    cards: validEntries.map((item, idx) => ({
      index: idx + 1,
      id: item.card.id,
      cardNumber: item.card.cardNumber,
      rarity: item.card.rarity,
      name: item.card.name,
      cardType: item.card.cardType,
      level: item.card.level,
      color: item.card.color,
      count: item.entry.count,
    })),
  };

  const { host, root } = createOffscreenHost();
  try {
    for (let i = 0; i < validEntries.length; i++) {
      if (signal?.aborted) throw new ExportAbortedError();
      const { entry, card } = validEntries[i];
      onProgress?.(
        i + 1,
        validEntries.length,
        card.name || card.cardNumber || translate(lang, 'common.defaultCardLabel', { index: i + 1 }),
      );
      const { element, width, height } = await mountCardOnHost(host, root, card);
      if (signal?.aborted) throw new ExportAbortedError();
      const blob = await renderMountedCardToBlob(
        card,
        element,
        width,
        height,
        pixelRatio,
        saveOptions?.maxBytes ?? MAX_EXPORT_PNG_BYTES,
      );
      if (signal?.aborted) throw new ExportAbortedError();

      const prefix = String(i + 1).padStart(2, '0');
      const namePart = sanitizeFilename(
        [card.cardNumber, card.rarity, card.name || 'card'].filter(Boolean).join('_'),
      );

      if (mode === 'unique') {
        zip.file(`${prefix}_${namePart}_x${entry.count}.png`, blob);
      } else if (entry.count === 1) {
        zip.file(`${prefix}_${namePart}.png`, blob);
      } else {
        for (let copyIdx = 1; copyIdx <= entry.count; copyIdx += 1) {
          zip.file(`${prefix}_${namePart}_${copyIdx}.png`, blob);
        }
      }
    }
  } finally {
    root.unmount();
    host.remove();
  }

  if (signal?.aborted) throw new ExportAbortedError();
  zip.file('deck-manifest.json', JSON.stringify(manifest, null, 2));

  const zipBlob = await zip.generateAsync({ type: 'blob' });
  if (signal?.aborted) throw new ExportAbortedError();

  const safeDeckName = sanitizeFilename(deck.name || 'ws-deck');
  const zipFilename =
    mode === 'unique'
      ? translate(lang, 'export.fileDeckUnique', { name: safeDeckName, count: totalCards })
      : translate(lang, 'export.fileDeckExpanded', { name: safeDeckName, count: totalCards });

  return saveBlobFile(zipBlob, zipFilename, {
    title: translate(lang, 'dialog.saveFile'),
    filters: [{ name: translate(lang, 'dialog.filterZip'), extensions: ['zip'] }],
    defaultDir: saveOptions?.defaultDir,
    directSave: saveOptions?.directSave,
  });
}

const SHEET_COLORS: { key: CardColor; labelKey: TranslationKey; hex: string }[] = [
  { key: 'yellow', labelKey: 'ws.color.yellow', hex: '#eab308' },
  { key: 'green', labelKey: 'ws.color.green', hex: '#22c55e' },
  { key: 'red', labelKey: 'ws.color.red', hex: '#ef4444' },
  { key: 'blue', labelKey: 'ws.color.blue', hex: '#3b82f6' },
];

const SHEET_TRIGGERS: { key: TriggerType; icon: string }[] = [
  { key: 'soul', icon: 'soul.png' },
  { key: '2soul', icon: 'climaxsoul.png' },
  { key: 'door', icon: 'door.png' },
  { key: 'gate', icon: 'gate.png' },
  { key: 'book', icon: 'book.png' },
  { key: 'bag', icon: 'goldbag.png' },
  { key: 'wind', icon: 'bounce.png' },
  { key: 'shot', icon: 'shot.png' },
  { key: 'treasure', icon: 'goldbar.png' },
  { key: 'standby', icon: 'standby.png' },
  { key: 'choice', icon: 'choice.png' },
  { key: 'chance', icon: 'chance.png' },
  { key: 'discovery', icon: 'discover.png' },
  { key: 'focus', icon: 'focus.png' },
  { key: 'recover', icon: 'recover.png' },
];

async function renderMountedCardToCanvas(
  card: WSCardData,
  cardElement: HTMLElement,
  width: number,
  height: number,
  targetW: number,
  targetH: number,
): Promise<HTMLCanvasElement> {
  const [fontEmbedCSS, artworkImg] = await Promise.all([
    buildFontEmbedCssForCard(card),
    card.artwork.fileUrl ? loadImage(card.artwork.fileUrl).catch(() => null) : Promise.resolve(null),
    waitForOverlayImages(cardElement),
  ]);

  const prevBg = cardElement.style.backgroundColor;
  cardElement.style.backgroundColor = 'transparent';

  // ~1.25x supersampling keeps text crisp without paying full 2x render cost on sheet exports
  const overlayPixelRatio = Math.max(0.75, Math.min(1.15, (targetW / width) * 1.25));
  let overlayCanvas: HTMLCanvasElement;
  try {
    overlayCanvas = await toCanvas(cardElement, {
      width,
      height,
      pixelRatio: overlayPixelRatio,
      cacheBust: false,
      skipAutoScale: true,
      fontEmbedCSS,
      filter: (node) =>
        !(node instanceof HTMLElement && node.dataset?.layer === 'z1-artwork'),
    });
  } finally {
    cardElement.style.backgroundColor = prevBg;
  }

  const outCanvas = document.createElement('canvas');
  outCanvas.width = targetW;
  outCanvas.height = targetH;
  const ctx = outCanvas.getContext('2d');
  if (!ctx) {
    overlayCanvas.width = 0;
    overlayCanvas.height = 0;
    throw new Error('Could not initialize 2D context for deck sheet card');
  }

  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.scale(targetW / width, targetH / height);
  ctx.beginPath();
  ctx.roundRect(0, 0, width, height, 34);
  ctx.clip();

  paintCardBackground(ctx, width, height);
  if (artworkImg) {
    drawArtworkToCanvas(ctx, artworkImg, width, height, card.artwork);
  }
  ctx.drawImage(overlayCanvas, 0, 0, width, height);
  ctx.restore();

  overlayCanvas.width = 0;
  overlayCanvas.height = 0;
  return outCanvas;
}

function drawEllipsizedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
): void {
  if (ctx.measureText(text).width <= maxWidth) {
    ctx.fillText(text, x, y);
    return;
  }
  let lo = 0;
  let hi = text.length;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (ctx.measureText(`${text.slice(0, mid)}…`).width <= maxWidth) {
      lo = mid;
    } else {
      hi = mid - 1;
    }
  }
  ctx.fillText(`${text.slice(0, Math.max(1, lo))}…`, x, y);
}

function drawCardCountBadge(
  ctx: CanvasRenderingContext2D,
  cardX: number,
  cardY: number,
  cardW: number,
  cardH: number,
  count: number,
  overLimit: boolean,
): void {
  const label = `×${count}`;
  const badgeH = Math.max(42, Math.min(54, Math.round(Math.min(cardW, cardH) * 0.11)));
  const fontSize = Math.round(badgeH * 0.56);
  ctx.save();
  ctx.font = `800 ${fontSize}px "WS-OpenSans", "Segoe UI", system-ui, sans-serif`;
  const textW = ctx.measureText(label).width;
  const padX = Math.round(badgeH * 0.34);
  const badgeW = Math.max(Math.round(badgeH * 1.5), Math.ceil(textW + padX * 2));
  const inset = Math.max(12, Math.round(badgeH * 0.28));
  const bx = cardX + cardW - badgeW - inset;
  const by = cardY + cardH - badgeH - inset;

  ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
  ctx.shadowBlur = 12;
  ctx.shadowOffsetY = 3;
  ctx.beginPath();
  ctx.roundRect(bx, by, badgeW, badgeH, 12);
  ctx.fillStyle = overLimit ? 'rgba(127, 29, 29, 0.94)' : 'rgba(11, 15, 25, 0.92)';
  ctx.fill();

  ctx.shadowColor = 'transparent';
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = overLimit ? '#f87171' : '#38bdf8';
  ctx.stroke();

  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, bx + badgeW / 2, by + badgeH / 2 + 1);
  ctx.restore();
}

async function encodeCanvasToPngUnderLimit(
  sourceCanvas: HTMLCanvasElement,
  maxBytes: number,
): Promise<{ blob: Blob; pixelWidth: number; pixelHeight: number; scale: number }> {
  const toPng = (c: HTMLCanvasElement) =>
    new Promise<Blob | null>((resolve) => c.toBlob((b) => resolve(b), 'image/png'));

  let scale = 1;
  let pixelWidth = sourceCanvas.width;
  let pixelHeight = sourceCanvas.height;
  let blob = await toPng(sourceCanvas);
  if (!blob) {
    throw new Error('Failed to encode deck overview sheet PNG');
  }

  const MIN_SHEET_SCALE = 0.35;
  for (
    let attempt = 1;
    maxBytes > 0 && blob.size > maxBytes && scale > MIN_SHEET_SCALE && attempt <= 6;
    attempt += 1
  ) {
    const shrinkFactor = Math.max(
      0.55,
      Math.min(0.94, Math.sqrt((maxBytes * 0.94) / blob.size)),
    );
    let nextScale = Number((scale * shrinkFactor).toFixed(3));
    if (nextScale >= scale - 0.02) {
      nextScale = Number((scale - 0.06).toFixed(3));
    }
    scale = Math.max(MIN_SHEET_SCALE, nextScale);
    pixelWidth = Math.max(1, Math.round(sourceCanvas.width * scale));
    pixelHeight = Math.max(1, Math.round(sourceCanvas.height * scale));

    const scaled = document.createElement('canvas');
    scaled.width = pixelWidth;
    scaled.height = pixelHeight;
    const sctx = scaled.getContext('2d');
    if (!sctx) {
      scaled.width = 0;
      scaled.height = 0;
      break;
    }
    sctx.imageSmoothingEnabled = true;
    sctx.imageSmoothingQuality = 'high';
    sctx.drawImage(sourceCanvas, 0, 0, pixelWidth, pixelHeight);
    const nextBlob = await toPng(scaled);
    scaled.width = 0;
    scaled.height = 0;
    if (!nextBlob) break;
    blob = nextBlob;
  }

  return { blob, pixelWidth, pixelHeight, scale };
}

/**
 * Export a stacked-only Deck Overview Sheet PNG (each unique card once with ×N badge,
 * sorted in canonical WS order, strictly capped <= 15 MB).
 */
export async function exportBuiltDeckSheetPng(
  deck: WSDeck,
  cardsById: Map<string, WSCardData>,
  onProgress?: (current: number, total: number, label: string) => void,
  signal?: AbortSignal,
  saveOptions?: { defaultDir?: string; directSave?: boolean; maxBytes?: number; lang?: UILanguage },
): Promise<SaveFileOutcome> {
  const lang: UILanguage = saveOptions?.lang ?? 'zh';
  const uiSansFont =
    lang === 'ja'
      ? '"Yu Gothic UI", "Meiryo", "Hiragino Sans", system-ui, sans-serif'
      : lang === 'en'
        ? '"Segoe UI", "WS-OpenSans", system-ui, sans-serif'
        : '"Microsoft YaHei", "PingFang SC", system-ui, sans-serif';
  const t0 = performance.now();
  const sortedEntries = sortDeckEntries(deck.entries, cardsById);
  const nonClimaxItems: { card: WSCardData; count: number }[] = [];
  const climaxItems: { card: WSCardData; count: number }[] = [];

  for (const entry of sortedEntries) {
    if (entry.count <= 0) continue;
    const card = cardsById.get(entry.cardId);
    if (!card) continue;
    if (card.cardType === 'CX') {
      climaxItems.push({ card, count: entry.count });
    } else {
      nonClimaxItems.push({ card, count: entry.count });
    }
  }

  const allItems = [...nonClimaxItems, ...climaxItems];
  if (allItems.length === 0) {
    return { saved: false, canceled: true };
  }
  if (signal?.aborted) throw new ExportAbortedError();

  const validation = validateDeck(deck, cardsById);

  const PAD_X = 56;
  const PAD_TOP = 48;
  const PAD_BOTTOM = 52;
  const GAP = 22;
  const HEADER_H = 184;
  const HEADER_GAP = 36;
  const SEC_TITLE_H = 48;
  const SEC_GAP = 40;

  const portraitCols =
    nonClimaxItems.length === 0
      ? 6
      : nonClimaxItems.length <= 5
        ? Math.max(4, nonClimaxItems.length)
        : nonClimaxItems.length <= 18
          ? 6
          : nonClimaxItems.length <= 28
            ? 7
            : 8;

  const portraitW = portraitCols <= 6 ? 500 : portraitCols === 7 ? 440 : 400;
  const portraitH = Math.round((portraitW * PORTRAIT_HEIGHT) / PORTRAIT_WIDTH);
  const contentWidth = portraitCols * portraitW + (portraitCols - 1) * GAP;
  const sheetWidth = PAD_X * 2 + contentWidth;

  const climaxCols = portraitCols <= 4 ? 3 : 4;
  const climaxW = Math.floor((contentWidth - (climaxCols - 1) * GAP) / climaxCols);
  const climaxH = Math.round((climaxW * LANDSCAPE_HEIGHT) / LANDSCAPE_WIDTH);

  const portraitRows =
    nonClimaxItems.length > 0 ? Math.ceil(nonClimaxItems.length / portraitCols) : 0;
  const climaxRows = climaxItems.length > 0 ? Math.ceil(climaxItems.length / climaxCols) : 0;

  let bodyHeight = 0;
  if (portraitRows > 0) {
    bodyHeight += SEC_TITLE_H + portraitRows * portraitH + (portraitRows - 1) * GAP;
  }
  if (portraitRows > 0 && climaxRows > 0) {
    bodyHeight += SEC_GAP;
  }
  if (climaxRows > 0) {
    bodyHeight += SEC_TITLE_H + climaxRows * climaxH + (climaxRows - 1) * GAP;
  }

  const sheetHeight = PAD_TOP + HEADER_H + HEADER_GAP + bodyHeight + PAD_BOTTOM;

  const sheetCanvas = document.createElement('canvas');
  sheetCanvas.width = sheetWidth;
  sheetCanvas.height = sheetHeight;
  const ctx = sheetCanvas.getContext('2d');
  if (!ctx) {
    sheetCanvas.width = 0;
    sheetCanvas.height = 0;
    throw new Error('Could not initialize 2D context for deck overview sheet');
  }

  try {
    // 1. Dark studio slate backdrop
    const bgGrad = ctx.createLinearGradient(0, 0, 0, sheetHeight);
    bgGrad.addColorStop(0, '#0f141f');
    bgGrad.addColorStop(1, '#171f2e');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, sheetWidth, sheetHeight);

    // 2. Top Header Analytics Panel
    const hx = PAD_X;
    const hy = PAD_TOP;
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(hx, hy, contentWidth, HEADER_H, 18);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.045)';
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.10)';
    ctx.stroke();
    ctx.restore();

    // Right analytics block width
    const analyticsW = Math.min(1060, Math.round(contentWidth * 0.44));
    const analyticsX = hx + contentWidth - analyticsW - 28;
    const titleMaxW = Math.max(420, analyticsX - (hx + 32) - 28);

    // Deck title
    ctx.save();
    ctx.font = `700 44px ${uiSansFont}`;
    ctx.fillStyle = '#f8fafc';
    ctx.textBaseline = 'top';
    drawEllipsizedText(
      ctx,
      deck.name || translate(lang, 'common.unnamedDeck'),
      hx + 32,
      hy + 26,
      titleMaxW,
    );

    // Metadata pills under title
    const metaY = hy + 94;
    let cursorX = hx + 32;
    const drawPill = (text: string, bg: string, border: string, fg: string) => {
      ctx.font = `600 22px ${uiSansFont}`;
      const w = Math.ceil(ctx.measureText(text).width) + 28;
      const h = 40;
      ctx.beginPath();
      ctx.roundRect(cursorX, metaY, w, h, 9);
      ctx.fillStyle = bg;
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = border;
      ctx.stroke();
      ctx.fillStyle = fg;
      ctx.textBaseline = 'middle';
      ctx.fillText(text, cursorX + 14, metaY + h / 2 + 1);
      cursorX += w + 12;
    };

    drawPill(
      translate(lang, 'export.sheetTotal', {
        count: validation.totalCount,
        target: WS_DECK_TARGET_TOTAL,
      }),
      validation.isTotalValid ? 'rgba(16, 185, 129, 0.18)' : 'rgba(148, 163, 184, 0.14)',
      validation.isTotalValid ? 'rgba(52, 211, 153, 0.55)' : 'rgba(148, 163, 184, 0.35)',
      validation.isTotalValid ? '#6ee7b7' : '#e2e8f0',
    );
    drawPill(
      translate(lang, 'export.sheetClimax', {
        count: validation.climaxCount,
        target: WS_DECK_REQUIRED_CLIMAX,
      }),
      validation.isClimaxValid ? 'rgba(16, 185, 129, 0.18)' : 'rgba(239, 68, 68, 0.18)',
      validation.isClimaxValid ? 'rgba(52, 211, 153, 0.55)' : 'rgba(248, 113, 113, 0.55)',
      validation.isClimaxValid ? '#6ee7b7' : '#fca5a5',
    );
    drawPill(
      translate(lang, 'export.sheetBreakdown', {
        ch: validation.typeCounts.CH,
        ev: validation.typeCounts.EV,
        unique: allItems.length,
      }),
      'rgba(148, 163, 184, 0.12)',
      'rgba(148, 163, 184, 0.25)',
      '#cbd5e1',
    );

    // Subtle footer timestamp inside header left
    const dateStr = new Date().toISOString().slice(0, 10);
    ctx.font = '500 18px "WS-OpenSans", "Segoe UI", system-ui, sans-serif';
    ctx.fillStyle = 'rgba(148, 163, 184, 0.72)';
    ctx.textBaseline = 'top';
    ctx.fillText(`WS Deck Builder · ${dateStr}`, hx + 34, hy + 146);

    // Right Analytics: Level Curve + 4-Color Proportion + Trigger Icons
    const levelCols = [
      { label: 'Lv.0', count: validation.levelCounts[0], color: '#38bdf8' },
      { label: 'Lv.1', count: validation.levelCounts[1], color: '#38bdf8' },
      { label: 'Lv.2', count: validation.levelCounts[2], color: '#38bdf8' },
      { label: 'Lv.3', count: validation.levelCounts[3], color: '#38bdf8' },
      { label: 'CX', count: validation.climaxCount, color: '#fbbf24' },
    ];
    const maxLvCount = Math.max(1, ...levelCols.map((c) => c.count));
    const lvAreaW = Math.round(analyticsW * 0.44);
    const barSlotW = Math.floor(lvAreaW / levelCols.length);
    const barMaxH = 54;
    const barBaseY = hy + 114;

    for (let i = 0; i < levelCols.length; i += 1) {
      const item = levelCols[i];
      const cx = analyticsX + i * barSlotW + barSlotW / 2;
      const bw = Math.min(44, barSlotW - 18);
      const bh = item.count > 0 ? Math.max(6, Math.round((item.count / maxLvCount) * barMaxH)) : 4;

      // Track
      ctx.beginPath();
      ctx.roundRect(cx - bw / 2, barBaseY - barMaxH, bw, barMaxH, 6);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.07)';
      ctx.fill();

      // Fill
      ctx.beginPath();
      ctx.roundRect(cx - bw / 2, barBaseY - bh, bw, bh, 6);
      ctx.fillStyle = item.count > 0 ? item.color : 'rgba(148, 163, 184, 0.22)';
      ctx.fill();

      // Count above bar
      ctx.font = '700 20px "WS-OpenSans", "Segoe UI", system-ui, sans-serif';
      ctx.fillStyle = '#f1f5f9';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.fillText(String(item.count), cx, barBaseY - barMaxH - 6);

      // Label below bar
      ctx.font = '600 18px "WS-OpenSans", "Segoe UI", system-ui, sans-serif';
      ctx.fillStyle = '#94a3b8';
      ctx.textBaseline = 'top';
      ctx.fillText(item.label, cx, barBaseY + 10);
    }

    // Color Proportion Bar + Trigger Icon Strip on far right
    const rightColX = analyticsX + lvAreaW + 28;
    const rightColW = analyticsX + analyticsW - rightColX;
    const colorBarY = hy + 38;
    const colorBarH = 18;

    ctx.beginPath();
    ctx.roundRect(rightColX, colorBarY, rightColW, colorBarH, 9);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.fill();

    if (validation.totalCount > 0) {
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(rightColX, colorBarY, rightColW, colorBarH, 9);
      ctx.clip();
      let segX = rightColX;
      for (const c of SHEET_COLORS) {
        const cnt = validation.colorCounts[c.key];
        if (cnt <= 0) continue;
        const segW = (cnt / validation.totalCount) * rightColW;
        ctx.fillStyle = c.hex;
        ctx.fillRect(segX, colorBarY, segW + 0.5, colorBarH);
        segX += segW;
      }
      ctx.restore();
    }

    // Color counts text row
    let colorTextX = rightColX;
    const colorTextY = colorBarY + colorBarH + 14;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    for (const c of SHEET_COLORS) {
      const cnt = validation.colorCounts[c.key];
      ctx.beginPath();
      ctx.arc(colorTextX + 7, colorTextY + 10, 6, 0, Math.PI * 2);
      ctx.fillStyle = c.hex;
      ctx.fill();
      ctx.font = `600 20px ${uiSansFont}`;
      ctx.fillStyle = cnt > 0 ? '#e2e8f0' : '#64748b';
      const txt = `${translate(lang, c.labelKey)} ${cnt}`;
      ctx.fillText(txt, colorTextX + 18, colorTextY + 10);
      colorTextX += Math.ceil(ctx.measureText(txt).width) + 32;
    }

    // Trigger Icons row
    const activeTriggers = SHEET_TRIGGERS.filter(
      (t) => (validation.triggerCounts[t.key] ?? 0) > 0,
    );
    if (activeTriggers.length > 0) {
      const loadedTriggers = await Promise.all(
        activeTriggers.map(async (t) => ({
          ...t,
          count: validation.triggerCounts[t.key] ?? 0,
          img: await loadImage(`/assets/official-icons/triggers/${t.icon}`).catch(() => null),
        })),
      );
      if (signal?.aborted) throw new ExportAbortedError();

      let tx = rightColX;
      const ty = hy + 112;
      const pillH = 38;
      for (const item of loadedTriggers) {
        const cntTxt = String(item.count);
        ctx.font = '700 20px "WS-OpenSans", "Segoe UI", system-ui, sans-serif';
        const pillW = 28 + 10 + Math.ceil(ctx.measureText(cntTxt).width) + 20;
        if (tx + pillW > rightColX + rightColW + 8) break;

        ctx.beginPath();
        ctx.roundRect(tx, ty, pillW, pillH, 9);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.06)';
        ctx.fill();
        ctx.lineWidth = 1;
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
        ctx.stroke();

        if (item.img) {
          ctx.drawImage(item.img, tx + 10, ty + 6, 26, 26);
        }
        ctx.fillStyle = '#e2e8f0';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(cntTxt, tx + 42, ty + pillH / 2 + 1);
        tx += pillW + 10;
      }
    }
    ctx.restore();

    // 3. Render & Paint Unique Cards onto Sheet (Stacked Only)
    let cursorY = PAD_TOP + HEADER_H + HEADER_GAP;
    let renderedIdx = 0;

    const drawSectionHeader = (title: string, rightStat: string, y: number) => {
      ctx.save();
      ctx.font = `700 26px ${uiSansFont}`;
      ctx.fillStyle = '#e2e8f0';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(title, PAD_X, y + 18);

      const titleW = ctx.measureText(title).width;
      ctx.font = `600 21px ${uiSansFont}`;
      ctx.fillStyle = '#94a3b8';
      ctx.textAlign = 'right';
      ctx.fillText(rightStat, PAD_X + contentWidth, y + 18);

      const statW = ctx.measureText(rightStat).width;
      const lineStart = PAD_X + titleW + 20;
      const lineEnd = PAD_X + contentWidth - statW - 20;
      if (lineEnd > lineStart + 24) {
        ctx.beginPath();
        ctx.moveTo(lineStart, y + 18);
        ctx.lineTo(lineEnd, y + 18);
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.10)';
        ctx.stroke();
      }
      ctx.restore();
    };

    const { host, root } = createOffscreenHost();
    try {
      if (nonClimaxItems.length > 0) {
        drawSectionHeader(
          translate(lang, 'export.sheetNonClimaxTitle'),
          translate(lang, 'export.sheetNonClimaxStat', {
            count: validation.nonClimaxCount,
            unique: nonClimaxItems.length,
          }),
          cursorY,
        );
        cursorY += SEC_TITLE_H;

        for (let i = 0; i < nonClimaxItems.length; i += 1) {
          if (signal?.aborted) throw new ExportAbortedError();
          const { card, count } = nonClimaxItems[i];
          renderedIdx += 1;
          onProgress?.(
            renderedIdx,
            allItems.length,
            card.name ||
              card.cardNumber ||
              translate(lang, 'common.defaultCardLabel', { index: renderedIdx }),
          );

          const { element, width, height } = await mountCardOnHost(host, root, card);
          if (signal?.aborted) throw new ExportAbortedError();
          const cardCanvas = await renderMountedCardToCanvas(
            card,
            element,
            width,
            height,
            portraitW,
            portraitH,
          );
          if (signal?.aborted) {
            cardCanvas.width = 0;
            cardCanvas.height = 0;
            throw new ExportAbortedError();
          }

          const col = i % portraitCols;
          const row = Math.floor(i / portraitCols);
          const cx = PAD_X + col * (portraitW + GAP);
          const cy = cursorY + row * (portraitH + GAP);

          ctx.save();
          ctx.shadowColor = 'rgba(0, 0, 0, 0.45)';
          ctx.shadowBlur = 18;
          ctx.shadowOffsetY = 6;
          ctx.drawImage(cardCanvas, cx, cy, portraitW, portraitH);
          ctx.restore();

          cardCanvas.width = 0;
          cardCanvas.height = 0;

          drawCardCountBadge(
            ctx,
            cx,
            cy,
            portraitW,
            portraitH,
            count,
            validation.overLimitCardIds.has(card.id),
          );
        }

        cursorY += portraitRows * portraitH + (portraitRows - 1) * GAP;
        if (climaxItems.length > 0) {
          cursorY += SEC_GAP;
        }
      }

      if (climaxItems.length > 0) {
        drawSectionHeader(
          translate(lang, 'export.sheetClimaxTitle'),
          translate(lang, 'export.sheetClimaxStat', {
            count: validation.climaxCount,
            target: WS_DECK_REQUIRED_CLIMAX,
            unique: climaxItems.length,
          }),
          cursorY,
        );
        cursorY += SEC_TITLE_H;

        for (let i = 0; i < climaxItems.length; i += 1) {
          if (signal?.aborted) throw new ExportAbortedError();
          const { card, count } = climaxItems[i];
          renderedIdx += 1;
          onProgress?.(
            renderedIdx,
            allItems.length,
            card.name ||
              card.cardNumber ||
              translate(lang, 'common.defaultCardLabel', { index: renderedIdx }),
          );

          const { element, width, height } = await mountCardOnHost(host, root, card);
          if (signal?.aborted) throw new ExportAbortedError();
          const cardCanvas = await renderMountedCardToCanvas(
            card,
            element,
            width,
            height,
            climaxW,
            climaxH,
          );
          if (signal?.aborted) {
            cardCanvas.width = 0;
            cardCanvas.height = 0;
            throw new ExportAbortedError();
          }

          const col = i % climaxCols;
          const row = Math.floor(i / climaxCols);
          const cx = PAD_X + col * (climaxW + GAP);
          const cy = cursorY + row * (climaxH + GAP);

          ctx.save();
          ctx.shadowColor = 'rgba(0, 0, 0, 0.45)';
          ctx.shadowBlur = 18;
          ctx.shadowOffsetY = 6;
          ctx.drawImage(cardCanvas, cx, cy, climaxW, climaxH);
          ctx.restore();

          cardCanvas.width = 0;
          cardCanvas.height = 0;

          drawCardCountBadge(
            ctx,
            cx,
            cy,
            climaxW,
            climaxH,
            count,
            validation.overLimitCardIds.has(card.id),
          );
        }
      }
    } finally {
      root.unmount();
      host.remove();
    }

    if (signal?.aborted) throw new ExportAbortedError();
    onProgress?.(allItems.length, allItems.length, translate(lang, 'app.progressComposingSheet'));

    const maxBytes = saveOptions?.maxBytes ?? MAX_DECK_SHEET_PNG_BYTES;
    const encoded = await encodeCanvasToPngUnderLimit(sheetCanvas, maxBytes);
    if (signal?.aborted) throw new ExportAbortedError();

    console.info(
      `[WS Exporter] Rendered stacked deck sheet "${deck.name}" (${encoded.pixelWidth}x${encoded.pixelHeight}, ${encoded.scale}x, ${(encoded.blob.size / (1024 * 1024)).toFixed(2)} MB) in ${Math.round(performance.now() - t0)} ms`,
    );

    const safeDeckName = sanitizeFilename(deck.name || 'ws-deck');
    return await saveBlobFile(
      encoded.blob,
      translate(lang, 'export.fileDeckSheet', {
        name: safeDeckName,
        count: validation.totalCount,
      }),
      {
        title: translate(lang, 'dialog.saveFile'),
        filters: [{ name: translate(lang, 'dialog.filterPng'), extensions: ['png'] }],
        defaultDir: saveOptions?.defaultDir,
        directSave: saveOptions?.directSave,
      },
    );
  } finally {
    sheetCanvas.width = 0;
    sheetCanvas.height = 0;
  }
}

export async function exportDeckZip(
  cards: WSCardData[],
  pixelRatio: ExportScale = 2,
  onProgress?: (current: number, total: number, label: string) => void,
  signal?: AbortSignal,
  saveOptions?: { defaultDir?: string; directSave?: boolean; maxBytes?: number; lang?: UILanguage },
): Promise<SaveFileOutcome> {
  const lang: UILanguage = saveOptions?.lang ?? 'zh';
  if (cards.length === 0) {
    return { saved: false, canceled: true };
  }
  if (signal?.aborted) throw new ExportAbortedError();

  const zip = new JSZip();
  const manifest = cards.map((card, index) => ({
    index: index + 1,
    id: card.id,
    cardNumber: card.cardNumber,
    rarity: card.rarity,
    name: card.name,
    cardType: card.cardType,
  }));

  const { host, root } = createOffscreenHost();
  try {
    for (let i = 0; i < cards.length; i++) {
      if (signal?.aborted) throw new ExportAbortedError();
      const card = cards[i];
      onProgress?.(
        i + 1,
        cards.length,
        card.name || card.cardNumber || translate(lang, 'common.defaultCardLabel', { index: i + 1 }),
      );
      const { element, width, height } = await mountCardOnHost(host, root, card);
      if (signal?.aborted) throw new ExportAbortedError();
      const blob = await renderMountedCardToBlob(
        card,
        element,
        width,
        height,
        pixelRatio,
        saveOptions?.maxBytes ?? MAX_EXPORT_PNG_BYTES,
      );
      if (signal?.aborted) throw new ExportAbortedError();
      const prefix = String(i + 1).padStart(2, '0');
      const namePart = sanitizeFilename(
        [card.cardNumber, card.rarity, card.name || 'card'].filter(Boolean).join('_'),
      );
      zip.file(`${prefix}_${namePart}.png`, blob);
    }
  } finally {
    root.unmount();
    host.remove();
  }

  if (signal?.aborted) throw new ExportAbortedError();
  zip.file('cards-manifest.json', JSON.stringify(manifest, null, 2));

  const zipBlob = await zip.generateAsync({ type: 'blob' });
  if (signal?.aborted) throw new ExportAbortedError();
  return saveBlobFile(zipBlob, `ws-cards-${cards.length}.zip`, {
    title: translate(lang, 'dialog.saveFile'),
    filters: [{ name: translate(lang, 'dialog.filterZip'), extensions: ['zip'] }],
    defaultDir: saveOptions?.defaultDir,
    directSave: saveOptions?.directSave,
  });
}
