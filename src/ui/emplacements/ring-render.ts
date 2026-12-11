/**
 * Canvas renderer for the hardpoint ring: plates, the six turret types at 3x
 * pixel size, Resonator links, each type's fire, and the placement moments
 * (drop-in and bolt-down, lift-off, a hardpoint opening).
 *
 * Armory (T7): each type draws at its Mark (sprites.ts markLook); a Mark
 * bought replays the bolt-down on every placed copy with a "MK III" tag; Mark V
 * copies carry a gold glint. Under each Gatling plate a ramp bar fills with the
 * live spin-up, under each Prism Lance plate one pip per 5 stacks.
 *
 * One canvas over the Mine stage, origin at the gem centre. Everything is a
 * handful of drawImage / fillRect / stroke calls per frame (six turrets at
 * most), effects live in small capped pools. Under reduced motion it draws one
 * still frame per update and never starts a frame loop.
 */
import { HARDPOINT_COUNT, type EmplacementTypeId } from '@facet/content';

/** Per-slot buffers hold the largest ring (Seventh Hardpoint). */
const MAX_SLOTS = HARDPOINT_COUNT + 1;
import { VETERANCY, type HardpointView } from '@facet/engine';
import { stageOverlay } from '../mine/shatter';
import { STAGE } from '../turrets/layout';
import {
  HP_PIXEL,
  PLATE,
  linkCurve,
  lobPoint,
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

const DPR_CAP = 1.5;
const MAX_CHIPS = 120;
const MAX_RINGS = 24;
const MAX_TRACERS = 48;

/** Seconds per shot cycle and the visible part of each shot. */
export const TIMING = {
  lancer: { period: 2.4, charge: 0.55, beam: 0.2 },
  gatling: { interval: 0.1, minInterval: 0.04, speed: 520 },
  mortar: { period: 1.9, flight: 0.85 },
  prospector: { period: 3.2, ping: 0.7 },
  resonator: { period: 1.6 },
  prismLance: { period: 1.7, beam: 0.16, maxStacks: 25 },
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
/** Meters under the plate: Gatling ramp bar, Prism Lance pips (one per `perPip` stacks). */
export const METER = { w: 34, h: 4, y: 33, pip: 4, gap: 1, perPip: 5 } as const;

export interface RingInput {
  hardpoints: readonly HardpointView[];
  gatlingBonus: number;
  lanceStacks: number;
  /** Armory Mark per type (1 when absent). */
  marks?: Readonly<Partial<Record<EmplacementTypeId, number>>>;
  /** What the meters fill against (defaults: Mark I numbers). */
  caps?: { rampCap: number; maxStacks: number };
}

export interface RingCallbacks {
  /** A damaging shot landed at stage-centre coords (the lode flashes that facet). */
  onBolt?: (x: number, y: number) => void;
  /** A dropped turret hit its plate (shake the stage). */
  onLand?: (slot: number) => void;
  /** A shot left a muzzle (fire sounds). gain follows the copy's strength. */
  onShot?: (type: EmplacementTypeId, info: { ramp: number; stacks: number; gain: number }) => void;
  /** A Mortar shell landed. */
  onShellLand?: () => void;
  /** Live battery numbers read each frame (they change too often to push through update). */
  live?: () => { gatlingBonus: number; lanceStacks: number };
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
  slot: number;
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
  destroy(): void;
}

/** Per-slot phase offset so the ring never fires in unison. */
export const slotPhase = (slot: number): number => (slot * 0.381966) % 1;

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
  const live = () => cb.live?.() ?? input ?? { gatlingBonus: 0, lanceStacks: 0 };
  const markOf = (t: EmplacementTypeId): number => input?.marks?.[t] ?? 1;
  const caps = () => input?.caps ?? { rampCap: 1, maxStacks: TIMING.prismLance.maxStacks };
  const anims: (Anim | null)[] = Array.from({ length: MAX_SLOTS }, () => null);
  const lastCycle: number[] = [];
  const gatAcc: number[] = Array.from({ length: MAX_SLOTS }, () => 0);
  const gatCount: number[] = Array.from({ length: MAX_SLOTS }, () => 0);
  /** Clock time a slot last earned a chevron (null = no animation). */
  const chevAnims: (number | null)[] = Array.from({ length: MAX_SLOTS }, () => null);
  let chips: Chip[] = [];
  let rings: Ring[] = [];
  let tracers: Tracer[] = [];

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
    orb = true,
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
    if (look.head && sp.head) {
      const hs = spriteSize(look.head);
      ctx.save();
      ctx.translate(m.px, hy);
      ctx.rotate(m.aim);
      ctx.drawImage(
        sp.head,
        -look.head.pivot.x * px,
        -look.head.pivot.y * px,
        hs.w * px,
        hs.h * px,
      );
      ctx.restore();
    }
    if (type === 'resonator' && orb) {
      // The orb between the prongs.
      ctx.fillStyle = look.accent;
      ctx.beginPath();
      ctx.arc(m.px, hy, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = look.glow;
      ctx.beginPath();
      ctx.arc(m.px, hy, 4, 0, Math.PI * 2);
      ctx.fill();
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

  const beam = (m: Mount, color: string, core: string, width: number, k: number) => {
    const ctx = active;
    if (!ctx) return;
    ctx.globalAlpha = 1 - k;
    ctx.lineCap = 'round';
    ctx.strokeStyle = color;
    ctx.lineWidth = width * (1 - k * 0.6);
    ctx.beginPath();
    ctx.moveTo(m.mx, m.my);
    ctx.lineTo(m.hx, m.hy);
    ctx.stroke();
    ctx.strokeStyle = core;
    ctx.lineWidth = Math.max(1, width * 0.35 * (1 - k));
    ctx.stroke();
    ctx.globalAlpha = 1;
  };

  const links = (hp: readonly HardpointView[]) => {
    const ctx = active;
    if (!ctx) return;
    ctx.globalAlpha = 0.4;
    ctx.strokeStyle = LOOKS.resonator.accent;
    ctx.lineWidth = 2;
    ctx.setLineDash([4, 5]);
    for (const h of hp) {
      for (const from of h.boostedBy) {
        const c = linkCurve(places[from]!, places[h.slot]!);
        ctx.beginPath();
        ctx.moveTo(c[0], c[1]);
        ctx.quadraticCurveTo(c[2], c[3], c[4], c[5]);
        ctx.stroke();
      }
    }
    ctx.setLineDash([]);
    ctx.globalAlpha = 1;
  };

  /** Motes travel each link from the Resonator to the turret it boosts. */
  const linkMotes = (hp: readonly HardpointView[], t: number) => {
    const ctx = active;
    if (!ctx) return;
    ctx.fillStyle = LOOKS.resonator.glow;
    for (const h of hp) {
      for (const from of h.boostedBy) {
        const c = linkCurve(places[from]!, places[h.slot]!);
        for (let k = 0; k < 2; k++) {
          const u = (t * 0.6 + from * 0.17 + k * 0.5) % 1;
          const [mx, my] = onCurve(c, u);
          ctx.globalAlpha = 0.9 * Math.sin(u * Math.PI);
          ctx.fillRect(mx - 2, my - 2, 4, 4);
        }
      }
    }
    ctx.globalAlpha = 1;
  };

  // --- frame ---------------------------------------------------------------------

  /** Settled turrets that shoot, from the last static draw. */
  let shooters: { h: HardpointView; m: Mount }[] = [];

  /**
   * Static layer (our own canvas, above the battery): plates, links, turrets.
   * Redrawn only when the ring changes or while a placement animation runs.
   */
  const drawStatic = () => {
    const ctx = active;
    if (!ctx || !input) return;
    const t = clock;
    const hp = input.hardpoints;

    for (const h of hp) plate(places[h.slot]!, h, t);
    links(hp);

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
          if (h.strength > 0) ready.push({ h, m: mountOf(p, h.type) });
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
      // Settled Resonators draw their orb per frame (it bobs) unless motion is reduced.
      turret(p, h.type, dy, squash, alpha, markOf(h.type), still || !settled || h.strength <= 0);
      markGem(p, h.type);
      chevrons(p, h);
      if (settled && h.strength > 0) ready.push({ h, m: mountOf(p, h.type) });
    }
    shooters = ready;
    // Reduced motion: the meters as of this update (live ones draw per frame).
    if (still) for (const h of hp) if (h.open && h.type) meters(places[h.slot]!, h);
  };

  /** The Gatling ramp bar or the Prism Lance pips under one plate. */
  const meters = (p: SlotPlace, h: HardpointView) => {
    const ctx = active;
    if (!ctx || !input || h.strength <= 0) return;
    const y = Math.round(p.y + METER.y);
    if (h.type === 'gatling') {
      const gat = input.hardpoints.reduce(
        (a, x) => a + (x.open && x.type === 'gatling' ? x.strength : 0),
        0,
      );
      const f =
        gat > 0 ? Math.max(0, Math.min(1, live().gatlingBonus / (gat * caps().rampCap))) : 0;
      const x = Math.round(p.x - METER.w / 2);
      ctx.fillStyle = '#1a1428';
      ctx.fillRect(x - 1, y - 1, METER.w + 2, METER.h + 2);
      ctx.fillStyle = '#3a3150';
      ctx.fillRect(x, y, METER.w, METER.h);
      const fw = Math.round(METER.w * f);
      if (fw > 0) {
        ctx.fillStyle = LOOKS.gatling.shade;
        ctx.fillRect(x, y, fw, METER.h);
        ctx.fillStyle = LOOKS.gatling.accent;
        ctx.fillRect(x, y, fw, METER.h - 2);
        // Hot tip; the whole bar runs white-hot at the cap.
        ctx.fillStyle = f >= 0.999 ? LOOKS.gatling.glow : '#ffffff';
        if (f >= 0.999) ctx.fillRect(x, y, fw, 1);
        ctx.fillRect(x + fw - 2, y, 2, METER.h);
      }
    } else if (h.type === 'prism-lance') {
      const max = caps().maxStacks;
      const n = Math.ceil(max / METER.perPip);
      const stacks = Math.max(0, Math.min(max, live().lanceStacks));
      const step = METER.pip + METER.gap;
      const x0 = Math.round(p.x - (n * step - METER.gap) / 2);
      const look = LOOKS['prism-lance'];
      ctx.fillStyle = '#1a1428';
      ctx.fillRect(x0 - 1, y - 1, n * step - METER.gap + 2, METER.pip + 2);
      for (let i = 0; i < n; i++) {
        const fill = Math.max(0, Math.min(1, (stacks - i * METER.perPip) / METER.perPip));
        const x = x0 + i * step;
        ctx.fillStyle = fill >= 1 ? '#ffffff' : fill > 0 ? look.accent : '#3a3150';
        ctx.fillRect(x, y, METER.pip, METER.pip);
        if (fill >= 1) {
          ctx.fillStyle = look.accent;
          ctx.fillRect(x, y + METER.pip - 1, METER.pip, 1);
        }
      }
    }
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

  /** A point on a turret head, in head sprite px from its pivot, rotated with the head. */
  const onHead = (m: Mount, ux: number, uy: number): [number, number] => {
    const c = Math.cos(m.aim);
    const sn = Math.sin(m.aim);
    const px = HP_PIXEL;
    return [m.px + (ux * c - uy * sn) * px, m.py + (ux * sn + uy * c) * px];
  };
  /** Head rows (relative to the pivot) that hold barrels or rails. */
  const barrelRows = (type: EmplacementTypeId): number[] => {
    const head = markLook(type, markOf(type)).head;
    if (!head) return [];
    const out: number[] = [];
    head.rows.forEach((r, y) => {
      if (/[Gg]{4}/.test(r)) out.push(y + 0.5 - head.pivot.y);
    });
    return out;
  };
  const dot = (x: number, y: number, size: number, color: string, alpha: number) => {
    const ctx = active!;
    ctx.globalAlpha = alpha;
    ctx.fillStyle = color;
    ctx.fillRect(Math.round(x - size / 2), Math.round(y - size / 2), size, size);
  };
  const gatRamp = (): number => {
    if (!input) return 0;
    const gat = input.hardpoints.reduce(
      (a, x) => a + (x.open && x.type === 'gatling' ? x.strength : 0),
      0,
    );
    return gat > 0 ? Math.max(0, Math.min(1, live().gatlingBonus / (gat * caps().rampCap))) : 0;
  };

  /**
   * Idle life for one settled turret: Mark lights and gem, plus each type's
   * own motion. A handful of rects per turret, six turrets at most.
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
    switch (type) {
      case 'lancer': {
        // Capacitor lights fill along both rails as the shot charges.
        const charge = chargeOf('lancer', h.slot, t, 0);
        const rows = barrelRows('lancer');
        for (let i = 0; i < 3; i++) {
          const lit = charge > (i + 1) / 4;
          if (!lit) continue;
          for (const uy of rows) {
            const [x, y] = onHead(m, 4 + i * 3.5, uy);
            dot(x, y, 3, i === 2 ? '#ffffff' : look.glow, 0.95);
          }
        }
        break;
      }
      case 'gatling': {
        // Barrel tips heat from orange to white with the spin-up.
        const ramp = gatRamp();
        if (ramp <= 0.05) break;
        const head = markLook('gatling', mark).head!;
        const tip = look.muzzleX - 2.5 - head.pivot.x;
        const col = ramp >= 0.999 ? '#fff1b0' : ramp > 0.6 ? '#ffb347' : '#ff7a2a';
        for (const uy of barrelRows('gatling')) {
          const [x, y] = onHead(m, tip, uy);
          dot(x, y, 4, col, 0.35 + 0.6 * ramp);
        }
        break;
      }
      case 'mortar': {
        // Vents puff steam for a moment after each launch.
        const period = TIMING.mortar.period;
        const since = ((t / period + ph) % 1) * period - (period - TIMING.mortar.flight);
        if (since < 0 || since > 0.7) break;
        const k = since / 0.7;
        for (const side of [-1, 1]) {
          const x = p.x + side * (20 + k * 6);
          const y = m.by + 5 * px - k * 22;
          ctx.globalAlpha = 0.55 * (1 - k);
          ctx.fillStyle = '#d9d2ea';
          ctx.beginPath();
          ctx.arc(x, y, 3 + k * 5, 0, Math.PI * 2);
          ctx.fill();
        }
        break;
      }
      case 'prospector': {
        // A beacon blinks on the dish rim.
        const u = (t * 1.1 + ph) % 1;
        if (u > 0.22) break;
        const head = markLook('prospector', mark).head!;
        const [x, y] = onHead(m, 7 - head.pivot.x, 1.5 - head.pivot.y);
        dot(x, y, 11, look.accent, 0.3);
        dot(x, y, 4, '#ffffff', 1);
        break;
      }
      case 'resonator': {
        // The orb bobs and breathes between the prongs.
        const bob = Math.sin(t * 2.4 + ph * 6.283) * 2.5;
        const pulse = 0.5 + 0.5 * Math.sin(t * 4.8 + ph * 6.283);
        const y = m.py + bob;
        ctx.globalAlpha = 0.2 + 0.15 * pulse;
        ctx.fillStyle = look.glow;
        ctx.beginPath();
        ctx.arc(m.px, y, 10 + 2 * pulse + (mark - 1) * 0.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
        ctx.fillStyle = look.accent;
        ctx.beginPath();
        ctx.arc(m.px, y, 7, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = look.glow;
        ctx.beginPath();
        ctx.arc(m.px, y, 4, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(Math.round(m.px - 3), Math.round(y - 3), 2, 2);
        break;
      }
      case 'prism-lance': {
        // Light runs up the crystal now and then.
        const u = (t / 2.4 + ph) % 1;
        if (u > 0.22) break;
        const k = u / 0.22;
        const x = m.bx + (4 + k * 4) * px;
        const y = m.by + (3.5 - k * 2.5) * px;
        dot(x, y, 6, look.glow, 0.5 * Math.sin(k * Math.PI));
        dot(x, y, 3, '#ffffff', Math.sin(k * Math.PI));
        break;
      }
    }
    ctx.globalAlpha = 1;
  };

  /** Per-frame layer (the turret renderer's fx canvas, above the turrets and this ring): shots and particles. */
  const drawFx = (dt: number) => {
    const ctx = active;
    if (!ctx || !input) return;
    const t = clock;
    linkMotes(input.hardpoints, t);
    for (const f of shooters) {
      const p = places[f.h.slot]!;
      meters(p, f.h);
      glint(p, f.h, t);
      const charge = chargeOf(f.h.type!, f.h.slot, t, live().lanceStacks);
      if (charge > 0) {
        const look = LOOKS[f.h.type!];
        ctx.fillStyle = look.glow;
        ctx.globalAlpha = Math.min(1, charge);
        ctx.beginPath();
        ctx.arc(f.m.mx, f.m.my, 2 + charge * 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
      }
      fire(f.h, f.m, t, dt);
    }

    // Tracers: an amber streak with a hot core.
    if (tracers.length) {
      const outer = new Path2D();
      const inner = new Path2D();
      const step = TIMING.gatling.speed * dt;
      tracers = tracers.filter((tr) => {
        tr.left -= step;
        tr.x += tr.dx * step;
        tr.y += tr.dy * step;
        if (tr.left <= 0) {
          gatCount[tr.slot] = (gatCount[tr.slot] ?? 0) + 1;
          if (gatCount[tr.slot]! % 3 === 0) cb.onBolt?.(tr.x, tr.y);
          chip({
            x: tr.x,
            y: tr.y,
            vx: -tr.dx * 80 + (Math.random() - 0.5) * 80,
            vy: -tr.dy * 80 - 40,
            life: 0.25,
            color: LOOKS.gatling.accent,
            size: 2,
          });
          return false;
        }
        outer.moveTo(tr.x - tr.dx * 14, tr.y - tr.dy * 14);
        outer.lineTo(tr.x, tr.y);
        inner.moveTo(tr.x - tr.dx * 7, tr.y - tr.dy * 7);
        inner.lineTo(tr.x, tr.y);
        return true;
      });
      const gm = markOf('gatling');
      ctx.lineCap = 'butt';
      ctx.strokeStyle = LOOKS.gatling.accent;
      ctx.lineWidth = 4 + (gm >= 3 ? 1 : 0) + (gm >= 5 ? 1 : 0);
      ctx.stroke(outer);
      ctx.strokeStyle = gm >= 5 ? '#fff1b0' : '#ffffff';
      ctx.lineWidth = 2;
      ctx.stroke(inner);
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

    // Chips and puffs.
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

  const shot = (type: EmplacementTypeId, h: HardpointView) =>
    cb.onShot?.(type, {
      ramp: Math.min(1, Math.max(0, live().gatlingBonus)),
      stacks: live().lanceStacks,
      gain: Math.min(1, 0.5 + 0.5 * h.strength),
    });

  const chargeOf = (type: EmplacementTypeId, slot: number, t: number, stacks: number): number => {
    if (still) return 0;
    if (type === 'lancer') {
      const u = ((t / TIMING.lancer.period + slotPhase(slot)) % 1) * TIMING.lancer.period;
      const left = TIMING.lancer.period - u;
      return left < TIMING.lancer.charge ? 1 - left / TIMING.lancer.charge : 0;
    }
    if (type === 'prism-lance') return 0.35 + 0.65 * Math.min(1, stacks / caps().maxStacks);
    return 0;
  };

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

  /** Shots for one settled turret. Damage types call onBolt where the shot lands. */
  const fire = (h: HardpointView, m: Mount, t: number, dt: number) => {
    const ctx = active;
    if (!ctx || !h.type) return;
    const look = LOOKS[h.type];
    // Shots grow with the Armory Mark; Mark IV+ adds a second layer per type.
    const mk = markOf(h.type);
    const power = Math.min(1.4, 0.55 + 0.45 * h.strength) * (1 + 0.12 * (mk - 1));
    const slot = h.slot;
    const cycleOf = (period: number) => t / period + slotPhase(slot);
    const crossed = (period: number): { c: number; u: number; hit: boolean } => {
      const c = cycleOf(period);
      const cyc = Math.floor(c);
      const prev = lastCycle[slot];
      lastCycle[slot] = cyc;
      return { c, u: c - cyc, hit: prev !== undefined && cyc > prev };
    };
    switch (h.type) {
      case 'lancer': {
        const { u, hit } = crossed(TIMING.lancer.period);
        const since = u * TIMING.lancer.period;
        if (hit) {
          shot('lancer', h);
          cb.onBolt?.(m.hx, m.hy);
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
          spray(m.hx, m.hy, 8, look.accent, 160);
        }
        if (since < TIMING.lancer.beam) {
          const k = since / TIMING.lancer.beam;
          if (mk >= 4) {
            ctx.globalAlpha = 0.35 * (1 - k);
            ctx.lineCap = 'round';
            ctx.strokeStyle = look.glow;
            ctx.lineWidth = 22 * power * (1 - k * 0.5);
            ctx.beginPath();
            ctx.moveTo(m.mx, m.my);
            ctx.lineTo(m.hx, m.hy);
            ctx.stroke();
          }
          beam(m, look.accent, '#ffffff', 10 * power, k);
          ctx.fillStyle = '#ffffff';
          ctx.globalAlpha = 1 - k;
          ctx.beginPath();
          ctx.arc(m.hx, m.hy, 10 * power * (1 - k) + 2, 0, Math.PI * 2);
          ctx.fill();
          ctx.globalAlpha = 1;
        }
        break;
      }
      case 'gatling': {
        const interval = Math.max(
          TIMING.gatling.minInterval,
          TIMING.gatling.interval / (1 + Math.max(0, live().gatlingBonus)),
        );
        gatAcc[slot] = (gatAcc[slot] ?? 0) + dt;
        while (gatAcc[slot] >= interval) {
          gatAcc[slot] -= interval;
          if (tracers.length >= MAX_TRACERS) continue;
          shot('gatling', h);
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
            slot,
          });
        }
        // Muzzle flicker.
        if (Math.random() < 0.6) {
          ctx.fillStyle = look.glow;
          ctx.fillRect(m.mx - 3, m.my - 3, 6, 6);
        }
        break;
      }
      case 'mortar': {
        const { u, hit } = crossed(TIMING.mortar.period);
        const since = u * TIMING.mortar.period;
        const lift = Math.abs(m.px) < 8 ? 24 : 70;
        if (hit) {
          cb.onShellLand?.();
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
          ring({
            x: m.hx,
            y: m.hy,
            r0: 2,
            r1: 22 * power,
            life: 0.25,
            max: 0.25,
            color: '#ffffff',
            width: 3,
          });
          if (mk >= 4)
            ring({
              x: m.hx,
              y: m.hy,
              r0: 10,
              r1: 56 * power,
              life: 0.55,
              max: 0.55,
              color: mk >= 5 ? '#ffd166' : look.glow,
              width: 2,
            });
          spray(m.hx, m.hy, 12 + (mk - 1) * 2, look.glow, 200, 90);
        }
        // The flight ends exactly as the cycle rolls over (the hit above).
        const flightStart = TIMING.mortar.period - TIMING.mortar.flight;
        const prevSince = since - dt;
        if (since >= flightStart && prevSince < flightStart) shot('mortar', h);
        // Launch puff at the muzzle.
        const fromLaunch = since - flightStart;
        if (fromLaunch >= 0 && fromLaunch < 0.12) {
          ctx.globalAlpha = 1 - fromLaunch / 0.12;
          ctx.fillStyle = '#e6e0f0';
          ctx.beginPath();
          ctx.arc(m.mx, m.my, 5 + fromLaunch * 60, 0, Math.PI * 2);
          ctx.fill();
          ctx.globalAlpha = 1;
        }
        if (since >= flightStart) {
          const k = (since - flightStart) / TIMING.mortar.flight;
          ctx.fillStyle = look.glow;
          for (let i = 1; i <= 3; i++) {
            const [tx, ty] = lobPoint(m, Math.max(0, k - i * 0.05), lift);
            ctx.globalAlpha = 0.5 - i * 0.13;
            ctx.fillRect(tx - 1.5, ty - 1.5, 3, 3);
          }
          ctx.globalAlpha = 1;
          const [sx, sy] = lobPoint(m, k, lift);
          ctx.fillStyle = '#1a1428';
          ctx.fillRect(sx - 4, sy - 4, 8, 8);
          ctx.fillStyle = look.accent;
          ctx.fillRect(sx - 3, sy - 3, 6, 6);
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(sx - 2, sy - 3, 2, 2);
        }
        break;
      }
      case 'prospector': {
        const { u, hit } = crossed(TIMING.prospector.period);
        const since = u * TIMING.prospector.period;
        if (hit) {
          shot('prospector', h);
          // Survey sparkle on the gem (no damage).
          for (let i = 0; i < 4; i++)
            chip({
              x: m.hx + (Math.random() - 0.5) * 30,
              y: m.hy + (Math.random() - 0.5) * 30,
              vx: 0,
              vy: -30,
              life: 0.5,
              color: look.glow,
              size: 3,
            });
        }
        if (since < TIMING.prospector.ping) {
          const k = since / TIMING.prospector.ping;
          const a = Math.atan2(m.hy - m.my, m.hx - m.mx);
          const len = Math.hypot(m.hx - m.mx, m.hy - m.my) * Math.min(1, k * 2);
          const wedge = 0.22 + 0.04 * (mk - 1);
          ctx.globalAlpha = 0.35 * (1 - k);
          ctx.fillStyle = look.accent;
          ctx.beginPath();
          ctx.moveTo(m.mx, m.my);
          ctx.arc(m.mx, m.my, len, a - wedge, a + wedge);
          ctx.closePath();
          ctx.fill();
          ctx.globalAlpha = 0.9 * (1 - k);
          ctx.strokeStyle = look.glow;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(m.mx, m.my, len, a - wedge, a + wedge);
          ctx.stroke();
          ctx.globalAlpha = 1;
        }
        break;
      }
      case 'resonator': {
        const { hit } = crossed(TIMING.resonator.period);
        if (hit) {
          const p = places[slot]!;
          const top = mountOf(p, 'resonator');
          ring({
            x: top.px,
            y: top.py,
            r0: 6,
            r1: 34,
            life: 0.9,
            max: 0.9,
            color: look.accent,
            width: 2,
          });
          if (mk >= 3)
            ring({
              x: top.px,
              y: top.py,
              r0: 2,
              r1: 20 + mk * 4,
              life: 0.6,
              max: 0.6,
              color: look.glow,
              width: 1 + (mk >= 5 ? 1 : 0),
            });
        }
        break;
      }
      case 'prism-lance': {
        const stacks = live().lanceStacks;
        const period = TIMING.prismLance.period / (1 + Math.min(1, stacks / caps().maxStacks));
        const { u, hit } = crossed(period);
        const since = u * period;
        if (hit) {
          shot('prism-lance', h);
          cb.onBolt?.(m.hx, m.hy);
          spray(m.hx, m.hy, 6, '#ffffff', 140);
        }
        if (since < TIMING.prismLance.beam) {
          const k = since / TIMING.prismLance.beam;
          // White beam that fans into three colours and meets on the gem.
          const sx = m.mx + (m.hx - m.mx) * 0.4;
          const sy = m.my + (m.hy - m.my) * 0.4;
          const nx = -(m.hy - m.my);
          const ny = m.hx - m.mx;
          const nl = Math.hypot(nx, ny) || 1;
          ctx.globalAlpha = 1 - k;
          ctx.lineCap = 'round';
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 5 * power;
          ctx.beginPath();
          ctx.moveTo(m.mx, m.my);
          ctx.lineTo(sx, sy);
          ctx.stroke();
          const cols =
            mk >= 4
              ? ['#ff4d6d', '#ffd84d', '#4dffb5', '#4d8bff', '#c44dff']
              : ['#ff4d6d', '#4dffb5', '#4d8bff'];
          const mid = (cols.length - 1) / 2;
          cols.forEach((col, i) => {
            const off = (i - mid) * (mk >= 4 ? 6 : 9);
            ctx.strokeStyle = col;
            ctx.lineWidth = 3 * power;
            ctx.beginPath();
            ctx.moveTo(sx, sy);
            ctx.quadraticCurveTo(
              (sx + m.hx) / 2 + (nx / nl) * off,
              (sy + m.hy) / 2 + (ny / nl) * off,
              m.hx,
              m.hy,
            );
            ctx.stroke();
          });
          ctx.globalAlpha = 1;
        }
        break;
      }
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
    if (!needsFx() && !chips.length && !rings.length && !tracers.length)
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
      }
      still = nextStill;
      redrawStatic();
      if (still || false) stageOverlay.layers.delete(paint);
      else stageOverlay.layers.add(paint);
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
function boltSpots(x: number, y: number, w: number, h: number): [number, number][] {
  return [
    [x + 5, y + 5],
    [x + w - 8, y + 5],
    [x + w - 8, y + h - 8],
    [x + 5, y + h - 8],
  ];
}
