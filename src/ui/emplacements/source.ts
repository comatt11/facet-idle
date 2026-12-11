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
  minesForOpenHardpoints,
  openHardpoints,
  hardpointCount,
  phase2FixtureState,
} from '@facet/engine';
import { dispatch } from '../dispatch';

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

/** Prism Lance stack cap at Mark V ("Up to 40 stacks."). */
export const LANCE_MAX_STACKS_V = 40;

export interface MeterCaps {
  /** Gatling ramp cap per unit of strength (Mark I: 1 = +100%). */
  rampCap: number;
  /** Prism Lance stack cap. */
  maxStacks: number;
}

/**
 * Caps the ring's Gatling ramp bar and Prism Lance pips fill against: the
 * Mark I numbers, the ramp cap grown by the Mark step (+25% of Mark I per
 * Mark), and 40 stacks from Mark V.
 */
export function meterCaps(
  content: Content,
  marks: Readonly<Partial<Record<EmplacementTypeId, number>>>,
): MeterCaps {
  const defOf = (id: EmplacementTypeId) => content.emplacements.find((d) => d.id === id);
  const gat = defOf('gatling');
  const lance = defOf('prism-lance');
  const gm = marks.gatling ?? 1;
  const lm = marks['prism-lance'] ?? 1;
  const rampCap =
    gat?.effect.kind === 'gatling' ? gat.effect.rampCap * (1 + gat.marks.perMark * (gm - 1)) : 1;
  const base = lance?.effect.kind === 'prismLance' ? lance.effect.maxStacks : 25;
  return { rampCap, maxStacks: lm >= 5 ? Math.max(base, LANCE_MAX_STACKS_V) : base };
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
}

const LOADOUT_NAMES = ['boss', 'rush', 'farm', 'mixed'] as const;

/**
 * ?debug&lab=emplacements, or ?debug&ring=... on top of another lab (e.g.
 * lab=mine for a live lode): ring=boss|rush|farm|mixed|empty|a,b,-,c,
 * open=0..6 (0..7 with slots=7, the Seventh Hardpoint perk), unlocked=all|start|a,b, depth=N (best depth), prisms=N,
 * marks=1..5 or lancer:3,gatling:5 (Armory Marks), shards=N (for the Armory),
 * vet=N (veterancy lodes per manned slot) or vet=grow (climbs over time).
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
        ? ([
            'lancer',
            'gatling',
            'mortar',
            'prospector',
            'resonator',
            'prism-lance',
          ] as EmplacementTypeId[])
        : u === 'start'
          ? (['lancer', 'gatling'] as EmplacementTypeId[])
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
  return { loadout, open, unlocked, depth, prisms, marks, shards, gallery: q.has('gallery'), vet };
}

const TYPES = ['lancer', 'gatling', 'mortar', 'prospector', 'resonator', 'prism-lance'];
const isType = (t: string): t is EmplacementTypeId => TYPES.includes(t);
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, Math.floor(v)));

export interface MockEmplacementSource extends EmplacementSource {
  /** Advance the live battery numbers (Gatling ramp, Lance stacks). */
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
    mines: minesForOpenHardpoints(p.open),
    loadout: p.loadout,
    ...(p.unlocked ? { unlocked: p.unlocked } : {}),
  });
  // Slots above `open` can hold a type in the fixture: keep them, they light up when opened.
  if (p.open === 0) s0.run.mines = 1;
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
  const state = signal<GameState>(s0);
  const t = signal(0);

  const view = computed<EmplacementView>(() => {
    const s = state.value;
    const v = emplacementView(s, content, computeMods(s, content));
    const caps = meterCaps(content, s.armory.marks);
    const ramp = (t.value % 12) * 0.1 * caps.rampCap;
    const gat = v.hardpoints
      .filter((h) => h.type === 'gatling')
      .reduce((a, h) => a + h.strength, 0);
    const lance = v.hardpoints.some((h) => h.type === 'prism-lance' && h.strength > 0);
    return {
      ...v,
      gatlingBonus: Math.min(caps.rampCap, ramp) * gat,
      lanceStacks: lance ? Math.floor((t.value * 2) % (caps.maxStacks + 1)) : 0,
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
      state.value = { ...s, run: { ...s.run, mines: minesForOpenHardpoints(open + 1) } };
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
