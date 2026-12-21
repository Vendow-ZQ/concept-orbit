import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { makeEvidence, makeRelation, makeSource } from '../../../test/fixtures';
import { EdgeEvidence } from '../EdgeEvidence';
import { resolveEvidences } from '../relationText';
import type { GraphEdge } from '../types';

const conceptNames = { a: '概念甲', b: '概念乙' };

function toEdge(overrides: Partial<GraphEdge> = {}): GraphEdge {
  return {
    id: 'r1',
    relationId: 'r1',
    from: 'a',
    to: 'b',
    kind: 'prereq',
    evidenceIds: [],
    origin: 'seed',
    direction: 'outgoing',
    ...overrides,
  };
}

describe('EdgeEvidence', () => {
  it('按 kind 生成中文说明，点击来源引用调用 onOpenEvidence', () => {
    const onOpenEvidence = vi.fn();
    const relation = makeRelation({
      id: 'r1',
      from: 'a',
      to: 'b',
      kind: 'applies',
      evidenceIds: ['ev-1'],
    });
    const evidences = resolveEvidences(
      relation.evidenceIds,
      [makeEvidence({ id: 'ev-1', quote: '摘录片段' })],
      [makeSource()]
    );
    render(
      <EdgeEvidence
        edge={toEdge({ kind: 'applies', evidenceIds: ['ev-1'] })}
        conceptNames={conceptNames}
        evidences={evidences}
        onOpenEvidence={onOpenEvidence}
      />
    );

    expect(screen.getByText(/概念甲 应用于 概念乙/)).toBeInTheDocument();
    const citation = screen.getByRole('button', { name: /CS336|TEST|测试资料/ });
    fireEvent.click(citation);
    expect(onOpenEvidence).toHaveBeenCalledWith('ev-1', 'graph');
  });

  it('手动关系显示记录者理由', () => {
    render(
      <EdgeEvidence
        edge={toEdge({
          kind: 'related',
          origin: 'user',
          manualReason: '两者在 Transformer 中配合使用',
          evidenceIds: [],
        })}
        conceptNames={conceptNames}
        evidences={[]}
        onOpenEvidence={vi.fn()}
      />
    );
    expect(screen.getByText('记录者理由：')).toBeInTheDocument();
    expect(screen.getByText(/两者在 Transformer 中配合使用/)).toBeInTheDocument();
    expect(screen.getByText(/暂无来源证据/)).toBeInTheDocument();
  });

  it('无证据时提示，不崩溃', () => {
    render(
      <EdgeEvidence
        edge={toEdge({ kind: 'related' })}
        conceptNames={conceptNames}
        evidences={[]}
        onOpenEvidence={vi.fn()}
      />
    );
    expect(screen.getByText(/概念甲 与 概念乙 相关/)).toBeInTheDocument();
    expect(screen.getByText(/暂无来源证据/)).toBeInTheDocument();
  });

  it('证据 ID 无法解析时显示补充来源提示', () => {
    const evidences = resolveEvidences(['missing-ev'], [], []);
    render(
      <EdgeEvidence
        edge={toEdge({ evidenceIds: ['missing-ev'] })}
        conceptNames={conceptNames}
        evidences={evidences}
        onOpenEvidence={vi.fn()}
      />
    );
    expect(screen.getByText(/来源缺失，请补充（missing-ev）/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /TEST|测试资料/ })).not.toBeInTheDocument();
  });

  it('关闭按钮调用 onClose', () => {
    const onClose = vi.fn();
    render(
      <EdgeEvidence
        edge={toEdge()}
        conceptNames={conceptNames}
        evidences={[]}
        onOpenEvidence={vi.fn()}
        onClose={onClose}
      />
    );
    fireEvent.click(screen.getByRole('button', { name: '关闭关系说明' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
