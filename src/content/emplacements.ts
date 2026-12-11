/**
 * Hardpoint turret types. Schema 7 (hardpoint redesign): Gatling rebuilt, five
 * new types replacing Lancer, Mortar, Prospector, Resonator and Prism Lance
 * (LEGACY_EMPLACEMENT_IDS maps the old ids). Every type has a passive and an
 * ult the player fires. Numbers are Mark I for one full-strength copy.
 * Marks: each Mark past I adds perMark of the Mark I numbers; Mark III charges
 * the ult 25% faster, Mark V upgrades the ult (engine MARK_TUNING).
 */
import type { EmplacementDef } from './types';

/** Ult charge time for every type (Dallas, 2026-12-11: about every 15 min). */
const ULT_CHARGE_S = 15 * 60;

export const EMPLACEMENTS_DEF: readonly EmplacementDef[] = [
  {
    id: 'gatling',
    name: 'Gatling',
    description: 'x2 damage, spinning up to x4 over 20 s. Keeps its spin through breaks.',
    unlock: { kind: 'start' },
    effect: { kind: 'gatling', mult: 2, spinMax: 4, spinS: 20 },
    ult: {
      name: 'Bullet Storm',
      description: '15 s of x40 damage.',
      chargeS: ULT_CHARGE_S,
      effect: { kind: 'bulletStorm', durationS: 15, damageMult: 40 },
    },
    marks: {
      perMark: 0.25,
      iii: 'Bullet Storm charges 25% faster.',
      v: 'Bullet Storm lasts 25 s.',
    },
  },
  {
    id: 'railgun',
    name: 'Railgun',
    description: "Every 4 s a slug removes 6% of the lode's max HP (2% on bosses).",
    unlock: { kind: 'start' },
    effect: { kind: 'railgun', hpShare: 0.06, bossHpShare: 0.02, periodS: 4 },
    ult: {
      name: 'Piercer',
      description: 'Breaks the next 10 lodes at once. A boss loses 80% of its HP.',
      chargeS: ULT_CHARGE_S,
      effect: { kind: 'piercer', depths: 10, bossHpShare: 0.8 },
    },
    marks: { perMark: 0.25, iii: 'Piercer charges 25% faster.', v: 'Piercer breaks 15 lodes.' },
  },
  {
    id: 'orbital',
    name: 'Orbital',
    description: 'x3 damage to bosses. Overkill carries into the next lode.',
    unlock: { kind: 'depthRecord', depth: 100 },
    effect: { kind: 'orbital', bossMult: 3 },
    ult: {
      name: 'Starfall',
      description:
        'Wins a boss fight outright, or breaks a lode for x3 drops. The Colossus loses 20%.',
      chargeS: ULT_CHARGE_S,
      effect: { kind: 'starfall', dropMult: 3, colossusHpShare: 0.2 },
    },
    marks: { perMark: 0.25, iii: 'Starfall charges 25% faster.', v: 'The Colossus loses 35%.' },
  },
  {
    id: 'smelter',
    name: 'Smelter',
    description: 'Lode Dust x3. Lode Shards x2.',
    unlock: { kind: 'trophies', count: 15 },
    effect: { kind: 'smelter', dustMult: 3, shardMult: 2 },
    ult: {
      name: 'Gold Rush',
      description: 'For 60 s every lode pays x10 Dust and Shards, with a 25% pack chance.',
      chargeS: ULT_CHARGE_S,
      effect: { kind: 'goldRush', durationS: 60, rewardMult: 10, packChance: 0.25 },
    },
    marks: { perMark: 0.25, iii: 'Gold Rush charges 25% faster.', v: 'Gold Rush lasts 90 s.' },
  },
  {
    id: 'beacon',
    name: 'Beacon',
    description: 'No damage. Both neighbours get +50% effect and charge their ults 50% faster.',
    unlock: { kind: 'refines', count: 3 },
    effect: { kind: 'beacon', neighbourBonus: 0.5, chargeBonus: 0.5 },
    ult: {
      name: 'Overdrive',
      description: "Fills half of every other hardpoint's ult.",
      chargeS: ULT_CHARGE_S,
      effect: { kind: 'overdrive', fill: 0.5 },
    },
    marks: { perMark: 0.25, iii: 'Overdrive charges 25% faster.', v: 'Overdrive fills them all.' },
  },
  {
    id: 'tesla',
    name: 'Tesla Coil',
    description: '+1% damage for every turret this run.',
    unlock: { kind: 'depthAndPrisms', depth: 150, prisms: 6 },
    effect: { kind: 'tesla', perTurret: 0.01 },
    ult: {
      name: 'Storm Cage',
      description: 'For 25 s the boss timer stops and damage is x12.',
      chargeS: ULT_CHARGE_S,
      effect: { kind: 'stormCage', durationS: 25, damageMult: 12 },
    },
    marks: { perMark: 0.25, iii: 'Storm Cage charges 25% faster.', v: 'Storm Cage deals x20.' },
  },
];
