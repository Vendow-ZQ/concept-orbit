// 知引 Concept Orbit · features/dynamic 导出入口

import './dynamic.css';

export { BlockRenderer } from './BlockRenderer';
export type { BlockRendererProps } from './BlockRenderer';

export { ParagraphBlock } from './ParagraphBlock';
export { NoteBlock } from './NoteBlock';
export { ConceptEmbedBlock } from './ConceptEmbedBlock';
export { CompareBlock } from './CompareBlock';
export {
  TemperatureExperiment,
  formatTemperature,
  tokenLabel,
} from './TemperatureExperiment';
export type { TemperatureExperimentProps } from './TemperatureExperiment';
export { ExerciseBlock } from './ExerciseBlock';

export {
  MIN_TEMPERATURE,
  MAX_TEMPERATURE,
  clampTemperature,
  clampTemperatureRange,
  softmax,
} from './softmax';

export {
  UPDATABLE_FIELDS,
  startRequest,
  cancelRequest,
  reduceBlockEvent,
} from './streamReducer';

export { useBlockStream } from './useBlockStream';
export type { BlockStreamApi } from './useBlockStream';

export {
  localScripts,
  createLocalScripts,
  parseEvidenceIds,
  resolveEvidenceIds,
  filterSelectedEvidenceIds,
  uniqueEvidenceIds,
  DEFAULT_EXPLAIN_TEXT,
  COMPARE_ROWS,
  EXPERIMENT_EVIDENCE_CANDIDATES,
  EXPLAIN_EVIDENCE_CANDIDATES,
  EXPERIMENT_LOGITS,
  EXPERIMENT_INITIAL_TEMPERATURE,
  LOCAL_SCRIPT_DELAY_MIN,
  LOCAL_SCRIPT_DELAY_MAX,
} from './localScripts';
export type { LocalScriptsOptions, CompareRowTemplate } from './localScripts';

export { runtimeBlockToBlock, runtimeBlocksToBlocks } from './runtimeBlock';
