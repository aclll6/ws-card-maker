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
import type { WSDeck } from '../../types/card';
import {
  isElectronDesktop,
  openExportDirectory,
  openProjectsFolder,
} from '../../utils/desktop';
import type { BuiltDeckExportMode } from '../../utils/exporter';

export type WorkspaceMode = 'maker' | 'deck';

export interface StudioToolbarProps {
  workspaceMode: WorkspaceMode;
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
  const [isMaximized, setIsMaximized] = useState(false);
  const [renamingDeckId, setRenamingDeckId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [confirmDeleteDeckId, setConfirmDeleteDeckId] = useState<string | null>(null);
  const headerRef = useRef<HTMLElement>(null);
  const leftZoneRef = useRef<HTMLDivElement>(null);
  const rightZoneRef = useRef<HTMLDivElement>(null);
  const centerZoneRef = useRef<HTMLDivElement>(null);
  const moreBtnRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const deckExportBtnRef = useRef<HTMLButtonElement>(null);
  const deckExportMenuRef = useRef<HTMLDivElement>(null);
  const [centerLeftPx, setCenterLeftPx] = useState<number | null>(null);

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

  const closeDeckExportMenu = useCallback(() => {
    hidePopoverSafe(deckExportMenuRef.current);
  }, []);

  useEffect(() => {
    closeDeckExportMenu();
  }, [workspaceMode, closeDeckExportMenu]);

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
      const halfCenter = centerRect.width / 2;
      const desired = headerRect.width / 2 + stageCenterOffsetPx;
      const minSafe = leftEdge + halfCenter + 10;
      const maxSafe = rightEdge - halfCenter - 10;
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
  }, [stageCenterOffsetPx, isDeckMode, isDesktop, Boolean(exportingDeckZip), Boolean(renamingDeckId)]);

  const centerToolbarStyle =
    centerLeftPx !== null
      ? { left: `${centerLeftPx}px` }
      : { left: `calc(50% + ${stageCenterOffsetPx}px)` };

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
          aria-label="工作区模式切换"
          className="sp-segmented grid grid-cols-2 h-[26px] shrink-0"
        >
          <button
            type="button"
            aria-pressed={!isDeckMode}
            onClick={() => onWorkspaceModeChange('maker')}
            className="sp-segmented-item px-2.5 text-[11.5px] whitespace-nowrap"
          >
            制卡
          </button>
          <button
            type="button"
            aria-pressed={isDeckMode}
            onClick={() => onWorkspaceModeChange('deck')}
            className="sp-segmented-item px-2.5 text-[11.5px] whitespace-nowrap"
          >
            卡组构筑
          </button>
        </div>

        <span className="w-px h-4 bg-[var(--sp-border)] mx-0.5 shrink-0" aria-hidden="true" />

        <div role="toolbar" aria-label="视图与历史控制" className="flex items-center gap-0.5">
          {!isDeckMode && (
            <>
              <button
                type="button"
                onClick={onToggleLeftPanel}
                aria-pressed={leftPanelOpen}
                aria-label={leftPanelOpen ? '收起左侧导航栏' : '展开左侧导航栏'}
                title={`${leftPanelOpen ? '收起' : '展开'}左侧导航 (Ctrl+1)`}
                className="sp-icon-btn"
              >
                <PanelLeft className="w-[15px] h-[15px]" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={onToggleRightPanel}
                aria-pressed={rightPanelOpen}
                aria-label={rightPanelOpen ? '收起右侧检查器' : '展开右侧检查器'}
                title={`${rightPanelOpen ? '收起' : '展开'}右侧检查器 (Ctrl+2)`}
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
            aria-label="撤销"
            title="撤销 (Ctrl+Z)"
            className="sp-icon-btn"
          >
            <Undo2 className="w-[15px] h-[15px]" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={onRedo}
            disabled={!canRedo}
            aria-label="重做"
            title="重做 (Ctrl+Shift+Z)"
            className="sp-icon-btn"
          >
            <Redo2 className="w-[15px] h-[15px]" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Center Zone: Maker Stage Controls OR Deck Selector & CRUD */}
      {isDeckMode ? (
        <div
          ref={centerZoneRef}
          role="toolbar"
          aria-label="当前卡组管理"
          style={centerToolbarStyle}
          className="sp-no-drag absolute top-1/2 -translate-x-1/2 -translate-y-1/2 flex items-center gap-1 px-1.5 py-0.5 rounded-[8px] bg-[var(--sp-seg-track)] transition-[left] duration-150"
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
                aria-label="卡组名称"
                className="sp-input w-[156px] h-[24px] px-2 text-[11.5px] font-medium"
              />
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={commitRenameDeck}
                aria-label="确认重命名"
                title="确认重命名"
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
                aria-label="选择当前卡组"
                className="sp-num w-[156px] h-[24px] px-1.5 rounded-[5px] bg-[var(--sp-surface)] border border-[var(--sp-border)] text-[11.5px] font-medium text-[var(--sp-text-primary)] cursor-pointer truncate focus:outline-none focus:border-[var(--sp-accent)]"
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
                aria-label="重命名当前卡组"
                title="重命名当前卡组"
                className="sp-icon-btn !min-w-[24px] !min-h-[24px]"
              >
                <Pencil className="w-[13px] h-[13px]" aria-hidden="true" />
              </button>
            </>
          ) : (
            <span className="px-2 text-[11.5px] text-[var(--sp-text-muted)] whitespace-nowrap">
              暂无卡组
            </span>
          )}

          <span className="w-px h-3.5 bg-[var(--sp-border-strong)] mx-0.5 shrink-0" aria-hidden="true" />

          <button
            type="button"
            onClick={onCreateDeck}
            aria-label="新建卡组"
            title="新建卡组"
            className="sp-icon-btn !min-w-[24px] !min-h-[24px]"
          >
            <Plus className="w-[14px] h-[14px]" aria-hidden="true" />
          </button>
          <button
            type="button"
            disabled={!activeDeck}
            onClick={() => activeDeck && onDuplicateDeck(activeDeck.id)}
            aria-label="复制当前卡组"
            title="复制当前卡组"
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
                ? '再次点击确认删除当前卡组'
                : '删除当前卡组'
            }
            title={
              activeDeck && confirmDeleteDeckId === activeDeck.id
                ? '再次点击确认删除当前卡组'
                : '删除当前卡组'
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
          aria-label="画布缩放与立绘工具"
          style={centerToolbarStyle}
          className="sp-no-drag absolute top-1/2 -translate-x-1/2 -translate-y-1/2 flex items-center gap-1 px-1.5 py-0.5 rounded-[8px] bg-[var(--sp-seg-track)] transition-[left] duration-150"
        >
          <button
            type="button"
            onClick={onZoomOut}
            aria-label="缩小画布"
            title="缩小画布 (Ctrl+-)"
            className="sp-icon-btn !min-w-[24px] !min-h-[24px]"
          >
            <ZoomOut className="w-[14px] h-[14px]" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={onZoomReset}
            title={
              isFitZoom
                ? '切换到 100% 原寸预览（Ctrl+0 自动适配）'
                : '自动适配窗口 (Ctrl+0)'
            }
            className="sp-num px-1.5 h-[24px] rounded-[5px] text-[11.5px] font-medium text-[var(--sp-text-primary)] hover:bg-[var(--sp-surface-hover)] cursor-pointer min-w-[50px] text-center"
          >
            {isFitZoom ? '适配' : `${zoomPercent}%`}
          </button>
          <button
            type="button"
            onClick={onZoomIn}
            aria-label="放大画布"
            title="放大画布 (Ctrl+=)"
            className="sp-icon-btn !min-w-[24px] !min-h-[24px]"
          >
            <ZoomIn className="w-[14px] h-[14px]" aria-hidden="true" />
          </button>

          <span className="w-px h-3.5 bg-[var(--sp-border-strong)] mx-0.5 shrink-0" aria-hidden="true" />

          <button
            type="button"
            disabled={!hasArtwork}
            onClick={onOpenCropModal}
            aria-label="裁切立绘"
            title="非破坏性自由裁切"
            className="sp-icon-btn !min-w-[24px] !min-h-[24px]"
          >
            <Crop className="w-[14px] h-[14px]" aria-hidden="true" />
          </button>
          <button
            type="button"
            disabled={!hasArtwork}
            onClick={onFlipArtwork}
            aria-pressed={flipX}
            aria-label="水平镜像立绘"
            title="立绘水平镜像"
            className="sp-icon-btn !min-w-[24px] !min-h-[24px]"
          >
            <FlipHorizontal2 className="w-[14px] h-[14px]" aria-hidden="true" />
          </button>
          <button
            type="button"
            disabled={!hasArtwork}
            onClick={onResetArtwork}
            aria-label="重置立绘变换"
            title="重置立绘位置与缩放"
            className="sp-icon-btn !min-w-[24px] !min-h-[24px]"
          >
            <RotateCcw className="w-[14px] h-[14px]" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Right Zone: Theme, Primary Export CTA, Overflow Menu, Native Window Controls */}
      <div ref={rightZoneRef} className="sp-no-drag flex items-center gap-1.5 h-full">
        <button
          type="button"
          onClick={onToggleTheme}
          aria-label={theme === 'light' ? '切换到深色外观' : '切换到浅色外观'}
          title={theme === 'light' ? '切换到深色外观' : '切换到浅色外观'}
          className="sp-icon-btn"
        >
          {theme === 'light' ? (
            <Moon className="w-[15px] h-[15px]" aria-hidden="true" />
          ) : (
            <Sun className="w-[15px] h-[15px]" aria-hidden="true" />
          )}
        </button>

        {isDeckMode ? (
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
                取消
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
                    ? '当前卡组为空，请先投入卡片'
                    : defaultExportDir
                      ? `导出当前卡组至：${defaultExportDir}`
                      : '导出当前卡组（总览大图 / ZIP）'
                }
                className="sp-btn-primary h-[28px] px-2.5 text-[12px] inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                <span>导出卡组</span>
                <ChevronDown className="w-3 h-3 opacity-80" aria-hidden="true" />
              </button>

              <div
                id="ws-deck-export-menu"
                ref={deckExportMenuRef}
                popover="auto"
                role="menu"
                aria-label="导出当前卡组选项"
                className="sp-popover-menu !min-w-[272px]"
              >
                <div className="px-2.5 py-1.5 space-y-0.5">
                  <div className="flex items-center justify-between gap-2 text-[11.5px] font-semibold">
                    <span className="truncate max-w-[148px]">
                      {activeDeck?.name || '当前卡组'}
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
                        <span>已符合标准 50 张 + 8 高潮构筑</span>
                      </>
                    ) : (
                      <>
                        <AlertTriangle className="w-3 h-3 shrink-0" aria-hidden="true" />
                        <span>尚未满标准构筑，仍可直接导出草稿</span>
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
                      导出卡表总览大图（堆叠版）
                    </div>
                    <div className="text-[10.5px] text-[var(--sp-text-muted)]">
                      单张总览 PNG，含统计信息，≤ 15MB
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
                      按卡种导出 ZIP（带 _x张数）
                    </div>
                    <div className="text-[10.5px] text-[var(--sp-text-muted)]">
                      每种投入卡输出 1 张图，附带清单 JSON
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
                      导出完整 {deckSummary.totalCount} 张卡图 ZIP
                    </div>
                    <div className="text-[10.5px] text-[var(--sp-text-muted)]">
                      按投入张数展开复制，同名卡每张独立成图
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
                ? `一键导出至：${defaultExportDir} (Ctrl+E)`
                : '导出当前卡片 (Ctrl+E)'
            }
            className="sp-btn-primary h-[28px] px-3 text-[12px] inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            {exportingPng ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
            )}
            {exportingPng ? '导出中...' : '导出图片'}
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
              aria-label="导出与工程文件夹设置"
              title="导出与工程文件夹设置"
              className="sp-icon-btn"
            >
              <MoreHorizontal className="w-[16px] h-[16px]" aria-hidden="true" />
            </button>

            <div
              id="ws-toolbar-more-menu"
              ref={menuRef}
              popover="auto"
              role="menu"
              aria-label="导出与工程文件夹菜单"
              className="sp-popover-menu !min-w-[228px]"
            >
              <div
                className="px-2.5 py-1 text-[11px] text-[var(--sp-text-muted)] truncate max-w-[230px]"
                title={defaultExportDir || '未设置默认导出文件夹（每次保存询问位置）'}
              >
                默认导出：
                <span className="text-[var(--sp-text-secondary)] font-medium">
                  {defaultExportDir ? getFolderLeaf(defaultExportDir) : '每次询问'}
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
                <span>{defaultExportDir ? '更改默认导出文件夹...' : '设置默认导出文件夹...'}</span>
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
                    <span>打开默认导出文件夹</span>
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
                    <span>恢复每次导出询问</span>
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
                <span>打开本地工程文件夹</span>
              </button>
            </div>
          </>
        )}

        {/* Native Windows Frameless Controls (Electron Desktop only) */}
        {isDesktop && (
          <div className="flex items-stretch h-full ml-1 border-l border-[var(--sp-border)]">
            <button
              type="button"
              aria-label="最小化"
              title="最小化"
              onClick={() => void window.wsDesktop?.windowControl('minimize')}
              className="sp-win-btn"
            >
              <Minus className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              aria-label={isMaximized ? '还原窗口' : '最大化'}
              title={isMaximized ? '还原窗口' : '最大化'}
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
              aria-label="关闭窗口"
              title="关闭"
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
