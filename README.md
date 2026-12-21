# 知引 Concept Orbit

> 会随研究过程增长的知识工作台 · TRAE 全国大学生创造力大赛「学习科研」赛道

## 产品简介

知引是一款面向学生与研究者的知识工作台：从一个问题进入研究页，在原文旁读、问、对照和实验；把有用的结果留在页里，再把经过核对的理解更新到共享概念 Wiki。换一门课或打开另一个项目时，仍能找到这个概念、它的上游和下游，以及之前的证据。

首发以 Stanford AI 课程为第一套资料，演示问题是 **「Softmax 在 Attention 和生成采样里，究竟分别对什么做了归一化？」**。

- 研究页：按块组织阅读、引文、对照、温度实验与概念嵌入。
- 概念 Wiki：名称、别名、摘要与分节；经确认的更新才写入。
- 局部图：一跳确定性布局与等价关系列表，点节点切换焦点、点边查看证据。
- 本地优先：纯静态 SPA + 浏览器 IndexedDB，无后端、无运行时密钥。

当前阶段：**Phase 0 · 工程脚手架与契约冻结（G0）**。业务视图由 Agent A–D 在各自分支实现，`main` 上仅保留空壳占位页与种子数据。

## 运行方式

环境：Node v22.24.0、npm 10.9.9。若新 shell 找不到 `node` / `npm`：

```bash
export PATH="$HOME/.local/bin:$PATH"
```

```bash
npm install          # 安装依赖（package-lock.json 已提交）
npm run dev          # 本地开发：http://localhost:5173
npm run typecheck    # tsc --noEmit
npm run test         # vitest run（jsdom + fake-indexeddb）
npm run build        # 类型检查 + 构建到 dist/
npm run preview      # 预览 dist/
```

路由使用 hash，静态托管无需 404 重写：

- `#/research/softmax-where-used` 种子研究页「Softmax 在哪里用」
- `#/concept/softmax` 概念页（种子概念：`softmax`、`attention`、`temperature-sampling`）
- `#/sources` 资料页

## 公开体验链接

- **公开体验链接**：<https://37r1jya5w3shqtlndr2.traesite.cn>（Phase 0 空壳，TRAE 插件市场一键部署，所有人可见）
- 仓库：<https://github.com/Vendow-ZQ/concept-orbit>

## 目录说明

```
concept-orbit/
├─ PRD.md  RULE.md  TECH.md        # 需求、赛事规则、技术方案（只读原件）
├─ doc/  reference/                # 用户课程资料与参考图（只读，不提交公开仓库）
├─ docs/
│  ├─ contracts.md                 # 契约摘要（Phase 0 冻结）
│  ├─ sessions.md                  # TRAE Session ID 台账
│  └─ demo/import-snippet.md       # 演示导入用温度采样摘录
├─ public/favicon.svg
├─ src/
│  ├─ main.tsx  App.tsx            # 入口与 hash 路由骨架
│  ├─ styles/                      # tokens.css 设计令牌 + global.css
│  ├─ contracts/                   # types / events / store / ui / seed / index（冻结）
│  ├─ seed/                        # 两门课短摘录、概念、关系、种子研究页
│  ├─ platform/store/              # MemoryStore、seedIfEmpty（IDB 适配器由 Agent E 补齐）
│  ├─ features/shell/              # AppShell / TopBar / LeftNav / PanelHost / NavigationProvider
│  └─ test/                        # setup.ts、fixtures.ts 与契约/种子单测
├─ index.html
├─ package.json  package-lock.json
├─ tsconfig.json
├─ vite.config.ts                  # base: './'
└─ vitest.config.ts                # jsdom + src/test/setup.ts
```

### 并行开发约定

- 五个 worktree：`/Users/Vendow/TRAE/worktrees/agent-{a,b,c,d,e}`，对应分支 `feat/{a-research,b-graph,c-dynamic,d-wiki,e-store}`。
- 依赖方向、文件所有权、事件 reducer 规则、种子 ID 清单见 [docs/contracts.md](./docs/contracts.md) 与 [TECH.md](./TECH.md)。
- `src/contracts/` 冻结，worker 只读；需要变更在交付报告里提「契约变更请求」，由 Agent 0 在 `main` 统一修改。
- 种子资料只保留支撑演示的短摘录并标注出处；`doc/` 与 `reference/` 已写入 `.gitignore`，不进入公开仓库。
