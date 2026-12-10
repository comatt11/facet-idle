/**
 * Where the ring gets its data: the store (Derived.emplacements and the two
 * Phase 2 actions), or a lab mock built from phase2FixtureState that never
 * touches the save. The ring and the picker only see this interface.
 */
import { computed, signal, type ReadonlySignal } from '@preact/signals';
import type { Content, EmplacementDef, EmplacementTypeId } from '@facet/content';
import { HARDPOINT_COUNT } from '@facet/content';
import type { EmplacementView, GameState, GameStore } from '@facet/engine';
import {
  computeMods,
  emplacementView,
  FIXTURE_LOADOUTS,
  hardpointStrengths,
  minesForOpenHardpoints,
  openHardpoints,
  phase2FixtureState,
} from '@facet/engine';
import { dispatch } from '../dispatch';

export interface EmplacementSource {
  state: ReadonlySignal<GameState>;
  view: ReadonlySignal<EmplacementView>;
  content: Content;
  place(slot: number, type: EmplacementTypeId | null): boolean;
  unlock(id: EmplacementTypeId): boolean;
}

export function storeEmplacementSource(store: GameStore): EmplacementSource {
  return {
    state: store.state,
    view: store.derived.emplacements,
    content: store.content,
    place: (slot, type) => dispatch(() => (store.actions.setHardpoint(slot, type), true)) === true,
    unlock: (id) => dispatch(() => (store.actions.unlockEmplacement(id), true)) === true,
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

// --- Lab mock -----------------------------------------------------------------

export interface EmplacementLabParams {
  loadout: (EmplacementTypeId | null)[];
  open: number;
  unlocked: EmplacementTypeId[] | null;
  depth: number | null;
  prisms: number;
}

const LOADOUT_NAMES = ['boss', 'rush', 'farm', 'mixed'] as const;

/**
 * ?debug&lab=emplacements, or ?debug&ring=... on top of another lab (e.g.
 * lab=mine for a live lode): ring=boss|rush|farm|mixed|empty|a,b,-,c,
 * open=0..6, unlocked=all|start|a,b, depth=N (best depth), prisms=N.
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
      .slice(0, HARDPOINT_COUNT);
  while (loadout.length < HARDPOINT_COUNT) loadout.push(null);
  const filled = loadout.reduce((n, t, i) => (t ? i + 1 : n), 0);
  const openRaw = Number(q.get('open'));
  const open =
    q.has('open') && Number.isFinite(openRaw) ? clamp(openRaw, 0, 6) : Math.max(4, filled);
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
  return { loadout, open, unlocked, depth, prisms };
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
  s0.currencies = { ...s0.currencies, prisms: p.prisms };
  if (p.depth !== null) s0.records = { ...s0.records, bestDepth: p.depth };
  const state = signal<GameState>(s0);
  const t = signal(0);

  const progressOf = (
    def: EmplacementDef,
    s: GameState,
  ): { progress: number; buyable: boolean } => {
    const u = def.unlock;
    const frac = (a: number, b: number) => Math.max(0, Math.min(1, a / Math.max(1, b)));
    switch (u.kind) {
      case 'start':
        return { progress: 1, buyable: false };
      case 'depthRecord':
        return { progress: frac(s.records.bestDepth, u.depth), buyable: false };
      case 'trophies':
        return { progress: frac(s.trophiesClaimed.length, u.count), buyable: false };
      case 'refines':
        return { progress: frac(s.refines, u.count), buyable: false };
      case 'depthAndPrisms':
        return {
          progress: frac(s.records.bestDepth, u.depth),
          buyable: s.records.bestDepth >= u.depth && s.currencies.prisms >= u.prisms,
        };
    }
  };

  const view = computed<EmplacementView>(() => {
    const s = state.value;
    const v = emplacementView(s, content, computeMods(s, content));
    const ramp = (t.value % 12) * 0.1;
    const gat = v.hardpoints
      .filter((h) => h.type === 'gatling')
      .reduce((a, h) => a + h.strength, 0);
    const lance = v.hardpoints.some((h) => h.type === 'prism-lance' && h.strength > 0);
    return {
      ...v,
      locked: v.locked.map((l) => {
        const def = content.emplacements.find((e) => e.id === l.id);
        return def ? { id: l.id, ...progressOf(def, s) } : l;
      }),
      gatlingBonus: Math.min(1, ramp) * gat,
      lanceStacks: lance ? Math.floor((t.value * 2) % 26) : 0,
    };
  });

  return {
    state,
    view,
    content,
    step(dt) {
      t.value += dt;
    },
    openNext() {
      const s = state.peek();
      const open = openHardpoints(s);
      if (open >= HARDPOINT_COUNT) return;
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
      const { buyable } = progressOf(def, s);
      if (!buyable) return false;
      state.value = {
        ...s,
        currencies: { ...s.currencies, prisms: s.currencies.prisms - prismCost(def) },
        emplacements: { ...s.emplacements, unlocked: [...s.emplacements.unlocked, id] },
      };
      return true;
    },
  };
}
