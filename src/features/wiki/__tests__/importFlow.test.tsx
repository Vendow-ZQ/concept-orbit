import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { ChangeSet, Concept, Evidence, Relation } from '../../../contracts';
import { MemoryStore } from '../../../platform/store/memoryStore';
import { seedIfEmpty } from '../../../platform/store/seedIfEmpty';
import { seedBundle } from '../../../seed';
import { NavigationProvider } from '../../shell/NavigationProvider';
import { PanelHost } from '../../shell/PanelHost';
import { ChangePreview } from '../ChangePreview';
import { ImportDialog } from '../ImportDialog';
import { ImportPreview } from '../ImportPreview';
import { SourcesView } from '../SourcesView';
import { WikiUpdateBlock } from '../WikiUpdateBlock';
import { WikiView } from '../WikiView';
import { confirmChangeSet, createChangeSet } from '../changeset';
import { createImportSource } from '../importSource';
import snippet from '../../../../docs/demo/import-snippet.md?raw';

async function seededStore(): Promise<MemoryStore> {
  const store = new MemoryStore();
  await seedIfEmpty(store, seedBundle);
  return store;
}

function demoSource() {
  return createImportSource(
    {
      title: '温度采样：让分布变尖或变平',
      content: snippet,
      url: 'https://example.com/temperature',
      section: '补充摘录',
      page: 'p. 3',
    },
    'demo'
  );
}

describe('ImportDialog', () => {
  it('粘贴摘录并保存：写入 Source 与 SourceSegment', async () => {
    const store = await seededStore();
    const onSaved = vi.fn();
    render(<ImportDialog store={store} onClose={() => {}} onSaved={onSaved} />);

    fireEvent.change(screen.getByLabelText('摘录内容'), { target: { value: snippet } });
    fireEvent.change(screen.getByLabelText('标题'), {
      target: { value: '温度采样：让分布变尖或变平' },
    });
    fireEvent.change(screen.getByLabelText('来源链接（可选）'), {
      target: { value: 'https://example.com/t' },
    });
    fireEvent.change(screen.getByLabelText('章节（可选）'), {
      target: { value: 'L02 · 1.3' },
    });
    fireEvent.change(screen.getByLabelText('页码 / 时间段（可选）'), {
      target: { value: 'p. 12' },
    });
    fireEvent.click(screen.getByRole('button', { name: '保存原文并预览关联' }));

    await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1));
    const source = onSaved.mock.calls[0][0] as ReturnType<typeof demoSource>;
    expect(source.title).toBe('温度采样：让分布变尖或变平');
    expect(source.url).toBe('https://example.com/t');
    expect(source.segments).toHaveLength(1);
    expect(source.segments[0].label).toBe('L02 · 1.3 · p. 12');
    expect(source.segments[0].text).toBe(snippet.trim());

    const stored = await store.getSources();
    expect(stored.some((item) => item.id === source.id)).toBe(true);
  });
});

describe('ImportPreview 与 ChangePreview 流程', () => {
  let store: MemoryStore;

  beforeEach(async () => {
    store = await seededStore();
  });

  it('识别已有概念「温度采样」并提示提及位置', async () => {
    const source = demoSource();
    await store.putSource(source);
    render(<ImportPreview store={store} source={source} onClose={() => {}} />);

    expect(await screen.findByText('识别到的已有概念（2）')).toBeInTheDocument();
    expect(screen.getAllByText('温度采样').length).toBeGreaterThan(0);
    expect(screen.getAllByText('精确名称').length).toBeGreaterThan(0);
    expect(screen.getAllByText(/处提及/).length).toBeGreaterThan(0);
    expect(screen.getByRole('button', { name: /创建概念「Top-p 采样」/ })).toBeInTheDocument();
  });

  it('取消预览保留原文且 Wiki 与关系不变', async () => {
    const source = demoSource();
    await store.putSource(source);
    const onClose = vi.fn();
    const beforeConcept = await store.getConcept('temperature-sampling');
    const beforeRelations = await store.getRelations();

    render(<ImportPreview store={store} source={source} onClose={onClose} />);
    await screen.findByText('识别到的已有概念（2）');
    fireEvent.click(screen.getByRole('button', { name: '取消（保留原文）' }));

    expect(onClose).toHaveBeenCalledTimes(1);
    const sources = await store.getSources();
    expect(sources.find((item) => item.id === source.id)?.segments[0].text).toContain('温度采样');
    const afterConcept = await store.getConcept('temperature-sampling');
    expect(afterConcept?.wiki.revision).toBe(beforeConcept?.wiki.revision);
    expect(afterConcept?.wiki.sections).toHaveLength(beforeConcept?.wiki.sections.length ?? 0);
    expect(await store.getRelations()).toHaveLength(beforeRelations.length);
  });

  it('创建新概念、勾选关系、确认后写入并幂等重复确认', async () => {
    const source = demoSource();
    await store.putSource(source);
    const beforeRelations = await store.getRelations();

    render(<ImportPreview store={store} source={source} onClose={() => {}} />);
    await screen.findByText('识别到的已有概念（2）');

    // 创建新概念 Top-p 采样
    fireEvent.click(screen.getByRole('button', { name: /创建概念「Top-p 采样」/ }));
    await screen.findByText('更新到新概念「Top-p 采样」');
    const concepts = await store.getConcepts();
    const topP = concepts.find((concept) => concept.name === 'Top-p 采样');
    expect(topP).toBeDefined();

    // 关系默认不勾选；勾选 温度采样 ↔ Top-p 采样
    const relationCheckbox = await screen.findByRole('checkbox', {
      name: /温度采样 ↔ Top-p 采样/,
    });
    expect(relationCheckbox).not.toBeChecked();
    fireEvent.click(relationCheckbox);

    fireEvent.click(screen.getByRole('button', { name: '生成变更预览' }));

    // 生成预览后、确认前：Wiki 与关系都未变，ChangeSet 为 pending
    await screen.findByRole('button', { name: '确认更新' });
    const pendingSets = await store.getChangeSets();
    expect(pendingSets).toHaveLength(1);
    expect(pendingSets[0].status).toBe('pending');
    expect(pendingSets[0].newRelations).toHaveLength(1);
    expect((await store.getConcept('temperature-sampling'))?.wiki.revision).toBe(1);
    expect(await store.getRelations()).toHaveLength(beforeRelations.length);

    // 确认写入
    fireEvent.click(screen.getByRole('button', { name: '确认更新' }));
    await screen.findByText(/已写入 Wiki（修订 v2）/);

    const updated = await store.getConcept('temperature-sampling');
    expect(updated?.wiki.revision).toBe(2);
    expect(updated?.wiki.updatedBy).toBe('user');
    expect(updated?.wiki.sections.some((section) => section.heading === source.title)).toBe(true);
    const evidences = await store.getEvidence();
    expect(evidences.filter((evidence) => evidence.sourceId === source.id).length).toBeGreaterThan(0);
    const relations = await store.getRelations();
    const newRelation = relations.find(
      (relation) =>
        relation.kind === 'related' &&
        ((relation.from === 'temperature-sampling' && relation.to === topP?.id) ||
          (relation.from === topP?.id && relation.to === 'temperature-sampling'))
    );
    expect(newRelation).toBeDefined();
    expect(newRelation?.evidenceIds.length).toBeGreaterThan(0);
    expect(relations).toHaveLength(beforeRelations.length + 1);

    // 再次确认同一变更：不重复写入
    fireEvent.click(screen.getByRole('button', { name: '再次确认（验证幂等）' }));
    await screen.findByText(/未重复应用/);
    expect((await store.getConcept('temperature-sampling'))?.wiki.revision).toBe(2);
    expect(await store.getRelations()).toHaveLength(beforeRelations.length + 1);
  });

  it('ChangePreview 写入失败保留预览并可重试', async () => {
    class FlakyStore extends MemoryStore {
      failOnce = true;
      override async commitChangeSet(
        cs: ChangeSet,
        nextConcept: Concept,
        newEvidence: Evidence[],
        newRelations: Relation[]
      ): Promise<{ applied: boolean }> {
        if (this.failOnce) {
          this.failOnce = false;
          throw new Error('模拟写入失败');
        }
        return super.commitChangeSet(cs, nextConcept, newEvidence, newRelations);
      }
    }
    const flaky = new FlakyStore();
    await seedIfEmpty(flaky, seedBundle);
    const cs = createChangeSet({
      conceptId: 'temperature-sampling',
      baseRevision: 1,
      patch: { addSections: [{ heading: '补充', body: '保留预览' }] },
    });
    await flaky.putChangeSet(cs);

    render(<ChangePreview store={flaky} changeSetId={cs.id} />);
    await screen.findByRole('button', { name: '确认更新' });
    fireEvent.click(screen.getByRole('button', { name: '确认更新' }));

    await screen.findByText('模拟写入失败');
    expect(screen.getByTestId('change-preview')).toBeInTheDocument();
    expect((await flaky.getConcept('temperature-sampling'))?.wiki.revision).toBe(1);
    expect((await flaky.getChangeSets()).find((item) => item.id === cs.id)?.status).toBe('pending');

    fireEvent.click(screen.getByRole('button', { name: '确认更新' }));
    await screen.findByText(/已写入 Wiki（修订 v2）/);
    expect((await flaky.getConcept('temperature-sampling'))?.wiki.revision).toBe(2);
  });
});

describe('WikiView', () => {
  it('展示知识卡片图板，双击文本卡片即可编辑并写回 Wiki', async () => {
    const store = await seededStore();
    render(
      <NavigationProvider>
        <WikiView store={store} conceptId="temperature-sampling" />
      </NavigationProvider>
    );

    expect(await screen.findByRole('heading', { name: '温度采样' })).toBeInTheDocument();
    const summaryText = await screen.findByText(/在采样前用温度 T 缩放 logits/);
    expect(screen.getByRole('heading', { name: '数学形式' })).toBeInTheDocument();
    expect(document.querySelectorAll('.board-card--dynamic').length).toBeGreaterThan(0);
    expect(document.querySelectorAll('.board-card--code').length).toBeGreaterThan(0);
    expect(document.querySelectorAll('.board-card--youtube').length).toBeGreaterThan(0);
    fireEvent.doubleClick(summaryText);
    const editor = screen.getByLabelText('编辑卡片内容');
    fireEvent.change(editor, { target: { value: '我的新摘要：温度控制采样随机性。' } });
    fireEvent.blur(editor);

    await waitFor(async () => {
      const concept = await store.getConcept('temperature-sampling');
      expect(concept?.wiki.summary).toBe('我的新摘要：温度控制采样随机性。');
      expect(concept?.wiki.updatedBy).toBe('user');
      expect(concept?.wiki.revision).toBe(2);
    });
  });

  it('左右栏可收起，点击引用在旁证面板高亮原文', async () => {
    const store = await seededStore();
    render(
      <NavigationProvider>
        <WikiView store={store} conceptId="temperature-sampling" />
        <PanelHost />
      </NavigationProvider>
    );
    await screen.findByRole('heading', { name: '温度采样' });

    const leftPanel = () => document.querySelector('.side-panel--left');
    const rightPanel = () => document.querySelector('.side-panel--right');
    fireEvent.click(screen.getByRole('button', { name: '概念' }));
    expect(leftPanel()).toHaveClass('side-panel--closed');
    fireEvent.click(screen.getByRole('button', { name: '概念' }));
    expect(leftPanel()).not.toHaveClass('side-panel--closed');
    fireEvent.click(screen.getByRole('button', { name: '索引' }));
    expect(rightPanel()).toHaveClass('side-panel--closed');
    fireEvent.click(screen.getByRole('button', { name: '索引' }));
    expect(rightPanel()).not.toHaveClass('side-panel--closed');

    const quotes = document.querySelectorAll<HTMLButtonElement>('.rail-quote');
    expect(quotes.length).toBeGreaterThan(0);
    fireEvent.click(quotes[0]);

    await waitFor(() =>
      expect(document.querySelector('aside[aria-label="旁证"]')?.textContent).toContain(
        'L02 · 1.2 Logits 与词表 Softmax'
      )
    );
    expect(document.querySelector('.wiki-evidence-quote mark')?.textContent).toContain('Softmax');
  });
});

describe('WikiUpdateBlock', () => {
  it('点击更新概念先进入预览态，确认后才写入', async () => {
    const store = await seededStore();
    render(
      <WikiUpdateBlock
        store={store}
        conceptId="temperature-sampling"
        text="温度越高，采样分布越平坦。"
        sectionHeading="问答补充"
      />
    );

    expect(screen.getByText('未生成')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '更新概念' }));

    await screen.findByRole('button', { name: '确认更新' });
    expect(screen.getByText('预览态：尚未写入，确认后才更新 Wiki、证据与关系。')).toBeInTheDocument();
    expect((await store.getConcept('temperature-sampling'))?.wiki.revision).toBe(1);

    fireEvent.click(screen.getByRole('button', { name: '确认更新' }));
    await screen.findByText(/已写入 Wiki（修订 v2）/);
    const concept = await store.getConcept('temperature-sampling');
    expect(concept?.wiki.revision).toBe(2);
    expect(concept?.wiki.sections.some((section) => section.heading === '问答补充')).toBe(true);
  });
});

describe('SourcesView', () => {
  it('取消导入预览后原文仍可在资料中看到', async () => {
    const store = await seededStore();
    render(<SourcesView store={store} />);
    expect(await screen.findByText('CS336 · Lecture 03 — Architectures & Hyperparameters')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: '导入资料' }));
    fireEvent.change(screen.getByLabelText('摘录内容'), { target: { value: snippet } });
    fireEvent.change(screen.getByLabelText('标题'), { target: { value: '临时导入摘录' } });
    fireEvent.click(screen.getByRole('button', { name: '保存原文并预览关联' }));

    await screen.findByRole('button', { name: '取消（保留原文）' });
    fireEvent.click(screen.getByRole('button', { name: '取消（保留原文）' }));

    await waitFor(() =>
      expect(screen.getByRole('heading', { name: '临时导入摘录' })).toBeInTheDocument()
    );
    const card = screen.getByRole('heading', { name: '临时导入摘录' }).closest('li');
    expect(card).not.toBeNull();
    if (card) expect(within(card).getByText(/温度采样/)).toBeInTheDocument();
  });
});

describe('重复关系去重（确认流程）', () => {
  it('已有同类关系时确认只合并证据，不新增重复边', async () => {
    const store = await seededStore();
    const beforeRelations = await store.getRelations();
    const cs = createChangeSet({
      conceptId: 'temperature-sampling',
      baseRevision: 1,
      patch: { addAliases: ['温度缩放补充'] },
      newEvidence: [
        {
          id: 'ev-dedupe-test',
          sourceId: 'cs329z-l02',
          segmentId: 'cs329z-l02-temperature',
          quote: '当 Temperature 较低时，原本具有较高 Logit 的 Token 会获得更大的相对优势，分布更加尖锐。',
        },
      ],
      newRelations: [
        {
          from: 'softmax',
          to: 'temperature-sampling',
          kind: 'applies',
          evidenceIds: ['ev-dedupe-test'],
        },
      ],
    });
    await store.putChangeSet(cs);
    const result = await confirmChangeSet(store, cs);
    expect(result.applied).toBe(true);
    const relations = await store.getRelations();
    expect(relations).toHaveLength(beforeRelations.length);
    const merged = relations.find((relation) => relation.id === 'rel-softmax-applies-temperature-sampling');
    expect(merged?.evidenceIds).toContain('ev-dedupe-test');
  });
});
