/**
 * Debug-only pack opening lab: runs PackOpening against mocked openPack results
 * (WP3 "done when"). Opened from the debug panel, or directly with ?debug&lab=opening.
 * Pick tier, force the best rarity, seal (?seal=twin), toggle reduced motion and Quick Tear.
 * Single opens can be rerolled from the summary (mock, no Key cost).
 */
import type { Family, PackTier, Rarity, SealId } from '@facet/content';
import { PACK_TIERS, RARITIES, SEALS } from '@facet/content';
import type { OpenResult } from '@facet/engine';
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
  const [seal, setSeal] = useState<SealId | null>(() => {
    const v = new URLSearchParams(location.search).get('seal');
    return (SEALS as readonly string[]).includes(v ?? '') ? (v as SealId) : null;
  });
  /** A Twin open leaves its unsealed second half for the next open. */
  const twinHalf = useRef(false);
  const last = useRef<OpenResult | null>(null);
  const [quick, setQuick] = useState(0);
  const [queued, setQueued] = useState(99);
  const owned = useRef<Record<string, number>>({});
  const seed = useRef(Number(new URLSearchParams(location.search).get('seed') ?? 1));
  const rm = store.state.value.settings.reducedMotion;

  const roll = useCallback(() => {
    const r = mockOpen(tier, { seed: seed.current++, forceBest: force, owned: owned.current });
    const sealNow = twinHalf.current ? null : seal;
    twinHalf.current = sealNow === 'twin';
    if (sealNow) {
      r.seal = sealNow;
      if (sealNow === 'heavy') {
        const extra = mockOpen(tier, { seed: seed.current++, owned: owned.current });
        r.cards = [...r.cards, ...extra.cards.slice(0, 2)];
      }
      if (sealNow === 'family') {
        // Mock: recolour every card into the first card's family.
        const fam: Family = 'tide';
        r.cards = r.cards.map((c) => ({
          ...c,
          gemId: c.gemId.replace(/^mock-[a-z]+-/, `mock-${fam}-`),
        }));
      }
    }
    for (const c of r.cards) owned.current[c.gemId] = c.starsAfter;
    last.current = r;
    return r;
  }, [tier, force, seal]);
  const reroll = useCallback(
    (i: number) => {
      const prev = last.current;
      if (!prev) return null;
      const fresh = mockOpen(tier, { seed: seed.current++, owned: owned.current }).cards[0]!;
      const next = { ...prev, cards: prev.cards.map((c, j) => (j === i ? fresh : c)) };
      last.current = next;
      return next;
    },
    [tier],
  );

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
        <select
          aria-label="Seal"
          data-testid="lab-seal"
          value={seal ?? ''}
          onChange={(e) => {
            const v = (e.target as HTMLSelectElement).value;
            twinHalf.current = false;
            setSeal(v ? (v as SealId) : null);
          }}
        >
          <option value="">no seal</option>
          {SEALS.map((s) => (
            <option key={s} value={s}>
              {s}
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
        seal={twinHalf.current ? null : seal}
        family={seal === 'family' ? 'tide' : null}
        onReroll={reroll}
        keys={99}
      />
    </div>
  );
}
