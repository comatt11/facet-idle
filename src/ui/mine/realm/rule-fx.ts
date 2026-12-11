/**
 * Realm rule FX (E6), drawn on the turret battery's fx canvas through
 * stageOverlay.under: under every impact and bolt, over the lode. One fixed
 * pool of particles (typed arrays, no allocation per frame) shared by every
 * rule, so six Sigils cost the same frame budget as one realm.
 *
 * Coordinates are CSS px from the gem centre (the stage centre).
 *   Burn     embers off the lode (the heat glow is DOM, in RealmMine)
 *   Flow     water swirling into the next lode on break (the carry), bubbles
 *   Freeze   snow motes; frost on the boss timer, a full frost ring while paused
 *   Growth   pollen motes; a Seed lobbed to the tray when one is planted
 *   Erosion  a sand trickle off the lode's foot, grains blown sideways
 *   Temper   a heat glow and sparks on every hardpoint's chevrons
 */
import { REALM_RULES, type RealmRuleId } from '@facet/content';
import { slotPlaces } from '../../emplacements/ring-layout';
import type { RealmMineFrame } from './source';
import { REALM_LOOKS, RULE_REALM } from './look';

/** Pool size: the whole budget for every rule at once. */
export const POOL = 110;
/** Gem radius on the stage, px (136 px art; bosses draw at 1.4x). */
const GEM_R = 58;
/** Boss timer ring radius on the stage (250 px svg, r 112 of 120). */
const TIMER_R = 116;
/** Chevron stack offset from a hardpoint plate (ring-render CHEV: dx 31 + 6 px half width, bottom 26). */
const CHEV_X = 37;
const CHEV_Y = 20;
const CHEV_STEP = 5;

const Kind = {
  Ember: 0,
  Bubble: 1,
  Swirl: 2,
  Snow: 3,
  Pollen: 4,
  Seed: 5,
  Sand: 6,
  Spark: 7,
} as const;
type Kind = (typeof Kind)[keyof typeof Kind];

/** Spawn rates per second at strength 1. */
export const RATES = {
  emberBase: 8,
  emberPerLogStack: 5,
  emberMax: 26,
  bubble: 4,
  snow: 7,
  pollen: 5,
  sand: 16,
  sparkPerSlot: 1,
} as const;

/** Load shedding: frame-time EMA from `fromS` to `toS` cuts spawns by up to `minDensity`. */
export const LOAD = { fromS: 0.018, toS: 0.026, minDensity: 0.7 } as const;

/** Particle alpha is drawn in three bands (one fill each). */
const BAND_ALPHA = [0.35, 0.65, 0.95] as const;

export interface RuleFx {
  /** The stageOverlay drawer. */
  draw(ctx: CanvasRenderingContext2D, dtS: number): void;
  setFrame(f: RealmMineFrame): void;
  /** Flow: the carry streak after a break, `share` 0..1 of the next lode. */
  carry(share: number): void;
  /** Growth: a Seed lobbed from the lode to (x, y) (stage coords). */
  seed(x: number, y: number): void;
  /** Live particles (tests, perf readout). */
  live(): number;
  clear(): void;
}

/** Strength a rule draws at: its own strength (Sigils draw at 25%). */
const str = (f: RealmMineFrame, r: RealmRuleId): number => f.strengths[r] ?? 0;

export function createRuleFx(rand: () => number = Math.random): RuleFx {
  const x = new Float32Array(POOL);
  const y = new Float32Array(POOL);
  const vx = new Float32Array(POOL);
  const vy = new Float32Array(POOL);
  const life = new Float32Array(POOL);
  const max = new Float32Array(POOL);
  const size = new Float32Array(POOL);
  const kind = new Uint8Array(POOL);
  const col = new Uint8Array(POOL);
  const tx = new Float32Array(POOL);
  const ty = new Float32Array(POOL);
  let count = 0;
  let frame: RealmMineFrame | null = null;
  const acc: Record<string, number> = {};
  let t = 0;
  let frameEma = 1 / 60;
  const slots = slotPlaces();
  const colors: Record<RealmRuleId, readonly string[]> = Object.fromEntries(
    REALM_RULES.map((r) => [r, REALM_LOOKS[RULE_REALM[r]].fx]),
  ) as Record<RealmRuleId, readonly string[]>;
  const KIND_RULE: RealmRuleId[] = [
    'burn',
    'flow',
    'flow',
    'freeze',
    'growth',
    'growth',
    'erosion',
    'temper',
  ];

  const spawn = (
    k: Kind,
    px: number,
    py: number,
    pvx: number,
    pvy: number,
    l: number,
    s: number,
  ): number => {
    if (count >= POOL) return -1;
    const i = count++;
    x[i] = px;
    y[i] = py;
    vx[i] = pvx;
    vy[i] = pvy;
    life[i] = 0;
    max[i] = l;
    size[i] = s;
    kind[i] = k;
    // Colour slot in TABLE: three per kind, so paint() sets each fillStyle once a frame.
    col[i] = k * 3 + Math.floor(rand() * 3);
    return i;
  };
  /** Whole particles due this frame for a rate (carries the fraction). */
  const due = (key: string, perS: number, dt: number): number => {
    const v = (acc[key] ?? 0) + perS * dt;
    const n = Math.floor(v);
    acc[key] = v - n;
    return n;
  };
  const gemR = () => (frame?.bossFighting ? GEM_R * 1.4 : GEM_R);

  const emit = (dt: number) => {
    const f = frame;
    if (!f) return;
    const R = gemR();
    const burn = str(f, 'burn');
    if (burn > 0) {
      const rate = Math.min(
        RATES.emberMax,
        RATES.emberBase + RATES.emberPerLogStack * Math.log2(1 + f.burnStacks),
      );
      for (let n = due('ember', rate * burn, dt); n > 0; n--) {
        const a = rand() * Math.PI * 2;
        const r = R * (0.35 + 0.5 * rand());
        spawn(
          Kind.Ember,
          Math.cos(a) * r,
          Math.sin(a) * r * 0.9,
          (rand() - 0.5) * 30,
          -50 - 70 * rand(),
          0.7 + 0.6 * rand(),
          2 + Math.floor(rand() * 2),
        );
      }
    }
    const flow = str(f, 'flow');
    if (flow > 0)
      for (let n = due('bubble', RATES.bubble * flow, dt); n > 0; n--)
        spawn(
          Kind.Bubble,
          (rand() - 0.5) * 220,
          120,
          (rand() - 0.5) * 8,
          -40 - 30 * rand(),
          2.4 + rand(),
          2 + rand() * 2.5,
        );
    const freeze = str(f, 'freeze');
    if (freeze > 0)
      for (let n = due('snow', RATES.snow * freeze, dt); n > 0; n--)
        spawn(
          Kind.Snow,
          (rand() - 0.5) * 320,
          -135,
          6 + (rand() - 0.5) * 14,
          22 + 18 * rand(),
          5 + 2 * rand(),
          1.5 + rand() * 1.5,
        );
    const growth = str(f, 'growth');
    if (growth > 0)
      for (let n = due('pollen', RATES.pollen * growth, dt); n > 0; n--)
        spawn(
          Kind.Pollen,
          (rand() - 0.5) * 300,
          (rand() - 0.5) * 240,
          (rand() - 0.5) * 12,
          -6 - 10 * rand(),
          3 + 2 * rand(),
          1.5 + rand(),
        );
    const erosion = str(f, 'erosion');
    if (erosion > 0)
      for (let n = due('sand', RATES.sand * erosion, dt); n > 0; n--) {
        const side = rand() < 0.25;
        spawn(
          Kind.Sand,
          (rand() - 0.5) * R * (side ? 1.6 : 0.5),
          R * (side ? 0.1 + rand() * 0.4 : 0.75),
          side ? (rand() < 0.5 ? -1 : 1) * (30 + 40 * rand()) : (rand() - 0.5) * 10,
          side ? -10 : 10 + 20 * rand(),
          0.9 + 0.5 * rand(),
          side ? 1.5 : 2,
        );
      }
    const temper = str(f, 'temper');
    if (temper > 0)
      for (const p of slots) {
        const c = f.chevrons[p.slot] ?? 0;
        if (c <= 0) continue;
        for (
          let n = due(`spark${p.slot}`, RATES.sparkPerSlot * temper * Math.min(3, c), dt);
          n > 0;
          n--
        )
          spawn(
            Kind.Spark,
            p.x + CHEV_X,
            p.y + CHEV_Y - (c - 1) * CHEV_STEP * 0.5,
            (rand() - 0.5) * 90,
            -60 - 60 * rand(),
            0.45 + 0.3 * rand(),
            2,
          );
      }
  };

  const step = (dt: number) => {
    let i = 0;
    while (i < count) {
      life[i]! += dt;
      if (life[i]! >= max[i]!) {
        // Swap-remove: the pool stays dense.
        const last = --count;
        x[i] = x[last]!;
        y[i] = y[last]!;
        vx[i] = vx[last]!;
        vy[i] = vy[last]!;
        life[i] = life[last]!;
        max[i] = max[last]!;
        size[i] = size[last]!;
        kind[i] = kind[last]!;
        col[i] = col[last]!;
        tx[i] = tx[last]!;
        ty[i] = ty[last]!;
        continue;
      }
      const k = kind[i]!;
      if (k === Kind.Swirl) {
        // x = start angle, y = start radius; spiral in to the centre.
        i++;
        continue;
      }
      if (k === Kind.Seed) {
        i++;
        continue;
      }
      if (k === Kind.Sand || k === Kind.Spark) vy[i]! += (k === Kind.Spark ? 260 : 380) * dt;
      if (k === Kind.Ember) vx[i]! += Math.sin(t * 6 + i) * 20 * dt;
      x[i]! += vx[i]! * dt;
      y[i]! += vy[i]! * dt;
      i++;
    }
  };

  /** Freeze: frost along the boss timer ring; a whole frozen ring while paused. */
  const frost = (ctx: CanvasRenderingContext2D, f: RealmMineFrame) => {
    const s = str(f, 'freeze');
    if (s <= 0 || !f.bossFighting) return;
    const frozen = f.frozenS > 0;
    ctx.globalAlpha = (frozen ? 0.85 : 0.35) * Math.max(0.5, s);
    ctx.strokeStyle = frozen ? '#e9fbff' : '#9fe8ff';
    ctx.lineWidth = frozen ? 10 : 3;
    ctx.beginPath();
    ctx.arc(0, 0, TIMER_R, 0, Math.PI * 2);
    ctx.stroke();
    // Crystals: 12 small four-point stars around the ring, twinkling.
    ctx.fillStyle = '#ffffff';
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * Math.PI * 2 + 0.2;
      const tw = 0.5 + 0.5 * Math.sin(t * 3 + k * 1.7);
      const r = (frozen ? 6 : 3.5) * (0.6 + 0.4 * tw);
      const cx = Math.cos(a) * TIMER_R;
      const cy = Math.sin(a) * TIMER_R;
      ctx.globalAlpha = (frozen ? 1 : 0.7) * Math.max(0.5, s) * (0.4 + 0.6 * tw);
      ctx.fillRect(cx - r, cy - 0.75, r * 2, 1.5);
      ctx.fillRect(cx - 0.75, cy - r, 1.5, r * 2);
    }
  };

  /** Temper heat on the chevrons (additive). Burn's heat on the lode is a DOM glow (RealmMine): a big canvas gradient costs frames. */
  const glows = (ctx: CanvasRenderingContext2D, f: RealmMineFrame) => {
    const temper = str(f, 'temper');
    if (temper > 0) {
      for (const p of slots) {
        const c = f.chevrons[p.slot] ?? 0;
        if (c <= 0) continue;
        const cx = p.x + CHEV_X;
        const cy = p.y + CHEV_Y - (c - 1) * CHEV_STEP * 0.5;
        const r = 9 + 2.5 * c;
        ctx.globalAlpha = temper * (0.55 + 0.25 * Math.sin(t * 4 + p.slot));
        ctx.save();
        ctx.translate(cx, cy);
        ctx.scale(r / 20, (r + (c - 1) * CHEV_STEP * 0.5) / 20);
        ctx.fillStyle = chevGlow(ctx);
        ctx.fillRect(-20, -20, 40, 40);
        ctx.restore();
      }
    }
  };

  // Cached gradients (built once per context, in stage coords).
  let chevFor: CanvasRenderingContext2D | null = null;
  let chevGrad: CanvasGradient | null = null;
  const chevGlow = (ctx: CanvasRenderingContext2D): CanvasGradient => {
    if (chevGrad && chevFor === ctx) return chevGrad;
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 20);
    g.addColorStop(0, 'rgba(255,236,180,0.95)');
    g.addColorStop(0.4, 'rgba(255,150,50,0.6)');
    g.addColorStop(1, 'rgba(255,110,20,0)');
    chevFor = ctx;
    chevGrad = g;
    return g;
  };

  // Every kind's three colours in one table (kind * 3 + shade).
  const TABLE: string[] = KIND_RULE.flatMap((r) => [0, 1, 2].map((c) => colors[r][c] ?? '#fff'));
  const used = new Uint8Array(TABLE.length);

  /** Particles grouped by colour: one fillStyle per colour per frame, not per particle. */
  // Per-frame geometry of every particle: rect and alpha band (scratch, no allocation).
  const rx = new Float32Array(POOL);
  const ry = new Float32Array(POOL);
  const rs = new Float32Array(POOL);
  const band = new Uint8Array(POOL);

  /**
   * One path per colour per alpha band, filled once: a handful of draw calls a
   * frame instead of one per particle (software GL in CI and cheap phones pays
   * per call).
   */
  const paint = (ctx: CanvasRenderingContext2D) => {
    used.fill(0);
    let seeds = false;
    for (let i = 0; i < count; i++) {
      if (kind[i] === Kind.Seed) {
        seeds = true;
        continue;
      }
      const a = place(i);
      band[i] = a < 0.15 ? 255 : a < 0.45 ? 0 : a < 0.75 ? 1 : 2;
      if (band[i] !== 255) used[col[i]!] = used[col[i]!]! | (1 << band[i]!);
    }
    for (let c = 0; c < TABLE.length; c++) {
      const bits = used[c]!;
      if (!bits) continue;
      ctx.fillStyle = TABLE[c]!;
      for (let bnd = 0; bnd < 3; bnd++) {
        if (!(bits & (1 << bnd))) continue;
        ctx.globalAlpha = BAND_ALPHA[bnd]!;
        ctx.beginPath();
        for (let i = 0; i < count; i++)
          if (col[i] === c && band[i] === bnd) ctx.rect(rx[i]!, ry[i]!, rs[i]!, rs[i]!);
        ctx.fill();
      }
    }
    if (seeds) for (let i = 0; i < count; i++) if (kind[i] === Kind.Seed) seed(ctx, i);
  };

  /** Sets rx/ry/rs for particle i (top-left and size); returns its alpha. */
  const place = (i: number): number => {
    const k = kind[i]!;
    const u = life[i]! / max[i]!;
    const s = size[i]!;
    switch (k) {
      case Kind.Swirl: {
        // Spiral from radius y at angle x into the centre, 1.4 turns.
        const e = u * u * (3 - 2 * u);
        const a = x[i]! + e * Math.PI * 2.8;
        const r = y[i]! * (1 - e);
        rx[i] = Math.cos(a) * r - s / 2;
        ry[i] = Math.sin(a) * r * 0.8 - s / 2;
        rs[i] = s;
        return Math.min(1, (1 - u) * 2.5);
      }
      case Kind.Bubble:
      case Kind.Snow:
      case Kind.Pollen: {
        const wob = k === Kind.Snow ? Math.sin(t * 1.5 + i) * 6 : 0;
        rx[i] = x[i]! + wob - s / 2;
        ry[i] = y[i]! - s / 2;
        rs[i] = s;
        return Math.min(1, u * 5, (1 - u) * 3) * (k === Kind.Bubble ? 0.55 : 0.8);
      }
      default: {
        // Ember, Spark, Sand: fade out; embers shrink.
        const z = k === Kind.Ember ? s * (1 - 0.5 * u) : s;
        rx[i] = x[i]! - z / 2;
        ry[i] = y[i]! - z / 2;
        rs[i] = z;
        return 1 - u * u;
      }
    }
  };

  /** A Seed lobbed from (x, y) to (tx, ty) with a 90 px arc. */
  const seed = (ctx: CanvasRenderingContext2D, i: number) => {
    const u = life[i]! / max[i]!;
    const px = x[i]! + (tx[i]! - x[i]!) * u;
    const py = y[i]! + (ty[i]! - y[i]!) * u - Math.sin(u * Math.PI) * 90;
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#7a4a1e';
    ctx.fillRect(px - 4, py - 5, 8, 10);
    ctx.fillStyle = '#8ee06a';
    ctx.fillRect(px - 1, py - 9, 2, 5);
  };

  return {
    draw(ctx, dt) {
      if (!frame) return;
      t += dt;
      // Load shedding: when frames run long (a slow phone, hundreds of turrets),
      // spawn fewer particles and drop the glows; the rules stay readable.
      if (dt > 0) frameEma += (Math.min(0.1, dt) - frameEma) * 0.08;
      const load = Math.min(1, Math.max(0, (frameEma - LOAD.fromS) / (LOAD.toS - LOAD.fromS)));
      emit(dt * (1 - LOAD.minDensity * load));
      step(dt);
      ctx.save();
      if (load < 0.5) {
        ctx.globalCompositeOperation = 'lighter';
        glows(ctx, frame);
        ctx.globalCompositeOperation = 'source-over';
      }
      frost(ctx, frame);
      paint(ctx);
      ctx.restore();
    },
    setFrame(f) {
      frame = f;
    },
    carry(share) {
      const n = Math.round(10 + 30 * Math.min(1, share * 2.5));
      const R = GEM_R * 1.9;
      for (let k = 0; k < n; k++) {
        const i = spawn(
          Kind.Swirl,
          rand() * Math.PI * 2,
          R * (0.8 + 0.4 * rand()),
          0,
          0,
          0.6 + 0.35 * rand(),
          2 + Math.floor(rand() * 2),
        );
        if (i < 0) break;
      }
    },
    seed(px, py) {
      const i = spawn(Kind.Seed, 0, 0, 0, 0, 0.7, 8);
      if (i >= 0) {
        tx[i] = px;
        ty[i] = py;
      }
      for (let k = 0; k < 8; k++) {
        const a = rand() * Math.PI * 2;
        spawn(Kind.Pollen, 0, 0, Math.cos(a) * 70, Math.sin(a) * 70 - 20, 0.6, 3);
      }
    },
    live: () => count,
    clear() {
      count = 0;
    },
  };
}
