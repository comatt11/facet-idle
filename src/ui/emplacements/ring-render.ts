/**
 * Canvas renderer for the hardpoint ring: plates and plinths, the six
 * hardpoint types at 3x pixel size, their live motion, and the placement
 * moments (drop-in and bolt-down, lift-off, a hardpoint opening, a Mark-up).
 *
 * Hardpoint redesign (H2). Live motion follows the engine view
 * (EmplacementView via `live`): the Gatling's barrels spin faster as
 * gatlingMult climbs from x2 to x4 and the tips run red-hot at full spin;
 * the Railgun's coils fill as railgunInS counts down and each slug (railgunInS
 * wrapping) fires a white tracer to the lode with a recoil slide; the
 * Orbital's sky beam marker blinks and lights up in a boss fight; the
 * Smelter's furnace glows and throws ingots on every lode break; the Beacon
 * pulses toward the slots it boosts; the Tesla Coil's orb crackles and arcs
 * to the nearest turrets, more arcs with more turrets. A ready ult wraps its
 * plinth in a charged glow in the type's colour.
 *
 * Layers: the static ring (plates, plinths, sprites) and the idle motion draw
 * on this ring's own canvas (z 1, under the turret battery); shots, tracers,
 * arcs, beams and particles draw on the turret renderer's fx canvas (on top of
 * everything). Under reduced motion it draws one still frame per update and
 * never starts a frame loop.
 */
import { HARDPOINT_COUNT, type EmplacementTypeId } from '@facet/content';
import { VETERANCY, type HardpointView } from '@facet/engine';
import { stageOverlay } from '../mine/shatter';
import { STAGE, layoutTurrets } from '../turrets/layout';
import {
  HP_PIXEL,
  PLATE,
  linkCurve,
  mountFor,
  onCurve,
  slotPlaces,
  type Mount,
  type SlotPlace,
} from './ring-layout';
import {
  GEM_FOOT,
  LIGHTS,
  PLINTH,
  markGemSprite,
  plinthOrigin,
  plinthPalette,
  plinthSprite,
} from './plinth';
import {
  LOOKS,
  markGlintRow,
  markLook,
  markNumeral,
  paletteFor,
  rasterize,
  spriteSize,
} from './sprites';

/** Per-slot buffers hold the largest ring (Seventh Hardpoint). */
const MAX_SLOTS = HARDPOINT_COUNT + 1;
const DPR_CAP = 1.5;
const MAX_CHIPS = 140;
const MAX_RINGS = 24;
const MAX_TRACERS = 48;
const MAX_INGOTS = 24;

/** Live motion timings (s). */
export const TIMING = {
  gatling: { minInterval: 0.035, perMult: 0.12, speed: 560 },
  railgun: { slug: 0.22, recoil: 0.3, charge: 0.6, fallbackPeriod: 4 },
  orbital: { strike: 1.5, fall: 0.25 },
  beacon: { period: 1.6 },
  tesla: { reroll: 0.11 },
} as const;

/** Placement animation lengths (s). */
export const DROP = { fall: 0.36, squash: 0.12, bolt0: 0.5, boltGap: 0.08, end: 0.95 } as const;
const LIFT_S = 0.3;
const OPEN_S = 0.8;
/** Mark-up: hop, bolts drive home again, a ring in the type's colour, the new Mark rises. */
export const MARK_UP = { hop: 0.2, bolt0: 0.22, end: 1 } as const;
/** Veterancy chevron earned: the new one drops onto the stack. */
export const CHEVRON_UP = { drop: 0.25, end: 0.9 } as const;
/** Chevron stack beside the plinth: 2 px per pixel, 6x3 pixels each, `step` px apart. */
const CHEV = { px: 2, step: 5, dx: 31, bottom: 26 } as const;
const CHEV_ROWS = ['..##..', '.####.', '##..##'] as const;
/** Mark V glint: one sweep along the gold trim every `period` s. */
const GLINT = { period: 2.6, sweep: 0.5 } as const;

/** The type numbers the live motion reads against (Mark-scaled, from content). */
export interface LiveCaps {
  /** Gatling multiplier at rest and at full spin (x2 and x4 at Mark I). */
  gatMult: number;
  gatSpinMax: number;
  /** Seconds between Railgun slugs. */
  railPeriodS: number;
}

/** Live battery numbers read each frame (they change too often to push through update). */
export interface RingLive {
  gatlingMult: number;
  railgunInS: number | null;
  /** Turrets in the battery (Tesla Coil arcs). */
  mines: number;
  /** A boss fight runs (the Orbital's beam lights). */
  boss: boolean;
}

export interface RingInput {
  hardpoints: readonly HardpointView[];
  /** Armory Mark per type (1 when absent). */
  marks?: Readonly<Partial<Record<EmplacementTypeId, number>>>;
  caps?: LiveCaps;
}

export interface RingCallbacks {
  /** A damaging shot landed at stage-centre coords (the lode flashes that facet). */
  onBolt?: (x: number, y: number) => void;
  /** A dropped turret hit its plate (shake the stage). */
  onLand?: (slot: number) => void;
  /** A shot left a muzzle (fire sounds). gain follows the copy's strength. */
  onShot?: (type: EmplacementTypeId, info: { ramp: number; stacks: number; gain: number }) => void;
  live?: () => RingLive;
}

interface Anim {
  kind: 'drop' | 'lift' | 'open' | 'mark';
  start: number;
  /** The type that is lifting off. */
  type?: EmplacementTypeId;
  landed?: boolean;
  /** The Mark just reached (kind 'mark'). */
  mark?: number;
}

interface Chip {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  color: string;
  size: number;
}
interface Ring {
  x: number;
  y: number;
  r0: number;
  r1: number;
  life: number;
  max: number;
  color: string;
  width: number;
}
interface Tracer {
  x: number;
  y: number;
  dx: number;
  dy: number;
  left: number;
  hot: boolean;
}
interface Ingot {
  x: number;
  y: number;
  vx: number;
  vy: number;
  floor: number;
  life: number;
  spin: number;
}
interface Slug {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  life: number;
  power: number;
}

interface Sprites {
  base: HTMLCanvasElement | null;
  head: HTMLCanvasElement | null;
  plinth: HTMLCanvasElement | null;
  gem: HTMLCanvasElement | null;
  gemW: number;
  gemH: number;
}

export interface RingRenderer {
  update(input: RingInput, still: boolean): void;
  /** A lode broke: Smelters throw ingots. */
  lodeBreak(): void;
  destroy(): void;
}

/** Per-slot phase offset so the ring never moves in unison. */
export const slotPhase = (slot: number): number => (slot * 0.381966) % 1;

/** Gatling spin 0..1 and the per-copy multiplier (x2 at rest .. x4 at full) from the live view. */
export function gatlingSpin(
  gatlingMult: number,
  strength: number,
  caps: LiveCaps,
): { spin: number; mult: number } {
  if (!(strength > 0)) return { spin: 0, mult: caps.gatMult };
  const mult = 1 + Math.max(0, gatlingMult - 1) / strength;
  const span = caps.gatSpinMax - caps.gatMult;
  const spin = span > 0 ? Math.max(0, Math.min(1, (mult - caps.gatMult) / span)) : 1;
  return { spin, mult };
}

/** Railgun coil fill 0..1 (1 = the slug is about to fire). */
export const railFill = (inS: number | null, periodS: number): number =>
  inS === null || !(periodS > 0) ? 0 : Math.max(0, Math.min(1, 1 - inS / periodS));

/** Tesla Coil arcs per copy: one, plus one per doubling of the battery past 10 turrets (max 5). */
export const teslaArcs = (mines: number): number =>
  Math.max(1, Math.min(5, 1 + Math.floor(Math.log2(1 + Math.max(0, mines) / 10))));

const DEFAULT_CAPS: LiveCaps = { gatMult: 2, gatSpinMax: 4, railPeriodS: 4 };

/** Head rows (relative to the pivot) that hold lit barrels (G at the barrel column). */
function barrelRows(rows: readonly string[], pivotY: number, col: number, ch = 'G'): number[] {
  const out: number[] = [];
  rows.forEach((r, y) => {
    if (r[col] === ch) out.push(y + 0.5 - pivotY);
  });
  return out;
}
/** Head columns of the Railgun coils (c in the channel row). */
function coilCols(rows: readonly string[], pivotY: number): number[] {
  const r = rows[Math.floor(pivotY)] ?? '';
  const out: number[] = [];
  for (let x = 0; x < r.length; x++) if (r[x] === 'c') out.push(x);
  return out;
}

export function createRingRenderer(canvas: HTMLCanvasElement, cb: RingCallbacks): RingRenderer {
  const own = canvas.getContext('2d');
  /** The context being drawn: the turret fx canvas (live) or our own canvas (still). */
  let active: CanvasRenderingContext2D | null = own;
  const dpr = Math.min(DPR_CAP, typeof devicePixelRatio === 'number' ? devicePixelRatio : 1);
  canvas.width = Math.round(STAGE.w * dpr);
  canvas.height = Math.round(STAGE.h * dpr);
  /** Slot places for the ring size in the last input (6, or 7 with Seventh Hardpoint). */
  let places = slotPlaces();
  const sprites = new Map<string, Sprites>();
  const spritesOf = (t: EmplacementTypeId, mark: number): Sprites => {
    const k = `${t}:${mark}`;
    let s = sprites.get(k);
    if (!s) {
      const look = markLook(t, mark);
      const pal = plinthPalette(look, paletteFor(look));
      const gem = markGemSprite(mark);
      s = {
        base: rasterize(look.base, pal),
        head: look.head ? rasterize(look.head, pal) : null,
        plinth: rasterize(plinthSprite(t, mark), pal),
        gem: gem ? rasterize(gem, pal) : null,
        gemW: gem ? spriteSize(gem).w : 0,
        gemH: gem ? spriteSize(gem).h : 0,
      };
      sprites.set(k, s);
    }
    return s;
  };
  const mounts = new Map<string, Mount>();
  const mountOf = (p: SlotPlace, t: EmplacementTypeId): Mount => {
    const k = `${p.slot}:${t}`;
    let m = mounts.get(k);
    if (!m) mounts.set(k, (m = mountFor(p, t)));
    return m;
  };

  let input: RingInput | null = null;
  let still = false;
  let clock = 0;
  const NO_LIVE: RingLive = { gatlingMult: 1, railgunInS: null, mines: 0, boss: false };
  let liveNow: RingLive = NO_LIVE;
  const markOf = (t: EmplacementTypeId): number => input?.marks?.[t] ?? 1;
  const caps = (): LiveCaps => input?.caps ?? DEFAULT_CAPS;
  const anims: (Anim | null)[] = Array.from({ length: MAX_SLOTS }, () => null);
  /** Clock time a slot last earned a chevron (null = no animation). */
  const chevAnims: (number | null)[] = Array.from({ length: MAX_SLOTS }, () => null);
  const gatAcc: number[] = Array.from({ length: MAX_SLOTS }, () => 0);
  /** Barrel rotation phase (in barrel steps), advanced per frame by the spin speed. */
  let gatPhase = 0;
  /** Railgun: last railgunInS seen (a rise = a slug fired), the local cycle when the view has none, recoil start. */
  let railLast: number | null = null;
  let railLocal = 0;
  let railFired = -10;
  let orbitalNext = 0;
  let teslaNext = 0;
  /** Tesla arcs as polylines (stage px), re-rolled every TIMING.tesla.reroll s. */
  let arcs: number[][] = [];
  let turretSpots: { mines: number; pts: [number, number][] } = { mines: -1, pts: [] };
  let chips: Chip[] = [];
  let rings: Ring[] = [];
  let tracers: Tracer[] = [];
  let ingots: Ingot[] = [];
  let slugs: Slug[] = [];

  const chip = (c: Chip) => {
    if (chips.length < MAX_CHIPS) chips.push(c);
  };
  const ring = (r: Ring) => {
    if (rings.length < MAX_RINGS) rings.push(r);
  };
  const spray = (x: number, y: number, n: number, color: string, speed: number, up = 40) => {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = speed * (0.4 + Math.random() * 0.6);
      chip({
        x,
        y,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v - up,
        life: 0.45,
        color,
        size: 2 + (i % 2),
      });
    }
  };

  /** Total strength standing as `type` (the engine's live numbers are per type). */
  const strengthOf = (type: EmplacementTypeId): number =>
    input?.hardpoints.reduce((a, x) => a + (x.open && x.type === type ? x.strength : 0), 0) ?? 0;
  const spinNow = () => gatlingSpin(liveNow.gatlingMult, strengthOf('gatling'), caps());
  const railInS = (): number => liveNow.railgunInS ?? railLocal;
  /** Head-space drawing: translate to the head pivot and rotate with it; units are screen px. */
  const withHead = (m: Mount, dx: number, draw: (ctx: CanvasRenderingContext2D) => void) => {
    const ctx = active;
    if (!ctx) return;
    ctx.save();
    ctx.translate(m.px, m.py);
    ctx.rotate(m.aim);
    ctx.translate(dx, 0);
    draw(ctx);
    ctx.restore();
  };

  // --- drawing helpers ----------------------------------------------------------

  const plate = (p: SlotPlace, h: HardpointView, _t: number) => {
    const ctx = active;
    if (!ctx) return;
    const s = PLATE;
    const x = Math.round(p.x - s);
    const y = Math.round(p.y - s * 0.55);
    const w = s * 2;
    const hgt = Math.round(s * 1.1);
    // The ring sits under the turret battery (lode, hardpoints, turrets, bolts):
    // no pocket is cleared in the battery, only a soft shadow at the foot.
    const manned = h.open && h.type !== null;
    ctx.save();
    ctx.translate(p.x, p.y + 20);
    ctx.scale(1, 0.32);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 36);
    g.addColorStop(0, 'rgba(14, 11, 24, 0.7)');
    g.addColorStop(1, 'rgba(14, 11, 24, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, 36, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    if (manned) {
      // A pool of the type's light under the plinth, brighter with each Mark.
      const look = LOOKS[h.type!];
      const mark = markOf(h.type!);
      ctx.save();
      ctx.translate(p.x, p.y + 16);
      ctx.scale(1, 0.38);
      const pool = ctx.createRadialGradient(0, 0, 0, 0, 0, 44);
      pool.addColorStop(0, look.accent);
      pool.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.globalAlpha = 0.2 + 0.07 * (mark - 1);
      ctx.fillStyle = pool;
      ctx.beginPath();
      ctx.arc(0, 0, 44, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      ctx.globalAlpha = 1;
      const sp = spritesOf(h.type!, mark);
      if (sp.plinth) {
        const o = plinthOrigin(HP_PIXEL);
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(
          sp.plinth,
          Math.round(p.x + o.dx),
          Math.round(p.y + o.dy),
          PLINTH.w * HP_PIXEL,
          PLINTH.h * HP_PIXEL,
        );
      }
      ctx.fillStyle = '#9aa5bd';
      for (const [bx, by] of boltSpots(x, y, w, hgt)) ctx.fillRect(bx, by, 3, 3);
      return;
    }
    ctx.globalAlpha = h.open ? 1 : 0.5;
    ctx.fillStyle = '#1a1428';
    ctx.fillRect(x + 3, y, w - 6, hgt);
    ctx.fillRect(x, y + 3, w, hgt - 6);
    ctx.fillStyle = h.open ? '#2e2648' : '#221c33';
    ctx.fillRect(x + 3, y + 3, w - 6, hgt - 6);
    ctx.fillStyle = h.open ? '#43386a' : '#2a2340';
    ctx.fillRect(x + 3, y + 3, w - 6, 3);
    // Corner bolts (bolted down once something stands here).
    const boltCol = h.type && h.open ? '#9aa5bd' : '#3a3150';
    ctx.fillStyle = boltCol;
    for (const [bx, by] of boltSpots(x, y, w, hgt)) ctx.fillRect(bx, by, 3, 3);
    ctx.globalAlpha = 1;
    if (!h.open) {
      // Lock, and the turret count that opens it.
      ctx.fillStyle = '#7f8aa3';
      const lx = Math.round(p.x - 4);
      const ly = Math.round(p.y - 10);
      ctx.fillRect(lx + 2, ly, 4, 2);
      ctx.fillRect(lx, ly + 2, 2, 4);
      ctx.fillRect(lx + 6, ly + 2, 2, 4);
      ctx.fillRect(lx - 1, ly + 5, 10, 7);
      ctx.fillStyle = '#1a1428';
      ctx.fillRect(lx + 3, ly + 7, 2, 3);
      ctx.fillStyle = '#c9c2dc';
      ctx.font = '700 10px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(String(h.opensAt), p.x, p.y + 15);
    }
    // An empty open plate stays bare: placing happens in the Hardpoints strip,
    // so the stage shows no "+" that invites a tap while mining.
  };

  const turret = (
    p: SlotPlace,
    type: EmplacementTypeId,
    dy: number,
    squash: number,
    alpha: number,
    mark = markOf(type),
    head = true,
    recoil = 0,
  ) => {
    const ctx = active;
    if (!ctx) return;
    const look = markLook(type, mark);
    const sp = spritesOf(type, mark);
    const m = mountOf(p, type);
    const b = spriteSize(look.base);
    const px = HP_PIXEL;
    ctx.globalAlpha = alpha;
    ctx.imageSmoothingEnabled = false;
    if (sp.base) {
      const w = b.w * px;
      const h = b.h * px * squash;
      const footY = m.by + b.h * px + dy;
      ctx.drawImage(sp.base, Math.round(m.bx), Math.round(footY - h), w, h);
    }
    const hy = m.py + dy + (1 - squash) * b.h * px;
    if (head && look.head && sp.head) {
      const hs = spriteSize(look.head);
      ctx.save();
      ctx.translate(m.px, hy);
      ctx.rotate(m.aim);
      ctx.drawImage(
        sp.head,
        Math.round(-look.head.pivot.x * px - recoil),
        -look.head.pivot.y * px,
        hs.w * px,
        hs.h * px,
      );
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  };

  /** The Mark gem on the plinth's front face (Mark II+). */
  const markGem = (p: SlotPlace, type: EmplacementTypeId, alpha = 1) => {
    const ctx = active;
    const sp = spritesOf(type, markOf(type));
    if (!ctx || !sp.gem) return;
    const o = plinthOrigin(HP_PIXEL);
    const px = HP_PIXEL;
    ctx.globalAlpha = alpha;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(
      sp.gem,
      Math.round(p.x + o.dx + (GEM_FOOT.x - sp.gemW / 2) * px),
      Math.round(p.y + o.dy + (GEM_FOOT.y - sp.gemH) * px),
      sp.gemW * px,
      sp.gemH * px,
    );
    ctx.globalAlpha = 1;
  };

  const chevColor = (n: number) => (n >= 5 ? '#fff3c4' : n >= 3 ? '#ffd166' : '#c9d2e6');
  /** One pixel chevron with a dark drop shadow; (x, y) is its top-left. */
  const chevron = (x: number, y: number, color: string, alpha = 1) => {
    const ctx = active;
    if (!ctx) return;
    const u = CHEV.px;
    ctx.globalAlpha = alpha;
    for (const [col, ox] of [
      ['#1a1428', 1],
      [color, 0],
    ] as const) {
      ctx.fillStyle = col;
      CHEV_ROWS.forEach((row, ry) => {
        for (let rx = 0; rx < row.length; rx++)
          if (row[rx] === '#') ctx.fillRect(x + rx * u + ox, y + ry * u + ox, u, u);
      });
    }
    ctx.globalAlpha = 1;
  };
  /** The run's chevrons stacked beside the plinth; the newest drops in while earned. */
  const chevrons = (p: SlotPlace, h: HardpointView) => {
    const n = h.chevrons ?? 0;
    if (n <= 0 || !active) return;
    const x = Math.round(p.x + CHEV.dx);
    const bottom = Math.round(p.y + CHEV.bottom);
    const col = chevColor(n);
    const a = chevAnims[h.slot];
    const k = a === null || a === undefined ? 1 : (clock - a) / CHEVRON_UP.end;
    if (k >= 1 && a !== null) chevAnims[h.slot] = null;
    for (let i = 0; i < n; i++) {
      const y = bottom - CHEV_ROWS.length * CHEV.px - i * CHEV.step;
      const newest = i === n - 1 && k < 1;
      if (!newest) {
        chevron(x, y, col);
        continue;
      }
      const d = Math.min(1, (clock - a!) / CHEVRON_UP.drop);
      chevron(x, Math.round(y - 14 * (1 - d * d)), col, d);
      if (d >= 1) {
        // White flash fading, and the damage per chevron rising.
        chevron(x, y, '#ffffff', 1 - k);
        const ctx = active;
        ctx.globalAlpha = Math.max(0, 1 - k);
        ctx.font = '800 10px system-ui, sans-serif';
        ctx.textAlign = 'left';
        ctx.fillStyle = '#1a1428';
        const tag = `+${Math.round(VETERANCY.damagePerChevron * 100)}%`;
        ctx.fillText(tag, x + 15, y + 5 - k * 10);
        ctx.fillStyle = col;
        ctx.fillText(tag, x + 14, y + 4 - k * 10);
        ctx.globalAlpha = 1;
      }
    }
  };

  /** Beacon links: a faint line along each boost (pulses travel it per frame). */
  const links = (hp: readonly HardpointView[]) => {
    const ctx = active;
    if (!ctx) return;
    ctx.globalAlpha = 0.3;
    ctx.strokeStyle = LOOKS.beacon.accent;
    ctx.lineWidth = 2;
    for (const h of hp) {
      for (const from of h.boostedBy) {
        const c = linkCurve(places[from]!, places[h.slot]!);
        ctx.beginPath();
        ctx.moveTo(c[0], c[1]);
        ctx.quadraticCurveTo(c[2], c[3], c[4], c[5]);
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
  };

  /** Pulses race each link from the Beacon to the slot it boosts; a ring blooms on arrival. */
  const linkPulses = (hp: readonly HardpointView[], t: number) => {
    const ctx = active;
    if (!ctx) return;
    const look = LOOKS.beacon;
    const period = TIMING.beacon.period;
    for (const h of hp) {
      for (const from of h.boostedBy) {
        const c = linkCurve(places[from]!, places[h.slot]!);
        for (let k = 0; k < 3; k++) {
          const u = ((t / period + slotPhase(from) + k / 3) % 1) * 1;
          const [mx, my] = onCurve(c, u);
          const a = Math.sin(u * Math.PI);
          ctx.globalAlpha = 0.35 * a;
          ctx.fillStyle = look.accent;
          ctx.fillRect(Math.round(mx - 5), Math.round(my - 5), 10, 10);
          ctx.globalAlpha = a;
          ctx.fillStyle = look.glow;
          // A small diamond.
          ctx.fillRect(Math.round(mx - 1), Math.round(my - 3), 2, 6);
          ctx.fillRect(Math.round(mx - 3), Math.round(my - 1), 6, 2);
        }
        // Arrival bloom at the boosted plate, once per period.
        const v = (t / period + slotPhase(from)) % 1;
        const p = places[h.slot]!;
        ctx.globalAlpha = 0.6 * (1 - v);
        ctx.strokeStyle = look.accent;
        ctx.lineWidth = 2;
        ctx.save();
        ctx.translate(p.x, p.y + 6);
        ctx.scale(1, 0.45);
        ctx.beginPath();
        ctx.arc(0, 0, 18 + v * 22, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    }
    ctx.globalAlpha = 1;
  };

  // --- frame ---------------------------------------------------------------------

  /** Settled turrets that move, from the last static draw. */
  let shooters: { h: HardpointView; m: Mount }[] = [];

  /** Types whose head moves (drawn by the idle layer, not cached). */
  const liveHead = (type: EmplacementTypeId) => type === 'railgun';

  /**
   * Static layer (our own canvas, under the battery): plates, links, turrets.
   * Redrawn only when the ring changes or while a placement animation runs.
   */
  const drawStatic = () => {
    const ctx = active;
    if (!ctx || !input) return;
    const t = clock;
    const hp = input.hardpoints;

    for (const h of hp) plate(places[h.slot]!, h, t);
    links(hp);
    // Reduced motion: a still ult-ready glow under the turret.
    if (still)
      for (const h of hp) if (h.open && h.type && h.ultReady) charged(places[h.slot]!, h, 0);

    // Opening flash.
    for (let i = 0; i < places.length; i++) {
      const a = anims[i];
      if (a?.kind !== 'open') continue;
      const k = (t - a.start) / OPEN_S;
      if (k >= 1) {
        anims[i] = null;
        continue;
      }
      const p = places[i]!;
      ctx.globalAlpha = 1 - k;
      ctx.strokeStyle = '#ffd166';
      ctx.lineWidth = 3;
      ctx.strokeRect(
        p.x - PLATE - k * 14,
        p.y - PLATE * 0.55 - k * 10,
        PLATE * 2 + k * 28,
        PLATE * 1.1 + k * 20,
      );
      ctx.globalAlpha = 1;
    }

    // Turrets, back (top of the stage) to front.
    const order = hp.slice().sort((a, b) => places[a.slot]!.y - places[b.slot]!.y);
    const ready: { h: HardpointView; m: Mount }[] = [];
    for (const h of order) {
      const p = places[h.slot]!;
      const a = anims[h.slot];
      if (a?.kind === 'lift' && a.type) {
        const k = (t - a.start) / LIFT_S;
        if (k >= 1) anims[h.slot] = null;
        else turret(p, a.type, -k * 90, 1, 1 - k);
      }
      if (!h.open || !h.type) continue;
      let dy = 0;
      let squash = 1;
      let alpha = 1;
      let settled = true;
      if (a?.kind === 'mark') {
        const k = t - a.start;
        if (k >= MARK_UP.end) anims[h.slot] = null;
        else {
          if (k < MARK_UP.hop) {
            const u = k / MARK_UP.hop;
            dy = -12 * Math.sin(u * Math.PI);
            squash = 1 + 0.06 * Math.sin(u * Math.PI);
          } else if (!a.landed) {
            a.landed = true;
            markLanded(p, h.type);
          }
          boltDown(p, k - MARK_UP.bolt0 + DROP.bolt0);
          turret(p, h.type, dy, squash, alpha);
          markGem(p, h.type);
          chevrons(p, h);
          // White flash on the new sprite, fading over the hop.
          if (k < MARK_UP.hop * 1.5) {
            ctx.globalCompositeOperation = 'lighter';
            turret(p, h.type, dy, squash, 0.8 * (1 - k / (MARK_UP.hop * 1.5)));
            ctx.globalCompositeOperation = 'source-over';
          }
          markTag(p, a.mark ?? markOf(h.type), k);
          continue;
        }
      }
      if (a?.kind === 'drop') {
        const k = t - a.start;
        settled = false;
        if (k >= DROP.fall && !a.landed) {
          a.landed = true;
          land(h.slot);
        }
        if (k < DROP.fall) {
          const u = k / DROP.fall;
          dy = -150 * (1 - u * u);
          alpha = Math.min(1, 0.3 + u);
        } else if (k < DROP.fall + DROP.squash) {
          squash = 1 - 0.18 * Math.sin(((k - DROP.fall) / DROP.squash) * Math.PI);
        }
        if (k >= DROP.end) {
          anims[h.slot] = null;
          settled = true;
        } else boltDown(p, k);
      }
      const moving = settled && !still && h.strength > 0;
      // A settled live head (the Railgun's recoil) draws per idle step instead.
      turret(p, h.type, dy, squash, alpha, markOf(h.type), !(moving && liveHead(h.type)));
      markGem(p, h.type);
      chevrons(p, h);
      if (moving) ready.push({ h, m: mountOf(p, h.type) });
    }
    shooters = ready;
  };

  /** Mark V: a gold glint runs along the trim, once per period, staggered by slot. */
  const glint = (p: SlotPlace, h: HardpointView, t: number) => {
    const ctx = active;
    if (!ctx || !h.type || markOf(h.type) < 5) return;
    const u = ((t / GLINT.period + slotPhase(h.slot)) % 1) * GLINT.period;
    if (u > GLINT.sweep) return;
    const k = u / GLINT.sweep;
    const m = mountOf(p, h.type);
    const b = spriteSize(LOOKS[h.type].base);
    const px = HP_PIXEL;
    const x = m.bx + Math.round(k * (b.w - 2)) * px;
    const y = m.by + markGlintRow(h.type) * px;
    ctx.globalAlpha = Math.sin(k * Math.PI);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(x, y, px * 2, px);
    ctx.fillStyle = '#fff3c4';
    ctx.fillRect(x + px * 0.5, y - px, px, px * 3);
    ctx.globalAlpha = 1;
  };

  const dot = (x: number, y: number, size: number, color: string, alpha: number) => {
    const ctx = active!;
    ctx.globalAlpha = alpha;
    ctx.fillStyle = color;
    ctx.fillRect(Math.round(x - size / 2), Math.round(y - size / 2), size, size);
  };

  /**
   * Ult ready: the plinth sits in a charged ring of the type's colour that
   * breathes, with sparks rising off it. t = 0 draws the still frame.
   */
  const charged = (p: SlotPlace, h: HardpointView, t: number) => {
    const ctx = active;
    if (!ctx || !h.type) return;
    const look = LOOKS[h.type];
    const pulse = 0.5 + 0.5 * Math.sin(t * 5 + slotPhase(h.slot) * 6.283);
    ctx.save();
    ctx.translate(p.x, p.y + 10);
    ctx.scale(1, 0.42);
    const g = ctx.createRadialGradient(0, 0, 20, 0, 0, 46 + 4 * pulse);
    g.addColorStop(0, 'rgba(0, 0, 0, 0)');
    g.addColorStop(0.7, look.accent);
    g.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.globalAlpha = 0.45 + 0.3 * pulse;
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, 50, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 0.7 + 0.3 * pulse;
    ctx.strokeStyle = look.glow;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, 36 + 3 * pulse, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
    // Sparks rising off the ring (pixel squares).
    for (let i = 0; i < 4; i++) {
      const u = (t * 0.9 + i / 4 + slotPhase(h.slot)) % 1;
      const a = i * 1.7 + slotPhase(h.slot) * 6.283;
      const x = p.x + Math.cos(a) * 30;
      const y = p.y + 10 + Math.sin(a) * 12 - u * 34;
      dot(x, y, 3, i % 2 ? look.glow : '#ffffff', t === 0 ? 0.8 : Math.sin(u * Math.PI));
    }
    ctx.globalAlpha = 1;
  };

  /**
   * Idle life for one settled hardpoint on the ring's own canvas: Mark lights
   * and gem, the ult-ready glow, and each type's own motion.
   */
  const idle = (p: SlotPlace, h: HardpointView, m: Mount, t: number) => {
    const ctx = active;
    if (!ctx || !h.type) return;
    const type = h.type;
    const look = LOOKS[type];
    const mark = markOf(type);
    const ph = slotPhase(h.slot);
    const px = HP_PIXEL;
    const o = plinthOrigin(px);
    const ox = p.x + o.dx;
    const oy = p.y + o.dy;
    if (h.ultReady) charged(p, h, t);
    // Mark II+: the running lights breathe.
    if (mark >= 2) {
      const a = 0.5 + 0.5 * Math.sin(t * 3.2 + ph * 6.283);
      for (const [lx, ly] of LIGHTS) {
        const cx = ox + (lx + 0.5) * px;
        const cy = oy + (ly + 0.5) * px;
        dot(cx, cy, 9, look.accent, 0.25 * a);
        dot(cx, cy, 3, '#ffffff', 0.4 + 0.6 * a);
      }
    }
    // Mark IV+: the gem glows; Mark V: a star glints on it.
    if (mark >= 4) {
      const gx = ox + GEM_FOOT.x * px;
      const gy = oy + (GEM_FOOT.y - (mark >= 5 ? 3 : 2.5)) * px;
      ctx.globalAlpha = 0.16 + 0.12 * Math.sin(t * 2.4 + ph * 6.283);
      ctx.fillStyle = look.glow;
      ctx.beginPath();
      ctx.arc(gx, gy, mark >= 5 ? 13 : 10, 0, Math.PI * 2);
      ctx.fill();
      if (mark >= 5) {
        const u = (t / 1.9 + ph) % 1;
        if (u < 0.3) {
          const k = Math.sin((u / 0.3) * Math.PI);
          const sx = gx - 4;
          const sy = gy - 5;
          const r = 2 + 6 * k;
          ctx.globalAlpha = k;
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(Math.round(sx - r), Math.round(sy - 1), Math.round(r * 2), 2);
          ctx.fillRect(Math.round(sx - 1), Math.round(sy - r), 2, Math.round(r * 2));
        }
      }
    }
    const L = markLook(type, mark);
    switch (type) {
      case 'gatling': {
        // Barrels turn: the light band steps from barrel to barrel; tips heat with the spin.
        const head = L.head!;
        const rows = barrelRows(head.rows, head.pivot.y, 9);
        const gaps = barrelRows(head.rows, head.pivot.y, 9, 'd');
        const { spin } = spinNow();
        const step = Math.floor(gatPhase + ph * 3);
        const x0 = (8 - head.pivot.x) * px;
        const x1 = (head.rows[0]!.length - 1 - head.pivot.x) * px;
        withHead(m, 0, (c) => {
          rows.forEach((uy, i) => {
            const lit = (step + i) % 3 === 0;
            c.fillStyle = lit ? '#ffffff' : '#9aa5bd';
            c.globalAlpha = lit ? 0.85 : 0.5;
            c.fillRect(x0, Math.round(uy * px - px / 2), x1 - x0, 1);
          });
          gaps.forEach((uy, i) => {
            c.globalAlpha = (step + i) % 3 === 1 ? 0.5 : 0;
            c.fillStyle = '#7f8aa3';
            c.fillRect(x0, Math.round(uy * px - 1), x1 - x0, 2);
          });
          if (spin > 0.05) {
            // Red at half spin, orange, white-hot at full.
            const col = spin >= 0.999 ? '#fff1b0' : spin > 0.6 ? '#ffb347' : '#ff4a2a';
            for (const uy of rows) {
              c.globalAlpha = 0.35 + 0.65 * spin;
              c.fillStyle = col;
              c.fillRect(x1 - px * 2, Math.round(uy * px - px / 2), px * 2, px);
              if (spin >= 0.999) {
                c.globalAlpha = 0.35;
                c.fillStyle = '#ff6a3a';
                c.fillRect(x1 - px * 3, Math.round(uy * px - px), px * 4, px * 2);
              }
            }
          }
        });
        break;
      }
      case 'railgun': {
        // The head (with its recoil slide), then the coils filling toward the shot.
        const since = clock - railFired;
        const recoil =
          since < TIMING.railgun.recoil ? 4 * px * (1 - since / TIMING.railgun.recoil) ** 2 : 0;
        turret(p, type, 0, 1, 1, mark, true, Math.round(recoil));
        // Only the head was needed; the base is already in the cache (drawn again, same pixels).
        const head = L.head!;
        const cols = coilCols(head.rows, head.pivot.y);
        const fill = railFill(railInS(), caps().railPeriodS);
        const lit = Math.floor(fill * (cols.length + 0.999));
        withHead(m, -Math.round(recoil), (c) => {
          cols.forEach((cx, i) => {
            if (i >= lit) return;
            const full = fill > 0.92;
            c.globalAlpha = 1;
            c.fillStyle = full ? '#ffffff' : look.accent;
            c.fillRect((cx - head.pivot.x) * px, -px, px, px * 2);
            c.globalAlpha = 0.35;
            c.fillStyle = look.glow;
            c.fillRect((cx - head.pivot.x) * px - 2, -px - 2, px + 4, px * 2 + 4);
          });
        });
        break;
      }
      case 'orbital': {
        // The feed tip blinks, and a dotted marker climbs from it into the sky.
        const u = (t * 0.8 + ph) % 1;
        dot(m.px, m.py, 9, look.accent, 0.35 * (1 - u));
        dot(m.px, m.py, 3, '#ffffff', u < 0.15 ? 1 : 0.5);
        for (let i = 0; i < 4; i++) {
          const k = (u + i / 4) % 1;
          dot(m.px, m.py - 8 - k * 30, 2, look.glow, 0.7 * (1 - k));
        }
        break;
      }
      case 'smelter': {
        // Furnace mouth flickers, molten bubbles on the crucible, smoke from the chimney.
        const f = 0.55 + 0.45 * Math.sin(t * 9 + ph * 6.283) * Math.sin(t * 5.3);
        ctx.globalAlpha = 0.3 + 0.5 * f;
        ctx.fillStyle = look.glow;
        ctx.fillRect(m.bx + 5 * px, m.by + 7 * px, 4 * px, 3 * px);
        ctx.globalAlpha = 0.25 * f;
        ctx.fillStyle = look.accent;
        ctx.fillRect(m.bx + 3 * px, m.by + 6.5 * px, 8 * px, 4 * px);
        const bub = (t * 1.7 + ph) % 1;
        dot(
          m.bx + (3 + Math.floor(bub * 4)) * px + 1,
          m.by + 3 * px - bub * 6,
          3,
          '#ffffff',
          1 - bub,
        );
        for (let i = 0; i < 2; i++) {
          const k = (t * 0.45 + i / 2 + ph) % 1;
          ctx.globalAlpha = 0.45 * (1 - k);
          ctx.fillStyle = '#b8afc9';
          ctx.beginPath();
          ctx.arc(m.bx + 11.5 * px + k * 6, m.by - k * 26, 3 + k * 5, 0, Math.PI * 2);
          ctx.fill();
        }
        break;
      }
      case 'beacon': {
        // The crystal breathes; light runs up the spire.
        const pulse = 0.5 + 0.5 * Math.sin(t * 3.4 + ph * 6.283);
        ctx.globalAlpha = 0.18 + 0.18 * pulse;
        ctx.fillStyle = look.glow;
        ctx.beginPath();
        ctx.arc(m.px, m.py + 3 * px, 12 + 3 * pulse + (mark - 1), 0, Math.PI * 2);
        ctx.fill();
        const u = (t / 1.6 + ph) % 1;
        const y = m.by + (8 - u * 7) * px;
        dot(m.bx + 6.5 * px, y, 3, '#ffffff', Math.sin(u * Math.PI));
        dot(m.px, m.py - 2, 4 + 2 * pulse, '#ffffff', 0.6 + 0.4 * pulse);
        break;
      }
      case 'tesla': {
        // The orb glows and crackles with tiny arcs.
        const pulse = 0.5 + 0.5 * Math.sin(t * 7 + ph * 6.283);
        ctx.globalAlpha = 0.25 + 0.25 * pulse;
        ctx.fillStyle = look.accent;
        ctx.beginPath();
        ctx.arc(m.px, m.py, 9 + 3 * pulse, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 0.9;
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1;
        ctx.beginPath();
        for (let i = 0; i < 2 + (mark >= 3 ? 1 : 0); i++) {
          const a = Math.random() * Math.PI * 2;
          let x = m.px + Math.cos(a) * 5;
          let y = m.py + Math.sin(a) * 5;
          ctx.moveTo(x, y);
          for (let k = 0; k < 3; k++) {
            x += Math.cos(a) * 4 + (Math.random() - 0.5) * 6;
            y += Math.sin(a) * 4 + (Math.random() - 0.5) * 6;
            ctx.lineTo(x, y);
          }
        }
        ctx.stroke();
        break;
      }
    }
    ctx.globalAlpha = 1;
  };

  /** Turret battery spots near a point (Tesla arc targets), nearest first. */
  const nearestTurrets = (x: number, y: number, n: number): [number, number][] => {
    const mines = Math.max(0, Math.floor(liveNow.mines));
    if (turretSpots.mines !== mines) {
      const lay = mines > 0 ? layoutTurrets(Math.min(mines, 400)) : null;
      turretSpots = {
        mines,
        pts: lay ? lay.places.map((q): [number, number] => [q.px, q.py]) : [],
      };
    }
    if (!turretSpots.pts.length) return [];
    return turretSpots.pts
      .map((q) => [q, (q[0] - x) ** 2 + (q[1] - y) ** 2] as const)
      .sort((a, b) => a[1] - b[1])
      .slice(0, n)
      .map((e) => e[0]);
  };

  /** A jagged lightning path from (x0, y0) to (x1, y1). */
  const bolt = (x0: number, y0: number, x1: number, y1: number, jag: number): number[] => {
    const pts = [x0, y0];
    const n = 6;
    const nx = -(y1 - y0);
    const ny = x1 - x0;
    const nl = Math.hypot(nx, ny) || 1;
    for (let i = 1; i < n; i++) {
      const k = i / n;
      const off = (Math.random() - 0.5) * jag;
      pts.push(x0 + (x1 - x0) * k + (nx / nl) * off, y0 + (y1 - y0) * k + (ny / nl) * off);
    }
    pts.push(x1, y1);
    return pts;
  };
  const strokePath = (pts: readonly number[]) => {
    const ctx = active!;
    ctx.beginPath();
    ctx.moveTo(pts[0]!, pts[1]!);
    for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i]!, pts[i + 1]!);
    ctx.stroke();
  };

  /** Per-frame layer (the turret renderer's fx canvas, above the turrets and this ring): shots and particles. */
  const drawFx = (dt: number) => {
    const ctx = active;
    if (!ctx || !input) return;
    const t = clock;
    linkPulses(input.hardpoints, t);
    // Railgun slug: one wrap of railgunInS fires every Railgun at once.
    const inS = railInS();
    const slugNow = railLast !== null && inS > railLast + 0.05;
    railLast = inS;
    if (slugNow) railFired = clock;
    const boss = liveNow.boss;
    const orbitalStrike = boss && clock >= orbitalNext;
    if (orbitalStrike) orbitalNext = clock + TIMING.orbital.strike;
    const teslaRoll = clock >= teslaNext;
    if (teslaRoll) {
      teslaNext = clock + TIMING.tesla.reroll;
      arcs = [];
    }
    for (const f of shooters) {
      glint(places[f.h.slot]!, f.h, t);
      fire(f.h, f.m, t, dt, { slugNow, orbitalStrike, teslaRoll });
    }

    // Tesla arcs (built this frame or kept from the last re-roll).
    if (arcs.length) {
      const look = LOOKS.tesla;
      const k = (teslaNext - clock) / TIMING.tesla.reroll;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.globalAlpha = 0.45 * k + 0.2;
      ctx.strokeStyle = look.accent;
      ctx.lineWidth = 5;
      for (const a of arcs) strokePath(a);
      ctx.globalAlpha = 0.6 + 0.4 * k;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.5;
      for (const a of arcs) strokePath(a);
      ctx.globalAlpha = 1;
    }

    // Railgun slugs: a white tracer with a blue sheath, fading fast.
    if (slugs.length) {
      slugs = slugs.filter((sl) => {
        sl.life -= dt;
        if (sl.life <= 0) return false;
        const k = 1 - sl.life / TIMING.railgun.slug;
        ctx.lineCap = 'round';
        ctx.globalAlpha = 0.55 * (1 - k);
        ctx.strokeStyle = LOOKS.railgun.accent;
        ctx.lineWidth = 12 * sl.power * (1 - k * 0.6);
        ctx.beginPath();
        ctx.moveTo(sl.x0, sl.y0);
        ctx.lineTo(sl.x1, sl.y1);
        ctx.stroke();
        ctx.globalAlpha = 1 - k;
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = Math.max(1, 4 * sl.power * (1 - k));
        ctx.stroke();
        return true;
      });
      ctx.globalAlpha = 1;
    }

    // Gatling tracers: a red streak with a hot core (white-hot at full spin).
    if (tracers.length) {
      const outer = new Path2D();
      const inner = new Path2D();
      const step = TIMING.gatling.speed * dt;
      let hot = false;
      tracers = tracers.filter((tr) => {
        tr.left -= step;
        tr.x += tr.dx * step;
        tr.y += tr.dy * step;
        if (tr.left <= 0) {
          if (Math.random() < 0.34) cb.onBolt?.(tr.x, tr.y);
          chip({
            x: tr.x,
            y: tr.y,
            vx: -tr.dx * 80 + (Math.random() - 0.5) * 80,
            vy: -tr.dy * 80 - 40,
            life: 0.25,
            color: LOOKS.gatling.glow,
            size: 2,
          });
          return false;
        }
        hot ||= tr.hot;
        outer.moveTo(tr.x - tr.dx * 14, tr.y - tr.dy * 14);
        outer.lineTo(tr.x, tr.y);
        inner.moveTo(tr.x - tr.dx * 7, tr.y - tr.dy * 7);
        inner.lineTo(tr.x, tr.y);
        return true;
      });
      const gm = markOf('gatling');
      ctx.lineCap = 'butt';
      ctx.strokeStyle = hot ? '#ff7a2a' : LOOKS.gatling.accent;
      ctx.lineWidth = 4 + (gm >= 3 ? 1 : 0) + (gm >= 5 ? 1 : 0);
      ctx.stroke(outer);
      ctx.strokeStyle = hot || gm >= 5 ? '#fff1b0' : '#ffffff';
      ctx.lineWidth = 2;
      ctx.stroke(inner);
    }

    // Smelter ingots: gold bars that pop out, bounce once and fade.
    if (ingots.length) {
      ingots = ingots.filter((g) => {
        g.life -= dt;
        if (g.life <= 0) return false;
        g.vy += 520 * dt;
        g.x += g.vx * dt;
        g.y += g.vy * dt;
        if (g.y > g.floor && g.vy > 0) {
          g.y = g.floor;
          g.vy *= -0.35;
          g.vx *= 0.5;
          g.spin = 0;
        }
        ctx.globalAlpha = Math.min(1, g.life * 3);
        const x = Math.round(g.x);
        const y = Math.round(g.y);
        const tilt = g.spin > 0 && Math.floor(g.life * 12) % 2 === 0;
        ctx.fillStyle = '#1a1428';
        ctx.fillRect(x - 6, y - 4, 12, 7);
        ctx.fillStyle = '#b8862b';
        ctx.fillRect(x - 5, y - 3, 10, 5);
        ctx.fillStyle = '#ffd166';
        ctx.fillRect(x - (tilt ? 5 : 3), y - 3, tilt ? 8 : 6, 2);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(x - 2, y - 3, 2, 1);
        return true;
      });
      ctx.globalAlpha = 1;
    }

    // Rings.
    if (rings.length) {
      rings = rings.filter((r) => {
        r.life -= dt;
        if (r.life <= 0) return false;
        const k = 1 - r.life / r.max;
        ctx.globalAlpha = 1 - k;
        ctx.strokeStyle = r.color;
        ctx.lineWidth = r.width * (1 - k * 0.5);
        ctx.beginPath();
        ctx.arc(r.x, r.y, r.r0 + (r.r1 - r.r0) * k, 0, Math.PI * 2);
        ctx.stroke();
        return true;
      });
      ctx.globalAlpha = 1;
    }

    // Chips, casings and puffs.
    if (chips.length) {
      chips = chips.filter((c) => {
        c.life -= dt;
        if (c.life <= 0) return false;
        c.vy += 420 * dt;
        c.x += c.vx * dt;
        c.y += c.vy * dt;
        ctx.globalAlpha = Math.min(1, c.life * 4);
        ctx.fillStyle = c.color;
        ctx.fillRect(c.x, c.y, c.size, c.size);
        return true;
      });
      ctx.globalAlpha = 1;
    }
  };

  const shot = (type: EmplacementTypeId, h: HardpointView, ramp = 0) =>
    cb.onShot?.(type, {
      ramp,
      stacks: 0,
      gain: Math.min(1, 0.5 + 0.5 * h.strength),
    });

  const boltDown = (p: SlotPlace, k: number) => {
    const ctx = active;
    if (!ctx) return;
    const x = Math.round(p.x - PLATE);
    const y = Math.round(p.y - PLATE * 0.55);
    const spots = boltSpots(x, y, PLATE * 2, Math.round(PLATE * 1.1));
    spots.forEach(([bx, by], i) => {
      const at = DROP.bolt0 + i * DROP.boltGap;
      const since = k - at;
      if (since < 0) return;
      // Bolt head, with a white flash and a spark as it drives home.
      ctx.fillStyle = since < 0.06 ? '#ffffff' : '#9aa5bd';
      ctx.fillRect(bx, by, 3, 3);
      if (since < 0.12) {
        ctx.globalAlpha = 1 - since / 0.12;
        ctx.fillStyle = '#ffd166';
        ctx.fillRect(bx - 2, by + 1, 7, 1);
        ctx.fillRect(bx + 1, by - 2, 1, 7);
        ctx.globalAlpha = 1;
      }
    });
  };

  /** Shots and live effects for one settled hardpoint. Damage types call onBolt where the shot lands. */
  const fire = (
    h: HardpointView,
    m: Mount,
    t: number,
    dt: number,
    ev: { slugNow: boolean; orbitalStrike: boolean; teslaRoll: boolean },
  ) => {
    const ctx = active;
    if (!ctx || !h.type) return;
    const look = LOOKS[h.type];
    // Shots grow with the Armory Mark.
    const mk = markOf(h.type);
    const power = Math.min(1.4, 0.55 + 0.45 * h.strength) * (1 + 0.12 * (mk - 1));
    const slot = h.slot;
    switch (h.type) {
      case 'gatling': {
        const { spin, mult } = spinNow();
        const interval = Math.max(TIMING.gatling.minInterval, TIMING.gatling.perMult / mult);
        gatAcc[slot] = (gatAcc[slot] ?? 0) + dt;
        let n = 0;
        while (gatAcc[slot] >= interval) {
          gatAcc[slot] -= interval;
          if (tracers.length >= MAX_TRACERS) continue;
          n++;
          const j = (Math.random() - 0.5) * 8;
          const ex = m.hx + (-m.hy / 30) * j;
          const ey = m.hy + (m.hx / 30) * j;
          const len = Math.hypot(ex - m.mx, ey - m.my) || 1;
          tracers.push({
            x: m.mx,
            y: m.my,
            dx: (ex - m.mx) / len,
            dy: (ey - m.my) / len,
            left: len,
            hot: spin >= 0.999,
          });
          // A brass casing flicks out of the side.
          if (Math.random() < 0.5) {
            const side = Math.cos(m.aim) >= 0 ? -1 : 1;
            chip({
              x: m.px,
              y: m.py,
              vx: side * (40 + Math.random() * 50),
              vy: -90 - Math.random() * 60,
              life: 0.5,
              color: Math.random() < 0.5 ? '#ffcf4a' : '#b5832a',
              size: 2,
            });
          }
        }
        if (n > 0) shot('gatling', h, spin);
        // Muzzle flash.
        if (Math.random() < 0.6) {
          ctx.fillStyle = spin >= 0.999 ? '#fff1b0' : look.glow;
          const r = 3 + Math.round(spin * 2);
          ctx.fillRect(m.mx - r, m.my - r, r * 2, r * 2);
        }
        break;
      }
      case 'railgun': {
        const fill = railFill(railInS(), caps().railPeriodS);
        const left = (1 - fill) * caps().railPeriodS;
        if (left < TIMING.railgun.charge && !ev.slugNow) {
          // Charge glow building at the muzzle.
          const k = 1 - left / TIMING.railgun.charge;
          ctx.globalAlpha = k;
          ctx.fillStyle = look.glow;
          ctx.beginPath();
          ctx.arc(m.mx, m.my, 2 + k * 5, 0, Math.PI * 2);
          ctx.fill();
          ctx.globalAlpha = 1;
        }
        if (ev.slugNow) {
          shot('railgun', h);
          cb.onBolt?.(m.hx, m.hy);
          slugs.push({ x0: m.mx, y0: m.my, x1: m.hx, y1: m.hy, life: TIMING.railgun.slug, power });
          ring({
            x: m.hx,
            y: m.hy,
            r0: 4,
            r1: 30 * power,
            life: 0.3,
            max: 0.3,
            color: look.glow,
            width: 4,
          });
          ring({
            x: m.mx,
            y: m.my,
            r0: 2,
            r1: 12,
            life: 0.2,
            max: 0.2,
            color: '#ffffff',
            width: 2,
          });
          spray(m.hx, m.hy, 8, look.accent, 160);
        }
        break;
      }
      case 'orbital': {
        if (!liveNow.boss) break;
        // Boss fight: the sky beam is lit from the dish up off the stage, and gold strikes fall on the lode.
        const k = 0.75 + 0.25 * Math.sin(t * 14);
        const top = -STAGE.h / 2;
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = 0.35 * k;
        ctx.fillStyle = look.accent;
        ctx.fillRect(Math.round(m.px - 5), top, 10, Math.round(m.py - top));
        ctx.globalAlpha = 0.9 * k;
        ctx.fillStyle = look.glow;
        ctx.fillRect(Math.round(m.px - 2), top, 4, Math.round(m.py - top));
        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = 1;
        const since = (TIMING.orbital.strike - (orbitalNext - clock)) % TIMING.orbital.strike;
        if (ev.orbitalStrike) {
          cb.onBolt?.(m.hx, m.hy);
          ring({
            x: m.hx,
            y: m.hy,
            r0: 6,
            r1: 40 * power,
            life: 0.4,
            max: 0.4,
            color: look.accent,
            width: 5,
          });
          spray(m.hx, m.hy, 10, look.glow, 180, 80);
        }
        if (since < TIMING.orbital.fall) {
          // The strike column: a gold bar from the top of the stage onto the lode.
          const u = since / TIMING.orbital.fall;
          ctx.globalAlpha = 1 - u;
          ctx.fillStyle = look.accent;
          ctx.fillRect(
            Math.round(m.hx - 6 * power),
            top,
            Math.round(12 * power),
            Math.round(m.hy - top),
          );
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(Math.round(m.hx - 2), top, 4, Math.round(m.hy - top));
          ctx.globalAlpha = 1;
        }
        break;
      }
      case 'tesla': {
        if (!ev.teslaRoll) break;
        // New arcs from the orb to the nearest turrets (or into the air before there are any).
        const n = teslaArcs(liveNow.mines);
        const targets = nearestTurrets(m.px, m.py, n + 2);
        for (let i = 0; i < n; i++) {
          const q = targets.length
            ? targets[Math.floor(Math.random() * targets.length)]!
            : ([m.px + m.hx * 0.5, m.py + m.hy * 0.5] as [number, number]);
          if (Math.random() < 0.25) continue;
          arcs.push(bolt(m.px, m.py, q[0], q[1], 14));
        }
        break;
      }
      // Smelter ingots come from lodeBreak; Beacon pulses come from linkPulses.
    }
  };

  const anyAnim = () => anims.some((a) => a !== null) || chevAnims.some((a) => a !== null);
  const needsFx = () =>
    anyAnim() ||
    shooters.length > 0 ||
    (input?.hardpoints.some((h) => h.boostedBy.length > 0) ?? false);
  let dirty = true;
  /**
   * The static layer is kept in an offscreen copy so idle motion can draw on
   * top of the turrets each frame: only the boxes around the turrets are
   * restored from the copy and redrawn, never the whole canvas, and no extra
   * stage canvas is added.
   */
  const cacheCanvas = typeof document !== 'undefined' ? document.createElement('canvas') : null;
  if (cacheCanvas) {
    cacheCanvas.width = canvas.width;
    cacheCanvas.height = canvas.height;
  }
  const cache = cacheCanvas?.getContext('2d') ?? null;
  const toStage = (c: CanvasRenderingContext2D) =>
    c.setTransform(dpr, 0, 0, dpr, (STAGE.w / 2) * dpr, (STAGE.h / 2) * dpr);
  const redrawStatic = () => {
    if (!own) return;
    const target = cache ?? own;
    target.setTransform(1, 0, 0, 1, 0, 0);
    target.clearRect(0, 0, canvas.width, canvas.height);
    toStage(target);
    active = target;
    drawStatic();
    active = own;
    if (cache && cacheCanvas) {
      own.setTransform(1, 0, 0, 1, 0, 0);
      own.clearRect(0, 0, canvas.width, canvas.height);
      own.drawImage(cacheCanvas, 0, 0);
      toStage(own);
    }
    idleBoxes = [];
    idleStep = -1;
    dirty = false;
  };

  /** Stage-space boxes the idle layer drew into last frame. */
  let idleBoxes: [number, number, number, number][] = [];
  const IDLE_BOX = { left: 52, right: 52, up: 84, down: 36 } as const;
  /** Idle motion steps at this rate (pixel-art cadence, and two of three frames cost nothing). */
  const IDLE_HZ = 20;
  let idleStep = -1;
  const drawIdle = (t: number, force: boolean) => {
    if (!own || !cache || !cacheCanvas) return;
    const step = Math.floor(t * IDLE_HZ);
    if (!force && step === idleStep) return;
    idleStep = step;
    t = step / IDLE_HZ;
    const boxes = shooters.map(({ h }): [number, number, number, number] => {
      const p = places[h.slot]!;
      return [
        p.x - IDLE_BOX.left,
        p.y - IDLE_BOX.up,
        IDLE_BOX.left + IDLE_BOX.right,
        IDLE_BOX.up + IDLE_BOX.down,
      ];
    });
    own.setTransform(1, 0, 0, 1, 0, 0);
    for (const [x, y, w, h] of [...idleBoxes, ...boxes]) {
      const sx = Math.max(0, Math.floor((x + STAGE.w / 2) * dpr));
      const sy = Math.max(0, Math.floor((y + STAGE.h / 2) * dpr));
      const sw = Math.min(canvas.width - sx, Math.ceil(w * dpr) + 1);
      const sh = Math.min(canvas.height - sy, Math.ceil(h * dpr) + 1);
      if (sw <= 0 || sh <= 0) continue;
      own.clearRect(sx, sy, sw, sh);
      own.drawImage(cacheCanvas, sx, sy, sw, sh, sx, sy, sw, sh);
    }
    toStage(own);
    active = own;
    own.imageSmoothingEnabled = false;
    for (const f of shooters) idle(places[f.h.slot]!, f.h, f.m, t);
    own.globalAlpha = 1;
    idleBoxes = boxes;
  };

  /** Live: one more layer on the turret renderer's per-frame fx canvas (no per-frame canvas of our own). */
  let lastPaint = 0;
  const paint = (fxCtx: CanvasRenderingContext2D, dt: number) => {
    lastPaint = performance.now();
    clock += dt;
    liveNow = cb.live?.() ?? NO_LIVE;
    if (liveNow.railgunInS === null) {
      railLocal -= dt;
      if (railLocal <= 0) railLocal += caps().railPeriodS;
    }
    gatPhase += dt * 3 * spinNow().mult;
    const redrew = dirty || anyAnim();
    if (redrew) redrawStatic();
    drawIdle(clock, redrew);
    active = fxCtx;
    fxCtx.save();
    fxCtx.imageSmoothingEnabled = false;
    drawFx(dt);
    fxCtx.restore();
    active = own;
    // Nothing left to animate (no shooters, no particles): stop costing the turret frame.
    if (
      !needsFx() &&
      !chips.length &&
      !rings.length &&
      !tracers.length &&
      !ingots.length &&
      !slugs.length
    )
      stageOverlay.layers.delete(paint);
  };
  // No turret frames (no battery drawn): finish any placement animation at once.
  const watchdog =
    typeof setInterval === 'function'
      ? setInterval(() => {
          if (still || !anyAnim() || performance.now() - lastPaint < 400) return;
          anims.fill(null);
          redrawStatic();
        }, 500)
      : 0;

  return {
    update(next, nextStill) {
      const prev = input;
      input = next;
      if (next.hardpoints.length !== places.length) {
        // The ring grew (Seventh Hardpoint): re-space the slots and re-seat every mount.
        places = slotPlaces(next.hardpoints.length);
        mounts.clear();
      }
      if (prev && !nextStill) {
        for (const h of next.hardpoints) {
          const was = prev.hardpoints[h.slot];
          if (!was) continue;
          if (h.open && !was.open) anims[h.slot] = { kind: 'open', start: clock };
          const before = was.open ? was.type : null;
          const now = h.open ? h.type : null;
          if (now !== before) {
            if (now) anims[h.slot] = { kind: 'drop', start: clock };
            else if (before) anims[h.slot] = { kind: 'lift', start: clock, type: before };
          } else if (now) {
            const was = prev.marks?.[now] ?? 1;
            const is = next.marks?.[now] ?? 1;
            if (is > was) anims[h.slot] = { kind: 'mark', start: clock, mark: is };
          }
          if (now && now === before && (h.chevrons ?? 0) > (was.chevrons ?? 0)) {
            chevAnims[h.slot] = clock;
            chevronSparks(places[h.slot]!, h.chevrons);
          }
        }
      }
      if (nextStill) {
        anims.fill(null);
        chevAnims.fill(null);
      }
      if (nextStill !== still) {
        chips = [];
        rings = [];
        tracers = [];
        ingots = [];
        slugs = [];
        arcs = [];
      }
      still = nextStill;
      redrawStatic();
      if (still) stageOverlay.layers.delete(paint);
      else stageOverlay.layers.add(paint);
    },
    lodeBreak() {
      if (still || !input) return;
      for (const f of shooters) {
        if (f.h.type !== 'smelter') continue;
        const n = 1 + Math.min(2, Math.floor(f.h.strength + 0.5));
        for (let i = 0; i < n && ingots.length < MAX_INGOTS; i++) {
          const out = f.m.px < 0 ? -1 : 1;
          ingots.push({
            x: f.m.px,
            y: f.m.py,
            vx: (i - (n - 1) / 2) * 50 + out * 25,
            vy: -170 - Math.random() * 60,
            floor: places[f.h.slot]!.y + 16,
            life: 1.1,
            spin: 1,
          });
        }
        spray(f.m.px, f.m.py, 6, LOOKS.smelter.glow, 110, 60);
        ring({
          x: f.m.px,
          y: f.m.py,
          r0: 3,
          r1: 20,
          life: 0.3,
          max: 0.3,
          color: LOOKS.smelter.accent,
          width: 3,
        });
      }
      if (!stageOverlay.layers.has(paint)) stageOverlay.layers.add(paint);
    },
    destroy() {
      stageOverlay.layers.delete(paint);
      if (watchdog) clearInterval(watchdog);
    },
  };

  // A Mark-up lands: a ring and sparks in the type's colour (gold at Mark V), a light shake.
  function markLanded(p: SlotPlace, type: EmplacementTypeId) {
    const look = LOOKS[type];
    const gold = markOf(type) >= 5;
    ring({
      x: p.x,
      y: p.y,
      r0: 8,
      r1: 40,
      life: 0.4,
      max: 0.4,
      color: gold ? '#ffd166' : look.accent,
      width: 4,
    });
    spray(p.x, p.y - 14, 12, gold ? '#ffd166' : look.glow, 180, 80);
    cb.onLand?.(p.slot);
  }

  /** A chevron earned: gold sparks and a small ring where it lands. */
  function chevronSparks(p: SlotPlace, n: number) {
    const x = p.x + CHEV.dx + 6;
    const y = p.y + CHEV.bottom - CHEV_ROWS.length * CHEV.px - (n - 1) * CHEV.step;
    ring({ x, y, r0: 3, r1: 18, life: 0.35, max: 0.35, color: chevColor(n), width: 2 });
    spray(x, y, 8, chevColor(n), 120, 60);
  }

  /** "MK III" rising over the turret. */
  function markTag(p: SlotPlace, mark: number, k: number) {
    const ctx = active;
    if (!ctx) return;
    const u = Math.min(1, k / MARK_UP.end);
    ctx.globalAlpha = u < 0.7 ? 1 : 1 - (u - 0.7) / 0.3;
    ctx.font = '800 12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    const y = p.y - 58 - u * 14;
    const text = `MK ${markNumeral(mark)}`;
    ctx.fillStyle = '#1a1428';
    ctx.fillText(text, p.x + 1, y + 1);
    ctx.fillStyle = mark >= 5 ? '#ffd166' : '#ffffff';
    ctx.fillText(text, p.x, y);
    ctx.globalAlpha = 1;
  }

  // The landing moment: a dust puff and a ring on the plate, then the stage shakes.
  function land(slot: number) {
    const p = places[slot]!;
    for (let i = 0; i < 10; i++) {
      const dir = i % 2 ? 1 : -1;
      chip({
        x: p.x + dir * (6 + Math.random() * 12),
        y: p.y + 4,
        vx: dir * (60 + Math.random() * 80),
        vy: -60 - Math.random() * 60,
        life: 0.4,
        color: '#a99bc9',
        size: 3,
      });
    }
    ring({ x: p.x, y: p.y, r0: 10, r1: 36, life: 0.3, max: 0.3, color: '#e6dbff', width: 3 });
    cb.onLand?.(slot);
  }
}

/** Four bolt heads inset in the plate's corners. */
/** Four bolt heads inset in the plate's corners. */
function boltSpots(x: number, y: number, w: number, h: number): [number, number][] {
  return [
    [x + 5, y + 5],
    [x + w - 8, y + 5],
    [x + w - 8, y + h - 8],
    [x + 5, y + h - 8],
  ];
}
