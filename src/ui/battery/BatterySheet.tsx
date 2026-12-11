/**
 * Battery sheet (T8): the basic battery's stats and the lode-damage chain
 * (Derived.battery.chain). The chain's product is lode damage per second on a
 * Plain lode; each link says what raises it.
 */
import type { BatteryView, DamageChainLink } from '@facet/engine';
import { ECONOMY, formatNumber } from '@facet/engine';
import { formatPct, formatRate } from './node-values';

const LINKS: Record<DamageChainLink['id'], { label: string; detail: string }> = {
  turrets: { label: 'Turrets', detail: 'Bought on the Mine, plus Extra Turret' },
  seam: { label: 'Seam', detail: 'Every Seam struck this run' },
  fireRate: { label: 'Fire rate', detail: 'Rapid Fire and Overclock' },
  bolts: { label: 'Bolts per shot', detail: 'Twin Barrels' },
  crits: { label: 'Crits', detail: 'Crit Cores and Hot Bolts, on average' },
  boosters: { label: 'Booster cards', detail: `x${ECONOMY.turretBoostPerSet} per completed set` },
  income: { label: 'Base output', detail: 'Dust per turret per second before the above' },
  volley: { label: 'Overcharge', detail: 'While the battery is overcharged' },
  ring: { label: 'Damage bonus', detail: 'Hardpoints, sockets and boss bonuses' },
};

const linkValue = (l: DamageChainLink): string =>
  l.id === 'turrets'
    ? formatNumber(l.value)
    : l.id === 'income'
      ? `${formatNumber(l.value)} / s`
      : `x${l.value < 10 ? String(Math.round(l.value * 100) / 100) : l.value < 100 ? String(Math.round(l.value * 10) / 10) : formatNumber(l.value)}`;

export const chainProduct = (chain: readonly DamageChainLink[]): number =>
  chain.reduce((p, l) => p * l.value, 1);

export function BatterySheet({ battery, onClose }: { battery: BatteryView; onClose: () => void }) {
  const b = battery;
  const v = b.volley;
  return (
    <div class="sheet-backdrop" onClick={onClose} data-testid="battery-sheet">
      <div
        class="sheet battery-sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby="battery-sheet-title"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 id="battery-sheet-title" class="sheet__title">
          Battery
        </h2>
        <div class="sheet__body">
          <dl class="kv battery-sheet__stats">
            <div>
              <dt>Turrets</dt>
              <dd data-testid="bs-turrets">{formatNumber(b.turrets)}</dd>
            </div>
            <div>
              <dt>Plating rank</dt>
              <dd data-testid="bs-rank">{b.rank}</dd>
            </div>
            <div>
              <dt>Shots / s per turret</dt>
              <dd data-testid="bs-rate">{formatRate(b.shotsPerS)}</dd>
            </div>
            <div>
              <dt>Bolts per shot</dt>
              <dd data-testid="bs-bolts">{b.boltsPerShot}</dd>
            </div>
            <div>
              <dt>Crit chance</dt>
              <dd data-testid="bs-crit">
                {formatPct(b.critChance)} for x{formatNumber(b.critMult)}
              </dd>
            </div>
            <div>
              <dt>Barrel heat</dt>
              <dd>{Math.round(b.heat * 100)}%</dd>
            </div>
            {v.owned && (
              <div>
                <dt>Overcharge</dt>
                <dd>
                  {v.active
                    ? `Firing, ${Math.ceil(v.activeForS)} s left`
                    : `x${formatNumber(v.mult)} in ${Math.ceil(v.nextInS)} s`}
                </dd>
              </div>
            )}
          </dl>
          <h3 class="battery-sheet__head">Lode damage</h3>
          <ul class="battery-sheet__chain" data-testid="bs-chain">
            {b.chain.map((l) => (
              <li key={l.id} class="battery-sheet__link" data-link={l.id}>
                <span class="battery-sheet__text">
                  <span class="battery-sheet__label">{LINKS[l.id]?.label ?? l.id}</span>
                  <span class="battery-sheet__detail">{LINKS[l.id]?.detail ?? ''}</span>
                </span>
                <span class="battery-sheet__value">{linkValue(l)}</span>
              </li>
            ))}
            <li class="battery-sheet__link battery-sheet__link--total">
              <span class="battery-sheet__text">
                <span class="battery-sheet__label">Damage / s</span>
                <span class="battery-sheet__detail">On a Plain lode</span>
              </span>
              <span class="battery-sheet__value" data-testid="bs-total">
                {formatNumber(chainProduct(b.chain))}
              </span>
            </li>
          </ul>
        </div>
        <div class="sheet__actions">
          <button type="button" class="btn" onClick={onClose} data-testid="battery-sheet-close">
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
