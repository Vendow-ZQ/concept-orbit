// 富内容块渲染：段落 / 标题 / 列表 / 引用 / 提示 / 公式 / 表格 / 图片 / 视频 / Notebook / 动态函数图 / 概念链接。
import type { Concept, Id, WikiBlock } from '../../../contracts';
import { FunctionLab } from './FunctionLab';
import { InlineText } from './InlineText';
import { Latex } from './Latex';
import { NotebookCell } from './NotebookCell';
import { YouTubeEmbed } from './YouTubeEmbed';

export interface WikiBlocksProps {
  blocks: WikiBlock[];
  concepts?: Concept[];
  onOpenConcept?: (conceptId: Id) => void;
}

export function WikiBlocks({ blocks, concepts, onOpenConcept }: WikiBlocksProps) {
  return (
    <div className="wiki-blocks">
      {blocks.map((block, index) => (
        <WikiBlockView
          key={`${block.kind}-${index}`}
          block={block}
          concepts={concepts}
          onOpenConcept={onOpenConcept}
        />
      ))}
    </div>
  );
}

function WikiBlockView({
  block,
  concepts,
  onOpenConcept,
}: {
  block: WikiBlock;
  concepts?: Concept[];
  onOpenConcept?: (conceptId: Id) => void;
}) {
  switch (block.kind) {
    case 'paragraph':
      return (
        <p className="wiki-block wiki-block--paragraph">
          <InlineText text={block.text} concepts={concepts} onOpenConcept={onOpenConcept} />
        </p>
      );
    case 'heading': {
      const Tag = block.level === 3 ? 'h4' : 'h3';
      return (
        <Tag className="wiki-block wiki-block--heading">
          <InlineText text={block.text} concepts={concepts} onOpenConcept={onOpenConcept} />
        </Tag>
      );
    }
    case 'list': {
      const Tag = block.ordered ? 'ol' : 'ul';
      return (
        <Tag className="wiki-block wiki-block--list">
          {block.items.map((item, index) => (
            <li key={index}>
              <InlineText text={item} concepts={concepts} onOpenConcept={onOpenConcept} />
            </li>
          ))}
        </Tag>
      );
    }
    case 'quote':
      return (
        <blockquote className="wiki-block wiki-block--quote">
          <InlineText text={block.text} concepts={concepts} onOpenConcept={onOpenConcept} />
          {block.cite ? <cite>{block.cite}</cite> : null}
        </blockquote>
      );
    case 'callout':
      return (
        <aside className={`wiki-callout wiki-callout--${block.variant ?? 'insight'}`}>
          <span className="wiki-callout__icon" aria-hidden="true" />
          <div>
            {block.title ? <strong className="wiki-callout__title">{block.title}</strong> : null}
            <p>
              <InlineText text={block.text} concepts={concepts} onOpenConcept={onOpenConcept} />
            </p>
          </div>
        </aside>
      );
    case 'formula':
      return (
        <figure className="wiki-block wiki-formula">
          <div className="wiki-formula__body">
            <Latex latex={block.latex} display />
          </div>
          {block.caption ? <figcaption className="wiki-figcaption">{block.caption}</figcaption> : null}
        </figure>
      );
    case 'table':
      return (
        <figure className="wiki-block wiki-table-figure">
          <div className="wiki-table-wrap">
            <table className="wiki-table">
              <thead>
                <tr>
                  {block.headers.map((header, index) => (
                    <th key={index} scope="col">
                      <InlineText text={header} concepts={concepts} onOpenConcept={onOpenConcept} />
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {block.rows.map((row, rowIndex) => (
                  <tr key={rowIndex}>
                    {row.map((cell, cellIndex) => (
                      <td
                        key={cellIndex}
                        className={
                          block.highlightColumn === cellIndex ? 'wiki-table__highlight' : undefined
                        }
                      >
                        <InlineText text={cell} concepts={concepts} onOpenConcept={onOpenConcept} />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {block.caption ? <figcaption className="wiki-figcaption">{block.caption}</figcaption> : null}
        </figure>
      );
    case 'image': {
      const img = (
        <img className="wiki-image" src={block.src} alt={block.alt} loading="lazy" />
      );
      return (
        <figure className="wiki-block wiki-image-figure">
          {block.href ? (
            <a href={block.href} target="_blank" rel="noreferrer" className="wiki-image-link">
              {img}
            </a>
          ) : (
            img
          )}
          {block.caption ? (
            <figcaption className="wiki-figcaption">
              {block.caption}
              {block.href ? (
                <>
                  {' '}
                  <a href={block.href} target="_blank" rel="noreferrer">
                    打开链接
                  </a>
                </>
              ) : null}
            </figcaption>
          ) : null}
        </figure>
      );
    }
    case 'youtube':
      return (
        <div className="wiki-block">
          <YouTubeEmbed
            videoId={block.videoId}
            title={block.title}
            channel={block.channel}
            url={block.url}
            caption={block.caption}
          />
        </div>
      );
    case 'notebook':
      return (
        <div className="wiki-block">
          <NotebookCell
            language={block.language}
            code={block.code}
            title={block.title}
            caption={block.caption}
            runnable={block.runnable}
          />
        </div>
      );
    case 'functionLab':
      return (
        <div className="wiki-block">
          <FunctionLab demo={block.demo} title={block.title} caption={block.caption} />
        </div>
      );
    case 'conceptLinks':
      return (
        <div className="wiki-block wiki-concept-links">
          {block.title ? <p className="wiki-concept-links__title">{block.title}</p> : null}
          <div className="wiki-concept-links__chips">
            {block.conceptIds.map((conceptId) => {
              const target = concepts?.find((concept) => concept.id === conceptId);
              if (!target) return null;
              return (
                <button
                  key={conceptId}
                  type="button"
                  className="wiki-concept-chip"
                  onClick={() => onOpenConcept?.(conceptId)}
                >
                  {target.icon ? <span className="wiki-concept-chip__icon">{target.icon}</span> : null}
                  {target.name}
                </button>
              );
            })}
          </div>
        </div>
      );
    case 'divider':
      return <hr className="wiki-block wiki-divider" />;
    default:
      return null;
  }
}
