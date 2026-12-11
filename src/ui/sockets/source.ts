/**
 * Where the socket strip gets its data: the store (Derived.battery.sockets and
 * store.actions.setSocket), or a lab mock built from turretFixtureState that
 * applies the same rules locally and never touches the save. The strip and the
 * picker only see this interface.
 */
import { computed, signal, type ReadonlySignal } from '@preact/signals';
import type {
  Content,
  Family,
  FocusEffect,
  FocusElementDef,
  GemDef,
  GemId,
  Rarity,
} from '@facet/content';
import { FAMILIES, FOCUS_SOCKET_COUNT, FOCUS_SOCKET_UNLOCKS, RARITIES } from '@facet/content';
import type {
  GameEvents,
  GameState,
  GameStore,
  SocketView,
  TurretFixturePreset,
} from '@facet/engine';
import {
  createEmitter,
  socketPoints,
  socketUnlockMet,
  socketView,
  TURRET_FIXTURE_PRESETS,
  turretFixtureState,
} from '@facet/engine';
import { dispatch } from '../dispatch';

export type SocketSetEvent = GameEvents['socket.set'];

export interface SocketSource {
  state: ReadonlySignal<GameState>;
  sockets: ReadonlySignal<SocketView[]>;
  content: Content;
  /** Socket a gem, or empty the socket (null). False when refused. */
  set(slot: number, gemId: GemId | null): boolean;
  onSet(cb: (e: SocketSetEvent) => void): () => void;
  onOpen(cb: (e: GameEvents['socket.open']) => void): () => void;
}

export function storeSocketSource(store: GameStore): SocketSource {
  return {
    state: store.state,
    sockets: computed(() => store.derived.battery.value.sockets),
    content: store.content,
    set: (slot, gemId) => dispatch(() => (store.actions.setSocket(slot, gemId), true)) === true,
    onSet: (cb) => store.events.on('socket.set', cb),
    onOpen: (cb) => store.events.on('socket.open', cb),
  };
}

// --- Picker data ----------------------------------------------------------------

export interface PickerGem {
  gem: GemDef;
  points: number;
  stars: number;
  radiant: boolean;
  /** Socketed in the slot being picked for. */
  current: boolean;
}

export interface PickerFamily {
  family: Family;
  element: FocusElementDef | undefined;
  /** Best first. */
  gems: PickerGem[];
}

export interface PickerList {
  families: PickerFamily[];
  /** Families held by another socket (not listed), with that socket's index. */
  taken: { family: Family; slot: number }[];
}

/**
 * Gems that can go in `slot`: owned family gems (no relics) whose family is
 * not in another socket. Grouped by family (the socketed gem's family first, then
 * family order), best points first.
 */
export function eligibleGems(s: Readonly<GameState>, content: Content, slot: number): PickerList {
  const gemsById = new Map(content.gems.map((g) => [g.id, g]));
  const taken: { family: Family; slot: number }[] = [];
  s.sockets.gems.forEach((id, i) => {
    if (i === slot || id === null) return;
    const f = gemsById.get(id)?.family;
    if (f) taken.push({ family: f, slot: i });
  });
  const blocked = new Set(taken.map((t) => t.family));
  const current = s.sockets.gems[slot] ?? null;
  const byFamily = new Map<Family, PickerGem[]>();
  for (const g of content.gems) {
    const entry = s.collection[g.id];
    if (!entry || g.family === null || blocked.has(g.family)) continue;
    const list = byFamily.get(g.family) ?? [];
    list.push({
      gem: g,
      points: socketPoints(g, entry),
      stars: entry.stars,
      radiant: entry.radiant,
      current: g.id === current,
    });
    byFamily.set(g.family, list);
  }
  const families: PickerFamily[] = [];
  const currentFamily = current ? gemsById.get(current)?.family : undefined;
  const order = currentFamily
    ? [currentFamily, ...FAMILIES.filter((f) => f !== currentFamily)]
    : FAMILIES;
  for (const f of order) {
    const gems = byFamily.get(f);
    if (!gems) continue;
    gems.sort(
      (a, b) =>
        b.points - a.points ||
        RARITIES.indexOf(b.gem.rarity) - RARITIES.indexOf(a.gem.rarity) ||
        a.gem.name.localeCompare(b.gem.name),
    );
    families.push({ family: f, element: content.focusElements.find((e) => e.family === f), gems });
  }
  return { families, taken };
}

// --- Copy -------------------------------------------------------------------------

/** Points to one decimal, no trailing ".0". */
export const formatPoints = (n: number): string => `${Math.round(n * 10) / 10}`;

const pctText = (f: number): string =>
  `${f >= 0.1 ? Math.round(f * 100) : Math.round(f * 1000) / 10}%`;

/** What an element does at `points`, in a few words. */
export function effectText(effect: FocusEffect, points: number): string {
  const v = effect.perPoint * points;
  switch (effect.kind) {
    case 'tapDamage':
      return `+${pctText(v)} tap damage`;
    case 'offlineDamage':
      return `+${pctText(v)} away damage`;
    case 'geodeWeight':
      return `+${Math.round(v * 1000) / 10} Geode weight`;
    case 'critDamage':
      return `+${pctText(v)} crit damage`;
    case 'bossTime':
      return `+${Math.round(v * 10) / 10} s boss timer`;
    case 'volleyDamage':
      return `+${pctText(v)} Volley damage`;
    // Elemental Realms (E3 may reword).
    case 'burnDamage':
      return `+${pctText(v)} Burn damage`;
    case 'carryDamage':
      return `+${pctText(v)} carried damage`;
    case 'bossHp':
      return `-${pctText(v)} boss HP`;
    case 'seedChance':
      return `+${pctText(v)} Seed chance`;
    case 'erosionRate':
      return `+${pctText(v)} Erosion`;
    case 'chevronDamage':
      return `+${pctText(v)} chevron damage`;
  }
}

export const familyName = (f: Family): string => f.charAt(0).toUpperCase() + f.slice(1);

export const RARITY_NAME: Readonly<Record<Rarity, string>> = {
  common: 'Common',
  uncommon: 'Uncommon',
  rare: 'Rare',
  epic: 'Epic',
  legendary: 'Legendary',
  mythic: 'Mythic',
};

export function unlockText(v: SocketView, s: Readonly<GameState>): { goal: string; now: string } {
  return v.unlock.kind === 'depthRecord'
    ? { goal: `Reach depth ${v.unlock.depth}`, now: `${s.records.bestDepth}/${v.unlock.depth}` }
    : {
        goal: `Refine ${v.unlock.count} time${v.unlock.count === 1 ? '' : 's'}`,
        now: `${s.refines}/${v.unlock.count}`,
      };
}

// --- Lab mock -----------------------------------------------------------------

export interface SocketLabParams {
  preset: TurretFixturePreset;
  sockets: Family[] | null;
  open: number | null;
  depth: number | null;
  refines: number | null;
  upTo: Rarity;
}

/**
 * ?debug&lab=sockets: preset=early|mid|maxed, sockets=ember,storm|none,
 * open=0..3, depth=N (best depth), refines=N, upto=common..mythic (owned gems).
 */
export function socketLabParams(search: string): SocketLabParams | null {
  const q = new URLSearchParams(search);
  if (!q.has('debug') || q.get('lab') !== 'sockets') return null;
  const preset = q.get('preset') ?? 'mid';
  const raw = q.get('sockets');
  const num = (k: string, max: number): number | null => {
    const v = Number(q.get(k));
    return q.has(k) && Number.isFinite(v) ? Math.max(0, Math.min(max, Math.floor(v))) : null;
  };
  const upTo = q.get('upto') ?? 'legendary';
  return {
    preset: (TURRET_FIXTURE_PRESETS as readonly string[]).includes(preset)
      ? (preset as TurretFixturePreset)
      : 'mid',
    sockets:
      raw === null
        ? null
        : raw
            .split(',')
            .filter((f): f is Family => (FAMILIES as readonly string[]).includes(f))
            .slice(0, FOCUS_SOCKET_COUNT),
    open: num('open', FOCUS_SOCKET_COUNT),
    depth: num('depth', 100_000),
    refines: num('refines', 1000),
    upTo: (RARITIES as readonly string[]).includes(upTo) ? (upTo as Rarity) : 'legendary',
  };
}

export interface MockSocketSource extends SocketSource {
  /** Stand-in for the engine opening the next socket (depth record / Refine met). */
  openNext(): void;
}

/** Lab stand-in for the T1 engine: same rules, local state, never saved. */
export function createMockSockets(content: Content, p: SocketLabParams): MockSocketSource {
  const s0 = turretFixtureState(content, {
    preset: p.preset,
    collectionUpTo: p.upTo,
    ...(p.sockets ? { sockets: p.sockets } : {}),
    ...(p.open !== null ? { socketsOpen: p.open } : {}),
  });
  if (p.depth !== null) s0.records = { ...s0.records, bestDepth: p.depth };
  if (p.refines !== null) s0.refines = p.refines;
  if (p.open === null && (p.depth !== null || p.refines !== null)) {
    // Open what the records meet, keep what the fixture opened.
    s0.sockets = {
      ...s0.sockets,
      open: s0.sockets.open.map((o, i) => o || socketUnlockMet(s0, FOCUS_SOCKET_UNLOCKS[i]!)),
    };
  }
  const state = signal<GameState>(s0);
  const events = createEmitter();
  const gems = new Map(content.gems.map((g) => [g.id, g]));

  return {
    state,
    sockets: computed(() => socketView(state.value, content)),
    content,
    onSet: (cb) => events.on('socket.set', cb),
    onOpen: (cb) => events.on('socket.open', cb),
    openNext() {
      const s = state.peek();
      const slot = s.sockets.open.indexOf(false);
      if (slot < 0) return;
      const open = [...s.sockets.open];
      open[slot] = true;
      state.value = { ...s, sockets: { ...s.sockets, open } };
      events.emit('socket.open', { slot });
    },
    set(slot, gemId) {
      const s = state.peek();
      if (slot < 0 || slot >= FOCUS_SOCKET_COUNT || !s.sockets.open[slot]) return false;
      const gem = gemId === null ? null : gems.get(gemId);
      if (gemId !== null) {
        if (!gem || gem.family === null || !s.collection[gem.id]) return false;
        if (s.sockets.gems.some((id, i) => i !== slot && id && gems.get(id)?.family === gem.family))
          return false;
      }
      const next = [...s.sockets.gems];
      next[slot] = gemId;
      const family = gem?.family ?? null;
      const reward =
        family && !s.sockets.rewarded.includes(family)
          ? [
              {
                tier: 'brilliant' as const,
                seal: 'family' as const,
                family,
                source: 'debug' as const,
              },
            ]
          : [];
      state.value = {
        ...s,
        sockets: {
          ...s.sockets,
          gems: next,
          rewarded: reward.length ? [...s.sockets.rewarded, family!] : s.sockets.rewarded,
        },
        packQueue: [...s.packQueue, ...reward],
      };
      events.emit('socket.set', { slot, gemId, family, reward });
      return true;
    },
  };
}
