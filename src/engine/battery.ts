/**
 * Derived.battery (turret expansion, T0): what the Mine draws for the basic
 * battery and what the Battery sheet lists. Pure; the store wraps it in a
 * computed signal. One input for the renderer's BatteryLook (src/ui/turrets).
 */
import type { Content } from '@facet/content';
import type { Mods } from './economy';
import {
  collectionMultiplier,
  seamMultiplier,
  seamsFor,
  totalMines,
  turretFire,
  volleyActive,
} from './economy';
import { damageModsFactor } from './systems/lode';
import { socketView } from './systems/sockets';
import { volleyView } from './systems/volley';
import { BASE_CRIT_MULT, BASE_MINE_DUST_PER_S, BATTERY_HEAT } from './tuning';
import type { BatteryView, DamageChainLink, GameState } from './types';

/** 0..1 heat for a shot rate: 0 up to coolShotsPerS, 1 at hotShotsPerS, log-scaled. */
export function batteryHeat(shotsPerS: number): number {
  const { coolShotsPerS, hotShotsPerS } = BATTERY_HEAT;
  if (!(shotsPerS > coolShotsPerS)) return 0;
  return Math.min(1, Math.log(shotsPerS / coolShotsPerS) / Math.log(hotShotsPerS / coolShotsPerS));
}

export function batteryView(s: Readonly<GameState>, content: Content, m: Mods): BatteryView {
  const fire = turretFire(s, m);
  const volley = volleyView(s, m);
  const firing = volleyActive(s, m);
  const shotsPerS = fire.shotsPerS * (firing ? fire.overchargeMult : 1);
  const sockets = socketView(s, content);
  const crits = 1 + m.critChance * (m.critMult - 1);
  const chain: DamageChainLink[] = [
    { id: 'turrets', value: totalMines(s, m) },
    { id: 'seam', value: seamMultiplier(s.run.mines) },
    { id: 'fireRate', value: m.fireRateMult },
    { id: 'bolts', value: m.boltsPerShot },
    { id: 'crits', value: crits },
    { id: 'boosters', value: m.turretBoost },
    {
      id: 'income',
      value: BASE_MINE_DUST_PER_S * m.incomeMult * collectionMultiplier(s, content),
    },
    { id: 'volley', value: firing && m.volley ? m.volley.mult : 1 },
    // Windfall boosts Dust only: damage.mult divides it out, so the chain (damage) leaves it out of both.
    { id: 'ring', value: damageModsFactor(s.run.lode, m, firing) * m.dustBoost },
  ];
  return {
    turrets: totalMines(s, m),
    rank: seamsFor(s.run.mines),
    shotsPerS,
    baseShotsPerS: fire.shotsPerS,
    boltsPerShot: m.boltsPerShot,
    twin: m.boltsPerShot >= 2,
    critChance: m.critChance,
    critMult: m.critMult,
    critTier: Math.max(0, Math.round(m.critMult - BASE_CRIT_MULT)),
    heat: batteryHeat(shotsPerS),
    volley,
    sockets,
    boltColors: sockets.filter((x) => x.colors !== null).map((x) => x.colors![0]),
    chain,
  };
}
