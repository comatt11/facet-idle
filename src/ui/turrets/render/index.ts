/**
 * Canvas renderer for the turret battery. Two canvases over the gem:
 * - base: every turret's sprite (render/base-layer.ts), redrawn only when the
 *   layout or the look's base fields change;
 * - fx: bolts and muzzle flashes (render/bolts.ts), impact flashes and chips
 *   (render/impacts.ts), Volley effects (render/volley-fx.ts), then the shared
 *   stage overlay layers. Redrawn each frame in a few batched paths.
 * Every layer draws from one BatteryLook (../look.ts).
 */
import { stageOverlay } from '../../mine/shatter';
import { STAGE, type TurretLayout, type TurretPlace } from '../layout';
import { baseLayerKey, DEFAULT_LOOK, type BatteryLook } from '../look';
import { barrelsMove, createBaseFx, drawBaseLayer, muzzleAgeFromCycle } from './base-layer';
import { heatStep } from '../ranks';
import { addBolt, FIRE_AT, strokeBolts, turretCycle, type Flash } from './bolts';
import { addImpactFlash, createChips, fillFlashes } from './impacts';
import { drawVolleyFx } from './volley-fx';

export { FIRE_AT, turretCycle, turretPhase } from './bolts';

const DPR_CAP = 2;

export interface TurretRenderer {
  /** New layout, shot period or still flag: redraws the base and restarts the frame loop. */
  update(layout: TurretLayout, periodS: number, still: boolean): void;
  /** New look: the fx layers read it next frame; the base redraws only when its fields change. */
  setLook(look: BatteryLook): void;
  destroy(): void;
}

export function createTurretRenderer(
  baseCanvas: HTMLCanvasElement,
  fxCanvas: HTMLCanvasElement,
  onHit: (p: TurretPlace, hitX: number, hitY: number) => void,
): TurretRenderer {
  const base = baseCanvas.getContext('2d');
  const fx = fxCanvas.getContext('2d');
  const dpr = Math.min(DPR_CAP, typeof devicePixelRatio === 'number' ? devicePixelRatio : 1);
  for (const c of [baseCanvas, fxCanvas]) {
    c.width = Math.round(STAGE.w * dpr);
    c.height = Math.round(STAGE.h * dpr);
  }
  const origin = (ctx: CanvasRenderingContext2D) =>
    ctx.setTransform(dpr, 0, 0, dpr, (STAGE.w / 2) * dpr, (STAGE.h / 2) * dpr);

  let layout: TurretLayout = { pixel: 2, rings: 0, places: [] };
  let look: BatteryLook = DEFAULT_LOOK;
  let period = 1.4;
  let raf = 0;
  let last = 0;
  let lastCycle: number[] = [];
  let animating = false;
  const chips = createChips();
  const baseFx = createBaseFx();
  const clock = () => (typeof performance !== 'undefined' ? performance.now() / 1000 : 0);

  const drawBase = () => {
    if (!base) return;
    base.setTransform(1, 0, 0, 1, 0, 0);
    base.clearRect(0, 0, baseCanvas.width, baseCanvas.height);
    origin(base);
    // Animated: barrels recoil on the fx canvas each frame; still: they rest here.
    drawBaseLayer(base, layout, look, {
      barrels: !animating || !barrelsMove(layout),
      skip: baseFx.skip(),
      rank: baseFx.staticRank(look),
    });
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
    const muzzleAgeS = (i: number) => {
      const c = turretCycle(i, tS, period);
      return muzzleAgeFromCycle(c - Math.floor(c), period, FIRE_AT);
    };
    if (baseFx.frame(fx, layout, look, tS, muzzleAgeS, dpr)) drawBase();
    const bolts = new Path2D();
    const flashes: Flash[] = [];
    const places = layout.places;
    for (let i = 0; i < places.length; i++) {
      const t = places[i]!;
      const c = turretCycle(i, tS, period);
      const cyc = Math.floor(c);
      const u = c - cyc;
      const prev = lastCycle[i];
      const hx = t.px + t.dx * t.hit;
      const hy = t.py + t.dy * t.hit;
      if (prev !== undefined && cyc > prev) {
        onHit(t, hx, hy);
        chips.spawn(t, hx, hy);
      }
      lastCycle[i] = cyc;
      if (u >= FIRE_AT) addBolt(t, u, p, bolts, flashes);
      else addImpactFlash(u, hx, hy, p, flashes);
    }
    strokeBolts(fx, bolts, look, p);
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
    update(next, periodS, still) {
      const resized = next.places.length !== layout.places.length;
      const wasEmpty = layout.places.length === 0 && !animating;
      animating = !still && typeof requestAnimationFrame === 'function';
      baseFx.setLayout(wasEmpty ? { ...next, places: [] } : layout, next, clock(), animating);
      layout = next;
      if (periodS !== period || resized) lastCycle = [];
      period = periodS;
      drawBase();
      stop();
      clearFx();
      chips.clear();
      if (!still && typeof requestAnimationFrame === 'function') raf = requestAnimationFrame(frame);
    },
    setLook(next) {
      const redraw =
        baseLayerKey(next) !== baseLayerKey(look) || heatStep(next.heat) !== heatStep(look.heat);
      baseFx.setLook(look, next, clock(), animating && layout.places.length > 0);
      look = next;
      if (redraw) drawBase();
    },
    destroy() {
      stop();
      baseFx.clear();
    },
  };
}
