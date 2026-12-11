/**
 * Realm rule cues (E8). The rules are continuous mechanics with no engine
 * event of their own (Burn stacks, Flow carry, the Freeze pause, Erosion's
 * armour shed, Temper's chevrons), so audio and haptics watch state the way
 * tension.ts watches the boss timer: a snapshot per state change, compared with
 * the last one. Growth has its own events (seed.planted / seed.ripe).
 *
 * Costs nothing on the surface: with no current realm and no Sigils the
 * watcher returns before it reads anything else.
 */
import { effect } from '@preact/signals-core';
import type { Content, RealmRuleId } from '@facet/content';
import type { GameState, GameStore } from '@facet/engine';
import { chevronsFor, computeMods, ruleStrengths } from '@facet/engine';
import type { RealmClipId } from './clips-realms';

export const RULE_CUES = [
  'burnFlare',
  'flowCarry',
  'freezeLock',
  'freezeThaw',
  'erosionShed',
  'temperChevron',
] as const;
export type RuleCue = (typeof RULE_CUES)[number];

/** Each cue is also a clip id in REALM_CLIPS. */
export const RULE_CUE_CLIPS: Record<RuleCue, RealmClipId> = {
  burnFlare: 'burnFlare',
  flowCarry: 'flowCarry',
  freezeLock: 'freezeLock',
  freezeThaw: 'freezeThaw',
  erosionShed: 'erosionShed',
  temperChevron: 'temperChevron',
};

/** The rule a cue belongs to (the debug panel groups by it). */
export const RULE_OF_CUE: Record<RuleCue, RealmRuleId> = {
  burnFlare: 'burn',
  flowCarry: 'flow',
  freezeLock: 'freeze',
  freezeThaw: 'freeze',
  erosionShed: 'erosion',
  temperChevron: 'temper',
};

/** Burn flares when the stacks on one lode climb past each of these. */
export const BURN_STEPS = [10, 25, 50, 100, 200, 400] as const;

/** Minimum gap between two plays of a cue, ms. Flow and Burn can fire per lode. */
export const RULE_CUE_GAP_MS: Partial<Record<RuleCue, number>> = {
  burnFlare: 400,
  flowCarry: 700,
  temperChevron: 150,
};

/** What the cues compare between two state changes. Fields are 0/false when the rule is off. */
export interface RuleSnapshot {
  burnStacks: number;
  carry: number;
  /** Freeze: the boss timer is paused. */
  paused: boolean;
  /** Erosion: the current boss is Armored and has shed its armour. */
  shed: boolean;
  /** Temper: chevrons over the manned ring. */
  chevrons: number;
}

/** Pure: the cues between two snapshots. */
export function ruleCues(prev: RuleSnapshot | null, next: RuleSnapshot | null): RuleCue[] {
  if (!prev || !next) return [];
  const out: RuleCue[] = [];
  if (BURN_STEPS.some((s) => prev.burnStacks < s && next.burnStacks >= s)) out.push('burnFlare');
  if (prev.carry <= 0 && next.carry > 0) out.push('flowCarry');
  if (!prev.paused && next.paused) out.push('freezeLock');
  if (prev.paused && !next.paused) out.push('freezeThaw');
  if (!prev.shed && next.shed) out.push('erosionShed');
  if (next.chevrons > prev.chevrons) out.push('temperChevron');
  return out;
}

const totalChevrons = (s: Readonly<GameState>): number => {
  const b = s.run.battery;
  return s.emplacements.loadout.reduce(
    (n, type, i) =>
      n +
      (type && b.vetTypes?.[i] === type
        ? chevronsFor(Math.max(0, Number(b.vetLodes?.[i]) || 0))
        : 0),
    0,
  );
};

/**
 * Snapshot `s`, or null when no realm rule is active. `shedAfterS` gives
 * Erosion's armour-shed time for the state (computeMods; the watcher caches it
 * per fight).
 */
export function ruleSnapshot(
  s: Readonly<GameState>,
  content: Content,
  shedAfterS: () => number,
): RuleSnapshot | null {
  if (s.realm.current === null && s.realm.sigils.length === 0) return null;
  const on = ruleStrengths(s, content);
  if (!Object.values(on).some((v) => v > 0)) return null;
  const rules = s.run.rules;
  const boss = s.run.lode.boss;
  let shed = false;
  if (on.erosion > 0 && boss && s.run.lode.trait === 'armored') {
    const after = shedAfterS();
    shed = after > 0 && boss.durationS - boss.timeLeftS >= after;
  }
  return {
    burnStacks: on.burn > 0 ? (rules?.burnStacks ?? 0) : 0,
    carry: on.flow > 0 ? (rules?.carry ?? 0) : 0,
    paused: on.freeze > 0 && (boss?.pausedS ?? 0) > 0,
    shed,
    chevrons: on.temper > 0 ? totalChevrons(s) : 0,
  };
}

/** Call `onCue` for each rule cue as state changes. Returns a stop function. */
export function watchRealmCues(
  store: Pick<GameStore, 'state' | 'content'>,
  onCue: (cue: RuleCue) => void,
  now: () => number = () => Date.now(),
): () => void {
  let prev: RuleSnapshot | null = null;
  const last = new Map<RuleCue, number>();
  // armorShedS for the current fight: computeMods once per boss, not per tick.
  let shedKey = '';
  let shedS = 0;
  return effect(() => {
    const s = store.state.value;
    const shedAfterS = () => {
      const key = `${s.run.lode.depth}:${s.run.lode.boss?.durationS}:${s.realm.current}`;
      if (key !== shedKey) {
        shedKey = key;
        shedS = computeMods(s, store.content).damage.armorShedS;
      }
      return shedS;
    };
    const next = ruleSnapshot(s, store.content, shedAfterS);
    const cues = ruleCues(prev, next);
    prev = next;
    for (const c of cues) {
      const gap = RULE_CUE_GAP_MS[c];
      if (gap) {
        const t = now();
        if (t - (last.get(c) ?? -Infinity) < gap) continue;
        last.set(c, t);
      }
      onCue(c);
    }
  });
}
