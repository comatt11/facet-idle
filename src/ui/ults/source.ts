/**
 * Where the ult bar and the screen moments get their data: the store
 * (Derived.emplacements, fireUlt, ult.* and lode.break events), or the lab mock
 * for ?debug&lab=ults that charges in seconds and never touches the save.
 */
import { computed, signal, type ReadonlySignal } from '@preact/signals';
import type { Content, EmplacementTypeId, UltDef } from '@facet/content';
import { EMPLACEMENT_TYPES } from '@facet/content';
import type { ActiveUltView, GameEvents, GameStore } from '@facet/engine';
import { dispatch } from '../dispatch';

/** One open, manned hardpoint as the ult bar shows it. */
export interface UltSlot {
  slot: number;
  type: EmplacementTypeId;
  /** 0..1 */
  charge: number;
  ready: boolean;
  /** Seconds to full; 0 when ready. */
  inS: number;
}

export type UltEventName = 'ult.ready' | 'ult.fire' | 'ult.end' | 'lode.break';
type Listener<E extends UltEventName> = (p: GameEvents[E]) => void;

export interface UltSource {
  slots: ReadonlySignal<UltSlot[]>;
  /** Slots in the ring (6, or 7 with the Seventh Hardpoint): where moments launch from. */
  ringSize: ReadonlySignal<number>;
  active: ReadonlySignal<ActiveUltView[]>;
  /** Fire a ready slot. False when it threw (the toast is already shown). */
  fire(slot: number): boolean;
  on<E extends UltEventName>(event: E, cb: Listener<E>): () => void;
  /** Lab mock: also voices its own events (no store events reach audio and haptics). */
  mock: boolean;
}

export const ultDef = (content: Content, type: EmplacementTypeId): UltDef | null =>
  content.emplacements.find((e) => e.id === type)?.ult ?? null;

export function storeUltSource(store: GameStore): UltSource {
  const view = store.derived.emplacements;
  return {
    slots: computed(() =>
      view.value.hardpoints.flatMap((h) =>
        h.open && h.type
          ? [
              {
                slot: h.slot,
                type: h.type,
                charge: h.ultCharge,
                ready: h.ultReady,
                inS: h.ultInS ?? 0,
              },
            ]
          : [],
      ),
    ),
    ringSize: computed(() => view.value.hardpoints.length),
    active: computed(() => view.value.activeUlts),
    fire: (slot) => dispatch(() => (store.actions.fireUlt(slot), true)) === true,
    on: (event, cb) => store.events.on(event, cb),
    mock: false,
  };
}

// --- Lab mock ---------------------------------------------------------------

export interface UltLabParams {
  loadout: (EmplacementTypeId | null)[];
  /** Starting charge of every slot, 0..1. */
  charge: number;
  /** Seconds from empty to full in the lab. */
  chargeS: number;
  /** Fire this type on load (and again every `loop` s when loop > 0). */
  fire: EmplacementTypeId | null;
  loop: number;
  /** Lodes the mock Piercer reports. */
  lodes: number;
}

const DEFAULT_LAB_RING: EmplacementTypeId[] = [
  'gatling',
  'railgun',
  'orbital',
  'smelter',
  'beacon',
  'tesla',
];

const isType = (t: string | null): t is EmplacementTypeId =>
  t !== null && (EMPLACEMENT_TYPES as readonly string[]).includes(t);

const num = (q: URLSearchParams, k: string, d: number, lo: number, hi: number) => {
  const v = Number(q.get(k));
  return q.has(k) && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d;
};

/**
 * ?debug&lab=ults: ring=a,b,-,c (default the six types; up to 7 slots),
 * charge=0..1 (start, default 1), chargeS=N (lab recharge, default 6),
 * fire=type (fire it on load), loop=N (refire every N s), lodes=N (Piercer).
 */
export function ultLabParams(search: string): UltLabParams | null {
  const q = new URLSearchParams(search);
  if (!q.has('debug') || q.get('lab') !== 'ults') return null;
  const ring = q.get('ring');
  const loadout = ring
    ? ring
        .split(',')
        .slice(0, 7)
        .map((t) => (isType(t) ? t : null))
    : [...DEFAULT_LAB_RING];
  const f = q.get('fire');
  return {
    loadout,
    charge: num(q, 'charge', 1, 0, 1),
    chargeS: num(q, 'chargeS', 6, 0.5, 3600),
    fire: isType(f) ? f : null,
    loop: num(q, 'loop', 0, 0, 600),
    lodes: num(q, 'lodes', 10, 0, 50),
  };
}

export interface MockUltSource extends UltSource {
  step(dtS: number): void;
}

export function createMockUlts(content: Content, p: UltLabParams): MockUltSource {
  const listeners = new Map<UltEventName, Set<(x: never) => void>>();
  const emit = <E extends UltEventName>(e: E, payload: GameEvents[E]) =>
    listeners.get(e)?.forEach((cb) => (cb as Listener<E>)(payload));
  // fire=type starts that slot full so the lab can fire it on load.
  const charge = signal(p.loadout.map((t) => (t ? (t === p.fire ? 1 : p.charge) : 0)));
  const left = signal<Partial<Record<EmplacementTypeId, { leftS: number; durationS: number }>>>({});
  let breakIn = 0;
  let loopIn = p.loop;

  const slots = computed<UltSlot[]>(() =>
    p.loadout.flatMap((type, slot) => {
      if (!type) return [];
      const c = charge.value[slot] ?? 0;
      return [{ slot, type, charge: c, ready: c >= 1, inS: (1 - c) * p.chargeS }];
    }),
  );

  const fire = (slot: number): boolean => {
    const type = p.loadout[slot];
    const def = type ? ultDef(content, type) : null;
    if (!type || !def || (charge.peek()[slot] ?? 0) < 1) return false;
    const next = [...charge.peek()];
    next[slot] = 0;
    const e = def.effect;
    if (e.kind === 'overdrive')
      next.forEach((c, i) => {
        if (i !== slot && p.loadout[i]) next[i] = Math.min(1, c + e.fill);
      });
    charge.value = next;
    const durationS = 'durationS' in e ? e.durationS : 0;
    if (durationS > 0) left.value = { ...left.peek(), [type]: { leftS: durationS, durationS } };
    emit('ult.fire', {
      slot,
      type,
      durationS,
      lodes: e.kind === 'piercer' ? p.lodes : e.kind === 'starfall' ? 1 : 0,
      bossWon: e.kind === 'starfall',
      colossus: 0,
    });
    return true;
  };

  const src: MockUltSource = {
    slots,
    ringSize: signal(Math.max(6, p.loadout.length)),
    active: computed(() =>
      Object.entries(left.value).map(([type, v]) => ({
        type: type as EmplacementTypeId,
        leftS: v.leftS,
        durationS: v.durationS,
      })),
    ),
    fire,
    on(event, cb) {
      let set = listeners.get(event);
      if (!set) listeners.set(event, (set = new Set()));
      set.add(cb);
      return () => set.delete(cb);
    },
    mock: true,
    step(dt) {
      const before = charge.peek();
      const after = before.map((c, i) => (p.loadout[i] ? Math.min(1, c + dt / p.chargeS) : 0));
      charge.value = after;
      after.forEach((c, i) => {
        const type = p.loadout[i];
        if (type && c >= 1 && (before[i] ?? 0) < 1) emit('ult.ready', { slot: i, type });
      });
      const l = { ...left.peek() };
      let changed = false;
      for (const [type, v] of Object.entries(l)) {
        changed = true;
        const leftS = v.leftS - dt;
        if (leftS <= 0) {
          delete l[type as EmplacementTypeId];
          emit('ult.end', { type: type as EmplacementTypeId });
        } else l[type as EmplacementTypeId] = { ...v, leftS };
      }
      if (changed) left.value = l;
      // Lodes keep breaking under the lab so Gold Rush has something to pay out.
      breakIn -= dt;
      if (breakIn <= 0) {
        breakIn = l.smelter ? 0.6 : 1.5;
        emit('lode.break', { depth: 1 } as GameEvents['lode.break']);
      }
      if (p.fire && p.loop > 0) {
        loopIn -= dt;
        if (loopIn <= 0) {
          loopIn = p.loop;
          const slot = p.loadout.indexOf(p.fire);
          if (slot >= 0) {
            const c = [...charge.peek()];
            c[slot] = 1;
            charge.value = c;
            fire(slot);
          }
        }
      }
    },
  };
  return src;
}
