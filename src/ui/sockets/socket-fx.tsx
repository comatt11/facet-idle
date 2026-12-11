/**
 * Socket moments, all one-shot DOM animations (Web Animations API, compositor
 * only: transform and opacity), so nothing draws per frame on the Mine stage:
 *  - flyGem: the picked gem flies from its picker row into the socket.
 *  - recolourWave: two rings in the gem's colours sweep out over the battery.
 *  - flyPack: the first-socket Family pack arcs to the Packs tab.
 * Callers skip all three under reduced motion.
 */
import { render } from 'preact';
import type { Cut, ElementalFamily, PackTier, Rarity } from '@facet/content';
import { Gem } from '../art/Gem';
import { Pack } from '../art/Pack';
import { centerOf, fx, pop, popTarget, targetPoint } from '../fx';

export const FLY_MS = 520;
export const WAVE_MS = 760;
export const PACK_MS = 900;

const canAnimate = (el: Element): boolean => typeof el.animate === 'function';

/** A fixed, centred, untouchable host for one flying piece. */
function flyer(size: number): HTMLDivElement {
  const d = document.createElement('div');
  d.className = 'socket-flyer';
  d.style.width = `${size}px`;
  d.style.height = `${size}px`;
  d.style.marginLeft = `${-size / 2}px`;
  d.style.marginTop = `${-size / 2}px`;
  document.body.appendChild(d);
  return d;
}

function done(host: HTMLDivElement, a: Animation, then?: () => void): void {
  const end = () => {
    render(null, host);
    host.remove();
    then?.();
  };
  a.onfinish = end;
  a.oncancel = end;
}

export interface FlyGemOptions {
  from: DOMRect;
  to: Element;
  cut: Cut;
  colors: readonly [string, string];
  rarity: Rarity;
  /** Element layer of an elemental gem (E4). */
  element?: ElementalFamily | undefined;
  radiant: boolean;
  onLand?: () => void;
}

export function flyGem(o: FlyGemOptions): void {
  const size = 40;
  const host = flyer(size);
  render(
    <Gem
      cut={o.cut}
      colors={o.colors}
      rarity={o.rarity}
      element={o.element}
      radiant={o.radiant}
      size={size}
    />,
    host,
  );
  if (!canAnimate(host)) {
    host.remove();
    o.onLand?.();
    return;
  }
  const a = { x: o.from.left + o.from.width / 2, y: o.from.top + o.from.height / 2 };
  const b = centerOf(o.to);
  const mid = { x: (a.x + b.x) / 2, y: Math.min(a.y, b.y) - 80 };
  const anim = host.animate(
    [
      { transform: `translate(${a.x}px, ${a.y}px) scale(1) rotate(0deg)`, opacity: 1 },
      {
        transform: `translate(${mid.x}px, ${mid.y}px) scale(1.5) rotate(200deg)`,
        opacity: 1,
        offset: 0.55,
      },
      { transform: `translate(${b.x}px, ${b.y}px) scale(0.9) rotate(360deg)`, opacity: 1 },
    ],
    { duration: FLY_MS, easing: 'cubic-bezier(.45,0,.3,1)', fill: 'forwards' },
  );
  done(host, anim, () => {
    pop(o.to, 1.4);
    fx()?.burst({
      x: b.x,
      y: b.y,
      count: 14,
      colors: [o.colors[0], o.colors[1], '#ffffff'],
      speed: 160,
      gravity: 0,
      lifeMs: 420,
      size: 3,
      shape: 'star',
    });
    o.onLand?.();
  });
}

/** Rings in the gem's colours sweep out from the battery's centre. */
export function recolourWave(colors: readonly [string, string]): void {
  const stage = document.querySelector('.mine__stage');
  if (!stage) return;
  colors.forEach((c, i) => {
    const ring = document.createElement('span');
    ring.className = 'socket-wave';
    ring.style.setProperty('--wave', c);
    stage.appendChild(ring);
    if (!canAnimate(ring)) return ring.remove();
    const a = ring.animate(
      [
        { transform: 'translate(-50%, -50%) scale(0.15)', opacity: 0.95 },
        { transform: 'translate(-50%, -50%) scale(1)', opacity: 0.7, offset: 0.6 },
        { transform: 'translate(-50%, -50%) scale(1.35)', opacity: 0 },
      ],
      { duration: WAVE_MS, delay: i * 140, easing: 'ease-out', fill: 'backwards' },
    );
    a.onfinish = a.oncancel = () => ring.remove();
  });
}

/** One pack arcs from `from` to the Packs tab; the tab pops when it lands. */
export function flyPack(from: Element, tier: PackTier, delayMs = 0, onLand?: () => void): void {
  const to = targetPoint('packs');
  if (!to) return onLand?.();
  const host = flyer(44);
  render(<Pack tier={tier} width={30} />, host);
  if (!canAnimate(host)) {
    host.remove();
    return onLand?.();
  }
  const a = centerOf(from);
  const mid = { x: (a.x + to.x) / 2 + 40, y: Math.min(a.y, to.y) - 120 };
  const anim = host.animate(
    [
      { transform: `translate(${a.x}px, ${a.y}px) scale(0.3) rotate(-10deg)`, opacity: 0 },
      {
        transform: `translate(${a.x}px, ${a.y - 30}px) scale(1.3) rotate(0deg)`,
        opacity: 1,
        offset: 0.25,
      },
      {
        transform: `translate(${mid.x}px, ${mid.y}px) scale(1.1) rotate(12deg)`,
        opacity: 1,
        offset: 0.6,
      },
      { transform: `translate(${to.x}px, ${to.y}px) scale(0.5) rotate(20deg)`, opacity: 0.9 },
    ],
    { duration: PACK_MS, delay: delayMs, easing: 'ease-in-out', fill: 'both' },
  );
  done(host, anim, () => {
    popTarget('packs', 1.3);
    fx()?.burst({
      x: to.x,
      y: to.y,
      count: 10,
      colors: ['#ffd166', '#ffffff'],
      speed: 120,
      gravity: 0,
      lifeMs: 360,
      size: 3,
      shape: 'star',
    });
    onLand?.();
  });
}
