/**
 * Base layer (T4 owns): every turret's sprite, base then aimed barrel, drawn
 * once per layout or BatteryLook base change onto the base canvas. Seam rank
 * plating, the twin-barrel sprite, heat and recoil land here.
 */
import { BARREL_PIVOT } from '../sprites';
import { BARREL_SIZE, BASE_SIZE, type TurretLayout } from '../layout';
import type { BatteryLook } from '../look';

export interface BaseSprites {
  base: CanvasImageSource;
  barrel: CanvasImageSource;
}

export function drawBaseLayer(
  ctx: CanvasRenderingContext2D,
  layout: TurretLayout,
  _look: BatteryLook,
  sprites: BaseSprites,
): void {
  ctx.imageSmoothingEnabled = false;
  const p = layout.pixel;
  const bw = BASE_SIZE.w * p;
  const bh = BASE_SIZE.h * p;
  // Lower turrets overlap the ones behind them.
  const order = layout.places.slice().sort((a, b) => a.y - b.y);
  for (const t of order) {
    ctx.drawImage(sprites.base, t.x - bw / 2, t.y - bh / 2, bw, bh);
  }
  for (const t of order) {
    ctx.save();
    ctx.translate(t.px, t.py);
    ctx.rotate(t.aim);
    ctx.drawImage(
      sprites.barrel,
      -(BARREL_PIVOT.x + 0.5) * p,
      -(BARREL_PIVOT.y + 0.5) * p,
      BARREL_SIZE.w * p,
      BARREL_SIZE.h * p,
    );
    ctx.restore();
  }
}
