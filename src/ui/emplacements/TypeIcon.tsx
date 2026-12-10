import type { EmplacementTypeId } from '@facet/content';
import { GEM_FOOT, PLINTH, markGemSprite, plinthPalette, plinthSprite } from './plinth';
import { markLook, paletteFor, spritePaths, spriteSize } from './sprites';

/** A hardpoint turret as crisp SVG pixels at its Armory Mark: base plus its head pointing right. */
const CACHE = new Map<string, ReturnType<typeof build>>();

function build(type: EmplacementTypeId, mark: number) {
  const look = markLook(type, mark);
  const pal = plinthPalette(look, paletteFor(look));
  const gem = markGemSprite(mark);
  return {
    base: spritePaths(look.base, pal),
    head: look.head ? spritePaths(look.head, pal) : [],
    plinth: spritePaths(plinthSprite(type, mark), pal),
    gem: gem ? spritePaths(gem, pal) : [],
    gemSize: gem ? spriteSize(gem) : { w: 0, h: 0 },
  };
}

export function TypeIcon({
  type,
  size = 40,
  dim = false,
  mark = 1,
  plinth = false,
}: {
  type: EmplacementTypeId;
  size?: number;
  dim?: boolean;
  /** Armory Mark (1..5). */
  mark?: number;
  /** Stand it on its plinth (with the Mark gem), as on the ring. */
  plinth?: boolean;
}) {
  const look = markLook(type, mark);
  const key = `${type}:${mark}`;
  let paths = CACHE.get(key);
  if (!paths) CACHE.set(key, (paths = build(type, mark)));
  const b = spriteSize(look.base);
  const head = look.head;
  // Head pivot sits on the base pivot.
  const ox = head ? look.base.pivot.x - head.pivot.x : 0;
  const oy = head ? look.base.pivot.y - head.pivot.y : 0;
  const hs = head ? spriteSize(head) : { w: 0, h: 0 };
  // Plinth top-left in base pixels (the base foot stands on its lip, centred).
  const plx = b.w / 2 - PLINTH.w / 2;
  const ply = b.h - PLINTH.lip;
  const minX = Math.min(0, ox, plinth ? plx : 0);
  const minY = Math.min(0, oy);
  const maxX = Math.max(b.w, ox + hs.w, plinth ? plx + PLINTH.w : 0);
  const maxY = Math.max(b.h, oy + hs.h, plinth ? ply + PLINTH.h : 0);
  const w = maxX - minX;
  const h = maxY - minY;
  const side = Math.max(w, h);
  const vx = minX - (side - w) / 2;
  const vy = minY - (side - h) / 2;
  return (
    <svg
      class={`hp-icon${dim ? ' hp-icon--dim' : ''}`}
      width={size}
      height={size}
      viewBox={`${vx} ${vy} ${side} ${side}`}
      shape-rendering="crispEdges"
      aria-hidden="true"
      data-type={type}
      data-mark={mark}
    >
      {plinth && (
        <g transform={`translate(${plx} ${ply})`}>
          {paths.plinth.map((p) => (
            <path key={`p${p.fill}`} fill={p.fill} d={p.d} />
          ))}
        </g>
      )}
      {paths.base.map((p) => (
        <path key={`b${p.fill}`} fill={p.fill} d={p.d} />
      ))}
      {head && (
        <g transform={`translate(${ox} ${oy})`}>
          {paths.head.map((p) => (
            <path key={`h${p.fill}`} fill={p.fill} d={p.d} />
          ))}
        </g>
      )}
      {plinth && paths.gem.length > 0 && (
        <g
          transform={`translate(${plx + GEM_FOOT.x - paths.gemSize.w / 2} ${
            ply + GEM_FOOT.y - paths.gemSize.h
          })`}
        >
          {paths.gem.map((p) => (
            <path key={`g${p.fill}`} fill={p.fill} d={p.d} />
          ))}
        </g>
      )}
      {type === 'resonator' && (
        <circle
          cx={look.base.pivot.x}
          cy={look.base.pivot.y}
          r={2}
          fill={look.glow}
          stroke={look.accent}
          stroke-width={1}
        />
      )}
    </svg>
  );
}
