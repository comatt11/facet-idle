/**
 * The basic turret battery on the Mine (moved from src/ui/screens/ by T0).
 * File owners for the turret expansion: sprites.ts, ranks.ts and
 * render/base-layer.ts (T4); render/bolts.ts, render/impacts.ts and the pops in
 * Turrets.tsx (T5); VolleyButton.tsx and render/volley-fx.ts (T3).
 */
export { BASE_SHOT_S, MIN_SHOT_S, shotPeriodS, Turrets } from './Turrets';
export { DEFAULT_LOOK, lookFromBattery } from './look';
export type { BatteryLook, VolleyPhase } from './look';
export { STAGE, layoutTurrets } from './layout';
export { labVolleyView, VolleyButton, volleyStatus } from './VolleyButton';
export { labLook, turretLabParams, useTurretLab } from './TurretLab';
export type { TurretLab, TurretLabParams } from './TurretLab';
