# Electron Desktop GUI + Apple Pro Studio Redesign Spec

- **Date**: 2026-12-06
- **Project**: `ws-card-maker` (Weiß Schwarz Simplified Chinese Card Maker)
- **Goal**: Replace the browser-tab web workflow with a standalone **Electron** Windows desktop GUI application featuring an **Apple Pro** (Keynote / Pixelmator Pro / Final Cut Pro) three-column creative studio UI, Light-mode default with Dark-mode toggle, native save dialogs & shortcuts, one-click local desktop launch, and `electron-builder` portable directory packaging.

## 1. Hard Invariants (Untouched)
- Card rendering fidelity: `WSCardCanvas.tsx`, `OfficialTraitCapsule.tsx`, `OfficialSoulBadge.tsx`, `OfficialArtText.tsx`, `CnSymbols.tsx`, `effectParser.ts`, `mseAssets.ts`, and `src/utils/exporter.ts` card composition logic remain untouched.
- Protected data & assets: `public/assets/` runtime assets and `projects/studio-state.json` (plus `projects/uploads/`) are never deleted or overwritten destructively.

## 2. Electron Desktop Architecture
- **Embedded Local Server (`server/app.ts` + `server/index.ts`)**:
  - Extract `createStudioServer({ projectsDir, distDir, serveDist, host, port })` returning `{ app, start(), stop() }`.
  - Standalone `server/index.ts` continues working via `npm run server` / `npm start` for Web debugging.
  - Electron main process (`electron/main.ts`) starts the embedded server on `127.0.0.1:0` (ephemeral loopback port) in production/packaged mode (`serveDist: true`) and connects to Vite (`http://127.0.0.1:5173`) + embedded API on `3001` in desktop dev mode (`npm run desktop:dev`).
  - Data directory resolution (`WS_PROJECTS_DIR` override):
    - Dev / local workspace: `<repo>/projects` (preserving existing cards & uploads).
    - Packaged portable `.exe` (`app.isPackaged`): `<dir-of-exe>/projects` when writable (true portable USB/folder copy), falling back to `app.getPath('userData')/projects`.
- **Window Chrome & Native IPC (`electron/preload.ts`, `src/types/desktop.d.ts`)**:
  - Frameless integrated titlebar (`titleBarStyle: 'hidden'`, native Windows `titleBarOverlay` or custom crisp 44px Apple Pro unified toolbar with drag region `-webkit-app-region: drag` and crisp window controls `minimize / maximize / close` on non-drag regions).
  - Preload exposes `window.wsDesktop`:
    - `isElectron: true`, `platform`
    - `windowControl(action: 'minimize' | 'toggleMaximize' | 'close')`, `isMaximized()`, `onMaximizedChange(cb)`
    - `saveBinaryFile({ defaultName, filters, dataBase64 })` -> opens native OS Save Dialog, writes bytes atomically, returns `{ canceled, filePath }`
    - `showItemInFolder(filePath)` -> opens Windows Explorer highlighting saved PNG/ZIP/JSON
    - `openProjectsFolder()` -> opens local `projects/` directory
- **Build & Packaging (`package.json`, `electron-builder.yml`, `start-ws-maker.bat`)**:
  - `npm run desktop`: builds renderer (`vite build`) + Electron main/preload (`esbuild` / `tsc`), launches standalone Electron GUI window (no browser!).
  - `npm run desktop:dev`: runs Vite HMR + Electron GUI window concurrently for fast UI iteration.
  - `npm run desktop:pack`: builds production bundle + Electron + runs `electron-builder --win --dir` producing portable `release/win-unpacked/WS Card Maker.exe`.
  - `start-ws-maker.bat`: launches the standalone Electron desktop GUI directly (no `start http://localhost:5173` browser launch!).

## 3. Apple Pro Three-Column Studio UI
- **Visual System (`src/styles/studio-pro.css`)**:
  - Light mode default (`color-scheme: light`, `#ECECEF` neutral canvas stage, `#FAFAFC` / `rgba(250,250,252,0.88)` translucent sidebars, `#FFFFFF` tactile controls, `1px` hairlines `rgba(0,0,0,0.08)`, restrained `#0071E3` Apple System Blue accent).
  - Refined Dark mode (`color-scheme: dark`, `#141416` stage, `#1C1C1F` sidebars, `#26262A` controls, `rgba(255,255,255,0.09)` hairlines, `#0A84FF` accent).
  - Native CSS `scrollbar-color` / `scrollbar-width: thin` (plus WebKit fallback), `tabular-nums` on all numeric displays, `prefers-reduced-motion` honored, explicit CSS transition properties (no `transition: all`).
  - Zero distracting rainbow blobs (`AmbientBackdrop` removed) and zero nested card-in-card cages (sections separated cleanly via `1px` dividers and generous spacing).
- **Layout Geometry**:
  1. **Unified 44px Top Title & Toolbar (`StudioToolbar.tsx`)**:
     - Left: App icon + Title + active card summary + sidebar toggle buttons (`Ctrl+1` / `Ctrl+2`).
     - Center: Undo / Redo (`Ctrl+Z` / `Ctrl+Shift+Z`), Canvas Zoom (`Fit / 75% / 100%` + `-` / `+`), Artwork quick tools (Crop / Flip X / Reset).
     - Right: Theme switch (Light / Dark), Export scale selector (`1× / 2× / 3×`) + primary CTA `导出 PNG` (`Ctrl+E`) with overflow popover menu (Batch ZIP / Export JSON / Import JSON / Open Projects Folder), plus native Windows minimize/maximize/close buttons when running in Electron.
  2. **Left Navigator (`StudioSidebar.tsx`, 244px, collapsible)**:
     - Top segmented switch: `卡片` (Deck & Card List) | `预设` (IP Set Presets).
     - `卡片` view: Compact 50-card / 8-CX progress strip, search filter, `+ 新建卡片`, crisp scannable card rows (color bar, `CH/EV/CX`, name, serial/rarity, `1~4` stepper, duplicate/delete), plus bottom batch ZIP / JSON quick actions.
     - `预设` view: Set preset selector, create new preset form, preset IP Logo upload/clear, and "应用到当前卡".
  3. **Center Stage (`App.tsx`)**:
     - Clean, generous borderless canvas with subtle studio framing, user-selectable zoom (`fit` default, or `50%..125%`), drag-and-drop artwork import, pointer drag & wheel zoom on artwork, subtle rAF 3D tilt on SP cards, floating non-blocking toast with "打开文件夹" action after native save.
     - Slim 26px bottom status bar: live save sync indicator, active card logical size, artwork hints, and current zoom percentage.
  4. **Right Structured Inspector (`StudioInspector.tsx`, 356px, collapsible)**:
     - Apple Pro 3-segment tab bar: `参数` | `文案` | `视觉`.
     - **`参数` tab**: Card type (CH/EV/CX), Color spheres + Weiss/Schwarz side, Regular / Official SP mode, Level (0~3) / Cost (0~20) / Power / Soul (0~3) / Counter & Alarm toggles, Trigger selector (CH/EV quick 2 + expandable others; CX primary/secondary slot picker).
     - **`文案` tab**: Card name, Card number + Rarity + collapsible `PositionScalePad` for serial alignment, Character traits (1~3 chips + input), Effect text editor + compact official symbol shortcode grid, Flavor text toggle + white/black style, Bottom copyright & illustrator.
     - **`视觉` tab**: Background artwork import/crop/flip/reset + numeric X/Y/Scale/Rotation sliders, Bottom-right Series Logo upload/clear + `PositionScalePad` (+ CX left/right default), Official SP Signature toggle + PNG upload + text + finish (烫金/烫银/虹彩/原色) + X/Y/Scale/Rotation/Opacity sliders.

## 4. Verification Plan
- `npm run typecheck` (`tsc -b` covering renderer, `server/`, and `electron/`)
- `npm run verify:assets` & `npm run test:parser`
- `npm run build` & `npm run desktop:build` (Electron main/preload bundling)
- Live Electron headless/desktop launch check + automated desktop viewport screenshot verification of BOTH Light Mode and Dark Mode (`1440×900`), inspected visually for zero clipping, zero overflow, crisp Apple Pro hierarchy, and intact pixel-perfect card canvas.
- Verify `npm run desktop:pack` generates portable `release/win-unpacked/` executable cleanly.
