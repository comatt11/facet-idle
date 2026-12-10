/**
 * Canvas renderer for the turret battery. Two canvases over the gem:
 * - base: every turret's sprite (render/base-layer.ts), redrawn only when the
 *   layout or the look's base fields change;
 * - fx: bolts at the engine's true fire rate (render/bolts.ts: bursts, then
 *   thicker bolts; crit and socket colours), element impacts, crit stars and
 *   chips (render/impacts.ts), Volley effects (render/volley-fx.ts), then the shared
 *   stage overlay layers. Redrawn each frame in a few batched paths.
 * Every layer draws from one BatteryLook (../look.ts).
 */
import { stageOverlay } from '../../mine/shatter';
import { BARREL, BASE, spriteCanvas } from '../sprites';
import { STAGE, type TurretLayout, type TurretPlace } from '../layout';
import { baseLayerKey, DEFAULT_LOOK, type BatteryLook } from '../look';
import { drawBaseLayer } from './base-layer';
import {
  addBolt,
  flight,
  isCrit,
  newBoltBatch,
  shotHash,
  shotPlan,
  strokeBolts,
  turretCycle,
  type Flash,
  type ShotPlan,
} from './bolts';
import {
  addImpact,
  createChips,
  drawImpacts,
  fillFlashes,
  IMPACT_S,
  newImpactBatch,
  type ImpactKind,
} from './impacts';
import { drawVolleyFx } from './volley-fx';

export {
  BURST_MAX,
  FIRE_AT,
  muzzleAgeS,
  shotPlan,
  turretCycle,
  turretPhase,
  VISIBLE_MIN_PERIOD_S,
  type ShotPlan,
} from './bolts';

/** A bolt landed: turret, hit point (stage-centre coords), and whether it was a crit. */
export type BoltHit = (p: TurretPlace, hitX: number, hitY: number, crit: boolean) => void;

const DPR_CAP = 2;

export interface TurretRenderer {
  /** New layout, engine shots/s per turret or still flag: redraws the base and restarts the frame loop. */
  update(layout: TurretLayout, shotsPerS: number, still: boolean): void;
  /** New look: the fx layers read it next frame; the base redraws only when its fields change. */
  setLook(look: BatteryLook): void;
  destroy(): void;
}

export function createTurretRenderer(
  baseCanvas: HTMLCanvasElement,
  fxCanvas: HTMLCanvasElement,
  onHit: BoltHit,
): TurretRenderer {
  const base = baseCanvas.getContext('2d');
  const fx = fxCanvas.getContext('2d');
  const baseSprite = spriteCanvas(BASE);
  const barrelSprite = spriteCanvas(BARREL);
  const dpr = Math.min(DPR_CAP, typeof devicePixelRatio === 'number' ? devicePixelRatio : 1);
  for (const c of [baseCanvas, fxCanvas]) {
    c.width = Math.round(STAGE.w * dpr);
    c.height = Math.round(STAGE.h * dpr);
  }
  const origin = (ctx: CanvasRenderingContext2D) =>
    ctx.setTransform(dpr, 0, 0, dpr, (STAGE.w / 2) * dpr, (STAGE.h / 2) * dpr);

  let layout: TurretLayout = { pixel: 2, rings: 0, places: [] };
  let look: BatteryLook = DEFAULT_LOOK;
  let plan: ShotPlan = shotPlan(1 / 1.4);
  let period = plan.periodS;
  let raf = 0;
  let last = 0;
  let lastCycle: number[] = [];
  const chips = createChips();

  const drawBase = () => {
    if (!base || !baseSprite || !barrelSprite) return;
    base.setTransform(1, 0, 0, 1, 0, 0);
    base.clearRect(0, 0, baseCanvas.width, baseCanvas.height);
    origin(base);
    drawBaseLayer(base, layout, look, { base: baseSprite, barrel: barrelSprite });
  };

  const clearFx = () => {
    if (!fx) return;
    fx.setTransform(1, 0, 0, 1, 0, 0);
    fx.clearRect(0, 0, fxCanvas.width, fxCanvas.height);
  };

  const frame = (now: number) => {
    raf = requestAnimationFrame(frame);
    if (!fx) return;
    const dt = last ? Math.min(0.05, (now - last) / 1000) : 0;
    last = now;
    const tS = now / 1000;
    const p = layout.pixel;

    clearFx();
    origin(fx);
    const colors = look.boltColors;
    const nColors = colors.length;
    const elements = look.boltElements ?? [];
    const critChance = look.critChance;
    const twin = look.barrel === 'twin';
    const bolts = newBoltBatch(nColors);
    const impacts = newImpactBatch();
    const flashes: Flash[] = [];
    const places = layout.places;
    const { burst, gapU } = plan;
    const impactU = IMPACT_S / period;
    for (let i = 0; i < places.length; i++) {
      const t = places[i]!;
      const c = turretCycle(i, tS, period);
      const prev = lastCycle[i];
      const hx = t.px + t.dx * t.hit;
      const hy = t.py + t.dy * t.hit;
      const slot = nColors ? i % nColors : 0;
      const kind: ImpactKind = (nColors && elements[slot]) || 'plain';
      for (let j = 0; j < burst; j++) {
        // Bolt j of the burst lands j * gapU before the cycle boundary.
        const x = c + j * gapU;
        const n = Math.floor(x);
        const u = x - n;
        if (prev !== undefined && n > Math.floor(prev + j * gapU)) {
          onHit(t, hx, hy, isCrit(i, n, j, critChance));
          chips.spawn(t, hx, hy);
        }
        const k = flight(u);
        if (k >= 0) {
          bolts.count++;
          addBolt(
            t,
            k,
            p,
            twin,
            isCrit(i, n + 1, j, critChance) ? bolts.crit : bolts.byColor[slot]!,
          );
        } else if (u < impactU) {
          addImpact(
            impacts,
            kind,
            isCrit(i, n, j, critChance),
            hx,
            hy,
            t,
            u / impactU,
            shotHash(i, n, j),
            p,
          );
        }
      }
      lastCycle[i] = c;
    }
    drawImpacts(fx, impacts, look, p);
    strokeBolts(fx, bolts, look, p, plan.thick);
    fillFlashes(fx, flashes, look);
    chips.draw(fx, dt, p);
    drawVolleyFx(fx, layout, look, tS, dt);
    // Lode shatter pieces (src/ui/mine/shatter.ts) share this canvas.
    stageOverlay.draw?.(fx, dt);
    for (const layer of stageOverlay.layers) layer(fx, dt);
  };

  const stop = () => {
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
    last = 0;
  };

  return {
    update(next, shotsPerS, still) {
      const resized = next.places.length !== layout.places.length;
      layout = next;
      const nextPlan = shotPlan(shotsPerS);
      if (nextPlan.periodS !== period || nextPlan.burst !== plan.burst || resized) lastCycle = [];
      plan = nextPlan;
      period = plan.periodS;
      drawBase();
      stop();
      clearFx();
      chips.clear();
      if (!still && typeof requestAnimationFrame === 'function') raf = requestAnimationFrame(frame);
    },
    setLook(next) {
      const redraw = baseLayerKey(next) !== baseLayerKey(look);
      look = next;
      if (redraw) drawBase();
    },
    destroy: stop,
  };
}
