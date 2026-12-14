import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type {
  CardColor,
  CardSide,
  CardType,
  FoilMode,
  TriggerType,
} from '../src/types/card';
import { resolveMseAssets } from '../src/utils/mseAssets';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PUBLIC_DIR = path.resolve(__dirname, '..', 'public');

const CARD_TYPES: CardType[] = ['CH', 'EV', 'CX'];
const COLORS: CardColor[] = ['yellow', 'green', 'red', 'blue'];
const SIDES: CardSide[] = ['weiss', 'schwarz'];
const FOIL_MODES: FoilMode[] = ['none', 'sp'];
const LEVELS = [0, 1, 2, 3];
const COSTS = [0, 1, 2, 3, 5, 10, 15, 17, 20];
const SOULS = [0, 1, 2, 3];
const TRAIT_COUNTS = [0, 1, 2, 3];
const TRIGGERS: TriggerType[] = [
  'none',
  'soul',
  '2soul',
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
];

const checkedPaths = new Set<string>();
let combinations = 0;

function assertAssetExists(webPath: string | null, context: string): void {
  if (!webPath) return;
  assert.ok(
    webPath.startsWith('/assets/mse/'),
    `Expected /assets/mse/ prefix, got "${webPath}" (${context})`,
  );
  if (checkedPaths.has(webPath)) return;
  const diskPath = path.join(PUBLIC_DIR, webPath.replace(/^\//, ''));
  assert.ok(
    fs.existsSync(diskPath),
    `Missing asset file on disk: ${diskPath} (from ${webPath}, ${context})`,
  );
  checkedPaths.add(webPath);
}

for (const cardType of CARD_TYPES) {
  for (const color of COLORS) {
    for (const side of SIDES) {
      for (const foilMode of FOIL_MODES) {
        for (const level of LEVELS) {
          for (const soul of SOULS) {
            for (const traitCount of TRAIT_COUNTS) {
              const trigger =
                TRIGGERS[(level + soul + traitCount) % TRIGGERS.length];
              const secondaryTrigger =
                cardType === 'CX'
                  ? TRIGGERS[(level + soul + 1) % TRIGGERS.length]
                  : undefined;
              const cost = COSTS[(level + soul + traitCount) % COSTS.length];
              const hasCounter = (level + traitCount) % 2 === 1;
              const hasAlarm = (soul + traitCount) % 2 === 1;

              const resolved = resolveMseAssets({
                cardType,
                color,
                side,
                level,
                cost,
                soul,
                traitCount,
                trigger,
                secondaryTrigger,
                hasCounter,
                hasAlarm,
                foilMode,
              });

              const ctx = `${cardType}/${color}/${side}/${foilMode}/lv${level}/c${cost}/s${soul}/t${traitCount}`;
              assertAssetExists(resolved.frameUrl, `${ctx}:frame`);
              assertAssetExists(resolved.levelUrl, `${ctx}:level`);
              assertAssetExists(resolved.costUrl, `${ctx}:cost`);
              assertAssetExists(resolved.triggerUrl, `${ctx}:trigger`);
              assertAssetExists(
                resolved.secondaryTriggerUrl,
                `${ctx}:secondaryTrigger`,
              );
              assertAssetExists(resolved.soulOverlayUrl, `${ctx}:soul`);
              assertAssetExists(resolved.counterUrl, `${ctx}:counter`);
              assertAssetExists(resolved.alarmUrl, `${ctx}:alarm`);
              resolved.backupSlots.forEach((p, idx) => {
                assertAssetExists(p, `${ctx}:backupSlot${idx}`);
              });
              assertAssetExists(resolved.colorBarUrl, `${ctx}:colorBar`);
              assertAssetExists(resolved.copyrightBarUrl, `${ctx}:copyrightBar`);

              combinations += 1;
            }
          }
        }
      }
    }
  }
}

// Also verify every trigger and every cost individually
for (const trigger of TRIGGERS) {
  const res = resolveMseAssets({
    cardType: 'CH',
    color: 'yellow',
    side: 'weiss',
    level: 1,
    cost: 0,
    soul: 1,
    traitCount: 2,
    trigger,
    foilMode: 'none',
  });
  assertAssetExists(res.triggerUrl, `trigger:${trigger}`);
}

for (const cost of COSTS) {
  const res = resolveMseAssets({
    cardType: 'EV',
    color: 'blue',
    side: 'schwarz',
    level: 2,
    cost,
    soul: 0,
    traitCount: 0,
    trigger: 'none',
    foilMode: 'none',
  });
  assertAssetExists(res.costUrl, `cost:${cost}`);
}

function assertPublicAssetExists(webPath: string, context: string): void {
  if (checkedPaths.has(webPath)) return;
  const diskPath = path.join(PUBLIC_DIR, webPath.replace(/^\//, ''));
  assert.ok(
    fs.existsSync(diskPath),
    `Missing asset file on disk: ${diskPath} (from ${webPath}, ${context})`,
  );
  checkedPaths.add(webPath);
}

for (const badge of [
  'cont.png',
  'auto.png',
  'act.png',
  'cx_combo.png',
  'replay.png',
  'game1.png',
  'turn1.png',
  'turn2.png',
  'turn3.png',
  'counter_fist.png',
  'alarm_clock.png',
  'state_stand.png',
  'state_rest.png',
  'state_reverse.png',
  'link_chain.png',
  'soul_hex.png',
  'ws-card-back.png',
]) {
  assertPublicAssetExists(`/assets/official-icons/${badge}`, `officialIcon:${badge}`);
}

for (const lang of ['ja', 'en']) {
  for (const badge of [
    'cont.png',
    'auto.png',
    'act.png',
    'cx_combo.png',
    'replay.png',
    'game1.png',
    'turn1.png',
    'turn2.png',
    'turn3.png',
  ]) {
    assertPublicAssetExists(
      `/assets/official-icons/${lang}/${badge}`,
      `officialIcon:${lang}/${badge}`,
    );
  }
}

for (const fontFile of [
  'TensenMORoundedSCGb6-R.otf',
  'TensenMORoundedSCGb6-M.otf',
  'NotoSerifCJKsc-Bold.otf',
  'NotoSansSC-Circled.ttf',
  'AP-OTF-FolkProN-Medium.otf',
  'A-OTF-ShinMGoPr6N-Light.otf',
  'A-OTF-ShinMGoPr6N-Regular.otf',
  'A-OTF-ShinMGoPr6N-Medium.otf',
]) {
  assertPublicAssetExists(`/assets/fonts/${fontFile}`, `cjkFont:${fontFile}`);
}

for (const mseFontFile of [
  'warnockpro-semibold.otf',
  'opensans-semibold.ttf',
  'opensans-bold.ttf',
  'opensans-extrabold.ttf',
  'agfa-rotis-semi-serif.ttf',
  'vagabond-regular.ttf',
  'vagabond-bold.ttf',
  'vagabondcondenseditalic.ttf',
  'souvenir-lt.ttf',
]) {
  assertPublicAssetExists(`/assets/mse/fonts/${mseFontFile}`, `mseFont:${mseFontFile}`);
}

assertPublicAssetExists('/assets/wasm/harfbuzz-subset.wasm', 'wasm:harfbuzz-subset');

for (const triggerFile of [
  'soul.png',
  'door.png',
  'gate.png',
  'book.png',
  'goldbag.png',
  'bounce.png',
  'shot.png',
  'goldbar.png',
  'standby.png',
  'choice.png',
  'chance.png',
  'discover.png',
  'focus.png',
  'recover.png',
]) {
  assertPublicAssetExists(
    `/assets/official-icons/triggers/${triggerFile}`,
    `officialTrigger:${triggerFile}`,
  );
}

console.log(
  `Verified ${combinations} card combinations and ${checkedPaths.size} unique asset paths on disk (0 missing).`,
);
