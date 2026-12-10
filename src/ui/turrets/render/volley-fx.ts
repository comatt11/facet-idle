/**
 * Volley effects (T3 owns): the core glow while the meter fills, the salvo
 * that sweeps from the inner ring outward, white-hot barrels during a Volley.
 * Draws on the fx canvas after bolts and impacts. Nothing yet: the battery
 * looks as it did before the turret expansion.
 */
import type { TurretLayout } from '../layout';
import type { BatteryLook } from '../look';

export function drawVolleyFx(
  _fx: CanvasRenderingContext2D,
  _layout: TurretLayout,
  _look: BatteryLook,
  _tS: number,
  _dt: number,
): void {}
