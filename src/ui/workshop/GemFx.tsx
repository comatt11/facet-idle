/**
 * Gem art that plays the Workshop moments.
 * Craft: Shards stream from the HUD into the silhouette, colour fills it from
 * the bottom, then the NEW pop (burst, squash, stamp). Radiant: a white flash,
 * a rainbow burst, then the iridescent facets.
 * Bump `effect.n` to play an effect again. Reduced motion jumps to the end state.
 */
import type { GemDef } from '@facet/content';
import { useEffect, useRef, useState } from 'preact/hooks';
import { Gem } from '../art';
import { useAudio } from '../audio';
import { centerOf, collectTo, cssVar, fx, fxReducedMotion, pop, targetPoint } from '../fx';
import type { HapticPattern } from '../opening/useHaptics';
import { playHaptic } from '../opening/useHaptics';
import { useOptionalStore } from '../store-context';
import './workshop.css';

export interface GemEffect {
  kind: 'craft' | 'radiant';
  /** Play counter: a new value replays the effect. */
  n: number;
}

type Phase = 'idle' | 'stream' | 'fill' | 'new' | 'flash';

const RAINBOW = ['#ff7ad9', '#ffd56b', '#8dff9e', '#6be4ff', '#8f8bff', '#ffffff'];
/** Fallback if animationend never arrives (tab hidden, CSS missing). */
const FILL_FALLBACK_MS = 1400;

export function GemFx({
  gem,
  owned,
  radiant,
  size,
  effect,
}: {
  gem: GemDef;
  owned: boolean;
  radiant: boolean;
  size: number;
  effect?: GemEffect | null | undefined;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const audio = useAudio();
  const store = useOptionalStore();
  const buzz = (p: HapticPattern) => {
    if (store?.state.peek().settings.haptics) playHaptic(p);
  };
  const [phase, setPhase] = useState<Phase>('idle');
  const played = useRef(0);

  // Start an effect when its counter moves.
  useEffect(() => {
    if (!effect || effect.n === played.current) return;
    played.current = effect.n;
    if (effect.kind === 'radiant') {
      setPhase('flash');
      return;
    }
    setPhase(fxReducedMotion() ? 'new' : 'stream');
  }, [effect?.n]);

  // Phase side effects.
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const at = centerOf(el);
    if (phase === 'stream') {
      const hud = targetPoint('shards');
      let k = 0;
      collectTo('craft', hud ?? { x: at.x, y: at.y - 160 }, {
        count: 12,
        colors: [cssVar('--accent', '#b388ff'), '#ffffff', gem.colors[1]],
        durationMs: 520,
        size: 3,
        onEach: () => {
          if (k++ % 3 === 0) audio?.playClip('collect', { rate: 1 + k * 0.04, gain: 0.5 });
        },
        onArrive: () => {
          audio?.playClip('charge', { gain: 0.6 });
          setPhase(fxReducedMotion() ? 'new' : 'fill');
        },
      });
    } else if (phase === 'fill') {
      const t = setTimeout(() => setPhase('new'), FILL_FALLBACK_MS);
      return () => clearTimeout(t);
    } else if (phase === 'new') {
      fx()?.burst({
        x: at.x,
        y: at.y,
        count: 26,
        colors: [gem.colors[0], gem.colors[1], '#ffffff'],
        speed: 240,
        gravity: 260,
        lifeMs: 850,
        size: 4,
        shape: 'star',
      });
      pop(el, 1.8);
      audio?.playClip('collect', { rate: 1.25 });
      buzz([
        ['medium', 0],
        ['success', 120],
      ]);
    } else if (phase === 'flash') {
      fx()?.burst({
        x: at.x,
        y: at.y,
        count: 40,
        colors: RAINBOW,
        speed: 300,
        gravity: -40,
        lifeMs: 1100,
        size: 4,
        shape: 'spark',
      });
      pop(el, 2.2);
      buzz([
        ['heavy', 0],
        ['medium', 140],
        ['success', 360],
      ]);
    }
    return undefined;
  }, [phase]);

  // The craft already landed in state; hide the gem until the stream starts.
  const pendingCraft =
    effect?.kind === 'craft' && effect.n !== played.current && !fxReducedMotion();
  const showSilhouette = !owned || pendingCraft || phase === 'stream' || phase === 'fill';
  return (
    <div
      ref={ref}
      class={`gemfx gemfx--${phase}`}
      style={{ width: `${size}px`, height: `${size}px` }}
      data-fx-target={phase === 'stream' ? 'craft' : undefined}
      data-phase={phase}
      data-testid="gem-fx"
    >
      <Gem
        cut={gem.cut}
        colors={gem.colors}
        rarity={gem.rarity}
        size={size}
        silhouette={showSilhouette}
        radiant={radiant && !showSilhouette}
        class={showSilhouette ? 'gem-glyph gem-glyph--silhouette' : 'gem-glyph'}
      />
      {phase === 'fill' && (
        <div class="gemfx__fill" onAnimationEnd={() => setPhase('new')}>
          <Gem cut={gem.cut} colors={gem.colors} rarity={gem.rarity} size={size} />
        </div>
      )}
      {phase === 'flash' && <div class="gemfx__flash" aria-hidden="true" />}
      {phase === 'new' && (
        <span class="gemfx__stamp" aria-hidden="true">
          NEW
        </span>
      )}
    </div>
  );
}
