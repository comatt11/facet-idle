/**
 * One pooled canvas particle layer. Pool of 512, 60 fps cap, requestAnimationFrame
 * only while particles are alive, density halves after three frames over 20 ms.
 * Disabled entirely under reduced motion (the caller never bursts).
 */
export interface ParticleSystem {
  burst(opts: BurstOptions): void;
  /** Resize the canvas to its element's CSS size (call on mount and resize). */
  resize(): void;
  destroy(): void;
  /** Live particle count; for tests and the debug panel. */
  alive(): number;
  /** Current density multiplier, 1 → 0.5 → 0.25 when frames run long. */
  density(): number;
}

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
  /** 'spark' = short streaks, 'dust' = soft dots. */
  shape?: 'spark' | 'dust';
}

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
  spark: boolean;
}

export const POOL_SIZE = 512;
const FRAME_CAP_MS = 1000 / 60 - 0.5;
const SLOW_FRAME_MS = 20;

export function createParticleSystem(
  canvas: HTMLCanvasElement,
  raf: (cb: (t: number) => void) => number = (cb) => requestAnimationFrame(cb),
  caf: (id: number) => void = (id) => cancelAnimationFrame(id),
): ParticleSystem {
  const ctx = canvas.getContext('2d');
  const pool: P[] = Array.from({ length: POOL_SIZE }, () => ({
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    life: 0,
    ttl: 0,
    size: 2,
    color: '#fff',
    g: 0,
    spark: false,
  }));
  let alive = 0;
  let density = 1;
  let slowStreak = 0;
  let rafId = 0;
  let last = 0;
  let dpr = 1;

  const resize = () => {
    dpr = Math.min(2, globalThis.devicePixelRatio || 1);
    const w = canvas.clientWidth || canvas.width;
    const h = canvas.clientHeight || canvas.height;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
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
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.globalCompositeOperation = 'lighter';
    let n = 0;
    for (let i = 0; i < alive; i++) {
      const p = pool[i]!;
      p.life += dt;
      if (p.life >= p.ttl) {
        // swap-remove keeps the live set packed at the front of the pool
        alive--;
        const lastP = pool[alive]!;
        pool[alive] = p;
        pool[i] = lastP;
        i--;
        continue;
      }
      p.vy += p.g * s;
      p.x += p.vx * s;
      p.y += p.vy * s;
      const k = 1 - p.life / p.ttl;
      ctx.globalAlpha = k;
      ctx.fillStyle = p.color;
      if (p.spark) {
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x - p.vx * 0.03, p.y - p.vy * 0.03);
        ctx.lineWidth = p.size * k;
        ctx.strokeStyle = p.color;
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * k, 0, Math.PI * 2);
        ctx.fill();
      }
      n++;
    }
    ctx.globalAlpha = 1;
    if (n > 0) rafId = raf(frame);
    else {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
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
    }) {
      const want = Math.round(count * density);
      for (let k = 0; k < want && alive < POOL_SIZE; k++) {
        const p = pool[alive++]!;
        const a = Math.random() * Math.PI * 2;
        const v = speed * (0.35 + Math.random() * 0.65);
        p.x = x;
        p.y = y;
        p.vx = Math.cos(a) * v;
        p.vy = Math.sin(a) * v - speed * 0.3;
        p.life = 0;
        p.ttl = lifeMs * (0.6 + Math.random() * 0.4);
        p.size = size * (0.6 + Math.random() * 0.8);
        p.color = colors[k % colors.length] ?? '#fff';
        p.g = gravity;
        p.spark = shape === 'spark';
      }
      ensureLoop();
    },
    resize,
    destroy() {
      if (rafId) caf(rafId);
      rafId = 0;
      alive = 0;
    },
    alive: () => alive,
    density: () => density,
  };
}
