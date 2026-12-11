/**
 * Where the ring gets its data: the store (Derived.emplacements and the two
 * Phase 2 actions), or a lab mock built from phase2FixtureState that never
 * touches the save. The ring and the picker only see this interface.
 */
import { computed, signal, type ReadonlySignal } from '@preact/signals';
import type { Content, EmplacementDef, EmplacementTypeId } from '@facet/content';
import { HARDPOINT_COUNT } from '@facet/content';
import type { ArmoryView, EmplacementView, GameState, GameStore } from '@facet/engine';
import {
  armoryView,
  computeMods,
  emplacementView,
  FIXTURE_LOADOUTS,
  fixtureArmory,
  markCost,
  hardpointStrengths,
  depthForOpenHardpoints,
  openHardpoints,
  hardpointCount,
  phase2FixtureState,
} from '@facet/engine';
import { dispatch } from '../dispatch';
import type { LiveCaps } from './ring-render';

export interface EmplacementSource {
  state: ReadonlySignal<GameState>;
  view: ReadonlySignal<EmplacementView>;
  content: Content;
  place(slot: number, type: EmplacementTypeId | null): boolean;
  unlock(id: EmplacementTypeId): boolean;
  /** Derived.armory: Mark, next cost and affordability per type. */
  armory: ReadonlySignal<ArmoryView>;
  /** Buy the next Mark of a type (Shards). */
  buyMark(type: EmplacementTypeId): boolean;
}

export function storeEmplacementSource(store: GameStore): EmplacementSource {
  return {
    state: store.state,
    view: store.derived.emplacements,
    content: store.content,
    place: (slot, type) => dispatch(() => (store.actions.setHardpoint(slot, type), true)) === true,
    unlock: (id) => dispatch(() => (store.actions.unlockEmplacement(id), true)) === true,
    armory: store.derived.armory,
    buyMark: (type) => dispatch(() => (store.actions.buyMark(type), true)) === true,
  };
}

/** Strength `type` would have in `slot` (copy rank and Resonator neighbours), 0 if the slot is closed. */
export function previewStrength(
  s: Readonly<GameState>,
  content: Content,
  slot: number,
  type: EmplacementTypeId,
): number {
  const loadout = [...s.emplacements.loadout];
  loadout[slot] = type;
  const next = { ...s, emplacements: { ...s.emplacements, loadout } };
  return hardpointStrengths(next, content).strength[slot] ?? 0;
}

/** Plain-language unlock rule. */
export function unlockText(def: EmplacementDef): string {
  const u = def.unlock;
  switch (u.kind) {
    case 'start':
      return 'Available from the start';
    case 'depthRecord':
      return `Reach depth ${u.depth}`;
    case 'trophies':
      return `Claim ${u.count} trophies`;
    case 'refines':
      return `Refine ${u.count} times`;
    case 'depthAndPrisms':
      return `Reach depth ${u.depth}, then pay ${u.prisms} Prisms`;
  }
}

export const prismCost = (def: EmplacementDef): number =>
  def.unlock.kind === 'depthAndPrisms' ? def.unlock.prisms : 0;

/**
 * The numbers the ring's live motion reads against, at the type's Armory
 * Mark: the Gatling multiplier at rest and at full spin (bonus parts grow by
 * the Mark step, as in the engine's markedEffect) and the Railgun period.
 */
export function liveCaps(
  content: Content,
  marks: Readonly<Partial<Record<EmplacementTypeId, number>>>,
): LiveCaps {
  const defOf = (id: EmplacementTypeId) => content.emplacements.find((d) => d.id === id);
  const gat = defOf('gatling');
  const rail = defOf('railgun');
  const k = gat ? 1 + gat.marks.perMark * ((marks.gatling ?? 1) - 1) : 1;
  const scale = (m: number) => 1 + (m - 1) * k;
  return {
    gatMult: gat?.effect.kind === 'gatling' ? scale(gat.effect.mult) : 2,
    gatSpinMax: gat?.effect.kind === 'gatling' ? scale(gat.effect.spinMax) : 4,
    railPeriodS: rail?.effect.kind === 'railgun' ? rail.effect.periodS : 4,
  };
}

// --- Lab mock -----------------------------------------------------------------

export interface EmplacementLabParams {
  loadout: (EmplacementTypeId | null)[];
  open: number;
  unlocked: EmplacementTypeId[] | null;
  depth: number | null;
  prisms: number;
  /** Armory Marks: every type, or per type. */
  marks?: number | Partial<Record<EmplacementTypeId, number>>;
  shards?: number;
  /** Show the 30-sprite Armory gallery under the strip. */
  gallery?: boolean;
  /** Veterancy: lodes counted in every manned slot; 'grow' climbs 4 a second from 0. */
  vet?: number | 'grow';
  /** Ults: 'ready' charges every manned slot, a number 0..1 sets the charge. */
  ult?: 'ready' | number;
  /** A boss fight runs (the Orbital's beam). */
  boss?: boolean;
  /** Turrets in the battery (Tesla Coil arcs). */
  mines?: number;
}

const LOADOUT_NAMES = ['boss', 'rush', 'farm', 'mixed'] as const;

/**
 * ?debug&lab=emplacements, or ?debug&ring=... on top of another lab (e.g.
 * lab=mine for a live lode): ring=boss|rush|farm|mixed|empty|a,b,-,c,
 * open=0..6 (0..7 with slots=7, the Seventh Hardpoint perk), unlocked=all|start|a,b, depth=N (best depth), prisms=N,
 * marks=1..5 or railgun:3,gatling:5 (Armory Marks), shards=N (for the Armory),
 * vet=N (veterancy lodes per manned slot) or vet=grow (climbs over time),
 * ult=ready|0..1 (ult charge in every manned slot), boss=1, mines=N.
 */
export function emplacementLabParams(search: string): EmplacementLabParams | null {
  const q = new URLSearchParams(search);
  if (!q.has('debug') || (q.get('lab') !== 'emplacements' && !q.has('ring'))) return null;
  const ring = q.get('ring') ?? q.get('loadout') ?? 'mixed';
  let loadout: (EmplacementTypeId | null)[];
  if ((LOADOUT_NAMES as readonly string[]).includes(ring))
    loadout = [...FIXTURE_LOADOUTS[ring as (typeof LOADOUT_NAMES)[number]]];
  else if (ring === 'empty') loadout = [];
  else
    loadout = ring
      .split(',')
      .map((t) => (isType(t) ? t : null))
      .slice(0, HARDPOINT_COUNT + 1);
  // slots=7 (or a 7-entry ring) previews the Seventh Hardpoint perk.
  const slots = q.get('slots') === '7' || loadout.length > HARDPOINT_COUNT ? 7 : HARDPOINT_COUNT;
  while (loadout.length < slots) loadout.push(null);
  const filled = loadout.reduce((n, t, i) => (t ? i + 1 : n), 0);
  const openRaw = Number(q.get('open'));
  const open =
    q.has('open') && Number.isFinite(openRaw) ? clamp(openRaw, 0, slots) : Math.max(4, filled);
  const u = q.get('unlocked');
  const unlocked =
    u === null
      ? null
      : u === 'all'
        ? (['railgun', 'gatling', 'orbital', 'smelter', 'beacon', 'tesla'] as EmplacementTypeId[])
        : u === 'start'
          ? (['railgun', 'gatling'] as EmplacementTypeId[])
          : u.split(',').filter(isType);
  const depth = q.has('depth') ? Math.max(1, Math.floor(Number(q.get('depth')) || 1)) : null;
  const prisms = q.has('prisms') ? Math.max(0, Number(q.get('prisms')) || 0) : 10;
  const m = q.get('marks');
  let marks: number | Partial<Record<EmplacementTypeId, number>> = 1;
  if (m && m.includes(':')) {
    const per: Partial<Record<EmplacementTypeId, number>> = {};
    for (const kv of m.split(',')) {
      const [k, v] = kv.split(':');
      if (k !== undefined && isType(k) && Number.isFinite(Number(v))) per[k] = Number(v);
    }
    marks = per;
  } else if (m && Number.isFinite(Number(m))) marks = Number(m);
  const shards = q.has('shards') ? Math.max(0, Number(q.get('shards')) || 0) : 50_000;
  const v = q.get('vet');
  const vet = v === 'grow' ? 'grow' : v !== null && Number.isFinite(Number(v)) ? Number(v) : 0;
  const u2 = q.get('ult');
  const ult =
    u2 === 'ready' ? 'ready' : u2 !== null && Number.isFinite(Number(u2)) ? Number(u2) : undefined;
  const minesQ = q.has('mines') ? Math.max(0, Math.floor(Number(q.get('mines')) || 0)) : undefined;
  return {
    loadout,
    open,
    unlocked,
    depth,
    prisms,
    marks,
    shards,
    gallery: q.has('gallery'),
    vet,
    ...(ult !== undefined ? { ult } : {}),
    ...(q.has('boss') ? { boss: q.get('boss') !== '0' } : {}),
    ...(minesQ !== undefined ? { mines: minesQ } : {}),
  };
}

const TYPES = ['railgun', 'gatling', 'orbital', 'smelter', 'beacon', 'tesla'];
const isType = (t: string): t is EmplacementTypeId => TYPES.includes(t);
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, Math.floor(v)));

export interface MockEmplacementSource extends EmplacementSource {
  /** Advance the live battery numbers (Gatling spin, Railgun countdown). */
  step(dtS: number): void;
  /** Open one more hardpoint (stands in for buying turrets up to the next Seam). */
  openNext(): void;
}

/** Lab stand-in for the Y1 engine: same rules, local state, never saved. */
export function createMockEmplacements(
  content: Content,
  p: EmplacementLabParams,
): MockEmplacementSource {
  const s0 = phase2FixtureState(content, {
    depth: depthForOpenHardpoints(p.open),
    loadout: p.loadout,
    ...(p.unlocked ? { unlocked: p.unlocked } : {}),
  });
  // Slots above `open` can hold a type in the fixture: keep them, they light up when opened.
  if (p.open === 0) s0.run.lode = { ...s0.run.lode, depth: 1 };
  s0.currencies = { ...s0.currencies, prisms: p.prisms, shards: p.shards ?? 50_000 };
  s0.armory = fixtureArmory(p.marks ?? 1);
  if (p.depth !== null) s0.records = { ...s0.records, bestDepth: p.depth };
  const vetLodes = (n: number): GameState['run']['battery'] => ({
    ...s0.run.battery,
    vetLodes: s0.emplacements.loadout.map((t) => (t ? n : 0)),
    vetTypes: [...s0.emplacements.loadout],
    vetBroken: s0.stats.lodesBroken,
  });
  s0.run = { ...s0.run, battery: vetLodes(typeof p.vet === 'number' ? p.vet : 0) };
  if (p.mines !== undefined) s0.run = { ...s0.run, mines: p.mines };
  const state = signal<GameState>(s0);
  const t = signal(0);

  const view = computed<EmplacementView>(() => {
    const s = state.value;
    const v = emplacementView(s, content, computeMods(s, content));
    const caps = liveCaps(content, s.armory.marks);
    // The Gatling spins up over 12 s and drops back; the Railgun counts down its period.
    const spin = Math.min(1, (t.value % 14) / 12);
    const gat = v.hardpoints
      .filter((h) => h.type === 'gatling')
      .reduce((a, h) => a + h.strength, 0);
    const m = caps.gatMult + (caps.gatSpinMax - caps.gatMult) * spin;
    const rail = v.hardpoints.some((h) => h.type === 'railgun' && h.strength > 0);
    const ult = p.ult;
    return {
      ...v,
      hardpoints:
        ult === undefined
          ? v.hardpoints
          : v.hardpoints.map((h) => {
              const on = h.open && h.type !== null;
              const c = on ? (ult === 'ready' ? 1 : Math.max(0, Math.min(1, ult))) : 0;
              return {
                ...h,
                ultCharge: c,
                ultReady: on && c >= 1,
                ultInS: on ? (1 - c) * 900 : null,
              };
            }),
      gatlingMult: gat > 0 ? 1 + (m - 1) * gat : 1,
      railgunInS: rail ? caps.railPeriodS - (t.value % caps.railPeriodS) : null,
    };
  });

  const armory = computed(() => armoryView(state.value, content));

  return {
    state,
    view,
    content,
    armory,
    buyMark(type) {
      const s = state.peek();
      const mark = s.armory.marks[type] ?? 1;
      const cost = markCost(mark + 1);
      if (cost === null || s.currencies.shards < cost) return false;
      state.value = {
        ...s,
        currencies: { ...s.currencies, shards: s.currencies.shards - cost },
        armory: { marks: { ...s.armory.marks, [type]: mark + 1 } },
      };
      return true;
    },
    step(dt) {
      t.value += dt;
      if (p.vet === 'grow') {
        const s = state.peek();
        const n = Math.floor(t.value * 4);
        if (n !== s.run.battery.vetLodes?.find((x) => x > 0))
          state.value = {
            ...s,
            run: {
              ...s.run,
              battery: {
                ...s.run.battery,
                vetLodes: s.emplacements.loadout.map((ty) => (ty ? n : 0)),
                vetTypes: [...s.emplacements.loadout],
              },
            },
          };
      }
    },
    openNext() {
      const s = state.peek();
      const open = openHardpoints(s);
      if (open >= hardpointCount(s)) return;
      const depth = depthForOpenHardpoints(open + 1);
      state.value = { ...s, run: { ...s.run, lode: { ...s.run.lode, depth } } };
    },
    place(slot, type) {
      const s = state.peek();
      if (slot < 0 || slot >= openHardpoints(s)) return false;
      if (type !== null && !s.emplacements.unlocked.includes(type)) return false;
      const loadout = [...s.emplacements.loadout];
      loadout[slot] = type;
      state.value = { ...s, emplacements: { ...s.emplacements, loadout } };
      return true;
    },
    unlock(id) {
      const s = state.peek();
      const def = content.emplacements.find((e) => e.id === id);
      if (!def || s.emplacements.unlocked.includes(id)) return false;
      if (!view.peek().locked.find((l) => l.id === id)?.buyable) return false;
      state.value = {
        ...s,
        currencies: { ...s.currencies, prisms: s.currencies.prisms - prismCost(def) },
        emplacements: { ...s.emplacements, unlocked: [...s.emplacements.unlocked, id] },
      };
      return true;
    },
  };
}
