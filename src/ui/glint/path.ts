/**
 * Where the Glint is on screen. A meandering path that stays fully inside the
 * play column for its whole life, so it is catchable from spawn to expiry.
 * Pure: the layer samples it every frame.
 */
export interface GlintPath {
  /** Column bounds in viewport px. */
  left: number;
  width: number;
  /** Viewport height. */
  height: number;
  /** Phase offsets and vertical centre, 0..1, rolled per spawn. */
  phaseX: number;
  phaseY: number;
  centerY: number;
}

/** Hit area edge, px (>= 44 px touch target). */
export const GLINT_HIT = 72;
const PERIOD_X_S = 5.3;
const PERIOD_Y_S = 3.7;

export function makePath(
  viewport: { left: number; width: number; height: number },
  rand: () => number = Math.random,
): GlintPath {
  return {
    ...viewport,
    phaseX: rand(),
    phaseY: rand(),
    // Middle band: clear of the HUD/strip at the top and the tab bar at the bottom.
    centerY: 0.38 + rand() * 0.2,
  };
}

/** Centre of the Glint `t` seconds after it spawned. */
export function pointAt(p: GlintPath, t: number): { x: number; y: number } {
  const half = GLINT_HIT / 2;
  const ax = Math.max(0, p.width / 2 - half - 8);
  const ay = p.height * 0.16;
  const x = p.left + p.width / 2 + ax * Math.sin(2 * Math.PI * (t / PERIOD_X_S + p.phaseX));
  const y = p.height * p.centerY + ay * Math.sin(2 * Math.PI * (t / PERIOD_Y_S + p.phaseY));
  return { x, y };
}

/** Play column of the shell (max 480 px wide, centred). */
export function columnViewport(): { left: number; width: number; height: number } {
  const w = typeof window === 'undefined' ? 390 : window.innerWidth;
  const h = typeof window === 'undefined' ? 844 : window.innerHeight;
  const width = Math.min(480, w);
  return { left: (w - width) / 2, width, height: h };
}
