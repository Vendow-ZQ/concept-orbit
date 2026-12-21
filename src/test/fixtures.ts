// 最小测试夹具：供各 feature 单测与 Agent 0 契约测试复用

import type {
  Concept,
  Evidence,
  ParagraphBlock,
  Relation,
  ResearchPage,
  SeedBundle,
  Source,
  SourceSegment,
} from '../contracts';

export const TEST_TIME = '2026-12-21T00:00:00.000Z';

export function makeSegment(overrides: Partial<SourceSegment> = {}): SourceSegment {
  return {
    id: 'test-seg-1',
    sourceId: 'test-source-1',
    label: '测试章节',
    text: '这是用于测试的摘录片段。',
    ...overrides,
  };
}

export function makeSource(overrides: Partial<Source> = {}): Source {
  return {
    id: 'test-source-1',
    title: '测试资料',
    course: 'TEST',
    kind: 'note',
    version: 'v0',
    segments: [makeSegment()],
    ...overrides,
  };
}

export function makeEvidence(overrides: Partial<Evidence> = {}): Evidence {
  return {
    id: 'test-ev-1',
    sourceId: 'test-source-1',
    segmentId: 'test-seg-1',
    quote: '摘录片段',
    ...overrides,
  };
}

export function makeConcept(overrides: Partial<Concept> = {}): Concept {
  return {
    id: 'test-concept-1',
    name: '测试概念',
    aliases: ['测试别名'],
    wiki: {
      summary: '用于测试的概念摘要。',
      sections: [{ heading: '定义', body: '测试正文。' }],
      revision: 1,
      updatedAt: TEST_TIME,
      updatedBy: 'seed',
    },
    ...overrides,
  };
}

export function makeRelation(overrides: Partial<Relation> = {}): Relation {
  return {
    id: 'test-rel-1',
    from: 'test-concept-1',
    to: 'test-concept-2',
    kind: 'related',
    evidenceIds: ['test-ev-1'],
    origin: 'seed',
    ...overrides,
  };
}

export function makeParagraphBlock(overrides: Partial<ParagraphBlock> = {}): ParagraphBlock {
  return {
    id: 'test-block-1',
    kind: 'paragraph',
    savedAt: TEST_TIME,
    evidenceIds: ['test-ev-1'],
    text: '测试段落。',
    ...overrides,
  };
}

export function makePage(overrides: Partial<ResearchPage> = {}): ResearchPage {
  return {
    id: 'test-page-1',
    title: '测试研究页',
    blocks: [makeParagraphBlock()],
    sourceIds: ['test-source-1'],
    createdAt: TEST_TIME,
    updatedAt: TEST_TIME,
    ...overrides,
  };
}

export function makeSeedBundle(): SeedBundle {
  return {
    sources: [makeSource()],
    evidences: [makeEvidence()],
    concepts: [makeConcept(), makeConcept({ id: 'test-concept-2', name: '测试概念二' })],
    relations: [makeRelation()],
    pages: [makePage()],
    session: {
      activePageId: 'test-page-1',
      activeConceptId: 'test-concept-1',
      selectedSourceIds: ['test-source-1'],
      savedAt: TEST_TIME,
    },
  };
}
