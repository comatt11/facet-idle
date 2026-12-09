import { describe, expect, it } from 'vitest';
import type { GemDef, Rarity } from '@facet/content';
import type { OpenResult } from '@facet/engine';
import type { Effect, MachineOptions, RevealEvent, RevealState } from './revealMachine';
import { initialState, revealOrder, step, summarize } from './revealMachine';
import { gemById, mockOpen, mockOpenMany, MOCK_GEMS } from './mock';

const opts = (o: Partial<MachineOptions> = {}): MachineOptions => ({
  resolveGem: gemById,
  speed: 1,
  reducedMotion: false,
  ...o,
});

const gemOf = (r: Rarity): GemDef => MOCK_GEMS.find((g) => g.rarity === r)!;

const packOf = (...rarities: Rarity[]): OpenResult => ({
  tier: 'royal',
  cards: rarities.map((r) => ({
    gemId: gemOf(r).id,
    isNew: true,
    starsAfter: 0,
    shards: 0,
    dust: 0,
    forced: false,
  })),
  newGems: rarities.length,
  starsGained: 0,
  shards: 0,
  keysDropped: 0,
  setsCompleted: [],
});

/** Drive the machine with timers until it reaches summary; collect all effects. */
function runToEnd(result: OpenResult, o = opts()) {
  let s: RevealState = initialState();
  const all: Effect[] = [];
  const phases: string[] = [];
  const send = (e: RevealEvent) => {
    const r = step(s, e, o);
    s = r.state;
    all.push(...r.effects);
    phases.push(
      s.phase.kind + (s.phase.kind === 'reveal' ? `:${s.phase.index}:${s.phase.stage}` : ''),
    );
  };
  send({ type: 'open', result, mode: 'tap' });
  for (let i = 0; i < 200 && s.phase.kind !== 'summary'; i++) send({ type: 'timer' });
  return { s, all, phases };
}

const waits = (fx: Effect[]) =>
  fx
    .filter((e): e is Extract<Effect, { type: 'wait' }> => e.type === 'wait')
    .reduce((t, e) => t + e.ms, 0);
const emitted = (fx: Effect[]) =>
  fx.filter((e): e is Extract<Effect, { type: 'emit' }> => e.type === 'emit').map((e) => e.event);

describe('reveal machine', () => {
  it('walks idle → tell → tear → fan → reveal → summary', () => {
    const { s, phases } = runToEnd(packOf('common', 'uncommon', 'rare'));
    expect(phases[0]).toBe('tell');
    expect(phases[1]).toBe('tear');
    expect(phases[2]).toBe('fan');
    expect(phases).toContain('reveal:0:flip');
    expect(phases).toContain('reveal:2:land');
    expect(s.phase.kind).toBe('summary');
    expect(s.cards.every((c) => c.revealed)).toBe(true);
  });

  it('emits sound/haptic hooks in order for every card', () => {
    const { all } = runToEnd(packOf('common', 'epic'));
    const ev = emitted(all);
    expect(ev).toEqual([
      'pack.tell.epic',
      'pack.tear',
      'card.flip',
      'card.reveal.common',
      'card.new',
      'card.flip',
      'card.reveal.epic',
      'card.new',
    ]);
  });

  it('always reveals Mythic last regardless of slot', () => {
    const cards = initialState();
    void cards;
    const { phases } = runToEnd(packOf('mythic', 'common', 'rare'));
    const reveals = phases.filter((p) => p.endsWith(':land')).map((p) => Number(p.split(':')[1]));
    expect(reveals).toEqual([1, 2, 0]);
  });

  it('revealOrder keeps slot order for non-mythic', () => {
    const r = step(
      initialState(),
      { type: 'open', result: packOf('rare', 'mythic', 'common'), mode: 'tap' },
      opts(),
    );
    expect(revealOrder(r.state.cards)).toEqual([0, 2, 1]);
  });

  it('runs about 3 s for a Rough pack and ≤ 8 s for a Royal pack with a Mythic', () => {
    const rough = runToEnd(mockOpen('rough', { seed: 3 }));
    expect(waits(rough.all)).toBeGreaterThan(1500);
    expect(waits(rough.all)).toBeLessThan(3500);
    const royal = runToEnd(packOf('common', 'uncommon', 'rare', 'epic', 'legendary', 'mythic'));
    expect(waits(royal.all)).toBeLessThanOrEqual(8000);
    expect(waits(royal.all)).toBeGreaterThan(5000);
  });

  it('Legendary gets slow-mo charge, flash and 90 particles; Mythic gets blackout and 200', () => {
    const { all } = runToEnd(packOf('legendary', 'mythic'));
    expect(all.some((e) => e.type === 'flash')).toBe(true);
    expect(all.some((e) => e.type === 'blackout')).toBe(true);
    const counts = all
      .filter((e) => e.type === 'particles')
      .map((e) => (e as { count: number }).count);
    expect(counts).toContain(90);
    expect(counts).toContain(200);
  });

  it('shake scales with rarity: Epic 6 px for 260 ms, Mythic hardest', () => {
    const { all } = runToEnd(packOf('epic'));
    expect(all).toContainEqual({ type: 'shake', px: 6, ms: 260 });
    const big = runToEnd(packOf('rare', 'legendary', 'mythic')).all.filter(
      (e): e is Extract<Effect, { type: 'shake' }> => e.type === 'shake',
    );
    expect(big.map((e) => e.px)).toEqual([2, 9, 14]);
  });

  it('anticipation charge scales with the best rarity; every card reports its landing', () => {
    const common = runToEnd(packOf('common', 'common'));
    const mythic = runToEnd(packOf('common', 'mythic'));
    const charge = (fx: Effect[]) =>
      fx.find((e): e is Extract<Effect, { type: 'charge' }> => e.type === 'charge')!;
    expect(charge(common.all).best).toBe('common');
    expect(charge(mythic.all).best).toBe('mythic');
    expect(charge(mythic.all).ms).toBeGreaterThan(charge(common.all).ms);
    expect(mythic.all.filter((e) => e.type === 'land')).toHaveLength(2);
  });

  it('reduced motion: no shake, slow-mo, particles, blackout; events still fire', () => {
    const { all } = runToEnd(packOf('epic', 'legendary', 'mythic'), opts({ reducedMotion: true }));
    expect(
      all.some((e) => ['shake', 'particles', 'blackout', 'flash', 'charge'].includes(e.type)),
    ).toBe(false);
    expect(emitted(all)).toContain('card.reveal.mythic');
    expect(waits(all)).toBeLessThan(4000);
  });

  it('Quick Tear speed shortens every wait', () => {
    const r = packOf('common', 'rare', 'legendary');
    expect(waits(runToEnd(r, opts({ speed: 2 })).all)).toBeLessThan(waits(runToEnd(r).all) * 0.55);
  });

  it('skip jumps to summary with all cards revealed', () => {
    let { state } = step(
      initialState(),
      { type: 'open', result: packOf('rare', 'epic'), mode: 'tap' },
      opts(),
    );
    ({ state } = step(state, { type: 'skip' }, opts()));
    expect(state.phase.kind).toBe('summary');
    expect(state.cards.every((c) => c.revealed)).toBe(true);
  });

  it('tap advances one stage at a time and jumps past the intro', () => {
    let { state } = step(
      initialState(),
      { type: 'open', result: packOf('common', 'common'), mode: 'tap' },
      opts(),
    );
    ({ state } = step(state, { type: 'tap' }, opts()));
    expect(state.phase).toEqual({ kind: 'reveal', index: 0, stage: 'flip' });
    ({ state } = step(state, { type: 'tap' }, opts()));
    expect(state.phase).toEqual({ kind: 'reveal', index: 0, stage: 'land' });
    ({ state } = step(state, { type: 'tap' }, opts()));
    expect(state.phase).toMatchObject({ index: 1 });
  });

  it('hold uses the long tell', () => {
    const tap = step(
      initialState(),
      { type: 'open', result: packOf('common'), mode: 'tap' },
      opts(),
    );
    const hold = step(
      initialState(),
      { type: 'open', result: packOf('common'), mode: 'hold' },
      opts(),
    );
    expect(waits(hold.effects)).toBeGreaterThan(waits(tap.effects));
  });

  it('bulk sorts highest rarity first and only sounds Legendary/Mythic', () => {
    const results = mockOpenMany('royal', 10, { seed: 42, forceBest: 'legendary' });
    const { state, effects } = step(initialState(), { type: 'openMany', results }, opts());
    expect(state.phase.kind).toBe('bulk');
    const idx = state.bulkCards.map((c) =>
      ['common', 'uncommon', 'rare', 'epic', 'legendary', 'mythic'].indexOf(c.gem.rarity),
    );
    expect([...idx].sort((a, b) => b - a)).toEqual(idx);
    const reveals = emitted(effects).filter((e) => e.startsWith('card.reveal.'));
    expect(reveals.length).toBeGreaterThan(0);
    expect(reveals.every((e) => e === 'card.reveal.legendary' || e === 'card.reveal.mythic')).toBe(
      true,
    );
    expect(effects.some((e) => e.type === 'shake')).toBe(false);
    expect(summarize(step(state, { type: 'timer' }, opts()).state).packs).toBe(10);
  });

  it('duplicate past star cap shatters and emits card.shatter', () => {
    const r = packOf('rare');
    r.cards[0] = { ...r.cards[0]!, isNew: false, starsAfter: 5, shards: 10 };
    const { all, s } = runToEnd(r);
    expect(emitted(all)).toContain('card.shatter');
    expect(emitted(all)).not.toContain('card.new');
    expect(s.cards[0]!.card.shards).toBe(10);
  });
});

describe('mock openPack', () => {
  it('is deterministic per seed and respects pack sizes', () => {
    expect(mockOpen('brilliant', { seed: 9 })).toEqual(mockOpen('brilliant', { seed: 9 }));
    expect(mockOpen('rough', { seed: 1 }).cards).toHaveLength(3);
    expect(mockOpen('royal', { seed: 1 }).cards).toHaveLength(6);
  });
  it('forceBest guarantees that rarity', () => {
    const r = mockOpen('rough', { seed: 5, forceBest: 'mythic' });
    expect(r.cards.some((c) => gemById(c.gemId).rarity === 'mythic')).toBe(true);
  });
});
