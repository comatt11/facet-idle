/**
 * Colossus (Phase 2, expansion plan feature 14). Owned by Y5.
 *
 * One huge gem that takes days. All Mine damage also lands on it, in parallel
 * with the current lode, and it survives Refine. Max HP is
 * COLOSSUS_TUNING.hpBestRunDustMult x records.bestRunDust (store.ts sets that
 * on Refine from colossus.runDustStart). The kill pays COLOSSUS_TUNING.reward
 * (granted with source 'colossus'); the next one arrives respawnMs later
 * (ctx.now), from a different family. It never expires.
 *
 * Contract (Y0): the view below is real so the UI can render fixtures. Y5
 * implements the tick / tap / offline damage (OfflineResult.colossusDamage),
 * arrival, cracks, the kill and colossus.* events.
 */
import type { Content } from '@facet/content';
import type { Mods } from '../economy';
import type { ColossusView, GameState } from '../types';
import type { EngineSystem } from './types';

/** 0..9: a crack at every 10% of HP lost. */
export const colossusCrackStage = (hp: number, maxHp: number): number =>
  maxHp > 0 ? Math.min(9, Math.floor((1 - Math.max(0, hp) / maxHp) * 10 + 1e-9)) : 0;

/** Derived.colossus. Y5 fills damagePerSecond. */
export function colossusView(s: Readonly<GameState>, _content: Content, _m: Mods): ColossusView {
  const c = s.colossus;
  const active = c.family !== null && c.maxHp > 0;
  return {
    active,
    family: c.family,
    number: c.count,
    hpFraction: active ? Math.min(1, Math.max(0, c.hp / c.maxHp)) : 0,
    crackStage: active ? colossusCrackStage(c.hp, c.maxHp) : 0,
    damagePerSecond: 0,
    nextAt: active ? null : c.nextAt,
  };
}

export const colossusSystem: EngineSystem = {
  id: 'colossus',
};
