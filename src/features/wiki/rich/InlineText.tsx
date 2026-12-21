// 行内富文本：**粗体**、*斜体*、`代码`、$行内公式$、[链接](url)、[[概念ID|显示名]]。
import type { ReactNode } from 'react';
import type { Concept, Id } from '../../../contracts';
import { Latex } from './Latex';

export interface InlineTextProps {
  text: string;
  concepts?: Concept[];
  onOpenConcept?: (conceptId: Id) => void;
}

const TOKEN_RE =
  /(\[\[[^\]]+\]\]|\$[^$\n]+\$|\*\*[^*]+\*\*|\*[^*\n]+\*|`[^`\n]+`|\[[^\]]+\]\([^)]+\))/g;

function findConcept(concepts: Concept[] | undefined, target: string): Concept | undefined {
  if (!concepts) return undefined;
  const normalized = target.trim().toLowerCase();
  return concepts.find(
    (concept) =>
      concept.id.toLowerCase() === normalized ||
      concept.name.toLowerCase() === normalized ||
      concept.aliases.some((alias) => alias.toLowerCase() === normalized)
  );
}

export function InlineText({ text, concepts, onOpenConcept }: InlineTextProps) {
  return <>{renderInline(text, concepts, onOpenConcept, 'inline')}</>;
}

function renderInline(
  text: string,
  concepts: Concept[] | undefined,
  onOpenConcept: ((conceptId: Id) => void) | undefined,
  keyPrefix: string
): ReactNode[] {
  const nodes: ReactNode[] = [];
  let lastIndex = 0;
  let tokenIndex = 0;
  const pushText = (value: string): void => {
    if (!value) return;
    nodes.push(value);
  };

  const re = new RegExp(TOKEN_RE.source, 'g');
  let match: RegExpExecArray | null;
  while ((match = re.exec(text)) !== null) {
    pushText(text.slice(lastIndex, match.index));
    const token = match[0];
    const key = `${keyPrefix}-${tokenIndex++}`;
    lastIndex = match.index + token.length;

    if (token.startsWith('[[') && token.endsWith(']]')) {
      const inner = token.slice(2, -2);
      const [rawTarget, rawLabel] = inner.split('|');
      const target = rawTarget.trim();
      const concept = findConcept(concepts, target);
      const label = (rawLabel ?? concept?.name ?? target).trim();
      if (concept && onOpenConcept) {
        nodes.push(
          <button
            key={key}
            type="button"
            className="wiki-inline-link"
            onClick={() => onOpenConcept(concept.id)}
          >
            {label}
          </button>
        );
      } else {
        nodes.push(
          <span key={key} className="wiki-inline-link wiki-inline-link--missing" title="未找到对应词条">
            {label}
          </span>
        );
      }
    } else if (token.startsWith('$') && token.endsWith('$')) {
      nodes.push(<Latex key={key} latex={token.slice(1, -1)} />);
    } else if (token.startsWith('**') && token.endsWith('**')) {
      nodes.push(
        <strong key={key}>
          {renderInline(token.slice(2, -2), concepts, onOpenConcept, `${key}-b`)}
        </strong>
      );
    } else if (token.startsWith('*') && token.endsWith('*')) {
      nodes.push(
        <em key={key}>{renderInline(token.slice(1, -1), concepts, onOpenConcept, `${key}-i`)}</em>
      );
    } else if (token.startsWith('`') && token.endsWith('`')) {
      nodes.push(
        <code key={key} className="wiki-inline-code">
          {token.slice(1, -1)}
        </code>
      );
    } else if (token.startsWith('[')) {
      const linkMatch = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(token);
      if (linkMatch) {
        const [, label, href] = linkMatch;
        const external = /^https?:\/\//u.test(href);
        nodes.push(
          <a
            key={key}
            href={href}
            className="wiki-inline-anchor"
            target={external ? '_blank' : undefined}
            rel={external ? 'noreferrer' : undefined}
          >
            {label}
          </a>
        );
      } else {
        nodes.push(token);
      }
    } else {
      nodes.push(token);
    }
  }
  pushText(text.slice(lastIndex));
  return nodes;
}
