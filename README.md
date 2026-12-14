# WS Card Maker

**English** | [简体中文](./README.zh-CN.md)

A desktop custom card maker, deck builder, and solo playtest sandbox for **Weiß Schwarz**, supporting Simplified Chinese, Japanese, and English card faces as well as a trilingual UI.

![React](https://img.shields.io/badge/React-19-61dafb?logo=react&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-5.7-3178c6?logo=typescript&logoColor=white)
![Electron](https://img.shields.io/badge/Electron-45-47848f?logo=electron&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-6-646cff?logo=vite&logoColor=white)

---

## Features

### WS Card Maker

- Supports Character, Event, and Climax card types across Weiß / Schwarz sides, all four colors, Standard / SSP styles, and Simplified Chinese / Japanese / English card faces.
- Automatically parses trilingual ability timings, trigger icons, circled stock costs, Stand / Rest / Reverse states, bold keywords, English italicized reminder text, and red skill names.
- Auto-fits effect box typography, supports bold and red inline styling, and auto-fills official default Climax effect text per primary trigger in all three languages.
- Organizes cards by series folders and presets with shared default card language, set code prefix, side, copyright line, logo placement, trait pool, and one-click official series numbering.
- Supports artwork drag-to-pan, wheel zoom, horizontal flip, free crop, clipboard paste, and SSP signature overlays.
- Exports offline high-resolution PNGs with subsetted embedded fonts under 5 MB per card, with one-click saving to a default export folder.

### WS Deck Builder

- Instant toolbar switching between Card Maker and Deck Builder, with live Simplified Chinese / Japanese / English UI switching.
- Three-pane workspace with live card detail preview, deck editor, and filterable card pool, displaying card count, Climax count, Lv.0–3 curve, color ratio, trigger breakdown, and official 50-card / 8-Climax / 4-copy deck validation.
- Supports multiple decks, expanded / stacked views, one-click sorting, drag-and-drop editing, and right-click shortcuts.
- Exports stacked Deck Overview Sheet PNGs, per-card ZIP archives, and full expanded deck ZIP archives.
- Includes a built-in **Playtest** entry point to launch the current deck directly into the solo playtest sandbox.

### WS Solo Playtest Sandbox

- Follows official Weiß Schwarz playmat layout and card proportions: Climax Area, sideways stacked Stock, 3 Center Stage + 2 Back Stage slots, Memory, Deck, Waiting Room, Level, 7-slot draggable Clock, and Hand, with live total and Climax counters.
- Supports going 1st / 2nd switching, full turn-phase progression, and soft play-requirement checks with one-click force play for custom effects.
- Automates core Weiß Schwarz rules: global +1000 Power / +1 Soul Climax buff, attack trigger checks and turn Soul totals, damage simulation with Climax cancellation, interrupt Refresh with refresh penalty, and 7-card Clock Level Up selection.
- Provides top-deck peek, draw, mill 1, self-clock, Brainstorm 4 / 5, searchable zone modals, temporary Power / Soul / Marker adjustments, and clickable match-log rewind to any prior state.

---

## Effect Text Syntax

| Category | Examples |
| :--- | :--- |
| Timing | `[CONT]` `[AUTO]` `[ACT]` / `[永]` `[自]` `[起]` / `【永】` `【自】` `【起】` |
| Combo & Limit | `[CXCOMBO]` `【CXコンボ】` `【高潮联动】` `[Replay]` `[回放]` `[1/Game]` `[游戏1]` `[1/Turn]`~`[3/Turn]` |
| Stock Cost | `(0)`~`(20)`, `（1）`, `⓪`~`⑳` |
| State | `[Stand]` `[Rest]` `[Reverse]` / `【スタンド】` `【レスト】` `【リバース】` / `[竖置]` `[横置]` `[倒置]` |
| Trigger Icons | `[Soul]` `[Comeback]` `[Gate]` `[Draw]` `[Pool]` `[Return]` `[Shot]` `[Treasure]` `[Standby]` `[Choice]` `[Chance]` `[Discovery]` `[Focus]` `[Recovery]` |
| Keywords | `[Experience]` `[Brainstorm]` `[Resonance]` `[Memory]` `[Inheritance]` `[Assist]` `[Encore]` `[Bond]` `[Great Performance]` `[Accelerate]` `[Shift]` `[Alarm]` `[Backup 3000, Level 2]` `[Link:Name]` |
| Formatting | `**bold**`, `[Red:Text]` / `【赤：文字】` / `[红:文字]`, `<<Trait>>` / `《特征》`, `「Card Name」`, English `(...)` auto-italic |

---

## Shortcuts

| Shortcut | Action |
| :--- | :--- |
| `Ctrl+Z` / `Ctrl+Shift+Z` / `Ctrl+Y` | Undo / Redo |
| `Ctrl+E` | Export current card |
| `Ctrl+N` | Create new card |
| `Ctrl+V` | Paste clipboard image as artwork |
| `Ctrl+B` | Toggle bold on selected effect text |
| `Ctrl+1` / `Ctrl+2` | Toggle left / right sidebar |
| `Ctrl+0` / `Ctrl++` / `Ctrl+-` | Fit / Zoom in / Zoom out canvas |
| `Space` | Advance to next phase in Playtest |
| `Esc` | Clear selection or close modal in Playtest |

---

## Getting Started

Requirement: Node.js 20+

```bash
npm install
```

### Development

```bash
# Web development mode
npm run dev:all

# Electron desktop development mode
npm run desktop:dev
```

### Build & Package

```bash
# Build frontend
npm run build

# Build Electron main & preload bundles
npm run desktop:build

# Package Windows portable build
npm run desktop:pack

# Whitelisted incremental sync to existing unpacked build
node scripts/pack-electron.mjs --sync
```

### Testing & Verification

```bash
npm test
npm run typecheck
```

---

## Project Structure

```text
ws-card-maker/
├── electron/        # Electron main process & preload
├── server/          # Local Express persistence & asset server
├── src/
│   ├── components/  # Canvas, Card Maker, Deck Builder, and Playtest UI
│   ├── i18n/        # Simplified Chinese / Japanese / English UI dictionaries
│   ├── parser/      # Trilingual effect text parser
│   ├── utils/       # Deck rules, playtest engine, asset routing, thumbnail cache, exporter
│   └── types/       # TypeScript type definitions
├── public/assets/   # Card frames, icons, fonts, and HarfBuzz WASM
├── scripts/         # Build, packaging, and asset verification scripts
└── docs/            # Design specifications
```

---

## Acknowledgements & Disclaimer

- Base card frame layout references [ronelm2000/weiss-mse-plugin](https://github.com/ronelm2000/weiss-mse-plugin).
- This is an unofficial fan-made tool. *Weiß Schwarz* and all related trademarks belong to their respective copyright holders.
