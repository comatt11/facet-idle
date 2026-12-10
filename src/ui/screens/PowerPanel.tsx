/**
 * Mine "Power" panel (coherence pass PR 2): where Dust per second comes from.
 * One row per engine income factor (incomeBreakdown), each with its multiplier
 * and a link to the screen that raises it. The rows multiply to the Dust / s
 * at the top. Add a row: one entry in powerRows (a mastery row joins here).
 */
import type { ComponentChildren, RefObject } from 'preact';
import type { GameState, IncomeBreakdown, IncomeFactorId } from '@facet/engine';
import { ECONOMY, formatDuration, formatNumber, nextSeamAt, seamMultiplier } from '@facet/engine';
import { Panel } from '../components/Panel';
import type { NavTarget } from '../screens';

/** Multipliers keep one decimal while small: x2.1, x4.4, x19.4, then x86, x1.2K. */
export const formatMult = (m: number): string =>
  m < 100 ? String(Math.round(m * 10) / 10) : formatNumber(m);

/** Power rows: two decimals under x2 so a small bonus never reads as x1 (x1.04). */
export const formatFactor = (m: number): string =>
  m < 2 && m !== 1 ? m.toFixed(2) : formatMult(m);

export interface PowerRow {
  id: IncomeFactorId | (string & {});
  label: string;
  /** Short reason under the label: "37 turrets", "Level 3". */
  detail: ComponentChildren;
  /** Right column: "39 / s" for the base row, "x4.4" for multipliers. */
  value: string;
  /** Where the factor is raised. No route: it is raised on this screen. */
  route?: NavTarget;
  /** Extra line under the row (Seam pips). */
  below?: ComponentChildren;
  /** Burst rows glow while active. */
  hot?: boolean;
}

const OVERCHARGE_UPGRADE = 'rich-veins';
const PRISM_LIGHT = 'prism-light';

/** Rows in display order. Pure so the order and visibility rules are unit tested. */
export function powerRows(
  b: IncomeBreakdown,
  s: GameState,
  countRef?: RefObject<HTMLSpanElement | null>,
): PowerRow[] {
  const v = new Map(b.factors.map((f) => [f.id, f.value]));
  const at = (id: IncomeFactorId): number => v.get(id) ?? 1;
  const mult = (id: IncomeFactorId): string => `x${formatFactor(at(id))}`;
  const bought = s.run.mines;
  const toSeam = nextSeamAt(bought) - bought;
  const rows: PowerRow[] = [
    {
      id: 'turrets',
      label: 'Turrets',
      detail: (
        <>
          <span data-testid="mine-count" {...(countRef ? { ref: countRef } : {})}>
            {formatNumber(b.turrets)}
          </span>{' '}
          {b.turrets === 1 ? 'turret' : 'turrets'} firing
        </>
      ),
      value: `${formatNumber(at('turrets'))} / s`,
    },
    {
      id: 'seam',
      label: 'Seam',
      detail: `x${formatMult(seamMultiplier(nextSeamAt(bought)))} at ${nextSeamAt(bought)} bought`,
      value: mult('seam'),
      below: (
        <span class="seam__pips" data-testid="mine-seam" aria-hidden="true">
          {Array.from({ length: ECONOMY.seamStep }, (_, i) => (
            <span
              key={i}
              class={`seam__pip ${i < ECONOMY.seamStep - toSeam ? 'seam__pip--on' : ''}`}
            />
          ))}
        </span>
      ),
    },
    {
      id: 'turretUpgrades',
      label: 'Turret upgrades',
      detail: 'Fire rate, bolts, crits',
      value: mult('turretUpgrades'),
      route: { screen: 'upgrades', segment: 'mining' },
    },
    {
      id: 'collection',
      label: 'Collection',
      detail: `${Object.keys(s.collection).length} gems, stars add more`,
      value: mult('collection'),
      route: { screen: 'collection', segment: 'gems' },
    },
    {
      id: 'renown',
      label: 'Renown',
      detail: `${new Set(s.trophiesClaimed).size} trophies claimed`,
      value: mult('renown'),
      route: { screen: 'goals' },
    },
  ];
  if (at('radiant') > 1) {
    const n = Object.values(s.collection).filter((e) => e.radiant).length;
    rows.push({
      id: 'radiant',
      label: 'Radiant',
      detail: `${n} Radiant ${n === 1 ? 'gem' : 'gems'}`,
      value: mult('radiant'),
      route: { screen: 'collection', segment: 'workshop' },
    });
  }
  if (at('prismLight') > 1 || s.refines > 0) {
    rows.push({
      id: 'prismLight',
      label: 'Prism Light',
      detail: `Level ${s.prismPerks[PRISM_LIGHT] ?? 0}`,
      value: mult('prismLight'),
      route: { screen: 'upgrades', segment: 'prisms' },
    });
  }
  const overcharge = (s.run.upgrades[OVERCHARGE_UPGRADE] ?? 0) > 0;
  const frenzy = s.glint.frenzyLeftS > 0;
  if (overcharge || frenzy) {
    const v = s.run.volley;
    const parts: string[] = [];
    if (frenzy) parts.push(`Frenzy ${Math.ceil(s.glint.frenzyLeftS)}s left`);
    if (overcharge)
      parts.push(
        v.activeForS > 0
          ? `Volley ${formatDuration(v.activeForS)} left`
          : v.charges > 0
            ? `${v.charges} Volley ${v.charges === 1 ? 'charge' : 'charges'} ready`
            : `Volley in ${formatDuration(v.nextInS)}`,
      );
    rows.push({
      id: 'burst',
      label: overcharge && frenzy ? 'Volley + Frenzy' : overcharge ? 'Volley' : 'Frenzy',
      detail: <span data-testid="mine-overcharge">{parts.join(' · ')}</span>,
      value: mult('burst'),
      hot: at('burst') > 1,
    });
  }
  if (v.has('other')) rows.push({ id: 'other', label: 'Other', detail: '', value: mult('other') });
  return rows;
}

export function PowerPanel({
  breakdown,
  state,
  tapRate,
  onNavigate,
  countRef,
  mastery,
  children,
}: {
  breakdown: IncomeBreakdown;
  state: GameState;
  /** Tap Dust / s, measured by the screen (not part of the idle product). */
  tapRate: number;
  onNavigate?: ((to: NavTarget) => void) | undefined;
  /** The turret count (buy pops it). */
  countRef?: RefObject<HTMLSpanElement | null>;
  /** Lode mastery in the current layer: lode damage, shown apart from the Dust product. */
  mastery?: { family: string; mastery: number; masteryMult: number } | null | undefined;
  /** Slot under the rows: entry points such as the planned Battery sheet (turret plan T8). */
  children?: ComponentChildren;
}) {
  const rows = powerRows(breakdown, state, countRef);
  return (
    <Panel title="Power" testId="power">
      <div class="power__total">
        <span class="power__total-label">Dust / s</span>
        <span class="power__total-value" data-testid="mine-income">
          {formatNumber(breakdown.total)}
        </span>
      </div>
      <ul class="power__rows">
        {rows.map((r) => {
          const body = (
            <>
              <span class="power__text">
                <span class="power__label">{r.label}</span>
                <span class="power__detail">{r.detail}</span>
              </span>
              <span class="power__value">{r.value}</span>
              {r.route && (
                <span class="power__go" aria-hidden="true">
                  ›
                </span>
              )}
            </>
          );
          return (
            <li
              key={r.id}
              class={`power__row${r.hot ? ' power__row--hot' : ''}`}
              data-factor={r.id}
            >
              {r.route && onNavigate ? (
                <button
                  type="button"
                  class="power__line power__line--link"
                  onClick={() => onNavigate(r.route!)}
                  data-testid={`power-${r.id}`}
                >
                  {body}
                </button>
              ) : (
                <div class="power__line" data-testid={`power-${r.id}`}>
                  {body}
                </div>
              )}
              {r.below}
            </li>
          );
        })}
      </ul>
      {mastery && (
        <div class="power__row power__damage" data-factor="mastery">
          <button
            type="button"
            class="power__line power__line--link"
            onClick={() => onNavigate?.({ screen: 'collection', segment: 'gems' })}
            data-testid="power-mastery"
          >
            <span class="power__text">
              <span class="power__label">
                {mastery.family.charAt(0).toUpperCase() + mastery.family.slice(1)} mastery
              </span>
              <span class="power__detail">
                Lode damage here, not Dust · {Math.round(mastery.mastery * 100)}%
              </span>
            </span>
            <span class="power__value">x{formatFactor(mastery.masteryMult)}</span>
            <span class="power__go" aria-hidden="true">
              ›
            </span>
          </button>
        </div>
      )}
      {children}
      <dl class="kv power__foot">
        <div>
          <dt>Tap Dust / s</dt>
          <dd data-testid="mine-tap-income">{formatNumber(tapRate)}</dd>
        </div>
        <div>
          <dt>Run time</dt>
          <dd>{formatDuration(state.run.elapsedS)}</dd>
        </div>
      </dl>
    </Panel>
  );
}
