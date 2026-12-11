/**
 * Return Haul cart for the welcome-back modal: the packs that waited while the
 * player was away, sitting in a mine cart.
 */
import type { QueuedPack } from '@facet/engine';
import { Pack as PackArt } from '../art';
import { useOptionalStore } from '../store-context';
import './commissions.css';

const SHOWN = 6;

export function HaulCart({ packs }: { packs: readonly QueuedPack[] }) {
  const realm = useOptionalStore()?.state?.value?.realm?.current ?? undefined;
  if (packs.length === 0) return null;
  const tiers = [...new Set(packs.map((p) => p.tier))];
  const label = tiers.map((t) => t.charAt(0).toUpperCase() + t.slice(1)).join(' / ');
  return (
    <div class="haul" data-testid="haul">
      <div class="haul__cart" aria-hidden="true">
        <div class="haul__load">
          {packs.slice(0, SHOWN).map((p, i) => (
            <span key={i} class="haul__pack" style={{ '--i': i } as Record<string, number>}>
              <PackArt tier={p.tier} realm={realm} width={30} class="haul__art" />
              {p.seal && <span class="haul__seal" title={`${p.seal} seal`} />}
            </span>
          ))}
        </div>
        <div class="haul__tub" />
        <div class="haul__wheels">
          <span />
          <span />
        </div>
      </div>
      <p class="haul__text" data-testid="haul-text">
        Return Haul: <strong>{packs.length}</strong> {label} {packs.length === 1 ? 'pack' : 'packs'}
      </p>
    </div>
  );
}
