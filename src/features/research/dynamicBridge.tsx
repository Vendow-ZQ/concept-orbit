// 动态组件桥接：通过 features/dynamic 的 index.ts 使用 C 的 BlockRenderer / useBlockStream / localScripts。
// 当前分支尚未合入 features/dynamic 时，用同契约的最小降级实现保证研究页可独立开发与测试；
// 合并后 import.meta.glob 会自动命中真实模块，优先使用 C 的导出。

import { useCallback, useMemo, useRef, useState } from 'react';
import type { ComponentType } from 'react';
import {
  cancelRequest,
  createStreamState,
  reduceBlockEvent,
  startRequest,
  type Block,
  type BlockEvent,
  type BlockRendererProps,
  type GenerationAction,
  type GenerationContext,
  type GenerationSource,
  type Id,
  type InteractionState,
  type RuntimeBlock,
  type StreamState,
} from '../../contracts';

interface DynamicModule {
  BlockRenderer?: ComponentType<BlockRendererProps>;
  useBlockStream?: () => unknown;
  localScripts?: unknown;
  localSource?: unknown;
  localGenerationSource?: unknown;
  generationSource?: unknown;
  default?: unknown;
}

const dynamicModules = import.meta.glob(['../dynamic/index.ts', '../dynamic/index.tsx'], {
  eager: true,
}) as Record<string, DynamicModule>;

const dynamicModule: DynamicModule | null = Object.values(dynamicModules)[0] ?? null;

export const hasDynamicModule = Boolean(dynamicModule);

function isGenerationSource(value: unknown): value is GenerationSource {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as { origin?: unknown; run?: unknown };
  return (
    (candidate.origin === 'local' || candidate.origin === 'model') &&
    typeof candidate.run === 'function'
  );
}

function findGenerationSource(mod: DynamicModule | null): GenerationSource | null {
  if (!mod) return null;
  const direct = [
    mod.localScripts,
    mod.localSource,
    mod.localGenerationSource,
    mod.generationSource,
    mod.default,
  ];
  for (const candidate of direct) {
    if (isGenerationSource(candidate)) return candidate;
  }
  const exportsRecord = mod as Record<string, unknown>;
  for (const value of Object.values(exportsRecord)) {
    if (isGenerationSource(value)) return value;
  }
  if (mod.default && typeof mod.default === 'object') {
    for (const value of Object.values(mod.default as Record<string, unknown>)) {
      if (isGenerationSource(value)) return value;
    }
  }
  return null;
}

// ---- 降级本地示例生成源（仅在 C 未合入时使用） ----

let fallbackCounter = 0;

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

const fallbackLocalSource: GenerationSource = {
  origin: 'local',
  async *run(action: GenerationAction, ctx: GenerationContext): AsyncIterable<BlockEvent> {
    const requestId = `local-${++fallbackCounter}`;
    let seq = 0;
    const next = () => ++seq;

    if (action === 'compare') {
      const blockId = `${requestId}-compare`;
      const evidenceIds = ctx.selectedEvidenceIds.slice(0, 2);
      yield {
        requestId,
        seq: next(),
        type: 'block.add',
        blockId,
        kind: 'compare',
        props: {
          title: 'Attention 与生成采样的 Softmax 对照（本地示例）',
          columns: ['Attention（CS336）', '生成采样（CS329Z）'],
          rows: [
            {
              dimension: '归一化对象',
              left: '每个 Query 对所有候选 Key 位置归一化',
              right: '对整个词表的候选 Token 归一化',
              evidenceIds: evidenceIds.slice(0, 2),
            },
            {
              dimension: '权重用途',
              left: '作为对 Value 的加权聚合权重',
              right: '作为下一个 Token 的采样概率分布',
              evidenceIds: evidenceIds.slice(0, 2),
            },
          ],
          caption: '本地示例 · 对照',
        },
      };
      await wait(10);
      yield { requestId, seq: next(), type: 'block.update', blockId, patch: { evidenceIds } };
      yield { requestId, seq: next(), type: 'run.done' };
      return;
    }

    if (action === 'experiment') {
      const blockId = `${requestId}-experiment`;
      const evidenceIds = ctx.selectedEvidenceIds.slice(0, 2);
      yield {
        requestId,
        seq: next(),
        type: 'block.add',
        blockId,
        kind: 'experiment',
        props: {
          title: '温度实验：固定 logits [2, 1, 0]',
          template: 'softmax.temperature',
          logits: [2, 1, 0],
          initialTemperature: 1,
          caption: '本地示例',
        },
      };
      await wait(10);
      yield {
        requestId,
        seq: next(),
        type: 'block.update',
        blockId,
        patch: { observation: '温度升高后分布更平坦；降低温度则更尖锐。', evidenceIds },
      };
      yield { requestId, seq: next(), type: 'run.done' };
      return;
    }

    if (action === 'wikiUpdate') {
      const blockId = `${requestId}-wiki`;
      yield {
        requestId,
        seq: next(),
        type: 'block.add',
        blockId,
        kind: 'note',
        props: {
          text: `待更新概念草稿：${ctx.paragraphText ?? '当前段落'}（确认后再写入 Wiki）`,
          caption: '本地示例 · 更新草稿',
        },
      };
      yield { requestId, seq: next(), type: 'run.done' };
      return;
    }

    const blockId = `${requestId}-explain`;
    const snippet = (ctx.paragraphText ?? '').trim().slice(0, 120);
    yield {
      requestId,
      seq: next(),
      type: 'block.add',
      blockId,
      kind: 'paragraph',
      props: {
        text: snippet
          ? `本地示例解释：${snippet}`
          : '本地示例解释：这段文字说明了当前概念在材料中的作用。',
        caption: '本地示例 · 解释',
      },
    };
    await wait(10);
    yield {
      requestId,
      seq: next(),
      type: 'block.update',
      blockId,
      patch: { evidenceIds: ctx.selectedEvidenceIds.slice(0, 2) },
    };
    yield { requestId, seq: next(), type: 'run.done' };
  },
};

export function resolveLocalGenerationSource(): GenerationSource {
  return findGenerationSource(dynamicModule) ?? fallbackLocalSource;
}

// ---- 降级块渲染器（仅静态展示；不实现对照/实验内部逻辑） ----

function FallbackEvidenceButtons({
  evidenceIds,
  onOpenEvidence,
}: {
  evidenceIds: Id[];
  onOpenEvidence: (evidenceId: Id) => void;
}) {
  if (evidenceIds.length === 0) return null;
  return (
    <div className="citation-list">
      {evidenceIds.map((evidenceId) => (
        <button
          key={evidenceId}
          type="button"
          className="citation"
          data-evidence-id={evidenceId}
          onClick={() => onOpenEvidence(evidenceId)}
        >
          引文 {evidenceId}
        </button>
      ))}
    </div>
  );
}

function FallbackBlock({
  block,
  onKeep,
  onOpenConcept,
  onOpenEvidence,
}: {
  block: Block;
  onKeep: BlockRendererProps['onKeep'];
  onOpenConcept: BlockRendererProps['onOpenConcept'];
  onOpenEvidence: BlockRendererProps['onOpenEvidence'];
}) {
  switch (block.kind) {
    case 'paragraph':
    case 'note':
      return (
        <div>
          {block.caption ? <div className="block-card__meta">{block.caption}</div> : null}
          <p>{block.text}</p>
          <FallbackEvidenceButtons evidenceIds={block.evidenceIds} onOpenEvidence={onOpenEvidence} />
        </div>
      );
    case 'conceptEmbed':
      return (
        <div>
          <p className="muted">{block.caption ?? '概念嵌入块'}</p>
          <button
            type="button"
            className="btn"
            onClick={() => onOpenConcept(block.conceptId)}
          >
            查看概念：{block.conceptId}
          </button>
          <FallbackEvidenceButtons evidenceIds={block.evidenceIds} onOpenEvidence={onOpenEvidence} />
        </div>
      );
    case 'compare':
      return (
        <div>
          <h3>{block.title}</h3>
          <p className="muted">
            {block.columns[0]} ｜ {block.columns[1]}
          </p>
          <ul className="placeholder-list">
            {block.rows.map((row) => (
              <li key={row.dimension} className="placeholder-list__item">
                <strong>{row.dimension}</strong>
                <div>
                  {block.columns[0]}：{row.left}
                </div>
                <div>
                  {block.columns[1]}：{row.right}
                </div>
                <FallbackEvidenceButtons evidenceIds={row.evidenceIds} onOpenEvidence={onOpenEvidence} />
              </li>
            ))}
          </ul>
          <FallbackEvidenceButtons evidenceIds={block.evidenceIds} onOpenEvidence={onOpenEvidence} />
          <div className="research-block__actions">
            <button
              type="button"
              className="btn btn--primary"
              onClick={() => onKeep(block, {})}
            >
              保留到本页
            </button>
          </div>
        </div>
      );
    case 'experiment':
      return (
        <div>
          <h3>{block.title}</h3>
          <p className="mono">
            template={block.params.template} · logits=[{block.params.logits.join(', ')}] · T=
            {block.params.temperature}
          </p>
          {block.observation ? <p className="muted">{block.observation}</p> : null}
          <FallbackEvidenceButtons evidenceIds={block.evidenceIds} onOpenEvidence={onOpenEvidence} />
          <div className="research-block__actions">
            <button
              type="button"
              className="btn btn--primary"
              onClick={() =>
                onKeep(block, { params: block.params, observation: block.observation })
              }
            >
              保留到本页
            </button>
          </div>
        </div>
      );
    case 'exercise':
      return (
        <div>
          <p>
            <strong>{block.question}</strong>
          </p>
          <p className="muted">练习块（P1）</p>
          <FallbackEvidenceButtons evidenceIds={block.evidenceIds} onOpenEvidence={onOpenEvidence} />
        </div>
      );
    default:
      return null;
  }
}

function FallbackBlockRenderer(props: BlockRendererProps) {
  const { blocks, onKeep, onOpenConcept, onOpenEvidence } = props;
  return (
    <div className="dynamic-fallback">
      {blocks.map((block) => (
        <div key={block.id} data-block-kind={block.kind}>
          <FallbackBlock
            block={block}
            onKeep={onKeep}
            onOpenConcept={onOpenConcept}
            onOpenEvidence={onOpenEvidence}
          />
        </div>
      ))}
    </div>
  );
}

const moduleRenderer = dynamicModule?.BlockRenderer;

export const DynamicBlockRenderer: ComponentType<BlockRendererProps> =
  moduleRenderer ?? FallbackBlockRenderer;

// ---- 事件流 hook ----

export interface ResearchBlockStream {
  blocks: Record<Id, RuntimeBlock>;
  interactions: InteractionState;
  error: string | null;
  activeRequestId: Id | null;
  start(source: GenerationSource, action: GenerationAction, ctx: GenerationContext): void;
  cancel(): void;
  setTemperature(blockId: Id, value: number): void;
  removeBlock?(blockId: Id): void;
}

let pendingCounter = 0;

function useFallbackBlockStream(): ResearchBlockStream {
  const [state, setState] = useState<StreamState>(() => createStreamState());
  const [interactions, setInteractions] = useState<InteractionState>({});
  const runTokenRef = useRef(0);

  const start = useCallback(
    (source: GenerationSource, action: GenerationAction, ctx: GenerationContext) => {
      const token = ++runTokenRef.current;
      const pendingId = `pending-${++pendingCounter}`;
      setState((prev) => {
        const next = startRequest(prev, pendingId);
        return { ...next, error: null };
      });

      void (async () => {
        try {
          for await (const event of source.run(action, ctx)) {
            setState((prev) => {
              if (prev.activeRequestId === pendingId) {
                if (token !== runTokenRef.current) {
                  return reduceBlockEvent(cancelRequest(prev, pendingId), event);
                }
                return reduceBlockEvent(startRequest(prev, event.requestId), event);
              }
              return reduceBlockEvent(prev, event);
            });
          }
        } catch (error) {
          setState((prev) => ({
            ...prev,
            activeRequestId: null,
            error: error instanceof Error ? error.message : String(error),
          }));
        }
      })();
    },
    []
  );

  const cancel = useCallback(() => {
    runTokenRef.current += 1;
    setState((prev) => (prev.activeRequestId ? cancelRequest(prev, prev.activeRequestId) : prev));
  }, []);

  const setTemperature = useCallback((blockId: Id, value: number) => {
    setInteractions((prev) => ({
      ...prev,
      [blockId]: { ...prev[blockId], temperature: value },
    }));
  }, []);

  return useMemo(
    () => ({
      blocks: state.blocks,
      interactions,
      error: state.error,
      activeRequestId: state.activeRequestId,
      start,
      cancel,
      setTemperature,
    }),
    [state.blocks, state.error, state.activeRequestId, interactions, start, cancel, setTemperature]
  );
}

function normalizeCStream(raw: unknown): {
  blocks: Record<Id, RuntimeBlock>;
  interactions: InteractionState;
  error: string | null;
  activeRequestId: Id | null;
  raw: Record<string, unknown>;
} {
  const record = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const state = record.state as StreamState | undefined;
  const rawBlocks = (record.blocks ?? state?.blocks ?? {}) as
    | Record<Id, RuntimeBlock>
    | RuntimeBlock[];
  const blocks: Record<Id, RuntimeBlock> = Array.isArray(rawBlocks)
    ? Object.fromEntries(rawBlocks.map((block) => [block.blockId, block]))
    : rawBlocks;
  const interactions = (record.interactions ?? {}) as InteractionState;
  const error = ((record.error ?? state?.error ?? null) as string | null) ?? null;
  const activeRequestId =
    ((record.activeRequestId ?? state?.activeRequestId ?? null) as Id | null) ?? null;
  return { blocks, interactions, error, activeRequestId, raw: record };
}

function useNormalizedCStream(cHook: () => unknown): ResearchBlockStream {
  const raw = cHook();
  const normalized = normalizeCStream(raw);
  const rawRef = useRef(normalized.raw);
  rawRef.current = normalized.raw;

  const start = useCallback(
    (source: GenerationSource, action: GenerationAction, ctx: GenerationContext) => {
      const fn = rawRef.current.start;
      if (typeof fn === 'function') {
        (fn as (s: GenerationSource, a: GenerationAction, c: GenerationContext) => unknown).call(
          rawRef.current,
          source,
          action,
          ctx
        );
      }
    },
    []
  );

  const cancel = useCallback(() => {
    const fn = rawRef.current.cancel;
    if (typeof fn === 'function') {
      (fn as () => unknown).call(rawRef.current);
    }
  }, []);

  const setTemperature = useCallback((blockId: Id, value: number) => {
    const fn = rawRef.current.setTemperature;
    if (typeof fn === 'function') {
      (fn as (id: Id, v: number) => unknown).call(rawRef.current, blockId, value);
    }
  }, []);

  const removeRaw = normalized.raw.removeBlock ?? normalized.raw.dismissBlock ?? normalized.raw.dismiss;
  const removeBlock = useMemo(() => {
    if (typeof removeRaw !== 'function') return undefined;
    return (blockId: Id) => {
      const fn = rawRef.current.removeBlock ?? rawRef.current.dismissBlock ?? rawRef.current.dismiss;
      if (typeof fn === 'function') {
        (fn as (id: Id) => unknown).call(rawRef.current, blockId);
      }
    };
  }, [removeRaw]);

  return useMemo(
    () => ({
      blocks: normalized.blocks,
      interactions: normalized.interactions,
      error: normalized.error,
      activeRequestId: normalized.activeRequestId,
      start,
      cancel,
      setTemperature,
      ...(removeBlock ? { removeBlock } : {}),
    }),
    [
      normalized.blocks,
      normalized.interactions,
      normalized.error,
      normalized.activeRequestId,
      start,
      cancel,
      setTemperature,
      removeBlock,
    ]
  );
}

export function useResearchBlockStream(): ResearchBlockStream {
  const cHook = dynamicModule?.useBlockStream;
  if (typeof cHook === 'function') {
    return useNormalizedCStream(cHook);
  }
  return useFallbackBlockStream();
}
