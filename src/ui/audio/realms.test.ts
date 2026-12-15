import { describe, expect, it, vi } from 'vitest';
import { signal } from '@preact/signals-core';
import { CONTENT, ELEMENTAL_FAMILIES, REALM_FAMILIES, REALMS } from '@facet/content';
import type { GameEventName, GameState, LodeView } from '@facet/engine';
import { fixtureRealmContent, realmFixtureState } from '@facet/engine';
import { CLIPS, EVENT_CLIPS } from './clips';
import { HIT_CLIPS, REALM_CLIPS, STING_CLIPS } from './clips-realms';
import { SOCKET_CLIPS } from './clips-turrets';
import { ATTUNE_DROP_S, clipsForEvent, storeEventContext } from './event-variants';
import type { RuleSnapshot } from './realm-cues';
import {
  BURN_STEPS,
  RULE_CUES,
  RULE_CUE_CLIPS,
  ruleCues,
  ruleSnapshot,
  watchRealmCues,
} from './realm-cues';
import { clipDuration, renderClip } from './synth';
import { EVENT_HAPTICS, RULE_CUE_HAPTICS, hapticFor } from '../opening/useHaptics';

const SR = 8000;
const energy = (pcm: Float32Array) => pcm.reduce((a, s) => a + s * s, 0);
const REALM_EVENTS: GameEventName[] = [
  'attune.start',
  'attune.done',
  'sigil.earned',
  'seed.planted',
  'seed.ripe',
  'essence.perk',
];
const clips = (e: GameEventName, p: object, ctx = {}) =>
  clipsForEvent(e, p as never, ctx).map((x) => x.clip);

describe('realm clips', () => {
  it('every realm event has its own clip, not a stand-in', () => {
    const own = new Set(Object.keys(REALM_CLIPS));
    for (const e of REALM_EVENTS) expect(own.has(EVENT_CLIPS[e]), e).toBe(true);
  });

  it('render finite, audible PCM within level and the 2 s cap', () => {
    for (const [id, spec] of Object.entries(REALM_CLIPS)) {
      const pcm = renderClip(spec, SR);
      expect(pcm.every(Number.isFinite), id).toBe(true);
      expect(energy(pcm), id).toBeGreaterThan(0);
      expect(Math.max(...pcm.map(Math.abs)), id).toBeLessThanOrEqual(1);
      expect(clipDuration(spec), id).toBeLessThanOrEqual(2);
    }
  });

  it('each element has a distinct hit, sting and socket; hits are short', () => {
    for (const map of [HIT_CLIPS, STING_CLIPS])
      // Schema 8: one voice per realm, shared by its six families.
      expect(new Set(Object.values(map)).size).toBe(REALMS.length);
    for (const f of ELEMENTAL_FAMILIES) {
      expect(clipDuration(CLIPS[HIT_CLIPS[f]]), f).toBeLessThanOrEqual(0.5);
      expect(clipDuration(CLIPS[STING_CLIPS[f]]), f).toBeGreaterThan(
        clipDuration(CLIPS[HIT_CLIPS[f]]) - 0.01,
      );
      expect(SOCKET_CLIPS[f]).toMatch(/^socket[A-Z]/);
      expect(Object.keys(REALM_CLIPS)).toContain(SOCKET_CLIPS[f]);
    }
  });

  it('Attune drops the floor at ATTUNE_DROP_S', () => {
    expect(clipDuration(CLIPS.attuneStart)).toBeGreaterThan(ATTUNE_DROP_S);
    expect(clipDuration(CLIPS.attuneStart)).toBeLessThan(ATTUNE_DROP_S + 0.6);
  });
});

describe('realm variants', () => {
  it('resolve with partial payloads', () => {
    for (const e of REALM_EVENTS) {
      const plays = clipsForEvent(e, {});
      expect(plays.length, e).toBeGreaterThan(0);
      for (const p of plays) expect(CLIPS[p.clip], e).toBeDefined();
    }
  });

  it('Attune fades the old element and rings the new one at the drop', () => {
    const plays = clipsForEvent('attune.start', { realm: 'ice', from: 'fire' });
    expect(plays.map((p) => p.clip)).toEqual(['attuneStart', 'stingBlaze', 'stingRime']);
    expect(plays[2]!.delay).toBe(ATTUNE_DROP_S);
    expect(clips('attune.start', { realm: 'water', from: null })).toEqual([
      'attuneStart',
      'stingTorrent',
    ]);
  });

  it('arrival layers the realm, a first-visit sparkle and the arrival pack', () => {
    expect(
      clips('attune.done', { realm: 'metal', firstVisit: true, packs: [{ tier: 'elemental' }] }),
    ).toEqual(['attuneArrive', 'stingAlloy', 'sparkleLegendary', 'packDropRare']);
    expect(clips('attune.done', { realm: 'metal', firstVisit: false, packs: [] })).toEqual([
      'attuneArrive',
      'stingAlloy',
    ]);
  });

  it('every realm has a Sigil sting', () => {
    for (const r of REALMS)
      expect(clips('sigil.earned', { realm: r })).toEqual([
        'sigilEarned',
        STING_CLIPS[REALM_FAMILIES[r][0]!],
      ]);
  });

  it('Seeds plant higher per Seed (capped) and a big harvest drops packs', () => {
    const r = (seeds: number) => clipsForEvent('seed.planted', { seeds })[0]!.rate!;
    expect(r(1)).toBe(1);
    expect(r(3)).toBeGreaterThan(r(2));
    expect(r(50)).toBeCloseTo(Math.pow(2, 7 / 12), 10);
    expect(clips('seed.ripe', { packs: [{}] })).toEqual(['seedRipe']);
    expect(clips('seed.ripe', { packs: [{}, {}, {}, {}] })).toHaveLength(3);
  });

  it('elemental gem reveals add their element sting; surface reveals are unchanged', () => {
    const gemFamily = (id?: string) => (id === 'x' ? 'rime' : id === 'y' ? 'ember' : null);
    const ctx = { gemFamily } as never;
    expect(clips('card.reveal.epic', { card: { gemId: 'x' } }, ctx)).toEqual([
      'revealEpic',
      'stingRime',
    ]);
    expect(clips('card.reveal.epic', { card: { gemId: 'y' } }, ctx)).toEqual(['revealEpic']);
    expect(clips('card.reveal.common', {})).toEqual(['revealCommon']);
  });

  it('lode cracks and breaks in a realm layer add the element hit', () => {
    const ctx = { layerFamily: (d?: number) => (d === 41 ? 'blaze' : null) } as never;
    expect(clips('lode.crack', { depth: 41, stage: 2 }, ctx)).toEqual(['crack2', 'hitBlaze']);
    expect(clips('lode.crack', { depth: 12, stage: 2 }, ctx)).toEqual(['crack2']);
    expect(clips('lode.break', { depth: 41, trait: 'plain', boss: false }, ctx)).toContain(
      'hitBlaze',
    );
    expect(clips('lode.break', { depth: 41, trait: 'plain', boss: true }, ctx)).toEqual([]);
    // No context (tests, debug panel): exactly the surface sound.
    expect(clips('lode.break', { depth: 41, trait: 'plain', boss: false })).not.toContain(
      'hitBlaze',
    );
  });

  it('socket clicks use the elemental family clip', () => {
    expect(clips('socket.set', { gemId: 'g', family: 'bloom' })[0]).toBe('socketBloom');
  });

  it('store context voices only the layer the event depth is in', () => {
    const lode = signal({ depth: 45, family: 'torrent', realmLayer: true } as LodeView);
    const ctx = storeEventContext({
      derived: { lode } as never,
      content: CONTENT,
    });
    expect(ctx.layerFamily!(41)).toBe('torrent');
    expect(ctx.layerFamily!(50)).toBe('torrent');
    expect(ctx.layerFamily!(51)).toBeNull();
    lode.value = { depth: 45, family: 'ember', realmLayer: false } as LodeView;
    expect(ctx.layerFamily!(45)).toBeNull();
  });
});

describe('realm rule cues', () => {
  const base: RuleSnapshot = { burnStacks: 0, carry: 0, paused: false, shed: false, chevrons: 0 };
  const cue = (a: Partial<RuleSnapshot>, b: Partial<RuleSnapshot>) =>
    ruleCues({ ...base, ...a }, { ...base, ...b });

  it('fire once per crossing and arm silently', () => {
    expect(ruleCues(null, base)).toEqual([]);
    expect(cue({ burnStacks: 9 }, { burnStacks: 10 })).toEqual(['burnFlare']);
    expect(cue({ burnStacks: 10 }, { burnStacks: 24 })).toEqual([]);
    expect(cue({ burnStacks: 99 }, { burnStacks: 0 })).toEqual([]);
    expect(cue({ carry: 0 }, { carry: 5 })).toEqual(['flowCarry']);
    expect(cue({ carry: 5 }, { carry: 8 })).toEqual([]);
    expect(cue({}, { paused: true })).toEqual(['freezeLock']);
    expect(cue({ paused: true }, {})).toEqual(['freezeThaw']);
    expect(cue({}, { shed: true })).toEqual(['erosionShed']);
    expect(cue({ chevrons: 2 }, { chevrons: 3 })).toEqual(['temperChevron']);
    expect(cue({ chevrons: 3 }, { chevrons: 0 })).toEqual([]);
    expect(BURN_STEPS[0]).toBeGreaterThan(1);
  });

  it('every cue has a clip; Freeze, Erosion and Temper have haptics', () => {
    for (const c of RULE_CUES) expect(CLIPS[RULE_CUE_CLIPS[c]], c).toBeDefined();
    expect(RULE_CUE_HAPTICS.freezeLock).toBe('light');
    expect(RULE_CUE_HAPTICS.erosionShed).toBeDefined();
    expect(RULE_CUE_HAPTICS.temperChevron).toBeDefined();
    expect(RULE_CUE_HAPTICS.burnFlare).toBeUndefined();
  });

  const content = fixtureRealmContent(CONTENT);
  const withRun = (s: GameState, rules: Partial<GameState['run']['rules']>): GameState => ({
    ...s,
    run: { ...s.run, rules: { ...s.run.rules, ...rules } },
  });

  it('snapshots nothing on the surface and only active rules in a realm', () => {
    expect(ruleSnapshot(realmFixtureState(content, { state: 'ready' }), content, () => 0)).toBe(
      null,
    );
    const fire = withRun(realmFixtureState(content, { state: 'fire' }), {
      burnStacks: 12,
      carry: 9,
    });
    const snap = ruleSnapshot(fire, content, () => 0)!;
    expect(snap.burnStacks).toBe(12);
    // Flow is not active in Fire (unless its Sigil is held).
    expect(snap.carry).toBe(fire.realm.sigils.includes('water') ? 9 : 0);
  });

  it('the watcher plays cues as state changes, throttled', () => {
    const start = realmFixtureState(content, { state: 'fire' });
    const state = signal(start);
    let t = 0;
    const onCue = vi.fn();
    const stop = watchRealmCues({ state, content }, onCue, () => t);
    state.value = withRun(start, { burnStacks: 10 });
    expect(onCue).toHaveBeenCalledWith('burnFlare');
    state.value = withRun(start, { burnStacks: 0 });
    t += 100;
    state.value = withRun(start, { burnStacks: 10 });
    expect(onCue).toHaveBeenCalledTimes(1); // inside the 400 ms gap
    t += 400;
    state.value = withRun(start, { burnStacks: 25 });
    expect(onCue).toHaveBeenCalledTimes(2);
    stop();
  });
});

describe('realm haptics', () => {
  it('cover every realm event; Attune lands heavy, Sigil succeeds', () => {
    for (const e of REALM_EVENTS) {
      expect(EVENT_HAPTICS[e], e).toBeDefined();
      expect(hapticFor(e, {}), e).not.toBeNull();
    }
    const attune = EVENT_HAPTICS['attune.start'] as readonly (readonly [string, number])[];
    expect(attune.at(-1)).toEqual(['heavy', ATTUNE_DROP_S * 1000]);
    expect(
      (EVENT_HAPTICS['sigil.earned'] as readonly (readonly [string, number])[]).map((s) => s[0]),
    ).toContain('success');
  });
});
