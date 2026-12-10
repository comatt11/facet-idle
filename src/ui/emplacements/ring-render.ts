/**
 * Canvas renderer for the hardpoint ring: plates, the six turret types at 3x
 * pixel size, Resonator links, each type's fire, and the placement moments
 * (drop-in and bolt-down, lift-off, a hardpoint opening).
 *
 * One canvas over the Mine stage, origin at the gem centre. Everything is a
 * handful of drawImage / fillRect / stroke calls per frame (six turrets at
 * most), effects live in small capped pools. Under reduced motion it draws one
 * still frame per update and never starts a frame loop.
 */
import { HARDPOINT_COUNT, type EmplacementTypeId } from '@facet/content';
import type { HardpointView } from '@facet/engine';
import { stageOverlay } from '../mine/shatter';
import { STAGE } from '../screens/turret-layout';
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
import { LOOKS, paletteFor, rasterize, spriteSize } from './sprites';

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

export interface RingInput {
  hardpoints: readonly HardpointView[];
  gatlingBonus: number;
  lanceStacks: number;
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
  kind: 'drop' | 'lift' | 'open';
  start: number;
  /** The type that is lifting off. */
  type?: EmplacementTypeId;
  landed?: boolean;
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
  const places = slotPlaces();
  const sprites = new Map<EmplacementTypeId, Sprites>();
  const spritesOf = (t: EmplacementTypeId): Sprites => {
    let s = sprites.get(t);
    if (!s) {
      const look = LOOKS[t];
      const pal = paletteFor(look);
      s = { base: rasterize(look.base, pal), head: look.head ? rasterize(look.head, pal) : null };
      sprites.set(t, s);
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
  const anims: (Anim | null)[] = Array.from({ length: HARDPOINT_COUNT }, () => null);
  const lastCycle: number[] = [];
  const gatAcc: number[] = Array.from({ length: HARDPOINT_COUNT }, () => 0);
  const gatCount: number[] = Array.from({ length: HARDPOINT_COUNT }, () => 0);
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
    // Clear a pocket in the battery so the hardpoint reads apart from the turrets behind it.
    const manned = h.open && h.type !== null;
    const rx = manned ? 34 : 28;
    const ry = manned ? 36 : 22;
    // Kept inside the stage so the pocket never shows a cut edge at the top.
    const cy = Math.max(p.y - (manned ? 12 : 0), -STAGE.h / 2 + ry);
    ctx.save();
    ctx.translate(p.x, cy);
    ctx.scale(1, ry / rx);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
    g.addColorStop(0, 'rgba(14, 11, 24, 0.9)');
    g.addColorStop(0.75, 'rgba(14, 11, 24, 0.85)');
    g.addColorStop(1, 'rgba(14, 11, 24, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    if (manned) {
      // A ring in the type's colour on the ground.
      ctx.strokeStyle = LOOKS[h.type!].accent;
      ctx.globalAlpha = 0.55;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(p.x, p.y + 6, 30, 11, 0, 0, Math.PI * 2);
      ctx.stroke();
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
    } else if (!h.type) {
      // Empty socket: a pulsing plus says "tap to place".
      ctx.fillStyle = '#b388ff';
      ctx.fillRect(Math.round(p.x - 7), Math.round(p.y - 1), 14, 4);
      ctx.fillRect(Math.round(p.x - 2), Math.round(p.y - 6), 4, 14);
    }
  };

  const turret = (
    p: SlotPlace,
    type: EmplacementTypeId,
    dy: number,
    squash: number,
    alpha: number,
  ) => {
    const ctx = active;
    if (!ctx) return;
    const look = LOOKS[type];
    const sp = spritesOf(type);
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
    if (type === 'resonator') {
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
    for (let i = 0; i < HARDPOINT_COUNT; i++) {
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
      turret(p, h.type, dy, squash, alpha);
      if (settled && h.strength > 0) ready.push({ h, m: mountOf(p, h.type) });
    }
    shooters = ready;
  };

  /** Per-frame layer (the turret renderer's fx canvas, under the static layer): shots and particles. */
  const drawFx = (dt: number) => {
    const ctx = active;
    if (!ctx || !input) return;
    const t = clock;
    linkMotes(input.hardpoints, t);
    for (const f of shooters) {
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
      ctx.lineCap = 'butt';
      ctx.strokeStyle = LOOKS.gatling.accent;
      ctx.lineWidth = 4;
      ctx.stroke(outer);
      ctx.strokeStyle = '#ffffff';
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
    if (type === 'prism-lance') return 0.35 + 0.65 * (stacks / TIMING.prismLance.maxStacks);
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
    const power = Math.min(1.4, 0.55 + 0.45 * h.strength);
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
          spray(m.hx, m.hy, 12, look.glow, 200, 90);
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
          ctx.globalAlpha = 0.35 * (1 - k);
          ctx.fillStyle = look.accent;
          ctx.beginPath();
          ctx.moveTo(m.mx, m.my);
          ctx.arc(m.mx, m.my, len, a - 0.22, a + 0.22);
          ctx.closePath();
          ctx.fill();
          ctx.globalAlpha = 0.9 * (1 - k);
          ctx.strokeStyle = look.glow;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(m.mx, m.my, len, a - 0.22, a + 0.22);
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
        }
        break;
      }
      case 'prism-lance': {
        const stacks = live().lanceStacks;
        const period = TIMING.prismLance.period / (1 + stacks / TIMING.prismLance.maxStacks);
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
          const cols = ['#ff4d6d', '#4dffb5', '#4d8bff'];
          cols.forEach((col, i) => {
            const off = (i - 1) * 9;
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

  const anyAnim = () => anims.some((a) => a !== null);
  const needsFx = () =>
    anyAnim() ||
    shooters.length > 0 ||
    (input?.hardpoints.some((h) => h.boostedBy.length > 0) ?? false);
  let dirty = true;
  const redrawStatic = () => {
    if (!own) return;
    own.setTransform(1, 0, 0, 1, 0, 0);
    own.clearRect(0, 0, canvas.width, canvas.height);
    own.setTransform(dpr, 0, 0, dpr, (STAGE.w / 2) * dpr, (STAGE.h / 2) * dpr);
    active = own;
    drawStatic();
    dirty = false;
  };

  /** Live: one more layer on the turret renderer's per-frame fx canvas (no per-frame canvas of our own). */
  let lastPaint = 0;
  const paint = (fxCtx: CanvasRenderingContext2D, dt: number) => {
    lastPaint = performance.now();
    clock += dt;
    if (dirty || anyAnim()) redrawStatic();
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
          }
        }
      }
      if (nextStill) anims.fill(null);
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
