import { FolderOpen } from 'lucide-react';
import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type DragEvent,
  type MouseEvent,
} from 'react';
import {
  LANDSCAPE_HEIGHT,
  LANDSCAPE_WIDTH,
  PORTRAIT_HEIGHT,
  PORTRAIT_WIDTH,
  WSCardCanvas,
} from './components/canvas/WSCardCanvas';
import { DeckBuilderWorkspace } from './components/deck/DeckBuilderWorkspace';
import { StudioInspector } from './components/studio/StudioInspector';
import { StudioSidebar } from './components/studio/StudioSidebar';
import { StudioToolbar, type WorkspaceMode } from './components/studio/StudioToolbar';
import { createInitialStudioState } from './data/sampleCards';
import {
  createDefaultCardData,
  type ArtworkConfig,
  type StudioState,
  type WSCardData,
  type WSDeck,
  type WSSetPreset,
} from './types/card';
import {
  addCardToDeckEntries,
  buildCardMap,
  canAddCardToDeck,
  nextDefaultDeckName,
  removeCardFromDeckEntries,
  sortDeckEntries,
  validateDeck,
} from './utils/deckRules';
import { renumberSeriesCards } from './utils/seriesNumbering';
import {
  isElectronDesktop,
  openExportDirectory,
  saveBlobFile,
  selectExportDirectory,
  showSavedFileInFolder,
} from './utils/desktop';
import type { BuiltDeckExportMode } from './utils/exporter';
import {
  flushStudioStateOnUnload,
  generateId,
  inlineStudioImagesForExport,
  loadStudioState,
  rehydrateImportedStudioImages,
  sanitizeStudioState,
  saveStudioState,
  uploadStudioImage,
  type PersistenceStatus,
} from './utils/storage';

const ArtworkCropModal = lazy(() =>
  import('./components/studio/ArtworkCropModal').then((m) => ({
    default: m.ArtworkCropModal,
  })),
);

let exporterModulePromise: Promise<typeof import('./utils/exporter')> | null = null;
function loadExporterModule() {
  if (!exporterModulePromise) {
    exporterModulePromise = import('./utils/exporter');
  }
  return exporterModulePromise;
}

const DEFAULT_EXPORT_SCALE = 2 as const;
const MAX_HISTORY = 40;
const HISTORY_COALESCE_MS = 550;
const MIN_ZOOM = 0.35;
const MAX_ZOOM = 1.4;
const ZOOM_STEP = 0.1;

interface ToastState {
  message: string;
  filePath?: string;
}

function getNextCardNumber(cards: WSCardData[], setCode: string): string {
  const cleanSetCode = setCode.trim().replace(/-+$/, '') || 'WS/W01';
  const prefix = `${cleanSetCode}-`;
  let maxSeq = 0;
  for (const c of cards) {
    if (c.cardNumber.startsWith(prefix)) {
      const num = parseInt(c.cardNumber.slice(prefix.length), 10);
      if (Number.isFinite(num) && num > maxSeq) {
        maxSeq = num;
      }
    }
  }
  return `${prefix}${String(maxSeq + 1).padStart(3, '0')}`;
}

function getFolderLeaf(dirPath: string): string {
  const clean = dirPath.replace(/[\\/]+$/, '');
  const parts = clean.split(/[\\/]/);
  return parts[parts.length - 1] || dirPath;
}

function buildCardFromPreset(cards: WSCardData[], preset?: WSSetPreset): WSCardData {
  const setCode = preset?.setCode || 'WS/W01';
  return createDefaultCardData({
    id: generateId('card'),
    name: '',
    side: preset?.side ?? 'weiss',
    color: preset?.defaultColor ?? 'blue',
    rarity: preset?.defaultRarity ?? 'R',
    cardNumber: getNextCardNumber(cards, setCode),
    traits: [],
    copyright: preset?.copyright ?? '',
    spCopyrightWidth: preset?.spCopyrightWidth,
    logoUrl: preset?.logoUrl,
    logoOffsetX: preset?.logoOffsetX ?? 0,
    logoOffsetY: preset?.logoOffsetY ?? 0,
    logoScale: preset?.logoScale ?? 1,
    cxLogoPosition: preset?.cxLogoPosition ?? 'right',
    presetId: preset?.id,
    deckCount: 1,
  });
}

interface HistoryState {
  present: StudioState;
  past: StudioState[];
  future: StudioState[];
  lastCommitAt: number;
}

const NON_TEXT_INPUT_TYPES = new Set([
  'range',
  'checkbox',
  'radio',
  'button',
  'submit',
  'reset',
  'file',
  'color',
]);

function isEditableTextTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  if (target.tagName === 'TEXTAREA') return true;
  if (target.tagName === 'INPUT') {
    const inputType = ((target as HTMLInputElement).type || 'text').toLowerCase();
    return !NON_TEXT_INPUT_TYPES.has(inputType);
  }
  return false;
}

export default function App() {
  const [workspaceMode, setWorkspaceMode] = useState<WorkspaceMode>('maker');
  const [history, setHistory] = useState<HistoryState>(() => ({
    present: createInitialStudioState(),
    past: [],
    future: [],
    lastCommitAt: 0,
  }));
  const state = history.present;
  const canUndo = history.past.length > 0;
  const canRedo = history.future.length > 0;
  const [hydrated, setHydrated] = useState(false);
  const [syncStatus, setSyncStatus] = useState<PersistenceStatus>('local');
  const [exportingPng, setExportingPng] = useState(false);
  const [exportingBatch, setExportingBatch] = useState<string | null>(null);
  const [exportingDeckZip, setExportingDeckZip] = useState<string | null>(null);
  const [cropOpen, setCropOpen] = useState(false);
  const [dragOverStage, setDragOverStage] = useState(false);
  const [stageSize, setStageSize] = useState({ width: 720, height: 780 });
  const [zoomMode, setZoomMode] = useState<'fit' | number>('fit');
  const [toast, setToast] = useState<ToastState | null>(null);
  const [leftPanelOpen, setLeftPanelOpen] = useState(true);
  const [rightPanelOpen, setRightPanelOpen] = useState(true);

  const stageRef = useRef<HTMLDivElement>(null);
  const tiltWrapperRef = useRef<HTMLDivElement>(null);
  const tiltRafRef = useRef<number | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const quotaWarnedRef = useRef(false);
  const dirtyForFlushRef = useRef(false);
  const zipAbortRef = useRef<AbortController | null>(null);
  const deckZipAbortRef = useRef<AbortController | null>(null);
  const cjkPrewarmedRef = useRef(false);

  const latestHistoryRef = useRef(history);
  latestHistoryRef.current = history;

  const latestStateRef = useRef(state);
  latestStateRef.current = state;

  const workspaceModeRef = useRef(workspaceMode);
  workspaceModeRef.current = workspaceMode;

  const cropOpenRef = useRef(cropOpen);
  cropOpenRef.current = cropOpen;

  const activeCard = useMemo(
    () =>
      state.cards.find((c) => c.id === state.activeCardId) ?? state.cards[0],
    [state.cards, state.activeCardId],
  );

  const cardsById = useMemo(() => buildCardMap(state.cards), [state.cards]);

  const activeDeck = useMemo<WSDeck | null>(
    () => state.decks.find((d) => d.id === state.activeDeckId) ?? state.decks[0] ?? null,
    [state.decks, state.activeDeckId],
  );

  const activeDeckSummary = useMemo(() => {
    const v = validateDeck(activeDeck, cardsById);
    return {
      totalCount: v.totalCount,
      climaxCount: v.climaxCount,
      isValid: v.isValid,
    };
  }, [activeDeck, cardsById]);

  const activeCardIdRef = useRef(activeCard.id);
  activeCardIdRef.current = activeCard.id;

  const commitState = useCallback(
    (
      updater: (prev: StudioState) => StudioState,
      opts?: { coalesce?: boolean; recordHistory?: boolean },
    ) => {
      const record = opts?.recordHistory !== false;
      const coalesce = opts?.coalesce === true;
      const now = Date.now();
      setHistory((h) => {
        const next = updater(h.present);
        if (next === h.present) return h;
        if (!record) {
          return { ...h, present: next };
        }
        const shouldPush =
          !coalesce || h.past.length === 0 || now - h.lastCommitAt > HISTORY_COALESCE_MS;
        return {
          present: next,
          past: shouldPush ? [...h.past.slice(-(MAX_HISTORY - 1)), h.present] : h.past,
          future: [],
          lastCommitAt: now,
        };
      });
    },
    [],
  );

  const showToast = useCallback((message: string, filePath?: string) => {
    setToast({ message, filePath });
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      toastTimerRef.current = null;
      setToast(null);
    }, filePath ? 5200 : 3000);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
      if (tiltRafRef.current !== null) {
        cancelAnimationFrame(tiltRafRef.current);
      }
      zipAbortRef.current?.abort();
      deckZipAbortRef.current?.abort();
    };
  }, []);

  const handleUndo = useCallback(() => {
    if (latestHistoryRef.current.past.length === 0) return;
    setHistory((h) => {
      if (h.past.length === 0) return h;
      const previous = h.past[h.past.length - 1];
      return {
        present: previous,
        past: h.past.slice(0, -1),
        future: [...h.future.slice(-(MAX_HISTORY - 1)), h.present],
        lastCommitAt: 0,
      };
    });
    showToast('已撤销上一步操作');
  }, [showToast]);

  const handleRedo = useCallback(() => {
    if (latestHistoryRef.current.future.length === 0) return;
    setHistory((h) => {
      if (h.future.length === 0) return h;
      const next = h.future[h.future.length - 1];
      return {
        present: next,
        past: [...h.past.slice(-(MAX_HISTORY - 1)), h.present],
        future: h.future.slice(0, -1),
        lastCommitAt: 0,
      };
    });
    showToast('已重做操作');
  }, [showToast]);

  // Initial load from local embedded Express backend / localStorage fallback
  useEffect(() => {
    let active = true;
    loadStudioState().then(({ state: loaded, source }) => {
      if (!active) return;
      setHistory({ present: loaded, past: [], future: [], lastCommitAt: 0 });
      setSyncStatus(source);
      setHydrated(true);
    });
    return () => {
      active = false;
    };
  }, []);

  // Prevent stray OS file drops outside the stage from navigating Chromium away from the app
  useEffect(() => {
    const blockFileDropNav = (e: globalThis.DragEvent) => {
      if (e.dataTransfer?.types && Array.from(e.dataTransfer.types).includes('Files')) {
        e.preventDefault();
      }
    };
    window.addEventListener('dragover', blockFileDropNav);
    window.addEventListener('drop', blockFileDropNav);
    return () => {
      window.removeEventListener('dragover', blockFileDropNav);
      window.removeEventListener('drop', blockFileDropNav);
    };
  }, []);

  // Pre-warm lightweight WASM + Latin fonts on idle
  useEffect(() => {
    const warm = () => {
      void loadExporterModule()
        .then((mod) => mod.warmExporterCaches())
        .catch(() => {});
    };
    const win = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    if (typeof win.requestIdleCallback === 'function') {
      const id = win.requestIdleCallback(warm, { timeout: 2500 });
      return () => win.cancelIdleCallback?.(id);
    }
    const timer = window.setTimeout(warm, 1800);
    return () => window.clearTimeout(timer);
  }, []);

  const handlePrepareExport = useCallback(() => {
    if (cjkPrewarmedRef.current) return;
    cjkPrewarmedRef.current = true;
    void loadExporterModule()
      .then((mod) => mod.warmCjkFontsOnDemand())
      .catch(() => {
        cjkPrewarmedRef.current = false;
      });
  }, []);

  // Sync theme to document root AND Electron native window chrome
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', state.theme);
    void window.wsDesktop?.setWindowTheme(state.theme);
  }, [state.theme]);

  useEffect(() => {
    document.title = workspaceMode === 'deck' ? 'WS Deck Builder' : 'WS Card Maker';
  }, [workspaceMode]);

  // Serialized debounced persistence with unload flush protection
  useEffect(() => {
    if (!hydrated) return;
    dirtyForFlushRef.current = true;
    setSyncStatus('saving');
    const timer = window.setTimeout(() => {
      saveStudioState(state).then((res) => {
        if (res.stale) return;
        dirtyForFlushRef.current = false;
        const failedBoth = res.source === 'local' && !res.localOk;
        setSyncStatus(failedBoth ? 'error' : res.source);
        if (failedBoth && !quotaWarnedRef.current) {
          quotaWarnedRef.current = true;
          showToast(
            res.localQuotaExceeded
              ? '保存失败：本地缓存空间已满且服务不可用，请立即导出工程 JSON 备份'
              : '保存失败：无法写入本地缓存与后台服务，请及时导出工程 JSON 备份',
          );
        } else if (res.source === 'server') {
          quotaWarnedRef.current = false;
        }
      });
    }, 350);
    return () => window.clearTimeout(timer);
  }, [state, hydrated, showToast]);

  useEffect(() => {
    if (!hydrated) return;
    const flushIfDirty = () => {
      if (!dirtyForFlushRef.current) return;
      dirtyForFlushRef.current = false;
      flushStudioStateOnUnload(latestStateRef.current);
    };
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') {
        flushIfDirty();
      }
    };
    window.addEventListener('pagehide', flushIfDirty);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('pagehide', flushIfDirty);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [hydrated]);

  // Observe center stage viewport for fit-to-stage displayScale
  useEffect(() => {
    if (workspaceMode !== 'maker') return;
    const el = stageRef.current;
    if (!el) return;
    const updateSize = () => {
      const rect = el.getBoundingClientRect();
      setStageSize({
        width: Math.max(260, rect.width),
        height: Math.max(300, rect.height),
      });
    };
    updateSize();
    const observer = new ResizeObserver(updateSize);
    observer.observe(el);
    return () => observer.disconnect();
  }, [workspaceMode]);

  useEffect(() => {
    if (activeCard.foilMode !== 'sp' && tiltWrapperRef.current) {
      tiltWrapperRef.current.style.transform = '';
    }
  }, [activeCard.foilMode]);

  const updateCard = useCallback(
    (id: string, patch: Partial<WSCardData>) => {
      commitState(
        (prev) => ({
          ...prev,
          cards: prev.cards.map((c) =>
            c.id === id
              ? { ...c, ...patch, updatedAt: new Date().toISOString() }
              : c,
          ),
        }),
        { coalesce: true },
      );
    },
    [commitState],
  );

  const updateActiveCard = useCallback(
    (patch: Partial<WSCardData>) => {
      updateCard(activeCardIdRef.current, patch);
    },
    [updateCard],
  );

  const updateArtwork = useCallback(
    (patch: Partial<ArtworkConfig>) => {
      commitState(
        (prev) => {
          const targetId = activeCardIdRef.current;
          return {
            ...prev,
            cards: prev.cards.map((c) =>
              c.id === targetId
                ? {
                    ...c,
                    artwork: { ...c.artwork, ...patch },
                    updatedAt: new Date().toISOString(),
                  }
                : c,
            ),
          };
        },
        { coalesce: true },
      );
    },
    [commitState],
  );

  // Support clipboard image paste (Card Maker mode only, disabled while crop modal is open)
  useEffect(() => {
    const handlePaste = async (e: ClipboardEvent) => {
      if (workspaceModeRef.current !== 'maker' || cropOpenRef.current) return;
      const items = e.clipboardData?.items;
      if (!items) return;
      for (const item of Array.from(items)) {
        if (item.type.startsWith('image/')) {
          const file = item.getAsFile();
          if (file) {
            e.preventDefault();
            const targetCardId = activeCardIdRef.current;
            try {
              const url = await uploadStudioImage(file);
              updateCard(targetCardId, {
                artwork: {
                  fileUrl: url,
                  x: 0,
                  y: 0,
                  scale: 1,
                  rotation: 0,
                  flipX: false,
                  crop: undefined,
                },
              });
              showToast('已从剪贴板导入背景立绘');
            } catch (err) {
              console.error('Clipboard image upload failed:', err);
              showToast(err instanceof Error ? err.message : '导入剪贴板立绘失败');
            }
            break;
          }
        }
      }
    };
    window.addEventListener('paste', handlePaste);
    return () => window.removeEventListener('paste', handlePaste);
  }, [updateCard, showToast]);

  const handleStageDrop = useCallback(
    async (e: DragEvent<HTMLDivElement>) => {
      e.preventDefault();
      setDragOverStage(false);
      if (cropOpenRef.current) return;
      const file = e.dataTransfer.files?.[0];
      if (!file || !file.type.startsWith('image/')) return;
      const targetCardId = activeCardIdRef.current;
      try {
        const url = await uploadStudioImage(file);
        updateCard(targetCardId, {
          artwork: {
            fileUrl: url,
            x: 0,
            y: 0,
            scale: 1,
            rotation: 0,
            flipX: false,
            crop: undefined,
          },
        });
        showToast('已导入拖拽立绘图片');
      } catch (err) {
        console.error('Drop image upload failed:', err);
        showToast(err instanceof Error ? err.message : '导入拖拽图片失败');
      }
    },
    [updateCard, showToast],
  );

  const handleCreateCard = useCallback(
    (explicitPresetId?: string) => {
      const targetPreset = explicitPresetId
        ? latestStateRef.current.presets.find((p) => p.id === explicitPresetId)
        : undefined;
      commitState((prev) => {
        const preset = explicitPresetId
          ? prev.presets.find((p) => p.id === explicitPresetId)
          : undefined;
        const newCard = buildCardFromPreset(prev.cards, preset);
        return {
          ...prev,
          cards: [...prev.cards, newCard],
          activeCardId: newCard.id,
          ...(preset ? { activePresetId: preset.id } : {}),
        };
      });
      if (targetPreset) {
        showToast(`已在「${targetPreset.name}」文件夹下新建卡片`);
      }
    },
    [commitState, showToast],
  );

  const handleDuplicateCard = useCallback(
    (id: string) => {
      commitState((prev) => {
        const source = prev.cards.find((c) => c.id === id);
        if (!source) return prev;
        const copy: WSCardData = {
          ...source,
          id: generateId('card'),
          name: `${source.name || '未命名'} (副本)`,
          artwork: {
            ...source.artwork,
            crop: source.artwork.crop ? { ...source.artwork.crop } : undefined,
          },
          traits: [...source.traits],
          signature: source.signature ? { ...source.signature } : undefined,
          updatedAt: new Date().toISOString(),
        };
        return {
          ...prev,
          cards: [...prev.cards, copy],
          activeCardId: copy.id,
        };
      });
    },
    [commitState],
  );

  const handleDeleteCard = useCallback(
    (id: string) => {
      const cur = latestStateRef.current;
      if (cur.cards.length <= 1) return;
      const targetCard = cur.cards.find((c) => c.id === id);
      if (!targetCard) return;
      const cardLabel = targetCard.name.trim() || targetCard.cardNumber || '未命名卡片';
      const affectedDeckCount = cur.decks.filter((deck) =>
        deck.entries.some((entry) => entry.cardId === id),
      ).length;
      commitState((prev) => {
        if (prev.cards.length <= 1) return prev;
        const remaining = prev.cards.filter((c) => c.id !== id);
        const nextActive =
          prev.activeCardId === id ? remaining[0].id : prev.activeCardId;
        const now = new Date().toISOString();
        const nextDecks = prev.decks.map((deck) => {
          const filtered = deck.entries.filter((entry) => entry.cardId !== id);
          return filtered.length === deck.entries.length
            ? deck
            : { ...deck, entries: filtered, updatedAt: now };
        });
        return {
          ...prev,
          cards: remaining,
          activeCardId: nextActive,
          decks: nextDecks,
        };
      });
      if (affectedDeckCount > 0) {
        showToast(
          `已删除卡片「${cardLabel}」，并从 ${affectedDeckCount} 套卡组移除（可 Ctrl+Z 撤销）`,
        );
      } else {
        showToast(`已删除卡片「${cardLabel}」（可 Ctrl+Z 撤销）`);
      }
    },
    [commitState, showToast],
  );

  const handleSelectDeck = useCallback(
    (id: string) => {
      commitState((prev) => ({ ...prev, activeDeckId: id }), { recordHistory: false });
    },
    [commitState],
  );

  const handleCreateDeck = useCallback(() => {
    const createdName = nextDefaultDeckName(latestStateRef.current.decks);
    commitState((prev) => {
      const now = new Date().toISOString();
      const deck: WSDeck = {
        id: generateId('deck'),
        name: nextDefaultDeckName(prev.decks),
        entries: [],
        createdAt: now,
        updatedAt: now,
      };
      return {
        ...prev,
        decks: [...prev.decks, deck],
        activeDeckId: deck.id,
      };
    });
    showToast(`已新建「${createdName}」`);
  }, [commitState, showToast]);

  const handleRenameDeck = useCallback(
    (id: string, name: string) => {
      const trimmed = name.trim();
      if (!trimmed) return;
      commitState((prev) => ({
        ...prev,
        decks: prev.decks.map((deck) =>
          deck.id === id
            ? { ...deck, name: trimmed, updatedAt: new Date().toISOString() }
            : deck,
        ),
      }));
    },
    [commitState],
  );

  const handleDuplicateDeck = useCallback(
    (id: string) => {
      const source = latestStateRef.current.decks.find((d) => d.id === id);
      if (!source) return;
      commitState((prev) => {
        const live = prev.decks.find((d) => d.id === id);
        if (!live) return prev;
        const now = new Date().toISOString();
        const copy: WSDeck = {
          id: generateId('deck'),
          name: `${live.name} (副本)`,
          entries: live.entries.map((entry) => ({ ...entry })),
          createdAt: now,
          updatedAt: now,
        };
        return {
          ...prev,
          decks: [...prev.decks, copy],
          activeDeckId: copy.id,
        };
      });
      showToast(`已复制卡组「${source.name}」`);
    },
    [commitState, showToast],
  );

  const handleDeleteDeck = useCallback(
    (id: string) => {
      const target = latestStateRef.current.decks.find((d) => d.id === id);
      if (!target) return;
      commitState((prev) => {
        const remaining = prev.decks.filter((d) => d.id !== id);
        const nextActiveDeckId =
          prev.activeDeckId === id ? (remaining[0]?.id ?? '') : prev.activeDeckId;
        return {
          ...prev,
          decks: remaining,
          activeDeckId: nextActiveDeckId,
        };
      });
      showToast(`已删除卡组「${target.name}」（可 Ctrl+Z 撤销）`);
    },
    [commitState, showToast],
  );

  const handleAddCardToDeck = useCallback(
    (cardId: string) => {
      const cur = latestStateRef.current;
      const targetDeck =
        cur.decks.find((d) => d.id === cur.activeDeckId) ?? cur.decks[0] ?? null;
      if (!targetDeck) {
        showToast('请先点击「新建第一套卡组」创建卡组');
        return;
      }
      const cardMap = buildCardMap(cur.cards);
      const card = cardMap.get(cardId);
      if (!card) return;
      const check = canAddCardToDeck(targetDeck, card, cardMap);
      if (!check.allowed) {
        if (check.reason) showToast(check.reason);
        return;
      }
      commitState((prev) => {
        const deck = prev.decks.find((d) => d.id === prev.activeDeckId) ?? prev.decks[0];
        if (!deck) return prev;
        const map = buildCardMap(prev.cards);
        const liveCard = map.get(cardId);
        if (!liveCard) return prev;
        const liveCheck = canAddCardToDeck(deck, liveCard, map);
        if (!liveCheck.allowed) return prev;
        return {
          ...prev,
          activeDeckId: deck.id,
          decks: prev.decks.map((d) =>
            d.id === deck.id
              ? {
                  ...d,
                  entries: addCardToDeckEntries(d.entries, cardId),
                  updatedAt: new Date().toISOString(),
                }
              : d,
          ),
        };
      });
    },
    [commitState, showToast],
  );

  const handleRemoveCardFromDeck = useCallback(
    (cardId: string) => {
      commitState((prev) => {
        const deck = prev.decks.find((d) => d.id === prev.activeDeckId) ?? prev.decks[0];
        if (!deck) return prev;
        const nextEntries = removeCardFromDeckEntries(deck.entries, cardId);
        if (nextEntries === deck.entries) return prev;
        return {
          ...prev,
          decks: prev.decks.map((d) =>
            d.id === deck.id
              ? { ...d, entries: nextEntries, updatedAt: new Date().toISOString() }
              : d,
          ),
        };
      });
    },
    [commitState],
  );

  const handleSortDeck = useCallback(() => {
    commitState((prev) => {
      const deck = prev.decks.find((d) => d.id === prev.activeDeckId) ?? prev.decks[0];
      if (!deck || deck.entries.length <= 1) return prev;
      const map = buildCardMap(prev.cards);
      return {
        ...prev,
        decks: prev.decks.map((d) =>
          d.id === deck.id
            ? {
                ...d,
                entries: sortDeckEntries(d.entries, map),
                updatedAt: new Date().toISOString(),
              }
            : d,
        ),
      };
    });
    showToast('已按等级 / 种类 / 颜色 / 费用自动排序');
  }, [commitState, showToast]);

  const handleClearDeck = useCallback(() => {
    commitState((prev) => {
      const deck = prev.decks.find((d) => d.id === prev.activeDeckId) ?? prev.decks[0];
      if (!deck || deck.entries.length === 0) return prev;
      return {
        ...prev,
        decks: prev.decks.map((d) =>
          d.id === deck.id
            ? { ...d, entries: [], updatedAt: new Date().toISOString() }
            : d,
        ),
      };
    });
    showToast('已清空当前卡组（可 Ctrl+Z 撤销）');
  }, [commitState, showToast]);

  const handleEditCardInMaker = useCallback(
    (cardId: string) => {
      commitState((prev) => ({ ...prev, activeCardId: cardId }), { recordHistory: false });
      setWorkspaceMode('maker');
    },
    [commitState],
  );

  const handleCancelExportDeckZip = useCallback(() => {
    deckZipAbortRef.current?.abort();
  }, []);

  const handleExportBuiltDeckSheet = useCallback(async () => {
    if (exportingDeckZip) return;
    const curState = latestStateRef.current;
    const targetDeck =
      curState.decks.find((d) => d.id === curState.activeDeckId) ?? curState.decks[0] ?? null;
    if (!targetDeck || targetDeck.entries.length === 0) {
      showToast('当前卡组暂无卡片可导出');
      return;
    }
    const cardMap = buildCardMap(curState.cards);
    const totalCards = targetDeck.entries.reduce(
      (sum, entry) => sum + (cardMap.has(entry.cardId) ? entry.count : 0),
      0,
    );
    if (totalCards === 0) {
      showToast('当前卡组暂无有效卡片可导出');
      return;
    }

    const controller = new AbortController();
    deckZipAbortRef.current = controller;
    setExportingDeckZip('准备总览图...');
    try {
      const { exportBuiltDeckSheetPng } = await loadExporterModule();
      const defaultDir = curState.defaultExportDir;
      const outcome = await exportBuiltDeckSheetPng(
        targetDeck,
        cardMap,
        (cur, total, label) => {
          setExportingDeckZip(`渲染 ${cur}/${total} (${label})`);
        },
        controller.signal,
        {
          defaultDir,
          directSave: Boolean(defaultDir),
        },
      );
      if (outcome.saved) {
        showToast('已保存至目标文件夹', outcome.filePath);
      }
    } catch (err) {
      const mod = await loadExporterModule().catch(() => null);
      if (mod?.isExportAbortedError(err)) {
        showToast('已取消卡表总览大图导出');
      } else {
        console.error(err);
        showToast('导出卡表总览大图失败，请检查图片资源是否加载完毕');
      }
    } finally {
      if (deckZipAbortRef.current === controller) {
        deckZipAbortRef.current = null;
      }
      setExportingDeckZip(null);
    }
  }, [exportingDeckZip, showToast]);

  const handleExportBuiltDeckZip = useCallback(
    async (mode: BuiltDeckExportMode) => {
      if (exportingDeckZip) return;
      const curState = latestStateRef.current;
      const targetDeck =
        curState.decks.find((d) => d.id === curState.activeDeckId) ?? curState.decks[0] ?? null;
      if (!targetDeck || targetDeck.entries.length === 0) {
        showToast('当前卡组暂无卡片可导出');
        return;
      }
      const cardMap = buildCardMap(curState.cards);
      const totalCards = targetDeck.entries.reduce(
        (sum, entry) => sum + (cardMap.has(entry.cardId) ? entry.count : 0),
        0,
      );
      if (totalCards === 0) {
        showToast('当前卡组暂无有效卡片可导出');
        return;
      }

      const controller = new AbortController();
      deckZipAbortRef.current = controller;
      setExportingDeckZip('准备中...');
      try {
        const { exportBuiltDeckZip } = await loadExporterModule();
        const defaultDir = curState.defaultExportDir;
        const outcome = await exportBuiltDeckZip(
          targetDeck,
          cardMap,
          mode,
          DEFAULT_EXPORT_SCALE,
          (cur, total, label) => {
            setExportingDeckZip(`渲染 ${cur}/${total} (${label})`);
          },
          controller.signal,
          {
            defaultDir,
            directSave: Boolean(defaultDir),
          },
        );
        if (outcome.saved) {
          showToast(
            mode === 'unique'
              ? `已导出「${targetDeck.name}」按卡种 ZIP（共 ${totalCards} 张）`
              : `已导出「${targetDeck.name}」完整 ${totalCards} 张卡图 ZIP`,
            outcome.filePath,
          );
        }
      } catch (err) {
        const mod = await loadExporterModule().catch(() => null);
        if (mod?.isExportAbortedError(err)) {
          showToast('已取消卡组 ZIP 导出');
        } else {
          console.error(err);
          showToast('导出卡组 ZIP 失败，请检查图片资源是否加载完毕');
        }
      } finally {
        if (deckZipAbortRef.current === controller) {
          deckZipAbortRef.current = null;
        }
        setExportingDeckZip(null);
      }
    },
    [exportingDeckZip, showToast],
  );

  const handleApplyPresetToCard = useCallback(
    (preset: WSSetPreset) => {
      commitState((prev) => {
        const targetId = activeCardIdRef.current;
        const cur = prev.cards.find((c) => c.id === targetId);
        if (!cur) return prev;
        const suffix = cur.cardNumber.includes('-')
          ? cur.cardNumber.split('-').slice(1).join('-')
          : '001';
        return {
          ...prev,
          cards: prev.cards.map((c) =>
            c.id === targetId
              ? {
                  ...c,
                  presetId: preset.id,
                  side: preset.side,
                  cardNumber: `${preset.setCode}-${suffix}`,
                  copyright: preset.copyright,
                  spCopyrightWidth: preset.spCopyrightWidth,
                  logoUrl: preset.logoUrl,
                  logoOffsetX: preset.logoOffsetX ?? 0,
                  logoOffsetY: preset.logoOffsetY ?? 0,
                  logoScale: preset.logoScale ?? 1,
                  cxLogoPosition: preset.cxLogoPosition ?? 'right',
                  updatedAt: new Date().toISOString(),
                }
              : c,
          ),
        };
      });
      showToast(`已将「${preset.name}」配置应用到当前卡片`);
    },
    [commitState, showToast],
  );

  const handleSyncPresetToAllCards = useCallback(
    (preset: WSSetPreset) => {
      const targetCount = latestStateRef.current.cards.filter(
        (c) => c.presetId === preset.id,
      ).length;
      if (targetCount === 0) {
        showToast('该系列下暂无已关联卡片');
        return;
      }
      commitState((prev) => {
        let changed = false;
        const nextCards = prev.cards.map((c) => {
          if (c.presetId !== preset.id) return c;
          changed = true;
          const suffix = c.cardNumber.includes('-')
            ? c.cardNumber.split('-').slice(1).join('-')
            : '001';
          return {
            ...c,
            side: preset.side,
            cardNumber: `${preset.setCode}-${suffix}`,
            copyright: preset.copyright,
            spCopyrightWidth: preset.spCopyrightWidth,
            logoUrl: preset.logoUrl,
            logoOffsetX: preset.logoOffsetX ?? 0,
            logoOffsetY: preset.logoOffsetY ?? 0,
            logoScale: preset.logoScale ?? 1,
            cxLogoPosition: preset.cxLogoPosition ?? 'right',
            updatedAt: new Date().toISOString(),
          };
        });
        return changed ? { ...prev, cards: nextCards } : prev;
      });
      showToast(`已将「${preset.name}」同步至本系列 ${targetCount} 张卡片`);
    },
    [commitState, showToast],
  );

  const handleRenumberSeries = useCallback(
    (preset: WSSetPreset) => {
      const preview = renumberSeriesCards(latestStateRef.current.cards, preset);
      if (preview.totalCount === 0) {
        showToast('该系列下暂无已关联卡片');
        return;
      }
      if (preview.changedCount === 0 && !preview.reordered) {
        showToast(`「${preset.name}」编号与顺序已符合 WS 规范`);
        return;
      }
      commitState((prev) => {
        const next = renumberSeriesCards(prev.cards, preset);
        if (next.changedCount === 0 && !next.reordered) return prev;
        return { ...prev, cards: next.cards };
      });
      const inheritNote =
        preview.inheritedCount > 0 ? `，含 ${preview.inheritedCount} 张高罕承接` : '';
      showToast(
        `已为「${preset.name}」规范编号 ${preview.totalCount} 张卡${inheritNote}（可 Ctrl+Z 撤销）`,
      );
    },
    [commitState, showToast],
  );

  const runExportPng = useCallback(
    async (forceDialog: boolean) => {
      const curState = latestStateRef.current;
      const cardToExport =
        curState.cards.find((c) => c.id === curState.activeCardId) ?? curState.cards[0];
      if (!cardToExport || exportingPng) return;
      setExportingPng(true);
      try {
        const { exportSingleCardPng } = await loadExporterModule();
        const defaultDir = curState.defaultExportDir;
        const outcome = await exportSingleCardPng(cardToExport, DEFAULT_EXPORT_SCALE, {
          defaultDir,
          directSave: !forceDialog && Boolean(defaultDir),
        });
        if (outcome.saved) {
          showToast('已保存至目标文件夹', outcome.filePath);
        }
      } catch (err) {
        console.error(err);
        showToast('导出失败，请检查图片资源是否加载完毕');
      } finally {
        setExportingPng(false);
      }
    },
    [exportingPng, showToast],
  );

  const handleExportPng = useCallback(() => {
    void runExportPng(false);
  }, [runExportPng]);

  const handleCancelExportZip = useCallback(() => {
    zipAbortRef.current?.abort();
  }, []);

  const handleExportZip = useCallback(async () => {
    if (exportingBatch) return;
    const controller = new AbortController();
    zipAbortRef.current = controller;
    const curState = latestStateRef.current;
    const cardsToExport = curState.cards;
    setExportingBatch('zip: 准备中...');
    try {
      const { exportDeckZip } = await loadExporterModule();
      const defaultDir = curState.defaultExportDir;
      const outcome = await exportDeckZip(
        cardsToExport,
        DEFAULT_EXPORT_SCALE,
        (cur, total, label) => {
          setExportingBatch(`zip: 渲染 ${cur}/${total} (${label})`);
        },
        controller.signal,
        {
          defaultDir,
          directSave: Boolean(defaultDir),
        },
      );
      if (outcome.saved) {
        showToast(`已导出 ${cardsToExport.length} 张卡图 ZIP`, outcome.filePath);
      }
    } catch (err) {
      const mod = await loadExporterModule().catch(() => null);
      if (mod?.isExportAbortedError(err)) {
        showToast('已取消批量 ZIP 导出');
      } else {
        console.error(err);
        showToast('批量 ZIP 导出失败');
      }
    } finally {
      if (zipAbortRef.current === controller) {
        zipAbortRef.current = null;
      }
      setExportingBatch(null);
    }
  }, [exportingBatch, showToast]);

  const handleExportJson = useCallback(async () => {
    const cur = latestStateRef.current;
    const dateStamp = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    try {
      showToast('正在打包工程 JSON（内联图片资源）...');
      const portable = await inlineStudioImagesForExport(cur);
      const json = JSON.stringify(portable, null, 2);
      const blob = new Blob([json], { type: 'application/json' });
      const outcome = await saveBlobFile(blob, `ws-studio-backup-${dateStamp}.json`, {
        filters: [{ name: '工程 JSON 文件', extensions: ['json'] }],
        defaultDir: cur.defaultExportDir,
        directSave: false,
      });
      if (outcome.saved) {
        showToast(`已导出完整工程 JSON（共 ${cur.cards.length} 张卡片）`, outcome.filePath);
      }
    } catch (err) {
      console.error(err);
      showToast('导出工程 JSON 失败');
    }
  }, [showToast]);

  const handleImportJson = useCallback(
    async (file: File) => {
      try {
        const text = await file.text();
        const parsed = JSON.parse(text) as Partial<StudioState> | null;
        if (!parsed || !Array.isArray(parsed.cards) || parsed.cards.length === 0) {
          showToast('无效的工程 JSON：未包含卡片数据');
          return;
        }
        const sanitized = sanitizeStudioState(parsed);
        const imported = await rehydrateImportedStudioImages(sanitized);
        commitState((prev) => ({
          ...imported,
          defaultExportDir: prev.defaultExportDir,
        }));
        showToast(`已导入工程（共 ${imported.cards.length} 张卡片）`);
      } catch (err) {
        console.error(err);
        showToast('导入工程 JSON 失败，请检查文件格式');
      }
    },
    [commitState, showToast],
  );

  const handleSelectDefaultExportDir = useCallback(async () => {
    const chosen = await selectExportDirectory(latestStateRef.current.defaultExportDir);
    if (!chosen) return;
    commitState(
      (prev) => ({ ...prev, defaultExportDir: chosen }),
      { recordHistory: false },
    );
    showToast(`默认导出文件夹已设为：${getFolderLeaf(chosen)}`);
  }, [commitState, showToast]);

  const handleClearDefaultExportDir = useCallback(() => {
    commitState(
      (prev) => ({ ...prev, defaultExportDir: undefined }),
      { recordHistory: false },
    );
    showToast('已清除默认导出文件夹，导出时将询问保存位置');
  }, [commitState, showToast]);

  const handleToggleTheme = useCallback(() => {
    commitState(
      (prev) => ({
        ...prev,
        theme: prev.theme === 'light' ? 'dark' : 'light',
      }),
      { recordHistory: false },
    );
  }, [commitState]);

  const handleResetArtwork = useCallback(() => {
    updateArtwork({
      x: 0,
      y: 0,
      scale: 1,
      rotation: 0,
      flipX: false,
      crop: undefined,
    });
  }, [updateArtwork]);

  const handleFlipArtwork = useCallback(() => {
    commitState((prev) => {
      const targetId = activeCardIdRef.current;
      return {
        ...prev,
        cards: prev.cards.map((c) =>
          c.id === targetId
            ? {
                ...c,
                artwork: { ...c.artwork, flipX: !c.artwork.flipX },
                updatedAt: new Date().toISOString(),
              }
            : c,
        ),
      };
    });
  }, [commitState]);

  const handleOpenCropModal = useCallback(() => setCropOpen(true), []);
  const handleCloseCropModal = useCallback(() => setCropOpen(false), []);
  const handleConfirmCrop = useCallback(
    (crop: ArtworkConfig['crop']) => updateArtwork({ crop }),
    [updateArtwork],
  );

  const handleSelectCard = useCallback(
    (id: string) => {
      commitState((prev) => ({ ...prev, activeCardId: id }), { recordHistory: false });
    },
    [commitState],
  );

  const handleSelectPreset = useCallback(
    (id: string) => {
      commitState((prev) => ({ ...prev, activePresetId: id }), { recordHistory: false });
    },
    [commitState],
  );

  const handleCreatePreset = useCallback(
    (preset: WSSetPreset) => {
      commitState((prev) => ({
        ...prev,
        presets: [...prev.presets, preset],
        activePresetId: preset.id,
      }));
    },
    [commitState],
  );

  const handleUpdatePreset = useCallback(
    (id: string, patch: Partial<WSSetPreset>, syncLogoToCards = false) => {
      commitState(
        (prev) => {
          const nextPresets = prev.presets.map((p) =>
            p.id === id ? { ...p, ...patch } : p,
          );
          if (!syncLogoToCards) {
            return { ...prev, presets: nextPresets };
          }
          const logoCardPatch: Partial<WSCardData> = {};
          if ('logoUrl' in patch) logoCardPatch.logoUrl = patch.logoUrl;
          if ('logoOffsetX' in patch) logoCardPatch.logoOffsetX = patch.logoOffsetX;
          if ('logoOffsetY' in patch) logoCardPatch.logoOffsetY = patch.logoOffsetY;
          if ('logoScale' in patch) logoCardPatch.logoScale = patch.logoScale;
          if ('cxLogoPosition' in patch) logoCardPatch.cxLogoPosition = patch.cxLogoPosition;
          if ('spCopyrightWidth' in patch) logoCardPatch.spCopyrightWidth = patch.spCopyrightWidth;

          const nextCards = prev.cards.map((c) =>
            c.presetId === id
              ? { ...c, ...logoCardPatch, updatedAt: new Date().toISOString() }
              : c,
          );
          return {
            ...prev,
            presets: nextPresets,
            cards: nextCards,
          };
        },
        { coalesce: true },
      );
    },
    [commitState],
  );

  const handleDeletePreset = useCallback(
    (id: string) => {
      const target = latestStateRef.current.presets.find((p) => p.id === id);
      if (!target) return;
      commitState((prev) => {
        if (!prev.presets.some((p) => p.id === id)) return prev;
        const remaining = prev.presets.filter((p) => p.id !== id);
        const nextActivePresetId =
          prev.activePresetId === id ? (remaining[0]?.id ?? '') : prev.activePresetId;
        const nextCards = prev.cards.map((c) =>
          c.presetId === id ? { ...c, presetId: undefined } : c,
        );
        return {
          ...prev,
          presets: remaining,
          activePresetId: nextActivePresetId,
          cards: nextCards,
        };
      });
      showToast(`已删除预设「${target.name}」（可 Ctrl+Z 撤销）`);
    },
    [commitState, showToast],
  );

  // Compute responsive fitScale + manual zoom override
  const isClimax = activeCard.cardType === 'CX';
  const logicalW = isClimax ? LANDSCAPE_WIDTH : PORTRAIT_WIDTH;
  const logicalH = isClimax ? LANDSCAPE_HEIGHT : PORTRAIT_HEIGHT;
  const availW = Math.max(240, stageSize.width - 56);
  const availH = Math.max(240, stageSize.height - 56);
  const fitScale = Math.min(availW / logicalW, availH / logicalH, 0.92);
  const displayScale = zoomMode === 'fit' ? fitScale : zoomMode;

  const handleZoomIn = useCallback(() => {
    setZoomMode((prev) => {
      const current = prev === 'fit' ? fitScale : prev;
      return Math.min(MAX_ZOOM, Math.round((current + ZOOM_STEP) * 100) / 100);
    });
  }, [fitScale]);

  const handleZoomOut = useCallback(() => {
    setZoomMode((prev) => {
      const current = prev === 'fit' ? fitScale : prev;
      return Math.max(MIN_ZOOM, Math.round((current - ZOOM_STEP) * 100) / 100);
    });
  }, [fitScale]);

  const handleZoomReset = useCallback(() => {
    const el = stageRef.current;
    if (el) {
      const rect = el.getBoundingClientRect();
      setStageSize({
        width: Math.max(260, rect.width),
        height: Math.max(300, rect.height),
      });
      el.scrollTo({ top: 0, left: 0 });
    }
    setZoomMode((prev) => {
      if (prev !== 'fit') return 'fit';
      // Already in fit mode: toggle cleanly to 100% (or 80% if fitScale is already ~100%)
      return fitScale >= 0.96 ? 0.8 : 1;
    });
  }, [fitScale]);

  const handleToggleLeftPanel = useCallback(() => setLeftPanelOpen((v) => !v), []);
  const handleToggleRightPanel = useCallback(() => setRightPanelOpen((v) => !v), []);

  // Desktop Studio keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (cropOpenRef.current) return;
      if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
      const isTextInput = isEditableTextTarget(e.target);
      const key = e.key.toLowerCase();
      const inMaker = workspaceModeRef.current === 'maker';

      if (inMaker) {
        if (key === '1') {
          e.preventDefault();
          setLeftPanelOpen((v) => !v);
          return;
        }
        if (key === '2') {
          e.preventDefault();
          setRightPanelOpen((v) => !v);
          return;
        }
        if (key === 'e') {
          e.preventDefault();
          void runExportPng(false);
          return;
        }
        if (key === 'n' && !isTextInput) {
          e.preventDefault();
          const curCard = latestStateRef.current.cards.find(
            (c) => c.id === activeCardIdRef.current,
          );
          handleCreateCard(curCard?.presetId);
          return;
        }
        if (key === '0' && !isTextInput) {
          e.preventDefault();
          setZoomMode('fit');
          return;
        }
        if ((key === '=' || key === '+') && !isTextInput) {
          e.preventDefault();
          handleZoomIn();
          return;
        }
        if (key === '-' && !isTextInput) {
          e.preventDefault();
          handleZoomOut();
          return;
        }
      }
      if (isTextInput) return;

      if (key === 'z' && !e.shiftKey) {
        e.preventDefault();
        handleUndo();
      } else if ((key === 'z' && e.shiftKey) || key === 'y') {
        e.preventDefault();
        handleRedo();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleUndo, handleRedo, runExportPng, handleCreateCard, handleZoomIn, handleZoomOut]);

  const isSpTiltActive = activeCard.foilMode === 'sp';

  const handleStageMouseMove = useCallback(
    (e: MouseEvent<HTMLDivElement>) => {
      if (!isSpTiltActive) return;
      const rect = e.currentTarget.getBoundingClientRect();
      const nx = Math.max(-1, Math.min(1, ((e.clientX - rect.left) / rect.width - 0.5) * 2));
      const ny = Math.max(-1, Math.min(1, ((e.clientY - rect.top) / rect.height - 0.5) * 2));
      if (tiltRafRef.current !== null) {
        cancelAnimationFrame(tiltRafRef.current);
      }
      tiltRafRef.current = requestAnimationFrame(() => {
        tiltRafRef.current = null;
        if (tiltWrapperRef.current) {
          tiltWrapperRef.current.style.transform = `perspective(1200px) rotateY(${(nx * 4).toFixed(2)}deg) rotateX(${(-ny * 4).toFixed(2)}deg)`;
        }
      });
    },
    [isSpTiltActive],
  );

  const handleStageMouseLeave = useCallback(() => {
    if (tiltRafRef.current !== null) {
      cancelAnimationFrame(tiltRafRef.current);
      tiltRafRef.current = null;
    }
    if (tiltWrapperRef.current) {
      tiltWrapperRef.current.style.transform = '';
    }
  }, []);

  const syncLabel =
    syncStatus === 'server'
      ? '已自动保存'
      : syncStatus === 'saving'
        ? '保存中...'
        : syncStatus === 'error'
          ? '保存失败'
          : '本地缓存';

  const isDesktop = isElectronDesktop();

  const activeCardPreset = useMemo(() => {
    if (activeCard.presetId) {
      return state.presets.find((p) => p.id === activeCard.presetId);
    }
    return state.presets.find((p) => p.id === state.activePresetId) ?? state.presets[0];
  }, [activeCard.presetId, state.presets, state.activePresetId]);

  return (
    <div className="h-screen w-screen overflow-hidden flex flex-col bg-[var(--sp-stage-bg)] text-[var(--sp-text-primary)]">
      {/* Unified 44px Desktop Title & Toolbar */}
      <StudioToolbar
        workspaceMode={workspaceMode}
        onWorkspaceModeChange={setWorkspaceMode}
        theme={state.theme}
        leftPanelOpen={leftPanelOpen}
        rightPanelOpen={rightPanelOpen}
        canUndo={canUndo}
        canRedo={canRedo}
        zoomPercent={Math.round(displayScale * 100)}
        isFitZoom={zoomMode === 'fit'}
        hasArtwork={Boolean(activeCard.artwork.fileUrl)}
        flipX={activeCard.artwork.flipX}
        exportingPng={exportingPng}
        defaultExportDir={state.defaultExportDir}
        decks={state.decks}
        activeDeck={activeDeck}
        deckSummary={activeDeckSummary}
        exportingDeckZip={exportingDeckZip}
        onToggleLeftPanel={handleToggleLeftPanel}
        onToggleRightPanel={handleToggleRightPanel}
        onUndo={handleUndo}
        onRedo={handleRedo}
        onZoomIn={handleZoomIn}
        onZoomOut={handleZoomOut}
        onZoomReset={handleZoomReset}
        onOpenCropModal={handleOpenCropModal}
        onFlipArtwork={handleFlipArtwork}
        onResetArtwork={handleResetArtwork}
        onToggleTheme={handleToggleTheme}
        onPrepareExport={handlePrepareExport}
        onExportPng={handleExportPng}
        onSelectDefaultExportDir={handleSelectDefaultExportDir}
        onClearDefaultExportDir={handleClearDefaultExportDir}
        onSelectDeck={handleSelectDeck}
        onCreateDeck={handleCreateDeck}
        onRenameDeck={handleRenameDeck}
        onDuplicateDeck={handleDuplicateDeck}
        onDeleteDeck={handleDeleteDeck}
        onExportBuiltDeckSheet={handleExportBuiltDeckSheet}
        onExportBuiltDeckZip={handleExportBuiltDeckZip}
        onCancelExportDeckZip={handleCancelExportDeckZip}
      />

      {/* Workspace Body: Card Maker OR Deck Builder */}
      {workspaceMode === 'deck' ? (
        <DeckBuilderWorkspace
          cards={state.cards}
          presets={state.presets}
          activeDeck={activeDeck}
          onCreateDeck={handleCreateDeck}
          onAddCardToDeck={handleAddCardToDeck}
          onRemoveCardFromDeck={handleRemoveCardFromDeck}
          onSortDeck={handleSortDeck}
          onClearDeck={handleClearDeck}
          onEditCardInMaker={handleEditCardInMaker}
          onUpdateCard={updateCard}
        />
      ) : (
        <div className="flex-1 min-h-0 flex overflow-hidden">
          {leftPanelOpen && (
            <StudioSidebar
              cards={state.cards}
              activeCardId={activeCard.id}
              presets={state.presets}
              activePresetId={state.activePresetId}
              exportingBatch={exportingBatch}
              onSelectCard={handleSelectCard}
              onCreateCard={handleCreateCard}
              onDuplicateCard={handleDuplicateCard}
              onDeleteCard={handleDeleteCard}
              onSelectPreset={handleSelectPreset}
              onCreatePreset={handleCreatePreset}
              onUpdatePreset={handleUpdatePreset}
              onDeletePreset={handleDeletePreset}
              onApplyPresetToCard={handleApplyPresetToCard}
              onSyncPresetToAllCards={handleSyncPresetToAllCards}
              onRenumberSeries={handleRenumberSeries}
              onPrepareExport={handlePrepareExport}
              onExportZip={handleExportZip}
              onCancelExportZip={handleCancelExportZip}
              onExportJson={handleExportJson}
              onImportJson={handleImportJson}
              onNotice={showToast}
            />
          )}

          {/* Center Stage + Slim Status Bar */}
          <div className="flex-1 min-w-0 h-full flex flex-col overflow-hidden">
            <main
              ref={stageRef}
              onDragOver={(e) => {
                e.preventDefault();
                setDragOverStage(true);
              }}
              onDragLeave={() => setDragOverStage(false)}
              onDrop={handleStageDrop}
              onMouseMove={handleStageMouseMove}
              onMouseLeave={handleStageMouseLeave}
              className="sp-stage relative flex-1 min-h-0 flex overflow-auto p-7 sp-scroll select-none"
            >
              <div
                ref={tiltWrapperRef}
                className="m-auto shrink-0 transition-transform duration-200 ease-out"
                style={{
                  borderRadius: Math.round(34 * displayScale),
                  boxShadow: 'var(--sp-card-shadow)',
                }}
              >
                <WSCardCanvas
                  card={activeCard}
                  displayScale={displayScale}
                  interactive
                  onArtworkChange={updateArtwork}
                />
              </div>

              {dragOverStage && (
                <div className="absolute inset-4 rounded-[16px] border-2 border-dashed border-[var(--sp-accent)] bg-[var(--sp-accent-soft)] flex items-center justify-center pointer-events-none">
                  <span className="px-4 py-2 rounded-[10px] bg-[var(--sp-accent)] text-[var(--sp-accent-fg)] text-[13px] font-semibold shadow-md">
                    松开鼠标导入背景立绘
                  </span>
                </div>
              )}
            </main>

            {/* Slim 26px Bottom Status Bar (no resolution numbers) */}
            <footer className="sp-statusbar h-[26px] shrink-0 px-3 flex items-center justify-between gap-4 text-[11px] select-none">
              <div className="flex items-center gap-2 min-w-0">
                <span className="inline-flex items-center gap-1.5 shrink-0">
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      syncStatus === 'server'
                        ? 'bg-emerald-500'
                        : syncStatus === 'saving'
                          ? 'bg-amber-400 animate-pulse'
                          : syncStatus === 'error'
                            ? 'bg-red-500'
                            : 'bg-sky-500'
                    }`}
                    aria-hidden="true"
                  />
                  <span>{syncLabel}</span>
                </span>
                {isDesktop && state.defaultExportDir && (
                  <>
                    <span className="opacity-35">·</span>
                    <button
                      type="button"
                      onClick={() => void openExportDirectory(state.defaultExportDir)}
                      title={`点击打开默认导出文件夹：${state.defaultExportDir}`}
                      className="truncate max-w-[240px] text-[var(--sp-text-secondary)] hover:text-[var(--sp-accent)] cursor-pointer"
                    >
                      导出至：{getFolderLeaf(state.defaultExportDir)}
                    </button>
                  </>
                )}
              </div>
              <div className="hidden md:block shrink-0 text-[var(--sp-text-muted)]">
                拖拽立绘移动 · 滚轮缩放 · Ctrl+V 粘贴图片
              </div>
            </footer>
          </div>

          {rightPanelOpen && (
            <StudioInspector
              card={activeCard}
              presetTraits={activeCardPreset?.defaultTraits ?? []}
              presetName={activeCardPreset?.name}
              onChange={updateActiveCard}
              onChangeCard={updateCard}
              onArtworkChange={updateArtwork}
              onOpenCropModal={handleOpenCropModal}
              onFlipArtwork={handleFlipArtwork}
              onResetArtwork={handleResetArtwork}
              onNotice={showToast}
            />
          )}
        </div>
      )}

      {/* Global Toast Overlay (visible in both Card Maker & Deck Builder) */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-8 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2.5 px-3.5 py-2 rounded-[10px] text-[12px] font-medium border border-[var(--sp-border-strong)]"
          style={{
            backgroundColor: 'var(--sp-popover-bg)',
            color: 'var(--sp-text-primary)',
            boxShadow: 'var(--sp-popover-shadow)',
          }}
        >
          <span>{toast.message}</span>
          {toast.filePath && (
            <button
              type="button"
              onClick={() => void showSavedFileInFolder(toast.filePath)}
              className="inline-flex items-center gap-1 text-[11.5px] font-semibold text-[var(--sp-accent)] hover:underline cursor-pointer"
            >
              <FolderOpen className="w-3.5 h-3.5" aria-hidden="true" />
              <span>打开文件夹</span>
            </button>
          )}
        </div>
      )}

      {/* Lazily loaded Non-destructive Free-selection Crop Modal */}
      {workspaceMode === 'maker' && cropOpen && (
        <Suspense fallback={null}>
          <ArtworkCropModal
            open={cropOpen}
            imageUrl={activeCard.artwork.fileUrl}
            initialCrop={activeCard.artwork.crop}
            isClimax={isClimax}
            onClose={handleCloseCropModal}
            onConfirm={handleConfirmCrop}
          />
        </Suspense>
      )}
    </div>
  );
}
