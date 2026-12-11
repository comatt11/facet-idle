/**
 * Glints and Frenzy (X6). A Glint spawns every 150 to 300 s of foreground time
 * (ticks only: offline time never spawns or misses one) and stays catchable for
 * 8 s. Its prize is rolled at spawn:
 *   Frenzy 45%  turret Dust x3 for 30 s (fire rate x3, so the turrets visibly speed up)
 *   Strike 35%  60 s of income at once
 *   Pack   20%  one pack one tier under the best unlocked Dust tier, 50% sealed
 * Each consecutive catch adds +10% to the prize (Frenzy duration, Strike Dust,
 * Pack seal chance), up to +50%. A miss resets only that bonus.
 */
import type { Content, Family, PackTier, SealId } from '@facet/content';
import { SURFACE_FAMILIES, PACK_TIERS, SEAL_TUNING } from '@facet/content';
import { ActionError } from '../errors';
import type { Rng } from '../rng';
import { queuedPack } from '../state';
import type { GameState, GlintPrize, QueuedPack } from '../types';
import { GLINT_PRIZES } from '../types';
import type { EngineSystem, SystemContext } from './types';

export const GLINT_TUNING = {
  minIntervalS: 150,
  maxIntervalS: 300,
  lifeS: 8,
  /** Prize weights in GLINT_PRIZES order: frenzy, strike, pack. */
  weights: { frenzy: 0.45, strike: 0.35, pack: 0.2 } as Record<GlintPrize, number>,
  frenzyMult: 3,
  frenzyS: 30,
  strikeS: 60,
  streakStep: 0.1,
  streakCap: 0.5,
};

/** Prize bonus for the next catch at a given streak (0, 0.1, ... 0.5). */
export const streakBonus = (streak: number): number =>
  Math.min(GLINT_TUNING.streakCap, Math.max(0, streak) * GLINT_TUNING.streakStep);

const rollInterval = (rng: Rng): number =>
  GLINT_TUNING.minIntervalS + rng.next() * (GLINT_TUNING.maxIntervalS - GLINT_TUNING.minIntervalS);

const rollPrize = (rng: Rng): GlintPrize =>
  GLINT_PRIZES[rng.weighted(GLINT_PRIZES.map((p) => GLINT_TUNING.weights[p]))]!;

/** Best unlocked Dust tier (the Relic tier is bought with Keys and never drops). */
function bestDustTier(s: GameState): PackTier {
  let best = 0;
  for (const t of s.run.unlockedTiers) {
    const i = PACK_TIERS.indexOf(t);
    if (t !== 'relic' && t !== 'elemental' && i > best) best = i;
  }
  return PACK_TIERS[best]!;
}

/** One tier under the best unlocked Dust tier, never below Rough. */
export function glintPackTier(s: GameState): PackTier {
  const i = PACK_TIERS.indexOf(bestDustTier(s));
  return PACK_TIERS[Math.max(0, i - 1)]!;
}

function rollSeal(content: Content, rng: Rng): { seal: SealId; family: Family | null } {
  const defs = content.seals;
  const seal = defs[rng.weighted(defs.map((d) => d.weight))]!.id;
  return {
    seal,
    family: seal === 'family' ? SURFACE_FAMILIES[rng.int(SURFACE_FAMILIES.length)]! : null,
  };
}

export const glintSystem: EngineSystem = {
  id: 'glint',

  mods(s, _content, m) {
    if (s.glint.frenzyLeftS > 0) m.fireRateMult *= GLINT_TUNING.frenzyMult;
  },

  tick(s, dtS, ctx) {
    const g = s.glint;
    if (g.frenzyLeftS > 0) {
      g.frenzyLeftS = Math.max(0, g.frenzyLeftS - dtS);
      if (g.frenzyLeftS === 0) ctx.events.emit('frenzy.end', {});
    }
    if (g.active) {
      const leftS = g.active.leftS - dtS;
      if (leftS > 0) {
        g.active = { ...g.active, leftS };
      } else {
        // Missed: the streak bonus resets, nothing else is lost.
        g.active = null;
        g.streak = 0;
      }
      return;
    }
    g.nextInS -= dtS;
    if (g.nextInS > 0) return;
    const { prize, next } = ctx.withRng(s, (rng) => ({
      prize: rollPrize(rng),
      next: rollInterval(rng),
    }));
    g.active = { leftS: GLINT_TUNING.lifeS, prize };
    g.nextInS = next;
    ctx.events.emit('glint.spawn', { prize, leftS: GLINT_TUNING.lifeS });
  },
};

/** Catch the Glint on screen and pay its prize. */
export function catchGlint(s: GameState, ctx: SystemContext): void {
  const g = s.glint;
  if (!g.active) throw new ActionError('not-available', 'No Glint to catch');
  const { prize } = g.active;
  const bonus = streakBonus(g.streak);
  g.active = null;
  g.streak += 1;
  s.stats.glintsCaught += 1;

  let dust = 0;
  let packs: QueuedPack[] = [];
  switch (prize) {
    case 'frenzy': {
      const durationS = GLINT_TUNING.frenzyS * (1 + bonus);
      // A second Frenzy extends the running one; the multiplier never stacks.
      g.frenzyLeftS += durationS;
      ctx.events.emit('frenzy.start', { durationS: g.frenzyLeftS, mult: GLINT_TUNING.frenzyMult });
      break;
    }
    case 'strike': {
      // Seconds of income without Frenzy, so a Strike is worth the same either way.
      const frenzyNow = g.frenzyLeftS > 0 ? GLINT_TUNING.frenzyMult : 1;
      dust = (ctx.income(s) / frenzyNow) * GLINT_TUNING.strikeS * (1 + bonus);
      ctx.addDust(s, dust);
      break;
    }
    case 'pack': {
      const chance = Math.min(1, SEAL_TUNING.dropChance.glint + bonus);
      const pack = ctx.withRng(s, (rng) => {
        const sealed = rng.next() < chance;
        return queuedPack(glintPackTier(s), {
          source: 'glint',
          ...(sealed ? rollSeal(ctx.content, rng) : {}),
        });
      });
      packs = [pack];
      ctx.grantPacks(s, packs);
      break;
    }
  }
  ctx.events.emit('glint.catch', { prize, streak: g.streak, dust, packs });
}
