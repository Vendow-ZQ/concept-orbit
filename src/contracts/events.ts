// 知引 Concept Orbit · 生成事件协议（TECH.md §3.2）
// 每条事件都经 reduceBlockEvent；非法/过期事件返回原 state 并计入 dropped。

import type { BlockKind, Id } from './types';

export type BlockEvent =
  | {
      requestId: Id;
      seq: number;
      type: 'block.add';
      blockId: Id;
      kind: BlockKind;
      props: Record<string, unknown>;
    }
  | {
      requestId: Id;
      seq: number;
      type: 'block.update';
      blockId: Id;
      patch: Record<string, unknown>;
    }
  | { requestId: Id; seq: number; type: 'run.done' }
  | { requestId: Id; seq: number; type: 'run.error'; message: string };

export interface RuntimeBlock {
  blockId: Id;
  kind: BlockKind;
  props: Record<string, unknown>; // 生成内容
  evidenceIds: Id[]; // 可随 update 补齐
  status: 'streaming' | 'done' | 'error';
}

export interface InteractionState {
  [blockId: Id]: { temperature?: number };
}

export interface StreamState {
  activeRequestId: Id | null;
  lastSeq: number;
  cancelledRequestIds: Id[];
  blocks: Record<Id, RuntimeBlock>; // 运行中的临时块（未持久化）
  error: string | null;
  /** 被丢弃的非法/过期事件计数（TECH §3.2 注释「计入 dropped」） */
  dropped: number;
}

/** 允许被 block.update 合并的字段白名单；params / logits / initialTemperature / id / kind 永不在内 */
export const UPDATABLE_FIELDS: Record<BlockKind, readonly string[]> = {
  paragraph: ['text', 'caption', 'evidenceIds'],
  note: ['text', 'caption', 'evidenceIds'],
  conceptEmbed: ['caption', 'evidenceIds'],
  compare: ['title', 'columns', 'rows', 'caption', 'evidenceIds'],
  experiment: ['title', 'observation', 'caption', 'evidenceIds'],
  exercise: ['question', 'explanation', 'caption', 'evidenceIds'],
};

export function createStreamState(): StreamState {
  return {
    activeRequestId: null,
    lastSeq: 0,
    cancelledRequestIds: [],
    blocks: {},
    error: null,
    dropped: 0,
  };
}

function isString(value: unknown): value is string {
  return typeof value === 'string';
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function isNumberArray(value: unknown): value is number[] {
  return Array.isArray(value) && value.every(isFiniteNumber);
}

export function extractEvidenceIds(value: unknown): Id[] {
  if (!Array.isArray(value)) return [];
  return value.filter(isString);
}

/** 校验 block.add 的 kind 与必填 props */
export function validateBlockProps(kind: BlockKind, props: Record<string, unknown>): boolean {
  switch (kind) {
    case 'paragraph':
    case 'note':
      return isString(props.text);
    case 'conceptEmbed':
      return isString(props.conceptId);
    case 'compare':
      return (
        isString(props.title) &&
        Array.isArray(props.columns) &&
        props.columns.length === 2 &&
        props.columns.every(isString) &&
        Array.isArray(props.rows)
      );
    case 'experiment':
      return (
        props.template === 'softmax.temperature' &&
        isNumberArray(props.logits) &&
        props.logits.length > 0 &&
        isFiniteNumber(props.initialTemperature) &&
        props.initialTemperature > 0
      );
    case 'exercise':
      return isString(props.question) && isString(props.answer) && isString(props.explanation);
    default:
      return false;
  }
}

function drop(state: StreamState): StreamState {
  return { ...state, dropped: (state.dropped ?? 0) + 1 };
}

export function startRequest(state: StreamState, requestId: Id): StreamState {
  const previous = state.activeRequestId;
  const cancelledRequestIds =
    previous && previous !== requestId && !state.cancelledRequestIds.includes(previous)
      ? [...state.cancelledRequestIds, previous]
      : state.cancelledRequestIds;
  return {
    ...state,
    activeRequestId: requestId,
    lastSeq: 0,
    cancelledRequestIds,
    blocks: {},
    error: null,
  };
}

export function cancelRequest(state: StreamState, requestId: Id): StreamState {
  const cancelledRequestIds = state.cancelledRequestIds.includes(requestId)
    ? state.cancelledRequestIds
    : [...state.cancelledRequestIds, requestId];
  return {
    ...state,
    activeRequestId: state.activeRequestId === requestId ? null : state.activeRequestId,
    cancelledRequestIds,
  };
}

export function reduceBlockEvent(state: StreamState, event: BlockEvent): StreamState {
  // 1. 迟到事件：不属于当前请求，或请求已被取消
  if (event.requestId !== state.activeRequestId) return drop(state);
  if (state.cancelledRequestIds.includes(event.requestId)) return drop(state);
  // 2. 乱序 / 重复
  if (!Number.isFinite(event.seq) || event.seq <= state.lastSeq) return drop(state);

  switch (event.type) {
    case 'block.add': {
      if (!validateBlockProps(event.kind, event.props)) return drop(state);
      // 同一 blockId 重复 add 忽略
      if (state.blocks[event.blockId]) return drop(state);
      const { evidenceIds: rawEvidenceIds, ...restProps } = event.props;
      const block: RuntimeBlock = {
        blockId: event.blockId,
        kind: event.kind,
        props: { ...restProps },
        evidenceIds: extractEvidenceIds(rawEvidenceIds),
        status: 'streaming',
      };
      return {
        ...state,
        lastSeq: event.seq,
        blocks: { ...state.blocks, [event.blockId]: block },
      };
    }
    case 'block.update': {
      const block = state.blocks[event.blockId];
      if (!block) return drop(state);
      const allowed = UPDATABLE_FIELDS[block.kind];
      const nextProps: Record<string, unknown> = { ...block.props };
      let nextEvidenceIds = block.evidenceIds;
      for (const [key, value] of Object.entries(event.patch)) {
        if (!allowed.includes(key)) continue;
        if (key === 'evidenceIds') {
          nextEvidenceIds = extractEvidenceIds(value);
        } else {
          nextProps[key] = value;
        }
      }
      // 交互值（interactions）与 params 独立保存，此处不会触碰
      return {
        ...state,
        lastSeq: event.seq,
        blocks: {
          ...state.blocks,
          [event.blockId]: { ...block, props: nextProps, evidenceIds: nextEvidenceIds },
        },
      };
    }
    case 'run.done': {
      const blocks: Record<Id, RuntimeBlock> = {};
      for (const [id, block] of Object.entries(state.blocks)) {
        blocks[id] = { ...block, status: 'done' };
      }
      return {
        ...state,
        lastSeq: event.seq,
        activeRequestId: null,
        blocks,
      };
    }
    case 'run.error': {
      // 已有块保持可用，不销毁
      return {
        ...state,
        lastSeq: event.seq,
        activeRequestId: null,
        error: event.message,
      };
    }
    default:
      return drop(state);
  }
}

/** 生成数据来源抽象 */
export interface GenerationContext {
  selectedEvidenceIds: Id[];
  paragraphText?: string;
  selectedSourceIds: Id[];
}

export type GenerationAction = 'explain' | 'compare' | 'experiment' | 'wikiUpdate';

export interface GenerationSource {
  origin: 'local' | 'model'; // UI 徽标：本地示例 / 实时模型
  run(
    action: GenerationAction,
    ctx: GenerationContext
  ): AsyncIterable<BlockEvent>;
}
