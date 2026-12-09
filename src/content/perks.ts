import type { PrismPerkDef } from './types';

/** Permanent Prism perks, per the design doc "Refine (prestige)". */
export const PRISM_PERKS: readonly PrismPerkDef[] = [
  {
    id: 'head-start',
    name: 'Head Start',
    description: 'Begin each run with 100 Dust and 1 Rough pack queued per level.',
    maxLevel: 10,
    costPerLevel: 1,
    effect: { kind: 'headStart', dustPerLevel: 100, roughPacksPerLevel: 1 },
  },
  {
    id: 'prism-light',
    name: 'Prism Light',
    description: '+50% Dust income per level.',
    maxLevel: 20,
    costPerLevel: 2,
    effect: { kind: 'incomeMult', perLevel: 0.5 },
  },
  {
    id: 'long-shift',
    name: 'Long Shift',
    description: 'Offline cap +4 h per level (base 8 h).',
    maxLevel: 4,
    costPerLevel: 3,
    effect: { kind: 'offlineCapHours', perLevel: 4 },
  },
  {
    id: 'night-crew',
    name: 'Night Crew',
    description: 'Offline rate +10 points per level (base 50%).',
    maxLevel: 5,
    costPerLevel: 3,
    effect: { kind: 'offlineRatePoints', perLevel: 10 },
  },
  {
    id: 'skip-the-rough',
    name: 'Skip the Rough',
    description: 'Start runs with Polished unlocked, then Brilliant at level 2.',
    maxLevel: 2,
    costPerLevel: 5,
    effect: { kind: 'startTier', tiersByLevel: ['polished', 'brilliant'] },
  },
  {
    id: 'clear-cut',
    name: 'Clear Cut',
    description: 'Mythic chance in Royal packs +0.5 points per level.',
    maxLevel: 4,
    costPerLevel: 8,
    effect: { kind: 'mythicPoints', tier: 'royal', perLevel: 0.5 },
  },
  {
    id: 'auto-opener-mk2',
    name: 'Auto-Opener Mk II',
    description: 'Auto-Opener runs offline and opens 1 queued pack per 10 s of absence.',
    maxLevel: 1,
    costPerLevel: 15,
    effect: { kind: 'offlineAutoOpener', intervalS: 10 },
  },
];

/** Offline defaults the perks build on. */
export const OFFLINE_BASE_CAP_HOURS = 8;
export const OFFLINE_BASE_RATE = 0.5;
