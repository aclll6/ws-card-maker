import type { CardLanguage } from '../types/card';

export type AbilityTimingSymbol = '永' | '自' | '起';

export type KeywordBadgeSymbol =
  | '联动'
  | '回放'
  | '闹铃'
  | '警铃'
  | '经验'
  | '记忆'
  | '继承'
  | '应援'
  | '再演'
  | '羁绊'
  | '大活跃'
  | '加速'
  | '切换'
  | '绊'
  | '集中'
  | '共鸣'
  | '助太刀'
  | '变化'
  | '连携'
  | '移换'
  | '援护'
  // Japanese official bold keywords
  | '経験'
  | '記憶'
  | '継承'
  | '応援'
  | 'アンコール'
  | '絆'
  | '大活躍'
  | 'シフト'
  | 'チェンジ'
  | '共鳴'
  | '援護'
  | 'レゾナンス'
  // English official bold keywords
  | 'Experience'
  | 'Brainstorm'
  | 'Resonance'
  | 'Memory'
  | 'Assist'
  | 'Encore'
  | 'Bond'
  | 'Great Performance'
  | 'Accelerate'
  | 'Change'
  | 'Shift'
  | 'Backup'
  | 'Inheritance';

export type LimitBadgeSymbol = '游戏1' | '回合1' | '回合2' | '回合3';

export type CostDigitSymbol = string;

export type CardStateSymbol = '横置' | '倒置' | '竖置';

export type TriggerSymbol =
  | '魂'
  | '回归'
  | '门'
  | '抽取'
  | '储备'
  | '返回'
  | '射击'
  | '宝物'
  | '待机'
  | '选择'
  | '机会'
  | '探索'
  | '焦点'
  | '恢复';

export type EffectSymbol =
  | AbilityTimingSymbol
  | KeywordBadgeSymbol
  | LimitBadgeSymbol
  | CostDigitSymbol
  | CardStateSymbol
  | TriggerSymbol;

export type EffectToken =
  | { type: 'timing'; symbol: AbilityTimingSymbol; raw: string }
  | { type: 'keyword'; symbol: KeywordBadgeSymbol; raw: string }
  | { type: 'counter'; power: string; level: string; raw: string }
  | { type: 'link'; label: string; raw: string }
  | { type: 'limit'; symbol: LimitBadgeSymbol; raw: string }
  | { type: 'redText'; tokens: EffectToken[]; raw: string }
  | { type: 'italicText'; tokens: EffectToken[]; raw: string }
  | { type: 'bold'; tokens: EffectToken[]; raw: string }
  | { type: 'cost'; symbol: CostDigitSymbol; value: number; raw: string }
  | { type: 'state'; symbol: CardStateSymbol; raw: string }
  | { type: 'trigger'; symbol: TriggerSymbol; raw: string }
  | { type: 'trait'; value: string; raw: string }
  | { type: 'cardName'; value: string; raw: string }
  | { type: 'newline'; raw: '\n' }
  | { type: 'text'; value: string };

const TIMING_SYMBOL_MAP: Record<string, AbilityTimingSymbol> = {
  永: '永',
  自: '自',
  起: '起',
  cont: '永',
  auto: '自',
  act: '起',
};
const KEYWORD_SYMBOLS = new Set<KeywordBadgeSymbol>([
  '联动',
  '回放',
  '闹铃',
  '警铃',
  '经验',
  '记忆',
  '继承',
  '应援',
  '再演',
  '羁绊',
  '大活跃',
  '加速',
  '切换',
  '绊',
  '集中',
  '共鸣',
  '助太刀',
  '变化',
  '连携',
  '移换',
  '援护',
  '経験',
  '記憶',
  '継承',
  '応援',
  'アンコール',
  '絆',
  '大活躍',
  'シフト',
  'チェンジ',
  '共鳴',
  '援護',
  'レゾナンス',
  'Experience',
  'Brainstorm',
  'Resonance',
  'Memory',
  'Assist',
  'Encore',
  'Bond',
  'Great Performance',
  'Accelerate',
  'Change',
  'Shift',
  'Backup',
  'Inheritance',
]);
const EN_KEYWORD_LOWER_MAP: Record<string, KeywordBadgeSymbol> = {
  experience: 'Experience',
  brainstorm: 'Brainstorm',
  resonance: 'Resonance',
  memory: 'Memory',
  assist: 'Assist',
  encore: 'Encore',
  bond: 'Bond',
  'great performance': 'Great Performance',
  accelerate: 'Accelerate',
  change: 'Change',
  shift: 'Shift',
  backup: 'Backup',
  inheritance: 'Inheritance',
};
const LIMIT_SYMBOL_MAP: Record<string, LimitBadgeSymbol> = {
  游戏1: '游戏1',
  回合1: '回合1',
  回合2: '回合2',
  回合3: '回合3',
  ゲーム1: '游戏1',
  ターン1: '回合1',
  ターン2: '回合2',
  ターン3: '回合3',
  '1/game': '游戏1',
  '1/turn': '回合1',
  '2/turn': '回合2',
  '3/turn': '回合3',
};
const STATE_SYMBOL_MAP: Record<string, CardStateSymbol> = {
  横置: '横置',
  倒置: '倒置',
  竖置: '竖置',
  横: '横置',
  倒: '倒置',
  竖: '竖置',
  休息: '横置',
  レスト: '横置',
  リバース: '倒置',
  スタンド: '竖置',
  rest: '横置',
  reverse: '倒置',
  stand: '竖置',
};
const TRIGGER_SYMBOL_MAP: Record<string, TriggerSymbol> = {
  魂: '魂',
  回归: '回归',
  门: '门',
  抽取: '抽取',
  储备: '储备',
  返回: '返回',
  射击: '射击',
  宝物: '宝物',
  待机: '待机',
  选择: '选择',
  机会: '机会',
  探索: '探索',
  焦点: '焦点',
  恢复: '恢复',
  // Japanese trigger names
  ソウル: '魂',
  カムバック: '回归',
  扉: '回归',
  ゲート: '门',
  ドロー: '抽取',
  本: '抽取',
  プール: '储备',
  袋: '储备',
  リターン: '返回',
  風: '返回',
  ショット: '射击',
  炎: '射击',
  トレジャー: '宝物',
  宝: '宝物',
  スタンバイ: '待机',
  電源: '待机',
  チョイス: '选择',
  チャンス: '机会',
  ディスカバリー: '探索',
  フォーカス: '焦点',
  リカバリー: '恢复',
  リカバー: '恢复',
  // English trigger names (lowercase)
  soul: '魂',
  comeback: '回归',
  door: '回归',
  gate: '门',
  draw: '抽取',
  book: '抽取',
  pool: '储备',
  bag: '储备',
  goldbag: '储备',
  return: '返回',
  wind: '返回',
  bounce: '返回',
  shot: '射击',
  burn: '射击',
  treasure: '宝物',
  goldbar: '宝物',
  bar: '宝物',
  standby: '待机',
  choice: '选择',
  chance: '机会',
  discovery: '探索',
  discover: '探索',
  focus: '焦点',
  recovery: '恢复',
  recover: '恢复',
};

const CIRCLED_DIGIT_MAP: Record<string, string> = {
  '⓪': '0',
  '①': '1',
  '②': '2',
  '③': '3',
  '④': '4',
  '⑤': '5',
  '⑥': '6',
  '⑦': '7',
  '⑧': '8',
  '⑨': '9',
  '⑩': '10',
  '⑪': '11',
  '⑫': '12',
  '⑬': '13',
  '⑭': '14',
  '⑮': '15',
  '⑯': '16',
  '⑰': '17',
  '⑱': '18',
  '⑲': '19',
  '⑳': '20',
};

function normalizeCostDigits(rawInner: string): string | null {
  if (!rawInner || rawInner.length > 2) return null;
  let out = '';
  for (const ch of rawInner) {
    const code = ch.charCodeAt(0);
    if (code >= 0x30 && code <= 0x39) {
      out += ch;
    } else if (code >= 0xff10 && code <= 0xff19) {
      out += String.fromCharCode(code - 0xff10 + 0x30);
    } else {
      return null;
    }
  }
  return out;
}

function pushText(tokens: EffectToken[], text: string): void {
  if (!text) return;
  const last = tokens[tokens.length - 1];
  if (last && last.type === 'text') {
    last.value += text;
  } else {
    tokens.push({ type: 'text', value: text });
  }
}

function normalizeAsciiDigits(input: string): string {
  return input.replace(/[０-９]/g, (ch) =>
    String.fromCharCode(ch.charCodeAt(0) - 0xff10 + 0x30),
  );
}

function findBalancedBracketEnd(
  str: string,
  startIdx: number,
  openChar: '[' | '【',
  closeChar: ']' | '】',
): number {
  let depth = 0;
  for (let k = startIdx; k < str.length; k += 1) {
    const c = str[k];
    if (c === '\n') return -1;
    if (c === openChar) {
      depth += 1;
    } else if (c === closeChar) {
      depth -= 1;
      if (depth === 0) return k;
    }
  }
  return -1;
}

function findBalancedParenEnd(str: string, startIdx: number): number {
  let depth = 0;
  for (let k = startIdx; k < str.length; k += 1) {
    const c = str[k];
    if (c === '\n') return -1;
    if (c === '(') {
      depth += 1;
    } else if (c === ')') {
      depth -= 1;
      if (depth === 0) return k;
    }
  }
  return -1;
}

function matchBracketTag(tag: string, raw: string): EffectToken | null {
  const trimmed = tag.trim();
  const lower = trimmed.toLowerCase();

  if (trimmed === '链接' || trimmed === 'リンク' || lower === 'link') {
    return { type: 'link', label: '', raw };
  }
  const linkMatch = /^(?:链接|リンク|link)(?:\s*[:：]\s*|\s+)(.*)$/i.exec(trimmed);
  if (linkMatch) {
    return { type: 'link', label: linkMatch[1].trim(), raw };
  }
  const counterMatch =
    /^(?:助太刀\s*([0-9０-９]*)\s*(?:等级|レベル)\s*([0-9０-９]*)|backup\s*([0-9０-９]*)\s*,?\s*level\s*([0-9０-９]*))$/i.exec(
      trimmed,
    );
  if (counterMatch) {
    const rawPower = counterMatch[1] ?? counterMatch[3] ?? '';
    const rawLevel = counterMatch[2] ?? counterMatch[4] ?? '';
    return {
      type: 'counter',
      power: normalizeAsciiDigits(rawPower),
      level: normalizeAsciiDigits(rawLevel),
      raw,
    };
  }
  if (
    trimmed === '高潮联动' ||
    trimmed === 'CXコンボ' ||
    lower === 'cxcombo' ||
    lower === 'cx combo'
  ) {
    return { type: 'keyword', symbol: '联动', raw };
  }
  if (trimmed === 'リプレイ' || lower === 'replay') {
    return { type: 'keyword', symbol: '回放', raw };
  }
  if (trimmed === 'アラーム' || lower === 'alarm') {
    return { type: 'keyword', symbol: '闹铃', raw };
  }
  const mappedTiming = TIMING_SYMBOL_MAP[trimmed] ?? TIMING_SYMBOL_MAP[lower];
  if (mappedTiming) {
    return { type: 'timing', symbol: mappedTiming, raw };
  }
  if (KEYWORD_SYMBOLS.has(trimmed as KeywordBadgeSymbol)) {
    return { type: 'keyword', symbol: trimmed as KeywordBadgeSymbol, raw };
  }
  const mappedEnKeyword = EN_KEYWORD_LOWER_MAP[lower];
  if (mappedEnKeyword) {
    return { type: 'keyword', symbol: mappedEnKeyword, raw };
  }
  const normalizedLimitTag = normalizeAsciiDigits(trimmed);
  const mappedLimit =
    LIMIT_SYMBOL_MAP[normalizedLimitTag] ??
    LIMIT_SYMBOL_MAP[normalizedLimitTag.toLowerCase()];
  if (mappedLimit) {
    return { type: 'limit', symbol: mappedLimit, raw };
  }
  const mappedState = STATE_SYMBOL_MAP[trimmed] ?? STATE_SYMBOL_MAP[lower];
  if (mappedState) {
    return { type: 'state', symbol: mappedState, raw };
  }
  const mappedTrigger = TRIGGER_SYMBOL_MAP[trimmed] ?? TRIGGER_SYMBOL_MAP[lower];
  if (mappedTrigger) {
    return { type: 'trigger', symbol: mappedTrigger, raw };
  }
  return null;
}

/**
 * Parse Simplified Chinese Weiß Schwarz effect text into a structured token stream.
 *
 * Supported tokens (both half-width `[...]` and Chinese `【...】` brackets):
 * - Timing badges: [永]/【永】, [自]/【自】, [起]/【起】
 * - Keyword badges: [联动]/[高潮联动]/【高潮联动】, [回放], [闹铃], [警铃], [经验], [集中], [共鸣], [记忆], [继承], [应援], [再演], [羁绊], [大活跃], [加速], [切换], [绊]
 * - Cost circles: (0) ~ (99), （0） ~ （99）, ⓪ ~ ⑳
 * - Card orientation states: [横置]/【横置】, [倒置]/【倒置】, [竖置]/【竖置】 (plus short aliases [横]/[倒]/[竖])
 * - Trigger icons: [魂], [回归], [门], [抽取], [储备], [返回], [射击], [宝物], [待机], [选择], [机会], [探索], [焦点], [恢复]
 * - Traits: 《特征》
 * - Card names: 「卡名」
 */
export function parseEffectText(
  input: string,
  language: CardLanguage = 'zh',
): EffectToken[] {
  if (!input) return [];

  const normalized = input.replace(/\r\n?/g, '\n');
  const tokens: EffectToken[] = [];
  let i = 0;

  while (i < normalized.length) {
    const ch = normalized[i];

    if (ch === '\n') {
      tokens.push({ type: 'newline', raw: '\n' });
      i += 1;
      continue;
    }

    // Match **bold** (same line, non-empty, supports nested icons/tags inside)
    if (ch === '*' && normalized[i + 1] === '*') {
      const closeIdx = normalized.indexOf('**', i + 2);
      const newlineIdx = normalized.indexOf('\n', i + 2);
      if (closeIdx === i + 2) {
        pushText(tokens, '****');
        i += 4;
        continue;
      }
      if (closeIdx > i + 2 && (newlineIdx === -1 || closeIdx < newlineIdx)) {
        const inner = normalized.slice(i + 2, closeIdx);
        const raw = normalized.slice(i, closeIdx + 2);
        tokens.push({
          type: 'bold',
          tokens: parseEffectText(inner, language),
          raw,
        });
        i = closeIdx + 2;
        continue;
      }
      pushText(tokens, '**');
      i += 2;
      continue;
    }

    // Match [tag] or 【tag】 (with balanced-bracket support for nested [红:...] / [赤:...] / [Red:...])
    if (ch === '[' || ch === '【') {
      const closeChar = ch === '[' ? ']' : '】';
      const redPrefixMatch = /^(?:红|赤|red)\s*[:：]/i.exec(normalized.slice(i + 1, i + 8));
      if (redPrefixMatch) {
        const balancedClose = findBalancedBracketEnd(normalized, i, ch, closeChar);
        const prefixLen = redPrefixMatch[0].length;
        if (balancedClose > i + 1 + prefixLen) {
          const inner = normalized.slice(i + 1 + prefixLen, balancedClose);
          const raw = normalized.slice(i, balancedClose + 1);
          tokens.push({
            type: 'redText',
            tokens: parseEffectText(inner, language),
            raw,
          });
          i = balancedClose + 1;
          continue;
        }
      }
      const closeIdx = normalized.indexOf(closeChar, i + 1);
      const newlineIdx = normalized.indexOf('\n', i + 1);
      if (closeIdx !== -1 && (newlineIdx === -1 || closeIdx < newlineIdx)) {
        const inner = normalized.slice(i + 1, closeIdx);
        const raw = normalized.slice(i, closeIdx + 1);
        const matched = matchBracketTag(inner, raw);
        if (matched) {
          tokens.push(matched);
          i = closeIdx + 1;
          continue;
        }
      }
      pushText(tokens, ch);
      i += 1;
      continue;
    }

    // Match Unicode circled digits ⓪~⑳
    const circledDigit = CIRCLED_DIGIT_MAP[ch];
    if (circledDigit !== undefined) {
      tokens.push({
        type: 'cost',
        symbol: circledDigit,
        value: Number(circledDigit),
        raw: ch,
      });
      i += 1;
      continue;
    }

    // Match half-width (0)~(99) or full-width （0）~（99）
    if (ch === '(' || ch === '（') {
      const scanLimit = Math.min(normalized.length, i + 4);
      let closeIdx = -1;
      for (let k = i + 1; k < scanLimit; k++) {
        const ck = normalized[k];
        if (ck === ')' || ck === '）') {
          closeIdx = k;
          break;
        }
      }
      if (closeIdx > i + 1) {
        const inner = normalized.slice(i + 1, closeIdx);
        const asciiDigits = normalizeCostDigits(inner);
        if (asciiDigits !== null) {
          tokens.push({
            type: 'cost',
            symbol: asciiDigits,
            value: Number(asciiDigits),
            raw: normalized.slice(i, closeIdx + 1),
          });
          i = closeIdx + 1;
          continue;
        }
      }

      // English card face: parenthetical reminder text `(...)` renders in official italic gray
      if (language === 'en' && ch === '(') {
        const balancedParen = findBalancedParenEnd(normalized, i);
        if (balancedParen > i + 1) {
          const inner = normalized.slice(i + 1, balancedParen);
          const raw = normalized.slice(i, balancedParen + 1);
          tokens.push({
            type: 'italicText',
            tokens: parseEffectText(inner, language),
            raw,
          });
          i = balancedParen + 1;
          continue;
        }
      }
    }

    // Match 《trait》 (only keep as opaque trait token when inner text has no nested markup/tags)
    if (ch === '《') {
      const closeIdx = normalized.indexOf('》', i + 1);
      const newlineIdx = normalized.indexOf('\n', i + 1);
      if (closeIdx !== -1 && (newlineIdx === -1 || closeIdx < newlineIdx)) {
        const value = normalized.slice(i + 1, closeIdx);
        if (value.length > 0 && !value.includes('《') && !value.includes('**')) {
          const innerTokens = parseEffectText(value, language);
          if (innerTokens.length === 1 && innerTokens[0].type === 'text') {
            tokens.push({
              type: 'trait',
              value,
              raw: `《${value}》`,
            });
            i = closeIdx + 1;
            continue;
          }
        }
      }
      pushText(tokens, ch);
      i += 1;
      continue;
    }

    // Match English <<Trait>>
    if (ch === '<' && normalized[i + 1] === '<') {
      const closeIdx = normalized.indexOf('>>', i + 2);
      const newlineIdx = normalized.indexOf('\n', i + 2);
      if (closeIdx !== -1 && (newlineIdx === -1 || closeIdx < newlineIdx)) {
        const value = normalized.slice(i + 2, closeIdx);
        if (value.length > 0 && !value.includes('<<') && !value.includes('**')) {
          const innerTokens = parseEffectText(value, language);
          if (innerTokens.length === 1 && innerTokens[0].type === 'text') {
            tokens.push({
              type: 'trait',
              value,
              raw: `<<${value}>>`,
            });
            i = closeIdx + 2;
            continue;
          }
        }
      }
      pushText(tokens, '<<');
      i += 2;
      continue;
    }

    // Match 「cardName」 (only keep as opaque cardName token when inner text has no nested markup/tags)
    if (ch === '「') {
      const closeIdx = normalized.indexOf('」', i + 1);
      const newlineIdx = normalized.indexOf('\n', i + 1);
      if (closeIdx !== -1 && (newlineIdx === -1 || closeIdx < newlineIdx)) {
        const value = normalized.slice(i + 1, closeIdx);
        if (value.length > 0 && !value.includes('「') && !value.includes('**')) {
          const innerTokens = parseEffectText(value, language);
          if (innerTokens.length === 1 && innerTokens[0].type === 'text') {
            tokens.push({
              type: 'cardName',
              value,
              raw: `「${value}」`,
            });
            i = closeIdx + 1;
            continue;
          }
        }
      }
      pushText(tokens, ch);
      i += 1;
      continue;
    }

    pushText(tokens, ch);
    i += 1;
  }

  return tokens;
}

/**
 * Parse effect text and split into per-line token arrays for paragraph rendering.
 */
export function parseEffectLines(
  input: string,
  language: CardLanguage = 'zh',
): EffectToken[][] {
  const tokens = parseEffectText(input, language);
  if (tokens.length === 0) return [];

  const lines: EffectToken[][] = [[]];
  for (const token of tokens) {
    if (token.type === 'newline') {
      lines.push([]);
    } else {
      lines[lines.length - 1].push(token);
    }
  }
  return lines;
}
