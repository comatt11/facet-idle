/**
 * Gem Socket elements (turret expansion). One row per family, at the turret
 * plan's starting numbers. Owned by the Sockets engine package (T1); the six
 * elemental rows by E1 (Elemental Realms).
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
  // Elemental Realms (E1). Each boosts its realm's rule; E3 applies them, E9 tunes perPoint.
  {
    family: 'blaze',
    realm: 'fire',
    name: 'Kindle',
    description: 'Burn damage +5% per point.',
    effect: { kind: 'burnDamage', perPoint: 0.05 },
  },
  {
    family: 'torrent',
    realm: 'water',
    name: 'Surge',
    description: 'Carried Flow damage +5% per point.',
    effect: { kind: 'carryDamage', perPoint: 0.05 },
  },
  {
    family: 'rime',
    realm: 'ice',
    name: 'Chill',
    description: 'Boss HP -0.5% per point.',
    effect: { kind: 'bossHp', perPoint: 0.005 },
  },
  {
    family: 'bloom',
    realm: 'nature',
    name: 'Thorn',
    description: 'Seed chance +3% per point.',
    effect: { kind: 'seedChance', perPoint: 0.03 },
  },
  {
    family: 'mirage',
    realm: 'sand',
    name: 'Grit',
    description: 'Erosion rate +3% per point.',
    effect: { kind: 'erosionRate', perPoint: 0.03 },
  },
  {
    family: 'alloy',
    realm: 'metal',
    name: 'Anneal',
    description: 'Chevron damage +5% per point.',
    effect: { kind: 'chevronDamage', perPoint: 0.05 },
  },
];
