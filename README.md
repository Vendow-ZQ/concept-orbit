# 知引 Concept Orbit

> 会随研究过程增长的知识工作台 · TRAE 全国大学生创造力大赛「学习科研」赛道

## 产品简介

知引是一款面向学生与研究者的知识工作台：从一个问题进入研究页，在原文旁读、问、对照和实验；把有用的结果留在页里，再把经过核对的理解更新到共享概念 Wiki。换一门课或打开另一个项目时，仍能找到这个概念、它的上游和下游，以及之前的证据。

首发以 Stanford AI 课程为第一套资料，演示问题是 **「Softmax 在 Attention 和生成采样里，究竟分别对什么做了归一化？」**。

- **知识图谱**：Obsidian 风格的全局概念图谱（`#/graph`），22 个种子概念、40 条关系；支持搜索、关系筛选、悬停高亮一跳邻居、拖拽平移、滚轮缩放与键盘 Enter 进入词条。
- **概念词条（Notion 风格）**：左侧继续保留概念列表，中间是富内容词条，右侧固定资源栏（本页目录、解释该概念的资料、GitHub 引用、网络链接、视频、相关概念）。
  - **Intelligent UI**：KaTeX LaTeX 公式、可拖动参数的动态函数图（Softmax 温度曲线 / Attention 缩放权重）、可运行的 Jupyter 风格代码单元格（JavaScript 在沙箱 iframe 离线运行；Python 按需加载 Pyodide）。
  - **丰富内容块**：段落、表格、本地 SVG 插图（可点击跳转来源）、YouTube 视频卡片（点击后加载嵌入播放器）、提示块、概念链接、代码块。
- **研究页**：按块组织阅读、引文、对照、温度实验与概念嵌入；选中文字或点击快捷动作触发本地事件流，支持取消与「保留到本页」。
- **概念 Wiki 数据链路**：名称、别名、摘要与分节；导入资料自动识别已有概念与新概念，经确认的更新才写入，同一变更重复确认幂等；旧种子词条会自动升级为富内容且不覆盖用户编辑。
- **局部图**：一跳确定性 SVG 布局与等价关系列表，支持全部 / 前置 / 应用 / 相关筛选，点节点切换焦点、点边查看证据。
- **本地优先**：纯静态 SPA + 浏览器 IndexedDB（库名 `zhiyin`），无后端、无运行时密钥；支持 JSON 备份导出/导入。LaTeX 由随包发布的 KaTeX 渲染，不联网；YouTube 嵌入与 Python 运行是显式点击后的可选联网能力。

当前阶段：**Phase 2 富内容版**。五个并行分支已合并，联调用例 1–7 通过；新增知识图谱与富内容词条（22 个概念 / 40 条关系 / Attention 等完整词条）并部署公开链接。模型生成暂未接入，界面统一标注「本地示例」。

## 公开体验链接

- **公开体验链接**：<https://37r1jya5w3shqtlndr2.traesite.cn>（所有人可见，无需登录；TRAE 插件市场一键部署）
- 仓库：<https://github.com/Vendow-ZQ/concept-orbit>
- 当前线上部署：Site `37r1jya5w3shqtlndr2` · Deployment `dep_6b28c01dc49e4aacd77b485d`

路由使用 hash，静态托管无需 404 重写：

- `#/graph` 全局知识图谱（Obsidian 风格）
- `#/concept/attention` Attention 富内容词条（公式 / 动态图 / Notebook / 视频 / 图片 / 表格 / 右侧资料）
- `#/concept/softmax` / `#/concept/temperature-sampling` 等共 22 个种子概念
- `#/research/softmax-where-used` 种子研究页「Softmax 在哪里用」
- `#/sources` 资料页（支持导入 Markdown 摘录并预览关联）

## 截图与证据

按 TECH.md §5.3，截图不提交进仓库，统一存本地证据目录（最终投稿时使用）：

- 联调截图（1440×900 三栏 / 1280×720 抽屉 / 公开链接无痕验证，共 27 张）：
  `/Users/Vendow/TRAE/evidence/phase-1/integration/`
  - `public-05-drawer-1280x720.png` 1280×720 右栏抽屉
  - `public-01-research-1440x900.png` 研究页与引文旁证
  - `02-concept-graph-1440x900.png` 概念预览与一跳局部图
  - `03-temperature-1440x900.png` 温度实验（0.7 保持）
  - `11-import-confirm-preview-1440x900.png` 导入变更预览
  - `12-wiki-after-confirm-1440x900.png` 确认更新后的 Wiki（v2）
  - `13-graph-new-edge-1440x900.png` 局部图新增边与证据
- 富内容词条与知识图谱截图（1440×900 / 1280×720，共 8 张）：
  `/Users/Vendow/TRAE/evidence/phase-2/rich/`
  - `01-graph-1440x900.png` 全局知识图谱
  - `02-attention-top-1440x900.png` Attention 词条与右侧资料栏
  - `03-attention-formula-image-1440x900.png` LaTeX 公式与 SVG 插图
  - `04-attention-function-lab-1440x900.png` Intelligent UI 动态函数图
  - `05-attention-notebook-run-1440x900.png` Notebook 单元格运行输出
  - `06-softmax-top-1440x900.png` Softmax 词条
  - `07-attention-1280x720.png` / `08-graph-1280x720.png` 1280 宽度适配
  - 公开链接无痕复测截图：`/Users/Vendow/TRAE/evidence/phase-2/rich-public/`
- 各 worker 截图：`/Users/Vendow/TRAE/evidence/phase-1/agent-{a,b,c,d}/`
- Phase 0 部署冒烟：`/Users/Vendow/TRAE/evidence/phase-0/agent-0/01-deploy-smoke.png`

## 运行方式

环境：Node v22.24.0、npm 10.9.9。若新 shell 找不到 `node` / `npm`：

```bash
export PATH="$HOME/.local/bin:$PATH"
```

```bash
npm ci               # 按 package-lock.json 安装依赖
npm run dev          # 本地开发：http://localhost:5173
npm run typecheck    # tsc --noEmit
npm run test         # vitest run（jsdom + fake-indexeddb）
npm run build        # 类型检查 + 构建到 dist/
npm run preview      # 预览 dist/
```

演示导入摘录：[docs/demo/import-snippet.md](./docs/demo/import-snippet.md)（温度采样，提到 `温度采样` 与 `Top-p 采样`）。

## 目录说明

```
concept-orbit/
├─ PRD.md  RULE.md  TECH.md        # 需求、赛事规则、技术方案（只读原件）
├─ doc/  reference/                # 用户课程资料与参考图（只读，不提交公开仓库）
├─ docs/
│  ├─ contracts.md                 # 契约摘要（冻结）
│  ├─ sessions.md                  # TRAE Session ID 台账
│  └─ demo/import-snippet.md       # 演示导入用温度采样摘录
├─ public/favicon.svg
├─ src/
│  ├─ main.tsx  App.tsx            # 入口、StoreProvider 与 hash 路由装配
│  ├─ styles/                      # tokens.css 设计令牌 + global.css
│  ├─ contracts/                   # types / events / store / ui / seed / index（冻结）
│  ├─ seed/                        # 两门课短摘录、概念、关系、种子研究页
│  ├─ platform/
│  │  ├─ store/                    # IdbStore / MemoryStore / StoreProvider / seedIfEmpty + syncSeed
│  │  └─ backup.ts                 # JSON 备份导出与导入
│  ├─ features/
│  │  ├─ shell/                    # AppShell / TopBar / LeftNav / PanelHost / NavigationProvider
│  │  ├─ research/                 # ResearchView / Reader / AskBox / EvidencePanel / ConceptPreview
│  │  ├─ dynamic/                  # BlockRenderer / TemperatureExperiment / localScripts / streamReducer
│  │  ├─ graph/                    # LocalGraph / RelationList / EdgeEvidence / useNeighborhood / layout
│  │  └─ wiki/                     # WikiView / KnowledgeGraph / ConceptRail / ImportPreview / ChangePreview
│  │     └─ rich/                  # WikiBlocks / Latex / NotebookCell / FunctionLab / YouTubeEmbed / InlineText
│  └─ test/                        # setup.ts、fixtures.ts 与契约/种子单测
├─ public/
│  ├─ favicon.svg
│  └─ media/                       # 本地 SVG 插图（Attention 流程、因果掩码、温度曲线、Transformer 结构）
├─ index.html
├─ package.json  package-lock.json # 运行时依赖新增 katex（随包发布，无 CDN）
├─ tsconfig.json
├─ vite.config.ts                  # base: './'
└─ vitest.config.ts                # jsdom + src/test/setup.ts
```

## 开发与集成约定

- 契约与依赖方向见 [docs/contracts.md](./docs/contracts.md) 与 [TECH.md](./TECH.md)。
- 依赖方向单向：`contracts ← platform ← dynamic / graph ← research`，`wiki` 依赖 `contracts + graph`，`shell / App` 只做装配。
- 种子资料只保留支撑演示的短摘录并标注出处；`doc/` 与 `reference/` 已写入 `.gitignore`，不进入公开仓库。
- 标签：`v0.1.0`（G1 阅读 + 概念 + 一跳图）、`v0.2.0`（G2 对照 + 实验 + 持久化 + 导入闭环）。`v0.3.0`（功能冻结）与 `v1.0.0`（提交版）待补齐各 Session ID 与演示录屏后打标。
