/**
 * The kill moment, Mythic treatment: the screen blacks out, the Colossus
 * trembles with every crack lit, a prismatic beam opens behind it, it bursts
 * into its family's colours under a held chord, then the reward card shows.
 * Reduced motion skips straight to the card (glow stays).
 */
import { useEffect, useRef, useState } from 'preact/hooks';
import { Gem } from '../art';
import { useAudio } from '../audio/audio-context';
import { centerOf, fx, shake } from '../fx';
import { haptic, onBackButton } from '../platform';
import { CRACKS, type ColossusLook } from './look';

export interface ColossusKillProps {
  look: ColossusLook;
  number: number;
  packs: number;
  still: boolean;
  haptics: boolean;
  onClose: () => void;
}

/** Charge (tremble, beam) then burst, then the card. */
export const KILL_TIMING = { burstMs: 1400, cardMs: 1900 } as const;

type Phase = 'charge' | 'burst' | 'card';

export function ColossusKill({ look, number, packs, still, haptics, onClose }: ColossusKillProps) {
  const [phase, setPhase] = useState<Phase>(still ? 'card' : 'charge');
  const gemRef = useRef<HTMLSpanElement>(null);
  const audio = useAudio();

  useEffect(() => onBackButton(() => (onClose(), true)), [onClose]);

  useEffect(() => {
    if (haptics) void haptic('heavy');
    audio?.playClip('charge', { rate: 0.6, gain: 1 });
    if (still) {
      audio?.playClip('revealMythic');
      return;
    }
    const el = gemRef.current;
    if (el && typeof el.animate === 'function') {
      el.animate(
        [
          { transform: 'translate(0,0) scale(1)' },
          { transform: 'translate(-3px,2px) scale(1.04)', offset: 0.3 },
          { transform: 'translate(4px,-2px) scale(1.08)', offset: 0.6 },
          { transform: 'translate(-5px,3px) scale(1.14)', offset: 0.85 },
          { transform: 'translate(0,0) scale(1.22)' },
        ],
        { duration: KILL_TIMING.burstMs, easing: 'ease-in' },
      );
    }
    const t1 = setTimeout(() => {
      setPhase('burst');
      audio?.playClip('revealMythic');
      if (haptics) void haptic('success');
      const g = gemRef.current;
      const ps = fx();
      if (g) {
        shake(document.querySelector('.colossus-kill'), 12, 420);
        if (ps) {
          const at = centerOf(g);
          ps.burst({
            ...at,
            count: 90,
            colors: [...look.colors, look.color, '#ffffff'],
            speed: 520,
            gravity: 380,
            lifeMs: 1400,
            size: 6,
            shape: 'shard',
          });
          ps.burst({
            ...at,
            count: 40,
            colors: ['#ffffff', '#ffc145', '#ff5ab3'],
            speed: 300,
            gravity: -60,
            lifeMs: 1600,
            size: 4,
            shape: 'star',
          });
          ps.ring({ ...at, radius: 240, color: look.color, lifeMs: 700, width: 7 });
          ps.ring({ ...at, radius: 150, color: '#ffffff', lifeMs: 500, width: 4 });
        }
      }
    }, KILL_TIMING.burstMs);
    const t2 = setTimeout(() => setPhase('card'), KILL_TIMING.cardMs);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, []);

  return (
    <div
      class="colossus-kill"
      data-phase={phase}
      data-still={still ? '' : undefined}
      data-testid="colossus-kill"
      role="dialog"
      aria-modal="true"
      aria-labelledby="colossus-kill-title"
      style={{ '--colossus': look.color }}
    >
      <div class="colossus-kill__blackout" aria-hidden="true" />
      <div class="colossus-kill__beam" aria-hidden="true" />
      <div class="colossus-kill__flash" aria-hidden="true" />
      <div class="colossus-kill__stage">
        <span class="colossus-kill__gem" ref={gemRef} aria-hidden="true">
          <Gem cut={look.cut} colors={look.colors} rarity="mythic" size={200} />
          <svg class="colossus__cracks" viewBox="0 0 100 100">
            {CRACKS.map((d, i) => (
              <g key={i}>
                <path d={d} class="colossus__crack-dark" />
                <path d={d} class="colossus__crack-lit" />
              </g>
            ))}
          </svg>
        </span>
        <div class="colossus-kill__card">
          <p class="colossus-kill__eyebrow">Colossus #{number}</p>
          <h2 id="colossus-kill-title">{look.name} felled</h2>
          <p class="colossus-kill__reward">
            <span class="colossus-kill__pack" aria-hidden="true" />
            {packs} Relic {packs === 1 ? 'pack' : 'packs'} added to your queue
          </p>
          <p class="colossus-kill__next">The next Colossus arrives in 7 days.</p>
          <button
            type="button"
            class="btn btn--primary"
            onClick={onClose}
            data-testid="colossus-kill-close"
          >
            Collect
          </button>
        </div>
      </div>
    </div>
  );
}
