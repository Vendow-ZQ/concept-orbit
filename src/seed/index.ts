import type { SeedBundle } from '../contracts';
import { cs336Evidences, cs336Source } from './cs336';
import { cs329zEvidences, cs329zSource } from './cs329z';
import { seedConcepts } from './concepts';
import { extraConcepts } from './extraConcepts';
import { extraRelations } from './extraRelations';
import { notesEvidences, notesSource } from './notes';
import { seedRelations } from './relations';
import { seedPages } from './pages';

export const seedBundle: SeedBundle = {
  sources: [cs336Source, cs329zSource, notesSource],
  evidences: [...cs336Evidences, ...cs329zEvidences, ...notesEvidences],
  concepts: [...seedConcepts, ...extraConcepts],
  relations: [...seedRelations, ...extraRelations],
  pages: seedPages,
  session: {
    activePageId: 'softmax-where-used',
    activeConceptId: 'softmax',
    selectedSourceIds: ['cs336-l03', 'cs329z-l02'],
    savedAt: '2026-12-21T00:00:00.000Z',
  },
};

export {
  cs336Source,
  cs336Evidences,
  cs329zSource,
  cs329zEvidences,
  seedConcepts,
  seedRelations,
  seedPages,
};
