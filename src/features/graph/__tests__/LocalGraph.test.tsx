import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { makeRelation } from '../../../test/fixtures';
import { LocalGraph } from '../LocalGraph';
import { createSeedStore } from './graphTestUtils';

function nodeEl(container: HTMLElement, id: string): Element {
  const el = container.querySelector(`[data-node-id="${id}"]`);
  if (!el) throw new Error(`node not found: ${id}`);
  return el;
}

describe('LocalGraph', () => {
  it('渲染种子 Softmax 局部图：节点、类别边与箭头（related 无箭头）', async () => {
    const store = await createSeedStore();
    const { container } = render(
      <LocalGraph conceptId="softmax" store={store} onOpenConcept={vi.fn()} onOpenEvidence={vi.fn()} />
    );
    await waitFor(() => expect(screen.getByText('Softmax')).toBeInTheDocument());

    expect(screen.getByText('Attention')).toBeInTheDocument();
    expect(screen.getByText('温度采样')).toBeInTheDocument();
    // 扩展后的种子：Softmax 的一跳邻居包含 Attention、温度采样、Logits、交叉熵损失、语言模型
    expect(container.querySelectorAll('[data-node-id]')).toHaveLength(6);
    // 6 个可见节点之间的诱导子图共 10 条边
    expect(container.querySelectorAll('[data-edge-id]')).toHaveLength(10);

    const prereqEdge = container.querySelector(
      '[data-edge-id="rel-softmax-prereq-attention"] .graph-edge__line'
    );
    expect(prereqEdge?.getAttribute('marker-end')).toContain('arrow-prereq');

    const relatedEdge = container.querySelector(
      '[data-edge-id="rel-attention-related-temperature-sampling"] .graph-edge__line'
    );
    expect(relatedEdge?.getAttribute('marker-end')).toBeNull();
  });

  it('筛选只隐藏元素，节点坐标不变', async () => {
    const store = await createSeedStore();
    const { container } = render(
      <LocalGraph conceptId="softmax" store={store} onOpenConcept={vi.fn()} onOpenEvidence={vi.fn()} />
    );
    await waitFor(() => expect(screen.getByText('Softmax')).toBeInTheDocument());

    const beforeX = nodeEl(container, 'attention').getAttribute('data-x');
    const beforeY = nodeEl(container, 'attention').getAttribute('data-y');

    fireEvent.click(screen.getByRole('button', { name: '前置' }));
    await waitFor(() => expect(container.querySelectorAll('[data-node-id]')).toHaveLength(3));
    expect(nodeEl(container, 'attention').getAttribute('data-x')).toBe(beforeX);
    expect(nodeEl(container, 'attention').getAttribute('data-y')).toBe(beforeY);
    expect(container.querySelector('[data-node-id="temperature-sampling"]')).toBeNull();
    expect(container.querySelectorAll('[data-edge-id]')).toHaveLength(2);

    fireEvent.click(screen.getByRole('button', { name: '全部' }));
    await waitFor(() => expect(container.querySelectorAll('[data-node-id]')).toHaveLength(6));
  });

  it('点击节点切换中心并调用 onOpenConcept；返回恢复此前焦点与筛选', async () => {
    const store = await createSeedStore();
    const onOpenConcept = vi.fn();
    const { container } = render(
      <LocalGraph
        conceptId="softmax"
        store={store}
        onOpenConcept={onOpenConcept}
        onOpenEvidence={vi.fn()}
      />
    );
    await waitFor(() => expect(screen.getByText('Softmax')).toBeInTheDocument());

    fireEvent.click(screen.getByRole('button', { name: '前置' }));
    await waitFor(() => expect(container.querySelectorAll('[data-node-id]')).toHaveLength(3));

    fireEvent.click(nodeEl(container, 'attention'));
    expect(onOpenConcept).toHaveBeenCalledWith('attention');
    await waitFor(() =>
      expect(container.querySelector('[data-graph-center="attention"]')).not.toBeNull()
    );
    expect(screen.getByRole('button', { name: /当前中心概念 Attention/ })).toBeInTheDocument();

    const back = screen.getByRole('button', { name: '返回' });
    fireEvent.click(back);
    expect(onOpenConcept).toHaveBeenLastCalledWith('softmax');
    await waitFor(() =>
      expect(container.querySelector('[data-graph-center="softmax"]')).not.toBeNull()
    );
    // 返回后筛选恢复为「前置」
    expect(screen.getByRole('button', { name: '前置' })).toHaveAttribute('aria-pressed', 'true');
    expect(container.querySelectorAll('[data-node-id]')).toHaveLength(3);
  });

  it('键盘聚焦节点高亮相邻边，Enter 打开节点', async () => {
    const store = await createSeedStore();
    const onOpenConcept = vi.fn();
    const { container } = render(
      <LocalGraph
        conceptId="softmax"
        store={store}
        onOpenConcept={onOpenConcept}
        onOpenEvidence={vi.fn()}
      />
    );
    await waitFor(() => expect(screen.getByText('Softmax')).toBeInTheDocument());

    const attentionNode = nodeEl(container, 'attention');
    expect(attentionNode.getAttribute('tabindex')).toBe('0');
    fireEvent.focus(attentionNode);
    expect(
      container
        .querySelector('[data-edge-id="rel-softmax-prereq-attention"]')
        ?.classList.contains('graph-edge--adjacent')
    ).toBe(true);
    expect(
      container
        .querySelector('[data-edge-id="rel-softmax-applies-temperature-sampling"]')
        ?.classList.contains('graph-edge--dim')
    ).toBe(true);

    fireEvent.keyDown(attentionNode, { key: 'Enter' });
    expect(onOpenConcept).toHaveBeenCalledWith('attention');
  });

  it('点击边显示关系解释与证据，点引用跳转，Esc 关闭', async () => {
    const store = await createSeedStore();
    const onOpenEvidence = vi.fn();
    const { container } = render(
      <LocalGraph
        conceptId="softmax"
        store={store}
        onOpenConcept={vi.fn()}
        onOpenEvidence={onOpenEvidence}
      />
    );
    await waitFor(() => expect(screen.getByText('Softmax')).toBeInTheDocument());

    fireEvent.click(container.querySelector('[data-edge-id="rel-softmax-prereq-attention"]')!);
    expect(screen.getByText(/Softmax 是 Attention 的前置基础/)).toBeInTheDocument();

    const citation = screen.getAllByRole('button', { name: /CS336/ })[0];
    fireEvent.click(citation);
    expect(onOpenEvidence).toHaveBeenCalledWith('ev-cs336-attn-softmax', 'graph');

    fireEvent.keyDown(window, { key: 'Escape' });
    await waitFor(() =>
      expect(screen.queryByText(/Softmax 是 Attention 的前置基础/)).not.toBeInTheDocument()
    );
  });

  it('监听 store 变化：确认新增关系后图上出现新边', async () => {
    const store = await createSeedStore();
    const { container } = render(
      <LocalGraph conceptId="softmax" store={store} onOpenConcept={vi.fn()} onOpenEvidence={vi.fn()} />
    );
    await waitFor(() => expect(screen.getByText('Softmax')).toBeInTheDocument());
    expect(container.querySelectorAll('[data-edge-id]')).toHaveLength(10);

    await act(async () => {
      await store.putRelation(
        makeRelation({
          id: 'rel-new-softmax-attention',
          from: 'softmax',
          to: 'attention',
          kind: 'related',
          evidenceIds: ['ev-cs336-attn-softmax'],
        })
      );
    });

    await waitFor(() =>
      expect(container.querySelector('[data-edge-id="rel-new-softmax-attention"]')).not.toBeNull()
    );
  });

  it('缺少 store 时显示错误提示而不崩溃', async () => {
    render(<LocalGraph conceptId="softmax" onOpenConcept={vi.fn()} onOpenEvidence={vi.fn()} />);
    await waitFor(() => expect(screen.getByText(/局部图加载失败/)).toBeInTheDocument());
  });
});
