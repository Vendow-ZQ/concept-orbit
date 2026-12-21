import { describe, expect, it } from 'vitest';
import {
  cancelRequest,
  createStreamState,
  reduceBlockEvent,
  startRequest,
  UPDATABLE_FIELDS,
  type BlockEvent,
  type StreamState,
} from '../contracts';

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
    },
  };
}

describe('events reducer', () => {
  it('正常序列：block.add 后创建 streaming 块并推进 lastSeq', () => {
    let state: StreamState = startRequest(createStreamState(), 'r1');
    state = reduceBlockEvent(state, addParagraph());
    expect(state.lastSeq).toBe(1);
    expect(state.blocks.b1).toMatchObject({
      blockId: 'b1',
      kind: 'paragraph',
      props: { text: '一段解释' },
      status: 'streaming',
    });
  });

  it('乱序与重复 seq 被丢弃并计入 dropped', () => {
    let state: StreamState = startRequest(createStreamState(), 'r1');
    state = reduceBlockEvent(state, addParagraph('r1', 1));
    const afterDup = reduceBlockEvent(state, addParagraph('r1', 1, 'b2'));
    expect(afterDup.blocks.b2).toBeUndefined();
    expect(afterDup.dropped).toBe(1);
    const afterOld = reduceBlockEvent(afterDup, addParagraph('r1', 0, 'b3'));
    expect(afterOld.blocks.b3).toBeUndefined();
    expect(afterOld.dropped).toBe(2);
  });

  it('重复 blockId 的 add 被忽略', () => {
    let state: StreamState = startRequest(createStreamState(), 'r1');
    state = reduceBlockEvent(state, addParagraph('r1', 1, 'b1'));
    const next = reduceBlockEvent(state, addParagraph('r1', 2, 'b1'));
    expect(next.blocks.b1.props.text).toBe('一段解释');
    expect(next.dropped).toBe(1);
    expect(next.lastSeq).toBe(1);
  });

  it('未知 blockId 的 update 被丢弃', () => {
    let state: StreamState = startRequest(createStreamState(), 'r1');
    state = reduceBlockEvent(state, addParagraph('r1', 1));
    const next = reduceBlockEvent(state, {
      requestId: 'r1',
      seq: 2,
      type: 'block.update',
      blockId: 'missing',
      patch: { text: 'x' },
    });
    expect(next.dropped).toBe(1);
    expect(next.lastSeq).toBe(1);
  });

  it('block.add 校验必填 props', () => {
    let state: StreamState = startRequest(createStreamState(), 'r1');
    const next = reduceBlockEvent(state, {
      requestId: 'r1',
      seq: 1,
      type: 'block.add',
      blockId: 'bad',
      kind: 'experiment',
      props: { template: 'softmax.temperature' },
    });
    expect(next.blocks.bad).toBeUndefined();
    expect(next.dropped).toBe(1);
  });

  it('block.update 只合并白名单字段，不覆盖 params / temperature', () => {
    let state: StreamState = startRequest(createStreamState(), 'r1');
    state = reduceBlockEvent(state, addExperiment('r1', 1, 'exp1'));
    state = reduceBlockEvent(state, {
      requestId: 'r1',
      seq: 2,
      type: 'block.update',
      blockId: 'exp1',
      patch: {
        observation: '温度升高后分布更平坦',
        evidenceIds: ['ev-1', 123],
        temperature: 0.7,
        params: { logits: [9, 9, 9], temperature: 0.7 },
        initialTemperature: 0.1,
        logits: [9, 9, 9],
        kind: 'paragraph',
      },
    });
    const block = state.blocks.exp1;
    expect(block.props.observation).toBe('温度升高后分布更平坦');
    expect(block.props.initialTemperature).toBe(1);
    expect(block.props.logits).toEqual([2, 1, 0]);
    expect(block.props.temperature).toBeUndefined();
    expect(block.props.params).toBeUndefined();
    expect(block.props.kind).toBeUndefined();
    expect(block.evidenceIds).toEqual(['ev-1']);
    expect(UPDATABLE_FIELDS.experiment).not.toContain('initialTemperature');
    expect(UPDATABLE_FIELDS.experiment).not.toContain('temperature');
    expect(UPDATABLE_FIELDS.experiment).not.toContain('logits');
  });

  it('取消后迟到事件不修改草稿', () => {
    let state: StreamState = startRequest(createStreamState(), 'r1');
    state = reduceBlockEvent(state, addExperiment('r1', 1, 'exp1'));
    state = cancelRequest(state, 'r1');
    expect(state.activeRequestId).toBeNull();
    const lateUpdate = reduceBlockEvent(state, {
      requestId: 'r1',
      seq: 2,
      type: 'block.update',
      blockId: 'exp1',
      patch: { observation: '迟到内容' },
    });
    expect(lateUpdate.blocks.exp1.props.observation).toBeUndefined();
    expect(lateUpdate.dropped).toBe(1);
    const lateAdd = reduceBlockEvent(lateUpdate, addParagraph('r1', 3, 'late'));
    expect(lateAdd.blocks.late).toBeUndefined();
  });

  it('新请求启动后旧请求迟到事件被丢弃', () => {
    let state: StreamState = startRequest(createStreamState(), 'r1');
    state = reduceBlockEvent(state, addParagraph('r1', 1, 'b1'));
    state = startRequest(state, 'r2');
    expect(state.cancelledRequestIds).toContain('r1');
    expect(state.blocks).toEqual({});
    const late = reduceBlockEvent(state, {
      requestId: 'r1',
      seq: 2,
      type: 'block.update',
      blockId: 'b1',
      patch: { text: '迟到' },
    });
    expect(late.dropped).toBe(1);
  });

  it('run.done 标记块完成并清空 activeRequestId', () => {
    let state: StreamState = startRequest(createStreamState(), 'r1');
    state = reduceBlockEvent(state, addExperiment('r1', 1, 'exp1'));
    state = reduceBlockEvent(state, { requestId: 'r1', seq: 2, type: 'run.done' });
    expect(state.activeRequestId).toBeNull();
    expect(state.blocks.exp1.status).toBe('done');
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
    expect(state.blocks.exp1.status).toBe('streaming');
  });
});
