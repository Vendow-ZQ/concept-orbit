import { describe, expect, it } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryStore } from '../../../platform/store/memoryStore';
import { seedIfEmpty } from '../../../platform/store/seedIfEmpty';
import { seedBundle } from '../../../seed';
import { EvidencePanel } from '../EvidencePanel';
import { resolveEvidenceView, splitHighlight } from '../evidence';

async function createSeedStore(): Promise<MemoryStore> {
  const store = new MemoryStore();
  await seedIfEmpty(store, seedBundle);
  return store;
}

describe('resolveEvidenceView / splitHighlight', () => {
  it('定位到对应 Evidence 与 Segment，并切分高亮', () => {
    const source = seedBundle.sources[0];
    const evidence = seedBundle.evidences.find((item) => item.id === 'ev-cs336-attn-key-dim');
    const view = resolveEvidenceView(evidence, seedBundle.sources);
    expect(view.status).toBe('ok');
    if (view.status === 'ok') {
      expect(view.source.id).toBe(source.id);
      expect(view.segment.label).toContain('Softmax 的两个主要位置');
    }
    const split = splitHighlight('abc引文xyz', '引文');
    expect(split).toEqual({ before: 'abc', match: '引文', after: 'xyz', found: true });
    expect(splitHighlight('abc', '不存在').found).toBe(false);
  });

  it('任何一层缺失都返回 missing', () => {
    expect(resolveEvidenceView(undefined, seedBundle.sources).status).toBe('missing');
    const evidence = seedBundle.evidences[0];
    expect(resolveEvidenceView(evidence, []).status).toBe('missing');
    expect(
      resolveEvidenceView({ ...evidence, segmentId: 'not-exist' }, seedBundle.sources).status
    ).toBe('missing');
  });
});

describe('EvidencePanel', () => {
  it('显示来源标题、课程版本、原文位置与摘录高亮', async () => {
    const store = await createSeedStore();
    render(<EvidencePanel evidenceId="ev-cs336-attn-key-dim" store={store} />);

    await waitFor(() => {
      expect(screen.getByText(/CS336 · Lecture 03/)).toBeInTheDocument();
    });
    expect(screen.getByText(/Spring 2026 · 2026-04-06/)).toBeInTheDocument();
    expect(screen.getByText('L03 · 9.1 Transformer 中 Softmax 的两个主要位置')).toBeInTheDocument();
    const highlight = screen.getByTestId('evidence-highlight');
    expect(highlight.tagName).toBe('MARK');
    expect(highlight.textContent).toBe(
      '| Attention | Key / Sequence Dimension | 决定如何分配信息汇总权重 |'
    );
    expect(screen.getByRole('button', { name: '返回正文' })).toBeInTheDocument();
  });

  it('找不到引文或段落时降级提示「来源缺失，请补充」而不崩溃', async () => {
    const store = await createSeedStore();
    const { rerender } = render(<EvidencePanel evidenceId="missing-evidence" store={store} />);

    await waitFor(() => {
      expect(screen.getByText('来源缺失，请补充')).toBeInTheDocument();
    });

    await store.putEvidence({
      id: 'ev-bad-segment',
      sourceId: 'cs336-l03',
      segmentId: 'segment-not-found',
      quote: '任意摘录',
    });
    rerender(<EvidencePanel evidenceId="ev-bad-segment" store={store} />);
    await waitFor(() => {
      expect(screen.getByText('来源缺失，请补充')).toBeInTheDocument();
    });
  });
});
