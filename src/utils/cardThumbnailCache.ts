import { useEffect, useState } from 'react';
import type { WSCardData } from '../types/card';

interface CachedThumb {
  hash: string;
  url: string;
  isObjectUrl: boolean;
}

interface QueueItem {
  card: WSCardData;
  hash: string;
}

const THUMB_VERSION = 'v1';

const memoryCache = new Map<string, CachedThumb>();
const listenersByCardId = new Map<string, Set<() => void>>();
const renderQueue: QueueItem[] = [];
const queuedKeys = new Set<string>();

let serverHydrated = false;
let serverHydratePromise: Promise<void> | null = null;
let serverThumbsAvailable = true;
let queueActive = false;
let queuePaused = false;
let queueGeneration = 0;

function fnv1a32(str: string, seed: number): number {
  let h = seed >>> 0;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

/**
 * Deterministic visual fingerprint covering every field that affects how WSCardCanvas renders.
 * Deliberately excludes `updatedAt`, `deckCount`, and `ignoreCopyLimit` so non-visual metadata
 * changes never trigger redundant thumbnail re-renders.
 */
export function computeCardRenderHash(card: WSCardData): string {
  const payload = JSON.stringify([
    THUMB_VERSION,
    card.name,
    card.subName ?? '',
    card.cardType,
    card.color,
    card.side,
    card.language ?? 'zh',
    card.cardNumber,
    card.rarity,
    card.level,
    card.cost,
    card.power,
    card.soul,
    card.trigger,
    card.secondaryTrigger ?? '',
    card.backupIcon ?? '',
    Boolean(card.hasCounter),
    Boolean(card.hasAlarm),
    card.traits,
    card.traitBoxLayout ?? 'regular',
    card.effectText,
    card.effectBoxPosition ?? 'bottom',
    card.flavorText ?? '',
    Boolean(card.showFlavorText),
    card.flavorStyle ?? 'white',
    card.foilMode,
    card.signature ?? null,
    card.artwork,
    card.logoUrl ?? '',
    card.logoOffsetX ?? 0,
    card.logoOffsetY ?? 0,
    card.logoScale ?? 1,
    card.cxLogoPosition ?? 'right',
    card.cardNumberOffsetX ?? 0,
    card.cardNumberOffsetY ?? 0,
    card.cardNumberScale ?? 1,
    card.copyright ?? '',
    card.spCopyrightWidth ?? null,
    card.illustrator ?? '',
  ]);
  const h1 = fnv1a32(payload, 0x811c9dc5).toString(16).padStart(8, '0');
  const h2 = fnv1a32(payload, 0x9e3779b9).toString(16).padStart(8, '0');
  return `${h1}${h2}`;
}

function notifyCardListeners(cardId: string): void {
  const set = listenersByCardId.get(cardId);
  if (!set) return;
  for (const fn of set) fn();
}

function setMemoryThumb(cardId: string, entry: CachedThumb): void {
  const prev = memoryCache.get(cardId);
  if (prev && prev.isObjectUrl && prev.url !== entry.url) {
    URL.revokeObjectURL(prev.url);
  }
  memoryCache.set(cardId, entry);
  notifyCardListeners(cardId);
}

export function getCachedThumbnailUrl(card: WSCardData): string | null {
  const hash = computeCardRenderHash(card);
  const hit = memoryCache.get(card.id);
  if (hit && hit.hash === hash) {
    return hit.url;
  }
  return null;
}

export async function hydrateThumbnailCacheFromServer(cards: WSCardData[]): Promise<void> {
  if (serverHydrated) return;
  if (serverHydratePromise) return serverHydratePromise;

  serverHydratePromise = (async () => {
    try {
      const res = await fetch('/api/thumbs', { method: 'GET' });
      if (!res.ok) {
        if (res.status >= 404) serverThumbsAvailable = false;
        return;
      }
      const data = (await res.json()) as {
        thumbs?: Record<string, { hash: string; url: string }>;
      };
      const thumbs = data?.thumbs ?? {};
      const hashById = new Map(cards.map((c) => [c.id, computeCardRenderHash(c)]));

      for (const [cardId, meta] of Object.entries(thumbs)) {
        const expectedHash = hashById.get(cardId);
        if (expectedHash && meta.hash === expectedHash && meta.url) {
          setMemoryThumb(cardId, {
            hash: meta.hash,
            url: meta.url,
            isObjectUrl: false,
          });
        }
      }

      // Trigger non-blocking disk GC for thumbnails belonging to deleted cards
      if (cards.length > 0) {
        void fetch('/api/thumbs/gc', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ validCardIds: cards.map((c) => c.id) }),
        }).catch(() => {});
      }
    } catch {
      serverThumbsAvailable = false;
    } finally {
      serverHydrated = true;
      serverHydratePromise = null;
    }
  })();

  return serverHydratePromise;
}

function yieldToMainThread(): Promise<void> {
  return new Promise((resolve) => {
    const win = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
    };
    if (typeof win.requestIdleCallback === 'function') {
      win.requestIdleCallback(() => resolve(), { timeout: 60 });
    } else {
      window.setTimeout(resolve, 16);
    }
  });
}

async function processQueue(gen: number): Promise<void> {
  if (queueActive) return;
  queueActive = true;
  try {
    const exporter = await import('./exporter');
    exporter.warmExporterCaches();

    while (renderQueue.length > 0 && !queuePaused && gen === queueGeneration) {
      const next = renderQueue.shift();
      if (!next) break;
      const key = `${next.card.id}:${next.hash}`;
      queuedKeys.delete(key);

      // Skip if already rendered with matching hash (e.g. from server hydration)
      const current = memoryCache.get(next.card.id);
      if (current && current.hash === next.hash) continue;

      try {
        const blob = await exporter.renderCardThumbnailBlob(next.card, 0.35);
        if (gen !== queueGeneration || queuePaused) break;

        let persistedUrl: string | null = null;
        if (serverThumbsAvailable && blob.type === 'image/webp') {
          try {
            const putRes = await fetch(
              `/api/thumbs/${encodeURIComponent(next.card.id)}/${encodeURIComponent(next.hash)}`,
              {
                method: 'PUT',
                headers: { 'Content-Type': 'image/webp' },
                body: blob,
              },
            );
            if (putRes.ok) {
              const payload = (await putRes.json()) as { url?: string };
              if (payload?.url) persistedUrl = payload.url;
            } else if (putRes.status === 404) {
              serverThumbsAvailable = false;
            }
          } catch {
            serverThumbsAvailable = false;
          }
        }

        if (persistedUrl) {
          setMemoryThumb(next.card.id, {
            hash: next.hash,
            url: persistedUrl,
            isObjectUrl: false,
          });
        } else {
          const objectUrl = URL.createObjectURL(blob);
          setMemoryThumb(next.card.id, {
            hash: next.hash,
            url: objectUrl,
            isObjectUrl: true,
          });
        }
      } catch (err) {
        console.warn(`[WS ThumbCache] Failed to render thumbnail for ${next.card.id}:`, err);
      }

      await yieldToMainThread();
    }
  } finally {
    queueActive = false;
    if (!queuePaused && renderQueue.length > 0) {
      void processQueue(queueGeneration);
    }
  }
}

export function enqueueCardThumbnail(card: WSCardData, highPriority = false): void {
  const hash = computeCardRenderHash(card);
  const hit = memoryCache.get(card.id);
  if (hit && hit.hash === hash) return;

  const key = `${card.id}:${hash}`;
  if (queuedKeys.has(key)) {
    if (highPriority) {
      const idx = renderQueue.findIndex((q) => q.card.id === card.id && q.hash === hash);
      if (idx > 0) {
        const [item] = renderQueue.splice(idx, 1);
        renderQueue.unshift(item);
      }
    }
    return;
  }

  queuedKeys.add(key);
  if (highPriority) {
    renderQueue.unshift({ card, hash });
  } else {
    renderQueue.push({ card, hash });
  }

  if (!queuePaused) {
    void processQueue(queueGeneration);
  }
}

export function resumeThumbnailQueue(): void {
  queuePaused = false;
  if (renderQueue.length > 0 && !queueActive) {
    void processQueue(queueGeneration);
  }
}

export function pauseThumbnailQueue(): void {
  queuePaused = true;
  queueGeneration += 1;
  renderQueue.length = 0;
  queuedKeys.clear();
}

export function useCardThumbnail(card: WSCardData, visible = true): string | null {
  const hash = computeCardRenderHash(card);
  const [url, setUrl] = useState<string | null>(() => getCachedThumbnailUrl(card));

  useEffect(() => {
    const sync = () => {
      const cached = memoryCache.get(card.id);
      if (cached && cached.hash === hash) {
        setUrl(cached.url);
      } else {
        setUrl(null);
      }
    };
    sync();

    let set = listenersByCardId.get(card.id);
    if (!set) {
      set = new Set();
      listenersByCardId.set(card.id, set);
    }
    set.add(sync);

    if (visible) {
      const cached = memoryCache.get(card.id);
      if (!cached || cached.hash !== hash) {
        enqueueCardThumbnail(card, true);
      }
    }

    return () => {
      const currentSet = listenersByCardId.get(card.id);
      if (currentSet) {
        currentSet.delete(sync);
        if (currentSet.size === 0) listenersByCardId.delete(card.id);
      }
    };
  }, [card, hash, visible]);

  return url;
}
