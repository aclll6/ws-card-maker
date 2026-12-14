import assert from 'node:assert/strict';
import test from 'node:test';
import { getDefaultClimaxEffect } from '../utils/climaxEffects.ts';
import { parseEffectLines, parseEffectText } from './effectParser.ts';

test('parses all timing and keyword badges', () => {
  const input = '[永][自][起][联动][回放][警铃][经验][记忆][加速][绊]';
  const tokens = parseEffectText(input);
  assert.deepEqual(tokens, [
    { type: 'timing', symbol: '永', raw: '[永]' },
    { type: 'timing', symbol: '自', raw: '[自]' },
    { type: 'timing', symbol: '起', raw: '[起]' },
    { type: 'keyword', symbol: '联动', raw: '[联动]' },
    { type: 'keyword', symbol: '回放', raw: '[回放]' },
    { type: 'keyword', symbol: '警铃', raw: '[警铃]' },
    { type: 'keyword', symbol: '经验', raw: '[经验]' },
    { type: 'keyword', symbol: '记忆', raw: '[记忆]' },
    { type: 'keyword', symbol: '加速', raw: '[加速]' },
    { type: 'keyword', symbol: '绊', raw: '[绊]' },
  ]);
});

test('parses cost digits (0) through (9)', () => {
  const input = '(0)(1)(2)(3)(4)(5)(6)(7)(8)(9)';
  const tokens = parseEffectText(input);
  assert.equal(tokens.length, 10);
  tokens.forEach((token, idx) => {
    assert.deepEqual(token, {
      type: 'cost',
      symbol: String(idx),
      value: idx,
      raw: `(${idx})`,
    });
  });
});

test('parses orientation state icons and all trigger icons', () => {
  const input =
    '[横置][倒置][竖置][横][倒][竖][魂][回归][门][抽取][储备][返回][射击][宝物][待机][选择][机会][探索][焦点][恢复]';
  const tokens = parseEffectText(input);
  assert.deepEqual(tokens, [
    { type: 'state', symbol: '横置', raw: '[横置]' },
    { type: 'state', symbol: '倒置', raw: '[倒置]' },
    { type: 'state', symbol: '竖置', raw: '[竖置]' },
    { type: 'state', symbol: '横置', raw: '[横]' },
    { type: 'state', symbol: '倒置', raw: '[倒]' },
    { type: 'state', symbol: '竖置', raw: '[竖]' },
    { type: 'trigger', symbol: '魂', raw: '[魂]' },
    { type: 'trigger', symbol: '回归', raw: '[回归]' },
    { type: 'trigger', symbol: '门', raw: '[门]' },
    { type: 'trigger', symbol: '抽取', raw: '[抽取]' },
    { type: 'trigger', symbol: '储备', raw: '[储备]' },
    { type: 'trigger', symbol: '返回', raw: '[返回]' },
    { type: 'trigger', symbol: '射击', raw: '[射击]' },
    { type: 'trigger', symbol: '宝物', raw: '[宝物]' },
    { type: 'trigger', symbol: '待机', raw: '[待机]' },
    { type: 'trigger', symbol: '选择', raw: '[选择]' },
    { type: 'trigger', symbol: '机会', raw: '[机会]' },
    { type: 'trigger', symbol: '探索', raw: '[探索]' },
    { type: 'trigger', symbol: '焦点', raw: '[焦点]' },
    { type: 'trigger', symbol: '恢复', raw: '[恢复]' },
  ]);
});

test('parses realistic WS Simplified Chinese card effect with traits, card names, and newlines', () => {
  const input =
    '[永]你的其他全部《音乐》角色战斗力+500。\n' +
    '[自][联动][(1) 将1张手牌放置到休息室] 这张卡攻击时，高潮区有「闪耀的舞台」且你处于[竖置]状态的话，你可以支付费用。这样做的话，[魂]判定并[横置]该角色。';

  const lines = parseEffectLines(input);
  assert.equal(lines.length, 2);

  assert.deepEqual(lines[0], [
    { type: 'timing', symbol: '永', raw: '[永]' },
    { type: 'text', value: '你的其他全部' },
    { type: 'trait', value: '音乐', raw: '《音乐》' },
    { type: 'text', value: '角色战斗力+500。' },
  ]);

  assert.deepEqual(lines[1], [
    { type: 'timing', symbol: '自', raw: '[自]' },
    { type: 'keyword', symbol: '联动', raw: '[联动]' },
    { type: 'text', value: '[' },
    { type: 'cost', symbol: '1', value: 1, raw: '(1)' },
    { type: 'text', value: ' 将1张手牌放置到休息室] 这张卡攻击时，高潮区有' },
    { type: 'cardName', value: '闪耀的舞台', raw: '「闪耀的舞台」' },
    { type: 'text', value: '且你处于' },
    { type: 'state', symbol: '竖置', raw: '[竖置]' },
    { type: 'text', value: '状态的话，你可以支付费用。这样做的话，' },
    { type: 'trigger', symbol: '魂', raw: '[魂]' },
    { type: 'text', value: '判定并' },
    { type: 'state', symbol: '横置', raw: '[横置]' },
    { type: 'text', value: '该角色。' },
  ]);
});

test('gracefully preserves unknown brackets and unclosed delimiters as plain text', () => {
  const input = '[未知标签] 《未闭合特征\n(100) (abc) 《》「」 「未闭合卡名';
  const tokens = parseEffectText(input);
  assert.deepEqual(tokens, [
    { type: 'text', value: '[未知标签] 《未闭合特征' },
    { type: 'newline', raw: '\n' },
    { type: 'text', value: '(100) (abc) 《》「」 「未闭合卡名' },
  ]);
});

test('parses Unicode circled digits ⓪~⑳ and half/full-width costs (0)~(99) / （0）~（99）', () => {
  const input = '⓪①②⑤⑨⑩⑳与(10)（1）（10）（２）';
  const tokens = parseEffectText(input);
  assert.deepEqual(tokens, [
    { type: 'cost', symbol: '0', value: 0, raw: '⓪' },
    { type: 'cost', symbol: '1', value: 1, raw: '①' },
    { type: 'cost', symbol: '2', value: 2, raw: '②' },
    { type: 'cost', symbol: '5', value: 5, raw: '⑤' },
    { type: 'cost', symbol: '9', value: 9, raw: '⑨' },
    { type: 'cost', symbol: '10', value: 10, raw: '⑩' },
    { type: 'cost', symbol: '20', value: 20, raw: '⑳' },
    { type: 'text', value: '与' },
    { type: 'cost', symbol: '10', value: 10, raw: '(10)' },
    { type: 'cost', symbol: '1', value: 1, raw: '（1）' },
    { type: 'cost', symbol: '10', value: 10, raw: '（10）' },
    { type: 'cost', symbol: '2', value: 2, raw: '（２）' },
  ]);
});

test('parses limit badges, red ability names,高潮联动 alias, and extended bold keywords', () => {
  const input = '[高潮联动][游戏1][回合1][回合3][红:梦想无限大！][闹铃][警铃][集中][共鸣][助太刀]';
  const tokens = parseEffectText(input);
  assert.deepEqual(tokens, [
    { type: 'keyword', symbol: '联动', raw: '[高潮联动]' },
    { type: 'limit', symbol: '游戏1', raw: '[游戏1]' },
    { type: 'limit', symbol: '回合1', raw: '[回合1]' },
    { type: 'limit', symbol: '回合3', raw: '[回合3]' },
    {
      type: 'redText',
      tokens: [{ type: 'text', value: '梦想无限大！' }],
      raw: '[红:梦想无限大！]',
    },
    { type: 'keyword', symbol: '闹铃', raw: '[闹铃]' },
    { type: 'keyword', symbol: '警铃', raw: '[警铃]' },
    { type: 'keyword', symbol: '集中', raw: '[集中]' },
    { type: 'keyword', symbol: '共鸣', raw: '[共鸣]' },
    { type: 'keyword', symbol: '助太刀', raw: '[助太刀]' },
  ]);
  assert.deepEqual(parseEffectText('[回合4][回合5]'), [
    { type: 'text', value: '[回合4][回合5]' },
  ]);
});

test('parses official counter clause syntax with optional numbers', () => {
  const input = '[助太刀 等级] / [助太刀1000 等级1] / 『[助太刀]』';
  const tokens = parseEffectText(input);
  assert.deepEqual(tokens, [
    { type: 'counter', power: '', level: '', raw: '[助太刀 等级]' },
    { type: 'text', value: ' / ' },
    { type: 'counter', power: '1000', level: '1', raw: '[助太刀1000 等级1]' },
    { type: 'text', value: ' / 『' },
    { type: 'keyword', symbol: '助太刀', raw: '[助太刀]' },
    { type: 'text', value: '』' },
  ]);
});

test('parses extended bold keywords (记忆/继承/应援/再演/羁绊/大活跃/加速/切换)', () => {
  const input = '[记忆][继承][应援][再演][羁绊][大活跃][加速][切换]';
  const tokens = parseEffectText(input);
  assert.deepEqual(tokens, [
    { type: 'keyword', symbol: '记忆', raw: '[记忆]' },
    { type: 'keyword', symbol: '继承', raw: '[继承]' },
    { type: 'keyword', symbol: '应援', raw: '[应援]' },
    { type: 'keyword', symbol: '再演', raw: '[再演]' },
    { type: 'keyword', symbol: '羁绊', raw: '[羁绊]' },
    { type: 'keyword', symbol: '大活跃', raw: '[大活跃]' },
    { type: 'keyword', symbol: '加速', raw: '[加速]' },
    { type: 'keyword', symbol: '切换', raw: '[切换]' },
  ]);
});

test('parses Chinese 【】 brackets including 【高潮联动】 and preserves unknown 【...】 text', () => {
  const input =
    '【永】 所有你的角色卡，力量＋1000，魂＋1。\n' +
    '【自】【高潮联动】【回放】【游戏1】【回合2】【红：星光闪耀】【助太刀2000 等级1】【经验】【横置】【竖置】【倒置】【回归】【探索】【恢复】【未知内容】【① 弃1手牌】';
  const lines = parseEffectLines(input);
  assert.equal(lines.length, 2);

  assert.deepEqual(lines[0], [
    { type: 'timing', symbol: '永', raw: '【永】' },
    { type: 'text', value: ' 所有你的角色卡，力量＋1000，魂＋1。' },
  ]);

  assert.deepEqual(lines[1], [
    { type: 'timing', symbol: '自', raw: '【自】' },
    { type: 'keyword', symbol: '联动', raw: '【高潮联动】' },
    { type: 'keyword', symbol: '回放', raw: '【回放】' },
    { type: 'limit', symbol: '游戏1', raw: '【游戏1】' },
    { type: 'limit', symbol: '回合2', raw: '【回合2】' },
    {
      type: 'redText',
      tokens: [{ type: 'text', value: '星光闪耀' }],
      raw: '【红：星光闪耀】',
    },
    { type: 'counter', power: '2000', level: '1', raw: '【助太刀2000 等级1】' },
    { type: 'keyword', symbol: '经验', raw: '【经验】' },
    { type: 'state', symbol: '横置', raw: '【横置】' },
    { type: 'state', symbol: '竖置', raw: '【竖置】' },
    { type: 'state', symbol: '倒置', raw: '【倒置】' },
    { type: 'trigger', symbol: '回归', raw: '【回归】' },
    { type: 'trigger', symbol: '探索', raw: '【探索】' },
    { type: 'trigger', symbol: '恢复', raw: '【恢复】' },
    { type: 'text', value: '【未知内容】【' },
    { type: 'cost', symbol: '1', value: 1, raw: '①' },
    { type: 'text', value: ' 弃1手牌】' },
  ]);
});

test('parses **bold** inline segments with nested tokens and preserves unmatched asterisks', () => {
  const input = '你的**全部《音乐》角色①**力量+500*2，**未闭合与****原样保留';
  const tokens = parseEffectText(input);
  assert.deepEqual(tokens, [
    { type: 'text', value: '你的' },
    {
      type: 'bold',
      raw: '**全部《音乐》角色①**',
      tokens: [
        { type: 'text', value: '全部' },
        { type: 'trait', value: '音乐', raw: '《音乐》' },
        { type: 'text', value: '角色' },
        { type: 'cost', symbol: '1', value: 1, raw: '①' },
      ],
    },
    { type: 'text', value: '力量+500*2，' },
    {
      type: 'bold',
      raw: '**未闭合与**',
      tokens: [{ type: 'text', value: '未闭合与' }],
    },
    { type: 'text', value: '**原样保留' },
  ]);

  assert.deepEqual(parseEffectText('****与**跨行\n不闭合**'), [
    { type: 'text', value: '****与**跨行' },
    { type: 'newline', raw: '\n' },
    { type: 'text', value: '不闭合**' },
  ]);
});

test('parses **bold** and icons inside 「...」 and 《...》 quotes', () => {
  assert.deepEqual(parseEffectText('「**闪耀的舞台**」'), [
    { type: 'text', value: '「' },
    {
      type: 'bold',
      raw: '**闪耀的舞台**',
      tokens: [{ type: 'text', value: '闪耀的舞台' }],
    },
    { type: 'text', value: '」' },
  ]);

  assert.deepEqual(parseEffectText('**「闪耀的舞台」**'), [
    {
      type: 'bold',
      raw: '**「闪耀的舞台」**',
      tokens: [{ type: 'cardName', value: '闪耀的舞台', raw: '「闪耀的舞台」' }],
    },
  ]);

  assert.deepEqual(parseEffectText('给予「【自】 这张卡攻击时，**抽1张卡**。」'), [
    { type: 'text', value: '给予「' },
    { type: 'timing', symbol: '自', raw: '【自】' },
    { type: 'text', value: ' 这张卡攻击时，' },
    {
      type: 'bold',
      raw: '**抽1张卡**',
      tokens: [{ type: 'text', value: '抽1张卡' }],
    },
    { type: 'text', value: '。」' },
  ]);

  assert.deepEqual(parseEffectText('《**音乐**》与「半个**加粗」文字**'), [
    { type: 'text', value: '《' },
    {
      type: 'bold',
      raw: '**音乐**',
      tokens: [{ type: 'text', value: '音乐' }],
    },
    { type: 'text', value: '》与「半个' },
    {
      type: 'bold',
      raw: '**加粗」文字**',
      tokens: [{ type: 'text', value: '加粗」文字' }],
    },
  ]);
});

test('parses 【休息】 alias as rest orientation icon for official standby climax text', () => {
  const input =
    '【自】 此卡被从手牌放置入高潮区时，执行【待机】的效果。\n' +
    '（【待机】：此卡触发时，你可以选择1张自己休息室的等级小于等于自己的等级＋1的角色卡，以【休息】状态放置入舞台的任意格子）';
  const lines = parseEffectLines(input);
  assert.equal(lines.length, 2);
  assert.ok(lines[0].some((t) => t.type === 'trigger' && t.symbol === '待机'));
  assert.ok(lines[1].some((t) => t.type === 'state' && t.symbol === '横置' && t.raw === '【休息】'));
});

test('parses link icon with optional custom bold name and preserves unrelated brackets', () => {
  const input =
    '[链接][链接:][链接:星辰共鸣]【链接：苍翼武装】[链接 破晓]**[链接:超限]**[链接之证]';
  const tokens = parseEffectText(input);
  assert.deepEqual(tokens, [
    { type: 'link', label: '', raw: '[链接]' },
    { type: 'link', label: '', raw: '[链接:]' },
    { type: 'link', label: '星辰共鸣', raw: '[链接:星辰共鸣]' },
    { type: 'link', label: '苍翼武装', raw: '【链接：苍翼武装】' },
    { type: 'link', label: '破晓', raw: '[链接 破晓]' },
    {
      type: 'bold',
      raw: '**[链接:超限]**',
      tokens: [{ type: 'link', label: '超限', raw: '[链接:超限]' }],
    },
    { type: 'text', value: '[链接之证]' },
  ]);
});

test('parses nested icons, costs, and bold text inside balanced [红:...] and 【红：...】 spans', () => {
  const input = '[红:[自] (1) **梦想**与[链接:极星]] / 【红：【自】 抽1张】 / [红:]';
  const tokens = parseEffectText(input);
  assert.deepEqual(tokens, [
    {
      type: 'redText',
      raw: '[红:[自] (1) **梦想**与[链接:极星]]',
      tokens: [
        { type: 'timing', symbol: '自', raw: '[自]' },
        { type: 'text', value: ' ' },
        { type: 'cost', symbol: '1', value: 1, raw: '(1)' },
        { type: 'text', value: ' ' },
        { type: 'bold', raw: '**梦想**', tokens: [{ type: 'text', value: '梦想' }] },
        { type: 'text', value: '与' },
        { type: 'link', label: '极星', raw: '[链接:极星]' },
      ],
    },
    { type: 'text', value: ' / ' },
    {
      type: 'redText',
      raw: '【红：【自】 抽1张】',
      tokens: [
        { type: 'timing', symbol: '自', raw: '【自】' },
        { type: 'text', value: ' 抽1张' },
      ],
    },
    { type: 'text', value: ' / [红:]' },
  ]);
});

test('parses Japanese official WS tags, states, limits, triggers, counter, link, and red text', () => {
  const input =
    '【自】【CXコンボ】【ターン1】【ゲーム1】【リプレイ】【アラーム】【経験】【集中】【応援】' +
    '【レスト】【リバース】【スタンド】【助太刀2500 レベル2】【リンク：武装】【赤：必殺】' +
    '【ソウル】【カムバック】【ゲート】【ドロー】【プール】【リターン】【ショット】【トレジャー】【スタンバイ】【チョイス】【チャンス】【ディスカバリー】【フォーカス】【リカバリー】';
  const tokens = parseEffectText(input, 'ja');
  assert.deepEqual(tokens, [
    { type: 'timing', symbol: '自', raw: '【自】' },
    { type: 'keyword', symbol: '联动', raw: '【CXコンボ】' },
    { type: 'limit', symbol: '回合1', raw: '【ターン1】' },
    { type: 'limit', symbol: '游戏1', raw: '【ゲーム1】' },
    { type: 'keyword', symbol: '回放', raw: '【リプレイ】' },
    { type: 'keyword', symbol: '闹铃', raw: '【アラーム】' },
    { type: 'keyword', symbol: '経験', raw: '【経験】' },
    { type: 'keyword', symbol: '集中', raw: '【集中】' },
    { type: 'keyword', symbol: '応援', raw: '【応援】' },
    { type: 'state', symbol: '横置', raw: '【レスト】' },
    { type: 'state', symbol: '倒置', raw: '【リバース】' },
    { type: 'state', symbol: '竖置', raw: '【スタンド】' },
    { type: 'counter', power: '2500', level: '2', raw: '【助太刀2500 レベル2】' },
    { type: 'link', label: '武装', raw: '【リンク：武装】' },
    { type: 'redText', raw: '【赤：必殺】', tokens: [{ type: 'text', value: '必殺' }] },
    { type: 'trigger', symbol: '魂', raw: '【ソウル】' },
    { type: 'trigger', symbol: '回归', raw: '【カムバック】' },
    { type: 'trigger', symbol: '门', raw: '【ゲート】' },
    { type: 'trigger', symbol: '抽取', raw: '【ドロー】' },
    { type: 'trigger', symbol: '储备', raw: '【プール】' },
    { type: 'trigger', symbol: '返回', raw: '【リターン】' },
    { type: 'trigger', symbol: '射击', raw: '【ショット】' },
    { type: 'trigger', symbol: '宝物', raw: '【トレジャー】' },
    { type: 'trigger', symbol: '待机', raw: '【スタンバイ】' },
    { type: 'trigger', symbol: '选择', raw: '【チョイス】' },
    { type: 'trigger', symbol: '机会', raw: '【チャンス】' },
    { type: 'trigger', symbol: '探索', raw: '【ディスカバリー】' },
    { type: 'trigger', symbol: '焦点', raw: '【フォーカス】' },
    { type: 'trigger', symbol: '恢复', raw: '【リカバリー】' },
  ]);
});

test('parses English official WS tags, <<Trait>>, Backup, Link, and italic parenthetical reminder text', () => {
  const input =
    '[CONT][AUTO][ACT][CXCOMBO][1/Turn][1/Game][Replay][Alarm][Brainstorm] <<Music>> [Stand][Rest][Reverse] [Backup 2500, Level 2] [Link:Armament] [Red:Burst]\n' +
    '([Comeback]: When this card triggers, pay (1) and [Rest] it)';
  const lines = parseEffectLines(input, 'en');
  assert.equal(lines.length, 2);
  assert.deepEqual(lines[0], [
    { type: 'timing', symbol: '永', raw: '[CONT]' },
    { type: 'timing', symbol: '自', raw: '[AUTO]' },
    { type: 'timing', symbol: '起', raw: '[ACT]' },
    { type: 'keyword', symbol: '联动', raw: '[CXCOMBO]' },
    { type: 'limit', symbol: '回合1', raw: '[1/Turn]' },
    { type: 'limit', symbol: '游戏1', raw: '[1/Game]' },
    { type: 'keyword', symbol: '回放', raw: '[Replay]' },
    { type: 'keyword', symbol: '闹铃', raw: '[Alarm]' },
    { type: 'keyword', symbol: 'Brainstorm', raw: '[Brainstorm]' },
    { type: 'text', value: ' ' },
    { type: 'trait', value: 'Music', raw: '<<Music>>' },
    { type: 'text', value: ' ' },
    { type: 'state', symbol: '竖置', raw: '[Stand]' },
    { type: 'state', symbol: '横置', raw: '[Rest]' },
    { type: 'state', symbol: '倒置', raw: '[Reverse]' },
    { type: 'text', value: ' ' },
    { type: 'counter', power: '2500', level: '2', raw: '[Backup 2500, Level 2]' },
    { type: 'text', value: ' ' },
    { type: 'link', label: 'Armament', raw: '[Link:Armament]' },
    { type: 'text', value: ' ' },
    { type: 'redText', raw: '[Red:Burst]', tokens: [{ type: 'text', value: 'Burst' }] },
  ]);
  assert.deepEqual(lines[1], [
    {
      type: 'italicText',
      raw: '([Comeback]: When this card triggers, pay (1) and [Rest] it)',
      tokens: [
        { type: 'trigger', symbol: '回归', raw: '[Comeback]' },
        { type: 'text', value: ': When this card triggers, pay ' },
        { type: 'cost', symbol: '1', value: 1, raw: '(1)' },
        { type: 'text', value: ' and ' },
        { type: 'state', symbol: '横置', raw: '[Rest]' },
        { type: 'text', value: ' it' },
      ],
    },
  ]);

  // Non-English modes keep regular parentheses as plain text
  assert.deepEqual(parseEffectText('(Damage may be canceled)', 'zh'), [
    { type: 'text', value: '(Damage may be canceled)' },
  ]);
});

test('all 39 default climax templates across ZH/JA/EN parse with zero unresolved brackets', () => {
  const triggers = [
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
    'recover',
  ] as const;

  const collectText = (toks: ReturnType<typeof parseEffectText>): string =>
    toks
      .map((t) => {
        if (t.type === 'text') return t.value;
        if (t.type === 'italicText' || t.type === 'redText' || t.type === 'bold') {
          return collectText(t.tokens);
        }
        return '';
      })
      .join('');

  for (const lang of ['zh', 'ja', 'en'] as const) {
    for (const trig of triggers) {
      const tpl = getDefaultClimaxEffect(trig, lang);
      assert.ok(tpl, `Missing default climax effect for ${lang}/${trig}`);
      const tokens = parseEffectText(tpl, lang);
      const residual = collectText(tokens);
      assert.ok(
        !/[\[\]【】]/.test(residual),
        `Unresolved bracket in ${lang}/${trig}: "${residual}"`,
      );
    }
  }
});

test('parses English [Inheritance] keyword badge case-insensitively', () => {
  const tokens = parseEffectText('[CONT] [Inheritance] Choose 1 character.', 'en');
  assert.ok(tokens.some((t) => t.type === 'keyword' && t.symbol === 'Inheritance'));
});
