# 知引 Concept Orbit · 技术方案与并行开发手册

> 配套文档：[PRD.md](./PRD.md) · [RULE.md](./RULE.md)
> 编写日期：2026-12-21（北京时间）· 官方窗口：2026-11-18 至 2026-12-25（开发按阶段推进，越快越好）

---

## 0. 已确认的决策与环境现状

| 事项 | 结论 |
|---|---|
| 运行环境 | 本机已通过 nvm 安装 Node **v22.24.0**（npm 10.9.9），位于 `~/.nvm/versions/node/v22.24.0/bin`，已软链 `node/npm/npx` 到 `~/.local/bin`（在 PATH 中）。`.zshrc` 未改动；新 shell 找不到 node 时先 `export PATH="$HOME/.local/bin:$PATH"` |
| Git / GitHub | git 2.50.1；`gh` 已登录账号 **Vendow-ZQ**（HTTPS，scope 含 repo）。仓库名 `concept-orbit`，公开 |
| 项目位置 | `/Users/Vendow/TRAE/concept-orbit`（仓库根），`PRD.md`、`RULE.md`、`TECH.md` 已在仓库根目录；`doc/` 为用户课程笔记与资料（只读），`reference/` 为参考图（只读） |
| 种子资料 | 已就位：`doc/courses/cs336/lecture_03`、`doc/courses/cs329z/lecture_02` 等，另有 `doc/notes/`。**若 Agent 0 启动时找不到对应课程内容，必须停下询问，不得编造原文**；PRD 提到的 `visualizations/softmax-curves-fixed.html` 当前不存在，不依赖它 |
| 公开仓库边界 | `doc/`（课程 PDF/笔记）与 `reference/`（参考图）**不提交到公开仓库**（写入 `.gitignore`），避免第三方资料版权问题；种子只以短摘录形式进入 `src/seed/` |
| 包管理 | `npm` + `package-lock.json`（不引入 pnpm/yarn，减少环境变量） |
| 前端 | React 18 + TypeScript + Vite，纯静态 SPA，hash 路由，无后端、无运行时密钥 |
| 存储 | 浏览器 IndexedDB（`idb` 薄封装），测试用内存实现 + `fake-indexeddb` |
| 样式 | 原生 CSS + CSS 变量设计令牌；不引入 Tailwind / UI 组件库 / 图标库（图标用内联 SVG） |
| 图谱 | 手写 SVG + 确定性布局；不引入 d3（P1 再考虑 `d3-force`） |
| 练习 / 实时模型 | 默认不做（P1）。只有 G3 通过且核心目标全部完成后才考虑；实时模型需独立代理，不得进入静态构建产物 |
| 部署 | 主：TRAE 插件市场「一键部署」`dist/`；备：GitHub Pages。hash 路由避免静态托管 404；`vite.config.ts` 设 `base: './'` |
| 积分 | **不设上限**，按需使用；实际消耗仅作台账记录（见 §6.3） |

### 0.1 本文档拍板的 PRD 未明确项

1. **不做后端**：P0 全部本地示例 / 本地整理，界面必须标注来源徽标（`本地示例` / `本地整理` / `实时模型`）。
2. **单仓库单应用**：不做 monorepo、不做多包；并行靠 git worktree + 分支。
3. **路由用 hash**：`#/research/:pageId`、`#/concept/:conceptId`、`#/sources`；右栏旁证、抽屉、图焦点属于运行时 UI 状态，不写 URL。
4. **持久化边界**：只有用户点「保留到本页」「更新概念（确认）」「导入确认」才写 IndexedDB；生成中的临时块与滑杆交互值只在内存。
5. **截图与录屏不进公开仓库**：放 `/Users/Vendow/TRAE/evidence/`；Session ID 台账 `docs/sessions.md` 进仓库。
6. **发帖正文以官方公告模板为准**：除 PRD 所列外，补【学校】【专业】字段（FAQ 与公告要求）。

---

## 1. 技术栈清单

### 1.1 运行时依赖

| 包 | 用途 | 说明 |
|---|---|---|
| `react` `react-dom` ^18.3 | UI | 函数组件 + Hooks，不引入状态库 |
| `idb` ^8 | IndexedDB 封装 | 仅 Agent E 使用 |

### 1.2 开发依赖

| 包 | 用途 |
|---|---|
| `vite`、`@vitejs/plugin-react` | 构建与开发服务器 |
| `typescript` | 类型检查（`tsc --noEmit`） |
| `vitest`、`jsdom` | 单元测试 |
| `@testing-library/react`、`@testing-library/user-event`、`@testing-library/jest-dom` | 组件与交互测试 |
| `fake-indexeddb` | 在 Node 中测试 IDB 适配器 |

版本以安装时 npm 稳定版为准，`package-lock.json` 必须提交。**任何 Agent 不得擅自新增依赖**；确有需要向 Agent 0 提出，由 Agent 0 在 `main` 上安装并通知全员 rebase。

### 1.3 npm scripts

```json
{
  "dev": "vite",
  "build": "tsc --noEmit && vite build",
  "preview": "vite preview",
  "typecheck": "tsc --noEmit",
  "test": "vitest run",
  "test:watch": "vitest"
}
```

### 1.4 设计令牌（`src/styles/tokens.css`）

```css
:root {
  --bg: #faf7f1;            /* 暖白纸面 */
  --surface: #ffffff;
  --ink: #1e2328;           /* 墨色正文 */
  --ink-muted: #5b6470;
  --accent: #0e7c86;        /* 青蓝强调 */
  --accent-strong: #0a5f68;
  --border: #e6e0d4;
  --danger: #b42318;
  --radius: 10px;
  --font-sans: -apple-system, "SF Pro Text", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif;
  --font-mono: "SF Mono", ui-monospace, Menlo, Consolas, monospace;
  --reading-width: 800px;   /* 740–880 之间 */
  --left-nav: 180px;
  --right-panel: 340px;
  --top-bar: 52px;
}
```

布局：主设计 1440×900，验收 1280×720；≥1280px 三栏（左 180 / 中自适应 / 右 340），<1280px 右栏变抽屉（`role="dialog"`，Esc 关闭并恢复焦点）。所有 feature 只用变量，不写死色值。

---

## 2. 架构总览

```
┌──────────────────────── App (Agent 0) ────────────────────────┐
│ NavigationProvider(route + returnStack)  StoreProvider(Agent E)│
│  ├─ TopBar / LeftNav                                           │
│  ├─ 路由出口: ResearchView(A) | WikiView(D) | SourcesView(0)   │
│  └─ PanelHost(右栏/抽屉): EvidencePanel(A) | ConceptPreview(A) │
│        | EdgeEvidence(B) | ChangePreview(D)                    │
└───────────────────────────────────────────────────────────────┘
   contracts/  ← 唯一跨 feature 共享层（types / events / store / ui / seed）
   features/dynamic (C)  ← 被 research(A) 单向引用：BlockRenderer + useBlockStream
   features/graph   (B)  ← 被 research(A)、wiki(D) 单向引用：LocalGraph / RelationList
   features/wiki    (D)  ← 导入、别名匹配、ChangeSet、Wiki 页
   features/research(A)  ← 研究页阅读、选区、旁证、概念预览、保留到本页
   platform/store   (E)  ← memoryStore + idbStore + seedIfEmpty + backup
   seed/            (0)  ← 种子资料（来自用户笔记的短摘录）
```

**依赖方向（单向，禁止反向或循环）**

- `contracts` 不依赖任何 feature / platform。
- `platform` 只依赖 `contracts`。
- `dynamic`、`graph` 只依赖 `contracts`（和 `platform` 的只读 hook）。
- `research` → `dynamic`、`graph`、`contracts`。
- `wiki` → `graph`、`contracts`。
- `shell`、`App` 可依赖所有 feature 的导出入口（只做装配）。
- feature 之间不直接引用内部文件，只通过 `index.ts` 导出。

---

## 3. 核心契约（`src/contracts/`，Agent 0 冻结，其他人只读）

> Agent 0 在 Phase 0 把以下内容落成真实 TS 代码，并同步到 `docs/contracts.md`。若实现时字段有微调，以 `docs/contracts.md` 为准并通知全员。Worker 发现契约不够用：**停止编码，在交付报告里写「契约变更请求」**，由 Agent 0 修改并通知 rebase。

### 3.1 数据模型 `types.ts`

```ts
export type Id = string;

export type SourceKind = 'lecture' | 'paper' | 'code' | 'note';

export interface SourceSegment {
  id: Id;              // 稳定 ID，如 'cs336-l03-attention-softmax'
  sourceId: Id;
  label: string;       // 如 'L03 · Attention 中的 Softmax'
  text: string;        // 原文短摘录
}

export interface Source {
  id: Id;
  title: string;
  course: string;      // 'CS336' | 'CS329Z' | ...
  kind: SourceKind;
  url?: string;
  version?: string;
  segments: SourceSegment[];
}

export interface Evidence {
  id: Id;
  sourceId: Id;
  segmentId: Id;
  quote: string;       // 必须是 segment.text 的连续子串
}

export interface WikiSection { heading: string; body: string; }

export interface WikiDoc {
  summary: string;
  sections: WikiSection[];
  revision: number;    // 每次确认更新 +1
  updatedAt: string;   // ISO
  updatedBy: 'seed' | 'user' | 'model';
}

export interface Concept {
  id: Id;
  name: string;
  aliases: string[];
  wiki: WikiDoc;
}

// prereq: from(基础) -> to(依赖它的概念)
// applies: from(概念) -> to(使用它的方法)
// related: 无向
export type RelationKind = 'prereq' | 'applies' | 'related';

export interface Relation {
  id: Id;
  from: Id;
  to: Id;
  kind: RelationKind;
  evidenceIds: Id[];
  manualReason?: string;
  origin: 'seed' | 'user';
}
```

**Block 联合类型**

```ts
export type BlockKind =
  | 'paragraph' | 'compare' | 'experiment' | 'exercise' | 'note' | 'conceptEmbed';

export interface BlockBase {
  id: Id;
  kind: BlockKind;
  savedAt: string;       // ISO
  evidenceIds: Id[];
  caption?: string;
}

export interface ParagraphBlock extends BlockBase { kind: 'paragraph'; text: string; }
export interface NoteBlock extends BlockBase { kind: 'note'; text: string; }
export interface ConceptEmbedBlock extends BlockBase { kind: 'conceptEmbed'; conceptId: Id; }

export interface CompareRow {
  dimension: string;
  left: string;
  right: string;
  evidenceIds: Id[];
}

export interface CompareBlock extends BlockBase {
  kind: 'compare';
  title: string;
  columns: [string, string];   // 如 ['Attention（CS336）', '生成采样（CS329Z）']
  rows: CompareRow[];
}

export interface ExperimentParams {
  template: 'softmax.temperature';
  logits: number[];            // 演示固定 [2, 1, 0]
  temperature: number;         // > 0
}

export interface ExperimentBlock extends BlockBase {
  kind: 'experiment';
  title: string;
  params: ExperimentParams;
  observation?: string;
}

export interface ExerciseBlock extends BlockBase {
  kind: 'exercise';
  question: string;
  answer: string;
  explanation: string;
}

export type Block =
  | ParagraphBlock | CompareBlock | ExperimentBlock
  | ExerciseBlock | NoteBlock | ConceptEmbedBlock;

export interface ResearchPage {
  id: Id;
  title: string;
  blocks: Block[];          // 顺序即渲染顺序
  sourceIds: Id[];          // 页面引用资料
  createdAt: string;
  updatedAt: string;
}
```

**草稿 / 变更 / 会话**

```ts
export interface WikiPatch {
  summary?: string;
  addSections?: WikiSection[];
  replaceSections?: WikiSection[];   // 按 heading 匹配替换
  addAliases?: string[];
}

export interface PendingRelation {
  from: Id;
  to: Id;
  kind: RelationKind;
  evidenceIds: Id[];
  manualReason?: string;
}

export interface ChangeSet {
  id: Id;
  conceptId: Id;
  requestId: Id;
  blockId?: Id;
  baseRevision: number;
  patch: WikiPatch;
  newEvidence: Evidence[];
  newRelations: PendingRelation[];
  status: 'pending' | 'confirmed' | 'discarded';
  idempotencyKey: string;     // 同一条更新重复确认只写一次
  createdAt: string;
  confirmedAt?: string;
}

export interface Attempt {
  id: Id;
  pageId: Id;
  blockId: Id;
  conceptId?: Id;
  answer: string;
  submittedAt: string;
}

export interface SessionState {
  activePageId: Id;
  activeConceptId?: Id;
  selectedSourceIds: Id[];   // 本轮资料
  savedAt: string;
}
```

### 3.2 事件协议 `events.ts`

```ts
export type BlockEvent =
  | { requestId: Id; seq: number; type: 'block.add'; blockId: Id; kind: BlockKind; props: Record<string, unknown> }
  | { requestId: Id; seq: number; type: 'block.update'; blockId: Id; patch: Record<string, unknown> }
  | { requestId: Id; seq: number; type: 'run.done' }
  | { requestId: Id; seq: number; type: 'run.error'; message: string };

export interface RuntimeBlock {
  blockId: Id;
  kind: BlockKind;
  props: Record<string, unknown>;   // 生成内容
  evidenceIds: Id[];                // 可随 update 补齐
  status: 'streaming' | 'done' | 'error';
}

export interface InteractionState {
  [blockId: Id]: { temperature?: number };
}

export interface StreamState {
  activeRequestId: Id | null;
  lastSeq: number;
  cancelledRequestIds: Id[];
  blocks: Record<Id, RuntimeBlock>;  // 运行中的临时块（未持久化）
  error: string | null;
}

// 每条事件都经此 reducer；非法/过期事件返回原 state 并计入 dropped
export function reduceBlockEvent(state: StreamState, event: BlockEvent): StreamState;
export function startRequest(state: StreamState, requestId: Id): StreamState;
export function cancelRequest(state: StreamState, requestId: Id): StreamState;

// 允许被 block.update 合并的字段白名单；params / logits / initialTemperature / id / kind 永不在内
export const UPDATABLE_FIELDS: Record<BlockKind, readonly string[]>;
```

**reducer 规则（必须单测）**

1. `event.requestId !== state.activeRequestId` 或已在 `cancelledRequestIds` → 丢弃（迟到事件）。
2. `event.seq <= state.lastSeq` → 丢弃（乱序/重复）。
3. `block.add`：校验 `kind` 与必填 props；通过才创建 `RuntimeBlock`，同一 `blockId` 重复 add 忽略。
4. `block.update`：`blockId` 不存在 → 丢弃并记录；仅合并 `UPDATABLE_FIELDS[kind]` 中的字段，**不得覆盖交互值**。
5. `run.done`：块状态置 `done`，`activeRequestId` 置 `null`。
6. `run.error`：写入 `error`，已有块保持可用。
7. 取消后旧请求的 `block.add/update` 不得改动任何草稿或已保存块。

**生成数据来源抽象**

```ts
export interface GenerationSource {
  origin: 'local' | 'model';   // UI 徽标：本地示例 / 实时模型
  run(
    action: 'explain' | 'compare' | 'experiment' | 'wikiUpdate',
    ctx: { selectedEvidenceIds: Id[]; paragraphText?: string; selectedSourceIds: Id[] }
  ): AsyncIterable<BlockEvent>;
}
```

P0 唯一实现：`src/features/dynamic/localScripts.ts`（Agent C）。它先产出 `block.add`，延迟 600–1200ms 再产出带 `evidenceIds` 的 `block.update`，最后 `run.done`，用来验证「滑杆先可用、证据后到、参数不重置」。

### 3.3 存储接口 `store.ts`

```ts
export interface Store {
  init(): Promise<void>;
  getPages(): Promise<ResearchPage[]>;
  getPage(id: Id): Promise<ResearchPage | undefined>;
  putPage(page: ResearchPage): Promise<void>;

  getConcepts(): Promise<Concept[]>;
  getConcept(id: Id): Promise<Concept | undefined>;
  putConcept(concept: Concept): Promise<void>;

  getRelations(): Promise<Relation[]>;
  putRelation(relation: Relation): Promise<void>;   // 幂等去重由 domain 层负责

  getSources(): Promise<Source[]>;
  putSource(source: Source): Promise<void>;

  getEvidence(): Promise<Evidence[]>;
  getEvidenceById(id: Id): Promise<Evidence | undefined>;
  putEvidence(e: Evidence): Promise<void>;

  getChangeSets(): Promise<ChangeSet[]>;
  putChangeSet(cs: ChangeSet): Promise<void>;

  getAttempts(): Promise<Attempt[]>;
  putAttempt(a: Attempt): Promise<void>;

  getSession(): Promise<SessionState | undefined>;
  putSession(s: SessionState): Promise<void>;

  // 原子确认：若 cs.status === 'confirmed' 直接返回 {applied:false}；
  // 否则在同一事务内写 concept(revision+1)、evidence、relations、changeSet=confirmed
  commitChangeSet(
    cs: ChangeSet,
    nextConcept: Concept,
    newEvidence: Evidence[],
    newRelations: Relation[]
  ): Promise<{ applied: boolean }>;

  clearAll(): Promise<void>;   // 仅调试/测试/重置演示用
}
```

- `MemoryStore`（`platform/store/memoryStore.ts`）与 `IdbStore`（`idbStore.ts`）实现同一接口；`seedIfEmpty(store, seed)` 在空库写入种子并建立会话。
- `StoreProvider` 暴露 `useStore(): Store` 与 `useStoreQuery(fn, deps)`（简单 `useEffect + useState` 即可，不引状态库）。
- 所有写操作成功后发出 `window.dispatchEvent(new CustomEvent('zhiyin:store-changed'))`，供跨 feature 刷新。

### 3.4 种子与 UI 契约

```ts
// seed.ts
export interface SeedBundle {
  sources: Source[];
  evidences: Evidence[];
  concepts: Concept[];
  relations: Relation[];
  pages: ResearchPage[];
  session: SessionState;
}
```

```ts
// ui.ts —— 跨 feature 的回调与导航
export interface NavigationApi {
  openResearch(pageId: Id): void;
  openConcept(conceptId: Id): void;
  openSources(): void;
  openEvidence(evidenceId: Id, from?: 'research' | 'graph' | 'wiki'): void;
  openChangePreview(changeSetId: Id): void;
  closePanel(): void;
  goBack(): void;            // 返回栈：恢复页、正文位置、选中块
}

export interface BlockRendererProps {
  blocks: Block[];
  interactions: InteractionState;
  onInteractionChange(blockId: Id, patch: { temperature?: number }): void;
  onKeep(block: Block, runtime: { params?: ExperimentParams; observation?: string }): void;
  onEditText(blockId: Id, text: string): void;
  onOpenConcept(conceptId: Id): void;
  onOpenEvidence(evidenceId: Id): void;
  onOpenChangePreview?(changeSetId: Id): void;
}
```

```ts
// softmax 纯函数（放在 features/dynamic/softmax.ts，导出给测试与实验块）
export function softmax(logits: number[], temperature: number): number[];
// 约束：temperature 下限 0.05；返回值之和为 1（浮点误差 < 1e-9）
```

**右栏面板协议**：`AppShell` 提供 `PanelHost`，接收 `{ title, children, onClose }`。`ResearchView`、`WikiView` 通过 `usePanel()` 设置右栏内容；面板内容由各 feature 自渲染。宽度 <1280px 时 `PanelHost` 自动变抽屉。

---

## 4. 文件结构与所有权

> **铁律：每个 Agent 只能修改自己名下的目录/文件。** 需要别人改动 → 在交付报告里写明，由 Agent 0 协调。

```
/Users/Vendow/TRAE/
├─ evidence/                       # 截图/录屏（不进仓库）
│  └─ phase-1/agent-a/*.png ...
├─ worktrees/                      # 各 Agent 的 git worktree
└─ concept-orbit/                  # Git 仓库（GitHub 公开）
   ├─ .gitignore
   ├─ README.md                    # 产品简介、运行方式、公开体验链接、截图
   ├─ PRD.md  RULE.md  TECH.md     # 用户原件（只读，不改）
   ├─ doc/                         # 用户课程资料与笔记（只读，不提交公开仓库）
   │  ├─ courses/cs336/lecture_03/ ...
   │  ├─ courses/cs329z/lecture_02/ ...
   │  └─ notes/ ...
   ├─ reference/                   # 参考图（只读，不提交公开仓库）
   ├─ docs/                        # 项目过程文档（Agent 0 维护）
   │  ├─ contracts.md              # 契约摘要
   │  ├─ sessions.md               # Session ID 台账
   │  └─ demo/import-snippet.md    # 演示导入用摘录（温度采样）
   ├─ index.html
   ├─ package.json / package-lock.json
   ├─ tsconfig.json
   ├─ vite.config.ts
   ├─ vitest.config.ts
   ├─ public/favicon.svg
   └─ src/
      ├─ main.tsx  App.tsx                     # 0
      ├─ styles/tokens.css  global.css         # 0
      ├─ contracts/                            # 0（冻结，他人只读）
      │  ├─ types.ts  events.ts  store.ts  ui.ts  seed.ts  index.ts
      ├─ seed/                                 # 0
      │  ├─ cs336.ts  cs329z.ts  concepts.ts  relations.ts  pages.ts  index.ts
      ├─ platform/                             # E
      │  ├─ store/memoryStore.ts  idbStore.ts  seedIfEmpty.ts  StoreProvider.tsx
      │  ├─ backup.ts                          # 导出/导入 JSON（P1）
      │  └─ ids.ts
      ├─ features/
      │  ├─ shell/                             # 0
      │  │  ├─ AppShell.tsx  TopBar.tsx  LeftNav.tsx
      │  │  ├─ PanelHost.tsx  NavigationProvider.tsx  useReturnStack.ts
      │  ├─ research/                          # A
      │  │  ├─ index.ts  ResearchView.tsx  Reader.tsx
      │  │  ├─ SelectionToolbar.tsx  AskBox.tsx
      │  │  ├─ EvidencePanel.tsx  ConceptPreview.tsx
      │  │  ├─ NoteEditor.tsx  useResearchActions.ts
      │  │  └─ __tests__/
      │  ├─ dynamic/                           # C
      │  │  ├─ index.ts  BlockRenderer.tsx
      │  │  ├─ ParagraphBlock.tsx  NoteBlock.tsx  ConceptEmbedBlock.tsx
      │  │  ├─ CompareBlock.tsx  TemperatureExperiment.tsx  ExerciseBlock.tsx
      │  │  ├─ softmax.ts  streamReducer.ts  useBlockStream.ts
      │  │  ├─ localScripts.ts
      │  │  └─ __tests__/
      │  ├─ graph/                             # B
      │  │  ├─ index.ts  LocalGraph.tsx  layout.ts
      │  │  ├─ RelationList.tsx  EdgeEvidence.tsx  useNeighborhood.ts
      │  │  └─ __tests__/
      │  └─ wiki/                              # D
      │     ├─ index.ts  WikiView.tsx  ImportDialog.tsx  ImportPreview.tsx
      │     ├─ ChangePreview.tsx  WikiUpdateBlock.tsx
      │     ├─ changeset.ts  aliasMatch.ts  useMentions.ts
      │     └─ __tests__/
      └─ test/setup.ts  fixtures.ts            # 0
```

**所有权速查**

| 范围 | Owner | 说明 |
|---|---|---|
| 根配置、`docs/`、`src/App.tsx`、`src/main.tsx`、`styles/`、`contracts/`、`seed/`、`features/shell/`、`test/` | Agent 0 | 契约与装配；`PRD.md`、`RULE.md`、`TECH.md`、`doc/`、`reference/` 只读 |
| `features/research/**` | Agent A | 研究页 |
| `features/graph/**` | Agent B | 局部图与关系列表 |
| `features/dynamic/**` | Agent C | 块渲染、事件流、本地脚本 |
| `features/wiki/**` | Agent D | Wiki、导入、ChangeSet |
| `platform/store/**`、`platform/backup.ts`、`platform/ids.ts` | Agent E | 持久化 |

---

## 5. Git 规范

### 5.1 仓库初始化（Agent 0）

```bash
cd /Users/Vendow/TRAE/concept-orbit   # 目录已存在：PRD.md、RULE.md、TECH.md、doc/、reference/
git init -b main
# 写入脚手架、src/、docs/（contracts.md、sessions.md、demo/）
git add -A && git commit -m "chore(bootstrap): 初始化 Vite + React + TS 工程与契约"
gh repo create concept-orbit --public --source=. --remote=origin --push
```

`.gitignore`：`node_modules/`、`dist/`、`coverage/`、`.DS_Store`、`*.local`、`.env*`、`*.log`、`.vite/`、**`doc/`、`reference/`**（第三方课程资料与参考图不进公开仓库）。

### 5.2 分支与 worktree

| 角色 | 分支 | worktree 路径 |
|---|---|---|
| Agent 0（集成） | `main` | `/Users/Vendow/TRAE/concept-orbit` |
| Agent A | `feat/a-research` | `/Users/Vendow/TRAE/worktrees/agent-a` |
| Agent B | `feat/b-graph` | `/Users/Vendow/TRAE/worktrees/agent-b` |
| Agent C | `feat/c-dynamic` | `/Users/Vendow/TRAE/worktrees/agent-c` |
| Agent D | `feat/d-wiki` | `/Users/Vendow/TRAE/worktrees/agent-d` |
| Agent E | `feat/e-store` | `/Users/Vendow/TRAE/worktrees/agent-e` |

创建方式（Agent 0 在 Phase 0 末尾统一建好，避免并发 `git worktree add` 冲突）：

```bash
git worktree add -b feat/a-research /Users/Vendow/TRAE/worktrees/agent-a main
# 其余同理
```

- 只有 Agent 0 向 `main` 提交/推送；worker 只推自己的分支（`git push -u origin feat/a-research`）。
- worker 开工前 `git fetch origin && git rebase origin/main`；交付前再次 rebase。
- 合并由 Agent 0 执行：`git merge --ff-only feat/a-research`（worker 已 rebase，天然线性）。

### 5.3 提交信息

Conventional Commits，scope 用模块名：

```
feat(research): 选区工具条与旁证定位
feat(dynamic): 温度实验块与事件 reducer
feat(graph): 一跳确定性布局与关系筛选
feat(wiki): 导入别名匹配与 ChangeSet 幂等确认
feat(store): IndexedDB 适配器与种子初始化
test(dynamic): 迟到事件不覆盖交互参数
fix(research): 返回后恢复滚动位置
docs(sessions): 记录 Phase 1 各会话 Session ID
```

小步提交，一次提交只做一件事；禁止把 `node_modules`、`dist`、截图、密钥提交进仓库。

### 5.4 标签与发布

| 标签 | 时机 | 含义 |
|---|---|---|
| `v0.1.0` | G1 通过 | 阅读 + 概念 + 一跳图可用 |
| `v0.2.0` | G2 通过 | 对照 + 实验 + 持久化 + 导入更新闭环 |
| `v0.3.0` | G3 通过（功能冻结） | 验收清单通过，可部署 |
| `v1.0.0` | Phase 4 提交版 | 录屏与发帖对应版本 |

### 5.5 证据与 Session 台账

- 每完成一个 TRAE 会话：双击 TRAE 对话复制 Session ID，发给 Agent 0；Agent 0 记入 `docs/sessions.md`：

```md
| Session | 阶段 | Agent | 任务摘要 | Session ID | 积分消耗 | 产出 commit |
|---|---|---|---|---|---|---|
| 1 | Phase 0 | 0 | 脚手架 + 契约 + 种子 | <粘贴> | 420 | abc1234 |
```

- 截图存 `/Users/Vendow/TRAE/evidence/<阶段>/<agent>/<序号>-<说明>.png`（如 `phase-1/agent-a/01-...png`），每会话至少 1 张关键步骤图；最终投稿需 ≥3 张、≥3 个 Session ID。

---

## 6. 开发节奏（阶段制，越快越好）

不按日期排期，按阶段推进；每个阶段以 Gate 为唯一出口，达标立即进入下一阶段，不等钟点、不做无谓等待。官方截止 2026-12-25 只是兜底约束，不写进排期。

### 6.1 阶段与出口条件

| 阶段 | 动作 | 出口条件（Gate） |
|---|---|---|
| **Phase 0 · 准备** | Agent 0：仓库、脚手架、契约、种子、AppShell 空壳、部署冒烟；建好 5 个 worktree；推 GitHub；发首条部署链接 | **G0**：`npm run build` 通过；空壳可公开访问；`docs/contracts.md` 可读；worktree 就绪 |
| **Phase 1 · 并行主任务** | 同时启动 Agent A / B / C / D / E（各自一个 TRAE 会话）；各分支就绪即由 Agent 0 增量合并，不攒到最后 | **G1**：打开研究页，两条引文可打开右栏对应摘录并高亮；点术语出现概念预览；进入一跳图，筛选/点节点切换/点边查看证据/返回恢复阅读位置 |
| **Phase 2 · 闭环集成** | 完成 C 事件流与温度实验、D 导入→Wiki 更新、E IndexedDB 持久化；合并联调 | **G2**：对照块 + 温度实验可交互；滑杆先可用，证据事件后到不重置 0.7；保留到本页刷新后仍在；导入摘录→确认→Wiki 更新 + 局部图新增边→点边回原文；重复确认只写一次 |
| **Phase 3 · 验收冻结** | 修缺陷、键盘/1280×720/错误态/空态；部署正式链接；按 PRD §8 主流程复测；通过即冻结功能 | **G3**：PRD §8 复测清单全部通过；公网构建无密钥、未登录可走通；截图与 Session ID ≥3 |
| **Phase 4 · 录屏投稿** | 只修阻断缺陷；录 2–3 分钟演示；写作品帖草稿；核对所有链接；打 `v1.0.0` 并提交 | **G4**：录屏可播放；帖文含学校/专业/简介/体验地址/视频/截图/Session ID；帖子公开可见且链接可打开 |

**节奏原则**

- **能并行就并行**：Phase 1 五路同时开工；谁先达到 G1 相关项，Agent 0 就先合并谁，不等其他人。
- **能提前就提前**：Phase 1 内若某 worker 已提前完成 Phase 2 的任务（如 E 的 IDB、C 的事件流），直接提前验收，不按阶段人为阻塞。
- **卡住就降级**：任一项在一个会话内没有进展，立即按 §9 降级，不反复重试。

### 6.2 集成触发（事件驱动，不设固定时刻）

- 任一 worker 分支达到可验收状态 → 通知 Agent 0 立即开集成会话：rebase 检查 → `typecheck + test + build` → 按 §7.3 对应联调用例验收 → ff-only 合并 → 更新 `docs/sessions.md` 与预览链接。
- 需要契约变更或跨模块联调 → worker 在交付报告里提出，Agent 0 在最近一次集成中处理并通知全员 rebase。
- Agent 0 每次集成只处理当前就绪的部分，不等待未完成分支。

### 6.3 积分策略（不设上限）

- 积分充足，**不设单 Agent 上限、不设总额上限**，也不因积分提前收尾；PRD 的 3000 预算与本手册原 2000 分配一并作废。
- 各 Agent 以完成验收项为唯一目标，不做无意义的反复重试即可；P1 是否做只看时间与 G3 是否通过，不看积分。
- 每次会话结束在交付报告与 `docs/sessions.md` 记录大致消耗，仅用于复盘与投稿说明，不构成限制。

---

## 7. Agent 并行开发与联调规则

### 7.1 并行原则

1. **契约先行**：Agent 0 先提交 `contracts/`、`MemoryStore`、种子数据和 `AppShell` 空壳，worker 才能开工。worker 只读 `contracts/`，不得修改。
2. **目录隔离**：按 §4 所有权，禁止跨目录修改；禁止在别人目录里建临时文件。
3. **单向依赖**：见 §2；feature 之间只通过 `index.ts` 导出与 `contracts/ui.ts` 回调通信。
4. **默认用 MemoryStore 开发和测试**：worker 不依赖 Agent E 的进度；`StoreProvider` 在 `seedIfEmpty` 完成前使用内存实现，IDB 就绪后自动切换（Agent 0 在 App 中装配）。
5. **不新增依赖**：需要时向 Agent 0 申请，由 Agent 0 在 `main` 安装并通知 rebase。
6. **不联网、不读密钥**：P0 运行时不发网络请求；构建产物不得含任何密钥或 `.env`。
7. **中文文案**：界面、提示、错误信息用中文；代码标识符用英文。
8. **自测通过才交付**：`npm run typecheck && npm run test && npm run build` 必须全绿；至少覆盖自己模块的关键单测。

### 7.2 交付报告格式（每个 worker 结束时必须输出）

```
Agent：A（研究页）
分支：feat/a-research，commit：<hash>
改动文件：<列表>
完成内容：<3–5 条，对应任务清单>
未完成 / 已知问题：<列表>
契约变更请求：<无 / 具体字段与原因>
测试结果：typecheck ✅ test ✅ (N passed) build ✅
手工验收：<逐条打勾的验收项>
截图路径：/Users/Vendow/TRAE/evidence/phase-1/agent-a/...
Session ID：<提醒用户双击 TRAE 对话复制并告知 Agent 0>
积分消耗：<大致>
```

### 7.3 合并与联调

- **合并顺序**（按就绪程度，推荐）：`E → B → C → A → D`。每次合并前 Agent 0 先 rebase 检查、跑全量检查；冲突由 Agent 0 解决，语义冲突退回 owner 在分支上修。
- **联调用例（Agent 0 在 `main` 上逐条验证）**：
  1. 选中 CS336 Attention 段落 → 点「用其他来源对照」→ 出现对照块；两行引文点击打开右栏对应摘录并高亮；关闭旁证回到原阅读位置。
  2. 点「试一下温度」→ 实验块出现；在 `block.update`（证据）到达前把温度拖到 0.7；证据到达后仍显示 0.7；打开旁证再返回仍为 0.7。
  3. 点「保留到本页」→ 刷新页面 → 实验块仍在且参数 0.7，可继续拖动。
  4. 导入 `docs/demo/import-snippet.md` → 预览提示已有概念「温度采样」→ 确认更新 → Wiki 出现新增内容与证据；局部图出现新边；点边跳到新摘录；同一变更重复确认不重复写入。
  5. 取消一次生成 → 之后到达的旧事件不改变当前草稿或已保存块。
  6. 1280×720 下右栏变抽屉，Esc 关闭；键盘可 Tab 到资料、引用、图节点并用 Enter 打开。
  7. 无痕窗口打开公开链接，未登录可完成 1–4 全流程；构建产物搜索无 `apiKey` / `token` / `secret`。
- **阻塞处理**：某模块在 Phase 2 集成时仍未跑通 → 立即触发 §9 降级，不等待、不重做。
- **联调负责人**：Agent 0；跨模块问题在集成会话里定位到具体 feature，再让对应 Agent 在分支修复。

### 7.4 质量红线

- 无严重阻断性 Bug；所有按钮有反馈；错误态不白屏。
- 刷新后持久块与参数可恢复；`block.update` 绝不重置交互值。
- 未登录可用；无网络依赖；首屏 < 3 秒（本地预览）。
- 所有引文 `evidenceId` 必须能解析到 `Source.segments`；缺失时显示「补充来源」提示，不崩溃。
- 演示路径上不出现「本地示例」以外的虚假声明；模型未接入就不得标「实时模型」。

---

## 8. 各 Agent 的 Prompt（复制即用）

> 使用方式：每个 Prompt 开一个新的 TRAE 会话，把对应代码块整体粘贴。所有 Agent 开工前都先读 `PRD.md`、`TECH.md`、`docs/contracts.md`。若 Node 找不到，先执行 `export PATH="$HOME/.local/bin:$PATH"`。

### 8.1 Agent 0 · Phase 0 启动 Prompt

```text
你是「知引 Concept Orbit」项目的 Agent 0（平台与集成），本次是赛事留证的 Session 1（Phase 0）。目标：尽快完成工程脚手架、契约冻结、种子资料、空壳页面与部署冒烟，为 5 个并行 Agent 建好 worktree，达到 G0 即收尾，不展开业务功能。

先读：/Users/Vendow/TRAE/concept-orbit/PRD.md、TECH.md、RULE.md。种子笔记在 /Users/Vendow/TRAE/concept-orbit/doc/courses/（cs336/lecture_03、cs329z/lecture_02，另有 doc/notes/）；如果找不到对应课程内容，立即停下告诉我，不要编造原文。

环境：Node v22.24.0 与 npm 已在 ~/.local/bin；gh 已登录 Vendow-ZQ；git 可用。

任务（按顺序，全部在 /Users/Vendow/TRAE/concept-orbit 完成）：
1. git init -b main（目录已有 PRD.md、RULE.md、TECH.md、doc/、reference/，不要移动或改写它们）；写 .gitignore（node_modules、dist、coverage、.DS_Store、*.local、.env*、*.log、.vite、doc/、reference/）。
2. 用 Vite React-TS 模板初始化项目（index.html、package.json、tsconfig、vite.config.ts 设 base:'./'），安装依赖：idb；devDeps：vitest jsdom @testing-library/react @testing-library/user-event @testing-library/jest-dom fake-indexeddb。配置 npm scripts：dev/build/preview/typecheck/test/test:watch，vitest.config.ts（jsdom + src/test/setup.ts）。
3. 按 TECH.md §3 落地 src/contracts/（types.ts、events.ts、store.ts、ui.ts、seed.ts、index.ts），并写 docs/contracts.md 摘要；实现 MemoryStore（src/platform/store/memoryStore.ts）与 seedIfEmpty 骨架（IDB 适配器留给 Agent E）；写 src/test/fixtures.ts 的最小测试夹具。
4. 从 /Users/Vendow/TRAE/concept-orbit/doc/courses/ 提取原创短摘录（只取短片段并标注出处，不整段复制），生成 src/seed/（cs336.ts、cs329z.ts、concepts.ts、relations.ts、pages.ts、index.ts），至少包含：
   - 概念 Softmax、Attention、温度采样，以及概念间关系（带 evidenceIds）；
   - 种子研究页「Softmax 在哪里用」，含两条可点击引文（CS336 Attention 对 key 位置归一化；CS329Z 生成采样对候选 token 归一化）、一个概念嵌入块；
   - 足够的短摘录支撑对照块两行引文；每条 Evidence.quote 必须是对应 segment.text 的连续子串。
   - 同时写 docs/demo/import-snippet.md：一段关于温度采样的新摘录（用于演示导入）。
5. 按 TECH.md §1.4 写 styles/tokens.css、global.css；实现 AppShell 空壳（TopBar、LeftNav、三栏/抽屉布局、PanelHost、NavigationProvider、useReturnStack）与 App.tsx 路由骨架（#/research/:id、#/concept/:id、#/sources），页面先用占位组件，保证 npm run dev 可打开。
6. 写 README.md（产品简介、运行方式、目录说明、待填公开体验链接）。
7. 提交并推送：git add -A && git commit && gh repo create concept-orbit --public --source=. --remote=origin --push。
8. 创建 worktree：/Users/Vendow/TRAE/worktrees/agent-a|b|c|d|e，对应分支 feat/a-research、feat/b-graph、feat/c-dynamic、feat/d-wiki、feat/e-store，全部基于 main。
9. 执行 npm run typecheck && npm run test && npm run build，确认全绿；按 TECH.md 的部署方式尝试把 dist 部署出公开链接（TRAE 插件市场一键部署；若暂不可用，记录原因，先用 npm run preview 冒烟）。
10. 在 docs/sessions.md 建台账表并写入本次 Session 记录（Session ID 提醒我双击 TRAE 对话复制后补上）。

约束：不写业务功能（留给 A–D）；不新增 TECH.md 之外的依赖；不提交密钥；不改 PRD.md、RULE.md、TECH.md、doc/、reference/ 原件，不把 doc/ 与 reference/ 提交进仓库。

交付报告按 TECH.md §7.2 格式输出，并额外给出：公开链接（或冒烟结果）、worktree 列表、给 A–E 的开工提示。
```

### 8.2 Agent A · 研究页 Prompt

```text
你是 Agent A（研究页），负责「知引 Concept Orbit」的研究页阅读与查证体验。工作目录：/Users/Vendow/TRAE/worktrees/agent-a，分支 feat/a-research（先 git fetch origin && git rebase origin/main）。

必读：PRD.md（§1、§3、§3.1、§4、§8）、TECH.md（§2、§3、§4、§7）、docs/contracts.md、src/contracts/*。你只能修改 src/features/research/**。

任务：
1. ResearchView：三栏中的正文区，阅读宽度 740–880px（用 --reading-width），按 page.blocks 顺序渲染；已保存块交给 features/dynamic 的 BlockRenderer（通过其 index.ts 导入），页面自身负责：正文段落/摘录、选区工具条、页底提问框、本轮资料 chips、右侧 EvidencePanel 与 ConceptPreview 的挂载。
2. Reader + SelectionToolbar：选中正文文字后出现「解释」「用其他来源对照」；页底 AskBox 可输入问题，显示当前段落与选中的资料（本轮资料来自 SessionState.selectedSourceIds，可逐枚移除，切换只影响下一次操作）。选中资料变化写回 store.putSession。
3. 生成动作接入 features/dynamic 的 useBlockStream：点「用其他来源对照」或「试一下温度」/同义请求时，用 localScripts 的 GenerationSource 启动事件流，在正文当前段落下方渲染运行中块；展示「本地示例」徽标；支持取消（取消后旧事件不得影响草稿）。运行中块点「保留到本页」时，把参数/证据/说明转成持久 Block 写入 store.putPage，并清掉运行态。
4. EvidencePanel：通过 NavigationApi.openEvidence 打开，显示来源标题、课程版本、摘录高亮、原文位置（段落 label），提供「返回正文」。引用点击必须定位到对应 Evidence 与 Segment；找不到时显示「来源缺失，请补充」而不崩溃。
5. ConceptPreview：点击正文术语或概念嵌入块，右栏显示概念摘要（Wiki summary + sections），可展开一跳局部图（使用 features/graph 的 LocalGraph 与 RelationList，传入 conceptId 与 onOpenConcept/onOpenEvidence），可切换「摘要 / 关系 / 在哪用过」。切换时保留正文滚动位置与实验参数。
6. 返回记录：页面内记录滚动位置与选中块；配合 NavigationProvider 的返回栈，goBack 后恢复。切换研究页/概念页/资料页不丢失本轮资料选择。
7. 错误态与空态：无引文、无概念、加载中、存储失败各有提示；所有交互可键盘操作（按钮可聚焦、Enter 触发）。
8. 单测：至少覆盖选区动作参数、引用定位失败降级、保留到本页调用 store、本轮资料移除只影响下一问。

验收：
- 打开种子研究页，能看到两条引文；点击各自打开右栏对应摘录并高亮；关闭右栏回到原阅读位置。
- 点击术语「Softmax」出现概念摘要，展开局部图；切换标签不重置正文位置。
- 触发「用其他来源对照」出现对照块与温度实验入口（具体块 UI 由 C 提供）；「本地示例」徽标可见。
- 「保留到本页」后刷新页面，持久块仍在（依赖 E 的 StoreProvider，开发时先用 MemoryStore 验证逻辑）。
- npm run typecheck && npm run test && npm run build 全绿。

约束：不改 contracts、不改别人目录、不新增依赖；不实现对照/实验/图的内部逻辑（用 C/B 的导出）；不改 App.tsx（需要装配改动写进交付报告）。不设积分上限，以完成验收为准；结束时报告大致消耗。

交付报告按 TECH.md §7.2 输出，附关键截图路径与 Session ID 提醒。
```

### 8.3 Agent B · 图谱 Prompt

```text
你是 Agent B（知识图谱），负责「知引 Concept Orbit」的一跳局部图与关系列表。工作目录：/Users/Vendow/TRAE/worktrees/agent-b，分支 feat/b-graph（先 git fetch origin && git rebase origin/main）。

必读：PRD.md（§2.2、§3.4、§8）、TECH.md（§2、§3、§4、§7）、docs/contracts.md、src/contracts/*。你只能修改 src/features/graph/**。

任务：
1. useNeighborhood(conceptId)：从 store 读取 concepts 与 relations，计算一跳邻居；关系方向语义：prereq 从基础指向依赖它的概念，applies 从概念指向使用它的方法，related 无向。返回 { center, nodes, edges }，并提供「全部 / 前置 / 应用 / 相关」筛选（筛选只隐藏元素，不改变坐标）。
2. layout.ts：确定性 SVG 布局（不引入 d3）。以中心为原点，按关系类别分区/分层摆放起点与方向；节点数 5–8 个时清晰可读，超过时在列表中继续展示。导出纯函数便于单测。
3. LocalGraph.tsx：SVG 渲染节点与边，带箭头（related 无箭头）、按关系类别着色（用 tokens 变量或类别色常量）、选中态描边；支持适应视图与平移缩放（滚轮/按钮，键盘可聚焦节点）；悬停或键盘聚焦高亮相邻边；节点可点击/Enter 切换焦点到目标概念并调用 onOpenConcept；「返回」恢复此前焦点与筛选。
4. EdgeEvidence.tsx：点击边显示一行关系解释（manualReason 或由 kind 生成的中文说明）与来源引用；点引用调用 onOpenEvidence 跳转；无证据时提示。手动关系显示记录者理由。
5. RelationList.tsx：与图共用同一份 nodes/edges 数据，按「前置 / 应用 / 相关 / 在哪用过」分组；「在哪用过」按引用该概念的 evidence/页面反查；每项可点击打开概念或证据。确认新增关系后列表与图同步可见（监听 store 变化事件重新查询）。
6. 单测：邻居计算与方向、筛选不改变坐标、布局确定性（同输入同输出）、重复关系只出现一次、边证据缺失降级。

验收：
- 从 Softmax 概念打开局部图：5–8 个节点清晰；切换筛选节点与列表一致；点节点切换中心并能返回；点边查看证据并跳回摘录；「在哪用过」能定位到 CS336/CS329Z 的引用。
- 键盘可 Tab 聚焦节点、Enter 打开、Esc 关闭旁证；1280×720 下可读。
- npm run typecheck && npm run test && npm run build 全绿。

约束：不改 contracts、不改别人目录、不新增依赖；不写页面级布局（只导出 LocalGraph、RelationList、EdgeEvidence）；不实现 Wiki 内容。不设积分上限，以完成验收为准；结束时报告大致消耗。

交付报告按 TECH.md §7.2 输出，附局部图截图路径与 Session ID 提醒。
```

### 8.4 Agent C · 动态组件 Prompt

```text
你是 Agent C（动态 UI 组件），负责「知引 Concept Orbit」的块渲染、事件协议与本地生成脚本。工作目录：/Users/Vendow/TRAE/worktrees/agent-c，分支 feat/c-dynamic（先 git fetch origin && git rebase origin/main）。

必读：PRD.md（§2.1、§3.2、§8）、TECH.md（§3.2、§3.4、§4、§7）、docs/contracts.md、src/contracts/*。你只能修改 src/features/dynamic/**。

任务：
1. softmax.ts：纯函数 softmax(logits, temperature)，温度下限 0.05，返回概率和为 1；带单测（含极端温度与浮点误差）。
2. streamReducer.ts：严格按 TECH.md §3.2 规则实现 reduceBlockEvent / startRequest / cancelRequest，导出 UPDATABLE_FIELDS；单测覆盖：正常序列、乱序 seq、重复 add、未知 blockId 的 update、取消后迟到事件、update 不得覆盖 params/temperature。
3. useBlockStream：封装 StreamState，提供 start(source, action, ctx)、cancel()、setTemperature(blockId, value)、interactions、blocks、error；模拟增量到达（先 block.add，600–1200ms 后 block.update 带 evidenceIds，再 run.done）；块在 add 后即可操作。
4. localScripts.ts：P0 唯一 GenerationSource，支持 action：explain（短文字）、compare（两列对照：Attention 对候选 key 位置归一化 / 生成采样对候选 token 归一化，每行带 evidenceIds）、experiment（softmax.temperature，logits [2,1,0]，初始温度 1）、wikiUpdate 留给 D 但导出可复用的 evidenceId 解析工具。证据 ID 只能引用本轮 selectedEvidenceIds；缺失时在 update 里不写入并在 UI 提示「补充来源」。
5. BlockRenderer 与块组件（导出符合 contracts/ui.ts 的 BlockRendererProps）：
   - ParagraphBlock / NoteBlock（可编辑，失焦或 Enter 提交调用 onEditText）/ ConceptEmbedBlock（点击调用 onOpenConcept）。
   - CompareBlock：两列要点 + 每行出处标记，点出处调用 onOpenEvidence；支持「保留到本页」（onKeep 传当前证据与说明）。
   - TemperatureExperiment：固定 logits 与温度滑杆（range 0.05–2.0，step 0.05，原生 input[type=range]，键盘可用），实时显示每个 token 概率与概率条；滑杆值经 onInteractionChange 写入交互态；显示「本地示例」徽标与来源；「保留到本页」时把当前温度与观察传给 onKeep；参数显示保留 1–2 位小数。
   - ExerciseBlock（P1 占位即可，可渲染题目与提交回调，不做完整功能）。
6. 样式只用 tokens 变量；暖白纸面、青蓝强调；实验块可在正文中原位宽展；对比度符合可读性。
7. 单测：softmax、reducer、温度实验在 update 前后保留 0.7、CompareBlock 引文点击回调。

验收：
- 用测试夹具渲染 BlockRenderer：对照块两行引文点击触发 onOpenEvidence；实验块滑杆拖动即时更新概率；模拟 block.add 后改温度到 0.7，再投递 block.update，温度仍为 0.7；点「保留到本页」onKeep 收到 temperature=0.7。
- 取消请求后旧事件不改 state。
- npm run typecheck && npm run test && npm run build 全绿。

约束：不改 contracts、不改别人目录、不新增依赖；不直接读写 IndexedDB（持久化由 A 页面调用 store 完成）；不实现图谱与 Wiki 页面。不设积分上限，以完成验收为准；结束时报告大致消耗。

交付报告按 TECH.md §7.2 输出，附实验块截图路径与 Session ID 提醒。
```

### 8.5 Agent D · Wiki 与导入 Prompt

```text
你是 Agent D（Wiki 与导入），负责「知引 Concept Orbit」的概念页、资料导入、别名匹配与 ChangeSet。工作目录：/Users/Vendow/TRAE/worktrees/agent-d，分支 feat/d-wiki（先 git fetch origin && git rebase origin/main）。

必读：PRD.md（§2、§3.3、§4、§8）、TECH.md（§3、§4、§7）、docs/contracts.md、src/contracts/*。你只能修改 src/features/wiki/**。

任务：
1. aliasMatch.ts：纯函数，输入导入文本/标题与已有 concepts，匹配名称与别名（大小写、空白、全半角归一化）；返回候选（精确/别名/未匹配）与文本中的提及位置；单测覆盖。
2. ImportDialog：可拖入 Markdown 或粘贴摘录，填写标题、来源链接、可选章节/页码；保存后写入 Source 与 SourceSegment（store.putSource），打开 ImportPreview。
3. ImportPreview：展示识别到的已有概念（如「温度采样」）、可创建新概念、可关联到概念；提示已有词的提及；每条关系必须用户确认才写入（不得自动成为知识关系）；取消时保留已导入原文供处理。
4. WikiView：概念页展示 summary、sections、别名、来源证据；「查看关系」展开 LocalGraph + RelationList（从 features/graph 导入，传 conceptId、onOpenConcept、onOpenEvidence）；「在哪用过」列表可点回原文；支持编辑自己的解释（写回 Wiki 并标 updatedBy:'user'）。
5. ChangePreview + changeset.ts：展示 Wiki 正文、证据和关系的更新预览（对比已有解释与拟新增内容），可逐条编辑、采纳或关闭；确认时构造 ChangeSet 并调用 store.commitChangeSet 原子提交（revision+1、新证据、新关系、status=confirmed）；同一条变更重复确认只写一次（idempotencyKey）；失败保留预览可重试；确认后同步 Wiki 页、关系列表与局部图（监听 store 变化）。
6. WikiUpdateBlock：在导入/问答后展示「更新概念」入口，点击调用 NavigationApi.openChangePreview 或页内预览；运行态/预览态分明，只有确认才写入。
7. 单测：别名匹配、ChangeSet 幂等（连续两次 confirm 第二次 applied=false 且 revision 只 +1）、取消保留原文、重复关系去重。

验收：
- 打开「温度采样」概念页，看到种子 Wiki 与来源；展开局部图。
- 导入 docs/demo/import-snippet.md：出现已有概念「温度采样」提示；确认后 Wiki 出现新增段落与证据、局部图出现新边；点边跳回新摘录；再次确认同一变更不重复写入；刷新后仍在（依赖 E 的 StoreProvider，开发时先用 MemoryStore 验证）。
- 取消导入后，原文仍可在资料中看到；Wiki 未变。
- npm run typecheck && npm run test && npm run build 全绿。

约束：不改 contracts、不改别人目录、不新增依赖；不写研究页阅读与动态块内部实现；不直接操作 IndexedDB（只用 Store 接口）。不设积分上限，以完成验收为准；结束时报告大致消耗。

交付报告按 TECH.md §7.2 输出，附导入预览/变更预览截图路径与 Session ID 提醒。
```

### 8.6 Agent E · 存储与持久化 Prompt

```text
你是 Agent E（存储与持久化），负责「知引 Concept Orbit」的 IndexedDB 适配器与种子初始化。工作目录：/Users/Vendow/TRAE/worktrees/agent-e，分支 feat/e-store（先 git fetch origin && git rebase origin/main）。

必读：PRD.md（§5、§8）、TECH.md（§3.3、§4、§7）、docs/contracts.md、src/contracts/store.ts。你只能修改 src/platform/store/**、src/platform/backup.ts、src/platform/ids.ts。

任务：
1. idbStore.ts：基于 idb 实现 Store 接口。数据库名 zhiyin，版本 1，object stores：pages、concepts、relations、sources、evidences、changeSets、attempts、session；按主键读写。commitChangeSet 必须在同一 readwrite 事务内：检查 changeSet 状态，若已 confirmed 返回 {applied:false}；否则写 concept、evidence、relations、changeSet（confirmed + confirmedAt），返回 {applied:true}。
2. memoryStore.ts：与 IDB 行为一致的实现（如果 Agent 0 已提供骨架，补齐 commitChangeSet 幂等与 clearAll）；供测试与降级使用。
3. seedIfEmpty.ts：库为空（无 pages 且无 concepts）时写入 SeedBundle 并建立 session；非空时不覆盖用户数据。提供 resetDemo()（clearAll + seedIfEmpty）仅调试用。
4. StoreProvider.tsx：初始化 IDB（失败自动降级 MemoryStore 并在界面提示）；提供 useStore() 与 useStoreQuery(fn, deps)（监听 zhiyin:store-changed 重新查询）；导出 storeReady 状态。
5. backup.ts：导出/导入全部数据为 JSON（P1 可选，时间不够可只做导出函数与单测，不做 UI）。
6. 单测（用 fake-indexeddb）：CRUD、种子幂等（重复 init 不重复写）、commitChangeSet 幂等与 revision 只 +1、clearAll、session 保存。

验收：
- 在 Node 测试中全部通过；在浏览器 dev 下刷新页面，putPage 后的页面、概念、关系、证据、变更集仍在；清空 IndexedDB 后重新打开自动恢复种子。
- npm run typecheck && npm run test && npm run build 全绿。

约束：不改 contracts、不改 App.tsx（需要装配改动写进交付报告）、不新增依赖（idb 已装）、不改别人目录。不设积分上限，以完成验收为准；结束时报告大致消耗。

交付报告按 TECH.md §7.2 输出，附测试输出与 Session ID 提醒。
```

### 8.7 Agent 0 · 集成、验收与投稿 Prompt

```text
你是「知引 Concept Orbit」项目的 Agent 0（集成与发布）。本次是集成会话：合并各 worker 分支、跑全量检查、按联调用例验收、部署公开链接、更新台账。工作目录：/Users/Vendow/TRAE/concept-orbit，分支 main。

先读：PRD.md §8、TECH.md §5.5/§6/§7.3/§9、docs/sessions.md、各 worker 的交付报告。

步骤：
1. git fetch origin；检查 feat/a-research、feat/b-graph、feat/c-dynamic、feat/d-wiki、feat/e-store 是否已 rebase 到 origin/main；按 E → B → C → A → D 顺序 git merge --ff-only；冲突先尝试在集成分支解决，语义冲突记录并退回对应 owner。
2. 检查跨目录改动：git diff --name-only 确认每个分支只改了自己名下目录；发现越界改动指出并回退。
3. 跑 npm ci（如有 lock 变化）&& npm run typecheck && npm run test && npm run build；全绿后本地 npm run preview 冒烟。
4. 按 TECH.md §7.3 联调用例 1–7 在浏览器逐条验证（1280×720 与 1440×900 各过一遍），记录通过/失败与截图到 /Users/Vendow/TRAE/evidence/<阶段>/integration/。
5. 部署 dist 到公开链接（TRAE 插件市场一键部署；失败则 GitHub Pages 备选），用无痕窗口验证未登录可完成主流程，搜索构建产物确认无密钥。
6. 更新 docs/sessions.md（补 Session ID、积分、commit）、README.md（公开链接、截图、运行方式）；打标签（Gate1 v0.1.0 / Gate2 v0.2.0 / 冻结 v0.3.0 / 提交 v1.0.0）；git push origin main --tags。
7. 输出本次集成报告：合并的 commit、检查结果、联调用例逐条结论、公开链接、剩余风险与下一步。

约束：不直接改 worker 目录（问题退回 owner）；不提交密钥；不跳过失败检查硬合并。不设积分上限，以完成验收为准；结束时报告大致消耗。
```

---

## 9. 风险与降级顺序

按以下顺序砍功能，**绝不砍主流程**（打开研究页 → 引文查证 → 对照 + 温度实验 → 保留到本页 → 刷新恢复）：

1. P1 全部：实时模型、练习、二跳图、力导向布局、第二种实验模板、JSON 备份 UI、截图粘贴。
2. 图谱扩展：只保留一跳图、点节点、点边查证；筛选项可减为「全部/前置/应用/相关」中的全部与相关。
3. 导入简化：只支持粘贴摘录 + 确认更新到已有概念（不做新概念创建、不做拖拽）。
4. 笔记编辑与个人解释编辑可后置。
5. 若进入 Phase 2 集成时持久化仍未通过：先保 MemoryStore + 单页不刷新演示，同时把 IndexedDB 修复列为最高优先级（评分要求刷新恢复，不能放弃）。

**其他风险**

- 种子笔记缺失：Agent 0 停下询问用户，不编造原文；不得直接复制课程原文大段内容，只用短摘录并标注出处。
- 部署平台限制：静态产物 + hash 路由，任何静态托管都能跑；主方案失败立即切 GitHub Pages。
- 范围失控：不设积分上限，但以 Gate 为准；发现任务膨胀或时间吃紧时立即按上述顺序砍功能，保主流程。
- 契约冲突：以 `docs/contracts.md` 为准，Agent 0 统一改，worker rebase 后继续。

---

## 10. 投稿技术核对清单（Phase 4）

- [ ] 公开体验链接可在无痕窗口打开，未登录走完主流程（部署产物来自 `v1.0.0`）。
- [ ] 仓库公开：`https://github.com/Vendow-ZQ/concept-orbit`，README 含简介、运行方式、体验链接、截图。
- [ ] 构建产物与仓库无任何密钥、无 `.env`。
- [ ] 演示录屏 1–5 分钟（建议 2–3 分钟，按 PRD §8 脚本），可放 Bilibili/抖音公开链接。
- [ ] 关键开发步骤截图 ≥ 3 张（放 `/Users/Vendow/TRAE/evidence/`，发帖上传）。
- [ ] 关键任务 Session ID ≥ 3 个（`docs/sessions.md`）。
- [ ] 发帖：类别「TRAE 大学生创造力大赛专区」、标签「学习科研」、标题「学习科研｜知引 Concept Orbit」、注明学校与专业、正文含产品简介、体验地址、演示视频、TRAE 实践过程。
- [ ] 资格：个人参赛、全日制在校且毕业不早于 2027-01-16、已入官方飞书群、学生认证完成、TRAE 与社区同一手机号。
