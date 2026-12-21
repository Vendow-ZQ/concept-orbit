// 块渲染器：按 BlockRendererProps（contracts/ui.ts）渲染持久块与运行中块。

import type { BlockRendererProps } from '../../contracts';
import { CompareBlock } from './CompareBlock';
import { ConceptEmbedBlock } from './ConceptEmbedBlock';
import { ExerciseBlock } from './ExerciseBlock';
import { NoteBlock } from './NoteBlock';
import { ParagraphBlock } from './ParagraphBlock';
import { TemperatureExperiment } from './TemperatureExperiment';

export type { BlockRendererProps };

export function BlockRenderer({
  blocks,
  interactions,
  onInteractionChange,
  onKeep,
  onEditText,
  onOpenConcept,
  onOpenEvidence,
}: BlockRendererProps) {
  return (
    <div className="dyn-blocks">
      {blocks.map((block) => {
        switch (block.kind) {
          case 'paragraph':
            return (
              <section
                key={block.id}
                className="dyn-block dyn-block--paragraph"
                data-block-id={block.id}
                data-block-kind={block.kind}
              >
                <ParagraphBlock
                  block={block}
                  onEditText={onEditText}
                  onOpenEvidence={onOpenEvidence}
                />
              </section>
            );
          case 'note':
            return (
              <section
                key={block.id}
                className="dyn-block dyn-block--note"
                data-block-id={block.id}
                data-block-kind={block.kind}
              >
                <NoteBlock
                  block={block}
                  onEditText={onEditText}
                  onOpenEvidence={onOpenEvidence}
                />
              </section>
            );
          case 'conceptEmbed':
            return (
              <section
                key={block.id}
                className="dyn-block dyn-block--conceptEmbed"
                data-block-id={block.id}
                data-block-kind={block.kind}
              >
                <ConceptEmbedBlock
                  block={block}
                  onOpenConcept={onOpenConcept}
                  onOpenEvidence={onOpenEvidence}
                />
              </section>
            );
          case 'compare':
            return (
              <section
                key={block.id}
                className="dyn-block dyn-block--compare"
                data-block-id={block.id}
                data-block-kind={block.kind}
              >
                <CompareBlock block={block} onOpenEvidence={onOpenEvidence} onKeep={onKeep} />
              </section>
            );
          case 'experiment': {
            const temperature =
              interactions[block.id]?.temperature ?? block.params.temperature;
            return (
              <section
                key={block.id}
                className="dyn-block dyn-block--experiment"
                data-block-id={block.id}
                data-block-kind={block.kind}
              >
                <TemperatureExperiment
                  block={block}
                  temperature={temperature}
                  onTemperatureChange={(value) =>
                    onInteractionChange(block.id, { temperature: value })
                  }
                  onKeep={onKeep}
                  onOpenEvidence={onOpenEvidence}
                />
              </section>
            );
          }
          case 'exercise':
            return (
              <section
                key={block.id}
                className="dyn-block dyn-block--exercise"
                data-block-id={block.id}
                data-block-kind={block.kind}
              >
                <ExerciseBlock block={block} />
              </section>
            );
          default:
            return null;
        }
      })}
    </div>
  );
}
