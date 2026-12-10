/**
 * Hardpoint turret types (Phase 2, expansion plan feature 11). Starting data
 * at the plan's numbers. Owned by the Emplacements engine package (Y1).
 */
import type { EmplacementDef } from './types';

export const EMPLACEMENTS_DEF: readonly EmplacementDef[] = [
  {
    id: 'lancer',
    name: 'Lancer',
    description: '+20% damage. x3 against bosses.',
    unlock: { kind: 'start' },
    effect: { kind: 'lancer', damage: 0.2, bossMult: 3 },
  },
  {
    id: 'gatling',
    name: 'Gatling',
    description: 'Damage ramps +10% per second on one lode, up to +100%. Resets on break.',
    unlock: { kind: 'start' },
    effect: { kind: 'gatling', rampPerS: 0.1, rampCap: 1 },
  },
  {
    id: 'mortar',
    name: 'Mortar',
    description: 'Overkill carries into the next lode. +50% damage to lodes under 25% HP.',
    unlock: { kind: 'depthRecord', depth: 50 },
    effect: { kind: 'mortar', lowHpBelow: 0.25, lowHpBonus: 0.5 },
  },
  {
    id: 'prospector',
    name: 'Prospector',
    description: 'No damage. Lode Shards x2. Rich and Shardbearing lodes +5 points each.',
    unlock: { kind: 'trophies', count: 15 },
    effect: {
      kind: 'prospector',
      shardMult: 2,
      traitWeightBonus: { rich: 0.05, shardbearing: 0.05 },
    },
  },
  {
    id: 'resonator',
    name: 'Resonator',
    description: 'No damage. Both neighbours get +50% effect.',
    unlock: { kind: 'refines', count: 3 },
    effect: { kind: 'resonator', neighbourBonus: 0.5 },
  },
  {
    id: 'prism-lance',
    name: 'Prism Lance',
    description: 'Each crit adds +2% crit damage for 10 s, stacking 25 times.',
    unlock: { kind: 'depthAndPrisms', depth: 100, prisms: 6 },
    effect: { kind: 'prismLance', critDamagePerStack: 0.02, stackS: 10, maxStacks: 25 },
  },
];
