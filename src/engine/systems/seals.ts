/**
 * Pack Seals and the open-order queue (X4 owns this file). X0 stub: no pack is
 * ever sealed. Seal effects on contents belong in packs.ts (rollPack reads
 * opts.queued); Twin can re-queue a copy from packOpened.
 */
import type { EngineSystem } from './types';

export const sealsSystem: EngineSystem = {
  id: 'seals',
};
