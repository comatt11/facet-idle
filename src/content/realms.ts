/**
 * Elemental Realms. Six realms, six elemental families (schema 8) and one Mine
 * rule each. Flavour and wording may change; ids, families, pairs and rules are
 * the contract (REALM_FAMILIES, REALM_RULES).
 */
import type { EssencePerkDef, RealmDef } from './types';
import { REALM_FAMILIES } from './types';

export const REALMS_DEF: readonly RealmDef[] = [
  {
    id: 'fire',
    name: 'Fire',
    families: REALM_FAMILIES.fire,
    pairedFamily: 'ember',
    rule: 'burn',
    ruleName: 'Burn',
    ruleDescription:
      'Every turret hit adds a burn stack that deals damage over time. Boss timer 5 s shorter.',
    flavor: 'Stone that never finished cooling.',
  },
  {
    id: 'water',
    name: 'Water',
    families: REALM_FAMILIES.water,
    pairedFamily: 'tide',
    rule: 'flow',
    ruleName: 'Flow',
    ruleDescription: 'Overkill damage carries into the next lode. Return Haul +50%.',
    flavor: 'Light bends twice down here.',
  },
  {
    id: 'ice',
    name: 'Ice',
    families: REALM_FAMILIES.ice,
    pairedFamily: 'lumen',
    rule: 'freeze',
    ruleName: 'Freeze',
    ruleDescription:
      'Weak-point taps pause the boss timer. Boss HP +50%. Brittle lodes 3x as common.',
    flavor: 'Every breath leaves a crystal.',
  },
  {
    id: 'nature',
    name: 'Nature',
    families: REALM_FAMILIES.nature,
    pairedFamily: 'verdant',
    rule: 'growth',
    ruleName: 'Growth',
    ruleDescription:
      'Broken lodes can drop a Seed that ripens into a pack sealed to a Nature family. Geode lodes 2x.',
    flavor: 'The roots found the gems first.',
  },
  {
    id: 'sand',
    name: 'Sand',
    families: REALM_FAMILIES.sand,
    pairedFamily: 'umbra',
    rule: 'erosion',
    ruleName: 'Erosion',
    ruleDescription:
      'A lode loses 1% of its max HP per second. Armored bosses lose their armour after 10 s.',
    flavor: 'Nothing here holds its shape for long.',
  },
  {
    id: 'metal',
    name: 'Metal',
    families: REALM_FAMILIES.metal,
    pairedFamily: 'storm',
    rule: 'temper',
    ruleName: 'Temper',
    ruleDescription:
      'Hardpoints earn chevrons 2x as fast and chevron damage doubles. Boss HP +25%.',
    flavor: 'Veins of ore ring when struck.',
  },
];

/** Essence perks at plan numbers. One-time purchases, never reset. */
export const ESSENCE_PERKS: readonly EssencePerkDef[] = [
  {
    id: 'standing-orders',
    name: 'Standing Orders',
    description: 'Foreman, Quartermaster, Auto-Challenge and Deep Start survive Attune.',
    cost: 2,
    effect: { kind: 'standingOrders' },
  },
  {
    id: 'seal-sense',
    name: 'Seal Sense',
    description: 'Seal chance x2.',
    cost: 2,
    effect: { kind: 'sealChanceMult', mult: 2 },
  },
  {
    id: 'auto-refine',
    name: 'Auto-Refine',
    description: 'Refine automatically at a chosen Prism gain.',
    cost: 3,
    effect: { kind: 'autoRefine' },
  },
  {
    id: 'seventh-hardpoint',
    name: 'Seventh Hardpoint',
    description: 'A 7th hardpoint in the ring.',
    cost: 4,
    effect: { kind: 'extraHardpoint', slots: 1 },
  },
  {
    id: 'sixth-star',
    name: 'Sixth Star',
    description: 'Every gem can reach 6 stars; Radiant comes after the 6th.',
    cost: 5,
    effect: { kind: 'starCap', stars: 1 },
  },
  {
    id: 'head-of-the-line',
    name: 'Head of the Line',
    description: "The first Attune into each realm grants that family's 6 Commons.",
    cost: 3,
    effect: { kind: 'headOfTheLine' },
  },
];
