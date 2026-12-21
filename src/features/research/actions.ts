// 研究页纯逻辑：选区/提问动作解析、生成上下文、运行块转持久块、页面写回

import type {
  Block,
  CompareRow,
  ExperimentParams,
  GenerationAction,
  GenerationContext,
  Id,
  ParagraphBlock,
  ResearchPage,
  RuntimeBlock,
} from '../../contracts';

/** 把页底自由提问映射到 P0 本地脚本支持的动作；未覆盖时返回 null，由界面给出可做操作。 */
export function resolveActionFromQuestion(input: string): GenerationAction | null {
  const text = input.trim().toLowerCase();
  if (!text) return null;
  if (/温度|temperature|试一下\s*温度/.test(text)) return 'experiment';
  if (/更新概念|更新\s*wiki|wiki\s*更新/.test(text)) return 'wikiUpdate';
  if (/对照|对比|比较|区别|差异|其他来源|别的来源|compare/.test(text)) return 'compare';
  if (/解释|什么意思|为什么|含义|说明|explain/.test(text)) return 'explain';
  return null;
}

export interface GenerationContextInput {
  paragraph?: ParagraphBlock;
  selectionText?: string;
  selectedSourceIds: Id[];
  /** 本轮资料内可引用的证据池（由页面按 selectedSourceIds 解析） */
  evidencePool?: Id[];
}

/**
 * 构造一次生成动作的上下文。
 * - selectedSourceIds 做快照拷贝：之后移除本轮资料只影响下一次操作。
 * - selectedEvidenceIds = 当前段落引文 ∪ 本轮资料证据池，保证对照两行都能解析到出处。
 * - 有选区时 paragraphText 使用选中的文字，否则使用当前段落全文。
 */
export function buildGenerationContext(input: GenerationContextInput): GenerationContext {
  const selectionText = input.selectionText?.trim();
  const selectedEvidenceIds = Array.from(
    new Set([
      ...(input.paragraph ? input.paragraph.evidenceIds : []),
      ...(input.evidencePool ?? []),
    ])
  );
  return {
    selectedEvidenceIds,
    paragraphText: selectionText ? selectionText : input.paragraph?.text,
    selectedSourceIds: [...input.selectedSourceIds],
  };
}

function asString(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
}

function asStringArray(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];
}

function asNumberArray(value: unknown): number[] {
  return Array.isArray(value)
    ? value.filter((item): item is number => typeof item === 'number' && Number.isFinite(item))
    : [];
}

function asCompareRows(value: unknown): CompareRow[] {
  if (!Array.isArray(value)) return [];
  const rows: CompareRow[] = [];
  for (const item of value) {
    if (!item || typeof item !== 'object') continue;
    const row = item as Record<string, unknown>;
    rows.push({
      dimension: asString(row.dimension, '对照项'),
      left: asString(row.left),
      right: asString(row.right),
      evidenceIds: asStringArray(row.evidenceIds),
    });
  }
  return rows;
}

export interface RuntimeKeepInfo {
  params?: ExperimentParams;
  observation?: string;
}

/** 运行中的临时块 → 可持久化的 Block。 */
export function runtimeBlockToBlock(runtime: RuntimeBlock, keep?: RuntimeKeepInfo): Block {
  const props = runtime.props ?? {};
  const caption = typeof props.caption === 'string' ? props.caption : undefined;
  const base = {
    id: runtime.blockId,
    savedAt: new Date().toISOString(),
    evidenceIds: [...runtime.evidenceIds],
    ...(caption ? { caption } : {}),
  };

  switch (runtime.kind) {
    case 'paragraph':
      return { ...base, kind: 'paragraph', text: asString(props.text) };
    case 'note':
      return { ...base, kind: 'note', text: asString(props.text) };
    case 'conceptEmbed':
      return { ...base, kind: 'conceptEmbed', conceptId: asString(props.conceptId) };
    case 'compare': {
      const columns = asStringArray(props.columns);
      return {
        ...base,
        kind: 'compare',
        title: asString(props.title, '对照'),
        columns: [columns[0] ?? '左栏', columns[1] ?? '右栏'],
        rows: asCompareRows(props.rows),
      };
    }
    case 'experiment': {
      const logits = asNumberArray(props.logits);
      const initial =
        typeof props.initialTemperature === 'number' && props.initialTemperature > 0
          ? props.initialTemperature
          : 1;
      const params: ExperimentParams = keep?.params ?? {
        template: 'softmax.temperature',
        logits: logits.length > 0 ? logits : [2, 1, 0],
        temperature: initial,
      };
      const observation = keep?.observation ?? (typeof props.observation === 'string' ? props.observation : undefined);
      return {
        ...base,
        kind: 'experiment',
        title: asString(props.title, '温度实验'),
        params,
        ...(observation ? { observation } : {}),
      };
    }
    case 'exercise':
      return {
        ...base,
        kind: 'exercise',
        question: asString(props.question),
        answer: asString(props.answer),
        explanation: asString(props.explanation),
      };
    default:
      return { ...base, kind: 'paragraph', text: '' };
  }
}

/** 已保存块被「保留到本页」时合并运行参数/说明。 */
export function mergeKeptBlock(block: Block, keep: RuntimeKeepInfo): Block {
  const savedAt = new Date().toISOString();
  if (block.kind === 'experiment') {
    return {
      ...block,
      savedAt,
      params: keep.params ? { ...keep.params } : block.params,
      ...(keep.observation !== undefined ? { observation: keep.observation } : {}),
    };
  }
  return { ...block, savedAt };
}

/** 把块写入页面：同 id 覆盖，新块插到锚点段落之后，否则追加到页尾。 */
export function applyKeptBlock(page: ResearchPage, block: Block, anchorBlockId?: Id): ResearchPage {
  const exists = page.blocks.some((item) => item.id === block.id);
  let blocks: Block[];
  if (exists) {
    blocks = page.blocks.map((item) => (item.id === block.id ? block : item));
  } else if (anchorBlockId) {
    const index = page.blocks.findIndex((item) => item.id === anchorBlockId);
    blocks =
      index >= 0
        ? [...page.blocks.slice(0, index + 1), block, ...page.blocks.slice(index + 1)]
        : [...page.blocks, block];
  } else {
    blocks = [...page.blocks, block];
  }
  return { ...page, blocks, updatedAt: new Date().toISOString() };
}
