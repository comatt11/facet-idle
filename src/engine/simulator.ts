/**
 * Headless simulator contract. Runs the engine with a scripted policy for a
 * number of simulated seconds and reports the pacing table columns, so WP9 can
 * check balance automatically. Pure: no DOM. WP2 implements `simulate`.
 */
import type { Content, PackTier } from '@facet/content';
import { NotImplementedError } from './errors';
import type { GameStore } from './store';

export interface SimPolicy {
  /** Called every policy step (default: once per simulated second). Buy, open, upgrade here. */
  step(store: GameStore, elapsedS: number): void;
}

export interface SimSample {
  elapsedS: number;
  incomePerSecond: number;
  highestTier: PackTier;
  uniqueGems: number;
  collectionScore: number;
  refines: number;
}

export interface SimReport {
  seed: number;
  samples: SimSample[];
  /** Elapsed seconds at which each Refine happened. */
  refineTimesS: number[];
  finalState: GameStore['state']['value'];
}

export interface SimOptions {
  content: Content;
  seed: number;
  durationS: number;
  policy: SimPolicy;
  /** Seconds between samples. Default 60. */
  sampleEveryS?: number;
  tickS?: number;
}

export function simulate(_opts: SimOptions): SimReport {
  throw new NotImplementedError('simulate');
}
