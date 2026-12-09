/**
 * Web Audio module (WP8).
 *
 * - Lazy: no AudioContext until the first touch/click/key (iOS autoplay rule).
 *   Clips render on demand from ClipSpecs and are cached; after unlock the rest
 *   are pre-rendered in idle slices so the first reveal does not stutter.
 * - Silent in the background: the context suspends on visibilitychange/pagehide
 *   and resumes on the next visible or gesture (also recovers iOS 'interrupted').
 * - Mute switch: the native shell uses the default (ambient) audio session, so
 *   iOS honours the ring/silent switch. Nothing here overrides that.
 * - Settings live in GameState.settings.audio (muted, music, effects) so they
 *   save with the game. This module only reads them.
 */
import { effect } from '@preact/signals-core';
import type { GameEventName, GameStore } from '@facet/engine';
import { EVENT_NAMES } from '@facet/engine';
import type { ClipId } from './clips';
import { CLIPS, EVENT_CLIPS, EVENT_THROTTLE_MS, MUSIC_LOOP } from './clips';
import type { ClipSpec } from './synth';
import { renderClip } from './synth';

/** The slice of AudioContext this module uses. Tests pass a fake. */
export interface AudioContextLike {
  readonly state: 'suspended' | 'running' | 'closed' | 'interrupted';
  readonly sampleRate: number;
  readonly currentTime: number;
  readonly destination: AudioNode;
  resume(): Promise<void>;
  suspend(): Promise<void>;
  close(): Promise<void>;
  createBuffer(channels: number, length: number, sampleRate: number): AudioBuffer;
  createBufferSource(): AudioBufferSourceNode;
  createGain(): GainNode;
}

export type AudioStatus = 'unsupported' | 'locked' | 'running' | 'suspended';

export interface AudioOptions {
  /** Factory for the context. Defaults to the browser AudioContext. */
  createContext?: () => AudioContextLike | null;
  /** Event targets for unlock and visibility. Default: window/document. */
  win?: Pick<Window, 'addEventListener' | 'removeEventListener'> | null;
  doc?: Pick<Document, 'addEventListener' | 'removeEventListener' | 'visibilityState'> | null;
  /** Clock for throttling. Default performance.now. */
  now?: () => number;
  /** Scheduler for background pre-rendering. Default setTimeout(0). */
  defer?: (fn: () => void) => void;
}

export interface AudioEngine {
  /** Current status, for the settings and debug UI. */
  status(): AudioStatus;
  /** Create/resume the context. Call from a user gesture. Safe to call often. */
  unlock(): Promise<void>;
  /** Play the clip mapped to an event, honouring mute, sliders and throttles. */
  playEvent(event: GameEventName): boolean;
  /** Play a clip by id, honouring mute and the effects slider. Ignores throttles. */
  playClip(id: ClipId): boolean;
  /** Clip ids currently rendered and cached. */
  cachedClips(): ClipId[];
  /** Stop listening and release the context. */
  dispose(): void;
}

const UNLOCK_EVENTS = ['pointerdown', 'touchend', 'keydown', 'click'] as const;

function defaultContext(): AudioContextLike | null {
  const Ctor =
    (globalThis as { AudioContext?: typeof AudioContext }).AudioContext ??
    (globalThis as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  try {
    return new Ctor({ latencyHint: 'interactive' });
  } catch {
    return null;
  }
}

export function createAudio(store: GameStore, opts: AudioOptions = {}): AudioEngine {
  const createContext = opts.createContext ?? defaultContext;
  const win = opts.win === undefined ? (typeof window === 'undefined' ? null : window) : opts.win;
  const doc =
    opts.doc === undefined ? (typeof document === 'undefined' ? null : document) : opts.doc;
  const now =
    opts.now ?? (() => (typeof performance === 'undefined' ? Date.now() : performance.now()));
  const defer = opts.defer ?? ((fn) => setTimeout(fn, 0));

  let ctx: AudioContextLike | null = null;
  let supported = true;
  let master: GainNode | null = null;
  let effects: GainNode | null = null;
  let music: GainNode | null = null;
  let musicSource: AudioBufferSourceNode | null = null;
  let disposed = false;
  const buffers = new Map<ClipId | 'music', AudioBuffer>();
  const lastPlayed = new Map<GameEventName, number>();

  const settings = () => store.state.value.settings.audio;

  const applySettings = () => {
    // Read the signal before the guard so the effect subscribes even while locked.
    const s = settings();
    if (!ctx || !master || !effects || !music) return;
    const t = ctx.currentTime;
    master.gain.setTargetAtTime(s.muted ? 0 : 1, t, 0.02);
    effects.gain.setTargetAtTime(clamp01(s.effects), t, 0.02);
    music.gain.setTargetAtTime(clamp01(s.music), t, 0.1);
    if (!s.muted && s.music > 0) startMusic();
  };

  const buffer = (id: ClipId | 'music', spec: ClipSpec): AudioBuffer | null => {
    if (!ctx) return null;
    let b = buffers.get(id);
    if (!b) {
      const pcm = renderClip(spec, ctx.sampleRate);
      b = ctx.createBuffer(1, pcm.length, ctx.sampleRate);
      b.copyToChannel(pcm, 0);
      buffers.set(id, b);
    }
    return b;
  };

  const prewarm = () => {
    const pending = (Object.keys(CLIPS) as ClipId[]).filter((id) => !buffers.has(id));
    const step = () => {
      if (disposed || !ctx) return;
      const id = pending.shift();
      if (!id) return;
      buffer(id, CLIPS[id]);
      defer(step);
    };
    defer(step);
  };

  const startMusic = () => {
    if (!ctx || !music || musicSource) return;
    const b = buffer('music', MUSIC_LOOP);
    if (!b) return;
    const src = ctx.createBufferSource();
    src.buffer = b;
    src.loop = true;
    src.connect(music);
    src.start();
    musicSource = src;
  };

  const ensureContext = (): AudioContextLike | null => {
    if (ctx || !supported) return ctx;
    ctx = createContext();
    if (!ctx) {
      supported = false;
      return null;
    }
    master = ctx.createGain();
    effects = ctx.createGain();
    music = ctx.createGain();
    effects.connect(master);
    music.connect(master);
    master.connect(ctx.destination);
    applySettings();
    prewarm();
    return ctx;
  };

  const unlock = async (): Promise<void> => {
    if (disposed) return;
    const c = ensureContext();
    if (!c) return;
    if (c.state !== 'running') {
      try {
        await c.resume();
      } catch {
        /* iOS can reject outside a gesture; the next gesture retries. */
      }
    }
    applySettings();
  };

  const playClip = (id: ClipId): boolean => {
    if (!ctx || !effects || ctx.state !== 'running') return false;
    const s = settings();
    if (s.muted || s.effects <= 0) return false;
    const b = buffer(id, CLIPS[id]);
    if (!b) return false;
    const src = ctx.createBufferSource();
    src.buffer = b;
    src.connect(effects);
    src.start();
    return true;
  };

  const playEvent = (event: GameEventName): boolean => {
    const gap = EVENT_THROTTLE_MS[event];
    if (gap) {
      const t = now();
      const last = lastPlayed.get(event) ?? -Infinity;
      if (t - last < gap) return false;
      lastPlayed.set(event, t);
    }
    return playClip(EVENT_CLIPS[event]);
  };

  const onGesture = () => void unlock();
  const onVisibility = () => {
    if (!ctx) return;
    if (doc?.visibilityState === 'hidden') void ctx.suspend().catch(() => undefined);
    else void unlock();
  };
  const onHide = () => void ctx?.suspend().catch(() => undefined);

  UNLOCK_EVENTS.forEach((e) => win?.addEventListener(e, onGesture, { passive: true }));
  doc?.addEventListener('visibilitychange', onVisibility);
  win?.addEventListener('pagehide', onHide);

  const unsubscribe = EVENT_NAMES.map((e) => store.events.on(e, () => void playEvent(e)));
  const stopEffect = effect(applySettings);

  return {
    status() {
      if (!supported) return 'unsupported';
      if (!ctx) return 'locked';
      return ctx.state === 'running' ? 'running' : 'suspended';
    },
    unlock,
    playEvent,
    playClip,
    cachedClips: () => [...buffers.keys()].filter((k): k is ClipId => k !== 'music'),
    dispose() {
      disposed = true;
      UNLOCK_EVENTS.forEach((e) => win?.removeEventListener(e, onGesture));
      doc?.removeEventListener('visibilitychange', onVisibility);
      win?.removeEventListener('pagehide', onHide);
      unsubscribe.forEach((off) => off());
      stopEffect();
      try {
        musicSource?.stop();
      } catch {
        /* already stopped */
      }
      void ctx?.close().catch(() => undefined);
      ctx = null;
      buffers.clear();
    },
  };
}

const clamp01 = (n: number) => Math.min(1, Math.max(0, Number.isFinite(n) ? n : 0));
