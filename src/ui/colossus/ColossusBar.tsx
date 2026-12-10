/**
 * The Colossus panel under the Mine: the huge gem with its cracks and the slow
 * second HP bar (fill eases over seconds, the white trail lags further), or the
 * countdown to the next arrival. A crack pops the bar, shakes the gem and
 * throws chips.
 */
import { useEffect, useRef } from 'preact/hooks';
import type { ColossusView } from '@facet/engine';
import { formatNumber } from '@facet/engine';
import { Gem } from '../art';
import { centerOf, fx, pop, shake } from '../fx';
import { CRACKS, formatLong, type ColossusLook } from './look';

export interface ColossusBarProps {
  view: ColossusView;
  /** HP left and max (absolute). */
  hp: number;
  maxHp: number;
  /** Unix ms, for the countdown. */
  now: number;
  look: ColossusLook | null;
  still: boolean;
}

const NOTCHES = [1, 2, 3, 4, 5, 6, 7, 8, 9];

export function ColossusBar({ view, hp, maxHp, now, look, still }: ColossusBarProps) {
  const barRef = useRef<HTMLSpanElement>(null);
  const gemRef = useRef<HTMLSpanElement>(null);
  const lastStage = useRef(view.crackStage);
  const lastNumber = useRef(view.number);

  useEffect(() => {
    const prev = lastStage.current;
    lastStage.current = view.crackStage;
    if (lastNumber.current !== view.number) {
      lastNumber.current = view.number;
      return;
    }
    if (!view.active || view.crackStage <= prev || still) return;
    pop(barRef.current, 1.3);
    shake(gemRef.current, 4, 260);
    const ps = fx();
    if (ps && gemRef.current && look) {
      const at = centerOf(gemRef.current);
      ps.burst({
        ...at,
        count: 18,
        colors: [...look.colors, '#ffffff'],
        speed: 260,
        gravity: 520,
        lifeMs: 800,
        size: 4,
        shape: 'shard',
      });
      ps.ring({ ...at, radius: 60, color: look.color, lifeMs: 380, width: 3 });
    }
  }, [view.crackStage, view.number, view.active]);

  if (!view.active) {
    if (view.nextAt === null || !look) return null;
    return (
      <section
        class="colossus colossus--down"
        data-testid="colossus"
        data-state="down"
        style={{ '--colossus': look.color }}
      >
        <span class="colossus__gem colossus__gem--ghost" aria-hidden="true">
          <Gem cut={look.cut} colors={look.colors} rarity="mythic" size={56} />
        </span>
        <span class="colossus__main">
          <span class="colossus__title">
            Next: <b>{look.name}</b>
          </span>
          <span class="colossus__sub" data-testid="colossus-next">
            Arrives in {formatLong((view.nextAt - now) / 1000)}
          </span>
        </span>
      </section>
    );
  }
  if (!look) return null;

  const f = view.hpFraction;
  const eta = view.damagePerSecond > 0 ? hp / view.damagePerSecond : Infinity;
  return (
    <section
      class="colossus"
      data-testid="colossus"
      data-state="up"
      data-stage={view.crackStage}
      style={{ '--colossus': look.color }}
    >
      <span class="colossus__gem" ref={gemRef} aria-hidden="true">
        <Gem cut={look.cut} colors={look.colors} rarity="mythic" size={56} />
        <svg class="colossus__cracks" viewBox="0 0 100 100">
          {CRACKS.slice(0, view.crackStage).map((d, i) => (
            <g key={i}>
              <path d={d} class="colossus__crack-dark" />
              <path d={d} class="colossus__crack-lit" />
            </g>
          ))}
        </svg>
      </span>
      <span class="colossus__main">
        <span class="colossus__title">
          <b>{look.name}</b>
          <span class="colossus__num">#{view.number}</span>
        </span>
        <span
          class="colossus-hp"
          ref={barRef}
          data-testid="colossus-hp"
          data-frac={f.toFixed(4)}
          role="meter"
          aria-label="Colossus HP"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(f * 100)}
        >
          <span class="colossus-hp__trail" style={{ transform: `scaleX(${f})` }} />
          <span class="colossus-hp__fill" style={{ transform: `scaleX(${f})` }} />
          {NOTCHES.map((n) => (
            <span
              key={n}
              class={`colossus-hp__notch${n <= view.crackStage ? ' is-broken' : ''}`}
              style={{ left: `${100 - n * 10}%` }}
            />
          ))}
        </span>
        <span class="colossus__sub">
          <span>
            {formatNumber(hp)} / {formatNumber(maxHp)}
          </span>
          <span data-testid="colossus-eta">
            {Number.isFinite(eta) ? `falls in ~${formatLong(eta)}` : 'idle'}
          </span>
        </span>
        <span class="colossus__reward">Every hit lands here too · kill: Relic pack</span>
      </span>
    </section>
  );
}
