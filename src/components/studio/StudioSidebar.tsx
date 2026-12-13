import {
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  FileArchive,
  FileJson,
  Folder,
  FolderOpen,
  Image as ImageIcon,
  ListOrdered,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { memo, useEffect, useMemo, useRef, useState, type ChangeEvent, type KeyboardEvent } from 'react';
import {
  SP_COPYRIGHT_WIDTH_DEFAULT,
  SP_COPYRIGHT_WIDTH_MAX,
  SP_COPYRIGHT_WIDTH_MIN,
  estimateSpCopyrightWidth,
  type CardColor,
  type CardSide,
  type WSCardData,
  type WSSetPreset,
} from '../../types/card';
import { generateId, uploadStudioImage } from '../../utils/storage';
import { PositionScalePad } from './PositionScalePad';

export interface StudioSidebarProps {
  cards: WSCardData[];
  activeCardId: string;
  presets: WSSetPreset[];
  activePresetId: string;
  exportingBatch: string | null;
  onSelectCard: (id: string) => void;
  onCreateCard: (presetId?: string) => void;
  onDuplicateCard: (id: string) => void;
  onDeleteCard: (id: string) => void;
  onSelectPreset: (id: string) => void;
  onCreatePreset: (preset: WSSetPreset) => void;
  onUpdatePreset: (id: string, patch: Partial<WSSetPreset>, syncLogoToCards?: boolean) => void;
  onDeletePreset: (id: string) => void;
  onApplyPresetToCard: (preset: WSSetPreset) => void;
  onSyncPresetToAllCards: (preset: WSSetPreset) => void;
  onRenumberSeries: (preset: WSSetPreset) => void;
  onPrepareExport?: () => void;
  onExportZip: () => void;
  onCancelExportZip?: () => void;
  onExportJson: () => void;
  onImportJson: (file: File) => void;
  onNotice?: (msg: string) => void;
}

const COLOR_BAR: Record<CardColor, string> = {
  yellow: '#eab308',
  green: '#22c55e',
  red: '#ef4444',
  blue: '#3b82f6',
};

export const StudioSidebar = memo(function StudioSidebar({
  cards,
  activeCardId,
  presets,
  activePresetId,
  exportingBatch,
  onSelectCard,
  onCreateCard,
  onDuplicateCard,
  onDeleteCard,
  onSelectPreset,
  onCreatePreset,
  onUpdatePreset,
  onDeletePreset,
  onApplyPresetToCard,
  onSyncPresetToAllCards,
  onRenumberSeries,
  onPrepareExport,
  onExportZip,
  onCancelExportZip,
  onExportJson,
  onImportJson,
  onNotice,
}: StudioSidebarProps) {
  const [activeTab, setActiveTab] = useState<'cards' | 'presets'>('cards');
  const [searchQuery, setSearchQuery] = useState('');
  const [collapsedFolders, setCollapsedFolders] = useState<Set<string>>(() => new Set());
  const [creatingPreset, setCreatingPreset] = useState(false);
  const [newName, setNewName] = useState('');
  const [newCode, setNewCode] = useState('');
  const [newSide, setNewSide] = useState<CardSide>('weiss');
  const [newCopyright, setNewCopyright] = useState('');
  const [presetTraitDraft, setPresetTraitDraft] = useState('');
  const [confirmDeleteCardId, setConfirmDeleteCardId] = useState<string | null>(null);
  const [confirmDeletePresetId, setConfirmDeletePresetId] = useState<string | null>(null);

  useEffect(() => {
    if (!confirmDeleteCardId) return;
    const timer = window.setTimeout(() => setConfirmDeleteCardId(null), 3200);
    return () => window.clearTimeout(timer);
  }, [confirmDeleteCardId]);

  useEffect(() => {
    if (!confirmDeletePresetId) return;
    const timer = window.setTimeout(() => setConfirmDeletePresetId(null), 3200);
    return () => window.clearTimeout(timer);
  }, [confirmDeletePresetId]);

  useEffect(() => {
    setConfirmDeletePresetId(null);
  }, [activePresetId]);

  const logoInputRef = useRef<HTMLInputElement>(null);
  const jsonInputRef = useRef<HTMLInputElement>(null);

  const activePreset =
    presets.find((p) => p.id === activePresetId) ?? presets[0];

  const presetCardCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const c of cards) {
      if (c.presetId) {
        counts.set(c.presetId, (counts.get(c.presetId) ?? 0) + 1);
      }
    }
    return counts;
  }, [cards]);

  const activePresetCardCount = activePreset
    ? (presetCardCounts.get(activePreset.id) ?? 0)
    : 0;

  const filteredCards = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return cards;
    const presetById = new Map(presets.map((p) => [p.id, p]));
    return cards.filter((c) => {
      const preset = c.presetId ? presetById.get(c.presetId) : undefined;
      return (
        c.name.toLowerCase().includes(q) ||
        c.cardNumber.toLowerCase().includes(q) ||
        c.cardType.toLowerCase().includes(q) ||
        c.rarity.toLowerCase().includes(q) ||
        Boolean(preset && (preset.name.toLowerCase().includes(q) || preset.setCode.toLowerCase().includes(q)))
      );
    });
  }, [cards, presets, searchQuery]);

  const { folderGroups, ungroupedCards } = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const byPreset = new Map<string, WSCardData[]>();
    const presetIds = new Set(presets.map((p) => p.id));
    const ungrouped: WSCardData[] = [];

    for (const c of filteredCards) {
      if (c.presetId && presetIds.has(c.presetId)) {
        const list = byPreset.get(c.presetId);
        if (list) list.push(c);
        else byPreset.set(c.presetId, [c]);
      } else {
        ungrouped.push(c);
      }
    }

    const groups = presets
      .map((preset) => ({
        preset,
        cards: byPreset.get(preset.id) ?? [],
        matchesHeader:
          q.length > 0 &&
          (preset.name.toLowerCase().includes(q) || preset.setCode.toLowerCase().includes(q)),
      }))
      .filter((g) => !q || g.cards.length > 0 || g.matchesHeader);

    return { folderGroups: groups, ungroupedCards: ungrouped };
  }, [filteredCards, presets, searchQuery]);

  const toggleFolder = (presetId: string) => {
    setCollapsedFolders((prev) => {
      const next = new Set(prev);
      if (next.has(presetId)) next.delete(presetId);
      else next.add(presetId);
      return next;
    });
  };

  const handleCreateInFolder = (presetId: string) => {
    setCollapsedFolders((prev) => {
      if (!prev.has(presetId)) return prev;
      const next = new Set(prev);
      next.delete(presetId);
      return next;
    });
    onCreateCard(presetId);
  };

  const handleTabKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault();
      setActiveTab((prev) => (prev === 'cards' ? 'presets' : 'cards'));
    }
  };

  const handleUploadPresetLogo = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !activePreset) return;
    try {
      const url = await uploadStudioImage(file);
      onUpdatePreset(activePreset.id, { logoUrl: url }, true);
      onNotice?.('已更新系列 IP Logo 并同步至该系列卡片');
    } catch (err) {
      console.error('Preset logo upload failed:', err);
      onNotice?.(err instanceof Error ? err.message : '上传 IP Logo 失败');
    }
  };

  const handleAddPresetTrait = () => {
    if (!activePreset) return;
    const clean = presetTraitDraft.trim().replace(/^《+|》+$/g, '').trim();
    if (!clean) return;
    const existing = activePreset.defaultTraits ?? [];
    if (existing.length >= 30) return;
    if (!existing.includes(clean)) {
      onUpdatePreset(activePreset.id, { defaultTraits: [...existing, clean] });
    }
    setPresetTraitDraft('');
  };

  const handleRemovePresetTrait = (traitToRemove: string) => {
    if (!activePreset) return;
    const existing = activePreset.defaultTraits ?? [];
    onUpdatePreset(activePreset.id, {
      defaultTraits: existing.filter((t) => t !== traitToRemove),
    });
  };

  const handleCreatePresetSubmit = () => {
    if (!newName.trim() || !newCode.trim()) return;
    const preset: WSSetPreset = {
      id: generateId('preset'),
      name: newName.trim(),
      setCode: newCode.trim().toUpperCase(),
      side: newSide,
      copyright: newCopyright.trim() || `© ${newName.trim()}`,
      logoOffsetX: 0,
      logoOffsetY: 0,
      logoScale: 1,
      cxLogoPosition: 'right',
    };
    onCreatePreset(preset);
    setNewName('');
    setNewCode('');
    setNewCopyright('');
    setCreatingPreset(false);
    onNotice?.(`已创建系列预设「${preset.name}」`);
  };

  return (
    <aside
      aria-label="项目与卡片导航"
      className="sp-sidebar w-[248px] shrink-0 h-full border-r border-[var(--sp-border)] flex flex-col overflow-hidden select-none"
    >
      {/* Top Segmented Switch */}
      <div className="px-3 pt-2.5 pb-2 border-b border-[var(--sp-border)]">
        <div
          role="tablist"
          aria-label="导航视图"
          onKeyDown={handleTabKeyDown}
          className="sp-segmented grid-cols-2 h-[30px]"
        >
          <button
            type="button"
            role="tab"
            id="sidebar-tab-cards"
            aria-selected={activeTab === 'cards'}
            aria-controls="sidebar-panel-cards"
            tabIndex={activeTab === 'cards' ? 0 : -1}
            onClick={() => setActiveTab('cards')}
            className="sp-segmented-item text-[12px] flex items-center justify-center gap-1"
          >
            <span>卡片</span>
            <span className="sp-num text-[11px] opacity-70">{cards.length}</span>
          </button>
          <button
            type="button"
            role="tab"
            id="sidebar-tab-presets"
            aria-selected={activeTab === 'presets'}
            aria-controls="sidebar-panel-presets"
            tabIndex={activeTab === 'presets' ? 0 : -1}
            onClick={() => setActiveTab('presets')}
            className="sp-segmented-item text-[12px] flex items-center justify-center gap-1"
          >
            <span>预设</span>
            <span className="sp-num text-[11px] opacity-70">{presets.length}</span>
          </button>
        </div>
      </div>

      {activeTab === 'cards' ? (
        <div
          role="tabpanel"
          id="sidebar-panel-cards"
          aria-labelledby="sidebar-tab-cards"
          className="flex-1 min-h-0 flex flex-col"
        >
          {/* Search & New Blank Card Control */}
          <div className="px-3 py-2.5 border-b border-[var(--sp-border)]">
            <div className="flex items-center gap-1.5">
              <div className="relative flex-1 min-w-0">
                <Search
                  className="w-3.5 h-3.5 text-[var(--sp-text-muted)] absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="筛选卡名 / 编号 / 系列"
                  aria-label="筛选卡片"
                  className="sp-input w-full h-[28px] pl-7 pr-6 text-[12px]"
                />
                {searchQuery && (
                  <button
                    type="button"
                    aria-label="清空筛选"
                    onClick={() => setSearchQuery('')}
                    className="absolute right-1.5 top-1/2 -translate-y-1/2 text-[var(--sp-text-muted)] hover:text-[var(--sp-text-primary)] cursor-pointer"
                  >
                    <X className="w-3 h-3" aria-hidden="true" />
                  </button>
                )}
              </div>
              <button
                type="button"
                onClick={() => onCreateCard(undefined)}
                title="新建未归类空白卡片"
                className="sp-btn h-[28px] px-2 text-[12px] inline-flex items-center gap-1 shrink-0"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>新建</span>
              </button>
            </div>
          </div>

          {/* Scrollable Series Folders & Card Rows */}
          <div className="flex-1 min-h-0 overflow-y-auto sp-scroll px-2 py-2 space-y-1.5">
            {folderGroups.length === 0 && ungroupedCards.length === 0 ? (
              <div className="py-10 text-center text-[12px] text-[var(--sp-text-muted)]">
                未找到匹配的卡片
              </div>
            ) : (
              <>
                {folderGroups.map(({ preset, cards: folderCards }) => {
                  const isExpanded = searchQuery.trim().length > 0 || !collapsedFolders.has(preset.id);
                  return (
                    <div key={preset.id} className="space-y-0.5">
                      {/* Series Folder Header */}
                      <div
                        role="button"
                        tabIndex={0}
                        aria-expanded={isExpanded}
                        onClick={() => toggleFolder(preset.id)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            toggleFolder(preset.id);
                          }
                        }}
                        className="group flex items-center gap-1.5 px-1.5 py-1.5 rounded-[7px] hover:bg-[var(--sp-surface-hover)] cursor-pointer transition-colors"
                      >
                        {isExpanded ? (
                          <ChevronDown className="w-3.5 h-3.5 text-[var(--sp-text-muted)] shrink-0" aria-hidden="true" />
                        ) : (
                          <ChevronRight className="w-3.5 h-3.5 text-[var(--sp-text-muted)] shrink-0" aria-hidden="true" />
                        )}
                        {isExpanded ? (
                          <FolderOpen className="w-3.5 h-3.5 text-[var(--sp-accent)] shrink-0" aria-hidden="true" />
                        ) : (
                          <Folder className="w-3.5 h-3.5 text-[var(--sp-accent)] shrink-0" aria-hidden="true" />
                        )}
                        <span className="text-[12px] font-semibold truncate flex-1 text-[var(--sp-text-primary)]">
                          {preset.name}
                        </span>
                        <span className="sp-num text-[10.5px] text-[var(--sp-text-muted)] px-1 shrink-0">
                          {folderCards.length}
                        </span>
                        {folderCards.length > 0 && (
                          <button
                            type="button"
                            title={`按 WS 官方规则一键规范「${preset.name}」编号与排序（颜色→卡种→罕贵→等级→费用→力量，高罕自动承接平卡编号）`}
                            aria-label={`一键规范 ${preset.name} 编号与排序`}
                            onClick={(e) => {
                              e.stopPropagation();
                              onRenumberSeries(preset);
                            }}
                            className="w-5 h-5 rounded-[5px] flex items-center justify-center text-[var(--sp-text-muted)] hover:text-[var(--sp-accent)] hover:bg-[var(--sp-accent-soft)] opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 cursor-pointer shrink-0 transition-all"
                          >
                            <ListOrdered className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        )}
                        <button
                          type="button"
                          title={`在「${preset.name}」文件夹内新建卡片（自动应用系列预设）`}
                          aria-label={`在 ${preset.name} 中新建卡片`}
                          onClick={(e) => {
                            e.stopPropagation();
                            handleCreateInFolder(preset.id);
                          }}
                          className="w-5 h-5 rounded-[5px] flex items-center justify-center text-[var(--sp-text-secondary)] hover:text-[var(--sp-accent)] hover:bg-[var(--sp-accent-soft)] cursor-pointer shrink-0 transition-colors"
                        >
                          <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      </div>

                      {/* Cards Inside Series Folder */}
                      {isExpanded && (
                        <div className="ml-3 pl-2 border-l border-[var(--sp-border)] space-y-0.5">
                          {folderCards.length === 0 ? (
                            <button
                              type="button"
                              onClick={() => handleCreateInFolder(preset.id)}
                              className="w-full px-2 py-2 rounded-[7px] border border-dashed border-[var(--sp-border-strong)] text-[11px] text-[var(--sp-text-muted)] hover:text-[var(--sp-accent)] hover:border-[var(--sp-accent)] flex items-center justify-center gap-1 cursor-pointer transition-colors"
                            >
                              <Plus className="w-3 h-3" aria-hidden="true" />
                              <span>在此系列新建卡片</span>
                            </button>
                          ) : (
                            folderCards.map((item) => {
                              const isActive = item.id === activeCardId;
                              return (
                                <div
                                  key={item.id}
                                  role="button"
                                  tabIndex={0}
                                  onClick={() => onSelectCard(item.id)}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter' || e.key === ' ') {
                                      e.preventDefault();
                                      onSelectCard(item.id);
                                    }
                                  }}
                                  className={`group px-2 py-1.5 rounded-[8px] cursor-pointer flex items-center gap-2 transition-colors ${
                                    isActive
                                      ? 'bg-[var(--sp-accent-soft)]'
                                      : 'hover:bg-[var(--sp-surface-hover)]'
                                  }`}
                                >
                                  <span
                                    className="w-[3px] h-7 rounded-full shrink-0"
                                    style={{ backgroundColor: COLOR_BAR[item.color] }}
                                    aria-hidden="true"
                                  />

                                  <div className="min-w-0 flex-1">
                                    <div className="flex items-center gap-1.5">
                                      <span
                                        className="text-[10px] font-semibold px-1 py-[1px] rounded-[4px] shrink-0"
                                        style={{
                                          backgroundColor: isActive
                                            ? 'var(--sp-accent)'
                                            : 'var(--sp-seg-track)',
                                          color: isActive
                                            ? 'var(--sp-accent-fg)'
                                            : 'var(--sp-text-secondary)',
                                        }}
                                      >
                                        {item.cardType}
                                      </span>
                                      <span className="text-[12.5px] font-medium truncate text-[var(--sp-text-primary)]">
                                        {item.name || '未命名卡片'}
                                      </span>
                                    </div>
                                    <div className="flex items-center justify-between gap-1 mt-0.5">
                                      <span className="sp-num text-[10.5px] text-[var(--sp-text-muted)] truncate">
                                        {item.cardNumber || '无编号'} · {item.rarity || '-'}
                                      </span>

                                      <div
                                        onClick={(e) => e.stopPropagation()}
                                        className={`flex items-center gap-0.5 shrink-0 transition-opacity ${
                                          isActive
                                            ? 'opacity-100'
                                            : 'opacity-0 group-hover:opacity-100 group-focus-within:opacity-100'
                                        }`}
                                      >
                                        <button
                                          type="button"
                                          title="复制卡片"
                                          aria-label={`复制 ${item.name || '卡片'}`}
                                          onClick={() => onDuplicateCard(item.id)}
                                          className="p-0.5 rounded-[4px] text-[var(--sp-text-muted)] hover:text-[var(--sp-text-primary)] hover:bg-[var(--sp-surface-hover)] cursor-pointer"
                                        >
                                          <Copy className="w-3 h-3" aria-hidden="true" />
                                        </button>
                                        {cards.length > 1 && (
                                          <button
                                            type="button"
                                            title={
                                              confirmDeleteCardId === item.id
                                                ? '再次点击确认删除卡片'
                                                : '删除卡片'
                                            }
                                            aria-label={
                                              confirmDeleteCardId === item.id
                                                ? `再次点击确认删除 ${item.name || '卡片'}`
                                                : `删除 ${item.name || '卡片'}`
                                            }
                                            onClick={() => {
                                              if (confirmDeleteCardId === item.id) {
                                                setConfirmDeleteCardId(null);
                                                onDeleteCard(item.id);
                                              } else {
                                                setConfirmDeleteCardId(item.id);
                                              }
                                            }}
                                            className={`rounded-[4px] cursor-pointer transition-colors ${
                                              confirmDeleteCardId === item.id
                                                ? 'px-1 py-0.5 bg-[var(--sp-danger)] text-white text-[10px] font-semibold'
                                                : 'p-0.5 text-[var(--sp-text-muted)] hover:text-[var(--sp-danger)] hover:bg-[var(--sp-danger-soft)]'
                                            }`}
                                          >
                                            {confirmDeleteCardId === item.id ? (
                                              '确认'
                                            ) : (
                                              <Trash2 className="w-3 h-3" aria-hidden="true" />
                                            )}
                                          </button>
                                        )}
                                      </div>
                                    </div>
                                  </div>
                                </div>
                              );
                            })
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}

                {ungroupedCards.length > 0 && (
                  <div className={folderGroups.length > 0 ? 'pt-1.5 space-y-0.5' : 'space-y-0.5'}>
                    {folderGroups.length > 0 && (
                      <div className="px-2 py-1 text-[10.5px] font-medium text-[var(--sp-text-muted)]">
                        未归类卡片（{ungroupedCards.length}）
                      </div>
                    )}
                    {ungroupedCards.map((item) => {
                      const isActive = item.id === activeCardId;
                      return (
                        <div
                          key={item.id}
                          role="button"
                          tabIndex={0}
                          onClick={() => onSelectCard(item.id)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              onSelectCard(item.id);
                            }
                          }}
                          className={`group px-2 py-1.5 rounded-[8px] cursor-pointer flex items-center gap-2 transition-colors ${
                            isActive
                              ? 'bg-[var(--sp-accent-soft)]'
                              : 'hover:bg-[var(--sp-surface-hover)]'
                          }`}
                        >
                          <span
                            className="w-[3px] h-7 rounded-full shrink-0"
                            style={{ backgroundColor: COLOR_BAR[item.color] }}
                            aria-hidden="true"
                          />

                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5">
                              <span
                                className="text-[10px] font-semibold px-1 py-[1px] rounded-[4px] shrink-0"
                                style={{
                                  backgroundColor: isActive
                                    ? 'var(--sp-accent)'
                                    : 'var(--sp-seg-track)',
                                  color: isActive
                                    ? 'var(--sp-accent-fg)'
                                    : 'var(--sp-text-secondary)',
                                }}
                              >
                                {item.cardType}
                              </span>
                              <span className="text-[12.5px] font-medium truncate text-[var(--sp-text-primary)]">
                                {item.name || '未命名卡片'}
                              </span>
                            </div>
                            <div className="flex items-center justify-between gap-1 mt-0.5">
                              <span className="sp-num text-[10.5px] text-[var(--sp-text-muted)] truncate">
                                {item.cardNumber || '无编号'} · {item.rarity || '-'}
                              </span>

                              <div
                                onClick={(e) => e.stopPropagation()}
                                className={`flex items-center gap-0.5 shrink-0 transition-opacity ${
                                  isActive
                                    ? 'opacity-100'
                                    : 'opacity-0 group-hover:opacity-100 group-focus-within:opacity-100'
                                }`}
                              >
                                <button
                                  type="button"
                                  title="复制卡片"
                                  aria-label={`复制 ${item.name || '卡片'}`}
                                  onClick={() => onDuplicateCard(item.id)}
                                  className="p-0.5 rounded-[4px] text-[var(--sp-text-muted)] hover:text-[var(--sp-text-primary)] hover:bg-[var(--sp-surface-hover)] cursor-pointer"
                                >
                                  <Copy className="w-3 h-3" aria-hidden="true" />
                                </button>
                                {cards.length > 1 && (
                                  <button
                                    type="button"
                                    title={
                                      confirmDeleteCardId === item.id
                                        ? '再次点击确认删除卡片'
                                        : '删除卡片'
                                    }
                                    aria-label={
                                      confirmDeleteCardId === item.id
                                        ? `再次点击确认删除 ${item.name || '卡片'}`
                                        : `删除 ${item.name || '卡片'}`
                                    }
                                    onClick={() => {
                                      if (confirmDeleteCardId === item.id) {
                                        setConfirmDeleteCardId(null);
                                        onDeleteCard(item.id);
                                      } else {
                                        setConfirmDeleteCardId(item.id);
                                      }
                                    }}
                                    className={`rounded-[4px] cursor-pointer transition-colors ${
                                      confirmDeleteCardId === item.id
                                        ? 'px-1 py-0.5 bg-[var(--sp-danger)] text-white text-[10px] font-semibold'
                                        : 'p-0.5 text-[var(--sp-text-muted)] hover:text-[var(--sp-danger)] hover:bg-[var(--sp-danger-soft)]'
                                    }`}
                                  >
                                    {confirmDeleteCardId === item.id ? (
                                      '确认'
                                    ) : (
                                      <Trash2 className="w-3 h-3" aria-hidden="true" />
                                    )}
                                  </button>
                                )}
                              </div>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </>
            )}
          </div>

          {/* Bottom Batch & Project Actions */}
          <div className="px-3 py-2.5 border-t border-[var(--sp-border)] space-y-1.5">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={Boolean(exportingBatch)}
                onMouseEnter={onPrepareExport}
                onFocus={onPrepareExport}
                onClick={onExportZip}
                className="sp-btn flex-1 h-[30px] px-2.5 text-[12px] flex items-center justify-center gap-1.5 truncate"
              >
                <FileArchive
                  className="w-3.5 h-3.5 text-[var(--sp-accent)] shrink-0"
                  aria-hidden="true"
                />
                <span className="truncate">
                  {exportingBatch ? exportingBatch.replace(/^zip:\s*/, '') : '批量导出 ZIP'}
                </span>
              </button>
              {exportingBatch && onCancelExportZip && (
                <button
                  type="button"
                  onClick={onCancelExportZip}
                  className="sp-btn h-[30px] px-2.5 text-[12px] text-[var(--sp-danger)] shrink-0"
                >
                  取消
                </button>
              )}
            </div>

            <input
              ref={jsonInputRef}
              type="file"
              accept=".json,application/json"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (file) onImportJson(file);
              }}
            />

            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                disabled={Boolean(exportingBatch)}
                onClick={onExportJson}
                className="sp-btn h-[28px] px-2 text-[11.5px] flex items-center justify-center gap-1"
              >
                <FileJson className="w-3 h-3 text-[var(--sp-text-secondary)]" aria-hidden="true" />
                <span>导出 JSON</span>
              </button>
              <button
                type="button"
                disabled={Boolean(exportingBatch)}
                onClick={() => jsonInputRef.current?.click()}
                className="sp-btn h-[28px] px-2 text-[11.5px] flex items-center justify-center gap-1"
              >
                <Upload className="w-3 h-3 text-[var(--sp-text-secondary)]" aria-hidden="true" />
                <span>导入 JSON</span>
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div
          role="tabpanel"
          id="sidebar-panel-presets"
          aria-labelledby="sidebar-tab-presets"
          className="flex-1 min-h-0 flex flex-col overflow-y-auto sp-scroll"
        >
          <div className="px-3 py-2.5 border-b border-[var(--sp-border)] flex items-center justify-between shrink-0">
            <span className="text-[12px] font-semibold text-[var(--sp-text-secondary)]">
              IP 系列预设
            </span>
            <button
              type="button"
              onClick={() => setCreatingPreset((v) => !v)}
              className="text-[11.5px] font-medium text-[var(--sp-accent)] hover:underline cursor-pointer"
            >
              {creatingPreset ? '取消' : '+ 新建系列'}
            </button>
          </div>

          {creatingPreset ? (
            <div className="p-3 space-y-2.5 border-b border-[var(--sp-border)]">
              <input
                type="text"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="系列名称（如：斗罗大陆）"
                className="sp-input w-full h-[30px] px-2.5 text-[12px]"
              />
              <div className="grid grid-cols-2 gap-1.5">
                <input
                  type="text"
                  value={newCode}
                  onChange={(e) => setNewCode(e.target.value)}
                  placeholder="前缀 (DL/W01)"
                  className="sp-input h-[30px] px-2.5 text-[12px] font-mono"
                />
                <select
                  value={newSide}
                  onChange={(e) => setNewSide(e.target.value as CardSide)}
                  className="sp-input h-[30px] px-2 text-[12px]"
                >
                  <option value="weiss">白翼 Weiß</option>
                  <option value="schwarz">黑翼 Schwarz</option>
                </select>
              </div>
              <input
                type="text"
                value={newCopyright}
                onChange={(e) => setNewCopyright(e.target.value)}
                placeholder="底部版权文字"
                className="sp-input w-full h-[30px] px-2.5 text-[12px]"
              />
              <button
                type="button"
                disabled={!newName.trim() || !newCode.trim()}
                onClick={handleCreatePresetSubmit}
                className="sp-btn-primary w-full h-[30px] text-[12px] flex items-center justify-center gap-1.5"
              >
                <Check className="w-3.5 h-3.5" aria-hidden="true" />
                <span>保存并切换预设</span>
              </button>
            </div>
          ) : presets.length === 0 ? (
            <div className="px-4 py-10 text-center space-y-1.5">
              <p className="text-[12px] font-medium text-[var(--sp-text-secondary)]">
                暂无系列预设
              </p>
              <p className="text-[11px] text-[var(--sp-text-muted)] leading-relaxed">
                点击右上角「+ 新建系列」保存常用编号前缀、阵营、版权与 IP Logo
              </p>
            </div>
          ) : (
            <div className="p-2 space-y-0.5 border-b border-[var(--sp-border)] max-h-[168px] overflow-y-auto sp-scroll shrink-0">
              {presets.map((preset) => {
                const isActive = preset.id === activePreset?.id;
                const count = presetCardCounts.get(preset.id) ?? 0;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => onSelectPreset(preset.id)}
                    className={`w-full text-left px-2.5 py-1.5 rounded-[8px] cursor-pointer transition-colors ${
                      isActive
                        ? 'bg-[var(--sp-accent-soft)]'
                        : 'hover:bg-[var(--sp-surface-hover)]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="text-[12.5px] font-medium truncate text-[var(--sp-text-primary)]">
                        {preset.name}
                      </span>
                      <span className="sp-num text-[10.5px] font-mono text-[var(--sp-text-muted)] shrink-0">
                        {preset.setCode}
                      </span>
                    </div>
                    <div className="text-[11px] text-[var(--sp-text-muted)] mt-0.5 flex items-center justify-between">
                      <span>{preset.side === 'weiss' ? '白翼 Weiß' : '黑翼 Schwarz'}</span>
                      <span className="sp-num">{count} 张卡</span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {activePreset && !creatingPreset && (
            <div className="p-3 space-y-3">
              {/* Apply / Sync / Renumber Actions */}
              <div className="space-y-1.5">
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => onApplyPresetToCard(activePreset)}
                    className="sp-btn h-[28px] px-2 text-[11px] truncate"
                    title="将此系列预设绑定并应用到当前选中的卡片"
                  >
                    应用到当前卡
                  </button>
                  <button
                    type="button"
                    disabled={activePresetCardCount === 0}
                    onClick={() => onSyncPresetToAllCards(activePreset)}
                    className="sp-btn h-[28px] px-2 text-[11px] inline-flex items-center justify-center gap-1 truncate"
                    title="将名称/前缀/阵营/版权/Logo 同步到本系列全部卡片"
                  >
                    <RefreshCw className="w-3 h-3 shrink-0" aria-hidden="true" />
                    <span className="sp-num truncate">同步全部({activePresetCardCount})</span>
                  </button>
                </div>
                <button
                  type="button"
                  disabled={activePresetCardCount === 0}
                  onClick={() => onRenumberSeries(activePreset)}
                  className="sp-btn w-full h-[28px] px-2 text-[11px] inline-flex items-center justify-center gap-1.5"
                  title="按 WS 官方规则重排编号（颜色→卡种→罕贵→等级→费用→力量，TD/PR 自动 T/P 前缀，SR/RRR/OFR/SP/SSP/SEC 自动承接同名平卡编号）"
                >
                  <ListOrdered className="w-3.5 h-3.5 shrink-0 text-[var(--sp-accent)]" aria-hidden="true" />
                  <span className="sp-num truncate">一键规范编号与排序 ({activePresetCardCount})</span>
                </button>
              </div>

              {/* Editable Preset Fields */}
              <div className="pt-2.5 border-t border-[var(--sp-border)] space-y-2">
                <div className="text-[11.5px] font-medium text-[var(--sp-text-secondary)]">
                  编辑预设信息
                </div>
                <input
                  type="text"
                  aria-label="预设系列名称"
                  value={activePreset.name}
                  onChange={(e) =>
                    onUpdatePreset(activePreset.id, { name: e.target.value })
                  }
                  placeholder="系列名称"
                  className="sp-input w-full h-[28px] px-2 text-[12px]"
                />
                <div className="grid grid-cols-2 gap-1.5">
                  <input
                    type="text"
                    aria-label="预设编号前缀"
                    value={activePreset.setCode}
                    onChange={(e) =>
                      onUpdatePreset(activePreset.id, {
                        setCode: e.target.value.toUpperCase(),
                      })
                    }
                    placeholder="前缀 (DL/W01)"
                    className="sp-input h-[28px] px-2 text-[11.5px] font-mono"
                  />
                  <select
                    aria-label="预设阵营"
                    value={activePreset.side}
                    onChange={(e) =>
                      onUpdatePreset(activePreset.id, {
                        side: e.target.value as CardSide,
                      })
                    }
                    className="sp-input h-[28px] px-1.5 text-[11.5px]"
                  >
                    <option value="weiss">白翼 Weiß</option>
                    <option value="schwarz">黑翼 Schwarz</option>
                  </select>
                </div>
                <input
                  type="text"
                  aria-label="预设底部版权文字"
                  value={activePreset.copyright}
                  onChange={(e) =>
                    onUpdatePreset(activePreset.id, { copyright: e.target.value })
                  }
                  placeholder="底部版权文字"
                  className="sp-input w-full h-[28px] px-2 text-[11.5px]"
                />
                <div className="pt-0.5 space-y-1">
                  <div className="flex items-center justify-between gap-1 text-[11px]">
                    <span className="text-[var(--sp-text-secondary)]">SSP 版权框长度</span>
                    <div className="flex items-center gap-1.5">
                      <span className="sp-num text-[10.5px] text-[var(--sp-text-primary)]">
                        {activePreset.spCopyrightWidth ?? SP_COPYRIGHT_WIDTH_DEFAULT}px
                      </span>
                      <button
                        type="button"
                        disabled={!activePreset.copyright.trim()}
                        onClick={() =>
                          onUpdatePreset(
                            activePreset.id,
                            {
                              spCopyrightWidth: estimateSpCopyrightWidth(activePreset.copyright),
                            },
                            true,
                          )
                        }
                        className="sp-btn h-[20px] px-1.5 text-[10px] disabled:opacity-40"
                        title="按当前系列版权文字长度自动贴合 SSP 版权框并同步本系列卡片"
                      >
                        贴合文字
                      </button>
                      {activePreset.spCopyrightWidth !== undefined && (
                        <button
                          type="button"
                          onClick={() =>
                            onUpdatePreset(
                              activePreset.id,
                              { spCopyrightWidth: undefined },
                              true,
                            )
                          }
                          className="text-[10px] text-[var(--sp-text-muted)] hover:text-[var(--sp-text-primary)] cursor-pointer"
                        >
                          重置
                        </button>
                      )}
                    </div>
                  </div>
                  <input
                    type="range"
                    aria-label="预设 SSP 版权框长度"
                    min={SP_COPYRIGHT_WIDTH_MIN}
                    max={SP_COPYRIGHT_WIDTH_MAX}
                    step={2}
                    value={activePreset.spCopyrightWidth ?? SP_COPYRIGHT_WIDTH_DEFAULT}
                    onChange={(e) =>
                      onUpdatePreset(
                        activePreset.id,
                        { spCopyrightWidth: Number(e.target.value) },
                        true,
                      )
                    }
                    className="sp-range"
                  />
                </div>
              </div>

              {/* Series Trait Pool */}
              <div className="pt-2.5 border-t border-[var(--sp-border)] space-y-2">
                <div className="flex items-center justify-between text-[11.5px]">
                  <span className="font-medium text-[var(--sp-text-secondary)]">
                    系列特征
                  </span>
                  <span className="sp-num text-[10.5px] text-[var(--sp-text-muted)]">
                    {(activePreset.defaultTraits ?? []).length} 个
                  </span>
                </div>

                {(activePreset.defaultTraits ?? []).length > 0 && (
                  <div className="flex flex-wrap gap-1">
                    {(activePreset.defaultTraits ?? []).map((trait) => (
                      <span
                        key={trait}
                        className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[6px] text-[11px] font-medium bg-[var(--sp-accent-soft)] text-[var(--sp-accent)]"
                      >
                        <span>《{trait}》</span>
                        <button
                          type="button"
                          aria-label={`移除系列特征 ${trait}`}
                          onClick={() => handleRemovePresetTrait(trait)}
                          className="hover:opacity-75 cursor-pointer"
                        >
                          <X className="w-2.5 h-2.5" aria-hidden="true" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}

                <div className="flex gap-1">
                  <input
                    type="text"
                    aria-label="添加系列特征"
                    value={presetTraitDraft}
                    onChange={(e) => setPresetTraitDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.nativeEvent.isComposing || e.keyCode === 229) return;
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddPresetTrait();
                      }
                    }}
                    placeholder="输入系列特征后回车..."
                    className="sp-input flex-1 min-w-0 h-[26px] px-2 text-[11.5px]"
                  />
                  <button
                    type="button"
                    onClick={handleAddPresetTrait}
                    className="sp-btn h-[26px] px-2 text-[11px] shrink-0"
                  >
                    添加
                  </button>
                </div>
              </div>

              {/* Series IP Logo + Series-Wide Position & Scale Control */}
              <div className="pt-2.5 border-t border-[var(--sp-border)] space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11.5px] font-medium text-[var(--sp-text-secondary)]">
                    系列 IP Logo
                  </span>
                  {activePreset.logoUrl && (
                    <button
                      type="button"
                      onClick={() =>
                        onUpdatePreset(activePreset.id, { logoUrl: undefined }, true)
                      }
                      className="text-[11px] font-medium text-[var(--sp-danger)] hover:underline cursor-pointer"
                    >
                      移除
                    </button>
                  )}
                </div>

                <input
                  ref={logoInputRef}
                  type="file"
                  accept="image/png,image/webp,image/svg+xml,image/*"
                  className="hidden"
                  onChange={handleUploadPresetLogo}
                />

                {activePreset.logoUrl && (
                  <div className="flex items-center justify-center px-2.5 py-1.5 rounded-[8px] bg-[var(--sp-surface-subtle)] border border-[var(--sp-border)]">
                    <img
                      src={activePreset.logoUrl}
                      alt="IP Logo"
                      className="h-7 max-w-[168px] object-contain"
                    />
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => logoInputRef.current?.click()}
                  className="sp-btn w-full h-[28px] px-2.5 text-[11.5px] flex items-center justify-center gap-1.5"
                >
                  <ImageIcon className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{activePreset.logoUrl ? '更换系列 Logo' : '上传透明 Logo'}</span>
                </button>

                {activePreset.logoUrl && (
                  <PositionScalePad
                    title="整套 Logo 位置"
                    offsetX={activePreset.logoOffsetX ?? 0}
                    offsetY={activePreset.logoOffsetY ?? 0}
                    scale={activePreset.logoScale ?? 1}
                    minScale={0.5}
                    maxScale={1.8}
                    stepScale={0.05}
                    minOffset={-120}
                    maxOffset={120}
                    onChange={(patch) =>
                      onUpdatePreset(
                        activePreset.id,
                        {
                          ...(patch.offsetX !== undefined
                            ? { logoOffsetX: patch.offsetX }
                            : {}),
                          ...(patch.offsetY !== undefined
                            ? { logoOffsetY: patch.offsetY }
                            : {}),
                          ...(patch.scale !== undefined
                            ? { logoScale: patch.scale }
                            : {}),
                        },
                        true,
                      )
                    }
                    onReset={() =>
                      onUpdatePreset(
                        activePreset.id,
                        {
                          logoOffsetX: 0,
                          logoOffsetY: 0,
                          logoScale: 1,
                        },
                        true,
                      )
                    }
                  >
                    <div className="flex items-center justify-between pt-2 border-t border-[var(--sp-border)] text-[11px]">
                      <span className="text-[var(--sp-text-secondary)]">高潮位置</span>
                      <div className="sp-segmented grid-cols-3 h-[24px] w-[150px]">
                        {(['right', 'left', 'top-right'] as const).map((pos) => (
                          <button
                            key={pos}
                            type="button"
                            aria-pressed={(activePreset.cxLogoPosition ?? 'right') === pos}
                            onClick={() =>
                              onUpdatePreset(activePreset.id, { cxLogoPosition: pos }, true)
                            }
                            className="sp-segmented-item text-[10.5px]"
                          >
                            {pos === 'right' ? '右下' : pos === 'left' ? '左下' : '右上'}
                          </button>
                        ))}
                      </div>
                    </div>
                  </PositionScalePad>
                )}
              </div>

              {/* Delete Preset */}
              <div className="pt-2 border-t border-[var(--sp-border)] flex justify-end">
                <button
                  type="button"
                  onClick={() => {
                    if (confirmDeletePresetId === activePreset.id) {
                      setConfirmDeletePresetId(null);
                      onDeletePreset(activePreset.id);
                    } else {
                      setConfirmDeletePresetId(activePreset.id);
                    }
                  }}
                  className={`text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer rounded-[6px] transition-colors ${
                    confirmDeletePresetId === activePreset.id
                      ? 'px-2 py-1 bg-[var(--sp-danger)] text-white'
                      : 'text-[var(--sp-danger)] hover:underline'
                  }`}
                >
                  <Trash2 className="w-3 h-3" aria-hidden="true" />
                  <span>
                    {confirmDeletePresetId === activePreset.id
                      ? `再次点击确认删除「${activePreset.name}」`
                      : '删除此系列预设'}
                  </span>
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </aside>
  );
});
