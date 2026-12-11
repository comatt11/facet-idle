/**
 * The hardpoint ring (Phase 2, Y2). Mounted once on the Mine screen, right
 * after the tap target: the ring itself is portalled into the Mine stage so it
 * shares the gem's coordinates and only draws (taps on it mine, like the rest of
 * the stage). A strip of slot buttons (six, seven with Seventh Hardpoint) in the Hardpoints panel is where
 * hardpoints are placed: tapping one opens the picker sheet. The Armory button (panel header, or the picker)
 * opens the Armory sheet; a Mark bought there plays on the ring when the sheet
 * closes, so the bolt-down is seen rather than hidden behind the sheet.
 *
 * Lab: ?debug&lab=emplacements (ring=boss|rush|farm|mixed|empty|a,b,-,c
 * open=0..6 unlocked=all|start|a,b depth=N prisms=N marks=1..5|railgun:3,..
 * shards=N gallery=1 vet=N|grow ult=ready|0..1 boss=1 mines=N; the lab breaks a
 * lode every 3 s for the Smelter's ingots), or add ring=... to
 * ?debug&lab=mine for a live lode underneath. The lab never touches the save.
 */
import { createPortal } from 'preact/compat';
import type { RefObject } from 'preact';
import { useComputed } from '@preact/signals';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { EmplacementTypeId } from '@facet/content';
import { formatNumber, type EmplacementView } from '@facet/engine';
import { useFireSound } from '../audio';
import { Panel } from '../components/Panel';
import { shake } from '../fx';
import { useStore } from '../store-context';
import { ArmoryGallery, ArmorySheet } from './ArmorySheet';
import { HardpointPicker, pct } from './HardpointPicker';
import {
  createRingRenderer,
  type RingCallbacks,
  type RingLive,
  type RingRenderer,
} from './ring-render';
import {
  createMockEmplacements,
  emplacementLabParams,
  liveCaps,
  storeEmplacementSource,
  type EmplacementSource,
  type MockEmplacementSource,
} from './source';
import { TypeIcon } from './TypeIcon';
import './emplacements.css';

export interface EmplacementsProps {
  /** The Mine stage (gem centre = its centre). The ring draws inside it. */
  stage: RefObject<HTMLElement | null>;
  /** Reduced motion: a still ring, no shots, no drop-in. */
  still: boolean;
  /** Damaging shots land here (stage-centre coords), like turret bolts. */
  onBolt?: ((x: number, y: number) => void) | undefined;
}

export function Emplacements({ stage, still, onBolt }: EmplacementsProps) {
  const store = useStore();
  const lab = useMemo(
    () => (typeof location === 'undefined' ? null : emplacementLabParams(location.search)),
    [],
  );
  const source = useMemo<EmplacementSource>(
    () => (lab ? createMockEmplacements(store.content, lab) : storeEmplacementSource(store)),
    [store, lab],
  );
  useEffect(() => {
    if (!('step' in source)) return;
    const mock = source as MockEmplacementSource;
    let last = performance.now();
    const id = setInterval(() => {
      const now = performance.now();
      mock.step(Math.min(0.25, (now - last) / 1000));
      last = now;
    }, 100);
    return () => clearInterval(id);
  }, [source]);

  const [host, setHost] = useState<HTMLElement | null>(null);
  useLayoutEffect(() => setHost(stage.current), [stage]);
  const [picking, setPicking] = useState<number | null>(null);
  const closePicker = useCallback(() => setPicking(null), []);
  const [armoryOpen, setArmoryOpen] = useState(false);
  const closeArmory = useCallback(() => setArmoryOpen(false), []);
  const openArmory = useCallback(() => {
    setPicking(null);
    setArmoryOpen(true);
  }, []);
  // Marks as the ring shows them: frozen while the Armory sheet covers the stage.
  const marksKey = useComputed(() => JSON.stringify(source.state.value.armory.marks)).value;
  const [shownMarksKey, setShownMarksKey] = useState(marksKey);
  useEffect(() => {
    if (!armoryOpen) setShownMarksKey(marksKey);
  }, [armoryOpen, marksKey]);
  const marks = useMemo(
    () => JSON.parse(shownMarksKey) as Partial<Record<EmplacementTypeId, number>>,
    [shownMarksKey],
  );
  // Re-render (and re-draw the static ring) only when the ring itself changes;
  // the Gatling spin and Railgun countdown are read per frame and by BatteryLine.
  const ringKey = useComputed(() => ringSignature(source.view.value)).value;
  const view = useMemo(() => source.view.peek(), [ringKey, source]);

  const fireSound = useFireSound();
  const cbs = useRef<RingCallbacks>({});
  cbs.current = {
    onBolt: (x, y) => onBolt?.(x, y),
    onLand: () => shake(stage.current, 4, 220),
    // Fire sounds (they throttle themselves; silent without audio).
    onShot: (t, i) =>
      fireSound.shot(t, {
        ramp: i.ramp,
        stacks: i.stacks,
        gain: i.gain,
        boss: t === 'railgun' && store.state.peek().run.lode.boss !== null,
      }),
  };
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const renderer = useRef<RingRenderer | null>(null);
  useEffect(() => {
    const c = canvasRef.current;
    if (!c) return;
    const r = createRingRenderer(c, {
      onBolt: (x, y) => cbs.current.onBolt?.(x, y),
      onLand: (s) => cbs.current.onLand?.(s),
      onShot: (t, i) => cbs.current.onShot?.(t, i),
      live: () => liveOf(source.view.peek(), source.state.peek(), lab?.boss),
    });
    renderer.current = r;
    // Smelters throw ingots on every lode break (the lab breaks one every 3 s).
    const off =
      'step' in source
        ? (() => {
            const id = setInterval(() => r.lodeBreak(), 3000);
            return () => clearInterval(id);
          })()
        : store.events.on('lode.break', () => r.lodeBreak());
    return () => {
      off();
      r.destroy();
      renderer.current = null;
    };
  }, [host, source, store, lab]);
  useEffect(() => {
    renderer.current?.update({ ...view, marks, caps: liveCaps(source.content, marks) }, still);
  }, [view, marks, still, host, source]);

  const defs = source.content.emplacements;
  const nameOf = (id: string) => defs.find((d) => d.id === id)?.name ?? id;
  const open = (slot: number) => setPicking(slot);

  const ring = (
    <div
      class={`hp-ring${still ? ' hp-ring--still' : ''}`}
      data-testid="hp-ring"
      data-open={view.openCount}
      data-loadout={view.hardpoints.map((h) => h.type ?? '-').join(',')}
    >
      {/* Draw only: no tap spots on the stage, so mining taps never open the picker.
          Hardpoints are placed from the strip below. */}
      <canvas ref={canvasRef} class="hp-ring__canvas" aria-hidden="true" />
    </div>
  );

  return (
    <>
      {host && createPortal(ring, host)}
      <Panel
        title="Hardpoints"
        aside={
          <span class="hp-aside">
            <span class="muted">
              {view.openCount}/{view.hardpoints.length} open
            </span>
            <button
              type="button"
              class="btn btn--ghost btn--sm hp-armory-btn"
              onClick={openArmory}
              data-testid="armory-open"
            >
              Armory
            </button>
          </span>
        }
        testId="hp-strip-panel"
      >
        <div
          class="hp-strip"
          role="group"
          aria-label="Hardpoints"
          data-count={view.hardpoints.length}
          style={{ '--hp-count': String(view.hardpoints.length) }}
        >
          {view.hardpoints.map((h) => {
            const label = !h.open
              ? `Hardpoint ${h.slot + 1}, opens at depth ${h.opensAt}`
              : h.type
                ? `Hardpoint ${h.slot + 1}: ${nameOf(h.type)} at ${pct(h.strength)}${h.boostedBy.length ? ', boosted by a Beacon' : ''}${h.ultReady ? ', ult ready' : ''}${h.chevrons ? `, ${h.chevrons} chevron${h.chevrons > 1 ? 's' : ''}` : ''}`
                : `Hardpoint ${h.slot + 1}: empty, choose a turret`;
            return (
              <button
                type="button"
                key={h.slot}
                class={`hp-slot${h.open ? '' : ' hp-slot--closed'}${h.type && h.open ? ' hp-slot--full' : ''}${h.boostedBy.length ? ' hp-slot--boosted' : ''}`}
                onClick={() => open(h.slot)}
                aria-label={label}
                data-testid={`hp-slot-${h.slot}`}
              >
                {!h.open ? (
                  <>
                    <span class="hp-slot__lock" aria-hidden="true" />
                    <small>{h.opensAt}</small>
                  </>
                ) : h.type ? (
                  <>
                    <TypeIcon type={h.type} size={30} mark={marks[h.type] ?? 1} />
                    <small>{pct(h.strength)}</small>
                    {h.chevrons > 0 && (
                      <span
                        class={`hp-slot__chev hp-slot__chev--${h.chevrons}`}
                        aria-hidden="true"
                        data-testid={`hp-chev-${h.slot}`}
                      >
                        {h.chevrons}
                      </span>
                    )}
                  </>
                ) : (
                  <>
                    <span class="hp-slot__plus" aria-hidden="true">
                      +
                    </span>
                    <small>Empty</small>
                  </>
                )}
              </button>
            );
          })}
        </div>
        <BatteryLine source={source} />
        {lab && 'openNext' in source && (
          <button
            type="button"
            class="btn btn--ghost btn--sm"
            onClick={() => (source as MockEmplacementSource).openNext()}
            data-testid="hp-lab-open"
          >
            Lab: open next hardpoint
          </button>
        )}
        {lab?.gallery && <ArmoryGallery />}
      </Panel>
      {picking !== null && (
        <HardpointPicker
          source={source}
          slot={picking}
          onClose={closePicker}
          onArmory={openArmory}
        />
      )}
      {armoryOpen && <ArmorySheet source={source} onClose={closeArmory} />}
    </>
  );
}

/** What the static ring depends on: slot states, types, strengths, links. */
export const ringSignature = (v: EmplacementView): string =>
  v.hardpoints
    .map(
      (h) =>
        `${h.open ? 1 : 0}${h.type ?? '-'}${h.strength.toFixed(3)}${h.boostedBy.join('')}c${h.chevrons}${h.ultReady ? 'u' : ''}`,
    )
    .join('|') +
  `#${v.unlocked.join(',')}#${v.locked.map((l) => `${l.progress.toFixed(2)}${l.buyable ? 1 : 0}`).join(',')}`;

/** The ring renderer's live numbers, read each frame. */
const liveOf = (
  v: EmplacementView,
  s: { run: { mines: number; lode: { boss: unknown } } },
  labBoss?: boolean,
): RingLive => ({
  gatlingMult: v.gatlingMult,
  railgunInS: v.railgunInS,
  mines: s.run.mines,
  boss: labBoss ?? s.run.lode.boss !== null,
});

/** Live Gatling multiplier (changes every tick, so it renders alone). */
function BatteryLine({ source }: { source: EmplacementSource }) {
  const v = source.view.value;
  const gat = v.hardpoints.some((h) => h.type === 'gatling' && h.strength > 0);
  if (!gat) return null;
  return (
    <p class="muted hp-battery" data-testid="hp-battery">
      <span>Gatling x{formatNumber(v.gatlingMult)}</span>
    </p>
  );
}
