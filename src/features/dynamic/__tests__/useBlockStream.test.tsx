import { useMemo } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import type {
  Block,
  BlockEvent,
  ExperimentParams,
  GenerationContext,
  GenerationSource,
} from '../../../contracts';
import { BlockRenderer } from '../BlockRenderer';
import { createLocalScripts } from '../localScripts';
import { runtimeBlocksToBlocks } from '../runtimeBlock';
import { useBlockStream } from '../useBlockStream';

const CTX: GenerationContext = {
  selectedEvidenceIds: ['ev-cs329z-temperature-formula', 'ev-cs329z-temperature-shape'],
  selectedSourceIds: ['cs329z-l02'],
};

function createGatedExperimentSource(requestId = 'req-gated') {
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  const source: GenerationSource = {
    origin: 'local',
    async *run(): AsyncGenerator<BlockEvent, void, void> {
      yield {
        requestId,
        seq: 1,
        type: 'block.add',
        blockId: 'exp-1',
        kind: 'experiment',
        props: {
          template: 'softmax.temperature',
          logits: [2, 1, 0],
          initialTemperature: 1,
          title: '温度实验：固定 logits [2, 1, 0]',
          caption: '本地示例',
        },
      };
      await gate;
      yield {
        requestId,
        seq: 2,
        type: 'block.update',
        blockId: 'exp-1',
        patch: { evidenceIds: ['ev-1'] },
      };
      yield { requestId, seq: 3, type: 'run.done' };
    },
  };
  return { source, release };
}

interface HarnessProps {
  source: GenerationSource;
  action?: 'experiment';
  ctx?: GenerationContext;
  onKeep: (block: Block, runtime: { params?: ExperimentParams; observation?: string }) => void;
}

function StreamHarness({ source, action = 'experiment', ctx = CTX, onKeep }: HarnessProps) {
  const stream = useBlockStream();
  const blocks = useMemo(() => runtimeBlocksToBlocks(stream.blocks), [stream.blocks]);
  return (
    <div>
      <button
        type="button"
        onClick={() => {
          void stream.start(source, action, ctx);
        }}
      >
        启动
      </button>
      <button type="button" onClick={stream.cancel}>
        取消
      </button>
      <span data-testid="active">{stream.activeRequestId ?? 'none'}</span>
      <span data-testid="error">{stream.error ?? ''}</span>
      <BlockRenderer
        blocks={blocks}
        interactions={stream.interactions}
        onInteractionChange={(blockId, patch) => {
          if (patch.temperature !== undefined) stream.setTemperature(blockId, patch.temperature);
        }}
        onKeep={onKeep}
        onEditText={() => undefined}
        onOpenConcept={() => undefined}
        onOpenEvidence={() => undefined}
      />
    </div>
  );
}

describe('useBlockStream · 增量事件与交互值保留', () => {
  it('block.add 后即可操作；改温度到 0.7，block.update 到达后仍为 0.7，保留到本页收到 0.7', async () => {
    const onKeep = vi.fn();
    const { source, release } = createGatedExperimentSource();
    render(<StreamHarness source={source} onKeep={onKeep} />);

    fireEvent.click(screen.getByRole('button', { name: '启动' }));
    const slider = (await screen.findByRole('slider', { name: '温度' })) as HTMLInputElement;
    expect(slider.value).toBe('1');

    // block.update 尚未到达：无出处，显示补充来源；滑杆已可用
    expect(screen.getByText('补充来源')).toBeInTheDocument();
    fireEvent.change(slider, { target: { value: '0.7' } });
    expect(slider.value).toBe('0.7');
    expect(screen.getByTestId('temperature-value')).toHaveTextContent('T = 0.7');
    const probAt07 = screen.getByTestId('prob-value-0').textContent;

    // 投递 block.update（带 evidenceIds）与 run.done
    await act(async () => {
      release();
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    await waitFor(() => {
      expect(screen.getByTestId('active')).toHaveTextContent('none');
    });
    expect(screen.getByRole('button', { name: /ev-1/ })).toBeInTheDocument();
    expect(screen.queryByText('补充来源')).toBeNull();

    // 温度与概率保持不变
    expect((screen.getByRole('slider', { name: '温度' }) as HTMLInputElement).value).toBe('0.7');
    expect(screen.getByTestId('temperature-value')).toHaveTextContent('T = 0.7');
    expect(screen.getByTestId('prob-value-0').textContent).toBe(probAt07);

    fireEvent.click(screen.getByRole('button', { name: '保留到本页' }));
    expect(onKeep).toHaveBeenCalledTimes(1);
    const [keptBlock, runtime] = onKeep.mock.calls[0];
    expect(keptBlock.kind).toBe('experiment');
    expect(keptBlock.params.temperature).toBe(0.7);
    expect(keptBlock.evidenceIds).toEqual(['ev-1']);
    expect(runtime.params?.temperature).toBe(0.7);
  });

  it('取消请求后旧事件不改 state', async () => {
    const { source, release } = createGatedExperimentSource('req-cancel');
    const { result } = renderHook(() => useBlockStream());

    let startPromise!: Promise<void>;
    act(() => {
      startPromise = result.current.start(source, 'experiment', CTX);
    });
    await waitFor(() => {
      expect(result.current.blocks).toHaveLength(1);
    });
    expect(result.current.blocks[0].status).toBe('streaming');
    expect(result.current.blocks[0].evidenceIds).toEqual([]);
    expect(result.current.activeRequestId).toBe('req-cancel');

    act(() => {
      result.current.setTemperature('exp-1', 0.7);
    });
    act(() => {
      result.current.cancel();
    });
    expect(result.current.activeRequestId).toBeNull();

    await act(async () => {
      release();
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    await startPromise;

    // 旧请求的 update / run.done 均被丢弃：证据未写入，块仍为 streaming
    expect(result.current.blocks).toHaveLength(1);
    expect(result.current.blocks[0].evidenceIds).toEqual([]);
    expect(result.current.blocks[0].status).toBe('streaming');
    expect(result.current.error).toBeNull();
    // 交互态仍保留
    expect(result.current.interactions['exp-1']?.temperature).toBe(0.7);
  });

  it('start 新请求会取消旧请求并清空草稿', async () => {
    const first = createGatedExperimentSource('req-1');
    const second = createGatedExperimentSource('req-2');
    const { result } = renderHook(() => useBlockStream());

    let firstPromise!: Promise<void>;
    act(() => {
      firstPromise = result.current.start(first.source, 'experiment', CTX);
    });
    await waitFor(() => expect(result.current.blocks).toHaveLength(1));

    let secondPromise!: Promise<void>;
    act(() => {
      secondPromise = result.current.start(second.source, 'experiment', CTX);
    });
    await waitFor(() => expect(result.current.activeRequestId).toBe('req-2'));
    expect(result.current.blocks).toHaveLength(1);
    expect(result.current.blocks[0].status).toBe('streaming');

    await act(async () => {
      first.release();
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    await firstPromise;
    // 旧请求迟到事件不影响新请求的草稿
    expect(result.current.blocks[0].evidenceIds).toEqual([]);
    expect(result.current.blocks[0].status).toBe('streaming');

    await act(async () => {
      second.release();
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    await secondPromise;
    expect(result.current.blocks[0].evidenceIds).toEqual(['ev-1']);
    expect(result.current.blocks[0].status).toBe('done');
  });

  it('setTemperature 限制在 0.05–2.0 并忽略非法值', () => {
    const { result } = renderHook(() => useBlockStream());
    act(() => {
      result.current.setTemperature('b1', 0.7);
    });
    expect(result.current.interactions.b1.temperature).toBe(0.7);
    act(() => {
      result.current.setTemperature('b1', 9);
    });
    expect(result.current.interactions.b1.temperature).toBe(2);
    act(() => {
      result.current.setTemperature('b1', 0);
    });
    expect(result.current.interactions.b1.temperature).toBe(0.05);
    act(() => {
      result.current.setTemperature('b1', Number.NaN);
    });
    expect(result.current.interactions.b1.temperature).toBe(0.05);
  });

  it('接入 localScripts：完整增量序列后块完成且证据只来自本轮资料', async () => {
    const source = createLocalScripts({ minDelayMs: 5, maxDelayMs: 10 });
    const { result } = renderHook(() => useBlockStream());

    await act(async () => {
      await result.current.start(source, 'experiment', {
        selectedEvidenceIds: ['ev-cs329z-temperature-formula', 'ev-not-selected'],
        selectedSourceIds: ['cs329z-l02'],
      });
    });

    expect(result.current.origin).toBe('local');
    expect(result.current.blocks).toHaveLength(1);
    expect(result.current.blocks[0].status).toBe('done');
    expect(result.current.blocks[0].evidenceIds).toEqual(['ev-cs329z-temperature-formula']);
    expect(result.current.error).toBeNull();
  });

  it('接入 localScripts：本轮无已选证据时不写入证据且无错误', async () => {
    const source = createLocalScripts({ minDelayMs: 5, maxDelayMs: 10 });
    const { result } = renderHook(() => useBlockStream());

    await act(async () => {
      await result.current.start(source, 'experiment', {
        selectedEvidenceIds: [],
        selectedSourceIds: [],
      });
    });
    expect(result.current.blocks[0].evidenceIds).toEqual([]);
    expect(result.current.blocks[0].status).toBe('done');
  });
});
