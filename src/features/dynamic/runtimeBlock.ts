// 运行中 RuntimeBlock → 持久 Block 形态的转换工具，方便研究页把 useBlockStream.blocks 交给 BlockRenderer。

import {
  extractEvidenceIds,
  type Block,
  type CompareRow,
  type ExperimentParams,
  type RuntimeBlock,
} from '../../contracts';

function asString(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
}

function asFiniteNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function toCompareRow(raw: unknown): CompareRow | null {
  if (!raw || typeof raw !== 'object') return null;
  const row = raw as Record<string, unknown>;
  if (typeof row.dimension !== 'string' || typeof row.left !== 'string' || typeof row.right !== 'string') {
    return null;
  }
  return {
    dimension: row.dimension,
    left: row.left,
    right: row.right,
    evidenceIds: extractEvidenceIds(row.evidenceIds),
  };
}

export function runtimeBlockToBlock(runtime: RuntimeBlock): Block | null {
  const { blockId, kind, props, evidenceIds } = runtime;
  const base = {
    id: blockId,
    savedAt: new Date().toISOString(),
    evidenceIds: [...evidenceIds],
  };
  const caption = typeof props.caption === 'string' ? props.caption : undefined;
  const captionField = caption ? { caption } : {};

  switch (kind) {
    case 'paragraph':
      return {
        ...base,
        ...captionField,
        kind: 'paragraph',
        text: asString(props.text),
      };
    case 'note':
      return {
        ...base,
        ...captionField,
        kind: 'note',
        text: asString(props.text),
      };
    case 'conceptEmbed': {
      if (typeof props.conceptId !== 'string') return null;
      return {
        ...base,
        ...captionField,
        kind: 'conceptEmbed',
        conceptId: props.conceptId,
      };
    }
    case 'compare': {
      if (
        !Array.isArray(props.columns) ||
        props.columns.length !== 2 ||
        !props.columns.every((column) => typeof column === 'string')
      ) {
        return null;
      }
      const columns: [string, string] = [props.columns[0], props.columns[1]];
      const rows = Array.isArray(props.rows)
        ? props.rows.map(toCompareRow).filter((row): row is CompareRow => row !== null)
        : [];
      return {
        ...base,
        ...captionField,
        kind: 'compare',
        title: asString(props.title, '对照'),
        columns,
        rows,
      };
    }
    case 'experiment': {
      if (props.template !== 'softmax.temperature') return null;
      const logits = Array.isArray(props.logits)
        ? props.logits.map(asFiniteNumber).filter((value): value is number => value !== null)
        : [];
      if (logits.length === 0) return null;
      const initialTemperature = asFiniteNumber(props.initialTemperature);
      if (initialTemperature === null || initialTemperature <= 0) return null;
      const params: ExperimentParams = {
        template: 'softmax.temperature',
        logits,
        temperature: initialTemperature,
      };
      return {
        ...base,
        ...captionField,
        kind: 'experiment',
        title: asString(props.title, '温度实验'),
        params,
        ...(typeof props.observation === 'string' ? { observation: props.observation } : {}),
      };
    }
    case 'exercise':
      return {
        ...base,
        ...captionField,
        kind: 'exercise',
        question: asString(props.question),
        answer: asString(props.answer),
        explanation: asString(props.explanation),
      };
    default:
      return null;
  }
}

export function runtimeBlocksToBlocks(runtimes: RuntimeBlock[]): Block[] {
  return runtimes
    .map(runtimeBlockToBlock)
    .filter((block): block is Block => block !== null);
}
