/**
 * Volley button (T3). Sits over the lower right of the Mine (same grid cell as
 * the tap target, never inside it, so it stays a real button and a tap on it
 * never mines). A ring shows the meter (or the burst left while firing), pips
 * show banked charges, and the Glint Frenzy timer sits beside it.
 *
 * Auto-Volley on (default): the ring fills and the Volley fires by itself; the
 * button reads "Auto" and a tap says where the switch is. Off: charges bank up to the bank size
 * and a tap fires one. Under ?debug&lab=turrets the lab's volley= and fill=
 * drive it (display only).
 */
import type { RefObject } from 'preact';
import { useLayoutEffect, useState } from 'preact/hooks';
import { createPortal } from 'preact/compat';
import { formatDuration, type VolleyView } from '@facet/engine';
import { dispatch, pushToast } from '../dispatch';
import { shake } from '../fx';
import { haptic } from '../platform';
import { useStore } from '../store-context';
import type { VolleyPhase } from './look';
import { coreGlow } from './render/volley-fx';
import { useTurretLab, type TurretLabParams } from './TurretLab';
import './volley.css';

export interface VolleyButtonProps {
  /** The Mine stage (gem centre = its centre). Shaken when a Volley is fired by hand. */
  stage: RefObject<HTMLElement | null>;
}

const RING_R = 24;
const RING_C = 2 * Math.PI * RING_R;

/** A VolleyView for the lab's volley= / fill= parameters. */
export function labVolleyView(p: TurretLabParams): VolleyView {
  const on = p.volley !== 'none';
  return {
    owned: on,
    auto: p.volley === 'charging',
    charges: p.volley === 'ready' ? 1 : 0,
    bank: 2,
    fill: p.volley === 'charging' ? p.fill : p.volley === 'ready' ? p.fill : 0,
    nextInS: Math.round(60 * (1 - p.fill)),
    active: p.volley === 'firing',
    activeForS: p.volley === 'firing' ? 3 : 0,
    durationS: 5,
    mult: 10,
  };
}

/** One line of Volley status, for the button's label and the Power panel. */
export function volleyStatus(v: VolleyView): string {
  if (!v.owned) return '';
  if (v.active) return `Volley ${v.mult}x, ${formatDuration(Math.ceil(v.activeForS))} left`;
  const next = `next in ${formatDuration(Math.ceil(v.nextInS))}`;
  if (v.auto) return `Auto-Volley ${next}`;
  if (v.charges > 0) return `Volley ready (${v.charges}/${v.bank}), ${next}`;
  return `Volley ${next}`;
}

/** The core glow, portalled into the stage behind the turrets' fx. */
function CoreGlow({
  stage,
  phase,
  fill,
}: {
  stage: VolleyButtonProps['stage'];
  phase: VolleyPhase;
  fill: number;
}) {
  const [host, setHost] = useState<HTMLElement | null>(null);
  useLayoutEffect(() => setHost(stage.current), [stage]);
  if (!host || phase === 'none') return null;
  const g = coreGlow(phase, fill);
  return createPortal(
    <span
      class={`volley-core volley-core--${phase}`}
      aria-hidden="true"
      data-testid="volley-core"
      style={{ opacity: g.opacity, transform: `scale(${g.scale})` }}
    />,
    host,
  );
}

export function VolleyButton({ stage }: VolleyButtonProps) {
  const store = useStore();
  const lab = useTurretLab(store.content);
  const live = store.derived.battery.value.volley;
  const v = lab ? labVolleyView(lab.params) : live;
  const frenzyS = store.state.value.glint.frenzyLeftS;
  if (!v.owned && frenzyS <= 0) return null;

  const firing = v.active;
  const ready = !firing && v.charges > 0;
  const canFire = !lab && !v.auto && ready;
  const ring = firing ? (v.durationS > 0 ? v.activeForS / v.durationS : 0) : v.fill;
  const state = firing ? 'firing' : ready ? 'ready' : v.auto ? 'auto' : 'charging';

  const fire = () => {
    if (lab) return;
    if (v.auto) {
      pushToast(
        'Auto-Volley is on. Switch it off in Upgrades > Prisms > Automation to bank charges.',
      );
      return;
    }
    if (!canFire) return;
    const ok = dispatch(() => (store.actions.fireVolley(), true));
    if (!ok) return;
    shake(stage.current, 5, 260);
    if (store.state.peek().settings.haptics) void haptic('heavy');
  };

  const phase: VolleyPhase = !v.owned ? 'none' : firing ? 'firing' : ready ? 'ready' : 'charging';

  return (
    <div class="volley" data-testid="volley">
      <CoreGlow stage={stage} phase={phase} fill={v.fill} />
      {frenzyS > 0 && (
        <span class="volley__frenzy" data-testid="volley-frenzy">
          Frenzy {formatDuration(Math.ceil(frenzyS))}
        </span>
      )}
      {v.owned && (
        <button
          type="button"
          class={`volley__btn volley__btn--${state}`}
          disabled={!canFire && !v.auto}
          onClick={fire}
          aria-label={
            canFire
              ? `Fire Volley: ${v.mult}x fire rate for ${v.durationS} seconds`
              : volleyStatus(v)
          }
          aria-disabled={!canFire}
          data-testid="volley-button"
          data-state={state}
          data-charges={v.charges}
        >
          <svg class="volley__ring" viewBox="0 0 56 56" aria-hidden="true">
            <circle class="volley__track" cx="28" cy="28" r={RING_R} />
            <circle
              class="volley__fill"
              cx="28"
              cy="28"
              r={RING_R}
              stroke-dasharray={RING_C}
              stroke-dashoffset={RING_C * (1 - Math.min(1, Math.max(0, ring)))}
            />
          </svg>
          <span class="volley__label" aria-hidden="true">
            {firing ? `${v.mult}x` : ready && !v.auto ? 'FIRE' : `${Math.ceil(v.nextInS)}s`}
          </span>
          {!v.auto && (
            <span class="volley__pips" aria-hidden="true">
              {Array.from({ length: v.bank }, (_, i) => (
                <i key={i} class={i < v.charges ? 'on' : ''} />
              ))}
            </span>
          )}
          <span class="volley__cap" aria-hidden="true">
            {v.auto ? 'Auto' : 'Volley'}
          </span>
        </button>
      )}
    </div>
  );
}
