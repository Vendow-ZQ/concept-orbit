import type { SeedBundle } from '../contracts';
import { cs336Evidences, cs336Source } from './cs336';
import { cs329zEvidences, cs329zSource } from './cs329z';
import { seedConcepts } from './concepts';
import { seedRelations } from './relations';
import { seedPages } from './pages';

export const seedBundle: SeedBundle = {
  sources: [cs336Source, cs329zSource],
  evidences: [...cs336Evidences, ...cs329zEvidences],
  concepts: seedConcepts,
  relations: seedRelations,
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
