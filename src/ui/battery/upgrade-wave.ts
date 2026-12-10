/**
 * Turret purchases made off the Mine (Upgrades > Turrets) wait here; the Mine
 * plays one upgrade wave for them when the player returns (BatteryEntry), so
 * the battery visibly takes the upgrade. The wave draws on the turret fx canvas
 * through stageOverlay.layers (a canvas of its own per frame costs frames).
 */
import { signal } from '@preact/signals';
import { stageOverlay } from '../mine/shatter';
import { layoutTurrets } from '../turrets';

export interface PendingWave {
  /** Node id -> levels bought since the last wave. */
  bought: Record<string, number>;
}

export const pendingWave = signal<PendingWave | null>(null);

/** Upgrades > Turrets calls this on each purchase. */
export function noteTurretUpgrade(nodeId: string): void {
  const prev = pendingWave.peek()?.bought ?? {};
  pendingWave.value = { bought: { ...prev, [nodeId]: (prev[nodeId] ?? 0) + 1 } };
}

/** The Mine takes the pending purchases (and clears them). */
export function takeWave(): PendingWave | null {
  const w = pendingWave.peek();
  pendingWave.value = null;
  return w;
}

export const WAVE_MS = 1100;
const WAVE_COLOR = '#c79bff';
const WAVE_HOT = '#fff4c2';

/**
 * Pure wave shape: at progress u (0..1) the front sits at `front` stage px from
 * the gem centre; a turret at distance d glows by how close the front is.
 */
export function waveFront(u: number): number {
  const e = 1 - (1 - Math.min(1, Math.max(0, u))) ** 2;
  return 40 + e * 200;
}

export const turretGlow = (front: number, d: number): number =>
  Math.max(0, 1 - Math.abs(front - d) / 28);

/**
 * Starts one wave over `count` turrets on the Mine stage. Returns a stop
 * function. Nothing is drawn when the battery is still (reduced motion): the
 * Battery row still names what changed.
 */
export function startWave(count: number): () => void {
  const layout = layoutTurrets(count);
  const dists = layout.places.map((t) => Math.hypot(t.x, t.y * 1.14));
  const size = Math.max(8, 13 * layout.pixel);
  let t = 0;
  const layer = (ctx: CanvasRenderingContext2D, dtS: number) => {
    t += dtS * 1000;
    const u = t / WAVE_MS;
    if (u >= 1) {
      stageOverlay.layers.delete(layer);
      return;
    }
    const front = waveFront(u);
    const fade = 1 - u;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    // The front: one ellipse sweeping out from the gem past the outer ring.
    ctx.strokeStyle = WAVE_COLOR;
    ctx.globalAlpha = 0.55 * fade;
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.ellipse(0, 0, front, front / 1.14, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 0.9 * fade;
    ctx.lineWidth = 2;
    ctx.strokeStyle = WAVE_HOT;
    ctx.stroke();
    // Each turret lights as the front passes it.
    ctx.fillStyle = WAVE_HOT;
    for (let i = 0; i < layout.places.length; i++) {
      const g = turretGlow(front, dists[i]!);
      if (g <= 0) continue;
      const p = layout.places[i]!;
      ctx.globalAlpha = g * 0.7;
      ctx.fillRect(p.x - size / 2, p.y - size / 2, size, size);
    }
    ctx.restore();
  };
  stageOverlay.layers.add(layer);
  return () => stageOverlay.layers.delete(layer);
}
