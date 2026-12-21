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

export interface WikiSection {
  heading: string;
  body: string;
}

export interface WikiDoc {
  summary: string;
  sections: WikiSection[];
  revision: number; // 每次确认更新 +1
  updatedAt: string; // ISO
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
