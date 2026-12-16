import type { BoosterEffectDef, BoosterEffectId, BoosterRarity } from '@facet/content';
import { BOOSTER_RARITY_NAMES, boosterEffectDef, boosterText } from '@facet/content';
import { RARITY_COLOR, valueLabel } from './boosters';

type Glyph = BoosterEffectDef['glyph'];

/** 16x16 pixel glyphs, one per effect, in the chunky Mine style. currentColor fills. */
const GLYPHS: Record<Glyph, string[]> = {
  // Each string: "x,y,w,h[,o]" rects; o = opacity.
  turret: ['9,2,2,7', '8,1,4,2,.8', '5,7,7,4', '6,6,5,1', '3,11,11,2,.75', '2,13,13,2,.55'],
  coin: ['5,2,6,1', '3,3,10,1', '2,4,12,8', '3,12,10,1', '5,13,6,1', '7,5,2,6,.45', '6,6,4,1,.45'],
  crit: ['7,1,2,14', '1,7,14,2', '4,4,2,2', '10,4,2,2', '4,10,2,2', '10,10,2,2', '6,6,4,4,.6'],
  skull: ['4,2,8,2', '3,4,10,6', '4,10,8,2', '5,12,2,2', '9,12,2,2', '5,6,2,2,.25', '9,6,2,2,.25'],
  bolt: ['8,1,4,2', '6,3,4,3', '4,6,8,2', '7,8,4,2', '5,10,4,2', '4,12,3,3'],
  tag: ['2,6,4,4', '6,3,8,10', '3,5,3,6,.7', '9,6,2,2,.3'],
  clover: ['3,3,4,4', '9,3,4,4', '3,8,4,4', '9,8,4,4', '6,6,4,4', '7,11,2,4,.7'],
  pack: ['3,2,10,12', '4,1,8,1,.7', '3,6,10,1,.45', '6,8,4,4,.55'],
  eye: ['2,7,12,2', '3,5,10,6,.6', '5,4,6,8,.35', '6,6,4,4', '7,7,1,1,.2'],
  shard: ['7,1,2,3', '6,4,4,3', '5,7,6,3', '4,10,8,2', '6,12,4,3,.7'],
  prism: ['7,2,2,2', '6,4,4,2', '5,6,6,2', '4,8,8,2', '3,10,10,2', '2,12,12,2', '7,6,1,6,.35'],
  key: ['2,4,6,6', '4,6,2,2,.2', '8,6,7,2', '12,8,2,3', '10,8,1,2'],
  moon: ['5,2,6,2', '3,4,4,8', '5,12,6,2', '11,3,2,2,.5', '7,4,2,2,.3'],
  flag: ['3,1,2,14', '5,2,8,2', '5,4,9,3', '5,7,7,2', '1,14,6,1,.6'],
};

export function BoosterGlyph({
  effect,
  class: cls = '',
}: {
  effect: BoosterEffectId;
  class?: string;
}) {
  const def = boosterEffectDef(effect);
  return (
    <svg
      class={`booster-glyph ${cls}`}
      viewBox="0 0 16 16"
      shape-rendering="crispEdges"
      aria-hidden="true"
    >
      {GLYPHS[def.glyph].map((r, i) => {
        const [x, y, w, h, o] = r.split(',').map(Number);
        return (
          <rect key={i} x={x} y={y} width={w} height={h} fill="currentColor" opacity={o ?? 1} />
        );
      })}
    </svg>
  );
}

/** Kept for the Mine battery sheet and older imports. */
export const TurretGlyph = ({ class: cls = '' }: { class?: string }) => (
  <BoosterGlyph effect="overdrive" class={cls} />
);

export interface BoosterCardProps {
  effect: BoosterEffectId;
  rarity: BoosterRarity;
  /** 'back' shows the back; 'front' the face. */
  side?: 'back' | 'front';
  selected?: boolean;
  /** Owned copies of this effect already (forge: "You have 2"). */
  owned?: number;
  onSelect?: (() => void) | undefined;
  index?: number;
}

/** A face-up (or face-down) booster card, the forge size: three fit across 360 px. */
export function BoosterCard({
  effect,
  rarity,
  side = 'front',
  selected = false,
  owned = 0,
  onSelect,
  index = 0,
}: BoosterCardProps) {
  const def = boosterEffectDef(effect);
  const front = side === 'front';
  return (
    <button
      type="button"
      class={`booster booster--${rarity}${front ? ' booster--front' : ''}${selected ? ' booster--selected' : ''}`}
      style={{ '--booster-color': def.color, '--rarity-color': RARITY_COLOR[rarity], '--i': index }}
      data-testid="booster-card"
      data-effect={effect}
      data-rarity={rarity}
      aria-pressed={selected}
      aria-label={`${BOOSTER_RARITY_NAMES[rarity]} ${def.name}: ${boosterText(effect, rarity)}`}
      disabled={!front || !onSelect}
      onClick={onSelect}
    >
      <span class="booster__inner">
        <span class="booster__back" aria-hidden="true">
          <span class="booster__back-gem" />
        </span>
        <span class="booster__face" aria-hidden="true">
          <span class="booster__rarity">{BOOSTER_RARITY_NAMES[rarity]}</span>
          <BoosterGlyph effect={effect} class="booster__glyph" />
          <span class="booster__name">{def.name}</span>
          <span class="booster__value">{valueLabel(effect, rarity)}</span>
          <span class="booster__text">{boosterText(effect, rarity)}</span>
          {owned > 0 && <span class="booster__owned">You have {owned}</span>}
        </span>
      </span>
    </button>
  );
}
