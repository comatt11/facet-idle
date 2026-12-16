/**
 * Live battery preview (T8): three turrets firing at a small gem at the run's
 * current stats, at the top of Upgrades > Turrets. Every Turrets-tree node
 * changes it at once: fire rate (true rate; bursts above the visible cap),
 * Twin Barrels (two parallel bolts), crits (gold, then hotter with Hot Bolts),
 * Extra Turret (the count), Steady Hands (tap burst on the gem) and Overcharge
 * (a demo burst, then the meter). A purchase also fires a salvo (the buy burst).
 *
 * One small canvas, drawn each frame while visible; nothing when reduced motion
 * is on beyond one still frame. Values shown come from Derived.turretFire.
 */
import { signal, useComputed } from '@preact/signals';
import type { UpgradeNodeDef } from '@facet/content';
import { computeMods, formatNumber } from '@facet/engine';
import { useEffect, useRef } from 'preact/hooks';
import { Gem } from '../art';
import { fx, pop } from '../fx';
import { useReducedMotion } from '../opening/motion';
import { useStore } from '../store-context';
import {
  BARREL,
  BARREL_PIVOT,
  BASE,
  BASE_PIVOT,
  spriteCanvas,
  spriteSize,
} from '../turrets/sprites';
import { formatPct, formatRate } from './node-values';
import './battery.css';

/** A purchase on the Turrets tab: the preview fires a salvo and pops the changed stat. */
export interface PreviewKick {
  n: number;
  kind: UpgradeNodeDef['effect']['kind'] | null;
}
export const previewKick = signal<PreviewKick>({ n: 0, kind: null });

export function kickPreview(kind: PreviewKick['kind']): void {
  previewKick.value = { n: previewKick.peek().n + 1, kind };
}

/** Visible shots per second per turret; above it each shot becomes a burst. */
export const VISIBLE_CAP = 6;
const MAX_BURST = 4;
const H = 96;
const PX = 2;
const GEM = 52;
const SALVO_S = 0.28;
const DEMO_VOLLEY_S = 1.6;
const TAP_S = 0.9;
const CRIT_COLORS = ['#ffc83d', '#ff8a3d', '#ffffff'] as const;
const BOLT = '#c79bff';
const BOLT_HOT = '#f3e9ff';
const MINE_COLORS: readonly [string, string] = ['#9b6bff', '#e6dbff'];

/** Visible shots/s and bolts per visible shot for a true rate. */
export function visibleFire(rate: number): { shotsPerS: number; burst: number; thick: number } {
  if (!(rate > VISIBLE_CAP)) return { shotsPerS: Math.max(0, rate), burst: 1, thick: 1 };
  const k = rate / VISIBLE_CAP;
  return {
    shotsPerS: VISIBLE_CAP,
    burst: Math.min(MAX_BURST, Math.ceil(k)),
    thick: k > MAX_BURST ? Math.min(3, 1 + Math.log2(k / MAX_BURST)) : 1,
  };
}

/** Deterministic crit pick per turret and shot. */
const crit = (i: number, shot: number, chance: number): boolean => {
  if (chance <= 0) return false;
  let h = (i * 374761393 + shot * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296 < chance;
};

interface Stats {
  rate: number;
  bolts: number;
  critChance: number;
  critTier: number;
  overcharged: boolean;
  mult: number;
}

const BASE_SIZE = spriteSize(BASE);
const BARREL_SIZE = spriteSize(BARREL);

export function BatteryPreview() {
  const store = useStore();
  const s = store.state.value;
  const fire = store.derived.turretFire.value;
  const battery = store.derived.battery.value;
  const still = useReducedMotion(s.settings.reducedMotion);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const gemRef = useRef<HTMLSpanElement>(null);
  const statsRef = useRef<Stats>(null as unknown as Stats);
  const fx_ = useRef({ salvoAt: -1, demoUntil: -1, tapAt: -1, turretAt: -1 });

  const shown = fire.shotsPerS * (fire.overcharged ? fire.overchargeMult : 1);
  const turrets = battery.turrets;
  // Steady Hands: seconds of income per tap (not in Derived; from the run's mods).
  // Long Charge (Volley seconds) and Calibration (turret output) come from the mods too.
  const { tapSeconds, volleyS, output } = useComputed(() => {
    const st = store.state.value;
    const m = computeMods(st, store.content);
    let out = 1;
    for (const u of store.content.upgrades)
      if (u.effect.kind === 'turretOutput')
        out *= (1 + u.effect.perLevel) ** (st.run.upgrades[u.id] ?? 0);
    return {
      tapSeconds: Math.max(m.tapSeconds, m.minTapSeconds),
      volleyS: m.volley?.durationS ?? 0,
      output: out,
    };
  }).value;
  statsRef.current = {
    rate: shown,
    bolts: fire.boltsPerShot,
    critChance: fire.critChance,
    critTier: battery.critTier,
    overcharged: fire.overcharged,
    mult: fire.overchargeMult,
  };

  // Purchase: salvo, the matching chip pops, demo effects for the burst nodes.
  const kick = previewKick.value;
  const lastKick = useRef(kick.n);
  useEffect(() => {
    if (kick.n === lastKick.current) return;
    lastKick.current = kick.n;
    const now = performance.now() / 1000;
    const f = fx_.current;
    f.salvoAt = now;
    if (kick.kind === 'richVeins') f.demoUntil = now + DEMO_VOLLEY_S;
    if (kick.kind === 'tapSeconds') f.tapAt = now;
    if (kick.kind === 'extraMine') f.turretAt = now;
    const chip = kick.kind ? rootRef.current?.querySelector(`[data-kind~="${kick.kind}"]`) : null;
    pop(chip, 1.6);
    pop(gemRef.current, 1.2);
    const g = gemRef.current?.getBoundingClientRect();
    if (g && !still)
      fx()?.burst({
        x: g.left + g.width / 2,
        y: g.top + g.height / 2,
        count: 18,
        colors: [BOLT, BOLT_HOT, '#ffc83d'],
        speed: 200,
        gravity: 200,
        lifeMs: 650,
        size: 3,
        shape: 'spark',
      });
  }, [kick.n]);

  useEffect(() => {
    const c = canvasRef.current;
    const ctx = c?.getContext('2d');
    if (!c || !ctx) return;
    const base = spriteCanvas(BASE);
    const barrel = spriteCanvas(BARREL);
    const dpr = Math.min(2, typeof devicePixelRatio === 'number' ? devicePixelRatio : 1);
    let w = 0;
    let raf = 0;
    const size = () => {
      w = c.clientWidth || 340;
      c.width = Math.round(w * dpr);
      c.height = Math.round(H * dpr);
    };
    size();

    const draw = (tS: number) => {
      const st = statsRef.current;
      const f = fx_.current;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, c.width, c.height);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.imageSmoothingEnabled = false;
      const gx = w - 14 - GEM / 2;
      const gy = H / 2;
      const demo = tS < f.demoUntil;
      const rate = st.rate * (demo && !st.overcharged ? st.mult : 1);
      const hot = st.overcharged || demo;
      const vis = visibleFire(rate);
      const twin = st.bolts >= 2;
      const ys = [H / 2 - 30, H / 2, H / 2 + 30];
      const xs = [22, 38, 22];
      for (let i = 0; i < 3; i++) {
        const bx = xs[i]!;
        const by = ys[i]!;
        const px = bx + (BASE_PIVOT.x + 0.5 - BASE_SIZE.w / 2) * PX;
        const py = by + (BASE_PIVOT.y + 0.5 - BASE_SIZE.h / 2) * PX;
        const dx = gx - 10 - px;
        const dy = gy - py;
        const dist = Math.hypot(dx, dy) || 1;
        const ux = dx / dist;
        const uy = dy / dist;
        const muzzle = (11 - BARREL_PIVOT.x) * PX;
        const len = dist - muzzle;
        if (base)
          ctx.drawImage(
            base,
            bx - (BASE_SIZE.w * PX) / 2,
            by - (BASE_SIZE.h * PX) / 2,
            BASE_SIZE.w * PX,
            BASE_SIZE.h * PX,
          );
        const barrels = twin ? [-2.5, 2.5] : [0];
        for (const off of barrels) {
          ctx.save();
          ctx.translate(px - uy * off, py + ux * off);
          ctx.rotate(Math.atan2(uy, ux));
          if (barrel)
            ctx.drawImage(
              barrel,
              -(BARREL_PIVOT.x + 0.5) * PX,
              -(BARREL_PIVOT.y + 0.5) * PX,
              BARREL_SIZE.w * PX,
              BARREL_SIZE.h * PX,
            );
          ctx.restore();
        }
        if (still) continue;
        // Bolts: one visible shot per period, a burst of trailing bolts above the cap.
        const period = vis.shotsPerS > 0 ? 1 / vis.shotsPerS : Infinity;
        const flight = Math.min(0.22, period * 0.8);
        const cyc = tS / period + i / 3;
        const shot = Math.floor(cyc);
        const age = (cyc - shot) * period;
        const shots: { q: number; shot: number }[] = [];
        for (let k = 0; k < vis.burst; k++) shots.push({ q: (age - k * 0.035) / flight, shot });
        const salvo = (tS - f.salvoAt) / SALVO_S;
        if (salvo >= 0 && salvo < 1.3) shots.push({ q: salvo - i * 0.1, shot: -1 - i });
        for (const b of shots) {
          if (b.q < 0) continue;
          const isCrit = b.shot >= 0 && crit(i, b.shot, st.critChance);
          if (b.q > 1) {
            // Impact flash on the gem face for a moment after landing.
            const a = 1 - (b.q - 1) * 4;
            if (a <= 0) continue;
            ctx.globalAlpha = a;
            ctx.fillStyle = isCrit ? CRIT_COLORS[Math.min(2, st.critTier)]! : BOLT_HOT;
            const r = (isCrit ? 7 : 4) + (b.shot < 0 ? 3 : 0);
            ctx.beginPath();
            ctx.arc(px + ux * (muzzle + len), py + uy * (muzzle + len), r, 0, Math.PI * 2);
            ctx.fill();
            ctx.globalAlpha = 1;
            continue;
          }
          const head = muzzle + len * b.q;
          const tail = Math.max(muzzle, head - 14);
          ctx.strokeStyle = isCrit
            ? CRIT_COLORS[Math.min(2, st.critTier)]!
            : hot || b.shot < 0
              ? BOLT_HOT
              : BOLT;
          ctx.lineWidth = (isCrit ? 3 : 2) * vis.thick;
          ctx.lineCap = 'round';
          ctx.beginPath();
          for (const off of barrels) {
            const ox = -uy * off;
            const oy = ux * off;
            ctx.moveTo(px + ox + ux * tail, py + oy + uy * tail);
            ctx.lineTo(px + ox + ux * head, py + oy + uy * head);
          }
          ctx.stroke();
        }
      }
      if (still) return;
      // Steady Hands: a tap ring on the gem.
      const tap = (tS - f.tapAt) / TAP_S;
      if (tap >= 0 && tap < 1) {
        ctx.strokeStyle = '#ffffff';
        ctx.globalAlpha = 1 - tap;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(gx, gy, 10 + tap * 34, 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
      // Overcharge glow behind the gem while it fires.
      if (hot) {
        ctx.globalAlpha = 0.25 + 0.15 * Math.sin(tS * 20);
        ctx.fillStyle = '#ffc83d';
        ctx.beginPath();
        ctx.arc(gx, gy, GEM * 0.62, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
      }
    };

    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      draw(now / 1000);
    };
    const ro =
      typeof ResizeObserver === 'function'
        ? new ResizeObserver(() => {
            size();
            if (still) draw(0);
          })
        : null;
    ro?.observe(c);
    if (still || typeof requestAnimationFrame !== 'function') draw(0);
    else raf = requestAnimationFrame(frame);
    return () => {
      if (raf) cancelAnimationFrame(raf);
      ro?.disconnect();
    };
  }, [still]);

  const critMult = fire.critMult;
  const vis = visibleFire(shown);
  return (
    <div
      ref={rootRef}
      class={`bpreview${fire.overcharged ? ' bpreview--hot' : ''}`}
      data-testid="battery-preview"
      data-rate={formatRate(shown)}
      data-bolts={fire.boltsPerShot}
      data-crit={fire.critChance}
      data-critmult={critMult}
      data-turrets={turrets}
      data-tap={tapSeconds}
      data-overcharge={battery.volley.owned ? fire.overchargeMult : 0}
      data-overcharge-s={volleyS}
      data-output={output}
      data-burst={vis.burst}
      data-kicks={kick.n}
    >
      <div class="bpreview__stage" aria-hidden="true">
        <canvas ref={canvasRef} class="bpreview__canvas" />
        <span class="bpreview__gem" ref={gemRef}>
          <Gem cut="trillion" colors={MINE_COLORS} rarity="epic" size={GEM} />
        </span>
        <span class="bpreview__count" data-kind="extraMine">
          x{formatNumber(turrets)}
        </span>
      </div>
      <ul class="bpreview__stats" aria-label="Turret stats">
        <li class="bpreview__stat" data-kind="fireRate fireRateMult" data-testid="bp-rate">
          <b>{formatRate(shown)}</b> shots/s
        </li>
        <li class="bpreview__stat" data-kind="multiShot" data-testid="bp-bolts">
          <b>{fire.boltsPerShot}</b> {fire.boltsPerShot === 1 ? 'bolt' : 'bolts'}/shot
        </li>
        <li class="bpreview__stat" data-kind="critChance critMult critCap" data-testid="bp-crit">
          <b>{formatPct(fire.critChance)}</b> crit x{formatNumber(critMult)}
        </li>
        <li class="bpreview__stat" data-kind="extraMine turretOutput" data-testid="bp-turrets">
          <b>{formatNumber(turrets)}</b> {turrets === 1 ? 'turret' : 'turrets'}
          {output > 1 && <> x{formatRate(output)}</>}
        </li>
        <li class="bpreview__stat" data-kind="tapSeconds" data-testid="bp-tap">
          Tap <b>{formatNumber(tapSeconds)} s</b>
        </li>
        <li
          class="bpreview__stat"
          data-kind="richVeins volleyDuration"
          data-testid="bp-overcharge"
          title={
            battery.volley.owned
              ? `Overcharge x${formatNumber(fire.overchargeMult)} for ${volleyS} s`
              : undefined
          }
        >
          {battery.volley.owned ? (
            <>
              Overcharge <b>x{formatNumber(fire.overchargeMult)}</b>
            </>
          ) : (
            'No Overcharge'
          )}
        </li>
      </ul>
    </div>
  );
}
