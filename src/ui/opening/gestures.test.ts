import { describe, expect, it, vi } from 'vitest';
import { attachGestures } from './gestures';

const ptr = (type: string, x: number, y: number) => {
  const e = new Event(type, { bubbles: true, cancelable: true }) as Event & Record<string, unknown>;
  Object.assign(e, { clientX: x, clientY: y, pointerId: 1, isPrimary: true });
  return e;
};

function setup() {
  const el = document.createElement('div');
  const h = { onTap: vi.fn(), onHold: vi.fn(), onSwipeUp: vi.fn() };
  let pending: (() => void) | null = null;
  const off = attachGestures(el, h, {
    setTimeout: (fn) => {
      pending = fn;
      return 1;
    },
    clearTimeout: () => (pending = null),
  });
  return { el, h, fire: () => pending?.(), off };
}

describe('gestures', () => {
  it('tap', () => {
    const { el, h } = setup();
    el.dispatchEvent(ptr('pointerdown', 100, 100));
    el.dispatchEvent(ptr('pointerup', 102, 101));
    expect(h.onTap).toHaveBeenCalledOnce();
    expect(h.onHold).not.toHaveBeenCalled();
  });
  it('hold fires once and suppresses the tap', () => {
    const { el, h, fire } = setup();
    el.dispatchEvent(ptr('pointerdown', 100, 100));
    fire();
    el.dispatchEvent(ptr('pointerup', 100, 100));
    expect(h.onHold).toHaveBeenCalledOnce();
    expect(h.onTap).not.toHaveBeenCalled();
  });
  it('swipe up', () => {
    const { el, h, fire } = setup();
    el.dispatchEvent(ptr('pointerdown', 100, 300));
    el.dispatchEvent(ptr('pointermove', 104, 260));
    el.dispatchEvent(ptr('pointermove', 106, 220));
    fire();
    el.dispatchEvent(ptr('pointerup', 106, 220));
    expect(h.onSwipeUp).toHaveBeenCalledOnce();
    expect(h.onTap).not.toHaveBeenCalled();
    expect(h.onHold).not.toHaveBeenCalled();
  });
  it('sideways drag is neither tap nor swipe', () => {
    const { el, h } = setup();
    el.dispatchEvent(ptr('pointerdown', 100, 300));
    el.dispatchEvent(ptr('pointermove', 200, 280));
    el.dispatchEvent(ptr('pointerup', 200, 280));
    expect(h.onTap).not.toHaveBeenCalled();
    expect(h.onSwipeUp).not.toHaveBeenCalled();
  });
  it('suppresses the long-press context menu and detaches cleanly', () => {
    const { el, h, off } = setup();
    const e = new Event('contextmenu', { cancelable: true });
    el.dispatchEvent(e);
    expect(e.defaultPrevented).toBe(true);
    off();
    el.dispatchEvent(ptr('pointerdown', 1, 1));
    el.dispatchEvent(ptr('pointerup', 1, 1));
    expect(h.onTap).not.toHaveBeenCalled();
  });
});
