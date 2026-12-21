// 知引 Concept Orbit · 事件流 reducer（TECH.md §3.2 / docs/contracts.md §3）
// 每条事件都经 reduceBlockEvent；非法/过期事件返回原 state 并计入 dropped。

import {
  UPDATABLE_FIELDS,
  extractEvidenceIds,
  validateBlockProps,
  type BlockEvent,
  type Id,
  type RuntimeBlock,
  type StreamState,
} from '../../contracts';

export { UPDATABLE_FIELDS };

function drop(state: StreamState): StreamState {
  return { ...state, dropped: (state.dropped ?? 0) + 1 };
}

/**
 * 启动一次新请求：重置 lastSeq / blocks / error；若旧请求仍在活跃，自动记入 cancelledRequestIds。
 */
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

/**
 * 取消请求：加入 cancelledRequestIds；若是当前活跃请求则清空 activeRequestId；已有块保留但不再接收更新。
 */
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

/**
 * 所有生成事件的唯一入口，规则见 TECH.md §3.2：
 * 1. 非当前请求或已取消请求 → 丢弃；
 * 2. seq <= lastSeq → 丢弃；
 * 3. block.add 校验 kind 与必填 props，重复 blockId 忽略；
 * 4. block.update 仅合并 UPDATABLE_FIELDS[kind] 中的字段，evidenceIds 单独合并；
 * 5. run.done 标记所有块 done 并清空 activeRequestId；
 * 6. run.error 写入 error，已有块保持可用。
 */
export function reduceBlockEvent(state: StreamState, event: BlockEvent): StreamState {
  // 1. 迟到事件：不属于当前请求，或请求已被取消
  if (event.requestId !== state.activeRequestId) return drop(state);
  if (state.cancelledRequestIds.includes(event.requestId)) return drop(state);
  // 2. 乱序 / 重复 seq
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
