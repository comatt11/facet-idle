/**
 * Hardpoint turret types (Phase 2, expansion plan feature 11). Starting data
 * at the plan's numbers. Owned by the Emplacements engine package (Y1).
 * Marks (turret expansion): starting text and step at the turret plan's
 * numbers. Owned by the Armory engine package (T2).
 */
import type { EmplacementDef } from './types';

export const EMPLACEMENTS_DEF: readonly EmplacementDef[] = [
  {
    id: 'lancer',
    name: 'Lancer',
    description: '+20% damage. x3 against bosses.',
    unlock: { kind: 'start' },
    effect: { kind: 'lancer', damage: 0.2, bossMult: 3 },
    marks: {
      perMark: 0.25,
      iii: 'Its damage share ignores Armored.',
      v: 'The boss multiplier also applies to the Colossus.',
    },
  },
  {
    id: 'gatling',
    name: 'Gatling',
    description: 'Damage ramps +10% per second on one lode, up to +100%. Resets on break.',
    unlock: { kind: 'start' },
    effect: { kind: 'gatling', rampPerS: 0.1, rampCap: 1 },
    marks: {
      perMark: 0.25,
      iii: 'Keeps half its ramp through a break.',
      v: 'Ramp builds twice as fast.',
    },
  },
  {
    id: 'mortar',
    name: 'Mortar',
    description: 'Overkill carries into the next lode. +50% damage to lodes under 25% HP.',
    unlock: { kind: 'depthRecord', depth: 50 },
    effect: { kind: 'mortar', lowHpBelow: 0.25, lowHpBonus: 0.5 },
    marks: {
      perMark: 0.25,
      iii: 'The low-HP threshold rises to 35%.',
      v: 'Each break chips the next lode for 10% of its HP.',
    },
  },
  {
    id: 'prospector',
    name: 'Prospector',
    description:
      'No damage. Lode Shards x2. Rich and Shardbearing lodes +5 points, Geode lodes +2.',
    unlock: { kind: 'trophies', count: 15 },
    effect: {
      kind: 'prospector',
      shardMult: 2,
      traitWeightBonus: { rich: 0.05, shardbearing: 0.05, geode: 0.02 },
    },
    marks: {
      perMark: 0.25,
      iii: 'Geode packs are the best unlocked tier.',
      v: 'Geode packs arrive sealed.',
    },
  },
  {
    id: 'resonator',
    name: 'Resonator',
    description: 'No damage. Both neighbours get +50% effect.',
    unlock: { kind: 'refines', count: 3 },
    effect: { kind: 'resonator', neighbourBonus: 0.5 },
    marks: {
      perMark: 0.25,
      iii: 'Also boosts slots two away at half strength.',
      v: 'A boosted turret ignores the copy penalty.',
    },
  },
  {
    id: 'prism-lance',
    name: 'Prism Lance',
    description: 'Each crit adds +2% crit damage for 10 s, stacking 25 times.',
    unlock: { kind: 'depthAndPrisms', depth: 100, prisms: 6 },
    effect: { kind: 'prismLance', critDamagePerStack: 0.02, stackS: 10, maxStacks: 25 },
    marks: { perMark: 0.25, iii: 'Stacks last 20 s.', v: 'Up to 40 stacks.' },
  },
];
