import { afterEach, describe, expect, it, vi } from 'vitest';
import type { BlockEvent, GenerationContext } from '../../../contracts';
import {
  EXPERIMENT_INITIAL_TEMPERATURE,
  EXPERIMENT_LOGITS,
  LOCAL_SCRIPT_DELAY_MAX,
  LOCAL_SCRIPT_DELAY_MIN,
  createLocalScripts,
  localScripts,
  parseEvidenceIds,
  resolveEvidenceIds,
} from '../localScripts';

const fast = () => createLocalScripts({ minDelayMs: 0, maxDelayMs: 0 });

async function collect(iterable: AsyncIterable<BlockEvent>): Promise<BlockEvent[]> {
  const events: BlockEvent[] = [];
  for await (const event of iterable) events.push(event);
  return events;
}

function ctx(selectedEvidenceIds: string[], paragraphText?: string): GenerationContext {
  return {
    selectedEvidenceIds,
    selectedSourceIds: ['cs336-l03', 'cs329z-l02'],
    ...(paragraphText ? { paragraphText } : {}),
  };
}

const ALL_PREFERRED = [
  'ev-cs336-attn-key-dim',
  'ev-cs329z-lm-softmax',
  'ev-cs336-attn-softmax',
  'ev-cs329z-next-token',
  'ev-cs329z-temperature-formula',
  'ev-cs329z-temperature-shape',
];

afterEach(() => {
  vi.useRealTimers();
});

describe('localScripts · GenerationSource', () => {
  it('origin 为 local，且默认延迟区间为 600–1200ms', () => {
    expect(localScripts.origin).toBe('local');
    expect(LOCAL_SCRIPT_DELAY_MIN).toBe(600);
    expect(LOCAL_SCRIPT_DELAY_MAX).toBe(1200);
  });

  it('experiment：block.add → 延迟后带 evidenceIds 的 block.update → run.done', async () => {
    const events = await collect(fast().run('experiment', ctx(ALL_PREFERRED)));
    expect(events.map((event) => event.type)).toEqual(['block.add', 'block.update', 'run.done']);
    expect(events.map((event) => event.seq)).toEqual([1, 2, 3]);
    const requestIds = new Set(events.map((event) => event.requestId));
    expect(requestIds.size).toBe(1);

    const add = events[0];
    expect(add.type).toBe('block.add');
    if (add.type === 'block.add') {
      expect(add.kind).toBe('experiment');
      expect(add.props).toMatchObject({
        template: 'softmax.temperature',
        logits: [...EXPERIMENT_LOGITS],
        initialTemperature: EXPERIMENT_INITIAL_TEMPERATURE,
      });
      expect(add.props.logits).toEqual([2, 1, 0]);
      expect(add.props.initialTemperature).toBe(1);
      expect(add.props.evidenceIds).toBeUndefined();
    }

    const update = events[1];
    expect(update.type).toBe('block.update');
    if (update.type === 'block.update' && add.type === 'block.add') {
      expect(update.blockId).toBe(add.blockId);
      expect(update.patch).toEqual({
        evidenceIds: ['ev-cs329z-temperature-formula', 'ev-cs329z-temperature-shape'],
      });
    }
  });

  it('默认延迟：600ms 前不产出 update，1200ms 内产出', async () => {
    vi.useFakeTimers();
    const iterator = localScripts
      .run('experiment', ctx(['ev-cs329z-temperature-formula']))
      [Symbol.asyncIterator]();

    const first = await iterator.next();
    expect(first.value?.type).toBe('block.add');

    const secondPromise = iterator.next();
    let settled = false;
    void secondPromise.then(() => {
      settled = true;
    });

    await vi.advanceTimersByTimeAsync(599);
    expect(settled).toBe(false);

    await vi.advanceTimersByTimeAsync(601);
    const second = await secondPromise;
    expect(second.value?.type).toBe('block.update');

    const third = await iterator.next();
    expect(third.value?.type).toBe('run.done');
    const end = await iterator.next();
    expect(end.done).toBe(true);
  });

  it('证据 ID 只能引用本轮 selectedEvidenceIds', async () => {
    const events = await collect(
      fast().run('experiment', ctx(['ev-cs329z-temperature-formula', 'ev-not-selected']))
    );
    const update = events[1];
    expect(update.type).toBe('block.update');
    if (update.type === 'block.update') {
      expect(update.patch.evidenceIds).toEqual(['ev-cs329z-temperature-formula']);
    }
  });

  it('selectedEvidenceIds 缺失时 update 不写入 evidenceIds', async () => {
    const events = await collect(fast().run('experiment', ctx([])));
    const update = events[1];
    expect(update.type).toBe('block.update');
    if (update.type === 'block.update') {
      expect('evidenceIds' in update.patch).toBe(false);
      expect(update.patch).toEqual({});
    }
  });

  it('compare：两列对照，初始行无证据，update 补齐每行 evidenceIds', async () => {
    const events = await collect(fast().run('compare', ctx(ALL_PREFERRED)));
    const add = events[0];
    expect(add.type).toBe('block.add');
    if (add.type !== 'block.add') return;
    expect(add.kind).toBe('compare');
    expect(add.props.columns).toEqual(['Attention（CS336）', '生成采样（CS329Z）']);
    const initialRows = add.props.rows as Array<{
      dimension: string;
      left: string;
      right: string;
      evidenceIds: string[];
    }>;
    expect(initialRows).toHaveLength(2);
    expect(initialRows[0].left).toContain('候选 Key 位置');
    expect(initialRows[0].right).toContain('候选 Token');
    for (const row of initialRows) {
      expect(row.evidenceIds).toEqual([]);
    }

    const update = events[1];
    expect(update.type).toBe('block.update');
    if (update.type !== 'block.update') return;
    const rows = update.patch.rows as Array<{ evidenceIds: string[] }>;
    expect(rows[0].evidenceIds).toEqual(['ev-cs336-attn-key-dim', 'ev-cs329z-lm-softmax']);
    expect(rows[1].evidenceIds).toEqual(['ev-cs336-attn-softmax', 'ev-cs329z-next-token']);
    expect(update.patch.evidenceIds).toEqual(ALL_PREFERRED.slice(0, 4));
  });

  it('compare：只选 CS336 时，缺失侧的证据不写入', async () => {
    const events = await collect(
      fast().run('compare', ctx(['ev-cs336-attn-key-dim', 'ev-cs336-attn-softmax']))
    );
    const update = events[1];
    expect(update.type).toBe('block.update');
    if (update.type !== 'block.update') return;
    const rows = update.patch.rows as Array<{ evidenceIds: string[] }>;
    expect(rows[0].evidenceIds).toEqual(['ev-cs336-attn-key-dim']);
    expect(rows[1].evidenceIds).toEqual(['ev-cs336-attn-softmax']);
    expect(update.patch.evidenceIds).toEqual([
      'ev-cs336-attn-key-dim',
      'ev-cs336-attn-softmax',
    ]);
  });

  it('compare：无可用证据时 update 不写入 evidenceIds', async () => {
    const events = await collect(fast().run('compare', ctx([])));
    const update = events[1];
    expect(update.type).toBe('block.update');
    if (update.type === 'block.update') {
      expect('evidenceIds' in update.patch).toBe(false);
    }
  });

  it('explain：短文字段落，update 引用本轮已选资料', async () => {
    const events = await collect(
      fast().run('explain', ctx(['ev-cs336-softmax-def'], '选中的段落'))
    );
    const add = events[0];
    expect(add.type).toBe('block.add');
    if (add.type !== 'block.add') return;
    expect(add.kind).toBe('paragraph');
    expect(typeof add.props.text).toBe('string');
    expect((add.props.text as string).length).toBeLessThan(120);
    const update = events[1];
    if (update.type === 'block.update') {
      expect(update.patch).toEqual({ evidenceIds: ['ev-cs336-softmax-def'] });
    }
  });

  it('explain：优先证据不在本轮资料时回退到已选证据', async () => {
    const events = await collect(fast().run('explain', ctx(['ev-other'])));
    const update = events[1];
    if (update.type === 'block.update') {
      expect(update.patch).toEqual({ evidenceIds: ['ev-other'] });
    }
  });

  it('explain：无已选证据时不写入 evidenceIds', async () => {
    const events = await collect(fast().run('explain', ctx([])));
    const update = events[1];
    if (update.type === 'block.update') {
      expect(update.patch).toEqual({});
    }
  });

  it('wikiUpdate 留给 D：协议完整、不抛异常', async () => {
    const events = await collect(fast().run('wikiUpdate', ctx(ALL_PREFERRED)));
    expect(events).toHaveLength(1);
    expect(events[0].type).toBe('run.error');
  });
});

describe('evidenceId 解析工具', () => {
  it('parseEvidenceIds 过滤非字符串、去空白、去重', () => {
    expect(parseEvidenceIds(['ev-1', ' ev-1 ', 2, null, '', 'ev-2'])).toEqual(['ev-1', 'ev-2']);
    expect(parseEvidenceIds(' ev-single ')).toEqual(['ev-single']);
    expect(parseEvidenceIds(undefined)).toEqual([]);
    expect(parseEvidenceIds({})).toEqual([]);
  });

  it('resolveEvidenceIds 只保留本轮已选资料', () => {
    expect(resolveEvidenceIds(['ev-1', 'ev-2', 'ev-1'], ['ev-2', 'ev-3'])).toEqual(['ev-2']);
    expect(resolveEvidenceIds('ev-3', ['ev-2', 'ev-3'])).toEqual(['ev-3']);
    expect(resolveEvidenceIds(['ev-1'], [])).toEqual([]);
  });
});
