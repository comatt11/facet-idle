/**
 * Realm Mine looks (E6): one backdrop and FX palette per realm, the rule each
 * realm brings, and what the Mine shows of each rule at a given strength.
 * Pure: no DOM.
 */
import {
  realmOfFamily as contentRealmOfFamily,
  REALM_RULES,
  REALMS,
  type Family,
  type RealmId,
  type RealmRuleId,
} from '@facet/content';

export interface RealmLook {
  /** Backdrop centre / edge. */
  inner: string;
  outer: string;
  /** Chips, wash and the layer shift. */
  accent: string;
  /** Rule FX particle colours (bright last). */
  fx: readonly string[];
}

export const REALM_LOOKS: Readonly<Record<RealmId, RealmLook>> = {
  fire: {
    inner: '#6a1a0a',
    outer: '#1c0805',
    accent: '#ff7a2a',
    fx: ['#ff5a1f', '#ffb347', '#ffe08a'],
  },
  water: {
    inner: '#0d4274',
    outer: '#06142a',
    accent: '#4fc3ff',
    fx: ['#2f9bff', '#7fd8ff', '#e6fbff'],
  },
  ice: {
    inner: '#1f4f6e',
    outer: '#08131f',
    accent: '#bff3ff',
    fx: ['#8fd8ff', '#c9f4ff', '#ffffff'],
  },
  nature: {
    inner: '#225224',
    outer: '#0a1a0c',
    accent: '#8ee06a',
    fx: ['#4fc25a', '#b6f08a', '#f2d14a'],
  },
  sand: {
    inner: '#74522a',
    outer: '#1e1408',
    accent: '#f2c27a',
    fx: ['#b98545', '#e2bd82', '#f5dfb0'],
  },
  metal: {
    inner: '#3c4452',
    outer: '#111419',
    accent: '#ffb35a',
    fx: ['#ff8a2a', '#ffc46b', '#fff4d6'],
  },
};

/** The realm each rule belongs to (REALMS and REALM_RULES share an order). */
export const RULE_REALM: Readonly<Record<RealmRuleId, RealmId>> = Object.fromEntries(
  REALM_RULES.map((r, i) => [r, REALMS[i]!]),
) as Record<RealmRuleId, RealmId>;

export const REALM_RULE: Readonly<Record<RealmId, RealmRuleId>> = Object.fromEntries(
  REALMS.map((r, i) => [r, REALM_RULES[i]!]),
) as Record<RealmId, RealmRuleId>;

export const RULE_NAME: Readonly<Record<RealmRuleId, string>> = {
  burn: 'Burn',
  flow: 'Flow',
  freeze: 'Freeze',
  growth: 'Growth',
  erosion: 'Erosion',
  temper: 'Temper',
};

/** The realm whose family a layer belongs to, or null for a surface layer (any of its six families). */
export const realmOfFamily = (f: Family): RealmId | null => contentRealmOfFamily(f);

/**
 * Backdrop opacity: full in the attuned realm's layers, a faint tint in its
 * surface layers (the realm is still around you), none on the surface.
 */
export function backdropLevel(realm: RealmId | null, realmLayer: boolean): number {
  if (realm === null) return 0;
  return realmLayer ? 1 : 0.32;
}

/** Plan numbers at strength 1 (content/realms.ts text); the chip scales them by strength. */
export const RULE_BASE = {
  erosionPctPerS: 1,
  temperMult: 2,
} as const;

/** Seeds ripen in 10 min at plan numbers (Growth). Only used to draw the sprout's growth. */
export const SEED_RIPEN_S = 600;

/** 0..1 sprout growth for a Seed with `ripensInS` left. */
export const seedGrowth = (ripensInS: number): number =>
  Math.min(1, Math.max(0, 1 - ripensInS / SEED_RIPEN_S));

export interface RuleChip {
  rule: RealmRuleId;
  text: string;
  /** Strength 0..1 (1 attuned there, 0.25 from a Sigil). */
  strength: number;
  /** Sigil strength (below 1): shown small. */
  sigil: boolean;
}

export interface RuleChipInput {
  strengths: Readonly<Record<RealmRuleId, number>>;
  burnStacks: number;
  /** Last Flow carry as a share of the lode it went into; 0 = none showing. */
  carryFrac: number;
  frozenS: number;
}

const pct = (f: number): string => `${f < 0.1 ? (f * 100).toFixed(1) : Math.round(f * 100)}%`;
const trim = (n: number): string => String(Math.round(n * 100) / 100);

/** Chips for every rule in play: the strongest first, Sigils after. */
export function ruleChips(i: RuleChipInput): RuleChip[] {
  const out: RuleChip[] = [];
  for (const rule of REALM_RULES) {
    const s = i.strengths[rule] ?? 0;
    if (s <= 0) continue;
    let text = RULE_NAME[rule];
    if (rule === 'burn' && i.burnStacks > 0) text += ` x${Math.round(i.burnStacks)}`;
    if (rule === 'flow' && i.carryFrac > 0) text += ` +${pct(i.carryFrac)}`;
    if (rule === 'freeze' && i.frozenS > 0) text = `Frozen ${i.frozenS.toFixed(1)}s`;
    if (rule === 'erosion') text += ` -${trim(RULE_BASE.erosionPctPerS * s)}%/s`;
    if (rule === 'temper') text += ` x${trim(1 + (RULE_BASE.temperMult - 1) * s)}`;
    out.push({ rule, text, strength: s, sigil: s < 1 });
  }
  return out.sort((a, b) => b.strength - a.strength);
}

/** ?debug&lab=mine&realm=ice (&sigils=fire,sand &seeds=0,120,500 &stacks=40 &layer=0). */
export interface RealmLabParams {
  realm: RealmId | null;
  sigils: RealmId[];
  seeds: number[];
  /** Burn stacks to hold (default: ramp up through each lode). */
  stacks: number | null;
  /** Lode in a surface layer of the realm (the faint tint). */
  surfaceLayer: boolean;
}

const isRealm = (s: string): s is RealmId => (REALMS as readonly string[]).includes(s);

export function realmLabParams(search: string): RealmLabParams | null {
  const q = new URLSearchParams(search);
  if (!q.has('debug') || q.get('lab') !== 'mine') return null;
  const realm = q.get('realm') ?? '';
  const sigils = (q.get('sigils') ?? '').split(',').filter(isRealm);
  if (!isRealm(realm) && sigils.length === 0) return null;
  const list = (k: string) =>
    (q.get(k) ?? '')
      .split(',')
      .filter((x) => x !== '')
      .map(Number)
      .filter((n) => Number.isFinite(n) && n >= 0);
  const stacks = Number(q.get('stacks'));
  return {
    realm: isRealm(realm) ? realm : null,
    sigils,
    seeds: q.has('seeds')
      ? list('seeds')
      : isRealm(realm) && realm === 'nature'
        ? [0, 90, 420]
        : [],
    stacks: q.has('stacks') && Number.isFinite(stacks) && stacks >= 0 ? stacks : null,
    surfaceLayer: q.get('layer') === '0',
  };
}
