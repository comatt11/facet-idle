/**
 * Where the hardpoints (six, seven with Seventh Hardpoint) sit on the Mine stage. Pure: no DOM. Coordinates
 * are CSS px relative to the gem centre (the stage centre), like the turret
 * battery (src/ui/turrets/layout.ts), so bolt hits line up with the lode.
 */
import { HARDPOINT_COUNT, type EmplacementTypeId } from '@facet/content';
import { LOOKS, spriteSize, type TypeLook } from './sprites';

/** Screen px per sprite pixel: hardpoints draw at 3x. */
export const HP_PIXEL = 3;
/** The hardpoint ellipse: outside the battery's inner ring, inside the stage. */
export const RING = { rx: 132, ry: 104 } as const;
/** Shots land this far from the gem centre (on its face). */
export const HIT_RADIUS = 30;
/** Plate (socket) half size, px. */
export const PLATE = 22;

export interface SlotPlace {
  slot: number;
  /** Plate centre. */
  x: number;
  y: number;
  /** Unit vector from the plate toward the gem. */
  dx: number;
  dy: number;
}

/** Slot 0 at the top, then clockwise: neighbours are adjacent on screen. */
export function slotPlaces(count: number = HARDPOINT_COUNT): SlotPlace[] {
  return Array.from({ length: count }, (_, slot) => {
    const a = -Math.PI / 2 + (slot / count) * Math.PI * 2;
    const x = Math.round(Math.cos(a) * RING.rx);
    const y = Math.round(Math.sin(a) * RING.ry);
    const d = Math.hypot(x, y) || 1;
    return { slot, x, y, dx: -x / d, dy: -y / d };
  });
}

export interface Mount {
  /** Base sprite top-left. */
  bx: number;
  by: number;
  /** Head pivot (rotation centre). */
  px: number;
  py: number;
  /** Head rotation (rad); 0 = pointing right. */
  aim: number;
  /** Muzzle point. */
  mx: number;
  my: number;
  /** Impact point on the gem. */
  hx: number;
  hy: number;
}

/** Base, head pivot, aim, muzzle and impact for `type` standing on `p`. */
export function mountFor(p: SlotPlace, type: EmplacementTypeId, pixel = HP_PIXEL): Mount {
  const look: TypeLook = LOOKS[type];
  const b = spriteSize(look.base);
  // Base stands on the plate: its bottom rows sit a little below the plate centre.
  const bx = p.x - (b.w * pixel) / 2;
  const by = p.y - b.h * pixel + PLATE * 0.55;
  const px = bx + look.base.pivot.x * pixel;
  const py = by + look.base.pivot.y * pixel;
  const toGem = Math.atan2(-py, -px);
  let aim = toGem;
  // Mortars tilt up toward the gem's side and lob; top and bottom slots aim straight.
  if (look.aim === 'lob' && Math.abs(px) >= 8) aim = px > 0 ? (-Math.PI * 3) / 4 : -Math.PI / 4;
  const headLen = look.head ? (look.muzzleX - look.head.pivot.x) * pixel : 0;
  const mx = px + Math.cos(aim) * headLen;
  const my = py + Math.sin(aim) * headLen;
  const d = Math.hypot(px, py) || 1;
  const hx = (px / d) * HIT_RADIUS;
  const hy = (py / d) * HIT_RADIUS;
  return { bx, by, px, py, aim, mx, my, hx, hy };
}

/**
 * Resonator link between two neighbouring slots: a quadratic curve that bows
 * outward from the gem. Returns [start, control, end].
 */
export function linkCurve(
  a: SlotPlace,
  b: SlotPlace,
  bow = 26,
): [number, number, number, number, number, number] {
  const mx = (a.x + b.x) / 2;
  const my = (a.y + b.y) / 2;
  const d = Math.hypot(mx, my) || 1;
  return [a.x, a.y, mx + (mx / d) * bow, my + (my / d) * bow, b.x, b.y];
}

/** Point on a quadratic curve at t. */
export function onCurve(c: readonly number[], t: number): [number, number] {
  const u = 1 - t;
  return [
    u * u * c[0]! + 2 * u * t * c[2]! + t * t * c[4]!,
    u * u * c[1]! + 2 * u * t * c[3]! + t * t * c[5]!,
  ];
}

/** Mortar shell position along its lob, t in 0..1 (apex `lift` px above the straight line). */
export function lobPoint(m: Mount, t: number, lift = 90): [number, number] {
  const x = m.mx + (m.hx - m.mx) * t;
  const y = m.my + (m.hy - m.my) * t - Math.sin(Math.PI * t) * lift;
  return [x, y];
}
