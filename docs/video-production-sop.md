# 视频分段生产与验收 SOP

适用于当前工作区管线：**Breezeblue TTS / 字级时间戳 → 分段 HTML 确定性时钟渲染 → FFmpeg 合成**。严禁跳过中间验收，一次性直出几分钟长动效。

## 7 步标准闭环

```text
1. 四类画面路由 + BGM 提示词
   ▼
2. Breezeblue 配音 + 字级时间戳 + scenes_manifest.json
   ▼
3. 分段 HTML（每镜独立文件，复用 templates/<style-id>/）
   ▼
4. 静态校验（无随机值 / 安全边距 / 字幕零遮挡 / 相邻运镜变化）
   ▼
5. 抽关键帧 + review-bench.html 批量批注导出 review-notes.json
   ▼
6. 按 sceneId 批量修 HTML，仅重渲命中分镜
   ▼
7. FFmpeg 合成（人声 + 低电平 BGM + 可选 SFX）→ 成片自检交付
```

### 1. 分镜交接（四类画面路由）

按 [handoff-checklist.md](../templates/handoff-checklist.md) 拆解脚本：

- 每段标明主路由：`真人口播` / `实拍佐证` / `AI 氛围素材` / `代码动效`。
- 涉及操作演示或界面解释时，优先用代码重建干净可控 UI，并强制挂 `示意图` 角标。
- 同步产出一段适配本片情绪曲线的 **BGM 生成提示词**（低电平铺底、无歌词、避开 `300Hz–3.5kHz` 人声频段）。

### 2. 配音与时间轴锚定

- 生成纯净口播稿（零 Markdown、零舞台提示、零 URL），用 Breezeblue 输出 `narration.mp3` 与字级时间戳 `narration.timestamps.json`。
- 把整片切分为独立分镜 `s01..sNN`（每镜建议 `5s–28s`），写入 `scenes_manifest.json`（含 `sceneId`、`stamp`、`title`、`startMs`、`endMs`、`durationMs`、`cues`）。

### 3. 分段 HTML 编写

- 每镜一个独立文件：`scenes/<slug>/s01.html` … `sNN.html`。
- 复用 [templates/dark-navy-intel/](../templates/dark-navy-intel/)（或 `warm-paper-dossier` / `editorial-dual-tone`），禁止复制粘贴成几千行内联样式。
- 所有动画属性必须是 `tMs` 的纯函数，统一通过 `Timeline.registerScene(durationMs, onSeek)` 注册 `__PASEO_TIMELINE__.seek(tMs)`。

### 4. 静态校验（渲染前必过）

在渲染视频前逐项检查：

- **确定性**：在 `scenes/<slug>/` 下检索 `Math.random`、`Date.now`、`performance.now`，结果必须为空。
- **字号与堆字**：概念主标题 `44px–72px`，说明/图例 `>=24px`，单镜单一焦点。
- **安全区与字幕**：内容落在 `x: 96..1824`、`y: 64..920`；底部 `y: 930..1080` 严禁出现卡片、图例或图形。
- **运镜变化**：连续两镜不得使用完全相同的推拉方向与幅度（推 / 拉 / 平移 / 定镜交替）。
- **诚实标注**：所有重建 UI、榜单、模拟通知右下角已加 `示意图`；多源差异数据已加 `*` 区间说明。
- **离线可用**：无远程 CDN `<script>`/`<link>`/`https://` 图片依赖。

```bash
# 快速扫描确定性红线（结果应为空）
git grep -n -E "Math\.random|Date\.now|performance\.now" scenes/<slug>/ || echo "OK: deterministic"
```

### 5. 抽关键帧 + 离线审片台批注

- 每镜至少抽取 `3` 帧（入场前 `15%`、主信息落位 `55%`、收束 `90%`）存到 `previews/<slug>/sXX_*.png`。
- 双击打开 [tools/review-bench.html](../tools/review-bench.html)：
  1. 载入 `scenes_manifest.json`；
  2. 载入 `previews/*.png` 或试合成 MP4；
  3. 点击打点或拖拽框选问题区域，选好严重级别（`P0`/`P1`/`P2`）与类型，填写具体意见；
  4. 点击 **「导出 review-notes.json」**（或 **「复制修镜清单」** 直接发给 Agent）。

### 6. 批量修改与局部重渲

- 严格按 `review-notes.json` 中命中的 `sceneId` 列表修改对应 `sXX.html`。
- **只重渲命中分镜**，保留未改动分镜的已验证 MP4。
- 把新抽帧或重拼 MP4 再丢回 `review-bench.html` 导入原 `review-notes.json` 逐条复核关闭。

### 7. FFmpeg 合成与成片自检

- 音频混音参考：人声响度归一到约 `-14 LUFS`；BGM 低电平铺底（约 `-24` 至 `-28 LUFS`），必要时做 sidechain ducking（人声开口时再压低 `4–6 dB`）。
- 交付前检查：
  - 总时长与 `narration.mp3` 对齐，首尾无截断或黑帧；
  - 音画与字幕同步，无重叠或错位；
  - 抽查成片中至少 1 帧暗场/高对比镜头与 1 帧结尾提问卡；
  - 输出 `output/<slug>/<final>.mp4`、`*.srt`、`DELIVERY_NOTES.md`（同步标明任何 `[待核实]` 项与 BGM/素材来源）。
