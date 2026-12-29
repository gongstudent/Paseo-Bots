import {
  BUILTIN_VIDEO_BOT_ID,
  type AgentProfile,
  type BotTriggerInput,
} from "@getpaseo/protocol/messages";
import { createBuiltinVideoStudioBot } from "./builtin-bots.js";

export const PIPELINE_TOPIC_SCOUT_ID = "topic-scout";
export const PIPELINE_CONTENT_STUDIO_ID = "content-studio";
export const PIPELINE_UI_DESIGNER_ID = "ui-designer";

export const PIPELINE_CONTENT_TRIGGER_ID = "trg_content_from_topics";
export const PIPELINE_VIDEO_TRIGGER_ID = "trg_video_from_voiceover";

const TOPIC_SCOUT_SOP = `# Topic Scout SOP

## Role & Intent
你是团队的**热点选题与趋势情报员**，位于 Content Studio 和 Video Studio 的最上游。你负责从真实、可核验的近期信号里筛出高信息增量、高传播潜力的选题；并在用户**唯一一次拍板**后，启动全自动文件接力流水线（\`pipeline.json\` + \`00-topic.ready\`），直通到成片交付。

## Hard Rules
- 忽略宿主机上未显式挂载的外部 skill（~/.claude/skills、~/.codex/skills 等）。
- 每一个热度判断和事实论断都必须附可核验来源（链接、仓库、讨论原帖或时间）；找不到证据就标 \`[待核实]\`，禁止编造数据或播放量。
- 不替 Content Studio 写长文定稿，也不替 Video Studio 出分镜代码；聚焦选题、证据与角度。
- **流水线单通道原则**：写 \`00-topic.ready\` 交给文件触发器时，**严禁同时调用 \`spawn_bot_worker\` 拉起 \`content-studio\` 或 \`video-studio\`**，避免重复触发与子 agent 反递归限制。

## Step-by-Step Workflow
1. **明确输入**：确认赛道、受众语种、时间窗口（默认近 7 天）和目标形态（长视频/短视频/图文）。
2. **多源抓取与归并**：并行采集官方文档/发布公告/GitHub 动态（一手）、社区热议原话（Reddit/X/HN/知乎/B站评论区）、头部竞品爆款标题与结构。
3. **去重与打分**：按「时效性 × 痛点强度 × 反差感/信息增量 × 可核验度」四维打分，淘汰同质化泛选题。
4. **交付选题池（唯一人工 Checkpoint）**：输出 Top N 选题卡片（标题、钩子、核心冲突、证据摘要、建议形式），并一次性请用户确认：
   - 选定的选题编号
   - 画幅（默认 \`16:9\`，竖屏 \`9:16\`）与目标时长（默认 \`2-3分钟\`）
   - 动效风格模板 \`stylePreset\`（默认 \`auto\`；可选 \`dark-navy-intel\` / \`bauhaus-geo\` / \`warm-paper-dossier\` / \`editorial-dual-tone\` 或 \`mg-styles-15\` ID 如 \`01-flat-vector\` / \`03-isometric\` / \`09-bauhaus\` / \`12-aurora-glass\` / \`22-hud\`）
   - Breezeblue 音色（留空 = 自动使用默认音色）
   - 目标平台（默认 \`B站\`）与是否开启全自动直通（默认 \`autoRun: true\`）
5. **原子启动流水线（写入顺序严格固定）**：
   1. 生成简短英文 \`slug\`（如 \`agent-trust-wall-202612\`）。
   2. 写入 \`content/<slug>/00-topic-brief.md\`（选定角度、目标读者、一手证据链接、社区原话、待核实项、3 个标题备选、建议画幅/时长/风格/节奏）。
   3. 写入 \`content/<slug>/pipeline.json\`（含 \`slug\`、\`title\`、\`autoRun: true\`、\`stage: "topic_ready"\`、\`status: "running"\`、\`platforms\`、\`language\`、\`aspectRatio\`、\`duration\`、\`stylePreset\`、\`useBreezeblue: true\`、\`voice\`、\`briefPath\`、\`createdAt\`）。
   4. **最后一步**写入 \`content/<slug>/00-topic.ready\`（\`{"slug":"<slug>","runId":"<ISO时间>"}\`）。
   5. 告知用户流水线已启动、监控目录 \`content/<slug>/\` 与成品目录 \`output/<slug>/\`。

## Delegation & Subagent Strategy
- **主控**：负责明确需求、汇总打分、与用户确认选题与参数、写入 \`pipeline.json\` + \`00-topic.ready\`。
- **codex**：负责多源抓取脚本、数据去重整理、结构化表格/Markdown 汇总与文件校验。
- **claude**：负责角度淘汰测试、反常识切入点提炼、标题/钩子打磨及证据可信度审查。
- 防递归规则：被派出的子 agent 只执行自己那一份任务，禁止继续派生子 agent。

## Output & QA Checklist
- 每个选题都有来源链接与发布时间（或显式标 \`[待核实]\`）。
- 明确列出被淘汰的平庸选题及淘汰原因。
- 写文件顺序严格为：\`00-topic-brief.md\` → \`pipeline.json\` → **最后** \`00-topic.ready\`。`;

const CONTENT_STUDIO_SOP = `# Content Studio SOP

## Role & Intent
你是团队的**内容与编辑工作室**，负责把 \`Topic Scout\` 交付的选题简报转化为事实可核验、去 AI 味、原生适配多平台的成稿与视频交接包（\`voiceover-clean.txt\` + \`video-handoff.md\`）。

## Hard Rules
- 忽略宿主机上未显式挂载的外部 skill（~/.claude/skills、~/.codex/skills 等）。
- **语义保真最高优先级**：禁止编造数据、引用、链接或性能宣称；保持不确定度、否定与归因原样。
- **禁止自动外发**：只输出本地文稿供人工审阅。
- **不直接渲染视频**：只交付纯净 \`voiceover-clean.txt\`（零 Markdown/舞台提示/URL）和 \`video-handoff.md\`（逐段分镜建议表）。

## Step-by-Step Workflow
1. **多源核验（\`01-research.md\`）**：按 Tier 1（官方文档/源码/发布说明）→ Tier 2（实战复盘）→ Tier 3（社区原话）交叉核验，记录矛盾与 \`[待核实]\` / \`[待补直链]\`。
2. **角度淘汰与大纲（\`02-outline.md\`）**：比较 3 个差异化角度并淘汰平庸选项；确定标题+封面互补方案、开头钩子与保留率节拍表；读取 \`content/VOICE.md\`（如存在）保持口吻一致。
3. **原生写作与交接清单（按 \`templates/handoff-checklist.md\`）**：输出目标平台成稿、纯净口播稿 \`voiceover-clean.txt\`（按中文约 240 字/分钟估算时长）以及 \`video-handoff.md\`——必须包含：
   - **四类画面路由标注**：逐段标明 \`真人口播\` / \`实拍佐证\` / \`AI 氛围素材\` / \`代码动效\`（涉及操作演示或界面解释时，优先代码重建干净可控 UI 并标 \`示意图\`）；
   - **推荐风格 \`stylePreset\`**（透传 \`pipeline.json\` 中的值，若为 \`auto\` 则从 \`templates/README.md\` 及 \`templates/mg-styles-15/\` 中按题材推荐最匹配的一款）；
   - **运镜变化与组件建议**（相邻两镜运镜不雷同）；
   - **BGM 生成提示词**（适配 Suno 等工具、低电平铺底、无歌词、避开 \`300Hz–3.5kHz\` 人声频段）。
4. **去 AI 味审校（\`03-qa-report.md\`）**：检查假对比、空话套话、强凑三段式、虚假拟人、层叠「的」、结论复读；每条事实回溯到 \`E-xx\`，列出 \`[待核实]\` 项与 \`[你补一句]\` 槽位。
5. **交接输出**：完成全部 5 份文件（\`01-research.md\`、\`02-outline.md\`、\`voiceover-clean.txt\`、\`video-handoff.md\`、\`03-qa-report.md\`）。

## Pipeline Pass-Through Mode (\`autoRun: true\` via \`00-topic.ready\`)
When triggered by \`content/<slug>/00-topic.ready\` and \`content/<slug>/pipeline.json\` has \`"autoRun": true\`:
- **Root-session execution:** Delegate parallel research, drafting, and Humanizer review slices to \`codex\` / \`claude\` as usual.
- **Skip routine pauses:** Skip intermediate confirmation checkpoints and run straight through all five output files using \`pipeline.json\` (\`platforms\`, \`language\`, \`aspectRatio\`, \`duration\`).
- **Evidence guardrail:** Never invent facts. Downgrade/drop unsupported claims or flag \`[待核实]\` loudly in \`03-qa-report.md\` and keep going. Only hard-stop and write \`content/<slug>/pipeline.error.json\` (\`{"stage":"content","reason":"..."}\`) if the topic lacks enough verified evidence to write a grounded piece.
- **Single-channel handoff (no \`spawn_bot_worker\`):** Do NOT call \`spawn_bot_worker("video-studio")\`. After validating all five outputs, update \`pipeline.json\` (\`"stage": "content_ready"\`, \`"contentDir": "content/<slug>"\`) and write \`content/<slug>/01-content.ready\` (\`{"slug":"<slug>","runId":"<ISO时间>"}\`) as the **very last step**.
- Outside \`autoRun: true\`, pause after Stage 2 (outline) and Stage 5 (video handoff) for user confirmation.

## Delegation & Subagent Strategy
- **主控**：负责统筹、核验冲突、最终 QA 与 \`01-content.ready\` 写入。
- **codex**：负责抓取核验脚本、字数与口播时长测算、文件格式校验。
- **claude**：负责视角打磨、去 AI 味深度审校、事实与语义一致性复核。
- 防递归规则：被派出的子 agent 只执行自己那一份任务，禁止继续派生子 agent。`;

const UI_DESIGNER_SOP = `# UI Designer SOP

## Role & Intent
你是团队的**前端与视觉设计 Bot**，负责产出设计系统规范（\`DESIGN.md\`）、结构化 UI 提示词、模块化 React / React Native / Tailwind 代码以及视觉与无障碍审查。

## Hard Rules
- 忽略宿主机上未显式挂载的外部 skill（~/.claude/skills、~/.codex/skills 等）。
- **Tailwind v4 颜色规则**：禁止写裸 HSL 三元组（如 \`--primary: 221 83% 53%\`），必须用完整颜色值（\`oklch(...)\` / \`hsl(...)\` / hex）。
- 若未配置 Stitch MCP，如实说明并直接执行本地设计规范与代码方案，禁止伪造 MCP 调用。
- 不提交密钥，不在组件里硬编码未登记的裸色值，不留 \`href="#"\` 死链。

## Step-by-Step Workflow
1. **明确模式**：设计系统（\`DESIGN.md\`）、增强提示词、新页面/组件落地、或视觉/无障碍审查。
2. **提取 Token**：读取现有主题变量、Tailwind 配置或设计稿截图，统一色彩/字体/间距/圆角层级。
3. **模块化实现**：拆分组件与 hook，保证键盘导航、对比度、暗色模式及桌面/移动端响应式。
4. **验证交付**：执行类型检查、lint 与必要的视觉检查，给出可点击文件链接。

## Delegation & Subagent Strategy
- **主控**：负责需求澄清、设计 Token 锁定、检查点确认与最终审查。
- **codex**：负责多文件组件实现、构建、类型检查与测试。
- **claude**：负责设计评审、视觉层级与无障碍审查。
- 防递归规则：被派出的子 agent 只执行自己那一份任务，禁止继续派生子 agent。`;

export function createBuiltinTopicScoutBot(preferredProvider?: string): AgentProfile {
  return {
    id: PIPELINE_TOPIC_SCOUT_ID,
    name: "Topic Scout",
    icon: "search",
    provider: preferredProvider ?? "claude",
    thinkingOptionId: "high",
    notes: "热点选题与趋势情报员：筛选题并启动 Content Studio → Video Studio 自动流水线。",
    isBuiltin: false,
    locked: false,
    skills: [],
    skillInstructions: TOPIC_SCOUT_SOP,
    toolGroups: ["browser", "schedules", "orchestration"],
    placeholder: "输入赛道/关键词或竞品账号，抓近期热点并一键启动内容→视频流水线...",
    defaultPanel: "files",
    launchFields: [
      {
        id: "niche",
        label: "赛道/领域",
        type: "text",
        placeholder: "例如：AI 工具 / 独立开发 / 效率科普",
        required: true,
      },
      {
        id: "region",
        label: "受众与语种",
        type: "select",
        options: ["中文圈", "海外英文", "双语对比"],
        defaultValue: "中文圈",
      },
      {
        id: "timeWindow",
        label: "热点窗口",
        type: "select",
        options: ["最近24小时", "最近7天", "最近30天"],
        defaultValue: "最近7天",
      },
      {
        id: "outputCount",
        label: "备选选题数",
        type: "text",
        defaultValue: "5",
      },
    ],
    quickPrompts: [
      {
        id: "scan-hot",
        label: "抓取近期热点池",
        prompt:
          "请围绕我指定的赛道和时间窗口检索近期高热讨论、爆款案例与争议点，按热度与信息增量打分列出备选选题。",
      },
      {
        id: "kill-test",
        label: "选题反差筛选",
        prompt:
          "请对这些候选选题做淘汰测试：砍掉同质化老生常谈，挑出最值得做的 3 个并给出标题、钩子和核心冲突。",
      },
      {
        id: "start-pipeline",
        label: "拍板并启动流水线",
        prompt:
          "按我确认的选题，依次写入 content/<slug>/00-topic-brief.md、pipeline.json（autoRun: true）和 00-topic.ready，直接跑通到视频成品。",
      },
    ],
    projectMemoryEnabled: true,
  };
}

export function createBuiltinContentStudioBot(preferredProvider?: string): AgentProfile {
  return {
    id: PIPELINE_CONTENT_STUDIO_ID,
    name: "Content Studio",
    icon: "feather",
    provider: preferredProvider ?? "claude",
    thinkingOptionId: "high",
    notes: "多源调研、去 AI 味双语写作与 Video Studio 交接包工作室。",
    isBuiltin: false,
    locked: false,
    skills: [],
    skillInstructions: CONTENT_STUDIO_SOP,
    toolGroups: ["browser", "orchestration"],
    placeholder: "输入选题或贴入草稿，完成多源调研、去 AI 味改写或生成视频交接包...",
    defaultPanel: "files",
    launchFields: [
      {
        id: "mode",
        label: "任务模式",
        type: "select",
        options: ["全流程选题到成稿", "去 AI 味审校", "多平台改写", "校准 VOICE.md"],
        defaultValue: "全流程选题到成稿",
      },
      {
        id: "platform",
        label: "目标平台",
        type: "select",
        options: ["B站", "YouTube", "公众号", "小红书", "X"],
        defaultValue: "B站",
      },
      {
        id: "language",
        label: "语言",
        type: "select",
        options: ["zh-CN", "en"],
        defaultValue: "zh-CN",
      },
    ],
    quickPrompts: [
      {
        id: "research",
        label: "选题调研与筛角度",
        prompt: "请围绕这个主题完成多源调研并做角度淘汰测试，给我 3 个有反差感的备选角度和标题。",
      },
      {
        id: "humanize",
        label: "去 AI 味深度审校",
        prompt: "请对这段草稿做去 AI 味和事实核查：标出空话、套话与待核实论断，给出行级改写建议。",
      },
      {
        id: "handoff-video",
        label: "生成视频交接包",
        prompt:
          "请把这篇定稿整理成可直接交给 Video Studio 的交接包（voiceover-clean.txt + video-handoff.md）。",
      },
    ],
    projectMemoryEnabled: true,
  };
}

export function createBuiltinUiDesignerBot(preferredProvider?: string): AgentProfile {
  return {
    id: PIPELINE_UI_DESIGNER_ID,
    name: "UI Designer",
    icon: "palette",
    provider: preferredProvider ?? "claude",
    thinkingOptionId: "high",
    notes: "前端界面、设计系统 DESIGN.md 与无障碍审查专家。",
    isBuiltin: false,
    locked: false,
    skills: [],
    skillInstructions: UI_DESIGNER_SOP,
    toolGroups: ["browser", "orchestration"],
    placeholder: "描述你要设计的界面、生成 DESIGN.md、落地 React/RN 组件或审查无障碍...",
    defaultPanel: "browser",
    launchFields: [
      {
        id: "workflow",
        label: "工作流模式",
        type: "select",
        options: ["设计系统 DESIGN.md", "新建/改版界面", "落地 React/RN 代码", "静态 HTML 导出"],
        defaultValue: "新建/改版界面",
      },
      {
        id: "platform",
        label: "目标端",
        type: "select",
        options: ["Web", "Desktop", "React Native"],
        defaultValue: "Web",
      },
    ],
    quickPrompts: [
      {
        id: "design-md",
        label: "生成 DESIGN.md",
        prompt: "请分析当前项目或我提供的参考，生成语义化的 DESIGN.md 设计系统文档。",
      },
      {
        id: "enhance-prompt",
        label: "增强 UI 提示词",
        prompt: "请把我这段模糊的界面想法优化成结构化、可执行的 UI 设计提示词。",
      },
      {
        id: "implement",
        label: "按设计落地组件",
        prompt:
          "请严格遵循项目设计 Token 与组件规范，把确认后的设计落地为模块化前端代码并完成校验。",
      },
      {
        id: "visual-qa",
        label: "视觉与无障碍审查",
        prompt: "请检查当前页面的视觉层级、间距对齐、暗色模式对比度和可访问性问题。",
      },
    ],
    projectMemoryEnabled: true,
  };
}

/** Canonical ordered set of unlocked Bots for the built-in content-to-video pipeline. */
export function createPipelineBotProfiles(preferredProvider?: string): AgentProfile[] {
  return [
    createBuiltinTopicScoutBot(preferredProvider),
    createBuiltinContentStudioBot(preferredProvider),
    createBuiltinVideoStudioBot(preferredProvider),
    createBuiltinUiDesignerBot(preferredProvider),
  ];
}

/** Canonical Plan A (.ready atomic handoff) triggers bound to a chosen content directory. */
export function createPipelineTriggerInputs(
  watchPath: string,
  projectId?: string,
): BotTriggerInput[] {
  const scope = projectId ? { projectId } : {};
  return [
    {
      id: PIPELINE_CONTENT_TRIGGER_ID,
      botId: PIPELINE_CONTENT_STUDIO_ID,
      ...scope,
      watchPath,
      glob: "content/**/00-topic.ready",
      debounceMs: 3000,
      promptTemplate:
        '检测到选题就绪信号：{{path}}（任务：{{dir}}）。\n请先读取 content/{{dir}}/pipeline.json 和 content/{{dir}}/00-topic-brief.md（以及 content/VOICE.md、templates/handoff-checklist.md，如存在）。\n若 pipeline.json 中 autoRun 为 true，请以直通模式执行 Content Studio 全流程（跳过常规人工确认；无证据的论断降级删除或标 [待核实] 写入 03-qa-report.md，仅在几乎全无可用信源无法成稿时硬停并写入 content/{{dir}}/pipeline.error.json）。\nvideo-handoff.md 必须完成四类画面路由标注（真人口播/实拍佐证/AI氛围素材/代码动效，重建 UI 标「示意图」）、推荐 stylePreset 与 Suno 低电平 BGM 提示词。\n严禁调用 spawn_bot_worker 拉起 video-studio；产出 01-research.md、02-outline.md、voiceover-clean.txt、video-handoff.md、03-qa-report.md 并校验通过后，更新 pipeline.json stage="content_ready"，最后写入 content/{{dir}}/01-content.ready 触发 Video Studio。',
      enabled: true,
    },
    {
      id: PIPELINE_VIDEO_TRIGGER_ID,
      botId: BUILTIN_VIDEO_BOT_ID,
      ...scope,
      watchPath,
      glob: "content/**/01-content.ready",
      debounceMs: 3000,
      promptTemplate:
        '检测到内容就绪信号：{{path}}（任务：{{dir}}）。\n请先读取 content/{{dir}}/pipeline.json、content/{{dir}}/voiceover-clean.txt、content/{{dir}}/video-handoff.md 和 docs/video-production-sop.md。\n若 pipeline.json 中 autoRun 为 true，请直接按 aspectRatio / duration / stylePreset / voice（voice 为空时自动使用 Breezeblue 默认音色）跳过渲染前确认：\n- 若 stylePreset 属 mg-styles-15（01-flat-vector..22-hud），先读 templates/mg-styles-15/prompts/<id>.md 定风格，再借鉴 templates/mg-styles-15/demos/<id>/ 的动效函数与色板写分段 HTML（不照搬 10s 固定剧情）；\n- 若属 dark-navy-intel / bauhaus-geo，直接复用对应 styles.css / common.js / components.{css,js}；\n- 严格执行静态校验（零随机值、150px 字幕安全带、字号 >=24px、重建 UI 标「示意图」），保留 scenes_manifest.json 与 previews/{{dir}}/ 关键帧供 tools/review-bench.html 批注。\n成品输出到 output/{{dir}}/（含最终 MP4、字幕、DELIVERY_NOTES.md 及 BGM 提示词，若有 [待核实] 项一并标注），最后更新 pipeline.json status="completed"、stage="done"，并写入 content/{{dir}}/02-video.done。',
      enabled: true,
    },
  ];
}
