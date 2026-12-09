/**
 * Debug-only pack opening lab: runs PackOpening against mocked openPack results
 * (WP3 "done when"). Opened from the debug panel, or directly with ?debug&lab=opening.
 * Pick tier, force the best rarity, toggle reduced motion and Quick Tear.
 */
import type { PackTier, Rarity } from '@facet/content';
import { PACK_TIERS, RARITIES } from '@facet/content';
import { useCallback, useRef, useState } from 'preact/hooks';
import { useStore } from '../store-context';
import { PackOpening } from './PackOpening';
import { mockOpen } from './mock';

export const labRequested = (): boolean =>
  typeof location !== 'undefined' && new URLSearchParams(location.search).get('lab') === 'opening';

export function OpeningLab({ onClose }: { onClose: () => void }) {
  const store = useStore();
  const [tier, setTier] = useState<PackTier>(() => {
    const t = new URLSearchParams(location.search).get('tier');
    return (PACK_TIERS as readonly string[]).includes(t ?? '') ? (t as PackTier) : 'brilliant';
  });
  const [force, setForce] = useState<Rarity | null>(() => {
    const f = new URLSearchParams(location.search).get('force');
    return (RARITIES as readonly string[]).includes(f ?? '') ? (f as Rarity) : null;
  });
  const [quick, setQuick] = useState(0);
  const [queued, setQueued] = useState(99);
  const owned = useRef<Record<string, number>>({});
  const seed = useRef(Number(new URLSearchParams(location.search).get('seed') ?? 1));
  const rm = store.state.value.settings.reducedMotion;

  const roll = useCallback(() => {
    const r = mockOpen(tier, { seed: seed.current++, forceBest: force, owned: owned.current });
    for (const c of r.cards) owned.current[c.gemId] = c.starsAfter;
    return r;
  }, [tier, force]);

  const openOne = useCallback(() => {
    if (queued <= 0) return null;
    setQueued((q) => q - 1);
    return roll();
  }, [queued, roll]);
  const openMany = useCallback(
    (n: number) => {
      const k = Math.min(n, queued);
      setQueued((q) => q - k);
      return Array.from({ length: k }, roll);
    },
    [queued, roll],
  );

  return (
    <div class="lab" data-testid="opening-lab">
      <div class="lab__controls">
        <select
          aria-label="Tier"
          value={tier}
          onChange={(e) => setTier((e.target as HTMLSelectElement).value as PackTier)}
        >
          {PACK_TIERS.map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </select>
        <select
          aria-label="Force rarity"
          data-testid="lab-force"
          value={force ?? ''}
          onChange={(e) => {
            const v = (e.target as HTMLSelectElement).value;
            setForce(v ? (v as Rarity) : null);
          }}
        >
          <option value="">no force</option>
          {RARITIES.map((r) => (
            <option key={r} value={r}>
              {r}
            </option>
          ))}
        </select>
        <button
          type="button"
          aria-pressed={rm === true}
          onClick={() => store.actions.updateSettings({ reducedMotion: rm === true ? null : true })}
        >
          RM {rm === true ? 'on' : 'auto'}
        </button>
        <button type="button" onClick={() => setQuick((q) => (q + 1) % 4)}>
          QT {quick}
        </button>
        <button type="button" onClick={onClose} aria-label="Close lab">
          ✕
        </button>
      </div>
      <PackOpening
        tier={tier}
        queued={queued}
        openOne={openOne}
        openMany={openMany}
        quickTearLevel={quick}
      />
    </div>
  );
}
