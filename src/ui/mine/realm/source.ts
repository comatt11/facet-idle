/**
 * What the realm Mine layer reads (E6): the store (Derived.realm rule
 * strengths, run.rules, realm.seeds, the boss Freeze pause, hardpoint
 * chevrons), or a lab stand-in under ?debug&lab=mine&realm=... that runs the
 * rules' visible state locally and never touches the save.
 */
import { computed, signal, type ReadonlySignal } from '@preact/signals';
import { REALM_RULES, SIGIL_STRENGTH, type RealmId, type RealmRuleId } from '@facet/content';
import { createEmitter, type EventEmitter, type GameStore, type SeedState } from '@facet/engine';
import type { LodeSource } from '../lode-source';
import { REALM_RULE, type RealmLabParams } from './look';

export interface RealmMineFrame {
  /** Attuned realm; null on the surface. */
  realm: RealmId | null;
  /** The lode sits in the attuned realm's layer. */
  realmLayer: boolean;
  /** Rule strength 0..1 per rule (1 attuned, SIGIL_STRENGTH from a Sigil). */
  strengths: Readonly<Record<RealmRuleId, number>>;
  burnStacks: number;
  /** Flow damage waiting to go into the current lode. */
  carry: number;
  /** Current lode max HP (for the carry share). */
  maxHp: number;
  seeds: readonly SeedState[];
  /** Seconds the boss timer stays paused (Freeze). */
  frozenS: number;
  bossFighting: boolean;
  /** Chevrons per hardpoint slot (Temper glow). */
  chevrons: readonly number[];
}

export interface RealmMineSource {
  frame: ReadonlySignal<RealmMineFrame>;
  /** lode.break (Flow streak) and seed.planted (the Seed lob). */
  events: Pick<EventEmitter, 'on'>;
  collectSeeds(): void;
  destroy(): void;
}

export const NO_RULES: Readonly<Record<RealmRuleId, number>> = Object.fromEntries(
  REALM_RULES.map((r) => [r, 0]),
) as Record<RealmRuleId, number>;

const NO_CHEVRONS: readonly number[] = [];

/** True when anything realm-shaped should draw (attuned, or any Sigil rule in play). */
export const realmActive = (f: Pick<RealmMineFrame, 'realm' | 'strengths'>): boolean =>
  f.realm !== null || REALM_RULES.some((r) => (f.strengths[r] ?? 0) > 0);

export function storeRealmSource(store: GameStore, lode: LodeSource): RealmMineSource {
  // On the surface with no Sigil nothing draws: skip Derived.realm and the ring
  // (both walk the save) so the Mine costs nothing extra before the first Attune.
  const inPlay = computed(() => {
    const r = store.state.value.realm;
    return r.current !== null || r.sigils.length > 0;
  });
  const strengths = computed(() => (inPlay.value ? store.derived.realm.value.rules : NO_RULES));
  const chevrons = computed<readonly number[]>(() =>
    (strengths.value.temper ?? 0) > 0
      ? store.derived.emplacements.value.hardpoints.map((h) => (h.open ? h.chevrons : 0))
      : NO_CHEVRONS,
  );
  const frame = computed<RealmMineFrame>(() => {
    const s = store.state.value;
    const l = lode.lode.value;
    return {
      realm: s.realm.current,
      realmLayer: lode.view.value.realmLayer,
      strengths: strengths.value,
      burnStacks: s.run.rules?.burnStacks ?? 0,
      carry: s.run.rules?.carry ?? 0,
      maxHp: l.maxHp,
      seeds: s.realm.seeds,
      frozenS: l.boss?.pausedS ?? 0,
      bossFighting: l.boss !== null,
      chevrons: chevrons.value,
    };
  });
  return {
    frame,
    events: store.events,
    collectSeeds: () => store.actions.collectSeeds(),
    destroy() {},
  };
}

/** Lab Seeds plant every this many breaks under Growth. */
const LAB_SEED_EVERY = 2;
/** Lab Burn: stacks gained per second on a lode (the real rule adds one per hit). */
const LAB_STACKS_PER_S = 9;
/** Lab Freeze: a weak-point pause this long every LAB_FREEZE_EVERY_S of a fight. */
const LAB_FREEZE_S = 1.5;
const LAB_FREEZE_EVERY_S = 4;

export interface LabRealmSource extends RealmMineSource {
  step(dtS: number): void;
}

/** The lab stand-in. Drives off the lab lode's own events and a step timer. */
export function createLabRealmSource(p: RealmLabParams, lode: LodeSource): LabRealmSource {
  const strengths = { ...NO_RULES };
  for (const r of p.sigils) strengths[REALM_RULE[r]] = SIGIL_STRENGTH;
  if (p.realm) strengths[REALM_RULE[p.realm]] = 1;
  const events = createEmitter();
  const stacks = signal(p.stacks ?? 0);
  const carry = signal(0);
  const frozen = signal(0);
  const seeds = signal<SeedState[]>(p.seeds.map((s) => ({ ripensInS: s })));
  let breaks = 0;
  let fightS = 0;
  const offBreak = lode.events.on('lode.break', () => {
    breaks++;
    if (p.stacks === null) stacks.value = 0;
    if (strengths.flow > 0) {
      // Overkill share of the next lode: 8-40%, scaled by Flow's strength.
      carry.value = lode.lode.peek().maxHp * (0.08 + 0.32 * ((breaks * 0.37) % 1)) * strengths.flow;
    }
    if (strengths.growth > 0 && breaks % LAB_SEED_EVERY === 0) {
      seeds.value = [...seeds.value, { ripensInS: 30 }];
      events.emit('seed.planted', { seeds: seeds.value.length });
    }
  });
  const frame = computed<RealmMineFrame>(() => {
    const l = lode.lode.value;
    return {
      realm: p.realm,
      realmLayer: !!p.realm && !p.surfaceLayer,
      strengths,
      burnStacks: strengths.burn > 0 ? stacks.value : 0,
      carry: carry.value,
      maxHp: l.maxHp,
      seeds: seeds.value,
      frozenS: frozen.value,
      bossFighting: l.boss !== null,
      chevrons: [2, 4, 1, 3, 0, 2],
    };
  });
  return {
    frame,
    events: {
      on: (name: Parameters<EventEmitter['on']>[0], fn: (x: never) => void) =>
        name === 'lode.break' ? lode.events.on(name, fn as never) : events.on(name, fn as never),
    },
    collectSeeds() {
      seeds.value = seeds.value.filter((s) => s.ripensInS > 0);
    },
    step(dt) {
      if (strengths.burn > 0 && p.stacks === null)
        stacks.value = Math.min(80, stacks.value + LAB_STACKS_PER_S * dt);
      if (carry.value > 0) carry.value = Math.max(0, carry.value - lode.lode.peek().maxHp * dt);
      if (seeds.value.some((s) => s.ripensInS > 0))
        seeds.value = seeds.value.map((s) => ({ ripensInS: Math.max(0, s.ripensInS - dt) }));
      if (strengths.freeze > 0 && lode.lode.peek().boss) {
        fightS += dt;
        const k = fightS % LAB_FREEZE_EVERY_S;
        frozen.value = k > LAB_FREEZE_EVERY_S - LAB_FREEZE_S ? LAB_FREEZE_EVERY_S - k : 0;
      } else if (frozen.value) frozen.value = 0;
    },
    destroy() {
      offBreak();
    },
  };
}
