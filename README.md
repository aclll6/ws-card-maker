# WS Card Maker

面向 **黑白双翼（Weiß Schwarz）简体中文版** 的桌面端自制卡图制作与卡组构筑工具。

![React](https://img.shields.io/badge/React-19-61dafb?logo=react&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-5.7-3178c6?logo=typescript&logoColor=white)
![Electron](https://img.shields.io/badge/Electron-45-47848f?logo=electron&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-6-646cff?logo=vite&logoColor=white)

---

## 功能特性

### WS Card Maker

- 支持角色、事件、高潮三种卡牌类型，覆盖白翼 / 黑翼、四色属性与平卡 / SSP 卡面样式。
- 自动解析简体中文能力时机、触发图标、费用带圈数字、横置 / 竖置 / 倒置状态、关键字加粗与红字技能名。
- 效果栏支持字号自适应排版、文本加粗，以及高潮卡主触发对应的默认通用效果填充。
- 支持按系列文件夹管理卡片与系列预设，统一配置编号前缀、阵营、版权文字、Logo 位置缩放与常用特征池。
- 支持立绘拖拽平移、滚轮缩放、水平镜像、自由裁切、剪贴板粘贴与 SSP 签名叠加。
- 内嵌字体离线导出高清 PNG，单张控制在 5 MB 以内，支持默认导出目录一键保存。

### WS Deck Builder

- 顶栏一键切换制卡与卡组构筑模式，提供左栏详图预览、中栏卡组编辑与右栏卡池筛选三栏布局。
- 实时统计总张数、高潮卡数量、Lv.0–3 等级曲线、四色占比与触发图标分布，并按 WS 规则校验 50 张上限、8 张高潮与 4 张同名限制。
- 支持多卡组管理、展开 / 堆叠视图切换、一键排序、拖拽增删与右键快捷操作。
- 支持导出堆叠版卡表总览大图 PNG、按卡种 ZIP 与完整展开卡图 ZIP。

---

## 效果文本语法

| 类别 | 语法示例 |
| :--- | :--- |
| 能力时机 | `[永]` `[自]` `[起]` / `【永】` `【自】` `【起】` |
| 联动与限次 | `【高潮联动】` `[联动]` `[回放]` `[游戏1]` `[回合1]`~`[回合3]` |
| 费用 | `(0)`~`(20)`、`（1）`、`⓪`~`⑳` |
| 状态 | `[竖置]` `[横置]` `[倒置]` `[休息]` |
| 触发标记 | `[魂]` `[回归]` `[门]` `[抽取]` `[储备]` `[返回]` `[射击]` `[宝物]` `[待机]` `[选择]` `[机会]` `[探索]` `[焦点]` `[恢复]` |
| 关键字 | `[经验]` `[集中]` `[共鸣]` `[记忆]` `[继承]` `[应援]` `[再演]` `[羁绊]` `[大活跃]` `[加速]` `[切换]` `[闹铃]` `[助太刀3000 等级2]` `[链接:名称]` `[链接]` |
| 样式引用 | `**加粗**`、`[红:文字]`、`《特征》`、`「卡名」` |

---

## 快捷键

| 操作 | 功能 |
| :--- | :--- |
| `Ctrl+Z` / `Ctrl+Shift+Z` / `Ctrl+Y` | 撤销 / 重做 |
| `Ctrl+E` | 导出当前卡片 |
| `Ctrl+N` | 新建卡片 |
| `Ctrl+V` | 粘贴剪贴板图片作为立绘 |
| `Ctrl+B` | 加粗选中效果文本 |
| `Ctrl+1` / `Ctrl+2` | 切换左右侧边栏 |
| `Ctrl+0` / `Ctrl++` / `Ctrl+-` | 画布适配 / 放大 / 缩小 |

---

## 快速开始

环境要求：Node.js 20+

```bash
npm install
```

### 本地开发

```bash
# 网页开发模式
npm run dev:all

# Electron 桌面开发模式
npm run desktop:dev
```

### 构建与打包

```bash
# 前端构建
npm run build

# 编译 Electron 主进程
npm run desktop:build

# 打包 Windows 便携版
npm run desktop:pack
```

### 测试与校验

```bash
npm run test:parser
npm run test:deck
npm run test:series
npm run verify:assets
npm run typecheck
```

---

## 项目结构

```text
ws-card-maker/
├── electron/        # Electron 主进程与 preload
├── server/          # 本地 Express 持久化与资源服务
├── src/
│   ├── components/  # 画布、制卡器与卡组构筑组件
│   ├── parser/      # 效果文本解析器
│   ├── utils/       # 卡组规则、素材路由、缩略图缓存与导出模块
│   └── types/       # TypeScript 类型定义
├── public/assets/   # 卡框、图标、字体与 HarfBuzz WASM
├── scripts/         # 构建打包与校验脚本
└── docs/            # 设计文档
```

---

## 致谢与免责声明

- 基础卡框规格参考自 [ronelm2000/weiss-mse-plugin](https://github.com/ronelm2000/weiss-mse-plugin)。
- 本项目为非官方同人创作工具。*Weiß Schwarz* 相关商标与设定归原版权方所有。
