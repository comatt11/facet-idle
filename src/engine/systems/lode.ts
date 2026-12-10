/**
 * Lodes, depth and bosses (X1 owns this file). X0 stub: the lode never takes
 * damage, so the game plays exactly as schema 1. lodeView is real so the Mine
 * screen (X2) can draw fixture state.
 */
import type { Content } from '@facet/content';
import { LODE_TUNING } from '@facet/content';
import type { Mods } from '../economy';
import { incomePerSecond } from '../economy';
import { NotImplementedError } from '../errors';
import type { GameState, LodeView } from '../types';
import type { EngineSystem, SystemContext } from './types';

const OWNER = 'X1 lodes engine';

export const lodeSystem: EngineSystem = {
  id: 'lode',
};

export const isBossDepth = (depth: number): boolean =>
  depth > 0 && depth % LODE_TUNING.bossEvery === 0;

/** HP of a normal lode at a depth, before trait multipliers. */
export const lodeBaseHp = (depth: number): number =>
  LODE_TUNING.baseHp * LODE_TUNING.hpGrowth ** (depth - 1);

export function lodeView(s: GameState, content: Content, m: Mods): LodeView {
  const lode = s.run.lode;
  const dps = incomePerSecond(s, content, m);
  const hpFraction = lode.maxHp > 0 ? Math.min(1, Math.max(0, lode.hp / lode.maxHp)) : 0;
  const crackStage = hpFraction <= 0.25 ? 3 : hpFraction <= 0.5 ? 2 : hpFraction <= 0.75 ? 1 : 0;
  const boss = isBossDepth(lode.depth);
  const fightHp = lodeBaseHp(lode.depth) * LODE_TUNING.bossHpMult;
  return {
    depth: lode.depth,
    hpFraction,
    crackStage,
    damagePerSecond: dps,
    secondsToBreak: dps > 0 ? lode.hp / dps : Infinity,
    isBossDepth: boss,
    boss: boss
      ? {
          fighting: lode.boss !== null,
          timeLeftS: lode.boss?.timeLeftS ?? 0,
          projectedWin: dps * LODE_TUNING.bossDurationS >= fightHp,
          readyInS: 0,
        }
      : null,
  };
}

export function challengeBoss(_s: GameState, _ctx: SystemContext): void {
  throw new NotImplementedError('challengeBoss', OWNER);
}
