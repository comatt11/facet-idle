/**
 * Lab stand-in for the lodes engine (X1): a local lode that takes damage,
 * cracks, breaks, advances depth and runs boss fights, emitting the contract's
 * events. Used by ?debug&lab=mine only; it never touches the save. The pacing
 * is set so a normal lode breaks every `breakS` seconds whatever the depth.
 */
import { signal, computed } from '@preact/signals';
import type { Family, LodeTraitDef, LodeTraitId } from '@facet/content';
import { isElementalFamily, LODE_TUNING } from '@facet/content';
import type { LodeState, LodeView, QueuedPack } from '@facet/engine';
import {
  createEmitter,
  fixtureLode,
  isBossDepth,
  lodeBaseHp,
  lodeFamily,
  queuedPack,
} from '@facet/engine';
import type { LodeSource } from './lode-source';
import { prng } from './lode-look';

export interface MockLodeOptions {
  depth?: number;
  boss?: 'fighting' | 'waiting' | 'farming';
  trait?: LodeTraitId;
  /** Seconds to break a normal lode on idle damage. */
  breakS?: number;
  /** Boss fights lose on idle damage (to see the fail path). */
  bossFails?: boolean;
  /** Draw every lode in this family's layer (the realm lab: an elemental family). */
  family?: Family;
  /** Mastery of every family, 0..1, for the layer chip. Default 0. */
  mastery?: number;
  traits: readonly LodeTraitDef[];
  seed?: number;
}

const WEAK_POINT_S = 1.6;
export const crackStageOf = (f: number): number =>
  f <= 0.25 ? 3 : f <= 0.5 ? 2 : f <= 0.75 ? 1 : 0;

export interface MockLode extends LodeSource {
  /** Advance the mock by dtS (the lab calls this on a timer; tests call it directly). */
  step(dtS: number): void;
}

export function createMockLode(o: MockLodeOptions): MockLode {
  const rnd = prng(o.seed ?? 1);
  const breakS = o.breakS ?? 5;
  const events = createEmitter();
  const traitDef = (id: LodeTraitId) => o.traits.find((t) => t.id === id);
  const rollTrait = (depth: number): LodeTraitId => {
    const pool = o.traits.filter((t) => t.minDepth <= depth);
    const total = pool.reduce((a, t) => a + t.weight, 0);
    let r = rnd() * total;
    for (const t of pool) {
      r -= t.weight;
      if (r <= 0) return t.id;
    }
    return 'plain';
  };
  const start = fixtureLode({
    depth: o.depth ?? 1,
    ...(o.boss ? { boss: o.boss, bossTimeLeftS: LODE_TUNING.bossDurationS } : {}),
    hpFraction: 1,
    ...(o.trait ? { trait: o.trait } : {}),
  });
  if (start.boss) start.boss.weakPointInS = 1;
  const lode = signal<LodeState>(start);
  // Pace from the depth's normal lode, so bosses take 2x as long as a lode.
  const dpsFor = (l: LodeState): number => {
    const base = lodeBaseHp(l.farming ? l.depth - 1 : l.depth) / breakS;
    return l.boss && o.bossFails ? base * 0.3 : base;
  };
  const dps = computed(() => dpsFor(lode.value));
  const view = computed<LodeView>(() => {
    const l = lode.value;
    const f = l.maxHp > 0 ? Math.min(1, Math.max(0, l.hp / l.maxHp)) : 0;
    const boss = isBossDepth(l.depth);
    const d = dps.value;
    const fightHp = lodeBaseHp(l.depth) * LODE_TUNING.bossHpMult;
    const win = d * LODE_TUNING.bossDurationS >= fightHp;
    return {
      depth: l.depth,
      family: o.family ?? lodeFamily(l),
      realmLayer: isElementalFamily(o.family),
      mastery: o.mastery ?? 0,
      masteryMult: 1 + LODE_TUNING.masteryDamage * (o.mastery ?? 0),
      hpFraction: f,
      crackStage: crackStageOf(f),
      damagePerSecond: d,
      secondsToBreak: d > 0 ? l.hp / d : Infinity,
      isBossDepth: boss,
      boss: boss
        ? {
            fighting: l.boss !== null,
            timeLeftS: l.boss?.timeLeftS ?? 0,
            projectedWin: win,
            readyInS: win ? 0 : 100,
          }
        : null,
    };
  });

  const normal = (
    depth: number,
    trait: LodeTraitId,
    upcoming: LodeTraitId[],
    farming = false,
  ): LodeState => {
    const hpDepth = farming ? depth - 1 : depth;
    const maxHp = lodeBaseHp(hpDepth) * (traitDef(trait)?.hpMult ?? 1);
    return { ...lode.peek(), depth, hp: maxHp, maxHp, trait, upcoming, boss: null, farming };
  };
  const bossFight = (depth: number): LodeState => {
    const maxHp = lodeBaseHp(depth) * LODE_TUNING.bossHpMult;
    events.emit('boss.start', { depth, durationS: LODE_TUNING.bossDurationS });
    return {
      ...lode.peek(),
      depth,
      hp: maxHp,
      maxHp,
      trait: 'plain',
      farming: false,
      boss: {
        timeLeftS: LODE_TUNING.bossDurationS,
        durationS: LODE_TUNING.bossDurationS,
        weakPointInS: 1,
        weakPointLeftS: 0,
      },
    };
  };

  const damage = (l: LodeState, amount: number): LodeState => {
    const before = crackStageOf(l.hp / l.maxHp);
    const hp = Math.max(0, l.hp - amount);
    const after = crackStageOf(hp / l.maxHp);
    if (hp > 0 && after > before) events.emit('lode.crack', { depth: l.depth, stage: after });
    const next = { ...l, hp };
    return hp > 0 ? next : broken(next);
  };

  const broken = (l: LodeState): LodeState => {
    const def = traitDef(l.trait);
    const boss = l.boss !== null;
    const packs: QueuedPack[] = boss
      ? [queuedPack('polished', { source: 'boss' })]
      : def?.dropsPack
        ? [queuedPack('rough', { source: 'geode' })]
        : [];
    events.emit('lode.break', {
      depth: l.depth,
      trait: l.trait,
      boss,
      dust: l.maxHp * (def?.coreFraction ?? 0.1),
      shards:
        (1 + Math.floor(l.depth / LODE_TUNING.shardsDepthStep)) *
        (boss ? 3 : (def?.shardMult ?? 1)),
      packs,
    });
    if (boss) events.emit('boss.win', { depth: l.depth, packs, firstClear: true });
    if (packs.length) events.emit('pack.granted', { packs });
    if (l.farming) {
      return normal(
        l.depth,
        l.upcoming[0] ?? 'plain',
        [...l.upcoming.slice(1), rollTrait(l.depth)],
        true,
      );
    }
    const depth = l.depth + 1;
    if (isBossDepth(depth)) return bossFight(depth);
    const [first, ...rest] = l.upcoming;
    return normal(depth, first ?? 'plain', [...rest, rollTrait(depth + LODE_TUNING.previewCount)]);
  };

  const step = (dtS: number) => {
    if (!(dtS > 0)) return;
    let l = lode.peek();
    if (l.boss) {
      const b = { ...l.boss };
      b.timeLeftS -= dtS;
      if (b.weakPointLeftS > 0) b.weakPointLeftS = Math.max(0, b.weakPointLeftS - dtS);
      else {
        b.weakPointInS -= dtS;
        if (b.weakPointInS <= 0) {
          b.weakPointLeftS = WEAK_POINT_S;
          b.weakPointInS = LODE_TUNING.weakPointEveryS;
        }
      }
      l = { ...l, boss: b };
      if (b.timeLeftS <= 0 && l.hp > dpsFor(l) * dtS) {
        events.emit('boss.fail', { depth: l.depth, readyInS: 100 });
        lode.value = normal(
          l.depth,
          l.upcoming[0] ?? 'plain',
          l.upcoming.slice(1).concat('plain'),
          true,
        );
        return;
      }
    }
    lode.value = damage(l, dpsFor(l) * dtS);
  };

  return {
    lode,
    view,
    live: signal(true),
    events,
    credits: false,
    step,
    tap(weak) {
      const l = lode.peek();
      const onWeak = weak && l.boss !== null && l.boss.weakPointLeftS > 0;
      const amount = dpsFor(l) * (onWeak ? LODE_TUNING.weakPointDamageS : LODE_TUNING.tapDamageS);
      let next = l;
      if (onWeak && l.boss) next = { ...l, boss: { ...l.boss, weakPointLeftS: 0 } };
      lode.value = damage(next, amount);
      return Math.max(1, Math.round(amount * 0.05));
    },
    challenge() {
      const l = lode.peek();
      if (!isBossDepth(l.depth) || l.boss) return;
      lode.value = bossFight(l.depth);
    },
    destroy() {},
  };
}
