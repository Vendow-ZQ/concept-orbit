# TRAE Session ID 台账

> 每个 TRAE 会话结束时：双击 TRAE 对话复制 Session ID，交给 Agent 0 记入本表。
> 截图与录屏存 `/Users/Vendow/TRAE/evidence/<阶段>/<agent>/`（不进公开仓库）。

| Session | 阶段 | Agent | 任务摘要 | Session ID | 积分消耗 | 产出 commit |
|---|---|---|---|---|---|---|
| 1 | Phase 0 | 0 | 工程脚手架 + 契约冻结 + 种子资料 + AppShell 空壳 + worktree + 部署冒烟 | 待补（双击 TRAE 对话复制后粘贴） | 待记录 | 9a01e98 |
| 2 | Phase 1–2 集成 | 0 | 合并 E/B/C/A/D、跨目录检查、全量检查、联调用例 1–7（1280×720 / 1440×900）、部署与无痕验证 | 待补（双击 TRAE 对话复制后粘贴） | 待记录（本会话约 50 万 tokens，以 TRAE 账单为准） | 8d1b2d5（集成；断点修正见 main 后续提交） |
| 3 | Phase 2 富内容 | 0 | 扩展 22 个概念/40 条关系；Obsidian 风格知识图谱；Notion 风格词条（KaTeX / 动态函数图 / Notebook / YouTube / 图片 / 表格 / 右侧资源栏）；部署与公开验证 | 待补（双击 TRAE 对话复制后粘贴） | 待记录 | cfc4864 |

## Phase 0 交付记录

- 公开体验链接（空壳）：<https://37r1jya5w3shqtlndr2.traesite.cn>（Site ID `37r1jya5w3shqtlndr2`，Deployment ID `dep_6b28b019002f277c7599cc0e`，所有人可见）
- 检查结果：`npm run typecheck` ✅ · `npm run test` ✅（22 passed）· `npm run build` ✅ · `npm run preview` 冒烟 ✅
- worktree：`agent-a` / `agent-b` / `agent-c` / `agent-d` / `agent-e`，分支 `feat/a-research`、`feat/b-graph`、`feat/c-dynamic`、`feat/d-wiki`、`feat/e-store`（基于 `main` @ `9a01e98`）
- 备注：Session ID 需双击 TRAE 对话复制后补入上表。

## Phase 1–2 集成记录

- 合并顺序：E `7fa7f61` → B `383217d` → C `dba4525` → A `f3f6557` → D `19ae41b`（各自 rebase 到 `main` 后 `--ff-only`）
- 跨目录检查：五个分支均只改自己名下目录；集成期仅 Agent 0 在 `src/App.tsx`、`src/features/shell/LeftNav.tsx` 做装配，并在 `src/features/research/actions.ts` / `ResearchView.tsx` 修复对照块第二行证据解析（`selectedEvidenceIds` 合并本轮资料证据池）。
- 检查结果：`npm run typecheck` ✅ · `npm run test` ✅（177 passed）· `npm run build` ✅ · `npm run preview` 冒烟 ✅
- 联调用例 1–7：全部通过（详见集成报告；截图存 `/Users/Vendow/TRAE/evidence/phase-1/integration/`，共 27 张）。
- 断点对齐：将抽屉断点由 `<1280` 调整为 `≤1280`（`≥1281` 三栏内联），使 1280×720 下右栏为 `role="dialog"` 抽屉、Esc 关闭并恢复焦点，与 §7.3 联调用例 6 一致；1440×900 仍为三栏内联。
- 公开体验链接（集成版）：<https://37r1jya5w3shqtlndr2.traesite.cn>（Site ID `37r1jya5w3shqtlndr2`，Deployment ID `dep_6b28badaa108646eb18b1a07`，所有人可见；无痕/全新浏览器配置验证主流程 1–4 通过，公开链接 1280 抽屉/1440 三栏复测通过）
- 构建产物密钥扫描：`apiKey` / `api_key` / `secret` / `Bearer` / `sk-...` 无命中。
- 标签：`v0.1.0`（G1）、`v0.2.0`（G2）打在本次集成提交；`v0.3.0` / `v1.0.0` 待补齐各 Session ID 与演示录屏后打标。
- 待补：Session 1 / 2 及 A–E 各会话的 Session ID（双击 TRAE 对话复制）与积分消耗。

## Phase 2 富内容扩展记录

- 新增 `#/graph` 全局知识图谱：22 个概念、40 条关系，确定性力导向布局、搜索、关系筛选、平移缩放、键盘可达。
- 概念页升级为 Notion 风格：KaTeX 公式（新增 `katex` 依赖，随包发布）、本地 SVG 插图、表格、YouTube 视频卡片、可运行 Notebook 单元格（JS 沙箱离线运行；Python 按需加载 Pyodide）、Intelligent UI 动态函数图、右侧资源栏（本地文件 / GitHub / 网络链接 / 视频 / 相关概念）。
- 种子扩展：22 个概念、40 条关系、新增课程短摘录与证据；旧 IndexedDB 种子词条通过 `syncSeed` 非破坏式升级，不覆盖用户编辑。
- 检查结果：`npm run typecheck` ✅ · `npm run test` ✅（177 passed）· `npm run build` ✅ · 构建产物 67 文件 / 1.9MB，密钥扫描无命中。
- 浏览器验证：`#/graph`、Attention / Softmax 词条、公式、图片、表格、动态函数图、Notebook 运行、相关概念跳转、1440×900 与 1280×720 布局、公开链接全新配置均通过；截图存 `/Users/Vendow/TRAE/evidence/phase-2/rich/` 与 `rich-public/`。
- 公开体验链接：<https://37r1jya5w3shqtlndr2.traesite.cn>（Site `37r1jya5w3shqtlndr2`，Deployment `dep_6b28c01dc49e4aacd77b485d`，所有人可见）。
