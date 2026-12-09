import { useComputed, useSignal } from '@preact/signals';
import { useRef } from 'preact/hooks';
import {
  computeMods,
  formatDuration,
  formatNumber,
  mineCost,
  nextSeamAt,
  seamMultiplier,
} from '@facet/engine';
import { Gem } from '../art';
import { useAudio } from '../audio/audio-context';
import { Panel } from '../components/Panel';
import { dispatch } from '../dispatch';
import { collectTo, cssVar, fx, fxReducedMotion, pendingBatch } from '../fx';
import { haptic } from '../platform';
import { useReducedMotion } from '../opening/motion';
import { useStore } from '../store-context';
import { useHeldIncome } from './held-income';
import { useTapRate } from './tap-rate';
import { Turrets } from './Turrets';
import './turrets.css';

interface Burst {
  id: number;
  x: number;
  y: number;
  text: string;
  /** Random drift so rapid taps fan out instead of stacking. */
  dx: number;
  /** Combo size scales the number. */
  big: boolean;
}

let burstId = 1;
/** Taps closer together than this build a combo (pitch and particles rise). */
const COMBO_GAP_MS = 380;
/** Rapid Fire (engine id 'deeper-shafts'): its level speeds up the turrets' shots. */
const FIRE_RATE_UPGRADE = 'deeper-shafts';
const MINE_COLORS: readonly [string, string] = ['#9b6bff', '#e6dbff'];

/**
 * Mine screen. The whole upper panel is the tap target (the design wants the
 * primary action in the thumb zone, so the mine fills the lower half too).
 */
export function MineScreen() {
  const store = useStore();
  const state = store.state.value;
  const bursts = useSignal<Burst[]>([]);
  const income = store.derived.incomePerSecond.value;
  const fire = store.derived.turretFire.value;
  const vein = state.run.vein;
  const audio = useAudio();
  const gemRef = useRef<HTMLSpanElement>(null);
  const combo = useRef({ n: 0, last: 0, lastFly: 0 });
  // Bought turrets plus upgrade turrets (Extra Turret): every one of them produces.
  const miners = useComputed(() => {
    const s = store.state.value;
    return s.run.mines + computeMods(s, store.content).extraMines;
  }).value;
  const still = useReducedMotion(state.settings.reducedMotion);
  // Idle Dust shows up on the HUD as turret bolts land (not under reduced motion).
  const held = useHeldIncome(store, !still);
  // Tap Dust/s, shown apart from the turrets' idle rate.
  const tapRate = useTapRate();

  const onTap = (e: PointerEvent) => {
    const before = store.state.peek().currencies.dust;
    const ok = dispatch(() => {
      store.actions.tap();
      return true;
    });
    if (!ok) return;
    const settings = store.state.peek().settings;
    if (settings.haptics) void haptic('light');
    const gained = store.state.peek().currencies.dust - before;
    tapRate.add(gained);

    const now = performance.now();
    const c = combo.current;
    c.n = now - c.last < COMBO_GAP_MS ? Math.min(c.n + 1, 24) : 0;
    c.last = now;
    audio?.playClip('mineTap', { rate: 1 + c.n * 0.025 + Math.random() * 0.04 });

    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const b: Burst = {
      id: burstId++,
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
      text: gained > 0 ? `+${formatNumber(gained)}` : '+',
      dx: Math.round((Math.random() * 2 - 1) * 28),
      big: c.n >= 8,
    };
    bursts.value = [...bursts.value.slice(-11), b];
    setTimeout(() => (bursts.value = bursts.value.filter((x) => x.id !== b.id)), 800);

    if (fxReducedMotion()) return;
    // Gem squash and stretch, tilted toward the side that was hit.
    const gem = gemRef.current;
    if (gem && typeof gem.animate === 'function') {
      const g = gem.getBoundingClientRect();
      const tilt = ((e.clientX - (g.left + g.width / 2)) / Math.max(1, g.width)) * 14;
      gem.animate(
        [
          { transform: 'none' },
          { transform: `scale(1.16, 0.82) rotate(${tilt.toFixed(1)}deg)`, offset: 0.2 },
          { transform: `scale(0.93, 1.09) rotate(${(-tilt / 2).toFixed(1)}deg)`, offset: 0.5 },
          { transform: 'scale(1.02, 0.99)', offset: 0.75 },
          { transform: 'none' },
        ],
        { duration: 260, easing: 'ease-out' },
      );
    }
    const ps = fx();
    if (ps) {
      const at = { x: e.clientX, y: e.clientY };
      ps.burst({
        ...at,
        count: 5 + Math.min(c.n, 10),
        colors: [...MINE_COLORS, '#ffffff'],
        speed: 220,
        gravity: 520,
        lifeMs: 650,
        size: 3,
        shape: 'shard',
      });
      ps.burst({
        ...at,
        count: 3,
        colors: ['#ffffff'],
        speed: 120,
        gravity: -40,
        lifeMs: 500,
        size: 4,
        shape: 'star',
      });
      ps.ring({
        ...at,
        radius: 34 + Math.min(c.n, 12) * 3,
        color: cssVar('--accent', '#b388ff'),
        lifeMs: 320,
        width: 3,
      });
    }
    // A Dust mote flies to the HUD now and then (not every tap: rapid taps would flood it).
    if (gained > 0 && now - c.lastFly > 140) {
      c.lastFly = now;
      const batch = pendingBatch({ dust: gained });
      collectTo(
        'dust',
        { x: e.clientX, y: e.clientY },
        {
          count: 1 + Math.min(3, Math.floor(c.n / 4)),
          colors: [cssVar('--accent', '#b388ff'), '#ffffff'],
          size: 3,
          durationMs: 520,
          onArrive: () => batch.releaseAll(),
        },
      );
    }
  };

  return (
    <div class="stack" data-testid="screen-mine">
      <button
        type="button"
        class="mine"
        onPointerDown={onTap}
        aria-label="Tap the gem for Dust"
        data-testid="mine-tap"
      >
        <span class="mine__stage">
          <span ref={gemRef} class="mine__gem" aria-hidden="true">
            <Gem cut="trillion" colors={MINE_COLORS} rarity="epic" size={136} />
          </span>
          <Turrets
            count={miners}
            fireRateLevel={state.run.upgrades[FIRE_RATE_UPGRADE] ?? 0}
            shotsPerS={fire.shotsPerS * (fire.overcharged ? fire.overchargeMult : 1)}
            still={still}
            onHit={held.take}
          />
        </span>
        <span class="mine__label">Tap to mine</span>
        {bursts.value.map((b) => (
          <span
            key={b.id}
            class={`burst${b.big ? ' burst--big' : ''}`}
            style={{ left: b.x, top: b.y, '--dx': `${b.dx}px` }}
            aria-hidden="true"
          >
            {b.text}
          </span>
        ))}
      </button>

      <Panel title="Output">
        <dl class="kv">
          <div>
            <dt>Turret Dust / s</dt>
            <dd data-testid="mine-income">{formatNumber(income)}</dd>
          </div>
          <div>
            <dt>Tap Dust / s</dt>
            <dd data-testid="mine-tap-income">{formatNumber(tapRate.rate.value)}</dd>
          </div>
          <div>
            <dt>Turrets</dt>
            <dd data-testid="mine-count">{formatNumber(miners)}</dd>
          </div>
          <div>
            <dt>Seam</dt>
            <dd data-testid="mine-seam">
              x{formatNumber(seamMultiplier(state.run.mines))}, next at{' '}
              {nextSeamAt(state.run.mines)} turrets bought
            </dd>
          </div>
          <div>
            <dt>Rich vein</dt>
            <dd>
              {vein.activeForS > 0
                ? `active ${formatDuration(vein.activeForS)}`
                : `in ${formatDuration(vein.nextInS)}`}
            </dd>
          </div>
          <div>
            <dt>Run time</dt>
            <dd>{formatDuration(state.run.elapsedS)}</dd>
          </div>
        </dl>
      </Panel>

      <button
        type="button"
        class="btn btn--block"
        onClick={() => dispatch(() => store.actions.buyMine())}
        data-testid="buy-mine"
      >
        Buy turret ({formatNumber(mineCost(state))} Dust)
      </button>
    </div>
  );
}
