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
  | '援护';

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
  | { type: 'bold'; tokens: EffectToken[]; raw: string }
  | { type: 'cost'; symbol: CostDigitSymbol; value: number; raw: string }
  | { type: 'state'; symbol: CardStateSymbol; raw: string }
  | { type: 'trigger'; symbol: TriggerSymbol; raw: string }
  | { type: 'trait'; value: string; raw: string }
  | { type: 'cardName'; value: string; raw: string }
  | { type: 'newline'; raw: '\n' }
  | { type: 'text'; value: string };

const TIMING_SYMBOLS = new Set<AbilityTimingSymbol>(['永', '自', '起']);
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
]);
const LIMIT_SYMBOLS = new Set<LimitBadgeSymbol>([
  '游戏1',
  '回合1',
  '回合2',
  '回合3',
]);
const STATE_SYMBOL_MAP: Record<string, CardStateSymbol> = {
  横置: '横置',
  倒置: '倒置',
  竖置: '竖置',
  横: '横置',
  倒: '倒置',
  竖: '竖置',
  休息: '横置',
};
const TRIGGER_SYMBOLS = new Set<TriggerSymbol>([
  '魂',
  '回归',
  '门',
  '抽取',
  '储备',
  '返回',
  '射击',
  '宝物',
  '待机',
  '选择',
  '机会',
  '探索',
  '焦点',
  '恢复',
]);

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

function matchBracketTag(tag: string, raw: string): EffectToken | null {
  if (tag === '链接') {
    return { type: 'link', label: '', raw };
  }
  const linkMatch = /^链接(?:\s*[:：]\s*|\s+)(.*)$/.exec(tag);
  if (linkMatch) {
    return { type: 'link', label: linkMatch[1].trim(), raw };
  }
  const counterMatch = /^助太刀\s*([0-9０-９]*)\s+等级\s*([0-9０-９]*)$/.exec(tag);
  if (counterMatch) {
    return {
      type: 'counter',
      power: normalizeAsciiDigits(counterMatch[1]),
      level: normalizeAsciiDigits(counterMatch[2]),
      raw,
    };
  }
  if (tag === '高潮联动') {
    return { type: 'keyword', symbol: '联动', raw };
  }
  if (TIMING_SYMBOLS.has(tag as AbilityTimingSymbol)) {
    return { type: 'timing', symbol: tag as AbilityTimingSymbol, raw };
  }
  if (KEYWORD_SYMBOLS.has(tag as KeywordBadgeSymbol)) {
    return { type: 'keyword', symbol: tag as KeywordBadgeSymbol, raw };
  }
  const normalizedLimitTag = normalizeAsciiDigits(tag);
  if (LIMIT_SYMBOLS.has(normalizedLimitTag as LimitBadgeSymbol)) {
    return { type: 'limit', symbol: normalizedLimitTag as LimitBadgeSymbol, raw };
  }
  const mappedState = STATE_SYMBOL_MAP[tag];
  if (mappedState) {
    return { type: 'state', symbol: mappedState, raw };
  }
  if (TRIGGER_SYMBOLS.has(tag as TriggerSymbol)) {
    return { type: 'trigger', symbol: tag as TriggerSymbol, raw };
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
export function parseEffectText(input: string): EffectToken[] {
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
          tokens: parseEffectText(inner),
          raw,
        });
        i = closeIdx + 2;
        continue;
      }
      pushText(tokens, '**');
      i += 2;
      continue;
    }

    // Match [tag] or 【tag】 (with balanced-bracket support for nested [红:...] / 【红：...】)
    if (ch === '[' || ch === '【') {
      const closeChar = ch === '[' ? ']' : '】';
      const isRedOpen =
        normalized[i + 1] === '红' &&
        (normalized[i + 2] === ':' || normalized[i + 2] === '：');
      if (isRedOpen) {
        const balancedClose = findBalancedBracketEnd(normalized, i, ch, closeChar);
        if (balancedClose > i + 3) {
          const inner = normalized.slice(i + 3, balancedClose);
          const raw = normalized.slice(i, balancedClose + 1);
          tokens.push({
            type: 'redText',
            tokens: parseEffectText(inner),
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
    }

    // Match 《trait》 (only keep as opaque trait token when inner text has no nested markup/tags)
    if (ch === '《') {
      const closeIdx = normalized.indexOf('》', i + 1);
      const newlineIdx = normalized.indexOf('\n', i + 1);
      if (closeIdx !== -1 && (newlineIdx === -1 || closeIdx < newlineIdx)) {
        const value = normalized.slice(i + 1, closeIdx);
        if (value.length > 0 && !value.includes('《') && !value.includes('**')) {
          const innerTokens = parseEffectText(value);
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

    // Match 「cardName」 (only keep as opaque cardName token when inner text has no nested markup/tags)
    if (ch === '「') {
      const closeIdx = normalized.indexOf('」', i + 1);
      const newlineIdx = normalized.indexOf('\n', i + 1);
      if (closeIdx !== -1 && (newlineIdx === -1 || closeIdx < newlineIdx)) {
        const value = normalized.slice(i + 1, closeIdx);
        if (value.length > 0 && !value.includes('「') && !value.includes('**')) {
          const innerTokens = parseEffectText(value);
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
export function parseEffectLines(input: string): EffectToken[][] {
  const tokens = parseEffectText(input);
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
