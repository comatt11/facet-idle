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
 * T1 adds: the element effects in `mods` (tapMult, offlineMult,
 * traitWeightBonus.geode, critBonus, bossTimeS, volleyMult), socket unlocks
 * on depth record / Refine count (emit socket.open), setSocket with the
 * same-family rule, the first-socket Family-sealed pack per family
 * (sockets.rewarded), and the empty-socket Next-up goal in goals.ts.
 */
import type { Content, FocusSocketUnlock, GemDef, GemId } from '@facet/content';
import {
  FOCUS_RADIANT_MULT,
  FOCUS_RARITY_POINTS,
  FOCUS_STAR_BONUS,
  FOCUS_SOCKET_UNLOCKS,
} from '@facet/content';
import { NotImplementedError } from '../errors';
import type { CollectionEntry, GameState, SocketView } from '../types';
import type { EngineSystem, SystemContext } from './types';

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
        ? (content.focusElements.find((e) => e.family === family)?.name ?? null)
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

/** Socket a gem (or empty the socket with null). */
export function setSocket(
  _s: GameState,
  _slot: number,
  _gemId: GemId | null,
  _ctx: SystemContext,
): void {
  throw new NotImplementedError('setSocket', 'T1 Sockets engine');
}

export const socketsSystem: EngineSystem = {
  id: 'sockets',
};
