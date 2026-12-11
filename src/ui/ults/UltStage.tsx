/**
 * Ult screen moments (H3). One fixed, full-screen, click-through layer above
 * the app (under the shared particle canvas): CSS layers for tints, the gold
 * edge and flashes, a low-resolution pixel canvas for beams, tracers,
 * lightning and cracks, and a title callout. Moments play one at a time
 * (QUEUE_GAP_S apart) and launch from the firing slot's place on the ring.
 * Timed ults (Bullet Storm, Gold Rush, Storm Cage) keep a sustain running for
 * as long as Derived activeUlts lists them.
 *
 * Reduced motion: no canvas, no shake, no flash; tints and the callout stay.
 */
import type { RefObject } from 'preact';
import { createPortal } from 'preact/compat';
import { signal } from '@preact/signals';
import { useEffect, useRef, useState } from 'preact/hooks';
import type { Content, EmplacementTypeId } from '@facet/content';
import type { GameEvents } from '@facet/engine';
import { RING, slotPlaces } from '../emplacements/ring-layout';
import { stageOverlay } from '../mine/shatter';
import { STAGE } from '../turrets/layout';
import { centerOf, collectTo, fx, shake } from '../fx';
import {
  createMomentQueue,
  momentLength,
  PIERCE_MAX,
  PIERCE_STEP_S,
  ULT_HIT_S,
  ULT_LOOK,
} from './look';
import {
  drawBulletStorm,
  drawGoldRush,
  drawMoment,
  drawStormCage,
  UPX,
  type MomentDraw,
  type Scene,
} from './moments';
import { ultDef, type UltSource } from './source';

/** Set to the slot whose Overdrive just landed: the bar makes the other buttons jump. */
export const overdriveJump = signal<{ slot: number; at: number } | null>(null);

interface Fired {
  id: number;
  payload: GameEvents['ult.fire'];
  /** Hit effects already played. */
  hitDone: boolean;
  chainDone: number;
}

interface Callout {
  id: number;
  type: EmplacementTypeId;
  title: string;
  sub: string;
}

let firedId = 1;

/** Canvas redraw rates (Hz). */
const MOMENT_HZ = 30;

/** The callout's second line: what the fire did. */
export function calloutText(content: Content, p: GameEvents['ult.fire']): Callout {
  const def = ultDef(content, p.type);
  const e = def?.effect;
  let sub = '';
  switch (e?.kind) {
    case 'bulletStorm':
      sub = `x${e.damageMult} damage`;
      break;
    case 'piercer':
      sub = p.bossWon ? 'Boss down!' : p.lodes > 0 ? `${p.lodes} lodes pierced` : 'Boss pierced';
      break;
    case 'starfall':
      sub = p.bossWon ? 'Boss down!' : p.colossus > 0 ? 'Colossus hit' : `x${e.dropMult} drops`;
      break;
    case 'goldRush':
      sub = `x${e.rewardMult} Dust and Shards`;
      break;
    case 'overdrive':
      sub = `+${Math.round(e.fill * 100)}% to every other ult`;
      break;
    case 'stormCage':
      sub = `x${e.damageMult} damage, boss timer frozen`;
      break;
  }
  return { id: 0, type: p.type, title: def?.name ?? 'Ult', sub };
}

export interface UltStageProps {
  source: UltSource;
  content: Content;
  stage: RefObject<HTMLElement | null>;
  still: boolean;
}

export function UltStage({ source, content, stage, still }: UltStageProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const tintRef = useRef<HTMLDivElement>(null);
  const flashRef = useRef<HTMLDivElement>(null);
  const [callout, setCallout] = useState<(Callout & { x: number; y: number }) | null>(null);
  const [sustain, setSustain] = useState<EmplacementTypeId[]>([]);
  const [moment, setMoment] = useState<Fired | null>(null);
  const loop = useRef<{ kick: () => void } | null>(null);

  // Timed ults in force (Derived activeUlts).
  useEffect(() => {
    let prev = '';
    return source.active.subscribe((a) => {
      const types = a.filter((u) => u.leftS > 0).map((u) => u.type);
      const key = types.join(',');
      if (key === prev) return;
      prev = key;
      setSustain(types);
      loop.current?.kick();
    });
  }, [source]);

  useEffect(() => {
    const queue = createMomentQueue<Fired>();
    let raf = 0;
    let geo: { at: number; rect: DOMRect | null } = { at: -1, rect: null };
    let cur: Fired | null = null;
    let lastDraw = -Infinity;
    const sustainNow = () =>
      new Set(
        source.active
          .peek()
          .filter((u) => u.leftS > 0)
          .map((u) => u.type),
      );

    /** Stage rect, re-read after a scroll or resize (a read per frame would force layout). */
    const stageRect = (now: number): DOMRect | null => {
      if (geo.at < 0 || !geo.rect) {
        const el = stage.current;
        geo = { at: now, rect: el ? el.getBoundingClientRect() : null };
      }
      return geo.rect;
    };
    const stale = () => (geo = { at: -1, rect: null });
    addEventListener('scroll', stale, { capture: true, passive: true });
    addEventListener('resize', stale);

    const sceneAndFrom = (now: number, slot: number) => {
      const r = stageRect(now);
      const cx = r ? r.left + r.width / 2 : innerWidth / 2;
      const cy = r ? r.top + r.height / 2 : innerHeight * 0.4;
      const places = slotPlaces(Math.max(6, source.ringSize.peek()));
      const p = places[slot] ?? places[0]!;
      const sc: Scene = {
        w: Math.ceil(innerWidth / UPX),
        h: Math.ceil(innerHeight / UPX),
        c: { x: cx / UPX, y: cy / UPX },
        rx: RING.rx / UPX,
        ry: RING.ry / UPX,
      };
      return {
        scene: sc,
        from: { x: (cx + p.x) / UPX, y: (cy + p.y) / UPX },
        angle: Math.atan2(p.y / RING.ry, p.x / RING.rx),
        screen: { x: cx, y: cy },
        slotScreen: { x: cx + p.x, y: cy + p.y },
      };
    };

    /** One-shot hit effects: particles, shake, flash, the Overdrive jump. */
    const onHit = (f: Fired, now: number) => {
      const { screen, slotScreen } = sceneAndFrom(now, f.payload.slot);
      const look = ULT_LOOK[f.payload.type];
      const ps = still ? null : fx();
      const el = stage.current;
      if (
        !still &&
        flashRef.current &&
        f.payload.type !== 'smelter' &&
        f.payload.type !== 'beacon'
      ) {
        flashRef.current.style.background =
          f.payload.type === 'orbital' || f.payload.type === 'railgun' ? '#ffffff' : look.hot;
        flashRef.current.animate(
          [{ opacity: f.payload.type === 'orbital' ? 0.85 : 0.55 }, { opacity: 0 }],
          { duration: f.payload.type === 'orbital' ? 420 : 260, easing: 'ease-out' },
        );
      }
      switch (f.payload.type) {
        case 'gatling':
          if (!still) shake(el, 6, 260);
          ps?.burst({
            ...slotScreen,
            count: 24,
            colors: [look.color, look.hot, '#e2b14a'],
            speed: 260,
            gravity: 500,
            lifeMs: 700,
            size: 3,
            shape: 'shard',
          });
          break;
        case 'railgun':
          if (!still) shake(el, 10, 380);
          ps?.ring({ ...screen, radius: 220, color: look.color, lifeMs: 520, width: 6 });
          ps?.ring({ ...screen, radius: 120, color: '#ffffff', lifeMs: 360, width: 4 });
          break;
        case 'orbital':
          if (!still) shake(el, 14, 520);
          ps?.ring({ ...screen, radius: 260, color: look.color, lifeMs: 640, width: 8 });
          ps?.burst({
            ...screen,
            count: 60,
            colors: [look.color, look.hot, '#ff8a3d', '#ffffff'],
            speed: 520,
            gravity: 380,
            lifeMs: 1100,
            size: 5,
            shape: 'shard',
          });
          break;
        case 'smelter':
          if (!still) shake(el, 5, 220);
          ps?.burst({
            ...slotScreen,
            count: 40,
            colors: [look.color, look.hot, '#ffd75e'],
            speed: 360,
            gravity: 700,
            lifeMs: 1000,
            size: 4,
            shape: 'shard',
          });
          break;
        case 'beacon':
          ps?.ring({ ...screen, radius: 170, color: look.color, lifeMs: 700, width: 4 });
          ps?.burst({
            ...slotScreen,
            count: 20,
            colors: [look.color, look.hot],
            speed: 200,
            gravity: -60,
            lifeMs: 800,
            size: 3,
            shape: 'star',
          });
          overdriveJump.value = { slot: f.payload.slot, at: now };
          break;
        case 'tesla':
          if (!still) shake(el, 8, 300);
          ps?.burst({
            ...screen,
            count: 30,
            colors: [look.color, look.hot, '#ffffff'],
            speed: 320,
            gravity: 0,
            lifeMs: 600,
            size: 3,
            shape: 'star',
          });
          break;
      }
    };

    /** Piercer: one shatter burst per lode down the chain. */
    const onChain = (f: Fired, i: number, now: number) => {
      const ps = still ? null : fx();
      if (!ps) return;
      const { screen } = sceneAndFrom(now, f.payload.slot);
      ps.burst({
        x: screen.x,
        y: screen.y - i * 12,
        count: 12,
        colors: ['#ffffff', ULT_LOOK.railgun.color, '#b388ff'],
        speed: 300 + i * 20,
        gravity: 600,
        lifeMs: 700,
        size: 3,
        shape: 'shard',
      });
    };

    const frame = (nowMs: number) => {
      raf = 0;
      const now = nowMs / 1000;
      const playing = queue.at(now);
      if (playing?.item !== cur) {
        cur = playing?.item ?? null;
        setMoment(cur);
      }
      const canvas = canvasRef.current;
      // Pixel steps: the full-screen canvas redraws at 30 Hz, and only while a moment plays.
      const due = nowMs - lastDraw >= 1000 / MOMENT_HZ - 4;
      const g = !still && canvas && due && playing ? canvas.getContext('2d') : null;
      if (canvas && g) {
        lastDraw = nowMs;
        const w = Math.ceil(innerWidth / UPX);
        const h = Math.ceil(innerHeight / UPX);
        if (canvas.width !== w || canvas.height !== h) {
          canvas.width = w;
          canvas.height = h;
        }
        g.clearRect(0, 0, w, h);
      }
      if (playing) {
        const f = playing.item;
        const t = playing.t;
        const { scene, from, angle } = sceneAndFrom(nowMs, f.payload.slot);
        const hit = ULT_HIT_S[f.payload.type];
        if (!f.hitDone && t >= hit) {
          f.hitDone = true;
          onHit(f, nowMs);
        }
        if (f.payload.type === 'railgun') {
          const n = Math.min(PIERCE_MAX, Math.max(1, f.payload.lodes));
          while (f.chainDone < n && t >= hit + 0.1 + f.chainDone * PIERCE_STEP_S)
            onChain(f, f.chainDone++, nowMs);
        }
        // The dim (Piercer), the dark sky (Starfall), eased in and out.
        if (tintRef.current) {
          const ty = f.payload.type;
          const len = playing.length;
          const fade = Math.min(1, t / 0.25, (len - t) / 0.4);
          tintRef.current.style.opacity =
            ty === 'railgun' || ty === 'orbital' ? String(Math.max(0, fade)) : '0';
        }
        if (g) {
          const m: MomentDraw = {
            type: f.payload.type,
            from,
            angle,
            lodes: f.payload.lodes,
            seed: f.id,
          };
          drawMoment(g, scene, m, t);
        }
      } else if (tintRef.current) tintRef.current.style.opacity = '0';
      if (playing || queue.size > 0) raf = requestAnimationFrame(frame);
      else if (canvas) {
        lastDraw = -Infinity;
        canvas.getContext('2d')?.clearRect(0, 0, canvas.width, canvas.height);
      }
    };

    const kick = () => {
      if (!raf) raf = requestAnimationFrame(frame);
    };
    loop.current = { kick };

    const offFire = source.on('ult.fire', (payload) => {
      const f: Fired = { id: firedId++, payload, hitDone: false, chainDone: 0 };
      queue.push(f, momentLength(payload.type, payload.lodes));
      // The callout shows when the moment's hit lands; queued moments show theirs in turn.
      kick();
    });
    // Gold Rush: every lode broken while it runs bursts coins and flies gold to the Dust counter.
    const offBreak = source.on('lode.break', () => {
      if (!sustainNow().has('smelter')) return;
      const el = stage.current;
      if (!el) return;
      const at = centerOf(el);
      const ps = still ? null : fx();
      ps?.burst({
        ...at,
        count: 14,
        colors: [ULT_LOOK.smelter.color, ULT_LOOK.smelter.hot, '#ffd75e'],
        speed: 300,
        gravity: 800,
        lifeMs: 800,
        size: 3,
        shape: 'shard',
      });
      collectTo('dust', at, {
        count: 3,
        colors: [ULT_LOOK.smelter.color, ULT_LOOK.smelter.hot],
        size: 3,
        durationMs: 600,
      });
    });
    kick();
    return () => {
      offFire();
      offBreak();
      removeEventListener('scroll', stale, { capture: true });
      removeEventListener('resize', stale);
      if (raf) cancelAnimationFrame(raf);
      loop.current = null;
    };
  }, [source, stage, still]);

  // Timed ults draw on the turret battery's own per-frame stage canvas (stageOverlay): a
  // full-screen canvas updating over the battery capped the 300-turret Mine near 30 fps at 4x.
  const sustainKey = sustain.join(',');
  useEffect(() => {
    if (still || sustain.length === 0) return;
    const on = new Set(sustain);
    const t0 = performance.now();
    let lastStutter = 0;
    const scene: Scene = {
      w: STAGE.w / UPX,
      h: STAGE.h / UPX,
      c: { x: STAGE.w / UPX / 2, y: STAGE.h / UPX / 2 },
      rx: RING.rx / UPX,
      ry: RING.ry / UPX,
    };
    const paint = (g: CanvasRenderingContext2D) => {
      const now = performance.now();
      const time = (now - t0) / 1000;
      g.save();
      g.translate(-STAGE.w / 2, -STAGE.h / 2);
      g.scale(UPX, UPX);
      if (on.has('smelter')) drawGoldRush(g, scene, time);
      if (on.has('tesla')) drawStormCage(g, scene, time);
      if (on.has('gatling')) drawBulletStorm(g, scene, time, time < 1.8);
      g.restore();
      if (on.has('tesla') && now - lastStutter > 1100) {
        lastStutter = now;
        shake(stage.current, 3, 140);
      }
    };
    stageOverlay.layers.add(paint);
    return () => void stageOverlay.layers.delete(paint);
  }, [sustainKey, still, stage]);

  // The callout follows the moment that is playing: shown from its hit for 1.7 s.
  useEffect(() => {
    if (!moment) return;
    const p = moment.payload;
    const el = stage.current;
    const at = el ? centerOf(el) : { x: innerWidth / 2, y: innerHeight * 0.4 };
    const delay = ULT_HIT_S[p.type] * 1000;
    const show = setTimeout(
      () => setCallout({ ...calloutText(content, p), id: moment.id, x: at.x, y: at.y }),
      delay,
    );
    const hide = setTimeout(() => setCallout(null), delay + 1700);
    return () => {
      clearTimeout(show);
      clearTimeout(hide);
    };
  }, [moment, content, stage]);

  if (typeof document === 'undefined') return null;
  const classes = ['ult-stage'];
  if (still) classes.push('ult-stage--still');
  for (const t of sustain) classes.push(`ult-stage--on-${t}`);
  const mt = moment?.payload.type ?? null;
  if (mt) classes.push(`ult-stage--moment-${mt}`);
  return createPortal(
    <div
      class={classes.join(' ')}
      aria-hidden="true"
      data-testid="ult-stage"
      data-moment={mt ?? ''}
      data-sustain={sustain.join(',')}
    >
      <div class={`ult-stage__tint ult-stage__tint--${mt ?? 'none'}`} ref={tintRef} />
      <div class="ult-stage__edge" />
      <div class="ult-stage__violet" />
      <div class="ult-stage__heat" />
      {!still && <canvas class="ult-stage__canvas" ref={canvasRef} />}
      <div class="ult-stage__flash" ref={flashRef} />
      {callout && (
        <div
          key={callout.id}
          class={`ult-callout ult-callout--${callout.type}`}
          style={{
            left: `${callout.x}px`,
            top: `${callout.y}px`,
            '--ult': ULT_LOOK[callout.type].color,
          }}
          data-testid="ult-callout"
        >
          <b>{callout.title}</b>
          {callout.sub && <small>{callout.sub}</small>}
        </div>
      )}
    </div>,
    document.body,
  );
}
