import type { SetBonusDef } from '@facet/content';
import { boostPerCard } from './boosters';

/** Pixel turret, the same chunky look as the Mine battery. */
export function TurretGlyph({ class: cls = '' }: { class?: string }) {
  return (
    <svg
      class={`booster-turret ${cls}`}
      viewBox="0 0 16 16"
      shape-rendering="crispEdges"
      aria-hidden="true"
    >
      {/* barrel */}
      <rect x="9" y="2" width="2" height="7" fill="currentColor" />
      <rect x="8" y="1" width="4" height="2" fill="currentColor" opacity="0.8" />
      {/* dome */}
      <rect x="5" y="7" width="7" height="4" fill="currentColor" />
      <rect x="6" y="6" width="5" height="1" fill="currentColor" />
      <rect x="6" y="8" width="2" height="1" fill="#fff" opacity="0.7" />
      {/* plinth */}
      <rect x="3" y="11" width="11" height="2" fill="currentColor" opacity="0.75" />
      <rect x="2" y="13" width="13" height="2" fill="currentColor" opacity="0.55" />
    </svg>
  );
}

export interface BoosterCardProps {
  set: SetBonusDef;
  color: string;
  tier: 1 | 2 | 3 | 4;
  size: 'lg' | 'sm';
  /** Reveal: 'back' shows the back, 'front' flips to the face. Strip cards are always face up. */
  side?: 'back' | 'front';
}

export function BoosterCard({ set, color, tier, size, side = 'front' }: BoosterCardProps) {
  const x = boostPerCard();
  return (
    <div
      class={`booster booster--${size} booster--t${tier}${side === 'front' ? ' booster--front' : ''}`}
      style={{ '--booster-color': color }}
      data-set-id={set.id}
      data-testid={size === 'lg' ? 'booster-card' : 'booster-mini'}
      title={size === 'sm' ? `${set.name}: turrets x${x}` : undefined}
    >
      <div class="booster__inner">
        <div class="booster__back" aria-hidden="true">
          <TurretGlyph class="booster__back-glyph" />
          {size === 'lg' && <span class="booster__back-word">Booster</span>}
        </div>
        <div class="booster__face">
          {size === 'lg' && <span class="booster__kind">Booster card</span>}
          <TurretGlyph class="booster__glyph" />
          <span class="booster__mult">x{x}</span>
          {size === 'lg' && <span class="booster__what">All turrets, forever</span>}
          {size === 'lg' && <span class="booster__set">{set.name}</span>}
        </div>
      </div>
    </div>
  );
}
