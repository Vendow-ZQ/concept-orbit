import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { makeRelation } from '../../../test/fixtures';
import { LocalGraph } from '../LocalGraph';
import { RelationList } from '../RelationList';
import { createSeedStore } from './graphTestUtils';

describe('RelationList', () => {
  it('按前置/应用/相关/在哪用过分组，展示种子关系与 CS336/CS329Z 引用', async () => {
    const store = await createSeedStore();
    const { container } = render(
      <RelationList
        conceptId="softmax"
        store={store}
        onOpenConcept={vi.fn()}
        onOpenEvidence={vi.fn()}
      />
    );
    await waitFor(() => expect(container.querySelector('[data-list-concept="softmax"]')).not.toBeNull());

    expect(container.querySelector('[data-group="prereq"]')).not.toBeNull();
    expect(container.querySelector('[data-group="applies"]')).not.toBeNull();
    expect(container.querySelector('[data-group="related"]')).not.toBeNull();
    expect(container.querySelector('[data-group="usages"]')).not.toBeNull();

    const prereqGroup = container.querySelector('[data-group="prereq"]') as HTMLElement;
    expect(prereqGroup.textContent).toContain('Attention');
    expect(prereqGroup.textContent).toContain('Softmax');

    const usagesGroup = container.querySelector('[data-group="usages"]') as HTMLElement;
    expect(usagesGroup.textContent).toContain('CS336');
    expect(usagesGroup.textContent).toContain('CS329Z');
    expect(usagesGroup.querySelectorAll('button').length).toBeGreaterThan(0);
  });

  it('点击概念打开概念，点击引用打开证据', async () => {
    const store = await createSeedStore();
    const onOpenConcept = vi.fn();
    const onOpenEvidence = vi.fn();
    const { container } = render(
      <RelationList
        conceptId="softmax"
        store={store}
        onOpenConcept={onOpenConcept}
        onOpenEvidence={onOpenEvidence}
      />
    );
    await waitFor(() => expect(container.querySelector('[data-group="prereq"]')).not.toBeNull());

    const prereqGroup = container.querySelector('[data-group="prereq"]') as HTMLElement;
    fireEvent.click(
      Array.from(prereqGroup.querySelectorAll('button')).find((btn) =>
        btn.textContent?.includes('Attention')
      )!
    );
    expect(onOpenConcept).toHaveBeenCalledWith('attention');

    const attentionPrereq = prereqGroup.querySelector(
      '[data-relation-id="rel-softmax-prereq-attention"]'
    ) as HTMLElement;
    fireEvent.click(attentionPrereq.querySelector('.graph-citation')!);
    expect(onOpenEvidence).toHaveBeenCalledWith('ev-cs336-attn-softmax', 'graph');

    const usagesGroup = container.querySelector('[data-group="usages"]') as HTMLElement;
    fireEvent.click(usagesGroup.querySelector('.graph-usage-btn')!);
    expect(onOpenEvidence).toHaveBeenCalled();
  });

  it('与局部图共享筛选：切换筛选后列表只显示对应分组', async () => {
    const store = await createSeedStore();
    const { container } = render(
      <>
        <LocalGraph
          conceptId="softmax"
          store={store}
          onOpenConcept={vi.fn()}
          onOpenEvidence={vi.fn()}
        />
        <RelationList
          conceptId="softmax"
          store={store}
          onOpenConcept={vi.fn()}
          onOpenEvidence={vi.fn()}
        />
      </>
    );
    await waitFor(() => expect(container.querySelector('[data-group="prereq"]')).not.toBeNull());

    fireEvent.click(screen.getByRole('button', { name: '前置' }));
    await waitFor(() =>
      expect(container.querySelector('[data-group="applies"]')).toBeNull()
    );
    expect(container.querySelector('[data-group="prereq"]')).not.toBeNull();
    expect(container.querySelector('[data-group="related"]')).toBeNull();
    // 前置：Softmax 中心 + Attention + Logits
    expect(container.querySelectorAll('.graph-node')).toHaveLength(3);

    fireEvent.click(screen.getByRole('button', { name: '相关' }));
    await waitFor(() => expect(container.querySelector('[data-group="related"]')).not.toBeNull());
    expect(container.querySelector('[data-group="prereq"]')).toBeNull();
    expect(container.querySelector('[data-group="applies"]')).toBeNull();
    // 相关边把 Softmax 的 6 个一跳邻居全部连成可见子图
    expect(container.querySelectorAll('.graph-node')).toHaveLength(6);
  });

  it('确认新增关系后列表同步可见，重复关系只出现一次', async () => {
    const store = await createSeedStore();
    const { container } = render(
      <RelationList
        conceptId="softmax"
        store={store}
        onOpenConcept={vi.fn()}
        onOpenEvidence={vi.fn()}
      />
    );
    await waitFor(() => expect(container.querySelector('[data-group="applies"]')).not.toBeNull());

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
      expect(container.querySelector('[data-relation-id="rel-new-softmax-attention"]')).not.toBeNull()
    );

    // 重复确认同一语义关系（不同 id）只出现一次
    await act(async () => {
      await store.putRelation(
        makeRelation({
          id: 'rel-new-softmax-attention-dup',
          from: 'attention',
          to: 'softmax',
          kind: 'related',
          evidenceIds: ['ev-cs329z-lm-softmax'],
        })
      );
    });
    await waitFor(() =>
      expect(
        container.querySelectorAll('[data-relation-id^="rel-new-softmax-attention"]')
      ).toHaveLength(1)
    );
  });
});
