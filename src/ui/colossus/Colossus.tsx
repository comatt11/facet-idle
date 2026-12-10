/**
 * Colossus mount for the Mine screen: the bar (store or lab) and the kill
 * moment on colossus.defeat. Lab: ?debug&lab=colossus (&family=umbra &hp=0.62
 * &down=1 &drain=12 &kill=1): a local mock that never touches the save.
 */
import { useEffect, useMemo, useState } from 'preact/hooks';
import { COLOSSUS_TUNING, FAMILIES, type Family } from '@facet/content';
import type { ColossusView } from '@facet/engine';
import { useReducedMotion } from '../opening/motion';
import { useStore } from '../store-context';
import { ColossusBar } from './ColossusBar';
import { ColossusKill } from './ColossusKill';
import { colossusLook } from './look';
import './colossus.css';

export interface ColossusLabParams {
  family: Family;
  hp: number;
  down: boolean;
  /** Seconds to drain the remaining HP (then the kill plays); 0 = static. */
  drainS: number;
  kill: boolean;
}

export function colossusLabParams(search: string): ColossusLabParams | null {
  const q = new URLSearchParams(search);
  if (!q.has('debug') || q.get('lab') !== 'colossus') return null;
  const fam = q.get('family');
  const hp = Number(q.get('hp'));
  const drain = Number(q.get('drain'));
  return {
    family: (FAMILIES as readonly string[]).includes(fam ?? '') ? (fam as Family) : 'umbra',
    hp: q.has('hp') && hp >= 0 && hp <= 1 ? hp : 0.62,
    down: q.get('down') === '1',
    drainS: q.has('drain') && drain > 0 ? drain : 0,
    kill: q.get('kill') === '1',
  };
}

interface Kill {
  family: Family;
  number: number;
  packs: number;
}

const DAY_MS = 24 * 3600 * 1000;

/** Ticking wall clock (1 s), only while `on`. */
function useNow(on: boolean): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!on) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [on]);
  return now;
}

export function Colossus() {
  const store = useStore();
  const lab = useMemo(
    () => (typeof location === 'undefined' ? null : colossusLabParams(location.search)),
    [],
  );
  const settings = store.state.value.settings;
  const still = useReducedMotion(settings.reducedMotion);
  const [kill, setKill] = useState<Kill | null>(null);
  const [labHp, setLabHp] = useState(lab ? lab.hp : 0);

  useEffect(() => {
    if (lab) return;
    return store.events.on('colossus.defeat', (e) =>
      setKill({ family: e.family, number: e.number, packs: e.packs.length }),
    );
  }, [store]);

  // Lab: show the kill at once, or drain the bar to 0 and then kill.
  useEffect(() => {
    if (!lab || lab.down) return;
    const fire = () =>
      setKill({ family: lab.family, number: 1, packs: COLOSSUS_TUNING.reward.count });
    if (lab.kill) {
      const t = setTimeout(fire, 600);
      return () => clearTimeout(t);
    }
    if (!lab.drainS) return;
    const start = performance.now();
    const from = lab.hp;
    const id = setInterval(() => {
      const left = Math.max(0, from * (1 - (performance.now() - start) / (lab.drainS * 1000)));
      setLabHp(left);
      if (left <= 0) {
        clearInterval(id);
        fire();
      }
    }, 100);
    return () => clearInterval(id);
  }, []);

  let view: ColossusView;
  let hp: number;
  let maxHp: number;
  if (lab) {
    maxHp = 7.2e9;
    hp = labHp * maxHp;
    const dead = lab.down || kill !== null;
    view = {
      active: !dead,
      family: dead ? null : lab.family,
      number: 1,
      hpFraction: dead ? 0 : labHp,
      crackStage: dead ? 0 : Math.min(9, Math.floor((1 - labHp) * 10 + 1e-9)),
      damagePerSecond: lab.drainS ? (lab.hp * maxHp) / lab.drainS : 4.2e4,
      nextAt: dead ? Date.now() + (lab.down ? 3.2 : 7) * DAY_MS : null,
    };
  } else {
    view = store.derived.colossus.value;
    const c = store.state.value.colossus;
    hp = c.hp;
    maxHp = c.maxHp;
  }
  const now = useNow(!view.active && view.nextAt !== null);
  // Down: show the family that comes next.
  const family: Family | null =
    view.family ??
    (view.nextAt !== null
      ? COLOSSUS_TUNING.families[view.number % COLOSSUS_TUNING.families.length]!
      : null);
  const look = family
    ? colossusLook(store.content, lab && !view.active ? lab.family : family)
    : null;

  return (
    <>
      <ColossusBar view={view} hp={hp} maxHp={maxHp} now={now} look={look} still={still} />
      {kill && (
        <ColossusKill
          look={colossusLook(store.content, kill.family)}
          number={kill.number}
          packs={kill.packs}
          still={still}
          haptics={settings.haptics}
          onClose={() => setKill(null)}
        />
      )}
    </>
  );
}
