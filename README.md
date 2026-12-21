# 知引 Concept Orbit

> 从一个问题，到一整套会生长的知识卡片 · TRAE 全国大学生创造力大赛「学习科研」赛道

知引是一款面向学生与研究者的**可生长知识工作台**。它把一次提问变成一组可操作、可保存的知识卡片，再把卡片沉淀为概念词条、关系图谱和无限画布上的知识图板——完成 **知识生产 → 知识梳理 → 知识沉淀** 的闭环。

- **知识生产**：知识问答页调用 LLM Agent，把一个概念拆成定义、图解、代码、公式、视频、文档、GitHub、关系图谱、知识体系九类卡片。
- **知识梳理**：全屏力导向知识图谱按概念层级与关系组织知识，节点可拖动、可缩放、可悬停聚焦，左右两栏均可收起与拖拽调宽（各不超过屏幕 1/3）。
- **知识沉淀**：每个概念对应一张点阵笔记本式的无限画布，卡片像侦探墙上的线索一样自由排布、缩放、旋转、自动弹开，也可以按单栏 / 双栏 / 三栏自动整理。

LLM Agent 支持两种接入方式：服务端通过 `.env.local` 或部署平台运行时环境变量注入密钥；或由使用者在问答页的配置面板自行填写接口地址、模型与 API Key（默认留空，只保存在当前浏览器）。密钥不会进入仓库或前端构建产物。

## 界面预览

> 截图文件放在 [`docs/screenshots/`](./docs/screenshots/)；将下列四张截图放入对应文件名即可在 GitHub 正常显示。

### 知识图谱 `#/graph`

![知识图谱：全屏力导向概念网络、左侧概念树与右侧图谱设置](./docs/screenshots/graph.jpg)

### 概念图板 `#/concept/attention`

![概念图板：点阵无限画布上的知识卡片与引用索引](./docs/screenshots/concept-board.jpg)

### 知识问答 `#/ask`

![知识问答：双行冷启动示例与底部提问栏](./docs/screenshots/ask.jpg)

![知识问答结果：九类知识卡片与引用索引](./docs/screenshots/ask-answer.jpg)

## 公开体验

- **线上地址**：<https://conceptorbit.traesite.cn>
- **GitHub 仓库**：<https://github.com/Vendow-ZQ/concept-orbit>
- **部署方式**：TRAE 部署 · Node 20 服务（同时托管静态前端与 `/api/agent/*`）· Site `37r1jya5w3shqtlndr2`
- **首屏**：打开即进入全屏知识图谱 `#/graph`

### 路由

| 路由 | 页面 | 说明 |
| --- | --- | --- |
| `#/graph` | 知识图谱 | 默认首屏，全屏 Obsidian 风格力导向图，左右栏可收起/拖拽调宽 |
| `#/ask` | 知识问答 | 底部提问栏，LLM Agent 流式生成知识卡片，可整理、保存为词条 |
| `#/concept/:id` | 概念图板 | 点阵无限画布，如 `#/concept/attention`、`#/concept/sglang` |
| `#/research/:id` | 研究页 | 保留的原文阅读、对照、实验与引文旁证页面，如 `#/research/softmax-where-used` |
| `#/sources` | 资料 | 课程资料与导入 Markdown 摘录 |

## 三个核心体验

### 1. 知识问答 `#/ask`

- 提问栏固定在页面底部，宽度与卡片列一致；上方是两行缓慢反向滚动的冷启动示例标签（24 个真实概念问题），悬停暂停并支持滚轮 / 拖拽横向滚动；点击标签会预填提问框，开始回答后自动隐藏。
- 与概念页、图谱页共用同一套题头：左侧「概念」（开关概念侧栏）与「图谱」入口，中间英文标题「Knowledge Q&A」与 `Agent` 状态标签，右侧「保存」「索引」（开关引用侧栏）；页面左右分别是概念侧栏与「引用与索引」侧栏，均可收起与拖拽调宽。
- 问题标题区域与卡片列等宽对齐，不显示「已生成 N 张卡片」「已保存到知识库」等计数与提示，保存后的跳转由头部「打开词条」按钮承接。
- 输入问题后，Agent 按顺序生成并展示知识卡片：
  1. 一句话定义
  2. 图解卡片（自动生成概念结构图）
  3. 可运行代码卡片（JavaScript 沙箱可运行；Python 单元格按需加载 Pyodide）
  4. LaTeX 公式卡片（有公式时出现）
  5. 教学视频卡片（YouTube）
  6. 教学文档卡片
  7. GitHub 链接卡片
  8. 知识图谱 / 关系图谱卡片
  9. 知识体系卡片
- 点击「整理」在单栏 / 双栏之间切换，卡片带弹性缓动重新落位。
- 点击「保存」会把生成结果写入知识库：新增概念、别名、Wiki 内容、关系与图板卡片；按钮变为「打开词条」，可直接进入该概念的点阵图板。新词条同时出现在知识图谱和左侧概念树中。
- 提问已有概念（如「什么是 KV Cache？」）会自动复用知识库内容；未知概念由 Agent 生成新词条。

### 2. 知识图谱 `#/graph`

- 与另外两页共用同一套题头：左侧「概念」（开关概念侧栏）与「问答」入口，中间产品标题「Concept Orbit」，右侧「设置」开关（开关图谱设置栏）；标题栏下方是铺满视口的动态图谱。
- 三个主页面（概念图板 / 知识问答 / 知识图谱）通过题头按钮与左侧概念条目互相跳转；侧栏只由题头按钮控制，侧栏内部不再有重复的收起箭头。
- **力导向动态图**：节点可拖动，位置不是绝对坐标，而是由斥力、弹簧拉力、向心力与碰撞共同维持的相对平衡；松开后继续松弛。
- 悬停节点会高亮相邻节点与连线并淡化其余节点；滚轮缩放带缓动插值，空白处按住可上下左右平移，并带惯性滑行与轻微延迟跟随。
- **左栏 · 概念树**：按「基础概念 / 注意力机制 / Transformer 架构 / 生成与解码 / 训练与对齐 / 数值与精度 / 硬件与系统」七组分类，顶部是搜索框，分组可折叠、列表上下贯通。
- **右栏 · 图谱设置**：Obsidian 风格筛选、显示与力度面板，可调文字透明度、节点大小、连线粗细、箭头、向心力、斥力、连线距离、拉力，并可重置视图。
- 左右两栏都可**收起、展开、拖拽调宽**：左栏从左侧展开、右栏从右侧展开，宽度各自限制在屏幕 1/3 以内，拖动时实时跟手，宽度按页面持久化；展开/收起采用统一的挤压语言，收起后只剩纯图谱，由题头「概念」「设置」重新展开。
- **知识种子**：内置 46 个概念、81 条关系与 7 个分组，除两门课程摘录外还接入本地 AI 计算知识库笔记（LLM 架构、训练对齐、数值精度、硬件与系统）。

### 3. 概念知识卡片图板 `#/concept/:id`

每个概念是一张点阵笔记本式无限画布，卡片附着在网格上，也可以自由拖动排版。

- **卡片类型**
  - **文本 / Markdown 卡片**：展示概念摘要、正文、表格、提示块、引用与概念链接；**双击直接编辑**并写回 Wiki。
  - **动态 UI 卡片**：温度滑杆、缩放权重等可操作组件，干净展示，不写使用说明。
  - **可运行代码卡片**：JavaScript 在沙箱 iframe 离线运行，Python 按需加载 Pyodide，代码自动换行，卡片内无滚动条。
  - **LaTeX 公式卡片**：随包 KaTeX 渲染。
  - **YouTube 视频卡片**：点击加载嵌入播放器。
  - **图片卡片**：无边框、无卡片底色，图片直接贴在点阵墙上；可拖动、缩放、悬停旋转 90°。
- **自由排版**
  - 卡片可在 24px 网格上拖动、拖右下角缩放；默认双栏，可切换单栏 / 三栏或手动拼贴。
  - **自动弹开**：卡片之间保留 1 格缓冲，拖动或缩放进入其他卡片范围时沿最小穿透方向推开邻居，并链式检查，避免重叠。
  - **自动整理**：切换栏数、点击「整理」、收起或展开左右栏后都会按当前栏数重新排版；卡片带过冲的弹性缓动与轻微错峰延迟，产生“duang”地弹拢的效果。
  - **画布平移**：点阵空白处按住可上下左右拖动，滚轮可平移；卡片与画布之间有轻微延迟跟随和惯性滑行。
  - 卡片内容区不出现内部滚动条，高度按内容估算并自动适配。
- **标题栏与工具栏**
  - 标题居中显示概念名称，不再重复显示概念图标；左侧是「概念」（开关左栏）、「问答」「图谱」入口，右侧是单栏 / 双栏 / 三栏柱状图标、「整理」与「索引」（开关右栏）。
  - 单栏 / 双栏 / 三栏用三个柱状小图标表示（悬停显示文字提示）；所有题头按钮统一为轻量文字样式。
  - 左栏或右栏收起时标题栏会对称留出边缘空间，标题保持居中且不与按钮重叠。
- **左右栏**
  - 左栏是与图谱共用的可折叠概念树，顶部直接是搜索框；右栏是「引用与索引」，列出本页涉及的文件、链接、引用证据（点击打开旁证并高亮原文）以及相关概念 / 研究页索引。
  - 左右栏只由题头「概念」「索引」按钮开关，并支持拖拽调宽，宽度各自限制在屏幕 1/3 以内；收起/展开时图板按比例重排卡片并挤压画布，不出现覆盖或中间空洞。

### 4. 研究页与资料（保留）

- `#/research/softmax-where-used`：按块组织阅读、引文旁证、对照、温度实验与概念嵌入，支持选中文字触发解释/对照、取消与「保留到本页」。
- `#/sources`：课程资料与导入 Markdown 摘录，自动识别已有概念与新概念，经确认的更新才写入 Wiki。
- 种子数据包含 46 个概念、81 条关系、5 张本地 SVG 插图、两门课短摘录与本地 AI 计算知识库笔记（LLM 架构、训练对齐、数值精度、硬件与系统七大类）。

## LLM Agent 接入

知识问答通过服务端 Agent 调用任意 OpenAI 兼容的 `/chat/completions` 接口：

```text
浏览器 ──POST /api/agent/ask──▶ 服务端 Agent ──▶ OpenAI 兼容模型
                                  │
                         结构化 JSON 知识卡片
                                  │
         浏览器规范化 ◀───────────┘
              │
       流式展示 → 整理 → 保存为词条/关系/图板
```

- **共享提示词与解析**：`src/features/ask/agentPrompt.ts` 定义卡片 JSON 协议、系统提示词与响应解析，服务端和浏览器直连共用。
- **服务端代理**：`server/agentHandler.ts` 提供 `/api/agent/status` 与 `/api/agent/ask`，处理请求体校验、概念列表注入、JSON 模式兼容、上游失败重试（最多 3 次）与错误回传。
- **两种运行形态**
  - 本地开发/预览：Vite 插件 `server/agentPlugin.ts` 挂载中间件，读取 `.env.local`。
  - 线上生产：`server/agentServer.ts` 打包为 `dist/agentServer.mjs`，同时托管静态资源与 Agent 接口；运行时环境变量由部署平台注入，密钥不下发浏览器。
- **页面状态标签与配置面板**：问答页标题旁显示 `Agent · 模型名`（在线）或 `Agent`；点击打开配置面板，接口地址、模型、API Key 三个输入框默认留空，由使用者自行填写，保存后仅存在当前浏览器 localStorage。面板内不显示多余说明文字。
- **回退机制**：未配置或模型调用失败时自动回退到内置示例/通用模板，并在卡片上方提示失败原因，不阻断演示。

### 环境变量

复制 `.env.example` 为 `.env.local`（已被 `.gitignore` 忽略）：

```env
LLM_API_KEY=你的密钥
LLM_BASE_URL=https://api.deepseek.com/v1
LLM_MODEL=deepseek-chat
LLM_TIMEOUT_MS=60000
```

支持 OpenAI、DeepSeek、通义千问、智谱 GLM、Kimi 等任意 OpenAI 兼容接口；`LLM_BASE_URL` 可填基础地址或完整 `/chat/completions` 地址。

线上 FunctionWeb 部署默认不携带密钥：页面显示 `Agent`，由评委或使用者点击状态标签打开配置面板，填写自己的接口地址、模型与 API Key（只保存在各自浏览器）。若希望线上开箱即用，也可在部署平台为该站点注入同名运行时环境变量。

## 数据与本地优先

- 纯前端状态使用浏览器 IndexedDB（库名 `zhiyin`），无登录、无云端数据库。
- 种子概念、关系、研究页与导入摘录在首次打开时写入；旧种子词条自动升级为富内容且不覆盖用户编辑。
- 问答保存的新概念、新关系与图板布局持久化在本地，刷新后仍在；支持 JSON 备份导出/导入。
- LaTeX 由随包 KaTeX 渲染，不联网；YouTube 嵌入、Pyodide 与 Agent 调用是显式操作后的联网能力。

## 运行方式

环境：Node 20+（本地验证使用 v22.24.0）、npm。

```bash
npm ci               # 按 package-lock.json 安装依赖
npm run dev          # 本地开发：http://localhost:5173（挂载 /api/agent/*）
npm run typecheck    # tsc --noEmit
npm run test         # vitest run（jsdom + fake-indexeddb）
npm run build        # 类型检查 + 构建 dist/ + 产出 dist/agentServer.mjs
npm run start        # 生产服务：node dist/agentServer.mjs（读取运行时环境变量）
npm run preview      # 预览 dist/（同样挂载 /api/agent/*）
```

本地使用 `.env.local` 时，`npm run dev` / `npm run preview` 会自动读取；运行 `npm start` 前需自行导出环境变量：

```bash
set -a && . ./.env.local && set +a && npm run start
```

## 技术栈与目录

- React 18 + TypeScript + Vite 8
- KaTeX（随包渲染）、idb（IndexedDB）
- Vitest + Testing Library + jsdom + fake-indexeddb
- Node 20 内置 `http` 生产服务，无额外运行时依赖

```text
concept-orbit/
├─ README.md                         # 项目与产品总览（本文件）
├─ PRD.md / TECH.md / RULE.md        # 初始需求、技术方案与赛事规则
├─ docs/
│  ├─ product.md                     # 最新产品介绍（理念、闭环、界面与设计原则）
│  ├─ screenshots/                   # 界面截图（graph.jpg / concept-board.jpg / ask.jpg / ask-answer.jpg）
│  ├─ contracts.md                   # 冻结契约摘要
│  ├─ sessions.md                    # TRAE Session 台账
│  └─ demo/import-snippet.md         # 演示导入摘录
├─ server/
│  ├─ agentHandler.ts                # /api/agent/status 与 /api/agent/ask 处理
│  ├─ agentPlugin.ts                 # Vite dev/preview 中间件
│  └─ agentServer.ts                 # Node 生产服务（静态资源 + Agent API）
├─ src/
│  ├─ App.tsx / main.tsx             # hash 路由与 StoreProvider 装配
│  ├─ contracts/                     # 类型、事件、Store、UI、种子契约
│  ├─ seed/                          # 46 个概念、81 条关系、研究页、课程摘录与本地笔记
│  ├─ platform/store/                # IdbStore / MemoryStore / StoreProvider / seed
│  ├─ features/
│  │  ├─ ask/                        # AskView、answers、agentClient、agentPrompt、样式
│  │  ├─ wiki/                       # KnowledgeGraph、WikiView（点阵图板）、WorkspaceHeader（统一题头）、
│  │  │                              # ConceptTree、ConceptReferencePanel、useSidePanels、SourcesView
│  │  ├─ shell/                      # AppShell、NavigationProvider、useResizableWidth
│  │  ├─ graph/                      # 局部图、关系列表、边证据、布局
│  │  ├─ dynamic/                    # 块渲染、温度实验、流式事件、本地脚本
│  │  └─ research/                   # 研究页阅读、旁证、选择工具条、实验桥接
│  └─ styles/                        # 设计令牌与全局样式
├─ public/
│  ├─ favicon.svg
│  └─ media/                         # 本地 SVG 插图
├─ index.html / vite.config.ts / vitest.config.ts / tsconfig.json
└─ .env.example                      # LLM Agent 配置示例
```

## 设计语言

- **轻**：图谱页打开即图，没有多余说明与按钮；概念页只有点阵笔记本与卡片。
- **一致**：三个主页面共用同一套题头（左导航、居中标题、右动作）与左右侧栏；侧栏只由题头按钮开关，采用挤压式收起/展开，可拖拽调宽且不超过屏幕 1/3；布局切换用统一的柱状图标。
- **克制**：不显示卡片计数、保存成功横幅、侧栏内重复箭头等杂碎元素，状态由按钮与页面本身表达。
- **有手感**：缩放缓动、卡片弹性整理、画布惯性滑行与卡片延迟跟随；尊重系统「减少动态效果」设置。
- **可生长**：知识从一次提问进入，经图谱关联与图板沉淀成为长期资产；卡片与关系持续累积，结构不写死。

## 文档索引

- 最新产品介绍：[docs/product.md](./docs/product.md)
- 初始产品需求：[PRD.md](./PRD.md)
- 技术方案与契约：[TECH.md](./TECH.md)、[docs/contracts.md](./docs/contracts.md)
- Session 台账：[docs/sessions.md](./docs/sessions.md)
- Agent 配置示例：[.env.example](./.env.example)

## 开发与集成约定

- 依赖方向单向：`contracts ← platform ← dynamic / graph ← research`，`wiki` 依赖 `contracts + graph`，`shell / App` 只做装配；`ask` 依赖 `contracts` 与 Agent 客户端。
- 种子资料只保留支撑演示的短摘录并标注出处；`doc/`、`reference/`、`.env*` 均不进入公开仓库。
- 不提交密钥；构建产物与前端代码不包含 `LLM_API_KEY`。
- 历史标签：`v0.1.0`（G1）、`v0.2.0`（G2）；`v0.3.0` / `v1.0.0` 可在最终演示录屏后补齐。
