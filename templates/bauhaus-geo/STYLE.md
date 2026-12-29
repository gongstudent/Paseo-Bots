# Style Kit: `bauhaus-geo`（几何包豪斯风）

灵感来自 `Vincentwei1021/mg-styles-15` 的 **Geometric Bauhaus**。与暗色情报指挥台截然相反——高对比、零模糊、零圆角、硬朗海报感，非常适合 **产品原理拆解、思维模型、概念对比、强观点科普**。

## 色板 Token（严格三原色 + 暖米纸 + 炭黑）

| Token       | 色值      | 用途                                               |
| ----------- | --------- | -------------------------------------------------- |
| `--paper`   | `#F2ECE1` | 暖米色海报底纸                                     |
| `--surface` | `#FFFCF5` | 高对比前景块                                       |
| `--ink`     | `#141414` | 主文字、粗边框（`4px`）、硬偏移阴影（`8px 8px 0`） |
| `--red`     | `#D63626` | 警示、旧方案、强强调几何块                         |
| `--blue`    | `#1B4D9B` | 理性、流程主轴、主对比色                           |
| `--yellow`  | `#F2B705` | 焦点高亮、编号色块、入选象限                       |

## 设计铁律

- **零柔和投影 / 零渐变霓虹 / 零 SaaS 圆角卡片**：所有容器使用直角（圆形元素除外）、`3px–4px solid #141414` 边框与纯色硬偏移阴影。
- **动态几何陪伴层**：背景允许放置低密度、确定性旋转/平移的大圆、半圆、方条（仅作边缘平衡，绝不抢正文焦点或侵入底部 `150px` 字幕带）。
- **安全区**：内容锁定 `x: 96..1824`、`y: 102..930`；底部 `y: 930..1080` 为字幕保留带。
- **AI Prompt 配方**：

```text
Geometric Bauhaus poster motion graphics, 1920x1080, 30fps, deterministic JS timeline.
Warm archival cream paper (#F2ECE1), carbon black (#141414) 4px borders and hard offset shadows (8px 8px 0 #141414), strict primary palette: Bauhaus Red (#D63626), Cobalt Blue (#1B4D9B), Ochre Yellow (#F2B705).
Zero blur, zero gradients, zero SaaS rounded cards. Pure circles, bars, half-circles, Swiss grid typography, kinetic rotating geometric accents in margins only.
Content strictly inside x=96..1824, y=102..930; bottom 150px clear subtitle strip.
```
