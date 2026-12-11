/**
 * Realm pacing rows (E9): npm run balance -- --realms [--seeds 3] [--hours 60]
 * Prints the plan's "Pacing targets" rows for the realm-taking balance player.
 */
import type { Content } from '@facet/content';
import { PACK_PRICE_GROWTH, REALM_TUNING } from '../src/engine/tuning';
import { runRealmBalance } from '../src/engine/balance';

export interface RealmLevers {
  realmHp?: number | undefined;
  elementalPrice?: number | undefined;
  elementalGrowth?: number | undefined;
  slot?: number | undefined;
  bossElemental?: number | undefined;
  tapsPerS: number;
  opensPerS: number;
}

const f = (x: number | null | undefined, d = 1) =>
  x === null || x === undefined ? '-' : x.toFixed(d);
const avg = (xs: (number | null)[]) => {
  const v = xs.filter((x): x is number => x !== null);
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
};

export function printRealmReport(
  content: Content,
  seeds: number[],
  hours: number,
  lv: RealmLevers,
) {
  if (lv.realmHp !== undefined) REALM_TUNING.lodeHpMult = lv.realmHp;
  if (lv.slot !== undefined) REALM_TUNING.realmSlotChance = lv.slot;
  if (lv.bossElemental !== undefined) REALM_TUNING.bossElementalChance = lv.bossElemental;
  if (lv.elementalGrowth !== undefined)
    (PACK_PRICE_GROWTH as Record<string, number>).elemental = lv.elementalGrowth;
  let c = content;
  if (lv.elementalPrice !== undefined)
    c = {
      ...content,
      packs: content.packs.map((p) =>
        p.id === 'elemental' ? { ...p, price: { ...p.price, amount: lv.elementalPrice! } } : p,
      ),
    };
  const t0 = Date.now();
  const reps = seeds.map((s) =>
    runRealmBalance(c, s, hours, { tapsPerS: lv.tapsPerS, opensPerS: lv.opensPerS }),
  );
  console.log(
    `realms: seeds ${seeds.join(',')}, ${hours} h, lodeHpMult ${REALM_TUNING.lodeHpMult} slot ${REALM_TUNING.realmSlotChance} boss ${REALM_TUNING.bossElementalChance} elemental ${c.packs.find((p) => p.id === 'elemental')?.price.amount} x${PACK_PRICE_GROWTH.elemental} (${((Date.now() - t0) / 1000).toFixed(0)} s)\n`,
  );
  for (const r of reps) {
    console.log(
      `seed ${r.seed}: unlock ${f(r.unlockH, 2)} h (6-8), surface Refines ${r.refinesBeforeAttune}, first-cycle Essence ${r.firstCycleEssence ?? '-'} (2-3), six Sigils ${f(r.sixSigilsH)} h (35-45), Atlas ${f(r.atlasH)} h (~50), Essence earned ${r.final.realm.essenceEarned}, perks ${r.final.realm.perks.join(',')}`,
    );
    console.log(
      '  realm   in@h   1st Refine min (15-30)  commons/rares/complete h (0.5/1.5/4)  new% (>=10)  Prisms@Sigil (~60)  depth  Sigil@h',
    );
    for (const v of r.realms)
      console.log(
        `  ${v.realm.padEnd(7)} ${f(v.enteredH).padEnd(6)} ${f(v.firstRefineMin, 0).padEnd(23)} ${`${f(v.commonsH, 2)}/${f(v.raresH, 2)}/${f(v.completeH, 2)}`.padEnd(37)} ${(v.newShare * 100).toFixed(0).padEnd(12)} ${String(v.prismsAtSigil ?? '-').padEnd(19)} ${String(v.bestDepth).padEnd(6)} ${f(v.sigilH)}  ${Object.entries(
          v.realmCards,
        )
          .map(([k, n]) => `${k}:${n}`)
          .join(' ')}`,
      );
    console.log(
      `  attunes: ${r.attunes.map((a) => `${a.realm}@${a.h.toFixed(1)}h+${a.essence}`).join(' ')}\n`,
    );
  }
  console.log(
    `avg: unlock ${f(avg(reps.map((r) => r.unlockH)), 2)} h, six Sigils ${f(avg(reps.map((r) => r.sixSigilsH)))} h, Atlas ${f(avg(reps.map((r) => r.atlasH)))} h`,
  );
}
