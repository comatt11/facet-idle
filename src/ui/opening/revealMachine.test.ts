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

  it('deals the cards one by one out of the pack, 60 ms apart (Quick Tear shortens it)', () => {
    const deal = (fx: Effect[]) =>
      fx.find((e): e is Extract<Effect, { type: 'deal' }> => e.type === 'deal')!;
    const r = packOf('common', 'common', 'rare', 'rare');
    expect(deal(runToEnd(r).all)).toEqual({ type: 'deal', count: 4, staggerMs: 60 });
    expect(deal(runToEnd(r, opts({ speed: 2 })).all).staggerMs).toBe(30);
    expect(runToEnd(r, opts({ reducedMotion: true })).all.some((e) => e.type === 'deal')).toBe(
      false,
    );
  });

  it('builds up before an Epic, Legendary or Mythic flip and nothing below', () => {
    const { all } = runToEnd(packOf('common', 'rare', 'epic', 'legendary', 'mythic'));
    const ant = all.filter(
      (e): e is Extract<Effect, { type: 'anticipate' }> => e.type === 'anticipate',
    );
    expect(ant.map((e) => e.rarity)).toEqual(['epic', 'legendary', 'mythic']);
    expect(ant.map((e) => e.cardIndex)).toEqual([2, 3, 4]);
    // The pause grows with rarity and equals the wait that follows it.
    expect(ant[0]!.ms).toBeLessThan(ant[1]!.ms);
    expect(ant[1]!.ms).toBeLessThanOrEqual(ant[2]!.ms);
    const i = all.indexOf(ant[1]!);
    expect(all[i + 1]).toEqual({ type: 'wait', ms: ant[1]!.ms });
  });

  it('reduced motion: no shake, slow-mo, particles, blackout; events still fire', () => {
    const { all } = runToEnd(packOf('epic', 'legendary', 'mythic'), opts({ reducedMotion: true }));
    expect(
      all.some((e) =>
        ['shake', 'particles', 'blackout', 'flash', 'charge', 'deal', 'anticipate'].includes(
          e.type,
        ),
      ),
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

describe('sealed packs and rerolls (X4)', () => {
  const sealed = (seal: NonNullable<OpenResult['seal']>, ...rarities: Rarity[]): OpenResult => ({
    ...packOf(...rarities),
    seal,
  });

  it('cracks the seal first (300 ms, seal.crack) then runs the normal tell', () => {
    const { all, phases } = runToEnd(sealed('gilded', 'common', 'rare'));
    expect(phases[0]).toBe('seal');
    expect(phases[1]).toBe('tell');
    expect(emitted(all)[0]).toBe('seal.crack');
    expect(all[1]).toEqual({ type: 'wait', ms: 300 });
    expect(emitted(all)).toContain('pack.tell.rare');
  });

  it('a sealed Heavy Royal with a Mythic stays under 9 s; unsealed Royal stays <= 8 s', () => {
    const heavy = runToEnd(
      sealed('heavy', 'common', 'common', 'uncommon', 'rare', 'epic', 'legendary', 'mythic'),
    );
    expect(waits(heavy.all)).toBeLessThan(9000);
    const plain = runToEnd(packOf('common', 'uncommon', 'rare', 'epic', 'legendary', 'mythic'));
    expect(waits(plain.all)).toBeLessThanOrEqual(8000);
  });

  it('Heavy thuds on the tear and Family tints the burst; reduced motion skips both', () => {
    const heavy = runToEnd(sealed('heavy', 'common')).all;
    expect(heavy).toContainEqual({ type: 'shake', px: 4, ms: 180 });
    const fam = runToEnd(sealed('family', 'rare')).all;
    expect(fam.some((e) => e.type === 'tint')).toBe(true);
    const rm = runToEnd(sealed('heavy', 'common'), opts({ reducedMotion: true })).all;
    expect(rm.some((e) => e.type === 'shake')).toBe(false);
    expect(emitted(rm)).toContain('seal.crack');
  });

  it('tap during the seal jumps to the first flip', () => {
    let s = step(
      initialState(),
      { type: 'open', result: sealed('twin', 'rare'), mode: 'tap' },
      opts(),
    ).state;
    expect(s.phase.kind).toBe('seal');
    s = step(s, { type: 'tap' }, opts()).state;
    expect(s.phase.kind).toBe('reveal');
  });

  it('reroll re-reveals one card from the summary and returns to the summary', () => {
    const first = packOf('common', 'rare');
    const { s } = runToEnd(first);
    const rerolled: OpenResult = {
      ...first,
      cards: [first.cards[0]!, { ...first.cards[1]!, gemId: gemOf('legendary').id }],
    };
    let st = step(s, { type: 'reroll', index: 1, result: rerolled }, opts());
    expect(st.state.phase).toEqual({ kind: 'reveal', index: 1, stage: 'pre' });
    expect(st.state.cards[1]!.revealed).toBe(false);
    expect(st.state.cards[1]!.gem.rarity).toBe('legendary');
    const fx: Effect[] = [...st.effects];
    for (let i = 0; i < 10 && st.state.phase.kind !== 'summary'; i++) {
      st = step(st.state, { type: 'timer' }, opts());
      fx.push(...st.effects);
    }
    expect(st.state.phase.kind).toBe('summary');
    expect(st.state.rerolling).toBeNull();
    expect(emitted(fx)).toContain('card.reveal.legendary');
    expect(emitted(fx).filter((e) => e === 'card.flip')).toHaveLength(1);
    // Ignored outside the summary.
    const idle = step(initialState(), { type: 'reroll', index: 0, result: rerolled }, opts());
    expect(idle.state.phase.kind).toBe('idle');
  });
});
