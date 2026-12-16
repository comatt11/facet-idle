import { useComputed, useSignal } from '@preact/signals';
import { useEffect, useRef } from 'preact/hooks';
import {
  computeMods,
  formatDuration,
  formatNumber,
  incomeBreakdown,
  mineCost,
  mineCostFor,
  nextSeamAt,
  seamMultiplier,
  seamsFor,
} from '@facet/engine';
import { Gem } from '../art';
import { useAudio } from '../audio/audio-context';
import { pushBanner } from '../components/Banners';
import { dispatch } from '../dispatch';
import {
  centerOf,
  collectToBehindModals,
  cssVar,
  fx,
  fxReducedMotion,
  pendingBatch,
  pop,
  shake,
} from '../fx';
import { haptic } from '../platform';
import { useReducedMotion } from '../opening/motion';
import { useStore } from '../store-context';
import { useHeldIncome } from './held-income';
import { useTapRate } from './tap-rate';
import { lookFromBattery, Turrets, useTurretLab, VolleyButton } from '../turrets';
import '../turrets/turrets.css';
import { SocketStrip } from '../sockets';
import { BatteryEntry } from '../battery';
import { Lode, type LodeHandle } from '../mine/Lode';
import { BossPanel, LodeHud, LodePreview } from '../mine/LodeHud';
import { useLodeSource } from '../mine/useLodeSource';
import { RealmMine } from '../mine/realm';
import '../mine/mine.css';
import { Emplacements } from '../emplacements/Emplacements';
import { UltBar } from '../ults';
import { Colossus } from '../colossus';
import type { NavTarget } from '../screens';
import { formatMult, PowerPanel } from './PowerPanel';
import { Guard } from '../components/Guard';
import { describeElement, describeError, logDiag } from '../diagnostics';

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

export { formatMult };

/**
 * A pointerdown inside the Mine's rectangle whose target is one of these is a
 * real control or a layer the player can see (sheet, HUD, nav, Glint): it is not
 * a mining tap. Anything else there that is not the Mine itself is an invisible
 * layer swallowing the tap, so the Mine takes it anyway and logs what it was.
 */
export const RESCUE_SKIP = [
  'button',
  'a',
  'input',
  'select',
  'textarea',
  'label',
  '[role="button"]',
  '[role="dialog"]',
  '.sheet-backdrop',
  '.modal-backdrop',
  '.opening-overlay',
  '.choice',
  '.colossus-kill',
  '.lab',
  '.hud',
  '.nextup',
  '.realm-seeds',
  'nav',
].join(', ');

/**
 * Layers the player can see over the Mine on purpose (its Volley button, a Glint,
 * sheets, dialogs, HUD, nav): taps on them are expected and not logged.
 */
export const KNOWN_OVER_MINE = [
  '.volley',
  '.glint',
  '[role="dialog"]',
  '.sheet-backdrop',
  '.modal-backdrop',
  '.opening-overlay',
  '.choice',
  '.colossus-kill',
  '.lab',
  '.hud',
  '.nextup',
  '.realm-seeds',
  'nav',
].join(', ');

/** True when a pointerdown at (x, y) on `target` should mine though it missed the Mine. */
export function shouldRescueTap(
  mine: Element,
  target: Element | null,
  x: number,
  y: number,
): boolean {
  if (!target || mine.contains(target)) return false;
  const r = mine.getBoundingClientRect();
  if (x < r.left || x > r.right || y < r.top || y > r.bottom) return false;
  return target.closest(RESCUE_SKIP) === null;
}

/** "12s" / "3m 20s" until `cost` is affordable at `income`, or '' when it already is. */
export function timeToAfford(dust: number, cost: number, income: number): string {
  if (dust >= cost) return '';
  if (!(income > 0)) return '';
  return formatDuration(Math.ceil((cost - dust) / income));
}

/**
 * Mine screen. The whole upper panel is the tap target (the design wants the
 * primary action in the thumb zone, so the mine fills the lower half too).
 */
export function MineScreen({ onNavigate }: { onNavigate?: (to: NavTarget) => void } = {}) {
  const store = useStore();
  const state = store.state.value;
  const bursts = useSignal<Burst[]>([]);
  const income = store.derived.incomePerSecond.value;
  const fire = store.derived.turretFire.value;
  const battery = store.derived.battery.value;
  // ?debug&lab=turrets: a mock battery from URL parameters (never the save).
  const turretLab = useTurretLab(store.content);
  const audio = useAudio();
  const gemRef = useRef<HTMLSpanElement>(null);
  const lodeRef = useRef<LodeHandle>(null);
  // The breakable lode (store, or the lab mock under ?debug&lab=mine).
  const { source: lodeSource, lab } = useLodeSource(store);
  const live = lodeSource.live.value;
  const fighting = live && lodeSource.lode.value.boss !== null;
  const combo = useRef({ n: 0, last: 0, lastFly: 0 });
  // Bought turrets plus upgrade turrets (Extra Turret): every one of them produces.
  const breakdown = useComputed(() => {
    const s = store.state.value;
    return incomeBreakdown(s, store.content, computeMods(s, store.content));
  }).value;
  const owned = breakdown.turrets;
  const miners = lab?.turrets ?? owned;
  const still = useReducedMotion(state.settings.reducedMotion);
  // Idle Dust shows up on the HUD as turret bolts land (not under reduced motion).
  const held = useHeldIncome(store, !still);
  // Tap Dust/s, shown apart from the turrets' idle rate.
  const tapRate = useTapRate();

  const mineRef = useRef<HTMLButtonElement>(null);

  /**
   * One mining tap at a screen point. The engine credit comes first and the
   * feedback after it is guarded: a failing effect is logged, never a lost tap.
   */
  const tapAt = (clientX: number, clientY: number, target: HTMLElement) => {
    const weak = live && (lodeRef.current?.onWeakPoint(clientX, clientY) ?? false);
    let gained = 0;
    const ok = dispatch(() => {
      gained = lodeSource.tap(weak);
      return true;
    });
    if (!ok) return;
    try {
      tapEffects(clientX, clientY, target, weak, gained);
    } catch (err) {
      logDiag('tap-effects', describeError(err));
    }
  };

  // Latest tapAt for the document listener below (it is bound once).
  const tapRef = useRef(tapAt);
  tapRef.current = tapAt;
  useEffect(() => {
    const inMine = (x: number, y: number) => {
      const r = mineRef.current?.getBoundingClientRect();
      return !!r && x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
    };
    /** One press at (x, y) whose first target is `target`: mine it, rescue it or log it. */
    const press = (target: Element | null, x: number, y: number) => {
      const mine = mineRef.current;
      if (!mine || !target) return;
      if (mine.contains(target)) {
        tapRef.current(x, y, mine);
      } else if (!inMine(x, y)) {
        return;
      } else if (shouldRescueTap(mine, target, x, y)) {
        logDiag('tap-rescued', describeElement(target));
        tapRef.current(x, y, mine);
      } else if (!target.closest(KNOWN_OVER_MINE)) {
        // A control or overlay took a tap on the Mine's area: harmless once, a clue if it repeats.
        logDiag('tap-blocked', describeElement(target));
      }
    };
    // Touch mines from touchstart, one tap per new finger. The Android WebView
    // (Chrome 158, Galaxy S21) can deliver a burst of touches with no pointerdown
    // at all, which left the Mine dead while the rest of the app (click based) worked.
    const onTouch = (e: TouchEvent) => {
      for (const t of Array.from(e.changedTouches)) {
        press(t.target instanceof Element ? t.target : null, t.clientX, t.clientY);
      }
    };
    // Mouse and pen still come through pointerdown; touch pointers are handled above.
    const onDown = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      press(e.target instanceof Element ? e.target : null, e.clientX, e.clientY);
    };
    document.addEventListener('touchstart', onTouch, { capture: true, passive: true });
    document.addEventListener('pointerdown', onDown, true);
    return () => {
      document.removeEventListener('touchstart', onTouch, true);
      document.removeEventListener('pointerdown', onDown, true);
    };
  }, []);

  const tapEffects = (
    clientX: number,
    clientY: number,
    target: HTMLElement,
    weak: boolean,
    gained: number,
  ) => {
    const settings = store.state.peek().settings;
    if (settings.haptics) void haptic(weak ? 'heavy' : 'light');
    tapRate.add(gained);

    const now = performance.now();
    const c = combo.current;
    c.n = now - c.last < COMBO_GAP_MS ? Math.min(c.n + 1, 24) : 0;
    c.last = now;
    audio?.playClip('mineTap', { rate: 1 + c.n * 0.025 + Math.random() * 0.04 });

    const rect = target.getBoundingClientRect();
    const b: Burst = {
      id: burstId++,
      x: clientX - rect.left,
      y: clientY - rect.top,
      text: gained > 0 ? `+${formatNumber(gained)}` : '+',
      dx: Math.round((Math.random() * 2 - 1) * 28),
      big: c.n >= 8,
    };
    bursts.value = [...bursts.value.slice(-11), b];
    setTimeout(() => (bursts.value = bursts.value.filter((x) => x.id !== b.id)), 800);

    if (fxReducedMotion()) return;
    // Gem squash and stretch, tilted toward the side that was hit.
    const gem = (live ? lodeRef.current?.body() : null) ?? gemRef.current;
    if (gem && typeof gem.animate === 'function') {
      const g = gem.getBoundingClientRect();
      const tilt = ((clientX - (g.left + g.width / 2)) / Math.max(1, g.width)) * 14;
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
      const at = { x: clientX, y: clientY };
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
      if (weak) {
        // Weak point: a heavy crit.
        ps.burst({
          ...at,
          count: 24,
          colors: ['#ffd166', '#ffffff', '#ff3b5c'],
          speed: 360,
          gravity: 300,
          lifeMs: 700,
          size: 5,
          shape: 'star',
        });
        ps.ring({ ...at, radius: 90, color: '#ffd166', lifeMs: 420, width: 5 });
        shake(stageRef.current, 5, 180);
      }
    }
    // A Dust mote flies to the HUD now and then (not every tap: rapid taps would flood it).
    if (gained > 0 && now - c.lastFly > 140) {
      c.lastFly = now;
      const batch = pendingBatch({ dust: gained });
      collectToBehindModals(
        'dust',
        { x: clientX, y: clientY },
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

  const dust = state.currencies.dust;
  const bought = state.run.mines;
  const cost = mineCost(state);
  const canBuy = dust >= cost;
  // Turrets still to buy before the next Seam, and what the whole push costs.
  const toSeam = nextSeamAt(bought) - bought;
  const seamCost = mineCostFor(bought, toSeam);
  const canSeam = dust >= seamCost;
  const stageRef = useRef<HTMLSpanElement>(null);
  const countRef = useRef<HTMLSpanElement>(null);

  const buy = (n: number) => {
    const seamsBefore = seamsFor(store.state.peek().run.mines);
    let done = 0;
    for (let i = 0; i < n; i++) {
      // Only the first purchase may toast: a short push stops quietly.
      if (i === 0) {
        if (dispatch(() => (store.actions.buyMine(), true)) !== true) break;
      } else {
        if (store.state.peek().currencies.dust < mineCost(store.state.peek())) break;
        store.actions.buyMine();
      }
      done++;
    }
    if (done === 0) return;
    const s = store.state.peek();
    const struck = seamsFor(s.run.mines) > seamsBefore;
    if (s.settings.haptics) void haptic(struck ? 'success' : 'medium');
    // A Seam is voiced by the engine's seam.struck event (audio EVENT_CLIPS).
    if (!struck) audio?.playClip('coin', { rate: 1.15 });
    pop(countRef.current, struck ? 1.6 : 1);
    if (struck) {
      pushBanner({
        tone: 'seam',
        title: `Seam ${seamsFor(s.run.mines)} struck`,
        text: `All turret output x${formatMult(seamMultiplier(s.run.mines))}. Next Seam at ${nextSeamAt(s.run.mines)} turrets.`,
      });
    }
    if (fxReducedMotion()) return;
    const ps = fx();
    const stage = stageRef.current;
    if (!ps || !stage) return;
    const at = centerOf(stage);
    ps.ring({
      ...at,
      radius: struck ? 170 : 110,
      color: cssVar('--accent', '#b388ff'),
      lifeMs: struck ? 600 : 380,
      width: struck ? 5 : 3,
    });
    if (struck) {
      shake(stage, 6, 320);
      ps.burst({
        ...at,
        count: 36,
        colors: [...MINE_COLORS, '#ffffff', '#ffc145'],
        speed: 380,
        gravity: 420,
        lifeMs: 900,
        size: 4,
        shape: 'shard',
      });
    }
  };

  return (
    <div class="stack" data-testid="screen-mine">
      <button
        type="button"
        class={`mine${fighting ? ' mine--boss' : ''}`}
        ref={mineRef}
        aria-label={
          fighting ? 'Tap the boss; tap the weak point for a big hit' : 'Tap the lode for Dust'
        }
        data-testid="mine-tap"
      >
        {live && (
          <Guard name="LodeHud">
            <LodeHud source={lodeSource} content={store.content} />
          </Guard>
        )}
        <span class="mine__stage" ref={stageRef}>
          {live ? (
            <Guard name="Lode">
              <Lode
                source={lodeSource}
                content={store.content}
                still={still}
                haptics={state.settings.haptics}
                handle={lodeRef}
              />
            </Guard>
          ) : (
            <span ref={gemRef} class="mine__gem" aria-hidden="true">
              <Gem cut="trillion" colors={MINE_COLORS} rarity="epic" size={136} />
            </span>
          )}
          <Guard name="Turrets">
            <Turrets
              count={turretLab ? turretLab.params.turrets : miners}
              fireRateLevel={state.run.upgrades[FIRE_RATE_UPGRADE] ?? 0}
              shotsPerS={
                turretLab
                  ? turretLab.params.rate
                  : fire.shotsPerS * (fire.overcharged ? fire.overchargeMult : 1)
              }
              look={turretLab ? turretLab.look : lookFromBattery(battery)}
              still={still}
              onHit={held.take}
              onBolt={live ? (x, y) => lodeRef.current?.hit(x, y) : undefined}
            />
          </Guard>
        </span>
        {live ? (
          <Guard name="LodePreview">
            <LodePreview source={lodeSource} />
          </Guard>
        ) : (
          <span class="mine__label">Tap to mine</span>
        )}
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
      {/* Turret expansion mount slots (T3, T6): render nothing until their packages land. */}
      {/* Elemental Realms (E6): realm backdrop, rule FX and the Seed tray. */}
      <Guard name="RealmMine">
        <RealmMine stage={stageRef} lode={lodeSource} still={still} />
      </Guard>
      <Guard name="VolleyButton">
        <VolleyButton stage={stageRef} />
      </Guard>
      {/* Hardpoint ults (H3): the ult bar under the Mine and the screen moments. */}
      <Guard name="UltBar">
        <UltBar stage={stageRef} still={still} />
      </Guard>
      {/* Rates and turret buying sit right under the stage: visible while mining. */}
      <div class="mine-bar" data-testid="mine-bar">
        <dl class="mine-rates">
          <div class="mine-rate">
            <dt>
              <span class="mine-rate__count" ref={countRef}>
                {formatNumber(owned)}
              </span>{' '}
              {owned === 1 ? 'turret' : 'turrets'}
            </dt>
            <dd>
              <span data-testid="mine-income">{formatNumber(breakdown.total)}</span> Dust/s
            </dd>
          </div>
          <div class="mine-rate">
            <dt>Taps</dt>
            <dd>
              <span data-testid="mine-tap-income">{formatNumber(tapRate.rate.value)}</span> Dust/s
            </dd>
          </div>
        </dl>
        <div class="buy-row">
          <button
            type="button"
            class={`btn buy ${canBuy ? 'buy--ready' : 'btn--dim'}`}
            onClick={() => buy(1)}
            data-testid="buy-mine"
            data-affordable={canBuy ? 'true' : 'false'}
          >
            <span
              class="buy__fill"
              aria-hidden="true"
              style={{ transform: `scaleX(${Math.min(1, dust / cost)})` }}
            />
            <span class="buy__text">
              Buy turret
              <small>
                {formatNumber(cost)} Dust
                {canBuy ? '' : ` · ${timeToAfford(dust, cost, income)}`}
              </small>
            </span>
          </button>
          {toSeam > 1 && (
            <button
              type="button"
              class={`btn buy ${canSeam ? 'buy--ready' : 'btn--dim'}`}
              onClick={() => buy(toSeam)}
              data-testid="buy-seam"
              data-affordable={canSeam ? 'true' : 'false'}
              aria-label={`Buy ${toSeam} turrets to reach the next Seam for ${formatNumber(seamCost)} Dust`}
            >
              <span
                class="buy__fill"
                aria-hidden="true"
                style={{ transform: `scaleX(${Math.min(1, dust / seamCost)})` }}
              />
              <span class="buy__text">
                Buy {toSeam} to Seam
                <small>
                  {formatNumber(seamCost)} Dust
                  {canSeam ? '' : ` · ${timeToAfford(dust, seamCost, income)}`}
                </small>
              </span>
            </button>
          )}
        </div>
        {/* Boss Challenge sits right below Buy turret: visible while mining, outside the tap area. */}
        {live && (
          <Guard name="BossPanel">
            <BossPanel
              source={lodeSource}
              onChallenge={() => dispatch(() => (lodeSource.challenge(), true))}
            />
          </Guard>
        )}
      </div>
      <Guard name="Emplacements">
        <Emplacements
          stage={stageRef}
          still={still}
          onBolt={live ? (x, y) => lodeRef.current?.hit(x, y) : undefined}
        />
      </Guard>
      <Guard name="SocketStrip">
        <SocketStrip />
      </Guard>

      <Guard name="Colossus">
        <Colossus />
      </Guard>

      <Guard name="PowerPanel">
        <PowerPanel breakdown={breakdown} state={state} onNavigate={onNavigate}>
          {/* Turret expansion mount slot (T8): the Battery entry and sheet. */}
          <BatteryEntry />
        </PowerPanel>
      </Guard>
    </div>
  );
}
