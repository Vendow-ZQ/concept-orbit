import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type {
  BlockEvent,
  GenerationAction,
  GenerationContext,
  GenerationSource,
  Store,
} from '../../../contracts';
import { MemoryStore } from '../../../platform/store/memoryStore';
import { seedIfEmpty } from '../../../platform/store/seedIfEmpty';
import { seedBundle } from '../../../seed';
import { TEST_TIME, makePage, makeParagraphBlock } from '../../../test/fixtures';
import { NavigationProvider } from '../../shell/NavigationProvider';
import { PanelHost } from '../../shell/PanelHost';
import { ConceptPreview } from '../ConceptPreview';
import { ResearchView } from '../ResearchView';
import { clearPageLocationMemory } from '../locationMemory';

const originalScrollTo = window.scrollTo;

async function createSeedStore(): Promise<MemoryStore> {
  const store = new MemoryStore();
  await seedIfEmpty(store, seedBundle);
  return store;
}

function renderResearch(store: Store, generationSource?: GenerationSource) {
  return render(
    <NavigationProvider>
      <ResearchView
        pageId="softmax-where-used"
        store={store}
        {...(generationSource ? { generationSource } : {})}
      />
      <PanelHost />
    </NavigationProvider>
  );
}

function createRecordingSource() {
  const calls: Array<{ action: GenerationAction; ctx: GenerationContext }> = [];
  const source: GenerationSource = {
    origin: 'local',
    async *run(action, ctx): AsyncIterable<BlockEvent> {
      calls.push({ action, ctx });
      const requestId = `test-${calls.length}`;
      if (action === 'compare') {
        const blockId = `${requestId}-compare`;
        yield {
          requestId,
          seq: 1,
          type: 'block.add',
          blockId,
          kind: 'compare',
          props: {
            title: '对照结果（测试）',
            columns: ['Attention（CS336）', '生成采样（CS329Z）'],
            rows: [
              {
                dimension: '归一化对象',
                left: 'Key 位置',
                right: '候选 Token',
                evidenceIds: ['ev-cs336-attn-key-dim'],
              },
            ],
            caption: '本地示例',
          },
        };
        yield {
          requestId,
          seq: 2,
          type: 'block.update',
          blockId,
          patch: { evidenceIds: ['ev-cs336-attn-key-dim', 'ev-cs329z-lm-softmax'] },
        };
        yield { requestId, seq: 3, type: 'run.done' };
        return;
      }
      if (action === 'experiment') {
        const blockId = `${requestId}-exp`;
        yield {
          requestId,
          seq: 1,
          type: 'block.add',
          blockId,
          kind: 'experiment',
          props: {
            title: '温度实验（测试）',
            template: 'softmax.temperature',
            logits: [2, 1, 0],
            initialTemperature: 1,
            caption: '本地示例',
          },
        };
        yield {
          requestId,
          seq: 2,
          type: 'block.update',
          blockId,
          patch: { observation: '观察记录', evidenceIds: ['ev-cs329z-temperature-formula'] },
        };
        yield { requestId, seq: 3, type: 'run.done' };
        return;
      }
      yield {
        requestId,
        seq: 1,
        type: 'block.add',
        blockId: `${requestId}-p`,
        kind: 'paragraph',
        props: { text: '本地示例解释（测试）', caption: '本地示例' },
      };
      yield { requestId, seq: 2, type: 'run.done' };
    },
  };
  return { source, calls };
}

function createDeferredSource() {
  const calls: Array<{ action: GenerationAction; ctx: GenerationContext }> = [];
  const queue: BlockEvent[] = [];
  let closed = false;
  let wake: (() => void) | null = null;
  const notify = () => {
    const current = wake;
    wake = null;
    current?.();
  };
  const source: GenerationSource = {
    origin: 'local',
    async *run(action, ctx): AsyncIterable<BlockEvent> {
      calls.push({ action, ctx });
      while (true) {
        if (queue.length > 0) {
          yield queue.shift() as BlockEvent;
          continue;
        }
        if (closed) return;
        await new Promise<void>((resolve) => {
          wake = resolve;
        });
      }
    },
  };
  return {
    source,
    calls,
    push: (event: BlockEvent) => {
      queue.push(event);
      notify();
    },
    close: () => {
      closed = true;
      notify();
    },
  };
}

beforeEach(() => {
  clearPageLocationMemory();
  window.history.replaceState(null, '', '#/research/softmax-where-used');
  window.scrollTo = vi.fn() as unknown as typeof window.scrollTo;
  Object.defineProperty(window, 'scrollY', { value: 0, writable: true, configurable: true });
});

afterEach(() => {
  window.scrollTo = originalScrollTo;
  try {
    window.getSelection()?.removeAllRanges();
  } catch {
    // ignore
  }
});

describe('ResearchView 阅读与引文', () => {
  it('打开种子研究页：加载态、阅读宽度与两条引文可见', async () => {
    const store = await createSeedStore();
    const { container } = renderResearch(store);
    expect(screen.getByText('加载中…')).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Softmax 在哪里用' })).toBeInTheDocument();
    });

    const article = container.querySelector('.research-view') as HTMLElement;
    expect(article.style.maxWidth).toBe('var(--reading-width)');

    const intro = container.querySelector(
      '[data-paragraph-id="blk-softmax-intro"]'
    ) as HTMLElement;
    const citations = within(intro).getAllByRole('button', { name: /引文 · / });
    expect(citations).toHaveLength(2);
    expect(citations[0]).toHaveAttribute('data-evidence-id', 'ev-cs336-attn-key-dim');
    expect(citations[1]).toHaveAttribute('data-evidence-id', 'ev-cs329z-lm-softmax');
  });

  it('点击引文打开右栏对应摘录并高亮；关闭右栏回到原阅读位置', async () => {
    const store = await createSeedStore();
    Object.defineProperty(window, 'scrollY', { value: 240, writable: true, configurable: true });
    const { container } = renderResearch(store);
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Softmax 在哪里用' })).toBeInTheDocument();
    });

    const intro = container.querySelector(
      '[data-paragraph-id="blk-softmax-intro"]'
    ) as HTMLElement;
    fireEvent.click(within(intro).getByRole('button', { name: /引文 · CS336/ }));

    await waitFor(() => {
      expect(screen.getByTestId('evidence-panel')).toBeInTheDocument();
    });
    expect(screen.getByText(/CS336 · Lecture 03/)).toBeInTheDocument();
    expect(screen.getByText(/Spring 2026 · 2026-04-06/)).toBeInTheDocument();
    expect(
      screen.getByText('L03 · 9.1 Transformer 中 Softmax 的两个主要位置')
    ).toBeInTheDocument();
    expect(screen.getByTestId('evidence-highlight').textContent).toBe(
      '| Attention | Key / Sequence Dimension | 决定如何分配信息汇总权重 |'
    );

    fireEvent.click(screen.getByRole('button', { name: '返回正文' }));
    await waitFor(() => {
      expect(screen.queryByTestId('evidence-panel')).not.toBeInTheDocument();
    });
    expect(window.scrollTo).toHaveBeenCalledWith(0, 240);

    // 第二条引文同样定位到对应摘录
    Object.defineProperty(window, 'scrollY', { value: 120, writable: true, configurable: true });
    fireEvent.click(within(intro).getByRole('button', { name: /引文 · CS329Z/ }));
    await waitFor(() => {
      expect(screen.getByTestId('evidence-panel')).toBeInTheDocument();
    });
    expect(screen.getByText(/CS329Z · Lecture 02/)).toBeInTheDocument();
    expect(screen.getByText(/Fall 2026 · 2026-09-28/)).toBeInTheDocument();
    expect(screen.getByTestId('evidence-highlight').textContent).toBe(
      '我们通过 Softmax 函数，将它们转化为所有数值都在 0 到 1 之间、总和为 1 的概率分布。'
    );
  });

  it('记录滚动位置与选中块，重新进入页面时恢复', async () => {
    const store = await createSeedStore();
    const { container, unmount } = renderResearch(store);
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Softmax 在哪里用' })).toBeInTheDocument();
    });

    const intro = container.querySelector('[data-paragraph-id="blk-softmax-intro"]') as HTMLElement;
    Object.defineProperty(window, 'scrollY', { value: 320, writable: true, configurable: true });
    fireEvent.click(intro);
    fireEvent.scroll(window);
    unmount();

    renderResearch(store);
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Softmax 在哪里用' })).toBeInTheDocument();
    });
    await waitFor(() => {
      expect(window.scrollTo).toHaveBeenCalledWith(0, 320);
    });
    await waitFor(() => {
      expect(document.activeElement?.getAttribute('data-block-id')).toBe('blk-softmax-intro');
    });
  });

  it('无引文页面显示空态提示', async () => {
    const store = new MemoryStore();
    await store.init();
    await store.putPage(
      makePage({
        id: 'empty-page',
        title: '空页',
        blocks: [makeParagraphBlock({ id: 'p-empty', evidenceIds: [], text: '没有任何引文的段落。' })],
      })
    );
    await store.putSession({
      activePageId: 'empty-page',
      selectedSourceIds: [],
      savedAt: TEST_TIME,
    });

    render(
      <NavigationProvider>
        <ResearchView pageId="empty-page" store={store} />
        <PanelHost />
      </NavigationProvider>
    );

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: '空页' })).toBeInTheDocument();
    });
    expect(screen.getByText('本段暂无引文')).toBeInTheDocument();
    expect(screen.getByText(/本页暂无引文/)).toBeInTheDocument();
  });
});

describe('ResearchView 概念预览', () => {
  it('点击术语 Softmax 出现概念摘要，展开局部图并切换标签不重置正文位置', async () => {
    const store = await createSeedStore();
    Object.defineProperty(window, 'scrollY', { value: 180, writable: true, configurable: true });
    const { container } = renderResearch(store);
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Softmax 在哪里用' })).toBeInTheDocument();
    });

    fireEvent.click(screen.getAllByRole('button', { name: 'Softmax' })[0]);
    await waitFor(() => {
      expect(screen.getByTestId('concept-preview')).toBeInTheDocument();
    });
    expect(
      screen.getByText('把一组实数分数转换成总和为 1 的正权重；每个输出由所有候选项的相对分差决定。')
    ).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: '定义' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: '关系' }));
    fireEvent.click(screen.getByRole('button', { name: '展开局部图' }));
    expect(screen.getByTestId('local-graph-region')).toBeInTheDocument();
    expect(screen.getByTestId('relation-list-region')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: '在哪用过' }));
    expect(screen.getByRole('button', { name: 'Softmax 在哪里用' })).toBeInTheDocument();

    expect(window.location.hash).toBe('#/research/softmax-where-used');
    expect(window.scrollTo).not.toHaveBeenCalled();
    expect(container.querySelector('[data-page-id="softmax-where-used"]')).toBeInTheDocument();
    // 正文仍在原位置渲染，实验块参数未被重置
    expect(container.querySelector('[data-block-id="blk-softmax-temperature"]')).toBeInTheDocument();
  });

  it('概念不存在时显示无概念提示', async () => {
    const store = await createSeedStore();
    render(<ConceptPreview conceptId="missing-concept" store={store} />);
    await waitFor(() => {
      expect(screen.getByText('未找到概念')).toBeInTheDocument();
    });
  });
});

describe('ResearchView 选区与提问动作', () => {
  it('选区工具条把选中文字、证据与本轮资料传入生成上下文，并展示本地示例徽标', async () => {
    const store = await createSeedStore();
    const recording = createRecordingSource();
    const { container } = renderResearch(store, recording.source);
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Softmax 在哪里用' })).toBeInTheDocument();
    });

    const paragraph = container.querySelector(
      '[data-paragraph-id="blk-softmax-intro"] p.research-paragraph'
    ) as HTMLElement;
    const walker = document.createTreeWalker(paragraph, NodeFilter.SHOW_TEXT);
    let targetNode: Node | null = null;
    while (walker.nextNode()) {
      if (walker.currentNode.textContent?.includes('候选 Key 位置归一化')) {
        targetNode = walker.currentNode;
        break;
      }
    }
    expect(targetNode).not.toBeNull();
    const content = targetNode?.textContent ?? '';
    const start = content.indexOf('候选 Key 位置归一化');
    const range = document.createRange();
    range.setStart(targetNode as Node, start);
    range.setEnd(targetNode as Node, start + '候选 Key 位置归一化'.length);
    const selection = window.getSelection() as Selection;
    selection.removeAllRanges();
    selection.addRange(range);
    fireEvent.mouseUp(paragraph);

    const toolbar = await screen.findByRole('toolbar', { name: '选区操作' });
    expect(within(toolbar).getByRole('button', { name: '解释' })).toBeInTheDocument();
    expect(within(toolbar).getByRole('button', { name: '用其他来源对照' })).toBeInTheDocument();

    fireEvent.click(within(toolbar).getByRole('button', { name: '用其他来源对照' }));
    await waitFor(() => {
      expect(recording.calls).toHaveLength(1);
    });
    expect(recording.calls[0].action).toBe('compare');
    expect(recording.calls[0].ctx.paragraphText).toBe('候选 Key 位置归一化');
    expect(recording.calls[0].ctx.selectedEvidenceIds).toEqual(
      expect.arrayContaining([
        'ev-cs336-attn-key-dim',
        'ev-cs329z-lm-softmax',
        'ev-cs336-attn-softmax',
        'ev-cs329z-next-token',
      ])
    );
    expect(recording.calls[0].ctx.selectedSourceIds).toEqual(['cs336-l03', 'cs329z-l02']);

    await waitFor(() => {
      expect(screen.getByTestId('runtime-blocks')).toBeInTheDocument();
    });
    expect(screen.getByTestId('runtime-origin-badge')).toHaveTextContent('本地示例');
    expect(screen.getByText('对照结果（测试）')).toBeInTheDocument();
  });

  it('页底提问支持同义请求，未覆盖时给出可做操作提示', async () => {
    const store = await createSeedStore();
    const recording = createRecordingSource();
    renderResearch(store, recording.source);
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Softmax 在哪里用' })).toBeInTheDocument();
    });

    const textarea = screen.getByLabelText('就这段继续问');
    fireEvent.change(textarea, { target: { value: '试一下温度' } });
    fireEvent.keyDown(textarea, { key: 'Enter' });

    await waitFor(() => {
      expect(recording.calls).toHaveLength(1);
    });
    expect(recording.calls[0].action).toBe('experiment');
    expect(textarea).toHaveValue('');

    fireEvent.change(textarea, { target: { value: '今天天气怎么样' } });
    fireEvent.keyDown(textarea, { key: 'Enter' });
    await waitFor(() => {
      expect(screen.getByText(/本地示例暂不支持这条自由提问/)).toBeInTheDocument();
    });
    expect(recording.calls).toHaveLength(1);
  });
});

describe('ResearchView 生成流与保留到本页', () => {
  it('保留运行中块调用 store.putPage 写入参数/证据/说明，并清掉运行态', async () => {
    const store = await createSeedStore();
    const putPageSpy = vi.spyOn(store, 'putPage');
    const recording = createRecordingSource();
    renderResearch(store, recording.source);
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Softmax 在哪里用' })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: '试一下温度' }));
    await waitFor(() => {
      expect(screen.getByTestId('runtime-blocks')).toBeInTheDocument();
    });
    const runtime = screen.getByTestId('runtime-blocks');
    expect(within(runtime).getByTestId('runtime-origin-badge')).toHaveTextContent('本地示例');
    await waitFor(() => {
      expect(within(runtime).getByRole('status')).toHaveTextContent('已完成');
    });

    fireEvent.click(within(runtime).getByRole('button', { name: '保留到本页' }));

    await waitFor(async () => {
      const page = await store.getPage('softmax-where-used');
      expect(page?.blocks.some((block) => block.id === 'test-1-exp')).toBe(true);
    });
    const page = await store.getPage('softmax-where-used');
    const kept = page?.blocks.find((block) => block.id === 'test-1-exp');
    expect(kept).toMatchObject({
      kind: 'experiment',
      evidenceIds: ['ev-cs329z-temperature-formula'],
      observation: '观察记录',
      params: { template: 'softmax.temperature', logits: [2, 1, 0], temperature: 1 },
    });
    expect(putPageSpy).toHaveBeenCalled();

    await waitFor(() => {
      expect(screen.queryByTestId('runtime-blocks')).not.toBeInTheDocument();
    });

    // 重新挂载（模拟刷新）后持久块仍在
    cleanup();
    renderResearch(store, recording.source);
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Softmax 在哪里用' })).toBeInTheDocument();
    });
    expect(document.querySelector('[data-block-id="test-1-exp"]')).toBeInTheDocument();
  });

  it('存储失败时提示保存失败且保留运行态供重试', async () => {
    const store = await createSeedStore();
    vi.spyOn(store, 'putPage').mockRejectedValue(new Error('磁盘已满'));
    const recording = createRecordingSource();
    renderResearch(store, recording.source);
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Softmax 在哪里用' })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: '试一下温度' }));
    await waitFor(() => {
      expect(screen.getByTestId('runtime-blocks')).toBeInTheDocument();
    });
    const runtime = screen.getByTestId('runtime-blocks');
    await waitFor(() => {
      expect(within(runtime).getByRole('status')).toHaveTextContent('已完成');
    });
    fireEvent.click(within(runtime).getByRole('button', { name: '保留到本页' }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('保存失败：磁盘已满');
    });
    expect(screen.getByTestId('runtime-blocks')).toBeInTheDocument();
  });

  it('取消后迟到的旧事件不修改草稿或已保存块', async () => {
    const store = await createSeedStore();
    const deferred = createDeferredSource();
    renderResearch(store, deferred.source);
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Softmax 在哪里用' })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: '试一下温度' }));
    await waitFor(() => {
      expect(deferred.calls).toHaveLength(1);
    });

    act(() => {
      deferred.push({
        requestId: 'r1',
        seq: 1,
        type: 'block.add',
        blockId: 'draft-exp',
        kind: 'experiment',
        props: {
          title: '草稿实验',
          template: 'softmax.temperature',
          logits: [2, 1, 0],
          initialTemperature: 1,
        },
      });
    });
    await waitFor(() => {
      expect(document.querySelector('[data-runtime-block-id="draft-exp"]')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: '取消' }));
    expect(screen.getByText(/已取消本次生成/)).toBeInTheDocument();

    act(() => {
      deferred.push({
        requestId: 'r1',
        seq: 2,
        type: 'block.update',
        blockId: 'draft-exp',
        patch: { observation: '迟到内容' },
      });
      deferred.push({
        requestId: 'r1',
        seq: 3,
        type: 'block.add',
        blockId: 'late-exp',
        kind: 'experiment',
        props: {
          title: '迟到实验',
          template: 'softmax.temperature',
          logits: [2, 1, 0],
          initialTemperature: 1,
        },
      });
    });

    await waitFor(() => {
      expect(screen.queryByText('迟到内容')).not.toBeInTheDocument();
      expect(screen.queryByDisplayValue('迟到内容')).not.toBeInTheDocument();
    });
    expect(document.querySelector('[data-runtime-block-id="late-exp"]')).toBeNull();
    expect(document.querySelector('[data-runtime-block-id="draft-exp"]')).toBeInTheDocument();
    expect(document.querySelectorAll('[data-runtime-block-id]')).toHaveLength(1);
    deferred.close();
  });
});

describe('ResearchView 本轮资料', () => {
  it('移除本轮资料写回 store.putSession，只影响下一次操作，重开页面仍保留选择', async () => {
    const store = await createSeedStore();
    const recording = createRecordingSource();
    const { unmount } = renderResearch(store, recording.source);
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Softmax 在哪里用' })).toBeInTheDocument();
    });

    const removeCs336 = screen.getByRole('button', { name: /移除资料 CS336/ });

    fireEvent.click(screen.getByRole('button', { name: '用其他来源对照' }));
    await waitFor(() => {
      expect(recording.calls).toHaveLength(1);
    });
    await waitFor(() => {
      expect(screen.getByTestId('runtime-blocks')).toBeInTheDocument();
    });
    const firstRuntime = screen.getByTestId('runtime-blocks');

    fireEvent.click(removeCs336);
    await waitFor(async () => {
      const session = await store.getSession();
      expect(session?.selectedSourceIds).toEqual(['cs329z-l02']);
    });
    // 已生成的结果不受影响
    expect(screen.getByTestId('runtime-blocks')).toBe(firstRuntime);

    fireEvent.click(screen.getByRole('button', { name: '用其他来源对照' }));
    await waitFor(() => {
      expect(recording.calls).toHaveLength(2);
    });
    expect(recording.calls[0].ctx.selectedSourceIds).toEqual(['cs336-l03', 'cs329z-l02']);
    expect(recording.calls[1].ctx.selectedSourceIds).toEqual(['cs329z-l02']);

    unmount();
    renderResearch(store, recording.source);
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Softmax 在哪里用' })).toBeInTheDocument();
    });
    expect(screen.queryByRole('button', { name: /移除资料 CS336/ })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /移除资料 CS329Z/ })).toBeInTheDocument();
  });
});
