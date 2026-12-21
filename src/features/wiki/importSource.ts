// 导入原文 → Source/SourceSegment，以及由导入内容构造 Wiki 更新提案（纯函数）。

import type {
  Concept,
  Evidence,
  Id,
  PendingRelation,
  RelationKind,
  Source,
  SourceKind,
  SourceSegment,
  WikiPatch,
} from '../../contracts';
import { normalizeTerm } from './aliasMatch';

export interface ImportSourceInput {
  title: string;
  content: string;
  url?: string;
  section?: string;
  page?: string;
  course?: string;
  kind?: SourceKind;
}

export function slugify(input: string): string {
  const normalized = input.normalize('NFKC').toLowerCase().trim();
  const slug = normalized
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-+|-+$/gu, '');
  return slug || 'import';
}

export function createImportSource(input: ImportSourceInput, idSuffix?: string): Source {
  const base = slugify(input.title).slice(0, 24);
  const suffix =
    idSuffix ?? `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  const sourceId = `src-import-${base}-${suffix}`;
  const segmentId = `${sourceId}-seg-1`;
  const labelParts = [input.section?.trim(), input.page?.trim()].filter(
    (part): part is string => Boolean(part && part.length > 0)
  );
  const label = labelParts.length > 0 ? labelParts.join(' · ') : input.title.trim();
  const segment: SourceSegment = {
    id: segmentId,
    sourceId,
    label,
    text: input.content.trim(),
  };
  const source: Source = {
    id: sourceId,
    title: input.title.trim(),
    course: input.course?.trim() || '导入资料',
    kind: input.kind ?? 'note',
    segments: [segment],
  };
  const url = input.url?.trim();
  if (url) source.url = url;
  return source;
}

/** 从 Markdown/摘录中提取正文段落（去掉标题行与「来源：」说明行，保留原文连续子串）。 */
export function extractImportParagraphs(text: string): string[] {
  return text
    .split(/\r?\n\s*\r?\n/u)
    .map((block) => block.trim())
    .filter((block) => {
      if (!block) return false;
      if (/^#{1,6}\s/u.test(block)) return false;
      if (/^来源[：:]/u.test(block)) return false;
      if (/^([-*_]\s*){3,}$/u.test(block)) return false;
      return true;
    });
}

export interface ImportRelationChoice {
  otherConcept: Concept;
  kind: RelationKind;
  manualReason?: string;
}

export interface ImportProposalInput {
  source: Source;
  targetConcept: Concept;
  relationChoices: ImportRelationChoice[];
}

export interface ImportProposal {
  patch: WikiPatch;
  newEvidence: Evidence[];
  newRelations: PendingRelation[];
}

function conceptTerms(concept: Concept): string[] {
  return [concept.name, ...concept.aliases].map((term) => normalizeTerm(term)).filter(Boolean);
}

function paragraphMentionsConcept(paragraph: string, concept: Concept): boolean {
  const normalized = normalizeTerm(paragraph);
  return conceptTerms(concept).some((term) => normalized.includes(term));
}

/** 由导入原文与用户选中的关联，构造待预览的 WikiPatch / 新证据 / 待确认关系。 */
export function buildImportProposal(input: ImportProposalInput): ImportProposal {
  const { source, targetConcept, relationChoices } = input;
  const segment = source.segments[0];
  const rawParagraphs = segment ? extractImportParagraphs(segment.text) : [];
  const paragraphs = rawParagraphs.length > 0 ? rawParagraphs : segment ? [segment.text.trim()] : [];

  const newEvidence: Evidence[] = [];
  const records: Array<{ paragraph: string; evidenceId: Id }> = [];

  paragraphs.forEach((paragraph, index) => {
    if (!segment || !paragraph) return;
    const quote = segment.text.includes(paragraph) ? paragraph : paragraph.slice(0, 120);
    if (!quote || !segment.text.includes(quote)) return;
    const evidence: Evidence = {
      id: `ev-${source.id}-p${index + 1}`,
      sourceId: source.id,
      segmentId: segment.id,
      quote,
    };
    newEvidence.push(evidence);
    records.push({ paragraph, evidenceId: evidence.id });
  });

  const body = paragraphs.join('\n\n') || segment?.text.trim() || '';
  const heading = source.title.trim() || '导入补充';
  const patch: WikiPatch = {
    addSections: [{ heading, body }],
  };
  if (!targetConcept.wiki.summary.trim() && body) {
    patch.summary = paragraphs[0] ?? body;
  }

  const newRelations: PendingRelation[] = [];

  for (const choice of relationChoices) {
    const other = choice.otherConcept;
    if (other.id === targetConcept.id) continue;

    let relevant = records
      .filter((record) => paragraphMentionsConcept(record.paragraph, other))
      .map((record) => record.evidenceId);
    if (relevant.length === 0 && newEvidence.length > 0) {
      relevant = [newEvidence[0].id];
    }

    let from: Id = targetConcept.id;
    let to: Id = other.id;
    if (choice.kind === 'prereq') {
      // prereq: from(基础) -> to(依赖它的概念)
      from = other.id;
      to = targetConcept.id;
    } else if (choice.kind === 'applies') {
      // applies: from(概念) -> to(使用它的方法)
      from = targetConcept.id;
      to = other.id;
    }

    newRelations.push({
      from,
      to,
      kind: choice.kind,
      evidenceIds: relevant,
      manualReason: choice.manualReason?.trim() || undefined,
    });
  }

  return { patch, newEvidence, newRelations };
}
