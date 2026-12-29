# Style Kit: `editorial-dual-tone`（浅/深双色克制科普风）

- **定位**：辟谣、技术原理解析、A/B 对比评测、2 分钟以内短平快科普。
- **已验证来源**：
  - 样式基底：[../../packages/depix-vs-gpt63/scenes/shared.css](../../packages/depix-vs-gpt63/scenes/shared.css)
  - 完整视觉规范：[../../packages/depix-vs-gpt63/DESIGN_SPEC.md](../../packages/depix-vs-gpt63/DESIGN_SPEC.md)
- **双色板（幕间交替，禁止单镜乱取色）**：
  - 浅底幕：底 `#F4F4F0`、卡 `#FFFFFF`（`1.5px solid #DCDCD4`）、主墨 `#16181D`、强调 `#0A58CA`、正 `#15803D`、误 `#C81E1E`
  - 深底幕：底 `#14161A`、卡 `#1E2128`（`1.5px solid rgba(255,255,255,0.13)`）、主墨 `#F4F4F0`、强调 `#3B82F6`、正 `#22C55E`、误 `#EF4444`
- **手机端字号硬底线**：大字概念卡 `56px–72px`、主图标题 `44px–56px`、标签 `28px–36px`、最小辅助字号 `>=24px`；底部 `y: 930..1080` 严格保留给字幕。
- **Prompt 配方**：
  > Restrained editorial dual-tone explainer motion graphics, alternating warm off-white (`#F4F4F0`) and matte charcoal (`#14161A`) scenes, flat crisp cards with thin borders and zero neon gradients, tabular numerals, bold >=44px concept titles and >=24px labels, bottom 150px clear subtitle zone.
