# Style Kit: `dark-navy-intel`（深灰藏蓝情报侦探风）

- **定位**：技术拆解、多 Agent 协同、协议/架构对比、安全事件分析与数据复盘。
- **已验证基底**：提取自 [../../packages/desktop/assets/shared.css](../../packages/desktop/assets/shared.css) 与 [../../packages/desktop/assets/timeline.js](../../packages/desktop/assets/timeline.js)。

## 色板与排版 Token

| Token                                    | 色值                              | 用途                                              |
| ---------------------------------------- | --------------------------------- | ------------------------------------------------- |
| `--bg`                                   | `#0b0f14`                         | 深灰藏蓝主画布（带极淡青/绿径向微光与 48px 网格） |
| `--surface`                              | `#121821`                         | 主卡片 / 窗口底色                                 |
| `--surface-2`                            | `#17202c`                         | 窗口顶栏 / 二级面板                               |
| `--surface-3`                            | `#1e2938`                         | 高亮块 / 激活节点                                 |
| `--cyan`                                 | `#22d3ee`                         | 主强调色 / A 线数据 / 焦点高亮                    |
| `--green`                                | `#34d399`                         | 正向 / 安全 / 新方案 / 通过态                     |
| `--amber`                                | `#fbbf24`                         | 警告 / 过渡 / 待核实提醒                          |
| `--rose`                                 | `#fb7185`                         | 负向 / 风险 / 旧痛点 / 淘汰项                     |
| `--text` / `--text-dim` / `--text-muted` | `#f1f5f9` / `#cbd5e1` / `#94a3b8` | 主文 / 次文 / 辅助标签                            |

## 安全区与字号硬底线（1920×1080）

- 内容安全区：`left: 96px`, `right: 96px`, `top: 102px`, `bottom: 150px`（`x: 96..1824`, `y: 102..930`）
- **字幕保留带**：底部 `y: 930..1080`（150px）禁止放任何卡片、图例或坐标轴
- 字号底线：概念大标题 `48px–68px` Bold · 卡片标题 `30px–38px` Bold · 说明/图例/状态 `>= 24px` · 极小来源角标 `>= 14px`

## 7 大内置可复用组件（`components.css` + `components.js`）

1. **`stamp`（印章）**：`rubberStamp` 落章动效（支持 `cyan` / `green` / `amber` / `rose`）。
2. **`diffSubtract`（对比减法）**：旧方案 vs 新方案左右对比，自动用删除线减掉冗余步骤并弹出净收益。
3. **`loopDiagram`（闭环流程图）**：3–5 节点闭环圆环/矩阵连线，SVG 确定性描边与当前活跃节点高亮。
4. **`dualLineChart`（双点折线图）**：两组归一化数据随 `tMs` 同步描边，端点标签防碰撞清晰展示。
5. **`quadrantFunnel`（四象限漏斗）**：四象限/四层漏斗逐层收敛筛选，高亮最终入选象限。
6. **`threeCardList`（三卡清单）**：三列或三行行动/要点清单，按时间错峰落位（禁止超过 3 项堆字）。
7. **`subtitlePill`（字幕 pill）**：高对比圆角胶囊字幕条，自动绑定 `cues` 数组并保证零遮挡。

## 运镜与确定性红线

- **相邻镜头运镜必须变化**：例如 `s01` 微推 `1.00→1.03`、`s02` 平移 `tx: -28→0`、`s03` 微拉 `1.04→1.00`、`s04` 定镜 `1.00`。
- **禁止随机值**：严禁 `Math.random()` / `Date.now()` / `performance.now()`；需要确定性抖动时用 `Timeline.hash(seed)`。
- **AI Prompt 配方**：

```text
Dark-navy intelligence dossier motion design, 1920x1080, 30fps, deterministic JS timeline.
Palette: #0b0f14 canvas with faint 48px grid and subtle cyan/emerald ambient glow, #121821 flat panels with 1px rgba(148,163,184,0.22) borders, accents #22d3ee cyan / #34d399 green / #fbbf24 amber / #fb7185 rose.
Strict safe zones: content inside x=96..1824, y=102..930; bottom 150px reserved exclusively for high-contrast subtitle pill.
Typography: bold >=44px titles, >=24px body/labels, tabular numerals, zero PPT text walls.
Add corner tag "示意图" on any reconstructed UI or mock panel.
```
