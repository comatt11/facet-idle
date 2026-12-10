/**
 * Touch gestures on the pack and summary (design doc, "Touch and portrait"):
 * tap, press-and-hold (500 ms), swipe up (60 px, mostly vertical). Pointer
 * events only; the context menu and text selection are suppressed for holds.
 */
export interface GestureHandlers {
  /** Gets the pointerup event, so a caller can see what was tapped. */
  onTap?: (e: Event) => void;
  onHold?: () => void;
  onSwipeUp?: () => void;
}

export interface GestureOptions {
  holdMs?: number;
  swipePx?: number;
  /** Movement past this cancels a tap/hold. */
  slopPx?: number;
  setTimeout?: (fn: () => void, ms: number) => unknown;
  clearTimeout?: (id: unknown) => void;
}

export const HOLD_MS = 500;
export const SWIPE_PX = 60;
const SLOP_PX = 12;

interface PointerLike {
  clientX: number;
  clientY: number;
  pointerId?: number;
  isPrimary?: boolean;
  preventDefault(): void;
}

export function attachGestures(
  el: HTMLElement,
  handlers: GestureHandlers,
  opts: GestureOptions = {},
): () => void {
  const holdMs = opts.holdMs ?? HOLD_MS;
  const swipePx = opts.swipePx ?? SWIPE_PX;
  const slop = opts.slopPx ?? SLOP_PX;
  const st = opts.setTimeout ?? ((fn: () => void, ms: number): unknown => setTimeout(fn, ms));
  const ct =
    opts.clearTimeout ?? ((id: unknown) => clearTimeout(id as ReturnType<typeof setTimeout>));

  let active = false;
  let startX = 0;
  let startY = 0;
  let holdTimer: unknown = null;
  let consumed = false;

  const clearHold = () => {
    if (holdTimer !== null) ct(holdTimer);
    holdTimer = null;
  };
  const end = () => {
    active = false;
    clearHold();
    el.removeAttribute('data-pressed');
  };

  const down = (e: Event) => {
    const p = e as unknown as PointerLike;
    if (p.isPrimary === false) return;
    active = true;
    consumed = false;
    startX = p.clientX;
    startY = p.clientY;
    el.setAttribute('data-pressed', '');
    if (p.pointerId !== undefined && 'setPointerCapture' in el) {
      try {
        el.setPointerCapture(p.pointerId);
      } catch {
        /* jsdom and some browsers throw for synthetic pointers */
      }
    }
    if (handlers.onHold) {
      holdTimer = st(() => {
        holdTimer = null;
        if (!active || consumed) return;
        consumed = true;
        handlers.onHold?.();
        end();
      }, holdMs);
    }
  };
  const move = (e: Event) => {
    if (!active || consumed) return;
    const p = e as unknown as PointerLike;
    const dx = p.clientX - startX;
    const dy = p.clientY - startY;
    if (Math.abs(dx) > slop || Math.abs(dy) > slop) clearHold();
    if (handlers.onSwipeUp && -dy >= swipePx && Math.abs(dx) < Math.abs(dy)) {
      consumed = true;
      handlers.onSwipeUp();
      end();
    }
  };
  const up = (e: Event) => {
    if (!active) return;
    const p = e as unknown as PointerLike;
    const dx = p.clientX - startX;
    const dy = p.clientY - startY;
    const moved = Math.abs(dx) > slop || Math.abs(dy) > slop;
    const wasConsumed = consumed;
    end();
    if (!wasConsumed && !moved) handlers.onTap?.(e);
  };
  const cancel = () => end();
  const ctxMenu = (e: Event) => e.preventDefault();

  el.addEventListener('pointerdown', down);
  el.addEventListener('pointermove', move);
  el.addEventListener('pointerup', up);
  el.addEventListener('pointercancel', cancel);
  el.addEventListener('contextmenu', ctxMenu);
  return () => {
    end();
    el.removeEventListener('pointerdown', down);
    el.removeEventListener('pointermove', move);
    el.removeEventListener('pointerup', up);
    el.removeEventListener('pointercancel', cancel);
    el.removeEventListener('contextmenu', ctxMenu);
  };
}
