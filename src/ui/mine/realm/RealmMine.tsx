/**
 * The Mine in a realm (E6): the realm backdrop behind the lode and ring, the
 * layer colour shift on entering a realm layer, the rule FX on the lode
 * (rule-fx.ts, on the shared fx canvas under the bolts), rule chips, and the
 * Seed tray (Growth) as 44 px tap targets beside the stage.
 *
 * Mounted once in MineScreen. Renders nothing on the surface with no Sigil.
 * Lab: ?debug&lab=mine&realm=fire|water|ice|nature|sand|metal (&boss=1
 * &sigils=fire,sand &seeds=0,90,420 &stacks=40 &layer=0 for a surface layer
 * while attuned &turrets=300).
 */
import type { RefObject } from 'preact';
import { computed } from '@preact/signals';
import { createPortal } from 'preact/compat';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { REALM_RULES } from '@facet/content';
import { dispatch } from '../../dispatch';
import { useStore } from '../../store-context';
import type { LodeSource } from '../lode-source';
import { stageOverlay } from '../shatter';
import { backdropLevel, REALM_LOOKS, realmLabParams, ruleChips, seedGrowth } from './look';
import { createRuleFx, type RuleFx } from './rule-fx';
import {
  createLabRealmSource,
  realmActive,
  storeRealmSource,
  type LabRealmSource,
  type RealmMineFrame,
  type RealmMineSource,
} from './source';
import './realm.css';

interface RealmMineProps {
  /** The Mine stage (gem centre = its centre). The backdrop goes in its parent, the Mine panel. */
  stage: RefObject<HTMLElement | null>;
  lode: LodeSource;
  still: boolean;
}

type UiFrame = Pick<
  RealmMineFrame,
  'realm' | 'realmLayer' | 'strengths' | 'burnStacks' | 'frozenS' | 'seeds' | 'bossFighting'
>;

/** Seeds shown in the tray; more show as a count. */
const TRAY_MAX = 4;
/** How long the Flow chip shows the last carry. */
const CARRY_SHOW_MS = 2200;

export function RealmMine({ stage, lode, still }: RealmMineProps) {
  const store = useStore();
  const lab = useMemo(
    () => (typeof location === 'undefined' ? null : realmLabParams(location.search)),
    [],
  );
  const source = useMemo<RealmMineSource>(
    () => (lab ? createLabRealmSource(lab, lode) : storeRealmSource(store, lode)),
    [store, lode, lab],
  );
  useEffect(() => {
    if (!('step' in source)) return () => source.destroy();
    const s = source as LabRealmSource;
    let last = performance.now();
    const id = setInterval(() => {
      const now = performance.now();
      s.step(Math.min(0.25, (now - last) / 1000));
      last = now;
    }, 100);
    return () => {
      clearInterval(id);
      s.destroy();
    };
  }, [source]);

  // Render only on what the DOM shows (rounded), not on every engine tick: the
  // frame object is new each tick, the key below changes a few times a second.
  const uiKey = useMemo(
    () =>
      computed(() => {
        const v = source.frame.value;
        const ui: UiFrame = {
          realm: v.realm,
          realmLayer: v.realmLayer,
          strengths: v.strengths,
          burnStacks: Math.round(v.burnStacks),
          frozenS: Math.ceil(v.frozenS * 10) / 10,
          seeds: v.seeds.map((x) => ({ ripensInS: Math.ceil(x.ripensInS) })),
          bossFighting: v.bossFighting,
        };
        return JSON.stringify(ui);
      }),
    [source],
  );
  const f = JSON.parse(uiKey.value) as UiFrame;
  const active = realmActive(f);
  const [host, setHost] = useState<HTMLElement | null>(null);
  const [stageEl, setStageEl] = useState<HTMLElement | null>(null);
  useLayoutEffect(() => {
    setHost(stage.current?.parentElement ?? null);
    setStageEl(stage.current);
  }, [stage]);

  // Rule FX on the shared canvas: only while a rule is in play and motion is on.
  const fx = useRef<RuleFx | null>(null);
  useEffect(() => {
    if (!active || still) return;
    const r = createRuleFx();
    r.setFrame(source.frame.peek());
    fx.current = r;
    const draw = (ctx: CanvasRenderingContext2D, dt: number) => r.draw(ctx, dt);
    stageOverlay.under.add(draw);
    const off = source.frame.subscribe((v) => r.setFrame(v));
    return () => {
      off();
      stageOverlay.under.delete(draw);
      fx.current = null;
    };
  }, [active, still, source]);

  // Flow: on a break, the carried damage swirls into the next lode and the chip shows it.
  const [carryShown, setCarryShown] = useState(0);
  const trayRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let hide: ReturnType<typeof setTimeout> | undefined;
    const offBreak = source.events.on('lode.break', () => {
      // The store settles the carry in the same edit; read it once listeners are done.
      queueMicrotask(() => {
        const v = source.frame.peek();
        if ((v.strengths.flow ?? 0) <= 0 || v.carry <= 0 || v.maxHp <= 0) return;
        const share = Math.min(1, v.carry / v.maxHp);
        fx.current?.carry(share);
        setCarryShown(share);
        clearTimeout(hide);
        hide = setTimeout(() => setCarryShown(0), CARRY_SHOW_MS);
      });
    });
    const offSeed = source.events.on('seed.planted', () => {
      const tray = trayRef.current?.getBoundingClientRect();
      const st = stage.current?.getBoundingClientRect();
      if (!tray || !st) return;
      fx.current?.seed(
        tray.left + 22 - (st.left + st.width / 2),
        tray.top + tray.height - 22 - (st.top + st.height / 2),
      );
    });
    return () => {
      offBreak();
      offSeed();
      clearTimeout(hide);
    };
  }, [source, stage]);

  // Layer colour shift: a wash each time the lode enters a realm layer.
  const [wash, setWash] = useState(0);
  const wasLayer = useRef(f.realmLayer);
  useEffect(() => {
    if (f.realmLayer && !wasLayer.current) setWash((w) => w + 1);
    wasLayer.current = f.realmLayer;
  }, [f.realmLayer]);

  const rules = REALM_RULES.filter((r) => (f.strengths[r] ?? 0) > 0);
  const ruleList = rules.join(' ');
  const frozen = f.frozenS > 0;
  // Rule marks on the Mine panel and the screen for the CSS (timer frost, hot chevrons).
  useLayoutEffect(() => {
    const els = [host, host?.parentElement].filter((e): e is HTMLElement => !!e);
    for (const e of els) {
      if (ruleList) e.dataset.realmRules = ruleList;
      else delete e.dataset.realmRules;
    }
    return () => {
      for (const e of els) delete e.dataset.realmRules;
    };
  }, [host, ruleList]);
  useLayoutEffect(() => {
    if (!host || !frozen) return;
    host.dataset.realmFrozen = '';
    return () => {
      delete host.dataset.realmFrozen;
    };
  }, [host, frozen]);

  if (!active) return null;
  const chips = ruleChips({
    strengths: f.strengths,
    burnStacks: f.burnStacks,
    carryFrac: carryShown,
    frozenS: f.frozenS,
  });
  const look = f.realm ? REALM_LOOKS[f.realm] : null;
  const level = backdropLevel(f.realm, f.realmLayer);
  const burn = f.strengths.burn ?? 0;
  const heat =
    burn > 0 && f.burnStacks > 0 ? burn * (0.25 + 0.45 * Math.min(1, f.burnStacks / 40)) : 0;
  const ripe = f.seeds.filter((s) => s.ripensInS <= 0).length;
  const showSeeds = (f.strengths.growth ?? 0) > 0 || f.seeds.length > 0;
  // Three or more chips take a second row: the tray gives up a slot for it.
  const trayMax = chips.length > 2 ? TRAY_MAX - 1 : TRAY_MAX;
  const seeds = [...f.seeds].sort((a, b) => a.ripensInS - b.ripensInS).slice(0, trayMax);

  return (
    <>
      {stageEl &&
        heat > 0 &&
        createPortal(
          <span
            class={`realm-heat${f.bossFighting ? ' realm-heat--boss' : ''}${still ? ' realm-heat--still' : ''}`}
            data-testid="realm-heat"
            style={{ opacity: heat.toFixed(2) }}
            aria-hidden="true"
          >
            <span class="realm-heat__glow" />
          </span>,
          stageEl,
        )}
      {host &&
        createPortal(
          <span
            class={`realm-mine${still ? ' realm-mine--still' : ''}`}
            data-testid="realm-mine"
            data-realm={f.realm ?? 'surface'}
            data-layer={f.realmLayer ? 'realm' : 'surface'}
            data-rules={rules.join(' ')}
            data-frozen={f.frozenS > 0 ? 'true' : 'false'}
            aria-hidden="true"
          >
            {look && (
              <span
                class={`realm-bg realm-bg--${f.realm}`}
                data-testid="realm-backdrop"
                style={{
                  '--rb-in': look.inner,
                  '--rb-out': look.outer,
                  '--rb-accent': look.accent,
                  opacity: level,
                }}
              >
                <span class="realm-bg__a" />
                <span class="realm-bg__b" />
              </span>
            )}
            {look && wash > 0 && !still && (
              <span key={wash} class="realm-wash" style={{ '--rb-accent': look.accent }} />
            )}
            {chips.length > 0 && (
              <span class="mine-rule-chips" data-testid="realm-chips">
                {chips.map((c) => (
                  <span
                    key={c.rule}
                    class={`mine-rule-chip mine-rule-chip--${c.rule}${c.sigil ? ' mine-rule-chip--sigil' : ''}${
                      c.rule === 'freeze' && f.frozenS > 0 ? ' mine-rule-chip--frozen' : ''
                    }`}
                    data-rule={c.rule}
                  >
                    <span class="mine-rule-chip__dot" />
                    {c.text}
                  </span>
                ))}
              </span>
            )}
          </span>,
          host,
        )}
      {showSeeds && (
        <div
          class={`realm-seeds${still ? ' realm-seeds--still' : ''}`}
          ref={trayRef}
          data-testid="realm-seeds"
        >
          {f.seeds.length > trayMax && (
            <span class="realm-seeds__more">+{f.seeds.length - trayMax}</span>
          )}
          {seeds.map((s, i) => {
            const isRipe = s.ripensInS <= 0;
            const g = seedGrowth(s.ripensInS);
            return (
              <button
                key={i}
                type="button"
                class={`realm-seed${isRipe ? ' realm-seed--ripe' : ''}`}
                data-testid="realm-seed"
                data-ripe={isRipe ? 'true' : 'false'}
                aria-disabled={!isRipe}
                aria-label={
                  isRipe
                    ? `Collect ${ripe} ripe Seed${ripe === 1 ? '' : 's'}`
                    : `Seed ripens in ${Math.ceil(s.ripensInS)} s`
                }
                onClick={() => {
                  if (isRipe) dispatch(() => source.collectSeeds());
                }}
              >
                <SeedSprout growth={g} ripe={isRipe} />
              </button>
            );
          })}
        </div>
      )}
    </>
  );
}

/** A Seed in its pot: the sprout grows with `growth`; ripe, a bud opens. Pixel style. */
function SeedSprout({ growth, ripe }: { growth: number; ripe: boolean }) {
  const h = Math.round(2 + growth * 10);
  return (
    <svg
      class="realm-seed__art"
      viewBox="0 0 24 24"
      aria-hidden="true"
      shape-rendering="crispEdges"
    >
      <rect x="6" y="18" width="12" height="5" fill="#7a4a1e" />
      <rect x="5" y="17" width="14" height="2" fill="#9a6232" />
      <rect x="11" y={18 - h} width="2" height={h} fill="#4fc25a" />
      {growth > 0.35 && <rect x="7" y={18 - h * 0.6} width="4" height="2" fill="#7ee06a" />}
      {growth > 0.6 && <rect x="13" y={18 - h * 0.8} width="4" height="2" fill="#7ee06a" />}
      {ripe && (
        <g>
          <rect x="9" y="1" width="6" height="6" fill="#f2d14a" />
          <rect x="11" y="3" width="2" height="2" fill="#ffffff" />
        </g>
      )}
    </svg>
  );
}
