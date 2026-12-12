/**
 * Ult bar (H3): one 48 px round button per open, manned hardpoint, in its own
 * row right under the Mine (outside the tap target, under the Volley button).
 * Each shows its type icon inside a radial charge ring and the time to full;
 * a ready ult pulses in its type colour, a timed ult firing drains its ring.
 * Tap fires (store.actions.fireUlt); an uncharged tap says when it is ready.
 * Also mounts the screen moments (UltStage).
 *
 * Lab: ?debug&lab=ults (ring=, charge=, chargeS=, fire=, loop=, lodes=), a
 * mock that recharges in seconds so every ult can be fired again and again.
 */
import type { RefObject } from 'preact';
import { useComputed } from '@preact/signals';
import { memo } from 'preact/compat';
import { useEffect, useMemo, useRef } from 'preact/hooks';
import type { EmplacementTypeId } from '@facet/content';
import { formatDuration, type GameEvents } from '@facet/engine';
import { useAudio } from '../audio/audio-context';
import { pushToast } from '../dispatch';
import { TypeIcon } from '../emplacements/TypeIcon';
import { hapticFor, playHaptic } from '../opening/useHaptics';
import { useStore } from '../store-context';
import { shortTime, ULT_LOOK } from './look';
import {
  createMockUlts,
  storeUltSource,
  ultDef,
  ultLabParams,
  type MockUltSource,
  type UltSource,
} from './source';
import { overdriveJump, UltStage } from './UltStage';
import './ults.css';

/** The type icon never changes with the charge: skip its (many-path) diff on every tick. */
const Icon = memo(function Icon({ type }: { type: EmplacementTypeId }) {
  return (
    <span class="ult-btn__icon" aria-hidden="true">
      <TypeIcon type={type} size={26} />
    </span>
  );
});

const RING_R = 21;
const RING_C = 2 * Math.PI * RING_R;
/** Ring and timer steps: 200 per charge or burst. */
const quantize = (v: number) => Math.round(Math.min(1, Math.max(0, v)) * 200) / 200;

export interface UltBarProps {
  /** The Mine stage: moments launch from its ring. */
  stage: RefObject<HTMLElement | null>;
  still: boolean;
}

export function UltBar({ stage, still }: UltBarProps) {
  const store = useStore();
  const audio = useAudio();
  const lab = useMemo(
    () => (typeof location === 'undefined' ? null : ultLabParams(location.search)),
    [],
  );
  const source = useMemo<UltSource>(
    () => (lab ? createMockUlts(store.content, lab) : storeUltSource(store)),
    [store, lab],
  );

  // Lab: advance the mock, voice its events (the store's events reach audio and haptics on their own).
  useEffect(() => {
    if (!source.mock) return;
    const mock = source as MockUltSource;
    let last = performance.now();
    const id = setInterval(() => {
      const now = performance.now();
      mock.step(Math.min(0.25, (now - last) / 1000));
      last = now;
    }, 100);
    const voice =
      <E extends 'ult.ready' | 'ult.fire' | 'ult.end'>(e: E) =>
      (p: GameEvents[E]) => {
        audio?.playEvent(e, p);
        if (store.state.peek().settings.haptics) {
          const h = hapticFor(e, p);
          if (h) playHaptic(h);
        }
      };
    const offs = [
      source.on('ult.ready', voice('ult.ready')),
      source.on('ult.fire', voice('ult.fire')),
      source.on('ult.end', voice('ult.end')),
    ];
    const first = lab?.fire ? lab.loadout.indexOf(lab.fire) : -1;
    const t = first >= 0 ? setTimeout(() => source.fire(first), 400) : 0;
    return () => {
      clearInterval(id);
      clearTimeout(t);
      offs.forEach((off) => off());
    };
  }, [source, audio, store, lab]);

  const slots = source.slots.value;
  const active = source.active.value;
  const jump = overdriveJump.value;
  const jumpKey = useRef(0);
  if (jump) jumpKey.current = jump.at;
  const ready = useComputed(() => source.slots.value.filter((s) => s.ready).length).value;

  const moments = <UltStage source={source} content={store.content} stage={stage} still={still} />;
  if (slots.length === 0) return moments;

  const tap = (slot: number) => {
    const s = slots.find((x) => x.slot === slot);
    if (!s) return;
    const def = ultDef(store.content, s.type);
    const name = def?.name ?? 'Ult';
    if (!s.ready) {
      const firing = active.find((a) => a.type === s.type && a.leftS > 0);
      pushToast(
        firing
          ? `${name} is firing: ${formatDuration(Math.ceil(firing.leftS))} left.`
          : `${name} is charging: ready in ${formatDuration(Math.ceil(s.inS))}.`,
      );
      return;
    }
    source.fire(slot);
  };

  return (
    <>
      <div
        class={`ult-bar${ready > 0 ? ' ult-bar--ready' : ''}${still ? ' ult-bar--still' : ''}`}
        data-testid="ult-bar"
        data-count={slots.length}
        role="group"
        aria-label="Hardpoint ults"
      >
        {slots.map((s) => {
          const look = ULT_LOOK[s.type];
          const def = ultDef(store.content, s.type);
          const firing = active.find((a) => a.type === s.type && a.leftS > 0);
          // Quantized so a 15 min charge touches the DOM every few seconds, and a burst once a second.
          const ring = quantize(
            firing && !s.ready ? Math.ceil(firing.leftS) / Math.max(1, firing.durationS) : s.charge,
          );
          const state = s.ready ? 'ready' : firing ? 'firing' : 'charging';
          const jumping = jump && jump.slot !== s.slot && performance.now() - jump.at < 900;
          return (
            <button
              key={`${s.slot}:${jumping ? jumpKey.current : 0}`}
              type="button"
              class={`ult-btn ult-btn--${state}${jumping ? ' ult-btn--jump' : ''}`}
              style={{ '--ult': look.color, '--ult-hot': look.hot, '--ult-deep': look.deep }}
              onClick={() => tap(s.slot)}
              data-testid="ult-button"
              data-slot={s.slot}
              data-type={s.type}
              data-state={state}
              aria-label={
                s.ready
                  ? `Fire ${def?.name ?? 'ult'}: ${def?.description ?? ''}`
                  : firing
                    ? `${def?.name ?? 'Ult'} firing, ${Math.ceil(firing.leftS)} seconds left`
                    : `${def?.name ?? 'Ult'} charging, ${Math.round(s.charge * 100)}%, ready in ${formatDuration(Math.ceil(s.inS))}`
              }
            >
              <svg class="ult-btn__ring" viewBox="0 0 48 48" aria-hidden="true">
                <circle class="ult-btn__track" cx="24" cy="24" r={RING_R} />
                <circle
                  class="ult-btn__fill"
                  cx="24"
                  cy="24"
                  r={RING_R}
                  stroke-dasharray={RING_C}
                  stroke-dashoffset={(RING_C * (1 - ring)).toFixed(2)}
                />
              </svg>
              <Icon type={s.type} />
              <span class="ult-btn__in" aria-hidden="true">
                {s.ready ? 'FIRE' : firing ? `${Math.ceil(firing.leftS)}s` : shortTime(s.inS)}
              </span>
            </button>
          );
        })}
        {active.length > 0 && (
          <div class="ult-bar__timers" aria-hidden="true" data-testid="ult-timers">
            {active.map((a) => (
              <i
                key={a.type}
                style={{
                  '--ult': ULT_LOOK[a.type].color,
                  transform: `scaleX(${quantize(Math.ceil(a.leftS - 1) / Math.max(1, a.durationS))})`,
                }}
              />
            ))}
          </div>
        )}
      </div>
      {moments}
    </>
  );
}
