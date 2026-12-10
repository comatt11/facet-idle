/**
 * Gem Socket elements (turret expansion). One row per family, at the turret
 * plan's starting numbers. Owned by the Sockets engine package (T1).
 */
import type { FocusElementDef } from './types';

export const FOCUS_ELEMENTS_DEF: readonly FocusElementDef[] = [
  {
    family: 'ember',
    name: 'Scorch',
    description: 'Tap and weak-point damage +10% per point.',
    effect: { kind: 'tapDamage', perPoint: 0.1 },
  },
  {
    family: 'tide',
    name: 'Undertow',
    description: 'Lode damage while away +4% per point.',
    effect: { kind: 'offlineDamage', perPoint: 0.04 },
  },
  {
    family: 'verdant',
    name: 'Overgrowth',
    description: 'Geode lodes +0.1 weight points per point.',
    effect: { kind: 'geodeWeight', perPoint: 0.001 },
  },
  {
    family: 'storm',
    name: 'Arc',
    description: 'Crit damage against lodes +2% per point.',
    effect: { kind: 'critDamage', perPoint: 0.02 },
  },
  {
    family: 'umbra',
    name: 'Eclipse',
    description: 'Boss timer +0.25 s per point.',
    effect: { kind: 'bossTime', perPoint: 0.25 },
  },
  {
    family: 'lumen',
    name: 'Flare',
    description: 'Lode damage during a Volley +3.5% per point.',
    effect: { kind: 'volleyDamage', perPoint: 0.035 },
  },
];
