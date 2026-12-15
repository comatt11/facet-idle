import { act, cleanup, fireEvent, render } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CONTENT, realmOfFamily } from '@facet/content';
import type { AttuneResult, GameState, OpenResult, PackSource } from '@facet/engine';
import { createInitialState, createStore, fixtureRealmContent } from '@facet/engine';
import { openPacksRequest } from '../commissions/nav';
import { resetBanners } from '../components/Banners';
import { StoreProvider } from '../store-context';
import { AttuneLayer } from './AttuneLayer';
import { AttunePackBanner, attunePackRealm } from './AttunePackBanner';
import { ATTUNE_TIMING } from './AttuneSequence';
import { attuneLabParams, labResult, realmGems, surfaceGems } from './look';
import { SIGIL_TIMING } from './SigilMoment';
import { attuneShow, resetAttuneLayer } from './state';

const result = (over: Partial<AttuneResult> = {}): AttuneResult => ({
  realm: 'fire',
  from: null,
  essence: 3,
  prismsReset: 60,
  packs: [{ tier: 'elemental', seal: null, family: null, source: 'attune' }],
  firstVisit: true,
  ...over,
});

const mount = (patch: (s: GameState) => void = () => {}) => {
  const initial = createInitialState({ now: 0, seed: 2 });
  patch(initial);
  const store = createStore({ content: CONTENT, initial, now: () => 0 });
  const r = render(
    <StoreProvider value={store}>
      <AttuneLayer />
    </StoreProvider>,
  );
  /** What store.attune emits, in order, in one tick. */
  const attune = (res = result()) =>
    act(() => {
      store.events.emit('attune.start', { realm: res.realm, from: res.from });
      store.events.emit('attune.done', res);
    });
  return { store, attune, ...r };
};

const advance = (ms: number) => act(() => void vi.advanceTimersByTime(ms));

describe('Attune sequence', () => {
  beforeEach(() => {
    resetAttuneLayer();
    resetBanners();
    openPacksRequest.value = false;
    vi.useFakeTimers();
  });
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it('plays gather, drop, shift, land, ready on attune.start / attune.done', async () => {
    const { attune, getByTestId } = mount();
    await attune();
    const seq = () => getByTestId('attune-sequence');
    expect(seq().dataset.phase).toBe('gather');
    expect(seq().dataset.realm).toBe('fire');
    expect((getByTestId('attune-continue') as HTMLButtonElement).disabled).toBe(true);
    await advance(ATTUNE_TIMING.drop);
    expect(seq().dataset.phase).toBe('drop');
    await advance(ATTUNE_TIMING.shift - ATTUNE_TIMING.drop);
    expect(seq().dataset.phase).toBe('shift');
    expect(getByTestId('attune-title').textContent).toContain('Fire');
    expect(getByTestId('attune-rule').textContent).toContain('Burn');
    await advance(ATTUNE_TIMING.land - ATTUNE_TIMING.shift);
    expect(seq().dataset.phase).toBe('land');
    expect(getByTestId('attune-pack')).toBeTruthy();
    expect(getByTestId('attune-essence').textContent).toBe('+3 Essence');
    expect(getByTestId('attune-note').textContent).toContain('Fire gems now drop');
    await advance(ATTUNE_TIMING.ready - ATTUNE_TIMING.land);
    expect(seq().dataset.phase).toBe('ready');
    expect(ATTUNE_TIMING.ready).toBeGreaterThanOrEqual(4000);
    expect(ATTUNE_TIMING.ready).toBeLessThanOrEqual(6000);
  });

  it('Skip (or a tap) jumps to ready; Open Elemental pack heads to Packs', async () => {
    const { attune, getByTestId, queryByTestId } = mount();
    await attune();
    fireEvent.click(getByTestId('attune-skip'));
    expect(getByTestId('attune-sequence').dataset.phase).toBe('ready');
    expect(queryByTestId('attune-skip')).toBeNull();
    fireEvent.click(getByTestId('attune-open'));
    expect(queryByTestId('attune-sequence')).toBeNull();
    expect(openPacksRequest.value).toBe(true);
  });

  it('a tap on the backdrop skips too', async () => {
    const { attune, getByTestId } = mount();
    await attune();
    fireEvent.click(getByTestId('attune-sequence'));
    expect(getByTestId('attune-sequence').dataset.phase).toBe('ready');
  });

  it('no pack: one Continue button; a return visit says so', async () => {
    const { attune, getByTestId, queryByTestId } = mount();
    await attune(result({ realm: 'ice', from: 'fire', packs: [], firstVisit: false, essence: 0 }));
    fireEvent.click(getByTestId('attune-skip'));
    expect(queryByTestId('attune-open')).toBeNull();
    expect(queryByTestId('attune-essence')).toBeNull();
    expect(getByTestId('attune-note').textContent).toContain('Back in Ice');
    fireEvent.click(getByTestId('attune-continue'));
    expect(queryByTestId('attune-sequence')).toBeNull();
    expect(openPacksRequest.value).toBe(false);
  });

  it('attune.done fills the running sequence without restarting it', async () => {
    const { store, getByTestId } = mount();
    await act(() => store.events.emit('attune.start', { realm: 'water', from: null }));
    const id = attuneShow.value!.id;
    await advance(ATTUNE_TIMING.drop + 10);
    await act(() => store.events.emit('attune.done', result({ realm: 'water' })));
    expect(attuneShow.value!.id).toBe(id);
    expect(attuneShow.value!.result).not.toBeNull();
    expect(getByTestId('attune-sequence').dataset.phase).toBe('drop');
  });

  it('reduced motion: straight to ready (cross-fade only)', async () => {
    const { attune, getByTestId } = mount((s) => (s.settings.reducedMotion = true));
    await attune();
    const seq = getByTestId('attune-sequence');
    expect(seq.dataset.phase).toBe('ready');
    expect(seq.classList.contains('attune--still')).toBe(true);
    expect((getByTestId('attune-open') as HTMLButtonElement).disabled).toBe(false);
  });
});

describe('Sigil moment', () => {
  beforeEach(() => {
    resetAttuneLayer();
    resetBanners();
    vi.useFakeTimers();
  });
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it('waits for the Attune sequence, then drops, slams and collects', async () => {
    const { store, attune, getByTestId, queryByTestId } = mount();
    await attune();
    await act(() => store.events.emit('sigil.earned', { realm: 'nature', essence: 1 }));
    expect(queryByTestId('sigil-moment')).toBeNull();
    fireEvent.click(getByTestId('attune-skip'));
    fireEvent.click(getByTestId('attune-continue'));
    const m = () => getByTestId('sigil-moment');
    expect(m().dataset.realm).toBe('nature');
    expect(m().dataset.phase).toBe('drop');
    await advance(SIGIL_TIMING.slam);
    expect(m().dataset.phase).toBe('slam');
    await advance(SIGIL_TIMING.ready - SIGIL_TIMING.slam);
    expect(getByTestId('sigil-line').textContent).toContain(
      'Growth now works at 25% in every realm',
    );
    expect(getByTestId('sigil-essence').textContent).toBe('+1 Essence');
    fireEvent.click(getByTestId('sigil-collect'));
    expect(queryByTestId('sigil-moment')).toBeNull();
  });

  it('one moment per realm, in order', async () => {
    const { store, getByTestId, queryByTestId } = mount((s) => (s.settings.reducedMotion = true));
    await act(() => {
      store.events.emit('sigil.earned', { realm: 'sand', essence: 1 });
      store.events.emit('sigil.earned', { realm: 'sand', essence: 1 });
      store.events.emit('sigil.earned', { realm: 'metal', essence: 1 });
    });
    expect(getByTestId('sigil-moment').dataset.realm).toBe('sand');
    fireEvent.click(getByTestId('sigil-collect'));
    expect(getByTestId('sigil-moment').dataset.realm).toBe('metal');
    fireEvent.click(getByTestId('sigil-collect'));
    expect(queryByTestId('sigil-moment')).toBeNull();
  });
});

describe('Attune pack ribbon (opening hook)', () => {
  afterEach(cleanup);
  const content = fixtureRealmContent(CONTENT);
  // A Rime gem id from whichever catalogue is loaded (E1's real one or the fixture).
  const rime = content.gems.find((g) => g.family === 'rime')!.id;
  const open = (source: PackSource, gemId: string): OpenResult => ({
    tier: 'elemental',
    source,
    cards: [{ gemId, isNew: true, starsAfter: 1, shards: 0, dust: 0, forced: false }],
    newGems: 1,
    starsGained: 0,
    shards: 0,
    keysDropped: 0,
    setsCompleted: [],
  });

  it('names the realm from the cards, only for the Attune pack', () => {
    expect(attunePackRealm(content, open('attune', rime), null)).toBe('ice');
    expect(attunePackRealm(content, open('attune', 'nope'), 'sand')).toBe('sand');
    expect(attunePackRealm(content, open('bought', rime), 'ice')).toBeNull();
    expect(attunePackRealm(content, null, 'ice')).toBeNull();
  });

  it('renders the ribbon while the pack opens', () => {
    const initial = createInitialState({ now: 0, seed: 2 });
    initial.realm.current = 'metal';
    const store = createStore({ content: CONTENT, initial, now: () => 0 });
    const { getByTestId, queryByTestId, rerender } = render(
      <StoreProvider value={store}>
        <AttunePackBanner result={open('attune', 'x')} active />
      </StoreProvider>,
    );
    expect(getByTestId('attune-pack-banner').textContent).toContain('First Metal pack');
    rerender(
      <StoreProvider value={store}>
        <AttunePackBanner result={open('attune', 'x')} active={false} />
      </StoreProvider>,
    );
    expect(queryByTestId('attune-pack-banner')).toBeNull();
  });
});

describe('look and lab', () => {
  it('surface swirl spreads over families; realm bloom falls back to placeholders', () => {
    const swirl = surfaceGems(CONTENT, null);
    expect(swirl).toHaveLength(12);
    expect(new Set(swirl.map((g) => g.family)).size).toBeGreaterThanOrEqual(6);
    const bloom = realmGems(CONTENT, 'water');
    expect(bloom).toHaveLength(6);
    expect(bloom.every((g) => realmOfFamily(g.family) === 'water')).toBe(true);
    expect(bloom.at(-1)!.rarity).toBe('mythic');
  });

  it('parses ?debug&lab=attune', () => {
    expect(attuneLabParams('?lab=attune')).toBeNull();
    const p = attuneLabParams('?debug&lab=attune&realm=ice&from=fire&essence=5&pack=0&first=0')!;
    expect(p).toMatchObject({ realm: 'ice', from: 'fire', essence: 5, pack: false });
    expect(labResult(p)).toMatchObject({ realm: 'ice', packs: [], firstVisit: false });
    expect(attuneLabParams('?debug&lab=attune&realm=lava&sigil=sand')).toMatchObject({
      realm: 'fire',
      sigil: 'sand',
    });
  });
});
