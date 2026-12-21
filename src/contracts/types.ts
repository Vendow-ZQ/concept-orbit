// 知引 Concept Orbit · 核心数据模型（TECH.md §3.1）
// 本文件为跨 feature 共享契约，冻结后只读；变更由 Agent 0 统一处理并同步 docs/contracts.md。

export type Id = string;

export type SourceKind = 'lecture' | 'paper' | 'code' | 'note';

export interface SourceSegment {
  id: Id; // 稳定 ID，如 'cs336-l03-attention-softmax'
  sourceId: Id;
  label: string; // 如 'L03 · Attention 中的 Softmax'
  text: string; // 原文短摘录
}

export interface Source {
  id: Id;
  title: string;
  course: string; // 'CS336' | 'CS329Z' | ...
  kind: SourceKind;
  url?: string;
  version?: string;
  segments: SourceSegment[];
}

export interface Evidence {
  id: Id;
  sourceId: Id;
  segmentId: Id;
  quote: string; // 必须是 segment.text 的连续子串
}

export type ResourceKind = 'local' | 'web' | 'github' | 'youtube' | 'paper';

export interface ConceptResource {
  id: string;
  kind: ResourceKind;
  title: string;
  href?: string; // 外部链接或内部 hash 链接（#/...）
  meta?: string; // 如 CS336 · L03 / karpathy/nanoGPT
  description?: string;
  evidenceId?: Id; // 本地文件：点击打开对应旁证
}

export type ConceptGroup =
  | 'foundation'
  | 'attention'
  | 'architecture'
  | 'generation'
  | 'training'
  | 'numerics'
  | 'hardware';

// 富内容块：供概念 Wiki 的 Notion 风格页面与 Intelligent UI 渲染
export type WikiBlock =
  | { kind: 'paragraph'; text: string }
  | { kind: 'heading'; text: string; level?: 2 | 3 }
  | { kind: 'list'; ordered?: boolean; items: string[] }
  | { kind: 'quote'; text: string; cite?: string }
  | { kind: 'callout'; variant?: 'insight' | 'tip' | 'warning'; title?: string; text: string }
  | { kind: 'formula'; latex: string; caption?: string }
  | {
      kind: 'table';
      caption?: string;
      headers: string[];
      rows: string[][];
      highlightColumn?: number;
    }
  | { kind: 'image'; src: string; alt: string; caption?: string; href?: string }
  | {
      kind: 'youtube';
      videoId: string;
      title: string;
      channel?: string;
      url?: string;
      caption?: string;
    }
  | {
      kind: 'notebook';
      language: 'javascript' | 'python';
      code: string;
      title?: string;
      runnable?: boolean;
      caption?: string;
    }
  | {
      kind: 'functionLab';
      demo: 'softmax-temperature' | 'attention-scaling';
      title?: string;
      caption?: string;
    }
  | { kind: 'conceptLinks'; title?: string; conceptIds: Id[] }
  | { kind: 'divider' };

export interface WikiSection {
  heading: string;
  body: string;
  blocks?: WikiBlock[];
}

export interface WikiDoc {
  summary: string;
  sections: WikiSection[];
  revision: number; // 每次确认更新 +1
  updatedAt: string; // ISO
  updatedBy: 'seed' | 'user' | 'model';
  resources?: ConceptResource[]; // 右侧栏：本地文件、网络链接、GitHub 引用等
}

export interface Concept {
  id: Id;
  name: string;
  aliases: string[];
  wiki: WikiDoc;
  group?: ConceptGroup;
  icon?: string; // 词条短标识（1–3 字符）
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

// Block 联合类型

export type BlockKind =
  | 'paragraph'
  | 'compare'
  | 'experiment'
  | 'exercise'
  | 'note'
  | 'conceptEmbed';

export interface BlockBase {
  id: Id;
  kind: BlockKind;
  savedAt: string; // ISO
  evidenceIds: Id[];
  caption?: string;
}

export interface ParagraphBlock extends BlockBase {
  kind: 'paragraph';
  text: string;
}

export interface NoteBlock extends BlockBase {
  kind: 'note';
  text: string;
}

export interface ConceptEmbedBlock extends BlockBase {
  kind: 'conceptEmbed';
  conceptId: Id;
}

export interface CompareRow {
  dimension: string;
  left: string;
  right: string;
  evidenceIds: Id[];
}

export interface CompareBlock extends BlockBase {
  kind: 'compare';
  title: string;
  columns: [string, string]; // 如 ['Attention（CS336）', '生成采样（CS329Z）']
  rows: CompareRow[];
}

export interface ExperimentParams {
  template: 'softmax.temperature';
  logits: number[]; // 演示固定 [2, 1, 0]
  temperature: number; // > 0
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
  | ParagraphBlock
  | CompareBlock
  | ExperimentBlock
  | ExerciseBlock
  | NoteBlock
  | ConceptEmbedBlock;

export interface ResearchPage {
  id: Id;
  title: string;
  blocks: Block[]; // 顺序即渲染顺序
  sourceIds: Id[]; // 页面引用资料
  createdAt: string;
  updatedAt: string;
}

// 草稿 / 变更 / 会话

export interface WikiPatch {
  summary?: string;
  addSections?: WikiSection[];
  replaceSections?: WikiSection[]; // 按 heading 匹配替换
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
  idempotencyKey: string; // 同一条更新重复确认只写一次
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
  selectedSourceIds: Id[]; // 本轮资料
  savedAt: string;
}
