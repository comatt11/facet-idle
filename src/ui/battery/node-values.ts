/**
 * Now and next values for the Turrets tree rows (T8). Pure: both sides come
 * from the engine (computeMods + turretFire on the state, and on the state with
 * the node one level higher), so a row always says what Derived.turretFire
 * will say after the purchase.
 */
import type { Content, UpgradeNodeDef } from '@facet/content';
import type { GameState, Mods } from '@facet/engine';
import { computeMods, formatNumber, turretFire } from '@facet/engine';

export interface NodeValues {
  now: string;
  /** Null at max level. */
  next: string | null;
  /** Unit after the numbers: "shots/s", "turrets". Empty when the values carry their own. */
  unit: string;
}

/** Shot rates keep two decimals while small so a +10% step never reads as no change. */
export const formatRate = (r: number): string =>
  r < 10 ? r.toFixed(2) : r < 100 ? r.toFixed(1) : formatNumber(r);

export const formatPct = (p: number): string => `${Math.round(p * 1000) / 10}%`;

/** The state with one more level of `nodeId` this run (other containers shared). */
export function withLevel(s: Readonly<GameState>, nodeId: string, level: number): GameState {
  return { ...s, run: { ...s.run, upgrades: { ...s.run.upgrades, [nodeId]: level } } };
}

function valueOf(node: UpgradeNodeDef, s: GameState, m: Mods): string {
  const fire = turretFire(s, m);
  switch (node.effect.kind) {
    case 'fireRate':
    case 'fireRateMult':
      return formatRate(fire.shotsPerS);
    case 'multiShot':
      return String(fire.boltsPerShot);
    case 'critChance':
    case 'critCap':
      return formatPct(fire.critChance);
    case 'critMult':
      return `x${formatNumber(fire.critMult)}`;
    case 'extraMine':
      return formatNumber(s.run.mines + m.extraMines);
    case 'tapSeconds':
      return `${formatNumber(Math.max(m.tapSeconds, m.minTapSeconds))} s`;
    case 'turretOutput':
      return `x${formatRate((1 + node.effect.perLevel) ** (s.run.upgrades[node.id] ?? 0))}`;
    case 'richVeins':
    case 'volleyDuration':
      return m.volley ? `x${formatNumber(m.volley.mult)} fire for ${m.volley.durationS} s` : 'Off';
    default:
      return '';
  }
}

const UNITS: Partial<Record<UpgradeNodeDef['effect']['kind'], string>> = {
  fireRate: 'shots/s',
  fireRateMult: 'shots/s',
  multiShot: 'bolts per shot',
  critChance: 'crit chance',
  critMult: 'crit Dust',
  extraMine: 'turrets',
  tapSeconds: 'of income per tap',
  richVeins: '',
  critCap: 'crit chance',
  volleyDuration: '',
  turretOutput: 'turret output',
};

/** Null for a node whose effect has no turret value (packs, workshop). */
export function nodeValues(
  node: UpgradeNodeDef,
  s: Readonly<GameState>,
  content: Content,
): NodeValues | null {
  const unit = UNITS[node.effect.kind];
  if (unit === undefined) return null;
  const level = s.run.upgrades[node.id] ?? 0;
  const now = valueOf(node, s, computeMods(s, content));
  if (level >= node.maxLevel) return { now, next: null, unit };
  const n = withLevel(s, node.id, level + 1);
  return { now, next: valueOf(node, n, computeMods(n, content)), unit };
}
