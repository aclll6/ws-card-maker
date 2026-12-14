import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  Copy,
  Crop,
  Download,
  FlipHorizontal2,
  FolderCog,
  FolderOpen,
  Globe,
  Image as ImageIcon,
  Layers,
  LayoutGrid,
  Loader2,
  Minus,
  Moon,
  MoreHorizontal,
  PanelLeft,
  PanelRight,
  Pencil,
  Plus,
  Redo2,
  RotateCcw,
  Square,
  Sun,
  Trash2,
  Undo2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { memo, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useI18n } from '../../i18n';
import type { UILanguage, WSDeck } from '../../types/card';
import {
  isElectronDesktop,
  openExportDirectory,
  openProjectsFolder,
} from '../../utils/desktop';
import type { BuiltDeckExportMode } from '../../utils/exporter';

export type WorkspaceMode = 'maker' | 'deck';

export interface StudioToolbarProps {
  workspaceMode: WorkspaceMode;
  playtestOpen?: boolean;
  onWorkspaceModeChange: (mode: WorkspaceMode) => void;
  theme: 'light' | 'dark';
  leftPanelOpen: boolean;
  rightPanelOpen: boolean;
  canUndo: boolean;
  canRedo: boolean;
  zoomPercent: number;
  isFitZoom: boolean;
  hasArtwork: boolean;
  flipX: boolean;
  exportingPng: boolean;
  defaultExportDir?: string;
  decks: WSDeck[];
  activeDeck: WSDeck | null;
  deckSummary: {
    totalCount: number;
    climaxCount: number;
    isValid: boolean;
  };
  exportingDeckZip: string | null;
  onToggleLeftPanel: () => void;
  onToggleRightPanel: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onZoomReset: () => void;
  onOpenCropModal: () => void;
  onFlipArtwork: () => void;
  onResetArtwork: () => void;
  onToggleTheme: () => void;
  onPrepareExport: () => void;
  onExportPng: () => void;
  onSelectDefaultExportDir: () => void;
  onClearDefaultExportDir: () => void;
  onSelectDeck: (id: string) => void;
  onCreateDeck: () => void;
  onRenameDeck: (id: string, name: string) => void;
  onDuplicateDeck: (id: string) => void;
  onDeleteDeck: (id: string) => void;
  onExportBuiltDeckSheet: () => void;
  onExportBuiltDeckZip: (mode: BuiltDeckExportMode) => void;
  onCancelExportDeckZip: () => void;
}

function getFolderLeaf(dirPath: string): string {
  const clean = dirPath.replace(/[\\/]+$/, '');
  const parts = clean.split(/[\\/]/);
  return parts[parts.length - 1] || dirPath;
}

function positionPopoverRelativeTo(
  btn: HTMLButtonElement | null,
  menu: HTMLDivElement | null,
  fallbackWidth: number,
): void {
  if (!btn || !menu) return;
  const rect = btn.getBoundingClientRect();
  const headerBottom = btn.closest('header')?.getBoundingClientRect().bottom ?? rect.bottom;
  const menuWidth = menu.getBoundingClientRect().width || fallbackWidth;
  const left = Math.max(8, Math.min(window.innerWidth - menuWidth - 8, rect.right - menuWidth));
  menu.style.position = 'fixed';
  menu.style.top = `${Math.round(Math.max(rect.bottom + 8, headerBottom + 4))}px`;
  menu.style.left = `${Math.round(left)}px`;
  menu.style.right = 'auto';
  menu.style.bottom = 'auto';
}

function hidePopoverSafe(el: HTMLDivElement | null): void {
  const menu = el as (HTMLDivElement & { hidePopover?: () => void }) | null;
  if (menu && typeof menu.hidePopover === 'function') {
    try {
      menu.hidePopover();
    } catch {
      // Ignore if already closed
    }
  }
}

export const StudioToolbar = memo(function StudioToolbar({
  workspaceMode,
  playtestOpen = false,
  onWorkspaceModeChange,
  theme,
  leftPanelOpen,
  rightPanelOpen,
  canUndo,
  canRedo,
  zoomPercent,
  isFitZoom,
  hasArtwork,
  flipX,
  exportingPng,
  defaultExportDir,
  decks,
  activeDeck,
  deckSummary,
  exportingDeckZip,
  onToggleLeftPanel,
  onToggleRightPanel,
  onUndo,
  onRedo,
  onZoomIn,
  onZoomOut,
  onZoomReset,
  onOpenCropModal,
  onFlipArtwork,
  onResetArtwork,
  onToggleTheme,
  onPrepareExport,
  onExportPng,
  onSelectDefaultExportDir,
  onClearDefaultExportDir,
  onSelectDeck,
  onCreateDeck,
  onRenameDeck,
  onDuplicateDeck,
  onDeleteDeck,
  onExportBuiltDeckSheet,
  onExportBuiltDeckZip,
  onCancelExportDeckZip,
}: StudioToolbarProps) {
  const isDesktop = isElectronDesktop();
  const { lang, setLang, t } = useI18n();
  const [isMaximized, setIsMaximized] = useState(false);
  const [renamingDeckId, setRenamingDeckId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [confirmDeleteDeckId, setConfirmDeleteDeckId] = useState<string | null>(null);
  const headerRef = useRef<HTMLElement>(null);
  const leftZoneRef = useRef<HTMLDivElement>(null);
  const rightZoneRef = useRef<HTMLDivElement>(null);
  const centerZoneRef = useRef<HTMLDivElement>(null);
  const langBtnRef = useRef<HTMLButtonElement>(null);
  const langMenuRef = useRef<HTMLDivElement>(null);
  const moreBtnRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const deckExportBtnRef = useRef<HTMLButtonElement>(null);
  const deckExportMenuRef = useRef<HTMLDivElement>(null);
  const [centerLeftPx, setCenterLeftPx] = useState<number | null>(null);
  const [centerMaxWidthPx, setCenterMaxWidthPx] = useState<number | null>(null);

  useEffect(() => {
    if (!isDesktop || !window.wsDesktop) return;
    let active = true;
    void window.wsDesktop.isMaximized().then((val) => {
      if (active) setIsMaximized(val);
    });
    const unsubscribe = window.wsDesktop.onMaximizedChange((val) => {
      setIsMaximized(val);
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, [isDesktop]);

  useEffect(() => {
    setRenamingDeckId(null);
    setConfirmDeleteDeckId(null);
  }, [activeDeck?.id, workspaceMode]);

  useEffect(() => {
    if (!confirmDeleteDeckId) return;
    const timer = window.setTimeout(() => setConfirmDeleteDeckId(null), 3200);
    return () => window.clearTimeout(timer);
  }, [confirmDeleteDeckId]);

  const closeMenu = useCallback(() => {
    hidePopoverSafe(menuRef.current);
  }, []);

  const closeLangMenu = useCallback(() => {
    hidePopoverSafe(langMenuRef.current);
  }, []);

  const closeDeckExportMenu = useCallback(() => {
    hidePopoverSafe(deckExportMenuRef.current);
  }, []);

  useEffect(() => {
    closeDeckExportMenu();
    closeLangMenu();
  }, [workspaceMode, closeDeckExportMenu, closeLangMenu]);

  useEffect(() => {
    const langMenu = langMenuRef.current;
    if (!langMenu) return;
    const onBeforeToggle = (e: Event) => {
      const te = e as ToggleEvent;
      if (te.newState === 'open') {
        positionPopoverRelativeTo(langBtnRef.current, langMenu, 148);
      }
    };
    langMenu.addEventListener('beforetoggle', onBeforeToggle);
    return () => langMenu.removeEventListener('beforetoggle', onBeforeToggle);
  }, []);

  // Position popovers on native `beforetoggle` so declarative `popoverTarget` toggles open & closed cleanly
  useEffect(() => {
    const menu = menuRef.current;
    if (!menu) return;
    const onBeforeToggle = (e: Event) => {
      const te = e as ToggleEvent;
      if (te.newState === 'open') {
        onPrepareExport();
        positionPopoverRelativeTo(moreBtnRef.current, menu, 228);
      }
    };
    menu.addEventListener('beforetoggle', onBeforeToggle);
    return () => menu.removeEventListener('beforetoggle', onBeforeToggle);
  }, [isDesktop, onPrepareExport]);

  useEffect(() => {
    const menu = deckExportMenuRef.current;
    if (!menu) return;
    const onBeforeToggle = (e: Event) => {
      const te = e as ToggleEvent;
      if (te.newState === 'open') {
        onPrepareExport();
        positionPopoverRelativeTo(deckExportBtnRef.current, menu, 272);
      }
    };
    menu.addEventListener('beforetoggle', onBeforeToggle);
    return () => menu.removeEventListener('beforetoggle', onBeforeToggle);
  }, [workspaceMode, exportingDeckZip, onPrepareExport]);

  useEffect(() => {
    const onResize = () => {
      const langMenu = langMenuRef.current;
      if (langMenu && langMenu.matches(':popover-open')) {
        positionPopoverRelativeTo(langBtnRef.current, langMenu, 148);
      }
      const menu = menuRef.current;
      if (menu && menu.matches(':popover-open')) {
        positionPopoverRelativeTo(moreBtnRef.current, menu, 228);
      }
      const deckMenu = deckExportMenuRef.current;
      if (deckMenu && deckMenu.matches(':popover-open')) {
        positionPopoverRelativeTo(deckExportBtnRef.current, deckMenu, 272);
      }
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const startRenameDeck = useCallback(() => {
    if (!activeDeck) return;
    setRenameDraft(activeDeck.name);
    setRenamingDeckId(activeDeck.id);
    setConfirmDeleteDeckId(null);
  }, [activeDeck]);

  const commitRenameDeck = useCallback(() => {
    if (!renamingDeckId) return;
    const trimmed = renameDraft.trim();
    if (trimmed) {
      onRenameDeck(renamingDeckId, trimmed);
    }
    setRenamingDeckId(null);
  }, [renamingDeckId, renameDraft, onRenameDeck]);

  const isDeckMode = workspaceMode === 'deck';
  const isPlaytestActive = isDeckMode && playtestOpen;
  const leftPanelWidth = isDeckMode ? 308 : leftPanelOpen ? 248 : 0;
  const rightPanelWidth = isDeckMode ? 356 : rightPanelOpen ? 356 : 0;
  const stageCenterOffsetPx = (leftPanelWidth - rightPanelWidth) / 2;

  // Measure actual toolbar zone widths so center toolbar aligns to card center without overlapping at 1080px/narrow widths
  useLayoutEffect(() => {
    const header = headerRef.current;
    if (!header) return;

    const recomputeCenter = () => {
      const headerRect = header.getBoundingClientRect();
      const leftRect = leftZoneRef.current?.getBoundingClientRect();
      const rightRect = rightZoneRef.current?.getBoundingClientRect();
      const centerRect = centerZoneRef.current?.getBoundingClientRect();
      if (!leftRect || !rightRect || !centerRect || headerRect.width <= 0) return;

      const leftEdge = leftRect.right - headerRect.left;
      const rightEdge = rightRect.left - headerRect.left;
      const availableWidth = Math.max(120, Math.floor(rightEdge - leftEdge - 16));
      setCenterMaxWidthPx((prev) => (prev === availableWidth ? prev : availableWidth));

      const effectiveHalf = Math.min(centerRect.width, availableWidth) / 2;
      const desired = headerRect.width / 2 + stageCenterOffsetPx;
      const minSafe = leftEdge + effectiveHalf + 8;
      const maxSafe = rightEdge - effectiveHalf - 8;
      const clamped =
        minSafe <= maxSafe
          ? Math.max(minSafe, Math.min(maxSafe, desired))
          : (leftEdge + rightEdge) / 2;
      const rounded = Math.round(clamped * 2) / 2;
      setCenterLeftPx((prev) => (prev === rounded ? prev : rounded));
    };

    recomputeCenter();
    const observer = new ResizeObserver(recomputeCenter);
    observer.observe(header);
    if (leftZoneRef.current) observer.observe(leftZoneRef.current);
    if (rightZoneRef.current) observer.observe(rightZoneRef.current);
    if (centerZoneRef.current) observer.observe(centerZoneRef.current);
    return () => observer.disconnect();
  }, [
    stageCenterOffsetPx,
    isDeckMode,
    isPlaytestActive,
    isDesktop,
    Boolean(exportingDeckZip),
    Boolean(renamingDeckId),
    lang,
  ]);

  const centerToolbarStyle = {
    left:
      centerLeftPx !== null
        ? `${centerLeftPx}px`
        : `calc(50% + ${stageCenterOffsetPx}px)`,
    maxWidth: centerMaxWidthPx !== null ? `${centerMaxWidthPx}px` : undefined,
  };

  return (
    <header
      ref={headerRef}
      className="sp-toolbar sp-drag relative h-[44px] shrink-0 flex items-center justify-between gap-2 pl-3 select-none z-30"
      style={{ paddingRight: isDesktop ? 0 : 12 }}
    >
      {/* Left Zone: Brand, Mode Switcher, Panel Toggles, History */}
      <div ref={leftZoneRef} className="sp-no-drag flex items-center gap-1.5 min-w-0">
        <div className="flex items-center gap-2 pr-0.5">
          <div
            className="w-[22px] h-[22px] rounded-[6px] flex items-center justify-center text-[10px] font-bold tracking-tight shrink-0"
            style={{
              backgroundColor: 'var(--sp-accent)',
              color: 'var(--sp-accent-fg)',
            }}
            aria-hidden="true"
          >
            WS
          </div>
          <span className="text-[12.5px] font-semibold tracking-[-0.01em] whitespace-nowrap">
            {isDeckMode ? 'WS Deck Builder' : 'WS Card Maker'}
          </span>
        </div>

        <span className="w-px h-4 bg-[var(--sp-border)] mx-0.5 shrink-0" aria-hidden="true" />

        <div
          role="group"
          aria-label={t('toolbar.modeGroup')}
          className="sp-segmented grid grid-cols-2 h-[26px] shrink-0"
        >
          <button
            type="button"
            aria-pressed={!isDeckMode}
            onClick={() => onWorkspaceModeChange('maker')}
            className="sp-segmented-item px-2.5 text-[11.5px] whitespace-nowrap"
          >
            {t('toolbar.modeMaker')}
          </button>
          <button
            type="button"
            aria-pressed={isDeckMode}
            onClick={() => onWorkspaceModeChange('deck')}
            className="sp-segmented-item px-2.5 text-[11.5px] whitespace-nowrap"
          >
            {t('toolbar.modeDeck')}
          </button>
        </div>

        {!isPlaytestActive && (
          <>
            <span className="w-px h-4 bg-[var(--sp-border)] mx-0.5 shrink-0" aria-hidden="true" />

            <div role="toolbar" aria-label={t('toolbar.viewHistoryGroup')} className="flex items-center gap-0.5">
              {!isDeckMode && (
                <>
                  <button
                    type="button"
                    onClick={onToggleLeftPanel}
                    aria-pressed={leftPanelOpen}
                    aria-label={leftPanelOpen ? t('toolbar.collapseLeft') : t('toolbar.expandLeft')}
                    title={t('toolbar.toggleLeftTitle', {
                      action: leftPanelOpen ? t('toolbar.collapseWord') : t('toolbar.expandWord'),
                    })}
                    className="sp-icon-btn"
                  >
                    <PanelLeft className="w-[15px] h-[15px]" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={onToggleRightPanel}
                    aria-pressed={rightPanelOpen}
                    aria-label={rightPanelOpen ? t('toolbar.collapseRight') : t('toolbar.expandRight')}
                    title={t('toolbar.toggleRightTitle', {
                      action: rightPanelOpen ? t('toolbar.collapseWord') : t('toolbar.expandWord'),
                    })}
                    className="sp-icon-btn"
                  >
                    <PanelRight className="w-[15px] h-[15px]" aria-hidden="true" />
                  </button>

                  <span className="w-px h-4 bg-[var(--sp-border)] mx-1 shrink-0" aria-hidden="true" />
                </>
              )}

              <button
                type="button"
                onClick={onUndo}
                disabled={!canUndo}
                aria-label={t('toolbar.undo')}
                title={t('toolbar.undoTitle')}
                className="sp-icon-btn"
              >
                <Undo2 className="w-[15px] h-[15px]" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={onRedo}
                disabled={!canRedo}
                aria-label={t('toolbar.redo')}
                title={t('toolbar.redoTitle')}
                className="sp-icon-btn"
              >
                <Redo2 className="w-[15px] h-[15px]" aria-hidden="true" />
              </button>
            </div>
          </>
        )}
      </div>

      {/* Center Zone: Maker Stage Controls OR Deck Selector & CRUD (hidden during Playtest) */}
      {isPlaytestActive ? null : isDeckMode ? (
        <div
          ref={centerZoneRef}
          role="toolbar"
          aria-label={t('toolbar.deckManageGroup')}
          style={centerToolbarStyle}
          className="sp-no-drag absolute top-1/2 -translate-x-1/2 -translate-y-1/2 flex items-center gap-1 px-1.5 py-0.5 rounded-[8px] bg-[var(--sp-seg-track)] transition-[left] duration-150 overflow-hidden"
        >
          {activeDeck && renamingDeckId === activeDeck.id ? (
            <div className="flex items-center gap-1">
              <input
                type="text"
                autoFocus
                value={renameDraft}
                onChange={(e) => setRenameDraft(e.target.value)}
                onBlur={commitRenameDeck}
                onKeyDown={(e) => {
                  if (e.nativeEvent.isComposing || e.keyCode === 229) return;
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    commitRenameDeck();
                  } else if (e.key === 'Escape') {
                    e.preventDefault();
                    setRenamingDeckId(null);
                  }
                }}
                aria-label={t('toolbar.deckNameInput')}
                className="sp-input w-[156px] h-[24px] px-2 text-[11.5px] font-medium"
              />
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={commitRenameDeck}
                aria-label={t('toolbar.confirmRename')}
                title={t('toolbar.confirmRename')}
                className="sp-icon-btn !min-w-[24px] !min-h-[24px] text-emerald-500"
              >
                <Check className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          ) : decks.length > 0 && activeDeck ? (
            <>
              <select
                value={activeDeck.id}
                onChange={(e) => onSelectDeck(e.target.value)}
                aria-label={t('toolbar.selectDeck')}
                className="sp-num min-w-[84px] w-[156px] max-w-full flex-1 h-[24px] px-1.5 rounded-[5px] bg-[var(--sp-surface)] border border-[var(--sp-border)] text-[11.5px] font-medium text-[var(--sp-text-primary)] cursor-pointer truncate focus:outline-none focus:border-[var(--sp-accent)]"
              >
                {decks.map((d) => {
                  const total = d.entries.reduce((sum, item) => sum + item.count, 0);
                  return (
                    <option key={d.id} value={d.id}>
                      {d.name} ({total}/50)
                    </option>
                  );
                })}
              </select>
              <button
                type="button"
                onClick={startRenameDeck}
                aria-label={t('toolbar.renameDeck')}
                title={t('toolbar.renameDeck')}
                className="sp-icon-btn !min-w-[24px] !min-h-[24px]"
              >
                <Pencil className="w-[13px] h-[13px]" aria-hidden="true" />
              </button>
            </>
          ) : (
            <span className="px-2 text-[11.5px] text-[var(--sp-text-muted)] whitespace-nowrap">
              {t('toolbar.noDecks')}
            </span>
          )}

          <span className="w-px h-3.5 bg-[var(--sp-border-strong)] mx-0.5 shrink-0" aria-hidden="true" />

          <button
            type="button"
            onClick={onCreateDeck}
            aria-label={t('toolbar.createDeck')}
            title={t('toolbar.createDeck')}
            className="sp-icon-btn !min-w-[24px] !min-h-[24px]"
          >
            <Plus className="w-[14px] h-[14px]" aria-hidden="true" />
          </button>
          <button
            type="button"
            disabled={!activeDeck}
            onClick={() => activeDeck && onDuplicateDeck(activeDeck.id)}
            aria-label={t('toolbar.duplicateDeck')}
            title={t('toolbar.duplicateDeck')}
            className="sp-icon-btn !min-w-[24px] !min-h-[24px]"
          >
            <Copy className="w-[13px] h-[13px]" aria-hidden="true" />
          </button>
          <button
            type="button"
            disabled={!activeDeck}
            onClick={() => {
              if (!activeDeck) return;
              if (confirmDeleteDeckId === activeDeck.id) {
                setConfirmDeleteDeckId(null);
                onDeleteDeck(activeDeck.id);
              } else {
                setConfirmDeleteDeckId(activeDeck.id);
              }
            }}
            aria-label={
              activeDeck && confirmDeleteDeckId === activeDeck.id
                ? t('toolbar.confirmDeleteDeck')
                : t('toolbar.deleteDeck')
            }
            title={
              activeDeck && confirmDeleteDeckId === activeDeck.id
                ? t('toolbar.confirmDeleteDeck')
                : t('toolbar.deleteDeck')
            }
            className={`sp-icon-btn !min-w-[24px] !min-h-[24px] ${
              activeDeck && confirmDeleteDeckId === activeDeck.id
                ? '!bg-[var(--sp-danger)] !text-white'
                : ''
            }`}
          >
            <Trash2 className="w-[13px] h-[13px]" aria-hidden="true" />
          </button>
        </div>
      ) : (
        <div
          ref={centerZoneRef}
          role="toolbar"
          aria-label={t('toolbar.stageToolsGroup')}
          style={centerToolbarStyle}
          className="sp-no-drag absolute top-1/2 -translate-x-1/2 -translate-y-1/2 flex items-center gap-1 px-1.5 py-0.5 rounded-[8px] bg-[var(--sp-seg-track)] transition-[left] duration-150"
        >
          <button
            type="button"
            onClick={onZoomOut}
            aria-label={t('toolbar.zoomOut')}
            title={t('toolbar.zoomOutTitle')}
            className="sp-icon-btn !min-w-[24px] !min-h-[24px]"
          >
            <ZoomOut className="w-[14px] h-[14px]" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={onZoomReset}
            title={
              isFitZoom
                ? t('toolbar.zoomResetTo100Title')
                : t('toolbar.zoomResetToFitTitle')
            }
            className="sp-num px-1.5 h-[24px] rounded-[5px] text-[11.5px] font-medium text-[var(--sp-text-primary)] hover:bg-[var(--sp-surface-hover)] cursor-pointer min-w-[50px] text-center"
          >
            {isFitZoom ? t('toolbar.zoomFit') : `${zoomPercent}%`}
          </button>
          <button
            type="button"
            onClick={onZoomIn}
            aria-label={t('toolbar.zoomIn')}
            title={t('toolbar.zoomInTitle')}
            className="sp-icon-btn !min-w-[24px] !min-h-[24px]"
          >
            <ZoomIn className="w-[14px] h-[14px]" aria-hidden="true" />
          </button>

          <span className="w-px h-3.5 bg-[var(--sp-border-strong)] mx-0.5 shrink-0" aria-hidden="true" />

          <button
            type="button"
            disabled={!hasArtwork}
            onClick={onOpenCropModal}
            aria-label={t('toolbar.cropArtwork')}
            title={t('toolbar.cropArtworkTitle')}
            className="sp-icon-btn !min-w-[24px] !min-h-[24px]"
          >
            <Crop className="w-[14px] h-[14px]" aria-hidden="true" />
          </button>
          <button
            type="button"
            disabled={!hasArtwork}
            onClick={onFlipArtwork}
            aria-pressed={flipX}
            aria-label={t('toolbar.flipArtwork')}
            title={t('toolbar.flipArtworkTitle')}
            className="sp-icon-btn !min-w-[24px] !min-h-[24px]"
          >
            <FlipHorizontal2 className="w-[14px] h-[14px]" aria-hidden="true" />
          </button>
          <button
            type="button"
            disabled={!hasArtwork}
            onClick={onResetArtwork}
            aria-label={t('toolbar.resetArtwork')}
            title={t('toolbar.resetArtworkTitle')}
            className="sp-icon-btn !min-w-[24px] !min-h-[24px]"
          >
            <RotateCcw className="w-[14px] h-[14px]" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Right Zone: UI Language, Theme, Primary Export CTA, Overflow Menu, Native Window Controls */}
      <div ref={rightZoneRef} className="sp-no-drag flex items-center gap-1.5 h-full">
        <button
          ref={langBtnRef}
          type="button"
          popoverTarget="ws-toolbar-lang-menu"
          aria-haspopup="menu"
          aria-controls="ws-toolbar-lang-menu"
          aria-label={t('lang.switchLabel')}
          title={t('lang.switchLabel')}
          className="sp-icon-btn !w-auto px-1.5 gap-1 text-[11px] font-semibold"
        >
          <Globe className="w-[14px] h-[14px] shrink-0" aria-hidden="true" />
          <span>{t(`lang.short.${lang}`)}</span>
        </button>

        <div
          id="ws-toolbar-lang-menu"
          ref={langMenuRef}
          popover="auto"
          role="menu"
          aria-label={t('lang.switchLabel')}
          className="sp-popover-menu !min-w-[148px]"
        >
          {(['zh', 'ja', 'en'] as UILanguage[]).map((code) => {
            const active = lang === code;
            return (
              <button
                key={code}
                type="button"
                role="menuitemradio"
                aria-checked={active}
                onClick={() => {
                  setLang(code);
                  closeLangMenu();
                }}
                className={`w-full px-2.5 py-1.5 rounded-[6px] text-left text-[12px] flex items-center justify-between gap-2 hover:bg-[var(--sp-surface-hover)] cursor-pointer ${
                  active ? 'text-[var(--sp-accent)] font-semibold' : 'text-[var(--sp-text-primary)]'
                }`}
              >
                <span>{t(`lang.${code}`)}</span>
                {active && <Check className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={onToggleTheme}
          aria-label={theme === 'light' ? t('toolbar.switchToDark') : t('toolbar.switchToLight')}
          title={theme === 'light' ? t('toolbar.switchToDark') : t('toolbar.switchToLight')}
          className="sp-icon-btn"
        >
          {theme === 'light' ? (
            <Moon className="w-[15px] h-[15px]" aria-hidden="true" />
          ) : (
            <Sun className="w-[15px] h-[15px]" aria-hidden="true" />
          )}
        </button>

        {isPlaytestActive ? null : isDeckMode ? (
          exportingDeckZip ? (
            <div className="flex items-center gap-1">
              <span
                title={exportingDeckZip}
                className="h-[28px] px-2.5 rounded-[7px] bg-[var(--sp-accent-soft)] text-[var(--sp-accent)] text-[11.5px] font-medium inline-flex items-center gap-1.5 max-w-[148px] truncate"
              >
                <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" aria-hidden="true" />
                <span className="truncate">{exportingDeckZip}</span>
              </span>
              <button
                type="button"
                onClick={onCancelExportDeckZip}
                className="sp-btn h-[28px] px-2 text-[11.5px]"
              >
                {t('common.cancel')}
              </button>
            </div>
          ) : (
            <>
              <button
                ref={deckExportBtnRef}
                type="button"
                disabled={!activeDeck || deckSummary.totalCount === 0}
                onMouseEnter={onPrepareExport}
                onFocus={onPrepareExport}
                popoverTarget="ws-deck-export-menu"
                aria-haspopup="menu"
                aria-controls="ws-deck-export-menu"
                title={
                  !activeDeck || deckSummary.totalCount === 0
                    ? t('toolbar.exportDeckEmptyTitle')
                    : defaultExportDir
                      ? t('toolbar.exportDeckToDirTitle', { dir: defaultExportDir })
                      : t('toolbar.exportDeckTitle')
                }
                className="sp-btn-primary h-[28px] px-2.5 text-[12px] inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{t('toolbar.exportDeck')}</span>
                <ChevronDown className="w-3 h-3 opacity-80" aria-hidden="true" />
              </button>

              <div
                id="ws-deck-export-menu"
                ref={deckExportMenuRef}
                popover="auto"
                role="menu"
                aria-label={t('toolbar.exportDeckMenuLabel')}
                className="sp-popover-menu !min-w-[272px]"
              >
                <div className="px-2.5 py-1.5 space-y-0.5">
                  <div className="flex items-center justify-between gap-2 text-[11.5px] font-semibold">
                    <span className="truncate max-w-[148px]">
                      {activeDeck?.name || t('toolbar.currentDeck')}
                    </span>
                    <span className="sp-num text-[var(--sp-text-secondary)] shrink-0">
                      {deckSummary.totalCount}/50 · CX {deckSummary.climaxCount}/8
                    </span>
                  </div>
                  <div
                    className={`flex items-center gap-1 text-[10.5px] ${
                      deckSummary.isValid
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-amber-600 dark:text-amber-400'
                    }`}
                  >
                    {deckSummary.isValid ? (
                      <>
                        <CheckCircle2 className="w-3 h-3 shrink-0" aria-hidden="true" />
                        <span>{t('toolbar.deckValidHint')}</span>
                      </>
                    ) : (
                      <>
                        <AlertTriangle className="w-3 h-3 shrink-0" aria-hidden="true" />
                        <span>{t('toolbar.deckDraftHint')}</span>
                      </>
                    )}
                  </div>
                </div>
                <div className="my-1 border-t border-[var(--sp-border)]" role="separator" />
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    closeDeckExportMenu();
                    onExportBuiltDeckSheet();
                  }}
                  className="w-full px-2.5 py-2 rounded-[6px] text-left hover:bg-[var(--sp-surface-hover)] cursor-pointer flex items-start gap-2"
                >
                  <ImageIcon
                    className="w-3.5 h-3.5 text-[var(--sp-accent)] shrink-0 mt-0.5"
                    aria-hidden="true"
                  />
                  <div className="min-w-0">
                    <div className="text-[12px] font-medium text-[var(--sp-text-primary)]">
                      {t('toolbar.exportDeckSheet')}
                    </div>
                    <div className="text-[10.5px] text-[var(--sp-text-muted)]">
                      {t('toolbar.exportDeckSheetDesc')}
                    </div>
                  </div>
                </button>
                <div className="my-1 border-t border-[var(--sp-border)]" role="separator" />
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    closeDeckExportMenu();
                    onExportBuiltDeckZip('unique');
                  }}
                  className="w-full px-2.5 py-2 rounded-[6px] text-left hover:bg-[var(--sp-surface-hover)] cursor-pointer flex items-start gap-2"
                >
                  <Layers
                    className="w-3.5 h-3.5 text-[var(--sp-accent)] shrink-0 mt-0.5"
                    aria-hidden="true"
                  />
                  <div className="min-w-0">
                    <div className="text-[12px] font-medium text-[var(--sp-text-primary)]">
                      {t('toolbar.exportDeckUnique')}
                    </div>
                    <div className="text-[10.5px] text-[var(--sp-text-muted)]">
                      {t('toolbar.exportDeckUniqueDesc')}
                    </div>
                  </div>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    closeDeckExportMenu();
                    onExportBuiltDeckZip('expanded');
                  }}
                  className="w-full px-2.5 py-2 rounded-[6px] text-left hover:bg-[var(--sp-surface-hover)] cursor-pointer flex items-start gap-2"
                >
                  <LayoutGrid
                    className="w-3.5 h-3.5 text-[var(--sp-accent)] shrink-0 mt-0.5"
                    aria-hidden="true"
                  />
                  <div className="min-w-0">
                    <div className="text-[12px] font-medium text-[var(--sp-text-primary)]">
                      {t('toolbar.exportDeckExpanded', { count: deckSummary.totalCount })}
                    </div>
                    <div className="text-[10.5px] text-[var(--sp-text-muted)]">
                      {t('toolbar.exportDeckExpandedDesc')}
                    </div>
                  </div>
                </button>
              </div>
            </>
          )
        ) : (
          <button
            type="button"
            disabled={exportingPng}
            onMouseEnter={onPrepareExport}
            onFocus={onPrepareExport}
            onClick={onExportPng}
            title={
              defaultExportDir
                ? t('toolbar.exportPngToDirTitle', { dir: defaultExportDir })
                : t('toolbar.exportPngTitle')
            }
            className="sp-btn-primary h-[28px] px-3 text-[12px] inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            {exportingPng ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
            )}
            {exportingPng ? t('toolbar.exportingPng') : t('toolbar.exportPng')}
          </button>
        )}

        {/* Native Popover Overflow Menu (Desktop folder settings only) */}
        {isDesktop && (
          <>
            <button
              ref={moreBtnRef}
              type="button"
              popoverTarget="ws-toolbar-more-menu"
              aria-haspopup="menu"
              aria-controls="ws-toolbar-more-menu"
              aria-label={t('toolbar.folderSettings')}
              title={t('toolbar.folderSettings')}
              className="sp-icon-btn"
            >
              <MoreHorizontal className="w-[16px] h-[16px]" aria-hidden="true" />
            </button>

            <div
              id="ws-toolbar-more-menu"
              ref={menuRef}
              popover="auto"
              role="menu"
              aria-label={t('toolbar.folderMenuLabel')}
              className="sp-popover-menu !min-w-[228px]"
            >
              <div
                className="px-2.5 py-1 text-[11px] text-[var(--sp-text-muted)] truncate max-w-[230px]"
                title={defaultExportDir || t('toolbar.defaultExportNoneTitle')}
              >
                {t('toolbar.defaultExportLabel')}
                <span className="text-[var(--sp-text-secondary)] font-medium">
                  {defaultExportDir ? getFolderLeaf(defaultExportDir) : t('toolbar.askEveryTime')}
                </span>
              </div>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  closeMenu();
                  onSelectDefaultExportDir();
                }}
                className="w-full px-2.5 py-1.5 rounded-[6px] text-left text-[12.5px] flex items-center gap-2 hover:bg-[var(--sp-surface-hover)] cursor-pointer"
              >
                <FolderCog className="w-3.5 h-3.5 text-[var(--sp-accent)] shrink-0" aria-hidden="true" />
                <span>
                  {defaultExportDir
                    ? t('toolbar.changeDefaultExportDir')
                    : t('toolbar.setDefaultExportDir')}
                </span>
              </button>
              {defaultExportDir && (
                <>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      closeMenu();
                      void openExportDirectory(defaultExportDir);
                    }}
                    className="w-full px-2.5 py-1.5 rounded-[6px] text-left text-[12.5px] flex items-center gap-2 hover:bg-[var(--sp-surface-hover)] cursor-pointer"
                  >
                    <FolderOpen className="w-3.5 h-3.5 text-[var(--sp-text-secondary)] shrink-0" aria-hidden="true" />
                    <span>{t('toolbar.openDefaultExportDir')}</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      closeMenu();
                      onClearDefaultExportDir();
                    }}
                    className="w-full px-2.5 py-1.5 rounded-[6px] text-left text-[12.5px] flex items-center gap-2 hover:bg-[var(--sp-surface-hover)] text-[var(--sp-text-secondary)] cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>{t('toolbar.resetDefaultExportDir')}</span>
                  </button>
                </>
              )}
              <div className="my-1 border-t border-[var(--sp-border)]" role="separator" />
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  closeMenu();
                  void openProjectsFolder();
                }}
                className="w-full px-2.5 py-1.5 rounded-[6px] text-left text-[12.5px] flex items-center gap-2 hover:bg-[var(--sp-surface-hover)] cursor-pointer"
              >
                <FolderOpen className="w-3.5 h-3.5 text-[var(--sp-text-secondary)] shrink-0" aria-hidden="true" />
                <span>{t('toolbar.openProjectsFolder')}</span>
              </button>
            </div>
          </>
        )}

        {/* Native Windows Frameless Controls (Electron Desktop only) */}
        {isDesktop && (
          <div className="flex items-stretch h-full ml-1 border-l border-[var(--sp-border)]">
            <button
              type="button"
              aria-label={t('toolbar.winMinimize')}
              title={t('toolbar.winMinimize')}
              onClick={() => void window.wsDesktop?.windowControl('minimize')}
              className="sp-win-btn"
            >
              <Minus className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              aria-label={isMaximized ? t('toolbar.winRestore') : t('toolbar.winMaximize')}
              title={isMaximized ? t('toolbar.winRestore') : t('toolbar.winMaximize')}
              onClick={() => void window.wsDesktop?.windowControl('toggleMaximize')}
              className="sp-win-btn"
            >
              {isMaximized ? (
                <Copy className="w-3 h-3" aria-hidden="true" />
              ) : (
                <Square className="w-3 h-3" aria-hidden="true" />
              )}
            </button>
            <button
              type="button"
              aria-label={t('toolbar.winCloseLabel')}
              title={t('toolbar.winClose')}
              onClick={() => void window.wsDesktop?.windowControl('close')}
              className="sp-win-btn sp-win-btn-close"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        )}
      </div>
    </header>
  );
});
