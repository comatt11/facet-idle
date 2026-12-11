/**
 * Lode shatter: the broken gem bursts into its own facet triangles, drawn on
 * the turret renderer's per-frame canvas (stageOverlay).
 */
import { cutGeometry, type Point } from '../art/cuts';
import type { LodeLook } from './lode-look';

interface Piece {
  pts: Point[];
  x: number;
  y: number;
  vx: number;
  vy: number;
  rot: number;
  spin: number;
  shade: number;
  body: string;
  lit: string;
  life: number;
  max: number;
}

export interface ShatterOptions {
  /** Gem centre relative to the stage centre, and its drawn size in px. */
  x: number;
  y: number;
  size: number;
  /** Speed multiplier (bosses fly further). */
  power?: number;
  /** Run at 0.4x for this many ms first (boss kill). */
  slowMs?: number;
}

export interface Shatter {
  burst(look: LodeLook, o: ShatterOptions): void;
  /** Small glassy chips (cracks, the shard spray of a break). */
  chips(x: number, y: number, colors: readonly string[], count: number, speed?: number): void;
  /** Flash a polygon (stage-centre coords) white: the facet a bolt hit. */
  flash(points: readonly Point[], lifeS: number): void;
  /** An expanding ring (break shockwave). */
  ring(radius: number, color: string, lifeS: number, width: number): void;
  /** Draw and advance the pieces; ctx origin is the stage centre. */
  draw(ctx: CanvasRenderingContext2D, dtS: number): void;
  alive(): number;
  clear(): void;
}

/**
 * The Mine stage's per-frame overlay. The turret renderer already redraws its
 * fx canvas every frame, so the shatter draws there instead of a canvas of its
 * own (a second stage-size canvas doubled the compositor upload per frame).
 */
export const stageOverlay: {
  draw: ((ctx: CanvasRenderingContext2D, dtS: number) => void) | null;
  /** More per-frame drawers on the same canvas (the hardpoint ring), drawn after `draw`. */
  layers: Set<(ctx: CanvasRenderingContext2D, dtS: number) => void>;
  /** Drawers under the bolts and impacts (realm rule FX on the lode): bolts stay on top. */
  under: Set<(ctx: CanvasRenderingContext2D, dtS: number) => void>;
} = {
  draw: null,
  layers: new Set(),
  under: new Set(),
};

const GRAVITY = 1100;

/** Split a facet polygon into triangles (fan from its first vertex). */
function triangles(poly: readonly Point[]): Point[][] {
  const out: Point[][] = [];
  for (let i = 1; i < poly.length - 1; i++) out.push([poly[0]!, poly[i]!, poly[i + 1]!]);
  return out;
}

interface Ring {
  r: number;
  color: string;
  life: number;
  max: number;
  width: number;
}

const tri = (sz: number): Point[] => [
  [0, -sz],
  [sz * 0.8, sz * 0.6],
  [-sz * 0.8, sz * 0.6],
];

export function createShatter(): Shatter {
  let pieces: Piece[] = [];
  let rings: Ring[] = [];
  let flashes: { pts: readonly Point[]; life: number; max: number }[] = [];
  let slowUntil = 0;

  return {
    draw(ctx, real) {
      if (!pieces.length && !rings.length && !flashes.length) return;
      const dt = performance.now() < slowUntil ? real * 0.4 : real;
      if (flashes.length) {
        ctx.fillStyle = '#ffffff';
        flashes = flashes.filter((f) => {
          f.life -= real;
          if (f.life <= 0) return false;
          ctx.globalAlpha = 0.85 * (f.life / f.max);
          ctx.beginPath();
          f.pts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
          ctx.closePath();
          ctx.fill();
          return true;
        });
        ctx.globalAlpha = 1;
      }
      if (rings.length) {
        rings = rings.filter((r) => {
          r.life -= dt;
          if (r.life <= 0) return false;
          const k = 1 - r.life / r.max;
          ctx.globalAlpha = 1 - k;
          ctx.strokeStyle = r.color;
          ctx.lineWidth = r.width * (1 - k * 0.6);
          ctx.beginPath();
          ctx.arc(0, 0, r.r * (0.3 + 0.7 * Math.sqrt(k)), 0, Math.PI * 2);
          ctx.stroke();
          return true;
        });
        ctx.globalAlpha = 1;
      }
      ctx.lineJoin = 'round';
      pieces = pieces.filter((p) => {
        p.life -= dt;
        if (p.life <= 0) return false;
        p.vy += GRAVITY * dt;
        p.vx *= 1 - 0.8 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.rot += p.spin * dt;
        const k = Math.min(1, (p.life / p.max) * 2.2);
        const c = Math.cos(p.rot);
        const s = Math.sin(p.rot);
        ctx.beginPath();
        p.pts.forEach(([px, py], i) => {
          const X = p.x + px * c - py * s;
          const Y = p.y + px * s + py * c;
          if (i === 0) ctx.moveTo(X, Y);
          else ctx.lineTo(X, Y);
        });
        ctx.closePath();
        ctx.globalAlpha = k;
        ctx.fillStyle = p.body;
        ctx.fill();
        if (p.shade >= 0) {
          ctx.globalAlpha = k * (0.25 + p.shade * 0.75);
          ctx.fillStyle = p.lit;
        } else {
          ctx.globalAlpha = k * -p.shade * 0.6;
          ctx.fillStyle = '#000';
        }
        ctx.fill();
        ctx.globalAlpha = k * 0.7;
        ctx.strokeStyle = 'rgba(0,0,0,0.55)';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        return true;
      });
      ctx.globalAlpha = 1;
    },
    burst(look, o) {
      const g = cutGeometry(look.cut);
      const scale = o.size / 100;
      const power = o.power ?? 1;
      const [cx0, cy0] = g.centroid;
      for (const f of g.facets) {
        for (const tri of triangles(f.points)) {
          const mx = (tri[0]![0] + tri[1]![0] + tri[2]![0]) / 3;
          const my = (tri[0]![1] + tri[1]![1] + tri[2]![1]) / 3;
          const dx = mx - cx0;
          const dy = my - cy0;
          const len = Math.hypot(dx, dy) || 1;
          const speed = (220 + Math.random() * 260) * power;
          const life = 0.75 + Math.random() * 0.45;
          pieces.push({
            pts: tri.map(([px, py]) => [(px - mx) * scale, (py - my) * scale] as Point),
            x: o.x + (mx - 50) * scale,
            y: o.y + (my - 50) * scale,
            vx: (dx / len) * speed + (Math.random() * 2 - 1) * 60,
            vy: (dy / len) * speed - 260 * power - Math.random() * 120,
            rot: 0,
            spin: (Math.random() * 2 - 1) * 9,
            shade: f.shade,
            body: look.colors[0],
            lit: look.colors[1],
            life,
            max: life,
          });
        }
      }
      if (o.slowMs) slowUntil = performance.now() + o.slowMs;
    },
    chips(x, y, colors, count, speed = 260) {
      for (let i = 0; i < count; i++) {
        const a = Math.random() * Math.PI * 2;
        const v = speed * (0.4 + Math.random() * 0.8);
        const life = 0.45 + Math.random() * 0.35;
        const c = colors[i % colors.length] ?? '#fff';
        pieces.push({
          pts: tri(2 + Math.random() * 3),
          x,
          y,
          vx: Math.cos(a) * v,
          vy: Math.sin(a) * v - 140,
          rot: a,
          spin: (Math.random() * 2 - 1) * 14,
          shade: 0.6,
          body: c,
          lit: '#ffffff',
          life,
          max: life,
        });
      }
    },
    flash(points, lifeS) {
      if (flashes.length < 8) flashes.push({ pts: points, life: lifeS, max: lifeS });
    },
    ring(radius, color, lifeS, width) {
      rings.push({ r: radius, color, life: lifeS, max: lifeS, width });
    },
    alive: () => pieces.length + rings.length,
    clear() {
      pieces = [];
      rings = [];
      flashes = [];
    },
  };
}
