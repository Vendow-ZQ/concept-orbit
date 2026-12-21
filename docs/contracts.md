# 知引 Concept Orbit · 契约摘要（Phase 0 冻结）

> 对应源码：`src/contracts/`。本文件与源码不一致时以本文件为准，由 Agent 0 统一修改并通知全员 rebase。
> Worker 发现契约不够用：**停止编码，在交付报告里写「契约变更请求」**。

## 1. 依赖方向（单向）

```
contracts  ←  platform（只依赖 contracts）
contracts  ←  dynamic / graph（只依赖 contracts 与 platform 只读 hook）
contracts + dynamic + graph  ←  research
contracts + graph  ←  wiki
shell / App  ← 只做装配，可依赖所有 feature 的 index.ts
```

- `contracts` 不依赖任何 feature / platform。
- feature 之间只通过各自 `index.ts` 导出与 `contracts/ui.ts` 回调通信，禁止直接引用内部文件。
- 每个 Agent 只改自己名下目录（见 TECH.md §4）；根配置、`src/App.tsx`、`src/main.tsx`、`styles/`、`contracts/`、`seed/`、`features/shell/`、`test/` 属于 Agent 0。

## 2. 数据模型（`src/contracts/types.ts`）

完整字段以 `types.ts` 为准，要点：

| 类型 | 说明 |
|---|---|
| `Source` / `SourceSegment` | 原始资料与可定位短摘录；`SourceSegment.id` 稳定，`text` 为短摘录 |
| `Evidence` | `quote` 必须是所属 `segment.text` 的**连续子串**；保存时核对可解析 |
| `Concept` / `WikiDoc` | 名称、别名与 Wiki；`wiki.revision` 每次确认更新 +1，`updatedBy` 为 `seed \| user \| model` |
| `Relation` | `prereq`: from(基础) → to(依赖它的概念)；`applies`: from(概念) → to(使用它的方法)；`related`: 无向。边携带 `evidenceIds` 或 `manualReason`，`origin` 为 `seed \| user` |
| `Block` | 联合类型：`paragraph` / `compare` / `experiment` / `exercise` / `note` / `conceptEmbed`；`ResearchPage.blocks` 顺序即渲染顺序 |
| `ExperimentParams` | `template: 'softmax.temperature'`，`logits: number[]`，`temperature > 0` |
| `ChangeSet` | `status: pending \| confirmed \| discarded`；`idempotencyKey` 保证重复确认只写一次 |
| `SessionState` | `activePageId`、`activeConceptId?`、`selectedSourceIds`（本轮资料）、`savedAt` |

## 3. 事件协议（`src/contracts/events.ts`）

```ts
type BlockEvent =
  | { requestId; seq; type: 'block.add'; blockId; kind: BlockKind; props }
  | { requestId; seq; type: 'block.update'; blockId; patch }
  | { requestId; seq; type: 'run.done' }
  | { requestId; seq; type: 'run.error'; message };
```

`StreamState`：`activeRequestId`、`lastSeq`、`cancelledRequestIds`、`blocks: Record<Id, RuntimeBlock>`、`error`、`dropped`（被丢弃的非法/过期事件计数，Phase 0 新增字段）。

导出函数：

- `createStreamState(): StreamState`（空状态）
- `startRequest(state, requestId)`：切换新请求，重置 `lastSeq`、`blocks`、`error`；旧活跃请求自动进入 `cancelledRequestIds`
- `cancelRequest(state, requestId)`：加入 `cancelledRequestIds`，若是当前请求则清空 `activeRequestId`；已有块保留
- `reduceBlockEvent(state, event)`：所有事件唯一入口
- `validateBlockProps(kind, props)`：`block.add` 必填 props 校验
- `extractEvidenceIds(value)`：过滤非字符串的 evidenceId 数组
- `UPDATABLE_FIELDS`：`block.update` 字段白名单

**reducer 规则**

1. `event.requestId !== state.activeRequestId` 或请求在 `cancelledRequestIds` 中 → 丢弃（`dropped + 1`）。
2. `event.seq <= state.lastSeq` → 丢弃（乱序/重复）。
3. `block.add`：校验 `kind` 与必填 props；通过才创建 `RuntimeBlock`（`status: 'streaming'`）；同一 `blockId` 重复 add 忽略并计入 `dropped`。
4. `block.update`：`blockId` 不存在 → 丢弃并计入 `dropped`；仅合并 `UPDATABLE_FIELDS[kind]` 中的字段；`evidenceIds` 合并进 `RuntimeBlock.evidenceIds`；**绝不覆盖交互值**。
5. `run.done`：所有块 `status = 'done'`，`activeRequestId = null`。
6. `run.error`：写入 `error`，已有块保持可用。
7. 取消后旧请求的 `block.add/update` 不得改动任何草稿或已保存块。

**`UPDATABLE_FIELDS` 白名单**

| BlockKind | 可更新字段 |
|---|---|
| `paragraph` | `text`, `caption`, `evidenceIds` |
| `note` | `text`, `caption`, `evidenceIds` |
| `conceptEmbed` | `caption`, `evidenceIds` |
| `compare` | `title`, `columns`, `rows`, `caption`, `evidenceIds` |
| `experiment` | `title`, `observation`, `caption`, `evidenceIds` |
| `exercise` | `question`, `explanation`, `caption`, `evidenceIds` |

`params` / `logits` / `initialTemperature` / `temperature` / `id` / `kind` / `answer` 永不在白名单内。用户交互值（温度滑杆）由 `InteractionState` 按 `blockId` 独立保存。

**生成数据来源**：`GenerationSource.run(action, ctx)` 返回 `AsyncIterable<BlockEvent>`；`origin` 为 `'local' | 'model'`（UI 徽标：`本地示例` / `实时模型`）。P0 唯一实现由 Agent C 放在 `src/features/dynamic/localScripts.ts`。

## 4. 存储接口（`src/contracts/store.ts`）

`Store` 接口完整签名见源码，要点：

- CRUD：pages、concepts、relations、sources、evidences、changeSets、attempts、session。
- `commitChangeSet(cs, nextConcept, newEvidence, newRelations)`：若 `cs.status === 'confirmed'` 或同 `id` / 同 `idempotencyKey` 已有 confirmed 记录 → 返回 `{ applied: false }`；否则在同一事务内写 concept（`revision` 至少 +1）、evidence、relations、changeSet（`status: 'confirmed'` + `confirmedAt`），返回 `{ applied: true }`。
- `clearAll()`：仅调试/测试/重置演示用。
- 所有写操作成功后发出 `window.dispatchEvent(new CustomEvent(STORE_CHANGED_EVENT))`，常量 `STORE_CHANGED_EVENT = 'zhiyin:store-changed'` 由 `store.ts` 导出。
- `MemoryStore` 已实现（`src/platform/store/memoryStore.ts`）；`IdbStore`、`StoreProvider`、`backup.ts` 由 Agent E 在 `feat/e-store` 补齐。
- `seedIfEmpty(store, seed)` 与 `resetDemo(store, seed)` 已提供骨架（`src/platform/store/seedIfEmpty.ts`）：仅当无 pages 且无 concepts 时写入种子并建立 session。

## 5. UI 契约（`src/contracts/ui.ts`）

- `NavigationApi`：`openResearch(pageId)`、`openConcept(conceptId)`、`openSources()`、`openEvidence(evidenceId, from?)`、`openChangePreview(changeSetId)`、`closePanel()`、`goBack()`。
- `BlockRendererProps`：`blocks`、`interactions`、`onInteractionChange`、`onKeep`、`onEditText`、`onOpenConcept`、`onOpenEvidence`、`onOpenChangePreview?`。
- 路由类型 `Route`：`research(pageId)` / `concept(conceptId)` / `sources` / `notFound(hash)`。
- 右栏面板协议：`PanelApi`（`panel`、`openPanel`、`closePanel`）+ `usePanel()`（从 `contracts` 导出，Provider 在 `NavigationProvider` 内）。`PanelDescriptor = { title: string; content: ReactNode }`。
- 旁证/变更预览请求：`EvidenceRequest { evidenceId, from? }`、`ChangePreviewRequest { changeSetId }`；`NavigationProvider` 的 `useNavigation()` 额外返回 `route`、`evidenceRequest`、`changePreviewRequest`，供 A/D 监听后调用 `usePanel().openPanel(...)` 渲染自己的面板内容。

**AppShell 布局**：`TopBar` 高 `--top-bar`；左栏 `--left-nav`；正文阅读宽度 `--reading-width`；右栏 `--right-panel`。`≤ 1280px` 时右栏自动变为抽屉（`role="dialog"`，Esc 关闭并恢复焦点），`≥ 1281px` 三栏内联。`AppShell` 由 Agent 0 维护，占位页仅用于 Phase 0 冒烟。

## 6. 种子契约（`src/contracts/seed.ts` + `src/seed/`）

`SeedBundle = { sources, evidences, concepts, relations, pages, session }`。

种子 ID 清单（Worker 可直接引用）：

| 类别 | ID |
|---|---|
| 来源 | `cs336-l03`、`cs329z-l02` |
| 概念 | `softmax`、`attention`、`temperature-sampling`（温度采样） |
| 关系 | `rel-softmax-prereq-attention`（prereq）、`rel-softmax-applies-temperature-sampling`（applies）、`rel-attention-related-temperature-sampling`（related） |
| 研究页 | `softmax-where-used`「Softmax 在哪里用」 |
| 页内块 | `blk-softmax-intro`（paragraph）、`blk-softmax-compare`（compare）、`blk-softmax-temperature`（experiment）、`blk-softmax-concept`（conceptEmbed） |
| 两条主引文 | `ev-cs336-attn-key-dim`（CS336 Attention 对 Key / Sequence 维度归一化）、`ev-cs329z-lm-softmax`（CS329Z 对词表候选 Token 归一化） |
| 对照两行 | 行 1：`ev-cs336-attn-key-dim` + `ev-cs329z-lm-softmax`；行 2：`ev-cs336-attn-softmax` + `ev-cs329z-next-token` |
| 温度证据 | `ev-cs329z-temperature-formula`、`ev-cs329z-temperature-shape` |

全部 `Evidence.quote` 均为对应 `segment.text` 的连续子串，`src/test/seed.test.ts` 已做校验。

演示导入摘录：`docs/demo/import-snippet.md`（关于温度采样，提到 `温度采样` 与 `Top-p 采样`，供 Agent D 的导入/别名匹配/ChangeSet 演示）。

## 7. 变更流程

1. Worker 在交付报告中写「契约变更请求」：字段、原因、受影响模块。
2. Agent 0 在 `main` 修改 `src/contracts/` 与 `docs/contracts.md`，跑全量检查。
3. 通知全员 `git fetch origin && git rebase origin/main` 后继续。
