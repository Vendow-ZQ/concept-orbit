import { describe, expect, it } from 'vitest';
import { createStreamState, type BlockEvent, type StreamState } from '../../../contracts';
import {
  UPDATABLE_FIELDS,
  cancelRequest,
  reduceBlockEvent,
  startRequest,
} from '../streamReducer';

function addParagraph(requestId = 'r1', seq = 1, blockId = 'b1'): BlockEvent {
  return {
    requestId,
    seq,
    type: 'block.add',
    blockId,
    kind: 'paragraph',
    props: { text: '一段解释' },
  };
}

function addExperiment(requestId = 'r1', seq = 1, blockId = 'exp1'): BlockEvent {
  return {
    requestId,
    seq,
    type: 'block.add',
    blockId,
    kind: 'experiment',
    props: {
      template: 'softmax.temperature',
      logits: [2, 1, 0],
      initialTemperature: 1,
      title: '温度实验',
    },
  };
}

function addCompare(requestId = 'r1', seq = 1, blockId = 'cmp1'): BlockEvent {
  return {
    requestId,
    seq,
    type: 'block.add',
    blockId,
    kind: 'compare',
    props: {
      title: '对照',
      columns: ['Attention', '生成采样'],
      rows: [],
    },
  };
}

describe('streamReducer', () => {
  it('正常序列：block.add → block.update → run.done', () => {
    let state: StreamState = startRequest(createStreamState(), 'r1');
    state = reduceBlockEvent(state, addExperiment('r1', 1, 'exp1'));
    expect(state.lastSeq).toBe(1);
    expect(state.blocks.exp1).toMatchObject({
      blockId: 'exp1',
      kind: 'experiment',
      status: 'streaming',
      evidenceIds: [],
    });

    state = reduceBlockEvent(state, {
      requestId: 'r1',
      seq: 2,
      type: 'block.update',
      blockId: 'exp1',
      patch: { observation: '温度升高更平坦', evidenceIds: ['ev-1', 'ev-2'] },
    });
    expect(state.lastSeq).toBe(2);
    expect(state.blocks.exp1.props.observation).toBe('温度升高更平坦');
    expect(state.blocks.exp1.evidenceIds).toEqual(['ev-1', 'ev-2']);

    state = reduceBlockEvent(state, { requestId: 'r1', seq: 3, type: 'run.done' });
    expect(state.activeRequestId).toBeNull();
    expect(state.blocks.exp1.status).toBe('done');
    expect(state.dropped).toBe(0);
  });

  it('乱序 / 重复 seq 被丢弃并计入 dropped', () => {
    let state: StreamState = startRequest(createStreamState(), 'r1');
    state = reduceBlockEvent(state, addParagraph('r1', 2, 'b1'));
    const dup = reduceBlockEvent(state, addParagraph('r1', 2, 'b2'));
    expect(dup.blocks.b2).toBeUndefined();
    expect(dup.lastSeq).toBe(2);
    expect(dup.dropped).toBe(1);

    const older = reduceBlockEvent(dup, addParagraph('r1', 1, 'b3'));
    expect(older.blocks.b3).toBeUndefined();
    expect(older.lastSeq).toBe(2);
    expect(older.dropped).toBe(2);
  });

  it('重复 add 同一 blockId 被忽略', () => {
    let state: StreamState = startRequest(createStreamState(), 'r1');
    state = reduceBlockEvent(state, addParagraph('r1', 1, 'b1'));
    const next = reduceBlockEvent(state, {
      requestId: 'r1',
      seq: 2,
      type: 'block.add',
      blockId: 'b1',
      kind: 'paragraph',
      props: { text: '另一段' },
    });
    expect(next.blocks.b1.props.text).toBe('一段解释');
    expect(next.lastSeq).toBe(1);
    expect(next.dropped).toBe(1);
  });

  it('未知 blockId 的 update 被丢弃', () => {
    let state: StreamState = startRequest(createStreamState(), 'r1');
    state = reduceBlockEvent(state, addParagraph('r1', 1, 'b1'));
    const next = reduceBlockEvent(state, {
      requestId: 'r1',
      seq: 2,
      type: 'block.update',
      blockId: 'missing',
      patch: { text: '无主更新' },
    });
    expect(next.lastSeq).toBe(1);
    expect(next.dropped).toBe(1);
    expect(next.blocks.missing).toBeUndefined();
  });

  it('block.add 校验必填 props', () => {
    let state: StreamState = startRequest(createStreamState(), 'r1');
    const badExperiment = reduceBlockEvent(state, {
      requestId: 'r1',
      seq: 1,
      type: 'block.add',
      blockId: 'bad-exp',
      kind: 'experiment',
      props: { template: 'softmax.temperature', logits: [2, 1, 0] },
    });
    expect(badExperiment.blocks['bad-exp']).toBeUndefined();
    expect(badExperiment.dropped).toBe(1);

    state = reduceBlockEvent(badExperiment, {
      requestId: 'r1',
      seq: 1,
      type: 'block.add',
      blockId: 'bad-cmp',
      kind: 'compare',
      props: { title: '缺列', columns: ['only-one'], rows: [] },
    });
    expect(state.blocks['bad-cmp']).toBeUndefined();
    expect(state.dropped).toBe(2);
  });

  it('update 只合并白名单字段，不得覆盖 params / temperature / logits / kind', () => {
    let state: StreamState = startRequest(createStreamState(), 'r1');
    state = reduceBlockEvent(state, addExperiment('r1', 1, 'exp1'));
    state = reduceBlockEvent(state, {
      requestId: 'r1',
      seq: 2,
      type: 'block.update',
      blockId: 'exp1',
      patch: {
        title: '新标题',
        observation: '新的观察',
        caption: '本地示例',
        evidenceIds: ['ev-1', 42, null],
        temperature: 0.7,
        params: { logits: [9, 9, 9], temperature: 0.7 },
        logits: [9, 9, 9],
        initialTemperature: 0.1,
        kind: 'paragraph',
        id: 'hacked',
      },
    });
    const block = state.blocks.exp1;
    expect(block.props.title).toBe('新标题');
    expect(block.props.observation).toBe('新的观察');
    expect(block.props.caption).toBe('本地示例');
    expect(block.props.temperature).toBeUndefined();
    expect(block.props.params).toBeUndefined();
    expect(block.props.logits).toEqual([2, 1, 0]);
    expect(block.props.initialTemperature).toBe(1);
    expect(block.props.kind).toBeUndefined();
    expect(block.kind).toBe('experiment');
    expect(block.blockId).toBe('exp1');
    expect(block.evidenceIds).toEqual(['ev-1']);

    expect(UPDATABLE_FIELDS.experiment).toEqual(['title', 'observation', 'caption', 'evidenceIds']);
    expect(UPDATABLE_FIELDS.experiment).not.toContain('params');
    expect(UPDATABLE_FIELDS.experiment).not.toContain('temperature');
    expect(UPDATABLE_FIELDS.experiment).not.toContain('initialTemperature');
    expect(UPDATABLE_FIELDS.experiment).not.toContain('logits');
  });

  it('compare 的 rows / columns 属于可更新字段', () => {
    let state: StreamState = startRequest(createStreamState(), 'r1');
    state = reduceBlockEvent(state, addCompare('r1', 1, 'cmp1'));
    const rows = [
      {
        dimension: '归一化对象',
        left: '候选 Key 位置',
        right: '候选 Token',
        evidenceIds: ['ev-1'],
      },
    ];
    state = reduceBlockEvent(state, {
      requestId: 'r1',
      seq: 2,
      type: 'block.update',
      blockId: 'cmp1',
      patch: { rows, evidenceIds: ['ev-1'] },
    });
    expect(state.blocks.cmp1.props.rows).toEqual(rows);
    expect(state.blocks.cmp1.evidenceIds).toEqual(['ev-1']);
  });

  it('取消后迟到事件不改 state', () => {
    let state: StreamState = startRequest(createStreamState(), 'r1');
    state = reduceBlockEvent(state, addExperiment('r1', 1, 'exp1'));
    state = cancelRequest(state, 'r1');
    expect(state.activeRequestId).toBeNull();
    expect(state.cancelledRequestIds).toContain('r1');
    expect(state.blocks.exp1).toBeDefined();

    const lateUpdate = reduceBlockEvent(state, {
      requestId: 'r1',
      seq: 2,
      type: 'block.update',
      blockId: 'exp1',
      patch: { observation: '迟到内容', evidenceIds: ['late-ev'] },
    });
    expect(lateUpdate.blocks.exp1.props.observation).toBeUndefined();
    expect(lateUpdate.blocks.exp1.evidenceIds).toEqual([]);
    expect(lateUpdate.dropped).toBe(1);

    const lateAdd = reduceBlockEvent(lateUpdate, addParagraph('r1', 3, 'late'));
    expect(lateAdd.blocks.late).toBeUndefined();
    expect(lateAdd.dropped).toBe(2);

    const lateDone = reduceBlockEvent(lateAdd, { requestId: 'r1', seq: 4, type: 'run.done' });
    expect(lateDone.blocks.exp1.status).toBe('streaming');
    expect(lateDone.dropped).toBe(3);
  });

  it('启动新请求后旧请求自动取消，迟到事件被丢弃', () => {
    let state: StreamState = startRequest(createStreamState(), 'r1');
    state = reduceBlockEvent(state, addParagraph('r1', 1, 'b1'));
    state = startRequest(state, 'r2');
    expect(state.cancelledRequestIds).toContain('r1');
    expect(state.activeRequestId).toBe('r2');
    expect(state.blocks).toEqual({});
    expect(state.lastSeq).toBe(0);

    const late = reduceBlockEvent(state, {
      requestId: 'r1',
      seq: 2,
      type: 'block.update',
      blockId: 'b1',
      patch: { text: '迟到' },
    });
    expect(late.dropped).toBe(1);
    expect(late.blocks).toEqual({});
  });

  it('run.error 写入错误且已有块保持可用', () => {
    let state: StreamState = startRequest(createStreamState(), 'r1');
    state = reduceBlockEvent(state, addExperiment('r1', 1, 'exp1'));
    state = reduceBlockEvent(state, {
      requestId: 'r1',
      seq: 2,
      type: 'run.error',
      message: '本地脚本中断',
    });
    expect(state.error).toBe('本地脚本中断');
    expect(state.blocks.exp1).toBeDefined();
    expect(state.activeRequestId).toBeNull();
  });

  it('非当前请求的事件被丢弃', () => {
    let state: StreamState = startRequest(createStreamState(), 'r1');
    const next = reduceBlockEvent(state, addParagraph('other', 1, 'b1'));
    expect(next.blocks.b1).toBeUndefined();
    expect(next.dropped).toBe(1);
  });
});
