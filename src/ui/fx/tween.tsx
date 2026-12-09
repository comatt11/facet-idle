/**
 * Count-up numbers. The displayed value eases toward the real one on
 * requestAnimationFrame (only while moving), and big jumps pop the element.
 * Small continuous gains (idle Dust per tick) glide without popping.
 */
import { formatNumber } from '@facet/engine';
import { useEffect, useRef } from 'preact/hooks';
import { fxReducedMotion, pop } from './layer';
import { pending } from './pending';

export interface TweenNumberProps {
  value: number;
  /** Format for display. Default formatNumber. */
  format?: (n: number) => string;
  /** Pop when a single change is at least this fraction of the old value (default 5%). */
  popRatio?: number;
  /** Tween length for a jump, ms. */
  ms?: number;
  class?: string;
  /** data-fx-target name: collect flights land here; pending amounts for it are held back. */
  target?: string;
  'data-testid'?: string;
}

export function TweenNumber({
  value,
  format = formatNumber,
  popRatio = 0.05,
  ms = 450,
  class: cls,
  target,
  'data-testid': testId,
}: TweenNumberProps) {
  // Amounts still flying toward this counter are not shown yet.
  if (target) value = Math.max(0, value - (pending.value[target] ?? 0));
  const ref = useRef<HTMLSpanElement>(null);
  const shown = useRef(value);
  const anim = useRef<{ from: number; to: number; start: number; raf: number } | null>(null);

  useEffect(() => {
    const el = ref.current;
    const from = shown.current;
    if (!el || from === value) return;
    const delta = value - from;
    const jump = Math.abs(delta) >= Math.max(1, Math.abs(from) * popRatio);
    // Write the text node in place so Preact keeps owning it.
    const write = (s: string) => {
      const n = el.firstChild;
      if (n && n.nodeType === 3) (n as Text).data = s;
      else el.textContent = s;
    };
    // Small steady gains (idle income ticks) just update: no per-frame text churn.
    if (!jump || fxReducedMotion() || typeof requestAnimationFrame !== 'function') {
      if (anim.current) {
        // A jump is still counting: retarget it instead of snapping.
        anim.current.to = value;
        return;
      }
      shown.current = value;
      write(format(value));
      return;
    }
    if (delta > 0) pop(el, Math.min(1.6, 0.6 + Math.log10(1 + delta / Math.max(1, from))));
    if (anim.current) cancelAnimationFrame(anim.current.raf);
    const a = { from, to: value, start: performance.now(), raf: 0 };
    anim.current = a;
    const dur = ms;
    const tick = (t: number) => {
      const u = Math.max(0, Math.min(1, (t - a.start) / dur));
      const e = 1 - Math.pow(1 - u, 3);
      const v = a.from + (a.to - a.from) * e;
      shown.current = v;
      write(format(u >= 1 ? a.to : v));
      if (u < 1) a.raf = requestAnimationFrame(tick);
      else anim.current = null;
    };
    a.raf = requestAnimationFrame(tick);
  }, [value]);

  useEffect(() => () => anim.current && cancelAnimationFrame(anim.current.raf), []);

  return (
    <span ref={ref} class={cls} data-testid={testId} data-fx-target={target}>
      {format(shown.current)}
    </span>
  );
}
