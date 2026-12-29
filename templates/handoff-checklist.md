# 分镜交接清单模板（四类画面路由 + BGM 提示词）

本模板用于在 `Content Studio` 定稿口播后、交给 `Video Studio` 制作分段 HTML 之前，统一标注每一段的**画面类型**、**真实性标注**与**低电平 BGM 提示词**。

> 复制下方模板到项目的 `content/<slug>/video-handoff.md` 并填写。

---

## 一、基础参数

- **项目 Slug**：`<slug>`
- **标题 / 封面互补文案**：标题 `<...>` ｜ 封面大字（≤6字）`<...>`
- **画幅 / 帧率**：`1920×1080 (16:9)` 或 `1080×1920 (9:16)`，`30 fps`
- **目标时长 / 字数**：`<如 2分30秒 / 600字>`（中文按约 `240 字/分钟` 估算）
- **选用风格模板**：`dark-navy-intel` / `warm-paper-dossier` / `editorial-dual-tone`
- **配音方案**：Breezeblue 音色 `<名称或 ID，留空则使用默认音色>`

---

## 二、四类画面路由规范

把口播脚本按段落拆解，每一段必须归入下面 **4 类之一**（可标注主类 + 辅助叠加）：

| 路由标签          | 适用场景                                                 | 制作方式                                                       | 真实性 / 标注要求                                                                                                             |
| ----------------- | -------------------------------------------------------- | -------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| **`真人口播`**    | 开场钩子、情绪转折、观点拍板、结尾互动                   | 已有真人素材直接接入（仅按节奏切入/画中画）                    | 无需「示意图」标签                                                                                                            |
| **`实拍佐证`**    | 官方发布页、GitHub 源码/PR、论文原文、真实终端运行       | 真实录屏/高清截图（裁剪聚焦到关键区域）                        | 注明来源 URL / 日期；若隐去隐私信息，标 `局部脱敏`                                                                            |
| **`AI 氛围素材`** | 抽象隐喻、过渡空镜、情绪烘托（如“高墙”“暗涌”“清晨桌面”） | AI 生图/生视频（作为背景或低对比度过场，不承载精准文字与数字） | 禁止用来伪造数据、新闻现场、真实软件界面                                                                                      |
| **`代码动效`**    | 精准数据、流程闭环、对比减法、时间轴、操作演示/界面解释  | 分段 HTML + `templates/<style-id>/` 确定性时钟渲染             | 凡涉及**重建操作界面/榜单/通知/聊天窗**，一律优先用**代码重建干净可控 UI**，并在右下角强制标注 **`示意图`**，绝不冒充真实截图 |

### 界面演示与数据核验红线

- 操作演示或界面解释：**优先用代码重建干净可控 UI**（去除杂乱浏览器标签/私密路径/模糊缩放），并在角落写 `示意图`。
- 区间/多源差异数字：写明范围并加 `*` 底注（如 `*不同报告统计口径存在区间差`）。
- 找不到一手来源的论断：在表末 `待核实/备注` 列显式标注 `[待核实]`，禁止靠画面“演出来”当成既定事实。

---

## 三、逐段分镜交接表

| Scene ID | 估时 (ms)      | 口播摘要             | 画面路由（4选1） | 主画面与动效说明（禁用 PPT 堆字）     | 推荐组件（来自 `templates/`） | 运镜方向（防连镜雷同） | 真实性标注 / 待补素材 |
| -------- | -------------- | -------------------- | ---------------- | ------------------------------------- | ----------------------------- | ---------------------- | --------------------- |
| `s01`    | `0–6000`       | 开场痛点钩子         | `代码动效`       | 干净重建的 UI 触发警示状态 + 印章落下 | `stamp` + `subtitlePill`      | 微推 `1.00→1.03`       | `示意图`              |
| `s02`    | `6000–18000`   | 旧方式 vs 新方式对比 | `代码动效`       | 左右对比减法，划掉冗余步骤            | `diffSubtract`                | 右移 `-28→0px`         | —                     |
| `s03`    | `18000–32000`  | 核心闭环原理         | `代码动效`       | 四节点闭环流动并依次高亮              | `loopDiagram`                 | 微拉 `1.04→1.00`       | —                     |
| `s04`    | `32000–45000`  | 真实案例/数据证据    | `实拍佐证`       | 官方公告关键句高亮框选                | —                             | 定镜 `1.00`            | 来源 URL：`...`       |
| `s05`    | `45000–58000`  | 情绪过场隐喻         | `AI 氛围素材`    | 暗场低对比度背景 + 一句核心转折       | `subtitlePill`                | 慢推 `1.00→1.02`       | `AI 示意`             |
| `s06`    | `58000–75000`  | 指标走势对比         | `代码动效`       | 双点折线图动态描边                    | `dualLineChart`               | 左移 `24→0px`          | 数据来源：`...`       |
| `s07`    | `75000–92000`  | 筛选/分级机制        | `代码动效`       | 四象限漏斗逐层收敛                    | `quadrantFunnel`              | 微推 `1.00→1.025`      | —                     |
| `s08`    | `92000–110000` | 结尾三步行动清单     | `代码动效`       | 三卡清单依次落位 + 留白提问           | `threeCardList`               | 微拉 `1.03→1.00`       | —                     |

---

## 四、BGM 生成提示词模板（适配 Suno / Udio 等工具）

> 混音目标：**低电平铺底**（人声在 `-14 LUFS` 左右时，BGM 压在 `-24` 至 `-28 LUFS`，或经 FFmpeg sidechain ducking 再降 `4–6 dB`），**严禁人声/强旋律抢台词**。

### 复制即用模板（按本片情绪曲线改括号内词）

```text
Instrumental background underscore for a [技术拆解 / 深度调查 / 科普辟谣] explainer video, no vocals, no lyrics, no heavy lead melody.
Mood arc: [0:00-0:20 restrained curiosity and subtle tension] -> [0:20-1:40 steady analytical pulse with clean light percussion and muted plucks] -> [1:40-2:10 slight lift into crisp clarity and resolution] -> [outro soft fading ambient pad].
Instrumentation: [soft felt piano / muted analog synth pulse / subtle sub bass / crisp minimal shaker / brushed snare], leaving 300Hz-3.5kHz spacious and uncluttered for Chinese voiceover clarity.
Tempo: [92-104 BPM], consistent groove, clean loopable middle section, warm modern editorial documentary feel, low-key mix.
```

### 预设参考（按风格速选）

- **`dark-navy-intel`（情报侦探风）**：`minimal dark ambient tech pulse, muted sonar ping, restrained analog bass, 96 BPM, instrumental only, spacious midrange for voiceover`
- **`warm-paper-dossier`（暖白档案纸）**：`editorial documentary underscore, soft felt piano ostinato, light pizzicato strings, subtle paper-like brush percussion, 92 BPM, instrumental only`
- **`editorial-dual-tone`（克制科普）**：`clean modern explainer bed, gentle marimba plucks, warm synth pad, crisp minimal tick rhythm, 100 BPM, calm and inquisitive, no vocals`

### 负面提示（排除项）

```text
vocals, singing, choir, spoken word, aggressive dubstep drop, loud electric guitar solo, dramatic trailer braams, piercing hi-hats, muddy 1kHz midrange
```
