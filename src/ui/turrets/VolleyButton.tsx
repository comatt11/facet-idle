/**
 * Volley button (T3 owns). Mount slot on the Mine, after the tap target: the
 * 56 px button sits in the lower right of the stage (portal into `stage`, as
 * Emplacements does), with a radial fill and two pips for banked charges, and
 * the Glint Frenzy timer beside it. Reads Derived.battery.volley; fires with
 * store.actions.fireVolley(). Renders nothing until T3 lands.
 */
import type { RefObject } from 'preact';

export interface VolleyButtonProps {
  /** The Mine stage (gem centre = its centre). */
  stage: RefObject<HTMLElement | null>;
}

export function VolleyButton(_props: VolleyButtonProps) {
  return null;
}
