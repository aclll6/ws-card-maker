import {
  Bell,
  Bold,
  Check,
  ChevronDown,
  Crop,
  FlipHorizontal2,
  ImagePlus,
  Minus,
  Plus,
  RotateCcw,
  Shield,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import {
  memo,
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type KeyboardEvent,
} from 'react';
import { useI18n, type TranslationKey } from '../../i18n';
import {
  SP_COPYRIGHT_WIDTH_DEFAULT,
  SP_COPYRIGHT_WIDTH_MAX,
  SP_COPYRIGHT_WIDTH_MIN,
  estimateSpCopyrightWidth,
  type ArtworkConfig,
  type CardColor,
  type CardLanguage,
  type CardSide,
  type CardType,
  type FoilMode,
  type SignatureConfig,
  type SignatureFinish,
  type TriggerType,
  type WSCardData,
} from '../../types/card';
import {
  getDefaultClimaxEffect,
  isDefaultOrEmptyClimaxEffect,
  shouldAutoAddSoulSecondary,
} from '../../utils/climaxEffects';
import { getTriggerAssetPath } from '../../utils/mseAssets';
import { uploadStudioImage } from '../../utils/storage';
import { CnSymbolIcon } from '../icons/CnSymbols';
import { PositionScalePad } from './PositionScalePad';

export interface StudioInspectorProps {
  card: WSCardData;
  presetTraits?: string[];
  presetName?: string;
  onChange: (patch: Partial<WSCardData>) => void;
  onChangeCard?: (cardId: string, patch: Partial<WSCardData>) => void;
  onArtworkChange: (patch: Partial<ArtworkConfig>) => void;
  onOpenCropModal: () => void;
  onFlipArtwork: () => void;
  onResetArtwork: () => void;
  onNotice?: (msg: string) => void;
}

type InspectorTab = 'params' | 'copy' | 'visual';

const TABS: { id: InspectorTab; labelKey: TranslationKey }[] = [
  { id: 'params', labelKey: 'inspector.tabParams' },
  { id: 'copy', labelKey: 'inspector.tabCopy' },
  { id: 'visual', labelKey: 'inspector.tabVisual' },
];

const CARD_TYPES: { value: CardType; labelKey: TranslationKey }[] = [
  { value: 'CH', labelKey: 'ws.cardType.CH' },
  { value: 'EV', labelKey: 'ws.cardType.EV' },
  { value: 'CX', labelKey: 'ws.cardType.CX' },
];

const COLORS: { value: CardColor; labelKey: TranslationKey; hex: string }[] = [
  { value: 'yellow', labelKey: 'ws.color.yellow', hex: '#eab308' },
  { value: 'green', labelKey: 'ws.color.green', hex: '#22c55e' },
  { value: 'red', labelKey: 'ws.color.red', hex: '#ef4444' },
  { value: 'blue', labelKey: 'ws.color.blue', hex: '#3b82f6' },
];

const SIDES: { value: CardSide; labelKey: TranslationKey }[] = [
  { value: 'weiss', labelKey: 'ws.side.weiss' },
  { value: 'schwarz', labelKey: 'ws.side.schwarz' },
];

const TRIGGER_OPTIONS: { value: TriggerType; labelKey: TranslationKey }[] = [
  { value: 'none', labelKey: 'ws.trigger.none' },
  { value: 'soul', labelKey: 'ws.trigger.soul' },
  { value: 'door', labelKey: 'ws.trigger.door' },
  { value: 'gate', labelKey: 'ws.trigger.gate' },
  { value: 'book', labelKey: 'ws.trigger.book' },
  { value: 'bag', labelKey: 'ws.trigger.bag' },
  { value: 'wind', labelKey: 'ws.trigger.wind' },
  { value: 'shot', labelKey: 'ws.trigger.shot' },
  { value: 'treasure', labelKey: 'ws.trigger.treasure' },
  { value: 'standby', labelKey: 'ws.trigger.standby' },
  { value: 'choice', labelKey: 'ws.trigger.choice' },
  { value: 'chance', labelKey: 'ws.trigger.chance' },
  { value: 'discovery', labelKey: 'ws.trigger.discovery' },
  { value: 'focus', labelKey: 'ws.trigger.focus' },
  { value: 'recover', labelKey: 'ws.trigger.recover' },
];

const CH_EV_TRIGGERS: { value: TriggerType; labelKey: TranslationKey }[] = [
  { value: 'none', labelKey: 'ws.trigger.none' },
  { value: 'soul', labelKey: 'ws.trigger.soulPlusOne' },
];

const CARD_LANGUAGES: { value: CardLanguage; label: string }[] = [
  { value: 'zh', label: '简中' },
  { value: 'ja', label: '日本語' },
  { value: 'en', label: 'EN' },
];

const FOIL_MODES: { value: FoilMode; labelKey: TranslationKey }[] = [
  { value: 'none', labelKey: 'ws.foil.none' },
  { value: 'sp', labelKey: 'ws.foil.sp' },
];

const SIGNATURE_FINISHES: { value: SignatureFinish; labelKey: TranslationKey }[] = [
  { value: 'gold', labelKey: 'inspector.finish.gold' },
  { value: 'silver', labelKey: 'inspector.finish.silver' },
  { value: 'holo', labelKey: 'inspector.finish.holo' },
  { value: 'original', labelKey: 'inspector.finish.original' },
];

const DEFAULT_SIGNATURE: SignatureConfig = {
  enabled: false,
  finish: 'gold',
  text: '',
  x: 72,
  y: 74,
  scale: 1,
  rotation: -8,
  opacity: 0.95,
};

const RARITIES = [
  'C',
  'U',
  'R',
  'RR',
  'RR+',
  'CR',
  'CC',
  'TD',
  'PR',
  'SR',
  'RRR',
  'OFR',
  'SP',
  'SSP',
  'SEC',
];

interface ShortcodeItem {
  token: string;
  code: string;
  label: string;
  cursorOffset?: number;
  cursorEndOffset?: number;
}

const SHORTCODE_GROUPS_BY_LANG: Record<CardLanguage, ShortcodeItem[]> = {
  zh: [
    { token: '永', code: '[永]', label: '永续' },
    { token: '自', code: '[自]', label: '自动' },
    { token: '起', code: '[起]', label: '起动' },
    { token: '高潮联动', code: '[联动]', label: '高潮联动' },
    { token: '回放', code: '[回放]', label: '回放' },
    { token: '游戏1', code: '[游戏1]', label: '游戏1次' },
    { token: '回合1', code: '[回合1]', label: '回合1次' },
    { token: '回合2', code: '[回合2]', label: '回合2次' },
    { token: '回合3', code: '[回合3]', label: '回合3次' },
    { token: '闹铃', code: '[闹铃]', label: '闹铃' },
    {
      token: '助太刀图标',
      code: '[助太刀 等级]',
      label: '助太刀（拳头+加攻+等级）',
      cursorOffset: 4,
    },
    {
      token: '链接图标',
      code: '[链接:名称]',
      label: '链接（链条图标+自定义加粗名称）',
      cursorOffset: 4,
      cursorEndOffset: 6,
    },
    { token: '经验', code: '[经验]', label: '经验' },
    { token: '集中', code: '[集中]', label: '集中' },
    { token: '共鸣', code: '[共鸣]', label: '共鸣' },
    { token: '记忆', code: '[记忆]', label: '记忆' },
    { token: '继承', code: '[继承]', label: '继承' },
    { token: '应援', code: '[应援]', label: '应援' },
    { token: '再演', code: '[再演]', label: '再演' },
    { token: '羁绊', code: '[羁绊]', label: '羁绊' },
    { token: '大活跃', code: '[大活跃]', label: '大活跃' },
    { token: '加速', code: '[加速]', label: '加速' },
    { token: '切换', code: '[切换]', label: '切换' },
    { token: '横置', code: '[横置]', label: '横置' },
    { token: '倒置', code: '[倒置]', label: '倒置' },
    { token: '竖置', code: '[竖置]', label: '竖置' },
    { token: '魂', code: '[魂]', label: '魂' },
    { token: '回归', code: '[回归]', label: '回归' },
    { token: '门', code: '[门]', label: '门' },
    { token: '抽取', code: '[抽取]', label: '抽取' },
    { token: '储备', code: '[储备]', label: '储备' },
    { token: '返回', code: '[返回]', label: '返回' },
    { token: '射击', code: '[射击]', label: '射击' },
    { token: '宝物', code: '[宝物]', label: '宝物' },
    { token: '待机', code: '[待机]', label: '待机' },
    { token: '选择', code: '[选择]', label: '选择' },
    { token: '机会', code: '[机会]', label: '机会' },
    { token: '探索', code: '[探索]', label: '探索' },
    { token: '焦点', code: '[焦点]', label: '焦点' },
    { token: '恢复', code: '[恢复]', label: '恢复' },
  ],
  ja: [
    { token: '永', code: '【永】', label: '永続' },
    { token: '自', code: '【自】', label: '自動' },
    { token: '起', code: '【起】', label: '起動' },
    { token: '高潮联动', code: '【CXコンボ】', label: 'CXコンボ' },
    { token: '回放', code: '【リプレイ】', label: 'リプレイ' },
    { token: '游戏1', code: '【ゲーム1】', label: 'ゲーム1' },
    { token: '回合1', code: '【ターン1】', label: 'ターン1' },
    { token: '回合2', code: '【ターン2】', label: 'ターン2' },
    { token: '回合3', code: '【ターン3】', label: 'ターン3' },
    { token: '闹铃', code: '【アラーム】', label: 'アラーム' },
    {
      token: '助太刀图标',
      code: '【助太刀 レベル】',
      label: '助太刀（拳+パワー+レベル）',
      cursorOffset: 4,
    },
    {
      token: '链接图标',
      code: '【リンク：名前】',
      label: 'リンク（アイコン+太字名称）',
      cursorOffset: 5,
      cursorEndOffset: 7,
    },
    { token: '経験', code: '【経験】', label: '経験' },
    { token: '集中', code: '【集中】', label: '集中' },
    { token: '共鳴', code: '【共鳴】', label: '共鳴' },
    { token: '記憶', code: '【記憶】', label: '記憶' },
    { token: '継承', code: '【継承】', label: '継承' },
    { token: '応援', code: '【応援】', label: '応援' },
    { token: 'アンコール', code: '【アンコール】', label: 'アンコール' },
    { token: '絆', code: '【絆】', label: '絆' },
    { token: '大活躍', code: '【大活躍】', label: '大活躍' },
    { token: '加速', code: '【加速】', label: '加速' },
    { token: 'シフト', code: '【シフト】', label: 'シフト' },
    { token: 'チェンジ', code: '【チェンジ】', label: 'チェンジ' },
    { token: '横置', code: '【レスト】', label: 'レスト' },
    { token: '倒置', code: '【リバース】', label: 'リバース' },
    { token: '竖置', code: '【スタンド】', label: 'スタンド' },
    { token: '魂', code: '【ソウル】', label: 'ソウル' },
    { token: '回归', code: '【カムバック】', label: 'カムバック' },
    { token: '门', code: '【ゲート】', label: 'ゲート' },
    { token: '抽取', code: '【ドロー】', label: 'ドロー' },
    { token: '储备', code: '【プール】', label: 'プール' },
    { token: '返回', code: '【リターン】', label: 'リターン' },
    { token: '射击', code: '【ショット】', label: 'ショット' },
    { token: '宝物', code: '【トレジャー】', label: 'トレジャー' },
    { token: '待机', code: '【スタンバイ】', label: 'スタンバイ' },
    { token: '选择', code: '【チョイス】', label: 'チョイス' },
    { token: '机会', code: '【チャンス】', label: 'チャンス' },
    { token: '探索', code: '【ディスカバリー】', label: 'ディスカバリー' },
    { token: '焦点', code: '【フォーカス】', label: 'フォーカス' },
    { token: '恢复', code: '【リカバリー】', label: 'リカバリー' },
  ],
  en: [
    { token: '永', code: '[CONT]', label: 'CONT' },
    { token: '自', code: '[AUTO]', label: 'AUTO' },
    { token: '起', code: '[ACT]', label: 'ACT' },
    { token: '高潮联动', code: '[CXCOMBO]', label: 'CXCOMBO' },
    { token: '回放', code: '[Replay]', label: 'REPLAY' },
    { token: '游戏1', code: '[1/Game]', label: '1/GAME' },
    { token: '回合1', code: '[1/Turn]', label: '1/TURN' },
    { token: '回合2', code: '[2/Turn]', label: '2/TURN' },
    { token: '回合3', code: '[3/Turn]', label: '3/TURN' },
    { token: '闹铃', code: '[Alarm]', label: 'Alarm' },
    {
      token: '助太刀图标',
      code: '[Backup , Level ]',
      label: 'Backup (Power, Level)',
      cursorOffset: 8,
    },
    {
      token: '链接图标',
      code: '[Link:Name]',
      label: 'Link (Icon + Bold Name)',
      cursorOffset: 6,
      cursorEndOffset: 10,
    },
    { token: 'Experience', code: '[Experience]', label: 'Experience' },
    { token: 'Brainstorm', code: '[Brainstorm]', label: 'Brainstorm' },
    { token: 'Resonance', code: '[Resonance]', label: 'Resonance' },
    { token: 'Memory', code: '[Memory]', label: 'Memory' },
    { token: 'Assist', code: '[Assist]', label: 'Assist' },
    { token: 'Encore', code: '[Encore]', label: 'Encore' },
    { token: 'Bond', code: '[Bond]', label: 'Bond' },
    { token: 'Great Performance', code: '[Great Performance]', label: 'Great Performance' },
    { token: 'Accelerate', code: '[Accelerate]', label: 'Accelerate' },
    { token: 'Shift', code: '[Shift]', label: 'Shift' },
    { token: 'Change', code: '[Change]', label: 'Change' },
    { token: '横置', code: '[Rest]', label: 'Rest' },
    { token: '倒置', code: '[Reverse]', label: 'Reverse' },
    { token: '竖置', code: '[Stand]', label: 'Stand' },
    { token: '魂', code: '[Soul]', label: 'Soul' },
    { token: '回归', code: '[Comeback]', label: 'Comeback' },
    { token: '门', code: '[Gate]', label: 'Gate' },
    { token: '抽取', code: '[Draw]', label: 'Draw' },
    { token: '储备', code: '[Pool]', label: 'Pool' },
    { token: '返回', code: '[Return]', label: 'Return' },
    { token: '射击', code: '[Shot]', label: 'Shot' },
    { token: '宝物', code: '[Treasure]', label: 'Treasure' },
    { token: '待机', code: '[Standby]', label: 'Standby' },
    { token: '选择', code: '[Choice]', label: 'Choice' },
    { token: '机会', code: '[Chance]', label: 'Chance' },
    { token: '探索', code: '[Discovery]', label: 'Discovery' },
    { token: '焦点', code: '[Focus]', label: 'Focus' },
    { token: '恢复', code: '[Recovery]', label: 'Recovery' },
  ],
};

export const StudioInspector = memo(function StudioInspector({
  card,
  presetTraits = [],
  presetName,
  onChange,
  onChangeCard,
  onArtworkChange,
  onOpenCropModal,
  onFlipArtwork,
  onResetArtwork,
  onNotice,
}: StudioInspectorProps) {
  const { t } = useI18n();
  const [activeTab, setActiveTab] = useState<InspectorTab>('params');
  const [traitDraft, setTraitDraft] = useState('');
  const [uploadingArt, setUploadingArt] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [cxTriggerSlot, setCxTriggerSlot] = useState<'primary' | 'secondary'>('primary');
  const [showMoreTriggers, setShowMoreTriggers] = useState(
    card.trigger !== 'none' && card.trigger !== 'soul',
  );
  const [showSerialPad, setShowSerialPad] = useState(false);

  const artworkInputRef = useRef<HTMLInputElement>(null);
  const logoInputRef = useRef<HTMLInputElement>(null);
  const sigInputRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    setShowMoreTriggers(card.trigger !== 'none' && card.trigger !== 'soul');
    setCxTriggerSlot('primary');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [card.id]);

  const isClimax = card.cardType === 'CX';
  const isChara = card.cardType === 'CH';
  const signature = card.signature ?? DEFAULT_SIGNATURE;
  const activeCounter = Boolean(card.hasCounter || card.backupIcon === 'backup');
  const activeAlarm = Boolean(card.hasAlarm || card.backupIcon === 'clock');
  const hasArtwork = Boolean(card.artwork.fileUrl);

  const updateSignature = (patch: Partial<SignatureConfig>) => {
    onChange({
      signature: {
        ...signature,
        ...patch,
      },
    });
  };

  const handleTabKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const idx = TABS.findIndex((t) => t.id === activeTab);
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      setActiveTab(TABS[(idx + 1) % TABS.length].id);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      setActiveTab(TABS[(idx - 1 + TABS.length) % TABS.length].id);
    } else if (e.key === 'Home') {
      e.preventDefault();
      setActiveTab(TABS[0].id);
    } else if (e.key === 'End') {
      e.preventDefault();
      setActiveTab(TABS[TABS.length - 1].id);
    }
  };

  const handleArtworkSelect = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const targetCardId = card.id;
    setUploadingArt(true);
    try {
      const url = await uploadStudioImage(file);
      const patch: Partial<WSCardData> = {
        artwork: {
          fileUrl: url,
          x: 0,
          y: 0,
          scale: 1,
          rotation: 0,
          flipX: false,
          crop: undefined,
        },
      };
      if (onChangeCard) onChangeCard(targetCardId, patch);
      else onChange(patch);
      onNotice?.(t('inspector.noticeArtImported'));
    } catch (err) {
      console.error('Artwork upload failed:', err);
      onNotice?.(err instanceof Error ? err.message : t('inspector.noticeArtFailed'));
    } finally {
      setUploadingArt(false);
    }
  };

  const handleLogoSelect = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const targetCardId = card.id;
    setUploadingLogo(true);
    try {
      const url = await uploadStudioImage(file);
      if (onChangeCard) onChangeCard(targetCardId, { logoUrl: url });
      else onChange({ logoUrl: url });
      onNotice?.(t('inspector.noticeLogoUpdated'));
    } catch (err) {
      console.error('Logo upload failed:', err);
      onNotice?.(err instanceof Error ? err.message : t('inspector.noticeLogoFailed'));
    } finally {
      setUploadingLogo(false);
    }
  };

  const handleSignatureSelect = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const targetCardId = card.id;
    const targetSig = signature;
    try {
      const url = await uploadStudioImage(file);
      const patch: Partial<WSCardData> = {
        signature: { ...targetSig, enabled: true, imageUrl: url },
      };
      if (onChangeCard) onChangeCard(targetCardId, patch);
      else onChange(patch);
      onNotice?.(t('inspector.noticeSigUploaded'));
    } catch (err) {
      console.error('Signature upload failed:', err);
      onNotice?.(err instanceof Error ? err.message : t('inspector.noticeSigFailed'));
    }
  };

  const insertShortcodeAtCursor = (
    code: string,
    cursorOffset?: number,
    cursorEndOffset?: number,
  ) => {
    const textarea = textareaRef.current;
    const current = card.effectText;
    if (!textarea) {
      onChange({ effectText: `${current}${code}` });
      return;
    }
    const start = textarea.selectionStart ?? current.length;
    const end = textarea.selectionEnd ?? current.length;
    const nextText = `${current.slice(0, start)}${code}${current.slice(end)}`;
    onChange({ effectText: nextText });

    requestAnimationFrame(() => {
      textarea.focus();
      const cursorStart = start + (cursorOffset ?? code.length);
      const cursorEnd = start + (cursorEndOffset ?? cursorOffset ?? code.length);
      textarea.setSelectionRange(cursorStart, cursorEnd);
    });
  };

  const toggleBoldSelection = () => {
    const textarea = textareaRef.current;
    const current = card.effectText;
    if (!textarea) return;
    const start = textarea.selectionStart ?? current.length;
    const end = textarea.selectionEnd ?? current.length;

    if (start === end) {
      const placeholder =
        cardLanguage === 'en' ? 'Bold Text' : cardLanguage === 'ja' ? '太字テキスト' : '加粗文字';
      const nextText = `${current.slice(0, start)}**${placeholder}**${current.slice(end)}`;
      onChange({ effectText: nextText });
      requestAnimationFrame(() => {
        textarea.focus();
        textarea.setSelectionRange(start + 2, start + 2 + placeholder.length);
      });
      return;
    }

    const selected = current.slice(start, end);

    // Case 1: Selected text itself starts and ends with **...** (single line)
    if (
      !selected.includes('\n') &&
      selected.startsWith('**') &&
      selected.endsWith('**') &&
      selected.length > 4
    ) {
      const inner = selected.slice(2, -2);
      const nextText = `${current.slice(0, start)}${inner}${current.slice(end)}`;
      onChange({ effectText: nextText });
      requestAnimationFrame(() => {
        textarea.focus();
        textarea.setSelectionRange(start, start + inner.length);
      });
      return;
    }

    // Case 2: Immediately wrapped by ** before start and ** after end (single line)
    if (
      !selected.includes('\n') &&
      start >= 2 &&
      current.slice(start - 2, start) === '**' &&
      current.slice(end, end + 2) === '**'
    ) {
      const nextText = `${current.slice(0, start - 2)}${selected}${current.slice(end + 2)}`;
      onChange({ effectText: nextText });
      requestAnimationFrame(() => {
        textarea.focus();
        textarea.setSelectionRange(start - 2, end - 2);
      });
      return;
    }

    // Case 3: Multi-line selection — toggle **...** per non-empty line
    if (selected.includes('\n')) {
      const lines = selected.split('\n');
      const nonEmpty = lines.filter((line) => line.trim().length > 0);
      const allBold =
        nonEmpty.length > 0 &&
        nonEmpty.every((line) => line.startsWith('**') && line.endsWith('**') && line.length > 4);
      const transformed = lines
        .map((line) => {
          if (line.trim().length === 0) return line;
          if (allBold) return line.slice(2, -2);
          if (line.startsWith('**') && line.endsWith('**') && line.length > 4) return line;
          return `**${line}**`;
        })
        .join('\n');
      const nextText = `${current.slice(0, start)}${transformed}${current.slice(end)}`;
      onChange({ effectText: nextText });
      requestAnimationFrame(() => {
        textarea.focus();
        textarea.setSelectionRange(start, start + transformed.length);
      });
      return;
    }

    // Case 4: Normal single-line selection — wrap in **...** and keep inner text selected
    const nextText = `${current.slice(0, start)}**${selected}**${current.slice(end)}`;
    onChange({ effectText: nextText });
    requestAnimationFrame(() => {
      textarea.focus();
      textarea.setSelectionRange(start + 2, end + 2);
    });
  };

  const unwrapRedTag = (text: string): string | null => {
    const m = /^(\[|【)(?:红|赤|red)\s*[:：](.*)(\]|】)$/i.exec(text);
    if (!m) return null;
    const openChar = m[1];
    const closeChar = m[3];
    if ((openChar === '[' && closeChar !== ']') || (openChar === '【' && closeChar !== '】')) {
      return null;
    }
    if (!m[2]) return null;
    let depth = 0;
    for (let i = 0; i < text.length; i += 1) {
      if (text[i] === openChar) depth += 1;
      else if (text[i] === closeChar) {
        depth -= 1;
        if (depth === 0 && i !== text.length - 1) return null;
      }
    }
    return depth === 0 ? m[2] : null;
  };

  const cardLanguage: CardLanguage = card.language ?? 'zh';
  const shortcodeGroups = SHORTCODE_GROUPS_BY_LANG[cardLanguage];

  const toggleRedSelection = () => {
    const textarea = textareaRef.current;
    const current = card.effectText;
    if (!textarea) return;
    const start = textarea.selectionStart ?? current.length;
    const end = textarea.selectionEnd ?? current.length;
    const redOpen =
      cardLanguage === 'en' ? '[Red:' : cardLanguage === 'ja' ? '【赤：' : '[红:';
    const redClose = cardLanguage === 'ja' ? '】' : ']';

    if (start === end) {
      const placeholder =
        cardLanguage === 'en' ? 'Red Text' : cardLanguage === 'ja' ? '赤テキスト' : '红色文字';
      const nextText = `${current.slice(0, start)}${redOpen}${placeholder}${redClose}${current.slice(end)}`;
      onChange({ effectText: nextText });
      requestAnimationFrame(() => {
        textarea.focus();
        textarea.setSelectionRange(
          start + redOpen.length,
          start + redOpen.length + placeholder.length,
        );
      });
      return;
    }

    const selected = current.slice(start, end);

    // Case 1: Selected single-line text is already wrapped in [红:...] / [赤:...] / [Red:...]
    if (!selected.includes('\n')) {
      const unwrapped = unwrapRedTag(selected);
      if (unwrapped !== null) {
        const nextText = `${current.slice(0, start)}${unwrapped}${current.slice(end)}`;
        onChange({ effectText: nextText });
        requestAnimationFrame(() => {
          textarea.focus();
          textarea.setSelectionRange(start, start + unwrapped.length);
        });
        return;
      }

      // Case 2: Immediately surrounded by [红:...] / [赤:...] / [Red:...]
      const beforeMatch = /(\[|【)(?:红|赤|red)\s*[:：]$/i.exec(current.slice(0, start));
      const after1 = current.slice(end, end + 1);
      if (
        beforeMatch &&
        ((beforeMatch[1] === '[' && after1 === ']') ||
          (beforeMatch[1] === '【' && after1 === '】'))
      ) {
        const prefixLen = beforeMatch[0].length;
        const nextText = `${current.slice(0, start - prefixLen)}${selected}${current.slice(end + 1)}`;
        onChange({ effectText: nextText });
        requestAnimationFrame(() => {
          textarea.focus();
          textarea.setSelectionRange(start - prefixLen, end - prefixLen);
        });
        return;
      }
    }

    // Case 3: Multi-line selection — toggle red tag per non-empty line
    if (selected.includes('\n')) {
      const lines = selected.split('\n');
      const nonEmpty = lines.filter((line) => line.trim().length > 0);
      const allRed =
        nonEmpty.length > 0 && nonEmpty.every((line) => unwrapRedTag(line) !== null);
      const transformed = lines
        .map((line) => {
          if (line.trim().length === 0) return line;
          const unwrapped = unwrapRedTag(line);
          if (allRed) return unwrapped ?? line;
          if (unwrapped !== null) return line;
          return `${redOpen}${line}${redClose}`;
        })
        .join('\n');
      const nextText = `${current.slice(0, start)}${transformed}${current.slice(end)}`;
      onChange({ effectText: nextText });
      requestAnimationFrame(() => {
        textarea.focus();
        textarea.setSelectionRange(start, start + transformed.length);
      });
      return;
    }

    // Case 4: Normal single-line selection — wrap in red tag and keep inner text selected
    const nextText = `${current.slice(0, start)}${redOpen}${selected}${redClose}${current.slice(end)}`;
    onChange({ effectText: nextText });
    requestAnimationFrame(() => {
      textarea.focus();
      textarea.setSelectionRange(start + redOpen.length, end + redOpen.length);
    });
  };

  const addTrait = () => {
    const clean = traitDraft.trim().replace(/^[《<]+|[》>]+$/g, '').trim();
    if (!clean || card.traits.length >= 3) return;
    if (!card.traits.includes(clean)) {
      onChange({ traits: [...card.traits, clean] });
    }
    setTraitDraft('');
  };

  const toggleCardTrait = (trait: string) => {
    if (card.traits.includes(trait)) {
      onChange({ traits: card.traits.filter((t) => t !== trait) });
      return;
    }
    if (card.traits.length >= 3) return;
    onChange({ traits: [...card.traits, trait] });
  };

  const removeTrait = (idx: number) => {
    onChange({
      traits: card.traits.filter((_, i) => i !== idx),
    });
  };

  const hasCustomSerialOffset =
    (card.cardNumberOffsetX ?? 0) !== 0 ||
    (card.cardNumberOffsetY ?? 0) !== 0 ||
    (card.cardNumberScale ?? 1) !== 1;

  return (
    <aside
      aria-label={t('inspector.ariaLabel')}
      className="sp-sidebar w-[356px] shrink-0 h-full border-l border-[var(--sp-border)] flex flex-col overflow-hidden"
    >
      {/* Top 3-Segment Tabs */}
      <div className="px-3.5 pt-2.5 pb-2 border-b border-[var(--sp-border)] select-none">
        <div
          role="tablist"
          aria-label={t('inspector.tabsLabel')}
          onKeyDown={handleTabKeyDown}
          className="sp-segmented grid-cols-3 h-[30px]"
        >
          {TABS.map((tab) => {
            const selected = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                id={`inspector-tab-${tab.id}`}
                aria-selected={selected}
                aria-controls={`inspector-panel-${tab.id}`}
                tabIndex={selected ? 0 : -1}
                onClick={() => setActiveTab(tab.id)}
                className="sp-segmented-item text-[12px]"
              >
                {t(tab.labelKey)}
              </button>
            );
          })}
        </div>
      </div>

      {/* Scrollable Inspector Content */}
      <div className="flex-1 min-h-0 overflow-y-auto sp-scroll">
        {/* TAB 1: PARAMS */}
        {activeTab === 'params' && (
          <div
            role="tabpanel"
            id="inspector-panel-params"
            aria-labelledby="inspector-tab-params"
            className="divide-y divide-[var(--sp-border)]"
          >
            {/* Section 1: Card Type, Color, Side, Frame Style */}
            <section className="px-4 py-3.5 space-y-3">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11.5px] font-medium text-[var(--sp-text-secondary)]">
                    {t('inspector.cardType')}
                  </span>
                  <span className="text-[11px] text-[var(--sp-text-muted)]">
                    {isClimax ? t('inspector.ratioLandscape') : t('inspector.ratioPortrait')}
                  </span>
                </div>
                <div className="sp-segmented grid-cols-3 h-[30px]">
                  {CARD_TYPES.map((item) => {
                    const active = card.cardType === item.value;
                    return (
                      <button
                        key={item.value}
                        type="button"
                        aria-pressed={active}
                        onClick={() => {
                          if (item.value === 'CX') {
                            const defaultEffect = getDefaultClimaxEffect(
                              card.trigger,
                              cardLanguage,
                            );
                            onChange({
                              cardType: 'CX',
                              ...(shouldAutoAddSoulSecondary(card.trigger) && !card.secondaryTrigger
                                ? { secondaryTrigger: 'soul' }
                                : {}),
                              ...(defaultEffect && isDefaultOrEmptyClimaxEffect(card.effectText)
                                ? { effectText: defaultEffect }
                                : {}),
                            });
                          } else {
                            const validChEvTrigger =
                              card.trigger === 'none' || card.trigger === 'soul'
                                ? card.trigger
                                : 'none';
                            onChange({
                              cardType: item.value,
                              trigger: validChEvTrigger,
                              secondaryTrigger: undefined,
                            });
                          }
                        }}
                        className="sp-segmented-item text-[11.5px] px-1 truncate"
                      >
                        {t(item.labelKey)}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex items-center justify-between gap-3">
                <span className="text-[11.5px] font-medium text-[var(--sp-text-secondary)]">
                  {t('inspector.color')}
                </span>
                <div className="flex items-center gap-2.5 pr-1" role="group" aria-label={t('inspector.colorGroup')}>
                  {COLORS.map((c) => {
                    const active = card.color === c.value;
                    const colorLabel = t(c.labelKey);
                    return (
                      <button
                        key={c.value}
                        type="button"
                        title={colorLabel}
                        aria-label={t('inspector.colorAria', { color: colorLabel })}
                        aria-pressed={active}
                        onClick={() => onChange({ color: c.value })}
                        className="w-[22px] h-[22px] rounded-full cursor-pointer transition-transform"
                        style={{
                          backgroundColor: c.hex,
                          transform: active ? 'scale(1.06)' : 'scale(1)',
                          boxShadow: active
                            ? `0 0 0 1.5px var(--sp-chrome-bg), 0 0 0 3.5px ${c.hex}`
                            : 'inset 0 1px 2px rgba(255,255,255,0.45), 0 1px 2px rgba(0,0,0,0.18)',
                        }}
                      />
                    );
                  })}
                </div>
              </div>

              <div className="flex items-center justify-between gap-2">
                <span className="text-[11.5px] font-medium text-[var(--sp-text-secondary)] shrink-0">
                  {t('inspector.side')}
                </span>
                <div className="sp-segmented grid-cols-2 h-[28px] flex-1 max-w-[244px]">
                  {SIDES.map((s) => (
                    <button
                      key={s.value}
                      type="button"
                      title={t(s.labelKey)}
                      aria-pressed={card.side === s.value}
                      onClick={() => onChange({ side: s.value })}
                      className="sp-segmented-item text-[10.5px] px-1 truncate"
                    >
                      {t(s.labelKey)}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-between gap-3">
                <span className="text-[11.5px] font-medium text-[var(--sp-text-secondary)] shrink-0">
                  {t('inspector.cardStyle')}
                </span>
                <div className="sp-segmented grid-cols-2 h-[28px] w-[216px]">
                  {FOIL_MODES.map((m) => {
                    const active =
                      m.value === 'none'
                        ? card.foilMode === 'none'
                        : card.foilMode !== 'none';
                    return (
                      <button
                        key={m.value}
                        type="button"
                        aria-pressed={active}
                        onClick={() => onChange({ foilMode: m.value })}
                        className="sp-segmented-item text-[11.5px]"
                      >
                        {t(m.labelKey)}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex items-center justify-between gap-3">
                <span className="text-[11.5px] font-medium text-[var(--sp-text-secondary)] shrink-0">
                  {t('inspector.cardLanguage')}
                </span>
                <div
                  className="sp-segmented grid-cols-3 h-[28px] w-[216px]"
                  role="group"
                  aria-label={t('inspector.cardLanguage')}
                >
                  {CARD_LANGUAGES.map((lang) => (
                    <button
                      key={lang.value}
                      type="button"
                      aria-pressed={cardLanguage === lang.value}
                      onClick={() => {
                        const patch: Partial<WSCardData> = {
                          language: lang.value === 'zh' ? undefined : lang.value,
                        };
                        if (
                          card.cardType === 'CX' &&
                          isDefaultOrEmptyClimaxEffect(card.effectText)
                        ) {
                          patch.effectText =
                            getDefaultClimaxEffect(card.trigger, lang.value) ?? '';
                        }
                        onChange(patch);
                      }}
                      className="sp-segmented-item text-[11.5px]"
                    >
                      {lang.label}
                    </button>
                  ))}
                </div>
              </div>
            </section>

            {/* Section 2: Numeric Attributes (CH / EV) */}
            {!isClimax && (
              <section className="px-4 py-3.5 space-y-3">
                {/* Level */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[11.5px]">
                    <span className="font-medium text-[var(--sp-text-secondary)]">
                      {t('inspector.level')}
                    </span>
                    {card.level === 0 && (
                      <span className="text-[10.5px] px-1.5 py-0.5 rounded-[5px] bg-[var(--sp-surface-subtle)] text-[var(--sp-text-muted)]">
                        {t('inspector.lv0NoColorLimit')}
                      </span>
                    )}
                  </div>
                  <div className="sp-segmented grid-cols-4 h-[28px]">
                    {([0, 1, 2, 3] as const).map((lv) => (
                      <button
                        key={lv}
                        type="button"
                        aria-pressed={card.level === lv}
                        onClick={() => onChange({ level: lv })}
                        className="sp-segmented-item sp-num text-[12px]"
                      >
                        Lv.{lv}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Cost */}
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11.5px] font-medium text-[var(--sp-text-secondary)]">
                    {t('inspector.cost')}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      aria-label={t('inspector.decreaseCost')}
                      onClick={() => onChange({ cost: Math.max(0, card.cost - 1) })}
                      className="sp-btn w-[28px] h-[28px] flex items-center justify-center"
                    >
                      <Minus className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                    <input
                      type="number"
                      min={0}
                      max={20}
                      aria-label={t('inspector.costValue')}
                      value={card.cost}
                      onChange={(e) =>
                        onChange({
                          cost: Math.max(0, Math.min(20, Number(e.target.value) || 0)),
                        })
                      }
                      className="sp-input sp-num w-14 h-[28px] text-center text-[12.5px] font-semibold"
                    />
                    <button
                      type="button"
                      aria-label={t('inspector.increaseCost')}
                      onClick={() => onChange({ cost: Math.min(20, card.cost + 1) })}
                      className="sp-btn w-[28px] h-[28px] flex items-center justify-center"
                    >
                      <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>

                {/* Power & Soul (CH only) */}
                {isChara && (
                  <>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11.5px] font-medium text-[var(--sp-text-secondary)]">
                        {t('inspector.power')}
                      </span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() =>
                            onChange({ power: Math.max(0, card.power - 500) })
                          }
                          className="sp-btn sp-num h-[28px] px-2 text-[11px]"
                        >
                          -500
                        </button>
                        <input
                          type="number"
                          step={500}
                          min={0}
                          max={99500}
                          aria-label={t('inspector.powerValue')}
                          value={card.power}
                          onChange={(e) =>
                            onChange({
                              power: Math.max(0, Number(e.target.value) || 0),
                            })
                          }
                          className="sp-input sp-num w-[76px] h-[28px] text-center text-[12.5px] font-semibold"
                        />
                        <button
                          type="button"
                          onClick={() => onChange({ power: card.power + 500 })}
                          className="sp-btn sp-num h-[28px] px-2 text-[11px]"
                        >
                          +500
                        </button>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11.5px] font-medium text-[var(--sp-text-secondary)]">
                        {t('inspector.soul')}
                      </span>
                      <div className="sp-segmented grid-cols-4 h-[28px] w-[196px]">
                        {([0, 1, 2, 3] as const).map((s) => (
                          <button
                            key={s}
                            type="button"
                            title={t('inspector.soulCount', { count: s })}
                            aria-label={t('inspector.soulCount', { count: s })}
                            aria-pressed={card.soul === s}
                            onClick={() => onChange({ soul: s })}
                            className="sp-segmented-item sp-num text-[11.5px] inline-flex items-center justify-center"
                          >
                            {s === 0 ? (
                              '/'
                            ) : (
                              <span className="inline-flex items-center justify-center gap-0.5" aria-hidden="true">
                                {Array.from({ length: s }).map((_, idx) => (
                                  <svg
                                    key={idx}
                                    viewBox="0 0 12 12"
                                    className="w-2.5 h-2.5 fill-current"
                                  >
                                    <path d="M6 0.6L8.2 4.3L11.4 6L8.2 7.7L6 11.4L3.8 7.7L0.6 6L3.8 4.3Z" />
                                  </svg>
                                ))}
                              </span>
                            )}
                          </button>
                        ))}
                      </div>
                    </div>
                  </>
                )}

                {/* Counter & Alarm Toggles */}
                <div className="grid grid-cols-2 gap-2 pt-0.5">
                  <button
                    type="button"
                    aria-pressed={activeCounter}
                    onClick={() =>
                      onChange({
                        hasCounter: !activeCounter,
                        hasAlarm: activeAlarm,
                        backupIcon: 'none',
                      })
                    }
                    className={`h-[30px] rounded-[8px] border text-[12px] font-medium flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                      activeCounter
                        ? 'bg-[var(--sp-accent-soft)] border-[var(--sp-accent)] text-[var(--sp-accent)]'
                        : 'bg-[var(--sp-surface)] border-[var(--sp-border-strong)] text-[var(--sp-text-secondary)] hover:bg-[var(--sp-surface-hover)]'
                    }`}
                  >
                    <Shield className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{t('inspector.backup')}</span>
                  </button>
                  <button
                    type="button"
                    aria-pressed={activeAlarm}
                    onClick={() =>
                      onChange({
                        hasCounter: activeCounter,
                        hasAlarm: !activeAlarm,
                        backupIcon: 'none',
                      })
                    }
                    className={`h-[30px] rounded-[8px] border text-[12px] font-medium flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                      activeAlarm
                        ? 'bg-[var(--sp-accent-soft)] border-[var(--sp-accent)] text-[var(--sp-accent)]'
                        : 'bg-[var(--sp-surface)] border-[var(--sp-border-strong)] text-[var(--sp-text-secondary)] hover:bg-[var(--sp-surface-hover)]'
                    }`}
                  >
                    <Bell className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{t('inspector.alarm')}</span>
                  </button>
                </div>
              </section>
            )}

            {/* Section 3: Trigger Selector */}
            <section className="px-4 py-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11.5px] font-medium text-[var(--sp-text-secondary)]">
                  {t('inspector.trigger')}
                </span>
                {isClimax && (
                  <div className="sp-segmented grid-cols-2 h-[24px] min-w-[126px]">
                    <button
                      type="button"
                      aria-pressed={cxTriggerSlot === 'primary'}
                      onClick={() => setCxTriggerSlot('primary')}
                      className="sp-segmented-item text-[10.5px] px-1.5"
                    >
                      {t('inspector.triggerPrimary')}
                    </button>
                    <button
                      type="button"
                      aria-pressed={cxTriggerSlot === 'secondary'}
                      onClick={() => setCxTriggerSlot('secondary')}
                      className="sp-segmented-item text-[10.5px] px-1.5"
                    >
                      {t('inspector.triggerSecondary')}
                    </button>
                  </div>
                )}
              </div>

              {!isClimax ? (
                <div className="space-y-2">
                  <div className="grid grid-cols-2 gap-2">
                    {CH_EV_TRIGGERS.map((item) => {
                      const active = card.trigger === item.value;
                      const label = t(item.labelKey);
                      return (
                        <button
                          key={item.value}
                          type="button"
                          aria-pressed={active}
                          onClick={() => onChange({ trigger: item.value })}
                          className={`flex items-center gap-2 px-2.5 py-2 rounded-[8px] border text-[12px] font-medium cursor-pointer transition-colors ${
                            active
                              ? 'bg-[var(--sp-accent-soft)] border-[var(--sp-accent)] text-[var(--sp-text-primary)]'
                              : 'bg-[var(--sp-surface)] border-[var(--sp-border-strong)] text-[var(--sp-text-secondary)] hover:bg-[var(--sp-surface-hover)]'
                          }`}
                        >
                          <img
                            src={getTriggerAssetPath(item.value)}
                            alt={label}
                            className="w-5 h-6 object-contain"
                          />
                          <span>{label}</span>
                        </button>
                      );
                    })}
                  </div>

                  <button
                    type="button"
                    aria-expanded={showMoreTriggers}
                    onClick={() => setShowMoreTriggers((v) => !v)}
                    className="w-full flex items-center justify-between px-1 py-1 text-[11.5px] text-[var(--sp-text-muted)] hover:text-[var(--sp-text-primary)] cursor-pointer transition-colors"
                  >
                    <span>{t('inspector.moreTriggers')}</span>
                    <ChevronDown
                      className={`w-3.5 h-3.5 transition-transform ${
                        showMoreTriggers ? 'rotate-180' : ''
                      }`}
                      aria-hidden="true"
                    />
                  </button>

                  {showMoreTriggers && (
                    <div className="grid grid-cols-4 gap-1.5">
                      {TRIGGER_OPTIONS.filter(
                        (item) => item.value !== 'none' && item.value !== 'soul',
                      ).map((item) => {
                        const active = card.trigger === item.value;
                        const label = t(item.labelKey);
                        return (
                          <button
                            key={item.value}
                            type="button"
                            title={label}
                            aria-pressed={active}
                            onClick={() => onChange({ trigger: item.value })}
                            className={`min-w-0 flex flex-col items-center justify-center py-1.5 px-0.5 rounded-[8px] border cursor-pointer transition-colors ${
                              active
                                ? 'bg-[var(--sp-accent-soft)] border-[var(--sp-accent)] text-[var(--sp-text-primary)]'
                                : 'bg-[var(--sp-surface)] border-[var(--sp-border)] text-[var(--sp-text-secondary)] hover:bg-[var(--sp-surface-hover)]'
                            }`}
                          >
                            <img
                              src={getTriggerAssetPath(item.value)}
                              alt={label}
                              className="w-5 h-6 object-contain"
                            />
                            <span className="text-[10px] mt-0.5 w-full truncate text-center">
                              {label}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              ) : (
                <div className="space-y-2">
                  <div className="grid grid-cols-4 gap-1.5">
                    {TRIGGER_OPTIONS.map((item) => {
                      const currentVal =
                        cxTriggerSlot === 'primary'
                          ? card.trigger
                          : card.secondaryTrigger ?? 'none';
                      const active = currentVal === item.value;
                      const label = t(item.labelKey);
                      return (
                        <button
                          key={item.value}
                          type="button"
                          title={label}
                          aria-pressed={active}
                          onClick={() => {
                            if (cxTriggerSlot === 'primary') {
                              const patch: Partial<WSCardData> = { trigger: item.value };
                              if (shouldAutoAddSoulSecondary(item.value)) {
                                patch.secondaryTrigger = 'soul';
                              } else if (
                                shouldAutoAddSoulSecondary(card.trigger) &&
                                card.secondaryTrigger === 'soul' &&
                                item.value !== 'soul'
                              ) {
                                patch.secondaryTrigger = undefined;
                              }
                              if (isDefaultOrEmptyClimaxEffect(card.effectText)) {
                                patch.effectText =
                                  getDefaultClimaxEffect(item.value, cardLanguage) ?? '';
                              }
                              onChange(patch);
                            } else {
                              onChange({
                                secondaryTrigger:
                                  item.value === 'none' ? undefined : item.value,
                              });
                            }
                          }}
                          className={`min-w-0 flex flex-col items-center justify-center py-1.5 px-0.5 rounded-[8px] border cursor-pointer transition-colors ${
                            active
                              ? 'bg-[var(--sp-accent-soft)] border-[var(--sp-accent)] text-[var(--sp-text-primary)]'
                              : 'bg-[var(--sp-surface)] border-[var(--sp-border)] text-[var(--sp-text-secondary)] hover:bg-[var(--sp-surface-hover)]'
                          }`}
                        >
                          <img
                            src={getTriggerAssetPath(item.value)}
                            alt={label}
                            className="w-5 h-6 object-contain"
                          />
                          <span className="text-[10px] mt-0.5 w-full truncate text-center">
                            {label}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                  <p className="text-[11px] text-[var(--sp-text-muted)]">
                    {t('inspector.editingTrigger', {
                      slot:
                        cxTriggerSlot === 'primary'
                          ? t('inspector.editingPrimary')
                          : t('inspector.editingSecondary'),
                    })}
                  </p>
                </div>
              )}
            </section>
          </div>
        )}

        {/* TAB 2: COPY / EFFECT TEXT */}
        {activeTab === 'copy' && (
          <div
            role="tabpanel"
            id="inspector-panel-copy"
            aria-labelledby="inspector-tab-copy"
            className="divide-y divide-[var(--sp-border)]"
          >
            {/* Section 1: Identity & Traits */}
            <section className="px-4 py-3.5 space-y-3">
              <div className="space-y-1">
                <label
                  htmlFor="ws-card-name"
                  className="block text-[11.5px] font-medium text-[var(--sp-text-secondary)]"
                >
                  {t('inspector.cardName')}
                </label>
                <input
                  id="ws-card-name"
                  type="text"
                  value={card.name}
                  onChange={(e) => onChange({ name: e.target.value })}
                  placeholder={t('inspector.cardNamePlaceholder')}
                  className="sp-input w-full h-[32px] px-2.5 text-[12.5px] font-medium"
                />
              </div>

              <div className="grid grid-cols-[1fr_98px] gap-2">
                <div className="space-y-1">
                  <label
                    htmlFor="ws-card-number"
                    className="block text-[11.5px] font-medium text-[var(--sp-text-secondary)]"
                  >
                    {t('inspector.cardNumber')}
                  </label>
                  <input
                    id="ws-card-number"
                    type="text"
                    value={card.cardNumber}
                    onChange={(e) => onChange({ cardNumber: e.target.value })}
                    placeholder="ST/W01-001"
                    className="sp-input sp-num w-full h-[32px] px-2.5 text-[12px] font-mono"
                  />
                </div>
                <div className="space-y-1">
                  <label
                    htmlFor="ws-card-rarity"
                    className="block text-[11.5px] font-medium text-[var(--sp-text-secondary)]"
                  >
                    {t('inspector.rarity')}
                  </label>
                  <select
                    id="ws-card-rarity"
                    value={card.rarity}
                    onChange={(e) => onChange({ rarity: e.target.value })}
                    className="sp-input w-full h-[32px] px-2 text-[12px] font-semibold"
                  >
                    {RARITIES.map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Collapsible Serial Number Offset & Scale */}
              <div>
                <button
                  type="button"
                  aria-expanded={showSerialPad}
                  onClick={() => setShowSerialPad((v) => !v)}
                  className="w-full flex items-center justify-between py-1 text-[11.5px] text-[var(--sp-text-secondary)] hover:text-[var(--sp-text-primary)] cursor-pointer"
                >
                  <span className="flex items-center gap-1.5">
                    <span>{t('inspector.serialTune')}</span>
                    {hasCustomSerialOffset && (
                      <span className="sp-num text-[10.5px] text-[var(--sp-accent)]">
                        {t('inspector.adjusted')}
                      </span>
                    )}
                  </span>
                  <ChevronDown
                    className={`w-3.5 h-3.5 transition-transform ${
                      showSerialPad ? 'rotate-180' : ''
                    }`}
                    aria-hidden="true"
                  />
                </button>
                {showSerialPad && (
                  <div className="pt-1.5">
                    <PositionScalePad
                      title={t('inspector.serialPadTitle')}
                      offsetX={card.cardNumberOffsetX ?? 0}
                      offsetY={card.cardNumberOffsetY ?? 0}
                      scale={card.cardNumberScale ?? 1}
                      minScale={0.6}
                      maxScale={2.0}
                      stepScale={0.05}
                      minOffset={-120}
                      maxOffset={120}
                      onChange={(patch) =>
                        onChange({
                          ...(patch.offsetX !== undefined
                            ? { cardNumberOffsetX: patch.offsetX }
                            : {}),
                          ...(patch.offsetY !== undefined
                            ? { cardNumberOffsetY: patch.offsetY }
                            : {}),
                          ...(patch.scale !== undefined
                            ? { cardNumberScale: patch.scale }
                            : {}),
                        })
                      }
                      onReset={() =>
                        onChange({
                          cardNumberOffsetX: 0,
                          cardNumberOffsetY: 0,
                          cardNumberScale: 1,
                        })
                      }
                    />
                  </div>
                )}
              </div>

              {/* Traits (CH only, up to 3) */}
              {isChara && (
                <div className="space-y-1.5 pt-0.5">
                  <div className="flex items-center justify-between gap-2 text-[11.5px]">
                    <span className="font-medium text-[var(--sp-text-secondary)] truncate">
                      {t('inspector.traitsTitle')}
                    </span>
                    <div className="flex items-center gap-2 shrink-0">
                      {card.traits.length < 3 && (
                        <div
                          className="sp-segmented grid-cols-2 h-[22px] min-w-[116px]"
                          role="group"
                          aria-label={t('inspector.traitLayoutLabel')}
                          title={t('inspector.traitLayoutTitle')}
                        >
                          {(
                            [
                              { value: 'regular', label: t('inspector.traitLayoutRegular') },
                              { value: 'long-second', label: t('inspector.traitLayoutLongSecond') },
                            ] as const
                          ).map((opt) => (
                            <button
                              key={opt.value}
                              type="button"
                              aria-pressed={(card.traitBoxLayout ?? 'regular') === opt.value}
                              onClick={() =>
                                onChange({
                                  traitBoxLayout:
                                    opt.value === 'long-second' ? 'long-second' : undefined,
                                })
                              }
                              className="sp-segmented-item text-[10px] px-1.5 truncate"
                            >
                              {opt.label}
                            </button>
                          ))}
                        </div>
                      )}
                      <span className="sp-num text-[11px] text-[var(--sp-text-muted)]">
                        {card.traits.length} / 3
                      </span>
                    </div>
                  </div>

                  {card.traits.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {card.traits.map((trait, idx) => (
                        <span
                          key={`${trait}-${idx}`}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[6px] text-[11.5px] font-medium bg-[var(--sp-accent-soft)] text-[var(--sp-accent)]"
                        >
                          <span>{t('ws.traitWrap', { trait })}</span>
                          <button
                            type="button"
                            aria-label={t('inspector.removeTrait', { trait })}
                            onClick={() => removeTrait(idx)}
                            className="hover:opacity-75 cursor-pointer"
                          >
                            <X className="w-3 h-3" aria-hidden="true" />
                          </button>
                        </span>
                      ))}
                    </div>
                  )}

                  {card.traits.length < 3 && (
                    <div className="flex gap-1.5">
                      <input
                        type="text"
                        value={traitDraft}
                        onChange={(e) => setTraitDraft(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.nativeEvent.isComposing || e.keyCode === 229) return;
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            addTrait();
                          }
                        }}
                        placeholder={t('inspector.traitPlaceholder')}
                        className="sp-input flex-1 h-[30px] px-2.5 text-[12px]"
                      />
                      <button
                        type="button"
                        onClick={addTrait}
                        className="sp-btn h-[30px] px-3 text-[12px]"
                      >
                        {t('common.add')}
                      </button>
                    </div>
                  )}

                  {presetTraits.length > 0 && (
                    <div className="pt-1 space-y-1">
                      <div className="text-[10.5px] text-[var(--sp-text-muted)]">
                        {t('inspector.seriesTraitsClickHint', {
                          suffix: presetName ? ` · ${presetName}` : '',
                        })}
                      </div>
                      <div className="flex flex-wrap gap-1">
                        {presetTraits.map((trait) => {
                          const selected = card.traits.includes(trait);
                          const disabled = !selected && card.traits.length >= 3;
                          return (
                            <button
                              key={trait}
                              type="button"
                              disabled={disabled}
                              aria-pressed={selected}
                              onClick={() => toggleCardTrait(trait)}
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-[6px] text-[11px] border transition-colors ${
                                selected
                                  ? 'bg-[var(--sp-accent-soft)] border-[var(--sp-accent)] text-[var(--sp-accent)] font-medium cursor-pointer'
                                  : disabled
                                    ? 'bg-[var(--sp-surface-subtle)] border-[var(--sp-border)] text-[var(--sp-text-muted)] opacity-45 cursor-not-allowed'
                                    : 'bg-[var(--sp-surface)] border-[var(--sp-border-strong)] text-[var(--sp-text-secondary)] hover:border-[var(--sp-accent)] hover:text-[var(--sp-text-primary)] cursor-pointer'
                              }`}
                            >
                              {selected && (
                                <Check className="w-2.5 h-2.5 shrink-0" aria-hidden="true" />
                              )}
                              <span>{t('ws.traitWrap', { trait })}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </section>

            {/* Section 2: Shortcode Symbols + Effect Textarea */}
            <section className="px-4 py-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-1.5">
                <label
                  htmlFor="ws-effect-text"
                  className="text-[11.5px] font-medium text-[var(--sp-text-secondary)] shrink-0"
                >
                  {t('inspector.effectText')}
                </label>
                <div className="flex items-center gap-1">
                  {!isClimax && (
                    <div
                      className="sp-segmented grid-cols-2 h-[24px] min-w-[96px]"
                      role="group"
                      aria-label={t('inspector.effectBoxPositionLabel')}
                      title={t('inspector.effectBoxPositionTitle')}
                    >
                      {(
                        [
                          { value: 'bottom', label: t('inspector.posBottom') },
                          { value: 'top', label: t('inspector.posTop') },
                        ] as const
                      ).map((pos) => (
                        <button
                          key={pos.value}
                          type="button"
                          aria-pressed={(card.effectBoxPosition ?? 'bottom') === pos.value}
                          onClick={() =>
                            onChange({
                              effectBoxPosition: pos.value === 'top' ? 'top' : undefined,
                            })
                          }
                          className="sp-segmented-item text-[10.5px] px-1.5"
                        >
                          {pos.label}
                        </button>
                      ))}
                    </div>
                  )}
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={toggleRedSelection}
                    aria-label={t('inspector.redTextLabel')}
                    title={t('inspector.redTextTitle')}
                    className="sp-btn h-[24px] px-1.5 text-[11px] inline-flex items-center gap-1"
                  >
                    <span
                      className="w-2 h-2 rounded-full bg-[#dc2626] dark:bg-[#f87171] shrink-0"
                      aria-hidden="true"
                    />
                    <span className="text-[#dc2626] dark:text-[#f87171] font-semibold">
                      {t('inspector.redText')}
                    </span>
                  </button>
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={toggleBoldSelection}
                    aria-label={t('inspector.boldTextLabel')}
                    title={t('inspector.boldTextTitle')}
                    className="sp-btn h-[24px] px-1.5 text-[11px] inline-flex items-center gap-1"
                  >
                    <Bold className="w-3 h-3" aria-hidden="true" />
                    <span>{t('inspector.boldText')}</span>
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap gap-1 p-2 rounded-[8px] bg-[var(--sp-surface-subtle)] border border-[var(--sp-border)]">
                {shortcodeGroups.map((item) => (
                  <button
                    key={item.code}
                    type="button"
                    aria-label={item.label}
                    title={item.label}
                    onClick={() =>
                      insertShortcodeAtCursor(
                        item.code,
                        item.cursorOffset,
                        item.cursorEndOffset,
                      )
                    }
                    className="h-[28px] px-1.5 rounded-[6px] bg-[var(--sp-surface)] border border-[var(--sp-border-strong)] shadow-[0_1px_1px_rgba(0,0,0,0.04)] hover:border-[var(--sp-accent)] transition-colors cursor-pointer inline-flex items-center justify-center"
                  >
                    <CnSymbolIcon token={item.token} size={15} language={cardLanguage} />
                  </button>
                ))}
              </div>

              <textarea
                id="ws-effect-text"
                ref={textareaRef}
                rows={8}
                value={card.effectText}
                onChange={(e) => onChange({ effectText: e.target.value })}
                onKeyDown={(e) => {
                  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'b') {
                    e.preventDefault();
                    toggleBoldSelection();
                  }
                }}
                className="sp-input w-full px-2.5 py-2 text-[12.5px] leading-relaxed resize-y min-h-[168px]"
              />
            </section>

            {/* Section 3: Flavor Text + Copyright & Illustrator */}
            <section className="px-4 py-3.5 space-y-3">
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11.5px] font-medium text-[var(--sp-text-secondary)]">
                    {t('inspector.flavorBar')}
                  </span>
                  <div className="flex items-center gap-1.5">
                    {card.showFlavorText && (
                      <div className="sp-segmented grid-cols-2 h-[24px] min-w-[96px]">
                        {(['white', 'black'] as const).map((styleMode) => (
                          <button
                            key={styleMode}
                            type="button"
                            aria-pressed={(card.flavorStyle ?? 'white') === styleMode}
                            onClick={() => onChange({ flavorStyle: styleMode })}
                            className="sp-segmented-item text-[10.5px] px-1.5"
                          >
                            {styleMode === 'white'
                              ? t('inspector.flavorWhite')
                              : t('inspector.flavorBlack')}
                          </button>
                        ))}
                      </div>
                    )}
                    <button
                      type="button"
                      aria-pressed={Boolean(card.showFlavorText)}
                      onClick={() =>
                        onChange({ showFlavorText: !card.showFlavorText })
                      }
                      className={`h-[24px] px-2 rounded-[6px] text-[11px] font-medium cursor-pointer border transition-colors ${
                        card.showFlavorText
                          ? 'bg-[var(--sp-accent-soft)] border-[var(--sp-accent)] text-[var(--sp-accent)]'
                          : 'bg-[var(--sp-surface)] border-[var(--sp-border-strong)] text-[var(--sp-text-muted)]'
                      }`}
                    >
                      {card.showFlavorText ? t('common.show') : t('common.hide')}
                    </button>
                  </div>
                </div>

                {card.showFlavorText && (
                  <textarea
                    rows={2}
                    value={card.flavorText ?? ''}
                    onChange={(e) => onChange({ flavorText: e.target.value })}
                    placeholder={t('inspector.flavorPlaceholder')}
                    className="sp-input w-full px-2.5 py-1.5 text-[12px] leading-snug resize-y"
                  />
                )}
              </div>

              <div className="grid grid-cols-[1fr_114px] gap-2">
                <div className="space-y-1">
                  <label
                    htmlFor="ws-copyright"
                    className="block text-[11.5px] font-medium text-[var(--sp-text-secondary)]"
                  >
                    {t('inspector.copyright')}
                  </label>
                  <input
                    id="ws-copyright"
                    type="text"
                    value={card.copyright ?? ''}
                    onChange={(e) => onChange({ copyright: e.target.value })}
                    placeholder="©2026 PROJECT"
                    className="sp-input w-full h-[30px] px-2.5 text-[11.5px]"
                  />
                </div>
                <div className="space-y-1">
                  <label
                    htmlFor="ws-illustrator"
                    className="block text-[11.5px] font-medium text-[var(--sp-text-secondary)]"
                  >
                    {t('inspector.illustrator')}
                  </label>
                  <input
                    id="ws-illustrator"
                    type="text"
                    value={card.illustrator ?? ''}
                    onChange={(e) => onChange({ illustrator: e.target.value })}
                    placeholder={t('inspector.illustratorPlaceholder')}
                    className="sp-input w-full h-[30px] px-2.5 text-[11.5px]"
                  />
                </div>
              </div>

              {card.foilMode !== 'none' && (
                <div className="pt-1 space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-[11.5px]">
                    <span className="font-medium text-[var(--sp-text-secondary)] truncate">
                      {t('sidebar.spCopyrightWidth')}
                    </span>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className="sp-num text-[11px] text-[var(--sp-text-primary)]">
                        {card.spCopyrightWidth ?? (isClimax ? 510 : SP_COPYRIGHT_WIDTH_DEFAULT)}px
                      </span>
                      <button
                        type="button"
                        disabled={!card.copyright?.trim() && !card.illustrator?.trim()}
                        onClick={() => {
                          const line = [
                            card.copyright?.trim(),
                            card.illustrator?.trim() ? `illust.${card.illustrator.trim()}` : '',
                          ]
                            .filter(Boolean)
                            .join('  ');
                          onChange({ spCopyrightWidth: estimateSpCopyrightWidth(line) });
                        }}
                        className="sp-btn h-[22px] px-1.5 text-[10.5px] disabled:opacity-40"
                        title={t('inspector.spCopyrightFitTitle')}
                      >
                        {t('sidebar.fitText')}
                      </button>
                      {card.spCopyrightWidth !== undefined && (
                        <button
                          type="button"
                          onClick={() => onChange({ spCopyrightWidth: undefined })}
                          className="text-[10.5px] text-[var(--sp-text-muted)] hover:text-[var(--sp-text-primary)] cursor-pointer"
                        >
                          {t('common.reset')}
                        </button>
                      )}
                    </div>
                  </div>
                  <input
                    type="range"
                    aria-label={t('sidebar.spCopyrightWidth')}
                    min={SP_COPYRIGHT_WIDTH_MIN}
                    max={isClimax ? 580 : SP_COPYRIGHT_WIDTH_MAX}
                    step={2}
                    value={card.spCopyrightWidth ?? (isClimax ? 510 : SP_COPYRIGHT_WIDTH_DEFAULT)}
                    onChange={(e) =>
                      onChange({ spCopyrightWidth: Number(e.target.value) })
                    }
                    className="sp-range"
                  />
                </div>
              )}
            </section>
          </div>
        )}

        {/* TAB 3: VISUAL / ARTWORK / LOGO / SP SIGNATURE */}
        {activeTab === 'visual' && (
          <div
            role="tabpanel"
            id="inspector-panel-visual"
            aria-labelledby="inspector-tab-visual"
            className="divide-y divide-[var(--sp-border)]"
          >
            {/* Section 1: Artwork Import & Precision Transform */}
            <section className="px-4 py-3.5 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-[11.5px] font-medium text-[var(--sp-text-secondary)]">
                  {t('inspector.artwork')}
                </span>
                <span className="text-[10.5px] text-[var(--sp-text-muted)]">
                  {t('inspector.artworkDropHint')}
                </span>
              </div>

              <input
                ref={artworkInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={handleArtworkSelect}
              />

              <button
                type="button"
                disabled={uploadingArt}
                onClick={() => artworkInputRef.current?.click()}
                className={`${hasArtwork ? 'sp-btn' : 'sp-btn-primary'} w-full h-[32px] px-3 text-[12px] flex items-center justify-center gap-1.5`}
              >
                <ImagePlus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>
                  {uploadingArt
                    ? t('inspector.artworkProcessing')
                    : hasArtwork
                      ? t('inspector.changeArtwork')
                      : t('inspector.importArtwork')}
                </span>
              </button>

              {hasArtwork && (
                <>
                  <div className="grid grid-cols-3 gap-1.5">
                    <button
                      type="button"
                      onClick={onOpenCropModal}
                      className="sp-btn h-[28px] px-2 text-[11.5px] flex items-center justify-center gap-1"
                    >
                      <Crop className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span className="truncate">{t('inspector.freeCrop')}</span>
                    </button>
                    <button
                      type="button"
                      aria-pressed={card.artwork.flipX}
                      onClick={onFlipArtwork}
                      className={`h-[28px] px-2 rounded-[8px] border text-[11.5px] font-medium flex items-center justify-center gap-1 cursor-pointer transition-colors ${
                        card.artwork.flipX
                          ? 'bg-[var(--sp-accent-soft)] border-[var(--sp-accent)] text-[var(--sp-accent)]'
                          : 'bg-[var(--sp-surface)] border-[var(--sp-border-strong)] text-[var(--sp-text-primary)] hover:bg-[var(--sp-surface-hover)]'
                      }`}
                    >
                      <FlipHorizontal2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span className="truncate">{t('inspector.mirror')}</span>
                    </button>
                    <button
                      type="button"
                      onClick={onResetArtwork}
                      className="sp-btn h-[28px] px-2 text-[11.5px] flex items-center justify-center gap-1"
                    >
                      <RotateCcw className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span className="truncate">{t('common.reset')}</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-x-3 gap-y-2 pt-0.5 text-[11px] text-[var(--sp-text-secondary)]">
                    <label className="space-y-1">
                      <div className="flex items-center justify-between">
                        <span>{t('inspector.posX')}</span>
                        <span className="sp-num text-[var(--sp-text-primary)]">
                          {Math.round(card.artwork.x)}px
                        </span>
                      </div>
                      <input
                        type="range"
                        min={-400}
                        max={400}
                        step={1}
                        value={Math.round(card.artwork.x)}
                        onChange={(e) =>
                          onArtworkChange({ x: Number(e.target.value) })
                        }
                        className="sp-range"
                      />
                    </label>
                    <label className="space-y-1">
                      <div className="flex items-center justify-between">
                        <span>{t('inspector.posY')}</span>
                        <span className="sp-num text-[var(--sp-text-primary)]">
                          {Math.round(card.artwork.y)}px
                        </span>
                      </div>
                      <input
                        type="range"
                        min={-400}
                        max={400}
                        step={1}
                        value={Math.round(card.artwork.y)}
                        onChange={(e) =>
                          onArtworkChange({ y: Number(e.target.value) })
                        }
                        className="sp-range"
                      />
                    </label>
                    <label className="space-y-1">
                      <div className="flex items-center justify-between">
                        <span>{t('inspector.scale')}</span>
                        <span className="sp-num text-[var(--sp-text-primary)]">
                          {card.artwork.scale.toFixed(2)}×
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0.25}
                        max={3}
                        step={0.01}
                        value={card.artwork.scale}
                        onChange={(e) =>
                          onArtworkChange({ scale: Number(e.target.value) })
                        }
                        className="sp-range"
                      />
                    </label>
                    <label className="space-y-1">
                      <div className="flex items-center justify-between">
                        <span>{t('inspector.rotation')}</span>
                        <span className="sp-num text-[var(--sp-text-primary)]">
                          {Math.round(card.artwork.rotation)}°
                        </span>
                      </div>
                      <input
                        type="range"
                        min={-180}
                        max={180}
                        step={1}
                        value={Math.round(card.artwork.rotation)}
                        onChange={(e) =>
                          onArtworkChange({ rotation: Number(e.target.value) })
                        }
                        className="sp-range"
                      />
                    </label>
                  </div>
                </>
              )}
            </section>

            {/* Section 2: Series Logo */}
            <section className="px-4 py-3.5 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-[11.5px] font-medium text-[var(--sp-text-secondary)]">
                  {t('inspector.cornerLogo')}
                </span>
                {card.logoUrl && (
                  <button
                    type="button"
                    onClick={() => onChange({ logoUrl: undefined })}
                    className="text-[11px] font-medium text-[var(--sp-danger)] hover:underline cursor-pointer"
                  >
                    {t('inspector.clearLogo')}
                  </button>
                )}
              </div>

              <input
                ref={logoInputRef}
                type="file"
                accept="image/png,image/webp,image/*"
                className="hidden"
                onChange={handleLogoSelect}
              />

              <button
                type="button"
                disabled={uploadingLogo}
                onClick={() => logoInputRef.current?.click()}
                className="sp-btn w-full h-[30px] px-3 text-[12px] flex items-center justify-center gap-1.5"
              >
                <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                <span>
                  {uploadingLogo
                    ? t('inspector.uploadingLogo')
                    : card.logoUrl
                      ? t('inspector.changeLogo')
                      : t('inspector.addLogo')}
                </span>
              </button>

              {card.logoUrl && (
                <PositionScalePad
                  title={t('inspector.logoPadTitle')}
                  offsetX={card.logoOffsetX ?? 0}
                  offsetY={card.logoOffsetY ?? 0}
                  scale={card.logoScale ?? 1}
                  minScale={0.5}
                  maxScale={1.8}
                  stepScale={0.05}
                  minOffset={-120}
                  maxOffset={120}
                  onChange={(patch) =>
                    onChange({
                      ...(patch.offsetX !== undefined
                        ? { logoOffsetX: patch.offsetX }
                        : {}),
                      ...(patch.offsetY !== undefined
                        ? { logoOffsetY: patch.offsetY }
                        : {}),
                      ...(patch.scale !== undefined
                        ? { logoScale: patch.scale }
                        : {}),
                    })
                  }
                  onReset={() =>
                    onChange({
                      logoOffsetX: 0,
                      logoOffsetY: 0,
                      logoScale: 1,
                    })
                  }
                >
                  {isClimax && (
                    <div className="flex items-center justify-between pt-2 border-t border-[var(--sp-border)] text-[11px] gap-2">
                      <span className="text-[var(--sp-text-secondary)] shrink-0">
                        {t('inspector.cxCardLogoPosition')}
                      </span>
                      <div className="sp-segmented grid-cols-3 h-[24px] flex-1 max-w-[172px]">
                        {(['right', 'left', 'top-right'] as const).map((pos) => (
                          <button
                            key={pos}
                            type="button"
                            aria-pressed={(card.cxLogoPosition ?? 'right') === pos}
                            onClick={() => onChange({ cxLogoPosition: pos })}
                            className="sp-segmented-item text-[10.5px] px-1 truncate"
                          >
                            {pos === 'right'
                              ? t('sidebar.posBottomRight')
                              : pos === 'left'
                                ? t('sidebar.posBottomLeft')
                                : t('sidebar.posTopRight')}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </PositionScalePad>
              )}
            </section>

            {/* Section 3: SP / Foil & Signature Overlay */}
            <section className="px-4 py-3.5 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-[11.5px] font-medium text-[var(--sp-text-secondary)] inline-flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-amber-500" aria-hidden="true" />
                  {t('inspector.sspSignature')}
                </span>
                <button
                  type="button"
                  aria-pressed={signature.enabled}
                  onClick={() => updateSignature({ enabled: !signature.enabled })}
                  className={`h-[24px] px-2.5 rounded-[6px] text-[11px] font-medium cursor-pointer border transition-colors ${
                    signature.enabled
                      ? 'bg-[var(--sp-accent-soft)] border-[var(--sp-accent)] text-[var(--sp-accent)]'
                      : 'bg-[var(--sp-surface)] border-[var(--sp-border-strong)] text-[var(--sp-text-muted)]'
                  }`}
                >
                  {signature.enabled ? t('common.enabled') : t('common.disabled')}
                </button>
              </div>

              {signature.enabled && (
                <div className="space-y-2.5">
                  <div className="flex items-center gap-2">
                    <input
                      ref={sigInputRef}
                      type="file"
                      accept="image/png,image/webp,image/*"
                      className="hidden"
                      onChange={handleSignatureSelect}
                    />
                    <button
                      type="button"
                      onClick={() => sigInputRef.current?.click()}
                      className="sp-btn flex-1 h-[30px] px-2.5 text-[11.5px] flex items-center justify-center gap-1.5"
                    >
                      <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{t('inspector.uploadSignature')}</span>
                    </button>
                    {signature.imageUrl && (
                      <button
                        type="button"
                        onClick={() => updateSignature({ imageUrl: undefined })}
                        className="text-[11.5px] font-medium text-[var(--sp-danger)] hover:underline px-1.5 cursor-pointer"
                      >
                        {t('inspector.clearImage')}
                      </button>
                    )}
                  </div>

                  <input
                    type="text"
                    value={signature.text ?? ''}
                    onChange={(e) => updateSignature({ text: e.target.value })}
                    placeholder={t('inspector.signatureTextPlaceholder')}
                    className="sp-input w-full h-[30px] px-2.5 text-[12px]"
                  />

                  <div className="sp-segmented grid-cols-4 h-[28px]">
                    {SIGNATURE_FINISHES.map((f) => (
                      <button
                        key={f.value}
                        type="button"
                        aria-pressed={signature.finish === f.value}
                        onClick={() => updateSignature({ finish: f.value })}
                        className="sp-segmented-item text-[11.5px]"
                      >
                        {t(f.labelKey)}
                      </button>
                    ))}
                  </div>

                  <div className="grid grid-cols-2 gap-x-3 gap-y-2 text-[11px] text-[var(--sp-text-secondary)]">
                    <label className="space-y-1">
                      <div className="flex items-center justify-between">
                        <span>{t('inspector.sigPosX')}</span>
                        <span className="sp-num text-[var(--sp-text-primary)]">
                          {signature.x}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={10}
                        max={90}
                        value={signature.x}
                        onChange={(e) =>
                          updateSignature({ x: Number(e.target.value) })
                        }
                        className="sp-range"
                      />
                    </label>
                    <label className="space-y-1">
                      <div className="flex items-center justify-between">
                        <span>{t('inspector.sigPosY')}</span>
                        <span className="sp-num text-[var(--sp-text-primary)]">
                          {signature.y}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={10}
                        max={90}
                        value={signature.y}
                        onChange={(e) =>
                          updateSignature({ y: Number(e.target.value) })
                        }
                        className="sp-range"
                      />
                    </label>
                    <label className="space-y-1">
                      <div className="flex items-center justify-between">
                        <span>{t('inspector.scale')}</span>
                        <span className="sp-num text-[var(--sp-text-primary)]">
                          {signature.scale.toFixed(2)}×
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0.4}
                        max={2.2}
                        step={0.05}
                        value={signature.scale}
                        onChange={(e) =>
                          updateSignature({ scale: Number(e.target.value) })
                        }
                        className="sp-range"
                      />
                    </label>
                    <label className="space-y-1">
                      <div className="flex items-center justify-between">
                        <span>{t('inspector.rotation')}</span>
                        <span className="sp-num text-[var(--sp-text-primary)]">
                          {signature.rotation}°
                        </span>
                      </div>
                      <input
                        type="range"
                        min={-45}
                        max={45}
                        value={signature.rotation}
                        onChange={(e) =>
                          updateSignature({ rotation: Number(e.target.value) })
                        }
                        className="sp-range"
                      />
                    </label>
                    <label className="col-span-2 space-y-1">
                      <div className="flex items-center justify-between">
                        <span>{t('inspector.opacity')}</span>
                        <span className="sp-num text-[var(--sp-text-primary)]">
                          {Math.round(signature.opacity * 100)}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0.2}
                        max={1}
                        step={0.02}
                        value={signature.opacity}
                        onChange={(e) =>
                          updateSignature({ opacity: Number(e.target.value) })
                        }
                        className="sp-range"
                      />
                    </label>
                  </div>
                </div>
              )}
            </section>
          </div>
        )}
      </div>
    </aside>
  );
});
