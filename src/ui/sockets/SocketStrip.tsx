/**
 * Gem Socket strip (T6). Mount slot on the Mine under the hardpoint ring:
 * three sockets with element and points, locked sockets with progress toward
 * their unlock, and the gem picker sheet. Reads Derived.battery.sockets and
 * sets with store.actions.setSocket(slot, gemId).
 *
 * Setting a gem: it flies from the picker row into the socket, then a wave in
 * its colours sweeps over the battery (the bolts take its colour from
 * Derived.battery.boltColors). The first gem of a family pays a Family pack,
 * which arcs to the Packs tab. A socket opening pops it.
 *
 * Lab: ?debug&lab=sockets (preset=early|mid|maxed, sockets=ember,storm|none,
 * open=0..3, depth=N, refines=N, upto=rare). The lab never touches the save.
 */
import { useComputed } from '@preact/signals';
import { useCallback, useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { GemDef, GemId } from '@facet/content';
import type { SocketView } from '@facet/engine';
import { Gem } from '../art/Gem';
import { gemElement } from '../art/element';
import { Panel } from '../components/Panel';
import { fx, fxReducedMotion, pop } from '../fx';
import { useReducedMotion } from '../opening/motion';
import { useStore } from '../store-context';
import { SocketPicker } from './SocketPicker';
import { FLY_MS, flyGem, flyPack, recolourWave } from './socket-fx';
import {
  createMockSockets,
  effectText,
  formatPoints,
  socketLabParams,
  storeSocketSource,
  unlockText,
  type MockSocketSource,
  type SocketSource,
} from './source';
import './sockets.css';

export function SocketStrip() {
  const store = useStore();
  const lab = useMemo(
    () => (typeof location === 'undefined' ? null : socketLabParams(location.search)),
    [],
  );
  const source = useMemo<SocketSource>(
    () => (lab ? createMockSockets(store.content, lab) : storeSocketSource(store)),
    [store, lab],
  );
  const motionSetting = useComputed(() => store.state.value.settings.reducedMotion).value;
  const still = useReducedMotion(motionSetting);
  const stillRef = useRef(still);
  stillRef.current = still || fxReducedMotion();
  const [picking, setPicking] = useState<number | null>(null);
  const closePicker = useCallback(() => setPicking(null), []);
  const slotRefs = useRef<(HTMLButtonElement | null)[]>([]);
  /** Slots whose gem is in flight: the socket shows empty until it lands. */
  const [landing, setLanding] = useState<number | null>(null);
  const [note, setNote] = useState<string | null>(null);

  // First-socket Family pack: arcs to the Packs tab once the gem has landed.
  useEffect(
    () =>
      source.onSet((e) => {
        if (e.reward.length === 0 || !e.family) return;
        const fam = e.family.charAt(0).toUpperCase() + e.family.slice(1);
        setNote(
          `First ${fam} gem socketed: ${e.reward.length > 1 ? `${e.reward.length} Family packs` : 'a Family pack'} added to Packs.`,
        );
        const el = slotRefs.current[e.slot];
        if (stillRef.current || !el) return;
        e.reward.forEach((p, i) => flyPack(el, p.tier, FLY_MS + 160 + i * 180));
      }),
    [source],
  );
  useEffect(
    () =>
      source.onOpen(({ slot }) => {
        const el = slotRefs.current[slot];
        if (stillRef.current || !el) return;
        pop(el, 1.6);
        const r = el.getBoundingClientRect();
        fx()?.burst({
          x: r.left + r.width / 2,
          y: r.top + r.height / 2,
          count: 18,
          colors: ['#ffd166', '#b9a7ff', '#ffffff'],
          speed: 170,
          gravity: 0,
          lifeMs: 520,
          size: 3,
          shape: 'star',
        });
      }),
    [source],
  );

  const pick = (slot: number, gemId: GemId | null, from: DOMRect | null) => {
    setPicking(null);
    if (!source.set(slot, gemId) || gemId === null) return;
    const gem = source.content.gems.find((g) => g.id === gemId);
    const to = slotRefs.current[slot];
    if (!gem || !to || !from || stillRef.current) return;
    setLanding(slot);
    flyGem({
      from,
      to,
      cut: gem.cut,
      colors: gem.colors,
      rarity: gem.rarity,
      element: gemElement(gem),
      radiant: source.state.peek().collection[gem.id]?.radiant ?? false,
      onLand: () => {
        setLanding((l) => (l === slot ? null : l));
        recolourWave(gem.colors);
      },
    });
  };

  // Re-render only when what the strip shows changes, not on every engine tick.
  const key = useComputed(() => stripKey(source)).value;
  const sockets = useMemo(() => source.sockets.peek(), [key, source]);
  const state = source.state.peek();
  const filled = sockets.filter((s) => s.gemId).length;
  const openCount = sockets.filter((s) => s.open).length;

  return (
    <>
      <Panel
        title="Gem Sockets"
        aside={<span class="muted">{openCount ? `${filled}/${openCount} filled` : 'Locked'}</span>}
        testId="socket-strip"
      >
        <div
          class="socket-strip"
          role="group"
          aria-label="Gem Sockets"
          data-gems={sockets.map((s) => s.gemId ?? '-').join(',')}
          data-open={openCount}
        >
          {sockets.map((v) => (
            <SocketSlot
              key={v.slot}
              v={v}
              hidden={landing === v.slot}
              lockText={v.open ? null : unlockText(v, state)}
              gem={v.gemId ? source.content.gems.find((g) => g.id === v.gemId) : undefined}
              radiant={v.gemId ? (state.collection[v.gemId]?.radiant ?? false) : false}
              effect={(() => {
                const el = v.family
                  ? source.content.focusElements.find((e) => e.family === v.family)
                  : undefined;
                return el ? effectText(el.effect, v.points) : '';
              })()}
              btnRef={(el) => (slotRefs.current[v.slot] = el)}
              onOpen={() => v.open && setPicking(v.slot)}
            />
          ))}
        </div>
        {note && (
          <p class="muted socket-note" data-testid="socket-note">
            {note}
          </p>
        )}
        {lab && 'openNext' in source && openCount < sockets.length && (
          <button
            type="button"
            class="btn btn--ghost btn--sm"
            onClick={() => (source as MockSocketSource).openNext()}
            data-testid="socket-lab-open"
          >
            Lab: open next socket
          </button>
        )}
      </Panel>
      {picking !== null && (
        <SocketPicker
          source={source}
          slot={picking}
          onPick={(id, from) => pick(picking, id, from)}
          onClose={closePicker}
        />
      )}
    </>
  );
}

/** What the strip draws: socket views, unlock records, Radiant flags of socketed gems. */
export function stripKey(source: SocketSource): string {
  const s = source.state.value;
  const v = source.sockets.value;
  return `${v
    .map(
      (x) =>
        `${x.open ? 1 : 0}${x.gemId ?? '-'}:${x.points}:${x.progress.toFixed(3)}:${x.gemId && s.collection[x.gemId]?.radiant ? 1 : 0}`,
    )
    .join('|')}#${s.records.bestDepth}#${s.refines}`;
}

function SocketSlot({
  v,
  hidden,
  lockText,
  gem,
  radiant,
  effect,
  btnRef,
  onOpen,
}: {
  v: SocketView;
  hidden: boolean;
  lockText: { goal: string; now: string } | null;
  gem: GemDef | undefined;
  radiant: boolean;
  effect: string;
  btnRef: (el: HTMLButtonElement | null) => void;
  onOpen: () => void;
}) {
  const state = !v.open ? 'locked' : v.gemId ? 'filled' : 'empty';
  const label = !v.open
    ? `Socket ${v.slot + 1}, locked: ${lockText?.goal} (${lockText?.now})`
    : gem && v.element
      ? `Socket ${v.slot + 1}: ${gem.name}, ${v.element} ${formatPoints(v.points)} points, ${effect}. Tap to change`
      : `Socket ${v.slot + 1}: empty, choose a gem`;
  const style = v.colors ? { '--sock-a': v.colors[0], '--sock-b': v.colors[1] } : undefined;
  return (
    <button
      type="button"
      ref={btnRef}
      class={`socket socket--${state}${hidden ? ' socket--landing' : ''}`}
      style={style}
      disabled={!v.open}
      aria-label={label}
      onClick={onOpen}
      data-testid={`socket-slot-${v.slot}`}
      data-state={state}
      data-gem={v.gemId ?? ''}
    >
      <span class="socket__well" aria-hidden="true">
        {state === 'locked' && <span class="socket__lock" />}
        {state === 'empty' && <span class="socket__plus">+</span>}
        {state === 'filled' && gem && v.colors && !hidden && (
          <Gem
            cut={gem.cut}
            colors={v.colors}
            rarity={gem.rarity}
            element={gemElement(gem)}
            radiant={radiant}
            size={40}
          />
        )}
      </span>
      {state === 'locked' && lockText && (
        <>
          <small class="socket__goal">{lockText.goal}</small>
          <span class="meter socket__meter" aria-hidden="true">
            <span class="meter__fill" style={{ transform: `scaleX(${v.progress})` }} />
          </span>
          <small class="socket__now">{lockText.now}</small>
        </>
      )}
      {state === 'empty' && <small class="socket__goal">Choose a gem</small>}
      {state === 'filled' && (
        <>
          <span class="socket__el">
            {v.element} <b>{formatPoints(v.points)}</b>
          </span>
          <small class="socket__fx">{effect}</small>
        </>
      )}
    </button>
  );
}
