/**
 * Gem Sockets (turret expansion). Owned by T1.
 *
 * Up to FOCUS_SOCKET_COUNT owned family gems socketed into the basic battery.
 * A gem's family sets an element (Content.focusElements); its rarity, stars
 * and Radiant set the points; points x the element's perPoint fill a
 * Mods.damage field. Socketing consumes nothing; no two sockets share a family;
 * relics cannot be socketed. Sockets, their gems and rewards survive Refine.
 *
 * Contract (T0): state (GameState.sockets), socketPoints and socketView are
 * real, so the UI renders fixtures now. Migration 3 to 4 opens sockets whose
 * unlock a save already meets.
 *
 * T1: the element effects in `mods` (tapMult, offlineMult,
 * traitWeightBonus.geode, critBonus, bossTimeS, volleyMult), socket unlocks
 * on depth record / Refine count (socket.open), setSocket with the
 * same-family rule, the first-socket Family-sealed pack per family
 * (sockets.rewarded), and the empty-socket Next-up goal (emptySocketGoal).
 */
import type {
  Content,
  Family,
  FocusElementDef,
  FocusSocketUnlock,
  GemDef,
  GemId,
} from '@facet/content';
import {
  FOCUS_RADIANT_MULT,
  FOCUS_RARITY_POINTS,
  FOCUS_SOCKET_COUNT,
  FOCUS_STAR_BONUS,
  FOCUS_SOCKET_UNLOCKS,
  focusElementFor,
} from '@facet/content';
import type { Mods } from '../economy';
import { gemById } from '../economy';
import { ActionError } from '../errors';
import type { CollectionEntry, GameState, Goal, QueuedPack, SocketView } from '../types';
import { geodeTier, lodeFamily } from './lode';
import type { EngineSystem, SystemContext } from './types';

/** Points multiplier for a socketed gem whose family matches the current lode layer. */
export const LAYER_MATCH_MULT = 1.5;

/**
 * Socket points of a gem: rarity points x (1 + FOCUS_STAR_BONUS per star). A
 * Radiant gem counts double instead (x FOCUS_RADIANT_MULT), so a Radiant
 * Mythic is the maximum, 24. A Rare with 2 stars is 3.6.
 */
export function socketPoints(gem: GemDef, entry: Readonly<CollectionEntry> | undefined): number {
  if (!entry || gem.family === null) return 0;
  const base = FOCUS_RARITY_POINTS[gem.rarity];
  return base * (entry.radiant ? FOCUS_RADIANT_MULT : 1 + FOCUS_STAR_BONUS * entry.stars);
}

/** Whether a socket's unlock is met by the save's records. */
export function socketUnlockMet(s: Readonly<GameState>, unlock: FocusSocketUnlock): boolean {
  return unlock.kind === 'depthRecord'
    ? s.records.bestDepth >= unlock.depth
    : s.refines >= unlock.count;
}

/** 0..1 toward a socket's unlock. */
export function socketUnlockProgress(s: Readonly<GameState>, unlock: FocusSocketUnlock): number {
  const f =
    unlock.kind === 'depthRecord' ? s.records.bestDepth / unlock.depth : s.refines / unlock.count;
  return Math.min(1, Math.max(0, f));
}

/** Derived.battery.sockets: one view per socket. */
export function socketView(s: Readonly<GameState>, content: Content): SocketView[] {
  const gems = new Map<GemId, GemDef>(content.gems.map((g) => [g.id, g]));
  return FOCUS_SOCKET_UNLOCKS.map((unlock, slot) => {
    const open = s.sockets.open[slot] === true;
    const id = s.sockets.gems[slot] ?? null;
    const gem = id !== null ? gems.get(id) : undefined;
    const family = gem?.family ?? null;
    const element =
      family !== null
        ? (focusElementFor(content, family)?.name ?? null)
        : null;
    return {
      slot,
      open,
      unlock,
      progress: open ? 1 : socketUnlockProgress(s, unlock),
      gemId: gem ? gem.id : null,
      family,
      element,
      points: gem ? socketPoints(gem, s.collection[gem.id]) : 0,
      colors: gem ? gem.colors : null,
    };
  });
}

/**
 * Family of the current lode's layer (coherence family layers). A socketed gem
 * of this family counts LAYER_MATCH_MULT x its points.
 */
export function currentLayerFamily(s: Readonly<GameState>): Family | null {
  return lodeFamily(s.run.lode, s.realm.current);
}

/**
 * Effective points per family over the open, filled sockets: socketPoints, x
 * LAYER_MATCH_MULT when the family matches `layer`. A gem the save no longer
 * owns, a relic, or a closed socket counts 0.
 */
export function socketFamilyPoints(
  s: Readonly<GameState>,
  content: Content,
  layer: Family | null = currentLayerFamily(s),
): Partial<Record<Family, number>> {
  const gems = gemById(content);
  const out: Partial<Record<Family, number>> = {};
  for (let slot = 0; slot < FOCUS_SOCKET_COUNT; slot++) {
    if (s.sockets.open[slot] !== true) continue;
    const id = s.sockets.gems[slot] ?? null;
    const gem = id !== null ? gems.get(id) : undefined;
    if (!gem || gem.family === null) continue;
    const p = socketPoints(gem, s.collection[gem.id]);
    if (!(p > 0)) continue;
    out[gem.family] = (out[gem.family] ?? 0) + p * (gem.family === layer ? LAYER_MATCH_MULT : 1);
  }
  return out;
}

/**
 * Effective points per element (schema 8: the six families of a realm share its
 * element, focusElementFor), in content.focusElements order.
 */
export function socketElementPoints(
  s: Readonly<GameState>,
  content: Content,
  layer: Family | null = currentLayerFamily(s),
): Map<FocusElementDef, number> {
  const pts = socketFamilyPoints(s, content, layer);
  const by = new Map<FocusElementDef, number>();
  for (const f in pts) {
    const el = focusElementFor(content, f as Family);
    if (el) by.set(el, (by.get(el) ?? 0) + pts[f as Family]!);
  }
  const out = new Map<FocusElementDef, number>();
  for (const el of content.focusElements) {
    const p = by.get(el);
    if (p) out.set(el, p);
  }
  return out;
}

/**
 * Mods hook: each family's element at points x perPoint. Damage only.
 * Ember tapMult, Tide offlineMult, Verdant Geode trait weight, Storm critBonus,
 * Umbra bossTimeS, Lumen volleyMult. Empty sockets change nothing.
 */
export function applySocketMods(
  s: Readonly<GameState>,
  content: Content,
  m: Mods,
  layer: Family | null = currentLayerFamily(s),
): void {
  const d = m.damage;
  for (const [el, p] of socketElementPoints(s, content, layer)) {
    const v = p * el.effect.perPoint;
    switch (el.effect.kind) {
      case 'tapDamage':
        d.tapMult *= 1 + v;
        break;
      case 'offlineDamage':
        d.offlineMult *= 1 + v;
        break;
      case 'geodeWeight':
        d.traitWeightBonus = { ...d.traitWeightBonus, geode: (d.traitWeightBonus.geode ?? 0) + v };
        break;
      case 'critDamage':
        d.critBonus += v;
        break;
      case 'bossTime':
        d.bossTimeS += v;
        break;
      case 'volleyDamage':
        d.volleyMult *= 1 + v;
        break;
    }
  }
}

/** Open every socket whose unlock is met; emit socket.open once each. */
export function settleSockets(s: GameState, ctx: SystemContext): void {
  let open: boolean[] | null = null;
  FOCUS_SOCKET_UNLOCKS.forEach((unlock, slot) => {
    if (s.sockets.open[slot] === true || !socketUnlockMet(s, unlock)) return;
    open ??= [...s.sockets.open];
    while (open.length < FOCUS_SOCKET_COUNT) open.push(false);
    open[slot] = true;
    ctx.events.emit('socket.open', { slot });
  });
  if (open) s.sockets = { ...s.sockets, open };
}

/**
 * The first-socket reward of a family: one Family-sealed pack one tier under
 * the best unlocked Dust tier (the Geode rule). T10: at the best tier, the six
 * packs pulled Refines 2 and 3 forward by ~8%.
 */
export function socketRewardPack(
  s: Readonly<GameState>,
  content: Content,
  family: Family,
): QueuedPack {
  return { tier: geodeTier(s, content), seal: 'family', family, source: 'socket' };
}

/**
 * Socket a gem (or empty the socket with null). The gem must be an owned family
 * gem whose family no other socket holds; moving a gem between sockets is two
 * calls (empty, then set). The first time a family is socketed it pays one
 * Family-sealed pack (sockets.rewarded); emptying never takes it back.
 */
export function setSocket(
  s: GameState,
  slot: number,
  gemId: GemId | null,
  ctx: SystemContext,
): void {
  if (!Number.isInteger(slot) || slot < 0 || slot >= FOCUS_SOCKET_COUNT)
    throw new ActionError('invalid', `no socket ${slot}`);
  if (s.sockets.open[slot] !== true)
    throw new ActionError('locked', `socket ${slot + 1} is closed`);
  const gems = [...s.sockets.gems];
  while (gems.length < FOCUS_SOCKET_COUNT) gems.push(null);
  let family: Family | null = null;
  if (gemId !== null) {
    const gem = gemById(ctx.content).get(gemId);
    if (!gem) throw new ActionError('invalid', `unknown gem ${gemId}`);
    if (gem.family === null) throw new ActionError('invalid', 'relics cannot be socketed');
    if (!s.collection[gemId]) throw new ActionError('locked', `${gem.name} is not owned`);
    family = gem.family;
    const lookup = gemById(ctx.content);
    const clash = gems.findIndex(
      (id, i) => i !== slot && id !== null && lookup.get(id)?.family === family,
    );
    if (clash >= 0)
      throw new ActionError('not-available', `socket ${clash + 1} already holds a ${family} gem`);
  }
  if (gems[slot] === gemId) return;
  gems[slot] = gemId;
  const reward: QueuedPack[] = [];
  let rewarded = s.sockets.rewarded;
  if (family !== null && !rewarded.includes(family)) {
    rewarded = [...rewarded, family];
    reward.push(socketRewardPack(s, ctx.content, family));
  }
  s.sockets = { ...s.sockets, gems, rewarded };
  if (reward.length > 0) ctx.grantPacks(s, reward);
  ctx.events.emit('socket.set', { slot, gemId, family, reward });
}

/**
 * Next-up goal (kind socket): the first open, empty socket while the player
 * owns a family gem whose family no socket holds. Otherwise none.
 */
export function emptySocketGoal(s: Readonly<GameState>, content: Content): Goal[] {
  const gems = gemById(content);
  const held = new Set<Family>();
  for (const id of s.sockets.gems) {
    const f = id !== null ? gems.get(id)?.family : null;
    if (f) held.add(f);
  }
  for (let slot = 0; slot < FOCUS_SOCKET_COUNT; slot++) {
    if (s.sockets.open[slot] !== true || (s.sockets.gems[slot] ?? null) !== null) continue;
    const fits = Object.keys(s.collection).some((id) => {
      const f = gems.get(id)?.family;
      return f != null && !held.has(f);
    });
    if (!fits) return [];
    return [
      {
        kind: 'socket',
        label: `Socket ${slot + 1} open: socket a gem`,
        progress: 1,
        reachable: true,
        screen: 'mine',
      },
    ];
  }
  return [];
}

export const socketsSystem: EngineSystem = {
  id: 'sockets',
  mods: (s, content, m) => applySocketMods(s, content, m),
  tick(s, _dtS, ctx) {
    settleSockets(s, ctx);
  },
  refine(s, ctx) {
    settleSockets(s, ctx);
  },
  action(s, _a, ctx) {
    settleSockets(s, ctx);
  },
};
