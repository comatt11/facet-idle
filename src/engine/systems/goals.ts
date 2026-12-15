/**
 * Next-up goal ranking (X6). Reads state only and names what to do next:
 * turrets to the next Seam, packs to the next tier, boss ready, a set one gem
 * short, a wishlist craft, a trophy or commission to claim, a pending Jeweler's
 * Choice, a Refine worth 2+ Prisms. Never lists a goal the player cannot act
 * toward right now (a locked prerequisite tier, crafting without the bench).
 *
 * Ranking: reachable goals first, then by GOAL_PRIORITY, then by progress.
 */
import type { Content, GemDef, SetBonusDef } from '@facet/content';
import type { Mods } from '../economy';
import {
  collectionScore,
  craftCost,
  gemById,
  mineCostFor,
  nextSeamAt,
  refinePrisms,
  canRefine,
} from '../economy';
import { ECONOMY } from '../tuning';
import type { GameState, Goal, GoalKind, LodeView } from '../types';
import { openHardpoints, unlockBuyable } from './emplacements';
import { emptySocketGoal } from './sockets';

/** Lower = shown first among goals with the same reachability. */
export const GOAL_PRIORITY: Readonly<Record<GoalKind, number>> = {
  trophyClaim: 0,
  choicePending: 1,
  commission: 2,
  bossReady: 3,
  wishlistCraft: 4,
  refine: 5,
  tierUnlock: 6,
  setNearlyDone: 7,
  seam: 8,
  // Phase 2 kinds. Colossus: no goal until Y5 adds one.
  hardpoint: 9,
  colossus: 10,
  // Turret expansion kinds: socket (T1, an empty open socket), mark (T2 or T10).
  socket: 11,
  mark: 12,
  // Elemental Realms kinds (E2 attune ready, E3 ripe Seeds); no goal until they add one.
  attune: 2,
  seed: 3,
};

/** Refine is suggested once it pays at least this many Prisms. */
export const REFINE_GOAL_PRISMS = 2;

const clamp01 = (x: number): number => (x > 0 ? (x < 1 ? x : 1) : 0);
const plural = (n: number, one: string, many = `${one}s`): string => `${n} ${n === 1 ? one : many}`;

/** Gems of a family set still missing, or null for sets the strip does not track. */
const familySetMembers = new WeakMap<Content, WeakMap<SetBonusDef, readonly GemDef[]>>();

/** Members of a family set (cached per content: 142 sets x 853 gems per goals pass otherwise). */
function familySetGems(set: SetBonusDef, content: Content): readonly GemDef[] {
  let bySet = familySetMembers.get(content);
  if (!bySet) familySetMembers.set(content, (bySet = new WeakMap()));
  let members = bySet.get(set);
  if (!members) {
    const c = set.condition;
    members =
      c.kind === 'familyRarity' || c.kind === 'family'
        ? content.gems.filter(
            (g) => g.family === c.family && (c.kind === 'family' || g.rarity === c.rarity),
          )
        : [];
    bySet.set(set, members);
  }
  return members;
}

function missingFromSet(s: GameState, set: SetBonusDef, content: Content): GemDef[] | null {
  const members = familySetGems(set, content);
  if (members.length === 0) return null;
  return members.filter((g) => !(g.id in s.collection));
}

function seamGoal(s: GameState): Goal {
  const mines = s.run.mines;
  const target = nextSeamAt(mines);
  const need = target - mines;
  const cost = mineCostFor(mines, need);
  const step = ECONOMY.seamStep;
  return {
    kind: 'seam',
    label: `${plural(need, 'turret')} to next Seam (x${ECONOMY.seamMult})`,
    progress: clamp01((step - need) / step),
    reachable: s.currencies.dust >= cost,
    screen: 'mine',
  };
}

/** "Rough Pack" -> "Rough". */
const shortName = (name: string): string => name.replace(/ Pack$/, '');

function tierGoals(s: GameState, content: Content): Goal[] {
  const out: Goal[] = [];
  for (const p of content.packs) {
    if (s.run.unlockedTiers.includes(p.id)) continue;
    const u = p.unlock;
    if (u.kind !== 'opened' || !s.run.unlockedTiers.includes(u.tier)) continue;
    const opened = s.run.packsOpened[u.tier] ?? 0;
    const need = Math.max(0, u.count - opened);
    if (need === 0) continue;
    const from = shortName(content.packs.find((x) => x.id === u.tier)?.name ?? u.tier);
    const queued = s.packQueue.filter((q) => q.tier === u.tier).length;
    out.push({
      kind: 'tierUnlock',
      label: `${need} more ${from} ${need === 1 ? 'pack unlocks' : 'packs unlock'} ${shortName(p.name)}`,
      progress: clamp01(opened / u.count),
      reachable: queued >= need,
      screen: 'packs',
    });
    break; // the nearest locked tier only
  }
  return out;
}

function bossGoal(lode: LodeView): Goal[] {
  const b = lode.boss;
  if (!b || b.fighting || !b.projectedWin) return [];
  return [
    {
      kind: 'bossReady',
      label: `Boss at depth ${lode.depth} is ready: challenge it`,
      progress: 1,
      reachable: true,
      screen: 'mine',
    },
  ];
}

function setGoals(s: GameState, content: Content, m: Mods): Goal[] {
  let best: Goal | null = null;
  for (const set of content.sets) {
    if (m.sets.has(set.id)) continue;
    const missing = missingFromSet(s, set, content);
    if (!missing || missing.length !== 1) continue;
    const gem = missing[0]!;
    const canCraft = m.craftingUnlocked && s.currencies.shards >= craftCost(gem, m);
    const g: Goal = {
      kind: 'setNearlyDone',
      label: canCraft
        ? `Craft ${gem.name} to complete ${set.name}`
        : `${set.name}: 1 gem short (${gem.name})`,
      progress: 1 - 1 / Math.max(2, setSize(set, content)),
      reachable: canCraft,
      screen: canCraft ? 'workshop' : 'sets',
    };
    if (!best || (g.reachable && !best.reachable)) best = g;
  }
  return best ? [best] : [];
}

function setSize(set: SetBonusDef, content: Content): number {
  return familySetGems(set, content).length;
}

function wishlistGoal(s: GameState, content: Content, m: Mods): Goal[] {
  if (!s.wishlist || !m.craftingUnlocked) return [];
  const gem = gemById(content).get(s.wishlist);
  if (!gem || gem.family === null) return [];
  const cost = craftCost(gem, m);
  const have = s.currencies.shards;
  return [
    {
      kind: 'wishlistCraft',
      label: have >= cost ? `Craft ${gem.name} now` : `Craft ${gem.name}`,
      progress: clamp01(have / cost),
      reachable: have >= cost,
      screen: 'workshop',
    },
  ];
}

function trophyGoal(s: GameState, content: Content): Goal[] {
  const claimed = new Set(s.trophiesClaimed);
  const open = s.achievements.filter((id) => !claimed.has(id));
  if (open.length === 0) return [];
  const name = content.achievements.find((a) => a.id === open[0])?.name ?? 'Trophy';
  return [
    {
      kind: 'trophyClaim',
      label: open.length === 1 ? `Claim trophy: ${name}` : `Claim ${open.length} trophies`,
      progress: 1,
      reachable: true,
      screen: 'goals',
    },
  ];
}

function choiceGoal(s: GameState): Goal[] {
  if (s.choices.length === 0) return [];
  return [
    {
      kind: 'choicePending',
      label:
        s.choices.length === 1
          ? "Jeweler's Choice: keep 1 of 3 gems"
          : `${s.choices.length} Jeweler's Choices waiting`,
      progress: 1,
      reachable: true,
      screen: 'packs',
    },
  ];
}

function commissionGoal(s: GameState, content: Content): Goal[] {
  const defs = new Map((content.commissions ?? []).map((d) => [d.id, d]));
  let best: Goal | null = null;
  for (const slot of s.commissions.slots) {
    if (slot.claimed) continue;
    const def = defs.get(slot.id);
    if (!def || def.goal <= 0) continue;
    const progress = clamp01(slot.progress / def.goal);
    const done = slot.progress >= def.goal;
    const g: Goal = {
      kind: 'commission',
      label: done
        ? `Commission done: ${def.name}`
        : `${def.name} (${Math.min(slot.progress, def.goal)}/${def.goal})`,
      progress,
      reachable: done,
      screen: 'goals',
    };
    if (
      !best ||
      (g.reachable && !best.reachable) ||
      (g.reachable === best.reachable && g.progress > best.progress)
    )
      best = g;
  }
  return best ? [best] : [];
}

function refineGoal(s: GameState, content: Content, m: Mods): Goal[] {
  const score = collectionScore(s, content);
  if (!canRefine(score)) return [];
  const prisms = refinePrisms(s, score, m, content);
  if (prisms < REFINE_GOAL_PRISMS) return [];
  return [
    {
      kind: 'refine',
      label: `Refine for ${prisms} ${prisms === 1 ? 'Prism' : 'Prisms'}`,
      progress: 1,
      reachable: true,
      screen: 'prisms',
    },
  ];
}

/**
 * Hardpoint (Y1): an open hardpoint left empty while a type can go in it, else
 * a Prism unlock that can be bought now.
 */
function hardpointGoal(s: GameState, content: Content): Goal[] {
  const open = openHardpoints(s);
  if (s.emplacements.unlocked.length > 0) {
    for (let slot = 0; slot < open; slot++) {
      if ((s.emplacements.loadout[slot] ?? null) !== null) continue;
      return [
        {
          kind: 'hardpoint',
          label: `Hardpoint ${slot + 1} open: place an emplacement`,
          progress: 1,
          reachable: true,
          screen: 'mine',
        },
      ];
    }
  }
  for (const def of content.emplacements) {
    if (def.unlock.kind !== 'depthAndPrisms' || !unlockBuyable(s, def)) continue;
    return [
      {
        kind: 'hardpoint',
        label: `Unlock ${def.name} for ${plural(def.unlock.prisms, 'Prism')}`,
        progress: 1,
        reachable: true,
        screen: 'mine',
      },
    ];
  }
  return [];
}

export function compareGoals(a: Goal, b: Goal): number {
  if (a.reachable !== b.reachable) return a.reachable ? -1 : 1;
  const p = GOAL_PRIORITY[a.kind] - GOAL_PRIORITY[b.kind];
  if (p !== 0) return p;
  return b.progress - a.progress;
}

/** Goals sorted best first. Never include a goal the player cannot reach. */
export function nextGoals(s: GameState, content: Content, m: Mods, lode: LodeView): Goal[] {
  return [
    ...trophyGoal(s, content),
    ...choiceGoal(s),
    ...commissionGoal(s, content),
    ...bossGoal(lode),
    ...wishlistGoal(s, content, m),
    ...refineGoal(s, content, m),
    ...tierGoals(s, content),
    ...setGoals(s, content, m),
    ...hardpointGoal(s, content),
    ...emptySocketGoal(s, content),
    seamGoal(s),
  ].sort(compareGoals);
}
