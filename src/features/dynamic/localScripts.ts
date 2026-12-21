// 知引 Concept Orbit · P0 本地生成脚本（TECH.md §3.2）
// 唯一 GenerationSource 实现：先产出 block.add，延迟 600–1200ms 再产出带 evidenceIds 的
// block.update，最后 run.done，用来验证「滑杆先可用、证据后到、参数不重置」。
// 证据 ID 只能引用本轮 ctx.selectedEvidenceIds；缺失时 update 不写入 evidenceIds，
// 由 UI 显示「补充来源」提示。

import type {
  BlockEvent,
  GenerationAction,
  GenerationContext,
  GenerationSource,
  Id,
} from '../../contracts';

export const LOCAL_SCRIPT_DELAY_MIN = 600;
export const LOCAL_SCRIPT_DELAY_MAX = 1200;

export const DEFAULT_EXPLAIN_TEXT =
  'Softmax 把一组实数分数转换成总和为 1 的概率分布：在 Attention 中它沿候选 Key 位置归一化，在生成采样中它沿词表的候选 Token 归一化。';

export interface CompareRowTemplate {
  dimension: string;
  left: string;
  right: string;
  evidenceCandidates: readonly Id[];
}

export const COMPARE_ROWS: readonly CompareRowTemplate[] = [
  {
    dimension: '归一化对象',
    left: '对每个 Query 的候选 Key 位置归一化',
    right: '对整个词表的候选 Token 归一化',
    evidenceCandidates: ['ev-cs336-attn-key-dim', 'ev-cs329z-lm-softmax'],
  },
  {
    dimension: '权重用途',
    left: '作为对 Value 的加权聚合权重',
    right: '作为下一个 Token 的采样概率分布',
    evidenceCandidates: ['ev-cs336-attn-softmax', 'ev-cs329z-next-token'],
  },
];

export const EXPLAIN_EVIDENCE_CANDIDATES: readonly Id[] = [
  'ev-cs336-softmax-def',
  'ev-cs329z-lm-softmax',
];

export const EXPERIMENT_EVIDENCE_CANDIDATES: readonly Id[] = [
  'ev-cs329z-temperature-formula',
  'ev-cs329z-temperature-shape',
];

export const EXPERIMENT_LOGITS: readonly number[] = [2, 1, 0];
export const EXPERIMENT_INITIAL_TEMPERATURE = 1;

// ---------- 可复用的 evidenceId 解析工具（Wiki 更新等其他模块可直接复用） ----------

/** 把未知输入解析为去重、去空白的 evidenceId 数组（支持单个字符串或字符串数组）。 */
export function parseEvidenceIds(value: unknown): Id[] {
  const raw = typeof value === 'string' ? [value] : Array.isArray(value) ? value : [];
  const seen = new Set<Id>();
  const ids: Id[] = [];
  for (const item of raw) {
    if (typeof item !== 'string') continue;
    const id = item.trim();
    if (!id || seen.has(id)) continue;
    seen.add(id);
    ids.push(id);
  }
  return ids;
}

/** 只保留本轮 selectedEvidenceIds 中存在的 evidenceId，保持顺序并去重。 */
export function filterSelectedEvidenceIds(
  candidates: unknown,
  selectedEvidenceIds: readonly Id[]
): Id[] {
  const selected = new Set(parseEvidenceIds(selectedEvidenceIds));
  return parseEvidenceIds(candidates).filter((id) => selected.has(id));
}

/** 解析并解析到本轮已选资料：parseEvidenceIds + 过滤 selectedEvidenceIds。 */
export function resolveEvidenceIds(
  candidates: unknown,
  selectedEvidenceIds: readonly Id[]
): Id[] {
  return filterSelectedEvidenceIds(candidates, selectedEvidenceIds);
}

export function uniqueEvidenceIds(ids: readonly Id[]): Id[] {
  return parseEvidenceIds(ids);
}

// ---------- GenerationSource ----------

export interface LocalScriptsOptions {
  minDelayMs?: number;
  maxDelayMs?: number;
  requestIdPrefix?: string;
  /** 测试可注入确定性随机数 [0, 1) */
  random?: () => number;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

export function createLocalScripts(options: LocalScriptsOptions = {}): GenerationSource {
  const minDelayMs = options.minDelayMs ?? LOCAL_SCRIPT_DELAY_MIN;
  const maxDelayMs = options.maxDelayMs ?? LOCAL_SCRIPT_DELAY_MAX;
  const prefix = options.requestIdPrefix ?? 'req-local';
  const random = options.random ?? Math.random;
  let counter = 0;

  const makeRequestId = (): Id => {
    counter += 1;
    return `${prefix}-${Date.now().toString(36)}-${counter}`;
  };

  const computeDelay = (): number => {
    const low = Math.max(0, Math.min(minDelayMs, maxDelayMs));
    const high = Math.max(low, maxDelayMs);
    const ratio = Math.min(1, Math.max(0, random()));
    return Math.round(low + ratio * (high - low));
  };

  async function* run(
    action: GenerationAction,
    ctx: GenerationContext
  ): AsyncGenerator<BlockEvent, void, void> {
    const requestId = makeRequestId();
    let seq = 0;
    const nextSeq = () => {
      seq += 1;
      return seq;
    };

    if (action === 'wikiUpdate') {
      // 留给 Agent D 的 Wiki 模块；此处保持协议完整、不产生误导性区块。
      yield {
        requestId,
        seq: nextSeq(),
        type: 'run.error',
        message: 'Wiki 更新脚本由 Wiki 模块提供，本地脚本暂未实现',
      };
      return;
    }

    const selected = parseEvidenceIds(ctx?.selectedEvidenceIds ?? []);
    const blockId = `blk-${action}-${requestId}`;

    if (action === 'explain') {
      yield {
        requestId,
        seq: nextSeq(),
        type: 'block.add',
        blockId,
        kind: 'paragraph',
        props: { text: DEFAULT_EXPLAIN_TEXT, caption: '本地整理' },
      };
      await sleep(computeDelay());
      let evidenceIds = resolveEvidenceIds(EXPLAIN_EVIDENCE_CANDIDATES, selected);
      if (evidenceIds.length === 0) evidenceIds = selected.slice(0, 2);
      const patch: Record<string, unknown> = {};
      if (evidenceIds.length > 0) patch.evidenceIds = evidenceIds;
      yield { requestId, seq: nextSeq(), type: 'block.update', blockId, patch };
      yield { requestId, seq: nextSeq(), type: 'run.done' };
      return;
    }

    if (action === 'compare') {
      const initialRows = COMPARE_ROWS.map((row) => ({
        dimension: row.dimension,
        left: row.left,
        right: row.right,
        evidenceIds: [] as Id[],
      }));
      yield {
        requestId,
        seq: nextSeq(),
        type: 'block.add',
        blockId,
        kind: 'compare',
        props: {
          title: 'Attention 与生成采样的 Softmax 对照',
          columns: ['Attention（CS336）', '生成采样（CS329Z）'],
          rows: initialRows,
          caption: '本地整理',
        },
      };
      await sleep(computeDelay());
      const resolvedRows = COMPARE_ROWS.map((row) => ({
        dimension: row.dimension,
        left: row.left,
        right: row.right,
        evidenceIds: resolveEvidenceIds(row.evidenceCandidates, selected),
      }));
      const allEvidenceIds = uniqueEvidenceIds(resolvedRows.flatMap((row) => row.evidenceIds));
      const patch: Record<string, unknown> = {};
      if (allEvidenceIds.length > 0) {
        patch.rows = resolvedRows;
        patch.evidenceIds = allEvidenceIds;
      }
      yield { requestId, seq: nextSeq(), type: 'block.update', blockId, patch };
      yield { requestId, seq: nextSeq(), type: 'run.done' };
      return;
    }

    // action === 'experiment'
    yield {
      requestId,
      seq: nextSeq(),
      type: 'block.add',
      blockId,
      kind: 'experiment',
      props: {
        template: 'softmax.temperature',
        logits: [...EXPERIMENT_LOGITS],
        initialTemperature: EXPERIMENT_INITIAL_TEMPERATURE,
        title: '温度实验：固定 logits [2, 1, 0]',
        caption: '本地示例',
      },
    };
    await sleep(computeDelay());
    const evidenceIds = resolveEvidenceIds(EXPERIMENT_EVIDENCE_CANDIDATES, selected);
    const patch: Record<string, unknown> = {};
    if (evidenceIds.length > 0) patch.evidenceIds = evidenceIds;
    yield { requestId, seq: nextSeq(), type: 'block.update', blockId, patch };
    yield { requestId, seq: nextSeq(), type: 'run.done' };
  }

  return { origin: 'local', run };
}

/** P0 唯一 GenerationSource 实例 */
export const localScripts: GenerationSource = createLocalScripts();
