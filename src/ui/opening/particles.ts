/**
 * One pooled canvas particle layer. Pool of 512, 60 fps cap, requestAnimationFrame
 * only while particles are alive, density halves after three frames over 20 ms.
 * Disabled entirely under reduced motion (the caller never bursts).
 *
 * Shapes: dust (soft dot), spark (streak), shard (spinning glass triangle),
 * star (4-point twinkle), ring (expanding shockwave), and fly particles that ride
 * a curved path to a target (collect-to-HUD) leaving a sparkle trail.
 */
export interface ParticleSystem {
  burst(opts: BurstOptions): void;
  /** Particles that curve from `from` to `to` and call back on arrival. */
  fly(opts: FlyOptions): void;
  /** Particles that converge on a point from a ring (anticipation charge). */
  gather(opts: GatherOptions): void;
  /** One expanding shockwave ring. */
  ring(opts: RingOptions): void;
  /** Resize the canvas to its element's CSS size (call on mount and resize). */
  resize(): void;
  destroy(): void;
  /** Live particle count; for tests and the debug panel. */
  alive(): number;
  /** Current density multiplier, 1 → 0.5 → 0.25 when frames run long. */
  density(): number;
}

export type Shape = 'spark' | 'dust' | 'shard' | 'star';

export interface BurstOptions {
  x: number;
  y: number;
  count: number;
  colors: readonly string[];
  /** Spread in px/s. */
  speed?: number;
  /** Gravity in px/s². Negative floats up. */
  gravity?: number;
  lifeMs?: number;
  size?: number;
  shape?: Shape;
  /** Aim the burst: direction in radians (0 = right, -PI/2 = up). Default: all round. */
  angle?: number;
  /** Half-width of the cone around `angle`, radians. Default PI/5. */
  spread?: number;
}

export interface Point {
  x: number;
  y: number;
}

export interface FlyOptions {
  from: Point;
  to: Point;
  count: number;
  colors: readonly string[];
  /** Travel time of one particle. */
  durationMs?: number;
  /** Delay between consecutive particles. */
  staggerMs?: number;
  size?: number;
  /** Leave a twinkle trail. Default true. */
  trail?: boolean;
  /** Spread of the start point, px. */
  spread?: number;
  /** First particle lands. */
  onFirst?: () => void;
  /** Every particle that lands. */
  onEach?: () => void;
  /** Last particle lands. */
  onDone?: () => void;
}

export interface GatherOptions {
  x: number;
  y: number;
  radius: number;
  count: number;
  colors: readonly string[];
  lifeMs: number;
  size?: number;
}

export interface RingOptions {
  x: number;
  y: number;
  radius: number;
  color: string;
  lifeMs?: number;
  width?: number;
}

const enum S {
  Dust,
  Spark,
  Shard,
  Star,
  Ring,
  Fly,
}

const SHAPES: Record<Shape, S> = { dust: S.Dust, spark: S.Spark, shard: S.Shard, star: S.Star };

interface P {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  ttl: number;
  size: number;
  color: string;
  g: number;
  shape: S;
  rot: number;
  vr: number;
  // Fly path (quadratic bezier) and arrival group.
  sx: number;
  sy: number;
  cx: number;
  cy: number;
  tx: number;
  ty: number;
  trail: boolean;
  group: number;
}

interface Group {
  remaining: number;
  landed: number;
  onFirst: (() => void) | undefined;
  onEach: (() => void) | undefined;
  onDone: (() => void) | undefined;
}

export const POOL_SIZE = 512;
const FRAME_CAP_MS = 1000 / 60 - 0.5;
const SLOW_FRAME_MS = 20;

const blank = (): P => ({
  x: 0,
  y: 0,
  vx: 0,
  vy: 0,
  life: 0,
  ttl: 0,
  size: 2,
  color: '#fff',
  g: 0,
  shape: S.Dust,
  rot: 0,
  vr: 0,
  sx: 0,
  sy: 0,
  cx: 0,
  cy: 0,
  tx: 0,
  ty: 0,
  trail: false,
  group: -1,
});

/** Magnet ease: slow lift-off, fast snap into the target. */
const easeFly = (u: number) => u * u * (2.2 - 1.2 * u);

export function createParticleSystem(
  canvas: HTMLCanvasElement,
  raf: (cb: (t: number) => void) => number = (cb) => requestAnimationFrame(cb),
  caf: (id: number) => void = (id) => cancelAnimationFrame(id),
  /** Backing-store scale cap. Soft glowing particles look the same at 1.5x for half the fill. */
  maxDpr = 1.5,
): ParticleSystem {
  const ctx = canvas.getContext('2d');
  const pool: P[] = Array.from({ length: POOL_SIZE }, blank);
  const groups = new Map<number, Group>();
  let groupId = 1;
  let alive = 0;
  let density = 1;
  let slowStreak = 0;
  let rafId = 0;
  let last = 0;
  let dpr = 1;
  // Dirty rectangle (CSS px) drawn last frame; only that area is cleared next frame.
  let bx0 = 0;
  let by0 = 0;
  let bx1 = 0;
  let by1 = 0;
  let dirty = false;

  const resize = () => {
    dpr = Math.min(maxDpr, globalThis.devicePixelRatio || 1);
    const w = canvas.clientWidth || canvas.width;
    const h = canvas.clientHeight || canvas.height;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    dirty = false;
  };

  const take = (): P | null => (alive < POOL_SIZE ? pool[alive++]! : null);

  const land = (gid: number) => {
    const g = groups.get(gid);
    if (!g) return;
    g.landed++;
    if (g.landed === 1) g.onFirst?.();
    g.onEach?.();
    if (--g.remaining <= 0) {
      groups.delete(gid);
      g.onDone?.();
    }
  };

  const draw = (c: CanvasRenderingContext2D, p: P, k: number) => {
    switch (p.shape) {
      case S.Spark:
        c.globalAlpha = k;
        c.beginPath();
        c.moveTo(p.x, p.y);
        c.lineTo(p.x - p.vx * 0.03, p.y - p.vy * 0.03);
        c.lineWidth = p.size * k;
        c.strokeStyle = p.color;
        c.stroke();
        return;
      case S.Shard: {
        c.globalAlpha = Math.min(1, k * 1.6);
        const s = p.size;
        const a = p.rot;
        c.beginPath();
        c.moveTo(p.x + Math.cos(a) * s * 1.6, p.y + Math.sin(a) * s * 1.6);
        c.lineTo(p.x + Math.cos(a + 2.4) * s, p.y + Math.sin(a + 2.4) * s);
        c.lineTo(p.x + Math.cos(a + 3.9) * s * 0.8, p.y + Math.sin(a + 3.9) * s * 0.8);
        c.closePath();
        c.fill();
        return;
      }
      case S.Star: {
        // Twinkle: grows then shrinks.
        const tw = Math.sin(Math.PI * (1 - k));
        const s = p.size * (0.4 + tw);
        const w = s * 0.22;
        c.globalAlpha = Math.min(1, k * 1.4);
        c.beginPath();
        c.moveTo(p.x, p.y - s);
        c.lineTo(p.x + w, p.y - w);
        c.lineTo(p.x + s, p.y);
        c.lineTo(p.x + w, p.y + w);
        c.lineTo(p.x, p.y + s);
        c.lineTo(p.x - w, p.y + w);
        c.lineTo(p.x - s, p.y);
        c.lineTo(p.x - w, p.y - w);
        c.closePath();
        c.fill();
        return;
      }
      case S.Ring: {
        const u = 1 - k;
        const r = p.size * (1 - (1 - u) * (1 - u) * (1 - u));
        c.globalAlpha = k * 0.9;
        c.beginPath();
        c.arc(p.x, p.y, Math.max(0.5, r), 0, Math.PI * 2);
        c.lineWidth = Math.max(0.5, p.g * k);
        c.strokeStyle = p.color;
        c.stroke();
        return;
      }
      case S.Fly:
        c.globalAlpha = 1;
        c.beginPath();
        c.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        c.fill();
        c.globalAlpha = 0.35;
        c.beginPath();
        c.arc(p.x, p.y, p.size * 2.2, 0, Math.PI * 2);
        c.fill();
        return;
      default:
        c.globalAlpha = k;
        c.beginPath();
        c.arc(p.x, p.y, p.size * k, 0, Math.PI * 2);
        c.fill();
    }
  };

  const frame = (t: number) => {
    rafId = 0;
    if (!ctx) return;
    const dt = last ? t - last : 1000 / 60;
    if (last && dt < FRAME_CAP_MS) {
      rafId = raf(frame);
      return;
    }
    last = t;
    if (dt > SLOW_FRAME_MS) {
      if (++slowStreak >= 3 && density > 0.25) {
        density /= 2;
        slowStreak = 0;
      }
    } else slowStreak = 0;

    const s = Math.min(dt, 50) / 1000;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (dirty) ctx.clearRect(bx0, by0, bx1 - bx0, by1 - by0);
    ctx.globalCompositeOperation = 'lighter';
    let n = 0;
    let x0 = Infinity;
    let y0 = Infinity;
    let x1 = -Infinity;
    let y1 = -Infinity;
    for (let i = 0; i < alive; i++) {
      const p = pool[i]!;
      p.life += dt;
      if (p.life >= p.ttl) {
        if (p.shape === S.Fly && p.group > 0) land(p.group);
        // swap-remove keeps the live set packed at the front of the pool
        alive--;
        const lastP = pool[alive]!;
        pool[alive] = p;
        pool[i] = lastP;
        i--;
        continue;
      }
      n++;
      if (p.life < 0) continue; // staggered start
      if (p.shape === S.Fly) {
        const u = easeFly(p.life / p.ttl);
        const v = 1 - u;
        p.x = v * v * p.sx + 2 * v * u * p.cx + u * u * p.tx;
        p.y = v * v * p.sy + 2 * v * u * p.cy + u * u * p.ty;
        if (p.trail && Math.random() < 0.7 * density) {
          const q = take();
          if (q) {
            q.x = p.x + (Math.random() - 0.5) * 4;
            q.y = p.y + (Math.random() - 0.5) * 4;
            q.vx = (Math.random() - 0.5) * 30;
            q.vy = (Math.random() - 0.5) * 30;
            q.life = 0;
            q.ttl = 260 + Math.random() * 200;
            q.size = p.size * (0.7 + Math.random() * 0.6);
            q.color = p.color;
            q.g = 0;
            q.shape = Math.random() < 0.5 ? S.Star : S.Dust;
            q.group = -1;
          }
        }
      } else if (p.shape !== S.Ring) {
        p.vy += p.g * s;
        p.x += p.vx * s;
        p.y += p.vy * s;
        if (p.shape === S.Shard) {
          p.rot += p.vr * s;
          p.vx *= 1 - 1.2 * s;
        }
      }
      ctx.fillStyle = p.color;
      draw(ctx, p, 1 - p.life / p.ttl);
      const m =
        p.shape === S.Ring
          ? p.size + p.g + 2
          : p.shape === S.Spark
            ? p.size + 4 + (Math.abs(p.vx) + Math.abs(p.vy)) * 0.03
            : p.size * 2.4 + 2;
      if (p.x - m < x0) x0 = p.x - m;
      if (p.y - m < y0) y0 = p.y - m;
      if (p.x + m > x1) x1 = p.x + m;
      if (p.y + m > y1) y1 = p.y + m;
    }
    dirty = x1 > x0;
    if (dirty) {
      bx0 = Math.floor(x0);
      by0 = Math.floor(y0);
      bx1 = Math.ceil(x1);
      by1 = Math.ceil(y1);
    }
    ctx.globalAlpha = 1;
    if (n > 0) rafId = raf(frame);
    else {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      dirty = false;
      last = 0;
    }
  };

  const ensureLoop = () => {
    if (!rafId) rafId = raf(frame);
  };

  return {
    burst({
      x,
      y,
      count,
      colors,
      speed = 220,
      gravity = 300,
      lifeMs = 900,
      size = 3,
      shape = 'dust',
      angle,
      spread = Math.PI / 5,
    }) {
      const want = Math.round(count * density);
      const sh = SHAPES[shape];
      const aimed = angle !== undefined;
      for (let k = 0; k < want; k++) {
        const p = take();
        if (!p) break;
        const a = aimed ? angle + (Math.random() * 2 - 1) * spread : Math.random() * Math.PI * 2;
        const v = speed * (0.35 + Math.random() * 0.65);
        p.x = x;
        p.y = y;
        p.vx = Math.cos(a) * v;
        // An all-round burst gets a little lift; an aimed one goes where it is pointed.
        p.vy = Math.sin(a) * v - (aimed ? 0 : speed * 0.3);
        p.life = 0;
        p.ttl = lifeMs * (0.6 + Math.random() * 0.4);
        p.size = size * (0.6 + Math.random() * 0.8);
        p.color = colors[k % colors.length] ?? '#fff';
        p.g = gravity;
        p.shape = sh;
        p.rot = a;
        p.vr = (Math.random() - 0.5) * 18;
        p.group = -1;
      }
      ensureLoop();
    },
    fly({
      from,
      to,
      count,
      colors,
      durationMs = 620,
      staggerMs = 45,
      size = 3,
      trail = true,
      spread = 14,
      onFirst,
      onEach,
      onDone,
    }) {
      const want = Math.max(1, Math.round(count * Math.max(density, 0.5)));
      const gid = groupId++;
      const g: Group = { remaining: 0, landed: 0, onFirst, onEach, onDone };
      groups.set(gid, g);
      const dx = to.x - from.x;
      const dy = to.y - from.y;
      const dist = Math.hypot(dx, dy) || 1;
      for (let k = 0; k < want; k++) {
        const p = take();
        if (!p) break;
        g.remaining++;
        const sx = from.x + (Math.random() - 0.5) * spread * 2;
        const sy = from.y + (Math.random() - 0.5) * spread * 2;
        // Control point: off to one side and lifted, so particles swoop.
        const side = (Math.random() < 0.5 ? -1 : 1) * (0.15 + Math.random() * 0.35) * dist;
        p.sx = p.x = sx;
        p.sy = p.y = sy;
        p.cx = (sx + to.x) / 2 + (-dy / dist) * side;
        p.cy = (sy + to.y) / 2 + (dx / dist) * side - dist * 0.15;
        p.tx = to.x;
        p.ty = to.y;
        p.life = -k * staggerMs;
        p.ttl = durationMs * (0.85 + Math.random() * 0.3);
        p.size = size;
        p.color = colors[k % colors.length] ?? '#fff';
        p.shape = S.Fly;
        p.trail = trail;
        p.group = gid;
      }
      if (g.remaining === 0) {
        groups.delete(gid);
        onFirst?.();
        onEach?.();
        onDone?.();
        return;
      }
      ensureLoop();
    },
    gather({ x, y, radius, count, colors, lifeMs, size = 2.5 }) {
      const want = Math.round(count * density);
      for (let k = 0; k < want; k++) {
        const p = take();
        if (!p) break;
        const a = Math.random() * Math.PI * 2;
        const r = radius * (0.7 + Math.random() * 0.5);
        p.sx = p.x = x + Math.cos(a) * r;
        p.sy = p.y = y + Math.sin(a) * r;
        p.cx = x + Math.cos(a + 0.9) * r * 0.6;
        p.cy = y + Math.sin(a + 0.9) * r * 0.6;
        p.tx = x;
        p.ty = y;
        p.life = -Math.random() * lifeMs * 0.5;
        p.ttl = lifeMs * (0.5 + Math.random() * 0.25);
        p.size = size * (0.6 + Math.random() * 0.6);
        p.color = colors[k % colors.length] ?? '#fff';
        p.shape = S.Fly;
        p.trail = false;
        p.group = -1;
      }
      ensureLoop();
    },
    ring({ x, y, radius, color, lifeMs = 450, width = 4 }) {
      const p = take();
      if (!p) return;
      p.x = x;
      p.y = y;
      p.life = 0;
      p.ttl = lifeMs;
      p.size = radius;
      p.g = width;
      p.color = color;
      p.shape = S.Ring;
      p.group = -1;
      ensureLoop();
    },
    resize,
    destroy() {
      if (rafId) caf(rafId);
      rafId = 0;
      alive = 0;
      groups.clear();
    },
    alive: () => alive,
    density: () => density,
  };
}
