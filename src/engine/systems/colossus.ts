/**
 * Colossus (Phase 2, expansion plan feature 14). Owned by Y5.
 *
 * One huge gem that takes days. All Mine damage also lands on it, in parallel
 * with the current lode, and it survives Refine. Max HP is
 * COLOSSUS_TUNING.hpBestRunDustMult x records.bestRunDust, the Dust of the last
 * finished run (store.ts calls colossusRunEnd on Refine and Attune). A Colossus
 * already up is shrunk (same share of HP left) when the last run says it is too
 * big, so realm runs that earn far less than an old peak can still finish it. The first one arrives once
 * s.refines reaches COLOSSUS_TUNING.firstAtRefine (Y7). The kill pays COLOSSUS_TUNING.reward
 * (granted with source 'colossus'); the next one arrives respawnMs later
 * (ctx.now), from a different family. It never expires.
 *
 * Damage: turret damage is Dust income x Mods.damage.mult (lode traits, boss
 * and low-HP bonuses do not apply), a tap deals what it deals a lode (the larger
 * of its Dust and LODE_TUNING.tapDamageS of turret damage), and offline Dust
 * lands as one lump (OfflineResult.colossusDamage). Damage past 0 HP is lost.
 *
 * Turret expansion (T0): colossusDamageMult adds the crit bonus, volleyMult
 * while a Volley fires and bossMult with colossusBossMult (Lancer Mark V);
 * taps take tapMult and the offline lump offlineMult.
 */
import type { Content, Family } from '@facet/content';
import { COLOSSUS_TUNING, LODE_TUNING } from '@facet/content';
import type { Mods } from '../economy';
import { incomePerSecond, volleyActive } from '../economy';
import type { ColossusView, GameState, QueuedPack } from '../types';
import { critBonusFactor, masteryMult } from './lode';
import type { EngineSystem, SystemContext } from './types';

/** 0..9: a crack at every 10% of HP lost. */
export const colossusCrackStage = (hp: number, maxHp: number): number =>
  maxHp > 0 ? Math.min(9, Math.floor((1 - Math.max(0, hp) / maxHp) * 10 + 1e-9)) : 0;

/** Family of Colossus number `n` (1-based): the families in order, so never the last one's. */
export const colossusFamily = (n: number): Family => {
  const f = COLOSSUS_TUNING.families;
  return f[(((n - 1) % f.length) + f.length) % f.length]!;
};

/** Max HP of a Colossus arriving now. */
export const colossusMaxHp = (bestRunDust: number): number =>
  COLOSSUS_TUNING.hpBestRunDustMult * Math.max(0, bestRunDust);

/**
 * A run ended (Refine or Attune): it sizes the next Colossus. A run that earned
 * nothing keeps the old size. An up Colossus bigger than the new size shrinks
 * to it, keeping its share of HP left (cracks stay); a smaller one is left alone.
 */
export function colossusRunEnd(s: GameState): void {
  const runDust = s.stats.totalDustEarned - s.colossus.runDustStart;
  s.colossus.runDustStart = s.stats.totalDustEarned;
  if (!(runDust > 0)) return;
  s.records.bestRunDust = runDust;
  const c = s.colossus;
  const cap = colossusMaxHp(runDust);
  if (isUp(s) && c.maxHp > cap) {
    s.colossus = { ...c, hp: (c.hp / c.maxHp) * cap, maxHp: cap };
  }
}

const isUp = (s: Readonly<GameState>): boolean =>
  s.colossus.family !== null && s.colossus.maxHp > 0;

/** Damage per second landing on the Colossus (0 when none is up). */
export function colossusDps(s: Readonly<GameState>, content: Content, m: Mods): number {
  return isUp(s) ? incomePerSecond(s, content, m) * colossusDamageMult(s, m) : 0;
}

/**
 * Mods.damage multiplier on turret damage against the Colossus (no volley
 * outside a Volley), times the mastery of the Colossus's family.
 */
export function colossusDamageMult(s: Readonly<GameState>, m: Mods): number {
  const d = m.damage;
  let f = d.mult * d.colossusMult * critBonusFactor(m);
  if (s.colossus.family) f *= masteryMult(m, s.colossus.family);
  if (d.colossusBossMult) f *= d.bossMult;
  if (volleyActive(s, m)) f *= d.volleyMult;
  return f;
}

/** True when a Colossus should arrive at `now`. */
export function colossusDue(s: Readonly<GameState>, now: number): boolean {
  const c = s.colossus;
  if (isUp(s) || !(s.records.bestRunDust > 0)) return false;
  if (c.count === 0) return s.refines >= COLOSSUS_TUNING.firstAtRefine;
  return c.nextAt !== null && now >= c.nextAt;
}

/** Bring in the next Colossus if one is due. Returns true when it arrived. */
export function colossusArrive(s: GameState, ctx: SystemContext): boolean {
  if (!colossusDue(s, ctx.now())) return false;
  const c = s.colossus;
  const number = c.count + 1;
  const family = colossusFamily(number);
  const maxHp = colossusMaxHp(s.records.bestRunDust);
  s.colossus = { ...c, count: number, family, hp: maxHp, maxHp, nextAt: null };
  ctx.events.emit('colossus.arrive', { family, maxHp, number });
  return true;
}

/**
 * The packs a kill pays, sealed to the Colossus's family (its gem slots come
 * from that family; the relic slot is unaffected). Unsealed when content has no
 * Family seal or no family is given.
 */
export const colossusReward = (content?: Content, family: Family | null = null): QueuedPack[] => {
  const sealed = family !== null && (content?.seals.some((x) => x.id === 'family') ?? false);
  return Array.from({ length: COLOSSUS_TUNING.reward.count }, () => ({
    tier: COLOSSUS_TUNING.reward.tier,
    seal: sealed ? ('family' as const) : null,
    family: sealed ? family : null,
    source: 'colossus' as const,
  }));
};

/**
 * Deal damage to the Colossus: crack events at each 10% crossed, the kill on
 * 0 HP. Returns the damage that landed (capped at the HP left).
 */
export function colossusDamage(s: GameState, amount: number, ctx: SystemContext): number {
  if (!(amount > 0) || !isUp(s)) return 0;
  const c = s.colossus;
  const before = colossusCrackStage(c.hp, c.maxHp);
  const dealt = Math.min(c.hp, amount);
  const hp = Math.max(0, c.hp - amount);
  if (hp > 0) {
    s.colossus = { ...c, hp };
    const after = colossusCrackStage(hp, c.maxHp);
    for (let stage = before + 1; stage <= after; stage++)
      ctx.events.emit('colossus.crack', { stage });
    return dealt;
  }
  const family = c.family!;
  const packs = colossusReward(ctx.content, family);
  s.colossus = {
    ...c,
    family: null,
    hp: 0,
    maxHp: 0,
    nextAt: ctx.now() + COLOSSUS_TUNING.respawnMs,
  };
  s.stats.colossiDefeated += 1;
  ctx.grantPacks(
    s,
    packs.map((p) => ({ ...p })),
  );
  ctx.events.emit('colossus.defeat', { family, number: c.count, packs });
  return dealt;
}

/** Derived.colossus. */
export function colossusView(s: Readonly<GameState>, content: Content, m: Mods): ColossusView {
  const c = s.colossus;
  const active = isUp(s);
  return {
    active,
    family: c.family,
    number: c.count,
    hpFraction: active ? Math.min(1, Math.max(0, c.hp / c.maxHp)) : 0,
    crackStage: active ? colossusCrackStage(c.hp, c.maxHp) : 0,
    damagePerSecond: active ? colossusDps(s, content, m) : 0,
    nextAt: active ? null : c.nextAt,
  };
}

export const colossusSystem: EngineSystem = {
  id: 'colossus',

  tick(s, dtS, ctx) {
    colossusArrive(s, ctx);
    colossusDamage(s, colossusDps(s, ctx.content, ctx.mods) * dtS, ctx);
  },

  refine(s, ctx) {
    // The first Colossus arrives with Refine COLOSSUS_TUNING.firstAtRefine.
    colossusArrive(s, ctx);
  },

  action(s, a, ctx) {
    if (a.type === 'tap') {
      if (!isUp(s)) return;
      const dps = colossusDps(s, ctx.content, ctx.mods);
      colossusDamage(
        s,
        Math.max(a.dust, dps * LODE_TUNING.tapDamageS) * ctx.mods.damage.tapMult,
        ctx,
      );
    } else if (a.type === 'collectOffline') {
      const { result } = a;
      // A Colossus that came due while away only takes the damage after it arrived.
      const dueAt = s.colossus.count === 0 ? null : s.colossus.nextAt;
      const arrived = colossusArrive(s, ctx);
      if (!isUp(s) || !(result.dust > 0)) return;
      let share = 1;
      if (arrived && dueAt !== null && result.elapsedS > 0) {
        const sinceS = Math.max(0, (s.lastSeen - dueAt) / 1000);
        share = Math.min(1, sinceS / result.elapsedS);
      }
      const d = ctx.mods.damage;
      const mult =
        d.mult *
        d.colossusMult *
        critBonusFactor(ctx.mods) *
        (d.colossusBossMult ? d.bossMult : 1) *
        d.offlineMult *
        (s.colossus.family ? masteryMult(ctx.mods, s.colossus.family) : 1);
      result.colossusDamage += colossusDamage(s, result.dust * share * mult, ctx);
    }
  },
};
