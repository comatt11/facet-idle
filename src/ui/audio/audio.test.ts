import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CONTENT } from '@facet/content';
import { signal } from '@preact/signals-core';
import type { GameStore } from '@facet/engine';
import { createStore, EVENT_NAMES } from '@facet/engine';
import type { AudioContextLike } from './audio';
import { createAudio } from './audio';
import { CLIPS } from './clips';

type Handler = (e?: unknown) => void;

function fakeTarget() {
  const handlers = new Map<string, Set<Handler>>();
  return {
    visibilityState: 'visible' as DocumentVisibilityState,
    addEventListener: vi.fn((type: string, h: Handler) => {
      if (!handlers.has(type)) handlers.set(type, new Set());
      handlers.get(type)!.add(h);
    }),
    removeEventListener: vi.fn((type: string, h: Handler) => handlers.get(type)?.delete(h)),
    fire(type: string) {
      handlers.get(type)?.forEach((h) => h());
    },
    count: () => [...handlers.values()].reduce((n, s) => n + s.size, 0),
  };
}

function fakeContext() {
  const started: string[] = [];
  const gains: { value: number }[] = [];
  const ctx = {
    state: 'suspended' as AudioContextLike['state'],
    sampleRate: 8000,
    currentTime: 0,
    destination: {} as AudioNode,
    resume: vi.fn(() => {
      ctx.state = 'running';
      return Promise.resolve();
    }),
    suspend: vi.fn(() => {
      ctx.state = 'suspended';
      return Promise.resolve();
    }),
    close: vi.fn(() => {
      ctx.state = 'closed';
      return Promise.resolve();
    }),
    createBuffer: vi.fn((_c: number, length: number, sampleRate: number) => {
      let data: Float32Array = new Float32Array(length);
      return {
        length,
        sampleRate,
        copyToChannel: (src: Float32Array) => {
          data = src;
        },
        getChannelData: () => data,
      } as unknown as AudioBuffer;
    }),
    createBufferSource: vi.fn(() => {
      const src = {
        buffer: null as AudioBuffer | null,
        loop: false,
        connect: vi.fn(),
        start: vi.fn(() => started.push(src.loop ? 'music' : 'clip')),
        stop: vi.fn(),
      };
      return src as unknown as AudioBufferSourceNode;
    }),
    createGain: vi.fn(() => {
      const g = { value: 1, setTargetAtTime: vi.fn((v: number) => (g.value = v)) };
      gains.push(g);
      return { gain: g, connect: vi.fn() } as unknown as GainNode;
    }),
    started,
    gains,
  };
  return ctx;
}

describe('createAudio', () => {
  let store: ReturnType<typeof createStore>;
  let win: ReturnType<typeof fakeTarget>;
  let doc: ReturnType<typeof fakeTarget>;
  let ctx: ReturnType<typeof fakeContext>;
  let t = 0;
  const make = (create: () => AudioContextLike | null = () => ctx) =>
    createAudio(store, { createContext: create, win, doc, now: () => t, defer: (fn) => fn() });

  beforeEach(() => {
    store = createStore({ content: CONTENT });
    win = fakeTarget();
    doc = fakeTarget();
    ctx = fakeContext();
    t = 0;
  });

  it('creates no context until a gesture, then unlocks and pre-renders', async () => {
    const audio = make();
    expect(audio.status()).toBe('locked');
    expect(audio.playEvent('card.flip')).toBe(false);
    win.fire('pointerdown');
    await Promise.resolve();
    expect(ctx.resume).toHaveBeenCalled();
    expect(audio.status()).toBe('running');
    expect(audio.cachedClips().length).toBe(Object.keys(CLIPS).length);
  });

  it('plays a clip for every engine event emitted by the store', async () => {
    const audio = make();
    await audio.unlock();
    for (const e of EVENT_NAMES) {
      t += 1000;
      store.events.emit(e, {} as never); // eslint-disable-line @typescript-eslint/no-unnecessary-type-assertion
    }
    // Some events layer several clips (break + depth advance); every event plays at least one.
    expect(ctx.started.filter((s) => s === 'clip').length).toBeGreaterThanOrEqual(
      EVENT_NAMES.length - 1, // lode.break with boss=true is voiced by boss.win; {} is not a boss
    );
    for (const e of EVENT_NAMES) {
      const before = ctx.started.length;
      t += 1000;
      store.events.emit(e, {});
      expect(ctx.started.length, e).toBeGreaterThan(before);
    }
  });

  it('layers payload variants and schedules them on the audio clock', async () => {
    const audio = make();
    await audio.unlock();
    const before = ctx.started.length;
    expect(
      audio.playEvent('lode.break', {
        depth: 12,
        trait: 'rich',
        boss: false,
        dust: 1,
        shards: 0,
        packs: [],
      }),
    ).toBe(true);
    // body + depth advance + rich sparkle
    expect(ctx.started.length - before).toBe(3);
    t += 1000;
    expect(
      audio.playEvent('lode.break', {
        depth: 20,
        trait: 'plain',
        boss: true,
        dust: 1,
        shards: 0,
        packs: [],
      }),
    ).toBe(false);
  });

  it('beats the boss timer from state, faster near the end', async () => {
    const state = signal(store.state.value);
    const fake = { events: store.events, state } as unknown as GameStore;
    const audio = createAudio(fake, {
      createContext: () => ctx,
      win,
      doc,
      now: () => t,
      defer: (fn) => fn(),
    });
    await audio.unlock();
    const setLeft = (timeLeftS: number | null) => {
      const s = state.value;
      state.value = {
        ...s,
        run: {
          ...s.run,
          lode: {
            ...s.run.lode,
            boss:
              timeLeftS === null
                ? null
                : { timeLeftS, durationS: 30, weakPointInS: 5, weakPointLeftS: 0 },
          },
        },
      };
    };
    const clips = () => ctx.started.filter((x) => x === 'clip').length;
    const n0 = clips();
    setLeft(30);
    expect(clips()).toBe(n0); // arming does not beat
    setLeft(29.5); // ceil 30: same second
    expect(clips()).toBe(n0);
    setLeft(28.9); // 29 left, odd: calm beats are every other second
    setLeft(27.9); // 28
    expect(clips()).toBe(n0 + 1);
    setLeft(4.5); // 5: urgent
    expect(clips()).toBe(n0 + 2);
    setLeft(null);
    setLeft(30);
    setLeft(29);
    expect(clips()).toBe(n0 + 2);
    audio.dispose();
  });

  it('throttles spammy HUD events', async () => {
    const audio = make();
    await audio.unlock();
    expect(audio.playEvent('hud.dust.tick')).toBe(true);
    t += 100;
    expect(audio.playEvent('hud.dust.tick')).toBe(false);
    t += 1400;
    expect(audio.playEvent('hud.dust.tick')).toBe(true);
  });

  it('follows mute and slider settings', async () => {
    const audio = make();
    await audio.unlock();
    const [master, effects, music] = ctx.gains;
    expect(master!.value).toBe(1);
    store.actions.updateSettings({ audio: { muted: true, music: 0.5, effects: 0.3 } });
    expect(master!.value).toBe(0);
    expect(effects!.value).toBeCloseTo(0.3);
    expect(music!.value).toBeCloseTo(0.5);
    expect(audio.playClip('flip')).toBe(false);
    store.actions.updateSettings({ audio: { muted: false, music: 0, effects: 0 } });
    expect(audio.playClip('flip')).toBe(false);
    store.actions.updateSettings({ audio: { muted: false, music: 0, effects: 1 } });
    expect(audio.playClip('flip')).toBe(true);
  });

  it('starts the music loop once when music is on', async () => {
    const audio = make();
    await audio.unlock();
    expect(ctx.started.filter((s) => s === 'music')).toHaveLength(1);
    store.actions.updateSettings({ audio: { muted: false, music: 0.8, effects: 1 } });
    expect(ctx.started.filter((s) => s === 'music')).toHaveLength(1);
  });

  it('suspends in the background and resumes when visible', async () => {
    const audio = make();
    await audio.unlock();
    doc.visibilityState = 'hidden';
    doc.fire('visibilitychange');
    await Promise.resolve();
    expect(ctx.suspend).toHaveBeenCalled();
    expect(audio.status()).toBe('suspended');
    expect(audio.playClip('flip')).toBe(false);
    doc.visibilityState = 'visible';
    doc.fire('visibilitychange');
    await Promise.resolve();
    expect(audio.status()).toBe('running');
    win.fire('pagehide');
    expect(ctx.suspend).toHaveBeenCalledTimes(2);
  });

  it('reports unsupported when no AudioContext exists and never throws', async () => {
    const audio = make(() => null);
    await audio.unlock();
    expect(audio.status()).toBe('unsupported');
    expect(audio.playEvent('card.reveal.mythic')).toBe(false);
  });

  it('dispose removes listeners and closes the context', async () => {
    const audio = make();
    await audio.unlock();
    audio.dispose();
    expect(win.count()).toBe(0);
    expect(doc.count()).toBe(0);
    expect(ctx.close).toHaveBeenCalled();
    store.events.emit('card.flip', {} as never);
    expect(ctx.started.filter((s) => s === 'clip')).toHaveLength(0);
  });
});
